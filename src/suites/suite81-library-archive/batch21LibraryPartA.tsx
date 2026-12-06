import React, {useEffect, useMemo, useState} from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import {BellPlus, Download} from 'lucide-react';
import {createSharedReminderB14, escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {calcLibraryFine, daysBetweenYmd, reconcileLibraryStocktake} from './batch21LibraryEngines';

export function renderBatch21LibraryPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b21-2026') return <LibraryCatalogueManager />;
  if (k === 'b21-2027') return <LibraryAccessionRegister />;
  if (k === 'b21-2028') return <LibraryClassificationPlanner />;
  if (k === 'b21-2029') return <LibraryBarcodeLabelGenerator />;
  if (k === 'b21-2030') return <LibraryMemberManager />;
  if (k === 'b21-2031') return <LibraryRenewalTracker />;
  if (k === 'b21-2032') return <LibraryIssueReturnManager />;
  if (k === 'b21-2033') return <LibraryOverdueTracker />;
  if (k === 'b21-2034') return <LibraryHoldQueueManager />;
  if (k === 'b21-2035') return <LibraryFineWorksheet />;
  if (k === 'b21-2036') return <LibraryStocktakeManager />;
  if (k === 'b21-2037') return <LibraryLostDamagedRegister />;
  if (k === 'b21-2038') return <LibraryAcquisitionPlanner />;
  return null;
}

function LibraryCatalogueManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_catalogue"
      title="Library Collection Catalogue Manager"
      filenamePrefix="library-catalogue"
      fields={[
        {key: 'title', label: 'Work Title', required: true, placeholder: 'Introduction to Algorithms'},
        {key: 'authors', label: 'Author(s)', required: true, placeholder: 'Cormen, Leiserson, Rivest, Stein'},
        {key: 'publisher', label: 'Publisher', required: true, placeholder: 'MIT Press'},
        {key: 'isbnIssn', label: 'ISBN / ISSN', placeholder: '978-0262046305'},
        {key: 'category', label: 'Subject Category', type: 'select', options: ['Computer Science', 'Literature', 'History & Archives', 'Science & Engineering', 'Social Sciences', 'Arts & Humanities', 'Reference']},
        {key: 'pubYear', label: 'Pub Year', type: 'number', defaultValue: 2022},
        {key: 'edition', label: 'Edition / Language', placeholder: '4th Ed · English'},
      ]}
    />
  );
}

function LibraryAccessionRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_accession"
      title="Library Accession Register"
      filenamePrefix="library-accessions"
      notice="Enforces unique accession numbers across catalogued physical holdings."
      noticeTone="blue"
      fields={[
        {key: 'accessionNo', label: 'Accession Number', required: true, placeholder: 'LIB-2026-0142'},
        {key: 'title', label: 'Book / Item Title', required: true, placeholder: 'Introduction to Algorithms'},
        {key: 'acquisitionDate', label: 'Acquisition Date', type: 'date', defaultValue: todayYmd()},
        {key: 'source', label: 'Source / Vendor', required: true, placeholder: 'Academic Books Ltd.'},
        {key: 'itemType', label: 'Binding / Format', type: 'select', options: ['Hardcover', 'Paperback', 'Reference Folio', 'Periodical Bound', 'Audio / Disc', 'Map / Plate']},
        {key: 'cost', label: 'Purchase Cost', type: 'number', defaultValue: 72},
        {key: 'status', label: 'Shelf Status', type: 'select', options: ['Available', 'Issued', 'Reserved', 'Binding / Repair', 'Lost / Withdrawn']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const acc = String(draft.accessionNo || '').trim().toUpperCase();
        if (existing.some((x) => String(x.accessionNo || '').trim().toUpperCase() === acc)) {
          return `Accession number "${acc}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Total Accessions', value: items.length},
        {label: 'Available', value: items.filter((i) => i.status === 'Available').length},
        {label: 'Asset Value', value: items.reduce((s, i) => s + Number(i.cost || 0), 0).toFixed(2)},
      ]}
    />
  );
}

function LibraryClassificationPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_classification"
      title="Library Classification & Shelf Planner"
      filenamePrefix="library-shelves"
      fields={[
        {key: 'scheme', label: 'Scheme', type: 'select', options: ['Dewey Decimal (DDC)', 'Library of Congress (LCC)', 'Universal Decimal (UDC)', 'Custom Archive Code']},
        {key: 'callNumber', label: 'Call Number', required: true, placeholder: '005.1 COR'},
        {key: 'title', label: 'Title / Subject Span', required: true, placeholder: 'Algorithms & Data Structures'},
        {key: 'wing', label: 'Wing / Floor', required: true, placeholder: '2nd Floor · East Wing'},
        {key: 'shelfCode', label: 'Rack / Shelf Code', required: true, placeholder: 'RACK-E12-S3'},
        {key: 'capacityNotes', label: 'Shelf Capacity Notes', placeholder: '28 of 35 slots filled'},
      ]}
    />
  );
}

function LibraryBarcodeLabelGenerator() {
  const {showToast} = useApp();
  const [accessionNo, setAccessionNo] = useState('LIB-2026-0142');
  const [callNumber, setCallNumber] = useState('005.1 COR');
  const [title, setTitle] = useState('Introduction to Algorithms');
  const [symbology, setSymbology] = useState<'CODE128' | 'CODE39'>('CODE128');
  const [widthMm, setWidthMm] = useState(50);
  const [heightMm, setHeightMm] = useState(28);
  const [barcodeDataUrl, setBarcodeDataUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    const val = accessionNo.trim() || 'LIB-0001';
    QRCode.toDataURL(`${val} | ${callNumber} | ${title}`, {margin: 1, width: 120})
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
    try {
      if (typeof document !== 'undefined') {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        JsBarcode(svg, val, {format: symbology, displayValue: true, height: 38, margin: 2});
        const xml = new XMLSerializer().serializeToString(svg);
        setBarcodeDataUrl(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`);
      }
    } catch {
      setBarcodeDataUrl('');
    }
  }, [accessionNo, callNumber, title, symbology]);

  const exportHtml = () => {
    const html = `<div style="width:${widthMm}mm;min-height:${heightMm}mm;border:1.5px solid #0f172a;padding:6px;font-family:sans-serif">
      <div style="display:flex;justify-content:space-between;gap:6px">
        <div style="font-size:10px;line-height:1.25">
          <div style="font-weight:800;font-size:12px">${escHtml(accessionNo)}</div>
          <div style="font-family:monospace">Call: ${escHtml(callNumber)}</div>
          <div>${escHtml(title.slice(0, 42))}</div>
        </div>
        ${qrDataUrl ? `<img src="${qrDataUrl}" width="44" height="44" alt="QR"/>` : ''}
      </div>
      ${barcodeDataUrl ? `<div style="text-align:center;margin-top:4px"><img src="${barcodeDataUrl}" style="max-width:100%;height:auto" alt="Barcode"/></div>` : ''}
    </div>`;
    downloadBlob(buildHtmlDocumentBlob(`Library Label ${accessionNo}`, html), `library-label-${accessionNo}.html`);
    showToast('Printable label HTML downloaded.', 'success');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `LIBRARY SPINE & BARCODE LABEL — ${accessionNo}`,
      `Label Size: ${widthMm}mm × ${heightMm}mm · Symbology: ${symbology}`,
      [{heading: 'Label Metadata', lines: [`Accession: ${accessionNo}`, `Call Number: ${callNumber}`, `Title: ${title}`]}]
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `library-label-${accessionNo}.pdf`);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Accession / Barcode ID</span><input value={accessionNo} onChange={(e) => setAccessionNo(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Call Number</span><input value={callNumber} onChange={(e) => setCallNumber(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Book / Asset Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Barcode Format</span><select value={symbology} onChange={(e) => setSymbology(e.target.value as 'CODE128' | 'CODE39')} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="CODE128">Code 128</option><option value="CODE39">Code 39</option></select></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Width (mm)</span><input type="number" min={25} max={120} value={widthMm} onChange={(e) => setWidthMm(Number(e.target.value || 50))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Height (mm)</span><input type="number" min={15} max={80} value={heightMm} onChange={(e) => setHeightMm(Number(e.target.value || 28))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="border-2 border-slate-900 dark:border-slate-300 rounded-lg p-3 bg-white text-slate-900 min-w-[260px] space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-bold font-mono text-sm">{accessionNo}</div>
              <div className="font-mono text-[11px]">Call: {callNumber}</div>
              <div className="text-[11px] max-w-[170px] truncate">{title}</div>
            </div>
            {qrDataUrl && <img src={qrDataUrl} alt="Library QR" className="w-14 h-14" />}
          </div>
          {barcodeDataUrl && <img src={barcodeDataUrl} alt="Library Barcode" className="max-h-12 w-auto mx-auto" />}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={exportHtml} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Printable HTML</button>
          <button type="button" onClick={() => void exportPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF Label</button>
        </div>
      </div>
    </div>
  );
}

function LibraryMemberManager() {
  return (
    <B15PrivacyPinGate
      configKey="b21_lib_member_pin"
      label="Library Member Registration Manager"
      notice="Protected locally with an optional privacy PIN for patron addresses, phone numbers, and ID card records."
    >
      <GenericCrudRegister
        store="business"
        kind="b21_lib_member"
        title="Library Member Registration Manager"
        filenamePrefix="library-members"
        fields={[
          {key: 'memberId', label: 'Card / Member ID', required: true, placeholder: 'MEM-2026-0412'},
          {key: 'fullName', label: 'Patron Full Name', required: true, placeholder: 'Priya Nair'},
          {key: 'category', label: 'Member Category', type: 'select', options: ['Student', 'Faculty / Staff', 'Public Adult', 'Senior Citizen', 'Research Fellow']},
          {key: 'contactRef', label: 'Phone / Email Ref', required: true, placeholder: 'priya@example.org', maskDisplay: true},
          {key: 'regDate', label: 'Registration Date', type: 'date', defaultValue: todayYmd()},
          {key: 'maxLoans', label: 'Loan Limit', type: 'number', defaultValue: 5},
          {key: 'status', label: 'Card Status', type: 'select', options: ['Active', 'Suspended', 'Expired', 'Closed']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const mid = String(draft.memberId || '').trim().toUpperCase();
          if (existing.some((x) => String(x.memberId || '').trim().toUpperCase() === mid)) {
            return `Member ID "${mid}" already exists.`;
          }
          return null;
        }}
      />
    </B15PrivacyPinGate>
  );
}

function LibraryRenewalTracker() {
  const {showToast} = useApp();
  const [remMember, setRemMember] = useState('MEM-2026-0412');
  const [remDate, setRemDate] = useState(todayYmd());

  return (
    <div className="space-y-4">
      <GenericCrudRegister
        store="business"
        kind="b21_lib_renewal"
        title="Library Membership Renewal Tracker"
        filenamePrefix="library-renewals"
        headerActions={
          <div className="flex items-center gap-1.5">
            <input value={remMember} onChange={(e) => setRemMember(e.target.value)} placeholder="Member ID" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs w-32" />
            <input type="date" value={remDate} onChange={(e) => setRemDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
            <button
              type="button"
              onClick={async () => {
                await createSharedReminderB14({
                  title: `Library Membership Renewal: ${remMember}`,
                  date: remDate,
                  description: 'Suite 81 Membership Renewal check',
                });
                showToast('Added renewal alert to Shared Reminder Center.', 'success');
              }}
              className="h-8 px-2.5 rounded-lg bg-slate-900 text-white dark:bg-slate-700 inline-flex items-center gap-1 text-xs"
            >
              <BellPlus className="w-3.5 h-3.5" /> Add Reminder
            </button>
          </div>
        }
        fields={[
          {key: 'memberId', label: 'Member ID', required: true, placeholder: 'MEM-2026-0412'},
          {key: 'memberName', label: 'Patron Name', required: true, placeholder: 'Priya Nair'},
          {key: 'startDate', label: 'Cycle Start Date', type: 'date', defaultValue: todayYmd()},
          {key: 'expiryDate', label: 'Expiry Date', type: 'date', defaultValue: todayYmd()},
          {key: 'fee', label: 'Renewal Fee', type: 'number', defaultValue: 25},
          {key: 'status', label: 'Renewal Status', type: 'select', options: ['Active', 'Expiring Soon', 'Renewed', 'Expired']},
        ]}
        validateBeforeSave={(draft) => {
          if (String(draft.expiryDate || '') < String(draft.startDate || '')) return 'Expiry date cannot precede cycle start date.';
          return null;
        }}
        extraBadges={(it) => {
          const expired = String(it.expiryDate || '') < todayYmd();
          return <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${expired ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>{expired ? 'PAST DUE' : 'VALID'}</span>;
        }}
      />
    </div>
  );
}

function LibraryIssueReturnManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_loan"
      title="Library Book Issue & Return Manager"
      filenamePrefix="library-circulation"
      notice="Prevents issuing an accession number that is already checked out (`Issued`) and validates due dates."
      noticeTone="blue"
      fields={[
        {key: 'accessionNo', label: 'Accession Number', required: true, placeholder: 'LIB-2026-0142'},
        {key: 'bookTitle', label: 'Book Title', required: true, placeholder: 'Introduction to Algorithms'},
        {key: 'memberId', label: 'Member ID', required: true, placeholder: 'MEM-2026-0412'},
        {key: 'issueDate', label: 'Issue Date', type: 'date', defaultValue: todayYmd()},
        {key: 'dueDate', label: 'Due Date', type: 'date', defaultValue: todayYmd()},
        {key: 'returnDate', label: 'Return Date (if returned)', type: 'date'},
        {key: 'status', label: 'Loan Status', type: 'select', options: ['Issued', 'Returned', 'Overdue', 'Lost']},
      ]}
      validateBeforeSave={(draft, existing) => {
        if (String(draft.dueDate || '') < String(draft.issueDate || '')) return 'Due date cannot precede issue date.';
        const acc = String(draft.accessionNo || '').trim().toUpperCase();
        if (['Issued', 'Overdue'].includes(String(draft.status))) {
          if (existing.some((x) => String(x.accessionNo || '').trim().toUpperCase() === acc && ['Issued', 'Overdue'].includes(String(x.status)))) {
            return `Accession "${acc}" is currently already checked out.`;
          }
        }
        return null;
      }}
    />
  );
}

function LibraryOverdueTracker() {
  const {items} = useLocalKindStore<{id: string; kind: string; accessionNo?: string; bookTitle?: string; memberId?: string; dueDate?: string; status?: string}>('business', 'b21_lib_loan');
  const [asOfDate, setAsOfDate] = useState(todayYmd());

  const overdueRows = useMemo(
    () =>
      items
        .filter((x) => ['Issued', 'Overdue'].includes(String(x.status || '')))
        .map((x) => ({...x, overdueDays: Math.max(0, daysBetweenYmd(String(x.dueDate || asOfDate), asOfDate))}))
        .filter((x) => x.overdueDays > 0)
        .sort((a, b) => b.overdueDays - a.overdueDays),
    [items, asOfDate]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-sm">Overdue Circulation Items ({overdueRows.length})</div>
          <div className="text-slate-500">Computed from active loans recorded in Book Issue & Return Manager (#2032).</div>
        </div>
        <label className="flex items-center gap-2">
          <span className="text-slate-500">Cut-off Date</span>
          <input type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        {overdueRows.length === 0 ? (
          <div className="py-6 text-center text-slate-500">No overdue loans as of {asOfDate}.</div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3">Accession</th>
                <th className="py-2 pr-3">Title</th>
                <th className="py-2 pr-3">Member ID</th>
                <th className="py-2 pr-3">Due Date</th>
                <th className="py-2">Days Overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {overdueRows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 pr-3 font-mono">{r.accessionNo}</td>
                  <td className="py-2 pr-3">{r.bookTitle}</td>
                  <td className="py-2 pr-3 font-mono">{r.memberId}</td>
                  <td className="py-2 pr-3 font-mono">{r.dueDate}</td>
                  <td className="py-2 font-bold text-rose-600 font-mono">{r.overdueDays} d</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function LibraryHoldQueueManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_hold"
      title="Library Reservation & Hold Queue Manager"
      filenamePrefix="library-holds"
      fields={[
        {key: 'titleRef', label: 'Title / Accession Ref', required: true, placeholder: 'Clean Code (LIB-092)'},
        {key: 'memberId', label: 'Member ID', required: true, placeholder: 'MEM-2026-0412'},
        {key: 'queuePos', label: 'Queue Position #', type: 'number', defaultValue: 1},
        {key: 'requestedDate', label: 'Request Date', type: 'date', defaultValue: todayYmd()},
        {key: 'holdExpiry', label: 'Pickup Expiry Date', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'Hold Status', type: 'select', options: ['Queued', 'Ready for Pickup', 'Collected', 'Expired', 'Cancelled']},
      ]}
      validateBeforeSave={(draft) => (Number(draft.queuePos || 0) < 1 ? 'Queue position must be at least 1.' : null)}
    />
  );
}

function LibraryFineWorksheet() {
  const {showToast} = useApp();
  const [memberId, setMemberId] = useState('MEM-2026-0412');
  const [overdueDays, setOverdueDays] = useState(14);
  const [graceDays, setGraceDays] = useState(2);
  const [dailyRate, setDailyRate] = useState(0.5);
  const [maxFineCap, setMaxFineCap] = useState(15);
  const [lostItemReplacementFee, setLostItemReplacementFee] = useState(0);
  const [currency, setCurrency] = useState('USD');

  const res = useMemo(
    () => calcLibraryFine({overdueDays, graceDays, dailyRate, maxFineCap, lostItemReplacementFee}),
    [overdueDays, graceDays, dailyRate, maxFineCap, lostItemReplacementFee]
  );

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `LIBRARY FINE CALCULATION — ${memberId}`,
      `Date: ${todayYmd()} · Currency: ${currency}`,
      [
        {
          heading: 'Fine Breakdown',
          lines: [
            `Overdue Days: ${res.overdueDays} (Grace: ${res.graceDays} -> Chargeable: ${res.chargeableDays} days)`,
            `Daily Rate: ${currency} ${dailyRate.toFixed(2)}`,
            `Capped Late Fine: ${currency} ${res.cappedLateFine.toFixed(2)}${res.wasCapped ? ' (Cap Applied)' : ''}`,
            `Replacement / Damage Fee: ${currency} ${lostItemReplacementFee.toFixed(2)}`,
            `Total Fine Due: ${currency} ${res.totalDue.toFixed(2)}`,
          ],
        },
      ]
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `library-fine-${memberId}.pdf`);
    showToast('Fine receipt PDF generated.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Member ID</span><input value={memberId} onChange={(e) => setMemberId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Currency</span><input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Overdue Days</span><input type="number" min={0} value={overdueDays} onChange={(e) => setOverdueDays(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Grace Days</span><input type="number" min={0} value={graceDays} onChange={(e) => setGraceDays(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Daily Rate</span><input type="number" step="any" min={0} value={dailyRate} onChange={(e) => setDailyRate(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Max Cap / Replacement</span><div className="grid grid-cols-2 gap-2"><input type="number" step="any" min={0} value={maxFineCap} onChange={(e) => setMaxFineCap(Number(e.target.value || 0))} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" step="any" min={0} value={lostItemReplacementFee} onChange={(e) => setLostItemReplacementFee(Number(e.target.value || 0))} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-lg font-bold font-mono">Total Fine Due: {currency} {res.totalDue.toFixed(2)}</div>
          <div className="text-slate-500">Chargeable Days: {res.chargeableDays} · Late Fine: {currency} {res.cappedLateFine.toFixed(2)}{res.wasCapped ? ' (Cap Reached)' : ''}</div>
        </div>
        <button type="button" onClick={() => void exportPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF Receipt</button>
      </div>
    </div>
  );
}

function LibraryStocktakeManager() {
  const {items: accessions} = useLocalKindStore<{id: string; kind: string; accessionNo?: string}>('business', 'b21_lib_accession');
  const [expectedInput, setExpectedInput] = useState('LIB-2026-0142\nLIB-2026-0143\nLIB-2026-0144');
  const [scannedInput, setScannedInput] = useState('LIB-2026-0142\nLIB-2026-0144\nLIB-2026-0999');

  const expectedIds = useMemo(
    () => expectedInput.split(/[\s,;]+/).filter(Boolean),
    [expectedInput]
  );
  const scannedIds = useMemo(
    () => scannedInput.split(/[\s,;]+/).filter(Boolean),
    [scannedInput]
  );
  const report = useMemo(() => reconcileLibraryStocktake(expectedIds, scannedIds), [expectedIds, scannedIds]);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Expected Catalogued Accessions</span>
            {accessions.length > 0 && (
              <button
                type="button"
                onClick={() => setExpectedInput(accessions.map((a) => String(a.accessionNo || '')).filter(Boolean).join('\n'))}
                className="text-blue-600 hover:underline"
              >
                Load {accessions.length} Registered
              </button>
            )}
          </div>
          <textarea rows={5} value={expectedInput} onChange={(e) => setExpectedInput(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <span className="font-semibold block">Scanned / Shelf-Counted Accessions</span>
          <textarea rows={5} value={scannedInput} onChange={(e) => setScannedInput(e.target.value)} className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          {title: `Found (${report.found.length})`, items: report.found, tone: 'text-emerald-700 dark:text-emerald-400'},
          {title: `Missing (${report.missing.length})`, items: report.missing, tone: 'text-rose-700 dark:text-rose-400'},
          {title: `Unexpected / Misplaced (${report.unexpected.length})`, items: report.unexpected, tone: 'text-amber-700 dark:text-amber-400'},
        ].map((box) => (
          <div key={box.title} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5">
            <div className={`font-bold ${box.tone}`}>{box.title}</div>
            <div className="font-mono text-[11px] max-h-28 overflow-y-auto space-y-0.5">
              {box.items.length ? box.items.map((id) => <div key={id}>{id}</div>) : <div className="text-slate-400">None</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LibraryLostDamagedRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_lost_damaged"
      title="Library Lost & Damaged Item Register"
      filenamePrefix="library-lost-damaged"
      fields={[
        {key: 'accessionNo', label: 'Accession Number', required: true, placeholder: 'LIB-2026-0142'},
        {key: 'title', label: 'Item Title', required: true, placeholder: 'Design Patterns'},
        {key: 'memberId', label: 'Member Ref', placeholder: 'MEM-2026-0412'},
        {key: 'reportedDate', label: 'Reported Date', type: 'date', defaultValue: todayYmd()},
        {key: 'replacementValue', label: 'Replacement Value', type: 'number', defaultValue: 55},
        {key: 'conditionNote', label: 'Damage / Loss Detail', required: true, placeholder: 'Water damage to binding & chapters 4-6'},
        {key: 'resolution', label: 'Resolution Status', type: 'select', options: ['Open', 'Under Repair', 'Fee Billed', 'Replaced by Member', 'Written Off']},
      ]}
    />
  );
}

function LibraryAcquisitionPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_acquisition"
      title="Library Acquisition & Purchase Planner"
      filenamePrefix="library-acquisitions"
      fields={[
        {key: 'reqNo', label: 'Requisition Ref', required: true, placeholder: 'ACQ-2026-07'},
        {key: 'proposedTitle', label: 'Proposed Title / ISBN', required: true, placeholder: 'Clean Architecture (978-0134494166)'},
        {key: 'supplier', label: 'Preferred Supplier', placeholder: 'Academic Books Ltd.'},
        {key: 'copies', label: 'Copies', type: 'number', defaultValue: 3},
        {key: 'estCost', label: 'Budgeted Total Cost', type: 'number', defaultValue: 135},
        {key: 'status', label: 'Workflow Status', type: 'select', options: ['Proposed', 'Approved', 'Ordered', 'Delivered', 'Rejected']},
      ]}
    />
  );
}
