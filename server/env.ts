import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { functionBaseUrl, parseEnv } from '@neon/env';
import config from '../neon.ts';

let envLoaded = false;

function isValidPostgresUrl(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!/^postgres(ql)?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Load `.env.local` (written by `neon deploy` / `neon env pull`) and `.env`
 * into `process.env`, populating missing, placeholder, or invalid variables
 * while preserving valid non-empty runtime environment overrides.
 */
export function loadNeonEnvFiles(): void {
  if (envLoaded) return;
  envLoaded = true;

  const root = process.cwd();
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.resolve(root, filename);
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = dotenv.parse(fs.readFileSync(filePath, 'utf8'));
      for (const [key, value] of Object.entries(parsed)) {
        const existing = process.env[key]?.trim();
        const isDbUrlKey = key === 'DATABASE_URL' || key === 'DATABASE_URL_UNPOOLED';
        const existingValid = isDbUrlKey
          ? isValidPostgresUrl(existing)
          : Boolean(existing && !existing.includes('MY_'));
        if (!existingValid) {
          process.env[key] = value;
        }
      }
    } catch (error) {
      console.warn(`Could not read ${filename}:`, error);
    }
  }
}

loadNeonEnvFiles();

export interface NeonRuntimeConfig {
  databaseUrl: string | null;
  databaseUrlUnpooled: string | null;
  branchName: string | null;
  branchId: string | null;
  helloFunctionUrl: string | null;
  almanacFunctionUrl: string | null;
  assetprocFunctionUrl: string | null;
  storageBucket: string;
  hasObjectStorage: boolean;
  originSecret: string | null;
}

export function getNeonRuntimeConfig(): NeonRuntimeConfig {
  loadNeonEnvFiles();

  let databaseUrl: string | null = null;
  let databaseUrlUnpooled: string | null = null;
  let branchName: string | null = null;
  let branchId: string | null = null;
  let helloFunctionUrl: string | null = null;
  let almanacFunctionUrl: string | null = null;
  let assetprocFunctionUrl: string | null = null;
  let hasObjectStorage = false;

  try {
    const parsed = parseEnv(config);
    databaseUrl = parsed.postgres.databaseUrl;
    databaseUrlUnpooled = parsed.postgres.databaseUrlUnpooled;
    branchName = parsed.branch?.name ?? process.env.NEON_BRANCH?.trim() ?? null;
    branchId = parsed.branch?.id ?? process.env.NEON_BRANCH_ID?.trim() ?? null;
    hasObjectStorage = Boolean(parsed.storage?.endpoint && parsed.storage?.accessKeyId);
  } catch {
    // Graceful fallback when running unit tests or before `neon deploy` pulls env vars
    const rawUrl = process.env.DATABASE_URL?.trim();
    if (isValidPostgresUrl(rawUrl)) databaseUrl = rawUrl!;
    const rawDirect = process.env.DATABASE_URL_UNPOOLED?.trim();
    if (isValidPostgresUrl(rawDirect)) databaseUrlUnpooled = rawDirect!;
    branchName = process.env.NEON_BRANCH?.trim() || null;
    branchId = process.env.NEON_BRANCH_ID?.trim() || null;
    hasObjectStorage = Boolean(
      process.env.AWS_ENDPOINT_URL_S3?.trim() &&
        process.env.AWS_ACCESS_KEY_ID?.trim() &&
        process.env.AWS_SECRET_ACCESS_KEY?.trim(),
    );
  }

  try {
    helloFunctionUrl = functionBaseUrl('hello');
    almanacFunctionUrl = functionBaseUrl('almanac');
    assetprocFunctionUrl = functionBaseUrl('assetproc');
  } catch {
    helloFunctionUrl = null;
    almanacFunctionUrl = null;
    assetprocFunctionUrl = null;
  }

  const originSecret = process.env.ORIGIN_SECRET?.trim() || null;

  return {
    databaseUrl,
    databaseUrlUnpooled,
    branchName,
    branchId,
    helloFunctionUrl,
    almanacFunctionUrl,
    assetprocFunctionUrl,
    storageBucket: 'voyage-packs',
    hasObjectStorage,
    originSecret,
  };
}

