import React, {useMemo, useState} from 'react';
import {Copy, ExternalLink} from 'lucide-react';
import {todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, useLocalKindStore} from '../../utils/batch16Shared';
import {ALL_TOOLS} from '../../registry/toolsRegistry';
import {useApp} from '../../storage/settingsContext';
import type {ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcDigitisationProgress,
  detectReadingSeatConflict,
  formatLibraryCitation,
  type CitationStyle,
} from './batch21LibraryEngines';

export function renderBatch21LibraryPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (k === 'b21-2039') return <LibrarySupplierDirectory />;
  if (k === 'b21-2040') return <LibraryDigitalCatalogue />;
  if (k === 'b21-2041') return <LibraryReadingRoomPlanner />;
  if (k === 'b21-2042') return <LibraryCitationManager />;
  if (k === 'b21-2043') return <LibraryDonationRegister />;
  if (k === 'b21-2044') return <LibraryInterlibraryLoanRegister />;
  if (k === 'b21-2045') return <LibraryPeriodicalManager />;
  if (k === 'b21-2046') return <ArchiveAccessionManager />;
  if (k === 'b21-2047') return <ArchiveStorageLocationManager />;
  if (k === 'b21-2048') return <ArchivePreservationLog />;
  if (k === 'b21-2049') return <ArchiveDigitisationTracker />;
  if (k === 'b21-2050') return <LibraryArchiveDashboard onOpenTool={props.onOpenTool} />;
  return null;
}

function LibrarySupplierDirectory() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_supplier"
      title="Library Supplier & Publisher Directory"
      filenamePrefix="library-suppliers"
      fields={[
        {key: 'vendorName', label: 'Supplier / Publisher', required: true, placeholder: 'Oxford University Press Direct'},
        {key: 'category', label: 'Speciality', type: 'select', options: ['Books Wholesaler', 'Academic Publisher', 'Periodicals Agent', 'Archival Supplies', 'Digital Licensor']},
        {key: 'contactInfo', label: 'Contact & Account Ref', required: true, placeholder: 'orders@oup-example.com · ACCT-912'},
        {key: 'terms', label: 'Discount / Credit Terms', placeholder: '15% library discount · Net 30'},
        {key: 'notes', label: 'Catalogue Notes', type: 'textarea'},
      ]}
    />
  );
}

function LibraryDigitalCatalogue() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_digital"
      title="Library Digital Resource Catalogue"
      filenamePrefix="library-digital-resources"
      fields={[
        {key: 'resourceId', label: 'Resource ID', required: true, placeholder: 'DIG-2026-08'},
        {key: 'title', label: 'Resource Title', required: true, placeholder: 'Municipal Historical Maps Collection (1890-1950)'},
        {key: 'format', label: 'Format', type: 'select', options: ['PDF / ePub', 'Audio / Oral History', 'High-Res TIFF / Scan', 'Dataset / CSV', 'Web Portal / E-Journal']},
        {key: 'locationRef', label: 'Local Path / File Ref / URL', required: true, placeholder: '/archive/maps/1890-folio.pdf'},
        {key: 'accessRules', label: 'Access / Licence / DRM Terms', placeholder: 'Open Campus Access · CC-BY-4.0'},
      ]}
    />
  );
}

function LibraryReadingRoomPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_reading_seats"
      title="Library Reading Room Seat Planner"
      filenamePrefix="reading-room-bookings"
      notice="Enforces time-slot overlap checks per seat/desk on the same date."
      noticeTone="blue"
      fields={[
        {key: 'zone', label: 'Reading Zone', type: 'select', options: ['Quiet Study North', 'Archive Microfilm Desk', 'Group Study Pod', 'Computer Terminal', 'Rare Books Room']},
        {key: 'seatCode', label: 'Seat / Desk Code', required: true, placeholder: 'QN-14'},
        {key: 'memberRef', label: 'Member ID', required: true, placeholder: 'MEM-2026-0412'},
        {key: 'date', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time', type: 'time', defaultValue: '10:00'},
        {key: 'endTime', label: 'End Time', type: 'time', defaultValue: '13:00'},
        {key: 'status', label: 'Reservation Status', type: 'select', options: ['Reserved', 'Checked In', 'Completed', 'Cancelled']},
      ]}
      validateBeforeSave={(draft, existing) => {
        if (String(draft.status) === 'Cancelled') return null;
        return detectReadingSeatConflict(
          {
            seatCode: String(draft.seatCode || ''),
            date: String(draft.date || ''),
            startTime: String(draft.startTime || ''),
            endTime: String(draft.endTime || ''),
          },
          existing.filter((x) => String(x.status) !== 'Cancelled') as Array<{seatCode?: string; date?: string; startTime?: string; endTime?: string; memberRef?: string}>
        );
      }}
    />
  );
}

function LibraryCitationManager() {
  const {showToast} = useApp();
  const [authors, setAuthors] = useState('Cormen, Thomas H., & Leiserson, Charles E.');
  const [title, setTitle] = useState('Introduction to Algorithms');
  const [publisher, setPublisher] = useState('MIT Press');
  const [place, setPlace] = useState('Cambridge, MA');
  const [year, setYear] = useState('2022');
  const [isbnOrUrl, setIsbnOrUrl] = useState('ISBN 978-0262046305');
  const [style, setStyle] = useState<CitationStyle>('APA');

  const formatted = useMemo(
    () => formatLibraryCitation({authors, title, publisher, place, year, isbnOrUrl}, style),
    [authors, title, publisher, place, year, isbnOrUrl, style]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Author(s)</span><input value={authors} onChange={(e) => setAuthors(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Publisher</span><input value={publisher} onChange={(e) => setPublisher(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Publication Year</span><input value={year} onChange={(e) => setYear(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">City / Place</span><input value={place} onChange={(e) => setPlace(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">ISBN / DOI / URL</span><input value={isbnOrUrl} onChange={(e) => setIsbnOrUrl(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {(['APA', 'MLA', 'Chicago', 'BibTeX'] as CitationStyle[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStyle(st)}
                className={`h-8 px-3 rounded-lg border font-semibold ${style === st ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
              >
                {st}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(formatted);
              showToast(`${style} citation copied.`, 'success');
            }}
            className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Copy className="w-3.5 h-3.5" /> Copy Citation
          </button>
        </div>
        <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 whitespace-pre-wrap font-mono">{formatted}</pre>
      </div>

      <GenericCrudRegister
        store="business"
        kind="b21_lib_citations"
        title="Saved Reference & Bibliography Records"
        filenamePrefix="library-citations"
        fields={[
          {key: 'citationKey', label: 'Ref Key', required: true, placeholder: 'CORM-2022'},
          {key: 'authors', label: 'Authors', required: true, placeholder: 'Cormen et al.'},
          {key: 'title', label: 'Title', required: true, placeholder: 'Introduction to Algorithms'},
          {key: 'year', label: 'Year', placeholder: '2022'},
          {key: 'style', label: 'Preferred Style', type: 'select', options: ['APA', 'MLA', 'Chicago', 'BibTeX']},
          {key: 'notes', label: 'Research / Reference Notes', type: 'textarea'},
        ]}
      />
    </div>
  );
}

function LibraryDonationRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_donations"
      title="Library Book Donation Register"
      filenamePrefix="library-donations"
      fields={[
        {key: 'donorName', label: 'Donor Name / Estate', required: true, placeholder: 'Prof. S. Deshmukh'},
        {key: 'receiptDate', label: 'Receipt Date', type: 'date', defaultValue: todayYmd()},
        {key: 'itemCount', label: 'Volume Count', type: 'number', defaultValue: 12},
        {key: 'condition', label: 'Condition', type: 'select', options: ['Like New', 'Good', 'Fair / Needs Repair', 'Archive Only']},
        {key: 'decision', label: 'Decision', type: 'select', options: ['Accepted to Collection', 'Accepted for Book Sale', 'Declined / Returned']},
        {key: 'catalogueStatus', label: 'Cataloguing Status', type: 'select', options: ['Pending Review', 'Catalogued', 'Shelved', 'Closed']},
      ]}
    />
  );
}

function LibraryInterlibraryLoanRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_ill"
      title="Library Interlibrary Loan Register"
      filenamePrefix="library-interlibrary-loans"
      fields={[
        {key: 'illRef', label: 'ILL Request Ref', required: true, placeholder: 'ILL-2026-031'},
        {key: 'direction', label: 'Direction', type: 'select', options: ['Incoming Borrow', 'Outgoing Lend']},
        {key: 'partnerLibrary', label: 'Partner Institution', required: true, placeholder: 'State Central Reference Library'},
        {key: 'title', label: 'Item Title / Accession', required: true, placeholder: 'Journal of Archival Science Vol 18'},
        {key: 'dueDate', label: 'Due Date', type: 'date', defaultValue: todayYmd()},
        {key: 'courierRef', label: 'Courier / Dispatch Ref', placeholder: 'POST-77218'},
        {key: 'status', label: 'Status', type: 'select', options: ['Requested', 'In Transit', 'On Loan', 'Returned', 'Closed']},
      ]}
    />
  );
}

function LibraryPeriodicalManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_lib_periodicals"
      title="Library Periodical Subscription Manager"
      filenamePrefix="library-periodicals"
      fields={[
        {key: 'title', label: 'Journal / Magazine Title', required: true, placeholder: 'Nature Review'},
        {key: 'issn', label: 'ISSN', placeholder: '0028-0836'},
        {key: 'frequency', label: 'Cadence', type: 'select', options: ['Weekly', 'Bi-Weekly', 'Monthly', 'Quarterly', 'Annual']},
        {key: 'publisher', label: 'Publisher', required: true, placeholder: 'Springer Nature'},
        {key: 'renewalDate', label: 'Subscription Renewal', type: 'date', defaultValue: todayYmd()},
        {key: 'missingIssues', label: 'Missing / Claimed Issues', placeholder: 'Vol 612 Issue 3 claimed'},
      ]}
    />
  );
}

function ArchiveAccessionManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_arch_accession"
      title="Archive Document Accession Manager"
      filenamePrefix="archive-accessions"
      notice="Enforces unique archival document reference IDs and preserves provenance & date span metadata."
      noticeTone="blue"
      fields={[
        {key: 'archivalRef', label: 'Unique Archival Ref', required: true, placeholder: 'ARC-FONDS-1924-08'},
        {key: 'title', label: 'Collection / Fonds Title', required: true, placeholder: 'Municipal Waterworks Drawings & Minutes'},
        {key: 'provenance', label: 'Creator / Provenance', required: true, placeholder: 'Office of Chief Municipal Engineer'},
        {key: 'dateRange', label: 'Date Span', required: true, placeholder: '1920–1948'},
        {key: 'extent', label: 'Physical Extent', placeholder: '4 boxes (1.2 linear metres)'},
        {key: 'acquisitionDate', label: 'Transfer / Accession Date', type: 'date', defaultValue: todayYmd()},
      ]}
      validateBeforeSave={(draft, existing) => {
        const ref = String(draft.archivalRef || '').trim().toUpperCase();
        if (existing.some((x) => String(x.archivalRef || '').trim().toUpperCase() === ref)) {
          return `Archival ref "${ref}" already exists.`;
        }
        return null;
      }}
    />
  );
}

function ArchiveStorageLocationManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_arch_storage"
      title="Archive Box & Storage Location Manager"
      filenamePrefix="archive-locations"
      fields={[
        {key: 'boxId', label: 'Archival Box ID', required: true, placeholder: 'BOX-V2-044'},
        {key: 'archivalRef', label: 'Collection / Fonds Ref', required: true, placeholder: 'ARC-FONDS-1924-08'},
        {key: 'vaultRoom', label: 'Vault / Strongroom', required: true, placeholder: 'Vault 2 (Climate Controlled)'},
        {key: 'aisle', label: 'Aisle', required: true, placeholder: 'Aisle C'},
        {key: 'rackShelf', label: 'Rack / Shelf', required: true, placeholder: 'Rack 04 · Shelf 2'},
        {key: 'contentsSummary', label: 'Box Contents Summary', placeholder: 'Folders 1–14: Ledger books & correspondence'},
      ]}
    />
  );
}

function ArchivePreservationLog() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_arch_preservation"
      title="Archive Preservation Condition Log"
      filenamePrefix="archive-preservation"
      fields={[
        {key: 'archivalRef', label: 'Archival Ref / Vault', required: true, placeholder: 'BOX-V2-044 / Vault 2'},
        {key: 'inspectedDate', label: 'Inspection Date', type: 'date', defaultValue: todayYmd()},
        {key: 'tempC', label: 'Temperature (°C)', type: 'number', defaultValue: 18.5},
        {key: 'humidityPct', label: 'Relative Humidity (%)', type: 'number', defaultValue: 45},
        {key: 'conditionFlag', label: 'Condition Assessment', type: 'select', options: ['Stable', 'Brittle Paper / Foxing', 'Binding Tear', 'Humidity Alert', 'Mold Risk — Quarantined']},
        {key: 'actionNotes', label: 'Conservation Action Taken', placeholder: 'Re-housed in acid-free buffered folders'},
      ]}
      extraBadges={(it) => {
        const rh = Number(it.humidityPct || 0);
        const alert = rh > 60 || rh < 30 || String(it.conditionFlag).includes('Mold');
        return <span className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${alert ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>{String(it.tempC)}°C · {rh}% RH</span>;
      }}
    />
  );
}

function ArchiveDigitisationTracker() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_arch_digitisation"
      title="Archive Digitisation Project Tracker"
      filenamePrefix="archive-digitisation"
      fields={[
        {key: 'batchId', label: 'Batch ID', required: true, placeholder: 'DIG-BATCH-2026-03'},
        {key: 'collectionName', label: 'Collection Name', required: true, placeholder: 'City Council Minutes 1930–1940'},
        {key: 'dpiTarget', label: 'Format & DPI Target', required: true, placeholder: 'TIFF 400 DPI + PDF/A'},
        {key: 'totalPages', label: 'Total Pages', type: 'number', defaultValue: 1200},
        {key: 'scannedPages', label: 'Scanned Pages', type: 'number', defaultValue: 840},
        {key: 'qaPassedPages', label: 'QA Passed Pages', type: 'number', defaultValue: 780},
        {key: 'status', label: 'Batch Status', type: 'select', options: ['Preparation', 'Scanning', 'QA Review', 'Completed']},
      ]}
      validateBeforeSave={(draft) => {
        if (Number(draft.scannedPages || 0) > Number(draft.totalPages || 0)) return 'Scanned pages cannot exceed total pages.';
        if (Number(draft.qaPassedPages || 0) > Number(draft.scannedPages || 0)) return 'QA passed pages cannot exceed scanned pages.';
        return null;
      }}
      extraBadges={(it) => {
        const p = calcDigitisationProgress(Number(it.totalPages || 0), Number(it.scannedPages || 0), Number(it.qaPassedPages || 0));
        return <span className="px-1.5 py-0.5 rounded font-mono text-[10px] bg-blue-100 text-blue-800">Scan {p.scanPct}% · QA {p.qaPct}%</span>;
      }}
    />
  );
}

function LibraryArchiveDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: catalogue} = useLocalKindStore('business', 'b21_lib_catalogue');
  const {items: accessions} = useLocalKindStore('business', 'b21_lib_accession');
  const {items: loans} = useLocalKindStore('business', 'b21_lib_loan');
  const {items: archiveDocs} = useLocalKindStore('business', 'b21_arch_accession');
  const suiteTools = useMemo(() => ALL_TOOLS.filter((t) => t.suiteId === 'suite-81' && t.componentKey !== 'b21-2050'), []);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Catalogued Works', catalogue.length],
          ['Registered Accessions', accessions.length],
          ['Active Loans', loans.filter((l: Record<string, unknown>) => l.status === 'Issued').length],
          ['Archive Fonds', archiveDocs.length],
        ].map(([l, v]) => (
          <div key={String(l)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{v}</div>
            <div className="text-[11px] text-slate-500">{l}</div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-semibold text-sm">Library & Archive Modules (#2026–#2049)</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {suiteTools.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onOpenTool?.(t.id)}
              className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left"
            >
              <span className="truncate font-medium">#{t.batchNumber} {t.name}</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-2" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
