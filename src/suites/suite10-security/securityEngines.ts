import JSZip from 'jszip';
import {PDFDocument} from 'pdf-lib';
import {parseExifMetadata} from '../suite05-image/imageEngines';

// ============================================================================
// Suite 10 Pure Engines — CSPRNG, AEAD Encryption, Redaction, Privacy & Audits
// ============================================================================

export function randomUint32Unbiased(maxExclusive: number): number {
  if (maxExclusive <= 0 || !Number.isInteger(maxExclusive)) {
    throw new Error('maxExclusive must be a positive integer.');
  }
  const range = 0x100000000;
  const limit = range - (range % maxExclusive);
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % maxExclusive;
  }
}

export const PASSPHRASE_WORDS = [
  'acorn', 'alder', 'amber', 'anchor', 'anise', 'apex', 'apricot', 'arch', 'ardent', 'argon',
  'aroma', 'arrow', 'ashen', 'aspen', 'aster', 'atlas', 'attic', 'audio', 'aurora', 'autumn',
  'avocado', 'axiom', 'azure', 'badger', 'balsa', 'bamboo', 'banjo', 'banyan', 'barley', 'barrel',
  'basalt', 'basin', 'basket', 'bayou', 'beacon', 'beech', 'beetle', 'bellow', 'beryl', 'birch',
  'bison', 'blazer', 'blossom', 'bobcat', 'bonfire', 'bonsai', 'boulder', 'bramble', 'breeze', 'briar',
  'bridge', 'bronze', 'brook', 'buckle', 'budget', 'buffalo', 'cactus', 'cairn', 'calico', 'camber',
  'camel', 'canary', 'candle', 'canyon', 'canvas', 'caper', 'caramel', 'carbon', 'cardinal', 'cascade',
  'cashew', 'castle', 'cedar', 'celery', 'celeste', 'chalice', 'chalk', 'channel', 'chapel', 'charter',
  'cherry', 'chisel', 'cider', 'cinder', 'cipher', 'citron', 'clarity', 'clover', 'cobalt', 'cobble',
  'coconut', 'comet', 'compass', 'condor', 'conifer', 'copper', 'coral', 'cornet', 'cosmos', 'cotton',
  'cougar', 'coyote', 'cradle', 'crater', 'creek', 'crest', 'crimson', 'crocus', 'crystal', 'curlew',
  'current', 'cypress', 'dahlia', 'daisy', 'dapple', 'daybreak', 'delta', 'denim', 'desert', 'dewdrop',
  'diadem', 'diamond', 'dipper', 'dolphin', 'domino', 'dragon', 'drift', 'drizzle', 'dune', 'dynamo',
  'eagle', 'ebony', 'echo', 'eclipse', 'eddy', 'egret', 'elder', 'ember', 'emerald', 'enamel',
  'encore', 'engine', 'enigma', 'equinox', 'ermine', 'estuary', 'falcon', 'fathom', 'feather', 'fennel',
  'ferret', 'fiddle', 'figment', 'finch', 'fjord', 'flannel', 'flicker', 'flint', 'flora', 'flute',
  'forest', 'fossil', 'fountain', 'foxglove', 'fresco', 'frost', 'fusion', 'galaxy', 'galleon', 'garnet',
  'gazelle', 'gecko', 'geyser', 'ginger', 'glacier', 'glade', 'glimmer', 'gopher', 'granite', 'gravel',
  'griffin', 'grotto', 'gull', 'harbor', 'harvest', 'haven', 'hazel', 'heather', 'helium', 'hemlock',
  'heron', 'hickory', 'horizon', 'hornet', 'hummus', 'hurdle', 'hybrid', 'ibex', 'icicle', 'indigo',
  'ingot', 'inlet', 'iris', 'ironwood', 'island', 'ivory', 'jackal', 'jade', 'jaguar', 'jasper',
  'juniper', 'kestrel', 'kettle', 'keynote', 'kindle', 'kinetic', 'kinglet', 'koala', 'lagoon', 'lantern',
  'larch', 'larkspur', 'laser', 'lattice', 'laurel', 'lava', 'lemon', 'leopard', 'lichen', 'lilac',
  'linden', 'linnet', 'lizard', 'llama', 'lobster', 'locket', 'locust', 'loft', 'lotus', 'lunar',
  'lupine', 'lynx', 'magma', 'magnet', 'magpie', 'mahogany', 'malachite', 'mallard', 'mango', 'mantis',
];

export interface PasswordStrengthReport {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  length: number;
  poolSize: number;
  approxEntropyBits: number;
  hasLower: boolean;
  hasUpper: boolean;
  hasDigits: boolean;
  hasSymbols: boolean;
  warnings: string[];
  disclaimer: string;
}

const COMMON_WEAK_TOKENS = ['password', '123456', 'qwerty', 'admin', 'letmein', 'welcome', 'iloveyou', 'abc123', 'passw0rd', 'monkey', 'dragon'];

export function estimatePasswordStrength(password: string): PasswordStrengthReport {
  const warnings: string[] = [];
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigits = /[0-9]/.test(password);
  const hasSymbols = /[^A-Za-z0-9]/.test(password);
  const poolSize =
    (hasLower ? 26 : 0) +
    (hasUpper ? 26 : 0) +
    (hasDigits ? 10 : 0) +
    (hasSymbols ? 32 : 0);

  const lower = password.toLowerCase();
  if (password.length > 0 && password.length < 8) warnings.push('Shorter than 8 characters.');
  if (/(.)\1{2,}/.test(password)) warnings.push('Contains 3 or more repeated identical characters.');
  if (/(0123|1234|2345|3456|4567|5678|6789|9876|abcd|bcde|cdef|qwer|asdf|zxcv)/i.test(password)) {
    warnings.push('Contains sequential or keyboard-walk pattern.');
  }
  if (COMMON_WEAK_TOKENS.some((tok) => lower.includes(tok))) {
    warnings.push('Matches or contains a widely used weak password word.');
  }

  let effectiveLen = password.length;
  if (warnings.length > 0) effectiveLen = Math.max(1, effectiveLen - warnings.length * 3);
  const approxEntropyBits = password.length === 0 ? 0 : Number((effectiveLen * Math.log2(Math.max(1, poolSize))).toFixed(1));

  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (approxEntropyBits >= 85 && warnings.length === 0) score = 4;
  else if (approxEntropyBits >= 60) score = 3;
  else if (approxEntropyBits >= 40) score = 2;
  else if (password.length > 0) score = 1;

  const labels: PasswordStrengthReport['label'][] = ['Very Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'];
  return {
    score,
    label: labels[score],
    length: password.length,
    poolSize,
    approxEntropyBits,
    hasLower,
    hasUpper,
    hasDigits,
    hasSymbols,
    warnings,
    disclaimer: 'Approximate local heuristic estimate only — does not check external breach databases or guarantee resistance against targeted guessing.',
  };
}

export function generateSecurePassword(opts: {
  length: number;
  upper?: boolean;
  lower?: boolean;
  digits?: boolean;
  symbols?: boolean;
  excludeChars?: string;
}): string {
  const len = Math.min(128, Math.max(4, Math.round(opts.length)));
  let pool = '';
  if (opts.upper !== false) pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (opts.lower !== false) pool += 'abcdefghijklmnopqrstuvwxyz';
  if (opts.digits !== false) pool += '0123456789';
  if (opts.symbols !== false) pool += '!@#$%^&*()-_=+[]{}|;:,.?';
  if (opts.excludeChars) {
    const banned = new Set(opts.excludeChars.split(''));
    pool = pool.split('').filter((c) => !banned.has(c)).join('');
  }
  if (!pool) pool = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += pool[randomUint32Unbiased(pool.length)];
  }
  return out;
}

export function generatePassphrase(opts: {
  wordCount: number;
  separator: string;
  capitalize: boolean;
  addNumber: boolean;
}): {phrase: string; entropyBits: number} {
  const count = Math.min(16, Math.max(2, Math.round(opts.wordCount)));
  const words: string[] = [];
  for (let i = 0; i < count; i++) {
    let w = PASSPHRASE_WORDS[randomUint32Unbiased(PASSPHRASE_WORDS.length)];
    if (opts.capitalize) w = w[0].toUpperCase() + w.slice(1);
    words.push(w);
  }
  if (opts.addNumber) {
    words.push(String(randomUint32Unbiased(900) + 100));
  }
  const entropyBits = Number((count * Math.log2(PASSPHRASE_WORDS.length) + (opts.addNumber ? Math.log2(900) : 0)).toFixed(1));
  return {phrase: words.join(opts.separator), entropyBits};
}

export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generateRandomToken(opts: {byteLength: number; format: 'hex' | 'base64url' | 'base64' | 'alphanumeric'}): string {
  const len = Math.min(256, Math.max(4, Math.round(opts.byteLength)));
  if (opts.format === 'alphanumeric') {
    const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let s = '';
    for (let i = 0; i < len; i++) s += alpha[randomUint32Unbiased(alpha.length)];
    return s;
  }
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  if (opts.format === 'hex') return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  if (opts.format === 'base64url') return toBase64Url(bytes);
  return toBase64(bytes);
}

export function generateEncryptionKey(bits: 128 | 192 | 256): {
  bits: number;
  hex: string;
  base64: string;
  base64url: string;
  byteArray: string;
} {
  const bytes = crypto.getRandomValues(new Uint8Array(bits / 8));
  return {
    bits,
    hex: Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''),
    base64: toBase64(bytes),
    base64url: toBase64Url(bytes),
    byteArray: `[${Array.from(bytes).join(', ')}]`,
  };
}

// ============================================================================
// PBKDF2-SHA256 + AES-256-GCM Text & File Envelopes
// ============================================================================

const KDF_ITERATIONS = 150000;

async function deriveAes256GcmKey(passphrase: string, salt: Uint8Array, iterations: number, usage: KeyUsage[]): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256'},
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    usage
  );
}

export async function encryptTextEnvelope(plaintext: string, passphrase: string): Promise<string> {
  if (!passphrase) throw new Error('Passphrase is required.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAes256GcmKey(passphrase, salt, KDF_ITERATIONS, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, new TextEncoder().encode(plaintext)));
  return JSON.stringify({
    v: 2,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: KDF_ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ct: toBase64(ct),
  });
}

export async function decryptTextEnvelope(payload: string, passphrase: string): Promise<string> {
  if (!passphrase) throw new Error('Passphrase is required.');
  const trimmed = payload.trim();
  let parsed: {v?: number; iterations?: number; salt?: string; iv?: string; ct?: string};
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    // Support legacy base64-packed format from storage/db.ts if pasted
    const raw = fromBase64(trimmed);
    if (raw.length < 29) throw new Error('Malformed encrypted payload.');
    const salt = raw.slice(0, 16);
    const iv = raw.slice(16, 28);
    const ct = raw.slice(28);
    const key = await deriveAes256GcmKey(passphrase, salt, 150000, ['decrypt']);
    const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: iv as BufferSource}, key, ct as BufferSource);
    return new TextDecoder().decode(pt);
  }
  if (!parsed || !parsed.salt || !parsed.iv || !parsed.ct) {
    throw new Error('Missing salt, IV, or ciphertext fields.');
  }
  const salt = fromBase64(parsed.salt);
  const iv = fromBase64(parsed.iv);
  const ct = fromBase64(parsed.ct);
  const iter = Number(parsed.iterations) || KDF_ITERATIONS;
  const key = await deriveAes256GcmKey(passphrase, salt, iter, ['decrypt']);
  const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: iv as BufferSource}, key, ct as BufferSource);
  return new TextDecoder().decode(pt);
}

/**
 * Binary envelope .eenc2:
 * [0..3]  'ENC2'
 * [4]     version = 2
 * [5..8]  uint32 BE iterations (150000)
 * [9..24] salt (16B)
 * [25..36] iv (12B)
 * [37..38] uint16 BE metadata JSON byte length
 * [39..39+metaLen-1] UTF-8 JSON {name, mime}
 * [39+metaLen..] AES-256-GCM ciphertext + 16B tag
 */
export async function encryptFileEnvelopeV2(
  fileBytes: Uint8Array,
  passphrase: string,
  meta: {name: string; mime?: string}
): Promise<Uint8Array> {
  if (!passphrase) throw new Error('Passphrase is required.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAes256GcmKey(passphrase, salt, KDF_ITERATIONS, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, fileBytes as BufferSource));
  const metaBytes = new TextEncoder().encode(JSON.stringify({name: meta.name, mime: meta.mime || 'application/octet-stream'}));
  const headerLen = 4 + 1 + 4 + 16 + 12 + 2 + metaBytes.length;
  const out = new Uint8Array(headerLen + cipher.length);
  out.set([0x45, 0x4e, 0x43, 0x32], 0); // ENC2
  out[4] = 2;
  const dv = new DataView(out.buffer);
  dv.setUint32(5, KDF_ITERATIONS, false);
  out.set(salt, 9);
  out.set(iv, 25);
  dv.setUint16(37, metaBytes.length, false);
  out.set(metaBytes, 39);
  out.set(cipher, headerLen);
  return out;
}

export async function decryptFileEnvelope(
  envelopeBytes: Uint8Array,
  passphrase: string
): Promise<{bytes: Uint8Array; originalName: string; mime: string}> {
  if (!passphrase) throw new Error('Passphrase is required.');
  if (envelopeBytes.length < 32) throw new Error('File is too small to be a valid encrypted archive.');
  const magic = String.fromCharCode(...envelopeBytes.slice(0, 4));
  if (magic === 'ENC2') {
    if (envelopeBytes.length < 41) throw new Error('Corrupted ENC2 header.');
    const dv = new DataView(envelopeBytes.buffer, envelopeBytes.byteOffset, envelopeBytes.byteLength);
    const iter = dv.getUint32(5, false);
    const salt = envelopeBytes.slice(9, 25);
    const iv = envelopeBytes.slice(25, 37);
    const metaLen = dv.getUint16(37, false);
    if (39 + metaLen >= envelopeBytes.length) throw new Error('Corrupted ENC2 metadata length.');
    const metaRaw = new TextDecoder().decode(envelopeBytes.slice(39, 39 + metaLen));
    const meta = JSON.parse(metaRaw) as {name?: string; mime?: string};
    const ct = envelopeBytes.slice(39 + metaLen);
    const key = await deriveAes256GcmKey(passphrase, salt, iter, ['decrypt']);
    const pt = new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: iv as BufferSource}, key, ct as BufferSource));
    return {bytes: pt, originalName: meta.name || 'decrypted.bin', mime: meta.mime || 'application/octet-stream'};
  }
  if (magic === 'EENC') {
    const salt = envelopeBytes.slice(4, 20);
    const iv = envelopeBytes.slice(20, 32);
    const ct = envelopeBytes.slice(32);
    const key = await deriveAes256GcmKey(passphrase, salt, 120000, ['decrypt']);
    const pt = new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: iv as BufferSource}, key, ct as BufferSource));
    return {bytes: pt, originalName: 'decrypted.bin', mime: 'application/octet-stream'};
  }
  throw new Error('Unrecognized file encryption header (expected ENC2 or EENC).');
}

// ============================================================================
// Privacy Redactor, Metadata Checker, URL Safety & Tracking Cleaner
// ============================================================================

export function luhnCheck(numStr: string): boolean {
  const digits = numStr.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

export function redactSensitiveText(
  input: string,
  opts: {
    emails: boolean;
    phones: boolean;
    cards: boolean;
    ips: boolean;
    customPattern?: string;
    maskStyle: 'label' | 'asterisks';
  }
): {redacted: string; counts: Record<string, number>} {
  let text = input;
  const counts: Record<string, number> = {emails: 0, phones: 0, cards: 0, ips: 0, custom: 0};
  const mask = (label: string, orig: string) => (opts.maskStyle === 'label' ? `[REDACTED_${label}]` : '*'.repeat(Math.min(12, Math.max(4, orig.length))));

  if (opts.emails) {
    text = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, (m) => {
      counts.emails++;
      return mask('EMAIL', m);
    });
  }
  if (opts.cards) {
    text = text.replace(/\b(?:\d[ -]?){13,19}\b/g, (m) => {
      if (luhnCheck(m)) {
        counts.cards++;
        return mask('CARD', m);
      }
      return m;
    });
  }
  if (opts.ips) {
    text = text.replace(/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g, (m) => {
      counts.ips++;
      return mask('IP', m);
    });
    text = text.replace(/\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{0,4}\b/gi, (m) => {
      counts.ips++;
      return mask('IPV6', m);
    });
  }
  if (opts.phones) {
    text = text.replace(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}\b/g, (m) => {
      counts.phones++;
      return mask('PHONE', m);
    });
  }
  if (opts.customPattern?.trim()) {
    try {
      const escaped = opts.customPattern.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(escaped, 'gi');
      text = text.replace(re, (m) => {
        counts.custom++;
        return mask('CUSTOM', m);
      });
    } catch { /* ignore */ }
  }
  return {redacted: text, counts};
}

export interface PrivacyMetadataReport {
  format: string;
  entries: Array<{key: string; value: string; risk: 'high' | 'medium' | 'info'}>;
  warnings: string[];
  supported: boolean;
}

export async function inspectFilePrivacyMetadata(bytes: Uint8Array, filename: string): Promise<PrivacyMetadataReport> {
  const entries: PrivacyMetadataReport['entries'] = [];
  const warnings: string[] = [];
  const lower = filename.toLowerCase();

  // JPEG EXIF
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    const exif = parseExifMetadata(bytes);
    if (exif.make) entries.push({key: 'Camera Make', value: exif.make, risk: 'medium'});
    if (exif.model) entries.push({key: 'Camera Model', value: exif.model, risk: 'medium'});
    if (exif.dateTime) entries.push({key: 'Capture Timestamp', value: exif.dateTime, risk: 'medium'});
    if (exif.software) entries.push({key: 'Software', value: exif.software, risk: 'info'});
    if (exif.gpsLat !== undefined && exif.gpsLon !== undefined) {
      entries.push({key: 'Embedded GPS Coordinates', value: `${exif.gpsLat.toFixed(6)}, ${exif.gpsLon.toFixed(6)}`, risk: 'high'});
      warnings.push('Exact GPS location found in JPEG EXIF! Strip metadata before sharing publicly.');
    }
    if (!exif.hasExif) entries.push({key: 'EXIF Segment', value: 'None detected', risk: 'info'});
    return {format: 'JPEG Image', entries, warnings, supported: true};
  }

  // PNG tEXt / iTXt chunks
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let off = 8;
    while (off + 8 < bytes.length) {
      const len = dv.getUint32(off, false);
      const type = String.fromCharCode(...bytes.slice(off + 4, off + 8));
      if (type === 'tEXt' && off + 8 + len <= bytes.length) {
        const chunkText = new TextDecoder('latin1').decode(bytes.slice(off + 8, off + 8 + len));
        const nul = chunkText.indexOf('\0');
        const k = nul >= 0 ? chunkText.slice(0, nul) : 'tEXt';
        const v = nul >= 0 ? chunkText.slice(nul + 1) : chunkText;
        entries.push({key: `PNG tEXt (${k})`, value: v.slice(0, 160), risk: /author|software|comment|gps|location/i.test(k) ? 'medium' : 'info'});
      }
      if (type === 'eXIf') {
        entries.push({key: 'PNG eXIf Chunk', value: `${len} bytes present`, risk: 'high'});
        warnings.push('Embedded EXIF chunk detected inside PNG.');
      }
      if (type === 'IEND') break;
      off += 12 + len;
    }
    if (entries.length === 0) entries.push({key: 'PNG Text/EXIF Chunks', value: 'None detected', risk: 'info'});
    return {format: 'PNG Image', entries, warnings, supported: true};
  }

  // PDF Info Dictionary
  if (bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    try {
      const pdf = await PDFDocument.load(bytes, {ignoreEncryption: true});
      const pairs: Array<[string, string | undefined]> = [
        ['Title', pdf.getTitle()],
        ['Author', pdf.getAuthor()],
        ['Subject', pdf.getSubject()],
        ['Creator', pdf.getCreator()],
        ['Producer', pdf.getProducer()],
        ['Keywords', pdf.getKeywords()],
      ];
      for (const [k, v] of pairs) {
        if (v) entries.push({key: `PDF ${k}`, value: v, risk: k === 'Author' || k === 'Creator' ? 'medium' : 'info'});
      }
      if (entries.some((e) => e.risk !== 'info')) {
        warnings.push('PDF contains Author/Creator metadata that may identify your name or workstation software.');
      }
      if (entries.length === 0) entries.push({key: 'PDF Metadata', value: 'No populated standard fields', risk: 'info'});
      return {format: 'PDF Document', entries, warnings, supported: true};
    } catch {
      return {format: 'PDF Document', entries: [{key: 'PDF Parse', value: 'Encrypted or unreadable PDF header', risk: 'info'}], warnings, supported: true};
    }
  }

  // DOCX core.xml
  if (lower.endsWith('.docx') && bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
    try {
      const zip = await JSZip.loadAsync(bytes);
      const coreFile = zip.file('docProps/core.xml');
      if (coreFile) {
        const xml = await coreFile.async('text');
        const extractTag = (tag: string) => xml.match(new RegExp(`<(?:dc|cp|dcterms):${tag}[^>]*>([^<]+)</`, 'i'))?.[1];
        const fields: Array<[string, string | undefined]> = [
          ['Creator', extractTag('creator')],
          ['Last Modified By', extractTag('lastModifiedBy')],
          ['Title', extractTag('title')],
          ['Created', extractTag('created')],
          ['Modified', extractTag('modified')],
        ];
        for (const [k, v] of fields) {
          if (v) entries.push({key: `DOCX ${k}`, value: v, risk: k.includes('Creator') || k.includes('Modified By') ? 'medium' : 'info'});
        }
        if (entries.some((e) => e.risk === 'medium')) {
          warnings.push('DOCX core.xml contains author/editor identity metadata.');
        }
      }
      if (entries.length === 0) entries.push({key: 'DOCX Properties', value: 'No core.xml personal properties found', risk: 'info'});
      return {format: 'DOCX Document', entries, warnings, supported: true};
    } catch {
      return {format: 'DOCX Document', entries: [], warnings: ['Failed to inspect OOXML archive.'], supported: false};
    }
  }

  return {
    format: 'Unsupported format for deep metadata parsing',
    entries: [{key: 'Filename', value: filename, risk: 'info'}],
    warnings: ['Deep metadata inspection currently supports JPEG, PNG, PDF, and DOCX files locally.'],
    supported: false,
  };
}

const TRACKING_PARAM_PATTERNS = [
  /^utm_/i,
  /^fbclid$/i,
  /^gclid$/i,
  /^gbraid$/i,
  /^wbraid$/i,
  /^yclid$/i,
  /^mc_cid$/i,
  /^mc_eid$/i,
  /^msclkid$/i,
  /^igshid$/i,
  /^ref_?$/i,
  /^_hsenc$/i,
  /^_hsmi$/i,
  /^vero_id$/i,
  /^si$/i,
];

export function inspectAndCleanTrackingUrl(rawUrl: string, paramsToRemove?: string[]): {
  ok: true;
  detectedTracking: Array<{key: string; value: string}>;
  preservedParams: Array<{key: string; value: string}>;
  cleanedUrl: string;
} | {ok: false; error: string} {
  let u: URL;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    return {ok: false, error: 'Enter a valid full URL including https:// or http://'};
  }
  const detectedTracking: Array<{key: string; value: string}> = [];
  const preservedParams: Array<{key: string; value: string}> = [];
  for (const [k, v] of u.searchParams.entries()) {
    if (TRACKING_PARAM_PATTERNS.some((re) => re.test(k))) {
      detectedTracking.push({key: k, value: v});
    } else {
      preservedParams.push({key: k, value: v});
    }
  }
  const removeSet = new Set(paramsToRemove ?? detectedTracking.map((d) => d.key));
  const cleanUrlObj = new URL(u.href);
  for (const key of removeSet) cleanUrlObj.searchParams.delete(key);
  return {
    ok: true,
    detectedTracking,
    preservedParams,
    cleanedUrl: cleanUrlObj.href,
  };
}

// RFC 3492 Punycode decoder for ASCII xn-- labels
function decodePunycodeLabel(input: string): string {
  if (!input.toLowerCase().startsWith('xn--')) return input;
  const body = input.slice(4);
  const delim = body.lastIndexOf('-');
  const output: number[] = [];
  let pos = 0;
  if (delim >= 0) {
    for (let i = 0; i < delim; i++) output.push(body.charCodeAt(i));
    pos = delim + 1;
  }
  let n = 128, bias = 72, i = 0;
  const adapt = (delta: number, numpoints: number, first: boolean) => {
    let d = first ? Math.floor(delta / 700) : delta >> 1;
    d += Math.floor(d / numpoints);
    let k = 0;
    for (; d > 455; k += 36) d = Math.floor(d / 35);
    return Math.floor(k + (36 * d) / (d + 38));
  };
  const digitVal = (c: number) => (c >= 48 && c <= 57 ? c - 22 : c >= 65 && c <= 90 ? c - 65 : c >= 97 && c <= 122 ? c - 97 : 36);
  while (pos < body.length) {
    const oldi = i;
    let w = 1;
    for (let k = 36; ; k += 36) {
      if (pos >= body.length) return input;
      const digit = digitVal(body.charCodeAt(pos++));
      if (digit >= 36) return input;
      i += digit * w;
      const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias;
      if (digit < t) break;
      w *= 36 - t;
    }
    bias = adapt(i - oldi, output.length + 1, oldi === 0);
    n += Math.floor(i / (output.length + 1));
    i %= output.length + 1;
    output.splice(i, 0, n);
    i++;
  }
  return String.fromCodePoint(...output);
}

export function analyzeUrlSafetyLocal(rawInput: string): {
  validSyntax: boolean;
  scheme: string;
  hostname: string;
  decodedHostname: string;
  findings: Array<{severity: 'high' | 'medium' | 'info'; message: string}>;
  disclaimer: string;
} {
  const s = rawInput.trim();
  const disclaimer = 'Local structural and heuristic check only. Cannot verify live domain reputation, malware hosting, or zero-day phishing.';
  if (/^(javascript|vbscript|data|file):/i.test(s)) {
    return {
      validSyntax: false,
      scheme: s.split(':')[0] + ':',
      hostname: '',
      decodedHostname: '',
      findings: [{severity: 'high', message: `Dangerous or non-network URI scheme "${s.split(':')[0]}:" detected. Do not open blindly.`}],
      disclaimer,
    };
  }
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return {
      validSyntax: false,
      scheme: '',
      hostname: '',
      decodedHostname: '',
      findings: [{severity: 'medium', message: 'Invalid URL syntax. Include a full scheme such as https://'}],
      disclaimer,
    };
  }

  const findings: Array<{severity: 'high' | 'medium' | 'info'; message: string}> = [];
  const decodedHostname = u.hostname.split('.').map(decodePunycodeLabel).join('.');

  if (u.protocol === 'http:') findings.push({severity: 'medium', message: 'Uses unencrypted HTTP instead of HTTPS.'});
  if (u.username || u.password) findings.push({severity: 'high', message: 'Contains embedded username/password credentials (common spoofing trick).'});
  if (/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) || u.hostname.startsWith('[')) {
    findings.push({severity: 'medium', message: 'Points directly to a raw IP address rather than a named domain.'});
  }
  if (u.hostname.toLowerCase().includes('xn--')) {
    const hasLatin = /[A-Za-z]/.test(decodedHostname);
    const hasCyrillicOrGreek = /[\u0400-\u04FF\u0370-\u03FF]/.test(decodedHostname);
    findings.push({
      severity: hasLatin && hasCyrillicOrGreek ? 'high' : 'medium',
      message: `Punycode IDN domain decoded as "${decodedHostname}"${hasLatin && hasCyrillicOrGreek ? ' (MIXED-SCRIPT HOMOGLYPH RISK)' : ''}.`,
    });
  }
  if (u.hostname.split('.').length >= 5) {
    findings.push({severity: 'medium', message: 'Deeply nested subdomain chain (5+ labels) — inspect the rightmost registrable domain carefully.'});
  }
  if (u.searchParams.has('redirect') || u.searchParams.has('url') || u.searchParams.has('next')) {
    findings.push({severity: 'info', message: 'Contains redirect/next query parameter.'});
  }
  if (findings.length === 0) {
    findings.push({severity: 'info', message: 'No structural or homoglyph anomalies flagged locally.'});
  }

  return {validSyntax: true, scheme: u.protocol, hostname: u.hostname, decodedHostname, findings, disclaimer};
}

// ============================================================================
// File Signature Inspector (Magic Bytes) & Statistical Randomness Tester
// ============================================================================

export function inspectMagicBytes(bytes: Uint8Array, filename: string): {
  hexHeader: string;
  detectedType: string;
  expectedExtensions: string[];
  fileExtension: string;
  extensionMismatch: boolean;
} {
  const hexHeader = Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
  const ext = (filename.split('.').pop() || '').toLowerCase();

  let detectedType = 'Unknown / Unrecognized Binary';
  let expectedExtensions: string[] = [];

  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    detectedType = 'PDF Document (%PDF)'; expectedExtensions = ['pdf'];
  } else if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    detectedType = 'PNG Image'; expectedExtensions = ['png'];
  } else if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    detectedType = 'JPEG Image'; expectedExtensions = ['jpg', 'jpeg'];
  } else if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    detectedType = 'GIF Image'; expectedExtensions = ['gif'];
  } else if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
    const fourcc = String.fromCharCode(...bytes.slice(8, 12));
    if (fourcc === 'WEBP') { detectedType = 'WebP Image'; expectedExtensions = ['webp']; }
    else if (fourcc === 'WAVE') { detectedType = 'WAV Audio'; expectedExtensions = ['wav']; }
    else { detectedType = `RIFF (${fourcc})`; expectedExtensions = ['avi', 'riff']; }
  } else if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)) {
    detectedType = 'ZIP Archive / OOXML Container (DOCX/XLSX/JAR/APK)';
    expectedExtensions = ['zip', 'docx', 'xlsx', 'pptx', 'jar', 'apk', 'odt'];
  } else if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    detectedType = 'GZIP Compressed Stream'; expectedExtensions = ['gz', 'tgz'];
  } else if (bytes.length >= 4 && bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) {
    detectedType = 'ELF Executable / Shared Library'; expectedExtensions = ['elf', 'so', 'bin', ''];
  } else if (bytes.length >= 2 && bytes[0] === 0x4d && bytes[1] === 0x5a) {
    detectedType = 'Windows PE / DOS MZ Executable'; expectedExtensions = ['exe', 'dll', 'sys'];
  } else if (bytes.length >= 4 && bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    detectedType = 'Ogg Audio/Media'; expectedExtensions = ['ogg', 'oga', 'ogv'];
  } else if (bytes.length >= 4 && bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) {
    detectedType = 'FLAC Lossless Audio'; expectedExtensions = ['flac'];
  } else if ((bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) || (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) {
    detectedType = 'MP3 Audio'; expectedExtensions = ['mp3'];
  } else if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    detectedType = 'ISO Base Media / MP4 / MOV'; expectedExtensions = ['mp4', 'm4a', 'mov'];
  } else if (bytes.length >= 4 && bytes[0] === 0x45 && bytes[1] === 0x4e && bytes[2] === 0x43 && bytes[3] === 0x32) {
    detectedType = 'EVERYTHING Encrypted Envelope (.eenc2)'; expectedExtensions = ['eenc2'];
  }

  const extensionMismatch = Boolean(ext && expectedExtensions.length > 0 && !expectedExtensions.includes(ext));
  return {hexHeader, detectedType, expectedExtensions, fileExtension: ext, extensionMismatch};
}

export interface RandomnessReport {
  byteCount: number;
  uniqueBytes: number;
  shannonEntropyBitsPerByte: number;
  chiSquareStat: number;
  adjacentRepeats: number;
  meanByte: number;
  minByte: number;
  maxByte: number;
  uniformityNote: string;
  disclaimer: string;
}

export function analyzeRandomness(bytes: Uint8Array): RandomnessReport {
  const n = bytes.length;
  const counts = new Uint32Array(256);
  let sum = 0;
  let minByte = 255;
  let maxByte = 0;
  let adjacentRepeats = 0;

  for (let i = 0; i < n; i++) {
    const b = bytes[i];
    counts[b]++;
    sum += b;
    if (b < minByte) minByte = b;
    if (b > maxByte) maxByte = b;
    if (i > 0 && b === bytes[i - 1]) adjacentRepeats++;
  }

  let shannon = 0;
  let uniqueBytes = 0;
  let chiSquare = 0;
  const expected = n / 256;

  for (let v = 0; v < 256; v++) {
    if (counts[v] > 0) {
      uniqueBytes++;
      const p = counts[v] / n;
      shannon -= p * Math.log2(p);
    }
    if (expected > 0) {
      const diff = counts[v] - expected;
      chiSquare += (diff * diff) / expected;
    }
  }

  let uniformityNote = 'Sample too small (< 256 bytes) for reliable byte-distribution Chi-square judgment.';
  if (n >= 256) {
    if (chiSquare >= 190 && chiSquare <= 330 && shannon > 7.2) {
      uniformityNote = 'Distribution appears visually and statistically uniform across 0–255.';
    } else if (shannon < 5.5) {
      uniformityNote = 'Low byte entropy — clearly non-uniform / structured input.';
    } else {
      uniformityNote = 'Moderate deviation from uniform distribution across 256 byte values.';
    }
  }

  return {
    byteCount: n,
    uniqueBytes,
    shannonEntropyBitsPerByte: Number(shannon.toFixed(4)),
    chiSquareStat: Number(chiSquare.toFixed(2)),
    adjacentRepeats,
    meanByte: n > 0 ? Number((sum / n).toFixed(2)) : 0,
    minByte: n > 0 ? minByte : 0,
    maxByte: n > 0 ? maxByte : 0,
    uniformityNote,
    disclaimer: 'Statistical uniformity metrics CANNOT prove cryptographic unpredictability or CSPRNG security.',
  };
}

// ============================================================================
// Security Header Evaluator & PEM Envelope Helper
// ============================================================================

export function evaluateSecurityHeaders(headers: Record<string, string>): Array<{
  header: string;
  present: boolean;
  value: string;
  status: 'good' | 'warn' | 'missing';
  note: string;
}> {
  const normalized: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) normalized[k.toLowerCase()] = v;

  const specs: Array<{key: string; label: string; noteGood: string; noteMissing: string}> = [
    {key: 'strict-transport-security', label: 'Strict-Transport-Security (HSTS)', noteGood: 'Enforces HTTPS transport.', noteMissing: 'Missing HSTS header; browsers may permit initial HTTP downgrade.'},
    {key: 'content-security-policy', label: 'Content-Security-Policy (CSP)', noteGood: 'Restricts script/resource origins.', noteMissing: 'Missing CSP header; no origin allowlist against XSS.'},
    {key: 'x-content-type-options', label: 'X-Content-Type-Options', noteGood: 'Expected "nosniff" prevents MIME sniffing.', noteMissing: 'Missing "nosniff" directive.'},
    {key: 'referrer-policy', label: 'Referrer-Policy', noteGood: 'Controls cross-origin referrer leakage.', noteMissing: 'Missing explicit Referrer-Policy.'},
    {key: 'permissions-policy', label: 'Permissions-Policy', noteGood: 'Limits powerful browser APIs (camera/mic/geo).', noteMissing: 'Missing Permissions-Policy restrictions.'},
    {key: 'x-frame-options', label: 'X-Frame-Options', noteGood: 'Helps prevent clickjacking (alongside CSP frame-ancestors).', noteMissing: 'Missing X-Frame-Options (check CSP frame-ancestors).'},
  ];

  return specs.map((s) => {
    const val = normalized[s.key] || '';
    return {
      header: s.label,
      present: Boolean(val),
      value: val || 'Not present',
      status: val ? 'good' : 'missing',
      note: val ? s.noteGood : s.noteMissing,
    };
  });
}

export async function parsePemCertificateInfo(pem: string): Promise<{
  ok: boolean;
  byteLength?: number;
  sha256Fingerprint?: string;
  extractedStrings?: string[];
  error?: string;
}> {
  const m = pem.match(/-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/);
  if (!m) return {ok: false, error: 'Missing -----BEGIN CERTIFICATE----- / -----END CERTIFICATE----- envelope.'};
  try {
    const b64 = m[1].replace(/\s+/g, '');
    const der = fromBase64(b64);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', der as BufferSource));
    const fp = Array.from(digest, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
    const ascii = new TextDecoder('latin1').decode(der);
    const strings = Array.from(new Set(ascii.match(/[A-Za-z0-9.*@ _:-]{4,64}/g) || [])).slice(0, 24);
    return {ok: true, byteLength: der.length, sha256Fingerprint: fp, extractedStrings: strings};
  } catch {
    return {ok: false, error: 'Invalid Base64 content inside PEM block.'};
  }
}
