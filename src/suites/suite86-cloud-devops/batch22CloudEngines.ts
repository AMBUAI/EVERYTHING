import Decimal from 'decimal.js';
import {diffLines} from 'diff';

export function detectSecretLikeInput(text: string): boolean {
  return /(AKIA[0-9A-Z]{16}|-----BEGIN .*PRIVATE KEY-----|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|password\s*[:=]\s*\S+|secret\s*[:=]\s*\S+)/i.test(
    text
  );
}

export function isSensitiveVarName(name: string): boolean {
  return /(secret|password|passwd|token|api_?key|private_?key|credential|auth|cert)/i.test(name);
}

export function maskSecretValue(name: string, value: string): string {
  if (!value) return '—';
  if (!isSensitiveVarName(name)) return value;
  if (value.length <= 4) return '********';
  return `${'*'.repeat(8)}${value.slice(-2)}`;
}

export function auditCloudTags(
  requiredKeys: string[],
  resources: Array<{resourceId: string; tags: string}>
) {
  const req = requiredKeys.map((k) => k.trim().toLowerCase()).filter(Boolean);
  return resources.map((r) => {
    const presentKeys = new Set(
      r.tags
        .split(/[,;\n]+/)
        .map((pair) => pair.split(/[=:]/)[0].trim().toLowerCase())
        .filter(Boolean)
    );
    const missing = req.filter((k) => !presentKeys.has(k));
    return {
      resourceId: r.resourceId,
      compliant: missing.length === 0,
      missing,
      presentCount: presentKeys.size,
    };
  });
}

export function allocateCloudCosts(
  totalCost: number,
  shares: Array<{target: string; weight: number}>
) {
  const totalDec = new Decimal(Math.max(0, totalCost));
  const sumW = shares.reduce((acc, s) => acc.plus(Math.max(0, s.weight)), new Decimal(0));
  if (sumW.lte(0) || shares.length === 0) {
    return {totalAllocated: 0, rows: shares.map((s) => ({target: s.target, pct: 0, allocated: 0}))};
  }
  const rows = shares.map((s, idx) => {
    const w = new Decimal(Math.max(0, s.weight));
    const pct = w.div(sumW).mul(100).toDecimalPlaces(2).toNumber();
    const allocated =
      idx === shares.length - 1
        ? totalDec
            .minus(
              shares
                .slice(0, -1)
                .reduce(
                  (a, prev) => a.plus(totalDec.mul(Math.max(0, prev.weight)).div(sumW).toDecimalPlaces(2)),
                  new Decimal(0)
                )
            )
            .toDecimalPlaces(2)
            .toNumber()
        : totalDec.mul(w).div(sumW).toDecimalPlaces(2).toNumber();
    return {target: s.target, pct, allocated};
  });
  return {
    totalAllocated: rows.reduce((a, r) => new Decimal(a).plus(r.allocated).toNumber(), 0),
    rows,
  };
}

export function compareConfigTexts(leftText: string, rightText: string) {
  const parts = diffLines(leftText, rightText);
  let added = 0;
  let removed = 0;
  const lines: Array<{type: 'added' | 'removed' | 'same'; text: string}> = [];
  for (const p of parts) {
    const type: 'added' | 'removed' | 'same' = p.added ? 'added' : p.removed ? 'removed' : 'same';
    const rawLines = p.value.replace(/\n$/, '').split('\n');
    for (const l of rawLines) {
      if (type === 'added') added++;
      if (type === 'removed') removed++;
      lines.push({type, text: l});
    }
  }
  return {added, removed, lines};
}

export function inspectIacOutline(code: string, format: 'terraform' | 'yaml' | 'dockerfile' | 'json') {
  const lines = code.split(/\r?\n/);
  const items: Array<{line: number; kind: string; name: string}> = [];
  if (format === 'json') {
    try {
      const obj = JSON.parse(code) as Record<string, unknown>;
      Object.keys(obj).forEach((k, idx) => items.push({line: idx + 1, kind: 'top-key', name: k}));
    } catch {
      // ignore
    }
  } else if (format === 'terraform') {
    lines.forEach((l, idx) => {
      const m = l.match(/^\s*(resource|data|module|variable|output|provider|locals)\s+("[^"]+"\s*)?("[^"]+")?/);
      if (m) items.push({line: idx + 1, kind: m[1], name: [m[2], m[3]].filter(Boolean).join(' ').replace(/"/g, '') || '(block)'});
    });
  } else if (format === 'dockerfile') {
    lines.forEach((l, idx) => {
      const m = l.match(/^\s*(FROM|RUN|COPY|ADD|ENV|EXPOSE|WORKDIR|ENTRYPOINT|CMD)\b(.*)$/i);
      if (m) items.push({line: idx + 1, kind: m[1].toUpperCase(), name: m[2].trim().slice(0, 60)});
    });
  } else {
    lines.forEach((l, idx) => {
      const m = l.match(/^([A-Za-z0-9_.-]+):\s*(.*)$/);
      if (m) items.push({line: idx + 1, kind: 'key', name: `${m[1]} ${m[2] ? `(${m[2].slice(0, 32)})` : ''}`.trim()});
    });
  }
  return {lineCount: lines.length, items};
}

export function validateIacSyntax(code: string, format: 'terraform' | 'yaml' | 'dockerfile' | 'json') {
  const errors: string[] = [];
  const warnings: string[] = [];
  const trimmed = code.trim();
  if (!trimmed) return {valid: false, errors: ['Empty configuration input.'], warnings};

  if (format === 'json') {
    try {
      JSON.parse(trimmed);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Invalid JSON syntax');
    }
  } else if (format === 'terraform') {
    let depth = 0;
    const lines = code.split(/\r?\n/);
    lines.forEach((l, i) => {
      for (const ch of l) {
        if (ch === '{') depth++;
        if (ch === '}') {
          depth--;
          if (depth < 0) errors.push(`Line ${i + 1}: Unexpected closing brace '}'`);
        }
      }
      const quotes = (l.match(/(?<!\\)"/g) || []).length;
      if (quotes % 2 === 1 && !l.trim().startsWith('#')) errors.push(`Line ${i + 1}: Unclosed double quote`);
    });
    if (depth !== 0) errors.push(`Unbalanced braces: depth=${depth} at EOF`);
  } else if (format === 'dockerfile') {
    const lines = code.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    if (!lines.some((l) => /^FROM\s+/i.test(l))) {
      errors.push('Dockerfile must contain at least one FROM instruction.');
    }
    const allowed = new Set(['FROM', 'RUN', 'CMD', 'LABEL', 'EXPOSE', 'ENV', 'ADD', 'COPY', 'ENTRYPOINT', 'VOLUME', 'USER', 'WORKDIR', 'ARG', 'ONBUILD', 'STOPSIGNAL', 'HEALTHCHECK', 'SHELL']);
    lines.forEach((l, idx) => {
      const cmd = l.split(/\s+/)[0].toUpperCase();
      if (!allowed.has(cmd) && !l.endsWith('\\')) {
        warnings.push(`Line ${idx + 1}: "${cmd}" is not a standard Dockerfile instruction (ensure multi-line '\\' continuation if part of previous command).`);
      }
    });
  } else {
    // YAML basic structural validation
    code.split(/\r?\n/).forEach((l, idx) => {
      if (!l.trim() || l.trim().startsWith('#') || l.trim() === '---' || l.trim() === '...') return;
      if (/^\t+/.test(l)) errors.push(`Line ${idx + 1}: YAML prohibits leading tab indentation; use spaces.`);
      const stripped = l.trim();
      if (!stripped.startsWith('-') && !stripped.includes(':') && !/^[A-Za-z0-9_.\s"'-]+$/.test(stripped)) {
        warnings.push(`Line ${idx + 1}: Unusual scalar without key:value colon.`);
      }
    });
  }
  return {valid: errors.length === 0, errors, warnings};
}

export function validateAndBumpSemver(version: string, bump: 'major' | 'minor' | 'patch') {
  const m = version.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:-[A-Za-z0-9.-]+)?$/);
  if (!m) return {valid: false, nextVersion: '', normalized: ''};
  let maj = Number(m[1]);
  let min = Number(m[2]);
  let pat = Number(m[3]);
  const normalized = `${maj}.${min}.${pat}`;
  if (bump === 'major') {
    maj += 1;
    min = 0;
    pat = 0;
  } else if (bump === 'minor') {
    min += 1;
    pat = 0;
  } else {
    pat += 1;
  }
  return {valid: true, normalized, nextVersion: `${maj}.${min}.${pat}`};
}

export interface CiTestSummary {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  errored: number;
  passRatePct: number;
}

export function parseCiTestResults(raw: string): CiTestSummary {
  const t = raw.trim();
  if (!t) return {total: 0, passed: 0, failed: 0, skipped: 0, errored: 0, passRatePct: 0};

  // JUnit XML parser
  if (t.startsWith('<')) {
    const suiteMatch = t.match(/<testsuite[^>]*>/i);
    if (suiteMatch) {
      const attr = (name: string) => {
        const m = suiteMatch[0].match(new RegExp(`${name}=["'](\\d+)["']`, 'i'));
        return m ? Number(m[1]) : 0;
      };
      const total = attr('tests');
      const failed = attr('failures');
      const errored = attr('errors');
      const skipped = attr('skipped');
      const passed = Math.max(0, total - failed - errored - skipped);
      const passRatePct = total > 0 ? new Decimal(passed).div(total).mul(100).toDecimalPlaces(2).toNumber() : 0;
      return {total, passed, failed, skipped, errored, passRatePct};
    }
  }

  // JSON support
  if (t.startsWith('{') || t.startsWith('[')) {
    try {
      const data = JSON.parse(t) as Record<string, unknown> | Array<{status?: string}>;
      if (Array.isArray(data)) {
        const total = data.length;
        const passed = data.filter((d) => String(d.status).toLowerCase() === 'passed' || String(d.status).toLowerCase() === 'pass').length;
        const failed = data.filter((d) => String(d.status).toLowerCase() === 'failed' || String(d.status).toLowerCase() === 'fail').length;
        const skipped = data.filter((d) => String(d.status).toLowerCase() === 'skipped' || String(d.status).toLowerCase() === 'skip').length;
        const errored = Math.max(0, total - passed - failed - skipped);
        const passRatePct = total > 0 ? new Decimal(passed).div(total).mul(100).toDecimalPlaces(2).toNumber() : 0;
        return {total, passed, failed, skipped, errored, passRatePct};
      }
      const passed = Number(data.passed || 0);
      const failed = Number(data.failed || data.failures || 0);
      const skipped = Number(data.skipped || 0);
      const errored = Number(data.errored || data.errors || 0);
      const total = Number(data.total || passed + failed + skipped + errored);
      const passRatePct = total > 0 ? new Decimal(passed).div(total).mul(100).toDecimalPlaces(2).toNumber() : 0;
      return {total, passed, failed, skipped, errored, passRatePct};
    } catch {
      // fall through
    }
  }

  // Line list fallback: name,passed/failed/skipped/error
  let passed = 0;
  let failed = 0;
  let skipped = 0;
  let errored = 0;
  for (const l of t.split(/\r?\n/)) {
    const low = l.toLowerCase();
    if (!low.trim()) continue;
    if (low.includes('fail')) failed++;
    else if (low.includes('skip')) skipped++;
    else if (low.includes('err')) errored++;
    else if (low.includes('pass') || low.includes('ok')) passed++;
  }
  const total = passed + failed + skipped + errored;
  const passRatePct = total > 0 ? new Decimal(passed).div(total).mul(100).toDecimalPlaces(2).toNumber() : 0;
  return {total, passed, failed, skipped, errored, passRatePct};
}

export function calcUptimeMetrics(periodDays: number, downtimeMinutes: number, slaTargetPct: number) {
  const totalMin = new Decimal(Math.max(1, periodDays)).mul(24).mul(60);
  const down = new Decimal(Math.max(0, Math.min(totalMin.toNumber(), downtimeMinutes)));
  const up = totalMin.minus(down);
  const availabilityPct = up.div(totalMin).mul(100).toDecimalPlaces(4).toNumber();
  const slaBreached = availabilityPct < slaTargetPct;
  const maxAllowedDown = totalMin.mul(1 - slaTargetPct / 100).toDecimalPlaces(2).toNumber();
  return {totalMinutes: totalMin.toNumber(), uptimeMinutes: up.toNumber(), downtimeMinutes: down.toNumber(), availabilityPct, slaBreached, maxAllowedDown};
}

export function summariseResourceMetrics(values: number[], threshold: number) {
  const valid = values.filter((v) => Number.isFinite(v));
  if (!valid.length) return {count: 0, min: 0, max: 0, avg: 0, p95: 0, breaches: 0};
  const sorted = [...valid].sort((a, b) => a - b);
  const sum = valid.reduce((a, b) => a + b, 0);
  const p95Idx = Math.min(sorted.length - 1, Math.floor(0.95 * (sorted.length - 1)));
  return {
    count: valid.length,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    avg: new Decimal(sum).div(valid.length).toDecimalPlaces(2).toNumber(),
    p95: sorted[p95Idx],
    breaches: valid.filter((v) => v > threshold).length,
  };
}
