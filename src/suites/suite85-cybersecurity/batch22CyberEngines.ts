import Decimal from 'decimal.js';

export function classifyAssetCriticality(input: {
  businessImportance: number; // 1-5
  dataSensitivity: number; // 1-5
  availabilityNeed: number; // 1-5
  operationalImpact: number; // 1-5
}) {
  const b = Math.max(1, Math.min(5, Math.round(input.businessImportance)));
  const d = Math.max(1, Math.min(5, Math.round(input.dataSensitivity)));
  const a = Math.max(1, Math.min(5, Math.round(input.availabilityNeed)));
  const o = Math.max(1, Math.min(5, Math.round(input.operationalImpact)));
  const weighted = new Decimal(b * 0.3 + d * 0.3 + a * 0.2 + o * 0.2).toDecimalPlaces(2).toNumber();
  const tier = weighted >= 4.2 ? 'Tier 1 — Critical' : weighted >= 3.2 ? 'Tier 2 — High' : weighted >= 2.1 ? 'Tier 3 — Medium' : 'Tier 4 — Low';
  return {weighted, maxScore: 5, tier};
}

export function calcRiskMatrixScore(input: {
  likelihood: number;
  maxLikelihood: number;
  impact: number;
  maxImpact: number;
  controlReductionPct: number;
}) {
  const l = Math.max(1, Math.min(input.maxLikelihood, input.likelihood));
  const i = Math.max(1, Math.min(input.maxImpact, input.impact));
  const maxRaw = Math.max(1, input.maxLikelihood * input.maxImpact);
  const inherent = new Decimal(l).mul(i);
  const red = Math.max(0, Math.min(95, input.controlReductionPct));
  const residual = inherent.mul(1 - red / 100).toDecimalPlaces(2);
  const ratio = residual.div(maxRaw).toNumber();
  const rating = ratio >= 0.65 ? 'Critical' : ratio >= 0.4 ? 'High' : ratio >= 0.2 ? 'Medium' : 'Low';
  return {
    inherentScore: inherent.toDecimalPlaces(2).toNumber(),
    residualScore: residual.toNumber(),
    maxScale: maxRaw,
    rating,
    methodology: `${input.maxLikelihood}x${input.maxImpact} Likelihood x Impact matrix with ${red}% user-assessed control mitigation.`,
  };
}

export interface ParsedLogEvent {
  index: number;
  timestamp: string;
  epochMs: number | null;
  severity: 'CRITICAL' | 'ERROR' | 'WARN' | 'INFO' | 'DEBUG';
  source: string;
  message: string;
  raw: string;
}

function normalizeSeverity(raw: string): ParsedLogEvent['severity'] {
  const u = raw.toUpperCase();
  if (u.includes('CRIT') || u.includes('EMERG') || u.includes('ALERT')) return 'CRITICAL';
  if (u.includes('ERR') || u.includes('FAIL') || u.includes('DENIED')) return 'ERROR';
  if (u.includes('WARN')) return 'WARN';
  if (u.includes('DEBUG') || u.includes('TRACE')) return 'DEBUG';
  return 'INFO';
}

export function parseSecurityLogs(rawText: string): ParsedLogEvent[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // JSON array support
  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed) as Array<Record<string, unknown>>;
      if (Array.isArray(arr)) {
        return arr.map((obj, idx) => {
          const ts = String(obj.timestamp || obj.time || obj.date || '');
          const ms = Date.parse(ts);
          return {
            index: idx + 1,
            timestamp: ts || '—',
            epochMs: Number.isFinite(ms) ? ms : null,
            severity: normalizeSeverity(String(obj.severity || obj.level || 'INFO')),
            source: String(obj.source || obj.host || obj.service || obj.ip || 'unknown'),
            message: String(obj.message || obj.msg || obj.event || JSON.stringify(obj)),
            raw: JSON.stringify(obj),
          };
        });
      }
    } catch {
      // fall through to line parser
    }
  }

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return lines.map((line, idx) => {
    if (line.startsWith('{') && line.endsWith('}')) {
      try {
        const obj = JSON.parse(line) as Record<string, unknown>;
        const ts = String(obj.timestamp || obj.time || obj.date || '');
        const ms = Date.parse(ts);
        return {
          index: idx + 1,
          timestamp: ts || '—',
          epochMs: Number.isFinite(ms) ? ms : null,
          severity: normalizeSeverity(String(obj.severity || obj.level || 'INFO')),
          source: String(obj.source || obj.host || obj.ip || 'json-log'),
          message: String(obj.message || obj.msg || line),
          raw: line,
        };
      } catch {
        // continue
      }
    }
    const isoMatch = line.match(/(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)/);
    const ts = isoMatch ? isoMatch[1] : '';
    const ms = ts ? Date.parse(ts) : NaN;
    const ipMatch = line.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/);
    const csvParts = line.includes(',') && !line.includes(' ') ? line.split(',') : null;
    if (csvParts && csvParts.length >= 3) {
      const cMs = Date.parse(csvParts[0]);
      return {
        index: idx + 1,
        timestamp: csvParts[0],
        epochMs: Number.isFinite(cMs) ? cMs : null,
        severity: normalizeSeverity(csvParts[1]),
        source: csvParts[2] || 'csv',
        message: csvParts.slice(3).join(',') || line,
        raw: line,
      };
    }
    return {
      index: idx + 1,
      timestamp: ts || '—',
      epochMs: Number.isFinite(ms) ? ms : null,
      severity: normalizeSeverity(line),
      source: ipMatch ? ipMatch[1] : line.split(/\s+/)[1] || 'syslog',
      message: line,
      raw: line,
    };
  });
}

export interface CorrelationGroup {
  key: string;
  count: number;
  windowSeconds: number;
  events: ParsedLogEvent[];
  note: string;
}

export function correlateSecurityEvents(
  events: ParsedLogEvent[],
  windowSeconds: number,
  minOccurrences = 2
): CorrelationGroup[] {
  const bySource = new Map<string, ParsedLogEvent[]>();
  for (const ev of events) {
    const k = ev.source.toLowerCase();
    const list = bySource.get(k) || [];
    list.push(ev);
    bySource.set(k, list);
  }
  const winMs = Math.max(1, windowSeconds) * 1000;
  const groups: CorrelationGroup[] = [];

  for (const [source, list] of bySource.entries()) {
    const sorted = [...list].sort((a, b) => (a.epochMs ?? 0) - (b.epochMs ?? 0));
    if (sorted.length < minOccurrences) continue;
    // Cluster consecutive events within winMs (or all if no timestamps)
    let cluster: ParsedLogEvent[] = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1].epochMs;
      const cur = sorted[i].epochMs;
      if (prev === null || cur === null || cur - prev <= winMs) {
        cluster.push(sorted[i]);
      } else {
        if (cluster.length >= minOccurrences) {
          groups.push({
            key: source,
            count: cluster.length,
            windowSeconds,
            events: cluster,
            note: `${cluster.length} candidate events sharing source "${source}" within ${windowSeconds}s window — requires analyst review (not automated threat confirmation).`,
          });
        }
        cluster = [sorted[i]];
      }
    }
    if (cluster.length >= minOccurrences) {
      groups.push({
        key: source,
        count: cluster.length,
        windowSeconds,
        events: cluster,
        note: `${cluster.length} candidate events sharing source "${source}" within ${windowSeconds}s window — requires analyst review (not automated threat confirmation).`,
      });
    }
  }
  return groups.sort((a, b) => b.count - a.count);
}

export interface Cvss31Input {
  AV: 'N' | 'A' | 'L' | 'P';
  AC: 'L' | 'H';
  PR: 'N' | 'L' | 'H';
  UI: 'N' | 'R';
  S: 'U' | 'C';
  C: 'N' | 'L' | 'H';
  I: 'N' | 'L' | 'H';
  A: 'N' | 'L' | 'H';
}

function cvssRoundUp(x: number): number {
  const intVal = Math.round(x * 100000);
  if (intVal % 10000 === 0) return intVal / 100000;
  return (Math.floor(intVal / 10000) + 1) / 10;
}

export function calcCvss31Base(v: Cvss31Input) {
  const avW = {N: 0.85, A: 0.62, L: 0.55, P: 0.2}[v.AV];
  const acW = {L: 0.77, H: 0.44}[v.AC];
  const prW =
    v.S === 'U' ? {N: 0.85, L: 0.62, H: 0.27}[v.PR] : {N: 0.85, L: 0.68, H: 0.5}[v.PR];
  const uiW = {N: 0.85, R: 0.62}[v.UI];
  const cia = {N: 0, L: 0.22, H: 0.56};
  const iss = 1 - (1 - cia[v.C]) * (1 - cia[v.I]) * (1 - cia[v.A]);
  const impact =
    v.S === 'U'
      ? 6.42 * iss
      : 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15);
  const exploitability = 8.22 * avW * acW * prW * uiW;
  let baseScore = 0;
  if (impact > 0) {
    baseScore =
      v.S === 'U'
        ? cvssRoundUp(Math.min(impact + exploitability, 10))
        : cvssRoundUp(Math.min(1.08 * (impact + exploitability), 10));
  }
  const severity =
    baseScore === 0 ? 'None' : baseScore < 4 ? 'Low' : baseScore < 7 ? 'Medium' : baseScore < 9 ? 'High' : 'Critical';
  const vector = `CVSS:3.1/AV:${v.AV}/AC:${v.AC}/PR:${v.PR}/UI:${v.UI}/S:${v.S}/C:${v.C}/I:${v.I}/A:${v.A}`;
  return {
    baseScore,
    severity,
    impactScore: Math.max(0, new Decimal(impact).toDecimalPlaces(1).toNumber()),
    exploitabilityScore: new Decimal(exploitability).toDecimalPlaces(1).toNumber(),
    vector,
    assumptions: 'Official CVSS v3.1 Base Score specification only (Temporal & Environmental metrics unapplied).',
  };
}

export interface ConfigAuditFinding {
  key: string;
  expected: string;
  actual: string;
  status: 'PASS' | 'DRIFT' | 'MISSING';
}

function parseKeyValOrJson(raw: string): Record<string, string> {
  const t = raw.trim();
  if (!t) return {};
  if (t.startsWith('{')) {
    try {
      const obj = JSON.parse(t) as Record<string, unknown>;
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(obj)) out[k] = typeof v === 'object' ? JSON.stringify(v) : String(v);
      return out;
    } catch {
      // fall back
    }
  }
  const out: Record<string, string> = {};
  for (const line of t.split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean || clean.startsWith('#')) continue;
    const eq = clean.indexOf('=');
    const col = clean.indexOf(':');
    const sep = eq >= 0 ? eq : col;
    if (sep > 0) {
      out[clean.slice(0, sep).trim()] = clean.slice(sep + 1).trim();
    }
  }
  return out;
}

export function auditSecurityConfig(baselineRaw: string, targetRaw: string): ConfigAuditFinding[] {
  const base = parseKeyValOrJson(baselineRaw);
  const tgt = parseKeyValOrJson(targetRaw);
  return Object.entries(base).map(([key, expected]) => {
    if (!(key in tgt)) return {key, expected, actual: '(missing)', status: 'MISSING'};
    const actual = tgt[key];
    return {key, expected, actual, status: actual === expected ? 'PASS' : 'DRIFT'};
  });
}

export const RECOMMENDED_SECURITY_HEADERS = [
  {name: 'content-security-policy', label: 'Content-Security-Policy', guidance: 'Mitigates XSS and unauthorised script execution.'},
  {name: 'strict-transport-security', label: 'Strict-Transport-Security', guidance: 'Enforces HTTPS connections (HSTS).'},
  {name: 'x-content-type-options', label: 'X-Content-Type-Options', guidance: 'Prevents MIME-type sniffing (nosniff).'},
  {name: 'x-frame-options', label: 'X-Frame-Options', guidance: 'Protects against clickjacking (DENY or SAMEORIGIN).'},
  {name: 'referrer-policy', label: 'Referrer-Policy', guidance: 'Controls referrer leakage across origins.'},
  {name: 'permissions-policy', label: 'Permissions-Policy', guidance: 'Restricts browser feature access (camera, mic, geo).'},
];

export function inspectSecurityHeaders(rawHeadersText: string) {
  const map = new Map<string, string>();
  for (const line of rawHeadersText.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      map.set(line.slice(0, idx).trim().toLowerCase(), line.slice(idx + 1).trim());
    }
  }
  return RECOMMENDED_SECURITY_HEADERS.map((h) => ({
    header: h.label,
    present: map.has(h.name),
    value: map.get(h.name) || 'Missing',
    guidance: h.guidance,
  }));
}

function readAsn1Length(bytes: Uint8Array, offset: number): {len: number; next: number} {
  const b = bytes[offset];
  if (b < 0x80) return {len: b, next: offset + 1};
  const numBytes = b & 0x7f;
  let len = 0;
  for (let i = 0; i < numBytes; i++) {
    len = (len << 8) | bytes[offset + 1 + i];
  }
  return {len, next: offset + 1 + numBytes};
}

function parseAsn1Time(tag: number, text: string): string {
  // UTCTime: YYMMDDHHMMSSZ, GeneralizedTime: YYYYMMDDHHMMSSZ
  if (tag === 0x17 && text.length >= 12) {
    const yy = Number(text.slice(0, 2));
    const yyyy = yy >= 50 ? 1900 + yy : 2000 + yy;
    return `${yyyy}-${text.slice(2, 4)}-${text.slice(4, 6)}T${text.slice(6, 8)}:${text.slice(8, 10)}:${text.slice(10, 12)}Z`;
  }
  if (tag === 0x18 && text.length >= 14) {
    return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}T${text.slice(8, 10)}:${text.slice(10, 12)}:${text.slice(12, 14)}Z`;
  }
  return text;
}

export interface ParsedCertSummary {
  validFormat: boolean;
  serialHex: string;
  notBeforeIso: string;
  notAfterIso: string;
  daysRemaining: number | null;
  expired: boolean;
  dnStrings: string[];
  error?: string;
}

export function parsePemCertificate(pemOrBase64: string): ParsedCertSummary {
  try {
    const b64 = pemOrBase64
      .replace(/-----BEGIN CERTIFICATE-----/g, '')
      .replace(/-----END CERTIFICATE-----/g, '')
      .replace(/\s+/g, '');
    if (!b64 || b64.length < 16) {
      return {validFormat: false, serialHex: '', notBeforeIso: '', notAfterIso: '', daysRemaining: null, expired: false, dnStrings: [], error: 'Provide a PEM or Base64 DER X.509 certificate.'};
    }
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (bytes[0] !== 0x30) {
      return {validFormat: false, serialHex: '', notBeforeIso: '', notAfterIso: '', daysRemaining: null, expired: false, dnStrings: [], error: 'Invalid X.509 ASN.1 SEQUENCE header.'};
    }

    const times: string[] = [];
    const dnStrings: string[] = [];
    let serialHex = '';
    const dec = new TextDecoder('utf-8', {fatal: false});

    // Scan ASN.1 TLV nodes linearly inside TBS sequence for UTCTime/GeneralizedTime, printable DN strings, and serial integer
    let i = 0;
    while (i < bytes.length - 2) {
      const tag = bytes[i];
      if (tag === 0x02 && !serialHex && i > 4 && i < 24) {
        const {len, next} = readAsn1Length(bytes, i + 1);
        if (len > 0 && next + len <= bytes.length) {
          serialHex = Array.from(bytes.slice(next, next + len), (x) => x.toString(16).padStart(2, '0')).join(':');
          i = next + len;
          continue;
        }
      }
      if (tag === 0x17 || tag === 0x18) {
        const {len, next} = readAsn1Length(bytes, i + 1);
        if (len >= 10 && len <= 24 && next + len <= bytes.length) {
          const str = dec.decode(bytes.slice(next, next + len));
          times.push(parseAsn1Time(tag, str));
          i = next + len;
          continue;
        }
      }
      if (tag === 0x13 || tag === 0x0c || tag === 0x16) {
        const {len, next} = readAsn1Length(bytes, i + 1);
        if (len >= 2 && len <= 128 && next + len <= bytes.length) {
          const txt = dec.decode(bytes.slice(next, next + len)).trim();
          if (/^[\x20-\x7E]+$/.test(txt) && !dnStrings.includes(txt)) dnStrings.push(txt);
          i = next + len;
          continue;
        }
      }
      i++;
    }

    const notBeforeIso = times[0] || '';
    const notAfterIso = times[1] || '';
    let daysRemaining: number | null = null;
    let expired = false;
    if (notAfterIso) {
      const ms = Date.parse(notAfterIso);
      if (Number.isFinite(ms)) {
        daysRemaining = Math.floor((ms - Date.now()) / 86400000);
        expired = ms < Date.now();
      }
    }

    return {
      validFormat: times.length >= 2 || dnStrings.length > 0,
      serialHex: serialHex || '—',
      notBeforeIso,
      notAfterIso,
      daysRemaining,
      expired,
      dnStrings: dnStrings.slice(0, 12),
    };
  } catch (err) {
    return {
      validFormat: false,
      serialHex: '',
      notBeforeIso: '',
      notAfterIso: '',
      daysRemaining: null,
      expired: false,
      dnStrings: [],
      error: err instanceof Error ? err.message : 'Unable to parse certificate',
    };
  }
}
