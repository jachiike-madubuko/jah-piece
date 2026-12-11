import { timingSafeEqual } from "node:crypto";
import { Pool } from "pg";
import { parseEnv } from "@neon/env";
import { attachDatabasePool } from "@neon/functions";
import { parseTriggerDelivery } from "@neon/functions/triggers";
import config from "../neon";

const env = parseEnv(config, "almanac");

const pool = new Pool({
  connectionString: env.postgres.databaseUrl,
  max: 5,
});
attachDatabasePool(pool);

const expectedSecret = Buffer.from(env.function.ORIGIN_SECRET);

function hasOriginSecret(request: Request): boolean {
  const header = request.headers.get("x-secret");
  if (header === null) return false;
  const provided = Buffer.from(header);
  if (provided.byteLength !== expectedSecret.byteLength) return false;
  return timingSafeEqual(provided, expectedSecret);
}

let tablesReadyPromise: Promise<void> | null = null;

function ensureTables(): Promise<void> {
  if (!tablesReadyPromise) {
    tablesReadyPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS save_slots (
          slot INTEGER PRIMARY KEY CHECK (slot BETWEEN 1 AND 3),
          label TEXT NOT NULL DEFAULT 'Voyage Log',
          island_name TEXT NOT NULL DEFAULT 'Windward Cay',
          active_arc_title TEXT NOT NULL DEFAULT 'The Taxman''s Tide',
          bounty INTEGER NOT NULL DEFAULT 0,
          gold INTEGER NOT NULL DEFAULT 0,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS campaign_overrides (
          table_key TEXT NOT NULL CHECK (table_key IN ('islands', 'arcs', 'beats', 'poneglyphs', 'rivals')),
          record_id TEXT NOT NULL,
          data JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (table_key, record_id)
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS world_dispatches (
          id BIGSERIAL PRIMARY KEY,
          headline TEXT NOT NULL,
          island_name TEXT NOT NULL,
          bounty INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS almanac_reports (
          id BIGSERIAL PRIMARY KEY,
          invocation_id TEXT NOT NULL,
          trigger_name TEXT NOT NULL,
          scheduled_at TIMESTAMPTZ NOT NULL,
          saved_voyages INTEGER NOT NULL DEFAULT 0,
          highest_bounty INTEGER NOT NULL DEFAULT 0,
          total_gold INTEGER NOT NULL DEFAULT 0,
          campaign_overrides INTEGER NOT NULL DEFAULT 0,
          top_island TEXT NOT NULL DEFAULT 'Windward Cay',
          summary_headline TEXT NOT NULL,
          pruned_dispatches INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    })().catch((err) => {
      tablesReadyPromise = null;
      throw err;
    });
  }
  return tablesReadyPromise;
}

async function generateAlmanacReport(meta: {
  invocationId: string;
  triggerName: string;
  scheduledAt: string;
}) {
  await ensureTables();

  const [slotsRes, topSlotRes, overridesRes, pruneRes] = await Promise.all([
    pool.query(`
      SELECT
        COUNT(*)::int AS saved_voyages,
        COALESCE(MAX(bounty), 0)::int AS highest_bounty,
        COALESCE(SUM(gold), 0)::int AS total_gold
      FROM save_slots
    `),
    pool.query(`
      SELECT island_name, label, bounty
      FROM save_slots
      ORDER BY bounty DESC, updated_at DESC
      LIMIT 1
    `),
    pool.query(`SELECT COUNT(*)::int AS override_count FROM campaign_overrides`),
    pool.query(`
      WITH stale AS (
        SELECT id FROM world_dispatches
        ORDER BY id DESC
        OFFSET 30
      )
      DELETE FROM world_dispatches
      WHERE id IN (SELECT id FROM stale)
      RETURNING id
    `),
  ]);

  const savedVoyages = Number(slotsRes.rows[0]?.saved_voyages) || 0;
  const highestBounty = Number(slotsRes.rows[0]?.highest_bounty) || 0;
  const totalGold = Number(slotsRes.rows[0]?.total_gold) || 0;
  const campaignOverrides = Number(overridesRes.rows[0]?.override_count) || 0;
  const prunedDispatches = pruneRes.rowCount ?? 0;

  const topRow = topSlotRes.rows[0];
  const topIsland = topRow?.island_name ? String(topRow.island_name) : "Windward Cay";
  const topLabel = topRow?.label ? String(topRow.label) : "Uncharted Fleet";

  const summaryHeadline =
    savedVoyages > 0
      ? `Almanac Edition: ${topLabel} leads the Grand Sea near ${topIsland} at ฿${highestBounty.toLocaleString()} across ${savedVoyages} active voyage(s).`
      : `Almanac Edition: Calm tides over Windward Cay — awaiting the next captain's voyage log.`;

  const inserted = await pool.query(
    `INSERT INTO almanac_reports (
      invocation_id,
      trigger_name,
      scheduled_at,
      saved_voyages,
      highest_bounty,
      total_gold,
      campaign_overrides,
      top_island,
      summary_headline,
      pruned_dispatches
    )
    VALUES ($1, $2, $3::timestamptz, $4, $5, $6, $7, $8, $9, $10)
    RETURNING
      id::text AS id,
      invocation_id,
      trigger_name,
      scheduled_at,
      saved_voyages,
      highest_bounty,
      total_gold,
      campaign_overrides,
      top_island,
      summary_headline,
      pruned_dispatches,
      created_at`,
    [
      meta.invocationId,
      meta.triggerName,
      meta.scheduledAt,
      savedVoyages,
      highestBounty,
      totalGold,
      campaignOverrides,
      topIsland,
      summaryHeadline,
      prunedDispatches,
    ],
  );

  const row = inserted.rows[0];
  return {
    id: String(row.id),
    invocationId: String(row.invocation_id),
    triggerName: String(row.trigger_name),
    scheduledAt: new Date(row.scheduled_at).toISOString(),
    savedVoyages: Number(row.saved_voyages) || 0,
    highestBounty: Number(row.highest_bounty) || 0,
    totalGold: Number(row.total_gold) || 0,
    campaignOverrides: Number(row.campaign_overrides) || 0,
    topIsland: String(row.top_island),
    summaryHeadline: String(row.summary_headline),
    prunedDispatches: Number(row.pruned_dispatches) || 0,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    // 1. Scheduled Function Trigger path — authenticated ONLY via parseTriggerDelivery (no X-Secret)
    if (request.method === "POST" && pathname === "/cron") {
      const parsed = await parseTriggerDelivery(request);
      if (!parsed.ok) {
        const status = parsed.error === "invalid_body" ? 400 : 401;
        return Response.json({ error: parsed.error }, { status });
      }
      const invocation = parsed.invocation;
      if (invocation.type !== "schedule") {
        return Response.json({ error: "Expected schedule trigger delivery." }, { status: 400 });
      }
      try {
        const report = await generateAlmanacReport({
          invocationId: invocation.invocationId,
          triggerName: invocation.trigger.name,
          scheduledAt: invocation.data.scheduledAt,
        });
        return Response.json({
          ok: true,
          runtime: "neon-functions",
          branch: env.branch?.name ?? process.env.NEON_BRANCH ?? "production",
          report,
        });
      } catch (error) {
        console.error("Almanac cron error:", error);
        return Response.json({ error: "Failed to run scheduled Almanac digest." }, { status: 500 });
      }
    }

    // 2. Trusted App Server paths — require X-Secret before any DB work
    if (!hasOriginSecret(request)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
      await ensureTables();

      if (request.method === "GET" && (pathname === "/" || pathname === "/reports")) {
        const res = await pool.query(`
          SELECT
            id::text AS id,
            invocation_id,
            trigger_name,
            scheduled_at,
            saved_voyages,
            highest_bounty,
            total_gold,
            campaign_overrides,
            top_island,
            summary_headline,
            pruned_dispatches,
            created_at
          FROM almanac_reports
          ORDER BY id DESC
          LIMIT 8
        `);

        return Response.json({
          ok: true,
          runtime: "neon-functions",
          branch: env.branch?.name ?? process.env.NEON_BRANCH ?? "production",
          reports: res.rows.map((row) => ({
            id: String(row.id),
            invocationId: String(row.invocation_id),
            triggerName: String(row.trigger_name),
            scheduledAt: new Date(row.scheduled_at).toISOString(),
            savedVoyages: Number(row.saved_voyages) || 0,
            highestBounty: Number(row.highest_bounty) || 0,
            totalGold: Number(row.total_gold) || 0,
            campaignOverrides: Number(row.campaign_overrides) || 0,
            topIsland: String(row.top_island),
            summaryHeadline: String(row.summary_headline),
            prunedDispatches: Number(row.pruned_dispatches) || 0,
            createdAt: new Date(row.created_at).toISOString(),
          })),
        });
      }

      if (request.method === "POST" && pathname === "/run") {
        const report = await generateAlmanacReport({
          invocationId: `manual-${Date.now()}`,
          triggerName: "manual-almanac-run",
          scheduledAt: new Date().toISOString(),
        });
        return Response.json(
          {
            ok: true,
            runtime: "neon-functions",
            branch: env.branch?.name ?? process.env.NEON_BRANCH ?? "production",
            report,
          },
          { status: 201 },
        );
      }

      if (request.method === "DELETE" && pathname.startsWith("/reports/")) {
        const rawId = pathname.slice("/reports/".length);
        if (!/^\d+$/.test(rawId)) {
          return Response.json({ error: "Invalid report id." }, { status: 400 });
        }
        await pool.query(`DELETE FROM almanac_reports WHERE id = $1`, [rawId]);
        return Response.json({ ok: true, deletedId: rawId });
      }

      return Response.json({ error: "Not Found" }, { status: 404 });
    } catch (error) {
      console.error("Almanac function error:", error);
      return Response.json({ error: "Internal Almanac Function Error" }, { status: 500 });
    }
  },
};
