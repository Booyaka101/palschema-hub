/**
 * uasset.mjs — read the rows of a cooked UE5 DataTable (.uasset + .uexp).
 *
 * The package header (in .uasset) carries the name table; the export data (in
 * .uexp) carries the DataTable's own properties, then an int32 row count, then
 * one `FName + unversioned properties` per row.
 *
 * The row map is located by constraint rather than by a hard-coded offset: the
 * only accepted position is one where the declared row count and a clean parse
 * that lands EXACTLY on the trailing package tag agree. That double check is
 * what makes a mis-parse loud instead of silent — a wrong property layout drifts
 * and then fails to land, rather than quietly returning plausible garbage.
 */
import { readFileSync } from 'node:fs';

const PACKAGE_MAGIC = 0x9e2a83c1;

/** Guardrail caveat attached to every inferred binary slot until reconciled against UE4SS 4.0.0 headers. */
export const PROVISIONAL_BINARY_CAVEAT =
  'Unversioned UE5 serialization drops field names and may merge bitfields or padding ambiguously; ' +
  'inferred binary slots are provisional until reconciled against UE4SS 4.0.0 reflection headers or an updated Mappings.usmap.';

/** Value that cannot be represented as data; the field is omitted from the row. */
const UNRESOLVED = Symbol('unresolved');

class Reader {
  constructor(b, o = 0) { this.b = b; this.o = o; }
  u8() { return this.b[this.o++]; }
  u16() { const v = this.b.readUInt16LE(this.o); this.o += 2; return v; }
  u32() { const v = this.b.readUInt32LE(this.o); this.o += 4; return v; }
  i32() { const v = this.b.readInt32LE(this.o); this.o += 4; return v; }
  i64() { const v = Number(this.b.readBigInt64LE(this.o)); this.o += 8; return v; }
  f32() { const v = this.b.readFloatLE(this.o); this.o += 4; return v; }
  f64() { const v = this.b.readDoubleLE(this.o); this.o += 8; return v; }
  raw(n) { const v = this.b.subarray(this.o, this.o + n); this.o += n; return v; }
  fstring() {
    const n = this.i32();
    if (n === 0) return '';
    if (n < 0) return this.raw(-n * 2).toString('utf16le').replace(/\0+$/, '');
    return this.raw(n).toString('utf8').replace(/\0+$/, '');
  }
}

/** Package summary, far enough to reach the name table. */
export function readPackageNames(uassetPath) {
  const b = readFileSync(uassetPath);
  const r = new Reader(b);
  if (r.u32() !== PACKAGE_MAGIC) throw new Error('not a .uasset package');
  const legacy = r.i32();
  if (legacy !== -4) r.i32();
  r.i32(); // file version UE4
  if (legacy <= -8) r.i32(); // file version UE5
  r.i32(); // licensee version
  r.raw(r.i32() * 20); // custom versions (FGuid + int32 each)
  const totalHeaderSize = r.i32();
  const packageName = r.fstring();
  r.u32(); // package flags
  const nameCount = r.i32();
  const nameOffset = r.i32();

  const names = [];
  const nr = new Reader(b, nameOffset);
  for (let i = 0; i < nameCount; i++) {
    names.push(nr.fstring());
    nr.raw(4); // name hashes
  }
  return { names, packageName, totalHeaderSize };
}

/**
 * FUnversionedHeader. Fragments describe runs of present properties; the zero
 * mask marks the ones serialized as "default" with no bytes.
 *
 * Bit layout is the part worth guarding: SkipNum is the low 7 bits, HasZeroes is
 * 0x80, but ValueNum is `packed >> 9` and IsLast is `packed & 0x100`.
 */
export function readUnversionedHeader(r) {
  const fragments = [];
  let zeroCount = 0;
  for (;;) {
    const packed = r.u16();
    const f = {
      skip: packed & 0x7f,
      hasZeroes: (packed & 0x80) !== 0,
      values: packed >> 9,
      isLast: (packed & 0x100) !== 0,
    };
    fragments.push(f);
    if (f.hasZeroes) zeroCount += f.values;
    if (f.isLast) break;
  }

  let zeroMask = [];
  if (zeroCount > 0) {
    let bits = 0n;
    let width;
    if (zeroCount <= 8) { bits = BigInt(r.u8()); width = 8; }
    else if (zeroCount <= 16) { bits = BigInt(r.u16()); width = 16; }
    else {
      const words = Math.ceil(zeroCount / 32);
      width = words * 32;
      for (let w = 0; w < words; w++) bits |= BigInt(r.u32()) << BigInt(32 * w);
    }
    zeroMask = Array.from({ length: width }, (_, i) => Number((bits >> BigInt(i)) & 1n));
  }

  const out = [];
  let index = 0;
  let zi = 0;
  for (const f of fragments) {
    index += f.skip;
    for (let i = 0; i < f.values; i++) {
      out.push({ index, isZero: f.hasZeroes ? !!zeroMask[zi++] : false });
      index++;
    }
  }
  return out;
}

const INT_TYPES = new Set(['IntProperty', 'Int64Property', 'Int16Property', 'Int8Property',
  'UInt32Property', 'UInt64Property', 'UInt16Property', 'ByteProperty']);

/**
 * Structs the engine serializes with a fixed binary layout instead of tagged or
 * unversioned properties. They appear in the mappings with X/Y/Z-style members
 * that are never written, so the member list cannot be trusted for these — the
 * list has to be explicit. UE5 vectors are doubles (large world coordinates).
 */
const NATIVE_STRUCTS = {
  Vector: (r) => ({ X: r.f64(), Y: r.f64(), Z: r.f64() }),
  Vector2D: (r) => ({ X: r.f64(), Y: r.f64() }),
  Rotator: (r) => ({ Pitch: r.f64(), Yaw: r.f64(), Roll: r.f64() }),
  Quat: (r) => ({ X: r.f64(), Y: r.f64(), Z: r.f64(), W: r.f64() }),
  IntPoint: (r) => ({ X: r.i32(), Y: r.i32() }),
  IntVector: (r) => ({ X: r.i32(), Y: r.i32(), Z: r.i32() }),
  Color: (r) => ({ B: r.u8(), G: r.u8(), R: r.u8(), A: r.u8() }),
  LinearColor: (r) => ({ R: r.f32(), G: r.f32(), B: r.f32(), A: r.f32() }),
  Guid: (r) => r.raw(16).toString('hex'),
  DateTime: (r) => r.i64(),
  Timespan: (r) => r.i64(),
};

function defaultValue(node, ctx) {
  if (INT_TYPES.has(node.type)) return 0;
  if (node.type === 'FloatProperty' || node.type === 'DoubleProperty') return 0;
  if (node.type === 'BoolProperty') return false;
  if (node.type === 'EnumProperty') return ctx.usmap.enums.get(node.enum)?.get(0) ?? null;
  if (node.type === 'NameProperty' || node.type === 'StrProperty' || node.type === 'SoftObjectProperty') return '';
  if (node.type === 'ArrayProperty' || node.type === 'SetProperty') return [];
  if (node.type === 'MapProperty') return {};
  if (node.type === 'StructProperty') {
    // A zeroed struct is still a struct — emitting null here would make the row
    // fail the published schema for a field the game simply left at default.
    const native = NATIVE_STRUCTS[node.struct];
    if (native) return native(new Reader(Buffer.alloc(64)));
    return {};
  }
  if (node.type === 'ObjectProperty') return UNRESOLVED;
  return null;
}

/** FName: name-table index plus an instance number (Foo_2 is stored as number 3). */
function readName(r, ctx) {
  const i = r.i32();
  const number = r.i32();
  const base = ctx.names[i] ?? `<name ${i}>`;
  return number === 0 ? base : `${base}_${number - 1}`;
}

function readValue(r, node, ctx) {
  switch (node.type) {
    case 'IntProperty': return r.i32();
    case 'UInt32Property': return r.u32();
    case 'FloatProperty': return Math.round(r.f32() * 1e6) / 1e6;
    case 'DoubleProperty': return r.f64();
    case 'BoolProperty': return r.u8() !== 0;
    case 'ByteProperty': case 'Int8Property': return r.u8();
    case 'Int16Property': case 'UInt16Property': return r.u16();
    case 'Int64Property': case 'UInt64Property': return r.i64();
    case 'StrProperty': return r.fstring();
    case 'NameProperty': return readName(r, ctx);
    case 'EnumProperty': {
      // Width comes from the underlying integer property, NOT always a byte:
      // EPalWazaID (392 values) and EPalTribeID (338) are UInt16.
      const raw = readValue(r, node.inner ?? { type: 'ByteProperty' }, ctx);
      return ctx.usmap.enums.get(node.enum)?.get(raw) ?? `${node.enum}::__${raw}`;
    }
    case 'ObjectProperty': {
      // A hard object reference is a package index, meaningless without the
      // import table. Consume it and report it as unresolved rather than
      // publishing a number that looks like data.
      r.i32();
      return UNRESOLVED;
    }
    case 'SoftObjectProperty': {
      // FSoftObjectPath = FTopLevelAssetPath (package + asset FNames) + subpath.
      const pkg = readName(r, ctx);
      const asset = readName(r, ctx);
      const sub = r.fstring();
      if (!pkg && !asset) return '';
      return (asset ? `${pkg}.${asset}` : pkg) + (sub ? `:${sub}` : '');
    }
    case 'ArrayProperty': case 'SetProperty': {
      const n = r.i32();
      const out = [];
      for (let i = 0; i < n; i++) out.push(readValue(r, node.inner, ctx));
      return out;
    }
    case 'StructProperty': {
      const native = NATIVE_STRUCTS[node.struct];
      if (native) return native(r);
      return readStructBody(r, node.struct, ctx);
    }
    default:
      throw new Error(`unhandled property type ${node.type}`);
  }
}

/** One struct serialized with unversioned properties (a row, or a nested struct). */
function readStructBody(r, structName, ctx) {
  const schema = ctx.schemaFor(structName);
  if (!schema.size) throw new Error(`struct ${structName} absent from the mappings`);
  const out = {};
  for (const { index, isZero } of readUnversionedHeader(r)) {
    const node = schema.get(index);
    if (!node) throw new Error(`property index ${index} absent from ${structName}`);
    const value = isZero ? defaultValue(node, ctx) : readValue(r, node, ctx);
    if (value !== UNRESOLVED) out[node.name] = value;
  }
  return out;
}

const UNMAPPED_ENCODINGS = [
  { kind: 'fixed', byteSize: 1 },
  { kind: 'fixed', byteSize: 2 },
  { kind: 'fixed', byteSize: 4 },
  { kind: 'fixed', byteSize: 8 },
  { kind: 'fstring', byteSize: null },
  { kind: 'fixed', byteSize: 16 },
  { kind: 'fixed', byteSize: 24 },
];

function readUnmappedValue(r, spec, targetEnd) {
  if (spec.kind === 'fixed') {
    if (r.o + spec.byteSize > targetEnd) throw new Error('unmapped slot overran targetEnd');
    return { raw: Buffer.from(r.raw(spec.byteSize)), decodedString: null };
  }
  if (spec.kind === 'fstring') {
    if (r.o + 4 > targetEnd) throw new Error('unmapped fstring length overran targetEnd');
    const len = r.i32();
    if (len < -4096 || len > 4096) throw new Error('unmapped fstring length out of bounds');
    if (len === 0) return { raw: Buffer.alloc(0), decodedString: '' };
    const isUtf16 = len < 0;
    const byteLen = isUtf16 ? -len * 2 : len;
    if (r.o + byteLen > targetEnd) throw new Error('unmapped fstring body overran targetEnd');
    const raw = Buffer.from(r.raw(byteLen));
    if (isUtf16) {
      if (raw[byteLen - 1] !== 0 || raw[byteLen - 2] !== 0) throw new Error('unmapped utf16 fstring missing NUL');
      return { raw, decodedString: raw.toString('utf16le').replace(/\0+$/, '') };
    }
    if (raw[byteLen - 1] !== 0) throw new Error('unmapped utf8 fstring missing NUL');
    return { raw, decodedString: raw.toString('utf8').replace(/\0+$/, '') };
  }
  throw new Error(`unknown unmapped spec kind ${spec.kind}`);
}

function classifyUnmappedSlot(obs, totalRows, names) {
  const sampleCandidateNames = [];
  let encoding = obs.encoding;
  let byteSize = obs.byteSize;
  let candidateTypes = [];

  if (obs.nonZeroRows === 0) {
    encoding = 'unobserved';
    byteSize = null;
    candidateTypes = [];
  } else if (encoding === 'fstring') {
    candidateTypes = ['StrProperty'];
  } else if (byteSize === 1) {
    const allBoolOne = obs.sampleRawBuffers.every((b) => b.length === 1 && b[0] === 1);
    candidateTypes = allBoolOne
      ? ['BoolProperty', 'ByteProperty', 'EnumProperty(uint8)']
      : ['ByteProperty', 'EnumProperty(uint8)', 'Int8Property'];
  } else if (byteSize === 2) {
    candidateTypes = ['Int16Property', 'UInt16Property', 'EnumProperty(uint16)'];
  } else if (byteSize === 4) {
    const looksFloat = obs.sampleRawBuffers.every((b) => {
      const f = b.readFloatLE(0);
      const i = Math.abs(b.readInt32LE(0));
      return Number.isFinite(f) && Math.abs(f) > 1e-6 && Math.abs(f) < 1e7 && i > 100000;
    });
    candidateTypes = looksFloat
      ? ['FloatProperty', 'IntProperty', 'UInt32Property']
      : ['IntProperty', 'UInt32Property', 'FloatProperty'];
  } else if (byteSize === 8) {
    const allValidNames = obs.sampleRawBuffers.every((b) => {
      const idx = b.readInt32LE(0);
      const num = b.readInt32LE(4);
      return idx >= 0 && idx < names.length && num >= 0 && num < 100000;
    });
    if (allValidNames) {
      for (const b of obs.sampleRawBuffers) {
        const base = names[b.readInt32LE(0)];
        const num = b.readInt32LE(4);
        const label = num === 0 ? base : `${base}_${num - 1}`;
        if (!sampleCandidateNames.includes(label) && sampleCandidateNames.length < 5) {
          sampleCandidateNames.push(label);
        }
      }
      candidateTypes = ['NameProperty', 'Int64Property', 'UInt64Property', 'DoubleProperty'];
    } else {
      candidateTypes = ['Int64Property', 'UInt64Property', 'DoubleProperty'];
    }
  } else if (byteSize === 16) {
    candidateTypes = ['Guid', 'LinearColor', 'StructProperty(16B)'];
  } else if (byteSize === 24) {
    candidateTypes = ['Vector', 'Rotator', 'StructProperty(24B)'];
  }

  return {
    index: obs.index,
    provisional: true,
    authoritative: false,
    reconciliationStatus: 'unreconciled-binary-inference',
    requiresReconciliationWith: 'UE4SS 4.0.0 reflection headers or updated Mappings.usmap',
    caveat: PROVISIONAL_BINARY_CAVEAT,
    encoding,
    byteSize,
    presentInHeaderRows: obs.presentInHeaderRows,
    nonZeroRows: obs.nonZeroRows,
    totalRows,
    candidateTypes,
    sampleHex: obs.sampleHex,
    sampleRowKeys: obs.sampleRowKeys,
    activeRowKeys: obs.activeRowKeys,
    ...(sampleCandidateNames.length ? { sampleCandidateNames } : {}),
    ...(obs.sampleStrings.length ? { sampleCandidateStrings: obs.sampleStrings } : {}),
  };
}

function readRowsWithSpecs(buf, at, count, schema, ctx, slotSpecs, targetEnd) {
  const r = new Reader(buf, at);
  const rows = {};
  let trailingRows = 0;
  const observations = new Map();
  const ensureObs = (index, spec) => {
    let obs = observations.get(index);
    if (!obs) {
      obs = {
        index,
        encoding: spec.kind,
        byteSize: spec.byteSize,
        presentInHeaderRows: 0,
        nonZeroRows: 0,
        sampleHex: [],
        sampleRowKeys: [],
        activeRowKeys: [],
        sampleRawBuffers: [],
        sampleStrings: [],
      };
      observations.set(index, obs);
    }
    return obs;
  };

  for (let i = 0; i < count; i++) {
    if (r.o + 8 > targetEnd) throw new Error('row header overran targetEnd');
    const nameIndex = r.i32();
    const number = r.i32();
    if (nameIndex < 0 || nameIndex >= ctx.names.length) throw new Error('bad row name index');
    const base = ctx.names[nameIndex];
    const rowName = number === 0 ? base : `${base}_${number - 1}`;
    const row = {};
    for (const { index, isZero } of readUnversionedHeader(r)) {
      const node = schema.get(index);
      if (!node) {
        const spec = slotSpecs?.get(index);
        if (!spec) {
          const err = new Error(`property index ${index} absent from schema`);
          err.code = 'UNMAPPED_INDEX';
          err.unmappedIndex = index;
          throw err;
        }
        const obs = ensureObs(index, spec);
        obs.presentInHeaderRows++;
        if (!isZero) {
          const { raw, decodedString } = readUnmappedValue(r, spec, targetEnd);
          obs.nonZeroRows++;
          trailingRows++;
          obs.activeRowKeys.push(rowName);
          if (obs.sampleRowKeys.length < 5) obs.sampleRowKeys.push(rowName);
          const hex = raw.toString('hex');
          if (hex && !obs.sampleHex.includes(hex) && obs.sampleHex.length < 5) {
            obs.sampleHex.push(hex);
            obs.sampleRawBuffers.push(raw);
          }
          if (decodedString !== null && !obs.sampleStrings.includes(decodedString) && obs.sampleStrings.length < 5) {
            obs.sampleStrings.push(decodedString);
          }
        }
        continue;
      }
      const value = isZero ? defaultValue(node, ctx) : readValue(r, node, ctx);
      if (value !== UNRESOLVED) row[node.name] = value;
    }
    rows[rowName] = row;
  }
  return { rows, end: r.o, trailingRows, observations };
}

function solveUnmappedAtOffset(uexp, start, count, schema, ctx, targetEnd, maxSlots) {
  const maxMapped = schema.size ? Math.max(...schema.keys()) : -1;
  const search = (slotSpecs) => {
    try {
      const parsed = readRowsWithSpecs(uexp, start + 4, count, schema, ctx, slotSpecs, targetEnd);
      if (parsed.end === targetEnd && Object.keys(parsed.rows).length === count) {
        return { parsed, slotSpecs };
      }
      return null;
    } catch (e) {
      if (e.code !== 'UNMAPPED_INDEX') return null;
      const idx = e.unmappedIndex;
      if (slotSpecs.size >= maxSlots || idx > maxMapped + maxSlots + 16) return null;
      for (const enc of UNMAPPED_ENCODINGS) {
        const nextSpecs = new Map(slotSpecs);
        nextSpecs.set(idx, enc);
        const solved = search(nextSpecs);
        if (solved) return solved;
      }
      return null;
    }
  };
  return search(new Map());
}

/**
 * Read every row of a cooked DataTable. Throws unless the parse lands exactly on
 * the trailing package tag with the declared number of rows - a wrong property
 * layout drifts and fails that check rather than returning plausible garbage.
 *
 * When a game patch adds unmapped properties that .usmap predates, bounded
 * backtracking infers candidate wire widths/encodings while enforcing the same
 * exact-landing proof. Every inferred slot is explicitly marked provisional
 * (provisional: true, authoritative: false) until reconciled against UE4SS 4.0.0
 * reflection headers.
 */
export function readDataTable(uassetPath, uexpPath, schema, usmap, schemaFor, opts = {}) {
  const { names } = readPackageNames(uassetPath);
  const uexp = readFileSync(uexpPath);
  const targetEnd = uexp.length - 4; // trailing package tag
  const ctx = { names, usmap, schemaFor };
  const maxUnmappedSlots = opts.maxUnmappedSlots ?? 4;

  const limit = Math.min(uexp.length - 8, 4096);
  let lastError = null;

  // Pass 1: exact fully-mapped parse (zero unmapped slots).
  for (let start = 0; start < limit; start++) {
    const count = uexp.readInt32LE(start);
    if (count < 1 || count > 200000) continue;
    let parsed;
    try {
      parsed = readRowsWithSpecs(uexp, start + 4, count, schema, ctx, null, targetEnd);
    } catch (e) {
      if (start < 64) lastError = e;
      continue;
    }
    if (parsed.end === targetEnd && Object.keys(parsed.rows).length === count) {
      return {
        rows: parsed.rows,
        count,
        rowMapOffset: start,
        trailingRows: 0,
        inferredSlots: [],
      };
    }
  }

  // Pass 2: differential unmapped-slot inference with exact-landing proof.
  for (let start = 0; start < limit; start++) {
    const count = uexp.readInt32LE(start);
    if (count < 1 || count > 200000) continue;
    const solved = solveUnmappedAtOffset(uexp, start, count, schema, ctx, targetEnd, maxUnmappedSlots);
    if (!solved) continue;
    const { parsed } = solved;
    const inferredSlots = [...parsed.observations.values()]
      .sort((a, b) => a.index - b.index)
      .map((obs) => classifyUnmappedSlot(obs, count, names));
    const single = inferredSlots.length === 1 ? inferredSlots[0] : null;
    const unmapped = single
      ? {
          index: single.index,
          ...(single.nonZeroRows && single.byteSize !== null ? { size: single.byteSize } : {}),
          rows: single.nonZeroRows,
          provisional: true,
          authoritative: false,
          reconciliationStatus: single.reconciliationStatus,
          candidateTypes: single.candidateTypes,
        }
      : undefined;
    return {
      rows: parsed.rows,
      count,
      rowMapOffset: start,
      trailingRows: parsed.trailingRows,
      inferredSlots,
      ...(unmapped ? { unmapped } : {}),
    };
  }
  throw new Error(`row map not found${lastError ? ` (${lastError.message})` : ''}`);
}

/**
 * Differential comparison between a baseline extracted table JSON and a newly
 * extracted table carrying provisional unmapped binary slots. Proves mapped-row
 * stability and summarizes prefix clusters on active rows while keeping every
 * inferred slot explicitly flagged as provisional and non-authoritative.
 */
export function diffTableExtraction(baselineRows, currentResult, meta = {}) {
  const base = baselineRows || {};
  const curr = currentResult?.rows || {};
  const baseKeys = Object.keys(base);
  const currKeys = Object.keys(curr);
  const baseSet = new Set(baseKeys);
  const currSet = new Set(currKeys);

  const rowsAdded = currKeys.filter((k) => !baseSet.has(k));
  const rowsRemoved = baseKeys.filter((k) => !currSet.has(k));
  const changedRowKeys = [];
  const changedSample = [];
  let rowsUnchanged = 0;

  for (const key of currKeys) {
    if (!baseSet.has(key)) continue;
    const prevRow = base[key] || {};
    const nextRow = curr[key] || {};
    const fields = new Set([...Object.keys(prevRow), ...Object.keys(nextRow)]);
    const diffFields = [];
    for (const f of fields) {
      if (JSON.stringify(prevRow[f]) !== JSON.stringify(nextRow[f])) diffFields.push(f);
    }
    if (diffFields.length) {
      changedRowKeys.push(key);
      if (changedSample.length < 10) changedSample.push({ row: key, fields: diffFields.sort() });
    } else {
      rowsUnchanged++;
    }
  }

  const sharedRows = rowsUnchanged + changedRowKeys.length;
  const mappedStabilityRatio = sharedRows > 0 ? Number((rowsUnchanged / sharedRows).toFixed(4)) : 1;
  const changedSet = new Set(changedRowKeys);

  const slotSummaries = (currentResult?.inferredSlots || []).map((slot) => {
    const prefixCounts = {};
    let activeAndMappedChanged = 0;
    for (const rk of slot.activeRowKeys || []) {
      const prefix = rk.includes('_') ? `${rk.split('_')[0]}_` : '(no-prefix)';
      prefixCounts[prefix] = (prefixCounts[prefix] ?? 0) + 1;
      if (changedSet.has(rk)) activeAndMappedChanged++;
    }
    const topPrefixes = Object.entries(prefixCounts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([prefix, count]) => ({ prefix, count }));
    const { activeRowKeys: _omit, ...publicSlot } = slot;
    return {
      ...publicSlot,
      activeRowOverlapWithMappedEdits: activeAndMappedChanged,
      topRowPrefixes: topPrefixes,
    };
  });

  return {
    table: meta.table ?? null,
    rowStruct: meta.rowStruct ?? null,
    provisional: true,
    authoritative: false,
    reconciliationStatus: 'unreconciled-binary-inference',
    requiresReconciliationWith: 'UE4SS 4.0.0 reflection headers or updated Mappings.usmap',
    caveat: PROVISIONAL_BINARY_CAVEAT,
    baselineRowCount: baseKeys.length,
    currentRowCount: currKeys.length,
    rowsAdded: rowsAdded.length,
    rowsRemoved: rowsRemoved.length,
    rowsChanged: changedRowKeys.length,
    rowsUnchanged,
    mappedStabilityRatio,
    changedSample,
    provisionalSlots: slotSummaries,
  };
}
