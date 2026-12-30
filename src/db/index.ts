import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as {
  pgPool?: Pool;
};

export const pool =
  globalForDb.pgPool ??
  new Pool({
    connectionString: env.DATABASE_URL,
    // Vercel serverless instances each create their own pool. Keep this small
    // so a few warm instances don't exhaust a small hosted Postgres plan.
    max: process.env.NODE_ENV === "production" ? 1 : 10,
    idleTimeoutMillis: process.env.NODE_ENV === "production" ? 5_000 : 10_000,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pgPool = pool;
}

export const db = drizzle(pool, { schema });
export type Database = typeof db;
