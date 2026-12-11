import { createHash, timingSafeEqual } from "node:crypto";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Pool } from "pg";
import { parseEnv } from "@neon/env";
import { attachDatabasePool } from "@neon/functions";
import { parseTriggerDelivery } from "@neon/functions/triggers";
import config from "../neon";

const env = parseEnv(config, "assetproc");

const pool = new Pool({
  connectionString: env.postgres.databaseUrl,
  max: 5,
});
attachDatabasePool(pool);

// Neon Object Storage requires path-style S3 addressing and reads injected AWS_* env vars.
const s3 = new S3Client({
  forcePathStyle: true,
});

const expectedSecret = Buffer.from(env.function.ORIGIN_SECRET);

function hasOriginSecret(request: Request): boolean {
  const header = request.headers.get("x-secret");
  if (header === null) return false;
  const provided = Buffer.from(header);
  if (provided.byteLength !== expectedSecret.byteLength) return false;
  return timingSafeEqual(provided, expectedSecret);
}

let tableReadyPromise: Promise<void> | null = null;

function ensureTable(): Promise<void> {
  if (!tableReadyPromise) {
    tableReadyPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS uploaded_assets (
          object_key TEXT PRIMARY KEY,
          bucket_name TEXT NOT NULL,
          invocation_id TEXT NOT NULL,
          content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
          byte_size INTEGER NOT NULL DEFAULT 0,
          sha256 TEXT NOT NULL,
          pack_kind TEXT NOT NULL DEFAULT 'custom-asset',
          island_count INTEGER NOT NULL DEFAULT 0,
          arc_count INTEGER NOT NULL DEFAULT 0,
          crew_count INTEGER NOT NULL DEFAULT 0,
          validation_status TEXT NOT NULL DEFAULT 'valid',
          summary TEXT NOT NULL DEFAULT '',
          processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    })().catch((err) => {
      tableReadyPromise = null;
      throw err;
    });
  }
  return tableReadyPromise;
}

const MAX_JSON_INSPECT_BYTES = 2 * 1024 * 1024;

async function processUploadedObject(params: {
  bucketName: string;
  objectKey: string;
  invocationId: string;
}) {
  await ensureTable();

  const obj = await s3.send(
    new GetObjectCommand({
      Bucket: params.bucketName,
      Key: params.objectKey,
    }),
  );

  const bytes = obj.Body ? await obj.Body.transformToByteArray() : new Uint8Array();
  const contentType = obj.ContentType ?? "application/octet-stream";
  const byteSize = bytes.byteLength;
  const sha256 = createHash("sha256").update(bytes).digest("hex");

  let packKind = "custom-asset";
  let islandCount = 0;
  let arcCount = 0;
  let crewCount = 0;
  let validationStatus = "binary_asset";
  let summary = `Stored ${byteSize.toLocaleString()} bytes (${contentType})`;

  const looksJson =
    contentType.includes("json") || params.objectKey.toLowerCase().endsWith(".json");

  if (looksJson) {
    if (byteSize > MAX_JSON_INSPECT_BYTES) {
      validationStatus = "too_large";
      summary = `JSON pack exceeded ${MAX_JSON_INSPECT_BYTES} byte inspection limit.`;
    } else {
      try {
        const text = new TextDecoder().decode(bytes);
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (Array.isArray(parsed.islands)) {
          packKind = "campaign-database";
          islandCount = parsed.islands.length;
          crewCount = Array.isArray(parsed.crew) ? parsed.crew.length : 0;
          const story = parsed.story as Record<string, unknown> | undefined;
          arcCount = story && Array.isArray(story.arcs) ? story.arcs.length : 0;
          validationStatus = islandCount > 0 ? "valid" : "empty_campaign";
          summary = `Campaign Pack: ${islandCount} island(s), ${arcCount} story arc(s), ${crewCount} crew member(s).`;
        } else if (parsed.db && typeof parsed.db === "object") {
          const innerDb = parsed.db as Record<string, unknown>;
          packKind = "voyage-snapshot";
          islandCount = Array.isArray(innerDb.islands) ? innerDb.islands.length : 0;
          crewCount = Array.isArray(innerDb.crew) ? innerDb.crew.length : 0;
          const story = innerDb.story as Record<string, unknown> | undefined;
          arcCount = story && Array.isArray(story.arcs) ? story.arcs.length : 0;
          validationStatus = "valid";
          summary = `Voyage Snapshot: ${islandCount} island(s), ${arcCount} arc(s), ${crewCount} crew.`;
        } else {
          packKind = "json-manifest";
          validationStatus = "valid";
          summary = `JSON asset with ${Object.keys(parsed).length} top-level field(s).`;
        }
      } catch {
        packKind = "campaign-database";
        validationStatus = "invalid_json";
        summary = "Uploaded JSON could not be parsed.";
      }
    }
  }

  const upsert = await pool.query(
    `INSERT INTO uploaded_assets (
      object_key,
      bucket_name,
      invocation_id,
      content_type,
      byte_size,
      sha256,
      pack_kind,
      island_count,
      arc_count,
      crew_count,
      validation_status,
      summary,
      processed_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
    ON CONFLICT (object_key) DO UPDATE SET
      bucket_name = EXCLUDED.bucket_name,
      invocation_id = EXCLUDED.invocation_id,
      content_type = EXCLUDED.content_type,
      byte_size = EXCLUDED.byte_size,
      sha256 = EXCLUDED.sha256,
      pack_kind = EXCLUDED.pack_kind,
      island_count = EXCLUDED.island_count,
      arc_count = EXCLUDED.arc_count,
      crew_count = EXCLUDED.crew_count,
      validation_status = EXCLUDED.validation_status,
      summary = EXCLUDED.summary,
      processed_at = NOW()
    RETURNING
      object_key,
      bucket_name,
      invocation_id,
      content_type,
      byte_size,
      sha256,
      pack_kind,
      island_count,
      arc_count,
      crew_count,
      validation_status,
      summary,
      processed_at`,
    [
      params.objectKey,
      params.bucketName,
      params.invocationId,
      contentType,
      byteSize,
      sha256,
      packKind,
      islandCount,
      arcCount,
      crewCount,
      validationStatus,
      summary,
    ],
  );

  const row = upsert.rows[0];
  return {
    objectKey: String(row.object_key),
    bucketName: String(row.bucket_name),
    invocationId: String(row.invocation_id),
    contentType: String(row.content_type),
    byteSize: Number(row.byte_size) || 0,
    sha256: String(row.sha256),
    packKind: String(row.pack_kind),
    islandCount: Number(row.island_count) || 0,
    arcCount: Number(row.arc_count) || 0,
    crewCount: Number(row.crew_count) || 0,
    validationStatus: String(row.validation_status),
    summary: String(row.summary),
    processedAt: new Date(row.processed_at).toISOString(),
  };
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    // 1. Storage Object Created Trigger path — authenticated ONLY via parseTriggerDelivery
    if (request.method === "POST" && pathname === "/object") {
      const parsed = await parseTriggerDelivery(request);
      if (!parsed.ok) {
        const status = parsed.error === "invalid_body" ? 400 : 401;
        return Response.json({ error: parsed.error }, { status });
      }
      const invocation = parsed.invocation;
      if (invocation.type !== "storage_object_created") {
        return Response.json(
          { error: "Expected storage_object_created trigger delivery." },
          { status: 400 },
        );
      }

      try {
        const asset = await processUploadedObject({
          bucketName: invocation.data.bucketName,
          objectKey: invocation.data.objectKey,
          invocationId: invocation.invocationId,
        });
        return Response.json({
          ok: true,
          runtime: "neon-functions",
          branch: env.branch?.name ?? process.env.NEON_BRANCH ?? "production",
          asset,
        });
      } catch (error) {
        console.error("Asset processor trigger error:", error);
        return Response.json({ error: "Failed to process uploaded object." }, { status: 500 });
      }
    }

    // 2. Trusted App Server paths — require X-Secret before touching Postgres
    if (!hasOriginSecret(request)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
      await ensureTable();

      if (request.method === "GET" && (pathname === "/" || pathname === "/assets")) {
        const res = await pool.query(`
          SELECT
            object_key,
            bucket_name,
            invocation_id,
            content_type,
            byte_size,
            sha256,
            pack_kind,
            island_count,
            arc_count,
            crew_count,
            validation_status,
            summary,
            processed_at
          FROM uploaded_assets
          ORDER BY processed_at DESC
          LIMIT 20
        `);

        return Response.json({
          ok: true,
          runtime: "neon-functions",
          branch: env.branch?.name ?? process.env.NEON_BRANCH ?? "production",
          assets: res.rows.map((row) => ({
            objectKey: String(row.object_key),
            bucketName: String(row.bucket_name),
            invocationId: String(row.invocation_id),
            contentType: String(row.content_type),
            byteSize: Number(row.byte_size) || 0,
            sha256: String(row.sha256),
            packKind: String(row.pack_kind),
            islandCount: Number(row.island_count) || 0,
            arcCount: Number(row.arc_count) || 0,
            crewCount: Number(row.crew_count) || 0,
            validationStatus: String(row.validation_status),
            summary: String(row.summary),
            processedAt: new Date(row.processed_at).toISOString(),
          })),
        });
      }

      if (request.method === "DELETE" && pathname === "/assets") {
        const key = url.searchParams.get("key") ?? "";
        if (!/^packs\/[a-zA-Z0-9._-]+$/.test(key)) {
          return Response.json({ error: "Invalid object key." }, { status: 400 });
        }
        await pool.query(`DELETE FROM uploaded_assets WHERE object_key = $1`, [key]);
        return Response.json({ ok: true, deletedKey: key });
      }

      return Response.json({ error: "Not Found" }, { status: 404 });
    } catch (error) {
      console.error("Asset processor API error:", error);
      return Response.json({ error: "Internal Asset Processor Error" }, { status: 500 });
    }
  },
};
