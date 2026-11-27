import { createServer, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { closePool } from "../db/client.js";
import { listTenants, tenantDashboard } from "./queries.js";

const port = Number(process.env.DASHBOARD_PORT ?? 8080);
const assets: Record<string, [string, string]> = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
};
function json(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(value));
}
const server = createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'self'; object-src 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'");
  if (req.method !== "GET") return json(res, 405, { error: "Read-only dashboard." });
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/api/tenants") return json(res, 200, await listTenants());
    if (url.pathname === "/api/dashboard") {
      const tenant = url.searchParams.get("tenant");
      if (!tenant) return json(res, 400, { error: "Select a tenant." });
      const result = await tenantDashboard(tenant);
      return result ? json(res, 200, result) : json(res, 404, { error: "Unknown tenant." });
    }
    const asset = assets[url.pathname];
    if (!asset) return json(res, 404, { error: "Not found." });
    const body = await readFile(resolve(process.cwd(), "web", asset[0]));
    res.writeHead(200, { "Content-Type": asset[1], "Cache-Control": "no-cache" });
    res.end(body);
  } catch (error) {
    console.error(error);
    if (!res.headersSent) json(res, 503, { error: "Dashboard unavailable. Check PostgreSQL and run migrations and sync." });
    else res.end();
  }
});
server.listen(port, "127.0.0.1", () => console.log("Dashboard: http://127.0.0.1:" + port));
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close(() => void closePool()));
}
