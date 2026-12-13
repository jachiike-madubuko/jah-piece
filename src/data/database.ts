import islandsJson from './islands.json';
import factionsJson from './factions.json';
import crewJson from './crew.json';
import enemiesJson from './enemies.json';
import encountersJson from './encounters.json';
import weaponsJson from './weapons.json';
import itemsJson from './items.json';
import powersJson from './powers.json';
import questsJson from './quests.json';
import bountiesJson from './bounties.json';
import buildablesJson from './buildables.json';
import classKitsJson from './classKits.json';
import storyJson from './story.json';
import {
  BuildableBlueprint,
  BountyTierData,
  ClassKitData,
  CrewMemberData,
  EncounterData,
  EnemyData,
  FactionData,
  GameDatabase,
  IslandData,
  ItemData,
  PowerData,
  QuestData,
  ShipUpgradeData,
  StoryDatabase,
  WeaponData,
  validateGameDatabase,
} from './schema';

/**
 * Default seed database compiled from the editable JSON files in /src/data/.
 * Version 2.0.0 includes the full Oda-Pattern Campaign & Story Layer (story.json).
 */
export function createSeedDatabase(): GameDatabase {
  return structuredClone({
    version: '2.0.0',
    seaRegionName: 'Suncrest Sea',
    islands: islandsJson as IslandData[],
    factions: factionsJson as FactionData[],
    crew: crewJson as CrewMemberData[],
    enemies: enemiesJson as EnemyData[],
    encounters: encountersJson as EncounterData[],
    weapons: weaponsJson as WeaponData[],
    items: itemsJson as ItemData[],
    powers: powersJson as PowerData[],
    quests: questsJson as QuestData[],
    bounties: bountiesJson as BountyTierData[],
    buildables: buildablesJson.buildables as BuildableBlueprint[],
    shipUpgrades: buildablesJson.shipUpgrades as ShipUpgradeData[],
    classKits: classKitsJson as ClassKitData[],
    story: storyJson as unknown as StoryDatabase,
  });
}

export function exportGameDatabaseJson(db: GameDatabase): string {
  return JSON.stringify(db, null, 2);
}

export function importGameDatabaseJson(
  jsonString: string,
): { ok: true; data: GameDatabase } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonString);
    const result = validateGameDatabase(parsed);
    if (!result.ok) return result;
    const seed = createSeedDatabase();
    return {
      ok: true,
      data: {
        ...seed,
        ...result.data,
        buildables: Array.isArray(result.data.buildables) ? result.data.buildables : seed.buildables,
        shipUpgrades: Array.isArray(result.data.shipUpgrades) ? result.data.shipUpgrades : seed.shipUpgrades,
        classKits: Array.isArray(result.data.classKits) && result.data.classKits.length > 0
          ? result.data.classKits
          : seed.classKits,
        story: result.data.story ?? seed.story,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON payload.',
    };
  }
}
