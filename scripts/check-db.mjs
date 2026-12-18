import pg from "pg";
import { loadEnv } from "./env.mjs";

loadEnv();

const ref = process.env.SUPABASE_PROJECT_REF;
const password = process.env.SUPABASE_DB_PASSWORD;
if (!ref || !password) {
  console.error("Missing SUPABASE_PROJECT_REF or SUPABASE_DB_PASSWORD in .env");
  process.exit(1);
}

const candidates = [
  { label: "pooler aws-0 session 5432", host: "aws-0-ap-south-1.pooler.supabase.com", port: 5432 },
  { label: "pooler aws-1 session 5432", host: "aws-1-ap-south-1.pooler.supabase.com", port: 5432 },
  { label: "pooler aws-0 txn 6543", host: "aws-0-ap-south-1.pooler.supabase.com", port: 6543 },
  { label: "pooler aws-1 txn 6543", host: "aws-1-ap-south-1.pooler.supabase.com", port: 6543 },
  { label: "direct db host 5432", host: `db.${ref}.supabase.co`, port: 5432 },
];

for (const c of candidates) {
  const client = new pg.Client({
    host: c.host,
    port: c.port,
    user: `postgres.${ref}`,
    password,
    database: "postgres",
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 8000,
  });
  try {
    await client.connect();
    const { rows } = await client.query("select version() as v, current_database() as db, now() as now");
    console.log(`OK  ${c.label} → ${rows[0].host ?? ""} ${rows[0].v.split(",")[0]} db=${rows[0].db}`);
    const tables = await client.query("select table_name from information_schema.tables where table_schema='public' order by 1");
    console.log("public tables:", tables.rows.map((r) => r.table_name).join(", ") || "(none)");
    await client.end();
    process.exit(0);
  } catch (err) {
    console.log(`FAIL ${c.label}: ${err.message}`);
    try {
      await client.end();
    } catch {
      /* ignore */
    }
  }
}
process.exit(1);
