/** Applies supabase/schema.sql to the Supabase Postgres database (no data changes). */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { loadEnv } from "./env.mjs";

loadEnv();
const ref = process.env.SUPABASE_PROJECT_REF;
const password = process.env.SUPABASE_DB_PASSWORD;
const sql = fs.readFileSync(path.join(process.cwd(), "supabase", "schema.sql"), "utf8");

const client = new pg.Client({
  host: "aws-1-ap-south-1.pooler.supabase.com",
  port: 5432,
  user: `postgres.${ref}`,
  password,
  database: "postgres",
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 10000,
});
await client.connect();
try {
  await client.query(sql);
  console.log("✔ supabase/schema.sql applied.");
} finally {
  await client.end();
}
