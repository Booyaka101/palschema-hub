"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.issue = exports.INSTALL_TYPES = void 0;
exports.decodeInfoJson = decodeInfoJson;
exports.ruleListOf = ruleListOf;
exports.detectPackageKindJson = detectPackageKindJson;
exports.checkPackageDir = checkPackageDir;
exports.collectPackageDirs = collectPackageDirs;
exports.nestedPackageIssues = nestedPackageIssues;
exports.findOverridesDir = findOverridesDir;
exports.findPalModSettings = findPalModSettings;
exports.parsePalModSettings = parsePalModSettings;
exports.scanOverrides = scanOverrides;
exports.folderHint = folderHint;
exports.discoverStackMods = discoverStackMods;
exports.resolveStackOrder = resolveStackOrder;
exports.detectPackageStackConflicts = detectPackageStackConflicts;
/**
 * Official Workshop package validation (`check-package`).
 *
 * Palworld's first-party mod system deploys packages from
 * Mods/Workshop/<folder>/Info.json: rules in the `InstallRule` array name a
 * Type (the install root inside the game directory) and Targets (paths inside
 * the package that are copied there). Field list verified against
 * pocketpairjp/PalworldModUploader Models/ModInfo.cs and
 * docs.palworldgame.com/settings-and-operation/mod (both fetched 2026-10-05).
 *
 * Like `--migrate`, this mode needs no registry, no network and no ajv — it
 * reads only the package folder, so it runs from the offline archive.
 */
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const core_1 = require("./core");
/** Install roots, from the official docs' Install Type table. Shown to the user;
 *  the loader itself owns the real mapping. */
exports.INSTALL_TYPES = {
    UE4SS: 'Mods/NativeMods/UE4SS',
    Lua: 'Mods/NativeMods/UE4SS/Mods/{PackageName}',
    PalSchema: 'Mods/NativeMods/UE4SS/Mods/PalSchema/mods/{PackageName}',
    LogicMods: 'Pal/Content/Paks/LogicMods',
    Paks: 'Pal/Content/Paks/~WorkshopMods/{PackageName}',
};
const issue = (severity, message) => ({ severity, message });
exports.issue = issue;
const err = (message) => issue('error', message);
const warn = (message) => issue('warning', message);
const note = (message) => issue('note', message);
/**
 * Decode Info.json bytes to text, detecting the encodings seen in the wild
 * (Windows editors write a UTF-8 BOM; some tools write UTF-16). Every
 * non-plain-UTF-8 detection is reported so the author can re-save as UTF-8.
 */
function decodeInfoJson(buf, file) {
    const warnings = [];
    const where = `${file}: `;
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
        warnings.push(`${where}UTF-8 BOM detected — stripped before parsing`);
        return { text: buf.toString('utf8', 3), warnings };
    }
    if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
        warnings.push(`${where}UTF-16 LE (BOM) detected — decoded for this check; consider re-saving as UTF-8`);
        return { text: buf.toString('utf16le', 2), warnings };
    }
    if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
        // swap16 (below) throws on an odd byte count, so a truncated file is cut
        // to its last whole UTF-16 unit and left to the JSON parser to complain about.
        const body = Buffer.from(buf.subarray(2, buf.length - (buf.length % 2)));
        body.swap16();
        warnings.push(`${where}UTF-16 BE (BOM) detected — decoded for this check; consider re-saving as UTF-8`);
        return { text: body.toString('utf16le'), warnings };
    }
    // BOM-less UTF-16: every other byte is NUL for ASCII-range JSON, which no
    // valid UTF-8 JSON produces. Only trust the guess on a clear signal.
    const sample = buf.subarray(0, 512);
    let zeros = 0;
    for (const b of sample)
        if (b === 0)
            zeros++;
    if (buf.length >= 4 && sample.length > 0 && zeros / sample.length > 0.25) {
        const bigEndian = buf[0] === 0;
        warnings.push(`${where}UTF-16 ${bigEndian ? 'BE' : 'LE'} without BOM detected (guessed from the byte layout) — ` +
            'decoded for this check; consider re-saving as UTF-8 with a BOM');
        const le = Buffer.from(buf.subarray(0, buf.length - (buf.length % 2)));
        if (bigEndian)
            le.swap16();
        return { text: le.toString('utf16le'), warnings };
    }
    return { text: buf.toString('utf8'), warnings };
}
/** The rule array, accepting the "InstallRules" alias with a complaint. */
function ruleListOf(info) {
    const issues = [];
    const alias = Array.isArray(info?.InstallRules);
    const main = Array.isArray(info?.InstallRule);
    if (main && alias) {
        issues.push(warn('both "InstallRule" and "InstallRules" are present — using "InstallRule", ignoring the alias'));
        return { rules: info.InstallRule, issues };
    }
    if (main)
        return { rules: info.InstallRule, issues };
    if (alias) {
        issues.push(warn('"InstallRules" used — the official key is "InstallRule" (singular, per the official uploader); accepted as an alias'));
        return { rules: info.InstallRules, issues };
    }
    if (info?.InstallRule !== undefined || info?.InstallRules !== undefined) {
        const bad = info?.InstallRule !== undefined ? 'InstallRule' : 'InstallRules';
        issues.push(err(`"${bad}" must be an array of rule objects`));
    }
    return { rules: [], issues };
}
/** Which kind of mod content this parsed JSON holds. Official first: a file
 *  could name both worlds, and only the official shape deploys itself. */
function detectPackageKindJson(json) {
    if (json && typeof json === 'object' && !Array.isArray(json)) {
        const hasName = typeof json.PackageName === 'string' && json.PackageName.length > 0;
        const ruleKey = json.InstallRule ?? json.InstallRules;
        if (hasName && Array.isArray(ruleKey))
            return 'official';
        if (Object.keys(json).some((k) => /^DT_/.test(k)))
            return 'palschema';
    }
    return 'unknown';
}
/** Package-relative target -> path segments, or null when it escapes the
 *  package (and therefore the game directory it deploys into). */
function targetSegments(target) {
    const segments = [];
    for (const part of target.replace(/\\/g, '/').split('/')) {
        if (part === '' || part === '.')
            continue;
        if (part === '..')
            return null;
        segments.push(part);
    }
    return segments;
}
/** A drive letter (C:/…), UNC (//…), or root-anchored (/…) target cannot be
 *  resolved inside the package folder — say so instead of a confusing
 *  "not found" after path.join mangles it. */
function isAbsoluteTarget(target) {
    return /^[a-zA-Z]:[\\/]/.test(target) || target.startsWith('/');
}
/** Validate one package folder that HAS an Info.json. Never throws: every
 *  failure mode becomes an issue so one bad package cannot kill a batch. */
function checkPackageDir(dir, infoPath = (0, node_path_1.join)(dir, 'Info.json')) {
    const report = {
        path: dir,
        infoPath,
        kind: 'unknown',
        rules: 0,
        serverRules: 0,
        errors: [],
        warnings: [],
        notes: [],
        ruleLines: [],
        knownKeys: [(0, node_path_1.basename)(dir)],
    };
    let buf;
    try {
        buf = (0, node_fs_1.readFileSync)(infoPath);
    }
    catch (e) {
        report.errors.push(err(`cannot read ${infoPath}: ${e.message}`));
        return report;
    }
    const { text, warnings } = decodeInfoJson(buf, 'Info.json');
    for (const w of warnings)
        report.warnings.push(warn(w));
    let info;
    try {
        info = (0, core_1.parseJsonc)(text, 'Info.json');
    }
    catch (e) {
        report.errors.push(err(e.message));
        return report;
    }
    if (info === null || typeof info !== 'object' || Array.isArray(info)) {
        report.errors.push(err('Info.json must contain a JSON object'));
        return report;
    }
    const kind = detectPackageKindJson(info);
    report.kind = kind;
    if (kind === 'palschema') {
        report.errors.push(err('this file is PalSchema (UE4SS) mod JSON, not an official Workshop package — ' +
            'validate it with `palschema-validate` (without check-package)'));
        return report;
    }
    if (typeof info.PackageName !== 'string' || !info.PackageName.length) {
        report.errors.push(err('"PackageName" is required and must be a non-empty string'));
    }
    else {
        report.packageName = info.PackageName;
        report.knownKeys.push(info.PackageName);
    }
    if (typeof info.ModName === 'string')
        report.modName = info.ModName;
    if (typeof info.Version === 'string')
        report.version = info.Version;
    else {
        // State the mechanism, not a guessed consequence: the loader detects
        // updates by comparing Version strings (04-Tech.md).
        report.notes.push(note('"Version" is absent — the loader detects updates by comparing Version strings (04-Tech.md)'));
    }
    if (info.DebugMode === true) {
        report.notes.push(note('DebugMode is true — the mod reinstalls from the Workshop folder on every launch (04-Tech.md)'));
    }
    if (info.MinRevision !== undefined && (typeof info.MinRevision !== 'number' || !Number.isInteger(info.MinRevision))) {
        report.errors.push(err('"MinRevision" must be an integer'));
    }
    if (info.Dependencies !== undefined && info.Dependencies !== null) {
        if (!Array.isArray(info.Dependencies) || !info.Dependencies.every((d) => typeof d === 'string' && d.length)) {
            report.warnings.push(warn('"Dependencies" should be an array of non-empty PackageName strings'));
        }
        else if (info.Dependencies.length) {
            report.notes.push(note(`depends on: ${info.Dependencies.join(', ')} — those packages must be installed and enabled too`));
        }
    }
    if (typeof info.Thumbnail === 'string' && info.Thumbnail.length) {
        const segments = targetSegments(info.Thumbnail);
        if (segments !== null && !isAbsoluteTarget(info.Thumbnail) && !(0, node_fs_1.existsSync)((0, node_path_1.join)(dir, ...segments))) {
            report.warnings.push(warn(`Thumbnail not found in package: ${info.Thumbnail}`));
        }
    }
    const { rules, issues } = ruleListOf(info);
    report.errors.push(...issues.filter((i) => i.severity === 'error'));
    report.warnings.push(...issues.filter((i) => i.severity === 'warning'));
    const ruleKeyUsed = Array.isArray(info.InstallRule) ? 'InstallRule' : 'InstallRules';
    const ruleKeyPresent = info.InstallRule !== undefined || info.InstallRules !== undefined;
    if (!ruleKeyPresent) {
        // Report BOTH missing required keys, not just whichever fired first.
        report.errors.push(err('"InstallRule" is required — an array of { Type, Targets } rules (the official key is singular)'));
    }
    else if (rules.length === 0 && Array.isArray(info[ruleKeyUsed])) {
        // An empty rule list is legal JSON but deploys nothing — a warning, not
        // an error (the loader will happily install an empty package).
        report.warnings.push(warn(`"${ruleKeyUsed}" is empty — the package would install nothing`));
    }
    for (let i = 0; i < rules.length; i++) {
        const rule = rules[i];
        const n = i + 1;
        if (rule === null || typeof rule !== 'object' || Array.isArray(rule)) {
            report.errors.push(err(`rule ${n}: must be an object with "Type" and "Targets"`));
            continue;
        }
        const type = rule.Type;
        if (typeof type !== 'string' || !type.length) {
            report.errors.push(err(`rule ${n}: "Type" is required and must be a non-empty string`));
        }
        else if (!exports.INSTALL_TYPES[type]) {
            report.warnings.push(warn(`rule ${n}: unknown InstallRule Type "${type}" — official types: ${Object.keys(exports.INSTALL_TYPES).join(', ')}`));
        }
        const targets = rule.Targets;
        if (!Array.isArray(targets)) {
            report.errors.push(err(`rule ${n}: "Targets" must be an array of paths inside the package`));
        }
        else if (!targets.length) {
            report.errors.push(err(`rule ${n}: "Targets" is empty — nothing to install`));
        }
        else {
            for (let t = 0; t < targets.length; t++) {
                const target = targets[t];
                if (typeof target !== 'string' || !target.length) {
                    report.errors.push(err(`rule ${n}: target ${t + 1} must be a non-empty string`));
                    continue;
                }
                const segments = targetSegments(target);
                if (segments === null) {
                    report.errors.push(err(`rule ${n}: Destination escapes game directory: ${target}`));
                    continue;
                }
                if (isAbsoluteTarget(target)) {
                    report.errors.push(err(`rule ${n}: Target must be a package-relative path (no drive letters or leading "/"): ${target}`));
                    continue;
                }
                if (!(0, node_fs_1.existsSync)((0, node_path_1.join)(dir, ...segments))) {
                    report.errors.push(err(`rule ${n}: Source path not found in package: ${target}`));
                    continue;
                }
                const root = (exports.INSTALL_TYPES[type] ?? '<unknown type>').replaceAll('{PackageName}', report.packageName ?? '{PackageName}');
                const isServer = rule.IsServer === true;
                if (isServer)
                    report.serverRules++;
                report.ruleLines.push(`rule ${n}: ${type} -> ${root}  (${target}${isServer ? ' · server' : ''})`);
            }
        }
        if (rule.IsServer !== undefined && typeof rule.IsServer !== 'boolean') {
            report.warnings.push(warn(`rule ${n}: "IsServer" must be a boolean`));
        }
    }
    if (rules.length && !report.serverRules && !report.errors.length) {
        report.notes.push(note('no rule sets "IsServer": true — dedicated servers will not run this package (docs: Installing Mods on a Server)'));
    }
    report.rules = rules.length;
    return report;
}
/** Immediate subdirectories, skipping the noise every recursive walk meets. */
function subdirs(dir) {
    let names;
    try {
        names = (0, node_fs_1.readdirSync)(dir);
    }
    catch {
        return [];
    }
    return names
        .filter((n) => n !== 'node_modules' && !n.startsWith('.'))
        .map((n) => (0, node_path_1.join)(dir, n))
        .filter((p) => {
        try {
            return (0, node_fs_1.statSync)(p).isDirectory();
        }
        catch {
            return false;
        }
    });
}
/**
 * Package folders under a target: the target itself, else its immediate
 * children, else grandchildren (a game root -> Mods/Workshop/<id>). Bounded at
 * depth 2 so pointing this at a whole drive cannot happen by accident.
 */
function collectPackageDirs(target, depth = 2) {
    if ((0, node_fs_1.existsSync)((0, node_path_1.join)(target, 'Info.json')))
        return [target];
    const withInfo = subdirs(target).filter((d) => (0, node_fs_1.existsSync)((0, node_path_1.join)(d, 'Info.json')));
    if (withInfo.length)
        return withInfo;
    if (depth > 0) {
        const out = [];
        for (const child of subdirs(target))
            out.push(...collectPackageDirs(child, depth - 1));
        return out;
    }
    return [];
}
/** Nested Info.json inside a scanned package (one level down): a duplicate
 *  PackageName is the "only one will be enabled" trap; any other nested
 *  package will simply never load. */
function nestedPackageIssues(report) {
    const out = [];
    for (const child of subdirs(report.path)) {
        const nestedInfo = (0, node_path_1.join)(child, 'Info.json');
        if (!(0, node_fs_1.existsSync)(nestedInfo))
            continue;
        const nested = checkPackageDir(child, nestedInfo);
        const nameOf = (r) => r.packageName ?? '(no PackageName)';
        if (report.packageName && nested.packageName === report.packageName) {
            out.push(err(`duplicate PackageName "${report.packageName}" declared by both:\n` +
                `      ${report.infoPath}\n      ${nestedInfo}\n` +
                `    only one will be enabled and the order is not guaranteed`));
        }
        else {
            out.push(warn(`nested package (${nameOf(nested)}) at ${nestedInfo} will not load — ` +
                'the loader reads Info.json directly under the Workshop item folder'));
        }
    }
    return out;
}
/** Walk up from a package folder (itself, parent, grandparent) looking for a
 *  sibling of Mods/: ConfigOverrides, PalModSettings.ini. First hit wins. */
function findNearby(packageDir, name, isDir) {
    for (const base of [packageDir, (0, node_path_1.join)(packageDir, '..'), (0, node_path_1.join)(packageDir, '..', '..')]) {
        const candidate = (0, node_path_1.join)(base, name);
        if ((0, node_fs_1.existsSync)(candidate)) {
            try {
                if ((0, node_fs_1.statSync)(candidate).isDirectory() === isDir)
                    return candidate;
            }
            catch {
                // unreadable entry: keep looking
            }
        }
    }
    return null;
}
/** Mods/ConfigOverrides next to the package (covers <game>/Mods/<pkg>,
 *  <game>/Mods/Workshop/<pkg> and <game>/Mods itself). */
function findOverridesDir(packageDir) {
    return findNearby(packageDir, 'ConfigOverrides', true);
}
/** Mods/PalModSettings.ini next to the package, per the official layout. */
function findPalModSettings(packageDir) {
    return findNearby(packageDir, 'PalModSettings.ini', false);
}
/** The two keys check-package can reason about. Keys are case-insensitive
 *  (UE inis are), values are trimmed, and `;`/`#` comments are stripped —
 *  `ActiveModList=Foo ; disabled` enables "Foo", not that whole string. */
function parsePalModSettings(text) {
    let globalEnabled = null;
    const activeMods = [];
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.replace(/\s*[;#].*$/, '').trim();
        const g = line.match(/^bGlobalEnableMod\s*=\s*(\S+)\s*$/i);
        if (g)
            globalEnabled = /^true$/i.test(g[1]);
        const a = line.match(/^ActiveModList\s*=\s*(\S.*?)\s*$/i);
        if (a)
            activeMods.push(a[1]);
    }
    return { globalEnabled, activeMods };
}
/**
 * Scan a ConfigOverrides directory. Folders are keyed by PackageName or the
 * numeric Workshop ID (the deployment convention documented by the
 * docker-palworld-dedicated-server-wine project); anything else gets a note,
 * and every .json/.jsonc file inside must parse.
 */
function scanOverrides(dir, knownKeys) {
    const known = [...new Set(knownKeys)].map((k) => k.toLowerCase());
    const report = { dir, folders: [] };
    for (const child of subdirs(dir)) {
        const name = (0, node_path_1.basename)(child);
        // Numeric names are Workshop IDs by convention even when they also match
        // a package's folder name — label the more specific thing. Matching is
        // case-insensitive: Windows paths and the game's own ini matching both are.
        const isNumeric = /^\d+$/.test(name);
        const isKnown = known.includes(name.toLowerCase());
        const folder = {
            name,
            kind: isNumeric ? 'workshop-id' : isKnown ? 'package-name' : 'unknown',
            parsed: 0,
            errors: [],
        };
        let files = [];
        try {
            files = (0, node_fs_1.readdirSync)(child).filter((f) => {
                const lower = f.toLowerCase();
                return lower.endsWith('.json') || lower.endsWith('.jsonc');
            });
        }
        catch (e) {
            folder.errors.push(`cannot read ${child}: ${e.message}`);
            report.folders.push(folder);
            continue;
        }
        for (const f of files) {
            const full = (0, node_path_1.join)(child, f);
            try {
                const { text } = decodeInfoJson((0, node_fs_1.readFileSync)(full), f);
                (0, core_1.parseJsonc)(text, `ConfigOverrides/${name}/${f}`);
                folder.parsed++;
            }
            catch (e) {
                folder.errors.push(e.message);
            }
        }
        report.folders.push(folder);
    }
    return report;
}
/** Why a folder is not a package, so the message names what it actually is. */
function folderHint(dir) {
    let names = [];
    try {
        names = (0, node_fs_1.readdirSync)(dir);
    }
    catch {
        return '';
    }
    const lower = names.map((n) => n.toLowerCase());
    if (lower.includes('mods.txt'))
        return 'looks like a UE4SS Lua mod (mods.txt)';
    if (names.some((n) => /\.lua$/i.test(n)))
        return 'looks like a UE4SS Lua mod (.lua scripts)';
    if (lower.some((n) => n === 'ue4ss.dll' || n === 'dwmapi.dll'))
        return 'looks like a UE4SS install (DLLs)';
    if (names.some((n) => n.toLowerCase().endsWith('.pak')))
        return 'looks like loose .pak files';
    if (names.some((n) => /^DT_.*\.jsonc?$/i.test(n))) {
        return 'looks like PalSchema (UE4SS) mod JSON — validate it with palschema-validate instead';
    }
    return '';
}
function collectModJsonFiles(dir, skipInfoJson = true) {
    const out = [];
    let names;
    try {
        names = (0, node_fs_1.readdirSync)(dir).sort();
    }
    catch {
        return out;
    }
    for (const name of names) {
        if (name === 'node_modules' || name.startsWith('.'))
            continue;
        const full = (0, node_path_1.join)(dir, name);
        let st;
        try {
            st = (0, node_fs_1.statSync)(full);
        }
        catch {
            continue;
        }
        if (st.isDirectory()) {
            if (name.toLowerCase() === 'configoverrides')
                continue;
            out.push(...collectModJsonFiles(full, false));
        }
        else {
            const lower = name.toLowerCase();
            if (skipInfoJson && lower === 'info.json')
                continue;
            if (lower.endsWith('.json') || lower.endsWith('.jsonc'))
                out.push(full);
        }
    }
    return out;
}
function extractPackageDestinations(dir, infoPath) {
    let info = {};
    try {
        const { text } = decodeInfoJson((0, node_fs_1.readFileSync)(infoPath), 'Info.json');
        info = (0, core_1.parseJsonc)(text, infoPath);
    }
    catch {
        info = {};
    }
    const packageName = typeof info?.PackageName === 'string' && info.PackageName.length ? info.PackageName : (0, node_path_1.basename)(dir);
    const dependencies = Array.isArray(info?.Dependencies)
        ? info.Dependencies.filter((d) => typeof d === 'string' && d.length > 0)
        : [];
    const { rules } = ruleListOf(info);
    const destinations = [];
    for (let i = 0; i < rules.length; i++) {
        const rule = rules[i];
        const type = typeof rule?.Type === 'string' ? rule.Type : '';
        const root = (exports.INSTALL_TYPES[type] ?? type).replaceAll('{PackageName}', packageName);
        if (!Array.isArray(rule?.Targets))
            continue;
        for (const target of rule.Targets) {
            if (typeof target !== 'string' || !target.length)
                continue;
            const segs = targetSegments(target);
            if (!segs || isAbsoluteTarget(target))
                continue;
            const normalizedTarget = segs.join('/');
            destinations.push({
                ruleIndex: i + 1,
                type,
                target: normalizedTarget,
                destination: root ? `${root}/${normalizedTarget}` : normalizedTarget,
            });
        }
    }
    return { packageName, dependencies, destinations };
}
function attachConfigOverrides(mods) {
    const seenDirs = new Set();
    const byKey = new Map();
    for (const mod of mods) {
        byKey.set(mod.name.toLowerCase(), mod);
        byKey.set((0, node_path_1.basename)(mod.rootPath).toLowerCase(), mod);
    }
    for (const mod of mods) {
        const dir = findOverridesDir(mod.rootPath);
        if (!dir || seenDirs.has(dir))
            continue;
        seenDirs.add(dir);
        for (const child of subdirs(dir)) {
            const targetMod = byKey.get((0, node_path_1.basename)(child).toLowerCase());
            if (!targetMod)
                continue;
            targetMod.configOverrideFiles.push(...collectModJsonFiles(child, false));
        }
    }
}
/**
 * Discover distinct mod entries from CLI paths: individual files, single mod
 * folders, Workshop roots, game directories, or PalSchema mods directories.
 */
function discoverStackMods(inputs) {
    const mods = [];
    for (const input of inputs) {
        const st = (0, node_fs_1.statSync)(input);
        if (st.isFile()) {
            const lower = (0, node_path_1.basename)(input).toLowerCase();
            if (lower === 'info.json') {
                const dir = (0, node_path_1.dirname)(input);
                const meta = extractPackageDestinations(dir, input);
                mods.push({
                    name: meta.packageName,
                    rootPath: dir,
                    kind: 'official',
                    infoPath: input,
                    dependencies: meta.dependencies,
                    installDestinations: meta.destinations,
                    jsonFiles: collectModJsonFiles(dir, true),
                    configOverrideFiles: [],
                });
            }
            else {
                const name = (0, node_path_1.basename)(input).replace(/\.jsonc?$/i, '');
                mods.push({
                    name,
                    rootPath: input,
                    kind: 'file',
                    dependencies: [],
                    installDestinations: [],
                    jsonFiles: [input],
                    configOverrideFiles: [],
                });
            }
            continue;
        }
        const pkgDirs = collectPackageDirs(input);
        if (pkgDirs.length) {
            for (const dir of pkgDirs) {
                const infoPath = (0, node_path_1.join)(dir, 'Info.json');
                const meta = extractPackageDestinations(dir, infoPath);
                mods.push({
                    name: meta.packageName,
                    rootPath: dir,
                    kind: 'official',
                    infoPath,
                    dependencies: meta.dependencies,
                    installDestinations: meta.destinations,
                    jsonFiles: collectModJsonFiles(dir, true),
                    configOverrideFiles: [],
                });
            }
            continue;
        }
        // PalSchema mod directory: if immediate subdirectories hold mod JSONs and
        // this folder has no direct JSON files of its own (and is not a single mod
        // with raw/pals/items loader subfolders), treat each child as a mod.
        const directJson = (0, node_fs_1.readdirSync)(input).filter((n) => /\.(json|jsonc)$/i.test(n));
        const children = subdirs(input);
        const loaderFolders = new Set(['raw', 'pals', 'items', 'blueprints', 'translations']);
        const looksLikeSingleMod = directJson.length > 0 ||
            (children.length > 0 && children.every((c) => loaderFolders.has((0, node_path_1.basename)(c).toLowerCase())));
        if (!looksLikeSingleMod && children.length > 0) {
            for (const child of children) {
                const files = collectModJsonFiles(child, true);
                if (!files.length)
                    continue;
                mods.push({
                    name: (0, node_path_1.basename)(child),
                    rootPath: child,
                    kind: 'palschema',
                    dependencies: [],
                    installDestinations: [],
                    jsonFiles: files,
                    configOverrideFiles: [],
                });
            }
        }
        else {
            mods.push({
                name: (0, node_path_1.basename)(input),
                rootPath: input,
                kind: 'palschema',
                dependencies: [],
                installDestinations: [],
                jsonFiles: collectModJsonFiles(input, true),
                configOverrideFiles: [],
            });
        }
    }
    attachConfigOverrides(mods);
    return mods;
}
/** Resolve effective load order from --order, PalModSettings.ini, or alphabetical order. */
function resolveStackOrder(mods, explicitOrder) {
    const notes = [];
    let iniPath = null;
    let desired = [];
    let source = 'alphabetical';
    if (explicitOrder && explicitOrder.length) {
        desired = explicitOrder;
        source = 'explicit';
    }
    else if (mods.length) {
        for (const m of mods) {
            const found = findPalModSettings(m.rootPath);
            if (found) {
                iniPath = found;
                break;
            }
        }
        if (iniPath) {
            const { text } = decodeInfoJson((0, node_fs_1.readFileSync)(iniPath), 'PalModSettings.ini');
            const parsed = parsePalModSettings(text);
            if (parsed.globalEnabled === false) {
                notes.push('PalModSettings.ini sets bGlobalEnableMod=false; mods will not load in game.');
            }
            if (parsed.activeMods.length) {
                desired = parsed.activeMods;
                source = 'palModSettings';
            }
        }
    }
    if (!desired.length) {
        const ordered = [...mods].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
        return { ordered, source: 'alphabetical', iniPath, notes };
    }
    const remaining = [...mods];
    const ordered = [];
    for (const name of desired) {
        const idx = remaining.findIndex((m) => m.name.toLowerCase() === name.toLowerCase());
        if (idx >= 0) {
            ordered.push(remaining.splice(idx, 1)[0]);
        }
        else {
            notes.push(`load-order entry "${name}" did not match any scanned mod`);
        }
    }
    if (remaining.length) {
        remaining.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
        for (const m of remaining) {
            notes.push(`"${m.name}" is not listed in ${source === 'explicit' ? '--order' : 'ActiveModList'}; appended after listed mods`);
            ordered.push(m);
        }
    }
    return { ordered, source, iniPath, notes };
}
/** Detect official package InstallRule destination collisions and Dependencies order violations. */
function detectPackageStackConflicts(orderedMods) {
    const conflicts = [];
    const constraints = [];
    const orderIndex = new Map();
    const byName = new Map();
    for (let i = 0; i < orderedMods.length; i++) {
        const mod = orderedMods[i];
        const key = mod.name.toLowerCase();
        if (!orderIndex.has(key))
            orderIndex.set(key, i);
        const group = byName.get(key) ?? [];
        group.push(mod);
        byName.set(key, group);
    }
    for (const [, group] of byName) {
        if (group.length < 2)
            continue;
        conflicts.push({
            severity: 'error',
            kind: 'duplicate-package',
            mods: group.map((g) => g.name),
            message: `duplicate mod/package name "${group[0].name}" across ${group.map((g) => g.rootPath).join(', ')}`,
            remediation: 'Give each mod a unique PackageName/folder name or remove the duplicate.',
        });
    }
    // InstallRule destination write-write overlaps (e.g. shared UE4SS or LogicMods files)
    const byDest = new Map();
    for (const mod of orderedMods) {
        for (const dest of mod.installDestinations) {
            const k = dest.destination.toLowerCase();
            const list = byDest.get(k) ?? [];
            list.push({ mod: mod.name, dest });
            byDest.set(k, list);
        }
    }
    for (const [, writers] of byDest) {
        const distinctMods = [...new Set(writers.map((w) => w.mod))];
        if (distinctMods.length < 2)
            continue;
        const winner = distinctMods[distinctMods.length - 1];
        const losers = distinctMods.slice(0, -1);
        const destination = writers[0].dest.destination;
        conflicts.push({
            severity: 'error',
            kind: 'package-destination',
            mods: distinctMods,
            destination,
            message: `InstallRule destination "${destination}" is written by ${distinctMods.join(', ')} ("${winner}" overwrites ${losers.join(', ')})`,
            remediation: 'Keep only one mod writing that shared game path, or merge the deployed files into a compatibility package.',
        });
    }
    // Dependencies ordering checks (every present dependency constrains the solver)
    for (let i = 0; i < orderedMods.length; i++) {
        const mod = orderedMods[i];
        for (const dep of mod.dependencies) {
            const depIdx = orderIndex.get(dep.toLowerCase());
            if (depIdx === undefined) {
                conflicts.push({
                    severity: 'warning',
                    kind: 'dependency-order',
                    mods: [mod.name, dep],
                    message: `"${mod.name}" declares dependency "${dep}", which is not present in this stack`,
                    remediation: `Install and enable "${dep}" before "${mod.name}".`,
                });
            }
            else {
                const depName = orderedMods[depIdx].name;
                const constraint = {
                    before: depName,
                    after: mod.name,
                    reason: `${mod.name} declares dependency on ${depName}`,
                };
                constraints.push(constraint);
                if (depIdx > i) {
                    conflicts.push({
                        severity: 'error',
                        kind: 'dependency-order',
                        mods: [depName, mod.name],
                        message: `"${mod.name}" (position ${i + 1}) depends on "${depName}" (position ${depIdx + 1}) but loads before it`,
                        remediation: `Place "${depName}" before "${mod.name}" in ActiveModList / load order.`,
                        constraint,
                    });
                }
            }
        }
    }
    return { conflicts, constraints };
}
