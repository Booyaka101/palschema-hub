#!/usr/bin/env node
/**
 * extract-tables.mjs — read current row VALUES for every registry table
 * straight out of the game's own cooked DataTables.
 *
 * Maintainer tooling, not something an installer of palschema-validate needs:
 * the registry ships the extracted JSON. It needs a local Palworld install and
 * a Rust toolchain (once, to build tools/ooz-decompress — Palworld statically
 * links Oodle and ships no redistributable oo2core, so decompression uses the
 * pure-Rust oozextract crate).
 *
 * Values are DERIVED DATA: field names/types come from the published schemas,
 * and only numbers and identifiers are written out. No game asset is copied.
 *
 * Run: node scripts/extract-tables.mjs [--game <dir>] [--usmap <file>]
 *                                      [--out values] [--only DT_Foo,DT_Bar]
 *                                      [--baseline <values-dir>] [--infer-report <file>]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPak } from './lib/pak.mjs';
import { parseUsmap, structSchema } from './lib/usmap.mjs';
import { diffTableExtraction, PROVISIONAL_BINARY_CAVEAT, readDataTable } from './lib/uasset.mjs';
import { latestSchemaDir } from './lib/version-sources.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Build one values/index.json table entry, explicitly flagging any provisional inferred slots. */
export function buildExtractionTableEntry(table, rowStruct, assetPath, result) {
  const publicSlots = (result.inferredSlots || []).map(({ activeRowKeys: _omit, ...slot }) => slot);
  return {
    table,
    rowStruct,
    rows: result.count,
    ...(result.unmapped ? { unmappedTrailingProperty: result.unmapped } : {}),
    ...(publicSlots.length ? { provisionalInferredSlots: publicSlots } : {}),
    assetPath: assetPath.endsWith('.uasset') ? assetPath : `${assetPath}.uasset`,
  };
}

/** Assemble a standalone differential binary inference report (always provisional, never authoritative). */
export function buildProvisionalInferenceReport(tableDiffs, meta = {}) {
  return {
    provisional: true,
    authoritative: false,
    reconciliationStatus: 'unreconciled-binary-inference',
    requiresReconciliationWith: 'UE4SS 4.0.0 reflection headers or updated Mappings.usmap',
    caveat: PROVISIONAL_BINARY_CAVEAT,
    generatedAt: meta.generatedAt ?? new Date().toISOString(),
    gameVersion: meta.gameVersion ?? null,
    steamBuildId: meta.steamBuildId ?? null,
    usmapVersion: meta.usmapVersion ?? null,
    tablesWithProvisionalSlots: tableDiffs.length,
    totalProvisionalSlots: tableDiffs.reduce((n, t) => n + (t.provisionalSlots?.length ?? 0), 0),
    tables: tableDiffs,
  };
}

function runCli() {
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};

const DEFAULT_GAMES = [
  'D:/SteamLibrary/steamapps/common/Palworld',
  'C:/Program Files (x86)/Steam/steamapps/common/Palworld',
];
const gameDir = flag('--game', DEFAULT_GAMES.find((d) => existsSync(join(d, 'Pal/Content/Paks/Pal-Windows.pak'))));
const usmapPath = flag('--usmap', 'D:/tmp/palworld-export/Mappings.usmap');
const outDir = join(ROOT, flag('--out', 'values'));
const baselineDir = flag('--baseline') ? resolve(ROOT, flag('--baseline')) : null;
const inferReportPath = flag('--infer-report') ? resolve(ROOT, flag('--infer-report')) : null;
const only = flag('--only') ? new Set(flag('--only').split(',')) : null;

function fail(message, hint) {
  console.error(`extract-tables: ${message}`);
  if (hint) console.error(`  ${hint}`);
  process.exit(1);
}

// Palworld's Steam app id. A Steam install of `.../steamapps/common/Palworld`
// keeps its manifest two directories up; a non-Steam copy (or a Steam library
// laid out unusually) has none, and that is a warning rather than a failure —
// the pak stat below is still recorded either way.
const STEAM_APP_ID = '1623730';
function readSteamManifest(dir) {
  const acfPath = join(dir, '..', '..', `appmanifest_${STEAM_APP_ID}.acf`);
  if (!existsSync(acfPath)) return null;
  const text = readFileSync(acfPath, 'utf8');
  const field = (name) => text.match(new RegExp(`"${name}"\\s+"([^"]*)"`))?.[1];
  const buildid = field('buildid');
  const stateFlags = field('StateFlags');
  if (!buildid) return null;
  // StateFlags 4 is "fully installed"; anything else (6 = updating, 1030 =
  // update-and-verify, ...) means the pak may be a half-applied patch.
  return { buildid, stateFlags: stateFlags ?? null, updating: stateFlags != null && stateFlags !== '4' };
}

if (!gameDir) fail('no Palworld install found', 'pass --game <dir> pointing at the folder containing Pal/Content/Paks');
const pakPath = join(gameDir, 'Pal/Content/Paks/Pal-Windows.pak');
if (!existsSync(pakPath)) fail(`no pak at ${pakPath}`, 'pass --game <dir>');
if (!existsSync(usmapPath)) {
  fail(`no mappings file at ${usmapPath}`,
    'cooked packages carry no property names; pass --usmap <Mappings.usmap>');
}

// The Oodle helper is built on demand so a clone does not need Rust until it
// actually extracts.
const toolDir = join(ROOT, 'tools', 'ooz-decompress');
const exeName = process.platform === 'win32' ? 'ooz-decompress.exe' : 'ooz-decompress';
const exePath = join(toolDir, 'target', 'release', exeName);
if (!existsSync(exePath)) {
  console.log('  building tools/ooz-decompress (one time)...');
  try {
    execFileSync('cargo', ['build', '--release'], { cwd: toolDir, stdio: 'inherit', shell: process.platform === 'win32' });
  } catch {
    fail('could not build tools/ooz-decompress', 'install Rust (https://rustup.rs) — it is only needed to extract, not to use the registry');
  }
}

const usmap = parseUsmap(usmapPath);
// Schemas are looked up by struct name, tolerating the leading F the SDK headers
// use (FPalFieldLotteryName) which the mappings drop.
const schemaCache = new Map();
const schemaFor = (name) => {
  if (schemaCache.has(name)) return schemaCache.get(name);
  let s = structSchema(usmap, name);
  if (!s.size && name.startsWith('F')) s = structSchema(usmap, name.slice(1));
  schemaCache.set(name, s);
  return s;
};
const pak = openPak(pakPath);
console.log(`pak v${pak.footer.version}: ${pak.numEntries} entries · usmap v${usmap.version}: ${usmap.structs.size} structs`);

const pakStat = statSync(pakPath);
const steam = readSteamManifest(gameDir);
if (!steam) {
  console.warn('  ! no Steam appmanifest found next to --game; index.json will record the pak stat only, no build id');
} else if (steam.updating) {
  console.warn(`  ! Steam reports this install mid-update (StateFlags ${steam.stateFlags}) — the pak may not match buildid ${steam.buildid}`);
}

// Every published schema records the UE row struct it was derived from, so the
// registry itself says which struct to read each table with.
const schemaDir = latestSchemaDir(ROOT);
const tables = [];
for (const file of readdirSync(schemaDir)) {
  if (!file.startsWith('DT_') || !file.endsWith('.schema.json')) continue;
  const table = file.slice(0, -'.schema.json'.length);
  if (only && !only.has(table)) continue;
  const schema = JSON.parse(readFileSync(join(schemaDir, file), 'utf8'));
  const rowStruct = /rowStruct=([A-Za-z0-9_]+)/.exec(schema.$comment ?? '')?.[1];
  if (!rowStruct) { console.warn(`  ! ${table}: schema records no rowStruct — skipped`); continue; }
  tables.push({ table, rowStruct });
}

// Locate each table's asset in the pak by name.
const byName = new Map();
for (const p of pak.paths()) {
  const file = p.slice(p.lastIndexOf('/') + 1);
  if (file.endsWith('.uasset')) byName.set(file.slice(0, -'.uasset'.length), p.slice(0, -'.uasset'.length));
}

const staging = mkdtempSync(join(tmpdir(), 'psh-extract-'));
const jobs = [];
const planned = [];
for (const t of tables) {
  const base = byName.get(t.table);
  if (!base) { console.warn(`  ! ${t.table}: not present in the pak — skipped`); continue; }
  const uasset = pak.entry(`${base}.uasset`);
  const uexp = pak.entry(`${base}.uexp`);
  if (!uasset || !uexp) { console.warn(`  ! ${t.table}: missing .uasset/.uexp entry — skipped`); continue; }
  const paths = { uasset: join(staging, `${t.table}.uasset`), uexp: join(staging, `${t.table}.uexp`) };
  for (const [kind, entry] of [['uasset', uasset], ['uexp', uexp]]) {
    if (entry.method === 0) writeFileSync(paths[kind], pak.readStored(entry));
    else jobs.push(`FILE ${paths[kind]}`, ...pak.blocksFor(entry).map((b) => b.join(' ')));
  }
  planned.push({ ...t, paths, assetPath: base });
}

if (jobs.length) {
  const jobFile = join(staging, 'jobs.txt');
  writeFileSync(jobFile, jobs.join('\n') + '\n');
  execFileSync(exePath, [pakPath, jobFile], { stdio: ['ignore', 'ignore', 'inherit'] });
}

/**
 * Tables that do not extract today, with the reason. Kept as a ratchet rather
 * than a silent skip: anything failing OUTSIDE this list is a regression and
 * exits non-zero, and a table listed here that starts working should be removed.
 */
const KNOWN_UNSUPPORTED = {
  DT_TechnologyIconData: 'row struct FPalTechnologyIconData is absent from the mappings file',
  DT_TechnologyRecipeUnlock: 'row layout does not match the mapped struct (4 unaccounted bytes before the first value)',
  DT_MapObjectAssignData: 'row layout does not match the mapped struct',
  DT_PalDropItem: 'Palworld 1.1.1 inserted fields mid-struct in PalDropItemDatabaseRow beyond the 1.0 Mappings.usmap (awaiting 1.1.1 usmap or SDK regeneration)',
  DT_PassiveSkill_Main: 'Palworld 1.1.1 expanded PalPassiveSkillDatabaseRow from 38 to 40 properties with mid-struct insertions before SortKeyJP (awaiting 1.1.1 usmap or SDK regeneration)',
};

mkdirSync(outDir, { recursive: true });
const index = [];
const tableDiffs = [];
const failures = [];
const expected = [];
function record(table, message) {
  if (table in KNOWN_UNSUPPORTED) {
    expected.push(`${table}: ${KNOWN_UNSUPPORTED[table]}`);
    console.warn(`  - ${table.padEnd(38)} not supported (${KNOWN_UNSUPPORTED[table]})`);
  } else {
    failures.push(`${table}: ${message}`);
    console.error(`  ✗ ${table.padEnd(38)} ${message}`);
  }
}
for (const t of planned) {
  const schema = schemaFor(t.rowStruct);
  if (!schema.size) { record(t.table, `struct ${t.rowStruct} absent from the mappings`); continue; }
  try {
    const result = readDataTable(t.paths.uasset, t.paths.uexp, schema, usmap, schemaFor);
    writeFileSync(join(outDir, `${t.table}.json`), JSON.stringify(result.rows, null, 1) + '\n');
    index.push(buildExtractionTableEntry(t.table, t.rowStruct, t.assetPath, result));
    if (result.inferredSlots.length) {
      let baselineRows = null;
      if (baselineDir) {
        const bp = join(baselineDir, `${t.table}.json`);
        if (existsSync(bp)) baselineRows = JSON.parse(readFileSync(bp, 'utf8'));
      }
      tableDiffs.push(diffTableExtraction(baselineRows, result, { table: t.table, rowStruct: t.rowStruct }));
    }
    const extra = result.inferredSlots.length
      ? `  + [PROVISIONAL] ${result.inferredSlots.length} unmapped slot(s): ` +
        result.inferredSlots
          .map((s) => `#${s.index} (${s.nonZeroRows ? `${s.encoding}:${s.byteSize ?? 'var'}B, ${s.nonZeroRows} rows, candidates: ${s.candidateTypes.join('/')}` : 'never serialized'})`)
          .join('; ') +
        ' [reconcile against UE4SS 4.0.0 headers]'
      : '';
    console.log(`  ✓ ${t.table.padEnd(38)} ${String(result.count).padStart(5)} rows${extra}`);
  } catch (e) {
    record(t.table, e.message);
  }
}

index.sort((a, b) => a.table.localeCompare(b.table));
const gameVersion = JSON.parse(readFileSync(join(ROOT, 'items.json'), 'utf8'))._provenance?.gameVersion ?? null;
writeFileSync(join(outDir, 'index.json'), JSON.stringify({
  $comment:
    'Current row VALUES for every registry table, read from the game\'s own cooked DataTables by ' +
    'scripts/extract-tables.mjs. Derived data only (numbers and identifiers); no game asset is redistributed. ' +
    'Field names and types are the published schemas in schemas/v1.0.',
  gameVersion,
  usmapVersion: usmap.version,
  pakVersion: pak.footer.version,
  generatedAt: new Date().toISOString().slice(0, 10),
  // What was actually read, so a stale extraction shows up in the diff instead
  // of being invisible (#58). pakSize/pakMtime are the install-agnostic signal;
  // steamBuildId/steamStateFlags are the stronger one and null off-Steam.
  source: {
    pakSize: pakStat.size,
    pakMtime: pakStat.mtime.toISOString(),
    steamBuildId: steam?.buildid ?? null,
    steamStateFlags: steam?.stateFlags ?? null,
  },
  unsupported: Object.fromEntries(Object.entries(KNOWN_UNSUPPORTED).map(([t, why]) => [t, why])),
  tables: index,
}, null, 1) + '\n');

if (tableDiffs.length && (inferReportPath || baselineDir)) {
  const reportDest = inferReportPath ?? join(outDir, 'provisional-inference.json');
  const report = buildProvisionalInferenceReport(tableDiffs, {
    gameVersion,
    steamBuildId: steam?.buildid ?? null,
    usmapVersion: usmap.version,
  });
  mkdirSync(dirname(reportDest), { recursive: true });
  writeFileSync(reportDest, JSON.stringify(report, null, 2) + '\n');
  console.log(`\nProvisional binary inference report written to ${reportDest} (${report.totalProvisionalSlots} provisional slot(s); reconcile against UE4SS 4.0.0 headers).`);
}

rmSync(staging, { recursive: true, force: true });
console.log(`\n${index.length} table(s) written to ${outDir}, ${index.reduce((n, t) => n + t.rows, 0)} rows total`);
if (failures.length) {
  console.error(`\n${failures.length} table(s) failed:`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) runCli();
