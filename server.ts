import { getNeonRuntimeConfig } from './server/env.ts';
import express from 'express';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createServer as createViteServer } from 'vite';
import {
  ALLOWED_CAMPAIGN_TABLES,
  CampaignTableKey,
  deleteSaveSlot,
  getAllCampaignOverrides,
  getSaveSlot,
  isValidRecordId,
  isValidSlot,
  listSaveSlots,
  resetAllCampaignOverrides,
  upsertCampaignOverride,
  upsertSaveSlot,
} from './server/db.ts';
import {
  GeminiAgentConfigError,
  conductCaptainCrewDialogue,
  evaluateCrewMemberAgent,
  evaluateCrewRosterAgent,
} from './server/geminiCrewAgent.ts';
import {
  createLocalWorldDispatch,
  deleteLocalAlmanacReport,
  deleteLocalUploadedPack,
  deleteLocalWorldDispatch,
  getLocalWorldSummary,
  isValidPackObjectKey,
  listLocalAlmanacReports,
  listLocalUploadedPacks,
  runLocalAlmanacDigest,
  storeLocalUploadedPack,
} from './server/localBridge.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '2mb' }));

  // =========================================================================
  // Multi-Slot Cloud Save API (/api/saves)
  // =========================================================================

  app.get('/api/saves', async (_req, res) => {
    try {
      const result = await listSaveSlots();
      res.json(result);
    } catch (error) {
      console.error('GET /api/saves failed:', error);
      res.status(500).json({ error: 'Failed to list save slots.' });
    }
  });

  app.get('/api/saves/:slot', async (req, res) => {
    const slot = Number(req.params.slot);
    if (!isValidSlot(slot)) {
      return res.status(400).json({ error: 'Slot must be 1, 2, or 3.' });
    }
    try {
      const record = await getSaveSlot(slot);
      if (!record) {
        return res.status(404).json({ error: 'Save slot is empty.' });
      }
      return res.json(record);
    } catch (error) {
      console.error('GET /api/saves/:slot failed:', error);
      return res.status(500).json({ error: 'Failed to load save slot.' });
    }
  });

  app.put('/api/saves/:slot', async (req, res) => {
    const slot = Number(req.params.slot);
    if (!isValidSlot(slot)) {
      return res.status(400).json({ error: 'Slot must be 1, 2, or 3.' });
    }
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object' || !body.payload || typeof body.payload !== 'object') {
      return res.status(400).json({ error: 'Valid save payload object is required.' });
    }
    try {
      const saved = await upsertSaveSlot({
        slot,
        label: typeof body.label === 'string' ? body.label : `Log Pose Slot ${slot}`,
        islandName: typeof body.islandName === 'string' ? body.islandName : 'Windward Cay',
        activeArcTitle: typeof body.activeArcTitle === 'string' ? body.activeArcTitle : "The Taxman's Tide",
        bounty: Number(body.bounty) || 0,
        gold: Number(body.gold) || 0,
        payload: body.payload,
      });
      return res.json({ slot: saved });
    } catch (error) {
      console.error('PUT /api/saves/:slot failed:', error);
      return res.status(500).json({ error: 'Failed to persist save slot.' });
    }
  });

  app.delete('/api/saves/:slot', async (req, res) => {
    const slot = Number(req.params.slot);
    if (!isValidSlot(slot)) {
      return res.status(400).json({ error: 'Slot must be 1, 2, or 3.' });
    }
    try {
      await deleteSaveSlot(slot);
      return res.json({ ok: true });
    } catch (error) {
      console.error('DELETE /api/saves/:slot failed:', error);
      return res.status(500).json({ error: 'Failed to clear save slot.' });
    }
  });

  // =========================================================================
  // Editable Campaign Tables API (/api/campaign)
  // =========================================================================

  app.get('/api/campaign', async (_req, res) => {
    try {
      const result = await getAllCampaignOverrides();
      res.json(result);
    } catch (error) {
      console.error('GET /api/campaign failed:', error);
      res.status(500).json({ error: 'Failed to load campaign overrides.' });
    }
  });

  app.put('/api/campaign/:table/:id', async (req, res) => {
    const tableKey = req.params.table as CampaignTableKey;
    const recordId = req.params.id;
    if (!ALLOWED_CAMPAIGN_TABLES.has(tableKey)) {
      return res.status(400).json({ error: 'Invalid campaign table name.' });
    }
    if (!isValidRecordId(recordId)) {
      return res.status(400).json({ error: 'Invalid record identifier.' });
    }
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Record update payload must be an object.' });
    }

    // Sanitize string lengths and keep only primitive/bounded editable fields
    const sanitized: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(body)) {
      if (typeof k !== 'string' || k.length > 48) continue;
      if (typeof v === 'string') {
        sanitized[k] = v.slice(0, 1200);
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        sanitized[k] = v;
      } else if (typeof v === 'boolean') {
        sanitized[k] = v;
      }
    }

    try {
      await upsertCampaignOverride(tableKey, recordId, sanitized);
      return res.json({ ok: true, tableKey, recordId, data: sanitized });
    } catch (error) {
      console.error('PUT /api/campaign/:table/:id failed:', error);
      return res.status(500).json({ error: 'Failed to save campaign edit.' });
    }
  });

  app.post('/api/campaign/reset', async (_req, res) => {
    try {
      await resetAllCampaignOverrides();
      res.json({ ok: true });
    } catch (error) {
      console.error('POST /api/campaign/reset failed:', error);
      res.status(500).json({ error: 'Failed to reset campaign tables.' });
    }
  });

  // =========================================================================
  // Neon Functions Bridge (/api/world-summary, /api/world-dispatch, /api/almanac, /api/packs)
  // Trusted app server calls Neon Functions via @neon/env functionBaseUrl + X-Secret
  // =========================================================================

  let s3Client: S3Client | null = null;
  function getS3Client(): S3Client {
    if (!s3Client) {
      s3Client = new S3Client({
        forcePathStyle: true,
      });
    }
    return s3Client;
  }

  function hasNeonFunctionConfigured(slug: 'hello' | 'almanac' | 'assetproc'): boolean {
    const cfg = getNeonRuntimeConfig();
    const baseUrl =
      slug === 'hello'
        ? cfg.helloFunctionUrl
        : slug === 'almanac'
          ? cfg.almanacFunctionUrl
          : cfg.assetprocFunctionUrl;
    return Boolean(baseUrl && cfg.originSecret);
  }

  async function callNeonFunction(
    slug: 'hello' | 'almanac' | 'assetproc',
    subpath: string,
    init: { method: 'GET' | 'POST' | 'DELETE'; body?: string } = { method: 'GET' },
  ): Promise<globalThis.Response> {
    const cfg = getNeonRuntimeConfig();
    const baseUrl =
      slug === 'hello'
        ? cfg.helloFunctionUrl
        : slug === 'almanac'
          ? cfg.almanacFunctionUrl
          : cfg.assetprocFunctionUrl;
    if (!baseUrl || !cfg.originSecret) {
      throw new Error(`Neon Function URL (${slug}) or ORIGIN_SECRET is not configured.`);
    }
    const targetUrl = new URL(subpath.replace(/^\/+/, ''), `${baseUrl}/`);
    const headers: Record<string, string> = {
      'x-secret': cfg.originSecret,
    };
    if (init.body !== undefined) {
      headers['content-type'] = 'application/json';
    }
    return fetch(targetUrl, {
      method: init.method,
      headers,
      body: init.body,
      redirect: 'manual',
    });
  }

  app.get('/api/world-summary', async (_req, res) => {
    try {
      if (hasNeonFunctionConfigured('hello')) {
        const upstream = await callNeonFunction('hello', 'summary', { method: 'GET' });
        const data = await upstream.json();
        return res.status(upstream.status).json(data);
      }
      const localSummary = await getLocalWorldSummary();
      return res.json(localSummary);
    } catch (error) {
      console.error('GET /api/world-summary failed:', error);
      return res.status(502).json({ error: 'World Pulse service unavailable.' });
    }
  });

  app.post('/api/world-dispatch', async (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Dispatch body is required.' });
    }
    const headline = typeof body.headline === 'string' ? body.headline.trim().slice(0, 180) : '';
    const islandName = typeof body.islandName === 'string' ? body.islandName.trim().slice(0, 80) : 'Windward Cay';
    const bounty = Math.max(0, Math.floor(Number(body.bounty) || 0));
    if (headline.length < 3) {
      return res.status(400).json({ error: 'Headline must be at least 3 characters.' });
    }
    try {
      if (hasNeonFunctionConfigured('hello')) {
        const upstream = await callNeonFunction('hello', 'dispatch', {
          method: 'POST',
          body: JSON.stringify({ headline, islandName, bounty }),
        });
        const data = await upstream.json();
        return res.status(upstream.status).json(data);
      }
      const created = await createLocalWorldDispatch({ headline, islandName, bounty });
      return res.status(201).json(created);
    } catch (error) {
      console.error('POST /api/world-dispatch failed:', error);
      return res.status(502).json({ error: 'World Pulse service unavailable.' });
    }
  });

  app.delete('/api/world-dispatch/:id', async (req, res) => {
    const id = req.params.id;
    if (!/^\d+$/.test(id)) {
      return res.status(400).json({ error: 'Invalid dispatch id.' });
    }
    try {
      if (hasNeonFunctionConfigured('hello')) {
        const upstream = await callNeonFunction('hello', `dispatch/${id}`, { method: 'DELETE' });
        const data = await upstream.json();
        return res.status(upstream.status).json(data);
      }
      const deleted = await deleteLocalWorldDispatch(id);
      return res.json(deleted);
    } catch (error) {
      console.error('DELETE /api/world-dispatch/:id failed:', error);
      return res.status(502).json({ error: 'World Pulse service unavailable.' });
    }
  });

  // Scheduled Almanac Function (/api/almanac)
  app.get('/api/almanac', async (_req, res) => {
    try {
      if (hasNeonFunctionConfigured('almanac')) {
        const upstream = await callNeonFunction('almanac', 'reports', { method: 'GET' });
        const data = await upstream.json();
        return res.status(upstream.status).json(data);
      }
      const localReports = await listLocalAlmanacReports();
      return res.json(localReports);
    } catch (error) {
      console.error('GET /api/almanac failed:', error);
      return res.status(502).json({ error: 'Almanac service unavailable.' });
    }
  });

  app.post('/api/almanac/run', async (_req, res) => {
    try {
      if (hasNeonFunctionConfigured('almanac')) {
        const upstream = await callNeonFunction('almanac', 'run', { method: 'POST' });
        const data = await upstream.json();
        return res.status(upstream.status).json(data);
      }
      const created = await runLocalAlmanacDigest();
      return res.status(201).json(created);
    } catch (error) {
      console.error('POST /api/almanac/run failed:', error);
      return res.status(502).json({ error: 'Almanac service unavailable.' });
    }
  });

  app.delete('/api/almanac/:id', async (req, res) => {
    const id = req.params.id;
    if (!/^\d+$/.test(id)) {
      return res.status(400).json({ error: 'Invalid almanac report id.' });
    }
    try {
      if (hasNeonFunctionConfigured('almanac')) {
        const upstream = await callNeonFunction('almanac', `reports/${id}`, { method: 'DELETE' });
        const data = await upstream.json();
        return res.status(upstream.status).json(data);
      }
      const deleted = await deleteLocalAlmanacReport(id);
      return res.json(deleted);
    } catch (error) {
      console.error('DELETE /api/almanac/:id failed:', error);
      return res.status(502).json({ error: 'Almanac service unavailable.' });
    }
  });

  // Object Storage Voyage Packs + Triggered Asset Processor Function (/api/packs)
  app.get('/api/packs', async (_req, res) => {
    try {
      const cfg = getNeonRuntimeConfig();
      if (!hasNeonFunctionConfigured('assetproc')) {
        const localPacks = await listLocalUploadedPacks();
        return res.json(localPacks);
      }
      const upstream = await callNeonFunction('assetproc', 'assets', { method: 'GET' });
      const data = (await upstream.json()) as {
        ok?: boolean;
        assets?: Array<Record<string, unknown>>;
      };
      if (!upstream.ok || !Array.isArray(data.assets)) {
        return res.status(upstream.status).json(data);
      }
      // Attach short-lived presigned GET URLs for private bucket downloads
      const enriched = await Promise.all(
        data.assets.map(async (asset) => {
          const objectKey = typeof asset.objectKey === 'string' ? asset.objectKey : '';
          if (cfg.hasObjectStorage && isValidPackObjectKey(objectKey)) {
            try {
              const downloadUrl = await getSignedUrl(
                getS3Client(),
                new GetObjectCommand({
                  Bucket: cfg.storageBucket,
                  Key: objectKey,
                }),
                { expiresIn: 900 },
              );
              return { ...asset, downloadUrl };
            } catch {
              return asset;
            }
          }
          return asset;
        }),
      );
      return res.json({ ...data, assets: enriched });
    } catch (error) {
      console.error('GET /api/packs failed:', error);
      return res.status(502).json({ error: 'Voyage Packs service unavailable.' });
    }
  });

  app.post('/api/packs/upload', async (req, res) => {
    const cfg = getNeonRuntimeConfig();
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Upload body is required.' });
    }
    const rawName = typeof body.filename === 'string' ? body.filename.trim() : 'campaign-pack.json';
    const content = typeof body.content === 'string' ? body.content : '';
    const contentType =
      typeof body.contentType === 'string' && /^[\w.+-]+\/[\w.+-]+$/.test(body.contentType)
        ? body.contentType
        : 'application/json';

    if (!content || Buffer.byteLength(content, 'utf8') > 1_000_000) {
      return res.status(400).json({ error: 'Pack content must be between 1 byte and 1 MB.' });
    }

    const safeSlug = rawName
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'pack.json';
    const objectKey = `packs/${Date.now()}-${safeSlug}`;

    try {
      if (cfg.hasObjectStorage) {
        await getS3Client().send(
          new PutObjectCommand({
            Bucket: cfg.storageBucket,
            Key: objectKey,
            Body: Buffer.from(content, 'utf8'),
            ContentType: contentType,
          }),
        );
        return res.status(201).json({
          ok: true,
          bucket: cfg.storageBucket,
          objectKey,
          byteSize: Buffer.byteLength(content, 'utf8'),
        });
      }

      const localStored = await storeLocalUploadedPack({
        objectKey,
        content,
        contentType,
      });
      return res.status(201).json(localStored);
    } catch (error) {
      console.error('POST /api/packs/upload failed:', error);
      return res.status(500).json({ error: 'Failed to upload voyage pack.' });
    }
  });

  app.delete('/api/packs', async (req, res) => {
    const cfg = getNeonRuntimeConfig();
    const key = typeof req.query.key === 'string' ? req.query.key : '';
    if (!isValidPackObjectKey(key)) {
      return res.status(400).json({ error: 'Invalid pack key.' });
    }
    try {
      if (cfg.hasObjectStorage) {
        await getS3Client().send(
          new DeleteObjectCommand({
            Bucket: cfg.storageBucket,
            Key: key,
          }),
        );
      }
      if (hasNeonFunctionConfigured('assetproc')) {
        const upstream = await callNeonFunction(
          'assetproc',
          `assets?key=${encodeURIComponent(key)}`,
          { method: 'DELETE' },
        );
        const data = await upstream.json();
        return res.status(upstream.status).json(data);
      }
      const deleted = await deleteLocalUploadedPack(key);
      return res.json(deleted);
    } catch (error) {
      console.error('DELETE /api/packs failed:', error);
      return res.status(500).json({ error: 'Failed to delete pack.' });
    }
  });

  // =========================================================================
  // Gemini Crew Autonomy & Captain Dialogue AI Agents (/api/crew-agent/*)
  // =========================================================================

  app.post('/api/crew-agent/evaluate', async (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (
      !body ||
      typeof body !== 'object' ||
      !body.crewMember ||
      !body.autonomy ||
      !body.island
    ) {
      return res.status(400).json({ error: 'crewMember, autonomy, and island context are required.' });
    }
    try {
      const result = await evaluateCrewMemberAgent(
        body as unknown as Parameters<typeof evaluateCrewMemberAgent>[0],
      );
      return res.json({ ok: true, agent: result });
    } catch (error) {
      if (error instanceof GeminiAgentConfigError) {
        return res.status(503).json({ error: error.message });
      }
      console.error('POST /api/crew-agent/evaluate failed:', error);
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'Gemini Crew Agent evaluation failed.',
      });
    }
  });

  app.post('/api/crew-agent/evaluate-roster', async (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (!body || typeof body !== 'object' || !Array.isArray(body.members) || body.members.length === 0) {
      return res.status(400).json({ error: 'A non-empty members array is required.' });
    }
    if (body.members.length > 10) {
      return res.status(400).json({ error: 'Cannot evaluate more than 10 crew members at once.' });
    }
    try {
      const result = await evaluateCrewRosterAgent({
        members: body.members as Parameters<typeof evaluateCrewRosterAgent>[0]['members'],
      });
      return res.json({ ok: true, evaluations: result.evaluations });
    } catch (error) {
      if (error instanceof GeminiAgentConfigError) {
        return res.status(503).json({ error: error.message });
      }
      console.error('POST /api/crew-agent/evaluate-roster failed:', error);
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'Gemini Crew Roster evaluation failed.',
      });
    }
  });

  app.post('/api/crew-agent/talk', async (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    if (
      !body ||
      typeof body !== 'object' ||
      !body.crewMember ||
      !body.autonomy ||
      !body.island ||
      typeof body.captainMessage !== 'string' ||
      !body.captainMessage.trim()
    ) {
      return res
        .status(400)
        .json({ error: 'crewMember, autonomy, island, and non-empty captainMessage are required.' });
    }
    try {
      const result = await conductCaptainCrewDialogue({
        ...(body as unknown as Parameters<typeof conductCaptainCrewDialogue>[0]),
        captainMessage: body.captainMessage.trim().slice(0, 420),
      });
      return res.json({ ok: true, dialogue: result });
    } catch (error) {
      if (error instanceof GeminiAgentConfigError) {
        return res.status(503).json({ error: error.message });
      }
      console.error('POST /api/crew-agent/talk failed:', error);
      return res.status(502).json({
        error: error instanceof Error ? error.message : 'Gemini Crew Dialogue Agent failed.',
      });
    }
  });

  // =========================================================================
  // Vite Middleware (Dev) or Static Dist (Prod)
  // =========================================================================

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Azure Horizon server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
