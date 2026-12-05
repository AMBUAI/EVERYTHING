import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from './batch09BizEngines';
import {
  calculateContractRenewalReminder,
  calculateUserRuleDeadline,
  compareAgreementDrafts,
  computeFileSha256Hex,
  makeLegalId,
  sortChronologicalEvents,
  type TimelineEventItem,
} from './batch10LegalEngines';

export const LegalDisclaimerBanner: React.FC<{extra?: string}> = ({extra}) => (
  <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs leading-relaxed">
    <strong>Administrative &amp; Informational Tool Only:</strong> This offline workspace helps you organise your own records and drafts locally on this device. It is <strong>not legal advice</strong>, does not establish compliance with any jurisdiction, and does not sync with external government or court systems.{extra ? ` ${extra}` : ''}
  </div>
);

// Shared record interfaces (also read by #975 Dashboard)
export interface LegalCaseRec {
  id: string;
  kind: 'b10_legal_case';
  caseTitle: string;
  caseRef: string;
  authority: string;
  parties: string;
  importantDates: string;
  status: string;
  notes: string;
  attachmentNames: string[];
  history: Array<{at: string; note: string}>;
}

export interface EvidenceRec {
  id: string;
  kind: 'b10_evidence_item';
  evidenceId: string;
  description: string;
  dateCollected: string;
  source: string;
  fileRef: string;
  relatedEvent: string;
  notes: string;
}

export interface CustodyRec {
  id: string;
  kind: 'b10_custody_log';
  evidenceId: string;
  fromPerson: string;
  toPerson: string;
  dateTime: string;
  reason: string;
  sha256: string;
}

export interface ContractRec {
  id: string;
  kind: 'b10_contract';
  title: string;
  parties: string;
  startDate: string;
  endDate: string;
  renewalDate: string;
  status: 'Active' | 'Pending Renewal' | 'Expired' | 'Terminated';
  attachmentName: string;
  notes: string;
}

export interface ObligationRec {
  id: string;
  kind: 'b10_contract_obligation';
  contractId: string;
  contractTitle: string;
  obligation: string;
  responsibleParty: string;
  dueDate: string;
  status: 'Open' | 'In Progress' | 'Completed';
  clauseRef: string;
  notes: string;
}

// 951. LEGAL CASE RECORD ORGANISER
const LegalCaseOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [cases, setCases] = useState<LegalCaseRec[]>([]);
  const [caseTitle, setCaseTitle] = useState('');
  const [caseRef, setCaseRef] = useState('');
  const [authority, setAuthority] = useState('');
  const [parties, setParties] = useState('');
  const [importantDates, setImportantDates] = useState('');
  const [status, setStatus] = useState('Active');
  const [notes, setNotes] = useState('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [histNote, setHistNote] = useState<Record<string, string>>({});

  useEffect(() => {
    dbGetAll<LegalCaseRec>('business').then((all) => setCases(all.filter((x) => x.kind === 'b10_legal_case')));
  }, []);

  const addCase = async () => {
    if (!caseTitle.trim()) return;
    const rec: LegalCaseRec = {
      id: makeLegalId('lcase'),
      kind: 'b10_legal_case',
      caseTitle: caseTitle.trim(),
      caseRef: caseRef.trim(),
      authority: authority.trim(),
      parties: parties.trim(),
      importantDates: importantDates.trim(),
      status,
      notes: notes.trim(),
      attachmentNames: attachments,
      history: [{at: new Date().toISOString().slice(0, 16).replace('T', ' '), note: `Created (${status})`}],
    };
    await dbPut('business', rec);
    setCases((p) => [rec, ...p]);
    setCaseTitle(''); setCaseRef(''); setAuthority(''); setParties(''); setImportantDates(''); setNotes(''); setAttachments([]);
  };

  const appendHistory = async (rec: LegalCaseRec) => {
    const txt = (histNote[rec.id] || '').trim();
    if (!txt) return;
    const updated: LegalCaseRec = {
      ...rec,
      history: [{at: new Date().toISOString().slice(0, 16).replace('T', ' '), note: txt}, ...rec.history],
    };
    await dbPut('business', updated);
    setCases((p) => p.map((x) => x.id === rec.id ? updated : x));
    setHistNote((p) => ({...p, [rec.id]: ''}));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={caseTitle} onChange={(e) => setCaseTitle(e.target.value)} placeholder="Case title *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={caseRef} onChange={(e) => setCaseRef(e.target.value)} placeholder="Case reference / Docket #" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={authority} onChange={(e) => setAuthority(e.target.value)} placeholder="Court or authority" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={parties} onChange={(e) => setParties(e.target.value)} placeholder="Parties involved" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={importantDates} onChange={(e) => setImportantDates(e.target.value)} placeholder="Important dates (e.g. Filing 2026-03-10)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Active', 'Pending Hearing', 'Under Review', 'On Hold', 'Closed'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Private administrative notes..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap items-center gap-3">
            <label className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 cursor-pointer font-medium">
              Attach File References
              <input type="file" multiple className="hidden" onChange={(e) => setAttachments(Array.from(e.target.files || []).map((f) => `${f.name} (${Math.round(f.size / 1024)} KB)`))} />
            </label>
            {attachments.length > 0 && <span className="font-mono text-slate-500">{attachments.join(', ')}</span>}
            <button type="button" onClick={addCase} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold ml-auto">Save Case Record</button>
          </div>
        </div>

        <div className="space-y-3">
          {cases.map((c) => (
            <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <div className="font-bold text-sm">{c.caseTitle} <span className="font-mono text-xs text-blue-600">{c.caseRef}</span></div>
                  <div className="text-slate-500">{c.authority || 'No authority listed'} · Parties: {c.parties || '—'} · Status: <strong>{c.status}</strong></div>
                  {c.importantDates && <div className="font-mono text-[11px] mt-0.5">Key dates: {c.importantDates}</div>}
                  {c.notes && <p className="mt-1">{c.notes}</p>}
                  {c.attachmentNames.length > 0 && <div className="font-mono text-[11px] text-slate-500 mt-1">Attachments: {c.attachmentNames.join(', ')}</div>}
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', c.id); setCases((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600 shrink-0">Delete</button>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex gap-2">
                  <input value={histNote[c.id] || ''} onChange={(e) => setHistNote((p) => ({...p, [c.id]: e.target.value}))} placeholder="Append chronological history note..." className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <button type="button" onClick={() => appendHistory(c)} className="px-3 h-8 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Add Entry</button>
                </div>
                {c.history.map((h, i) => <div key={i} className="font-mono text-[11px] text-slate-500">[{h.at}] {h.note}</div>)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 952. CASE TIMELINE BUILDER
const CaseTimelineTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [events, setEvents] = useState<TimelineEventItem[]>([]);
  const [evidenceItems, setEvidenceItems] = useState<EvidenceRec[]>([]);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [eventTitle, setEventTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [evRef, setEvRef] = useState('');
  const [source, setSource] = useState('');
  const [notes, setNotes] = useState('');
  const [order, setOrder] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('business').then((all) => {
      setEvents(all.filter((x): x is TimelineEventItem => x.kind === 'b10_legal_timeline'));
      setEvidenceItems(all.filter((x): x is EvidenceRec => x.kind === 'b10_evidence_item'));
    });
  }, []);

  const sorted = useMemo(() => sortChronologicalEvents(events, order), [events, order]);

  const addEvent = async () => {
    if (!date || !eventTitle.trim()) return;
    const rec: TimelineEventItem = {
      id: makeLegalId('tl'),
      kind: 'b10_legal_timeline',
      date,
      event: eventTitle.trim(),
      description: desc.trim(),
      evidenceRef: evRef.trim(),
      source: source.trim(),
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    };
    await dbPut('business', rec);
    setEvents((p) => [...p, rec]);
    setEventTitle(''); setDesc(''); setEvRef(''); setSource(''); setNotes('');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      'Case Chronology & Timeline Report',
      `${sorted.length} user-recorded events (${order === 'asc' ? 'Oldest to Newest' : 'Newest to Oldest'})`,
      sorted.map((ev) => ({
        heading: `${ev.date} — ${ev.event}`,
        lines: [
          ev.description || 'No description',
          `Evidence Ref: ${ev.evidenceRef || 'None'} | Source: ${ev.source || 'User record'}`,
          ...(ev.notes ? [`Notes: ${ev.notes}`] : []),
        ],
      }))
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'case-timeline-report.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="Event title *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1">
              <input value={evRef} onChange={(e) => setEvRef(e.target.value)} placeholder="Evidence Ref (e.g. EX-001)" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              {evidenceItems.length > 0 && (
                <select onChange={(e) => { if (e.target.value) setEvRef(e.target.value); }} className="h-9 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">Link #954</option>
                  {evidenceItems.map((e) => <option key={e.id} value={e.evidenceId}>{e.evidenceId}</option>)}
                </select>
              )}
            </div>
            <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Source (e.g. Email / Order)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Additional notes" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={addEvent} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Add Timeline Event</button>
            <button type="button" onClick={() => setOrder((o) => o === 'asc' ? 'desc' : 'asc')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Order: {order === 'asc' ? 'Oldest First' : 'Newest First'}</button>
            <button type="button" onClick={exportPdf} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export PDF</button>
            <button type="button" onClick={() => downloadText(['Date,Event,EvidenceRef,Source,Description,Notes', ...sorted.map((s) => `${s.date},"${s.event}","${s.evidenceRef}","${s.source}","${s.description}","${s.notes}"`)].join('\n'), 'case-timeline.csv', 'text/csv')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {sorted.length === 0 && <div className="p-4 text-slate-500">No timeline entries yet.</div>}
          {sorted.map((ev) => (
            <div key={ev.id} className="p-3.5 flex justify-between gap-3">
              <div>
                <div className="font-mono text-blue-600 font-bold">{ev.date} <span className="font-sans text-slate-900 dark:text-white ml-1">{ev.event}</span></div>
                {ev.description && <div className="mt-0.5">{ev.description}</div>}
                <div className="text-[11px] text-slate-500 mt-0.5">Evidence: {ev.evidenceRef || '—'} · Source: {ev.source || '—'} {ev.notes ? `· ${ev.notes}` : ''}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', ev.id); setEvents((p) => p.filter((x) => x.id !== ev.id)); }} className="text-rose-600 shrink-0">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 953. LEGAL DEADLINE CALCULATOR
const LegalDeadlineTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState<'calendar' | 'working'>('working');
  const [days, setDays] = useState('14');
  const [includeStart, setIncludeStart] = useState(false);
  const [excludeWeekends, setExcludeWeekends] = useState(true);
  const [rollEnd, setRollEnd] = useState(true);
  const [holidaysText, setHolidaysText] = useState('');

  const res = useMemo(
    () =>
      calculateUserRuleDeadline({
        startDateIso: startDate,
        mode,
        days: Number(days),
        includeStartDate: includeStart,
        excludeWeekdays: excludeWeekends ? [0, 6] : [],
        userHolidayDates: holidaysText.split(/[\s,;]+/).filter(Boolean),
        rollForwardNonWorkingEnd: rollEnd,
      }),
    [startDate, mode, days, includeStart, excludeWeekends, holidaysText, rollEnd]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Never rely solely on automated date arithmetic for court or statutory filings. Always verify applicable counting rules, local court holidays, and service rules independently." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label>Start / Trigger Date<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Counting Mode
              <select value={mode} onChange={(e) => setMode(e.target.value as 'calendar' | 'working')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="working">Working Days (User-Selected Exclusions)</option>
                <option value="calendar">Calendar Days</option>
              </select>
            </label>
            <label>Number of Days<input type="number" min={0} max={3650} value={days} onChange={(e) => setDays(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={includeStart} onChange={(e) => setIncludeStart(e.target.checked)} />Include start date as Day 1</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={excludeWeekends} onChange={(e) => setExcludeWeekends(e.target.checked)} />Exclude Sat &amp; Sun</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={rollEnd} onChange={(e) => setRollEnd(e.target.checked)} />If calendar end lands on excluded day, roll forward</label>
          </div>
          <label className="block">User-Entered Excluded Holidays (YYYY-MM-DD, comma or newline separated)
            <input value={holidaysText} onChange={(e) => setHolidaysText(e.target.value)} placeholder="2026-01-01, 2026-12-25" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {!res.ok ? (
            <p className="text-rose-600 font-semibold">{res.error}</p>
          ) : (
            <>
              <div className="text-sm font-mono">Estimated Target Date: <strong className="text-base text-blue-600">{res.targetDateIso}</strong> ({res.calendarSpanDays} calendar days after start)</div>
              <p className="text-slate-600 dark:text-slate-400">{res.ruleSummary}</p>
              {res.skippedDates.length > 0 && (
                <div className="text-[11px] font-mono text-slate-500">Skipped ({res.skippedDates.length}): {res.skippedDates.slice(0, 12).map((s) => `${s.date} (${s.reason})`).join(' · ')}{res.skippedDates.length > 12 ? ' ...' : ''}</div>
              )}
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// 954. EVIDENCE REGISTER
const EvidenceRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<EvidenceRec[]>([]);
  const [evId, setEvId] = useState('EX-001');
  const [desc, setDesc] = useState('');
  const [dateCollected, setDateCollected] = useState(() => new Date().toISOString().slice(0, 10));
  const [source, setSource] = useState('');
  const [fileRef, setFileRef] = useState('');
  const [relEvent, setRelEvent] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<EvidenceRec>('business').then((all) => setItems(all.filter((x) => x.kind === 'b10_evidence_item')));
  }, []);

  const addItem = async () => {
    if (!evId.trim() || !desc.trim()) return;
    const rec: EvidenceRec = {
      id: makeLegalId('ev'),
      kind: 'b10_evidence_item',
      evidenceId: evId.trim(),
      description: desc.trim(),
      dateCollected,
      source: source.trim(),
      fileRef: fileRef.trim(),
      relatedEvent: relEvent.trim(),
      notes: notes.trim(),
    };
    await dbPut('business', rec);
    setItems((p) => [rec, ...p]);
    setEvId((prev) => `EX-${String(items.length + 2).padStart(3, '0')}`);
    setDesc(''); setSource(''); setFileRef(''); setRelEvent(''); setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Records metadata indexes only; original files selected by you are read-only and never modified." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={evId} onChange={(e) => setEvId(e.target.value)} placeholder="Evidence ID *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="date" value={dateCollected} onChange={(e) => setDateCollected(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Source (e.g. Sender / Portal)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
            <input value={fileRef} onChange={(e) => setFileRef(e.target.value)} placeholder="File reference / Folder path" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={relEvent} onChange={(e) => setRelEvent(e.target.value)} placeholder="Related timeline event" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 cursor-pointer">
              Pick Local File Name
              <input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setFileRef(`${f.name} (${f.size} B)`); }} />
            </label>
            <button type="button" onClick={addItem} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold ml-auto">Index Evidence Item</button>
            <button type="button" onClick={() => downloadText(['EvidenceID,DateCollected,Source,FileRef,RelatedEvent,Description,Notes', ...items.map((i) => `"${i.evidenceId}",${i.dateCollected},"${i.source}","${i.fileRef}","${i.relatedEvent}","${i.description}","${i.notes}"`)].join('\n'), 'evidence-register.csv', 'text/csv')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {items.map((i) => (
            <div key={i.id} className="p-3.5 flex justify-between gap-3">
              <div>
                <div className="font-mono font-bold">{i.evidenceId} <span className="font-sans font-semibold ml-1">{i.description}</span></div>
                <div className="text-[11px] text-slate-500">Collected: {i.dateCollected} · Source: {i.source || '—'} · File: {i.fileRef || '—'} · Event: {i.relatedEvent || '—'}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', i.id); setItems((p) => p.filter((x) => x.id !== i.id)); }} className="text-rose-600 shrink-0">Remove</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 955. EVIDENCE CHAIN-OF-CUSTODY LOG
const ChainOfCustodyTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<CustodyRec[]>([]);
  const [evId, setEvId] = useState('');
  const [fromP, setFromP] = useState('');
  const [toP, setToP] = useState('');
  const [dt, setDt] = useState(() => new Date().toISOString().slice(0, 16));
  const [reason, setReason] = useState('');
  const [sha256, setSha256] = useState('');

  useEffect(() => {
    dbGetAll<CustodyRec>('business').then((all) => setLogs(all.filter((x) => x.kind === 'b10_custody_log')));
  }, []);

  const hashFile = async (f: File | undefined) => {
    if (!f) return;
    setSha256(await computeFileSha256Hex(f));
  };

  const addLog = async () => {
    if (!evId.trim() || !fromP.trim() || !toP.trim()) return;
    const rec: CustodyRec = {
      id: makeLegalId('coc'),
      kind: 'b10_custody_log',
      evidenceId: evId.trim(),
      fromPerson: fromP.trim(),
      toPerson: toP.trim(),
      dateTime: dt,
      reason: reason.trim(),
      sha256: sha256.trim(),
    };
    await dbPut('business', rec);
    setLogs((p) => [rec, ...p]);
    setReason(''); setSha256('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="This log is strictly user-maintained. It does not independently certify legal chain of custody or prove file authenticity." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={evId} onChange={(e) => setEvId(e.target.value)} placeholder="Evidence ID *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={fromP} onChange={(e) => setFromP(e.target.value)} placeholder="Person transferring *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={toP} onChange={(e) => setToP(e.target.value)} placeholder="Person receiving *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="datetime-local" value={dt} onChange={(e) => setDt(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Transfer reason" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 cursor-pointer font-medium">
              Compute SHA-256 (Optional)
              <input type="file" className="hidden" onChange={(e) => hashFile(e.target.files?.[0])} />
            </label>
            <input value={sha256} onChange={(e) => setSha256(e.target.value)} placeholder="Optional SHA-256 checksum" className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={addLog} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Record Custody Transfer</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono">
          {logs.map((l) => (
            <div key={l.id} className="p-3.5 space-y-0.5">
              <div><strong>{l.evidenceId}</strong> · {l.dateTime} · {l.fromPerson} → {l.toPerson}</div>
              {l.reason && <div className="font-sans text-slate-600 dark:text-slate-400">Reason: {l.reason}</div>}
              {l.sha256 && <div className="text-[11px] text-slate-500 break-all">SHA-256: {l.sha256}</div>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 956. AFFIDAVIT DRAFT ORGANISER
const AffidavitDraftTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [title, setTitle] = useState('Draft Sworn Statement / Affidavit Outline');
  const [declarant, setDeclarant] = useState('Full Name, Residence Address, Occupation');
  const [paragraphs, setParagraphs] = useState([
    '1. I am the declarant named above and make this draft statement based on my personal knowledge.',
    '2. On [Date], the following event occurred: [Describe factual chronology].',
  ]);
  const [refs, setRefs] = useState('Exhibit A — Correspondence dated [Date]');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [sigBlock, setSigBlock] = useState('Declarant Signature: ________________________    Date: ____________');

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      title,
      'DRAFT ORGANISER OUTPUT — Verify execution, witnessing & notarisation rules locally',
      [
        {heading: 'Declarant Information', lines: [declarant]},
        {heading: 'Statement Paragraphs', lines: paragraphs},
        {heading: 'Supporting References', lines: [refs]},
        {heading: 'Date & Execution Block', lines: [`Draft Date: ${dateStr}`, sigBlock]},
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'affidavit-draft-outline.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Formal execution, oaths/affirmations, witnessing, stamp duty, and notarisation requirements vary strictly by local court and jurisdiction." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label>Heading<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Date<input type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <label className="block">Declarant Details<input value={declarant} onChange={(e) => setDeclarant(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="space-y-2">
            <div className="flex justify-between items-center"><span className="font-semibold">Numbered Statement Paragraphs</span><button type="button" onClick={() => setParagraphs((p) => [...p, `${p.length + 1}. `])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Paragraph</button></div>
            {paragraphs.map((p, i) => (
              <div key={i} className="flex gap-2">
                <textarea value={p} onChange={(e) => setParagraphs((arr) => arr.map((x, idx) => idx === i ? e.target.value : x))} rows={2} className="flex-1 p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <button type="button" onClick={() => setParagraphs((arr) => arr.filter((_, idx) => idx !== i))} className="text-rose-600 px-2">×</button>
              </div>
            ))}
          </div>
          <label className="block">Supporting References<input value={refs} onChange={(e) => setRefs(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="block">Signature Block<input value={sigBlock} onChange={(e) => setSigBlock(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Draft PDF</button>
        </div>
      </div>
    </ToolShell>
  );
};

// 957. DECLARATION DOCUMENT BUILDER
const DeclarationBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [title, setTitle] = useState('Neutral Written Declaration');
  const [declarant, setDeclarant] = useState('Name, Identification Ref, Contact Details');
  const [statement, setStatement] = useState('I hereby state the following facts for administrative record-keeping purposes:');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [place, setPlace] = useState('City, Country');

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(title, `Neutral Draft | Date: ${dateStr} | Place: ${place}`, [
      {heading: 'Declarant Details', lines: [declarant]},
      {heading: 'Declaration Text', lines: statement.split(/\r?\n/)},
      {heading: 'Execution Field', lines: [`Date: ${dateStr}`, `Place: ${place}`, 'Signature: ______________________________']},
    ]);
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'declaration-draft.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Uses neutral user-defined templates and does not imply official or governmental acceptance." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label>Declaration Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Date<input type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Place<input value={place} onChange={(e) => setPlace(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <label className="block">Declarant Details<input value={declarant} onChange={(e) => setDeclarant(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="block">Statement Text<textarea value={statement} onChange={(e) => setStatement(e.target.value)} rows={4} className="w-full p-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="flex gap-2">
            <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Declaration PDF</button>
            <button type="button" onClick={() => downloadText(`${title}\n\n${declarant}\n\n${statement}\n\nDate: ${dateStr}\nPlace: ${place}\nSignature: ___________________\n`, 'declaration-draft.txt')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export TXT</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 958. CONTRACT RECORD ORGANISER
const ContractOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [contracts, setContracts] = useState<ContractRec[]>([]);
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState('');
  const [parties, setParties] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [renewalDate, setRenewalDate] = useState('');
  const [status, setStatus] = useState<ContractRec['status']>('Active');
  const [attach, setAttach] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<ContractRec>('business').then((all) => setContracts(all.filter((x) => x.kind === 'b10_contract')));
  }, []);

  const addContract = async () => {
    if (!title.trim()) return;
    const rec: ContractRec = {
      id: makeLegalId('ctr'),
      kind: 'b10_contract',
      title: title.trim(),
      parties: parties.trim(),
      startDate,
      endDate,
      renewalDate,
      status,
      attachmentName: attach.trim(),
      notes: notes.trim(),
    };
    await dbPut('business', rec);
    setContracts((p) => [rec, ...p]);
    setTitle(''); setParties(''); setAttach(''); setNotes('');
  };

  const filtered = contracts.filter((c) => `${c.title} ${c.parties} ${c.status}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Contract title *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={parties} onChange={(e) => setParties(e.target.value)} placeholder="Parties" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={status} onChange={(e) => setStatus(e.target.value as ContractRec['status'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Active', 'Pending Renewal', 'Expired', 'Terminated'].map((s) => <option key={s}>{s}</option>)}
            </select>
            <label>Start Date<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>End Date<input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Renewal Decision Date<input type="date" value={renewalDate} onChange={(e) => setRenewalDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <label className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 cursor-pointer">Attach File Name<input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setAttach(f.name); }} /></label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Contract notes..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addContract} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Save Contract Record</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search contracts..." className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          {filtered.map((c) => {
            const expiry = c.endDate ? calculateContractRenewalReminder(c.endDate, 30) : null;
            return (
              <div key={c.id} className="p-3 rounded border border-slate-200 dark:border-slate-800 flex justify-between items-center gap-2">
                <div>
                  <div className="font-bold">{c.title} ({c.status})</div>
                  <div className="text-[11px] text-slate-500">Parties: {c.parties || '—'} · End: {c.endDate || '—'} {expiry?.ok ? `(${expiry.daysUntilEnd}d left)` : ''} {c.attachmentName ? `· File: ${c.attachmentName}` : ''}</div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', c.id); setContracts((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600">Delete</button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// 959. CONTRACT OBLIGATION TRACKER
const ContractObligationTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [obligations, setObligations] = useState<ObligationRec[]>([]);
  const [contracts, setContracts] = useState<ContractRec[]>([]);
  const [contractId, setContractId] = useState('');
  const [obligation, setObligation] = useState('');
  const [party, setParty] = useState('');
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [clauseRef, setClauseRef] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('business').then((all) => {
      setObligations(all.filter((x): x is ObligationRec => x.kind === 'b10_contract_obligation'));
      setContracts(all.filter((x): x is ContractRec => x.kind === 'b10_contract'));
    });
  }, []);

  const addObligation = async () => {
    if (!obligation.trim()) return;
    const ctr = contracts.find((c) => c.id === contractId);
    const rec: ObligationRec = {
      id: makeLegalId('obl'),
      kind: 'b10_contract_obligation',
      contractId,
      contractTitle: ctr?.title || 'Standalone Agreement',
      obligation: obligation.trim(),
      responsibleParty: party.trim(),
      dueDate,
      status: 'Open',
      clauseRef: clauseRef.trim(),
      notes: notes.trim(),
    };
    await dbPut('business', rec);
    setObligations((p) => [rec, ...p]);
    setObligation(''); setClauseRef(''); setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Tracks obligations manually extracted by you; does not automatically interpret contract clauses." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select value={contractId} onChange={(e) => setContractId(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="">Link to saved contract (#958)...</option>
            {contracts.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          <input value={obligation} onChange={(e) => setObligation(e.target.value)} placeholder="Obligation description *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
          <input value={party} onChange={(e) => setParty(e.target.value)} placeholder="Responsible party" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={clauseRef} onChange={(e) => setClauseRef(e.target.value)} placeholder="Clause ref (e.g. §4.2)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 sm:col-span-2" />
          <button type="button" onClick={addObligation} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Obligation</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {obligations.map((o) => (
            <div key={o.id} className="p-3.5 flex justify-between items-center gap-2">
              <div>
                <div className="font-bold">{o.obligation} <span className="font-mono text-blue-600">{o.clauseRef}</span></div>
                <div className="text-[11px] text-slate-500">{o.contractTitle} · Owner: {o.responsibleParty || '—'} · Due: {o.dueDate || '—'}</div>
              </div>
              <div className="flex items-center gap-2">
                <select value={o.status} onChange={async (e) => { const next = {...o, status: e.target.value as ObligationRec['status']}; await dbPut('business', next); setObligations((p) => p.map((x) => x.id === o.id ? next : x)); }} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Open', 'In Progress', 'Completed'].map((s) => <option key={s}>{s}</option>)}
                </select>
                <button type="button" onClick={async () => { await dbDelete('business', o.id); setObligations((p) => p.filter((x) => x.id !== o.id)); }} className="text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 960. CONTRACT RENEWAL PLANNER
export interface RenewalPlanRec {
  id: string;
  kind: 'b10_contract_renewal';
  contractTitle: string;
  endDate: string;
  noticeDays: number;
  reminderDate: string;
  decision: 'Undecided' | 'Renew' | 'Renegotiate' | 'Terminate';
  status: string;
}

const ContractRenewalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [plans, setPlans] = useState<RenewalPlanRec[]>([]);
  const [contracts, setContracts] = useState<ContractRec[]>([]);
  const [title, setTitle] = useState('');
  const [endDate, setEndDate] = useState(() => new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10));
  const [noticeDays, setNoticeDays] = useState('30');
  const [decision, setDecision] = useState<RenewalPlanRec['decision']>('Undecided');

  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('business').then((all) => {
      setPlans(all.filter((x): x is RenewalPlanRec => x.kind === 'b10_contract_renewal'));
      setContracts(all.filter((x): x is ContractRec => x.kind === 'b10_contract'));
    });
  }, []);

  const calc = useMemo(() => calculateContractRenewalReminder(endDate, Number(noticeDays)), [endDate, noticeDays]);

  const savePlan = async () => {
    if (!title.trim() || !calc.ok) return;
    const rec: RenewalPlanRec = {
      id: makeLegalId('ren'),
      kind: 'b10_contract_renewal',
      contractTitle: title.trim(),
      endDate,
      noticeDays: Number(noticeDays),
      reminderDate: calc.reminderDateIso,
      decision,
      status: calc.urgency,
    };
    await dbPut('business', rec);
    setPlans((p) => [rec, ...p]);
    setTitle('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Reminder dates are calculated strictly from your entered contract end date and assumed notice days — always check the signed agreement notice clause." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
            <label>Contract Name<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Office Lease" className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>End Date<input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Assumed Notice Days<input type="number" min={0} max={365} value={noticeDays} onChange={(e) => setNoticeDays(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Decision
              <select value={decision} onChange={(e) => setDecision(e.target.value as RenewalPlanRec['decision'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Undecided', 'Renew', 'Renegotiate', 'Terminate'].map((d) => <option key={d}>{d}</option>)}
              </select>
            </label>
          </div>
          {contracts.length > 0 && (
            <div className="flex flex-wrap gap-1.5 items-center">
              <span className="text-slate-500">Prefill from Contract (#958):</span>
              {contracts.map((c) => (
                <button key={c.id} type="button" onClick={() => { setTitle(c.title); if (c.endDate) setEndDate(c.endDate); }} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{c.title}</button>
              ))}
            </div>
          )}
          {calc.ok && (
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap justify-between items-center gap-2">
              <span>Reminder Date: <strong>{calc.reminderDateIso}</strong> ({calc.daysUntilReminder}d from today) · Window: <strong>{calc.urgency}</strong></span>
              <button type="button" onClick={savePlan} className="px-3.5 py-1.5 rounded bg-blue-600 text-white font-sans font-semibold">Save Reminder</button>
            </div>
          )}
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {plans.map((p) => (
            <div key={p.id} className="p-3.5 flex justify-between items-center">
              <div>
                <div className="font-bold">{p.contractTitle} · {p.decision}</div>
                <div className="font-mono text-[11px] text-slate-500">Reminder: {p.reminderDate} ({p.noticeDays}d notice) · End: {p.endDate} · {p.status}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', p.id); setPlans((arr) => arr.filter((x) => x.id !== p.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 961. AGREEMENT COMPARISON WORKSPACE
const AgreementComparisonTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [draftA, setDraftA] = useState('Clause 1: Term is 12 months.\nClause 2: Notice requires 30 days written email.\nClause 3: Payment due within 15 days.');
  const [draftB, setDraftB] = useState('Clause 1: Term is 24 months.\nClause 2: Notice requires 60 days registered notice.\nClause 3: Payment due within 15 days.\nClause 4: Late fee schedule mutually agreed.');
  const cmp = useMemo(() => compareAgreementDrafts(draftA, draftB), [draftA, draftB]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Displays literal text differences only; never draws legal conclusions about enforceability or materiality of edits." />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <textarea value={draftA} onChange={(e) => setDraftA(e.target.value)} rows={6} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono" />
          <textarea value={draftB} onChange={(e) => setDraftB(e.target.value)} rows={6} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-mono">Lines added: <strong className="text-emerald-600">+{cmp.addedClauses}</strong> · Lines removed: <strong className="text-rose-600">-{cmp.removedClauses}</strong></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono whitespace-pre-wrap leading-relaxed">
            {cmp.wordDiffs.map((part, i) => (
              <span key={i} className={part.added ? 'bg-emerald-200 dark:bg-emerald-900/60 px-0.5 rounded' : part.removed ? 'bg-rose-200 dark:bg-rose-900/60 line-through px-0.5 rounded' : ''}>{part.value}</span>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 962. CONSENT FORM BUILDER
const ConsentFormBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [title, setTitle] = useState('Participant Information & Consent Form Draft');
  const [purpose, setPurpose] = useState('Survey / workshop participation for internal research.');
  const [dataCollected, setDataCollected] = useState('Name (optional), role, and questionnaire responses.');
  const [statements, setStatements] = useState(['I understand participation is voluntary and I may withdraw at any time.', 'I consent to the stated data collection for the described purpose.']);
  const [optChoice, setOptChoice] = useState('Optional: I agree to be contacted for follow-up clarification.');

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      title,
      'DRAFT CONSENT FORM — Verify compliance under applicable local data-protection & consent laws',
      [
        {heading: 'Purpose', lines: [purpose]},
        {heading: 'Information Collected', lines: [dataCollected]},
        {heading: 'Consent Statements', lines: statements.map((s) => `[ ] ${s}`)},
        {heading: 'Optional Selection', lines: [`[ ] ${optChoice}`]},
        {heading: 'Signature & Date', lines: ['Participant Name: ___________________', 'Signature: ___________________   Date: ___________']},
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'consent-form-draft.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Consent requirements (age of majority, GDPR/DPDP/HIPAA/IRB disclosures) differ strictly by jurisdiction; consult legal or ethics review before deployment." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Form Title" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
          <textarea value={purpose} onChange={(e) => setPurpose(e.target.value)} rows={2} placeholder="Purpose" className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea value={dataCollected} onChange={(e) => setDataCollected(e.target.value)} rows={2} placeholder="Information collected" className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea value={statements.join('\n')} onChange={(e) => setStatements(e.target.value.split('\n'))} rows={3} placeholder="One consent statement per line" className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={optChoice} onChange={(e) => setOptChoice(e.target.value)} placeholder="Optional selection" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Draft PDF</button>
        </div>
      </div>
    </ToolShell>
  );
};

// 963. PRIVACY NOTICE DRAFT BUILDER
const PrivacyNoticeBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [org, setOrg] = useState('Organisation / App Name');
  const [collected, setCollected] = useState('Account contact email and user-submitted support attachments.');
  const [purpose, setPurpose] = useState('Responding to customer inquiries and maintaining service records.');
  const [storage, setStorage] = useState('Encrypted local storage / designated infrastructure region.');
  const [sharing, setSharing] = useState('Not sold to third parties; disclosed only as described.');
  const [retention, setRetention] = useState('Retained only for the period specified by internal retention schedule.');
  const [contactInfo, setContactInfo] = useState('privacy@example.org');
  const [choices, setChoices] = useState('Request access, correction, or deletion by emailing the contact above.');

  const markdown = `# DRAFT PRIVACY NOTICE — ${org}\n*(Draft outline only; requires jurisdiction-specific legal review before publication)*\n\n## 1. Information Collected\n${collected}\n\n## 2. Purpose of Processing\n${purpose}\n\n## 3. Data Storage\n${storage}\n\n## 4. Sharing & Disclosure\n${sharing}\n\n## 5. Retention\n${retention}\n\n## 6. User Choices\n${choices}\n\n## 7. Contact Information\n${contactInfo}\n`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <LegalDisclaimerBanner extra="Clearly labelled as an unreviewed draft requiring jurisdiction-specific privacy review." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label>Organisation Name<input value={org} onChange={(e) => setOrg(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Privacy Contact<input value={contactInfo} onChange={(e) => setContactInfo(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Information Collected<textarea value={collected} onChange={(e) => setCollected(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Purpose<textarea value={purpose} onChange={(e) => setPurpose(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Storage<textarea value={storage} onChange={(e) => setStorage(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Sharing<textarea value={sharing} onChange={(e) => setSharing(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Retention<textarea value={retention} onChange={(e) => setRetention(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>User Choices<textarea value={choices} onChange={(e) => setChoices(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <button type="button" onClick={() => downloadText(markdown, 'privacy-notice-draft.md', 'text/markdown')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Privacy Notice Draft (.md)</button>
      </div>
    </ToolShell>
  );
};

export function renderBatch10LegalPartA(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b10-951': return <LegalCaseOrganiserTool {...props} />;
    case 'b10-952': return <CaseTimelineTool {...props} />;
    case 'b10-953': return <LegalDeadlineTool {...props} />;
    case 'b10-954': return <EvidenceRegisterTool {...props} />;
    case 'b10-955': return <ChainOfCustodyTool {...props} />;
    case 'b10-956': return <AffidavitDraftTool {...props} />;
    case 'b10-957': return <DeclarationBuilderTool {...props} />;
    case 'b10-958': return <ContractOrganiserTool {...props} />;
    case 'b10-959': return <ContractObligationTool {...props} />;
    case 'b10-960': return <ContractRenewalTool {...props} />;
    case 'b10-961': return <AgreementComparisonTool {...props} />;
    case 'b10-962': return <ConsentFormBuilderTool {...props} />;
    case 'b10-963': return <PrivacyNoticeBuilderTool {...props} />;
    default: return null;
  }
}
