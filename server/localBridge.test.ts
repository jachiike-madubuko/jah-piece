import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createLocalWorldDispatch,
  deleteLocalAlmanacReport,
  deleteLocalUploadedPack,
  deleteLocalWorldDispatch,
  getLocalWorldSummary,
  inspectPackContent,
  isValidPackObjectKey,
  listLocalAlmanacReports,
  listLocalUploadedPacks,
  runLocalAlmanacDigest,
  storeLocalUploadedPack,
} from './localBridge.ts';

describe('server/localBridge — local fallback for World Pulse, Almanac, and Voyage Packs', () => {
  it('validates pack object keys strictly against path traversal and invalid names', () => {
    assert.equal(isValidPackObjectKey('packs/170000-campaign.json'), true);
    assert.equal(isValidPackObjectKey('packs/../secret.json'), false);
    assert.equal(isValidPackObjectKey('other/pack.json'), false);
    assert.equal(isValidPackObjectKey('packs/sub/nested.json'), false);
  });

  it('inspects campaign JSON packs and computes accurate counts & SHA-256 digest', () => {
    const content = JSON.stringify({
      islands: [{ id: 'i1' }, { id: 'i2' }],
      crew: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }],
      story: { arcs: [{ id: 'a1' }] },
    });
    const inspected = inspectPackContent({
      objectKey: 'packs/123-test.json',
      content,
      contentType: 'application/json',
    });
    assert.equal(inspected.packKind, 'campaign-database');
    assert.equal(inspected.islandCount, 2);
    assert.equal(inspected.crewCount, 3);
    assert.equal(inspected.arcCount, 1);
    assert.equal(inspected.validationStatus, 'valid');
    assert.equal(inspected.sha256.length, 64);
  });

  it('serves World Pulse, Almanac digest, and Voyage Pack CRUD cleanly without Neon Functions', async () => {
    const summary = await getLocalWorldSummary();
    assert.equal(summary.ok, true);
    assert.equal(summary.runtime, 'local-server');

    const createdDispatch = await createLocalWorldDispatch({
      headline: 'Dawnbreaker clears Bastion Shoal!',
      islandName: 'Bastion Shoal',
      bounty: 450000,
    });
    assert.equal(createdDispatch.ok, true);
    assert.equal(createdDispatch.dispatch.islandName, 'Bastion Shoal');

    const summaryAfter = await getLocalWorldSummary();
    assert.ok(summaryAfter.recentDispatches.some((d) => d.id === createdDispatch.dispatch.id));

    const digest = await runLocalAlmanacDigest();
    assert.equal(digest.ok, true);
    assert.ok(digest.report.summaryHeadline.includes('Almanac Edition'));

    const reports = await listLocalAlmanacReports();
    assert.ok(reports.reports.some((r) => r.id === digest.report.id));

    const key = `packs/${Date.now()}-unit-test-pack.json`;
    const stored = await storeLocalUploadedPack({
      objectKey: key,
      content: JSON.stringify({ islands: [{ id: 'windward-cay' }], crew: [] }),
      contentType: 'application/json',
    });
    assert.equal(stored.ok, true);
    assert.equal(stored.asset.validationStatus, 'valid');

    const packs = await listLocalUploadedPacks();
    assert.ok(packs.assets.some((p) => p.objectKey === key));

    // Clean up test records so local store stays tidy
    await deleteLocalWorldDispatch(createdDispatch.dispatch.id);
    await deleteLocalAlmanacReport(digest.report.id);
    await deleteLocalUploadedPack(key);
  });
});
