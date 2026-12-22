# Changelog — palschema-hub / palschema-validate

## 0.16.0 / palschema-validate 0.9.0 - 2026-12-22

**Palworld 1.1.1 cooked DataTable extraction, pak-to-reference sync, and PalSchema 0.6.73 compatibility.**

- **Palworld 1.1.1 pak extraction (Steam build `27405241`)**: re-extracted all 26 currently parseable tables (**39,075 rows**, 0 AJV schema violations) against the 1.0-era `Mappings.usmap`. Across 18 changed tables: `DT_BuildObjectDataTable` `498 -> 564` (+66), `DT_MapObjectMasterDataTable` `1,034 -> 1,103` (+69), `DT_ItemDataTable` `2,466 -> 2,489` (+23, including `Money.MaxStackCount` raised from `99,999,999` to `999,999,999`), `DT_ItemRecipeDataTable` `1,414 -> 1,436` (+22), `DT_ItemLotteryDataTable` `8,782 -> 8,825` (+43), `DT_PalMonsterParameter` `753 -> 773` (+20; unmapped 1-byte property index 90 now set on `109` rows, up from `103`), `DT_PalHumanParameter` `433 -> 440` (+7; index 90 now set on `2` rows, up from `0`), `DT_WazaDataTable` `385 -> 398` (+13), and `DT_WazaMasterLevel` `5,772 -> 5,962` (+190).
- **Mid-struct expansion caveat (`DT_PalDropItem`, `DT_PassiveSkill_Main`)**: Palworld 1.1.1 inserted fields mid-struct beyond the 1.0 `Mappings.usmap` (expanding `PalPassiveSkillDatabaseRow` from 38 to 40 properties before `SortKeyJP`, and shifting `PalDropItemDatabaseRow`). Both tables are listed explicitly under `values/index.json` `unsupported` rather than shipping stale 1.0.5 rows, awaiting a 1.1.1 `Mappings.usmap` or SDK regeneration.
- **New `scripts/sync-from-pak.mjs` (`npm run sync:pak`)**: overlays changed schema-valid fields and new rows from extracted `values/*.json` onto `items.json` (`2,496` rows: `775` rows / `1,132` fields updated, `51` added) and `buildings.json` (`483` rows: `465` rows / `474` fields updated, including `HatchingPalEgg.SortId` `14 -> 1110014`) while `paldb.cc` remains on `v1.0.5`. Preserves enum prefixes, `"None"` sentinels, and soft-object path wrappers.
- **PalSchema `0.6.73` compatibility pin**: verified the `0.6.72...0.6.73` compare touches only `deps/RE-UE4SS` and `version.h` (signature refresh for patch 1.1 on the same `UE4SS 4.0.0` build; zero loader or schema changes). Updated `versions.json`, `structs/loader-overlay.json`, docs, and tests.
- Versions: registry 0.15.0 -> **0.16.0**, CLI stays **0.9.0**, Nexus archive 1.13 -> **1.14**.

## 0.15.0 / palschema-validate 0.9.0 - 2026-12-20

**Multi-mod stack conflict solver (`check-stack`) and provisional binary `.pak` unmapped-property inference.**

- **`palschema-validate check-stack`**: added a zero-dependency offline multi-mod conflict and load-order solver (`cli/src/core.ts`, `cli/src/package.ts`, `cli/src/index.ts`, bundled into `nexus/palschema-hub-registry.zip`). Detects field-level write-write collisions while permitting disjoint-field row merges, flags array replace vs `{"Items": [...]}` append ordering bugs and row-delete vs edit conflicts, solves `DT_ItemLotteryDataTable` numeric key collisions, shared `(FieldName, SlotNo)` duplicate `StaticItemId` entries, `WeightInSlot` pool dilution (against optional vanilla `values/`), and cross-table dead-slot conflicts against `DT_FieldLotteryNameDataTable`. Also checks official Workshop `InstallRule` destination overlaps, `Dependencies` ordering from `PalModSettings.ini`, and load-order cycles via Kahn topological sort.
- **Differential binary `.pak` unmapped-property inference**: upgraded `scripts/lib/uasset.mjs`, `scripts/extract-tables.mjs`, and `scripts/check-values.mjs` to close `.usmap` lag with bounded backtracking across 1+ unmapped slots (`1/2/4/8/16/24B` and length-prefixed `FString`) while preserving the strict exact-landing proof on the trailing package tag, plus `diffTableExtraction` baseline stability and row-prefix clustering. Every inferred binary slot and report is strictly marked `provisional: true`, `authoritative: false`, `reconciliationStatus: "unreconciled-binary-inference"` until reconciled against UE4SS 4.0.0 reflection headers.
- **Tests**: added 27 acceptance and unit tests in `scripts/run-tests.mjs` covering `check-stack` (including zero-dep and extracted Nexus archive runs) and synthetic cooked `.uasset`/`.uexp` provisional inference fixtures (219/219 passing).
- Versions: registry 0.14.0 -> **0.15.0**, CLI 0.8.0 -> **0.9.0**.

## 0.14.0 / palschema-validate 0.8.0 — 2026-12-13

**Offline archive fix, UE4SS compatibility surfacing, and Palworld v1.1 readiness.**

- **Fixed broken CLI inside `nexus/palschema-hub-registry.zip`**: `scripts/build-nexus-zip.mjs` previously hardcoded only `cli/dist/index.js` and `cli/dist/core.js`, omitting `cli/dist/package.js` added in 0.13.0 and causing `Cannot find module './package'` when running the CLI from the extracted archive. Now all compiled `.js` files under `cli/dist/` are bundled automatically, and `scripts/run-tests.mjs` extracts and executes both `check-package` and `--migrate` directly from the zip.
- **Palworld v1.1 Steam news and script readiness**: `versionFromTitle()` and `patchEntries()` in `scripts/lib/version-sources.mjs` now match official major-release titles (`Palworld v1.1 - Official Release Changelog`) alongside `vX.Y.Z:` patch posts, while filtering `Community Announcements` so third-party press articles mentioning `v1.1` cannot false-trigger. Schema validation and extraction scripts (`check-values`, `check-items`, `check-buildings`, `extract-tables`, `snapshot-structs`) now resolve the newest pinned schema directory via `latestSchemaDir()` instead of hardcoding `schemas/v1.0`, and `build-index.mjs` sorts schema versions numerically.
- **UE4SS pairing in `palschema-validate`**: `--palschema-version <v>` now prints the required UE4SS build recorded in `versions.json` (for example `targeting PalSchema 0.6.72 (requires UE4SS 4.0.0)`), and the new `--check-ue4ss` option prints the recorded PalSchema-to-UE4SS matrix (or checks a single `--palschema-version`).
- **Official package parity (`check-package` and `package.html`)**: validates that `MinRevision` is an integer when present and warns on malformed `Dependencies` arrays, matching `schemas/info-json.schema.json`.
- Versions: registry 0.13.0 -> **0.14.0**, CLI 0.7.0 -> **0.8.0**.

## 0.13.0 / palschema-validate 0.7.0 — 2026-10-05

**Official Workshop package validation (Info.json / InstallRules / ConfigOverrides).**
Palworld's first-party mod system — packages under `Mods/Workshop/<folder>/Info.json`,
deployed through `InstallRule` into `Mods/ManagedMods/<PackageName>/InstallManifest.json`
at restart, selected via `PalModSettings.ini` or `-workshopdir` — is now a first-class
target alongside the UE4SS-era PalSchema format, so the hub keeps working as the
ecosystem migrates.

- **`palschema-validate check-package <folder>`** (new mode, also reachable as
  `palsc check-package` — the package ships a second bin now). Validates `Info.json`
  (with UTF-8 BOM / UTF-16 detection and decode-plus-warning), requires
  `PackageName` and the `InstallRule` array (both reported when both are missing),
  accepts the `InstallRules` alias with a warning (the official key is singular —
  read off Pocketpair's own uploader, `Models/ModInfo.cs`), checks every rule's
  `Type`/`Targets`/`IsServer`, requires every Target to be package-relative and to
  exist inside the package, and fails any Target whose `..` segments would deploy
  outside the game directory (`rule 2: Destination escapes game directory`).
  Duplicate `PackageNames` — across a Workshop root or nested inside one package —
  fail naming every declaring path, because only one of them would ever be
  enabled. Needs no registry, network or dependencies; runs from the offline
  archive and in CI. `--json` prints one machine-readable object (packages /
  palModSettings / configOverrides / summary) with unchanged exit codes.
- **ConfigOverrides are scanned**: a `Mods/ConfigOverrides` next to the package
  (the keyed-overlay convention documented by the
  docker-palworld-dedicated-server-wine project) is walked; folders keyed by a
  scanned `PackageName` or a numeric Workshop ID (case-insensitive) have their
  JSON files parsed, and any other folder gets an informational note only. On
  Workshop-root/game-dir scans, `Mods/PalModSettings.ini` is linted too:
  `bGlobalEnableMod=false` warns, packages missing from `ActiveModList` and
  entries naming no scanned package are notes (`;`/`#` ini comments are stripped
  before matching). An absent `Version` is noted, declared `Dependencies` are
  surfaced, and a declared-but-missing `Thumbnail` warns.
- **`schemas/info-json.schema.json`** — the field contract as a standalone draft-07
  schema (provenance in its description).
- **Hub: package.html** — the new mod package checker page shows the
  **official / UE4SS-era badge** for pasted JSON, a picked file, or the labelled
  examples it loads from `examples/`, plus the JSON-level rules; linked from the
  schema browser's nav and shipped in the Pages deploy and the offline archive.
- **Fixtures**: `tests/fixtures/packages/` — a minimal valid two-rule package, a
  missing Source path, a `..` escape, the `InstallRules` alias, an unknown rule
  Type, empty rules, UTF-16/BOM encodings, Workshop-root and nested duplicate
  `PackageNames`, a ConfigOverrides-by-WorkshopID game layout (clean and broken),
  and a UE4SS folder that is not a package. 21 new tests; the whole suite is green.
- Versions: registry 0.12.1 → **0.13.0**, CLI 0.6.1 → **0.7.0** (bin alias `palsc`,
  new keywords).

## 0.12.1 — 2026-09-15

**Palworld 1.0.5, read out of the game rather than assumed.** The currency watch
caught v1.0.5 ("Bug fixes") the day it shipped and `bump-version.mjs` called it an
alias of 1.0, `Source/Pal/Public` being unregenerated since 98ee60d. 1.0.4 is the
reason that is no longer good enough on its own, so all three lanes were re-read
against the new build before this went out.

- **Nothing moved. Anywhere.** paldb.cc turned its footer over to v1.0.5 the same
  day, so `items.json` and `buildings.json` were re-scraped with `--refresh`
  against a separately keyed cache: 2445 items, 483 buildings, not one row value
  different from 1.0.4. `values/` was re-extracted from the 1.0.5 pak (Steam build
  25246127) and came back byte-identical across all 28 tables and 41402 rows. The
  only bytes that changed in the whole registry are provenance labels.
- **The unmapped property is still there, and still unnamed.**
  `PalCharacterParameterDatabaseRow` carries the 91st property 1.0.4 added, at the
  same index 90, the same single byte, set on the same 103 of 753
  `DT_PalMonsterParameter` rows and on no `DT_PalHumanParameter` row. It is
  declared in `versions.json` `aliases["1.0.5"].gameDelta`, which is what
  `check-values` holds the extraction to: it fails on a property versions.json does
  not acknowledge, and equally on a declared claim the extraction no longer shows.
  The alias note says 1.0.5 is not a pure alias rather than letting the sha check
  speak for the whole patch.
- **Nothing a mod can already write was removed, retyped or reordered**, so "no
  row-struct changes" holds for every field the registry describes, and
  `--migrate 1.0.4..1.0.5` says so with both gameDelta notes attached.
- Known gap, now tracked as #58: `extract-tables.mjs` stamps `values/index.json`
  with a version copied out of `items.json` and never checks it against the pak it
  opened, so a run against a stale install would label itself 1.0.5 and every gate
  downstream would believe it. The two paldb lanes assert the site footer; this one
  asserts nothing.

## 0.12.0 / palschema-validate 0.6.1 — 2026-09-07

**Palworld 1.0.4, and the property the SDK could not see.** The daily currency
watch caught 1.0.4 on the morning it shipped, `bump-version.mjs` checked the Steam
news API and the PalworldModdingKit commit list, found `Source/Pal/Public`
unregenerated since 1.0, and called it an alias. Re-extracting `values/` against
the new build said otherwise.

- **`PalCharacterParameterDatabaseRow` gained a 91st property.**
  `DT_PalMonsterParameter` and `DT_PalHumanParameter` stopped parsing, and they are
  exactly the two tables that share that row struct. At the row map their counts
  are unchanged (753 and 433), every property the 1.0-era mappings know decodes,
  and then the row header declares index 90, which the mappings have no entry for.
  The SDK is a decompile that lags the game, so no sha-based check could have seen
  this.
- **Recovered, not guessed.** Skipping **one byte** for it parses all 753 monster
  and 433 human rows and lands exactly on the trailing package tag, which is the
  proof `readDataTable` already demands of every table. The recovered rows differ
  from 1.0.3 on 16 monster and 4 human rows, all ordinary balance edits (speeds,
  `MaxFullStomach`, a `PassiveSkill1`), not the scramble a misread layout gives. It
  is set on 103 monster rows, every one a `RAID_`/`GYM_`/`PREDATOR_`/`SUMMON_`/
  `BOSS_` entry, and on no human row. Its name and type stay unknown until the SDK
  regenerates or a 1.0.4 `Mappings.usmap` names it, so the reader tolerates one
  unmapped trailing property and `values/index.json` records where it is, rather
  than the registry dropping two of its most-modded tables.
- **1.0.4 still aliases 1.0, and now says why that is not the whole story.**
  Nothing a mod can already write was removed, retyped or reordered. But the alias
  note, every diff it feeds, the CLI's `--migrate` output and `versions.json`
  `aliases["1.0.4"].gameDelta` all state that something was **added** and the
  registry cannot describe it yet.
- **What the patch actually moved,** read from the game rather than a mirror of it:
  `DT_ItemDataTable`, `DT_BuildObjectDataTable` and `DT_MapObjectMasterDataTable`
  are byte-identical to 1.0.3. Only `DT_PalDropItem` (15 rows gone, 24 changed),
  `DT_PassiveSkill_Main` (7) and `DT_WazaDataTable` (one new row, 7 changed,
  including the Power Bomb `MinRange` drop from 1000 to 400 the notes describe).
- **buildings.json is 483 rows and lost nothing.** paldb's ten category indexes
  stopped listing 16 buildings whose pages are still live and whose rows the game
  still ships, `HatchingPalEgg` among them, so a plain re-scrape would have deleted
  them from the published browser. Anything the previous file carried is queued by
  display name now and re-read like every other row
  (`_provenance.carriedForwardRows`).
- **items.json re-scraped at the 1.0.4 footer is value-for-value identical**, and
  the file no longer reshuffles itself. `build-items.mjs` collected rows in the
  order four concurrent workers finished in, so this refresh produced a 39,000 line
  diff for zero value changes. Rows are assembled in index order after the workers
  finish: two consecutive runs are byte-identical, and the same refresh diffs to
  220 lines.
- **The gap this leaves:** none of `check-currency`'s seven axes reads the game's
  own struct layout, which is how the added property got past all of them. It was
  found by running the extractor, not by the watch. Comparing extracted layouts
  against the pinned SDK's is the axis that would have caught it on the morning.

**Caught up to PalSchema 0.6.7, and the UE4SS commit is now a checked pin rather
than a sentence in the README.** `npm run versions:check` opened
[#41](https://github.com/Booyaka101/palschema-hub/issues/41) on 2026-09-04 with
"registry stale: PalSchema 0.6.6 released, this registry claims 0.6.5". Two of the
three new releases turned out to be compatibility-only, and the third was already
absorbed. The interesting part is how that was established, and what it exposed.

- **What actually moved, read off the upstream `0.6.4...0.6.7` compare rather than
  the release notes.** 0.6.5 (2026-08-28) is the substantive one: `bLegalInGame`
  recognized as a custom property, `WazaID` allowed on Consumables, `$resource`
  accepted for `IconTexture`, plus `IsThrowableWeapon` covering
  `SPWeaponCaptureRope`/`SPWeaponCaptureBall`. All of it landed here in 0.10.0, and
  it is still exact: upstream's `assets/schemas/items.schema.json` is blob
  `b41a965` at 0.6.5, 0.6.6, 0.6.7 **and** on `main`, which is the sha
  `structs/upstream-constraints.json` pins. 0.6.6 (2026-09-03) is nothing but the
  UE4SS bump to `2281fa31`. 0.6.7 (2026-09-04) fixes an `FSoftObjectPtr` crash in
  the appearance loader ([#149](https://github.com/Okaetsu/PalSchema/pull/149)).
  Across all 16 commits the loaders gain exactly one recognized key,
  `bLegalInGame`, which the overlay already carried; everything else is the
  `TSoftObjectPtr` migration onto UE4SS's own types, which has no JSON surface.

- **The regeneration was run, not argued.** Every generated file was hashed to a
  baseline, `npm run seed` was re-run end to end, and the output was compared byte
  for byte: **34 files, zero diff lines**, so there was nothing to explain. That is
  the expected result and it was worth proving, because the reason is a claim the
  registry makes about the SDK: `Source/Pal/Public` was last regenerated at
  `98ee60d` (2026-07-11), the commit 1.0 pins, and the branch head `e663245`
  (2026-08-24) only moved a `Config/DefaultGame.ini` asset label. Both SDK tarballs
  were fetched and diffed to confirm it: **3,670 headers, identical**, and
  `Config/DefaultGame.ini` is the only file that differs in the whole repository.
  So the header pin stays `62fad41` and nothing downstream of it changed.

- **New staleness axis: the UE4SS commit (seventh).** `versions.json`
  `upstream.palSchema` now carries `ue4ssCommit`, and every recorded release
  carries the commit its own release body names. `check-currency` reads that body
  live and fails naming both shas when they disagree
  (`PalSchema 0.6.7 requires UE4SS 2281fa31, this registry pins ba2efd55`).
  This is the axis 0.6.6 needed: a release that moves nothing but its loader build
  is invisible to every schema and sha check, and a reader left on the old UE4SS
  gets signature errors, not a validation message. Releases before 0.6.5 name no
  commit at all, and that reads as "nothing to compare", never as a mismatch.

- **A missing SDK header is now a build failure, by name.** `augment-from-sdk.mjs`
  used to print one `!` line and carry on, shipping a schema derived from the
  Jan-2024 dump alone under a `$comment` claiming the SDK. It now names the header
  it looked for (`PalDropItemDatabaseRow.h (DT_PalDropItem)`) and exits 1, with one
  allow-listed exception, `FPalTechnologyIconData`, which the SDK genuinely omits.
  The manifest write moved after the gate, so a refused run leaves the committed
  schemas and `_manifest.json` untouched. `PALSCHEMA_SDK_DIR` points the generator
  at an extracted SDK tree outside `.cache/`, which is how the gate is tested.

- **Regression fixture for the three 0.6.5 item changes, asserted both ways.**
  `tests/fixtures/items/legal-in-game-waza.json` is a custom Consumable carrying
  `bLegalInGame`, `WazaID` and a `$resource` icon; against the shipped registry it
  is 0 errors and 0 warnings. Against a copy of the registry with those two keys
  removed from the item schema, the same file draws two `unknown field` warnings.
  That second half is the point: it is the false positive a regeneration could
  reintroduce, and it now fails the suite instead of reaching a modder.

- README gains version badges (registry, PalSchema, UE4SS, Palworld, licence), and
  the suite asserts each one quotes `package.json` or `versions.json`, so they
  cannot drift the way the SDK-head quotes did before 0.11.0.
- Compatibility line reads **PalSchema 0.6.7 + UE4SS `2281fa31`**.
  `structs/loader-overlay.json` re-verified against 0.6.7 with the method recorded.
- **CLI 0.6.1 — an unreadable registry is no longer a green run.** Driving the
  release end to end turned up a real defect that predates it: `getTableSchema`
  collapsed every failure into `! No schema for table "X": HTTP 429` and carried on
  at exit 0. A CI job pointed at a rate-limited `raw.githubusercontent.com` would
  have passed having validated nothing. `readRegistryFile` now separates the two
  cases. A registry that answers and does not carry that table stays a warning, so
  mods patching tables outside the 31 are unaffected; a registry that cannot be
  read at all raises `RegistryUnavailableError` and the run stops with
  **exit 2** naming the URL or path. 404, DNS failure, 5xx, 429 and a `--registry`
  directory that does not exist are all distinguished, and the response body is
  drained on every path (an unread `undici` response holds its socket open and the
  process hangs instead of reporting the failure). Three tests pin it, including a
  real 429 served from a second process.
- **`npm test` now runs in CI.** The 124-assertion acceptance suite was the one
  gate that only ever ran locally: `self-test.yml` hand-repeated eight of its
  checks as individual steps and stopped there, so the real-mod corpus, the schema
  provenance assertions and the value gates were never enforced on a PR. Those
  eight steps are replaced by the suite itself, which subsumes all of them and
  needs no network and no SDK tarball (verified by running it with `.cache/`
  moved aside). The informational currency check stays.
- **`locateSdk` extracted into `scripts/lib/sdk-parse.mjs`.** The clone check that
  precedes every release found `derive-loader-schemas.mjs` and
  `derive-sdk-tables.mjs` carrying the SDK-locating block at **100% line
  similarity**, with `augment-from-sdk.mjs` a third copy. One function now serves
  all three, which is also what makes `PALSCHEMA_SDK_DIR` work for every
  generator rather than one. Proven inert the same way as the rest: `npm run seed`
  after the extraction is byte-identical to the baseline.
- All four real published mods in the corpus still pass with zero new warnings.
  Tests 105 → **124**.

## 0.11.0 — 2026-08-30

**Current row values for 28 of the 31 registry tables, read out of the game's own
cooked DataTables: 41,416 rows.** Until now the hub answered "what fields can I
set" for every table but "what is this row actually set to" for only two of them
(items and buildings, scraped from paldb.cc). Everything else — pals, passives,
waza, recipes, drops, lotteries — you had to guess at or dig out of a
three-year-old community dump. [`values.html`](https://booyaka101.github.io/palschema-hub/values.html)
and `values/<Table>.json` close that, and the data is the game's, not a scrape of
a site that mirrors it.

- **`scripts/extract-tables.mjs` (new, `npm run extract`)** reads
  `Pal-Windows.pak` directly: pak v11 index → FullDirectoryIndex → the file's own
  FPakEntry block table → Oodle → package name table → unversioned properties,
  guided by a `.usmap` mappings file. Maintainer tooling — the registry ships the
  JSON, so nobody installing `palschema-validate` needs any of it.
- **Oodle without a proprietary binary.** Palworld statically links Oodle and
  ships no redistributable `oo2core`, which is where this normally stops.
  `tools/ooz-decompress` (new, ~60 lines of Rust) uses the pure-Rust `oozextract`
  crate instead, and is built on demand so a clone needs Rust only to re-extract.
- **The gate is the point: `npm run check:values` validates every extracted row
  against the published schema for its table.** Those two come from independent
  places — schemas from SDK headers plus a community dump, values from the game —
  so agreement is real evidence for both. It also cross-checks the extracted item
  table against the scraped `items.json`: 2,438 shared rows, 3 differences, all
  paldb transcription noise.
- **It immediately found a schema bug, and it is the same bug 0.7.0 fixed for
  integers.** The Jan-2024 dump serialized soft object pointers as exported-object
  dicts, so 7 asset-reference fields were typed `object` and would have rejected
  the plain asset path the game itself stores and mods actually write.
  `augment-from-sdk.mjs` gained `alignAssetReferences` alongside
  `alignIntegerness`, widening those to `["object","string"]`. Widening only ever
  accepts more, so nothing that validated before can fail now.
- **Two UE format traps are worth writing down** because both parse plausibly
  before desyncing: a `.usmap`'s `bHasVersioning` is an int32 and its per-enum
  value count is a uint16 while entries stay 12 bytes; and `FFragment::Unpack` is
  `ValueNum = packed >> 9` / `bIsLast = packed & 0x100`. An `EnumProperty` is also
  not always a byte — `EPalWazaID` (392 values) and `EPalTribeID` (338) are
  UInt16, which is exactly the kind of thing that silently shifts every later
  field. The parser refuses to return a row map unless it lands **exactly** on the
  trailing package tag with the declared row count, so a wrong layout fails loudly
  instead of returning plausible garbage.
- **Verified against ground truth rather than trusted.** The Legend passive comes
  out Rank 4 with `ShotAttack`/`Defense`/`MoveSpeed` all 20.0 — matching paldb.cc
  and palworld.gg, and differing from the Jan-2024 dump (Rank 3, move speed 15) on
  exactly the two fields that changed, which is what proves it reads the live
  game. Musclehead, Diamond Body, Artisan and Hard Skin all match community values
  too, and `DT_ItemDataTable` lands on 2,466 rows, the count paldb declares (21
  more than the scrape found).
- **3 tables do not extract yet** (`DT_TechnologyRecipeUnlock`,
  `DT_MapObjectAssignData`, `DT_TechnologyIconData`) and say why in
  `values/index.json`. That list is a ratchet, not a silent skip: any table failing
  outside it exits non-zero.
- Hard object references are omitted rather than published as raw package
  indices, which would look like data without being any.
- `values.html` joins the Pages deploy and the offline archive (242 entries,
  1.2 MB — the JSON deflates well). Tests 99 → **105**.

## 0.10.0 + palschema-validate (CLI) 0.6.0 — 2026-08-30

**The item-loader schema learns upstream's real constraints — and the validator
starts catching what it used to wave through.** Our `PalStaticItemData` schema was
derived from the SDK class headers, so it knew all 44 property names and almost no
values: an icon path whose asset name doesn't repeat after the dot, `Rarity: 7`, a
new item with no `TypeA`, `"Weight": 1` where the loader wants `1.0` — all passed.
PalSchema's own hand-written `assets/schemas/items.schema.json` declares those
rules and was updated in 0.6.5
([released 2026-08-28](https://github.com/Okaetsu/PalSchema/releases/tag/0.6.5),
[PR #145](https://github.com/Okaetsu/PalSchema/pull/145)); they are now ported
into the registry schema. Item-loader files only — no other schema changed.

- **`structs/upstream-constraints.json` (new):** every ported rule as data, with
  provenance naming the upstream tag, file path, blob sha
  (`b41a965b`) and PR #145. `scripts/apply-upstream-constraints.mjs` (new,
  `npm run constraints`, wired into `seed` after the loader overlay) merges it
  into the published schema; a second run is byte-identical, and the test suite
  asserts that — 0.7.0 shipped three re-run bugs found exactly this way.
- **What now errors (exit 1):** a failed `IconTexture` /
  `VisualBlueprintClassSoft` pattern (the backreference report names both
  mismatched parts: `the path names "T_Icon_A" but after the dot it says
  "T_Icon_B"`); out-of-range numbers (`Rarity` 0–4, `Rank`/`Price`/`Weight`/
  `CorruptionFactor`/`Durability` ≥ 0, `MaxStackCount` ≥ 1); a missing required
  field on a NEW item; and a bare integer on the five float-literal fields.
- **What warns (exit 0, promoted by `--strict`):** a field used outside its item
  class — `WazaID` on a Weapon warns naming `UPalStaticConsumeItemData`, with the
  same "the game warns too since 0.6.3 (#138)" note the unknown-key path carries —
  and `MaxStackCount` above 9999, which upstream documents (prose only) as the
  point where the game duplicates items when moving stacks.
- **A naive port of upstream's schema would enforce none of that. Three traps:**
  1. Upstream's per-Type `anyOf` branches do not scope — each requires only
     `["Type"]` and none sets `additionalProperties: false`, so an Armor item
     carrying `WazaID` validates against upstream's own schema. The port scopes
     with `if`/`then` keyed on `Type`, and derives the field→class table from the
     SDK class annotations already in our descriptions, which cover all 44
     properties rather than upstream's three hand-written branches.
  2. Upstream's `not: {type: "integer"}` float rule cannot go through ajv:
     `JSON.parse` turns `100.0` into `100`, so ajv would reject the correct
     float literal (proven live in 0.8.0 with Loot `DropChance`). The five fields
     are checked on the raw file text instead, through the same scanner the pals
     `DropChance` check now shares, and the field list ships in the schema's
     `$comment` so the CLI reads it from the registry.
  3. Upstream's Weapon branch declares `AttackPower` — a typo. Its own 0.6.4
     required list said `AttackValue`, its shipped example mod sets
     `"AttackValue": 500`, and the SDK has `AttackValue` and no `AttackPower`.
     The real name is scoped; the typo is not added.
- **`required[]` applies only when the entry has a `Type` key** — `Type` is
  required when adding, ignored when editing, so partial patches of existing
  items stay valid. The real-mod corpus keeps its exact baseline (palvolve,
  unlimited-buildings and old-school-loot clean with zero warnings;
  accessory-condenser's one `RedialIndex` warning at exit 0 and its `--strict`
  failure) — though none of the four mods contains an items-loader file, so the
  false-positive-safety evidence for the NEW rules is upstream's own
  `ExampleMod/items/example_items.json` at tag 0.6.5, now a fixture that must
  pass with zero errors and zero warnings. It earns its keep: the example carries
  `AttackValue`, `MagazineSize` and `ItemBaseName`, which upstream's own schema
  doesn't declare, plus `CorruptionFactor: 0.0` and `WorkAmount: 10.0` that the
  raw-text float check must accept.
- **`$resource/` icon paths are accepted unconditionally** — no
  `--palschema-version` gate. The loader has handled them since 0.5.0
  (`PalResourceLoader.cpp` exists at tag 0.6.0; the item loader source never
  mentions them at any tag); 0.6.5 only taught the editor schema about them.
  Provenance recorded in `structs/upstream-constraints.json`.
- **`check-currency` gained a sixth axis:** the live blob sha of upstream's
  `items.schema.json` (default branch) vs the pinned `b41a965b`. An upstream edit
  stales the ported constraints before any release exists to compare against;
  exit 1 stale / exit 2 network, never conflated, same as the other axes.
- **`versions.json`:** `upstream.palSchema` → 0.6.5 (2026-08-28), appended to
  `releases`. The existing fixture-anchored currency tests followed automatically.
- One test fixture adjusted rather than weakened: `tests/fixtures/items/typo.json`
  dropped its `Type` key (it never asserted anything about `Type`, and keeping it
  would have made the fixture a new item missing six required fields instead of
  the existing-item patch its assertions describe).
- Tests 79 → **99**. Root 0.9.1 → **0.10.0**, CLI 0.5.0 → **0.6.0** (ajv gains
  `strictRequired: false` for the standard if/then layout and `verbose: true` so
  error reports can read the failing subschema's description and marker).

## 0.9.1 — 2026-08-22

**Per-table notes, for what a field list cannot say.** Someone on the Nexus page went
looking for `AncientRelicRecycler_WorldTreeRelic_01`…`_05` in `DT_ItemRecipeDataTable`,
correctly ruled it out, and had nowhere else to go. The Ancient Relic Recycler has no
recipe rows at all: it maps each input relic to a lottery name through
`UPalMapObjectRecyclerParameterComponent.RelicItemSettings` on its blueprint (not a
DataTable, so PalSchema cannot patch it), and that name is a row in
`DT_FieldLotteryNameDataTable` whose contents live in `DT_ItemLotteryDataTable`.

- **`table-notes.json` (new)** — hand-written per-table notes, baked into `index.json`
  by `scripts/build-index.mjs` and rendered by the browser above the field table. Two
  to start, both on the lottery tables. They stay out of `schemas/v1.0/*.schema.json`
  on purpose: the README promises official Schema Generator output can supersede those
  files, and a note written into a generated artifact would leave with it.
- **The join is a column, not a row key.** `DT_ItemLotteryDataTable` row keys are
  counters (`"1"`, `"2"`, …); entries are tied to a drop source by `FieldName`. Both
  ways an added row silently never drops are now written down: a `SlotNo` the matching
  `DT_FieldLotteryNameDataTable` row never rolls, and `WeightInSlot` diluting the
  existing pool rather than stacking on it.
- **Gated both ways.** `check-index.mjs` fails when `table-notes.json` and `index.json`
  disagree (the drift you get by skipping `npm run index`), when a note lacks `text` or
  `source`, and `build-index.mjs` refuses a note naming a table no version ships.
  Tests 73 -> 75.
- Longer write-up of the whole chain in the README. Offline Nexus archive rebuilt; no
  schema, struct or value data changed, so mods are unaffected.

## 0.9.0 — 2026-08-19

**Per-building value reference: [`buildings.html`](https://booyaka101.github.io/palschema-hub/buildings.html) /
`buildings.json` (issue #21).** Asked for on the Nexus page: someone wanted every value
for one specific building and the hub had nowhere to get it. The trap the issue
documents is that a building spans two DataTables sharing one row name
(`HatchingPalEgg` in both `DT_MapObjectMasterDataTable` and
`DT_BuildObjectDataTable`), while the unlocking `DT_TechnologyRecipeUnlock` row
prefixes it (`Special_HatchingPalEgg`).

- **460 buildings, current game (Palworld 1.0.3),** scraped from paldb.cc's ten
  construction category pages — which now render the raw DataTable rows, the
  blocker the issue was parked on. Every scraped field is routed to the table
  whose schema declares it; the two schemas share no field name, so routing is
  unambiguous and `npm run check:buildings` (a test-suite gate) validates every
  routed field against its schema.
- **Materials mapped to real item Codes** (930/930) through the item index —
  paldb shows display names ("Paldium Fragment"), the row columns want Codes
  (`Pal_crystal_S`). Unrouted display labels (Workload, Worker Max) are kept
  under `display`; fields paldb does not render (BlueprintClassName,
  RequiredBuildWorkAmount, raw Material columns) are absent, not zero, and the
  page says so.
- **`check-currency` gained a buildings axis:** a balance patch that moves
  building values while structs stand still now flags `buildings.json` the same
  way it flags `items.json`.
- Tests 70 -> 73. `buildings.html`/`buildings.json` join the Pages deploy and
  the Nexus offline archive.

## 0.8.0 + palschema-validate (CLI) 0.5.0 — 2026-08-19

**Tracks PalSchema 0.6.3 (2026-08-15) and 0.6.4 (2026-08-18).** 0.6.4 added ranch
suitability for new pals through pals json ([PR #143](https://github.com/Okaetsu/PalSchema/pull/143)),
a key implemented in PalSchema's loader rather than on any UE row struct — so a
schema built from SDK headers alone would flag a legal 0.6.4 mod as having an
unknown field. That is the same false-positive failure mode this project got burned
by with the stale paldex dump, this time arriving from the loader side.

- **`structs/loader-overlay.json` (new):** every PalSchema loader-implemented key,
  read off the loader source (`src/Loader/PalMonsterModLoader.cpp`,
  `PalItemModLoader.cpp`), with provenance per entry. Pal loader: `RanchActionData`
  (>= 0.6.4 on new pals, with the exact nested property list from
  `HandleRanchSuitability` — the PR #143 diff itself contains no key name),
  `IconAssetPath`, `BlueprintAssetPath`, `ActorClassPath`, `AbilitiesByLevel`,
  `Loot`, `Name`, `ShortDescription`, `LongDescription`. Item loader: `Type`,
  `Name`, `Description`, `Recipe`, `SortID`, `bLegalInGame`.
  `scripts/apply-loader-overlay.mjs` merges them into the published schemas
  (idempotently; the SDK augmenter preserves them on re-runs).
- **Pal-loader and item-loader files are first-class validation targets.**
  `{ "<CharacterId>": {...} }` / `{ "<ItemId>": {...} }` files are recognized by
  their `pals/` or `items/` folder, or by their fields. Pal files validate against
  `DT_PalMonsterParameter` plus the overlay; item files against the new
  `schemas/v1.0/PalStaticItemData.schema.json`, derived from the
  `UPalStaticItemDataBase`/Armor/Weapon/Consume class headers (38 fields, enums
  resolved) — the exact set the item loader matches via `GetPropertyByNameInChain`.
  An item `Recipe` object is validated against `DT_ItemRecipeDataTable`; a `null`
  item entry (delete syntax) is legal.
- **CLI `--palschema-version <v>`:** target a specific PalSchema release.
  `RanchActionData` on a pals file targeting 0.6.3 reports
  `requires PalSchema >= 0.6.4` naming the key and linking PR #143 — not the
  generic unknown-field message. `SortID` on new items gets a note below 0.6.4
  ([PR #128](https://github.com/Okaetsu/PalSchema/pull/128)). Unknown values fail
  loudly, listing the releases `versions.json` records. `--version` is now
  optional and defaults to the newest Palworld version the registry knows.
- **The unknown-key reporter now says whether the GAME would catch it too.**
  Since 0.6.3 PalSchema's item loader warns about unknown properties at load time
  ([PR #138](https://github.com/Okaetsu/PalSchema/pull/138)) — so item-loader
  warnings note the overlap. The pal loader still has no warning branch at all
  ([open issue #134](https://github.com/Okaetsu/PalSchema/issues/134), the reason
  a pals typo is only caught by this scan), and pal-loader warnings cite it.
  Raw-table warnings are unchanged (that loader has always warned in game).
- **Two loader traps the schemas cannot express are checked directly:** a
  loader-only key inside a raw `DT_*` file (the raw loader will report
  `Property not found` and skip it) and a pals `Loot` `DropChance` written as a
  bare integer (the loader's `is_number_float()` check silently skips the loot
  entry; `JSON.parse` erases `100` vs `100.0`, so this one reads the raw text).
- **`versions.json`** records PalSchema 0.6.3 (2026-08-15) and 0.6.4 (2026-08-18)
  in `upstream.palSchema.releases`; the compatibility claim moves to 0.6.4. No
  Palworld pin moved: PalworldModdingKit `Source/Pal/Public` is still `98ee60d`
  (2026-07-11), so 0.6.4's loader change needed no schema regeneration beyond the
  overlay. `.jsonc` files behave identically to `.json` throughout (PalSchema
  fixed its own schema files for `.jsonc` in 0.6.3, [PR #139](https://github.com/Okaetsu/PalSchema/pull/139)).
- **A UTF-8 BOM no longer fails the parse.** Notepad and PowerShell write one by
  default on Windows, and PalSchema's nlohmann parser skips it — so a BOM'd mod
  file loads fine in game and used to be rejected here. Found by the cold-install
  smoke test, fixed in CLI 0.5.0.
- Tests 46 -> 70, including the worked example in both `.json` and `.jsonc` forms,
  the loud unknown-version failure, and the real-mod corpus still at zero
  unknown-key warnings.

## palschema-validate (CLI) 0.4.2 — 2026-08-17

**Fixes a broken 0.4.1: `npm install palschema-validate` did not install ajv's own
dependencies, so validation failed with "the 'ajv' package is required".** 0.4.1 shipped
a `"palschema-hub": "file:.."` dependency, which resolves for nobody outside this repo
and corrupts the dependency tree of any fresh install. `--migrate` was unaffected (it
needs no dependencies); schema validation was broken. **0.4.1 is deprecated on npm.**

- **Root cause, and it was a repeat.** The same line was removed once in cli 0.1.1
  ("drop file:.. dependency that broke fresh npm installs"). It came back because
  `npm run cli:build` ran `npm --prefix cli install`, and npm records the parent
  package as a local dependency of the prefixed one. The script now passes
  `--no-save`, so building the CLI cannot rewrite its manifest.
- **Guarded.** `npm test` now fails if `cli/package.json` declares any `file:`/`link:`
  dependency. The 0.1.1 fix had no test, which is exactly why it regressed unnoticed.
- Found by smoke-testing the published tarball after release rather than trusting a
  green build, which is the only reason it did not sit broken on npm.

## palschema-validate (CLI) 0.4.1 — 2026-08-17 (deprecated, use 0.4.2)

**Docs release. No code changes.** The CLI reads schemas and version pins from the
registry at runtime, so Palworld 1.0.3 and the `integer` retyping already reached every
installed copy, including 0.4.0. What was stale was the README on the npm page.

- README records that 1.0.3 is an alias (so `--migrate 1.0.2..1.0.3` reports no
  row-struct changes rather than inventing a diff), that int32 columns now report
  `must be integer`, and that PalSchema itself adopted warn-don't-reject unknown keys
  in 0.6.2 ([#138](https://github.com/Okaetsu/PalSchema/pull/138)) — the semantics this
  CLI shipped in 0.4.0.
- `dist/` output is byte-identical to 0.4.0.

## 0.7.1 — 2026-08-17

**The Nexus offline archive is rebuilt from the repo instead of by hand.** It was a
committed 207-entry zip with no build script, so it drifted: the copy on the mod page
still described Palworld 1.0.2 item values and PalSchema 0.6.1.

- **`scripts/build-nexus-zip.mjs`** (`npm run nexus:zip`) assembles the archive from
  the current registry, item data, structs, diffs and `cli/dist`, in the same layout
  the published v1.4 archive used so nothing moves for anyone who already downloaded
  it. Entries are written with a fixed timestamp, so two builds of the same content
  are byte-identical and `--check` (`npm run nexus:check`) can tell whether the
  committed zip matches the repo. That check is now a self-test step.
- **Archive text refreshed:** 1.0.3 coverage and the alias reasoning, 1.0.3 item
  values with the two changes a modder would actually notice, the `integer` retyping,
  and PalSchema 0.6.3.
- Content delta vs the published archive: `structs/1.0.3.json` and the three
  `..1.0.3` diffs added, nothing removed.

**Still manual:** uploading the zip and pasting `NEXUS_DESCRIPTION.bbcode` on the mod
page. `PUBLISHING.md` covers it.

## 0.7.0 — 2026-08-17

**158 int32 columns are typed `integer` instead of `number`.** The Jan-2024 paldex
dump is JSON, which has no integer type, so every numeric field it observed became
`number` — `DT_PalDropItem.Level`, `DT_PalHumanParameter.MeleeAttack` and 156 others
accepted `1.5` and only failed in-game. The SDK headers always knew which columns are
`int32`; the augmenter now uses that.

- **`augment-from-sdk.mjs` aligns integer-ness with the headers** for fields that came
  from observed data, and refuses to retype a field whose own observed examples are
  fractional (that would be a real conflict, not a fix). Zero conflicts across all 31
  tables, and all 2,445 rows of `items.json` still validate, so the live game data
  agrees with the headers.
- **Three re-run bugs fixed in the same script**, all found by running it twice:
  the provenance sentence appended a second copy instead of replacing the first;
  `sdkAdded`/`droppedRemovedFields` were erased when a later run added nothing; and
  array fields lost their observed item examples, because after the first pass those
  live at `oneOf[0].items` rather than `.items`. It also no longer touches
  `DT_FieldLotteryNameDataTable`, which `derive-sdk-tables.mjs` owns. A second run is
  now byte-identical to the first.
- Tests 43 → **46**, including a fixture proving `"Level": 1.5` is rejected with
  `must be integer` and that every offending field is named, not just the first.

## 0.6.0 — 2026-08-17

**Item values catch up to 1.0.3, PalSchema compatibility to 0.6.3, and the watcher
learns to see both.** 0.5.0 aliased 1.0.3 correctly and still left the registry a
patch behind, because a balance patch moves row VALUES while every struct and sha
stays put. Nothing was watching that axis.

- **items.json is Palworld 1.0.3** (2,445 rows; paldb.cc footer `v1.0.3 2026/8/12`).
  Three rows actually moved, and they match the patch notes: `WorldTreeHolyWater`
  `Weight` 1 → 0.1, `WaterBuildKit` `Rank` 4 → 2, `SkillCard_Psychokinesis` gains
  `bLegalInGame`.
- **The scrape can no longer mislabel itself.** `build-items.mjs` reads paldb's own
  version footer and refuses to write when it disagrees with the version the script
  claims to capture, and the page cache is keyed by game version. The old flat cache
  was the real trap: every URL is stable across a balance patch, so a re-run would
  have rebuilt 1.0.2 numbers from disk and relabelled them 1.0.3. `--refresh` forces a
  re-fetch regardless.
- **`check-currency` gained two axes.** `items.json._provenance.gameVersion` vs the
  newest game label (the 1.0.3 case, and purely local), and the newest PalSchema
  release vs the version this registry claims compatibility with, recorded in
  `versions.json` `upstream.palSchema`. In sync now prints
  `registry current: game 1.0.3, SDK 62fad41, PalSchema 0.6.3, item values 1.0.3`.
- **PalSchema compatibility is 0.6.3**, checked against the whole 0.6.0 → 0.6.3 diff
  rather than the release notes: no DataTable field is renamed, no path moves, and no
  row validation changes. The one schema-file change is PalSchema's own
  `items.schema.json` relaxing `WorkableAttribute` to `minimum: 0`
  ([#139](https://github.com/Okaetsu/PalSchema/pull/139)), a constraint this registry
  never had. 0.6.2/0.6.3 also add unknown-property warnings to the item loader
  ([#138](https://github.com/Okaetsu/PalSchema/pull/138)), the semantics
  `palschema-validate` shipped in 0.4.0.
- **The items provenance test no longer names a version.** It asserts shape (current
  values, a dated version, ≥ 2400 rows) and leaves freshness to check-currency, which
  reports it as an issue instead of a red build. Tests 41 → **43**.

## 0.5.0 — 2026-08-17

**Palworld 1.0.3 lands as an alias, and the registry now bumps itself.** The weekly
watch could only report staleness; a human then did the same mechanical edit every
time. `scripts/bump-version.mjs` (`npm run versions:bump`) does that edit.

- **Palworld 1.0.3** ("Balance Adjustments & Bug Fixes", Steam news 2026-08-12) is an
  **alias of 1.0**: `Source/Pal/Public` was last regenerated at `98ee60d` (2026-07-11),
  the commit 1.0 pins, and the SDK head is still `62fad41`. Ships
  `structs/1.0.3.json` plus the `1.0..1.0.3`, `1.0.1..1.0.3` and `1.0.2..1.0.3` empty
  deltas. Regenerating every other snapshot and diff produced byte-identical files.
- **`scripts/bump-version.mjs`:** re-verifies both live sources, writes the alias entry
  with its evidence in `aliasReason`, then re-runs `snapshot:all` + `diff:all`. Exit 0
  wrote it / 3 refuses because the SDK regenerated (real header changes need a new pin
  and a human) / 4 nothing to do / 2 network. `--dry-run`, `--no-build`, `--today`,
  `--check-format` and the same fixture flags as check-currency. It rewrites
  `versions.json` with a serializer that reproduces the file's hand-readable style
  byte-for-byte, and refuses to write if that round-trip ever stops matching, so an
  alias addition stays a 5-line diff instead of reflowing the file.
- **`refresh-items.yml` runs daily** (a patch could previously sit undetected for six
  days) and gained a `version-alias` job: run the bump, run the acceptance suite, open
  a PR that closes the stale-registry issue. Merging stays manual, and the workflow
  never pushes to main.
- **`scripts/lib/version-sources.mjs`:** the Steam-news and SDK-commit parsing that
  check-currency owned, now shared with the bump so the two cannot disagree about what
  "newest" means. GitHub API calls send `GITHUB_TOKEN` when present (unauthenticated
  api.github.com is 60/hr per IP, which shared CI egress burns through).
- **Currency tests no longer name a game version.** They rebuild the saved API shapes
  around whatever `versions.json` claims right now, so an alias bump can't rot them
  (the day 1.0.3 shipped, the "1.0.3 is hypothetical" fixture became a lie). Plus new
  tests for the alias path, the refusal path, and one asserting every alias has its
  struct snapshot and diff. Tests 35 → **41**.

## palschema-validate (CLI) 0.4.0 — 2026-08-11

**Unknown keys warn instead of rejecting — with did-you-mean suggestions and a
`--strict` CI gate.** Semantics sourced from
[Okaetsu/PalSchema#134](https://github.com/Okaetsu/PalSchema/issues/134) (gettygoop,
2026-08-05): the framework itself is moving to "validate authored keys against
reflected properties plus documented pseudo-keys, warn with file + row ID and a
case-insensitive suggestion, prefer warnings over rejection". Our published schemas
set `additionalProperties: false`, so until now any field our SDK snapshot didn't
know about — including a legitimately-NEW game field — was a build-breaking AJV
rejection: the exact staleness failure mode this project exists to avoid.

- **Schemas are `additionalProperties`-stripped before AJV compiles them** (in-memory
  clone; the published `schemas/v1.0/*.schema.json` files are byte-unchanged — they
  remain the registry contract other tools consume). AJV now reports only genuine
  type/shape errors.
- **New post-validation `unknownKeys` pass:** each row's own keys are compared
  against the schema's declared properties plus the exported `PSEUDO_KEYS` allowlist
  (`$Filters` row key; the `{"Action":"Clear","Items":[…]}` wrapper legal on any
  array field). Nested objects with their own declared properties are walked
  recursively; deliberately-open structs (`additionalProperties: true`) stay silent.
- **One suggestion per unknown key**, in order: exact case-insensitive match (always
  suggested); else Levenshtein distance ≤ 2 against declared properties, closest
  wins, ties alphabetical; else none.
  `WARN mods/pals.json:Lamball unknown field "rarity" — did you mean "Rarity"?`
- **Exit codes:** warnings alone exit 0; real schema errors still exit 1; new
  `--strict` flag (CI mode) promotes unknown-key warnings to errors and exits 1.
  The summary never claims unqualified success while warnings exist:
  `1 file validated, 0 errors, 2 unknown-key warnings` (validate mode also drops the
  old banner/per-file ✓ lines in favour of this summary).
- **Ported two acceptance tests that asserted the old rejection semantics** to the
  new truth: Accessory Condenser's stale `RedialIndex` now warns (exit 0, still
  named; `--strict` restores the failing gate), and the nonexistent
  `ItemSlot16_ProbabilityPercent` lottery slot is asserted under `--strict`.
  Known-good real mods (Palvolve, Unlimited Buildings, Old School Loot) are now also
  asserted **zero-warning** — an unknown-key false positive on a clean mod fails the
  suite. Tests 29 → **35**. `--migrate` behaviour is unchanged.
- Note: [Okaetsu/PalSchema#133](https://github.com/Okaetsu/PalSchema/issues/133)
  (recipe schema rejecting the vanilla `WorkableAttribute = 0`) does **not** apply to
  this registry — our `WorkableAttribute` has never carried a minimum/default, and
  this release adds no constraints to any schema.

## 0.4.0 — 2026-08-04

**items.json goes current: 947 → 2,445 rows, sourced from paldb.cc (Palworld 1.0.2), with a
schema gate that keeps it honest.**

(The brief for this release targeted "v0.3.0", but 0.3.0 had already shipped with the
currency/provenance work below — so the item-data regeneration ships as 0.4.0.)

- **Source change.** `items.json` was built from the blaynem/paldex FModel dump (Jan-2024,
  Palworld 0.1.x era): 947 rows vs the live game's 2,466, and it shipped the dead field
  `SortID` — which the current game renamed to `SortId`, so **every row failed our own
  `DT_ItemDataTable` schema** (`additionalProperties: false`; the schema's `$comment` records
  `sdkAdded=SortId` / `droppedRemovedFields=SortID`). `scripts/build-items.mjs` is rewritten
  to scrape **paldb.cc** (robots.txt `Allow: /`; footer pins the data to v1.0.2, 2026-07-29):
  index → per-item detail pages (concurrency 4, 150 ms spacing, 2 retries, on-disk cache
  under `.cache/paldb/` so re-runs are free), one row per rarity-variant block
  (`PlasticHelmet` … `PlasticHelmet_5` each with its own `SortId`/`Rarity`). New
  `scripts/lib/paldb-parse.mjs` does the HTML → rows parsing (pure regex/string, exported
  label map; bare enum tokens expand to the long `EPalItemTypeA::…` form the file has always
  used). Entities from OTHER DataTables that paldb renders on item pages (mineable rocks,
  pal stats) are filtered out against the item index.
- **Merge rule.** Fields paldb.cc doesn't render (`VisualBlueprintClassSoft`, `DropItemType`,
  `Restore*` beyond food stats, `GrantEffect*`, `TechnologyTreeLock`, …) are filled from the
  old paldex file where the row existed in Jan-2024; **paldb wins every conflict**; the
  per-row split ships as a top-level `fieldSources` object; 10 rows exist only in the old
  file and are kept (marked `fieldSources[row].paldb = []`). Verified label mappings:
  `Gold Coin`→`Price`, `Health`→`HPValue`, `Defense`→`PhysicalDefenseValue`,
  `Attack`→`PhysicalAttackValue`, `Shield`→`ShieldValue`, `Nutrition`→`RestoreSatiety`,
  `SAN`→`RestoreSanity` (each checked against known paldex values before adoption).
- **SortID is gone** from every row, and 1.0-only items are in — e.g. `SFHelmet` (Hexolite
  Helmet, `SortId` 1325) plus variants, absent from the old 947-row file.
- **The gate: `scripts/check-items.mjs`** (`npm run check:items`, also in `npm test`).
  Validates every row with ajv strict against the v1.0 schema and asserts: ≥ 2,400 rows, no
  `SortID` anywhere, `/^SFHelmet/` present (freshness proof), ≥ 200 rows with a real
  `ItemActorClass`, `fieldSources` covers every row. Exit 1 with rowName + instancePath +
  message (first 20) on any failure — a stale regeneration can no longer ship silently.
- items.html: provenance banner flips from the amber data-age warning to a green
  current-game banner (paldb.cc / Palworld 1.0.2); rows now show Durability / Defense /
  Health / Shield / Attack chips where present, and the per-row footnote names exactly which
  fields were paldex-filled. README's item section rewritten around the new source + gate.
- Tests 27 → **29** (gate passes on the shipped file; a stale two-row fixture carrying
  `SortID` makes the gate exit 1 naming `SortID`). The old "provenance says 947 rows and
  values-not-current" assertion now asserts the opposite — current values, ≥ 2,400 rows —
  because the staleness it guarded against is fixed.

## 0.3.0 — 2026-08-01

**Currency + honesty release: Palworld 1.0.2, staleness detection, item-data provenance.**

- **Palworld 1.0.2 in the registry.** The 1.0.2 patch line (v1.0.2 · v1.0.2.100993
  "Mod Support Improvement" · v1.0.2.101103, per the Steam news API for appid 1623730)
  shipped **no** `Source/Pal/Public` header change — the PalworldModdingKit head is still
  `62fad41` (2026-07-11), verified live 2026-08-01 — so `1.0.2` is recorded as an **alias
  of 1.0** (with a machine-readable `aliasReason` naming that sha), exactly like 1.0.1.
  `--migrate 1.0.1..1.0.2` now alias-resolves and prints
  `no row-struct changes between 1.0.1 and 1.0.2 (both alias Palworld 1.0, SDK 62fad41)`
  (exit 0) instead of an unknown-version error; when target files are given, the alias
  fast path now also prints the `N file(s) scanned · 0 breaking field(s)` summary.
  Empty-delta diffs ship for `1.0..1.0.2` **and** `1.0.1..1.0.2` (sibling-alias pairs are
  now first-class), alias struct snapshots ship as `structs/<alias>.json` (so
  `structs/1.0.2.json` never 404s), both diff.html pickers list 1.0.2, and the alias
  banner renders for `?from=1.0&to=1.0.2`.
- **Staleness detection** (`npm run versions:check`, `scripts/check-currency.mjs`):
  compares versions.json against the live Steam news patch titles (sorted by the raw unix
  `date` field — the feed interleaves sources out of order) and the SDK commit list.
  Exit 0 in sync (`registry current: game 1.0.2, SDK 62fad41`); exit 1 stale, one line
  naming exactly what moved (`game 1.0.3 released, registry newest is 1.0.2` /
  `SDK regenerated at <sha>, registry pins <sha>`); exit 2 network failure — never
  conflated. Runs as an informational self-test step and in the weekly cron.
- **The weekly cron no longer hides staleness.** `refresh-items.yml` used to re-derive
  the identical Jan-2024 paldex data every week (guaranteed no-op — the dump is frozen).
  It now does a SHA check of the upstream dump file (vs the new
  `items.json._provenance.sourceCommit`) plus `versions:check`, and only opens an issue
  when something actually moved.
- **Provenance honesty on the 947-row item reference.** `items.json` gains a top-level
  `_provenance` object (`valuesCurrent: false`, `gameEra: "0.1.x (Jan 2024)"`,
  `rowCount: 947`, `upstreamRowCountToday: 2466` per paldb.cc/en/Items_Table checked
  2026-08-01, `knownMissingRows: ["AncientHelmet"]`, …). items.html renders it as a
  persistent amber banner (~60% of today's rows are missing; a search miss means old
  data, **not** a nonexistent item) plus a per-row footnote. `build-items.mjs` gains a
  `--src` override so the day a public 1.0-era row-value dump appears the table is
  re-pointed with one command (none exists as of 2026-08-01 — verified sweep).
- Tests 20 → **27** (1.0.2 alias present/resolving, both 1.0.2 diffs empty, `_provenance`
  shape, check-currency in-sync exit 0 / stale exit 1). diff.html picker ordering fix:
  sibling aliases list after each other (1.0 → 1.0.1 → 1.0.2), not canonical-adjacent.

## 0.2.2 — 2026-07-28

- CLI rebuilt with TypeScript 7.0.2 (nodenext resolution + explicit `types: [node]`) and
  `@types/node` 26. No API change.

## 0.2.1 — 2026-07-27

- **`--migrate` now runs with zero dependencies installed.** `ajv` is loaded lazily and is
  only needed for schema validation; a migration scan reads `versions.json` + the diff JSON
  and nothing else. The offline archive (which ships `cli/dist` without `node_modules`) can
  therefore run a full breaking-change scan with no `npm install` at all.
- If `ajv` is genuinely missing when you *do* validate, the CLI now explains that in one
  sentence (and points out `--migrate` needs no deps) instead of throwing `MODULE_NOT_FOUND`.
- Tests: 20 assertions (2 new — migrate from a directory with no `node_modules` above it,
  and the graceful missing-`ajv` message).

## 0.2.0 — 2026-07-27

**Version-diff engine: see (and scan for) what each Palworld patch changed.**

- **CLI `--migrate <from>..<to>`** (npm package `palschema-validate` 0.2.0): scans PalSchema
  mod files for fields that were **removed or retyped** between two game versions and prints
  one precise line per hit, e.g.
  `mod.json > DT_PalMonsterParameter > ChickenPal000 > OverridePartnerSkillTextID: removed in 1.0 (was FName) — possible rename to OverridePartnerSkillNameTextID (medium confidence)`.
  Exit 1 on any breaking field. Mutually exclusive with `--version`; works with the same
  `--registry` URL/local-path resolution as validation. Downgrade scans (`1.0..0.7.2`)
  invert the published diff.
- **12 pinned row-struct snapshots** (`structs/<version>.json` + `versions.json`): every
  Palworld version from 0.3.1 to 1.0 pinned to the localcc/PalworldModdingKit commit that
  regenerated `Source/Pal/Public` for it (0.3.1=`5e2ce8f`, 0.3.7=`42e4865`, 0.3.8=`8532ae7`,
  0.3.9=`2592597`, 0.4.11=`41acdeb`, 0.5.0=`4a2e161`, 0.6.0=`cac6969`, 0.6.4=`10354a8`,
  0.7.0=`b08d51a`, 0.7.1=`e66b515`, 0.7.2=`4dcdc78`, 1.0=`98ee60d`), parsed with the same
  UPROPERTY parser the schema augmenter uses (field order = struct order, inheritance
  included). **0.7.3 and 1.0.1 shipped no header changes** and are recorded as aliases of
  0.7.2 / 1.0 — the CLI and UI say "no row-struct changes" for those pairs.
- **Pairwise diffs** (`diffs/<a>..<b>.json` + `.md`, all 66 version pairs + alias pairs):
  per struct `added[] / removed[] / retyped[]`, rolled up to the `DT_*` tables that use each
  struct, plus a conservative, always-labelled **rename heuristic** (high = identical C++
  type + same name up to case/`_`; medium = same type + one-substring insertion/deletion;
  otherwise reported plainly with no rename claim).
- **`diff.html`**: version-diff viewer on the Pages site (two version pickers, red/green/amber
  change lists, rename confidence chips, alias banner, deep-linkable `?from=&to=`).
- New scripts: `scripts/snapshot-structs.mjs` (+`npm run snapshot:all`),
  `scripts/build-diff.mjs` (+`npm run diff:all`); shared header parser extracted to
  `scripts/lib/sdk-parse.mjs` (verified byte-identical augment output).
- Tests: 18 acceptance assertions (13 existing + 5 new: worked-example delta reproduction,
  DT_PalDropItem negative control, migrate hit/clean/alias cases).
- npm package metadata: repository/author/homepage/bugs + a real README for the npm page.

Credit: struct data derived from [localcc/PalworldModdingKit](https://github.com/localcc/PalworldModdingKit)
(decompiled SDK headers, maintained by PalSchema's author). Only derived field names/types
ship here — never game assets.

## 0.1.1 — 2026-07-20

- First public release: 31 per-table JSON Schemas (paldex dump seed, field-verified against
  current-game SDK headers), schema browser + GitHub Pages registry, `palschema-validate`
  CLI (ajv strict, JSONC, PalSchema array-wrapper + `$Filters` semantics), 13 acceptance
  tests incl. 4 real published mods. (0.1.0 was deprecated on npm — broken by a stray
  `file:..` dependency.)
- 2026-07-24: `items.html`/`items.json` per-item value reference for `DT_ItemDataTable`.
