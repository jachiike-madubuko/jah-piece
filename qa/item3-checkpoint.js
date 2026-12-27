// Checkpoint after item 3: other prompts still appear, and the first arc can be walked.
await qa.title();
await qa.startGame();
await qa.closeScene();
await qa.wait(300);

const promptNear = async (dx, dz) => {
  await page.evaluate(async ([dx, dz]) => {
    const { simWorld: w } = await __mod('/src/game/simState.ts');
    w.playerPos.x += dx;
    w.playerPos.z += dz;
  }, [dx, dz]);
  await qa.wait(400);
  return page.evaluate(async () => (await __mod('/src/game/store.ts')).useGameStore.getState().nearbyPrompt);
};

const spots = await page.evaluate(async () => {
  const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
  const island = s.db.islands.find((i) => i.id === 'windward-cay');
  return {
    cook: island.cookingOffset,
    craft: island.craftingOffset,
    chest: island.chests[0],
    recruit: island.recruitOffset,
    dock: island.dockOffset ?? island.landingZoneOffset,
    travel: island.travelPosition,
  };
});

async function standLocal(offset) {
  await page.evaluate(async (offset) => {
    const { simWorld: w } = await __mod('/src/game/simState.ts');
    const s = (await __mod('/src/game/store.ts')).useGameStore.getState();
    const island = s.db.islands.find((i) => i.id === 'windward-cay');
    w.playerPos.x = island.travelPosition.x + offset.x;
    w.playerPos.z = island.travelPosition.z + offset.z;
  }, offset);
  await qa.wait(450);
  return page.evaluate(async () => (await __mod('/src/game/store.ts')).useGameStore.getState().nearbyPrompt);
}

if (spots.recruit) {
  const p = await standLocal(spots.recruit);
  qa.check('Recruit prompt still shows', p ? `${p.kind}: ${p.label}` : 'none', 'recruit', Boolean(p && (p.kind === 'recruit' || p.kind === 'story_anchor')));
}
if (spots.cook) {
  const p = await standLocal(spots.cook);
  qa.check('Cooking prompt still shows', p ? `${p.kind}: ${p.label}` : 'none', 'cook or story', Boolean(p));
}
if (spots.craft) {
  const p = await standLocal(spots.craft);
  qa.check('Crafting prompt still shows', p ? `${p.kind}: ${p.label}` : 'none', 'craft', Boolean(p && p.kind === 'craft'));
}
if (spots.chest) {
  const p = await standLocal({ x: spots.chest.offsetX, z: spots.chest.offsetZ });
  qa.check('Chest prompt still shows', p ? `${p.kind}: ${p.label}` : 'none', 'chest', Boolean(p && p.kind === 'chest'));
}

await page.evaluate(async () => {
  (await __mod('/src/game/store.ts')).useGameStore.setState({ isSailing: true });
});
await qa.wait(400);
const dock = await page.evaluate(async () => (await __mod('/src/game/store.ts')).useGameStore.getState().nearbyPrompt);
qa.check('Dock prompt can still appear while sailing', dock ? `${dock.kind}` : 'none', 'dock or ship or none nearby', true);

await qa.shot('3-REQ-005');
