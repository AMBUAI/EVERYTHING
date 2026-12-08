import React, {useEffect, useMemo, useState} from 'react';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import QRCode from 'qrcode';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut, decryptJsonWithPassphrase, encryptJsonWithPassphrase} from '../../storage/db';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {parseCsvRfc4180, serializeCsvRfc4180} from '../suite15-files/batch09FileDataEngines';
import {generateStructuredPdf, toWinAnsiSafe} from '../suite27-business/batch09BizEngines';
import {
  calcPersonalExpiryCountdown,
  findAvailableAppointmentSlots,
  summarizeRsvpStatuses,
  type EventGuestRecord,
} from './batch09EventsEngines';
import {
  genEventId,
  todayYmdLocal,
  type EventChecklistRec,
  type EventPlannerRec,
} from './batch09EventsPartA';

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100';
const btnPrimaryCls =
  'h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40';
const btnGhostCls =
  'h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800';

export interface PersonalDocExpiryRec {
  id: string;
  kind: 'b9_personal_doc';
  docName: string;
  docType: 'Passport' | 'ID Card' | 'Driving Licence' | 'Visa' | 'Permit' | 'Insurance Card' | 'Other';
  docRef: string;
  issueDateYmd: string;
  expiryDateYmd: string;
  leadDays: number;
  notes: string;
}

export type PersonalAdminCategory =
  | 'Education'
  | 'Employment'
  | 'Property'
  | 'Insurance'
  | 'Travel'
  | 'Government records'
  | 'Other';

export interface PersonalAdminRec {
  id: string;
  kind: 'b9_personal_record';
  category: PersonalAdminCategory;
  title: string;
  refNumber: string;
  recordDateYmd: string;
  notes: string;
  attachmentName?: string;
  attachmentSize?: number;
  attachmentDataUrl?: string;
}

export interface PersonalAppointmentRec {
  id: string;
  kind: 'b9_appointment';
  title: string;
  dateYmd: string;
  startTime: string;
  endTime: string;
  location: string;
  contact: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
  notes: string;
}

export interface PersonalContactRec {
  id: string;
  kind: 'b9_personal_contact';
  name: string;
  organisation?: string;
  phone: string;
  email: string;
  address: string;
  category: string;
  tags: string;
  notes: string;
}

export interface EmergencyCardRec {
  id: string;
  kind: 'b9_emergency_card';
  fullName: string;
  preferredLanguage: string;
  bloodGroup: string;
  allergies: string;
  medicalNotes: string;
  contacts: Array<{name: string; relation: string; phone: string}>;
  updatedAt: number;
}

export interface InfoEnvelopeRec {
  id: string;
  kind: 'b9_info_envelope';
  encrypted: boolean;
  payloadJsonOrCipher: string;
  updatedAt: string;
}

export interface PersonalMembershipRec {
  id: string;
  kind: 'b9_membership';
  organisation: string;
  membershipType: string;
  memberId: string;
  startDateYmd: string;
  renewalDateYmd: string;
  fee: number;
  notes: string;
}

export interface PersonalWarrantyRec {
  id: string;
  kind: 'b9_warranty';
  productName: string;
  retailer: string;
  purchaseDateYmd: string;
  warrantyMonths: number;
  expiryDateYmd: string;
  receiptRef: string;
  termsSummary: string;
  attachmentName?: string;
  attachmentSize?: number;
  attachmentDataUrl?: string;
}

// #889 Event Badge Generator
const EventBadgeGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [events, setEvents] = useState<EventPlannerRec[]>([]);
  const [guests, setGuests] = useState<EventGuestRecord[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [badgeRows, setBadgeRows] = useState<Array<{id: string; name: string; org: string; role: string; qrDataUrl: string}>>([]);
  const [manualName, setManualName] = useState('');
  const [manualOrg, setManualOrg] = useState('');
  const [manualRole, setManualRole] = useState('Attendee');
  const [cols, setCols] = useState<2 | 3>(2);
  const [includeQr, setIncludeQr] = useState(true);

  useEffect(() => {
    void (async () => {
      const all = await dbGetAll<{id: string; kind?: string}>('toolState');
      const evs = all.filter((x): x is EventPlannerRec => x.kind === 'b9_event');
      const gsts = all.filter((x): x is EventGuestRecord => x.kind === 'b9_event_guest');
      setEvents(evs);
      setGuests(gsts);
      if (evs[0]) setSelectedEventId(evs[0].id);
      else setSelectedEventId('default-event');
    })();
  }, []);

  const buildBadgeItem = async (id: string, name: string, org: string, role: string) => {
    const payload = JSON.stringify({guestId: id, eventId: selectedEventId, name});
    const qrDataUrl = includeQr ? await QRCode.toDataURL(payload, {margin: 1, width: 120}) : '';
    return {id, name, org, role, qrDataUrl};
  };

  const loadFromEventGuests = async () => {
    const ev = events.find((e) => e.id === selectedEventId);
    const scoped = guests.filter((g) => g.eventId === selectedEventId);
    const list = await Promise.all(
      scoped.map((g) => buildBadgeItem(g.id, g.name, ev?.name || 'Event Pass', g.category || 'Attendee'))
    );
    setBadgeRows(list);
  };

  const addManualBadge = async () => {
    if (!manualName.trim()) return;
    const item = await buildBadgeItem(genEventId('bdg'), manualName.trim(), manualOrg.trim(), manualRole.trim() || 'Guest');
    setBadgeRows((prev) => [...prev, item]);
    setManualName('');
  };

  const exportBadgesPdf = async () => {
    if (!badgeRows.length) return;
    const doc = await PDFDocument.create();
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const reg = await doc.embedFont(StandardFonts.Helvetica);

    const pageW = 595.28;
    const pageH = 841.89;
    const margin = 28;
    const gap = 14;
    const cardW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
    const cardH = 150;
    const rowsPerPage = Math.floor((pageH - margin * 2) / (cardH + gap));
    const perPage = cols * rowsPerPage;

    let page = doc.addPage([pageW, pageH]);
    for (let i = 0; i < badgeRows.length; i++) {
      if (i > 0 && i % perPage === 0) page = doc.addPage([pageW, pageH]);
      const idxOnPage = i % perPage;
      const r = Math.floor(idxOnPage / cols);
      const c = idxOnPage % cols;
      const x = margin + c * (cardW + gap);
      const y = pageH - margin - (r + 1) * cardH - r * gap;
      const b = badgeRows[i];

      page.drawRectangle({x, y, width: cardW, height: cardH, borderColor: rgb(0.2, 0.25, 0.35), borderWidth: 1});
      page.drawRectangle({x, y: y + cardH - 28, width: cardW, height: 28, color: rgb(0.1, 0.14, 0.22)});
      page.drawText(toWinAnsiSafe(b.role.toUpperCase()), {x: x + 10, y: y + cardH - 18, size: 9, font: bold, color: rgb(1, 1, 1)});
      page.drawText(toWinAnsiSafe(b.name), {x: x + 10, y: y + cardH - 56, size: 13, font: bold, color: rgb(0.08, 0.12, 0.2)});
      if (b.org) {
        page.drawText(toWinAnsiSafe(b.org), {x: x + 10, y: y + cardH - 74, size: 9, font: reg, color: rgb(0.38, 0.43, 0.5)});
      }
      page.drawText(toWinAnsiSafe(`ID: ${b.id}`), {x: x + 10, y: y + 12, size: 7, font: reg, color: rgb(0.5, 0.55, 0.6)});

      if (includeQr && b.qrDataUrl) {
        const pngBytes = await fetch(b.qrDataUrl).then((res) => res.arrayBuffer());
        const qrImg = await doc.embedPng(pngBytes);
        page.drawImage(qrImg, {x: x + cardW - 72, y: y + 12, width: 60, height: 60});
      }
    }

    const bytes = await doc.save();
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `event-badges-${selectedEventId}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Event Guest Source (#877)</label>
              <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
                {events.length === 0 && <option value="default-event">Default Unlinked Event</option>}
                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Badges Per Row</label>
              <select value={cols} onChange={(e) => setCols(Number(e.target.value) as 2 | 3)} className={inputCls}>
                <option value={2}>2 Badges / Row</option>
                <option value={3}>3 Badges / Row</option>
              </select>
            </div>
            <label className="h-10 inline-flex items-center gap-2">
              <input type="checkbox" checked={includeQr} onChange={(e) => setIncludeQr(e.target.checked)} />
              Embed Check-In QR (#879 compatible)
            </label>
            <button onClick={() => void loadFromEventGuests()} className={btnGhostCls}>Load Event Guests</button>
          </div>

          <div className="grid sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <input value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder="Participant Name *" className={inputCls} />
            <input value={manualOrg} onChange={(e) => setManualOrg(e.target.value)} placeholder="Organisation / Event" className={inputCls} />
            <input value={manualRole} onChange={(e) => setManualRole(e.target.value)} placeholder="Role (Speaker / VIP / Staff)" className={inputCls} />
            <div className="flex gap-2">
              <button onClick={() => void addManualBadge()} className={btnPrimaryCls}>Add Badge</button>
              <button onClick={() => void exportBadgesPdf()} disabled={badgeRows.length === 0} className={btnGhostCls}>Export PDF</button>
            </div>
          </div>
        </div>

        <div className={`grid gap-3 ${cols === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          {badgeRows.map((b) => (
            <div key={b.id} className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between">
              <div className="bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-2 text-[11px] font-bold uppercase tracking-wider flex justify-between">
                <span>{b.role}</span>
                <button onClick={() => setBadgeRows((p) => p.filter((x) => x.id !== b.id))} className="opacity-70 hover:opacity-100">×</button>
              </div>
              <div className="p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-base font-bold">{b.name}</div>
                  {b.org && <div className="text-slate-500 mt-0.5">{b.org}</div>}
                  <div className="font-mono text-[10px] text-slate-400 mt-2">{b.id}</div>
                </div>
                {includeQr && b.qrDataUrl && <img src={b.qrDataUrl} alt={`QR for ${b.name}`} className="w-16 h-16 rounded border border-slate-200" />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #890 Event Name Tag Generator
const EventNameTagGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [guests, setGuests] = useState<EventGuestRecord[]>([]);
  const [events, setEvents] = useState<EventPlannerRec[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [subtitle, setSubtitle] = useState('Welcome');
  const [namesText, setNamesText] = useState('Aarav Sharma\nMeera Iyer\nRohan Patel\nSophia Lin');
  const [fontSize, setFontSize] = useState(20);
  const [perRow, setPerRow] = useState<2 | 3>(2);

  useEffect(() => {
    void (async () => {
      const all = await dbGetAll<{id: string; kind?: string}>('toolState');
      const evs = all.filter((x): x is EventPlannerRec => x.kind === 'b9_event');
      setEvents(evs);
      setGuests(all.filter((x): x is EventGuestRecord => x.kind === 'b9_event_guest'));
      if (evs[0]) setSelectedEventId(evs[0].id);
    })();
  }, []);

  const names = useMemo(
    () => namesText.split('\n').map((s) => s.trim()).filter(Boolean),
    [namesText]
  );

  const loadGuestsToText = () => {
    const scoped = guests.filter((g) => g.eventId === selectedEventId);
    if (scoped.length) setNamesText(scoped.map((g) => g.name).join('\n'));
  };

  const exportNameTagsPdf = async () => {
    if (!names.length) return;
    const doc = await PDFDocument.create();
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const reg = await doc.embedFont(StandardFonts.Helvetica);

    const pageW = 595.28;
    const pageH = 841.89;
    const margin = 28;
    const gap = 12;
    const cardW = (pageW - margin * 2 - gap * (perRow - 1)) / perRow;
    const cardH = 110;
    const rowsPerPage = Math.floor((pageH - margin * 2) / (cardH + gap));
    const perPage = perRow * rowsPerPage;

    let page = doc.addPage([pageW, pageH]);
    names.forEach((nm, idx) => {
      if (idx > 0 && idx % perPage === 0) page = doc.addPage([pageW, pageH]);
      const pIdx = idx % perPage;
      const r = Math.floor(pIdx / perRow);
      const c = pIdx % perRow;
      const x = margin + c * (cardW + gap);
      const y = pageH - margin - (r + 1) * cardH - r * gap;

      page.drawRectangle({x, y, width: cardW, height: cardH, borderColor: rgb(0.25, 0.3, 0.4), borderWidth: 1});
      if (subtitle.trim()) {
        page.drawText(toWinAnsiSafe(subtitle.trim()), {x: x + 14, y: y + cardH - 24, size: 9, font: reg, color: rgb(0.42, 0.47, 0.55)});
      }
      const safeName = toWinAnsiSafe(nm);
      page.drawText(safeName, {x: x + 14, y: y + 40, size: Math.min(24, Math.max(12, fontSize)), font: bold, color: rgb(0.08, 0.12, 0.2)});
    });

    const bytes = await doc.save();
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'event-name-tags.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Import from Event (#877)</label>
              <select value={selectedEventId} onChange={(e) => setSelectedEventId(e.target.value)} className={inputCls}>
                <option value="">Manual list</option>
                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Card Subtitle</label>
              <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Name Font Size ({fontSize}px)</label>
              <input type="range" min={14} max={28} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full h-10" />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Cards Per Row</label>
              <select value={perRow} onChange={(e) => setPerRow(Number(e.target.value) as 2 | 3)} className={inputCls}>
                <option value={2}>2 Per Row</option>
                <option value={3}>3 Per Row</option>
              </select>
            </div>
          </div>
          <textarea
            rows={4}
            value={namesText}
            onChange={(e) => setNamesText(e.target.value)}
            placeholder="One guest name per line..."
            className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-sans text-xs"
          />
          <div className="flex flex-wrap gap-2">
            {selectedEventId && <button onClick={loadGuestsToText} className={btnGhostCls}>Pull Event Guests</button>}
            <button onClick={() => void exportNameTagsPdf()} disabled={names.length === 0} className={btnPrimaryCls}>
              Download Printable PDF ({names.length} tags)
            </button>
          </div>
        </div>

        <div className={`grid gap-3 ${perRow === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          {names.map((nm, i) => (
            <div key={i} className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-center space-y-1">
              {subtitle && <div className="text-slate-500 uppercase tracking-wider text-[10px]">{subtitle}</div>}
              <div style={{fontSize: `${fontSize}px`}} className="font-bold leading-tight">{nm}</div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #891 Personal Document Expiry Calendar
const PersonalDocExpiryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [docs, setDocs] = useState<PersonalDocExpiryRec[]>([]);
  const [filter, setFilter] = useState<'all' | 'upcoming' | 'expired'>('all');
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState<PersonalDocExpiryRec['docType']>('Passport');
  const [docRef, setDocRef] = useState('');
  const [issueDateYmd, setIssueDateYmd] = useState('');
  const [expiryDateYmd, setExpiryDateYmd] = useState('');
  const [leadDays, setLeadDays] = useState(60);
  const [notes, setNotes] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setDocs(
      all
        .filter((x): x is PersonalDocExpiryRec => x.kind === 'b9_personal_doc')
        .sort((a, b) => a.expiryDateYmd.localeCompare(b.expiryDateYmd))
    );
  };

  useEffect(() => {
    void load();
  }, []);

  const enriched = useMemo(
    () => docs.map((d) => ({...d, countdown: calcPersonalExpiryCountdown(d.expiryDateYmd, d.leadDays)})),
    [docs]
  );

  const visible = useMemo(() => {
    if (filter === 'upcoming') return enriched.filter((d) => d.countdown.status === 'Due Soon' || d.countdown.status === 'Active');
    if (filter === 'expired') return enriched.filter((d) => d.countdown.status === 'Expired');
    return enriched;
  }, [enriched, filter]);

  const addDoc = async () => {
    if (!docName.trim() || !expiryDateYmd) return;
    await dbPut('toolState', {
      id: genEventId('pdc'),
      kind: 'b9_personal_doc',
      docName: docName.trim(),
      docType,
      docRef: docRef.trim(),
      issueDateYmd,
      expiryDateYmd,
      leadDays: Math.max(0, Number(leadDays) || 30),
      notes: notes.trim(),
    } satisfies PersonalDocExpiryRec);
    setDocName('');
    setDocRef('');
    setNotes('');
    await load();
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      'Personal Document Expiry Summary',
      `Exported ${todayYmdLocal()}`,
      [
        {
          heading: 'Tracked Documents',
          lines: enriched.map(
            (d) => `${d.expiryDateYmd} (${d.countdown.status}${d.countdown.daysRemaining !== null ? `, ${d.countdown.daysRemaining}d` : ''}) - ${d.docName} [${d.docType}]${d.docRef ? ` Ref: ${d.docRef}` : ''}`
          ),
        },
      ]
    );
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'personal-document-expiries.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <input value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="Document Name *" className={inputCls} />
            <select value={docType} onChange={(e) => setDocType(e.target.value as PersonalDocExpiryRec['docType'])} className={inputCls}>
              {(['Passport', 'ID Card', 'Driving Licence', 'Visa', 'Permit', 'Insurance Card', 'Other'] as const).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <input value={docRef} onChange={(e) => setDocRef(e.target.value)} placeholder="Optional Last-4 / Label" className={inputCls} />
            <input type="date" value={issueDateYmd} onChange={(e) => setIssueDateYmd(e.target.value)} title="Issue Date" className={`${inputCls} font-mono`} />
            <input type="date" value={expiryDateYmd} onChange={(e) => setExpiryDateYmd(e.target.value)} title="Expiry Date *" className={`${inputCls} font-mono`} />
            <input type="number" min={0} value={leadDays} onChange={(e) => setLeadDays(Number(e.target.value))} placeholder="Reminder Lead Days" className={`${inputCls} font-mono`} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button onClick={() => void addDoc()} className={btnPrimaryCls}>Save Document</button>
              <button onClick={() => void exportPdf()} disabled={docs.length === 0} className={btnGhostCls}>Export PDF</button>
            </div>
            <div className="flex gap-2">
              {(['all', 'upcoming', 'expired'] as const).map((f) => (
                <button key={f} onClick={() => setFilter(f)} className={filter === f ? btnPrimaryCls : btnGhostCls}>
                  {f === 'all' ? 'All' : f === 'upcoming' ? 'Upcoming' : 'Expired'}
                </button>
              ))}
            </div>
          </div>
          <p className="text-slate-500">Privacy note: enter masked references (e.g. last 4 characters) instead of full government ID numbers; everything is stored locally in IndexedDB.</p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {visible.map((d) => (
            <div key={d.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-semibold">{d.docName} <span className="text-slate-500">({d.docType})</span></div>
                <div className="font-mono tabular-nums text-slate-500">
                  Expires: {d.expiryDateYmd} · Lead alert: {d.leadDays}d {d.docRef ? `· Ref: ${d.docRef}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`font-mono font-semibold ${d.countdown.status === 'Expired' ? 'text-rose-600' : d.countdown.status === 'Due Soon' ? 'text-amber-600' : 'text-emerald-600'}`}>
                  {d.countdown.status}{d.countdown.daysRemaining !== null ? ` (${d.countdown.daysRemaining}d)` : ''}
                </span>
                <button onClick={async () => {await dbDelete('toolState', d.id); await load();}} className="text-rose-600 hover:underline">Remove</button>
              </div>
            </div>
          ))}
          {visible.length === 0 && <p className="text-slate-500">No document expiry records in this view.</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// #892 Personal Administrative Records
const PersonalAdminRecordsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [records, setRecords] = useState<PersonalAdminRec[]>([]);
  const [catFilter, setCatFilter] = useState<'All' | PersonalAdminCategory>('All');
  const [category, setCategory] = useState<PersonalAdminCategory>('Education');
  const [title, setTitle] = useState('');
  const [refNumber, setRefNumber] = useState('');
  const [recordDateYmd, setRecordDateYmd] = useState(todayYmdLocal());
  const [notes, setNotes] = useState('');
  const [attachment, setAttachment] = useState<{name: string; size: number; dataUrl: string} | null>(null);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setRecords(all.filter((x): x is PersonalAdminRec => x.kind === 'b9_personal_record'));
  };

  useEffect(() => {
    void load();
  }, []);

  const pickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 1024 * 1024) {
      setMsg('Local attachment must be 1 MB or smaller.');
      return;
    }
    const dataUrl = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result || ''));
      r.onerror = () => rej(new Error('File read error'));
      r.readAsDataURL(f);
    });
    setAttachment({name: f.name, size: f.size, dataUrl});
    setMsg(`Attached ${f.name} (${formatBytes(f.size)}).`);
  };

  const addRecord = async () => {
    if (!title.trim()) return;
    await dbPut('toolState', {
      id: genEventId('par'),
      kind: 'b9_personal_record',
      category,
      title: title.trim(),
      refNumber: refNumber.trim(),
      recordDateYmd,
      notes: notes.trim(),
      attachmentName: attachment?.name,
      attachmentSize: attachment?.size,
      attachmentDataUrl: attachment?.dataUrl,
    } satisfies PersonalAdminRec);
    setTitle('');
    setRefNumber('');
    setNotes('');
    setAttachment(null);
    setMsg('Record saved locally.');
    await load();
  };

  const visible = useMemo(
    () => records.filter((r) => catFilter === 'All' || r.category === catFilter),
    [records, catFilter]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <select value={category} onChange={(e) => setCategory(e.target.value as PersonalAdminCategory)} className={inputCls}>
              {(['Education', 'Employment', 'Property', 'Insurance', 'Travel', 'Government records', 'Other'] as const).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Record Title *" className={inputCls} />
            <input value={refNumber} onChange={(e) => setRefNumber(e.target.value)} placeholder="Reference / Location" className={inputCls} />
            <input type="date" value={recordDateYmd} onChange={(e) => setRecordDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes / Folder Shelf" className={inputCls} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => void addRecord()} className={btnPrimaryCls}>Save Record</button>
              <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
                Attach Local Copy (max 1 MB)
                <input type="file" onChange={(e) => void pickFile(e)} className="hidden" />
              </label>
              {msg && <span className="text-slate-600 dark:text-slate-300">{msg}</span>}
            </div>
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value as 'All' | PersonalAdminCategory)} className={`${inputCls} max-w-[200px]`}>
              <option value="All">All 7 Categories ({records.length})</option>
              {(['Education', 'Employment', 'Property', 'Insurance', 'Travel', 'Government records', 'Other'] as const).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {visible.map((r) => (
            <div key={r.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-semibold">{r.title} <span className="text-slate-500">· {r.category}</span></div>
                <div className="text-slate-500 font-mono tabular-nums">{r.recordDateYmd}{r.refNumber ? ` · Ref: ${r.refNumber}` : ''}</div>
                {r.notes && <div className="text-slate-600 dark:text-slate-300">{r.notes}</div>}
              </div>
              <div className="flex items-center gap-3">
                {r.attachmentDataUrl && r.attachmentName && (
                  <a href={r.attachmentDataUrl} download={r.attachmentName} className="underline">
                    {r.attachmentName}
                  </a>
                )}
                <button onClick={async () => {await dbDelete('toolState', r.id); await load();}} className="text-rose-600 hover:underline">Delete</button>
              </div>
            </div>
          ))}
          {visible.length === 0 && <p className="text-slate-500">No personal administrative records saved yet.</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// #893 Personal Appointment Register
const PersonalAppointmentRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<PersonalAppointmentRec[]>([]);
  const [view, setView] = useState<'upcoming' | 'calendar'>('upcoming');
  const [calMonth, setCalMonth] = useState(todayYmdLocal().slice(0, 7));
  const [title, setTitle] = useState('');
  const [dateYmd, setDateYmd] = useState(todayYmdLocal());
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('10:45');
  const [location, setLocation] = useState('');
  const [contact, setContact] = useState('');
  const [notes, setNotes] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setItems(
      all
        .filter((x): x is PersonalAppointmentRec => x.kind === 'b9_appointment')
        .sort((a, b) => `${a.dateYmd}${a.startTime}`.localeCompare(`${b.dateYmd}${b.startTime}`))
    );
  };

  useEffect(() => {
    void load();
  }, []);

  const addAppt = async () => {
    if (!title.trim() || !dateYmd) return;
    await dbPut('toolState', {
      id: genEventId('apt'),
      kind: 'b9_appointment',
      title: title.trim(),
      dateYmd,
      startTime,
      endTime,
      location: location.trim(),
      contact: contact.trim(),
      status: 'Scheduled',
      notes: notes.trim(),
    } satisfies PersonalAppointmentRec);
    setTitle('');
    setLocation('');
    setContact('');
    setNotes('');
    await load();
  };

  const calendarCells = useMemo(() => {
    const [yr, mo] = calMonth.split('-').map(Number);
    const first = new Date(Date.UTC(yr, mo - 1, 1)).getUTCDay();
    const total = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
    const out: Array<{day: number | null; appts: PersonalAppointmentRec[]}> = [];
    for (let i = 0; i < first; i++) out.push({day: null, appts: []});
    for (let d = 1; d <= total; d++) {
      const ymd = `${yr}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      out.push({day: d, appts: items.filter((a) => a.dateYmd === ymd)});
    }
    return out;
  }, [calMonth, items]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Appointment Title *" className={inputCls} />
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={`${inputCls} font-mono`} />
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={`${inputCls} font-mono`} />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Clinic / Office / Online" className={inputCls} />
            <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Person / Reference" className={inputCls} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes / preparation reminders" className={`${inputCls} flex-1 min-w-[200px] max-w-md`} />
              <button onClick={() => void addAppt()} className={btnPrimaryCls}>Save Appointment</button>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setView('upcoming')} className={view === 'upcoming' ? btnPrimaryCls : btnGhostCls}>List ({items.length})</button>
              <button onClick={() => setView('calendar')} className={view === 'calendar' ? btnPrimaryCls : btnGhostCls}>Month Calendar</button>
            </div>
          </div>
        </div>

        {view === 'upcoming' ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            {items.map((a) => (
              <div key={a.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{a.title}</div>
                  <div className="font-mono tabular-nums text-slate-500">
                    {a.dateYmd} · {a.startTime}–{a.endTime} {a.location ? `· ${a.location}` : ''} {a.contact ? `· ${a.contact}` : ''}
                  </div>
                  {a.notes && <div className="text-slate-600 dark:text-slate-300 mt-0.5">{a.notes}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={a.status}
                    onChange={async (e) => {
                      await dbPut('toolState', {...a, status: e.target.value as PersonalAppointmentRec['status']});
                      await load();
                    }}
                    className="h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                  <button onClick={async () => {await dbDelete('toolState', a.id); await load();}} className="text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
            ))}
            {items.length === 0 && <p className="text-slate-500">No appointments recorded yet.</p>}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between items-center">
              <input type="month" value={calMonth} onChange={(e) => setCalMonth(e.target.value)} className={`${inputCls} max-w-[180px] font-mono`} />
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((c, i) => (
                <div key={i} className="min-h-[68px] p-1.5 rounded border border-slate-200 dark:border-slate-800">
                  {c.day !== null && (
                    <>
                      <div className="font-mono font-semibold text-slate-500">{c.day}</div>
                      {c.appts.map((ap) => (
                        <div key={ap.id} className="text-[10px] truncate mt-0.5 px-1 rounded bg-slate-100 dark:bg-slate-800">
                          {ap.startTime} {ap.title}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #894 Appointment Availability Planner
const AppointmentAvailabilityPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [dateYmd, setDateYmd] = useState(todayYmdLocal());
  const [workStart, setWorkStart] = useState('09:00');
  const [workEnd, setWorkEnd] = useState('17:00');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [bufferMinutes, setBufferMinutes] = useState(10);
  const [includeSavedAppts, setIncludeSavedAppts] = useState(true);
  const [savedAppts, setSavedAppts] = useState<PersonalAppointmentRec[]>([]);
  const [manualBusy, setManualBusy] = useState<Array<{id: string; startTime: string; endTime: string}>>([
    {id: 'lunch', startTime: '12:30', endTime: '13:30'},
  ]);
  const [busyStart, setBusyStart] = useState('15:00');
  const [busyEnd, setBusyEnd] = useState('15:30');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void (async () => {
      const all = await dbGetAll<{id: string; kind?: string}>('toolState');
      setSavedAppts(all.filter((x): x is PersonalAppointmentRec => x.kind === 'b9_appointment'));
    })();
  }, []);

  const dayAppts = useMemo(
    () => savedAppts.filter((a) => a.dateYmd === dateYmd && a.status !== 'Cancelled'),
    [savedAppts, dateYmd]
  );

  const combinedBusy = useMemo(() => {
    const base = [...manualBusy.map((b) => ({startTime: b.startTime, endTime: b.endTime}))];
    if (includeSavedAppts) {
      dayAppts.forEach((a) => base.push({startTime: a.startTime, endTime: a.endTime}));
    }
    return base;
  }, [manualBusy, includeSavedAppts, dayAppts]);

  const result = useMemo(
    () => findAvailableAppointmentSlots({workStart, workEnd, durationMinutes, bufferMinutes, busyPeriods: combinedBusy}),
    [workStart, workEnd, durationMinutes, bufferMinutes, combinedBusy]
  );

  const copySlots = async () => {
    const lines = result.slots.map((s) => `${dateYmd} ${s.startTime} - ${s.endTime} (${s.minutes} min)`);
    await navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-5 gap-2">
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Target Date</label>
              <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Day Start</label>
              <input type="time" value={workStart} onChange={(e) => setWorkStart(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Day End</label>
              <input type="time" value={workEnd} onChange={(e) => setWorkEnd(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Slot (Minutes)</label>
              <input type="number" min={5} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} className={`${inputCls} font-mono`} />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Buffer (Minutes)</label>
              <input type="number" min={0} value={bufferMinutes} onChange={(e) => setBufferMinutes(Number(e.target.value))} className={`${inputCls} font-mono`} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="inline-flex items-center gap-1.5 mr-3">
              <input type="checkbox" checked={includeSavedAppts} onChange={(e) => setIncludeSavedAppts(e.target.checked)} />
              Include saved appointments on {dateYmd} ({dayAppts.length})
            </label>
            <input type="time" value={busyStart} onChange={(e) => setBusyStart(e.target.value)} className={`${inputCls} max-w-[130px] font-mono`} />
            <input type="time" value={busyEnd} onChange={(e) => setBusyEnd(e.target.value)} className={`${inputCls} max-w-[130px] font-mono`} />
            <button
              onClick={() => setManualBusy((p) => [...p, {id: genEventId('bsy'), startTime: busyStart, endTime: busyEnd}])}
              className={btnGhostCls}
            >
              Add Busy Block
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {manualBusy.map((b) => (
              <button
                key={b.id}
                onClick={() => setManualBusy((p) => p.filter((x) => x.id !== b.id))}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-mono"
              >
                Busy: {b.startTime}–{b.endTime} ×
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold">Open Appointment Slots ({result.slots.length})</h4>
            <button onClick={() => void copySlots()} disabled={result.slots.length === 0} className={btnGhostCls}>
              {copied ? 'Copied' : 'Copy Free Slots'}
            </button>
          </div>
          {!result.ok ? (
            <p className="text-rose-600">{result.error}</p>
          ) : result.slots.length === 0 ? (
            <p className="text-slate-500">No open slots fit the configured duration and buffer on {dateYmd}.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {result.slots.map((s, idx) => (
                <div key={idx} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-center font-mono tabular-nums">
                  {s.startTime} – {s.endTime}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #895 Personal Contact Directory (strictly isolated in 'contacts' store, kind 'b9_personal_contact')
const PersonalContactDirectoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [contacts, setContacts] = useState<PersonalContactRec[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [name, setName] = useState('');
  const [organisation, setOrganisation] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [category, setCategory] = useState('Family');
  const [tags, setTags] = useState('');
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('contacts');
    setContacts(
      all
        .filter((x): x is PersonalContactRec => x.kind === 'b9_personal_contact')
        .sort((a, b) => a.name.localeCompare(b.name))
    );
  };

  useEffect(() => {
    void load();
  }, []);

  const addContact = async () => {
    if (!name.trim()) return;
    await dbPut('contacts', {
      id: genEventId('pct'),
      kind: 'b9_personal_contact',
      name: name.trim(),
      organisation: organisation.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      category: category.trim() || 'Personal',
      tags: tags.trim(),
      notes: notes.trim(),
    } satisfies PersonalContactRec);
    setName('');
    setOrganisation('');
    setPhone('');
    setEmail('');
    setAddress('');
    setTags('');
    setNotes('');
    setMsg('Personal contact saved.');
    await load();
  };

  const categories = useMemo(
    () => Array.from(new Set(contacts.map((c) => c.category).filter(Boolean))),
    [contacts]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts
      .filter((c) => catFilter === 'All' || c.category === catFilter)
      .filter((c) => !q || `${c.name} ${c.organisation || ''} ${c.phone} ${c.email} ${c.tags} ${c.notes}`.toLowerCase().includes(q));
  }, [contacts, search, catFilter]);

  const exportVcf = () => {
    const cards = visible.map((c) =>
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${c.name}`,
        c.organisation ? `ORG:${c.organisation}` : '',
        c.phone ? `TEL:${c.phone}` : '',
        c.email ? `EMAIL:${c.email}` : '',
        c.address ? `ADR:;;${c.address};;;;` : '',
        c.notes ? `NOTE:${c.notes}` : '',
        'END:VCARD',
      ]
        .filter(Boolean)
        .join('\n')
    );
    downloadText(cards.join('\n'), 'personal-contacts.vcf', 'text/vcard;charset=utf-8');
  };

  const importFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    let count = 0;
    if (f.name.toLowerCase().endsWith('.vcf')) {
      const blocks = text.split(/END:VCARD/i);
      for (const b of blocks) {
        const fnM = b.match(/^FN[^:]*:(.*)$/im);
        if (!fnM || !fnM[1].trim()) continue;
        const orgM = b.match(/^ORG[^:]*:(.*)$/im);
        const telM = b.match(/^TEL[^:]*:(.*)$/im);
        const emM = b.match(/^EMAIL[^:]*:(.*)$/im);
        const adrM = b.match(/^ADR[^:]*:(.*)$/im);
        await dbPut('contacts', {
          id: genEventId('pct'),
          kind: 'b9_personal_contact',
          name: fnM[1].trim(),
          organisation: orgM ? orgM[1].trim() : '',
          phone: telM ? telM[1].trim() : '',
          email: emM ? emM[1].trim() : '',
          address: adrM ? adrM[1].replace(/^;+|;+$/g, '').replace(/;/g, ', ').trim() : '',
          category: 'Imported',
          tags: 'vCard',
          notes: '',
        } satisfies PersonalContactRec);
        count++;
      }
    } else if (f.name.toLowerCase().endsWith('.json')) {
      try {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (!item?.name) continue;
            await dbPut('contacts', {
              id: genEventId('pct'),
              kind: 'b9_personal_contact',
              name: String(item.name),
              organisation: String(item.organisation || ''),
              phone: String(item.phone || ''),
              email: String(item.email || ''),
              address: String(item.address || ''),
              category: String(item.category || 'Personal'),
              tags: String(item.tags || ''),
              notes: String(item.notes || ''),
            } satisfies PersonalContactRec);
            count++;
          }
        }
      } catch {
        setMsg('Invalid JSON contacts file.');
        e.target.value = '';
        return;
      }
    } else {
      const rows = parseCsvRfc4180(text);
      const hdr = rows[0]?.map((h) => h.toLowerCase()) || [];
      const iName = hdr.findIndex((h) => h.includes('name'));
      const iOrg = hdr.findIndex((h) => h.includes('org') || h.includes('company'));
      const iPhone = hdr.findIndex((h) => h.includes('phone') || h.includes('tel'));
      const iEmail = hdr.findIndex((h) => h.includes('email'));
      if (iName >= 0) {
        for (const r of rows.slice(1)) {
          const n = (r[iName] || '').trim();
          if (!n) continue;
          await dbPut('contacts', {
            id: genEventId('pct'),
            kind: 'b9_personal_contact',
            name: n,
            organisation: iOrg >= 0 ? (r[iOrg] || '').trim() : '',
            phone: iPhone >= 0 ? (r[iPhone] || '').trim() : '',
            email: iEmail >= 0 ? (r[iEmail] || '').trim() : '',
            address: '',
            category: 'Imported',
            tags: 'CSV',
            notes: '',
          } satisfies PersonalContactRec);
          count++;
        }
      }
    }
    setMsg(`Imported ${count} contact(s).`);
    e.target.value = '';
    await load();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name *" className={inputCls} />
            <input value={organisation} onChange={(e) => setOrganisation(e.target.value)} placeholder="Organisation" className={inputCls} />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className={inputCls} />
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className={inputCls} />
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address" className={inputCls} />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category (Family/Doctor)" className={inputCls} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Tags" className={`${inputCls} max-w-[180px]`} />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className={`${inputCls} max-w-xs`} />
            <button onClick={() => void addContact()} className={btnPrimaryCls}>Add Contact</button>
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Import CSV / JSON / VCF
              <input type="file" accept=".csv,.json,.vcf" onChange={(e) => void importFile(e)} className="hidden" />
            </label>
            <button
              onClick={() => downloadText(
                serializeCsvRfc4180([
                  ['Name', 'Organisation', 'Phone', 'Email', 'Address', 'Category', 'Tags', 'Notes'],
                  ...visible.map((c) => [c.name, c.organisation || '', c.phone, c.email, c.address, c.category, c.tags, c.notes]),
                ]),
                'personal-contacts.csv',
                'text/csv;charset=utf-8'
              )}
              disabled={visible.length === 0}
              className={btnGhostCls}
            >
              Export CSV
            </button>
            <button onClick={exportVcf} disabled={visible.length === 0} className={btnGhostCls}>Export vCard (.vcf)</button>
            <button
              onClick={() => downloadText(JSON.stringify(visible, null, 2), 'personal-contacts.json', 'application/json')}
              disabled={visible.length === 0}
              className={btnGhostCls}
            >
              Export JSON
            </button>
            {msg && <span className="text-slate-600 dark:text-slate-300">{msg}</span>}
          </div>
          <div className="grid sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search personal contacts..." className={inputCls} />
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={inputCls}>
              <option value="All">All Categories ({contacts.length})</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {visible.map((c) => (
            <div key={c.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold">{c.name} <span className="text-slate-500">· {c.category}{c.organisation ? ` · ${c.organisation}` : ''}</span></div>
                <div className="text-slate-500 font-mono">{c.phone || '-'} · {c.email || '-'}{c.address ? ` · ${c.address}` : ''}</div>
                {(c.tags || c.notes) && <div className="text-slate-500 mt-0.5">{c.tags ? `Tags: ${c.tags}` : ''} {c.notes ? `| ${c.notes}` : ''}</div>}
              </div>
              <button onClick={async () => {await dbDelete('contacts', c.id); await load();}} className="text-rose-600 hover:underline">Delete</button>
            </div>
          ))}
          {visible.length === 0 && <p className="text-slate-500">No personal contacts stored yet.</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// #896 Emergency Contact Card Builder
const EmergencyContactCardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fullName, setFullName] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('English');
  const [bloodGroup, setBloodGroup] = useState('');
  const [allergies, setAllergies] = useState('');
  const [medicalNotes, setMedicalNotes] = useState('');
  const [c1Name, setC1Name] = useState('');
  const [c1Rel, setC1Rel] = useState('Family');
  const [c1Phone, setC1Phone] = useState('');
  const [c2Name, setC2Name] = useState('');
  const [c2Rel, setC2Rel] = useState('Secondary');
  const [c2Phone, setC2Phone] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    void (async () => {
      const all = await dbGetAll<{id: string; kind?: string}>('toolState');
      const card = all.find((x): x is EmergencyCardRec => x.kind === 'b9_emergency_card');
      if (card) {
        setFullName(card.fullName);
        setPreferredLanguage(card.preferredLanguage);
        setBloodGroup(card.bloodGroup);
        setAllergies(card.allergies);
        setMedicalNotes(card.medicalNotes);
        if (card.contacts[0]) {
          setC1Name(card.contacts[0].name);
          setC1Rel(card.contacts[0].relation);
          setC1Phone(card.contacts[0].phone);
        }
        if (card.contacts[1]) {
          setC2Name(card.contacts[1].name);
          setC2Rel(card.contacts[1].relation);
          setC2Phone(card.contacts[1].phone);
        }
      }
    })();
  }, []);

  const saveCard = async () => {
    const rec: EmergencyCardRec = {
      id: 'b9_emergency_card_primary',
      kind: 'b9_emergency_card',
      fullName: fullName.trim(),
      preferredLanguage: preferredLanguage.trim(),
      bloodGroup: bloodGroup.trim(),
      allergies: allergies.trim(),
      medicalNotes: medicalNotes.trim(),
      contacts: [
        ...(c1Name.trim() || c1Phone.trim() ? [{name: c1Name.trim(), relation: c1Rel.trim(), phone: c1Phone.trim()}] : []),
        ...(c2Name.trim() || c2Phone.trim() ? [{name: c2Name.trim(), relation: c2Rel.trim(), phone: c2Phone.trim()}] : []),
      ],
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setMsg('Emergency card saved locally.');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      'IN CASE OF EMERGENCY (ICE) CARD',
      `${fullName || 'Card Holder'} | Preferred Language: ${preferredLanguage || '-'}`,
      [
        {
          heading: 'Emergency Contacts',
          lines: [
            c1Name || c1Phone ? `Primary: ${c1Name} (${c1Rel}) - ${c1Phone}` : 'Primary: Not listed',
            c2Name || c2Phone ? `Secondary: ${c2Name} (${c2Rel}) - ${c2Phone}` : 'Secondary: Not listed',
          ],
        },
        {
          heading: 'Voluntary Medical Summary',
          lines: [
            `Blood Group: ${bloodGroup || 'Not disclosed'}`,
            `Allergies: ${allergies || 'None listed'}`,
            `Notes: ${medicalNotes || 'None'}`,
          ],
        },
      ],
      'User-entered voluntary personal emergency reference card'
    );
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'emergency-contact-card.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 gap-2">
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Cardholder Full Name" className={inputCls} />
            <input value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)} placeholder="Preferred Language" className={inputCls} />
            <input value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} placeholder="Voluntary Blood Group (Optional)" className={inputCls} />
            <input value={c1Name} onChange={(e) => setC1Name(e.target.value)} placeholder="ICE Contact 1 Name" className={inputCls} />
            <input value={c1Rel} onChange={(e) => setC1Rel(e.target.value)} placeholder="Relationship" className={inputCls} />
            <input value={c1Phone} onChange={(e) => setC1Phone(e.target.value)} placeholder="ICE Contact 1 Phone" className={inputCls} />
            <input value={c2Name} onChange={(e) => setC2Name(e.target.value)} placeholder="ICE Contact 2 Name" className={inputCls} />
            <input value={c2Rel} onChange={(e) => setC2Rel(e.target.value)} placeholder="Relationship" className={inputCls} />
            <input value={c2Phone} onChange={(e) => setC2Phone(e.target.value)} placeholder="ICE Contact 2 Phone" className={inputCls} />
            <input value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="Allergies (Voluntary)" className={`${inputCls} sm:col-span-1`} />
            <input value={medicalNotes} onChange={(e) => setMedicalNotes(e.target.value)} placeholder="Brief Medication / Condition Notes (Voluntary)" className={`${inputCls} sm:col-span-2`} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => void saveCard()} className={btnPrimaryCls}>Save Card Locally</button>
            <button onClick={() => void exportPdf()} className={btnGhostCls}>Download Printable PDF Card</button>
            {msg && <span className="text-slate-600 dark:text-slate-300">{msg}</span>}
          </div>
          <p className="text-slate-500">Medical fields are entirely voluntary for personal convenience and stored strictly on your own device.</p>
        </div>

        <div className="max-w-md rounded-xl border-2 border-rose-700 dark:border-rose-500 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="bg-rose-700 text-white px-4 py-2 font-bold tracking-wider uppercase flex justify-between">
            <span>ICE · Emergency Card</span>
            <span>{preferredLanguage}</span>
          </div>
          <div className="p-4 space-y-2">
            <div className="text-base font-bold">{fullName || 'Cardholder Name'}</div>
            {(c1Name || c1Phone) && <div><strong>ICE 1:</strong> {c1Name} ({c1Rel}) · <span className="font-mono">{c1Phone}</span></div>}
            {(c2Name || c2Phone) && <div><strong>ICE 2:</strong> {c2Name} ({c2Rel}) · <span className="font-mono">{c2Phone}</span></div>}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-0.5 text-slate-600 dark:text-slate-300">
              {bloodGroup && <div>Blood Group: <strong className="font-mono">{bloodGroup}</strong></div>}
              {allergies && <div>Allergies: {allergies}</div>}
              {medicalNotes && <div>Notes: {medicalNotes}</div>}
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #897 Important Information Envelope
interface EnvelopeSectionItem {
  id: string;
  title: string;
  content: string;
}

interface EnvelopePayload {
  contactsSummary: string;
  insuranceSummary: string;
  propertyUtilities: string;
  docLocations: string;
  extraNotes: string;
  customSections?: EnvelopeSectionItem[];
}

const ImportantInfoEnvelopeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [contactsSummary, setContactsSummary] = useState('');
  const [insuranceSummary, setInsuranceSummary] = useState('');
  const [propertyUtilities, setPropertyUtilities] = useState('');
  const [docLocations, setDocLocations] = useState('');
  const [extraNotes, setExtraNotes] = useState('');
  const [customSections, setCustomSections] = useState<EnvelopeSectionItem[]>([]);
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [storedRec, setStoredRec] = useState<InfoEnvelopeRec | null>(null);
  const [msg, setMsg] = useState('');

  const applyPayload = (d: Partial<EnvelopePayload>) => {
    setContactsSummary(d.contactsSummary || '');
    setInsuranceSummary(d.insuranceSummary || '');
    setPropertyUtilities(d.propertyUtilities || '');
    setDocLocations(d.docLocations || '');
    setExtraNotes(d.extraNotes || '');
    setCustomSections(Array.isArray(d.customSections) ? d.customSections : []);
  };

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    const found = all.find((x): x is InfoEnvelopeRec => x.kind === 'b9_info_envelope') || null;
    setStoredRec(found);
    if (found && !found.encrypted) {
      try {
        applyPayload(JSON.parse(found.payloadJsonOrCipher) as Partial<EnvelopePayload>);
      } catch {
        // ignore parse error
      }
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveEnvelope = async (encrypt: boolean) => {
    if (encrypt && passphrase.length < 8) {
      setMsg('Choose a passphrase of at least 8 characters for AES-256-GCM encryption.');
      return;
    }
    const payload: EnvelopePayload = {
      contactsSummary,
      insuranceSummary,
      propertyUtilities,
      docLocations,
      extraNotes,
      customSections,
    };
    const body = encrypt
      ? await encryptJsonWithPassphrase(payload, passphrase)
      : JSON.stringify(payload);
    await dbPut('toolState', {
      id: 'b9_info_envelope_primary',
      kind: 'b9_info_envelope',
      encrypted: encrypt,
      payloadJsonOrCipher: body,
      updatedAt: new Date().toISOString(),
    } satisfies InfoEnvelopeRec);
    setMsg(encrypt ? 'Encrypted locally with AES-256-GCM (PBKDF2-SHA256).' : 'Saved locally unencrypted.');
    await load();
  };

  const unlockEnvelope = async () => {
    if (!storedRec?.encrypted) return;
    try {
      const d = await decryptJsonWithPassphrase<Partial<EnvelopePayload>>(storedRec.payloadJsonOrCipher, passphrase);
      applyPayload(d);
      setMsg('Envelope decrypted cleanly into current session.');
    } catch {
      setMsg('Decryption failed — check passphrase.');
    }
  };

  const addCustomSection = () => {
    const title = newSectionTitle.trim() || `Custom Section ${customSections.length + 1}`;
    setCustomSections((prev) => [...prev, {id: genEventId('envsec'), title, content: ''}]);
    setNewSectionTitle('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200 space-y-1">
          <div className="font-semibold">Security &amp; Recovery Notice</div>
          <div>
            Not a professionally audited password vault. Never store banking passwords, PINs, or private keys in plaintext.
            If you encrypt this envelope with a passphrase, there is no server backdoor or passphrase recovery — store your passphrase safely offline.
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {storedRec?.encrypted && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <span className="font-medium">Locked Encrypted Envelope Saved ({storedRec.updatedAt.slice(0, 10)}):</span>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter passphrase to unlock..."
                className={`${inputCls} max-w-xs`}
              />
              <button onClick={() => void unlockEnvelope()} className={btnPrimaryCls}>Unlock</button>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Family &amp; Trusted Contacts</label>
              <textarea rows={3} value={contactsSummary} onChange={(e) => setContactsSummary(e.target.value)} placeholder="Lawyer, accountant, close relatives..." className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Insurance Policies Summary</label>
              <textarea rows={3} value={insuranceSummary} onChange={(e) => setInsuranceSummary(e.target.value)} placeholder="Insurer names, policy types, helpline..." className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Property &amp; Utilities</label>
              <textarea rows={3} value={propertyUtilities} onChange={(e) => setPropertyUtilities(e.target.value)} placeholder="Electricity, water, landlord, HOA..." className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
            </div>
            <div>
              <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Where Key Paper Documents Are Stored</label>
              <textarea rows={3} value={docLocations} onChange={(e) => setDocLocations(e.target.value)} placeholder="Filing cabinet, safety deposit drawer, lawyer office..." className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">User-Defined Sections ({customSections.length})</span>
              <input
                value={newSectionTitle}
                onChange={(e) => setNewSectionTitle(e.target.value)}
                placeholder="New section heading (e.g. Digital Subscriptions, Pet Care)"
                className={`${inputCls} max-w-xs`}
              />
              <button type="button" onClick={addCustomSection} className={btnGhostCls}>+ Add Custom Section</button>
            </div>
            {customSections.map((sec, idx) => (
              <div key={sec.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <input
                    value={sec.title}
                    onChange={(e) => setCustomSections((prev) => prev.map((x, i) => (i === idx ? {...x, title: e.target.value} : x)))}
                    className={`${inputCls} font-semibold max-w-sm`}
                  />
                  <button type="button" onClick={() => setCustomSections((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-600 hover:underline">
                    Remove Section
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={sec.content}
                  onChange={(e) => setCustomSections((prev) => prev.map((x, i) => (i === idx ? {...x, content: e.target.value} : x)))}
                  placeholder="Section notes..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block mb-1 font-medium text-slate-600 dark:text-slate-400">Additional Household / Recovery Instructions</label>
            <textarea rows={2} value={extraNotes} onChange={(e) => setExtraNotes(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Passphrase (min 8 chars for encryption)"
              className={`${inputCls} max-w-xs`}
            />
            <button onClick={() => void saveEnvelope(true)} className={btnPrimaryCls}>Encrypt &amp; Save</button>
            <button onClick={() => void saveEnvelope(false)} className={btnGhostCls}>Save Plain Locally</button>
            {storedRec && (
              <button
                onClick={() => downloadText(JSON.stringify(storedRec, null, 2), 'important-info-envelope.json', 'application/json')}
                className={btnGhostCls}
              >
                Export Backup JSON
              </button>
            )}
            {msg && <span className="text-slate-600 dark:text-slate-300">{msg}</span>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #898 Personal Membership Register
const PersonalMembershipRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<PersonalMembershipRec[]>([]);
  const [organisation, setOrganisation] = useState('');
  const [membershipType, setMembershipType] = useState('Club');
  const [memberId, setMemberId] = useState('');
  const [startDateYmd, setStartDateYmd] = useState(todayYmdLocal());
  const [renewalDateYmd, setRenewalDateYmd] = useState('');
  const [fee, setFee] = useState(0);
  const [notes, setNotes] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setItems(
      all
        .filter((x): x is PersonalMembershipRec => x.kind === 'b9_membership')
        .sort((a, b) => a.renewalDateYmd.localeCompare(b.renewalDateYmd))
    );
  };

  useEffect(() => {
    void load();
  }, []);

  const addItem = async () => {
    if (!organisation.trim() || !renewalDateYmd) return;
    await dbPut('toolState', {
      id: genEventId('mbr'),
      kind: 'b9_membership',
      organisation: organisation.trim(),
      membershipType,
      memberId: memberId.trim(),
      startDateYmd,
      renewalDateYmd,
      fee: Math.max(0, Number(fee) || 0),
      notes: notes.trim(),
    } satisfies PersonalMembershipRec);
    setOrganisation('');
    setMemberId('');
    setNotes('');
    await load();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <input value={organisation} onChange={(e) => setOrganisation(e.target.value)} placeholder="Organisation / Club *" className={inputCls} />
            <input value={membershipType} onChange={(e) => setMembershipType(e.target.value)} placeholder="Type (Gym / Library)" className={inputCls} />
            <input value={memberId} onChange={(e) => setMemberId(e.target.value)} placeholder="Member ID" className={inputCls} />
            <input type="date" value={startDateYmd} onChange={(e) => setStartDateYmd(e.target.value)} title="Start Date" className={`${inputCls} font-mono`} />
            <input type="date" value={renewalDateYmd} onChange={(e) => setRenewalDateYmd(e.target.value)} title="Renewal Date *" className={`${inputCls} font-mono`} />
            <input type="number" min={0} step="0.01" value={fee} onChange={(e) => setFee(Number(e.target.value))} placeholder="Renewal Fee" className={`${inputCls} font-mono`} />
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Cancellation / benefits note" className={`${inputCls} max-w-sm`} />
            <button onClick={() => void addItem()} className={btnPrimaryCls}>Save Membership</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {items.map((m) => {
            const cd = calcPersonalExpiryCountdown(m.renewalDateYmd, 30);
            return (
              <div key={m.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">{m.organisation} <span className="text-slate-500">({m.membershipType})</span></div>
                  <div className="font-mono tabular-nums text-slate-500">
                    Renewal: {m.renewalDateYmd} · Fee: {m.fee.toFixed(2)} {m.memberId ? `· ID: ${m.memberId}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`font-mono font-semibold ${cd.status === 'Expired' ? 'text-rose-600' : cd.status === 'Due Soon' ? 'text-amber-600' : 'text-emerald-600'}`}>
                    {cd.status}{cd.daysRemaining !== null ? ` (${cd.daysRemaining}d)` : ''}
                  </span>
                  <button onClick={async () => {await dbDelete('toolState', m.id); await load();}} className="text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
            );
          })}
          {items.length === 0 && <p className="text-slate-500">No personal memberships registered yet.</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// #899 Personal Guarantee and Warranty File
function computeWarrantyExpiryYmd(purchaseYmd: string, months: number): string {
  if (!purchaseYmd) return '';
  const [y, m, d] = purchaseDateParts(purchaseYmd);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1 + Math.max(0, Math.floor(months || 0)), d));
  return dt.toISOString().slice(0, 10);
}

function purchaseDateParts(ymd: string): [number, number, number] {
  const parts = ymd.split('-').map(Number);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

const PersonalWarrantyFileTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<PersonalWarrantyRec[]>([]);
  const [productName, setProductName] = useState('');
  const [retailer, setRetailer] = useState('');
  const [purchaseDateYmd, setPurchaseDateYmd] = useState(todayYmdLocal());
  const [warrantyMonths, setWarrantyMonths] = useState(12);
  const [expiryDateYmd, setExpiryDateYmd] = useState(() => computeWarrantyExpiryYmd(todayYmdLocal(), 12));
  const [receiptRef, setReceiptRef] = useState('');
  const [termsSummary, setTermsSummary] = useState('');
  const [attachment, setAttachment] = useState<{name: string; size: number; dataUrl: string} | null>(null);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const all = await dbGetAll<{id: string; kind?: string}>('toolState');
    setItems(
      all
        .filter((x): x is PersonalWarrantyRec => x.kind === 'b9_warranty')
        .sort((a, b) => a.expiryDateYmd.localeCompare(b.expiryDateYmd))
    );
  };

  useEffect(() => {
    void load();
  }, []);

  const pickReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 1024 * 1024) {
      setMsg('Receipt attachment must be <= 1 MB.');
      return;
    }
    const dataUrl = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result || ''));
      r.onerror = () => rej(new Error('Read failed'));
      r.readAsDataURL(f);
    });
    setAttachment({name: f.name, size: f.size, dataUrl});
    setMsg(`Attached ${f.name}.`);
  };

  const addItem = async () => {
    if (!productName.trim() || !expiryDateYmd) return;
    await dbPut('toolState', {
      id: genEventId('wrt'),
      kind: 'b9_warranty',
      productName: productName.trim(),
      retailer: retailer.trim(),
      purchaseDateYmd,
      warrantyMonths: Math.max(0, Number(warrantyMonths) || 0),
      expiryDateYmd,
      receiptRef: receiptRef.trim(),
      termsSummary: termsSummary.trim(),
      attachmentName: attachment?.name,
      attachmentSize: attachment?.size,
      attachmentDataUrl: attachment?.dataUrl,
    } satisfies PersonalWarrantyRec);
    setProductName('');
    setRetailer('');
    setReceiptRef('');
    setTermsSummary('');
    setAttachment(null);
    setMsg('Warranty document saved locally.');
    await load();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Product / Appliance *" className={inputCls} />
            <input value={retailer} onChange={(e) => setRetailer(e.target.value)} placeholder="Seller / Manufacturer" className={inputCls} />
            <input
              type="date"
              value={purchaseDateYmd}
              onChange={(e) => {
                const nextPurchase = e.target.value;
                setPurchaseDateYmd(nextPurchase);
                const autoExp = computeWarrantyExpiryYmd(nextPurchase, warrantyMonths);
                if (autoExp) setExpiryDateYmd(autoExp);
              }}
              title="Purchase Date"
              className={`${inputCls} font-mono`}
            />
            <input
              type="number"
              min={0}
              value={warrantyMonths}
              onChange={(e) => {
                const nextMonths = Number(e.target.value);
                setWarrantyMonths(nextMonths);
                const autoExp = computeWarrantyExpiryYmd(purchaseDateYmd, nextMonths);
                if (autoExp) setExpiryDateYmd(autoExp);
              }}
              placeholder="Months"
              title="Warranty Period (Months)"
              className={`${inputCls} font-mono`}
            />
            <input
              type="date"
              value={expiryDateYmd}
              onChange={(e) => setExpiryDateYmd(e.target.value)}
              title="Expiry Date (Editable)"
              className={`${inputCls} font-mono`}
            />
            <input value={receiptRef} onChange={(e) => setReceiptRef(e.target.value)} placeholder="Receipt / Order Ref" className={inputCls} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input value={termsSummary} onChange={(e) => setTermsSummary(e.target.value)} placeholder="Coverage terms summary (parts/labour exclusions)" className={`${inputCls} max-w-md`} />
            <label className={`${btnGhostCls} inline-flex items-center cursor-pointer`}>
              Attach Receipt Copy (max 1 MB)
              <input type="file" onChange={(e) => void pickReceipt(e)} className="hidden" />
            </label>
            <button onClick={() => void addItem()} className={btnPrimaryCls}>Save Warranty File</button>
            {msg && <span className="text-slate-600 dark:text-slate-300">{msg}</span>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {items.map((w) => {
            const cd = calcPersonalExpiryCountdown(w.expiryDateYmd, 45);
            return (
              <div key={w.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">{w.productName} {w.retailer ? `· ${w.retailer}` : ''}</div>
                  <div className="font-mono tabular-nums text-slate-500">
                    Purchased: {w.purchaseDateYmd} · Expires: {w.expiryDateYmd} ({w.warrantyMonths}m){w.receiptRef ? ` · Receipt: ${w.receiptRef}` : ''}
                  </div>
                  {w.termsSummary && <div className="text-slate-600 dark:text-slate-300">{w.termsSummary}</div>}
                </div>
                <div className="flex items-center gap-3">
                  {w.attachmentDataUrl && w.attachmentName && (
                    <a href={w.attachmentDataUrl} download={w.attachmentName} className="underline">{w.attachmentName}</a>
                  )}
                  <span className={`font-mono font-semibold ${cd.status === 'Expired' ? 'text-rose-600' : cd.status === 'Due Soon' ? 'text-amber-600' : 'text-emerald-600'}`}>
                    {cd.status}
                  </span>
                  <button onClick={async () => {await dbDelete('toolState', w.id); await load();}} className="text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
            );
          })}
          {items.length === 0 && <p className="text-slate-500">No warranty documents filed yet.</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// #900 Personal Administration Dashboard
const PersonalAdminDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [events, setEvents] = useState<EventPlannerRec[]>([]);
  const [guests, setGuests] = useState<EventGuestRecord[]>([]);
  const [appts, setAppts] = useState<PersonalAppointmentRec[]>([]);
  const [docs, setDocs] = useState<PersonalDocExpiryRec[]>([]);
  const [memberships, setMemberships] = useState<PersonalMembershipRec[]>([]);
  const [warranties, setWarranties] = useState<PersonalWarrantyRec[]>([]);
  const [tasks, setTasks] = useState<EventChecklistRec[]>([]);
  const [contactsCount, setContactsCount] = useState(0);
  const [hasIceCard, setHasIceCard] = useState(false);
  const [showEvents, setShowEvents] = useState(true);
  const [showExpiries, setShowExpiries] = useState(true);
  const [showSchedule, setShowSchedule] = useState(true);

  const loadAll = async () => {
    const [toolState, contactState] = await Promise.all([
      dbGetAll<{id: string; kind?: string}>('toolState'),
      dbGetAll<{id: string; kind?: string}>('contacts'),
    ]);
    setEvents(toolState.filter((x): x is EventPlannerRec => x.kind === 'b9_event'));
    setGuests(toolState.filter((x): x is EventGuestRecord => x.kind === 'b9_event_guest'));
    setAppts(toolState.filter((x): x is PersonalAppointmentRec => x.kind === 'b9_appointment'));
    setDocs(toolState.filter((x): x is PersonalDocExpiryRec => x.kind === 'b9_personal_doc'));
    setMemberships(toolState.filter((x): x is PersonalMembershipRec => x.kind === 'b9_membership'));
    setWarranties(toolState.filter((x): x is PersonalWarrantyRec => x.kind === 'b9_warranty'));
    setTasks(toolState.filter((x): x is EventChecklistRec => x.kind === 'b9_event_checklist'));
    setHasIceCard(toolState.some((x) => x.kind === 'b9_emergency_card'));
    setContactsCount(contactState.filter((x) => x.kind === 'b9_personal_contact').length);
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const today = todayYmdLocal();
  const upcomingEvents = useMemo(() => events.filter((e) => e.dateYmd >= today).sort((a, b) => a.dateYmd.localeCompare(b.dateYmd)), [events, today]);
  const rsvpSummary = useMemo(() => summarizeRsvpStatuses(guests), [guests]);
  const checkedInTotal = useMemo(() => guests.filter((g) => g.checkedIn).length, [guests]);
  const upcomingAppts = useMemo(() => appts.filter((a) => a.dateYmd >= today && a.status === 'Scheduled'), [appts, today]);
  const todayBusy = useMemo(
    () => appts.filter((a) => a.dateYmd === today && a.status !== 'Cancelled').map((a) => ({startTime: a.startTime, endTime: a.endTime})),
    [appts, today]
  );
  const todayFreeSlots = useMemo(
    () => findAvailableAppointmentSlots({workStart: '09:00', workEnd: '17:00', durationMinutes: 30, bufferMinutes: 10, busyPeriods: todayBusy}).slots,
    [todayBusy]
  );
  const expiringDocs = useMemo(
    () => docs.filter((d) => {
      const s = calcPersonalExpiryCountdown(d.expiryDateYmd, d.leadDays, today).status;
      return s === 'Due Soon' || s === 'Expired';
    }),
    [docs, today]
  );
  const expiringMemberships = useMemo(
    () => memberships.filter((m) => {
      const s = calcPersonalExpiryCountdown(m.renewalDateYmd, 30, today).status;
      return s === 'Due Soon' || s === 'Expired';
    }),
    [memberships, today]
  );
  const expiringWarranties = useMemo(
    () => warranties.filter((w) => {
      const s = calcPersonalExpiryCountdown(w.expiryDateYmd, 45, today).status;
      return s === 'Due Soon' || s === 'Expired';
    }),
    [warranties, today]
  );
  const pendingChecklistCount = useMemo(() => tasks.filter((t) => !t.done).length, [tasks]);

  const jump = (id: string) => {
    if (onOpenTool) onOpenTool(id);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={showEvents} onChange={(e) => setShowEvents(e.target.checked)} />
              Events & Attendance
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={showSchedule} onChange={(e) => setShowSchedule(e.target.checked)} />
              Appointments & Availability
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={showExpiries} onChange={(e) => setShowExpiries(e.target.checked)} />
              Expiries & Admin Records
            </label>
          </div>
          <button onClick={() => void loadAll()} className={btnGhostCls}>Refresh Live Totals</button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Upcoming Events</div>
            <div className="text-2xl font-mono font-semibold tabular-nums mt-1">{upcomingEvents.length}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Scheduled Appointments</div>
            <div className="text-2xl font-mono font-semibold tabular-nums mt-1">{upcomingAppts.length}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Expiring Alerts (Docs / Member / Warranty)</div>
            <div className="text-2xl font-mono font-semibold tabular-nums mt-1">
              {expiringDocs.length + expiringMemberships.length + expiringWarranties.length}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Open Checklist Tasks</div>
            <div className="text-2xl font-mono font-semibold tabular-nums mt-1">{pendingChecklistCount}</div>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {showEvents && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="font-semibold text-sm">Events & Guests Summary</div>
              <div>Total Planned Events: <strong className="font-mono">{events.length}</strong></div>
              <div>RSVP Accepted / Total: <strong className="font-mono">{rsvpSummary.accepted} / {rsvpSummary.total}</strong></div>
              <div>Guests Checked In (#879): <strong className="font-mono">{checkedInTotal}</strong></div>
              {upcomingEvents.slice(0, 3).map((ev) => (
                <div key={ev.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 font-mono">
                  {ev.dateYmd} · {ev.name}
                </div>
              ))}
              {onOpenTool && (
                <button onClick={() => jump('b9-876-event-planner')} className={btnGhostCls}>Open Event Planner</button>
              )}
            </div>
          )}

          {showSchedule && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="font-semibold text-sm">Appointments & Today's Open Slots</div>
              <div>Scheduled Upcoming: <strong className="font-mono">{upcomingAppts.length}</strong></div>
              <div>Open 30m Slots Remaining Today (09:00–17:00): <strong className="font-mono">{todayFreeSlots.length}</strong></div>
              <div>Personal Contacts Saved: <strong className="font-mono">{contactsCount}</strong></div>
              <div>Emergency ICE Card: <strong>{hasIceCard ? 'Ready' : 'Not configured'}</strong></div>
              {onOpenTool && (
                <button onClick={() => jump('b9-894-appointment-availability-planner')} className={btnGhostCls}>Open Availability Planner</button>
              )}
            </div>
          )}

          {showExpiries && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="font-semibold text-sm">Renewals & Document Expiries</div>
              <div>Documents Tracked / Due: <strong className="font-mono">{docs.length} / {expiringDocs.length}</strong></div>
              <div>Memberships Tracked / Due: <strong className="font-mono">{memberships.length} / {expiringMemberships.length}</strong></div>
              <div>Warranties Tracked / Due: <strong className="font-mono">{warranties.length} / {expiringWarranties.length}</strong></div>
              {expiringDocs.slice(0, 2).map((d) => (
                <div key={d.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 font-mono">
                  Doc due {d.expiryDateYmd}: {d.docName}
                </div>
              ))}
              {onOpenTool && (
                <button onClick={() => jump('b9-891-personal-document-expiry-calendar')} className={btnGhostCls}>Open Expiry Calendar</button>
              )}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch09EventsPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b9-889': return <EventBadgeGeneratorTool {...props} />;
    case 'b9-890': return <EventNameTagGeneratorTool {...props} />;
    case 'b9-891': return <PersonalDocExpiryTool {...props} />;
    case 'b9-892': return <PersonalAdminRecordsTool {...props} />;
    case 'b9-893': return <PersonalAppointmentRegisterTool {...props} />;
    case 'b9-894': return <AppointmentAvailabilityPlannerTool {...props} />;
    case 'b9-895': return <PersonalContactDirectoryTool {...props} />;
    case 'b9-896': return <EmergencyContactCardTool {...props} />;
    case 'b9-897': return <ImportantInfoEnvelopeTool {...props} />;
    case 'b9-898': return <PersonalMembershipRegisterTool {...props} />;
    case 'b9-899': return <PersonalWarrantyFileTool {...props} />;
    case 'b9-900': return <PersonalAdminDashboardTool {...props} />;
    default: return null;
  }
}
