export interface CallingCodeEntry {
  iso2: string;
  country: string;
  dialCode: string;
  region: string;
  minDigits: number;
  maxDigits: number;
  groupPattern: number[];
}

export const CALLING_CODES_DATASET: CallingCodeEntry[] = [
  {iso2: 'US', country: 'United States', dialCode: '+1', region: 'North America', minDigits: 10, maxDigits: 10, groupPattern: [3, 3, 4]},
  {iso2: 'CA', country: 'Canada', dialCode: '+1', region: 'North America', minDigits: 10, maxDigits: 10, groupPattern: [3, 3, 4]},
  {iso2: 'GB', country: 'United Kingdom', dialCode: '+44', region: 'Europe', minDigits: 10, maxDigits: 10, groupPattern: [4, 6]},
  {iso2: 'IN', country: 'India', dialCode: '+91', region: 'Asia', minDigits: 10, maxDigits: 10, groupPattern: [5, 5]},
  {iso2: 'AU', country: 'Australia', dialCode: '+61', region: 'Oceania', minDigits: 9, maxDigits: 9, groupPattern: [3, 3, 3]},
  {iso2: 'NZ', country: 'New Zealand', dialCode: '+64', region: 'Oceania', minDigits: 8, maxDigits: 9, groupPattern: [2, 3, 4]},
  {iso2: 'DE', country: 'Germany', dialCode: '+49', region: 'Europe', minDigits: 9, maxDigits: 12, groupPattern: [3, 4, 4]},
  {iso2: 'FR', country: 'France', dialCode: '+33', region: 'Europe', minDigits: 9, maxDigits: 9, groupPattern: [1, 2, 2, 2, 2]},
  {iso2: 'ES', country: 'Spain', dialCode: '+34', region: 'Europe', minDigits: 9, maxDigits: 9, groupPattern: [3, 3, 3]},
  {iso2: 'IT', country: 'Italy', dialCode: '+39', region: 'Europe', minDigits: 9, maxDigits: 10, groupPattern: [3, 3, 4]},
  {iso2: 'NL', country: 'Netherlands', dialCode: '+31', region: 'Europe', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 4]},
  {iso2: 'BE', country: 'Belgium', dialCode: '+32', region: 'Europe', minDigits: 8, maxDigits: 9, groupPattern: [3, 2, 2, 2]},
  {iso2: 'CH', country: 'Switzerland', dialCode: '+41', region: 'Europe', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 2, 2]},
  {iso2: 'AT', country: 'Austria', dialCode: '+43', region: 'Europe', minDigits: 10, maxDigits: 11, groupPattern: [3, 4, 4]},
  {iso2: 'SE', country: 'Sweden', dialCode: '+46', region: 'Europe', minDigits: 9, maxDigits: 10, groupPattern: [2, 3, 2, 2]},
  {iso2: 'NO', country: 'Norway', dialCode: '+47', region: 'Europe', minDigits: 8, maxDigits: 8, groupPattern: [3, 2, 3]},
  {iso2: 'DK', country: 'Denmark', dialCode: '+45', region: 'Europe', minDigits: 8, maxDigits: 8, groupPattern: [2, 2, 2, 2]},
  {iso2: 'FI', country: 'Finland', dialCode: '+358', region: 'Europe', minDigits: 9, maxDigits: 10, groupPattern: [2, 3, 4]},
  {iso2: 'IE', country: 'Ireland', dialCode: '+353', region: 'Europe', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 4]},
  {iso2: 'PT', country: 'Portugal', dialCode: '+351', region: 'Europe', minDigits: 9, maxDigits: 9, groupPattern: [3, 3, 3]},
  {iso2: 'PL', country: 'Poland', dialCode: '+48', region: 'Europe', minDigits: 9, maxDigits: 9, groupPattern: [3, 3, 3]},
  {iso2: 'CZ', country: 'Czechia', dialCode: '+420', region: 'Europe', minDigits: 9, maxDigits: 9, groupPattern: [3, 3, 3]},
  {iso2: 'GR', country: 'Greece', dialCode: '+30', region: 'Europe', minDigits: 10, maxDigits: 10, groupPattern: [3, 3, 4]},
  {iso2: 'RO', country: 'Romania', dialCode: '+40', region: 'Europe', minDigits: 9, maxDigits: 9, groupPattern: [3, 3, 3]},
  {iso2: 'HU', country: 'Hungary', dialCode: '+36', region: 'Europe', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 4]},
  {iso2: 'TR', country: 'Turkey', dialCode: '+90', region: 'Europe / West Asia', minDigits: 10, maxDigits: 10, groupPattern: [3, 3, 4]},
  {iso2: 'RU', country: 'Russia', dialCode: '+7', region: 'Europe / North Asia', minDigits: 10, maxDigits: 10, groupPattern: [3, 3, 2, 2]},
  {iso2: 'UA', country: 'Ukraine', dialCode: '+380', region: 'Europe', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 2, 2]},
  {iso2: 'JP', country: 'Japan', dialCode: '+81', region: 'East Asia', minDigits: 9, maxDigits: 10, groupPattern: [2, 4, 4]},
  {iso2: 'KR', country: 'South Korea', dialCode: '+82', region: 'East Asia', minDigits: 9, maxDigits: 10, groupPattern: [2, 4, 4]},
  {iso2: 'CN', country: 'China', dialCode: '+86', region: 'East Asia', minDigits: 11, maxDigits: 11, groupPattern: [3, 4, 4]},
  {iso2: 'TW', country: 'Taiwan', dialCode: '+886', region: 'East Asia', minDigits: 9, maxDigits: 9, groupPattern: [3, 3, 3]},
  {iso2: 'HK', country: 'Hong Kong', dialCode: '+852', region: 'East Asia', minDigits: 8, maxDigits: 8, groupPattern: [4, 4]},
  {iso2: 'SG', country: 'Singapore', dialCode: '+65', region: 'Southeast Asia', minDigits: 8, maxDigits: 8, groupPattern: [4, 4]},
  {iso2: 'MY', country: 'Malaysia', dialCode: '+60', region: 'Southeast Asia', minDigits: 9, maxDigits: 10, groupPattern: [2, 4, 4]},
  {iso2: 'ID', country: 'Indonesia', dialCode: '+62', region: 'Southeast Asia', minDigits: 9, maxDigits: 12, groupPattern: [3, 4, 4]},
  {iso2: 'TH', country: 'Thailand', dialCode: '+66', region: 'Southeast Asia', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 4]},
  {iso2: 'VN', country: 'Vietnam', dialCode: '+84', region: 'Southeast Asia', minDigits: 9, maxDigits: 10, groupPattern: [2, 3, 4]},
  {iso2: 'PH', country: 'Philippines', dialCode: '+63', region: 'Southeast Asia', minDigits: 10, maxDigits: 10, groupPattern: [3, 3, 4]},
  {iso2: 'PK', country: 'Pakistan', dialCode: '+92', region: 'South Asia', minDigits: 10, maxDigits: 10, groupPattern: [3, 7]},
  {iso2: 'BD', country: 'Bangladesh', dialCode: '+880', region: 'South Asia', minDigits: 10, maxDigits: 10, groupPattern: [4, 6]},
  {iso2: 'LK', country: 'Sri Lanka', dialCode: '+94', region: 'South Asia', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 4]},
  {iso2: 'NP', country: 'Nepal', dialCode: '+977', region: 'South Asia', minDigits: 10, maxDigits: 10, groupPattern: [3, 7]},
  {iso2: 'AE', country: 'United Arab Emirates', dialCode: '+971', region: 'Middle East', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 4]},
  {iso2: 'SA', country: 'Saudi Arabia', dialCode: '+966', region: 'Middle East', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 4]},
  {iso2: 'QA', country: 'Qatar', dialCode: '+974', region: 'Middle East', minDigits: 8, maxDigits: 8, groupPattern: [4, 4]},
  {iso2: 'KW', country: 'Kuwait', dialCode: '+965', region: 'Middle East', minDigits: 8, maxDigits: 8, groupPattern: [4, 4]},
  {iso2: 'OM', country: 'Oman', dialCode: '+968', region: 'Middle East', minDigits: 8, maxDigits: 8, groupPattern: [4, 4]},
  {iso2: 'IL', country: 'Israel', dialCode: '+972', region: 'Middle East', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 4]},
  {iso2: 'EG', country: 'Egypt', dialCode: '+20', region: 'North Africa', minDigits: 10, maxDigits: 10, groupPattern: [3, 3, 4]},
  {iso2: 'MA', country: 'Morocco', dialCode: '+212', region: 'North Africa', minDigits: 9, maxDigits: 9, groupPattern: [3, 6]},
  {iso2: 'ZA', country: 'South Africa', dialCode: '+27', region: 'Southern Africa', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 4]},
  {iso2: 'NG', country: 'Nigeria', dialCode: '+234', region: 'West Africa', minDigits: 10, maxDigits: 10, groupPattern: [3, 3, 4]},
  {iso2: 'KE', country: 'Kenya', dialCode: '+254', region: 'East Africa', minDigits: 9, maxDigits: 9, groupPattern: [3, 6]},
  {iso2: 'GH', country: 'Ghana', dialCode: '+233', region: 'West Africa', minDigits: 9, maxDigits: 9, groupPattern: [2, 3, 4]},
  {iso2: 'BR', country: 'Brazil', dialCode: '+55', region: 'South America', minDigits: 10, maxDigits: 11, groupPattern: [2, 5, 4]},
  {iso2: 'MX', country: 'Mexico', dialCode: '+52', region: 'North America', minDigits: 10, maxDigits: 10, groupPattern: [2, 4, 4]},
  {iso2: 'AR', country: 'Argentina', dialCode: '+54', region: 'South America', minDigits: 10, maxDigits: 10, groupPattern: [2, 4, 4]},
  {iso2: 'CO', country: 'Colombia', dialCode: '+57', region: 'South America', minDigits: 10, maxDigits: 10, groupPattern: [3, 3, 4]},
  {iso2: 'CL', country: 'Chile', dialCode: '+56', region: 'South America', minDigits: 9, maxDigits: 9, groupPattern: [1, 4, 4]},
  {iso2: 'PE', country: 'Peru', dialCode: '+51', region: 'South America', minDigits: 9, maxDigits: 9, groupPattern: [3, 3, 3]},
];

export function escapeHtmlText(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildMailtoUri(params: {to: string; cc?: string; bcc?: string; subject: string; body: string}): string {
  const qs: string[] = [];
  if (params.cc?.trim()) qs.push(`cc=${encodeURIComponent(params.cc.trim())}`);
  if (params.bcc?.trim()) qs.push(`bcc=${encodeURIComponent(params.bcc.trim())}`);
  if (params.subject) qs.push(`subject=${encodeURIComponent(params.subject)}`);
  if (params.body) qs.push(`body=${encodeURIComponent(params.body)}`);
  const recipient = encodeURIComponent(params.to.trim()).replace(/%40/g, '@');
  return `mailto:${recipient}${qs.length ? `?${qs.join('&')}` : ''}`;
}

export function buildEmailSignature(params: {
  name: string;
  role: string;
  org?: string;
  phone?: string;
  email?: string;
  website?: string;
  plainTextNote?: string;
}): {html: string; plainText: string} {
  const lines = [
    params.name.trim(),
    [params.role.trim(), params.org?.trim()].filter(Boolean).join(' · '),
    [params.phone?.trim(), params.email?.trim()].filter(Boolean).join(' | '),
    params.website?.trim() || '',
    params.plainTextNote?.trim() || '',
  ].filter(Boolean);

  const htmlParts: string[] = [];
  if (params.name.trim()) htmlParts.push(`<strong style="font-size:14px;color:#0f172a">${escapeHtmlText(params.name.trim())}</strong>`);
  const roleOrg = [params.role.trim(), params.org?.trim()].filter(Boolean).join(' · ');
  if (roleOrg) htmlParts.push(`<div style="color:#475569">${escapeHtmlText(roleOrg)}</div>`);
  if (params.phone?.trim()) htmlParts.push(`<div style="color:#334155">Tel: ${escapeHtmlText(params.phone.trim())}</div>`);
  if (params.email?.trim()) {
    const safeEmail = escapeHtmlText(params.email.trim());
    htmlParts.push(`<div><a href="mailto:${safeEmail}" style="color:#2563eb;text-decoration:none">${safeEmail}</a></div>`);
  }
  if (params.website?.trim()) {
    const rawUrl = params.website.trim();
    const safeHref = /^https?:\/\//i.test(rawUrl) ? escapeHtmlText(rawUrl) : `https://${escapeHtmlText(rawUrl)}`;
    htmlParts.push(`<div><a href="${safeHref}" style="color:#2563eb;text-decoration:none">${escapeHtmlText(rawUrl)}</a></div>`);
  }
  if (params.plainTextNote?.trim()) {
    htmlParts.push(`<div style="margin-top:6px;font-size:11px;color:#64748b">${escapeHtmlText(params.plainTextNote.trim())}</div>`);
  }

  return {
    html: `<div style="font-family:sans-serif;font-size:13px;line-height:1.5">${htmlParts.join('')}</div>`,
    plainText: lines.join('\n'),
  };
}

export function generateEmailSubjectLines(params: {
  topic: string;
  purpose: 'follow_up' | 'request' | 'update' | 'meeting' | 'thank_you' | 'application';
  recipientOrTeam?: string;
  deadline?: string;
}): string[] {
  const topic = params.topic.trim() || 'Project Discussion';
  const ref = params.recipientOrTeam?.trim();
  const dl = params.deadline?.trim();
  const suffix = dl ? ` (by ${dl})` : '';
  const withRef = ref ? ` — ${ref}` : '';

  switch (params.purpose) {
    case 'follow_up':
      return [
        `Follow-up: ${topic}${withRef}`,
        `Checking in on ${topic}${suffix}`,
        `Quick update / next steps for ${topic}`,
        `Re: ${topic} — Any thoughts or feedback?`,
      ];
    case 'request':
      return [
        `Request: ${topic}${suffix}`,
        `Action needed${suffix}: ${topic}`,
        `Quick question regarding ${topic}${withRef}`,
        `Support needed on ${topic}${withRef}`,
      ];
    case 'update':
      return [
        `Status Update: ${topic}${withRef}`,
        `${topic} — Progress summary & next steps`,
        `Weekly summary: ${topic}`,
        `Update on ${topic}${dl ? ` (Target: ${dl})` : ''}`,
      ];
    case 'meeting':
      return [
        `Meeting request: ${topic}${suffix}`,
        `Scheduling a quick sync on ${topic}${withRef}`,
        `Agenda & confirmation: ${topic}`,
        `Availability for ${topic} discussion?`,
      ];
    case 'thank_you':
      return [
        `Thank you for your time regarding ${topic}`,
        `Thanks${ref ? `, ${ref}` : ''} — Next steps on ${topic}`,
        `Appreciation & summary: ${topic}`,
      ];
    case 'application':
      return [
        `Application: ${topic}${withRef}`,
        `${topic} — Submission${ref ? ` from ${ref}` : ''}`,
        `Inquiry regarding ${topic}`,
      ];
  }
}

export function extractTemplateVariables(template: string): string[] {
  const vars = new Set<string>();
  const re = /\{\{\s*([a-zA-Z0-9_.\s-]+?)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(template)) !== null) {
    vars.add(m[1].trim());
  }
  return Array.from(vars);
}

export function applyTemplateVariables(
  template: string,
  values: Record<string, string>,
): {rendered: string; unresolved: string[]} {
  const unresolved: string[] = [];
  const rendered = template.replace(/\{\{\s*([a-zA-Z0-9_.\s-]+?)\s*\}\}/g, (full, rawKey: string) => {
    const key = rawKey.trim();
    const val = values[key];
    if (val !== undefined && val !== '') return val;
    if (!unresolved.includes(key)) unresolved.push(key);
    return full;
  });
  return {rendered, unresolved};
}

export interface VCardFields {
  fullName: string;
  phone?: string;
  email?: string;
  org?: string;
  title?: string;
  website?: string;
  address?: string;
  note?: string;
}

function escapeVCardValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

export function buildVCard3(fields: VCardFields): {ok: true; vcf: string} | {ok: false; error: string} {
  const fn = fields.fullName.trim();
  if (!fn) return {ok: false, error: 'Full name is required to build a valid vCard.'};
  const parts = fn.split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : fn;

  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCardValue(fn)}`,
    `N:${escapeVCardValue(last)};${escapeVCardValue(first)};;;`,
  ];
  if (fields.org?.trim()) lines.push(`ORG:${escapeVCardValue(fields.org.trim())}`);
  if (fields.title?.trim()) lines.push(`TITLE:${escapeVCardValue(fields.title.trim())}`);
  if (fields.phone?.trim()) lines.push(`TEL;TYPE=CELL:${fields.phone.trim()}`);
  if (fields.email?.trim()) lines.push(`EMAIL;TYPE=INTERNET:${fields.email.trim()}`);
  if (fields.website?.trim()) lines.push(`URL:${fields.website.trim()}`);
  if (fields.address?.trim()) lines.push(`ADR;TYPE=HOME:;;${escapeVCardValue(fields.address.trim())};;;;`);
  if (fields.note?.trim()) lines.push(`NOTE:${escapeVCardValue(fields.note.trim())}`);
  lines.push('END:VCARD');
  return {ok: true, vcf: lines.join('\r\n')};
}

export function parseVCardText(raw: string): VCardFields[] {
  return raw
    .split(/END:VCARD/i)
    .filter((b) => /BEGIN:VCARD/i.test(b))
    .map((b) => {
      const pick = (re: RegExp) => (b.match(re)?.[1] || '').replace(/\\n/g, '\n').replace(/\\([,;\\])/g, '$1').trim();
      return {
        fullName: pick(/^FN[^:]*:(.*)$/im),
        phone: pick(/^TEL[^:]*:(.*)$/im),
        email: pick(/^EMAIL[^:]*:(.*)$/im),
        org: pick(/^ORG[^:]*:(.*)$/im),
        title: pick(/^TITLE[^:]*:(.*)$/im),
        website: pick(/^URL[^:]*:(.*)$/im),
        address: pick(/^ADR[^:]*:;;?([^;\r\n]*)/im) || pick(/^ADR[^:]*:(.*)$/im),
        note: pick(/^NOTE[^:]*:(.*)$/im),
      };
    })
    .filter((c) => Boolean(c.fullName || c.phone || c.email));
}

export interface MergeableContact {
  id: string;
  fullName: string;
  org: string;
  title: string;
  phone: string;
  email: string;
  address?: string;
  website?: string;
}

export function detectDuplicateScore(a: MergeableContact, b: MergeableContact): {likelyDuplicate: boolean; reasons: string[]} {
  const reasons: string[] = [];
  const nameA = a.fullName.trim().toLowerCase();
  const nameB = b.fullName.trim().toLowerCase();
  if (nameA && nameB && nameA === nameB) reasons.push('Exact name match');
  const emA = a.email.trim().toLowerCase();
  const emB = b.email.trim().toLowerCase();
  if (emA && emB && emA === emB) reasons.push('Identical email');
  const phA = a.phone.replace(/\D/g, '').slice(-8);
  const phB = b.phone.replace(/\D/g, '').slice(-8);
  if (phA.length >= 7 && phB.length >= 7 && phA === phB) reasons.push('Matching phone suffix');
  return {likelyDuplicate: reasons.length > 0, reasons};
}

export function mergeContactsNonDestructive(
  primary: MergeableContact,
  secondary: MergeableContact,
  choices: Partial<Record<'fullName' | 'org' | 'title' | 'phone' | 'email' | 'address' | 'website', 'primary' | 'secondary'>>,
): MergeableContact {
  const pick = (k: 'fullName' | 'org' | 'title' | 'phone' | 'email' | 'address' | 'website'): string => {
    const pref = choices[k];
    const pVal = (primary[k] || '').trim();
    const sVal = (secondary[k] || '').trim();
    if (pref === 'secondary') return sVal || pVal;
    return pVal || sVal;
  };
  return {
    id: `merged_${Date.now()}`,
    fullName: pick('fullName'),
    org: pick('org'),
    title: pick('title'),
    phone: pick('phone'),
    email: pick('email'),
    address: pick('address') || undefined,
    website: pick('website') || undefined,
  };
}

export function formatPhoneNumber(params: {
  rawNumber: string;
  iso2: string;
  separator: 'space' | 'hyphen' | 'dot' | 'none';
}): {
  ok: true;
  e164: string;
  internationalDisplay: string;
  nationalDigits: string;
  country: CallingCodeEntry;
  validStructure: boolean;
  note: string;
} | {ok: false; error: string} {
  const country = CALLING_CODES_DATASET.find((c) => c.iso2 === params.iso2) || CALLING_CODES_DATASET[0];
  let digits = params.rawNumber.replace(/\D/g, '');
  if (!digits) return {ok: false, error: 'Enter phone number digits.'};

  const dialDigits = country.dialCode.slice(1);
  if (params.rawNumber.trim().startsWith('+') && digits.startsWith(dialDigits) && digits.length > country.minDigits) {
    digits = digits.slice(dialDigits.length);
  } else if (digits.startsWith('0') && digits.length > country.minDigits) {
    digits = digits.slice(1);
  }

  const validLen = digits.length >= country.minDigits && digits.length <= country.maxDigits;
  const sepChar = params.separator === 'space' ? ' ' : params.separator === 'hyphen' ? '-' : params.separator === 'dot' ? '.' : '';

  const chunks: string[] = [];
  let cursor = 0;
  for (const size of country.groupPattern) {
    if (cursor >= digits.length) break;
    chunks.push(digits.slice(cursor, cursor + size));
    cursor += size;
  }
  if (cursor < digits.length) chunks.push(digits.slice(cursor));

  const nationalFormatted = chunks.join(sepChar);
  const e164 = `${country.dialCode}${digits}`;
  const internationalDisplay = sepChar ? `${country.dialCode}${sepChar}${nationalFormatted}` : e164;

  return {
    ok: true,
    e164,
    internationalDisplay,
    nationalDigits: digits,
    country,
    validStructure: validLen && (dialDigits.length + digits.length <= 15),
    note: validLen
      ? `Matches expected ${country.country} national length (${country.minDigits}–${country.maxDigits} digits). Formatting does not verify active service.`
      : `Expected ${country.minDigits}–${country.maxDigits} national digits for ${country.country}; received ${digits.length}.`,
  };
}

const DOMAIN_TYPO_MAP: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'hotmal.com': 'hotmail.com',
  'hotnail.com': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'iclod.com': 'icloud.com',
};

export function validateEmailSyntax(raw: string, allowInternationalIdn = true): {
  valid: boolean;
  localPart: string;
  domain: string;
  issues: string[];
  suggestion?: string;
} {
  const email = raw.trim();
  const issues: string[] = [];
  if (!email) return {valid: false, localPart: '', domain: '', issues: ['Email address is empty.']};
  if (/\s/.test(email)) issues.push('Email cannot contain whitespace characters.');

  const atParts = email.split('@');
  if (atParts.length !== 2) {
    issues.push('Email must contain exactly one "@" separator.');
    return {valid: false, localPart: atParts[0] || '', domain: atParts[1] || '', issues};
  }
  const [localPart, domain] = atParts;

  if (!localPart) issues.push('Local part before "@" is empty.');
  else {
    if (localPart.length > 64) issues.push('Local part exceeds 64-character limit.');
    if (localPart.startsWith('.') || localPart.endsWith('.')) issues.push('Local part cannot start or end with a dot.');
    if (localPart.includes('..')) issues.push('Local part cannot contain consecutive dots ("..").');
    const localRe = allowInternationalIdn
      ? /^[\p{L}\p{M}\p{N}!#$%&'*+/=?^_`{|}~.-]+$/u
      : /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~.-]+$/;
    if (!localRe.test(localPart)) issues.push('Local part contains invalid characters.');
  }

  if (!domain) issues.push('Domain part after "@" is empty.');
  else {
    if (domain.length > 253) issues.push('Domain exceeds 253 characters.');
    if (!domain.includes('.')) issues.push('Domain must include a top-level domain dot (e.g. example.com).');
    if (domain.startsWith('.') || domain.endsWith('.')) issues.push('Domain cannot start or end with a dot.');
    const labels = domain.split('.');
    for (const lbl of labels) {
      if (!lbl || lbl.length > 63) {
        issues.push(`Domain label "${lbl || '(empty)'}" has invalid length.`);
        break;
      }
      if (lbl.startsWith('-') || lbl.endsWith('-')) {
        issues.push(`Domain label "${lbl}" cannot start or end with a hyphen.`);
        break;
      }
      const lblRe = allowInternationalIdn ? /^[\p{L}\p{M}\p{N}-]+$/u : /^[a-zA-Z0-9-]+$/;
      if (!lblRe.test(lbl)) {
        issues.push(`Domain label "${lbl}" contains unsupported characters.`);
        break;
      }
    }
    const tld = labels[labels.length - 1];
    if (tld && tld.length < 2) issues.push('Top-level domain should be at least 2 characters.');
  }

  const typoFix = DOMAIN_TYPO_MAP[domain.toLowerCase()];
  return {
    valid: issues.length === 0,
    localPart,
    domain,
    issues,
    suggestion: typoFix ? `${localPart}@${typoFix}` : undefined,
  };
}

// Standard GSM 03.38 7-bit basic character set + extension table (each ext char consumes 2 septets via ESC)
const GSM7_BASIC = new Set(
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ ÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà'.split(''),
);
const GSM7_EXT = new Set('^{}\\[~]|€'.split(''));

export function analyzeSmsSegments(text: string, mode: 'auto' | 'gsm7' | 'unicode' = 'auto'): {
  detectedEncoding: 'GSM-7' | 'UCS-2 (Unicode)';
  appliedEncoding: 'GSM-7' | 'UCS-2 (Unicode)';
  characters: number;
  words: number;
  lines: number;
  septetsOrUnits: number;
  segments: number;
  singleSegmentLimit: number;
  multiSegmentLimit: number;
  remainingInCurrentSegment: number;
  nonGsmChars: string[];
} {
  const chars = Array.from(text);
  const nonGsmChars: string[] = [];
  let gsmSeptets = 0;

  for (const ch of chars) {
    if (GSM7_BASIC.has(ch)) gsmSeptets += 1;
    else if (GSM7_EXT.has(ch)) gsmSeptets += 2;
    else {
      if (!nonGsmChars.includes(ch)) nonGsmChars.push(ch);
    }
  }

  const detectedEncoding: 'GSM-7' | 'UCS-2 (Unicode)' = nonGsmChars.length > 0 ? 'UCS-2 (Unicode)' : 'GSM-7';
  const appliedEncoding: 'GSM-7' | 'UCS-2 (Unicode)' =
    mode === 'auto' ? detectedEncoding : mode === 'unicode' ? 'UCS-2 (Unicode)' : 'GSM-7';

  const units = appliedEncoding === 'GSM-7' ? gsmSeptets + nonGsmChars.length : text.length;
  const singleLimit = appliedEncoding === 'GSM-7' ? 160 : 70;
  const multiLimit = appliedEncoding === 'GSM-7' ? 153 : 67;

  let segments = 1;
  let remaining = singleLimit - units;
  if (units === 0) {
    segments = 0;
    remaining = singleLimit;
  } else if (units > singleLimit) {
    segments = Math.ceil(units / multiLimit);
    remaining = segments * multiLimit - units;
  }

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const lines = text ? text.split(/\r?\n/).length : 0;

  return {
    detectedEncoding,
    appliedEncoding,
    characters: chars.length,
    words,
    lines,
    septetsOrUnits: units,
    segments,
    singleSegmentLimit: singleLimit,
    multiSegmentLimit: multiLimit,
    remainingInCurrentSegment: remaining,
    nonGsmChars,
  };
}

export function formatHashtags(rawInput: string, style: 'camel' | 'lower' | 'preserve' = 'camel'): string[] {
  const tokens = rawInput
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const out: string[] = [];

  for (const tok of tokens) {
    const cleanLead = tok.replace(/^#+/, '').trim();
    const words = cleanLead
      .split(/\s+/)
      .map((w) => w.replace(/[^\p{L}\p{M}\p{N}_]/gu, ''))
      .filter(Boolean);
    if (!words.length) continue;

    let body = '';
    if (style === 'lower') {
      body = words.join('').toLowerCase();
    } else if (style === 'camel') {
      body = words
        .map((w, idx) => (idx === 0 ? w.charAt(0).toLowerCase() + w.slice(1) : w.charAt(0).toUpperCase() + w.slice(1)))
        .join('');
    } else {
      body = words.join('');
    }

    const tag = `#${body}`;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}
