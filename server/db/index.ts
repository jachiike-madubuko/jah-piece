import { Pool } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { attachDatabasePool } from '@neon/functions';
import { getNeonRuntimeConfig } from '../env.ts';
import * as schema from './schema.ts';

export type DrizzleDb = NodePgDatabase<typeof schema>;

let pgPool: Pool | null = null;
let drizzleInstance: DrizzleDb | null = null;

export function hasPostgresConnection(): boolean {
  return Boolean(getNeonRuntimeConfig().databaseUrl);
}

/**
 * Returns the module-scope pooled `pg.Pool` bound to Neon's pooled `DATABASE_URL`
 * with `@neon/functions` idle-disconnect handling attached.
 */
export function getPgPool(): Pool {
  if (!pgPool) {
    const connectionString = getNeonRuntimeConfig().databaseUrl;
    if (!connectionString) {
      throw new Error('DATABASE_URL is not configured.');
    }
    const isLocal = /localhost|127\.0\.0\.1/i.test(connectionString);
    pgPool = new Pool({
      connectionString,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 5,
      connectionTimeoutMillis: 12000,
    });
    attachDatabasePool(pgPool);
  }
  return pgPool;
}

/**
 * Returns the typed Drizzle ORM database instance over `node-postgres`.
 */
export function getDrizzleDb(): DrizzleDb {
  if (!drizzleInstance) {
    drizzleInstance = drizzle(getPgPool(), { schema });
  }
  return drizzleInstance;
}

export { schema };
