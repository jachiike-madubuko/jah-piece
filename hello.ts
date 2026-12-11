import { timingSafeEqual } from "node:crypto";
import { Pool } from "pg";
import { parseEnv } from "@neon/env";
import { attachDatabasePool } from "@neon/functions";
import config from "./neon";

const env = parseEnv(config, "hello");

// Long-running Neon Function isolate: reuse a small module-scope pg pool
// over the pooled DATABASE_URL and attach Neon's idle-disconnect listener.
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

let tableReadyPromise: Promise<void> | null = null;

function ensureTables(): Promise<void> {
  if (!tableReadyPromise) {
    tableReadyPromise = (async () => {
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
    })().catch((err) => {
      tableReadyPromise = null;
      throw err;
    });
  }
  return tableReadyPromise;
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (!hasOriginSecret(request)) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    try {
      await ensureTables();

      if (request.method === "GET" && (pathname === "/" || pathname === "/summary")) {
        const [slotsRes, overridesRes, dispatchesRes, nowRes] = await Promise.all([
          pool.query(`
            SELECT
              COUNT(*)::int AS saved_voyages,
              COALESCE(MAX(bounty), 0)::int AS highest_bounty,
              COALESCE(SUM(gold), 0)::int AS total_gold
            FROM save_slots
          `),
          pool.query(`SELECT COUNT(*)::int AS override_count FROM campaign_overrides`),
          pool.query(`
            SELECT id::text AS id, headline, island_name, bounty, created_at
            FROM world_dispatches
            ORDER BY id DESC
            LIMIT 5
          `),
          pool.query(`SELECT NOW() AS db_time`),
        ]);

        const slotStats = slotsRes.rows[0] ?? {
          saved_voyages: 0,
          highest_bounty: 0,
          total_gold: 0,
        };
        const overrideStats = overridesRes.rows[0] ?? { override_count: 0 };

        return Response.json({
          ok: true,
          runtime: "neon-functions",
          branch: env.branch?.name ?? process.env.NEON_BRANCH ?? "production",
          branchId: env.branch?.id ?? process.env.NEON_BRANCH_ID ?? "",
          dbTime: nowRes.rows[0]?.db_time ? new Date(nowRes.rows[0].db_time).toISOString() : new Date().toISOString(),
          savedVoyages: Number(slotStats.saved_voyages) || 0,
          highestBounty: Number(slotStats.highest_bounty) || 0,
          totalGold: Number(slotStats.total_gold) || 0,
          campaignOverrides: Number(overrideStats.override_count) || 0,
          recentDispatches: dispatchesRes.rows.map((r) => ({
            id: String(r.id),
            headline: String(r.headline),
            islandName: String(r.island_name),
            bounty: Number(r.bounty) || 0,
            createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
          })),
        });
      }

      if (request.method === "POST" && pathname === "/dispatch") {
        let body: Record<string, unknown>;
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ error: "Invalid JSON body." }, { status: 400 });
        }

        const headline = typeof body.headline === "string" ? body.headline.trim().slice(0, 180) : "";
        const islandName = typeof body.islandName === "string" ? body.islandName.trim().slice(0, 80) : "Windward Cay";
        const bounty = Math.max(0, Math.floor(Number(body.bounty) || 0));

        if (headline.length < 3) {
          return Response.json({ error: "Headline must be at least 3 characters." }, { status: 400 });
        }

        const inserted = await pool.query(
          `INSERT INTO world_dispatches (headline, island_name, bounty)
           VALUES ($1, $2, $3)
           RETURNING id::text AS id, headline, island_name, bounty, created_at`,
          [headline, islandName || "Windward Cay", bounty],
        );

        const row = inserted.rows[0];
        return Response.json(
          {
            ok: true,
            runtime: "neon-functions",
            branch: env.branch?.name ?? process.env.NEON_BRANCH ?? "production",
            dispatch: {
              id: String(row.id),
              headline: String(row.headline),
              islandName: String(row.island_name),
              bounty: Number(row.bounty) || 0,
              createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
            },
          },
          { status: 201 },
        );
      }

      if (request.method === "DELETE" && pathname.startsWith("/dispatch/")) {
        const rawId = pathname.slice("/dispatch/".length);
        if (!/^\d+$/.test(rawId)) {
          return Response.json({ error: "Invalid dispatch id." }, { status: 400 });
        }
        await pool.query(`DELETE FROM world_dispatches WHERE id = $1`, [rawId]);
        return Response.json({ ok: true, deletedId: rawId });
      }

      return Response.json({ error: "Not Found" }, { status: 404 });
    } catch (error) {
      console.error("Neon Function error:", error);
      return Response.json({ error: "Internal Function Error" }, { status: 500 });
    }
  },
};
