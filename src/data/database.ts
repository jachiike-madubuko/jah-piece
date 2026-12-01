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
import {
  BuildableBlueprint,
  BountyTierData,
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
  WeaponData,
  validateGameDatabase,
} from './schema';

/**
 * Default seed database compiled from the editable JSON files in /src/data/.
 * To add new islands, crew, powers, weapons, quests, or factions permanently,
 * edit the corresponding JSON file in /src/data/.
 *
 * To replace the seed data dynamically at runtime with an exported database JSON,
 * use `importGameDatabaseJson(jsonText)` or the in-game Data/Save panel.
 */
export function createSeedDatabase(): GameDatabase {
  return structuredClone({
    version: '1.0.0',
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
    // Backfill optional arrays if user omitted buildables/shipUpgrades in a custom export
    const seed = createSeedDatabase();
    return {
      ok: true,
      data: {
        ...seed,
        ...result.data,
        buildables: Array.isArray(result.data.buildables) ? result.data.buildables : seed.buildables,
        shipUpgrades: Array.isArray(result.data.shipUpgrades) ? result.data.shipUpgrades : seed.shipUpgrades,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON payload.',
    };
  }
}
