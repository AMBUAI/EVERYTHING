import {dbPut} from '../storage/db';

export function makeB14Id(prefix: string): string {
  const arr = new Uint32Array(2);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    arr[0] = Date.now() >>> 0;
    arr[1] = (Date.now() * 31) >>> 0;
  }
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}_${arr[1].toString(36)}`;
}

export function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export function escCsvCell(value: string | number | boolean | null | undefined): string {
  const s = String(value ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildCsv(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
  return [
    headers.map(escCsvCell).join(','),
    ...rows.map((r) => r.map(escCsvCell).join(',')),
  ].join('\n');
}

export function escHtml(s: string): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildIcsEvent(params: {
  title: string;
  dateYmd: string;
  startTimeHm?: string;
  durationMinutes?: number;
  location?: string;
  description?: string;
  prodId?: string;
}): string {
  const cleanDate = params.dateYmd.replace(/-/g, '');
  const hm = (params.startTimeHm || '09:00').replace(':', '').padEnd(4, '0').slice(0, 4);
  const startDt = new Date(`${params.dateYmd}T${hm.slice(0, 2)}:${hm.slice(2, 4)}:00`);
  const endDt = Number.isNaN(startDt.getTime())
    ? null
    : new Date(startDt.getTime() + Math.max(15, params.durationMinutes ?? 60) * 60000);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const endStr = endDt
    ? `${endDt.getFullYear()}${pad2(endDt.getMonth() + 1)}${pad2(endDt.getDate())}T${pad2(endDt.getHours())}${pad2(endDt.getMinutes())}00`
    : `${cleanDate}T${hm}00`;
  const cleanText = (v: string | undefined) => (v || '').replace(/[\r\n]+/g, ' ').replace(/([,;\\])/g, '\\$1');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${params.prodId || '-//EVERYTHING//SuiteCalendar//EN'}`,
    'BEGIN:VEVENT',
    `UID:${makeB14Id('ics')}@everything.local`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART:${cleanDate}T${hm}00`,
    `DTEND:${endStr}`,
    `SUMMARY:${cleanText(params.title)}`,
    params.location ? `LOCATION:${cleanText(params.location)}` : '',
    params.description ? `DESCRIPTION:${cleanText(params.description)}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
}

export async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function readFileAsDataUrlSafe(file: File, maxBytes = 2 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`File "${file.name}" exceeds ${(maxBytes / (1024 * 1024)).toFixed(1)} MB limit.`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export async function createSharedReminderB14(params: {
  title: string;
  description: string;
  date: string;
  time?: string;
  repeat?: 'none' | 'daily' | 'weekly' | 'monthly';
}): Promise<void> {
  await dbPut('toolState', {
    id: makeB14Id('rem'),
    kind: 'b4_reminder',
    title: params.title,
    description: params.description,
    date: params.date,
    time: params.time || '09:00',
    repeat: params.repeat || 'none',
    completed: false,
  });
}

export function daysBetweenYmd(startYmd: string, endYmd: string): number {
  const s = new Date(`${startYmd}T00:00:00Z`).getTime();
  const e = new Date(`${endYmd}T00:00:00Z`).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 0;
  return Math.round((e - s) / 86400000);
}
