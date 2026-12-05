import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Calendar, Download, FileText, Plus, ShieldAlert, Trash2} from 'lucide-react';
import Decimal from 'decimal.js';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, buildIcsEvent, createSharedReminderB14, daysBetweenYmd, escHtml, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15Notice, maskIdentifier, recordB15Audit} from '../../utils/batch15Shared';
import {generateStructuredPdf} from './batch09BizEngines';
import {
  analyzeCoverageGaps,
  annualisePremium,
  buildRiskMatrixGrid,
  calcDeductibleOutOfPocket,
  scoreRisk,
  type RiskTier,
} from './batch15InsuranceEngines';

// ============================================================================
// Shared Insurance & Risk Record Types (IndexedDB store: 'business')
// ============================================================================
export interface InsPolicyRec {
  id: string;
  kind: 'b15_ins_policy';
  policyNumber: string;
  policyName: string;
  category: 'Health' | 'Vehicle' | 'Property' | 'Life' | 'Liability' | 'Travel' | 'Equipment' | 'Other';
  insurer: string;
  insuredPersonOrAsset: string;
  startDate: string;
  endDate: string;
  noticeDays: number;
  premiumAmount: number;
  frequency: 'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Annual' | 'One-Time';
  coverageLimit: number;
  deductible: number;
  exclusions: string;
  waitingPeriod: string;
  status: 'Active' | 'Expiring' | 'Expired' | 'Cancelled';
  notes: string;
}

export interface InsPremiumRec {
  id: string;
  kind: 'b15_ins_premium';
  policyId: string;
  dueDate: string;
  paidDate: string;
  amount: number;
  method: string;
  receiptRef: string;
  status: 'Paid' | 'Due' | 'Overdue';
}

export interface InsClaimRec {
  id: string;
  kind: 'b15_ins_claim';
  claimNo: string;
  policyId: string;
  incidentDate: string;
  filedDate: string;
  category: string;
  description: string;
  claimedAmount: number;
  approvedAmount: number;
  settledAmount: number;
  status: 'Draft' | 'Filed' | 'Under Review' | 'Query Raised' | 'Approved' | 'Settled' | 'Rejected' | 'Closed';
}

export interface InsClaimMilestoneRec {
  id: string;
  kind: 'b15_ins_claim_step';
  claimId: string;
  date: string;
  stage: string;
  owner: string;
  notes: string;
}

export interface InsClaimExpenseRec {
  id: string;
  kind: 'b15_ins_claim_exp';
  claimId: string;
  date: string;
  expenseType: 'Repair' | 'Medical' | 'Temporary Accommodation' | 'Legal / Survey' | 'Other';
  vendor: string;
  amount: number;
  reimbursable: boolean;
  receiptRef: string;
}

export interface InsRiskRec {
  id: string;
  kind: 'b15_ins_risk';
  riskCode: string;
  title: string;
  assetOrProcess: string;
  threat: string;
  likelihood: number;
  impact: number;
  residualLikelihood: number;
  residualImpact: number;
  owner: string;
  reviewDate: string;
  status: 'Open' | 'Mitigating' | 'Accepted' | 'Closed';
}

export interface InsTreatmentRec {
  id: string;
  kind: 'b15_ins_treatment';
  riskId: string;
  strategy: 'Avoid' | 'Mitigate' | 'Transfer' | 'Accept';
  actionTitle: string;
  owner: string;
  budget: number;
  dueDate: string;
  status: 'Planned' | 'In Progress' | 'Completed';
}

export interface InsAssetScheduleRec {
  id: string;
  kind: 'b15_ins_asset';
  assetTag: string;
  name: string;
  category: string;
  serialOrReg: string;
  valuation: number;
  linkedPolicyId: string;
  location: string;
}

export const INSURANCE_DISCLAIMER =
  'Local administrative tracking and formula modelling only. Not legal, actuarial, brokerage, or regulatory insurance compliance advice. Always verify terms directly in official policy documents.';

// ============================================================================
// #1401 Policy Register
// ============================================================================
const PolicyRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<InsPolicyRec[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [revealIds, setRevealIds] = useState(false);

  const [policyNumber, setPolicyNumber] = useState('');
  const [policyName, setPolicyName] = useState('');
  const [category, setCategory] = useState<InsPolicyRec['category']>('Property');
  const [insurer, setInsurer] = useState('');
  const [insuredTarget, setInsuredTarget] = useState('');
  const [startDate, setStartDate] = useState(todayYmd());
  const [endDate, setEndDate] = useState('2027-06-30');
  const [noticeDays, setNoticeDays] = useState('30');
  const [premium, setPremium] = useState('1200');
  const [frequency, setFrequency] = useState<InsPolicyRec['frequency']>('Annual');
  const [coverageLimit, setCoverageLimit] = useState('100000');
  const [deductible, setDeductible] = useState('1000');
  const [exclusions, setExclusions] = useState('');
  const [waitingPeriod, setWaitingPeriod] = useState('30 days');
  const [status, setStatus] = useState<InsPolicyRec['status']>('Active');

  const reload = async () => {
    const all = await dbGetAll<InsPolicyRec>('business');
    setRows(all.filter((x) => x.kind === 'b15_ins_policy').sort((a, b) => a.endDate.localeCompare(b.endDate)));
  };
  useEffect(() => { void reload(); }, []);

  const addPolicy = async () => {
    if (!policyName.trim() || !insurer.trim()) {
      showToast('Enter policy name and insurer.', 'error');
      return;
    }
    const rec: InsPolicyRec = {
      id: makeB14Id('pol'),
      kind: 'b15_ins_policy',
      policyNumber: policyNumber.trim() || `POL-${Date.now().toString().slice(-6)}`,
      policyName: policyName.trim(),
      category,
      insurer: insurer.trim(),
      insuredPersonOrAsset: insuredTarget.trim() || 'Business Operations',
      startDate,
      endDate,
      noticeDays: Math.max(0, Number(noticeDays) || 30),
      premiumAmount: Math.max(0, Number(premium) || 0),
      frequency,
      coverageLimit: Math.max(0, Number(coverageLimit) || 0),
      deductible: Math.max(0, Number(deductible) || 0),
      exclusions: exclusions.trim(),
      waitingPeriod: waitingPeriod.trim() || 'None',
      status,
      notes: '',
    };
    await dbPut('business', rec);
    await recordB15Audit({store: 'business', domain: 'insurance', toolId: tool.id, action: 'create', summary: `Added policy "${rec.policyName}" (${maskIdentifier(rec.policyNumber)})`});
    setPolicyName('');
    setPolicyNumber('');
    showToast('Policy registered locally.', 'success');
    await reload();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (catFilter !== 'All' && r.category !== catFilter) return false;
      if (!q) return true;
      return [r.policyName, r.insurer, r.category, r.insuredPersonOrAsset, r.policyNumber].some((v) => v.toLowerCase().includes(q));
    });
  }, [rows, search, catFilter]);

  const totalAnnualPremium = useMemo(() => rows.filter((r) => r.status === 'Active' || r.status === 'Expiring').reduce((s, r) => s + annualisePremium(r.premiumAmount, r.frequency), 0), [rows]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text={INSURANCE_DISCLAIMER} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Register Insurance Policy</h3>
            <div className="flex items-center gap-2 font-mono">
              <span>Annualised Active Premium: <strong>{totalAnnualPremium.toFixed(2)}</strong></span>
              <button type="button" onClick={() => setRevealIds((v) => !v)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">{revealIds ? 'Mask Policy #' : 'Reveal Policy #'}</button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={policyName} onChange={(e) => setPolicyName(e.target.value)} placeholder="Policy Name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={policyNumber} onChange={(e) => setPolicyNumber(e.target.value)} placeholder="Policy Number (masked in lists)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={insurer} onChange={(e) => setInsurer(e.target.value)} placeholder="Insurer Name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={category} onChange={(e) => setCategory(e.target.value as InsPolicyRec['category'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {(['Health', 'Vehicle', 'Property', 'Life', 'Liability', 'Travel', 'Equipment', 'Other'] as const).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <label>Insured Target<input value={insuredTarget} onChange={(e) => setInsuredTarget(e.target.value)} placeholder="HQ / Fleet / Staff" className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Start Date<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>End Date<input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Premium<input type="number" step="0.01" value={premium} onChange={(e) => setPremium(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Frequency<select value={frequency} onChange={(e) => setFrequency(e.target.value as InsPolicyRec['frequency'])} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Annual', 'Half-Yearly', 'Quarterly', 'Monthly', 'One-Time'] as const).map((f) => <option key={f} value={f}>{f}</option>)}</select></label>
            <label>Coverage Limit<input type="number" value={coverageLimit} onChange={(e) => setCoverageLimit(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label>Deductible<input type="number" value={deductible} onChange={(e) => setDeductible(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Notice Days<input type="number" value={noticeDays} onChange={(e) => setNoticeDays(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Waiting Period<input value={waitingPeriod} onChange={(e) => setWaitingPeriod(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Status<select value={status} onChange={(e) => setStatus(e.target.value as InsPolicyRec['status'])} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Active', 'Expiring', 'Expired', 'Cancelled'] as const).map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
            <label>Key Exclusions<input value={exclusions} onChange={(e) => setExclusions(e.target.value)} placeholder="Flood, wear & tear..." className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={addPolicy} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Policy</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Policy # (Masked)', 'Name', 'Category', 'Insurer', 'Target', 'End Date', 'Premium', 'Freq', 'Limit', 'Status'], rows.map((r) => [maskIdentifier(r.policyNumber), r.policyName, r.category, r.insurer, r.insuredPersonOrAsset, r.endDate, r.premiumAmount, r.frequency, r.coverageLimit, r.status])), 'insurance-policies.csv', 'text/csv')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export CSV</button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search policy, insurer, target..." className="flex-1 min-w-48 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="All">All Categories</option>
            {(['Health', 'Vehicle', 'Property', 'Life', 'Liability', 'Travel', 'Equipment', 'Other'] as const).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {filtered.length === 0 ? <p className="p-4 text-slate-500">No insurance policies registered yet.</p> : filtered.map((r) => {
            const left = daysBetweenYmd(todayYmd(), r.endDate);
            return (
              <div key={r.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="font-bold">{r.policyName} <span className="font-mono text-slate-400">({revealIds ? r.policyNumber : maskIdentifier(r.policyNumber)})</span></div>
                  <div className="text-slate-500">{r.category} · {r.insurer} · Limit: <strong>{r.coverageLimit.toLocaleString()}</strong> · Deductible: {r.deductible} · Premium: {r.premiumAmount} ({r.frequency})</div>
                  <div className="text-[11px] font-mono text-slate-500">Ends: {r.endDate} ({left}d left) · Status: <strong>{r.status}</strong></div>
                </div>
                <div className="flex gap-2">
                  <select value={r.status} onChange={async (e) => { const upd = {...r, status: e.target.value as InsPolicyRec['status']}; await dbPut('business', upd); await recordB15Audit({store: 'business', domain: 'insurance', toolId: tool.id, action: 'update', summary: `Updated policy "${r.policyName}" status -> ${upd.status}`}); await reload(); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {(['Active', 'Expiring', 'Expired', 'Cancelled'] as const).map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button type="button" onClick={async () => { await dbDelete('business', r.id); await recordB15Audit({store: 'business', domain: 'insurance', toolId: tool.id, action: 'delete', summary: `Deleted policy "${r.policyName}"`}); await reload(); }} className="text-rose-600 p-1"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1402 Coverage Summary Builder
// ============================================================================
const CoverageSummaryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [policies, setPolicies] = useState<InsPolicyRec[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [coveredPerils, setCoveredPerils] = useState('Fire, theft, accidental damage, third-party bodily injury');
  const [exclusions, setExclusions] = useState('Intentional damage, normal wear & tear, war/nuclear risks');
  const [territory, setTerritory] = useState('Domestic & Approved Transit Routes');
  const [claimsContact, setClaimsContact] = useState('24/7 Claims Desk (verify phone from policy wording)');

  useEffect(() => {
    dbGetAll<InsPolicyRec>('business').then((all) => {
      const p = all.filter((x) => x.kind === 'b15_ins_policy');
      setPolicies(p);
      if (p[0]) setSelectedId(p[0].id);
    });
  }, []);

  const pol = policies.find((p) => p.id === selectedId);
  const summaryLines = [
    `Policy: ${pol ? `${pol.policyName} (${maskIdentifier(pol.policyNumber)})` : 'Custom Draft Policy'}`,
    `Insurer: ${pol?.insurer || 'Specify Insurer'} | Category: ${pol?.category || 'General'}`,
    `Period: ${pol ? `${pol.startDate} to ${pol.endDate}` : 'Specify Period'} | Waiting Period: ${pol?.waitingPeriod || 'Verify policy wording'}`,
    `Coverage Limit: ${pol ? pol.coverageLimit.toLocaleString() : 'Specify'} | Deductible: ${pol ? pol.deductible.toLocaleString() : 'Specify'}`,
    `Covered Perils: ${coveredPerils}`,
    `Key Exclusions: ${pol?.exclusions ? `${pol.exclusions}; ${exclusions}` : exclusions}`,
    `Territory: ${territory}`,
    `Claims Contact: ${claimsContact}`,
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Unofficial user-authored policy briefing summary. Always refer to the full insurer schedule and endorsements for binding terms." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {policies.length > 0 && (
            <label className="block">Load from Policy Register (#1401)
              <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {policies.map((p) => <option key={p.id} value={p.id}>{p.policyName} ({p.insurer})</option>)}
              </select>
            </label>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Covered Risks / Perils<textarea rows={3} value={coveredPerils} onChange={(e) => setCoveredPerils(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Exclusions & Limitations<textarea rows={3} value={exclusions} onChange={(e) => setExclusions(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Territorial Scope<input value={territory} onChange={(e) => setTerritory(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Claims Assistance Notes<input value={claimsContact} onChange={(e) => setClaimsContact(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono space-y-1">
            {summaryLines.map((l, idx) => <div key={idx}>{l}</div>)}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={async () => { const bytes = await generateStructuredPdf('Insurance Coverage Summary', `Generated ${todayYmd()}`, [{heading: 'Policy Snapshot', lines: summaryLines}], INSURANCE_DISCLAIMER); downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'coverage-summary.pdf'); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Export PDF</button>
            <button type="button" onClick={() => downloadText(`<!doctype html><html><body style="font-family:sans-serif;padding:24px"><h2>Insurance Coverage Summary</h2><ul>${summaryLines.map((l) => `<li>${escHtml(l)}</li>`).join('')}</ul><p><small>${escHtml(INSURANCE_DISCLAIMER)}</small></p></body></html>`, 'coverage-summary.html', 'text/html')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export HTML</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1403 Premium Payment Tracker
// ============================================================================
const PremiumTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [policies, setPolicies] = useState<InsPolicyRec[]>([]);
  const [payments, setPayments] = useState<InsPremiumRec[]>([]);
  const [policyId, setPolicyId] = useState('');
  const [dueDate, setDueDate] = useState(todayYmd());
  const [paidDate, setPaidDate] = useState(todayYmd());
  const [amount, setAmount] = useState('350');
  const [method, setMethod] = useState('Bank Transfer');
  const [receiptRef, setReceiptRef] = useState('');
  const [status, setStatus] = useState<InsPremiumRec['status']>('Paid');

  const reload = async () => {
    const all = await dbGetAll<InsPolicyRec | InsPremiumRec>('business');
    const p = all.filter((x): x is InsPolicyRec => x.kind === 'b15_ins_policy');
    setPolicies(p);
    if (!policyId && p[0]) setPolicyId(p[0].id);
    setPayments(all.filter((x): x is InsPremiumRec => x.kind === 'b15_ins_premium').sort((a, b) => b.dueDate.localeCompare(a.dueDate)));
  };
  useEffect(() => { void reload(); }, []);

  const paidTotal = payments.filter((p) => p.status === 'Paid').reduce((s, p) => s.plus(p.amount), new Decimal(0)).toFixed(2);
  const dueTotal = payments.filter((p) => p.status !== 'Paid').reduce((s, p) => s.plus(p.amount), new Decimal(0)).toFixed(2);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Total Recorded Paid</div><div className="text-lg font-bold text-emerald-600">{paidTotal}</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Pending / Overdue</div><div className="text-lg font-bold text-amber-600">{dueTotal}</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Entries Logged</div><div className="text-lg font-bold">{payments.length}</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Policy<select value={policyId} onChange={(e) => setPolicyId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">General / Unlinked</option>{policies.map((p) => <option key={p.id} value={p.id}>{p.policyName}</option>)}</select></label>
          <label>Due Date<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Amount<input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Status<select value={status} onChange={(e) => setStatus(e.target.value as InsPremiumRec['status'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Paid', 'Due', 'Overdue'] as const).map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <label>Receipt Ref<input value={receiptRef} onChange={(e) => setReceiptRef(e.target.value)} placeholder="REC-104" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { const rec: InsPremiumRec = {id: makeB14Id('prm'), kind: 'b15_ins_premium', policyId, dueDate, paidDate: status === 'Paid' ? paidDate : '', amount: Math.max(0, Number(amount) || 0), method, receiptRef: receiptRef.trim(), status}; await dbPut('business', rec); await recordB15Audit({store: 'business', domain: 'insurance', toolId: tool.id, action: 'create', summary: `Logged premium ${rec.amount} (${rec.status})`}); setReceiptRef(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Log Payment</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {payments.map((p) => {
            const polName = policies.find((x) => x.id === p.policyId)?.policyName || 'General Policy';
            return (
              <div key={p.id} className="p-3 flex justify-between items-center gap-2">
                <div><strong>{polName}</strong> · <span className="font-mono">{p.amount.toFixed(2)}</span> · Due {p.dueDate} · <strong>{p.status}</strong> {p.receiptRef && `· Ref: ${p.receiptRef}`}</div>
                <div className="flex gap-2">
                  {p.status !== 'Paid' && <button type="button" onClick={async () => { await dbPut('business', {...p, status: 'Paid', paidDate: todayYmd()}); await reload(); }} className="px-2 py-1 rounded bg-emerald-600 text-white">Mark Paid</button>}
                  <button type="button" onClick={async () => { await dbDelete('business', p.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1404 Renewal Planner
// ============================================================================
const RenewalPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [policies, setPolicies] = useState<InsPolicyRec[]>([]);
  const [windowDays, setWindowDays] = useState('60');

  useEffect(() => {
    dbGetAll<InsPolicyRec>('business').then((all) => setPolicies(all.filter((x) => x.kind === 'b15_ins_policy').sort((a, b) => a.endDate.localeCompare(b.endDate))));
  }, []);

  const today = todayYmd();
  const upcoming = policies.filter((p) => p.status !== 'Cancelled' && daysBetweenYmd(today, p.endDate) <= Number(windowDays));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
          <div><h3 className="font-bold text-sm">Upcoming Policy Renewals</h3><p className="text-slate-500">Pulls active policies from Policy Register (#1401) and computes notice deadlines.</p></div>
          <label className="flex items-center gap-2">Lookahead Window (days): <input type="number" min={7} max={365} value={windowDays} onChange={(e) => setWindowDays(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {upcoming.length === 0 ? <p className="p-4 text-slate-500">No policies expiring within {windowDays} days.</p> : upcoming.map((p) => {
            const left = daysBetweenYmd(today, p.endDate);
            return (
              <div key={p.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="font-bold">{p.policyName} <span className="font-mono text-slate-400">({p.insurer})</span></div>
                  <div className="font-mono text-[11px] text-slate-500">End Date: <strong>{p.endDate}</strong> ({left < 0 ? `${Math.abs(left)}d overdue` : `${left}d left`}) · Notice Period: {p.noticeDays}d</div>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={async () => { await createSharedReminderB14({title: `Renew Insurance: ${p.policyName}`, description: `${p.insurer} policy expires ${p.endDate}`, date: p.endDate}); showToast('Added in-app reminder.', 'success'); }} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700">Set Reminder</button>
                  <button type="button" onClick={() => downloadText(buildIcsEvent({title: `Insurance Renewal: ${p.policyName}`, dateYmd: p.endDate, description: `${p.insurer} · Premium ${p.premiumAmount}`}), `renewal-${p.id}.ics`, 'text/calendar')} className="px-2.5 py-1.5 rounded bg-blue-600 text-white inline-flex items-center gap-1"><Calendar className="w-3 h-3" /> .ICS</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1405 Claim Register
// ============================================================================
const ClaimRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [policies, setPolicies] = useState<InsPolicyRec[]>([]);
  const [claims, setClaims] = useState<InsClaimRec[]>([]);
  const [policyId, setPolicyId] = useState('');
  const [claimNo, setClaimNo] = useState('');
  const [incidentDate, setIncidentDate] = useState(todayYmd());
  const [category, setCategory] = useState('Property Damage');
  const [claimedAmount, setClaimedAmount] = useState('5000');
  const [description, setDescription] = useState('');

  const reload = async () => {
    const all = await dbGetAll<InsPolicyRec | InsClaimRec>('business');
    const p = all.filter((x): x is InsPolicyRec => x.kind === 'b15_ins_policy');
    setPolicies(p);
    if (!policyId && p[0]) setPolicyId(p[0].id);
    setClaims(all.filter((x): x is InsClaimRec => x.kind === 'b15_ins_claim').sort((a, b) => b.filedDate.localeCompare(a.filedDate)));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Claims logged here are local administrative records. Filing or tracking here does not submit claims to an external insurer." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <select value={policyId} onChange={(e) => setPolicyId(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">Select Policy</option>{policies.map((p) => <option key={p.id} value={p.id}>{p.policyName}</option>)}</select>
            <input value={claimNo} onChange={(e) => setClaimNo(e.target.value)} placeholder="Claim Ref #" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="date" value={incidentDate} onChange={(e) => setIncidentDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" value={claimedAmount} onChange={(e) => setClaimedAmount(e.target.value)} placeholder="Claimed Amount" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="flex gap-2">
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Incident summary..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => {
              if (!description.trim()) { showToast('Enter incident summary.', 'error'); return; }
              const c: InsClaimRec = {id: makeB14Id('clm'), kind: 'b15_ins_claim', claimNo: claimNo.trim() || `CLM-${Date.now().toString().slice(-5)}`, policyId, incidentDate, filedDate: todayYmd(), category, description: description.trim(), claimedAmount: Math.max(0, Number(claimedAmount) || 0), approvedAmount: 0, settledAmount: 0, status: 'Filed'};
              await dbPut('business', c);
              await recordB15Audit({store: 'business', domain: 'insurance', toolId: tool.id, action: 'create', summary: `Filed claim ${c.claimNo} (${c.claimedAmount})`});
              setDescription(''); setClaimNo('');
              await reload();
            }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Claim</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {claims.map((c) => (
            <div key={c.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-bold">{c.claimNo} · {c.category} <span className="font-mono text-slate-400">({c.incidentDate})</span></div>
                <div className="text-slate-500">{c.description} · Claimed: <strong>{c.claimedAmount.toFixed(2)}</strong> · Settled: <strong>{c.settledAmount.toFixed(2)}</strong></div>
              </div>
              <div className="flex items-center gap-2">
                <input type="number" value={c.settledAmount} onChange={async (e) => { const upd = {...c, settledAmount: Math.max(0, Number(e.target.value) || 0)}; await dbPut('business', upd); await reload(); }} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" title="Settled Amount" />
                <select value={c.status} onChange={async (e) => { const upd = {...c, status: e.target.value as InsClaimRec['status']}; await dbPut('business', upd); await recordB15Audit({store: 'business', domain: 'insurance', toolId: tool.id, action: 'update', summary: `Claim ${c.claimNo} -> ${upd.status}`}); await reload(); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {(['Draft', 'Filed', 'Under Review', 'Query Raised', 'Approved', 'Settled', 'Rejected', 'Closed'] as const).map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <button type="button" onClick={async () => { await dbDelete('business', c.id); await recordB15Audit({store: 'business', domain: 'insurance', toolId: tool.id, action: 'delete', summary: `Deleted claim ${c.claimNo}`}); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1406 Claim Document Checklist Builder
// ============================================================================
interface ClaimCheckDoc { id: string; kind: 'b15_ins_clmdoc'; claimType: string; title: string; gathered: boolean; submitted: boolean; notes: string; }
const ClaimDocChecklistTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<ClaimCheckDoc[]>([]);
  const [claimType, setClaimType] = useState('Property / Asset');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');

  const reload = async () => {
    const all = await dbGetAll<ClaimCheckDoc>('business');
    setItems(all.filter((x) => x.kind === 'b15_ins_clmdoc'));
  };
  useEffect(() => { void reload(); }, []);

  const loadTemplate = async (type: string) => {
    const presets: Record<string, string[]> = {
      'Property / Asset': ['Signed Claim Form', 'Incident Photos & Timestamp', 'Repair Estimate / Contractor Quote', 'Proof of Ownership / Purchase Invoice', 'Police / Fire Incident Report (if applicable)'],
      'Motor / Fleet': ['Driver Licence Copy', 'Vehicle Registration Certificate', 'Photos of Damage & Scene', 'Third-Party Details & Police Report', 'Workshop Repair Estimate'],
      'Medical / Health': ['Signed Medical Claim Form', 'Doctor Consultation & Diagnosis Notes', 'Itemised Hospital / Pharmacy Bills', 'Diagnostic / Lab Reports', 'Discharge Summary'],
    };
    for (const t of presets[type] || presets['Property / Asset']) {
      await dbPut('business', {id: makeB14Id('cdoc'), kind: 'b15_ins_clmdoc', claimType: type, title: t, gathered: false, submitted: false, notes: ''});
    }
    await reload();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <select value={claimType} onChange={(e) => setClaimType(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {['Property / Asset', 'Motor / Fleet', 'Medical / Health'].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <button type="button" onClick={() => loadTemplate(claimType)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">Load Standard Checklist</button>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Custom document item..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes / ref" className="w-40 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => { if (!title.trim()) return; await dbPut('business', {id: makeB14Id('cdoc'), kind: 'b15_ins_clmdoc', claimType, title: title.trim(), gathered: false, submitted: false, notes}); setTitle(''); setNotes(''); await reload(); }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Item</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((it) => (
              <div key={it.id} className="py-2 flex flex-wrap justify-between items-center gap-2">
                <div><span className="font-mono text-[10px] text-slate-400 mr-2">[{it.claimType}]</span><strong>{it.title}</strong> {it.notes && `· ${it.notes}`}</div>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1"><input type="checkbox" checked={it.gathered} onChange={async () => { await dbPut('business', {...it, gathered: !it.gathered}); await reload(); }} /> Gathered</label>
                  <label className="inline-flex items-center gap-1"><input type="checkbox" checked={it.submitted} onChange={async () => { await dbPut('business', {...it, submitted: !it.submitted}); await reload(); }} /> Submitted</label>
                  <button type="button" onClick={async () => { await dbDelete('business', it.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1407 Claim Timeline Manager
// ============================================================================
const ClaimTimelineTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [claims, setClaims] = useState<InsClaimRec[]>([]);
  const [steps, setSteps] = useState<InsClaimMilestoneRec[]>([]);
  const [claimId, setClaimId] = useState('');
  const [date, setDate] = useState(todayYmd());
  const [stage, setStage] = useState('First Notice of Loss (FNOL)');
  const [owner, setOwner] = useState('Claims Officer');
  const [notes, setNotes] = useState('');

  const reload = async () => {
    const all = await dbGetAll<InsClaimRec | InsClaimMilestoneRec>('business');
    const c = all.filter((x): x is InsClaimRec => x.kind === 'b15_ins_claim');
    setClaims(c);
    if (!claimId && c[0]) setClaimId(c[0].id);
    setSteps(all.filter((x): x is InsClaimMilestoneRec => x.kind === 'b15_ins_claim_step').sort((a, b) => a.date.localeCompare(b.date)));
  };
  useEffect(() => { void reload(); }, []);

  const visibleSteps = steps.filter((s) => !claimId || s.claimId === claimId);
  const elapsedDays = visibleSteps.length >= 2 ? daysBetweenYmd(visibleSteps[0].date, visibleSteps[visibleSteps.length - 1].date) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <select value={claimId} onChange={(e) => setClaimId(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">All Claims</option>{claims.map((c) => <option key={c.id} value={c.id}>{c.claimNo} ({c.category})</option>)}</select>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={stage} onChange={(e) => setStage(e.target.value)} placeholder="Milestone Stage" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Contact / Adjuster" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => { if (!stage.trim()) return; await dbPut('business', {id: makeB14Id('cstp'), kind: 'b15_ins_claim_step', claimId, date, stage: stage.trim(), owner: owner.trim(), notes: notes.trim()}); setNotes(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Milestone</button>
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Milestone notes..." className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="text-slate-500 font-mono">Visible Milestones: <strong>{visibleSteps.length}</strong> · Span: <strong>{elapsedDays} days</strong></div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {visibleSteps.map((s) => (
            <div key={s.id} className="p-3 flex justify-between items-center gap-2">
              <div><span className="font-mono text-slate-400 mr-2">{s.date}</span><strong>{s.stage}</strong> · {s.owner} {s.notes && `— ${s.notes}`}</div>
              <button type="button" onClick={async () => { await dbDelete('business', s.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1408 Claim Expense Register
// ============================================================================
const ClaimExpenseTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [claims, setClaims] = useState<InsClaimRec[]>([]);
  const [expenses, setExpenses] = useState<InsClaimExpenseRec[]>([]);
  const [claimId, setClaimId] = useState('');
  const [expenseType, setExpenseType] = useState<InsClaimExpenseRec['expenseType']>('Repair');
  const [vendor, setVendor] = useState('');
  const [amount, setAmount] = useState('450');
  const [reimbursable, setReimbursable] = useState(true);
  const [receiptRef, setReceiptRef] = useState('');

  const reload = async () => {
    const all = await dbGetAll<InsClaimRec | InsClaimExpenseRec>('business');
    const c = all.filter((x): x is InsClaimRec => x.kind === 'b15_ins_claim');
    setClaims(c);
    if (!claimId && c[0]) setClaimId(c[0].id);
    setExpenses(all.filter((x): x is InsClaimExpenseRec => x.kind === 'b15_ins_claim_exp'));
  };
  useEffect(() => { void reload(); }, []);

  const reimbTotal = expenses.filter((e) => e.reimbursable).reduce((s, e) => s.plus(e.amount), new Decimal(0)).toFixed(2);
  const nonReimbTotal = expenses.filter((e) => !e.reimbursable).reduce((s, e) => s.plus(e.amount), new Decimal(0)).toFixed(2);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Reimbursable Costs: <strong className="text-emerald-600">{reimbTotal}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Non-Reimbursable / Out-of-Pocket: <strong className="text-amber-600">{nonReimbTotal}</strong></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Claim<select value={claimId} onChange={(e) => setClaimId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">General</option>{claims.map((c) => <option key={c.id} value={c.id}>{c.claimNo}</option>)}</select></label>
          <label>Type<select value={expenseType} onChange={(e) => setExpenseType(e.target.value as InsClaimExpenseRec['expenseType'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Repair', 'Medical', 'Temporary Accommodation', 'Legal / Survey', 'Other'] as const).map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
          <label>Vendor<input value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="Service vendor" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Amount<input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="flex items-center gap-1.5 h-9"><input type="checkbox" checked={reimbursable} onChange={(e) => setReimbursable(e.target.checked)} /> Reimbursable</label>
          <button type="button" onClick={async () => { if (!vendor.trim()) return; await dbPut('business', {id: makeB14Id('cexp'), kind: 'b15_ins_claim_exp', claimId, date: todayYmd(), expenseType, vendor: vendor.trim(), amount: Math.max(0, Number(amount) || 0), reimbursable, receiptRef: receiptRef.trim()}); setVendor(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Expense</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {expenses.map((e) => (
            <div key={e.id} className="p-3 flex justify-between items-center">
              <div><strong>{e.expenseType}</strong> · {e.vendor} · <span className="font-mono">{e.amount.toFixed(2)}</span> · {e.reimbursable ? 'Reimbursable' : 'Out-of-Pocket'}</div>
              <button type="button" onClick={async () => { await dbDelete('business', e.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1409 Deductible & Excess Calculator
// ============================================================================
const DeductibleCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [claimAmount, setClaimAmount] = useState('12000');
  const [policyLimit, setPolicyLimit] = useState('50000');
  const [dedType, setDedType] = useState<'flat' | 'pct'>('flat');
  const [dedVal, setDedVal] = useState('1000');
  const [excess, setExcess] = useState('250');
  const [coPayPct, setCoPayPct] = useState('10');

  const res = useMemo(() => calcDeductibleOutOfPocket({
    claimAmount: Number(claimAmount),
    policyLimit: Number(policyLimit),
    deductibleType: dedType,
    deductibleValue: Number(dedVal),
    compulsoryExcess: Number(excess),
    coPayPct: Number(coPayPct),
  }), [claimAmount, policyLimit, dedType, dedVal, excess, coPayPct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Illustrative claim payout estimation only. Insurers apply specific endorsements, depreciation, sub-limits, and policy wordings." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <label>Claim Loss<input type="number" value={claimAmount} onChange={(e) => setClaimAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Policy Limit<input type="number" value={policyLimit} onChange={(e) => setPolicyLimit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Deductible Type<select value={dedType} onChange={(e) => setDedType(e.target.value as 'flat' | 'pct')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="flat">Flat Amount</option><option value="pct">% of Claim</option></select></label>
            <label>Deductible<input type="number" value={dedVal} onChange={(e) => setDedVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Excess<input type="number" value={excess} onChange={(e) => setExcess(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Co-Pay %<input type="number" value={coPayPct} onChange={(e) => setCoPayPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {!res.ok ? <div className="text-rose-600 font-semibold">{res.error}</div> : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">Insurer Payable: <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300">{res.insurerPayable.toFixed(2)}</div></div>
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">User Out-of-Pocket: <div className="text-lg font-bold text-amber-700 dark:text-amber-300">{res.userOutOfPocket.toFixed(2)}</div></div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Deductible + Excess: <div className="text-lg font-bold">{(res.deductibleApplied + res.excessApplied).toFixed(2)}</div></div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Co-Pay Share: <div className="text-lg font-bold">{res.coPayApplied.toFixed(2)}</div></div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono space-y-1">{res.steps.map((s, i) => <div key={i}>{s}</div>)}</div>
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1410 Coverage Gap Analyser
// ============================================================================
const CoverageGapTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [policies, setPolicies] = useState<InsPolicyRec[]>([]);
  const [assets, setAssets] = useState<InsAssetScheduleRec[]>([]);

  useEffect(() => {
    dbGetAll<InsPolicyRec | InsAssetScheduleRec>('business').then((all) => {
      setPolicies(all.filter((x): x is InsPolicyRec => x.kind === 'b15_ins_policy'));
      setAssets(all.filter((x): x is InsAssetScheduleRec => x.kind === 'b15_ins_asset'));
    });
  }, []);

  const findings = useMemo(() => analyzeCoverageGaps(assets, policies, todayYmd()), [assets, policies]);
  const totalExposureGap = findings.reduce((s, f) => s + f.gapAmount, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Compares scheduled assets (#1420) against saved policies (#1401). Add insured assets in Insurance Asset Schedule Builder (#1420) to analyse coverage adequacy." />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Assets Analysed: <strong>{findings.length}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Gaps Flagged: <strong className="text-rose-600">{findings.filter((f) => f.severity !== 'Covered').length}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Estimated Uninsured Gap: <strong>{totalExposureGap.toFixed(2)}</strong></div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {findings.length === 0 ? <p className="p-4 text-slate-500">No assets registered yet in #1420 Insurance Asset Schedule Builder.</p> : findings.map((f) => (
            <div key={f.assetId} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-bold">{f.assetName} <span className={`px-1.5 py-0.5 rounded text-[10px] ${f.severity === 'Critical' ? 'bg-rose-100 text-rose-700' : f.severity === 'Warning' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>{f.severity}</span></div>
                <div className="text-slate-500">{f.reason}</div>
              </div>
              <div className="font-mono text-right">Value: {f.valuation.toFixed(2)} · Gap: <strong>{f.gapAmount.toFixed(2)}</strong></div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1411 Asset Risk Register
// ============================================================================
const AssetRiskRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [risks, setRisks] = useState<InsRiskRec[]>([]);
  const [title, setTitle] = useState('');
  const [assetOrProcess, setAssetOrProcess] = useState('Warehouse Roof / Cold Room');
  const [threat, setThreat] = useState('Power Outage / Water Leak');
  const [likelihood, setLikelihood] = useState('3');
  const [impact, setImpact] = useState('4');
  const [owner, setOwner] = useState('Operations Lead');
  const [reviewDate, setReviewDate] = useState(todayYmd());

  const reload = async () => {
    const all = await dbGetAll<InsRiskRec>('business');
    setRisks(all.filter((x) => x.kind === 'b15_ins_risk').sort((a, b) => (b.likelihood * b.impact) - (a.likelihood * a.impact)));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Risk Title *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={assetOrProcess} onChange={(e) => setAssetOrProcess(e.target.value)} placeholder="Affected Asset / Process" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={threat} onChange={(e) => setThreat(e.target.value)} placeholder="Threat / Vulnerability" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={owner} onChange={(e) => setOwner(e.target.value)} placeholder="Risk Owner" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
            <label>Likelihood (1-5)<input type="number" min={1} max={5} value={likelihood} onChange={(e) => setLikelihood(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Impact (1-5)<input type="number" min={1} max={5} value={impact} onChange={(e) => setImpact(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Review Date<input type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={async () => {
              if (!title.trim()) return;
              const l = Math.min(5, Math.max(1, Number(likelihood) || 3));
              const i = Math.min(5, Math.max(1, Number(impact) || 3));
              await dbPut('business', {id: makeB14Id('rsk'), kind: 'b15_ins_risk', riskCode: `RSK-${String(risks.length + 1).padStart(3, '0')}`, title: title.trim(), assetOrProcess, threat, likelihood: l, impact: i, residualLikelihood: Math.max(1, l - 1), residualImpact: i, owner, reviewDate, status: 'Open'});
              setTitle('');
              await reload();
            }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Risk</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {risks.map((r) => {
            const sc = scoreRisk(r.likelihood, r.impact, 5);
            return (
              <div key={r.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="font-bold">{r.riskCode} · {r.title} <span className={`px-1.5 py-0.5 rounded text-[10px] ${sc.tier === 'Critical' ? 'bg-rose-100 text-rose-700' : sc.tier === 'High' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>{sc.tier} ({sc.score})</span></div>
                  <div className="text-slate-500">{r.assetOrProcess} · Threat: {r.threat} · Owner: {r.owner} · Review: {r.reviewDate}</div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1412 Risk Matrix Generator (5x5 or 3x3 SVG Heatmap)
// ============================================================================
const RiskMatrixTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [matrixSize, setMatrixSize] = useState<3 | 5>(5);
  const [risks, setRisks] = useState<InsRiskRec[]>([]);

  useEffect(() => {
    dbGetAll<InsRiskRec>('business').then((all) => setRisks(all.filter((x) => x.kind === 'b15_ins_risk')));
  }, []);

  const cells = useMemo(() => buildRiskMatrixGrid(risks, matrixSize), [risks, matrixSize]);
  const tierFill = (tier: RiskTier) =>
    tier === 'Critical' ? '#ef4444' : tier === 'High' ? '#f59e0b' : tier === 'Medium' ? '#fde047' : '#86efac';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex gap-2">
            <button type="button" onClick={() => setMatrixSize(5)} className={`px-3 py-1.5 rounded-lg border ${matrixSize === 5 ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>5×5 Matrix</button>
            <button type="button" onClick={() => setMatrixSize(3)} className={`px-3 py-1.5 rounded-lg border ${matrixSize === 3 ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>3×3 Matrix</button>
          </div>
          <span className="font-mono text-slate-500">Plotting {risks.length} saved risks from #1411</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
          <svg viewBox={`0 0 ${matrixSize * 90 + 70} ${matrixSize * 64 + 55}`} className="w-full max-w-xl mx-auto">
            {cells.map((c) => {
              const rowIdx = matrixSize - c.likelihood;
              const colIdx = c.impact - 1;
              const x = 55 + colIdx * 90;
              const y = 10 + rowIdx * 64;
              return (
                <g key={`${c.likelihood}-${c.impact}`}>
                  <rect x={x} y={y} width={86} height={60} rx={6} fill={tierFill(c.tier)} fillOpacity={0.85} stroke="#1e293b" strokeWidth={1} />
                  <text x={x + 8} y={y + 18} fontSize="11" fontWeight="bold" fill="#0f172a">L{c.likelihood}×I{c.impact} = {c.score}</text>
                  <text x={x + 8} y={y + 34} fontSize="10" fill="#0f172a">{c.tier}</text>
                  <text x={x + 8} y={y + 50} fontSize="11" fontWeight="bold" fill="#0f172a">{c.items.length} risk(s)</text>
                </g>
              );
            })}
            <text x={15} y={(matrixSize * 64) / 2} fontSize="11" fontWeight="bold" fill="#64748b" transform={`rotate(-90, 15, ${(matrixSize * 64) / 2})`}>LIKELIHOOD</text>
            <text x={55 + (matrixSize * 90) / 2 - 20} y={matrixSize * 64 + 34} fontSize="11" fontWeight="bold" fill="#64748b">IMPACT</text>
          </svg>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1413 Risk Treatment Planner
// ============================================================================
const RiskTreatmentTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [risks, setRisks] = useState<InsRiskRec[]>([]);
  const [plans, setPlans] = useState<InsTreatmentRec[]>([]);
  const [riskId, setRiskId] = useState('');
  const [strategy, setStrategy] = useState<InsTreatmentRec['strategy']>('Mitigate');
  const [actionTitle, setActionTitle] = useState('');
  const [owner, setOwner] = useState('Facilities Lead');
  const [budget, setBudget] = useState('500');
  const [dueDate, setDueDate] = useState(todayYmd());

  const reload = async () => {
    const all = await dbGetAll<InsRiskRec | InsTreatmentRec>('business');
    const r = all.filter((x): x is InsRiskRec => x.kind === 'b15_ins_risk');
    setRisks(r);
    if (!riskId && r[0]) setRiskId(r[0].id);
    setPlans(all.filter((x): x is InsTreatmentRec => x.kind === 'b15_ins_treatment'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
            <select value={riskId} onChange={(e) => setRiskId(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">General Risk</option>{risks.map((r) => <option key={r.id} value={r.id}>{r.riskCode}: {r.title}</option>)}</select>
            <select value={strategy} onChange={(e) => setStrategy(e.target.value as InsTreatmentRec['strategy'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Avoid', 'Mitigate', 'Transfer', 'Accept'] as const).map((s) => <option key={s} value={s}>{s}</option>)}</select>
            <input value={actionTitle} onChange={(e) => setActionTitle(e.target.value)} placeholder="Mitigation Control *" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="Budget" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={async () => { if (!actionTitle.trim()) return; await dbPut('business', {id: makeB14Id('trt'), kind: 'b15_ins_treatment', riskId, strategy, actionTitle: actionTitle.trim(), owner, budget: Math.max(0, Number(budget) || 0), dueDate, status: 'Planned'}); setActionTitle(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Control</button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {plans.map((p) => (
            <div key={p.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div><span className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 mr-2">{p.strategy}</span><strong>{p.actionTitle}</strong> · Owner: {p.owner} · Budget: {p.budget} · Due: {p.dueDate}</div>
              <div className="flex items-center gap-2">
                <select value={p.status} onChange={async (e) => { await dbPut('business', {...p, status: e.target.value as InsTreatmentRec['status']}); await reload(); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {(['Planned', 'In Progress', 'Completed'] as const).map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <button type="button" onClick={async () => { await dbDelete('business', p.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch15InsurancePartA(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b15-1401': return <PolicyRegisterTool {...props} />;
    case 'b15-1402': return <CoverageSummaryTool {...props} />;
    case 'b15-1403': return <PremiumTrackerTool {...props} />;
    case 'b15-1404': return <RenewalPlannerTool {...props} />;
    case 'b15-1405': return <ClaimRegisterTool {...props} />;
    case 'b15-1406': return <ClaimDocChecklistTool {...props} />;
    case 'b15-1407': return <ClaimTimelineTool {...props} />;
    case 'b15-1408': return <ClaimExpenseTool {...props} />;
    case 'b15-1409': return <DeductibleCalculatorTool {...props} />;
    case 'b15-1410': return <CoverageGapTool {...props} />;
    case 'b15-1411': return <AssetRiskRegisterTool {...props} />;
    case 'b15-1412': return <RiskMatrixTool {...props} />;
    case 'b15-1413': return <RiskTreatmentTool {...props} />;
    default: return null;
  }
}
