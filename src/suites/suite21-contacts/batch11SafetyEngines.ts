import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';

// ============================================================================
// Batch 11 Suite 43 Engines — Verified Emergency Numbers, First Aid Reference,
// Preparedness Checklists, Inventory Analyser, Sanitized Links, PDF Pack Export
// ============================================================================

export interface EmergencyNumberEntry {
  country: string;
  iso: string;
  general: string;
  police: string;
  ambulance: string;
  fire: string;
  notes?: string;
  source: string;
}

export const EMERGENCY_NUMBERS: EmergencyNumberEntry[] = [
  {country: 'United States', iso: 'US', general: '911', police: '911', ambulance: '911', fire: '911', notes: 'Text-to-911 available in many counties.', source: 'FCC / 911.gov'},
  {country: 'Canada', iso: 'CA', general: '911', police: '911', ambulance: '911', fire: '911', source: 'CRTC Canada'},
  {country: 'United Kingdom', iso: 'GB', general: '999 / 112', police: '999 / 112', ambulance: '999 / 112', fire: '999 / 112', notes: '101 non-emergency police; 111 NHS non-emergency.', source: 'UK Government'},
  {country: 'Ireland', iso: 'IE', general: '112 / 999', police: '112 / 999', ambulance: '112 / 999', fire: '112 / 999', source: 'ECAS / Gov.ie'},
  {country: 'European Union (All 27 Member States)', iso: 'EU', general: '112', police: '112', ambulance: '112', fire: '112', notes: '112 works free across all EU mobile & fixed networks.', source: 'European Commission 112'},
  {country: 'France', iso: 'FR', general: '112', police: '17', ambulance: '15 (SAMU)', fire: '18', source: 'Service-Public.fr'},
  {country: 'Germany', iso: 'DE', general: '112', police: '110', ambulance: '112', fire: '112', source: 'Federal Ministry of Interior'},
  {country: 'Spain', iso: 'ES', general: '112', police: '091 / 092', ambulance: '061 / 112', fire: '080 / 112', source: 'Ministerio del Interior'},
  {country: 'Italy', iso: 'IT', general: '112', police: '112 / 113', ambulance: '118 / 112', fire: '115 / 112', source: 'Ministero dell Interno'},
  {country: 'Netherlands', iso: 'NL', general: '112', police: '112', ambulance: '112', fire: '112', source: 'Rijksoverheid.nl'},
  {country: 'Belgium', iso: 'BE', general: '112', police: '101 / 112', ambulance: '112', fire: '112', source: '112.be'},
  {country: 'Portugal', iso: 'PT', general: '112', police: '112', ambulance: '112', fire: '112', source: '112.pt'},
  {country: 'Austria', iso: 'AT', general: '112', police: '133', ambulance: '144', fire: '122', source: 'oesterreich.gv.at'},
  {country: 'Switzerland', iso: 'CH', general: '112', police: '117', ambulance: '144', fire: '118', source: 'ch.ch'},
  {country: 'Sweden', iso: 'SE', general: '112', police: '112', ambulance: '112', fire: '112', source: 'SOS Alarm'},
  {country: 'Norway', iso: 'NO', general: '112 / 113', police: '112', ambulance: '113', fire: '110', source: 'Regjeringen.no'},
  {country: 'Denmark', iso: 'DK', general: '112', police: '112', ambulance: '112', fire: '112', source: 'Politi.dk'},
  {country: 'Finland', iso: 'FI', general: '112', police: '112', ambulance: '112', fire: '112', source: '112 Suomi'},
  {country: 'Poland', iso: 'PL', general: '112', police: '997', ambulance: '999', fire: '998', source: 'Gov.pl'},
  {country: 'Czechia', iso: 'CZ', general: '112', police: '158', ambulance: '155', fire: '150', source: 'MVCR.cz'},
  {country: 'Greece', iso: 'GR', general: '112', police: '100', ambulance: '166', fire: '199', source: 'Civil Protection GR'},
  {country: 'India', iso: 'IN', general: '112', police: '100 / 112', ambulance: '108 / 102 / 112', fire: '101 / 112', notes: 'ERSS 112 integrates Police, Fire & Health nationwide.', source: 'MHA India ERSS'},
  {country: 'Japan', iso: 'JP', general: '110 / 119', police: '110', ambulance: '119', fire: '119', notes: '110 Police; 119 Fire & Ambulance.', source: 'FDMA / NPA Japan'},
  {country: 'Australia', iso: 'AU', general: '000', police: '000', ambulance: '000', fire: '000', notes: '112 works on GSM mobile; 106 text relay.', source: 'Triple Zero AU'},
  {country: 'New Zealand', iso: 'NZ', general: '111', police: '111', ambulance: '111', fire: '111', source: 'NZ Police'},
  {country: 'Singapore', iso: 'SG', general: '999 / 995', police: '999', ambulance: '995', fire: '995', source: 'SPF / SCDF'},
  {country: 'United Arab Emirates', iso: 'AE', general: '999', police: '999', ambulance: '998', fire: '997', source: 'UAE Government Portal'},
  {country: 'Saudi Arabia', iso: 'SA', general: '911 (Makkah/Riyadh/Eastern)', police: '999', ambulance: '997', fire: '998', notes: 'Unified 911 expanding across provinces.', source: 'Gov.sa'},
  {country: 'South Korea', iso: 'KR', general: '112 / 119', police: '112', ambulance: '119', fire: '119', source: 'Korea NFA / KNPA'},
  {country: 'China (Mainland)', iso: 'CN', general: '110 / 120 / 119', police: '110', ambulance: '120', fire: '119', source: 'Gov.cn'},
  {country: 'Malaysia', iso: 'MY', general: '999', police: '999', ambulance: '999', fire: '999', source: 'MERS 999'},
  {country: 'Indonesia', iso: 'ID', general: '112', police: '110', ambulance: '118 / 119', fire: '113', source: 'Kominfo RI'},
  {country: 'Thailand', iso: 'TH', general: '191 / 1669', police: '191', ambulance: '1669', fire: '199', notes: 'Tourist Police 1155.', source: 'NIEM Thailand'},
  {country: 'Philippines', iso: 'PH', general: '911', police: '911', ambulance: '911', fire: '911', source: 'DILG 911'},
  {country: 'Brazil', iso: 'BR', general: '190 / 192 / 193', police: '190', ambulance: '192 (SAMU)', fire: '193', source: 'Gov.br'},
  {country: 'Mexico', iso: 'MX', general: '911', police: '911', ambulance: '911', fire: '911', source: 'Gob.mx'},
  {country: 'Argentina', iso: 'AR', general: '911', police: '911 / 101', ambulance: '107', fire: '100', source: 'Argentina.gob.ar'},
  {country: 'South Africa', iso: 'ZA', general: '112 (mobile) / 10111', police: '10111', ambulance: '10177', fire: '10177 / local', source: 'Gov.za'},
  {country: 'Turkey', iso: 'TR', general: '112', police: '112', ambulance: '112', fire: '112', source: '112 Acil TR'},
  {country: 'Egypt', iso: 'EG', general: '122 / 123', police: '122', ambulance: '123', fire: '180', source: 'Egypt Govt Directory'},
  {country: 'Nigeria', iso: 'NG', general: '112', police: '112 / 199', ambulance: '112', fire: '112', source: 'NCC 112'},
  {country: 'Kenya', iso: 'KE', general: '999 / 112 / 911', police: '999 / 112', ambulance: '999 / 112', fire: '999 / 112', source: 'National Police KE'},
  {country: 'Israel', iso: 'IL', general: '100 / 101 / 102', police: '100', ambulance: '101 (MDA)', fire: '102', source: 'Gov.il'},
  {country: 'Taiwan', iso: 'TW', general: '110 / 119', police: '110', ambulance: '119', fire: '119', source: 'NFA Taiwan'},
  {country: 'Hong Kong', iso: 'HK', general: '999', police: '999', ambulance: '999', fire: '999', notes: '112 mobile fallback.', source: 'HKPF'},
];

export function lookupEmergencyNumbers(query: string): EmergencyNumberEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return EMERGENCY_NUMBERS;
  return EMERGENCY_NUMBERS.filter(
    (e) =>
      e.country.toLowerCase().includes(q) ||
      e.iso.toLowerCase() === q ||
      e.general.toLowerCase().includes(q)
  );
}

export interface FirstAidGuideEntry {
  id: string;
  title: string;
  severityBanner: string;
  lastReviewed: string;
  steps: string[];
  doNot: string[];
}

export const FIRST_AID_GUIDES: FirstAidGuideEntry[] = [
  {
    id: 'bleeding',
    title: 'Severe External Bleeding',
    severityBanner: 'Call local emergency services immediately if bleeding is spurting, won’t stop, or involves deep wounds.',
    lastReviewed: '2026-10',
    steps: [
      'Ensure scene safety and put on disposable gloves if available.',
      'Apply firm, direct continuous pressure on the wound using a clean cloth or sterile dressing.',
      'If blood soaks through, add more pads on top without removing the first dressing.',
      'Help the person lie down and keep them warm while awaiting responders.',
    ],
    doNot: [
      'Do NOT remove an impaled object; pad around it instead.',
      'Do NOT apply an improvised tourniquet unless trained and facing uncontrolled life-threatening limb bleeding.',
    ],
  },
  {
    id: 'burns',
    title: 'Thermal Burns',
    severityBanner: 'Call emergency services for large burns, airway/face/hand/joint burns, chemical or electrical burns.',
    lastReviewed: '2026-10',
    steps: [
      'Move away from heat source safely.',
      'Cool the burn under cool or lukewarm running water for at least 20 minutes.',
      'Gently remove tight rings/watches near the area before swelling develops, unless stuck.',
      'Loosely cover with clean cling film or sterile non-fluffy dressing.',
    ],
    doNot: [
      'Do NOT apply ice, butter, oil, toothpaste, or ointments.',
      'Do NOT burst blisters or peel stuck clothing.',
    ],
  },
  {
    id: 'choking',
    title: 'Choking (Responsive Adult/Child)',
    severityBanner: 'If the person cannot breathe, cough, or speak, call emergency services immediately.',
    lastReviewed: '2026-10',
    steps: [
      'If coughing forcefully, encourage them to keep coughing without hitting their back.',
      'If unable to cough/breathe: give up to 5 firm back blows between the shoulder blades with the heel of your hand.',
      'If obstruction persists, alternate with abdominal thrusts (Heimlich) only if trained and the person is not an infant or pregnant.',
      'If they become unresponsive, ease them to the ground, call emergency services, and begin CPR if trained.',
    ],
    doNot: [
      'Do NOT perform blind finger sweeps in the mouth.',
      'Do NOT give abdominal thrusts to infants under 1 year (follow infant back-blow/chest-thrust guidelines).',
    ],
  },
  {
    id: 'fracture',
    title: 'Suspected Fracture or Sprain',
    severityBanner: 'Call emergency services if bone protrudes, limb is deformed/numb/pale, or spine/neck/pelvis injury is suspected.',
    lastReviewed: '2026-10',
    steps: [
      'Keep the injured area completely still; support it above and below the injury with hands or padding.',
      'Apply a wrapped cold pack gently if swelling appears and there is no open fracture.',
      'Keep the person calm and still until medical assessment.',
    ],
    doNot: [
      'Do NOT try to realign or push a bone back into place.',
      'Do NOT move someone with suspected neck or spinal trauma unless in immediate danger.',
    ],
  },
  {
    id: 'fainting',
    title: 'Fainting / Dizziness',
    severityBanner: 'Call emergency services if the person does not wake within 1–2 minutes, fell hard, has chest pain, or is diabetic/pregnant.',
    lastReviewed: '2026-10',
    steps: [
      'Help the person lie flat on their back in a cool, airy area.',
      'If no head/neck/back injury is suspected, slightly elevate legs (~20–30 cm).',
      'Loosen tight collars/belts and monitor breathing until alert.',
    ],
    doNot: [
      'Do NOT splash water on their face or force them to stand immediately.',
      'Do NOT give food or drink until fully awake and steady.',
    ],
  },
  {
    id: 'seizure',
    title: 'Seizure Response',
    severityBanner: 'Call emergency services if the seizure lasts > 5 minutes, repeats without recovery, happens in water, or it is their first seizure.',
    lastReviewed: '2026-10',
    steps: [
      'Note the start time and clear sharp or hard objects nearby.',
      'Cushion the person’s head with a soft jacket or towel.',
      'Once convulsive movements stop, gently roll them onto their side (recovery position) and stay until fully alert.',
    ],
    doNot: [
      'Do NOT restrain movements.',
      'Do NOT put anything into the person’s mouth.',
    ],
  },
  {
    id: 'cpr',
    title: 'Unresponsive & Not Breathing (Adult CPR Overview)',
    severityBanner: 'Call emergency services on speakerphone and request an AED immediately.',
    lastReviewed: '2026-10',
    steps: [
      'Check responsiveness and normal breathing for no more than 10 seconds.',
      'Place heel of one hand in the centre of the chest, other hand on top.',
      'Push hard and fast (~5–6 cm depth, 100–120 compressions per minute), allowing full chest recoil.',
      'Follow AED voice prompts as soon as an AED arrives. Note: hands-on certified training is strongly recommended.',
    ],
    doNot: [
      'Do NOT delay calling emergency services to search for equipment yourself if bystanders can help.',
    ],
  },
];

export interface ChecklistTemplateItem {
  id: string;
  label: string;
  done: boolean;
  note: string;
}

export const PREPAREDNESS_TEMPLATES: Record<
  'fire' | 'earthquake' | 'flood' | 'cyclone' | 'outage' | 'travel',
  {title: string; banner: string; items: string[]}
> = {
  fire: {
    title: 'Fire Evacuation Checklist',
    banner: 'Safety Rule: Get out, stay out, and call local fire services. NEVER re-enter a burning or smoke-filled building.',
    items: [
      'Identify two clear exit routes from every sleeping room',
      'Designate outdoor household assembly point clear of driveways',
      'Test smoke & carbon monoxide alarms monthly',
      'Verify fire extinguisher location & pressure gauge',
      'Assign household responsibility for infants, elders & pets',
      'Keep keys and grab-bag documents near main exit (never lock deadbolts needing keys inside)',
    ],
  },
  earthquake: {
    title: 'Earthquake Preparedness Checklist',
    banner: 'During shaking: DROP, COVER under sturdy furniture, and HOLD ON. Stay away from glass and exterior walls.',
    items: [
      'Identify sturdy desk/table safe spots in each main room',
      'Secure tall bookcases, water heaters & heavy frames to wall studs',
      'Know location and wrench for gas/water main shutoff valves',
      'Keep sturdy shoes and torch beside every bed',
      'Prepare 72-hour household water, food & first-aid kit',
      'Plan out-of-area family check-in contact',
    ],
  },
  flood: {
    title: 'Flood Preparedness Planner',
    banner: 'Safety Rule: Turn Around, Don’t Drown. NEVER walk, swim, or drive through floodwater (moving water hides washed-out roads & live hazards).',
    items: [
      'Map high-ground evacuation routes away from rivers/low underpasses',
      'Seal birth certificates, IDs, deeds & insurance policies in waterproof pouches',
      'Elevate electronics, chemicals & utilities off basement/ground floors',
      'Verify sump pump backup battery & storm drain clearance',
      'Stage sandbags or flood barriers if property is flood-prone',
      'Monitor official national flood agency warnings continuously',
    ],
  },
  cyclone: {
    title: 'Cyclone & Severe Storm Preparedness Planner',
    banner: 'Advisory Note: This offline checklist helps you prepare. Always follow live advisories from your national weather service.',
    items: [
      'Inspect storm shutters / window boarding materials and roof ties',
      'Secure or bring indoors patio furniture, bins & loose yard items',
      'Charge phones, power banks, emergency radio & vehicle fuel ahead of landfall',
      'Confirm interior shelter room away from windows',
      'Waterproof essential documents & medications in resealable bags',
      'Confirm out-of-zone family check-in plan before cellular congestion',
    ],
  },
  outage: {
    title: 'Power Outage Preparedness Planner',
    banner: 'Safety Rule: Never run fuel generators, grills, or camp stoves indoors or in attached garages due to lethal carbon monoxide risk.',
    items: [
      'Inspect LED torches/lanterns and spare batteries',
      'Verify power banks are charged (>= 80% storage rotation)',
      'Store potable drinking water (at least 3L/person/day)',
      'Prepare battery/hand-crank weather radio',
      'Plan medication refrigeration / medical device backup power needs',
      'Check surge protectors and keep refrigerator/freezer closed during outage',
    ],
  },
  travel: {
    title: 'Travel Safety Checklist',
    banner: 'Verify destination emergency numbers (#1083) and embassy contacts before departure.',
    items: [
      'Save local Police / Fire / Ambulance numbers for destination',
      'Keep encrypted/offline copies of passport, visa & travel insurance',
      'Record accommodation address & local host contact offline',
      'Pack essential personal prescriptions in original labelled containers',
      'Share itinerary & expected arrival check-in times with trusted contact',
      'Verify roaming/eSIM and offline maps before arriving',
    ],
  },
};

export interface SupplyItem {
  id: string;
  name: string;
  category: string;
  qty: number;
  minTarget: number;
  expiryYmd: string;
  location: string;
}

export function analyseSupplyInventory(items: SupplyItem[], todayYmd = new Date().toISOString().slice(0, 10)) {
  const todayMs = new Date(`${todayYmd}T00:00:00Z`).getTime();
  const thirtyDaysMs = 30 * 86400000;

  const missing: SupplyItem[] = [];
  const lowStock: SupplyItem[] = [];
  const expired: SupplyItem[] = [];
  const expiringSoon: SupplyItem[] = [];

  for (const item of items) {
    if (item.qty <= 0) missing.push(item);
    else if (item.qty < item.minTarget) lowStock.push(item);

    if (item.expiryYmd && /^\d{4}-\d{2}-\d{2}$/.test(item.expiryYmd)) {
      const expMs = new Date(`${item.expiryYmd}T00:00:00Z`).getTime();
      if (expMs < todayMs) expired.push(item);
      else if (expMs - todayMs <= thirtyDaysMs) expiringSoon.push(item);
    }
  }

  return {
    totalItems: items.length,
    missing,
    lowStock,
    expired,
    expiringSoon,
    healthyCount: items.filter(
      (i) => i.qty >= i.minTarget && !expired.includes(i)
    ).length,
  };
}

export function sanitizeTelHref(phone: string): string | null {
  const clean = phone.trim().replace(/[^\d+*#().\-\s]/g, '');
  const digits = clean.replace(/\D/g, '');
  if (digits.length < 3 || digits.length > 20) return null;
  return `tel:${clean.replace(/\s+/g, '')}`;
}

export function sanitizeSmsHref(phone: string, body = ''): string | null {
  const clean = phone.trim().replace(/[^\d+().\-\s]/g, '');
  const digits = clean.replace(/\D/g, '');
  if (digits.length < 3 || digits.length > 20) return null;
  const trimmedBody = body.trim();
  return trimmedBody
    ? `sms:${clean.replace(/\s+/g, '')}?body=${encodeURIComponent(trimmedBody)}`
    : `sms:${clean.replace(/\s+/g, '')}`;
}

export function sanitizeMailtoHref(email: string, subject = ''): string | null {
  const clean = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return null;
  return subject
    ? `mailto:${clean}?subject=${encodeURIComponent(subject)}`
    : `mailto:${clean}`;
}

export function buildEmergencySmsText(opts: {
  presetTitle: string;
  customNote: string;
  coordsText?: string;
  contactName?: string;
}): string {
  const lines = [
    `[${opts.presetTitle}]`,
    opts.contactName ? `To: ${opts.contactName}` : '',
    opts.customNote.trim(),
    opts.coordsText ? `Last checked coordinates: ${opts.coordsText}` : '',
    `Timestamp (UTC): ${new Date().toISOString()}`,
  ].filter(Boolean);
  return lines.join('\n');
}

export function isVerificationStale(verifiedYmd: string, todayYmd = new Date().toISOString().slice(0, 10)): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(verifiedYmd)) return true;
  const v = new Date(`${verifiedYmd}T00:00:00Z`).getTime();
  const t = new Date(`${todayYmd}T00:00:00Z`).getTime();
  if (Number.isNaN(v) || Number.isNaN(t)) return true;
  return (t - v) / 86400000 > 365;
}

function asciiSafePdf(s: string): string {
  return s.replace(/[^\x20-\x7e]/g, '?');
}

export async function exportSafetyPackPdf(
  title: string,
  sections: Array<{heading: string; lines: string[]}>
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);

  let page = pdf.addPage([595, 842]);
  let y = 795;

  const ensureSpace = (needed: number) => {
    if (y - needed < 45) {
      page = pdf.addPage([595, 842]);
      y = 795;
    }
  };

  page.drawText(asciiSafePdf(title), {x: 42, y, size: 16, font: bold, color: rgb(0.06, 0.09, 0.16)});
  y -= 18;
  page.drawText(asciiSafePdf(`Generated offline: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`), {
    x: 42,
    y,
    size: 9,
    font: regular,
    color: rgb(0.4, 0.45, 0.52),
  });
  y -= 24;

  for (const sec of sections) {
    ensureSpace(36);
    page.drawText(asciiSafePdf(sec.heading), {x: 42, y, size: 12, font: bold, color: rgb(0.11, 0.25, 0.56)});
    y -= 16;
    for (const rawLine of sec.lines) {
      const wrapped = asciiSafePdf(rawLine).match(/.{1,86}(\s|$)/g) || [asciiSafePdf(rawLine)];
      for (const chunk of wrapped) {
        ensureSpace(16);
        page.drawText(chunk.trimEnd(), {x: 50, y, size: 10, font: regular, color: rgb(0.12, 0.16, 0.23)});
        y -= 14;
      }
    }
    y -= 10;
  }

  return pdf.save();
}
