<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/banner-light.svg" />
  <img alt="palschema-hub: Community schema registry, value browser, and validator CLI for Palworld PalSchema and Workshop mods." src=".github/assets/banner-light.svg" width="100%" />
</picture>

<p align="center">
  <a href="https://booyaka101.github.io/palschema-hub/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/btn-1-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/btn-1-light.svg" />
      <img alt="Open Browser" src=".github/assets/btn-1-light.svg" height="34" />
    </picture>
  </a>&nbsp;
  <a href="#quick-start">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/btn-2-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/btn-2-light.svg" />
      <img alt="Quick Start" src=".github/assets/btn-2-light.svg" height="34" />
    </picture>
  </a>&nbsp;
  <a href="https://github.com/Booyaka101/palschema-hub/releases/tag/v0.16.0">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/btn-3-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset=".github/assets/btn-3-light.svg" />
      <img alt="Release v0.16.0" src=".github/assets/btn-3-light.svg" height="34" />
    </picture>
  </a>
</p>

<p align="center">
  <a href="CHANGELOG.md"><img alt="registry 0.16.0" src="https://img.shields.io/badge/registry-0.16.0-c24d2c?style=flat-square&amp;labelColor=181816" /></a>
  <a href="https://github.com/Booyaka101/palschema-hub/actions/workflows/self-test.yml"><img alt="CI self-test" src="https://github.com/Booyaka101/palschema-hub/actions/workflows/self-test.yml/badge.svg?style=flat-square&amp;labelColor=181816" /></a>
  <a href="https://github.com/Okaetsu/PalSchema/releases/tag/0.6.73"><img alt="PalSchema 0.6.73" src="https://img.shields.io/badge/PalSchema-0.6.73-1f6f4a?style=flat-square&amp;labelColor=181816" /></a>
  <a href="https://github.com/Okaetsu/RE-UE4SS/releases/tag/palworld-4.0.0"><img alt="UE4SS 4.0.0" src="https://img.shields.io/badge/UE4SS-4.0.0-1f6f4a?style=flat-square&amp;labelColor=181816" /></a>
  <a href="LICENSE"><img alt="license MIT" src="https://img.shields.io/badge/license-MIT-5c5a54?style=flat-square&amp;labelColor=181816" /></a>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a>&nbsp;&middot;&nbsp;<a href="#pipeline">Pipeline</a>&nbsp;&middot;&nbsp;<a href="#compatibility--version-diff">Compatibility</a>&nbsp;&middot;&nbsp;<a href="#telemetry">Telemetry</a>&nbsp;&middot;&nbsp;<a href="#reference">Reference</a>&nbsp;&middot;&nbsp;<a href="#live-deployments">Deployments</a>
</p>

**Palworld raw-table schema registry, browser, and validator CLI** for [PalSchema](https://github.com/Okaetsu/PalSchema) mods and official [Palworld](https://store.steampowered.com/app/1623730/Palworld/) Workshop packages. PalSchema lets modders patch Palworld DataTables with JSON, yet there has been no browsable list of what fields each table has ([PalSchema issue #53](https://github.com/Okaetsu/PalSchema/issues/53), open since Aug 2025). `palschema-hub` ships 31 SDK-verified DataTable JSON Schemas, the `Info.json` Workshop contract, 39,075 extracted Palworld 1.1.1 rows across 26 tables, a static GitHub Pages browser, and the [`palschema-validate`](https://www.npmjs.com/package/palschema-validate) CLI (`0.9.0`, MIT).

- **Versions:** Palworld `1.1.1`, PalSchema `0.6.73`, UE4SS `4.0.0` (registry `v0.16.0`, SDK head `e663245`).
- **CLI quickstart:** `npx palschema-validate ./mods/` (Node.js >= 18; official Workshop packages: `npx palschema-validate check-package ./MyMod`).
- **Downloads & browser:** [GitHub Pages browser](https://booyaka101.github.io/palschema-hub/) | [Nexus Mods (offline archive)](https://www.nexusmods.com/palworld/mods/4084)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/demo-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/demo-light.svg" />
  <img alt="palschema-hub terminal replay" src=".github/assets/demo-light.svg" width="100%" />
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Quick Start

Validate PalSchema mod JSON/JSONC files (raw tables, pal-loader, or item-loader), scan across Palworld version diffs, or verify an official Workshop package (`Info.json` and `InstallRule`):

```bash
# Validate mods against the newest known game schemas
npx palschema-validate ./mods/

# Pin a specific PalSchema release to flag newer loader keys and check UE4SS requirements
npx palschema-validate --palschema-version 0.6.3 mod.json

# Scan mods for fields removed or renamed between two game versions
npx palschema-validate --migrate 0.7.2..1.0 ./mods/

# Validate an official Workshop package folder (no registry or network required)
npx palschema-validate check-package ./MyMod

# Run against the schemas in THIS checkout (no publish needed)
node cli/dist/index.js --registry . tests/valid-mod.json    # exit 0
node cli/dist/index.js --registry . tests/invalid-mod.json  # exit 1
```

Browse online with zero setup: [Schema browser](https://booyaka101.github.io/palschema-hub/), [Table values](https://booyaka101.github.io/palschema-hub/values.html), [Items](https://booyaka101.github.io/palschema-hub/items.html), [Buildings](https://booyaka101.github.io/palschema-hub/buildings.html), [Version diffs](https://booyaka101.github.io/palschema-hub/diff.html), and [Package checker](https://booyaka101.github.io/palschema-hub/package.html).

Requirements: Node.js >= 18 (uses global `fetch`). Verified on Node 22.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Pipeline

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/pipeline-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/pipeline-light.svg" />
  <img alt="palschema-hub architecture pipeline" src=".github/assets/pipeline-light.svg" width="100%" />
</picture>

- **`/schemas/v1.0/*.schema.json`**: 31 per-table JSON Schemas, one per moddable DataTable, plus `PalStaticItemData.schema.json`.
- **`/schemas/index.json`**: machine-readable table-name to schema-path listing.
- **`/schemas/info-json.schema.json`**: JSON Schema for an **official Workshop package's** `Info.json` (Palworld's first-party mod system, alongside the UE4SS-era PalSchema format).
- **`/values/<Table>.json`**: the **current row values** for 26 of those tables (39,075 rows, Palworld 1.1.1), read out of the game's own cooked DataTables. Browse them at [`values.html`](https://booyaka101.github.io/palschema-hub/values.html). `DT_PalDropItem` and `DT_PassiveSkill_Main` gained mid-struct fields in 1.1.1 and are listed in `values/index.json` `unsupported` until a 1.1.1 `Mappings.usmap` or SDK regeneration lands.
- **`/index.html`**: zero-build, searchable schema browser hosted on GitHub Pages.
- **`/cli/`**: `palschema-validate` (alias `palsc`), an ajv-powered CLI that validates mod JSON/JSONC and official Workshop packages locally or in CI.
- **`/.github/workflows/palschema-ci.yml.example`**: drop-in CI workflow template for mod repos.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Compatibility & Version Diff

[![Palworld 1.1.1](https://img.shields.io/badge/Palworld-1.1.1-c24d2c)](versions.json)

**Compatible with PalSchema 0.6.73 + the [UE4SS build it requires](https://github.com/Okaetsu/RE-UE4SS/releases/tag/palworld-4.0.0) (UE4SS 4.0.0, tag `palworld-4.0.0`, released December 3 2026).** SDK head pinned at `SDK e663245` (`localcc/PalworldModdingKit`).

Every Palworld patch can add, remove, or rename DataTable row-struct fields. Below is a verified `0.7.2..1.0` delta on `PalCharacterParameterDatabaseRow` (shared by `DT_PalMonsterParameter` and `DT_PalHumanParameter`):

```diff
--- PalCharacterParameterDatabaseRow (Palworld 0.7.2)
+++ PalCharacterParameterDatabaseRow (Palworld 1.0)
- OverridePartnerSkillTextID : FName
+ OverridePartnerSkillNameTextID : FName
+ OverridePartnerSkillDescTextID : FName
+ EnemyWazaCoolTimeRate : float
+ BestWorkSuitability : EPalWorkSuitability
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Telemetry

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/metrics-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/metrics-light.svg" />
  <img alt="palschema-hub measured telemetry" src=".github/assets/metrics-light.svg" width="100%" />
</picture>

- **Real published mods:** `npm test` validates four real PalSchema mods from Nexus (provenance: [`tests/real-mods/SOURCES.md`](tests/real-mods/SOURCES.md)). **Palvolve**, **Unlimited Buildings**, and **Old School Loot** validate clean (10/10 files). **Accessory Condenser** warns on one genuinely stale field (`RedialIndex`, removed from the game), the same warning PalSchema logs at load time as `Property 'RedialIndex' not found in Row ...`, promoted to a failing error with `--strict`.
- **Automated currency checks:** `npm run versions:check` tracks seven live axes (Steam news, SDK head & `Source/Pal/Public`, PalSchema releases, `items.schema.json` blob SHA, required UE4SS build, and all three value lanes). An eighth local check in `npm run check:values` compares extracted pak layouts against `versions.json`.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Reference

<details>
<summary><strong>PalSchema 0.6.1 to 0.6.73 compatibility details</strong></summary>

No DataTable field, path, or row-validation behavior changed in 0.6.1 -> 0.6.73 (checked against the diffs, not just the release notes). What did change:

- **0.6.4** lets new pals carry ranch suitability through `RanchActionData` in pals JSON ([#143](https://github.com/Okaetsu/PalSchema/pull/143)), a key that exists only in PalSchema's loader, never on a UE row struct. This registry tracks it (and every other loader-implemented key) in [`structs/loader-overlay.json`](structs/loader-overlay.json), read off the loader source with per-entry provenance.
- **0.6.5** rewrote the constraints in PalSchema's own `assets/schemas/items.schema.json` ([#145](https://github.com/Okaetsu/PalSchema/pull/145)). Those are now **ported into this registry's item-loader schema** (see [`structs/upstream-constraints.json`](structs/upstream-constraints.json)), so the validator catches bad icon paths, out-of-range values, and missing new-item fields it used to wave through.
- **0.6.6, 0.6.7, 0.6.71, 0.6.72, and 0.6.73** touch nothing this registry derives from: 0.6.6 is only the UE4SS bump to `2281fa31`, 0.6.7 fixes an `FSoftObjectPtr` crash in the appearance loader ([#149](https://github.com/Okaetsu/PalSchema/pull/149)), 0.6.71 is a signature refresh (`include/SDK/PalSignatures.h`, two lines) on the same UE4SS build, 0.6.72 bumps the `deps/RE-UE4SS` submodule to UE4SS `4.0.0` alongside `version.h`, and 0.6.73 refreshes signatures for patch 1.1 on the same UE4SS `4.0.0` build (`deps/RE-UE4SS` and `version.h` only). The upstream `0.6.4...0.6.73` compare leaves `assets/schemas/items.schema.json` at blob `b41a965` across all tags, and adds no loader key to any of `PalItemModLoader`, `PalMonsterModLoader`, or `PalHumanModLoader`.
- **0.6.3** fixed `.jsonc` schema application ([#139](https://github.com/Okaetsu/PalSchema/pull/139)) and added unknown-property warnings to the item loader ([#138](https://github.com/Okaetsu/PalSchema/pull/138)), the same warn-don't-reject semantics `palschema-validate` adopted in 0.4.0.

Validated against real published PalSchema mods; see [`tests/real-mods/SOURCES.md`](tests/real-mods/SOURCES.md).

</details>

<details>
<summary><strong>About the schema data (provenance and typing conventions)</strong></summary>

The schemas are built from **two real game-data sources**, cross-checked:

1. **Observed row data** from the public FModel DataTable dump in [`blaynem/paldex`](https://github.com/blaynem/paldex) (Jan 2024), providing real example values and observed serialization shapes.
2. **Current-game row structs** from the decompiled SDK [`localcc/PalworldModdingKit`](https://github.com/localcc/PalworldModdingKit) (commit `62fad41`, pushed 2026-07-11), authoritative field **names and C++ types** for today's Palworld 1.x. Every schema's field list is verified against its row struct header (`scripts/augment-from-sdk.mjs`): fields the game added since the dump are included (e.g. `InstallMaxNumInBaseCamp`, `CraftExpRate`, drop slots 6-10), and fields the game removed or renamed are dropped (e.g. `RedialIndex` -> `SortId`, `PalID` -> `PalId`, `HP` -> `Hp`). A few moddable tables that postdate the dump entirely (e.g. `DT_FieldLotteryNameDataTable`, used by drop-rate mods) are emitted from the SDK headers alone via `scripts/derive-sdk-tables.mjs`, with each table to struct mapping confirmed by a real mod that patches it.

Typing conventions match PalSchema's own generator and loader (verified in its `JsonSchemaGenerator.cpp` / `PropertyHelper.cpp` / `PalRawTableLoader.cpp`):

- ints -> `integer`, floats -> `number`, `FName`/`FString`/`FText` -> `string`. Integer-ness comes from the SDK header, not from the dump: JSON has no integer type, so 158 `int32` columns were typed `number` (and accepted `1.5`) until 0.7.0 aligned them.
- **Arrays accept both PalSchema forms**: a plain `[...]` (replaces the game array) or `{"Action": "Clear", "Items": [...]}` (optionally clear, then append).
- Enum fields are `string` and list the current game's enum values in their description (both `EEnum::Value` and short `Value` spellings are accepted in-game).
- `$Filters` (PalSchema's wildcard-row filter metadata) is allowed in any row.

This is a **community-derived registry**, *not* the output of PalSchema's own Schema Generator (UE4SS Debugging Tools -> *Pal Schema* tab -> *Generate JSON Schema Files*, a local-only artifact that is not published anywhere). If you run the official generator, its output can **supersede** these files with zero code changes: drop the `*.schema.json` files into `schemas/v<palworld_version>/` and run `npm run index`.

> Data credit: DataTable dumps © their extractors ([`blaynem/paldex`](https://github.com/blaynem/paldex)); SDK headers via [`localcc/PalworldModdingKit`](https://github.com/localcc/PalworldModdingKit). PalSchema © [Okaetsu](https://github.com/Okaetsu/PalSchema). This repo only redistributes *derived structure* (field names/types), not game assets.

</details>

<details>
<summary><strong>Validator CLI: palschema-validate (flags, constraints, exit codes)</strong></summary>

Validates PalSchema mod files. A mod file targets one or more DataTables by name:

```jsonc
{
  "DT_PalDropItem": {
    "ChickenPal000": { "ItemId3": "Pizza", "Rate3": 100.0, "min3": 1, "Max3": 1 }
  }
}
```

The CLI recognizes all three PalSchema mod-file shapes: **raw table files** (top-level `DT_*` keys, or a `$schema` field / `DT_*`-prefixed filename), **pal-loader files** (`{ "<CharacterId>": {...} }`, from a `pals/` folder or by their fields), and **item-loader files** (`{ "<ItemId>": {...} }`, `items/` folder or fields; a `null` entry is the delete syntax). It fetches the right schema from the registry (`DT_PalMonsterParameter` plus the loader overlay for pals, `PalStaticItemData` derived from the `UPalStaticItemData*` class headers for items), validates every row with **ajv**, and prints field-level errors. `.json` and `.jsonc` behave identically.

Item-loader files also get the **value constraints from PalSchema's own `items.schema.json` (0.6.5)**, ported field by field in [`structs/upstream-constraints.json`](structs/upstream-constraints.json): `IconTexture` must be a `/Game` path whose asset name repeats after the dot (`T_icon_X.T_icon_X`; a mismatch is reported naming both parts) or a `$resource/<Mod>/<Image>` import; `VisualBlueprintClassSoft` needs the `_C` class suffix; `Rarity` is 0-4, `Rank`/`Price` >= 0, `MaxStackCount` >= 1 (above 9999 warns because the game duplicates items past that); and `Weight`, `CorruptionFactor`, `Durability`, `SneakAttackRate`, and `Recipe.WorkAmount` must be **float literals** (`1.0`, not `1`), checked on the raw file text because `JSON.parse` erases the difference. The upstream required list (`Type, IconTexture, TypeA, TypeB, Rank, Rarity, MaxStackCount`, plus `Product_Count/WorkAmount/Material1_Id/Material1_Count` inside `Recipe`) applies **only when the entry has a `Type` key**: `Type` is required when adding and ignored when editing, so a partial patch of an existing item stays valid. A field used outside its item class (`WazaID` on a Weapon, `HPValue` on a Consumable) warns with the class that declares it (the loader ignores it; the game also warns since 0.6.3). The scoping is keyed on `Type` with `if`/`then`, derived from the SDK class headers; upstream's own per-Type `anyOf` branches don't actually enforce scope, and its Weapon branch's `AttackPower` is a typo for `AttackValue` (this registry scopes the real name and doesn't add the typo).

A key the schema doesn't declare is a **warning with a did-you-mean suggestion, not a rejection**, the semantics PalSchema itself is adopting ([Okaetsu/PalSchema#134](https://github.com/Okaetsu/PalSchema/issues/134)), so a legitimately-new game field can never turn into a build-breaking false positive. Each warning also says whether the game would catch it:

- **Item-loader files:** since 0.6.3 PalSchema itself warns about unknown properties at load time ([#138](https://github.com/Okaetsu/PalSchema/pull/138)), so there this scan duplicates the in-game warning; its value is catching the typo in CI, before anyone launches the game.
- **Pal-loader files:** the pal loader has **no warning branch at all**, so an unknown key is silently dropped in game ([#134](https://github.com/Okaetsu/PalSchema/issues/134), still open). A typo'd pal field is caught by this scan and by nothing else.
- **Raw table files:** the raw loader has always warned in game; behavior here is unchanged.

PalSchema's pseudo-keys (`$Filters`, the `{"Action":"Clear","Items":[...]}` array wrapper) and its loader-implemented keys (`RanchActionData`, `Loot`, `AbilitiesByLevel`, `Recipe`, `Type`, ...; see [`structs/loader-overlay.json`](structs/loader-overlay.json)) never warn:

```
WARN mods/pals/mypal.json:Lamball unknown field "rarity" - did you mean "Rarity"? (not caught in game: PalSchema's pal loader silently ignores unknown fields - Okaetsu/PalSchema#134)
1 file validated, 0 errors, 1 unknown-key warning
```

`--palschema-version <v>` targets a specific PalSchema release: loader keys newer than the target are flagged with the release they need, not a generic unknown-field message:

```
$ palschema-validate --palschema-version 0.6.3 pals/mynewpal.json
WARN pals/mynewpal.json:MyNewPal "RanchActionData" requires PalSchema >= 0.6.4 when adding new pals; edits to existing pals are unaffected (you targeted 0.6.3) - https://github.com/Okaetsu/PalSchema/pull/143
```

**Exit codes:** `0` = all files pass (warnings alone never fail a run). `1` = any type/shape error, breaking `--migrate` field, or bad usage, or any warning when `--strict` (the CI mode) is given. `2` = the registry itself could not be read (bad `--registry`, network failure, or a GitHub rate limit), so nothing was validated. A table this registry simply does not carry stays a warning; only a registry that could not answer at all is exit 2.

**Options**

| flag | meaning |
|---|---|
| `--version <v>` | Palworld version to validate against (default: the newest the registry knows) |
| `--palschema-version <v>` | PalSchema release to target (e.g. `0.6.73`); flags newer loader keys and prints the required UE4SS build. Unknown values fail loudly |
| `--check-ue4ss` | show the recorded PalSchema-to-UE4SS compatibility matrix (or check one release with `--palschema-version`) and exit |
| `--migrate <a>..<b>` | scan mods for fields removed/retyped between two game versions (e.g. `0.7.2..1.0`), mutually exclusive with `--version` |
| `--registry <r>` | schema source: a base URL, **or** a local repo-root path (`.`). Default: `https://raw.githubusercontent.com/<owner>/palschema-hub/main` |
| `--owner <o>` | GitHub owner for the default registry URL (default `Booyaka101`, or `$PALSCHEMA_OWNER`) |
| `--strict` | CI mode: promote warnings to errors (exit 1) |
| `--json` | emit one machine-readable object in `check-package` mode |
| `-h, --help` | usage |

</details>

<details>
<summary><strong>Official mods (Workshop) and check-package</strong></summary>

Palworld also ships a **first-party mod system**: packages live under `Mods/Workshop/<folder>/Info.json`, declare an array of `InstallRule` entries, and on the next launch the loader deploys them, creating `Mods/ManagedMods/<PackageName>/InstallManifest.json`, while selection happens via `ActiveModList` in `Mods/PalModSettings.ini` (or a `-workshopdir` launch argument). A rule names a **Type** (the install root inside the game directory: `UE4SS`, `Lua`, `PalSchema`, `LogicMods`, `Paks`) and **Targets** (the package-relative paths to copy there). This hub validates **both** the older PalSchema (UE4SS) JSON format and official Workshop packages.

The CLI mode is `check-package` (alias: `palsc`, same binary):

```bash
npx palschema-validate check-package ./MyMod
```

Real run against the labelled example package in [`examples/official-mod/`](examples/official-mod/Info.json):

```
✓ examples\official-mod - "ExampleMod" v1.0.0
    rule 1: Lua -> Mods/NativeMods/UE4SS/Mods/ExampleMod  (./Scripts)
    rule 2: Paks -> Pal/Content/Paks/~WorkshopMods/ExampleMod  (./Paks/ExampleMod_P.pak · server)
official package OK: 2 rules validated
1 package checked, 0 errors, 0 warnings
```

And a broken one, after changing rule 2's target to `../save`:

```
✗ tests\fixtures\packages\escape - "MyMod" v1.0.0
    rule 1: Lua -> Mods/NativeMods/UE4SS/Mods/MyMod  (./Scripts)
    rule 2: Destination escapes game directory: ../save
1 package checked, 1 error, 0 warnings
```

What it checks (exit 0 = valid, 1 = errors; warnings and notes never fail a run, `--strict` promotes them):

- `Info.json` parses: **UTF-8 BOM and UTF-16 encodings are detected, decoded, and reported**, so a file saved by a scripting tool is checked instead of rejected.
- Required keys: `PackageName` (non-empty string) and the `InstallRule` array. The `InstallRules` spelling is accepted **as an alias with a warning**; the official key is singular (read off Pocketpair's own uploader source, [`Models/ModInfo.cs`](https://github.com/pocketpairjp/PalworldModUploader/blob/main/PalworldModUploader/Models/ModInfo.cs)).
- Every rule: a `Type` (unknown values warn, official ones name their install root), `Targets` as a non-empty array of non-empty strings, `IsServer` a boolean when present. A package with no `IsServer: true` rule gets a note that dedicated servers will not run it.
- Every Target **exists inside the package folder**, and **no Target escapes the game directory** (any `..` segment is the error above, because the rule's destination would land outside the game).
- **Duplicate `PackageNames` fail, naming every declaring path**, across a Workshop root and nested inside one package. Only one of them would ever be enabled, and the order is not guaranteed.
- A `Mods/ConfigOverrides` directory next to the package is scanned: folders keyed by a scanned `PackageName` **or a numeric Workshop ID** have their JSON files parsed; any other folder is an informational note only.
- When a scan covers a Workshop root or game directory, a sibling `Mods/PalModSettings.ini` is linted too: `bGlobalEnableMod=false` warns (nothing will load), a package absent from `ActiveModList` is noted as present-but-not-enabled, and an `ActiveModList` entry naming no scanned package is noted in the other direction. Single-package scans skip this so checking one mod of ten does not produce noise about the other nine.
- Extras: an absent `Version` is noted (the loader detects updates by comparing Version strings), declared `Dependencies` are surfaced, and a declared `Thumbnail` that is not in the package warns.

`--json` prints one machine-readable object (`packages` / `palModSettings` / `configOverrides` / `summary`) instead of human output (same exit codes, nothing else on stdout) so a mod repo can turn findings into CI annotations.

Like `--migrate`, this mode needs **no registry, no network, and no dependencies**: it reads only the package folder, so it runs straight from the offline archive and in CI. The field contract also ships as a standalone JSON Schema: [`schemas/info-json.schema.json`](schemas/info-json.schema.json).

The hub includes a [package checker page](https://booyaka101.github.io/palschema-hub/package.html) showing the **official / UE4SS badge** for any pasted JSON (or a loaded file, or the labelled examples it fetches from [`examples/`](examples/README.md)) plus the same JSON-level rules; the CLI remains the full check because only it can see the package folder. Test fixtures for every case above live in [`tests/fixtures/packages/`](tests/fixtures/packages/).

</details>

<details>
<summary><strong>Extracted table values, item reference, and building reference</strong></summary>

### Every table's values, from the game itself

[`values.html`](https://booyaka101.github.io/palschema-hub/values.html) browses the **current row values for 26 of the 31 registry tables (39,075 rows, Palworld 1.1.1)**: pals, waza, recipes, items, lotteries, and the rest, each row with a paste-ready raw-table patch. `values/<Table>.json` is the same data as plain JSON, and `values/index.json` lists what shipped, the row struct each table uses, and which five tables do not extract yet (with the reason, including the 1.1.1 mid-struct shifts on `DT_PalDropItem` and `DT_PassiveSkill_Main`).

This is read out of the game's own cooked DataTables by `scripts/extract-tables.mjs` (`npm run extract`), not scraped: `Pal-Windows.pak` (pak v11) -> full directory index -> the file's own block table -> Oodle -> the package name table -> unversioned properties, resolved through a `.usmap` mappings file. Palworld statically links Oodle and ships no redistributable `oo2core`, so decompression goes through `tools/ooz-decompress`, a small Rust helper built on the pure-Rust `oozextract` crate. **You only need any of that to re-extract**: the registry ships the JSON, and the CLI never touches it.

`npm run check:values` validates every extracted row against the published schema for its table. The two come from independent sources (schemas from SDK headers plus a community dump, values from the game), so them agreeing is real evidence for both. It immediately caught seven asset-reference fields typed `object` that would have rejected the plain asset paths the game itself stores, and it also cross-checks the extracted item table against the scraped `items.json` so scrape drift is caught. Values are **derived data** (numbers and identifiers only). No game asset is redistributed.

### Item asset reference (values, not just schemas)

[`items.html`](https://booyaka101.github.io/palschema-hub/items.html) is a searchable per-item **value** reference for `DT_ItemDataTable` (**2,496 rows, Palworld 1.1.1, 2026-12-22**; base from paldb.cc v1.0.5 with changed fields and 51 new rows synced from the 1.1.1 cooked pak, Steam build `27405241`, via `scripts/sync-from-pak.mjs`): row name -> `ItemActorClass` / `ItemStaticClass` / `ItemDynamicClass` / visual fields, plus stats (`SortId`, `Rarity`, `Durability`, Defense/Health) and the full row JSON to copy as a base for variants. Motivated by [PalSchema #53](https://github.com/Okaetsu/PalSchema/issues/53): cloning an equipment row without its `ItemActorClass` silently loses the model in-game (the game ships variants by pointing at another item's actor, e.g. LightzHelmet -> `"IronHelmet"`). Machine-readable: [`items.json`](https://booyaka101.github.io/palschema-hub/items.json).

Until 0.4.0 the values came from the public paldex FModel dump, frozen at Jan-2024 (947 rows, with the dead field `SortID`, which the current game renamed to `SortId`). Now `scripts/build-items.mjs` scrapes **[paldb.cc](https://paldb.cc/en/Items_Table)** (robots.txt `Allow: /`; 2,466 listed rows at 1.0.4), one cached page per item, one row per rarity variant. The scrape reads paldb's version footer and refuses to write if it disagrees with the build the script claims to capture, and the page cache is keyed by game version. **Merge rule:** fields paldb.cc doesn't render (`VisualBlueprintClassSoft`, `DropItemType`, `GrantEffect*`, `TechnologyTreeLock`, ...) are filled from the old paldex file where the row existed in Jan-2024; **paldb wins every conflict**; the per-row split is recorded in `fieldSources`; rows only in the old file are kept (marked by `fieldSources[row].paldb = []`). A few TEST/untranslated rows have no paldb page and are absent (~20 of 2,466, reported by the build).

Gate: `npm run check:items` validates every row against `schemas/v1.0/DT_ItemDataTable.schema.json` (ajv strict, `additionalProperties: false`) and asserts freshness (>= 2,400 rows, **no `SortID` anywhere**, the 1.0-only `SFHelmet` row present, >= 200 real `ItemActorClass` values, `fieldSources` complete). Regenerate any time with `npm run items` (pages cache under `.cache/paldb/`); parsed fields not in the schema are printed at the end.

### Building reference (two tables, one row name)

[`buildings.html`](https://booyaka101.github.io/palschema-hub/buildings.html) is the same idea for buildings (**483 rows, Palworld 1.1.1**; base from paldb.cc v1.0.5 with changed DataTable fields synced from the 1.1.1 cooked pak, Steam build `27405241`, via `scripts/sync-from-pak.mjs`) and untangles the common trap (issue #21): a building spans **two DataTables sharing one row name**. The Egg Incubator is `HatchingPalEgg` in `DT_MapObjectMasterDataTable` (world-object side: `Hp`, `Defense`, `DeteriorationDamage`, ...) **and** in `DT_BuildObjectDataTable` (build side: `TypeA`/`TypeB`, `Rank`, `SortId`, `BuildExpRate`, ...), while the unlocking `DT_TechnologyRecipeUnlock` row prefixes it (`Special_HatchingPalEgg`, with `UnlockBuildObjects: ["HatchingPalEgg"]`). Each building page shows both rows, the materials mapped back to item Codes, and copy/paste JSON for a raw-table mod.

`scripts/build-buildings.mjs` scrapes paldb.cc's ten construction category pages, routes every field to the table whose schema declares it (the two schemas share no field name), and refuses to write when paldb's version footer disagrees with the target build. Fields paldb doesn't render (`BlueprintClassName`, `RequiredBuildWorkAmount`, raw `Material1..4` columns) are absent, not zero. Gate: `npm run check:buildings`, run by `npm test`. Because those category indexes cover a shifting subset (the 1.0.4 crawl stopped listing 16 buildings including `HatchingPalEgg` even though `DT_BuildObjectDataTable` is byte-identical across 1.0.3 and 1.0.4), anything carried by the previous file is queued by display name and re-read from its own page; `_provenance.carriedForwardRows` counts them.

### Lottery buildings (the Ancient Relic Recycler)

Not every producing building uses `DT_ItemRecipeDataTable`. The **Ancient Relic Recycler** (`AncientRelicRecycler`) has no recipe rows at all, which is why searching for `AncientRelicRecycler_WorldTreeRelic_01`...`_05` turns up nothing (asked on the Nexus posts tab). Those names are **lottery names**, and the chain runs through three places, only two of which PalSchema can reach:

1. **The building blueprint** holds `UPalMapObjectRecyclerParameterComponent`, whose `RelicItemSettings` is a `TMap<ItemId, FPalRecyclerRelicItemSetting>` mapping each input relic (`WorldTreeRelic_01`...`_05`) to a `LotteryName` plus a `RequiredWorkAmount`. This is blueprint data, **not** a DataTable, so it is out of PalSchema's reach.
2. **`DT_FieldLotteryNameDataTable`**: one row per lottery name, holding only `ItemSlot1_ProbabilityPercent` ... `ItemSlot15_ProbabilityPercent` (the chance each slot rolls at all).
3. **`DT_ItemLotteryDataTable`**: the contents. Row keys are counters (`"1"`, `"2"`, `"3"`, ...); the join back to the lottery is the **`FieldName` column**, with `SlotNo` / `WeightInSlot` / `StaticItemId` / `MinNum` / `MaxNum` per entry.

A new recycler output is a new `DT_ItemLotteryDataTable` row under a key the table doesn't already have (`PalRawTableLoader::Apply` sends unknown keys to `AddRow`):

```json
{
  "DT_ItemLotteryDataTable": {
    "90001": {
      "FieldName": "AncientRelicRecycler_WorldTreeRelic_05",
      "SlotNo": 1,
      "WeightInSlot": 10,
      "StaticItemId": "Blueprint_AncientHelmet_4",
      "MinNum": 1, "MaxNum": 1, "NumUnit": 1
    }
  }
}
```

Two traps: `SlotNo` must be a slot the matching `DT_FieldLotteryNameDataTable` row actually rolls (`ItemSlotN_ProbabilityPercent > 0`) or the entry can never drop, and `WeightInSlot` is relative to the other entries sharing that `FieldName` + `SlotNo`, so adding one dilutes the existing pool rather than stacking on top. The same wiring drives treasure boxes and field drops. Per-table notes live in [`table-notes.json`](table-notes.json), baked into `index.json` by `scripts/build-index.mjs` and gated by `npm run check`.

Provenance: read off `PalMapObjectRecyclerParameterComponent.h` and `PalRecyclerRelicItemSetting.h` in [`localcc/PalworldModdingKit@62fad41`](https://github.com/localcc/PalworldModdingKit). The **structure** is verified; the recycler's own vanilla rows are not in the value set, so dump both tables in FModel and filter on `FieldName` before picking slot numbers or weights.

### Passive skill internal names (`Rare` = Lucky)

In `DT_PassiveSkill_Main` (last committed extraction at `v0.15.0:values/DT_PassiveSkill_Main.json`), the row key `"Rare"` is the **Lucky** passive skill (`Rank: 4`, `LotteryWeight: 100`, `ShotAttack +15`, `Defense +15`, `CraftSpeed +20`, `AddRarePal: true`, `AddPal: false`, `InvokeAlways: true`), not a rarity tier.
Its matching skill-implant consumable in `values/DT_ItemDataTable.json` and `items.json` is `"PalPassiveSkillChange_Consumable_Rare"` (`TypeB: "EPalItemTypeB::ConsumePassiveSkillChange"`, `Rarity: 4`).
Do not confuse passive skill row keys with `DT_ItemDataTable`'s numeric `Rarity` field (`0..4 = Common, Uncommon, Rare, Epic, Legendary` in `schemas/v1.0/PalStaticItemData.schema.json`).
Note: `DT_PassiveSkill_Main` is currently listed under `values/index.json` `unsupported` for Palworld 1.1.1 pending an updated `Mappings.usmap` or SDK regeneration.

</details>

<details>
<summary><strong>Version diffs, SDK commit pins, aliases, and staleness detection</strong></summary>

[`diff.html`](https://booyaka101.github.io/palschema-hub/diff.html) shows the field-level delta between any two game versions, and `npx palschema-validate --migrate 0.7.2..1.0 ./mods/` scans your mod for removed or retyped fields:

```
palschema-validate · migrate 0.7.2 -> 1.0 · 1 file(s)

  ✗ tests/migrate-fixtures/partner-skill.json
      tests/migrate-fixtures/partner-skill.json > DT_PalMonsterParameter > ChickenPal000 > OverridePartnerSkillTextID: removed in 1.0 (was FName) - possible rename to OverridePartnerSkillNameTextID (medium confidence)

1 file(s) scanned · 1 breaking field(s) in 1 file(s)
```

Rename suggestions are **heuristic and labelled**: *high* confidence means an identical C++ type and the same name up to case/underscores (`HP` -> `Hp`); *medium* means the same type and one name derivable from the other by one inserted/deleted substring (the partner-skill case above); anything else is reported plainly as removed + added with no rename claim.

Each version is pinned to the [localcc/PalworldModdingKit](https://github.com/localcc/PalworldModdingKit) commit that regenerated `Source/Pal/Public` for that game build (`versions.json`); parsed field snapshots are committed under `structs/` and pairwise deltas under `diffs/`:

| Palworld | SDK commit | date |
|---|---|---|
| 0.3.1 | `5e2ce8f` | 2024-06-28 |
| 0.3.7 | `42e4865` | 2024-09-18 |
| 0.3.8 | `8532ae7` | 2024-09-27 |
| 0.3.9 | `2592597` | 2024-10-01 |
| 0.4.11 | `41acdeb` | 2025-01-09 |
| 0.5.0 | `4a2e161` | 2025-03-21 |
| 0.6.0 | `cac6969` | 2025-06-25 |
| 0.6.4 | `10354a8` | 2025-07-31 |
| 0.7.0 | `b08d51a` | 2025-12-17 |
| 0.7.1 | `e66b515` | 2026-01-26 |
| 0.7.2 | `4dcdc78` | 2026-02-16 |
| 1.0 | `98ee60d` | 2026-07-11 |

> **Alias caveat:** Palworld **0.7.3**, **1.0.1**, the **1.0.2** patch line (v1.0.2 · v1.0.2.100993 "Mod Support Improvement" · v1.0.2.101103), **1.0.3** ("Balance Adjustments & Bug Fixes"), **1.0.4** (same title), and **1.0.5** ("Bug fixes") shipped **no** row-struct (header) changes, so they alias `0.7.2` / `1.0` respectively. The CLI and diff page say so explicitly (`--migrate 1.0.1..1.0.2` -> "no row-struct changes ... both alias Palworld 1.0, SDK e663245") instead of pretending a diff exists. `Source/Pal/Public` was last regenerated at `98ee60d` (2026-07-11), and each alias records the shas it was checked against in `versions.json` `aliases[...].aliasReason`. Note also that 0.7.0 -> 0.7.2 changed no row structs.

> **1.0.4 / 1.0.5 SDK proxy limit:** `Source/Pal/Public` did not regenerate, but the game's cooked tables gained a 91st property on `PalCharacterParameterDatabaseRow` (a 1-byte value at index 90, set on 103 of the 753 `DT_PalMonsterParameter` rows and on none of `DT_PalHumanParameter`'s 433), unchanged in 1.0.5. Skipping one byte parses every row cleanly and lands on the trailing package tag. No property a mod can already write was removed, retyped, or reordered. `versions.json` `aliases["1.0.4"].gameDelta` / `aliases["1.0.5"].gameDelta` and `values/index.json` (`unmappedTrailingProperty`) record the delta.

**Staleness detection:** `npm run versions:check` compares this repo against the live world on seven axes: Steam news patch titles, PalworldModdingKit commit list (SDK head and whether `Source/Pal/Public` regenerated), most recently published [PalSchema](https://github.com/Okaetsu/PalSchema) release (by publish time rather than version max), live blob SHA of PalSchema's `assets/schemas/items.schema.json`, the UE4SS build required by that PalSchema release, and the game version recorded by `items.json`, `buildings.json`, and `values/index.json`. Exit `0` in sync, `1` stale with one diagnostic line per drift, `2` network failure. Runs as an informational CI step and in the daily cron (`refresh-items.yml`).

**Eighth axis (local pak layout):** `npm run check:values` (runs in `npm test`, no game required) fails unless `versions.json` acknowledges any `unmappedTrailingProperty` recorded in `values/index.json`, in both directions.

**Auto-bump:** `npm run versions:bump` (`scripts/bump-version.mjs`) automates alias entries when the game ships a patch without regenerating `Source/Pal/Public`. Exit `0` wrote it, `3` refuses because the SDK regenerated, `4` nothing to do, `2` network. Flags: `--dry-run`, `--no-build`, `--check-format`.

Regenerate from scratch with `npm run snapshot:all` (downloads the 12 pinned SDK tarballs into `.cache/`) and `npm run diff:all`. Only **derived field names/types** ship here, never game assets.

</details>

<details>
<summary><strong>Run it locally and repo layout</strong></summary>

```bash
# 1. (Re)generate the schema seed + catalog from real game data (needs internet)
npm run seed

# 2. Build the CLI (TypeScript -> JS)
npm run cli:build

# 3. Run the acceptance tests
npm test

# 4. Preview the browser (GitHub Pages serves these exact files, no build)
npm run serve         # -> http://localhost:8080

# Optional: re-extract values/ from a local Palworld install (needs Rust for tools/ooz-decompress)
npm run extract -- --game "D:/SteamLibrary/steamapps/common/Palworld" --usmap Mappings.usmap
npm run check:values  # every extracted row must validate against its published schema
```

```
schemas/v1.0/*.schema.json   31 per-table JSON Schemas (+ _manifest.json)
schemas/index.json             table-name -> schema-path listing (for Pages consumers)
schemas/info-json.schema.json  JSON Schema for an official Workshop package's Info.json
index.json                     { versions, schemas:{ver:[tables]}, tables:{...} } catalog
table-notes.json               hand-written per-table notes (source; baked into index.json)
index.html                     schema browser (vanilla HTML/CSS/JS, no build step)
package.html                   mod package checker (official/UE4SS badge; loads examples/)
items.html + items.json        per-item value reference for DT_ItemDataTable (asset reuse)
buildings.html + buildings.json building reference (DT_MapObjectMasterDataTable + DT_BuildObjectDataTable)
values.html + values/*.json    current row values for 26 tables (39,075 rows, Palworld 1.1.1)
tools/ooz-decompress/          Rust helper: Oodle decompression for the extractor (build on demand)
diff.html                      version-diff viewer (what changed between game versions)
versions.json                  Palworld version -> pinned SDK commit (plus aliases + sdkHead)
structs/<ver>.json             12 committed row-struct snapshots (field -> C++ type, ordered) + alias copies
diffs/<a>..<b>.json + .md      pairwise struct deltas (added/removed/retyped + rename notes)
cli/                           palschema-validate (TypeScript -> dist/*.js), ajv strict
examples/                      labelled sample inputs for the package checker (not real mods)
tests/                         valid-mod.json, invalid-mod.json, example .jsonc, wrapper-typo
tests/fixtures/packages/       official-package fixtures (valid, escape, duplicates, encodings, ConfigOverrides)
tests/real-mods/               4 real published PalSchema mods (see SOURCES.md)
tests/real-mods-broken/        deliberately-broken real mods (typed-error tests)
tests/migrate-fixtures/        --migrate scan fixtures (partner-skill rename case)
tests/currency-fixtures/       saved Steam-news/commit-list API shapes
scripts/                       derive-schemas, augment-from-sdk, derive-sdk-tables, snapshot-structs, build-diff, build-index, build-items, check-currency, bump-version, check-index, build-nexus-zip, serve (+ lib/)
nexus/                         offline archive published on Nexus Mods (zip rebuilt by npm run nexus:zip; nexus:check gates it in CI)
.github/workflows/
  pages.yml                    deploys browser + schemas to GitHub Pages (tests gate it)
  palschema-ci.yml.example     CI template for MOD repos
  self-test.yml                this repo's own CI (build + acceptance checks + currency info step)
  refresh-items.yml            daily cron: upstream-dump SHA watch, registry currency check, auto-alias PR
  guards.yml                   CI supply-chain and runner drift guards
  validate-schema-pr.yml       PR schema validation
  nexus-upload.yml             Nexus Mods archive release upload
  readme-telemetry.yml         weekly refresh of animated README SVGs and release metadata
```

</details>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/divider-light.svg" />
  <img alt="" src=".github/assets/divider-light.svg" width="100%" />
</picture>

## Live Deployments

- **Schema browser:** https://booyaka101.github.io/palschema-hub/ (GitHub Pages, deploy gated on acceptance tests)
- **Item asset reference:** https://booyaka101.github.io/palschema-hub/items.html (`DT_ItemDataTable` values)
- **Building reference:** https://booyaka101.github.io/palschema-hub/buildings.html (world + build table pairs)
- **Table values:** https://booyaka101.github.io/palschema-hub/values.html (39,075 rows across 26 tables, Palworld 1.1.1)
- **Version diff:** https://booyaka101.github.io/palschema-hub/diff.html (row-struct changes between game versions)
- **Package checker:** https://booyaka101.github.io/palschema-hub/package.html (official Workshop / UE4SS badge)
- **CLI on npm:** [`palschema-validate`](https://www.npmjs.com/package/palschema-validate) (`npx palschema-validate --version 1.0 <files>`)
- **Announcement:** [PalSchema issue #53](https://github.com/Okaetsu/PalSchema/issues/53#issuecomment-5022177544)
- **Nexus Mods page:** [PalSchema Hub - Community Schema Registry](https://www.nexusmods.com/palworld/mods/4084) (Utilities)
- **Launch post:** [x.com/KillKenny101](https://x.com/KillKenny101/status/2079193124719759775)

## License

MIT (code). See provenance note above for the derived data.
