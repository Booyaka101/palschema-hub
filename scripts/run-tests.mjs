#!/usr/bin/env node
/**
 * run-tests.mjs — portable acceptance-test runner (works on Windows cmd & Unix).
 * Asserts: index.json valid w/ >=10 tables; valid-mod passes (0); invalid-mod fails (1).
 *
 * --allow-stale-values  do not fail the run when the shipped value lanes are
 *   behind versions.json. An alias bump adds a game label the extraction cannot
 *   have run for yet, so that one invariant is knowingly broken between the bump
 *   and the extraction; refresh-items passes this so a real regression in the
 *   same run is still the only thing that turns the job red.
 */
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { cmpVersions, registryNewest } from './lib/version-sources.mjs';
import { diffTableExtraction, readDataTable } from './lib/uasset.mjs';
import { buildExtractionTableEntry, buildProvisionalInferenceReport } from './extract-tables.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const node = process.execPath;
let failures = 0;
const allowStaleValues = process.argv.includes('--allow-stale-values');

// Anchors for everything below that would otherwise hardcode a sha or a label.
const versionsInfo = JSON.parse(readFileSync(join(ROOT, 'versions.json'), 'utf8'));
const headSha = versionsInfo.sdkHead.commit;

function assert(label, ok, why = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${why ? `  (${why})` : ''}`);
  if (!ok) failures++;
}

function run(label, args, expectCode, expectOutput, env) {
  const r = spawnSync(node, args, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env } });
  const code = r.status;
  let ok = code === expectCode;
  let why = `exit ${code}, expected ${expectCode}`;
  if (ok && expectOutput && !(r.stdout + r.stderr).includes(expectOutput)) {
    ok = false;
    why = `output missing "${expectOutput}"`;
  }
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}  (${why})`);
  if (!ok) {
    failures++;
    if (r.stdout) console.log(r.stdout.split('\n').map((l) => '      ' + l).join('\n'));
    if (r.stderr) console.log(r.stderr);
  }
  return r;
}

const validate = (target) => ['cli/dist/index.js', '--version', '1.0', '--registry', '.', target];

console.log('palschema-hub acceptance tests\n');
run('index.json valid & >=10 tables', ['scripts/check-index.mjs'], 0, 'table note(s)');
// table-notes.json is hand-edited and baked into index.json by build-index.mjs;
// these prove a note that was never rebuilt, or one naming a table nobody ships,
// fails the build instead of silently going missing from the browser.
run('table notes: edited-but-not-rebuilt fixture fails, naming the rebuild',
  ['scripts/check-index.mjs', 'tests/table-notes-stale-fixture.json'], 1, 'npm run index');
run('table notes: note for a nonexistent table fails, naming it',
  ['scripts/check-index.mjs', 'tests/table-notes-orphan-fixture.json'], 1, 'DT_TableThatDoesNotExist');
run('tests/valid-mod.json passes',   validate('tests/valid-mod.json'), 0);
run('tests/invalid-mod.json fails',  validate('tests/invalid-mod.json'), 1);
run('tests/example-chikipi.jsonc passes', validate('tests/example-chikipi.jsonc'), 0);

// Real public mods (see tests/real-mods/SOURCES.md for provenance). Known-good mods
// must stay warning-free — an unknown-key false positive here is the staleness
// failure mode this release exists to remove.
run('real mod: Palvolve passes clean, zero unknown-key warnings',
  validate('tests/real-mods/palvolve'), 0, '0 unknown-key warnings');
run('real mod: Unlimited Buildings passes clean', validate('tests/real-mods/unlimited-buildings'), 0, '0 unknown-key warnings');
run('real mod: Old School Loot passes clean (8 files, no unresolved tables)',
  validate('tests/real-mods/palschemafied-old-school-loot'), 0, '0 unknown-key warnings');
// (0.4.0, PalSchema#134 semantics: a stale-but-real field is a WARNING now — the
// run no longer fails, but it still names RedialIndex. --strict restores the gate.)
run('real mod: Accessory Condenser reports stale RedialIndex as a warning, exit 0',
  validate('tests/real-mods/accessory-condenser'), 0, 'unknown field "RedialIndex"');
run('real mod: Accessory Condenser fails under --strict (CI mode)',
  [...validate('tests/real-mods/accessory-condenser'), '--strict'], 1, 'unknown field "RedialIndex"');
run('broken real mod: typo\'d field name -> typed error',
  validate('tests/real-mods-broken/unlimited-buildings-broken.json'), 1, 'unknown field "InstallMaxNumInBaseCampp"');
run('broken real mod: wrong type -> typed error',
  validate('tests/real-mods-broken/unlimited-buildings-broken.json'), 1, 'must be integer');

// PalSchema array-wrapper forms: valid rows pass, typos yield ONE precise error each.
run('array wrapper: typo\'d "Itemss" -> precise error',
  validate('tests/wrapper-typo.json'), 1, 'unknown key "Itemss"');
run('array wrapper: bad Action value -> precise error',
  validate('tests/wrapper-typo.json'), 1, 'allowed values');

// SDK-only table (DT_FieldLotteryNameDataTable derived from headers, no paldex source):
// the real Old School Loot rows validate for real (asserted clean above); a slot the
// struct doesn't have (only 1..15) is warned, and --strict promotes it to exit 1.
run('SDK-only table: nonexistent lottery slot -> flagged, exit 1 under --strict',
  [...validate('tests/real-mods-broken/fieldlottery-broken.json'), '--strict'], 1, 'unknown field "ItemSlot16_ProbabilityPercent"');

// 0.4.0 unknown-key warnings (Okaetsu/PalSchema#134 semantics): warn + suggest,
// never reject; pseudo-keys stay silent; --strict is the CI gate.
run('unknown key: case-only typo warns with did-you-mean, exit 0',
  validate('tests/fixtures/unknown-keys.json'), 0,
  'WARN tests/fixtures/unknown-keys.json:Lamball unknown field "rarity" — did you mean "Rarity"?');
run('unknown key: invented field warns with NO suggestion',
  validate('tests/fixtures/unknown-keys.json'), 0,
  'unknown field "DefinitelyNotARealPalField"\n');
run('unknown key: summary counts warnings, run still succeeds',
  validate('tests/fixtures/unknown-keys.json'), 0, '1 file validated, 0 errors, 2 unknown-key warnings');
run('pseudo-keys: $Filters + {"Action":"Clear","Items":[...]} wrapper stay silent',
  validate('tests/fixtures/pseudo-keys.json'), 0, '1 file validated, 0 errors, 0 unknown-key warnings');
run('--strict promotes unknown-key warnings to errors, exit 1',
  [...validate('tests/fixtures/unknown-keys.json'), '--strict'], 1, '1 file validated, 2 errors (strict), 0 warnings');

// 0.8.0: PalSchema 0.6.3/0.6.4 loader tracking. Pal- and item-loader files are
// first-class targets, loader-implemented keys come from structs/loader-overlay.json
// (read off PalSchema's source), and --palschema-version gates keys newer than the
// targeted release. The worked example: a new pal carrying RanchActionData (PR #143).
const noVersion = (target, ...extra) => ['cli/dist/index.js', '--registry', '.', target, ...extra];

run('ranch mod: no flags -> newest known version, exit 0, zero warnings',
  noVersion('tests/fixtures/ranch-new-pal.json'), 0, '1 file validated, 0 errors, 0 unknown-key warnings');
run('ranch mod: no flags defaults to the newest known Palworld version',
  noVersion('tests/fixtures/ranch-new-pal.json'), 0, 'validating against Palworld 1.0 schemas');
const ranch063 = run('ranch mod: --palschema-version 0.6.3 -> requires PalSchema >= 0.6.4, naming the key',
  noVersion('tests/fixtures/ranch-new-pal.json', '--palschema-version', '0.6.3'), 0,
  '"RanchActionData" requires PalSchema >= 0.6.4');
assert('0.6.3 report links PR #143', /github\.com\/Okaetsu\/PalSchema\/pull\/143/.test(ranch063.stdout + ranch063.stderr));
assert('0.6.3 report is NOT the generic unknown-field message',
  !(ranch063.stdout + ranch063.stderr).includes('unknown field "RanchActionData"'));
run('ranch mod as .jsonc: identical no-flags behavior (PalSchema PR #139)',
  noVersion('tests/fixtures/ranch-new-pal.jsonc'), 0, '1 file validated, 0 errors, 0 unknown-key warnings');
run('ranch mod as .jsonc: identical --palschema-version 0.6.3 behavior',
  noVersion('tests/fixtures/ranch-new-pal.jsonc', '--palschema-version', '0.6.3'), 0,
  '"RanchActionData" requires PalSchema >= 0.6.4');
run('ranch mod: --palschema-version 0.6.3 --strict promotes the gate to exit 1',
  noVersion('tests/fixtures/ranch-new-pal.json', '--palschema-version', '0.6.3', '--strict'), 1,
  'requires PalSchema >= 0.6.4');
run('unknown --palschema-version fails loudly instead of silently defaulting',
  noVersion('tests/fixtures/ranch-new-pal.json', '--palschema-version', '0.9.9'), 1,
  'unknown PalSchema version "0.9.9"');
run('--palschema-version 0.6.73 surfaces its UE4SS 4.0.0 requirement',
  noVersion('tests/fixtures/ranch-new-pal.json', '--palschema-version', '0.6.73'), 0,
  'targeting PalSchema 0.6.73 (requires UE4SS 4.0.0)');
run('--palschema-version 0.6.71 surfaces UE4SS commit 2281fa31',
  noVersion('tests/fixtures/ranch-new-pal.json', '--palschema-version', '0.6.71'), 0,
  'targeting PalSchema 0.6.71 (requires UE4SS commit 2281fa31)');
run('--check-ue4ss prints the recorded PalSchema -> UE4SS matrix',
  ['cli/dist/index.js', '--registry', '.', '--check-ue4ss'], 0,
  'current target: PalSchema 0.6.73');
run('--check-ue4ss --palschema-version 0.6.73 reports UE4SS 4.0.0',
  ['cli/dist/index.js', '--registry', '.', '--check-ue4ss', '--palschema-version', '0.6.73'], 0,
  'PalSchema 0.6.73 (2026-12-20): requires UE4SS 4.0.0');
run('--check-ue4ss with unknown --palschema-version exits 1',
  ['cli/dist/index.js', '--registry', '.', '--check-ue4ss', '--palschema-version', '0.9.9'], 1,
  'unknown PalSchema version "0.9.9"');
run('--check-ue4ss rejects --version as mutually exclusive',
  ['cli/dist/index.js', '--registry', '.', '--check-ue4ss', '--version', '1.0'], 1,
  'mutually exclusive');
run('--check-ue4ss rejects file/dir path arguments',
  ['cli/dist/index.js', '--registry', '.', '--check-ue4ss', 'tests/valid-mod.json'], 1,
  'does not accept file or directory paths');

const palsTypo = run('pals-loader typo: warning + did-you-mean, exit 0',
  validate('tests/fixtures/pals/typo.json'), 0, 'unknown field "Tirbe" — did you mean "Tribe"?');
assert('pals-loader typo cites #134 as the reason the game will not catch it',
  (palsTypo.stdout + palsTypo.stderr).includes('Okaetsu/PalSchema#134'));
assert('pals-loader typo: nested RanchActionData key is checked too',
  (palsTypo.stdout + palsTypo.stderr).includes('unknown key "SpawnSocket" (in RanchActionData)'));
const itemsTypo = run('item-loader typo: warning + did-you-mean, exit 0',
  validate('tests/fixtures/items/typo.json'), 0, 'unknown field "Rarty" — did you mean "Rarity"?');
assert('item-loader typo notes that PalSchema 0.6.3+ also warns at load time (#138)',
  (itemsTypo.stdout + itemsTypo.stderr).includes('Okaetsu/PalSchema#138'));
assert('item-loader Recipe object is validated against DT_ItemRecipeDataTable',
  (itemsTypo.stdout + itemsTypo.stderr).includes('unknown key "Material1_Idd" (in Recipe)'));
assert('item-loader null entry (delete syntax) is not flagged',
  (itemsTypo.stdout + itemsTypo.stderr).includes('0 errors'));

run('a UTF-8 BOM (Notepad/PowerShell default) parses fine, as it does in-game',
  validate('tests/fixtures/bom.json'), 0, '1 file validated, 0 errors');
run('raw table file using a pals-loader key gets a loader-mismatch warning',
  validate('tests/fixtures/ranch-raw-mismatch.json'), 0, 'the raw table loader will report Property not found');
run('pals Loot with a bare-integer DropChance is flagged (the loader skips it in game)',
  validate('tests/fixtures/pals/loot-int-dropchance.json'), 0, 'float literal');

// 0.13.0: official Workshop package validation (check-package). Reads only the
// package folder — no registry, no network, no ajv — with the field contract
// verified against Pocketpair's own uploader (Models/ModInfo.cs) and
// docs.palworldgame.com/settings-and-operation/mod (fetched 2026-10-05).
const pkg = (target, ...extra) => ['cli/dist/index.js', 'check-package', target, ...extra];

run('check-package: minimal valid two-rule package -> exit 0, "official package OK: 2 rules validated"',
  pkg('tests/fixtures/packages/valid-two-rules'), 0, 'official package OK: 2 rules validated');
run('check-package: rule lines name the official install root with the PackageName filled in',
  pkg('tests/fixtures/packages/valid-two-rules'), 0, 'rule 2: Paks -> Pal/Content/Paks/~WorkshopMods/MyMod');
run('check-package: ".." in a Target -> exit 1, "rule 2: Destination escapes game directory"',
  pkg('tests/fixtures/packages/escape'), 1, 'rule 2: Destination escapes game directory');
run('check-package: Target missing from the package -> exit 1 naming the path',
  pkg('tests/fixtures/packages/missing-source'), 1, 'rule 2: Source path not found in package: ./Paks/Missing_P.pak');
run('check-package: empty InstallRule array warns and still exits 0',
  pkg('tests/fixtures/packages/empty-rules'), 0, '"InstallRule" is empty — the package would install nothing');
run('check-package: "InstallRules" alias accepted with a warning naming the official key',
  pkg('tests/fixtures/packages/install-rules-alias'), 0, 'the official key is "InstallRule" (singular');
run('check-package: --strict promotes the alias warning to exit 1',
  pkg('tests/fixtures/packages/install-rules-alias', '--strict'), 1, '1 warning (strict)');
run('check-package: unknown rule Type warns, exit 0',
  pkg('tests/fixtures/packages/bad-type'), 0, 'unknown InstallRule Type "Bogus"');
run('check-package: missing PackageName -> exit 1',
  pkg('tests/fixtures/packages/no-package-name'), 1, '"PackageName" is required');
run('check-package: UTF-16 LE (BOM) Info.json decodes with a warning, validates',
  pkg('tests/fixtures/packages/encoding-utf16'), 0, 'UTF-16 LE (BOM) detected');
run('check-package: BOM-less UTF-16 guessed from the byte layout',
  pkg('tests/fixtures/packages/utf16-nobom'), 0, 'without BOM detected');
run('check-package: UTF-8 BOM stripped with a warning',
  pkg('tests/fixtures/packages/encoding-bom'), 0, 'UTF-8 BOM detected');
run('check-package: duplicate PackageNames across a Workshop root -> exit 1, naming both paths',
  pkg('tests/fixtures/packages/workshop-duplicates'), 1, 'duplicate PackageName "SameName"');
run('check-package: nested duplicate PackageName inside one package -> exit 1',
  pkg('tests/fixtures/packages/nested-duplicate'), 1, 'duplicate PackageName "MyMod"');
run('check-package: a UE4SS Lua folder without Info.json explains what it looks like instead',
  pkg('tests/fixtures/packages/not-a-package'), 1, 'looks like a UE4SS Lua mod');
run('check-package: a nonexistent path is a clear error, not a stack trace',
  pkg('tests/fixtures/packages/does-not-exist'), 1, 'path does not exist');
run('check-package: BOTH missing required keys are reported, not just whichever fired first',
  pkg('tests/fixtures/packages/missing-keys'), 1, '"PackageName" is required');
{
  const r = spawnSync(node, pkg('tests/fixtures/packages/missing-keys'), { cwd: ROOT, encoding: 'utf8' });
  const out = r.stdout + r.stderr;
  assert('check-package: missing-keys also reports the InstallRule requirement', out.includes('"InstallRule" is required'));
  assert('check-package: missing-keys notes the absent Version', out.includes('"Version" is absent'));
  assert('check-package: missing-keys warns about the declared-but-missing Thumbnail', out.includes('Thumbnail not found in package: thumb.png'));
}
run('check-package: drive-letter / absolute Targets get a package-relative error, not "not found"',
  pkg('tests/fixtures/packages/absolute-target'), 1, 'must be a package-relative path');
run('check-package: nested duplicate PackageName is caught inside a walked Workshop root too',
  pkg('tests/fixtures/packages/workshop-nested'), 1, 'duplicate PackageName "PkgOne"');
run('check-package: ConfigOverrides matching is case-insensitive on PackageName',
  ['-e', `const {scanOverrides}=require('./cli/dist/package.js');` +
    `const r=scanOverrides('tests/fixtures/packages/game-layout/Mods/ConfigOverrides',['SERVERUITWEAKS','3142718104']);` +
    `const f=r.folders.find(x=>x.name==='ServerUITweaks');` +
    `if(!f||f.kind!=='package-name'){console.error('kind='+(f&&f.kind));process.exit(1);}` +
    `console.log('case-insensitive override match OK');`], 0, 'case-insensitive override match OK');
run('check-package: Dependencies are surfaced as a note naming the packages',
  pkg('tests/fixtures/packages/install-rules-alias'), 0, 'depends on: DependencyMod');
{
  const mrDir = mkdtempSync(join(tmpdir(), 'psv-minrev-'));
  try {
    mkdirSync(join(mrDir, 'Scripts'));
    writeFileSync(join(mrDir, 'Info.json'), JSON.stringify({
      PackageName: 'BadMetaMod',
      MinRevision: '123',
      Dependencies: [123],
      InstallRule: [{ Type: 'Lua', Targets: ['./Scripts'] }],
    }));
    const mr = run('check-package: non-integer MinRevision fails with an error',
      pkg(mrDir), 1, '"MinRevision" must be an integer');
    assert('check-package: malformed Dependencies emits a warning',
      (mr.stdout + mr.stderr).includes('WARN "Dependencies" should be an array of non-empty PackageName strings'));
  } finally {
    rmSync(mrDir, { recursive: true, force: true });
  }
}
{
  const good = run('check-package --json: valid package exits 0 with JSON only on stdout',
    [...pkg('tests/fixtures/packages/valid-two-rules'), '--json'], 0);
  let out = null;
  try {
    out = JSON.parse(good.stdout);
  } catch {
    // flagged by the asserts below
  }
  assert('check-package --json: packages[0] carries the structured fields',
    !!out && out.summary.errors === 0 && out.packages[0].packageName === 'MyMod' &&
    out.packages[0].rules === 2 && out.packages[0].serverRules === 1 &&
    Array.isArray(out.packages[0].errors) && out.configOverrides.length === 0);
  const bad = run('check-package --json: the escape fixture reports one error in the summary',
    [...pkg('tests/fixtures/packages/escape'), '--json'], 1);
  const badOut = JSON.parse(bad.stdout);
  assert('check-package --json: escape error is named in packages[0].errors',
    badOut.summary.errors === 1 && badOut.packages[0].errors[0].includes('rule 2: Destination escapes game directory'));
  const withOverrides = run('check-package --json: ConfigOverrides land in configOverrides[]',
    [...pkg('tests/fixtures/packages/game-layout/Mods/Workshop/3142718104'), '--json'], 0);
  const ov = JSON.parse(withOverrides.stdout);
  assert('check-package --json: override folders are structured with kinds',
    ov.configOverrides.length === 1 && ov.configOverrides[0].folders.length === 3 &&
    ov.configOverrides[0].folders.some((f) => f.kind === 'workshop-id') &&
    ov.palModSettings === null);
}
run('check-package: ConfigOverrides by numeric Workshop ID parses its JSON',
  pkg('tests/fixtures/packages/game-layout/Mods/Workshop/3142718104'), 0,
  'ConfigOverrides/3142718104 (Workshop ID): 1 JSON file(s) parsed');
run('check-package: ConfigOverrides by PackageName parses too',
  pkg('tests/fixtures/packages/game-layout/Mods/Workshop/3142718104'), 0,
  'ConfigOverrides/ServerUITweaks (PackageName): 1 JSON file(s) parsed');
run('check-package: an unknown ConfigOverrides folder is an informational note only, exit 0',
  pkg('tests/fixtures/packages/game-layout/Mods/Workshop/3142718104'), 0,
  'ConfigOverrides/UnknownMod matches no scanned PackageName and is not a numeric Workshop ID');
run('check-package: broken JSON in a ConfigOverrides folder -> exit 1',
  pkg('tests/fixtures/packages/game-layout-broken/Mods/Workshop/3142718104'), 1, 'not valid JSON');
run('check-package: pointing at the whole game dir finds Mods/Workshop packages (depth-bounded walk)',
  pkg('tests/fixtures/packages/game-layout'), 0, 'official package OK: 2 rules validated');
{
  // The clean layout's ini lists exactly this package as enabled — the lint
  // must say nothing rather than restate what is already correct.
  const r = run('check-package: a correctly-enabled package stays silent about PalModSettings.ini',
    pkg('tests/fixtures/packages/game-layout'), 0, 'official package OK: 2 rules validated');
  assert('check-package: the enabled ini produced no enablement notes',
    !(r.stdout + r.stderr).includes('not enabled') && !(r.stdout + r.stderr).includes('ActiveModList entry'));
}
run('check-package: bGlobalEnableMod=false warns even when the package itself is fine',
  pkg('tests/fixtures/packages/game-layout-unenabled'), 0,
  'bGlobalEnableMod=false — no mods will load');
run('check-package: an unlisted package and a phantom ActiveModList entry are notes, not failures',
  pkg('tests/fixtures/packages/game-layout-unenabled'), 0,
  'ActiveModList entry "SomeOtherMod" matches no scanned package');
run('check-package: a package absent from ActiveModList is noted as present-but-not-enabled',
  pkg('tests/fixtures/packages/game-layout-unenabled'), 0,
  '"ServerUITweaks" is present but not enabled');
run('check-package: a truncated UTF-16 file degrades to a parse error, not a crash',
  pkg('tests/fixtures/packages/truncated-utf16'), 1, 'not valid JSON');
run('check-package: a real PalSchema mod folder (DT_ JSON, no Info.json) is named as PalSchema, not just rejected',
  pkg('tests/real-mods/palvolve'), 1, 'looks like PalSchema');
run('examples/official-mod (the labelled sample) validates clean',
  pkg('examples/official-mod'), 0, 'official package OK: 2 rules validated');
run('examples/palschema-mod.json (the labelled sample) validates clean as PalSchema',
  validate('examples/palschema-mod.json'), 0, '1 file validated, 0 errors');
run('schemas/info-json.schema.json: draft-07, requires PackageName+InstallRule, pins the five official types',
  ['-e', `const s=require('./schemas/info-json.schema.json');` +
    `if(!/draft-07/.test(s.$schema))process.exit(1);` +
    `if(!s.required.includes('PackageName')||!s.required.includes('InstallRule'))process.exit(1);` +
    `const t=s.definitions.installRules.items.properties.Type.enum;` +
    `if(JSON.stringify(t)!==JSON.stringify(['UE4SS','Lua','PalSchema','LogicMods','Paks']))process.exit(1);` +
    `console.log('info-json schema OK');`], 0, 'info-json schema OK');
run('hub: package.html carries the badge, is wired into the index nav, and loads the labelled example',
  ['-e', `const {readFileSync}=require('fs');` +
    `const p=readFileSync('package.html','utf8');` +
    `if(!p.includes('OFFICIAL WORKSHOP PACKAGE')||!p.includes('PALSCHEMA · UE4SS-ERA MOD'))process.exit(1);` +
    `if(!p.includes('./examples/official-mod/Info.json'))process.exit(1);` +
    `if(!readFileSync('index.html','utf8').includes('./package.html'))process.exit(1);` +
    `console.log('package checker page OK');`], 0, 'package checker page OK');

// 0.10.0: upstream PalSchema 0.6.5 items.schema.json constraints, ported around
// its three traps (structs/upstream-constraints.json records each divergence).
// First: upstream's own example mod is the false-positive canary — it carries
// AttackValue, MagazineSize and ItemBaseName (which upstream's schema doesn't
// even declare) plus CorruptionFactor 0.0 / WorkAmount 10.0 that the raw-text
// float check must accept.
const example = run('items: upstream 0.6.5 example mod passes with zero errors and zero warnings',
  validate('tests/fixtures/items/upstream-example-items.json'), 0, '1 file validated, 0 errors, 0 unknown-key warnings');
assert('upstream example mod: no compatibility warnings either',
  !(example.stdout + example.stderr).includes('compatibility warning'));
run('items: IconTexture backreference mismatch -> error naming both parts',
  validate('tests/fixtures/items/icon-backref.json'), 1,
  'the path names "T_Icon_A" but after the dot it says "T_Icon_B"');
run('items: $resource icon path is valid, no version gate (loader feature since PalSchema 0.5.0)',
  validate('tests/fixtures/items/resource-icon.json'), 0, '1 file validated, 0 errors, 0 unknown-key warnings');
const waza = run('items: Weapon entry with WazaID -> misscoped warning naming the declaring class, exit 0',
  validate('tests/fixtures/items/misscoped-waza.json'), 0, '"WazaID" is declared by UPalStaticConsumeItemData');
assert('misscoped warning carries the game-warns-too note (#138)',
  (waza.stdout + waza.stderr).includes('Okaetsu/PalSchema#138'));
run('items: misscoped WazaID fails under --strict',
  [...validate('tests/fixtures/items/misscoped-waza.json'), '--strict'], 1);
run('items: "Weight": 1 -> error demanding a float literal (raw-text check, not ajv)',
  validate('tests/fixtures/items/weight-int.json'), 1, 'must be a float value e.g. 1.0');
run('items: new item (Type present) missing TypeA -> error explaining the add-vs-edit gate',
  validate('tests/fixtures/items/new-item-missing-typea.json'), 1, 'missing required field "TypeA"');
run('items: existing-item patch without Type/TypeA stays valid (required is gated on Type)',
  validate('tests/fixtures/items/edit-patch.json'), 0, '1 file validated, 0 errors, 0 unknown-key warnings');
run('items: Rarity 5 -> out-of-range error (upstream maximum is 4)',
  validate('tests/fixtures/items/rarity-5.json'), 1, 'must be <= 4');
run('items: MaxStackCount 10000 -> duplication warning (prose-only upstream), exit 0',
  validate('tests/fixtures/items/stack-10000.json'), 0, 'the game duplicates items when moving stacks');

// 0.6.5 taught PalSchema three item things at once: bLegalInGame is a recognized
// custom property, Consumables may carry WazaID, and IconTexture accepts a
// $resource import. One fixture uses all three. The "before" half is the point:
// a registry whose item schema does not know those keys warns on a file the game
// loads fine, which is exactly the false positive a regeneration could reintroduce.
run('items: bLegalInGame + WazaID + $resource icon (PalSchema 0.6.5) validate clean',
  validate('tests/fixtures/items/legal-in-game-waza.json'), 0,
  '1 file validated, 0 errors, 0 unknown-key warnings');
{
  const pre = mkdtempSync(join(tmpdir(), 'psv-pre065-'));
  try {
    for (const d of ['schemas', 'structs']) cpSync(join(ROOT, d), join(pre, d), { recursive: true });
    cpSync(join(ROOT, 'versions.json'), join(pre, 'versions.json'));
    const itemSchema = join(pre, 'schemas/v1.0/PalStaticItemData.schema.json');
    const stripped = JSON.parse(readFileSync(itemSchema, 'utf8'));
    delete stripped.properties.bLegalInGame;
    delete stripped.properties.WazaID;
    writeFileSync(itemSchema, JSON.stringify(stripped, null, 2));
    const withoutKeys = ['cli/dist/index.js', '--version', '1.0', '--registry', pre,
      'tests/fixtures/items/legal-in-game-waza.json'];
    run('items: the same file warns twice against a registry without the 0.6.5 keys',
      withoutKeys, 0, '0 errors, 2 unknown-key warnings');
    run('items: that warning names bLegalInGame, so the fixture guards the right key',
      withoutKeys, 0, 'unknown field "bLegalInGame"');
  } finally {
    rmSync(pre, { recursive: true, force: true });
  }
}

run('published item schema: AttackValue scoped, AttackPower (upstream typo) absent, constraints stamped',
  ['-e', `const s=require('./schemas/v1.0/PalStaticItemData.schema.json');` +
    `if(s.properties.AttackPower||!s.properties.AttackValue)process.exit(1);` +
    `if(!/upstreamConstraints=0\\.6\\.5@/.test(s.$comment)||!/floatLiteral=/.test(s.$comment))process.exit(1);` +
    `const scoped=(s.allOf||[]).some(b=>String(b.$comment||'').startsWith('palschema-upstream-scope')` +
    `&&b.then&&b.then.properties&&('WazaID' in b.then.properties));` +
    `if(!scoped)process.exit(1);console.log('constraints stamped, no AttackPower');`],
  0, 'constraints stamped, no AttackPower');
run('structs/upstream-constraints.json pins tag 0.6.5, the blob sha and PR #145',
  ['-e', `const c=require('./structs/upstream-constraints.json').verifiedAgainst;` +
    `if(c.tag!=='0.6.5'||!/^[0-9a-f]{40}$/.test(c.blobSha)||!/pull\\/145$/.test(c.pr)` +
    `||c.releaseDate!=='2026-08-28')process.exit(1);console.log('provenance pinned');`],
  0, 'provenance pinned');

// A missing SDK header used to print one "!" line and carry on, which ships a
// schema derived from the Jan-2024 dump alone under a $comment claiming the SDK.
// Pointed at an SDK tree with no headers at all, the augmenter must refuse and name
// what it looked for — except FPalTechnologyIconData, which the SDK really omits.
{
  const fake = mkdtempSync(join(tmpdir(), 'psv-sdk-'));
  try {
    const tree = join(fake, 'localcc-PalworldModdingKit-faketest');
    mkdirSync(join(tree, 'Source', 'Pal', 'Public'), { recursive: true });
    const env = { PALSCHEMA_SDK_DIR: tree };
    run('augment-from-sdk: a header the SDK should have but does not fails the run',
      ['scripts/augment-from-sdk.mjs', '1.0'], 1, 'PalDropItemDatabaseRow.h (DT_PalDropItem)', env);
    const r = spawnSync(node, ['scripts/augment-from-sdk.mjs', '1.0'],
      { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env } });
    const failLine = (r.stderr.split('FAIL:')[1] ?? '');
    assert('augment-from-sdk: the one struct the SDK genuinely omits is not reported as missing',
      failLine.includes('PalDropItemDatabaseRow.h') && !failLine.includes('FPalTechnologyIconData'));
    assert('augment-from-sdk: a refused run leaves the committed schemas alone',
      spawnSync('git', ['status', '--porcelain', 'schemas'],
        { cwd: ROOT, encoding: 'utf8' }).stdout.trim() === '');
  } finally {
    rmSync(fake, { recursive: true, force: true });
  }
}

// apply-upstream-constraints must be a byte-level no-op on the committed schema
// (0.7.0 shipped three re-run bugs found exactly this way).
{
  const schemaPath = join(ROOT, 'schemas/v1.0/PalStaticItemData.schema.json');
  const before = readFileSync(schemaPath, 'utf8');
  run('apply-upstream-constraints: runs clean on the committed schema',
    ['scripts/apply-upstream-constraints.mjs', '1.0'], 0, 'PalStaticItemData.schema.json');
  assert('apply-upstream-constraints: run output is byte-identical to the committed schema',
    readFileSync(schemaPath, 'utf8') === before);
  run('apply-upstream-constraints: second run', ['scripts/apply-upstream-constraints.mjs', '1.0'], 0);
  assert('apply-upstream-constraints: re-run is still byte-identical',
    readFileSync(schemaPath, 'utf8') === before);
}

run('versions.json records every PalSchema release 0.6.3-0.6.73 with its published date',
  ['-e', `const v=require('./versions.json').upstream.palSchema;` +
    `const r=Object.fromEntries((v.releases||[]).map(x=>[x.version,x.date]));` +
    `const want={'0.6.3':'2026-08-15','0.6.4':'2026-08-18','0.6.5':'2026-08-28','0.6.6':'2026-09-03','0.6.7':'2026-09-04','0.6.71':'2026-09-09','0.6.72':'2026-12-03','0.6.73':'2026-12-20'};` +
    `for(const [k,d] of Object.entries(want)) if(r[k]!==d) process.exit(1);` +
    `console.log('palSchema releases OK');`], 0, 'palSchema releases OK');
// The declared record is what the README and the compatibility badge quote, and
// PalSchema 0.6.6 moved nothing but its UE4SS pin, so the pin is asserted here
// alongside the version rather than left to the README.
run('versions.json declares the newest recorded PalSchema release and its UE4SS build',
  ['-e', `const v=require('./versions.json').upstream.palSchema;` +
    `const last=v.releases[v.releases.length-1];` +
    `if(v.version!==last.version||v.date!==last.date||v.ue4ssCommit!==last.ue4ss)process.exit(1);` +
    `if(v.version!=='0.6.73'||v.ue4ssCommit!=='4.0.0')process.exit(1);` +
    `const dates=v.releases.map(r=>r.date);` +
    `if(dates.some((d,i)=>i&&d<dates[i-1]))process.exit(1);` +
    `console.log('palSchema pin OK');`], 0, 'palSchema pin OK');
run('published DT_PalMonsterParameter schema declares RanchActionData with PR #143 provenance',
  ['-e', `const s=require('./schemas/v1.0/DT_PalMonsterParameter.schema.json');` +
    `const p=s.properties.RanchActionData;` +
    `if(!p||p.type!=='object'||!/pull\\/143/.test(p.$comment||'')||!/sincePalSchema=0.6.4/.test(p.$comment||''))process.exit(1);` +
    `const want=['ChargeMontage','FunMontage','ChargeFacialEye','FunFacialEye','SpawnSocketName','SpawnLocationOffset','SpawnItemRotator'];` +
    `const got=Object.keys(p.properties);` +
    `if(want.length!==got.length||want.some(k=>!got.includes(k)))process.exit(1);` +
    `console.log('RanchActionData declared');`], 0, 'RanchActionData declared');
run('PalStaticItemData schema (item loader) declares the class fields and loader keys',
  ['-e', `const s=require('./schemas/v1.0/PalStaticItemData.schema.json');const p=s.properties;` +
    `if(!p.Rarity||!p.SortId||!p.SortID||!p.Recipe||!p.Type||!Array.isArray(p.Type.enum))process.exit(1);` +
    `console.log('PalStaticItemData OK');`], 0, 'PalStaticItemData OK');

// 0.7.0: int32 columns are `integer`, not `number`. The Jan-2024 dump is JSON,
// which has no integer type, so 158 fields accepted 1.5 until the augmenter
// started aligning integer-ness with the headers.
run('int32 fields reject fractional values (was accepted before 0.7.0)',
  validate('tests/fixtures/fractional-ints.json'), 1, 'Alpaca /Level: must be integer');
run('int32 fields: every offending field is named, not just the first',
  validate('tests/fixtures/fractional-ints.json'), 1, 'Alpaca /min1: must be integer');
run('DT_PalDropItem.Level is typed integer in the published schema',
  ['-e', `const s=require('./schemas/v1.0/DT_PalDropItem.schema.json');` +
    `if(s.properties.Level.type!=='integer')process.exit(1);console.log('Level integer');`],
  0, 'Level integer');

// Version-diff engine (structs/ snapshots + diffs/ + CLI --migrate).
const migrate = (pair, target) => ['cli/dist/index.js', '--migrate', pair, '--registry', '.', ...(target ? [target] : [])];

run('build-diff 0.7.2 1.0 reproduces the verified partner-skill delta',
  ['scripts/build-diff.mjs', '0.7.2', '1.0'], 0, 'OverridePartnerSkillTextID');
run('0.7.2..1.0 diff JSON reports DT_PalDropItem unchanged',
  ['-e', `const d=require('./diffs/0.7.2..1.0.json');` +
    `if(!d.unchangedTables.includes('DT_PalDropItem')||('DT_PalDropItem' in d.affectedTables))process.exit(1);` +
    `console.log('DT_PalDropItem unchanged');`], 0, 'DT_PalDropItem unchanged');
run('--migrate 0.7.2..1.0 flags the removed OverridePartnerSkillTextID (exit 1)',
  migrate('0.7.2..1.0', 'tests/migrate-fixtures/partner-skill.json'), 1, 'OverridePartnerSkillTextID');
run('--migrate 0.7.2..1.0: Old School Loot (drop/lottery tables) is unaffected',
  migrate('0.7.2..1.0', 'tests/real-mods/palschemafied-old-school-loot'), 0);
run('--migrate 0.7.2..0.7.3 (alias pair) -> "no row-struct changes"',
  migrate('0.7.2..0.7.3'), 0, 'no row-struct changes');

// v0.3.0: Palworld 1.0.2 currency, provenance honesty, staleness detection.
// The sha in aliasReason is a DATED record of what the alias was checked against
// (62fad41 was the head on 2026-08-01), so it must not be re-anchored to today's
// head — assert the shape of the evidence instead of a literal that would rot.
run('versions.json: 1.0.2 alias of 1.0, aliasReason cites a sha and a verification date',
  ['-e', `const v=require('./versions.json');const a=v.aliases['1.0.2'];const r=(a||{}).aliasReason||'';` +
    `if(!a||a.of!=='1.0'||!/\\b[0-9a-f]{7}\\b/.test(r)||!/Verified \\d{4}-\\d{2}-\\d{2}/.test(r))process.exit(1);` +
    `console.log('1.0.2 alias OK');`], 0, '1.0.2 alias OK');
run('--migrate 1.0.1..1.0.2 alias-resolves, scans, exits 0',
  migrate('1.0.1..1.0.2', 'tests/valid-mod.json'), 0, `both alias Palworld 1.0, SDK ${headSha}`);
run('1.0.1..1.0.2 diff is an empty delta',
  ['-e', `const d=require('./diffs/1.0.1..1.0.2.json');` +
    `if(Object.keys(d.structs).length||d.structsAdded.length||d.structsRemoved.length` +
    `||!d.summary.includes('no row-struct changes'))process.exit(1);console.log('1.0.1..1.0.2 empty');`],
  0, '1.0.1..1.0.2 empty');
run('1.0..1.0.2 diff is an empty delta',
  ['-e', `const d=require('./diffs/1.0..1.0.2.json');` +
    `if(Object.keys(d.structs).length||d.structsAdded.length||d.structsRemoved.length` +
    `||!d.summary.includes('no row-struct changes'))process.exit(1);console.log('1.0..1.0.2 empty');`],
  0, '1.0..1.0.2 empty');
// (0.4.0: items.json regenerated from paldb.cc — valuesCurrent flipped to true,
// so this assertion now checks the CURRENT truth instead of the old staleness.)
// Shape, not a specific version: which game build the values track is a
// freshness question, and check-currency owns that (it exits 1 and the cron
// opens an issue). Asserting a literal here just turned data lag into red CI.
run('items.json carries _provenance: current-game values, dated version, >= 2400 rows',
  ['-e', `const p=require('./items.json')._provenance;` +
    `if(!p||p.valuesCurrent!==true||!/^\\d+(\\.\\d+)+$/.test(p.gameVersion||'')` +
    `||!/^\\d{4}-\\d{2}-\\d{2}$/.test(p.gameVersionDate||'')||!(p.rowCount>=2400))process.exit(1);` +
    `console.log('provenance OK');`],
  0, 'provenance OK');
// Currency + auto-bump. The fixtures are ANCHORED to versions.json rather than
// naming a game version: hardcoded ones rotted on every alias bump (the day
// 1.0.3 shipped, the "1.0.3 is hypothetical" fixture became a lie).
const newestLabel = registryNewest(versionsInfo);
const nextLabel = (() => {
  const p = newestLabel.split('.').map(Number);
  p[p.length - 1] += 1;
  return p.join('.');
})();
const nextMinorLabel = (() => {
  const p = newestLabel.split('.').map(Number);
  return `${p[0]}.${(p[1] ?? 0) + 1}`;
})();
const pinnedNewest = versionsInfo.order[versionsInfo.order.length - 1];
const pinnedSha = versionsInfo.versions[pinnedNewest].sdkCommit;

const fx = mkdtempSync(join(tmpdir(), 'psv-currency-'));
try {
  const steamTpl = JSON.parse(readFileSync(join(ROOT, 'tests/currency-fixtures/steam-insync.json'), 'utf8'));
  const commitsTpl = JSON.parse(readFileSync(join(ROOT, 'tests/currency-fixtures/commits-insync.json'), 'utf8'));
  const write = (name, obj) => {
    const p = join(fx, name);
    writeFileSync(p, JSON.stringify(obj, null, 2));
    return p;
  };
  // Real API shapes (the committed fixtures), with the version-dependent bits
  // rewritten to whatever the registry claims right now.
  const feedWith = (v) => ({
    ...steamTpl,
    appnews: {
      ...steamTpl.appnews,
      newsitems: [
        ...steamTpl.appnews.newsitems,
        { gid: 'gen', title: `v${v}: Balance Adjustments & Bug Fixes`, date: 1790000000, feedlabel: 'Community Announcements' },
      ],
    },
  });
  const commitsWith = (sha) => [{ ...commitsTpl[0], sha }];
  const steamInsync = write('steam-insync.json', feedWith(newestLabel));
  const steamStale = write('steam-stale.json', feedWith(nextLabel));
  const steamMajorTitle = write('steam-major-title.json', {
    ...steamTpl,
    appnews: {
      ...steamTpl.appnews,
      newsitems: [
        ...steamTpl.appnews.newsitems,
        { gid: 'maj', title: `Palworld v${nextMinorLabel} - Official Release Changelog`, date: 1797300000, feedlabel: 'Community Announcements' },
      ],
    },
  });
  const steamThirdPartyNext = write('steam-thirdparty-next.json', {
    ...steamTpl,
    appnews: {
      ...steamTpl.appnews,
      newsitems: [
        { gid: 'in', title: `v${newestLabel}: Bug fixes`, date: 1790000000, feedlabel: 'Community Announcements' },
        { gid: 'ext', title: `Palworld becomes free until Dec 15 for update v${nextMinorLabel}`, date: 1797000000, feedlabel: 'PlayGround.ru' },
        { gid: 'trl', title: `Palworld ${nextMinorLabel} Official Launch Trailer is OUT!`, date: 1797100000, feedlabel: 'Community Announcements' },
      ],
    },
  });
  const commitsHead = write('commits-head.json', commitsWith(headSha));
  const publicInsync = write('public-insync.json', commitsWith(pinnedSha));
  const publicRegen = write('public-regen.json', commitsWith('deadbee'));

  // Upstream PalSchema releases + the item-value provenance, both anchored the
  // same way. bumpLast turns "0.6.3" into "0.6.4" without naming either.
  const bumpLast = (v) => {
    const p = v.split('.').map(Number);
    p[p.length - 1] += 1;
    return p.join('.');
  };
  const psClaimed = versionsInfo.upstream.palSchema.version;
  const releasesCurrent = write('releases-current.json', [{ tag_name: psClaimed }, { tag_name: '0.6.0' }]);
  const releasesNew = write('releases-new.json', [{ tag_name: bumpLast(psClaimed) }, { tag_name: psClaimed }]);
  const itemsBehind = write('items-behind.json', {
    _provenance: { gameVersion: versionsInfo.order[0], valuesCurrent: true },
  });
  // The upstream items.schema.json blob, anchored to what the constraint port pins.
  const pinnedBlob = JSON.parse(readFileSync(join(ROOT, 'structs/upstream-constraints.json'), 'utf8')).verifiedAgainst;
  const upstreamInsync = write('upstream-schema-insync.json', { sha: pinnedBlob.blobSha });
  const upstreamMoved = write('upstream-schema-moved.json', { sha: 'deadbee1234567890deadbee1234567890deadbe' });
  // The three value lanes are stubbed CURRENT so each in-sync case below measures
  // only the axis it is named for. Whether the lanes the repo SHIPS are current is
  // a separate invariant, asserted once at the end of this block: before the split,
  // an alias bump landing ahead of its extraction reported as five failures in
  // tests named after UE4SS pins and blob shas, which is where nobody would look.
  const laneFixtures = {
    '--items-json': write('items-current.json', { _provenance: { gameVersion: newestLabel } }),
    '--buildings-json': write('buildings-current.json', { _provenance: { gameVersion: newestLabel } }),
    '--values-json': write('values-current.json', { gameVersion: newestLabel, tables: [] }),
  };
  // check-currency's flag() reads the FIRST occurrence, so the argv is built from a
  // map: a flag in `extra` replaces the in-sync default instead of sitting behind it.
  const currency = (extra = []) => {
    const flags = {
      '--steam-json': steamInsync,
      '--commits-json': commitsHead,
      '--releases-json': releasesCurrent,
      '--upstream-schema-json': upstreamInsync,
      ...laneFixtures,
    };
    for (let i = 0; i < extra.length; i += 2) flags[extra[i]] = extra[i + 1];
    return ['scripts/check-currency.mjs', ...Object.entries(flags).flat()];
  };

  run('check-currency: in-sync fixture -> exit 0 "registry current"',
    currency(),
    0, `registry current: game ${newestLabel}, SDK ${headSha}, PalSchema ${psClaimed}`);
  run('check-currency: stale fixture -> exit 1 naming the new game version',
    currency(['--steam-json', steamStale]),
    1, `game ${nextLabel} released, registry newest is ${newestLabel}`);
  run(`check-currency: "Palworld v${nextMinorLabel} - Official Release Changelog" detects ${nextMinorLabel}`,
    currency(['--steam-json', steamMajorTitle]),
    1, `game ${nextMinorLabel} released, registry newest is ${newestLabel}`);
  run(`check-currency: third-party press v${nextMinorLabel} news & bare-number trailers do NOT false-trigger`,
    currency(['--steam-json', steamThirdPartyNext]),
    0, 'registry current');
  // A balance patch: structs and shas are untouched, only the VALUES moved.
  run('check-currency: item values behind the game -> exit 1 (the 1.0.3 case)',
    currency(['--items-json', itemsBehind]),
    1, `items.json values are Palworld ${versionsInfo.order[0]}, registry newest is ${newestLabel}`);
  // values/ is the third value lane and the one read from the game itself, so it
  // goes stale the same way and is checked the same way.
  const valuesBehind = write('values-behind.json', { gameVersion: versionsInfo.order[0], tables: [] });
  run('check-currency: extracted values behind the game -> exit 1',
    currency(['--values-json', valuesBehind]),
    1, `values/ was extracted from Palworld ${versionsInfo.order[0]}, registry newest is ${newestLabel}`);
  run('check-currency: in-sync line reports which build values/ was extracted from',
    currency(), 0, `extracted values ${newestLabel}`);
  run('check-currency: newer PalSchema release -> exit 1 naming it',
    currency(['--releases-json', releasesNew]),
    1, `PalSchema ${bumpLast(psClaimed)} released, this registry claims ${psClaimed}`);
  // Upstream's tags are not ordered by version: 0.6.71 shipped after 0.6.7 and
  // compares ABOVE a later 0.6.8, so a version max would report "current" with a
  // newer release sitting upstream. The axis reads publish time instead, and
  // lowerTag builds exactly that shape out of whatever the manifest claims today.
  const lowerTag = (v) => {
    const p = v.split('.').map(Number);
    p[p.length - 1] -= 1;
    return p.join('.');
  };
  const releasesOutOfOrder = write('releases-out-of-order.json', [
    { tag_name: lowerTag(psClaimed), published_at: '2099-01-01T00:00:00Z' },
    { tag_name: psClaimed, published_at: '2026-09-09T14:45:21Z' },
  ]);
  run('check-currency: a later release whose tag sorts LOWER -> exit 1 naming it',
    currency(['--releases-json', releasesOutOfOrder]),
    1, `PalSchema ${lowerTag(psClaimed)} released, this registry claims ${psClaimed}`);
  // 0.10.0: the ported item constraints go stale when the upstream FILE moves,
  // release or not — the blob sha is its own axis, never conflated with releases.
  run('check-currency: upstream items.schema.json blob moved -> exit 1 naming both shas',
    currency(['--upstream-schema-json', upstreamMoved]),
    1, `upstream items.schema.json changed (blob deadbee, the ported constraints pin ${pinnedBlob.blobSha.slice(0, 7)} from tag ${pinnedBlob.tag})`);
  run('check-currency: in-sync line reports the pinned items.schema.json blob',
    currency(),
    0, `items.schema.json blob ${pinnedBlob.blobSha.slice(0, 7)}`);

  // 0.6.6 was a UE4SS bump and nothing else. Nothing above could see that, so the
  // pin is read out of the claimed release's own body and compared here.
  const pinnedUe4ss = versionsInfo.upstream.palSchema.ue4ssCommit;
  const ue4ssBody = (sha) => `${psClaimed} is built with and must be used with [UE4SS ${sha}]` +
    `(https://github.com/Okaetsu/RE-UE4SS/releases/tag/${sha}) for PalSchema to function properly.`;
  const releasesPinned = write('releases-ue4ss-pinned.json',
    [{ tag_name: psClaimed, body: ue4ssBody(pinnedUe4ss) }, { tag_name: '0.6.0' }]);
  const releasesUe4ssMoved = write('releases-ue4ss-moved.json',
    [{ tag_name: psClaimed, body: ue4ssBody('deadbee') }, { tag_name: '0.6.0' }]);
  const withReleases = (f) => currency(['--releases-json', f]);
  run('check-currency: in-sync line reports the UE4SS commit it verified',
    withReleases(releasesPinned), 0, `UE4SS ${pinnedUe4ss}`);
  run('check-currency: a release that moved its UE4SS pin -> exit 1 naming both',
    withReleases(releasesUe4ssMoved), 1,
    `PalSchema ${psClaimed} requires UE4SS deadbee, this registry pins ${pinnedUe4ss}`);
  // Releases before 0.6.5 name no commit at all; that must read as "nothing to
  // compare", never as a mismatch.
  run('check-currency: a release naming no UE4SS commit is not a mismatch',
    currency(), 0, 'registry current');

  // Every case above stubs the lanes, so this is the one place the SHIPPED data is
  // held to versions.json. It fires in exactly one situation: an alias bump has
  // recorded a game label that nothing has been extracted against yet. That is a
  // real, temporary hole in the registry and it reads as one failure naming the
  // lanes, not as five unrelated axes going red.
  {
    const laneVersions = {
      'items.json': JSON.parse(readFileSync(join(ROOT, 'items.json'), 'utf8'))._provenance?.gameVersion,
      'buildings.json': JSON.parse(readFileSync(join(ROOT, 'buildings.json'), 'utf8'))._provenance?.gameVersion,
      'values/': JSON.parse(readFileSync(join(ROOT, 'values/index.json'), 'utf8')).gameVersion,
    };
    const behind = Object.entries(laneVersions).filter(([, v]) => v && cmpVersions(v, newestLabel) < 0);
    const label = `the shipped value lanes are read from Palworld ${newestLabel}`;
    const why = behind.map(([lane, v]) => `${lane} is ${v}`).join(', ');
    if (behind.length && allowStaleValues) {
      console.log(`SKIP  ${label}  (--allow-stale-values: ${why})`);
    } else {
      assert(label, behind.length === 0, why);
    }
  }

  // bump-version: the alias path is mechanical, the regenerate path must refuse.
  run('bump-version: versions.json round-trips through the serializer byte-for-byte',
    ['scripts/bump-version.mjs', '--check-format'], 0, 'round-trips byte-identically');
  run('bump-version: nothing moved -> exit 4, no write',
    ['scripts/bump-version.mjs', '--dry-run', '--steam-json', steamInsync,
      '--commits-json', commitsHead, '--public-commits-json', publicInsync],
    4, 'nothing to do');
  const before = readFileSync(join(ROOT, 'versions.json'), 'utf8');
  run(`bump-version: new patch + unchanged headers -> alias of ${pinnedNewest}`,
    ['scripts/bump-version.mjs', '--dry-run', '--today', '2026-01-01', '--steam-json', steamStale,
      '--commits-json', commitsHead, '--public-commits-json', publicInsync],
    0, `Palworld ${nextLabel} is an alias of ${pinnedNewest}`);
  assert('bump-version: --dry-run leaves versions.json untouched',
    readFileSync(join(ROOT, 'versions.json'), 'utf8') === before);
  run('bump-version: Source/Pal/Public regenerated -> refuses (exit 3), never guesses an alias',
    ['scripts/bump-version.mjs', '--dry-run', '--steam-json', steamStale,
      '--commits-json', commitsHead, '--public-commits-json', publicRegen],
    3, 'is NOT an alias');
} finally {
  rmSync(fx, { recursive: true, force: true });
}

// Four docs quote the CLI's alias line verbatim, and that line names the SDK
// BRANCH HEAD — which moves whenever anything lands in the SDK repo, header
// change or not. On 2026-08-24 it moved to e663245 for a Config/DefaultGame.ini
// fix; nothing in the repo noticed the quotes had gone stale. Now they fail here.
for (const doc of ['README.md', 'cli/README.md', 'nexus/REGISTRY_README.txt', 'nexus/NEXUS_DESCRIPTION.bbcode']) {
  assert(
    `${doc} quotes the SDK head the registry records (${headSha})`,
    readFileSync(join(ROOT, doc), 'utf8').includes(`SDK ${headSha}`),
  );
}

// The README badges are static SVG links, so they are the easiest thing in the
// repo to leave a release behind. Anchor them to the manifest they claim to show.
{
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  const pkgVersion = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
  const ps = versionsInfo.upstream.palSchema;
  const badges = {
    [`registry-${pkgVersion}`]: pkgVersion,
    [`PalSchema-${ps.version}`]: ps.version,
    [`UE4SS-${ps.ue4ssCommit}`]: ps.ue4ssCommit,
    [`Palworld-${newestLabel}`]: newestLabel,
  };
  for (const badge of Object.keys(badges)) {
    assert(`README badge quotes ${badge.replace('-', ' ')}`, readme.includes(`/badge/${badge}-`));
  }
  assert(
    `README compatibility line reads PalSchema ${ps.version} with UE4SS ${ps.ue4ssCommit}`,
    readme.includes(`Compatible with PalSchema ${ps.version}`) &&
      (readme.includes(`UE4SS ${ps.ue4ssCommit}`) || readme.includes(`UE4SS commit \`${ps.ue4ssCommit}\``)),
  );
}

// A local path dependency publishes fine and then breaks every fresh install of
// the package. This exact line ("palschema-hub": "file:..") was removed once in
// cli 0.1.1 and came back through an `npm install` inside cli/, shipping in
// 0.4.1. Nothing caught it until a post-publish smoke test, so: assert it.
run('cli/package.json declares no local path dependencies (file:/link:)',
  ['-e', `const p=require('./cli/package.json');` +
    `const bad=Object.entries({...p.dependencies,...p.peerDependencies})` +
    `.filter(([,v])=>/^(file:|link:)/.test(String(v)));` +
    `if(bad.length){console.error('local dep(s): '+bad.map(([k,v])=>k+'='+v).join(', '));process.exit(1);}` +
    `console.log('cli deps publishable');`],
  0, 'cli deps publishable');

// The offline archive bundles the registry AND cli/{package.json,README.md}, so a
// CLI version bump alone makes it stale. Running this only in CI meant finding
// that out from a red PR instead of from `npm test`.
run('nexus offline archive matches the repo', ['scripts/build-nexus-zip.mjs', '--check'],
  0, 'archive is current');

// Every alias must carry its generated artifacts — this is what an automated
// bump produces, and what diff.html/the CLI 404 on if a step is skipped.
// Alias artifacts are generated FROM versions.json, so a note corrected after the
// fact drifts silently: structs/1.0.4.json shipped the original one-line note long
// after versions.json had documented 1.0.4 as not a pure alias. Nothing reads that
// field, which is exactly why nothing caught it, and the next alias bump would have
// swept the correction into an unrelated PR.
{
  const problems = [];
  for (const [aliasLabel, { of, note }] of Object.entries(versionsInfo.aliases)) {
    const snapshot = join(ROOT, 'structs', `${aliasLabel}.json`);
    if (!existsSync(snapshot)) problems.push(`structs/${aliasLabel}.json missing`);
    else if (JSON.parse(readFileSync(snapshot, 'utf8')).aliasNote !== note) {
      problems.push(`structs/${aliasLabel}.json aliasNote is stale (npm run snapshot:all)`);
    }
    if (!existsSync(join(ROOT, 'diffs', `${of}..${aliasLabel}.json`))) {
      problems.push(`diffs/${of}..${aliasLabel}.json missing`);
    }
  }
  assert(
    `all ${Object.keys(versionsInfo.aliases).length} alias artifacts exist and agree with versions.json`,
    problems.length === 0,
    problems.join('; '),
  );
}

// v0.4.0: the items.json gate (paldb.cc-sourced data must stay schema-valid & fresh).
run('check-items gate: shipped items.json passes (schema-valid, fresh, no SortID)',
  ['scripts/check-items.mjs'], 0, 'no SortID');
run('check-items gate: stale Jan-2024-shaped fixture fails, naming SortID',
  ['scripts/check-items.mjs', 'tests/items-stale-fixture.json'], 1, 'SortID');

// 0.9.0 (issue #21): the buildings.json gate — two build tables per building,
// every scraped field routed by schema membership, spot values pinned to the
// live page (Egg Incubator, read 2026-08-19).
run('check-buildings gate: shipped buildings.json passes (schema-valid, both tables, materials mapped)',
  ['scripts/check-buildings.mjs'], 0, 'all routed fields schema-valid');
run('check-buildings gate: broken fixture fails naming the violations',
  ['scripts/check-buildings.mjs', 'tests/buildings-broken-fixture.json'], 1, 'schema violation');
run('buildings.json: HatchingPalEgg spans both tables with the live-verified values',
  ['-e', `const b=require('./buildings.json').buildings.HatchingPalEgg;` +
    `if(b.tables.DT_MapObjectMasterDataTable.Hp!==2000||b.tables.DT_BuildObjectDataTable.SortId!==1110014` +
    `||!b.materials.some(m=>m.item==='Paldium Fragment'&&m.code))process.exit(1);` +
    `console.log('HatchingPalEgg OK');`], 0, 'HatchingPalEgg OK');

// 0.11.0: values/ — current row VALUES for every registry table, read out of the
// game's own cooked DataTables. The gate is the interesting part: schemas derived
// from SDK headers and the game's own data agreeing is evidence for both.
run('check-values gate: every extracted row validates against its published schema',
  ['scripts/check-values.mjs'], 0, 'all schema-valid');
run('check-values gate: cross-checks the extracted item table against scraped items.json',
  ['scripts/check-values.mjs'], 0, 'cross-checked');
run('values/index.json: >= 26 tables, dated to a real game version, all files present',
  ['-e', `const i=require('./values/index.json');const {existsSync}=require('fs');` +
    `if(!Array.isArray(i.tables)||i.tables.length<26)process.exit(1);` +
    `if(!/^\\d+(\\.\\d+)+$/.test(i.gameVersion||''))process.exit(1);` +
    `for(const t of i.tables){if(!existsSync('values/'+t.table+'.json'))process.exit(1);` +
    `if(!t.rows||!t.rowStruct||!t.assetPath)process.exit(1);}` +
    `console.log('values index OK: '+i.tables.length+' tables');`], 0, 'values index OK');
// Pinned against live Palworld 1.1.1 pak rows (build 27405241): Money.MaxStackCount
// raised 10x to 999999999, monster and building tables grew substantially, and
// DT_PalDropItem / DT_PassiveSkill_Main are explicitly documented in unsupported.
run('values: live 1.1.1 pak rows match Money, monster, building, and unsupported checks',
  ['-e', `const idx=require('./values/index.json');` +
    `const items=require('./values/DT_ItemDataTable.json');` +
    `const pals=require('./values/DT_PalMonsterParameter.json');` +
    `const bldgs=require('./values/DT_BuildObjectDataTable.json');` +
    `if(items.Money.MaxStackCount!==999999999)process.exit(1);` +
    `if(Object.keys(pals).length<770||!pals.Anubis)process.exit(1);` +
    `if(Object.keys(bldgs).length<560)process.exit(1);` +
    `if(!idx.unsupported?.DT_PalDropItem||!idx.unsupported?.DT_PassiveSkill_Main)process.exit(1);` +
    `console.log('live 1.1.1 rows OK');`], 0, 'live 1.1.1 rows OK');
run('values: the extracted item table is complete (>= 2489 rows) and agrees with items.html data',
  ['-e', `const v=require('./values/DT_ItemDataTable.json');` +
    `const n=Object.keys(v).length;if(n<2489)process.exit(1);` +
    `if(v.PlasticHelmet.TypeB!=='ArmorHead')process.exit(1);` +
    `if(!v.SFHelmet)process.exit(1);` +
    `console.log('item values OK: '+n+' rows');`], 0, 'item values OK');
// The game's struct layout is a staleness axis of its own, and the only one no
// network check can see — 1.0.4 added a property to
// PalCharacterParameterDatabaseRow that the pinned SDK does not describe, while
// every sha check reported "current". The extractor records what it found; this
// is the gate that makes the registry acknowledge it, in both directions.
{
  const vfx = mkdtempSync(join(tmpdir(), 'psv-delta-'));
  try {
    const realIndex = JSON.parse(readFileSync(join(ROOT, 'values/index.json'), 'utf8'));
    const label = realIndex.gameVersion;
    // Two real rows are enough: they still have to pass the published schema, so
    // a fabricated row would fail this gate for the wrong reason.
    const twoRowsOf = (table) => {
      const all = JSON.parse(readFileSync(join(ROOT, `values/${table}.json`), 'utf8'));
      return Object.fromEntries(Object.entries(all).slice(0, 2));
    };
    const dirWith = (name, entry, table) => {
      const dir = join(vfx, name);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${table}.json`), JSON.stringify(twoRowsOf(table), null, 1));
      writeFileSync(join(dir, 'index.json'), JSON.stringify({ gameVersion: label, tables: [entry] }, null, 1));
      return dir;
    };
    const undeclared = dirWith('undeclared', {
      table: 'DT_PalSizeParameter',
      rowStruct: 'PalSizeParameterDatabaseRow',
      rows: 2,
      unmappedTrailingProperty: { index: 90, size: 1, rows: 1 },
      assetPath: 'x.uasset',
    }, 'DT_PalSizeParameter');
    const declaredTable = versionsInfo.aliases?.[label]?.gameDelta?.tables?.[0] ?? 'DT_PalMonsterParameter';
    const gone = dirWith('gone', {
      table: declaredTable,
      rowStruct: 'PalCharacterParameterDatabaseRow',
      rows: 2,
      assetPath: 'x.uasset',
    }, declaredTable);

    run('check-values: an unmapped property versions.json does not acknowledge -> exit 1',
      ['scripts/check-values.mjs', undeclared], 1,
      'DT_PalSizeParameter carries a property at index 90 that the pinned SDK does not describe');
    run('check-values: a gameDelta claim the extraction no longer shows -> exit 1',
      ['scripts/check-values.mjs', gone], 1,
      'maps every one');
    run('check-values: the shipped values acknowledge every unmapped property (exit 0)',
      ['scripts/check-values.mjs'], 0, 'all schema-valid');
  } finally {
    rmSync(vfx, { recursive: true, force: true });
  }
}

// Unsupported tables are a ratchet, not a silent skip: the reason ships in the
// index so a table that starts working is noticed.
run('values/index.json records why each unsupported table is unsupported',
  ['-e', `const i=require('./values/index.json');` +
    `const u=i.unsupported||{};const names=Object.keys(u);` +
    `if(!names.length||names.some(k=>!u[k]||u[k].length<20))process.exit(1);` +
    `if(i.tables.some(t=>names.includes(t.table)))process.exit(1);` +
    `console.log('unsupported recorded: '+names.length);`], 0, 'unsupported recorded');

// The offline archive ships cli/dist WITHOUT node_modules, and --migrate needs no
// dependencies (only schema validation uses ajv). Copy dist somewhere with no
// node_modules above it and prove the scan still runs.
const isolated = mkdtempSync(join(tmpdir(), 'psv-noajv-'));
try {
  cpSync(join(ROOT, 'cli', 'dist'), join(isolated, 'dist'), { recursive: true });
  run('--migrate runs with ZERO dependencies installed (offline-archive path)',
    [join(isolated, 'dist', 'index.js'), '--migrate', '0.7.2..1.0', '--registry', ROOT,
      'tests/migrate-fixtures/partner-skill.json'], 1, 'OverridePartnerSkillTextID');
  run('check-package runs with ZERO dependencies too (same offline-archive path)',
    [join(isolated, 'dist', 'index.js'), 'check-package', 'tests/fixtures/packages/valid-two-rules'],
    0, 'official package OK: 2 rules validated');
  run('check-stack runs with ZERO dependencies too (same offline-archive path)',
    [join(isolated, 'dist', 'index.js'), 'check-stack', 'tests/real-mods/palvolve', 'tests/real-mods/unlimited-buildings'],
    0, '0 conflict(s)');
  run('validation without ajv explains itself instead of crashing',
    [join(isolated, 'dist', 'index.js'), '--version', '1.0', '--registry', ROOT,
      'tests/valid-mod.json'], 1, "'ajv' package is required");
} finally {
  rmSync(isolated, { recursive: true, force: true });
}

// Actually extract the committed Nexus offline archive (pure Node, portable across
// Windows and Linux) and run both zero-dep CLI modes from it.
const extractedZip = mkdtempSync(join(tmpdir(), 'psv-nexus-extract-'));
try {
  const buf = readFileSync(join(ROOT, 'nexus', 'palschema-hub-registry.zip'));
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert('nexus archive has valid zip end-of-central-directory', eocd >= 0);
  if (eocd >= 0) {
    let pos = buf.readUInt32LE(eocd + 16);
    const total = buf.readUInt16LE(eocd + 10);
    for (let i = 0; i < total; i++) {
      if (buf.readUInt32LE(pos) !== 0x02014b50) break;
      const method = buf.readUInt16LE(pos + 10);
      const compSize = buf.readUInt32LE(pos + 20);
      const nameLen = buf.readUInt16LE(pos + 28);
      const extraLen = buf.readUInt16LE(pos + 30);
      const cmtLen = buf.readUInt16LE(pos + 32);
      const locOff = buf.readUInt32LE(pos + 42);
      const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
      const dataOff = locOff + 30 + buf.readUInt16LE(locOff + 26) + buf.readUInt16LE(locOff + 28);
      const raw = buf.subarray(dataOff, dataOff + compSize);
      const outPath = join(extractedZip, ...name.split('/'));
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, method === 8 ? inflateRawSync(raw) : raw);
      pos += 46 + nameLen + extraLen + cmtLen;
    }
  }
  const zipCli = join(extractedZip, 'palschema-hub-registry', 'cli', 'dist', 'index.js');
  const zipReg = join(extractedZip, 'palschema-hub-registry');
  run('extracted nexus archive: check-package runs with zero deps',
    [zipCli, 'check-package', join(zipReg, 'examples', 'official-mod')], 0, 'official package OK: 2 rules validated');
  run('extracted nexus archive: check-stack runs with zero deps',
    [zipCli, 'check-stack', 'tests/real-mods/palvolve', 'tests/real-mods/unlimited-buildings'], 0, '0 conflict(s)');
  run('extracted nexus archive: --migrate runs with zero deps',
    [zipCli, '--migrate', '0.7.2..1.0', '--registry', zipReg, 'tests/migrate-fixtures/partner-skill.json'], 1, 'OverridePartnerSkillTextID');
} finally {
  rmSync(extractedZip, { recursive: true, force: true });
}

// A registry that answers "no such table" and a registry that cannot be read at
// all used to look identical: one "!" line and exit 0. That is a CI job going
// green having validated nothing, and a raw-GitHub 429 is the likely way to hit
// it. They are now separate outcomes and both are pinned here.
run('registry unavailable: a --registry path that does not exist -> exit 2, not a green run',
  ['cli/dist/index.js', '--version', '1.0', '--registry', join(tmpdir(), 'psv-no-such-registry'),
    'tests/real-mods/palvolve'], 2, 'no such registry directory');
{
  const thin = mkdtempSync(join(tmpdir(), 'psv-thin-'));
  try {
    mkdirSync(join(thin, 'schemas', 'v1.0'), { recursive: true });
    cpSync(join(ROOT, 'versions.json'), join(thin, 'versions.json'));
    cpSync(join(ROOT, 'structs'), join(thin, 'structs'), { recursive: true });
    cpSync(join(ROOT, 'schemas/v1.0/DT_PalMonsterParameter.schema.json'),
      join(thin, 'schemas/v1.0/DT_PalMonsterParameter.schema.json'));
    run('registry reachable but missing that table -> still a warning and exit 0',
      ['cli/dist/index.js', '--version', '1.0', '--registry', thin, 'tests/real-mods/palvolve'],
      0, 'not in this registry');
  } finally {
    rmSync(thin, { recursive: true, force: true });
  }
}
{
  // The rate-limit case, served rather than described: raw.githubusercontent
  // rate-limits by IP, which is the realistic way this registry goes unreadable.
  // The server needs its own process — spawnSync blocks this one, so an
  // in-process server would never get to accept the connection.
  const marker = join(tmpdir(), `psv-429-${process.pid}.port`);
  const src = 'require("node:http").createServer((_q, res) => { res.writeHead(429); res.end("rate limited"); })' +
    `.listen(0, "127.0.0.1", function () { require("node:fs").writeFileSync(${JSON.stringify(marker)}, String(this.address().port)); });`;
  const server = spawn(node, ['-e', src], { stdio: 'ignore' });
  const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  for (let i = 0; i < 100 && !existsSync(marker); i++) sleep(50);
  try {
    assert('rate-limit fixture: the 429 server came up', existsSync(marker));
    if (existsSync(marker)) {
      run('registry rate-limited (HTTP 429) -> exit 2 saying so',
        ['cli/dist/index.js', '--version', '1.0', '--registry', `http://127.0.0.1:${readFileSync(marker, 'utf8')}`,
          'tests/real-mods/palvolve'], 2, 'HTTP 429 (rate limited)');
    }
  } finally {
    server.kill();
    rmSync(marker, { force: true });
  }
}

// Multi-mod stack conflict solver (check-stack: write-write, array replace-vs-append,
// DT_ItemLotteryDataTable pool/key/dead-slot, official package destinations & dependencies).
{
  const stackDir = mkdtempSync(join(tmpdir(), 'psv-stack-'));
  const stack = (...args) => ['cli/dist/index.js', 'check-stack', ...args];
  const writeJson = (rel, obj) => {
    const p = join(stackDir, ...rel.split('/'));
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, JSON.stringify(obj, null, 2));
    return p;
  };
  try {
    // 1. Disjoint fields on same row + identical scalar value -> 0 conflicts, exit 0
    writeJson('clean/ModA/pals.json', { DT_PalMonsterParameter: { Lamball: { Hp: 150, Rarity: 1 } } });
    writeJson('clean/ModB/pals.json', { DT_PalMonsterParameter: { Lamball: { CraftSpeed: 5, Rarity: 1 } } });
    const cleanRes = run('check-stack: disjoint fields on same row + identical value exit 0',
      stack(join(stackDir, 'clean'), '--json'), 0);
    const cleanJson = JSON.parse(cleanRes.stdout);
    assert('check-stack: disjoint merge produces 0 errors and 1 redundant-value note',
      cleanJson.summary.errors === 0 && cleanJson.summary.notes === 1);

    // 2. Write-write scalar conflict + array replace-vs-append load-order solver
    writeJson('conflict/ModAppender/pals.json', {
      DT_PalMonsterParameter: {
        Lamball: { Hp: 120, PassiveSkillList: { Items: ['Legend'] } },
      },
    });
    writeJson('conflict/ModReplacer/pals.json', {
      DT_PalMonsterParameter: {
        Lamball: { Hp: 200, PassiveSkillList: ['Nimble'] },
      },
    });
    const confRes = run('check-stack: scalar write-write + array replace-after-append -> exit 1',
      stack(join(stackDir, 'conflict'), '--json'), 1);
    const confJson = JSON.parse(confRes.stdout);
    assert('check-stack: flags write-write and array-replace-append with suggested load order',
      confJson.conflicts.some((c) => c.kind === 'write-write' && c.winner === 'ModReplacer') &&
      confJson.conflicts.some((c) => c.kind === 'array-replace-append' && c.resolvableByOrder) &&
      JSON.stringify(confJson.suggestedOrder) === JSON.stringify(['ModReplacer', 'ModAppender']));

    // Reordering array-only mods resolves the conflict completely
    writeJson('arrayonly/ModAppender/pals.json', {
      DT_PalMonsterParameter: { Lamball: { PassiveSkillList: { Items: ['Legend'] } } },
    });
    writeJson('arrayonly/ModReplacer/pals.json', {
      DT_PalMonsterParameter: { Lamball: { PassiveSkillList: ['Nimble'] } },
    });
    run('check-stack: array replace-after-append fails under alphabetical order',
      stack(join(stackDir, 'arrayonly')), 1, 'array-replace-append');
    run('check-stack: --order ModReplacer,ModAppender resolves array replace-vs-append -> exit 0',
      stack(join(stackDir, 'arrayonly'), '--order', 'ModReplacer,ModAppender'), 0, '0 conflict(s)');

    // 3. Row-delete vs row-edit conflict in items loader
    writeJson('rowdel/ModA/items/del.json', { Wood: null });
    writeJson('rowdel/ModB/items/edit.json', { Wood: { Price: 99 } });
    run('check-stack: item row-delete vs edit -> exit 1',
      stack(join(stackDir, 'rowdel')), 1, 'row-delete-edit');

    // 4. DT_ItemLotteryDataTable: numeric key collision + shared pool weight dilution + duplicate item + dead slot
    writeJson('lottery/ModAlpha/loot.json', {
      DT_ItemLotteryDataTable: {
        '9000': { FieldName: 'Grass01', SlotNo: 1, WeightInSlot: 25, StaticItemId: 'PalSphere' },
        Alpha_Grass01_1: { FieldName: 'Grass01', SlotNo: 1, WeightInSlot: 30, StaticItemId: 'GoldCoin' },
      },
      DT_FieldLotteryNameDataTable: {
        Grass01: { ItemSlot15_ProbabilityPercent: 0 },
      },
    });
    writeJson('lottery/ModBeta/loot.json', {
      DT_ItemLotteryDataTable: {
        '9000': { FieldName: 'Grass01', SlotNo: 1, WeightInSlot: 40, StaticItemId: 'PalSphere_Mega' },
        Beta_Grass01_1: { FieldName: 'Grass01', SlotNo: 1, WeightInSlot: 20, StaticItemId: 'GoldCoin' },
        Beta_DeadSlot_1: { FieldName: 'Grass01', SlotNo: 15, WeightInSlot: 10, StaticItemId: 'Herbs' },
      },
    });
    const lotRes = run('check-stack: DT_ItemLotteryDataTable collision + pool + dead-slot -> exit 1',
      stack(join(stackDir, 'lottery'), '--values', 'values', '--json'), 1);
    const lotJson = JSON.parse(lotRes.stdout);
    assert('check-stack: detects numeric lottery key collision advising unique prefix',
      lotJson.conflicts.some((c) => c.kind === 'lottery-key-collision' && c.remediation.includes('unique mod-prefixed keys')));
    assert('check-stack: detects duplicate StaticItemId in shared (FieldName, SlotNo) pool',
      lotJson.conflicts.some((c) => c.kind === 'lottery-duplicate-item' && c.message.includes('GoldCoin')));
    assert('check-stack: computes WeightInSlot dilution against vanilla values/',
      lotJson.conflicts.some((c) => c.kind === 'lottery-weight-dilution' && c.message.includes('vanilla weight')));
    assert('check-stack: detects cross-table dead slot zeroed by another mod',
      lotJson.conflicts.some((c) => c.kind === 'lottery-dead-slot' && c.severity === 'error'));

    // Dilution-only case: exit 0 normally, exit 1 under --strict
    writeJson('dilution/ModOne/loot.json', {
      DT_ItemLotteryDataTable: {
        One_Grass01_1: { FieldName: 'Grass01', SlotNo: 1, WeightInSlot: 15, StaticItemId: 'Wood' },
      },
    });
    writeJson('dilution/ModTwo/loot.json', {
      DT_ItemLotteryDataTable: {
        Two_Grass01_1: { FieldName: 'Grass01', SlotNo: 1, WeightInSlot: 25, StaticItemId: 'Stone' },
      },
    });
    run('check-stack: lottery weight dilution warns without failing by default',
      stack(join(stackDir, 'dilution'), '--values', 'values'), 0, 'lottery-weight-dilution');
    run('check-stack: lottery weight dilution fails under --strict',
      stack(join(stackDir, 'dilution'), '--values', 'values', '--strict'), 1, '(strict)');

    // 5. Official Workshop packages: InstallRule destination overlap + Dependencies order via PalModSettings.ini
    mkdirSync(join(stackDir, 'workshop/Mods/Workshop/100/Logic'), { recursive: true });
    writeFileSync(join(stackDir, 'workshop/Mods/Workshop/100/Logic/Shared.pak'), 'a');
    writeJson('workshop/Mods/Workshop/100/Info.json', {
      PackageName: 'CoreMod',
      Version: '1.0.0',
      InstallRule: [{ Type: 'LogicMods', Targets: ['./Logic/Shared.pak'] }],
    });
    mkdirSync(join(stackDir, 'workshop/Mods/Workshop/200/Logic'), { recursive: true });
    writeFileSync(join(stackDir, 'workshop/Mods/Workshop/200/Logic/Shared.pak'), 'b');
    writeJson('workshop/Mods/Workshop/200/Info.json', {
      PackageName: 'AddonMod',
      Version: '1.0.0',
      Dependencies: ['CoreMod'],
      InstallRule: [{ Type: 'LogicMods', Targets: ['./Logic/Shared.pak'] }],
    });
    writeFileSync(
      join(stackDir, 'workshop/Mods/PalModSettings.ini'),
      'bGlobalEnableMod=true\nActiveModList=AddonMod\nActiveModList=CoreMod\n'
    );
    const wsRes = run('check-stack: Workshop InstallRule overlap + Dependencies out-of-order -> exit 1',
      stack(join(stackDir, 'workshop'), '--json'), 1);
    const wsJson = JSON.parse(wsRes.stdout);
    assert('check-stack: reads PalModSettings.ini order, flags destination overlap + dep order, suggests CoreMod -> AddonMod',
      wsJson.loadOrderSource === 'palModSettings' &&
      wsJson.conflicts.some((c) => c.kind === 'package-destination') &&
      wsJson.conflicts.some((c) => c.kind === 'dependency-order') &&
      JSON.stringify(wsJson.suggestedOrder) === JSON.stringify(['CoreMod', 'AddonMod']));

    // 6. Circular Dependencies cycle detection
    mkdirSync(join(stackDir, 'cycle/Mods/Workshop/1/S'), { recursive: true });
    mkdirSync(join(stackDir, 'cycle/Mods/Workshop/2/S'), { recursive: true });
    writeJson('cycle/Mods/Workshop/1/Info.json', {
      PackageName: 'CycleA', Dependencies: ['CycleB'], InstallRule: [{ Type: 'Lua', Targets: ['./S'] }],
    });
    writeJson('cycle/Mods/Workshop/2/Info.json', {
      PackageName: 'CycleB', Dependencies: ['CycleA'], InstallRule: [{ Type: 'Lua', Targets: ['./S'] }],
    });
    const cycRes = run('check-stack: circular Dependencies detected as order-cycle -> exit 1',
      stack(join(stackDir, 'cycle'), '--json'), 1);
    const cycJson = JSON.parse(cycRes.stdout);
    assert('check-stack: cycle returns suggestedOrder=null and order-cycle error',
      cycJson.suggestedOrder === null && cycJson.conflicts.some((c) => c.kind === 'order-cycle'));
  } finally {
    rmSync(stackDir, { recursive: true, force: true });
  }
}

// Differential binary .pak unmapped-property inference (uasset.mjs + extract-tables.mjs).
// Synthesizes cooked UE5 .uasset + .uexp fixtures offline to prove single-slot,
// multi-slot (float + FString), FName candidate, differential stability report,
// and mandatory provisional: true / authoritative: false guardrails.
{
  const binDir = mkdtempSync(join(tmpdir(), 'psv-uasset-infer-'));
  const fstringBuf = (s) => {
    const raw = Buffer.from(s + '\0', 'utf8');
    const len = Buffer.alloc(4);
    len.writeInt32LE(raw.length, 0);
    return Buffer.concat([len, raw]);
  };
  const writeSyntheticUasset = (filePath, names) => {
    const pkgName = fstringBuf('/Game/Test/DT_Synth');
    const nameEntries = Buffer.concat(names.map((n) => Buffer.concat([fstringBuf(n), Buffer.alloc(4)])));
    const head = Buffer.alloc(4 * 8);
    let o = 0;
    head.writeUInt32LE(0x9e2a83c1, o); o += 4; // PACKAGE_MAGIC
    head.writeInt32LE(-8, o); o += 4; // legacy (-8 -> reads UE4 + UE5 versions)
    head.writeInt32LE(0, o); o += 4; // legacy UE3
    head.writeInt32LE(522, o); o += 4; // UE4 version
    head.writeInt32LE(1008, o); o += 4; // UE5 version
    head.writeInt32LE(0, o); o += 4; // licensee
    head.writeInt32LE(0, o); o += 4; // custom version count = 0
    const nameOffset = head.length + pkgName.length + 12;
    head.writeInt32LE(nameOffset + nameEntries.length, o); // totalHeaderSize
    const meta = Buffer.alloc(12);
    meta.writeUInt32LE(0, 0); // package flags
    meta.writeInt32LE(names.length, 4);
    meta.writeInt32LE(nameOffset, 8);
    writeFileSync(filePath, Buffer.concat([head, pkgName, meta, nameEntries]));
  };
  const encodeHeader = (entries) => {
    // entries: [{ index, isZero }] sorted ascending by index
    const frags = [];
    let cur = 0;
    const zeroBits = [];
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const skip = e.index - cur;
      const isLast = i === entries.length - 1 ? 1 : 0;
      const hasZeroes = e.isZero ? 1 : 0;
      const packed = (skip & 0x7f) | (hasZeroes ? 0x80 : 0) | (isLast ? 0x100 : 0) | (1 << 9);
      const b = Buffer.alloc(2);
      b.writeUInt16LE(packed, 0);
      frags.push(b);
      if (hasZeroes) zeroBits.push(1);
      cur = e.index + 1;
    }
    if (zeroBits.length) {
      let mask = 0;
      for (let i = 0; i < zeroBits.length; i++) if (zeroBits[i]) mask |= (1 << i);
      frags.push(Buffer.from([mask & 0xff]));
    }
    return Buffer.concat(frags);
  };
  const i32Buf = (v) => { const b = Buffer.alloc(4); b.writeInt32LE(v, 0); return b; };
  const f32Buf = (v) => { const b = Buffer.alloc(4); b.writeFloatLE(v, 0); return b; };
  const fnameBuf = (idx, num = 0) => Buffer.concat([i32Buf(idx), i32Buf(num)]);
  const packUexp = (rowBuffers) => {
    const preamble = Buffer.alloc(12); // DataTable export header bytes
    const countBuf = i32Buf(rowBuffers.length);
    const trailingTag = Buffer.from([0xc1, 0x83, 0x2a, 0x9e]);
    return Buffer.concat([preamble, countBuf, ...rowBuffers, trailingTag]);
  };

  try {
    const names = ['Lamball', 'RAID_Xenolord', 'BOSS_Jetragon', 'Tag_RaidBoss'];
    const uassetPath = join(binDir, 'DT_Synth.uasset');
    writeSyntheticUasset(uassetPath, names);
    const schema = new Map([
      [0, { name: 'Hp', type: 'IntProperty' }],
      [1, { name: 'Speed', type: 'FloatProperty' }],
    ]);
    const fakeUsmap = { version: 4, enums: new Map(), structs: new Map() };
    const schemaFor = () => schema;

    // Case 1: Single unmapped 1-byte bool/byte slot at index 2 (set on RAID_/BOSS_ rows, zero on Lamball)
    const uexp1 = join(binDir, 'DT_Single.uexp');
    writeFileSync(uexp1, packUexp([
      Buffer.concat([fnameBuf(0), encodeHeader([{ index: 0, isZero: false }, { index: 1, isZero: false }, { index: 2, isZero: true }]), i32Buf(100), f32Buf(1.5)]),
      Buffer.concat([fnameBuf(1), encodeHeader([{ index: 0, isZero: false }, { index: 1, isZero: false }, { index: 2, isZero: false }]), i32Buf(9000), f32Buf(2.0), Buffer.from([1])]),
      Buffer.concat([fnameBuf(2), encodeHeader([{ index: 0, isZero: false }, { index: 1, isZero: false }, { index: 2, isZero: false }]), i32Buf(5000), f32Buf(3.5), Buffer.from([1])]),
    ]));
    const res1 = readDataTable(uassetPath, uexp1, schema, fakeUsmap, schemaFor);
    assert('uasset inference: single trailing 1-byte slot lands cleanly and parses all 3 mapped rows',
      res1.count === 3 && res1.rows.Lamball.Hp === 100 && res1.rows.RAID_Xenolord.Hp === 9000);
    assert('uasset inference: single slot marked provisional=true, authoritative=false, BoolProperty candidate',
      res1.inferredSlots.length === 1 &&
      res1.inferredSlots[0].provisional === true &&
      res1.inferredSlots[0].authoritative === false &&
      res1.inferredSlots[0].reconciliationStatus === 'unreconciled-binary-inference' &&
      res1.inferredSlots[0].byteSize === 1 &&
      res1.inferredSlots[0].nonZeroRows === 2 &&
      res1.inferredSlots[0].candidateTypes[0] === 'BoolProperty' &&
      res1.unmapped?.provisional === true &&
      res1.unmapped?.authoritative === false);

    // Differential extraction report against baseline rows
    const baseline = {
      Lamball: { Hp: 100, Speed: 1.5 },
      RAID_Xenolord: { Hp: 8500, Speed: 2.0 },
      BOSS_Jetragon: { Hp: 5000, Speed: 3.5 },
    };
    const diff1 = diffTableExtraction(baseline, res1, { table: 'DT_PalMonsterParameter', rowStruct: 'PalCharacterParameterDatabaseRow' });
    assert('diffTableExtraction: measures mapped stability, row edits, prefix clusters, and provisional guardrails',
      diff1.provisional === true &&
      diff1.authoritative === false &&
      diff1.rowsChanged === 1 &&
      diff1.rowsUnchanged === 2 &&
      diff1.provisionalSlots[0].topRowPrefixes.some((p) => p.prefix === 'RAID_') &&
      diff1.provisionalSlots[0].topRowPrefixes.some((p) => p.prefix === 'BOSS_'));

    // Case 2: Multi-slot unmapped layout (index 2 = 4-byte float, index 3 = variable-width FString)
    const uexp2 = join(binDir, 'DT_Multi.uexp');
    writeFileSync(uexp2, packUexp([
      Buffer.concat([fnameBuf(0), encodeHeader([{ index: 0, isZero: false }, { index: 2, isZero: false }, { index: 3, isZero: false }]), i32Buf(100), f32Buf(1.25), fstringBuf('AlphaTag')]),
      Buffer.concat([fnameBuf(1), encodeHeader([{ index: 0, isZero: false }, { index: 2, isZero: false }, { index: 3, isZero: false }]), i32Buf(200), f32Buf(2.75), fstringBuf('RaidTag')]),
    ]));
    const res2 = readDataTable(uassetPath, uexp2, schema, fakeUsmap, schemaFor);
    assert('uasset inference: multi-slot backtracking solves float (4B) + FString (var) with provisional flags',
      res2.inferredSlots.length === 2 &&
      res2.inferredSlots.every((s) => s.provisional === true && s.authoritative === false) &&
      res2.inferredSlots[0].index === 2 && res2.inferredSlots[0].byteSize === 4 && res2.inferredSlots[0].candidateTypes[0] === 'FloatProperty' &&
      res2.inferredSlots[1].index === 3 && res2.inferredSlots[1].encoding === 'fstring' && res2.inferredSlots[1].candidateTypes[0] === 'StrProperty' &&
      res2.inferredSlots[1].sampleCandidateStrings?.includes('AlphaTag'));

    // Case 3: Unmapped 8-byte FName candidate slot
    const uexp3 = join(binDir, 'DT_NameSlot.uexp');
    writeFileSync(uexp3, packUexp([
      Buffer.concat([fnameBuf(0), encodeHeader([{ index: 0, isZero: false }, { index: 2, isZero: false }]), i32Buf(50), fnameBuf(3, 0)]),
      Buffer.concat([fnameBuf(1), encodeHeader([{ index: 0, isZero: false }, { index: 2, isZero: false }]), i32Buf(60), fnameBuf(3, 0)]),
    ]));
    const res3 = readDataTable(uassetPath, uexp3, schema, fakeUsmap, schemaFor);
    assert('uasset inference: 8-byte slot resolving cleanly in name table ranks NameProperty provisionally',
      res3.inferredSlots.length === 1 &&
      res3.inferredSlots[0].provisional === true &&
      res3.inferredSlots[0].authoritative === false &&
      res3.inferredSlots[0].candidateTypes[0] === 'NameProperty' &&
      res3.inferredSlots[0].sampleCandidateNames?.includes('Tag_RaidBoss'));

    // Case 4: extract-tables.mjs entry + report helpers preserve provisional flags
    const idxEntry = buildExtractionTableEntry('DT_Synth', 'PalSynthRow', 'Pal/Content/DT_Synth', res2);
    const report = buildProvisionalInferenceReport([diff1], { gameVersion: '1.1.0', steamBuildId: '25900111', usmapVersion: 4 });
    assert('extract-tables helpers: emit provisionalInferredSlots and provisional report with UE4SS caveat',
      idxEntry.provisionalInferredSlots?.length === 2 &&
      idxEntry.provisionalInferredSlots.every((s) => s.provisional === true && s.authoritative === false) &&
      report.provisional === true &&
      report.authoritative === false &&
      report.caveat.includes('UE4SS 4.0.0'));

    // Case 5: check-values.mjs rejects unacknowledged provisionalInferredSlots
    const cvDir = join(binDir, 'cv-multi');
    mkdirSync(cvDir, { recursive: true });
    const sizeRows = JSON.parse(readFileSync(join(ROOT, 'values/DT_PalSizeParameter.json'), 'utf8'));
    writeFileSync(join(cvDir, 'DT_PalSizeParameter.json'), JSON.stringify(Object.fromEntries(Object.entries(sizeRows).slice(0, 2))));
    writeFileSync(join(cvDir, 'index.json'), JSON.stringify({
      gameVersion: JSON.parse(readFileSync(join(ROOT, 'values/index.json'), 'utf8')).gameVersion,
      tables: [{
        table: 'DT_PalSizeParameter',
        rowStruct: 'PalSizeParameterDataRow',
        rows: 2,
        provisionalInferredSlots: idxEntry.provisionalInferredSlots,
        assetPath: 'x.uasset',
      }],
    }));
    run('check-values: unacknowledged multi-slot provisionalInferredSlots fails gate -> exit 1',
      ['scripts/check-values.mjs', cvDir], 1, 'DT_PalSizeParameter carries a property at index 2');
  } finally {
    rmSync(binDir, { recursive: true, force: true });
  }
}

console.log(`\n${failures ? failures + ' test(s) FAILED' : 'All tests passed ✓'}`);
process.exit(failures ? 1 : 0);
