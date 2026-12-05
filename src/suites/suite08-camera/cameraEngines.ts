import {PDFDocument, rgb, StandardFonts} from 'pdf-lib';

// ============================================================================
// Suite 08 Pure Engines — QR, Barcode, Document Perspective, Deskew, OCR, PDF
// ============================================================================

export function hexToRgbTuple(hex: string): [number, number, number] | null {
  const m = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(m)) {
    return [parseInt(m[0] + m[0], 16), parseInt(m[1] + m[1], 16), parseInt(m[2] + m[2], 16)];
  }
  if (/^[0-9a-f]{6}$/i.test(m)) {
    return [parseInt(m.slice(0, 2), 16), parseInt(m.slice(2, 4), 16), parseInt(m.slice(4, 6), 16)];
  }
  return null;
}

function relativeLuminance(rgbTuple: [number, number, number]): number {
  const [r, g, b] = rgbTuple.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function calcQrContrast(fgHex: string, bgHex: string): {
  ratio: number;
  lowContrastWarning: string | null;
  invertedRisk: boolean;
} {
  const fg = hexToRgbTuple(fgHex) ?? [15, 23, 42];
  const bg = hexToRgbTuple(bgHex) ?? [255, 255, 255];
  const lFg = relativeLuminance(fg);
  const lBg = relativeLuminance(bg);
  const bright = Math.max(lFg, lBg);
  const dark = Math.min(lFg, lBg);
  const ratio = Number(((bright + 0.05) / (dark + 0.05)).toFixed(2));
  const invertedRisk = lFg > lBg;
  let lowContrastWarning: string | null = null;
  if (ratio < 3.0) {
    lowContrastWarning = `Low contrast ratio (${ratio}:1). Most QR scanners require high dark-on-light contrast (>= 4.5:1) to scan reliably.`;
  } else if (invertedRisk) {
    lowContrastWarning = 'Foreground is lighter than background (inverted QR). Older barcode scanners may fail to read light-on-dark codes.';
  }
  return {ratio, lowContrastWarning, invertedRisk};
}

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

export function buildWifiQrPayload(input: {
  ssid: string;
  auth: 'WPA' | 'WEP' | 'nopass';
  password?: string;
  hidden?: boolean;
}): {ok: true; payload: string} | {ok: false; error: string} {
  const ssid = input.ssid.trim();
  if (!ssid) return {ok: false, error: 'Network SSID is required.'};
  const pass = input.password ?? '';
  if (input.auth !== 'nopass' && !pass) {
    return {ok: false, error: `A network password is required when encryption is ${input.auth}.`};
  }
  const hiddenFlag = input.hidden ? 'true' : 'false';
  const passPart = input.auth === 'nopass' ? '' : `P:${escapeWifiField(pass)};`;
  return {
    ok: true,
    payload: `WIFI:T:${input.auth};S:${escapeWifiField(ssid)};${passPart}H:${hiddenFlag};;`,
  };
}

function escapeVCardText(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

export interface ContactCardFields {
  name: string;
  org?: string;
  title?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
}

export function buildVCard30(fields: ContactCardFields): {ok: true; vcard: string} | {ok: false; error: string} {
  const name = fields.name.trim();
  if (!name) return {ok: false, error: 'Contact name is required.'};
  if (fields.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) {
    return {ok: false, error: 'Email format appears invalid.'};
  }
  const parts = name.split(/\s+/);
  const first = parts.slice(0, -1).join(' ') || name;
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCardText(name)}`,
    `N:${escapeVCardText(last)};${escapeVCardText(first)};;;`,
  ];
  if (fields.org?.trim()) lines.push(`ORG:${escapeVCardText(fields.org.trim())}`);
  if (fields.title?.trim()) lines.push(`TITLE:${escapeVCardText(fields.title.trim())}`);
  if (fields.phone?.trim()) lines.push(`TEL;TYPE=CELL:${fields.phone.trim()}`);
  if (fields.email?.trim()) lines.push(`EMAIL;TYPE=INTERNET:${fields.email.trim()}`);
  if (fields.website?.trim()) lines.push(`URL:${fields.website.trim()}`);
  if (fields.address?.trim()) lines.push(`ADR;TYPE=WORK:;;${escapeVCardText(fields.address.trim())};;;;`);
  lines.push('END:VCARD');
  return {ok: true, vcard: lines.join('\r\n')};
}

export function buildMailtoQrPayload(input: {
  to: string;
  subject?: string;
  body?: string;
}): {ok: true; payload: string} | {ok: false; error: string} {
  const to = input.to.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return {ok: false, error: 'Enter a valid recipient email address.'};
  }
  const params: string[] = [];
  if (input.subject?.trim()) params.push(`subject=${encodeURIComponent(input.subject.trim())}`);
  if (input.body?.trim()) params.push(`body=${encodeURIComponent(input.body.trim())}`);
  return {ok: true, payload: `mailto:${to}${params.length ? '?' + params.join('&') : ''}`};
}

export function buildTelQrPayload(rawPhone: string): {ok: true; payload: string} | {ok: false; error: string} {
  const clean = rawPhone.trim().replace(/[\s().-]+/g, '');
  if (!/^\+?[0-9]{3,16}$/.test(clean)) {
    return {ok: false, error: 'Enter a valid phone number (3–16 digits, optional leading +).'};
  }
  return {ok: true, payload: `tel:${clean}`};
}

export function buildGeoQrPayload(input: {
  lat: string;
  lon: string;
  label?: string;
}): {ok: true; payload: string} | {ok: false; error: string} {
  const lat = Number(input.lat);
  const lon = Number(input.lon);
  if (!input.lat.trim() || !Number.isFinite(lat) || lat < -90 || lat > 90) {
    return {ok: false, error: 'Latitude must be a number between -90 and 90.'};
  }
  if (!input.lon.trim() || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    return {ok: false, error: 'Longitude must be a number between -180 and 180.'};
  }
  const label = input.label?.trim();
  const q = label ? `?q=${lat},${lon}(${encodeURIComponent(label)})` : '';
  return {ok: true, payload: `geo:${lat},${lon}${q}`};
}

export function buildUrlQrPayload(rawUrl: string): {ok: true; payload: string} | {ok: false; error: string} {
  const s = rawUrl.trim();
  if (!s) return {ok: false, error: 'URL cannot be empty.'};
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return {ok: false, error: `Protocol "${u.protocol}" is blocked here. Use http:// or https://.`};
    }
    return {ok: true, payload: u.href};
  } catch {
    return {ok: false, error: 'Invalid URL. Include scheme such as https://example.com'};
  }
}

export interface QrValidationResult {
  category: 'URL' | 'Wi-Fi' | 'vCard Contact' | 'Email (mailto)' | 'Phone (tel)' | 'Geo Location' | 'Calendar Event' | 'Plain Text';
  validSyntax: boolean;
  warnings: string[];
  details: Array<{label: string; value: string}>;
  safetyNote: string;
}

export function validateQrPayload(rawInput: string): QrValidationResult {
  const raw = rawInput.trim();
  const warnings: string[] = [];
  const details: Array<{label: string; value: string}> = [];
  const safetyNote = 'Structural validation only — does not verify the trustworthiness or safety of external destinations.';

  if (!raw) {
    return {
      category: 'Plain Text',
      validSyntax: false,
      warnings: ['QR payload is empty.'],
      details: [],
      safetyNote,
    };
  }

  const lower = raw.toLowerCase();
  if (/^(javascript|vbscript|data|file):/i.test(lower)) {
    warnings.push(`High-risk or non-web URI scheme detected ("${raw.split(':')[0]}:"). Never execute or trust blindly.`);
  }

  if (raw.startsWith('WIFI:')) {
    const typeM = raw.match(/T:([^;]*)/);
    const ssidM = raw.match(/S:((?:\\.|[^;])*)/);
    const passM = raw.match(/P:((?:\\.|[^;])*)/);
    const valid = Boolean(ssidM && ssidM[1].length > 0);
    if (!valid) warnings.push('Missing network SSID (S:) field.');
    details.push({label: 'Auth Type', value: typeM?.[1] || 'unspecified'});
    details.push({label: 'SSID', value: ssidM?.[1] || '(missing)'});
    details.push({label: 'Password Present', value: passM?.[1] ? 'Yes (hidden)' : 'No'});
    return {category: 'Wi-Fi', validSyntax: valid && warnings.length === 0, warnings, details, safetyNote};
  }

  if (raw.startsWith('BEGIN:VCARD')) {
    const hasEnd = raw.includes('END:VCARD');
    const hasFn = /\bFN:[^\r\n]+/.test(raw);
    if (!hasEnd) warnings.push('Missing END:VCARD footer.');
    if (!hasFn) warnings.push('Missing FN (Formatted Name) field.');
    details.push({label: 'Format', value: 'vCard'});
    details.push({label: 'Has FN', value: String(hasFn)});
    return {category: 'vCard Contact', validSyntax: hasEnd && hasFn, warnings, details, safetyNote};
  }

  if (raw.startsWith('BEGIN:VEVENT')) {
    const hasEnd = raw.includes('END:VEVENT');
    if (!hasEnd) warnings.push('Missing END:VEVENT footer.');
    return {category: 'Calendar Event', validSyntax: hasEnd, warnings, details: [{label: 'Type', value: 'iCalendar VEVENT'}], safetyNote};
  }

  if (lower.startsWith('mailto:')) {
    const addr = raw.slice(7).split('?')[0];
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr);
    if (!ok) warnings.push('Invalid email address inside mailto: URI.');
    details.push({label: 'Recipient', value: addr});
    return {category: 'Email (mailto)', validSyntax: ok, warnings, details, safetyNote};
  }

  if (lower.startsWith('tel:')) {
    const num = raw.slice(4);
    const ok = /^\+?[0-9\s().-]{3,20}$/.test(num);
    if (!ok) warnings.push('Malformed telephone number.');
    details.push({label: 'Telephone', value: num});
    return {category: 'Phone (tel)', validSyntax: ok, warnings, details, safetyNote};
  }

  if (lower.startsWith('geo:')) {
    const coords = raw.slice(4).split('?')[0].split(',');
    const lat = Number(coords[0]);
    const lon = Number(coords[1]);
    const ok = coords.length >= 2 && Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
    if (!ok) warnings.push('Coordinates must be valid lat,lon within [-90..90, -180..180].');
    details.push({label: 'Coordinates', value: `${coords[0] ?? '?'}, ${coords[1] ?? '?'}`});
    return {category: 'Geo Location', validSyntax: ok, warnings, details, safetyNote};
  }

  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      if (u.protocol === 'http:') warnings.push('Uses unencrypted HTTP instead of HTTPS.');
      if (u.hostname.includes('xn--')) warnings.push('Punycode IDN domain detected (inspect for lookalike characters).');
      if (u.username || u.password) warnings.push('Embedded username/password credentials in URL.');
      if (/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) warnings.push('Direct IPv4 host instead of domain name.');
      details.push({label: 'Protocol', value: u.protocol});
      details.push({label: 'Host', value: u.hostname});
      details.push({label: 'Path', value: u.pathname});
      return {category: 'URL', validSyntax: true, warnings, details, safetyNote};
    } catch {
      warnings.push('Malformed HTTP/HTTPS URL syntax.');
      return {category: 'URL', validSyntax: false, warnings, details, safetyNote};
    }
  }

  details.push({label: 'Byte Length', value: String(new TextEncoder().encode(raw).length)});
  return {category: 'Plain Text', validSyntax: warnings.length === 0, warnings, details, safetyNote};
}

// ============================================================================
// Barcode Validation & Check-Digit Engine
// ============================================================================

export type SupportedBarcodeFormat = 'CODE128' | 'CODE39' | 'EAN13' | 'EAN8' | 'UPC' | 'UPCE' | 'ITF';

export function computeGs1CheckDigit(digitsWithoutCheck: string): number {
  let sum = 0;
  // GS1 standard multiplies weights 3, 1, 3, 1 from right to left starting immediately left of check digit
  for (let i = 0; i < digitsWithoutCheck.length; i++) {
    const d = Number(digitsWithoutCheck[digitsWithoutCheck.length - 1 - i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

export function validateAndNormalizeBarcode(
  format: SupportedBarcodeFormat,
  rawValue: string
): {ok: true; normalized: string; checkDigitNote?: string} | {ok: false; error: string} {
  const v = rawValue.trim();
  if (!v) return {ok: false, error: 'Barcode value cannot be empty.'};

  if (format === 'CODE128') {
    for (let i = 0; i < v.length; i++) {
      if (v.charCodeAt(i) > 127) return {ok: false, error: 'Code 128 supports 7-bit ASCII characters only.'};
    }
    return {ok: true, normalized: v};
  }

  if (format === 'CODE39') {
    const upper = v.toUpperCase();
    if (!/^[0-9A-Z\-. $/+%]+$/.test(upper)) {
      return {ok: false, error: 'Code 39 only supports 0–9, A–Z, space, and - . $ / + %'};
    }
    return {ok: true, normalized: upper};
  }

  if (format === 'EAN13') {
    if (!/^\d{12,13}$/.test(v)) return {ok: false, error: 'EAN-13 requires 12 data digits (check digit auto-computed) or 13 digits.'};
    const body = v.slice(0, 12);
    const cd = computeGs1CheckDigit(body);
    if (v.length === 13 && Number(v[12]) !== cd) {
      return {ok: false, error: `Invalid EAN-13 check digit: expected ${cd}, got ${v[12]}.`};
    }
    return {ok: true, normalized: `${body}${cd}`, checkDigitNote: `EAN-13 check digit: ${cd}`};
  }

  if (format === 'EAN8') {
    if (!/^\d{7,8}$/.test(v)) return {ok: false, error: 'EAN-8 requires 7 data digits or 8 digits.'};
    const body = v.slice(0, 7);
    const cd = computeGs1CheckDigit(body);
    if (v.length === 8 && Number(v[7]) !== cd) {
      return {ok: false, error: `Invalid EAN-8 check digit: expected ${cd}, got ${v[7]}.`};
    }
    return {ok: true, normalized: `${body}${cd}`, checkDigitNote: `EAN-8 check digit: ${cd}`};
  }

  if (format === 'UPC') {
    if (!/^\d{11,12}$/.test(v)) return {ok: false, error: 'UPC-A requires 11 data digits or 12 digits.'};
    const body = v.slice(0, 11);
    const cd = computeGs1CheckDigit(body);
    if (v.length === 12 && Number(v[11]) !== cd) {
      return {ok: false, error: `Invalid UPC-A check digit: expected ${cd}, got ${v[11]}.`};
    }
    return {ok: true, normalized: `${body}${cd}`, checkDigitNote: `UPC-A check digit: ${cd}`};
  }

  if (format === 'UPCE') {
    if (!/^[01]\d{7}$/.test(v) && !/^\d{6}$/.test(v)) {
      return {ok: false, error: 'UPC-E requires 6 digits or 8 digits starting with 0 or 1.'};
    }
    return {ok: true, normalized: v, checkDigitNote: 'UPC-E compressed format'};
  }

  if (format === 'ITF') {
    if (!/^\d+$/.test(v) || v.length % 2 !== 0) {
      return {ok: false, error: 'Interleaved 2 of 5 (ITF) requires an even number of digits.'};
    }
    return {ok: true, normalized: v};
  }

  return {ok: false, error: 'Unsupported barcode format.'};
}

// ============================================================================
// OCR Business Card & Receipt Parsers
// ============================================================================

export function parseBusinessCardText(ocrText: string): ContactCardFields {
  const lines = ocrText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const emailMatch = ocrText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const websiteMatch = ocrText.match(/(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.[a-z]{2,}(?:\/[^\s]*)?/i);
  const phoneMatch = ocrText.match(/(?:\+?\d[\d\s().-]{7,}\d)/);

  const nonMetaLines = lines.filter((ln) => {
    if (emailMatch && ln.includes(emailMatch[0])) return false;
    if (phoneMatch && ln.includes(phoneMatch[0])) return false;
    if (websiteMatch && ln.toLowerCase().includes(websiteMatch[0].toLowerCase()) && !ln.includes(' ')) return false;
    return true;
  });

  const titleRegex = /(ceo|cto|cfo|coo|director|manager|engineer|developer|designer|founder|president|vp|consultant|lead|specialist|analyst|architect)/i;
  const titleLine = nonMetaLines.find((l) => titleRegex.test(l)) || '';
  const remaining = nonMetaLines.filter((l) => l !== titleLine);
  const name = remaining[0] || '';
  const org = remaining.find((l, idx) => idx > 0 && !/\d{3,}/.test(l)) || '';
  const addressLines = remaining.filter((l) => l !== name && l !== org && /\d/.test(l));

  return {
    name,
    title: titleLine,
    org,
    phone: phoneMatch ? phoneMatch[0].trim() : '',
    email: emailMatch ? emailMatch[0].trim() : '',
    website: websiteMatch && (!emailMatch || !emailMatch[0].includes(websiteMatch[0])) ? websiteMatch[0].trim() : '',
    address: addressLines.join(', '),
  };
}

export interface ParsedReceiptData {
  merchant: string;
  date: string;
  items: Array<{description: string; qty: string; price: string}>;
  tax: string;
  total: string;
}

export function parseReceiptText(ocrText: string): ParsedReceiptData {
  const lines = ocrText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const merchant = lines[0] || '';
  const dateM = ocrText.match(/\b(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b/);
  const taxLine = lines.find((l) => /\b(tax|vat|gst)\b/i.test(l) && /\d+\.\d{2}/.test(l));
  const totalLine = [...lines].reverse().find((l) => /\b(total|amount due|balance due|grand total)\b/i.test(l) && /\d+\.\d{2}/.test(l));

  const extractMoney = (line?: string) => {
    if (!line) return '';
    const m = line.match(/(\d+[.,]\d{2})(?!.*\d+[.,]\d{2})/);
    return m ? m[1].replace(',', '.') : '';
  };

  const items: Array<{description: string; qty: string; price: string}> = [];
  for (const ln of lines.slice(1)) {
    if (/\b(subtotal|sub total|tax|vat|gst|total|cash|change|card|visa|mastercard)\b/i.test(ln)) continue;
    const m = ln.match(/^(.+?)\s+(?:(\d+)\s*[x×]\s*)?[$€£₹]?\s*(\d+[.,]\d{2})$/i);
    if (m) {
      items.push({
        description: m[1].trim(),
        qty: m[2] || '1',
        price: m[3].replace(',', '.'),
      });
    }
  }

  return {
    merchant,
    date: dateM ? dateM[1] : '',
    items,
    tax: extractMoney(taxLine),
    total: extractMoney(totalLine),
  };
}

// ============================================================================
// Document Skew Angle Estimator & 4-Corner Homography Warp
// ============================================================================

export function estimateSkewAngleDeg(luma: Uint8Array, width: number, height: number): number {
  let bestAngle = 0;
  let bestScore = -1;
  const cx = width / 2;
  const cy = height / 2;
  const stepX = Math.max(1, Math.floor(width / 160));
  const stepY = Math.max(1, Math.floor(height / 160));

  for (let deg = -18; deg <= 18; deg += 0.5) {
    const rad = (deg * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    const bins = new Float64Array(height);
    for (let y = 0; y < height; y += stepY) {
      for (let x = 0; x < width; x += stepX) {
        const dark = 255 - luma[y * width + x];
        if (dark < 40) continue;
        const ry = Math.round(-(x - cx) * sinA + (y - cy) * cosA + cy);
        if (ry >= 0 && ry < height) bins[ry] += dark;
      }
    }
    let energy = 0;
    for (let i = 0; i < height; i++) energy += bins[i] * bins[i];
    if (energy > bestScore) {
      bestScore = energy;
      bestAngle = deg;
    }
  }
  return Number(bestAngle.toFixed(1));
}

export interface Point2D { x: number; y: number; }

function solveLinear8(A: number[][], b: number[]): number[] {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const div = M[col][col] || 1e-12;
    for (let j = col; j <= n; j++) M[col][j] /= div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) M[r][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

/** Computes inverse homography mapping destination (u,v) -> source (x,y). */
export function computeInverseHomography(srcCorners: [Point2D, Point2D, Point2D, Point2D], dstW: number, dstH: number): number[] {
  const dstCorners: [Point2D, Point2D, Point2D, Point2D] = [
    {x: 0, y: 0},
    {x: dstW, y: 0},
    {x: dstW, y: dstH},
    {x: 0, y: dstH},
  ];
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const u = dstCorners[i].x;
    const v = dstCorners[i].y;
    const x = srcCorners[i].x;
    const y = srcCorners[i].y;
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }
  const h = solveLinear8(A, b);
  return [...h, 1];
}

export function warpPerspectiveRgba(
  srcData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  srcCorners: [Point2D, Point2D, Point2D, Point2D],
  dstW: number,
  dstH: number,
  enhanceBw = false
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const H = computeInverseHomography(srcCorners, dstW, dstH);

  for (let v = 0; v < dstH; v++) {
    for (let u = 0; u < dstW; u++) {
      const denom = H[6] * u + H[7] * v + H[8];
      const sx = (H[0] * u + H[1] * v + H[2]) / denom;
      const sy = (H[3] * u + H[4] * v + H[5]) / denom;
      const di = (v * dstW + u) * 4;
      if (sx < 0 || sy < 0 || sx >= srcW - 1 || sy >= srcH - 1) {
        out[di] = 255; out[di + 1] = 255; out[di + 2] = 255; out[di + 3] = 255;
        continue;
      }
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      const fx = sx - x0, fy = sy - y0;
      const i00 = (y0 * srcW + x0) * 4;
      const i10 = i00 + 4;
      const i01 = ((y0 + 1) * srcW + x0) * 4;
      const i11 = i01 + 4;

      for (let c = 0; c < 3; c++) {
        const top = srcData[i00 + c] * (1 - fx) + srcData[i10 + c] * fx;
        const bot = srcData[i01 + c] * (1 - fx) + srcData[i11 + c] * fx;
        let val = Math.round(top * (1 - fy) + bot * fy);
        if (enhanceBw) {
          val = Math.min(255, Math.max(0, Math.round((val - 128) * 1.85 + 135)));
        }
        out[di + c] = val;
      }
      if (enhanceBw) {
        const lum = Math.round(0.299 * out[di] + 0.587 * out[di + 1] + 0.114 * out[di + 2]);
        out[di] = lum; out[di + 1] = lum; out[di + 2] = lum;
      }
      out[di + 3] = 255;
    }
  }
  return out;
}

// ============================================================================
// Lazy Tesseract.js OCR & Searchable PDF Layer Embedding
// ============================================================================

export interface OcrWordBox {
  text: string;
  confidence: number;
  bbox: {x0: number; y0: number; x1: number; y1: number};
}

export interface OcrRunResult {
  text: string;
  confidence: number;
  words: OcrWordBox[];
}

export async function runLazyTesseractOcr(
  imageInput: string | File | Blob | HTMLCanvasElement,
  onStatus?: (msg: string, progress: number) => void
): Promise<OcrRunResult> {
  const Tesseract = await import('tesseract.js');
  const worker = await Tesseract.createWorker('eng', 1, {
    logger: (m) => {
      if (onStatus && typeof m.progress === 'number') {
        onStatus(m.status || 'Processing OCR', Math.round(m.progress * 100));
      }
    },
  });
  try {
    const res = await worker.recognize(imageInput);
    const data = res.data as unknown as {
      text?: string;
      confidence?: number;
      words?: Array<{text?: string; confidence?: number; bbox?: {x0: number; y0: number; x1: number; y1: number}}>;
    };
    const words: OcrWordBox[] = (data.words || [])
      .filter((w) => w.text && w.bbox)
      .map((w) => ({
        text: w.text!,
        confidence: w.confidence ?? 0,
        bbox: w.bbox!,
      }));
    return {
      text: (data.text || '').trim(),
      confidence: Math.round(data.confidence ?? 0),
      words,
    };
  } finally {
    await worker.terminate();
  }
}

export interface SearchablePdfPageInput {
  imageBytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg';
  widthPx: number;
  heightPx: number;
  words: OcrWordBox[];
  fallbackText?: string;
}

function toSafePdfText(s: string): string {
  return s.replace(/[^\x20-\x7e]/g, ' ');
}

export async function buildSearchablePdfFromOcrPages(pages: SearchablePdfPageInput[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const p of pages) {
    const img = p.mimeType === 'image/png' ? await doc.embedPng(p.imageBytes) : await doc.embedJpg(p.imageBytes);
    const ptW = 595.28;
    const ptH = (p.heightPx / Math.max(1, p.widthPx)) * ptW;
    const page = doc.addPage([ptW, ptH]);
    page.drawImage(img, {x: 0, y: 0, width: ptW, height: ptH});

    const sx = ptW / Math.max(1, p.widthPx);
    const sy = ptH / Math.max(1, p.heightPx);

    if (p.words.length > 0) {
      for (const w of p.words) {
        const clean = toSafePdfText(w.text).trim();
        if (!clean) continue;
        const boxH = Math.max(6, (w.bbox.y1 - w.bbox.y0) * sy);
        const fontSize = Math.max(6, Math.min(48, boxH * 0.85));
        const x = Math.max(0, w.bbox.x0 * sx);
        const y = Math.max(0, ptH - w.bbox.y1 * sy);
        page.drawText(clean, {
          x,
          y,
          size: fontSize,
          font,
          color: rgb(0, 0, 0),
          opacity: 0,
        });
      }
    } else if (p.fallbackText?.trim()) {
      const lines = toSafePdfText(p.fallbackText).split(/\r?\n/).filter(Boolean).slice(0, 60);
      lines.forEach((ln, idx) => {
        page.drawText(ln.slice(0, 140), {
          x: 24,
          y: Math.max(12, ptH - 28 - idx * 13),
          size: 10,
          font,
          color: rgb(0, 0, 0),
          opacity: 0,
        });
      });
    }
  }

  return new Uint8Array(await doc.save());
}
