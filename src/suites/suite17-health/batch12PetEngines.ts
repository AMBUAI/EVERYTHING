import Decimal from 'decimal.js';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {dbGetAll, dbPut} from '../../storage/db';

export function makeB12Id(prefix: string): string {
  const arr = new Uint32Array(2);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  }
  return `${prefix}_${Date.now()}_${arr[0].toString(36)}${arr[1].toString(36)}`;
}

export function todayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function sanitizeAsciiPdf(text: string): string {
  return text.replace(/[^\x20-\x7E\n\r\t]/g, '?');
}

export function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
}

export async function readFileAsDataUrlSafe(file: File, maxBytes = 2 * 1024 * 1024): Promise<string> {
  if (file.size > maxBytes) {
    throw new Error(`File "${file.name}" exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB local attachment limit.`);
  }
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export interface PetProfile {
  id: string;
  kind: 'b12_pet_profile';
  name: string;
  species: string;
  breed: string;
  birthDate: string;
  estimatedAge?: string;
  colourFeatures?: string;
  adoptionDate?: string;
  sex: string;
  microchipId: string;
  allergies: string;
  vetClinic: string;
  vetPhone: string;
  emergencyContact: string;
  notes: string;
  photoDataUrl?: string;
  createdAt: number;
}

export interface PetFeedingScheduleItem {
  id: string;
  kind: 'b12_pet_feeding';
  petId: string;
  mealName: string;
  timeHm: string;
  foodType: string;
  portion: string;
  notes: string;
  lastFedDate?: string;
  history: Array<{dateYmd: string; timeHm: string; note: string}>;
}

export interface PetFoodInventoryItem {
  id: string;
  kind: 'b12_pet_food_inv';
  petId: string;
  itemName: string;
  brand: string;
  foodType?: string;
  quantity: number;
  unit: string;
  lowThreshold: number;
  purchaseDateYmd?: string;
  expiryYmd: string;
  purchasePrice: string;
  currency: string;
  storageSpot: string;
}

export interface PetFoodExpenseItem {
  id: string;
  kind: 'b12_pet_food_exp';
  petId: string;
  dateYmd: string;
  vendor: string;
  itemName: string;
  quantity?: string;
  amount: string;
  currency: string;
  syncedToExpenses?: boolean;
  notes: string;
}

export interface PetWeightEntry {
  id: string;
  kind: 'b12_pet_weight';
  petId: string;
  dateYmd: string;
  weight: number;
  unit: 'kg' | 'lb';
  notes: string;
}

export interface PetVaccinationItem {
  id: string;
  kind: 'b12_pet_vaccine';
  petId: string;
  vaccineName: string;
  administeredYmd: string;
  nextDueYmd: string;
  batchNumber: string;
  clinic: string;
  sourceStatus: 'Owner-Entered' | 'Vet-Provided';
  attachmentName?: string;
  attachmentDataUrl?: string;
  notes: string;
}

export interface PetMedicationItem {
  id: string;
  kind: 'b12_pet_med';
  petId: string;
  medName: string;
  prescribedInstruction: string;
  scheduleTimeHm: string;
  startYmd: string;
  endYmd: string;
  active: boolean;
  adminLog: Array<{timestampIso: string; status: 'Given' | 'Missed'; note: string}>;
}

export interface PetVetVisitItem {
  id: string;
  kind: 'b12_pet_vet';
  petId: string;
  visitYmd: string;
  clinicName: string;
  veterinarian?: string;
  reason: string;
  summary: string;
  followUpYmd: string;
  attachmentName?: string;
  attachmentDataUrl?: string;
}

export interface PetDocumentItem {
  id: string;
  kind: 'b12_pet_doc';
  petId: string;
  title: string;
  category:
    | 'Vaccination Certificate'
    | 'Lab Report'
    | 'Prescription'
    | 'Adoption Document'
    | 'Insurance Document'
    | 'Travel Document'
    | 'Microchip Record'
    | 'Vet Receipt'
    | 'Other';
  docDateYmd: string;
  tags: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  notes: string;
}

export interface PetGroomingItem {
  id: string;
  kind: 'b12_pet_groom';
  petId: string;
  taskName: string;
  intervalDays: number;
  lastDoneYmd: string;
  nextDueYmd: string;
  history: string[];
  notes: string;
}

export interface PetHygieneLogItem {
  id: string;
  kind: 'b12_pet_hygiene';
  petId: string;
  dateYmd: string;
  category: string;
  notes: string;
  photoDataUrl?: string;
}

export interface PetExerciseLogItem {
  id: string;
  kind: 'b12_pet_exercise';
  petId: string;
  dateYmd: string;
  timeHm?: string;
  activityType: string;
  durationMin: number;
  distanceKm?: number;
  notes: string;
}

export interface PetWalkLogItem {
  id: string;
  kind: 'b12_pet_walk';
  petId: string;
  dateYmd: string;
  startHm: string;
  endHm: string;
  durationMin: number;
  distanceKm: number;
  routeNotes?: string;
  gpsLabel?: string;
  weatherNote: string;
  behaviourNote: string;
}

export interface PetTrainingLogItem {
  id: string;
  kind: 'b12_pet_training_log';
  petId: string;
  dateYmd: string;
  category: string;
  durationMin: number;
  cuesPractised: string;
  result?: string;
  rewardNotes?: string;
  notes: string;
}

export interface PetTrainingSkillItem {
  id: string;
  kind: 'b12_pet_skill';
  petId: string;
  skillName: string;
  stage: 'Not Started' | 'Learning' | 'Practising' | 'Learned';
  masteryCriteria: string;
  sessionsCount: number;
  milestoneNote: string;
}

export interface PetBehaviourLogItem {
  id: string;
  kind: 'b12_pet_behaviour';
  petId: string;
  dateYmd: string;
  timeHm: string;
  category: string;
  description?: string;
  trigger: string;
  context: string;
  outcome: string;
  mediaName?: string;
  mediaDataUrl?: string;
}

export interface PetSleepLogItem {
  id: string;
  kind: 'b12_pet_sleep';
  petId: string;
  dateYmd: string;
  sleepType: 'Night Sleep' | 'Daytime Nap';
  startHm: string;
  endHm: string;
  durationHours: number;
  notes: string;
}

export interface PetWaterLogItem {
  id: string;
  kind: 'b12_pet_water';
  petId: string;
  dateYmd: string;
  timeHm: string;
  amount: number;
  unit: 'mL' | 'L' | 'fl oz' | 'cups';
  amountMl: number;
  notes: string;
}

export interface PetAccessoryItem {
  id: string;
  kind: 'b12_pet_accessory';
  petId: string;
  name: string;
  category: 'Collar' | 'Harness' | 'Leash' | 'Crate' | 'Carrier' | 'Toy' | 'Other';
  sizeSpec: string;
  condition: 'Good' | 'Wear Noted' | 'Replace Soon';
  storageLocation?: string;
  safetyCheckedYmd: string;
  purchaseYmd: string;
  notes: string;
}

export interface PetInsuranceItem {
  id: string;
  kind: 'b12_pet_insurance';
  petId: string;
  provider: string;
  policyNumber: string;
  coverageSummary: string;
  startYmd?: string;
  renewalYmd: string;
  premiumAmount: string;
  contactDetails?: string;
  claimsLog: Array<{dateYmd: string; reason: string; amount: string; status: string}>;
  attachmentName?: string;
  attachmentDataUrl?: string;
}

export interface PetBoardingPlanItem {
  id: string;
  kind: 'b12_pet_boarding';
  petId: string;
  facilityOrSitter: string;
  contactPhone: string;
  emergencyContact?: string;
  feedingInstructions?: string;
  startYmd: string;
  endYmd: string;
  checklist: Array<{id: string; label: string; done: boolean}>;
  notes: string;
}

export interface PetTravelChecklistItem {
  id: string;
  kind: 'b12_pet_travel';
  petId: string;
  tripTitle: string;
  destination: string;
  travelDateYmd: string;
  carrierInfo?: string;
  verificationNotes?: string;
  items: Array<{id: string; label: string; checked: boolean; note: string}>;
}

export interface PetMilestoneEvent {
  id: string;
  kind: 'b12_pet_milestone';
  petId: string;
  title: string;
  dateYmd: string;
  category: 'Celebration' | 'Milestone' | 'Reminder';
  notes: string;
}

export function convertPetWeight(value: number, from: 'kg' | 'lb', to: 'kg' | 'lb'): number {
  if (!Number.isFinite(value)) return 0;
  if (from === to) return Number(value.toFixed(2));
  const kg = from === 'kg' ? value : value * 0.45359237;
  const out = to === 'kg' ? kg : kg / 0.45359237;
  return Number(out.toFixed(2));
}

export function convertPetWaterToMl(amount: number, unit: 'mL' | 'L' | 'fl oz' | 'cups'): number {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  switch (unit) {
    case 'mL': return Math.round(amount);
    case 'L': return Math.round(amount * 1000);
    case 'fl oz': return Math.round(amount * 29.5735);
    case 'cups': return Math.round(amount * 236.588);
  }
}

export function computeDurationMinutesHm(startHm: string, endHm: string): number {
  const [sh, sm] = startHm.split(':').map(Number);
  const [eh, em] = endHm.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => !Number.isFinite(n))) return 0;
  let diff = (eh * 60 + em) - (sh * 60 + sm);
  if (diff < 0) diff += 24 * 60;
  return diff;
}

export function computeNextDueDateYmd(lastYmd: string, intervalDays: number): string {
  const dt = new Date(`${lastYmd}T00:00:00Z`);
  if (Number.isNaN(dt.getTime()) || !Number.isFinite(intervalDays)) return '';
  dt.setUTCDate(dt.getUTCDate() + Math.max(1, Math.round(intervalDays)));
  return dt.toISOString().slice(0, 10);
}

export function analysePetFoodInventory(
  items: PetFoodInventoryItem[],
  refYmd = todayYmd()
): {
  expired: PetFoodInventoryItem[];
  expiringSoon: PetFoodInventoryItem[];
  lowStock: PetFoodInventoryItem[];
  healthy: PetFoodInventoryItem[];
} {
  const refMs = Date.parse(`${refYmd}T00:00:00Z`);
  const soonLimitMs = refMs + 14 * 86400000;
  const expired: PetFoodInventoryItem[] = [];
  const expiringSoon: PetFoodInventoryItem[] = [];
  const lowStock: PetFoodInventoryItem[] = [];
  const healthy: PetFoodInventoryItem[] = [];

  for (const item of items) {
    const expMs = item.expiryYmd ? Date.parse(`${item.expiryYmd}T00:00:00Z`) : NaN;
    let flagged = false;
    if (Number.isFinite(expMs)) {
      if (expMs < refMs) {
        expired.push(item);
        flagged = true;
      } else if (expMs <= soonLimitMs) {
        expiringSoon.push(item);
        flagged = true;
      }
    }
    if (item.quantity <= item.lowThreshold) {
      lowStock.push(item);
      flagged = true;
    }
    if (!flagged) {
      healthy.push(item);
    }
  }
  return {expired, expiringSoon, lowStock, healthy};
}

export function summarizePetFoodExpenses(
  expenses: PetFoodExpenseItem[],
  monthYm: string,
  yearStr: string
): {
  byCurrencyMonth: Record<string, string>;
  byCurrencyYear: Record<string, string>;
  byCurrencyAll: Record<string, string>;
} {
  const monthMap: Record<string, Decimal> = {};
  const yearMap: Record<string, Decimal> = {};
  const allMap: Record<string, Decimal> = {};

  for (const e of expenses) {
    const cur = (e.currency || 'USD').toUpperCase();
    let val = new Decimal(0);
    try {
      val = new Decimal(e.amount || '0');
    } catch {
      val = new Decimal(0);
    }
    allMap[cur] = (allMap[cur] || new Decimal(0)).plus(val);
    if (e.dateYmd.startsWith(yearStr)) {
      yearMap[cur] = (yearMap[cur] || new Decimal(0)).plus(val);
    }
    if (e.dateYmd.startsWith(monthYm)) {
      monthMap[cur] = (monthMap[cur] || new Decimal(0)).plus(val);
    }
  }

  const formatMap = (m: Record<string, Decimal>) =>
    Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.toFixed(2)]));

  return {
    byCurrencyMonth: formatMap(monthMap),
    byCurrencyYear: formatMap(yearMap),
    byCurrencyAll: formatMap(allMap),
  };
}

export function buildSimpleIcs(title: string, dateYmd: string, timeHm = '09:00', desc = ''): string {
  const cleanDate = dateYmd.replace(/-/g, '');
  const cleanTime = `${timeHm.replace(':', '').padEnd(4, '0')}00`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EVERYTHING//PetCare//EN',
    'BEGIN:VEVENT',
    `UID:${makeB12Id('ics')}@everything.local`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART:${cleanDate}T${cleanTime}`,
    `SUMMARY:${title.replace(/[\r\n]/g, ' ')}`,
    `DESCRIPTION:${desc.replace(/[\r\n]/g, ' ')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export async function createSharedReminder(params: {
  title: string;
  description: string;
  date: string;
  time?: string;
  repeat?: 'none' | 'daily' | 'weekly' | 'monthly';
}): Promise<void> {
  await dbPut('toolState', {
    id: makeB12Id('rem'),
    kind: 'b4_reminder',
    title: params.title,
    description: params.description,
    date: params.date,
    time: params.time || '09:00',
    repeat: params.repeat || 'none',
    completed: false,
  });
}

export async function createSharedBirthday(name: string, birthDate: string): Promise<void> {
  await dbPut('toolState', {
    id: makeB12Id('bday'),
    kind: 'b4_birthday',
    name,
    birthDate,
    notifyEnabled: true,
  });
}

export async function pushSharedExpense(params: {
  dateYmd: string;
  category: string;
  amount: number;
  method?: string;
  description: string;
}): Promise<void> {
  await dbPut('finance', {
    id: makeB12Id('exp'),
    kind: 'b5_expense',
    dateYmd: params.dateYmd,
    category: params.category,
    amount: Number(params.amount.toFixed(2)),
    method: params.method || 'Card',
    description: params.description,
  });
}

export async function loadPetProfiles(): Promise<PetProfile[]> {
  const all = await dbGetAll<PetProfile>('toolState');
  return all.filter((x) => x.kind === 'b12_pet_profile').sort((a, b) => a.name.localeCompare(b.name));
}

export async function exportSimpleStructuredPdf(
  title: string,
  subtitle: string,
  sections: Array<{heading: string; lines: string[]}>
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([595, 842]);
  let y = 795;

  const ensureSpace = (needed: number) => {
    if (y - needed < 50) {
      page = doc.addPage([595, 842]);
      y = 795;
    }
  };

  page.drawText(sanitizeAsciiPdf(title), {x: 42, y, size: 17, font: fontBold, color: rgb(0.08, 0.14, 0.28)});
  y -= 18;
  page.drawText(sanitizeAsciiPdf(subtitle), {x: 42, y, size: 9.5, font: fontReg, color: rgb(0.35, 0.4, 0.48)});
  y -= 24;

  for (const sec of sections) {
    ensureSpace(34);
    page.drawText(sanitizeAsciiPdf(sec.heading), {x: 42, y, size: 12, font: fontBold, color: rgb(0.12, 0.25, 0.45)});
    y -= 16;
    for (const rawLine of sec.lines) {
      const clean = sanitizeAsciiPdf(rawLine);
      const chunks = clean.match(/.{1,88}(\s|$)/g) || [clean];
      for (const chunk of chunks) {
        ensureSpace(15);
        page.drawText(chunk.trim(), {x: 50, y, size: 10, font: fontReg, color: rgb(0.15, 0.18, 0.22)});
        y -= 14;
      }
    }
    y -= 8;
  }

  return doc.save();
}

export const PET_TRAVEL_AUTHORITIES = [
  {
    name: 'IATA Traveler\'s Pet Corner',
    url: 'https://www.iata.org/en/programs/cargo/live-animals/pets/',
    note: 'International carrier container & airline pet transport guidelines.',
  },
  {
    name: 'USDA APHIS Pet Travel',
    url: 'https://www.aphis.usda.gov/pet-travel',
    note: 'Official US interstate and international pet import/export requirements.',
  },
  {
    name: 'UK GOV Bringing Your Pet to Great Britain',
    url: 'https://www.gov.uk/bring-pet-to-great-britain',
    note: 'Official Great Britain microchip, rabies vaccine, and tapeworm guidance.',
  },
  {
    name: 'European Commission Non-Commercial Pet Movement',
    url: 'https://food.ec.europa.eu/animals/movement-pets_en',
    note: 'Official EU pet passport, ISO microchip, and rabies rules.',
  },
] as const;
