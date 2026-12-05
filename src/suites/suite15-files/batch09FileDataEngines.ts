export interface BatchRenameOptions {
  prefix: string;
  suffix: string;
  find: string;
  replace: string;
  datePattern: string;
  seqEnabled: boolean;
  seqStart: number;
  seqPad: number;
  caseMode: 'keep' | 'lower' | 'upper' | 'title' | 'slug';
}

export interface RenamePreviewItem {
  index: number;
  originalName: string;
  newName: string;
  changed: boolean;
  collision: boolean;
  invalidReason?: string;
}

function splitBaseExt(name: string): {base: string; ext: string} {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return {base: name, ext: ''};
  return {base: name.slice(0, dot), ext: name.slice(dot)};
}

function applyCase(s: string, mode: BatchRenameOptions['caseMode']): string {
  if (mode === 'lower') return s.toLowerCase();
  if (mode === 'upper') return s.toUpperCase();
  if (mode === 'title') {
    return s.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  }
  if (mode === 'slug') {
    return s
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'file';
  }
  return s;
}

export function previewBatchRename(
  originalNames: string[],
  opts: BatchRenameOptions
): {rows: RenamePreviewItem[]; hasCollisions: boolean; hasInvalid: boolean} {
  const targets = originalNames.map((name, idx) => {
    const {base, ext} = splitBaseExt(name);
    let nextBase = base;
    if (opts.find) nextBase = nextBase.split(opts.find).join(opts.replace);
    nextBase = applyCase(nextBase, opts.caseMode);
    if (opts.datePattern) nextBase = `${opts.datePattern}_${nextBase}`;
    if (opts.prefix) nextBase = `${opts.prefix}${nextBase}`;
    if (opts.suffix) nextBase = `${nextBase}${opts.suffix}`;
    if (opts.seqEnabled) {
      const seq = String((opts.seqStart || 1) + idx).padStart(Math.max(1, Math.min(8, opts.seqPad || 3)), '0');
      nextBase = `${nextBase}_${seq}`;
    }
    return `${nextBase}${ext}`;
  });

  const freq = new Map<string, number>();
  targets.forEach((t) => freq.set(t.toLowerCase(), (freq.get(t.toLowerCase()) || 0) + 1));

  let hasCollisions = false;
  let hasInvalid = false;

  const rows = originalNames.map((orig, idx) => {
    const newName = targets[idx];
    let invalidReason: string | undefined;
    if (!newName.trim()) invalidReason = 'Resulting filename cannot be empty.';
    else if (/[\\/:*?"<>|\0]/.test(newName) || newName === '.' || newName === '..') {
      invalidReason = 'Contains illegal filename characters.';
    }
    if (invalidReason) hasInvalid = true;
    const collision = (freq.get(newName.toLowerCase()) || 0) > 1;
    if (collision) hasCollisions = true;
    return {index: idx, originalName: orig, newName, changed: newName !== orig, collision, invalidReason};
  });

  return {rows, hasCollisions, hasInvalid};
}

export function previewExtensionRename(
  originalNames: string[],
  newExtension: string
): {rows: RenamePreviewItem[]; hasCollisions: boolean; hasInvalid: boolean} {
  const cleanExt = newExtension.trim().replace(/^\.+/, '');
  const invalidExt = !cleanExt || /[\\/:*?"<>|\s.\0]/.test(cleanExt);
  const targets = originalNames.map((name) => {
    const {base} = splitBaseExt(name);
    return invalidExt ? name : `${base}.${cleanExt}`;
  });

  const freq = new Map<string, number>();
  targets.forEach((t) => freq.set(t.toLowerCase(), (freq.get(t.toLowerCase()) || 0) + 1));
  let hasCollisions = false;
  let hasInvalid = invalidExt;

  const rows = originalNames.map((orig, idx) => {
    const newName = targets[idx];
    const invalidReason = invalidExt ? 'Enter a valid target extension without spaces or slashes.' : undefined;
    const collision = (freq.get(newName.toLowerCase()) || 0) > 1;
    if (collision) hasCollisions = true;
    return {index: idx, originalName: orig, newName, changed: newName !== orig, collision, invalidReason};
  });

  return {rows, hasCollisions, hasInvalid};
}

export function planFileOrganisation(
  files: Array<{name: string; lastModified?: number}>,
  rules: {
    groupByExtension: boolean;
    dateGrouping: 'none' | 'year' | 'year-month';
    namePattern: string;
    patternFolder: string;
    customExtMap: Record<string, string>;
  }
): Array<{name: string; targetFolder: string; targetPath: string; matchedRule: string}> {
  return files.map((f) => {
    const ext = f.name.includes('.') ? f.name.split('.').pop()!.toLowerCase() : 'no-ext';
    const segments: string[] = [];
    let matchedRule = 'Default';

    if (rules.namePattern.trim() && f.name.toLowerCase().includes(rules.namePattern.trim().toLowerCase())) {
      const folder = rules.patternFolder.trim() || 'Matched';
      segments.push(folder);
      matchedRule = `Name contains "${rules.namePattern.trim()}"`;
    } else if (rules.customExtMap[ext]) {
      segments.push(rules.customExtMap[ext].trim() || ext.toUpperCase());
      matchedRule = `Custom .${ext} rule`;
    } else if (rules.groupByExtension) {
      const group =
        ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'heic'].includes(ext) ? 'Images' :
        ['pdf', 'doc', 'docx', 'txt', 'md', 'rtf'].includes(ext) ? 'Documents' :
        ['csv', 'json', 'xlsx', 'xml', 'sql'].includes(ext) ? 'Data' :
        ['mp3', 'wav', 'flac', 'mp4', 'mov', 'webm'].includes(ext) ? 'Media' :
        ['zip', '7z', 'gz', 'tar', 'rar'].includes(ext) ? 'Archives' : ext.toUpperCase();
      segments.push(group);
      matchedRule = `Extension (.${ext})`;
    }

    if (rules.dateGrouping !== 'none' && f.lastModified) {
      const d = new Date(f.lastModified);
      if (!Number.isNaN(d.getTime())) {
        const yr = String(d.getUTCFullYear());
        const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
        segments.push(rules.dateGrouping === 'year' ? yr : `${yr}-${mo}`);
      }
    }

    const targetFolder = segments.length ? segments.join('/') : 'Organized';
    return {
      name: f.name,
      targetFolder,
      targetPath: `${targetFolder}/${f.name}`,
      matchedRule,
    };
  });
}

export interface DuplicateCandidate {
  id: string;
  name: string;
  size: number;
  sha256?: string;
}

export function classifyDuplicateFiles(items: DuplicateCandidate[]): {
  exactContentGroups: Array<{sha256: string; size: number; items: DuplicateCandidate[]}>;
  nameOnlyGroups: Array<{lowerName: string; items: DuplicateCandidate[]}>;
} {
  const byHash = new Map<string, DuplicateCandidate[]>();
  const byName = new Map<string, DuplicateCandidate[]>();

  for (const it of items) {
    if (it.sha256) {
      const key = `${it.size}:${it.sha256}`;
      const arr = byHash.get(key) || [];
      arr.push(it);
      byHash.set(key, arr);
    }
    const nKey = it.name.trim().toLowerCase();
    const nArr = byName.get(nKey) || [];
    nArr.push(it);
    byName.set(nKey, nArr);
  }

  const exactContentGroups: Array<{sha256: string; size: number; items: DuplicateCandidate[]}> = [];
  const exactIds = new Set<string>();
  for (const group of byHash.values()) {
    if (group.length > 1) {
      exactContentGroups.push({sha256: group[0].sha256!, size: group[0].size, items: group});
      group.forEach((g) => exactIds.add(g.id));
    }
  }

  const nameOnlyGroups: Array<{lowerName: string; items: DuplicateCandidate[]}> = [];
  for (const [lowerName, group] of byName.entries()) {
    if (group.length > 1) {
      const hashes = new Set(group.map((g) => g.sha256).filter(Boolean));
      const allSameExact = hashes.size === 1 && group.every((g) => exactIds.has(g.id));
      if (!allSameExact) nameOnlyGroups.push({lowerName, items: group});
    }
  }

  return {exactContentGroups, nameOnlyGroups};
}

export function parseCsvRfc4180(rawText: string, delimiter = ','): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === delimiter) {
      row.push(field);
      field = '';
      i++;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      if (ch === '\r' && text[i + 1] === '\n') i += 2;
      else i++;
      continue;
    }
    field += ch;
    i++;
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function serializeCsvRfc4180(rows: string[][], delimiter = ','): string {
  const esc = (val: string) => {
    if (val.includes('"') || val.includes(delimiter) || val.includes('\n') || val.includes('\r')) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };
  return rows.map((r) => r.map((c) => esc(c ?? '')).join(delimiter)).join('\n');
}

export function cleanCsvDataset(
  rawText: string,
  opts: {
    removeEmptyRows: boolean;
    trimWhitespace: boolean;
    removeDuplicateRows: boolean;
    delimiter?: string;
  }
): {
  headers: string[];
  rows: string[][];
  cleanedCsv: string;
  removedEmptyCount: number;
  trimmedCellCount: number;
  removedDuplicateCount: number;
  inconsistentRowNumbers: number[];
} {
  const delim = opts.delimiter || ',';
  const parsed = parseCsvRfc4180(rawText, delim);
  if (!parsed.length) {
    return {
      headers: [],
      rows: [],
      cleanedCsv: '',
      removedEmptyCount: 0,
      trimmedCellCount: 0,
      removedDuplicateCount: 0,
      inconsistentRowNumbers: [],
    };
  }

  let trimmedCellCount = 0;
  const trimCell = (c: string) => {
    if (!opts.trimWhitespace) return c;
    const t = c.trim();
    if (t !== c) trimmedCellCount++;
    return t;
  };

  const headers = parsed[0].map(trimCell);
  const body = parsed.slice(1);
  let removedEmptyCount = 0;
  let removedDuplicateCount = 0;
  const inconsistentRowNumbers: number[] = [];
  const seen = new Set<string>();
  const outRows: string[][] = [];

  body.forEach((rawRow, idx) => {
    const row = rawRow.map(trimCell);
    const isEmpty = row.every((c) => c.trim() === '');
    if (isEmpty && opts.removeEmptyRows) {
      removedEmptyCount++;
      return;
    }
    if (row.length !== headers.length) {
      inconsistentRowNumbers.push(idx + 2);
    }
    if (opts.removeDuplicateRows) {
      const sig = JSON.stringify(row);
      if (seen.has(sig)) {
        removedDuplicateCount++;
        return;
      }
      seen.add(sig);
    }
    outRows.push(row);
  });

  return {
    headers,
    rows: outRows,
    cleanedCsv: serializeCsvRfc4180([headers, ...outRows], delim),
    removedEmptyCount,
    trimmedCellCount,
    removedDuplicateCount,
    inconsistentRowNumbers,
  };
}

export function selectAndReorderCsvColumns(
  headers: string[],
  rows: string[][],
  orderedSelectedHeaders: string[],
  delimiter = ','
): {headers: string[]; rows: string[][]; csvText: string} {
  const indexMap = orderedSelectedHeaders
    .map((h) => headers.indexOf(h))
    .filter((i) => i >= 0);
  const nextHeaders = indexMap.map((i) => headers[i]);
  const nextRows = rows.map((r) => indexMap.map((i) => r[i] ?? ''));
  return {
    headers: nextHeaders,
    rows: nextRows,
    csvText: serializeCsvRfc4180([nextHeaders, ...nextRows], delimiter),
  };
}

export interface CsvFilterCondition {
  id: string;
  column: string;
  op:
    | 'contains'
    | 'equals'
    | 'not_equals'
    | 'gt'
    | 'gte'
    | 'lt'
    | 'lte'
    | 'empty'
    | 'non_empty'
    | 'date_before'
    | 'date_after';
  value: string;
}

function parseIsoDateStrict(raw: string): number | null {
  const t = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/.test(t)) return null;
  const ms = Date.parse(t);
  return Number.isNaN(ms) ? null : ms;
}

export function filterCsvRecords(
  headers: string[],
  rows: string[][],
  conditions: CsvFilterCondition[],
  matchMode: 'all' | 'any' = 'all'
): string[][] {
  if (!conditions.length) return rows;
  return rows.filter((row) => {
    const check = (cond: CsvFilterCondition) => {
      const colIdx = headers.indexOf(cond.column);
      if (colIdx < 0) return false;
      const cell = row[colIdx] ?? '';
      const trimmed = cell.trim();
      const target = cond.value ?? '';

      switch (cond.op) {
        case 'empty': return trimmed === '';
        case 'non_empty': return trimmed !== '';
        case 'contains': return trimmed.toLowerCase().includes(target.trim().toLowerCase());
        case 'equals': return trimmed === target;
        case 'not_equals': return trimmed !== target;
        case 'gt':
        case 'gte':
        case 'lt':
        case 'lte': {
          if (trimmed === '' || target.trim() === '') return false;
          const a = Number(trimmed);
          const b = Number(target.trim());
          if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
          if (cond.op === 'gt') return a > b;
          if (cond.op === 'gte') return a >= b;
          if (cond.op === 'lt') return a < b;
          return a <= b;
        }
        case 'date_before':
        case 'date_after': {
          const da = parseIsoDateStrict(trimmed);
          const db = parseIsoDateStrict(target);
          if (da === null || db === null) return false;
          return cond.op === 'date_before' ? da < db : da > db;
        }
        default:
          return false;
      }
    };
    return matchMode === 'all' ? conditions.every(check) : conditions.some(check);
  });
}

export interface CsvColumnStat {
  column: string;
  detectedType: 'numeric' | 'text';
  effectiveType: 'numeric' | 'text';
  count: number;
  missing: number;
  unique: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  topFrequencies: Array<{value: string; count: number}>;
}

export function computeCsvColumnStats(
  headers: string[],
  rows: string[][],
  overrides: Record<string, 'auto' | 'numeric' | 'text'> = {}
): CsvColumnStat[] {
  return headers.map((col, idx) => {
    const vals = rows.map((r) => (r[idx] ?? '').trim());
    const nonEmpty = vals.filter((v) => v !== '');
    const missing = vals.length - nonEmpty.length;
    const freqMap = new Map<string, number>();
    nonEmpty.forEach((v) => freqMap.set(v, (freqMap.get(v) || 0) + 1));
    const unique = freqMap.size;

    const nums = nonEmpty.map(Number).filter((n) => Number.isFinite(n));
    const detectedType: 'numeric' | 'text' = nonEmpty.length > 0 && nums.length === nonEmpty.length ? 'numeric' : 'text';
    const ov = overrides[col] || 'auto';
    const effectiveType: 'numeric' | 'text' = ov === 'auto' ? detectedType : ov;

    const topFrequencies = Array.from(freqMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([value, count]) => ({value, count}));

    if (effectiveType === 'numeric' && nums.length > 0) {
      const sorted = [...nums].sort((a, b) => a - b);
      const min = sorted[0];
      const max = sorted[sorted.length - 1];
      const mean = sorted.reduce((s, x) => s + x, 0) / sorted.length;
      const mid = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
      return {
        column: col,
        detectedType,
        effectiveType,
        count: vals.length,
        missing,
        unique,
        min,
        max,
        mean: Number(mean.toFixed(4)),
        median: Number(median.toFixed(4)),
        topFrequencies,
      };
    }

    return {
      column: col,
      detectedType,
      effectiveType,
      count: vals.length,
      missing,
      unique,
      topFrequencies,
    };
  });
}

export interface JsonFlatNode {
  path: string;
  key: string;
  type: 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';
  valuePreview: string;
  depth: number;
}

export function flattenJsonPaths(root: unknown, maxNodes = 2000): {nodes: JsonFlatNode[]; truncated: boolean} {
  const nodes: JsonFlatNode[] = [];
  let truncated = false;

  const visit = (val: unknown, path: string, key: string, depth: number) => {
    if (nodes.length >= maxNodes) {
      truncated = true;
      return;
    }
    if (depth > 32) {
      nodes.push({path, key, type: 'string', valuePreview: '[Max nesting depth 32 reached]', depth});
      return;
    }
    if (val === null) {
      nodes.push({path, key, type: 'null', valuePreview: 'null', depth});
    } else if (Array.isArray(val)) {
      nodes.push({path, key, type: 'array', valuePreview: `Array(${val.length})`, depth});
      val.forEach((item, idx) => visit(item, `${path}[${idx}]`, `[${idx}]`, depth + 1));
    } else if (typeof val === 'object') {
      const entries = Object.entries(val as Record<string, unknown>);
      nodes.push({path, key, type: 'object', valuePreview: `Object{${entries.length}}`, depth});
      for (const [k, v] of entries) {
        const nextPath = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? `${path}.${k}` : `${path}[${JSON.stringify(k)}]`;
        visit(v, nextPath, k, depth + 1);
      }
    } else if (typeof val === 'string') {
      nodes.push({path, key, type: 'string', valuePreview: JSON.stringify(val), depth});
    } else if (typeof val === 'number') {
      nodes.push({path, key, type: 'number', valuePreview: String(val), depth});
    } else {
      nodes.push({path, key, type: 'boolean', valuePreview: String(val), depth});
    }
  };

  visit(root, '$', '$', 0);
  return {nodes, truncated};
}

export function inferJsonSchemaDraft07(sample: unknown): {
  schema: Record<string, unknown>;
  assumptions: string[];
} {
  const assumptions: string[] = [
    'Targets JSON Schema Draft-07 ($schema: http://json-schema.org/draft-07/schema#).',
    'All properties observed on an object sample are marked in "required" — review before treating fields as optional.',
    'Integer vs number is inferred from observed sample values only (whole numbers -> integer).',
  ];

  const inferNode = (val: unknown, depth: number): Record<string, unknown> => {
    if (depth > 16) return {};
    if (val === null) return {type: 'null'};
    if (typeof val === 'boolean') return {type: 'boolean'};
    if (typeof val === 'number') return {type: Number.isInteger(val) ? 'integer' : 'number'};
    if (typeof val === 'string') return {type: 'string'};
    if (Array.isArray(val)) {
      if (val.length === 0) {
        assumptions.push('Empty array encountered; "items" left unconstrained.');
        return {type: 'array'};
      }
      return {type: 'array', items: inferNode(val[0], depth + 1)};
    }
    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      for (const [k, v] of Object.entries(obj)) {
        properties[k] = inferNode(v, depth + 1);
        required.push(k);
      }
      return {
        type: 'object',
        properties,
        required,
        additionalProperties: true,
      };
    }
    return {};
  };

  return {
    schema: {
      $schema: 'http://json-schema.org/draft-07/schema#',
      ...inferNode(sample, 0),
    },
    assumptions,
  };
}

export interface JsonValidationErrorItem {
  path: string;
  expected: string;
  actual: string;
  message: string;
}

const SUPPORTED_SCHEMA_KEYWORDS = new Set([
  '$schema', '$id', 'title', 'description', 'type', 'properties', 'required',
  'additionalProperties', 'items', 'minItems', 'maxItems', 'enum', 'const',
  'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'minLength', 'maxLength', 'pattern',
]);

export function validateJsonWithDraft07Subset(
  data: unknown,
  schema: Record<string, unknown>
): {valid: boolean; errors: JsonValidationErrorItem[]; unsupportedKeywords: string[]} {
  const errors: JsonValidationErrorItem[] = [];
  const unsupported = new Set<string>();

  const getTypeName = (v: unknown): string => {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'array';
    return typeof v;
  };

  const checkType = (val: unknown, expected: string | string[]): boolean => {
    const list = Array.isArray(expected) ? expected : [expected];
    return list.some((t) => {
      if (t === 'integer') return typeof val === 'number' && Number.isInteger(val);
      if (t === 'number') return typeof val === 'number' && Number.isFinite(val);
      if (t === 'array') return Array.isArray(val);
      if (t === 'null') return val === null;
      if (t === 'object') return val !== null && typeof val === 'object' && !Array.isArray(val);
      return typeof val === t;
    });
  };

  const walk = (val: unknown, sch: Record<string, unknown>, path: string) => {
    for (const key of Object.keys(sch)) {
      if (!SUPPORTED_SCHEMA_KEYWORDS.has(key)) unsupported.add(key);
    }

    if ('const' in sch && JSON.stringify(val) !== JSON.stringify(sch.const)) {
      errors.push({path, expected: `const ${JSON.stringify(sch.const)}`, actual: JSON.stringify(val), message: `Value must equal ${JSON.stringify(sch.const)}.`});
    }
    if (Array.isArray(sch.enum)) {
      const ok = sch.enum.some((opt) => JSON.stringify(opt) === JSON.stringify(val));
      if (!ok) {
        errors.push({path, expected: `one of ${JSON.stringify(sch.enum)}`, actual: JSON.stringify(val), message: 'Value is not in allowed enum list.'});
      }
    }
    if (sch.type !== undefined) {
      const exp = sch.type as string | string[];
      if (!checkType(val, exp)) {
        errors.push({
          path,
          expected: Array.isArray(exp) ? exp.join(' | ') : String(exp),
          actual: getTypeName(val),
          message: `Expected ${Array.isArray(exp) ? exp.join(' or ') : exp}, received ${getTypeName(val)}.`,
        });
        return;
      }
    }

    if (typeof val === 'string') {
      if (typeof sch.minLength === 'number' && val.length < sch.minLength) {
        errors.push({path, expected: `minLength ${sch.minLength}`, actual: `length ${val.length}`, message: `String shorter than minLength ${sch.minLength}.`});
      }
      if (typeof sch.maxLength === 'number' && val.length > sch.maxLength) {
        errors.push({path, expected: `maxLength ${sch.maxLength}`, actual: `length ${val.length}`, message: `String exceeds maxLength ${sch.maxLength}.`});
      }
      if (typeof sch.pattern === 'string') {
        try {
          if (!new RegExp(sch.pattern).test(val)) {
            errors.push({path, expected: `/${sch.pattern}/`, actual: val, message: `String does not match pattern /${sch.pattern}/.`});
          }
        } catch {
          errors.push({path, expected: 'valid regex pattern', actual: sch.pattern, message: 'Schema contains invalid regular expression.'});
        }
      }
    }

    if (typeof val === 'number') {
      if (typeof sch.minimum === 'number' && val < sch.minimum) {
        errors.push({path, expected: `>= ${sch.minimum}`, actual: String(val), message: `Value ${val} < minimum ${sch.minimum}.`});
      }
      if (typeof sch.maximum === 'number' && val > sch.maximum) {
        errors.push({path, expected: `<= ${sch.maximum}`, actual: String(val), message: `Value ${val} > maximum ${sch.maximum}.`});
      }
      if (typeof sch.exclusiveMinimum === 'number' && val <= sch.exclusiveMinimum) {
        errors.push({path, expected: `> ${sch.exclusiveMinimum}`, actual: String(val), message: `Value ${val} must be > ${sch.exclusiveMinimum}.`});
      }
      if (typeof sch.exclusiveMaximum === 'number' && val >= sch.exclusiveMaximum) {
        errors.push({path, expected: `< ${sch.exclusiveMaximum}`, actual: String(val), message: `Value ${val} must be < ${sch.exclusiveMaximum}.`});
      }
    }

    if (Array.isArray(val)) {
      if (typeof sch.minItems === 'number' && val.length < sch.minItems) {
        errors.push({path, expected: `minItems ${sch.minItems}`, actual: String(val.length), message: `Array has ${val.length} items, requires at least ${sch.minItems}.`});
      }
      if (typeof sch.maxItems === 'number' && val.length > sch.maxItems) {
        errors.push({path, expected: `maxItems ${sch.maxItems}`, actual: String(val.length), message: `Array has ${val.length} items, max is ${sch.maxItems}.`});
      }
      if (sch.items && typeof sch.items === 'object' && !Array.isArray(sch.items)) {
        val.forEach((el, i) => walk(el, sch.items as Record<string, unknown>, `${path}[${i}]`));
      }
    }

    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      const obj = val as Record<string, unknown>;
      if (Array.isArray(sch.required)) {
        for (const reqKey of sch.required) {
          if (typeof reqKey === 'string' && !(reqKey in obj)) {
            errors.push({path: `${path}.${reqKey}`, expected: 'present', actual: 'missing', message: `Missing required property "${reqKey}".`});
          }
        }
      }
      const props = (sch.properties && typeof sch.properties === 'object' ? sch.properties : {}) as Record<string, Record<string, unknown>>;
      for (const [k, v] of Object.entries(obj)) {
        if (props[k]) {
          walk(v, props[k], `${path}.${k}`);
        } else if (sch.additionalProperties === false) {
          errors.push({path: `${path}.${k}`, expected: 'no additionalProperties', actual: JSON.stringify(v), message: `Unexpected property "${k}" disallowed by additionalProperties: false.`});
        }
      }
    }
  };

  walk(data, schema, '$');
  return {valid: errors.length === 0, errors, unsupportedKeywords: Array.from(unsupported)};
}

export interface SqlColumnDesign {
  id: string;
  name: string;
  type: string;
  primaryKey: boolean;
  nullable: boolean;
  foreignTable?: string;
  foreignColumn?: string;
}

export interface SqlTableDesign {
  id: string;
  name: string;
  columns: SqlColumnDesign[];
}

export function generateSqlDdl(tables: SqlTableDesign[]): string {
  const safeId = (s: string) => s.trim().replace(/[^a-zA-Z0-9_]/g, '_') || 'unnamed';
  return tables
    .map((t) => {
      const colLines = t.columns.map((c) => {
        const parts = [`  ${safeId(c.name)} ${c.type}`];
        if (c.primaryKey) parts.push('PRIMARY KEY');
        if (!c.nullable && !c.primaryKey) parts.push('NOT NULL');
        return parts.join(' ');
      });
      for (const c of t.columns) {
        if (c.foreignTable && c.foreignColumn) {
          colLines.push(
            `  FOREIGN KEY (${safeId(c.name)}) REFERENCES ${safeId(c.foreignTable)}(${safeId(c.foreignColumn)})`
          );
        }
      }
      return `CREATE TABLE ${safeId(t.name)} (\n${colLines.join(',\n')}\n);`;
    })
    .join('\n\n');
}

export interface SqlParsedStatementSummary {
  index: number;
  kind: 'CREATE TABLE' | 'INSERT' | 'ALTER TABLE' | 'CREATE INDEX' | 'OTHER';
  targetTable: string;
  preview: string;
}

export function parseSqlDumpReadOnly(sqlText: string): {
  totalStatements: number;
  tableDefinitions: Array<{tableName: string; columns: string[]}>;
  insertCountByTable: Record<string, number>;
  statements: SqlParsedStatementSummary[];
  executed: false;
  notice: string;
} {
  // Strip -- line comments and /* */ block comments before splitting top-level statements outside quotes
  const raw = sqlText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
  const stmts: string[] = [];
  let cur = '';
  let quote: string | null = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      cur += ch;
      if (ch === quote && raw[i - 1] !== '\\') quote = null;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      cur += ch;
    } else if (ch === ';') {
      if (cur.trim()) stmts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) stmts.push(cur.trim());

  const tableDefinitions: Array<{tableName: string; columns: string[]}> = [];
  const insertCountByTable: Record<string, number> = {};
  const statements: SqlParsedStatementSummary[] = [];

  stmts.forEach((stmt, idx) => {
    const createM = stmt.match(/^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"[]?([\w.]+)[`"\]]?\s*\(([\s\S]+)\)$/i);
    if (createM) {
      const tableName = createM[1];
      const cols = createM[2]
        .split(/,(?![^(]*\))/)
        .map((c) => c.trim())
        .filter((c) => c && !/^(PRIMARY\s+KEY|FOREIGN\s+KEY|CONSTRAINT|UNIQUE|CHECK)\b/i.test(c))
        .map((c) => c.split(/\s+/)[0].replace(/[`"[\]]/g, ''));
      tableDefinitions.push({tableName, columns: cols});
      statements.push({index: idx + 1, kind: 'CREATE TABLE', targetTable: tableName, preview: stmt.slice(0, 140)});
      return;
    }
    const insertM = stmt.match(/^INSERT\s+(?:OR\s+\w+\s+)?INTO\s+[`"[]?([\w.]+)[`"\]]?/i);
    if (insertM) {
      const tbl = insertM[1];
      insertCountByTable[tbl] = (insertCountByTable[tbl] || 0) + 1;
      statements.push({index: idx + 1, kind: 'INSERT', targetTable: tbl, preview: stmt.slice(0, 140)});
      return;
    }
    const alterM = stmt.match(/^ALTER\s+TABLE\s+[`"[]?([\w.]+)[`"\]]?/i);
    if (alterM) {
      statements.push({index: idx + 1, kind: 'ALTER TABLE', targetTable: alterM[1], preview: stmt.slice(0, 140)});
      return;
    }
    const idxM = stmt.match(/^CREATE\s+(?:UNIQUE\s+)?INDEX\b[\s\S]*?\bON\s+[`"[]?([\w.]+)[`"\]]?/i);
    if (idxM) {
      statements.push({index: idx + 1, kind: 'CREATE INDEX', targetTable: idxM[1], preview: stmt.slice(0, 140)});
      return;
    }
    statements.push({index: idx + 1, kind: 'OTHER', targetTable: '-', preview: stmt.slice(0, 140)});
  });

  return {
    totalStatements: statements.length,
    tableDefinitions,
    insertCountByTable,
    statements,
    executed: false,
    notice: 'Inspection only: SQL statements are parsed for structure and counts and are never executed.',
  };
}

export interface SeedColumnConfig {
  id: string;
  name: string;
  type: 'integer' | 'float' | 'text' | 'email' | 'boolean' | 'date' | 'uuid';
  nullablePct: number;
  unique: boolean;
  refValues?: string;
}

function cryptoRandomInt(maxExclusive: number): number {
  const arr = new Uint32Array(1);
  globalThis.crypto.getRandomValues(arr);
  return arr[0] % Math.max(1, maxExclusive);
}

export function generateSeedDataset(
  tableName: string,
  columns: SeedColumnConfig[],
  rowCount: number
): {
  syntheticTestData: true;
  tableName: string;
  rows: Array<Record<string, string | number | boolean | null>>;
  sqlInserts: string;
  csvText: string;
} {
  const safeCount = Math.max(1, Math.min(200, Math.floor(rowCount)));
  const rows: Array<Record<string, string | number | boolean | null>> = [];
  const usedSets = new Map<string, Set<string>>();
  columns.forEach((c) => usedSets.set(c.name, new Set()));

  const sampleWords = ['alpha', 'bravo', 'cedar', 'delta', 'ember', 'flora', 'grove', 'haven', 'ivory', 'jasper'];

  for (let r = 0; r < safeCount; r++) {
    const rec: Record<string, string | number | boolean | null> = {};
    for (const col of columns) {
      const pct = Math.max(0, Math.min(90, col.nullablePct || 0));
      if (pct > 0 && cryptoRandomInt(100) < pct && !col.unique) {
        rec[col.name] = null;
        continue;
      }
      const refPool = (col.refValues || '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);

      let val: string | number | boolean;
      if (refPool.length > 0) {
        val = col.unique ? refPool[r % refPool.length] : refPool[cryptoRandomInt(refPool.length)];
      } else if (col.type === 'integer') {
        val = col.unique ? r + 1 : 10 + cryptoRandomInt(990);
      } else if (col.type === 'float') {
        const base = col.unique ? r + 1 : 1 + cryptoRandomInt(500);
        val = Number((base + cryptoRandomInt(99) / 100).toFixed(2));
      } else if (col.type === 'boolean') {
        val = cryptoRandomInt(2) === 1;
      } else if (col.type === 'date') {
        const d = new Date(Date.UTC(2025, 0, 1 + (r % 365)));
        val = d.toISOString().slice(0, 10);
      } else if (col.type === 'email') {
        val = `synthetic.user${r + 1}@example.invalid`;
      } else if (col.type === 'uuid') {
        val = globalThis.crypto.randomUUID();
      } else {
        const w = sampleWords[cryptoRandomInt(sampleWords.length)];
        val = col.unique ? `${w}-${r + 1}` : `${w}-${cryptoRandomInt(999)}`;
      }
      rec[col.name] = val;
    }
    rows.push(rec);
  }

  const colNames = columns.map((c) => c.name);
  const sqlLiteral = (v: string | number | boolean | null) => {
    if (v === null) return 'NULL';
    if (typeof v === 'number') return String(v);
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    return `'${String(v).replace(/'/g, "''")}'`;
  };
  const safeTable = tableName.trim().replace(/[^a-zA-Z0-9_]/g, '_') || 'seed_records';
  const sqlInserts = [
    `-- SYNTHETIC TEST DATA ONLY (${safeCount} rows)`,
    ...rows.map(
      (row) => `INSERT INTO ${safeTable} (${colNames.join(', ')}) VALUES (${colNames.map((n) => sqlLiteral(row[n])).join(', ')});`
    ),
  ].join('\n');

  const csvText = serializeCsvRfc4180([
    colNames,
    ...rows.map((row) => colNames.map((n) => (row[n] === null ? '' : String(row[n])))),
  ]);

  return {syntheticTestData: true, tableName: safeTable, rows, sqlInserts, csvText};
}

export function profileCsvDataset(rawText: string, delimiter = ','): {
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  totalMissingCells: number;
  columns: CsvColumnStat[];
  sampleRows: string[][];
} {
  const parsed = parseCsvRfc4180(rawText, delimiter);
  if (!parsed.length) {
    return {rowCount: 0, columnCount: 0, duplicateRowCount: 0, totalMissingCells: 0, columns: [], sampleRows: []};
  }
  const headers = parsed[0];
  const rows = parsed.slice(1).filter((r) => r.some((c) => c.trim() !== ''));
  const seen = new Set<string>();
  let duplicateRowCount = 0;
  for (const r of rows) {
    const k = JSON.stringify(r);
    if (seen.has(k)) duplicateRowCount++;
    else seen.add(k);
  }
  const columns = computeCsvColumnStats(headers, rows);
  const totalMissingCells = columns.reduce((s, c) => s + c.missing, 0);
  return {
    rowCount: rows.length,
    columnCount: headers.length,
    duplicateRowCount,
    totalMissingCells,
    columns,
    sampleRows: rows.slice(0, 8),
  };
}
