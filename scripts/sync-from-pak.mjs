#!/usr/bin/env node
/**
 * Overlay changed schema-valid fields and new rows from extracted values/*.json
 * onto items.json and buildings.json when the game pak moves ahead of paldb.cc.
 * Preserves existing enum prefixes (EEnum::Value), "None" sentinels, and soft-object
 * path wrappers so diffs reflect real value changes instead of format churn.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { latestSchemaDir } from './lib/version-sources.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_DIR = latestSchemaDir(ROOT);
const BUILDING_ENUM_PREFIX = {
  TypeA: 'EPalBuildObjectTypeA::',
  TypeB: 'EPalBuildObjectTypeB::',
};

function readJson(relPath) {
  return JSON.parse(readFileSync(join(ROOT, relPath), 'utf8'));
}

function writeJson(relPath, data) {
  writeFileSync(join(ROOT, relPath), JSON.stringify(data, null, 1) + '\n', 'utf8');
}

function schemaProps(tableName) {
  const schema = JSON.parse(readFileSync(join(SCHEMA_DIR, `${tableName}.schema.json`), 'utf8'));
  return new Set(Object.keys(schema.properties || {}).filter((k) => k !== '$Filters'));
}

function normalizeAgainstExisting(field, existing, incoming, enumPrefixes) {
  if (existing === incoming) return { same: true, value: existing };
  if (existing === 'None' && incoming === '') return { same: true, value: existing };
  if (
    existing &&
    typeof existing === 'object' &&
    typeof incoming === 'string' &&
    'AssetPathName' in existing
  ) {
    if (existing.AssetPathName === incoming) return { same: true, value: existing };
    if (existing.AssetPathName === 'None' && incoming === '') return { same: true, value: existing };
    return { same: false, value: { ...existing, AssetPathName: incoming } };
  }
  if (typeof existing === 'string' && typeof incoming === 'string' && existing.includes('::') && !incoming.includes('::')) {
    const prefix = existing.slice(0, existing.indexOf('::') + 2);
    const wrapped = prefix + incoming;
    return { same: existing === wrapped, value: wrapped };
  }
  if (enumPrefixes && field in enumPrefixes && typeof incoming === 'string' && incoming && !incoming.includes('::')) {
    const wrapped = enumPrefixes[field] + incoming;
    return { same: existing === wrapped, value: wrapped };
  }
  if (typeof existing === 'object' && typeof incoming === 'object' && existing !== null && incoming !== null) {
    return { same: JSON.stringify(existing) === JSON.stringify(incoming), value: incoming };
  }
  return { same: false, value: incoming };
}

function overlayRowFields(targetRow, pakRow, allowedFields, options = {}) {
  const { addMissing = false, enumPrefixes = null } = options;
  const changed = [];
  for (const field of Object.keys(pakRow)) {
    if (!allowedFields.has(field)) continue;
    const incoming = pakRow[field];
    if (incoming === undefined) continue;
    if (!(field in targetRow)) {
      if (!addMissing) continue;
      const value =
        enumPrefixes && field in enumPrefixes && typeof incoming === 'string' && incoming && !incoming.includes('::')
          ? enumPrefixes[field] + incoming
          : incoming;
      targetRow[field] = value;
      changed.push(field);
      continue;
    }
    const { same, value } = normalizeAgainstExisting(field, targetRow[field], incoming, enumPrefixes);
    if (!same) {
      targetRow[field] = value;
      changed.push(field);
    }
  }
  return changed;
}

function syncItems(gameVersion, gameDate, steamBuildId) {
  const itemsDoc = readJson('items.json');
  const pakItems = readJson('values/DT_ItemDataTable.json');
  const allowed = schemaProps('DT_ItemDataTable');
  const items = itemsDoc.items || {};
  const sources = itemsDoc.fieldSources || {};

  let updatedRows = 0;
  let updatedFields = 0;
  let addedRows = 0;

  for (const [rowName, pakRow] of Object.entries(pakItems)) {
    if (rowName.startsWith('_')) continue;
    if (rowName in items) {
      const changed = overlayRowFields(items[rowName], pakRow, allowed, { addMissing: false });
      if (changed.length) {
        updatedRows++;
        updatedFields += changed.length;
        const entry = sources[rowName] || { paldb: [], pak: [] };
        const merged = new Set([...(entry.pak || []), ...changed]);
        entry.pak = [...merged].sort();
        sources[rowName] = entry;
      }
    } else {
      const created = {};
      const addedKeys = overlayRowFields(created, pakRow, allowed, { addMissing: true });
      if (addedKeys.length) {
        items[rowName] = created;
        sources[rowName] = { paldb: [], pak: addedKeys.sort() };
        addedRows++;
      }
    }
  }

  itemsDoc.items = items;
  itemsDoc.fieldSources = sources;
  itemsDoc.count = Object.keys(items).length;
  itemsDoc.note =
    `Per-item row VALUES (ItemActorClass etc.) for asset reuse in PalSchema mods. Base scraped from paldb.cc (v1.0.5, 2026-09-15); changed fields and new rows synced from the Palworld ${gameVersion} cooked pak (Steam build ${steamBuildId}, ${gameDate}) while paldb.cc remains v1.0.5. Fields paldb.cc does not render are filled from the Jan-2024 paldex dump where available. Rows are internal Codes (e.g. SFHelmet = Hexolite Helmet).`;
  itemsDoc._provenance = {
    ...(itemsDoc._provenance || {}),
    gameVersion,
    gameVersionDate: gameDate,
    valuesCurrent: true,
    rowCount: itemsDoc.count,
    pakOverlay: `Synced changed fields and new rows from Palworld ${gameVersion} cooked pak (Steam build ${steamBuildId}) while paldb.cc footer remains v1.0.5`,
  };
  writeJson('items.json', itemsDoc);
  return { count: itemsDoc.count, updatedRows, updatedFields, addedRows };
}

function syncBuildings(gameVersion, gameDate, steamBuildId) {
  const bldgDoc = readJson('buildings.json');
  const tables = [
    ['DT_MapObjectMasterDataTable', readJson('values/DT_MapObjectMasterDataTable.json'), schemaProps('DT_MapObjectMasterDataTable')],
    ['DT_BuildObjectDataTable', readJson('values/DT_BuildObjectDataTable.json'), schemaProps('DT_BuildObjectDataTable')],
  ];
  const buildings = bldgDoc.buildings || {};
  let updatedRows = 0;
  let updatedFields = 0;

  for (const [code, row] of Object.entries(buildings)) {
    row.tables = row.tables || {};
    let rowChanged = false;
    for (const [tableName, pakTable, allowed] of tables) {
      const pakRow = pakTable[code];
      if (!pakRow) continue;
      row.tables[tableName] = row.tables[tableName] || {};
      const changed = overlayRowFields(row.tables[tableName], pakRow, allowed, {
        addMissing: false,
        enumPrefixes: tableName === 'DT_BuildObjectDataTable' ? BUILDING_ENUM_PREFIX : null,
      });
      if (changed.length) {
        updatedFields += changed.length;
        rowChanged = true;
      }
    }
    if (rowChanged) updatedRows++;
  }

  bldgDoc.buildings = buildings;
  bldgDoc._provenance = {
    ...(bldgDoc._provenance || {}),
    gameVersion,
    gameVersionDate: gameDate,
    valuesCurrent: true,
    rowCount: Object.keys(buildings).length,
    pakOverlay: `Synced changed DataTable fields from Palworld ${gameVersion} cooked pak (Steam build ${steamBuildId}) while paldb.cc footer remains v1.0.5`,
  };
  writeJson('buildings.json', bldgDoc);
  return { count: Object.keys(buildings).length, updatedRows, updatedFields };
}

function main() {
  const idx = readJson('values/index.json');
  const versions = readJson('versions.json');
  const aliasKeys = Object.keys(versions.aliases || {});
  const gameVersion = aliasKeys[aliasKeys.length - 1] || idx.gameVersion || '1.1.1';
  const gameDate = idx.generatedAt || new Date().toISOString().slice(0, 10);
  const steamBuildId = idx.source?.steamBuildId || 'unknown';

  const itemRes = syncItems(gameVersion, gameDate, steamBuildId);
  const bldgRes = syncBuildings(gameVersion, gameDate, steamBuildId);
  console.log(
    `sync-from-pak (Palworld ${gameVersion}, build ${steamBuildId}): ` +
      `items=${itemRes.count} (updated=${itemRes.updatedRows} rows/${itemRes.updatedFields} fields, added=${itemRes.addedRows}); ` +
      `buildings=${bldgRes.count} (updated=${bldgRes.updatedRows} rows/${bldgRes.updatedFields} fields)`
  );
}

main();
