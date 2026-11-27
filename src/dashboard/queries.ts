import { pool, withTenant } from "../db/client.js";
import { getFixturesDirectory } from "../config/manifest.js";
import { fileExists } from "../ingestion/files.js";
import { resolve, relative, isAbsolute } from "node:path";

export type RunStatus = "completed" | "running" | "failed" | null;
export type BatchStatus = "completed" | "running" | "failed" | "pending" | "missing";

export function batchStatus(exists: boolean, run: RunStatus): BatchStatus {
  return !exists ? "missing" : run ?? "pending";
}

type Batch = {
  source: string; batch_number: number; source_path: string;
  covers_from: string; covers_to: string; run_status: RunStatus;
  attempt_count: number | null; rows_seen: number | null;
  rows_inserted: number | null; rows_skipped: number | null;
  started_at: string | null; finished_at: string | null;
};

export async function listTenants() {
  return (await pool.query<{ id: string; display_name: string }>(
    "SELECT id, display_name FROM tenants ORDER BY id"
  )).rows;
}

export async function tenantDashboard(tenantId: string) {
  const tenant = (await listTenants()).find(item => item.id === tenantId);
  if (!tenant) return null;

  const snapshot = await withTenant(tenantId, async client => {
    const batches = await client.query<Batch>(`
      SELECT eb.source, eb.batch_number, eb.source_path,
        eb.covers_from::text, eb.covers_to::text,
        latest.status AS run_status, latest.attempt_count,
        latest.rows_seen, latest.rows_inserted, latest.rows_skipped,
        latest.started_at::text, latest.finished_at::text
      FROM expected_batches eb
      LEFT JOIN LATERAL (
        SELECT status, attempt_count, rows_seen, rows_inserted, rows_skipped,
          started_at, finished_at
        FROM ingestion_runs ir
        WHERE ir.tenant_id = eb.tenant_id AND ir.source = eb.source
          AND ir.batch_number = eb.batch_number
        ORDER BY started_at DESC, id DESC LIMIT 1
      ) latest ON TRUE
      ORDER BY eb.source, eb.batch_number
    `);
    const records = await client.query<{ source: string; count: string }>(
      "SELECT source, count(*)::text AS count FROM raw_records GROUP BY source ORDER BY source"
    );
    const orders = await client.query(`
      SELECT order_date::text AS date, currency, orders, gross_revenue::text
      FROM mart_daily_orders ORDER BY order_date DESC, currency LIMIT 500
    `);
    const email = await client.query(`
      SELECT event_date::text AS date, event_type, events
      FROM mart_daily_email_events ORDER BY event_date DESC, event_type LIMIT 500
    `);
    const spend = await client.query(`
      SELECT spend_date::text AS date, platform, spend_usd::text
      FROM mart_daily_ad_spend ORDER BY spend_date DESC, platform LIMIT 500
    `);
    return { batches: batches.rows, records: records.rows,
      orders: orders.rows, email: email.rows, spend: spend.rows };
  });

  const root = getFixturesDirectory();
  const batches = await Promise.all(snapshot.batches.map(async row => {
    const path = resolve(root, row.source_path);
    const inside = relative(root, path);
    const exists = !isAbsolute(inside) && inside !== ".." &&
      !inside.startsWith(".." + (process.platform === "win32" ? "\\" : "/")) &&
      await fileExists(path);
    return { ...row, status: batchStatus(exists, row.run_status) };
  }));
  const counts: Record<BatchStatus, number> = { completed: 0, missing: 0, pending: 0, failed: 0, running: 0 };
  for (const batch of batches) counts[batch.status]++;
  return { ...snapshot, batches, tenant, counts, observedAt: new Date().toISOString() };
}
