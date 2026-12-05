import {dbPut} from '../storage/db';
import type {ToolDefinition} from '../types/tool';

export interface ToolComponentProps {
  tool: ToolDefinition;
  onBack: () => void;
  onSelectSuite?: (suiteId: string) => void;
  onOpenTool?: (toolId: string) => void;
}

export interface TrackedObjectUrlEntry {
  url: string;
  size?: number;
  mime?: string;
  createdAt: number;
}

const trackedObjectUrls = new Map<string, TrackedObjectUrlEntry>();
let objectUrlTrackerInstalled = false;

export function ensureObjectUrlTracker(): void {
  if (objectUrlTrackerInstalled || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;
  objectUrlTrackerInstalled = true;
  const origCreate = URL.createObjectURL.bind(URL);
  const origRevoke = URL.revokeObjectURL.bind(URL);

  URL.createObjectURL = (obj: Blob | MediaSource): string => {
    const url = origCreate(obj);
    const isBlob = typeof Blob !== 'undefined' && obj instanceof Blob;
    trackedObjectUrls.set(url, {
      url,
      size: isBlob ? obj.size : undefined,
      mime: isBlob ? obj.type || 'application/octet-stream' : undefined,
      createdAt: Date.now(),
    });
    return url;
  };

  URL.revokeObjectURL = (url: string): void => {
    trackedObjectUrls.delete(url);
    origRevoke(url);
  };
}

if (typeof window !== 'undefined') {
  ensureObjectUrlTracker();
}

export function getTrackedObjectUrls(): TrackedObjectUrlEntry[] {
  return Array.from(trackedObjectUrls.values()).sort((a, b) => b.createdAt - a.createdAt);
}

export function releaseTrackedObjectUrls(urls: string[]): number {
  let released = 0;
  for (const url of urls) {
    if (trackedObjectUrls.has(url)) {
      try {
        URL.revokeObjectURL(url);
        released++;
      } catch {
        trackedObjectUrls.delete(url);
      }
    }
  }
  return released;
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 10000
): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Connect to the internet and try again.');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(input, {...init, signal: controller.signal});
    if (res.status === 429) {
      const retryAfter = res.headers.get('Retry-After');
      throw new Error(
        `Rate limited by provider (HTTP 429)${retryAfter ? ` — retry after ${retryAfter}s` : ' — please wait before trying again.'}`
      );
    }
    return res;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function formatNumber(n: number, precision = 8, sciThreshold = 1e9): string {
  if (!Number.isFinite(n)) return 'Invalid';
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= sciThreshold || (abs > 0 && abs < 1e-6)) {
    return n.toExponential(Math.min(precision, 10)).replace(/\.?0+e/, 'e');
  }
  const fixed = Number(n.toPrecision(Math.min(14, Math.max(1, precision + 2))));
  return fixed.toString();
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let val = bytes / 1024;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(val >= 100 ? 0 : val >= 10 ? 1 : 2)} ${units[idx]}`;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

async function logDownloadedBlob(blob: Blob, filename: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const maxRetainBytes = 2 * 1024 * 1024;
  let base64Data = '';
  if (blob.size <= maxRetainBytes) {
    const buf = await blob.arrayBuffer();
    base64Data = uint8ToBase64(new Uint8Array(buf));
  }
  const rand = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(rand);
  }
  await dbPut('files', {
    id: `dl_${Date.now()}_${rand[0].toString(36)}`,
    kind: 'b4_download_item',
    name: filename,
    mime: blob.type || 'application/octet-stream',
    size: blob.size,
    savedAt: new Date().toISOString(),
    base64Data,
  });
}

export function downloadBlob(blob: Blob, filename: string, opts?: {skipLog?: boolean}): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  if (!opts?.skipLog) {
    void logDownloadedBlob(blob, filename).catch(() => {});
  }
}

export function downloadText(content: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([content], {type: mime}), filename);
}

export function safeEvalMath(expr: string, xVal?: number, degMode = false): number {
  const cleaned = expr.trim();
  if (!cleaned) throw new Error('Empty expression');
  const tokens: string[] = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = ch;
      i++;
      while (i < cleaned.length && /[0-9.eE]/.test(cleaned[i])) {
        if ((cleaned[i] === 'e' || cleaned[i] === 'E') && (cleaned[i + 1] === '+' || cleaned[i + 1] === '-')) {
          num += cleaned[i] + cleaned[i + 1];
          i += 2;
        } else {
          num += cleaned[i++];
        }
      }
      tokens.push(num);
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = ch;
      i++;
      while (i < cleaned.length && /[a-zA-Z0-9_]/.test(cleaned[i])) {
        id += cleaned[i++];
      }
      tokens.push(id.toLowerCase());
      continue;
    }
    if ('+-*/^%(),!'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    if (ch === '×') {
      tokens.push('*');
      i++;
      continue;
    }
    if (ch === '÷') {
      tokens.push('/');
      i++;
      continue;
    }
    if (ch === '−') {
      tokens.push('-');
      i++;
      continue;
    }
    if (ch === 'π') {
      tokens.push('pi');
      i++;
      continue;
    }
    throw new Error(`Unsupported character: "${ch}"`);
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  const toRad = (v: number) => (degMode ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (degMode ? (v * 180) / Math.PI : v);

  function parseExpr(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = next();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        left /= right;
      } else {
        left %= right;
      }
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      next();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '-') {
      next();
      return -parseUnary();
    }
    if (peek() === '+') {
      next();
      return parseUnary();
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek() === '!') {
      next();
      if (val < 0 || !Number.isInteger(val) || val > 170) {
        throw new Error('Factorial requires integer 0..170');
      }
      let f = 1;
      for (let k = 2; k <= val; k++) f *= k;
      val = f;
    }
    return val;
  }

  function parsePrimary(): number {
    const t = peek();
    if (!t) throw new Error('Unexpected end of expression');
    if (t === '(') {
      next();
      const val = parseExpr();
      if (next() !== ')') throw new Error('Missing closing parenthesis');
      return val;
    }
    if (/^[0-9.]/.test(t)) {
      next();
      const n = Number(t);
      if (Number.isNaN(n)) throw new Error(`Invalid number: ${t}`);
      return n;
    }
    if (/^[a-z_][a-z0-9_]*$/.test(t)) {
      next();
      if (t === 'pi') return Math.PI;
      if (t === 'e') return Math.E;
      if (t === 'x') {
        if (xVal === undefined) throw new Error('Variable x is not defined here');
        return xVal;
      }
      if (peek() === '(') {
        next();
        const args: number[] = [];
        if (peek() !== ')') {
          args.push(parseExpr());
          while (peek() === ',') {
            next();
            args.push(parseExpr());
          }
        }
        if (next() !== ')') throw new Error(`Missing ')' after ${t}(...)`);
        const a = args[0];
        switch (t) {
          case 'sin': return Math.sin(toRad(a));
          case 'cos': return Math.cos(toRad(a));
          case 'tan': return Math.tan(toRad(a));
          case 'asin': return fromRad(Math.asin(a));
          case 'acos': return fromRad(Math.acos(a));
          case 'atan': return fromRad(Math.atan(a));
          case 'sinh': return Math.sinh(a);
          case 'cosh': return Math.cosh(a);
          case 'tanh': return Math.tanh(a);
          case 'sqrt':
            if (a < 0) throw new Error('Square root of negative number');
            return Math.sqrt(a);
          case 'cbrt': return Math.cbrt(a);
          case 'abs': return Math.abs(a);
          case 'ln':
            if (a <= 0) throw new Error('ln domain requires x > 0');
            return Math.log(a);
          case 'log':
          case 'log10':
            if (a <= 0) throw new Error('log10 domain requires x > 0');
            return Math.log10(a);
          case 'log2':
            if (a <= 0) throw new Error('log2 domain requires x > 0');
            return Math.log2(a);
          case 'exp': return Math.exp(a);
          case 'floor': return Math.floor(a);
          case 'ceil': return Math.ceil(a);
          case 'round': return Math.round(a);
          case 'pow': return Math.pow(a, args[1] ?? 1);
          case 'min': return Math.min(...args);
          case 'max': return Math.max(...args);
          default: throw new Error(`Unknown function: ${t}`);
        }
      }
      throw new Error(`Unknown identifier: ${t}`);
    }
    throw new Error(`Unexpected token: ${t}`);
  }

  const res = parseExpr();
  if (pos < tokens.length) throw new Error(`Unexpected token: ${tokens[pos]}`);
  return res;
}

export function parseNumberList(input: string): number[] {
  return input
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isFinite(n));
}
