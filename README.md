# Multi-Tenant Ingestion

A TypeScript/PostgreSQL pipeline for storefront orders, email events and advertising spend. It supports repeatable ingestion, overlapping exports, interrupted batch recovery, schema drift and tenant isolation through PostgreSQL row-level security.

## Run locally

Requires Node.js and Docker Compose.

```bash
npm ci
cp .env.example .env
docker compose up -d --wait
npm run migrate
npm run sync
npm run ingest
npm run dashboard
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

Open http://127.0.0.1:8080. The read-only dashboard displays tenant-specific batch coverage, missing files, run counters, raw-record totals and daily reports. It queries PostgreSQL rather than displaying hardcoded fixture results.

## Troubleshooting

If port 8080 is unavailable or Windows returns `EACCES`, start the dashboard on another port:

```bash
DASHBOARD_PORT=3005 npm run dashboard
```

Open http://127.0.0.1:3005. In PowerShell, use `$env:DASHBOARD_PORT = "3005"; npm run dashboard` instead. To persist the setting, add `DASHBOARD_PORT=3005` to `.env`.

If Docker reports that port 5433 is already allocated, check the existing container with `docker ps --filter publish=5433`. If it is the intended PostgreSQL instance and the configured connection works, reuse it rather than creating another container. Do not delete existing database volumes.

## Sample results

| Metric | Expected |
| --- | ---: |
| Expected batches | 30 |
| Completed | 29 |
| Missing | 1 |
| Records seen | 4,498 |
| Records inserted | 4,484 |
| Overlapping records skipped | 14 |

The missing Lumen ad-spend batch is intentional. `npm run status` returns exit code 2 when attention is required.

## Verification

```bash
npm run typecheck
npm run verify:tenant
npm run verify:replay
npm run report -- northwind
npm run report -- lumen
```

The replay check deliberately interrupts a batch to verify recovery. Use it against the supplied development database only.

## Implementation

- `src/ingestion/` — parsing, file identity, run tracking and transactional inserts
- `src/db/` — migrations, tenant-scoped transactions and reporting views
- `src/dashboard/`, `web/` — local operations dashboard
- `fixtures/` — source contracts and expected deliveries

See [pipeline details](docs/PIPELINE.md) and [design trade-offs](TRADEOFFS.md) for the full implementation and limitations.

The dashboard listens on loopback only. Tenant selection is for a trusted local operator, not a substitute for user authentication or tenant authorization. Do not expose it publicly without an access-control layer.
