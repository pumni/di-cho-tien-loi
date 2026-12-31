import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  pgPool?: Pool;
};

function parsePoolMax(): number {
  const raw = process.env.DB_POOL_MAX;
  if (raw) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  // Vercel + Supabase pooler (Singapore): allow small per-instance parallelism so
  // Promise.all() inside a request doesn't serialize behind a single connection.
  return process.env.NODE_ENV === "production" ? 3 : 10;
}

export const pool =
  globalForDb.pgPool ??
  new Pool({
    connectionString: env.DATABASE_URL,
    max: parsePoolMax(),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

globalForDb.pgPool = pool;

export const db = drizzle(pool, { schema });
export type Database = typeof db;
