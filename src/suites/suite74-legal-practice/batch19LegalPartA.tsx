import React, {useMemo, useState} from 'react';
import {diffLines} from 'diff';
import {buildCsv, createSharedReminderB14, escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcLimitationDate,
  checkLegalConflicts,
  mergeLegalTemplate,
  type ConflictPartyRecord,
} from './batch19LegalEngines';

const LEGAL_DISCLAIMER =
  'Workflow & practice recordkeeping aid ONLY — outputs are NOT legal advice, do NOT replace qualified lawyers, and do NOT electronically file documents with courts or authorities.';

export function renderBatch19LegalPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b19-1851') return <ClientIntakeManager />;
  if (key === 'b19-1852') return <LegalMatterWorkspace />;
  if (key === 'b19-1853') return <ConflictCheckRegister />;
  if (key === 'b19-1854') return <CaseAssignmentManager />;
  if (key === 'b19-1855') return <CourtHearingScheduleManager />;
  if (key === 'b19-1856') return <LimitationDateCalculator />;
  if (key === 'b19-1857') return <FilingChecklistBuilder />;
  if (key === 'b19-1858') return <CourtFilingRegister />;
  if (key === 'b19-1859') return <DocumentTemplateLibrary />;
  if (key === 'b19-1860') return <DocumentClauseLibrary />;
  if (key === 'b19-1861') return <DocumentAssemblyWorkspace />;
  if (key === 'b19-1862') return <DocumentVersionControl />;
  if (key === 'b19-1863') return <LegalResearchLogbook />;
  return null;
}

function ClientIntakeManager() {
  return (
    <B15PrivacyPinGate
      configKey="b19_legal_client_pin"
      label="Law Firm Client Intake Manager"
      notice="PIN-locked locally to restrict access to prospective client intake records. Recordkeeping aid only."
    >
      <GenericCrudRegister
        store="business"
        kind="b19_legal_intake"
        title="Law Firm Client Intake Manager"
        filenamePrefix="legal-client-intake"
        notice={LEGAL_DISCLAIMER}
        fields={[
          {key: 'intakeRef', label: 'Intake Ref', required: true, placeholder: 'INQ-2026-019'},
          {key: 'prospectiveClient', label: 'Prospective Client Name', required: true, placeholder: 'Alex Mercer'},
          {key: 'opposingParty', label: 'Opposing / Related Party', placeholder: 'Northbridge Holdings Ltd'},
          {key: 'contactRef', label: 'Contact Email / Phone Ref', placeholder: 'a.mercer@example.com', maskDisplay: true},
          {key: 'enquiryDate', label: 'Enquiry Date', type: 'date', defaultValue: todayYmd()},
          {key: 'referralSource', label: 'Referral Source', placeholder: 'Solicitor Referral'},
          {key: 'stage', label: 'Intake Stage', type: 'select', options: ['New Enquiry', 'Conflict Check Pending', 'Conflict Cleared', 'Engaged', 'Declined']},
          {key: 'summary', label: 'Matter Summary', type: 'textarea', required: true},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function LegalMatterWorkspace() {
  return (
    <B15PrivacyPinGate
      configKey="b19_legal_matter_pin"
      label="Legal Matter Management Workspace"
      notice="Protected locally with privacy PIN for client/matter confidentiality."
    >
      <GenericCrudRegister
        store="business"
        kind="b19_legal_matter"
        title="Legal Matter Management Workspace"
        filenamePrefix="legal-matters"
        notice={LEGAL_DISCLAIMER}
        fields={[
          {key: 'matterRef', label: 'Matter Number', required: true, placeholder: 'MAT-2026-104'},
          {key: 'clientName', label: 'Client Name / Ref', required: true, placeholder: 'Mercer Engineering Ltd'},
          {key: 'opposingParty', label: 'Opposing Party', placeholder: 'Apex Logistics'},
          {key: 'practiceArea', label: 'Practice Area', type: 'select', options: ['Commercial Litigation', 'Corporate / M&A', 'Employment', 'Real Estate', 'Family', 'IP / Tech', 'Regulatory']},
          {key: 'leadLawyer', label: 'Lead Lawyer', required: true, placeholder: 'Partner S. Nair'},
          {key: 'openDate', label: 'Opening Date', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Matter Status', type: 'select', options: ['Open', 'Active Litigation', 'Settlement / Negotiation', 'On Hold', 'Closed']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const ref = String(draft.matterRef || '').trim().toUpperCase();
          if (existing.some((x) => String(x.matterRef || '').trim().toUpperCase() === ref)) {
            return `Matter number "${ref}" already exists.`;
          }
          return null;
        }}
      />
    </B15PrivacyPinGate>
  );
}

function ConflictCheckRegister() {
  const {items: intakes} = useLocalKindStore<{id: string; kind: string; intakeRef: string; prospectiveClient: string; opposingParty: string}>('business', 'b19_legal_intake');
  const {items: matters} = useLocalKindStore<{id: string; kind: string; matterRef: string; clientName: string; opposingParty: string}>('business', 'b19_legal_matter');
  const [queryParty, setQueryParty] = useState('Apex Logistics');

  const corpus = useMemo<ConflictPartyRecord[]>(() => {
    const out: ConflictPartyRecord[] = [
      {id: 'demo-1', source: 'Sample Matter Registry', matterRef: 'MAT-2025-088', partyName: 'Apex Logistics PLC', role: 'Opposing Party'},
      {id: 'demo-2', source: 'Sample Matter Registry', matterRef: 'MAT-2026-011', partyName: 'Northbridge Holdings Ltd', role: 'Existing Client'},
    ];
    for (const m of matters) {
      if (m.clientName) out.push({id: `${m.id}-c`, source: 'Matters (1852)', matterRef: m.matterRef, partyName: m.clientName, role: 'Client'});
      if (m.opposingParty) out.push({id: `${m.id}-o`, source: 'Matters (1852)', matterRef: m.matterRef, partyName: m.opposingParty, role: 'Opposing Party'});
    }
    for (const i of intakes) {
      if (i.prospectiveClient) out.push({id: `${i.id}-pc`, source: 'Intake (1851)', matterRef: i.intakeRef, partyName: i.prospectiveClient, role: 'Prospective Client'});
      if (i.opposingParty) out.push({id: `${i.id}-op`, source: 'Intake (1851)', matterRef: i.intakeRef, partyName: i.opposingParty, role: 'Related/Opposing'});
    }
    return out;
  }, [matters, intakes]);

  const matches = useMemo(() => checkLegalConflicts(queryParty, corpus), [queryParty, corpus]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Conflict screening aid ONLY — flags exact or fuzzy normalized party name matches for qualified lawyer review. NEVER makes automated legal conflict determinations."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex gap-2 items-center">
          <input value={queryParty} onChange={(e) => setQueryParty(e.target.value)} placeholder="Search party / entity / related party name..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <span className="text-slate-500 font-mono">Records searched: {corpus.length}</span>
        </div>

        <div className="space-y-2">
          {matches.length === 0 ? (
            <div className="text-slate-500 p-2 rounded bg-slate-50 dark:bg-slate-950">No name matches found in local register (lawyer conflict sign-off still required).</div>
          ) : (
            matches.map((m) => (
              <div key={m.record.id} className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex flex-wrap justify-between gap-2">
                <div>
                  <div className="font-bold text-amber-900 dark:text-amber-200">{m.record.partyName} — {m.record.role} ({m.record.matterRef})</div>
                  <div className="text-[11px] text-amber-800 dark:text-amber-300">Source: {m.record.source} | Match Type: {m.matchReason}</div>
                </div>
                <span className="px-2 py-1 rounded bg-amber-200/70 dark:bg-amber-900 text-amber-950 dark:text-amber-100 font-semibold self-center">
                  {m.reviewLabel}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <GenericCrudRegister
        store="business"
        kind="b19_legal_conflict_log"
        title="Formal Conflict Check Review Log"
        filenamePrefix="conflict-checks"
        fields={[
          {key: 'partyChecked', label: 'Party Screened', required: true, placeholder: 'Apex Logistics'},
          {key: 'matterRef', label: 'Matter / Intake Ref', required: true, placeholder: 'INQ-2026-019'},
          {key: 'checkDate', label: 'Check Date', type: 'date', defaultValue: todayYmd()},
          {key: 'reviewer', label: 'Reviewing Lawyer', required: true, placeholder: 'Partner S. Nair'},
          {key: 'determination', label: 'Lawyer Review Outcome', type: 'select', options: ['Pending Partner Review', 'Cleared by Lawyer', 'Conflict Confirmed — Decline', 'Waiver / Ethical Wall']},
        ]}
      />
    </div>
  );
}

function CaseAssignmentManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_legal_assignment"
      title="Legal Case Assignment Manager"
      filenamePrefix="case-assignments"
      fields={[
        {key: 'matterRef', label: 'Matter Number', required: true, placeholder: 'MAT-2026-104'},
        {key: 'assigneeName', label: 'Assigned Lawyer / Paralegal', required: true, placeholder: 'A. Chen (Senior Associate)'},
        {key: 'role', label: 'Case Role', type: 'select', options: ['Lead Partner', 'Supervising Solicitor', 'Case Associate', 'Paralegal', 'External Counsel']},
        {key: 'priority', label: 'Priority', type: 'select', options: ['Urgent', 'High', 'Normal', 'Low']},
        {key: 'assignedDate', label: 'Assigned Date', type: 'date', defaultValue: todayYmd()},
        {key: 'handoffNotes', label: 'Assignment / Scope Note', placeholder: 'Draft particulars & disclosure schedule'},
      ]}
    />
  );
}

function CourtHearingScheduleManager() {
  const {showToast} = useApp();
  const [title, setTitle] = useState('Case Management Conference — MAT-2026-104');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [timeHm, setTimeHm] = useState('10:00');

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center text-xs">
        <input value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1 min-w-48 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input type="time" value={timeHm} onChange={(e) => setTimeHm(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button
          type="button"
          onClick={async () => {
            await createSharedReminderB14({title, description: 'Legal Court Hearing Reminder', date: dateYmd, time: timeHm});
            showToast('Hearing reminder added to Shared Reminder Center.', 'success');
          }}
          className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold"
        >
          Sync to Reminder Center
        </button>
      </div>
      <GenericCrudRegister
        store="business"
        kind="b19_legal_hearing"
        title="Court Hearing Schedule Manager"
        filenamePrefix="court-hearings"
        fields={[
          {key: 'matterRef', label: 'Matter Ref', required: true, placeholder: 'MAT-2026-104'},
          {key: 'hearingDate', label: 'Hearing Date', type: 'date', defaultValue: todayYmd()},
          {key: 'hearingTime', label: 'Time', type: 'time', defaultValue: '10:00'},
          {key: 'courtName', label: 'Court / Tribunal', required: true, placeholder: 'Commercial Court Room 4'},
          {key: 'hearingType', label: 'Hearing Type', type: 'select', options: ['Mention', 'Directions / CMC', 'Interim Application', 'Mediation', 'Trial', 'Appeal']},
          {key: 'participants', label: 'Counsel / Participants', placeholder: 'S. Nair, Opposing Counsel'},
          {key: 'outcome', label: 'Outcome / Next Order', placeholder: 'Adjourned pending disclosure'},
        ]}
      />
    </div>
  );
}

function LimitationDateCalculator() {
  const [triggerDate, setTriggerDate] = useState(todayYmd());
  const [years, setYears] = useState('6');
  const [months, setMonths] = useState('0');
  const [days, setDays] = useState('0');
  const [ruleLabel, setRuleLabel] = useState('Contract claim interval (user-configured)');

  const res = calcLimitationDate({
    triggerDateYmd: triggerDate,
    years: Number(years || 0),
    months: Number(months || 0),
    days: Number(days || 0),
  });

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="MANDATORY LEGAL NOTICE: Calculates calendar intervals ONLY from user-entered rules. Statutory limitation periods, tolling, court holidays, and accrual exceptions MUST be independently verified against governing statutes and procedural rules by a qualified lawyer."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label className="sm:col-span-2">Trigger / Accrual Date<input type="date" value={triggerDate} onChange={(e) => setTriggerDate(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Years (+)<input type="number" value={years} onChange={(e) => setYears(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Months (+)<input type="number" value={months} onChange={(e) => setMonths(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Days (+)<input type="number" value={days} onChange={(e) => setDays(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-1">
        <div className="text-slate-600 dark:text-slate-300">Rule Basis: <input value={ruleLabel} onChange={(e) => setRuleLabel(e.target.value)} className="ml-1 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div className="text-xl font-bold font-mono pt-1">Candidate Interval End Date: {res.valid ? res.candidateDeadlineYmd : 'Invalid Date'}</div>
      </div>
    </div>
  );
}

function FilingChecklistBuilder() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_legal_filing_checklist"
      title="Legal Filing Checklist Builder"
      filenamePrefix="filing-checklists"
      fields={[
        {key: 'matterRef', label: 'Matter Ref', required: true, placeholder: 'MAT-2026-104'},
        {key: 'documentItem', label: 'Required Filing Item', required: true, placeholder: 'Signed Witness Statement + Exhibits'},
        {key: 'assignee', label: 'Responsible Person', placeholder: 'A. Chen'},
        {key: 'targetDate', label: 'Target Readiness Date', type: 'date', defaultValue: todayYmd()},
        {key: 'completed', label: 'Ready / Verified', type: 'checkbox', defaultValue: false},
      ]}
      summaryMetrics={(items) => {
        const done = items.filter((i) => Boolean(i.completed)).length;
        const pct = items.length ? Math.round((done / items.length) * 100) : 0;
        return [
          {label: 'Checklist Items', value: items.length},
          {label: 'Completed', value: done},
          {label: 'Completion %', value: `${pct}%`},
        ];
      }}
    />
  );
}

function CourtFilingRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_legal_court_filing"
      title="Court Filing Register"
      filenamePrefix="court-filing-register"
      notice="Administrative filing log ONLY — does NOT connect to court e-filing portals or submit documents electronically."
      fields={[
        {key: 'filingRef', label: 'Filing / Receipt #', required: true, placeholder: 'CEF-2026-9912'},
        {key: 'matterRef', label: 'Matter Ref', required: true, placeholder: 'MAT-2026-104'},
        {key: 'filingDate', label: 'Filing Date', type: 'date', defaultValue: todayYmd()},
        {key: 'documentName', label: 'Document Filed', required: true, placeholder: 'Notice of Motion & Supporting Affidavit'},
        {key: 'courtName', label: 'Court / Registry', placeholder: 'High Court Commercial Registry'},
        {key: 'courtFee', label: 'Court Fee Paid', type: 'number', defaultValue: 250},
        {key: 'filingStatus', label: 'Filing Status', type: 'select', options: ['Prepared', 'Submitted at Portal/Counter', 'Stamped / Sealed', 'Rejected / Defect Notice']},
      ]}
    />
  );
}

function DocumentTemplateLibrary() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_legal_template"
      title="Legal Document Template Library"
      filenamePrefix="legal-templates"
      notice="Stores user-supplied templates locally with jurisdiction & version notes. Does NOT warrant suitability across jurisdictions."
      fields={[
        {key: 'templateName', label: 'Template Name', required: true, placeholder: 'Client Engagement Letter'},
        {key: 'docType', label: 'Document Type', type: 'select', options: ['Engagement Letter', 'NDA', 'Demand Letter', 'Service Agreement', 'Pleading Cover', 'Settlement Term Sheet']},
        {key: 'jurisdiction', label: 'Intended Jurisdiction', placeholder: 'England & Wales'},
        {key: 'version', label: 'Version', defaultValue: 'v1.0'},
        {key: 'intendedUse', label: 'Intended Use / Review Note', placeholder: 'Partner sign-off required prior to dispatch'},
        {key: 'templateBody', label: 'Template Body ({{field}} placeholders)', type: 'textarea', required: true, hideInTable: true},
      ]}
    />
  );
}

function DocumentClauseLibrary() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_legal_clause"
      title="Legal Document Clause Library"
      filenamePrefix="legal-clauses"
      notice="Clauses stored here are firm reference drafts only and are NOT claimed to be universally valid across all jurisdictions or transactions."
      fields={[
        {key: 'clauseTitle', label: 'Clause Title', required: true, placeholder: 'Mutual Confidentiality — 3 Year Term'},
        {key: 'category', label: 'Category', type: 'select', options: ['Confidentiality', 'Limitation of Liability', 'Governing Law & Jurisdiction', 'Termination', 'Indemnity', 'Force Majeure', 'Dispute Resolution']},
        {key: 'jurisdictionNote', label: 'Jurisdiction Notes', placeholder: 'Adapted for UK commercial contracts'},
        {key: 'version', label: 'Version', defaultValue: 'v1.0'},
        {key: 'clauseText', label: 'Clause Wording', type: 'textarea', required: true},
      ]}
    />
  );
}

function DocumentAssemblyWorkspace() {
  const {showToast} = useApp();
  const [templateBody, setTemplateBody] = useState(
    'ENGAGEMENT CONFIRMATION\n\nDate: {{date}}\nClient: {{client_name}}\nMatter: {{matter_ref}}\nScope: {{scope_summary}}\nFee Arrangement: {{fee_basis}}\n\nDraft prepared strictly from template wording. Qualified lawyer review required prior to execution.'
  );
  const [fieldsJson, setFieldsJson] = useState(
    JSON.stringify(
      {
        date: todayYmd(),
        client_name: 'Mercer Engineering Ltd',
        matter_ref: 'MAT-2026-104',
        scope_summary: 'Commercial supplier dispute pre-action review',
        fee_basis: 'Standard hourly rates per Schedule A',
      },
      null,
      2
    )
  );
  const [reviewedConfirmed, setReviewedConfirmed] = useState(false);

  const parsedFields = useMemo(() => {
    try {
      const obj = JSON.parse(fieldsJson);
      return typeof obj === 'object' && obj ? (obj as Record<string, string>) : {};
    } catch {
      return {};
    }
  }, [fieldsJson]);

  const merged = useMemo(() => mergeLegalTemplate(templateBody, parsedFields), [templateBody, parsedFields]);

  const exportPdf = async () => {
    if (!reviewedConfirmed) {
      showToast('Please confirm qualified lawyer/user review before exporting.', 'error');
      return;
    }
    const bytes = await generateStructuredPdf(
      'Assembled Draft Legal Document',
      'DRAFT — Preserves user-supplied template wording exactly; requires lawyer review prior to use.',
      [{heading: 'Document Body', lines: merged.mergedText.split('\n')}]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'assembled-legal-draft.pdf');
    showToast('Assembled draft PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Preserves your user-supplied template wording identically while substituting {{placeholder}} fields. Explicit review confirmation is required before export." tone="amber" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-2">
          <div className="font-semibold">Template with {'{{placeholders}}'}</div>
          <textarea rows={7} value={templateBody} onChange={(e) => setTemplateBody(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="font-semibold">Structured Field Values (JSON)</div>
          <textarea rows={7} value={fieldsJson} onChange={(e) => setFieldsJson(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div className="space-y-3">
          <div className="font-semibold">Live Assembled Preview</div>
          <pre className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 whitespace-pre-wrap font-sans min-h-48">
            {merged.mergedText}
          </pre>
          {merged.unfilledPlaceholders.length > 0 && (
            <div className="text-amber-600 font-semibold">Unfilled placeholders remaining: {merged.unfilledPlaceholders.join(', ')}</div>
          )}
          <label className="flex items-start gap-2 p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30">
            <input type="checkbox" checked={reviewedConfirmed} onChange={(e) => setReviewedConfirmed(e.target.checked)} className="mt-0.5" />
            <span>I confirm the assembled draft wording and placeholders have been reviewed by an authorised practitioner prior to export.</span>
          </label>
          <div className="flex gap-2">
            <button type="button" onClick={() => { if (!reviewedConfirmed) { showToast('Confirm review checkbox first.', 'error'); return; } downloadText(merged.mergedText, 'assembled-legal-draft.txt', 'text/plain'); }} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export TXT</button>
            <button type="button" onClick={exportPdf} className="px-3 py-2 rounded bg-blue-600 text-white font-semibold">Export PDF</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function DocumentVersionControl() {
  const [docName, setDocName] = useState('Shareholders Agreement — Draft');
  const [revA, setRevA] = useState('1.1 Payment Due within 30 days of invoice.\n1.2 Governing law is England and Wales.\n1.3 Cap on liability equals fees paid.');
  const [revB, setRevB] = useState('1.1 Payment Due within 14 days of invoice.\n1.2 Governing law is England and Wales.\n1.3 Cap on liability equals 12 months fees paid.\n1.4 Notice must be in writing.');

  const diffChunks = useMemo(() => diffLines(revA, revB), [revA, revB]);

  return (
    <div className="space-y-4 text-xs">
      <div className="font-bold text-sm">Document Diff & Revision Comparison: {docName}</div>
      <input value={docName} onChange={(e) => setDocName(e.target.value)} className="w-full sm:w-80 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div><div className="font-semibold mb-1">Revision v1 (Base)</div><textarea rows={6} value={revA} onChange={(e) => setRevA(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        <div><div className="font-semibold mb-1">Revision v2 (Amended)</div><textarea rows={6} value={revB} onChange={(e) => setRevB(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 font-mono space-y-1">
        {diffChunks.map((part, i) => (
          <div key={i} className={part.added ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 px-2 py-0.5 whitespace-pre-wrap' : part.removed ? 'bg-red-100 dark:bg-red-950/60 text-red-900 dark:text-red-200 px-2 py-0.5 line-through whitespace-pre-wrap' : 'px-2 py-0.5 text-slate-600 dark:text-slate-400 whitespace-pre-wrap'}>
            {part.added ? '+ ' : part.removed ? '- ' : '  '}{part.value.trimEnd()}
          </div>
        ))}
      </div>
      <GenericCrudRegister
        store="business"
        kind="b19_legal_doc_versions"
        title="Revision History Log"
        filenamePrefix="document-versions"
        fields={[
          {key: 'docRef', label: 'Document Name / Ref', required: true, placeholder: 'MAT-104-SA'},
          {key: 'version', label: 'Version #', required: true, placeholder: 'v2.0'},
          {key: 'author', label: 'Author', required: true, placeholder: 'A. Chen'},
          {key: 'revDate', label: 'Revision Date', type: 'date', defaultValue: todayYmd()},
          {key: 'changeSummary', label: 'Change Notes', required: true, placeholder: 'Reduced payment period to 14 days'},
        ]}
      />
    </div>
  );
}

function LegalResearchLogbook() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_legal_research"
      title="Legal Research Logbook"
      filenamePrefix="legal-research-logbook"
      notice="Organise verified research questions, primary sources consulted, and findings. Does NOT retrieve live court rulings automatically."
      fields={[
        {key: 'matterRef', label: 'Matter Ref', required: true, placeholder: 'MAT-2026-104'},
        {key: 'researchDate', label: 'Research Date', type: 'date', defaultValue: todayYmd()},
        {key: 'jurisdiction', label: 'Jurisdiction', required: true, placeholder: 'England & Wales'},
        {key: 'question', label: 'Research Question', required: true, placeholder: 'Enforceability of liquidated damages clause post-termination'},
        {key: 'sourcesConsulted', label: 'Primary Sources / Citations Consulted', required: true, placeholder: 'Cavendish Square v Makdessi [2015] UKSC 67'},
        {key: 'findings', label: 'Summary Findings', type: 'textarea', hideInTable: true},
      ]}
    />
  );
}
