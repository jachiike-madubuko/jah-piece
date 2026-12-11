import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { defineConfig } from 'drizzle-kit';

function isValidPostgresUrl(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!/^postgres(ql)?:\/\//i.test(trimmed)) return false;
  try {
    return Boolean(new URL(trimmed).hostname);
  } catch {
    return false;
  }
}

// Load .env.local (populated by `neon deploy` / `neon env pull`) and .env
for (const filename of ['.env.local', '.env']) {
  const filePath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(filePath)) continue;
  const parsed = dotenv.parse(fs.readFileSync(filePath, 'utf8'));
  for (const [key, value] of Object.entries(parsed)) {
    const existing = process.env[key]?.trim();
    const isDbKey = key === 'DATABASE_URL' || key === 'DATABASE_URL_UNPOOLED';
    const valid = isDbKey ? isValidPostgresUrl(existing) : Boolean(existing && !existing.includes('MY_'));
    if (!valid) {
      process.env[key] = value;
    }
  }
}

// Per Neon Lakebase Postgres best practices, migrations/push use the DIRECT (unpooled) connection string.
const migrationUrl =
  (isValidPostgresUrl(process.env.DATABASE_URL_UNPOOLED)
    ? process.env.DATABASE_URL_UNPOOLED!.trim()
    : null) ??
  (isValidPostgresUrl(process.env.DATABASE_URL) ? process.env.DATABASE_URL!.trim() : '');

export default defineConfig({
  schema: './server/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: migrationUrl,
  },
  strict: true,
  verbose: true,
});
