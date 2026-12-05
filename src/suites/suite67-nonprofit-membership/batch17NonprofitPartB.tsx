import React, {useMemo, useState} from 'react';
import {Bell, Download, Plus, Trash2, Upload} from 'lucide-react';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbGetAll} from '../../storage/db';
import {buildCsv, createSharedReminderB14, makeB14Id, readFileAsDataUrlSafe, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  calcGrantBudgetSummary,
  calcNonprofitBudgetVariance,
  summariseImpactIndicators,
} from './batch17NonprofitEngines';

interface NpGrantAppRow extends Record<string, unknown> {
  id: string;
  kind: string;
  grantTitle: string;
  funderName: string;
  requestedAmount: number;
  deadlineDate: string;
  status: string;
  notes: string;
}

interface NpGrantBudgetRev extends Record<string, unknown> {
  id: string;
  kind: string;
  grantName: string;
  lines: Array<{category: string; requestedAmount: number; availableFunding: number}>;
  savedAt: string;
}

interface NpExpenseRow extends Record<string, unknown> {
  id: string;
  kind: string;
  expenseTitle: string;
  category: string;
  linkedProject: string;
  amount: number;
  dateYmd: string;
  approvalStatus: string;
  notes: string;
}

interface NpImpactRow extends Record<string, unknown> {
  id: string;
  kind: string;
  kindType: 'Output' | 'Outcome';
  metricName: string;
  target: number;
  actual: number;
  measuredOrEstimate: 'Measured' | 'Estimate';
  periodLabel: string;
}

const GrantBudgetBuilderTool: React.FC = () => {
  const {showToast} = useApp();
  const {items: revisions, saveItem} = useLocalKindStore<NpGrantBudgetRev>('finance', 'b17_np_grant_budget');
  const [grantName, setGrantName] = useState('Community Youth STEM Grant 2026');
  const [lines, setLines] = useState<Array<{category: string; requestedAmount: number; availableFunding: number}>>([
    {category: 'Personnel & Coordinators', requestedAmount: 18000, availableFunding: 6000},
    {category: 'Materials & Supplies', requestedAmount: 7500, availableFunding: 2500},
    {category: 'Equipment & Lab Kits', requestedAmount: 12000, availableFunding: 4000},
    {category: 'Travel & Field Outreach', requestedAmount: 3500, availableFunding: 1000},
    {category: 'Operational Overhead', requestedAmount: 4000, availableFunding: 1500},
  ]);
  const [newCat, setNewCat] = useState('');

  const summary = useMemo(() => calcGrantBudgetSummary(lines), [lines]);

  const handleSaveAndPdf = async () => {
    await saveItem({grantName, lines, savedAt: new Date().toISOString()});
    const bytes = await generateStructuredPdf(
      `Grant Budget — ${grantName}`,
      `Requested: ${summary.totalRequested.toFixed(2)} | Available Match: ${summary.totalAvailable.toFixed(2)} | Funding Gap: ${summary.fundingGap.toFixed(2)}`,
      [
        {
          heading: 'Category Breakdown',
          lines: summary.categories.map((c) => `${c.category}: Requested ${c.requestedAmount.toFixed(2)} (${c.sharePct}% share) | Gap ${c.gap.toFixed(2)}`),
        },
      ]
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'grant-budget-proposal.pdf');
    showToast('Grant budget saved & PDF downloaded.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Structured grant budget planner supporting standard & custom cost lines, funding gap analysis, PDF export, and local revision history." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <input value={grantName} onChange={(e) => setGrantName(e.target.value)} className="flex-1 min-w-[240px] h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
          <button type="button" onClick={() => void handleSaveAndPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Download className="w-3.5 h-3.5" /> Save Revision & PDF</button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-2 pr-2">Category</th><th className="py-2 pr-2">Requested Amount</th><th className="py-2 pr-2">Existing / Match Funding</th><th className="py-2 pr-2">Allocation %</th><th className="py-2 pr-2">Funding Gap</th><th className="py-2">Remove</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {lines.map((l, idx) => {
                const catStat = summary.categories[idx];
                return (
                  <tr key={`${l.category}-${idx}`}>
                    <td className="py-1.5 pr-2"><input value={l.category} onChange={(e) => setLines(lines.map((r, i) => (i === idx ? {...r, category: e.target.value} : r)))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></td>
                    <td className="py-1.5 pr-2"><input type="number" min="0" step="0.01" value={l.requestedAmount} onChange={(e) => setLines(lines.map((r, i) => (i === idx ? {...r, requestedAmount: Number(e.target.value)} : r)))} className="w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></td>
                    <td className="py-1.5 pr-2"><input type="number" min="0" step="0.01" value={l.availableFunding} onChange={(e) => setLines(lines.map((r, i) => (i === idx ? {...r, availableFunding: Number(e.target.value)} : r)))} className="w-28 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></td>
                    <td className="py-1.5 pr-2 font-mono">{catStat?.sharePct ?? 0}%</td>
                    <td className="py-1.5 pr-2 font-mono font-semibold">{(catStat?.gap ?? 0).toFixed(2)}</td>
                    <td className="py-1.5"><button type="button" onClick={() => setLines(lines.filter((_, i) => i !== idx))} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex gap-2">
          <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Add custom budget category..." className="flex-1 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={() => { if (!newCat.trim()) return; setLines([...lines, {category: newCat.trim(), requestedAmount: 0, availableFunding: 0}]); setNewCat(''); }} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Line</button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{summary.totalRequested.toFixed(2)}</div><div className="font-sans text-slate-500">Total Requested</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{summary.totalAvailable.toFixed(2)}</div><div className="font-sans text-slate-500">Matching / Available</div></div>
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{summary.fundingGap.toFixed(2)}</div><div className="font-sans text-slate-600">Net Grant Funding Gap</div></div>
      </div>

      {revisions.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="font-semibold mb-1">Saved Local Budget Revisions ({revisions.length})</div>
          {revisions.slice(0, 5).map((r) => (
            <div key={r.id} className="text-[11px] text-slate-600 dark:text-slate-300">{r.grantName} — saved {r.savedAt.slice(0, 16).replace('T', ' ')} ({r.lines.length} categories)</div>
          ))}
        </div>
      )}
    </div>
  );
};

const BudgetVarianceTool: React.FC = () => {
  const {showToast} = useApp();
  const {items: expenses} = useLocalKindStore<NpExpenseRow>('finance', 'b17_np_expense');
  const [budgets, setBudgets] = useState<Array<{category: string; budgetedAmount: number}>>([
    {category: 'Programmes', budgetedAmount: 15000},
    {category: 'Operations', budgetedAmount: 5000},
    {category: 'Events', budgetedAmount: 3500},
    {category: 'Administration', budgetedAmount: 2500},
  ]);

  const analysis = useMemo(() => {
    const actualByCat = new Map<string, number>();
    for (const e of expenses) {
      const k = (e.category || 'Other').trim();
      actualByCat.set(k, (actualByCat.get(k) || 0) + Number(e.amount || 0));
    }
    const merged = budgets.map((b) => ({
      category: b.category,
      budgetedAmount: b.budgetedAmount,
      actualExpenseAmount: actualByCat.get(b.category) || 0,
    }));
    for (const [cat, amt] of actualByCat.entries()) {
      if (!budgets.some((b) => b.category === cat)) {
        merged.push({category: cat, budgetedAmount: 0, actualExpenseAmount: amt});
      }
    }
    return calcNonprofitBudgetVariance(merged);
  }, [budgets, expenses]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Read-only variance analysis comparing editable category budgets against Nonprofit Expense Register (#1691) entries — never mutates original expense records." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex justify-between items-center">
          <div className="font-semibold">Category Budgets (Matched against {expenses.length} saved expense records)</div>
          <button
            type="button"
            onClick={() => {
              const csv = buildCsv(['Category', 'Budgeted', 'Actual', 'Variance', 'Variance %', 'Status'], analysis.rows.map((r) => [r.category, r.budgetedAmount, r.actualExpenseAmount, r.variance, `${r.variancePct}%`, r.status]));
              downloadText(csv, 'nonprofit-budget-variance.csv', 'text/csv;charset=utf-8');
              showToast('Variance CSV exported.', 'success');
            }}
            className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {budgets.map((b, idx) => (
            <label key={b.category} className="space-y-1">
              <span className="text-slate-500">{b.category} Budget</span>
              <input type="number" min="0" value={b.budgetedAmount} onChange={(e) => setBudgets(budgets.map((r, i) => (i === idx ? {...r, budgetedAmount: Number(e.target.value)} : r)))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
          ))}
        </div>
        <MiniBarSvgChart data={analysis.rows.map((r) => ({label: r.category, value: r.actualExpenseAmount, color: r.status === 'Over' ? '#e11d48' : '#2563eb'}))} />
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-2 pr-3">Category</th><th className="py-2 pr-3">Budget</th><th className="py-2 pr-3">Actual</th><th className="py-2 pr-3">Variance</th><th className="py-2 pr-3">Var %</th><th className="py-2">Status</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {analysis.rows.map((r) => (
                <tr key={r.category}>
                  <td className="py-2 pr-3 font-sans font-semibold">{r.category}</td>
                  <td className="py-2 pr-3">{r.budgetedAmount.toFixed(2)}</td>
                  <td className="py-2 pr-3">{r.actualExpenseAmount.toFixed(2)}</td>
                  <td className={`py-2 pr-3 ${r.variance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{r.variance > 0 ? `+${r.variance.toFixed(2)}` : r.variance.toFixed(2)}</td>
                  <td className="py-2 pr-3">{r.variancePct}%</td>
                  <td className="py-2 font-sans">{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const MembershipCertificateTool: React.FC = () => {
  const {showToast} = useApp();
  const {items: history, saveItem} = useLocalKindStore<{id: string; kind: string; memberName: string; memberId: string; orgName: string; issueDate: string; style: string}>('contacts', 'b17_np_cert');
  const [orgName, setOrgName] = useState('Aurora Civic & Arts Society');
  const [memberName, setMemberName] = useState('Jordan Lee');
  const [memberId, setMemberId] = useState('MEM-2026-041');
  const [tier, setTier] = useState('Patron Member');
  const [issueDate, setIssueDate] = useState(todayYmd());
  const [validUntil, setValidUntil] = useState('2027-12-31');
  const [signatory, setSignatory] = useState('E. Morales, General Secretary');
  const [style, setStyle] = useState<'Classic Navy' | 'Emerald Crest' | 'Minimalist Slate'>('Classic Navy');
  const [logoDataUrl, setLogoDataUrl] = useState<string>('');

  const accentHex = style === 'Classic Navy' ? '#1e3a8a' : style === 'Emerald Crest' ? '#065f46' : '#334155';

  const handleDownloadPdf = async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([842, 595]); // Landscape A4
    const fontBold = await doc.embedFont(StandardFonts.TimesRomanBold);
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);
    const col = style === 'Classic Navy' ? rgb(0.12, 0.23, 0.54) : style === 'Emerald Crest' ? rgb(0.02, 0.37, 0.27) : rgb(0.2, 0.25, 0.33);

    page.drawRectangle({x: 24, y: 24, width: 794, height: 547, borderColor: col, borderWidth: 4});
    page.drawRectangle({x: 34, y: 34, width: 774, height: 527, borderColor: col, borderWidth: 1});
    page.drawText(orgName.toUpperCase(), {x: 70, y: 500, size: 16, font: fontReg, color: col});
    page.drawText('CERTIFICATE OF MEMBERSHIP', {x: 70, y: 445, size: 32, font: fontBold, color: col});
    page.drawText('This certifies that', {x: 70, y: 390, size: 14, font: fontReg, color: rgb(0.3, 0.35, 0.4)});
    page.drawText(memberName, {x: 70, y: 340, size: 30, font: fontBold, color: rgb(0.07, 0.09, 0.14)});
    page.drawText(`Member ID: ${memberId}   |   Tier: ${tier}`, {x: 70, y: 290, size: 14, font: fontReg, color: rgb(0.2, 0.25, 0.3)});
    page.drawText(`Issued: ${issueDate}   |   Valid Through: ${validUntil}`, {x: 70, y: 255, size: 12, font: fontReg, color: rgb(0.35, 0.4, 0.45)});
    page.drawText(`Authorised Signatory: ${signatory}`, {x: 70, y: 110, size: 12, font: fontReg, color: rgb(0.15, 0.18, 0.24)});
    page.drawText('Template generated locally — formal seal or counter-signature subject to organisation bylaws.', {x: 70, y: 60, size: 9, font: fontReg, color: rgb(0.45, 0.5, 0.55)});

    const bytes = await doc.save();
    await saveItem({memberName, memberId, orgName, issueDate, style});
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `certificate-${memberId}.pdf`);
    showToast('Membership Certificate PDF downloaded.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1"><span className="text-slate-500">Organisation Name</span><input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-slate-500">Member Name</span><input value={memberName} onChange={(e) => setMemberName(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-slate-500">Member ID</span><input value={memberId} onChange={(e) => setMemberId(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-slate-500">Tier / Designation</span><input value={tier} onChange={(e) => setTier(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-slate-500">Issue Date</span><input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-slate-500">Valid Until</span><input value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-slate-500">Signatory Name/Title</span><input value={signatory} onChange={(e) => setSignatory(e.target.value)} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-slate-500">Template Style</span><select value={style} onChange={(e) => setStyle(e.target.value as typeof style)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Classic Navy">Classic Navy</option><option value="Emerald Crest">Emerald Crest</option><option value="Minimalist Slate">Minimalist Slate</option></select></label>
          <label className="space-y-1">
            <span className="text-slate-500">Optional Org Logo</span>
            <label className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 cursor-pointer bg-slate-50 dark:bg-slate-950">
              <Upload className="w-3.5 h-3.5" /> Upload Logo Image
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  setLogoDataUrl(await readFileAsDataUrlSafe(f));
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Logo upload failed.', 'error');
                }
              }} />
            </label>
          </label>
        </div>
        <button type="button" onClick={() => void handleDownloadPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Download className="w-3.5 h-3.5" /> Generate & Download PDF</button>
      </div>

      {/* Live Preview Card */}
      <div className="rounded-xl bg-white text-slate-900 p-6 shadow-sm" style={{border: `4px solid ${accentHex}`}}>
        <div className="border p-6 space-y-3" style={{borderColor: accentHex}}>
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold tracking-widest uppercase" style={{color: accentHex}}>{orgName}</div>
            {logoDataUrl && <img src={logoDataUrl} alt="Organisation logo" className="h-10 w-auto object-contain" />}
          </div>
          <div className="text-2xl font-serif font-bold" style={{color: accentHex}}>Certificate of Membership</div>
          <div className="text-slate-600">This is to certify that</div>
          <div className="text-2xl font-serif font-bold">{memberName}</div>
          <div className="text-slate-700">Member ID <span className="font-mono font-semibold">{memberId}</span> · {tier}</div>
          <div className="pt-4 flex justify-between text-[11px] text-slate-600 border-t border-slate-200">
            <span>Issued: {issueDate} · Valid Until: {validUntil}</span>
            <span>Signatory: {signatory}</span>
          </div>
        </div>
      </div>

      {history.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="font-semibold mb-1">Issued Certificate Log ({history.length})</div>
          {history.slice(0, 6).map((h) => (
            <div key={h.id} className="text-[11px] text-slate-600 dark:text-slate-300">{h.issueDate} — {h.memberName} ({h.memberId}) · {h.style}</div>
          ))}
        </div>
      )}
    </div>
  );
};

const ImpactMeasurementTool: React.FC = () => {
  const {items, saveItem, removeItem} = useLocalKindStore<NpImpactRow>('business', 'b17_np_impact');
  const [kindType, setKindType] = useState<'Output' | 'Outcome'>('Output');
  const [metricName, setMetricName] = useState('');
  const [target, setTarget] = useState(500);
  const [actual, setActual] = useState(420);
  const [measuredOrEstimate, setMeasuredOrEstimate] = useState<'Measured' | 'Estimate'>('Measured');
  const [periodLabel, setPeriodLabel] = useState('Q4 2026');

  const summary = useMemo(() => summariseImpactIndicators(items), [items]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Strictly separates Programme Outputs (activities delivered) from Social Outcomes (longer-term changes) and flags Measured data vs Estimates." />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!metricName.trim()) return;
          await saveItem({kindType, metricName: metricName.trim(), target, actual, measuredOrEstimate, periodLabel});
          setMetricName('');
        }}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2 items-end"
      >
        <label className="space-y-1"><span className="text-slate-500">Dimension</span><select value={kindType} onChange={(e) => setKindType(e.target.value as 'Output' | 'Outcome')} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Output">Output (Direct Delivery)</option><option value="Outcome">Outcome (Impact Change)</option></select></label>
        <label className="sm:col-span-2 space-y-1"><span className="text-slate-500">Indicator Name</span><input value={metricName} onChange={(e) => setMetricName(e.target.value)} placeholder="e.g., Meals distributed / Literacy gain %" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Target</span><input type="number" value={target} onChange={(e) => setTarget(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Actual</span><input type="number" value={actual} onChange={(e) => setActual(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Basis</span><select value={measuredOrEstimate} onChange={(e) => setMeasuredOrEstimate(e.target.value as 'Measured' | 'Estimate')} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Measured">Measured</option><option value="Estimate">Estimate</option></select></label>
        <input value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} placeholder="Period" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button type="submit" className="sm:col-span-2 h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold"><Plus className="w-3.5 h-3.5 inline" /> Add Indicator</button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Programme Outputs ({summary.outputs.length})</div>
          {summary.outputs.length > 0 && <MiniBarSvgChart data={summary.outputs.map((o) => ({label: o.metricName, value: o.attainmentPct}))} unit="%" />}
          {items.filter((i) => i.kindType === 'Output').map((i) => (
            <div key={i.id} className="flex justify-between items-center border-t border-slate-100 dark:border-slate-800 pt-1.5">
              <span>{i.metricName} ({i.actual}/{i.target}) · <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{i.measuredOrEstimate}</span></span>
              <button type="button" onClick={() => void removeItem(i.id)} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Social Outcomes ({summary.outcomes.length})</div>
          {summary.outcomes.length > 0 && <MiniBarSvgChart data={summary.outcomes.map((o) => ({label: o.metricName, value: o.attainmentPct, color: '#059669'}))} unit="%" />}
          {items.filter((i) => i.kindType === 'Outcome').map((i) => (
            <div key={i.id} className="flex justify-between items-center border-t border-slate-100 dark:border-slate-800 pt-1.5">
              <span>{i.metricName} ({i.actual}/{i.target}) · <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{i.measuredOrEstimate}</span></span>
              <button type="button" onClick={() => void removeItem(i.id)} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const NonprofitDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [counts, setCounts] = useState({members: 0, volunteers: 0, donations: 0, grants: 0, projects: 0});
  React.useEffect(() => {
    void (async () => {
      const [contacts, finance, biz] = await Promise.all([
        dbGetAll<{kind: string}>('contacts'),
        dbGetAll<{kind: string}>('finance'),
        dbGetAll<{kind: string}>('business'),
      ]);
      setCounts({
        members: contacts.filter((x) => x.kind === 'b17_np_member').length,
        volunteers: contacts.filter((x) => x.kind === 'b17_np_volunteer').length,
        donations: finance.filter((x) => x.kind === 'b17_np_donation').length,
        grants: biz.filter((x) => x.kind === 'b17_np_grant_app').length,
        projects: biz.filter((x) => x.kind === 'b17_np_project').length,
      });
    })();
  }, []);

  const links: Array<[string, string]> = [
    ['b17-1677-member-registration-manager', 'Member Register'],
    ['b17-1682-volunteer-shift-scheduler', 'Volunteer Shifts'],
    ['b17-1684-donation-register', 'Donations'],
    ['b17-1687-fundraising-target-tracker', 'Campaign Progress'],
    ['b17-1689-grant-budget-builder', 'Grant Budgets'],
    ['b17-1698-membership-certificate-generator', 'Certificates'],
    ['b17-1699-nonprofit-impact-measurement-tracker', 'Impact Tracker'],
  ];

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.members}</div><div className="font-sans text-slate-500">Members</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.volunteers}</div><div className="font-sans text-slate-500">Volunteers</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.donations}</div><div className="font-sans text-slate-500">Donations</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.grants}</div><div className="font-sans text-slate-500">Grants</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.projects}</div><div className="font-sans text-slate-500">Projects</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2">
        {links.map(([id, label]) => (
          <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium">
            {label}
          </button>
        ))}
      </div>
    </div>
  );
};

export function renderBatch17NonprofitPartB({tool, onBack, onSelectSuite, onOpenTool}: ToolComponentProps): React.ReactNode | null {
  const {showToast} = useApp();
  const {items: grantApps} = useLocalKindStore<NpGrantAppRow>('business', 'b17_np_grant_app');

  switch (tool.componentKey) {
    case 'b17-1688':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister<NpGrantAppRow>
            store="business"
            kind="b17_np_grant_app"
            title="Grant Application Register"
            filenamePrefix="grant-applications"
            headerActions={
              <button
                type="button"
                onClick={async () => {
                  const target = grantApps[0];
                  if (!target) {
                    showToast('Save a grant application first.', 'info');
                    return;
                  }
                  await createSharedReminderB14({
                    title: `Grant Deadline: ${target.grantTitle}`,
                    description: `Funder: ${target.funderName} · Requested: ${target.requestedAmount}`,
                    date: target.deadlineDate || todayYmd(),
                  });
                  showToast('Grant deadline pushed to shared Reminders.', 'success');
                }}
                className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
              >
                <Bell className="w-3.5 h-3.5" /> Add Shared Reminder
              </button>
            }
            fields={[
              {key: 'grantTitle', label: 'Grant Programme Title', required: true},
              {key: 'funderName', label: 'Funder / Agency', required: true},
              {key: 'requestedAmount', label: 'Requested Amount', type: 'number', required: true},
              {key: 'deadlineDate', label: 'Submission Deadline', type: 'date', required: true},
              {key: 'status', label: 'Stage', type: 'select', options: ['Drafting', 'Submitted', 'Shortlisted', 'Awarded', 'Declined']},
              {key: 'notes', label: 'Eligibility & Notes', type: 'textarea', hideInTable: true},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1689':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GrantBudgetBuilderTool />
        </ToolShell>
      );

    case 'b17-1690':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister
            store="business"
            kind="b17_np_grant_rep"
            title="Grant Reporting Tracker"
            filenamePrefix="grant-reporting"
            extraBadges={(it) =>
              String(it.dueDate || '') && String(it.dueDate) < todayYmd() && it.status !== 'Submitted' ? (
                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">Overdue</span>
              ) : (
                String(it.status || '')
              )
            }
            fields={[
              {key: 'grantTitle', label: 'Grant Title', required: true},
              {key: 'deliverableName', label: 'Report / Acquittal Name', required: true},
              {key: 'dueDate', label: 'Due Date', type: 'date', required: true},
              {key: 'status', label: 'Status', type: 'select', options: ['Draft', 'Internal Review', 'Submitted', 'Accepted']},
              {key: 'evidenceSummary', label: 'Narrative & Financial Evidence Notes', type: 'textarea', hideInTable: true},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1691':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister<NpExpenseRow>
            store="finance"
            kind="b17_np_expense"
            title="Nonprofit Expense Register"
            filenamePrefix="nonprofit-expenses"
            notice="Logs organisational expenditures linked to funds/campaigns. Records remain preserved for downstream Budget Variance Analysis (#1692)."
            noticeTone="blue"
            summaryMetrics={(items) => [
              {label: 'Expense Entries', value: items.length},
              {label: 'Total Recorded', value: items.reduce((s, e) => s + Number(e.amount || 0), 0).toFixed(2)},
              {label: 'Approved', value: items.filter((e) => e.approvalStatus === 'Approved').length},
            ]}
            fields={[
              {key: 'expenseTitle', label: 'Expense Description', required: true},
              {key: 'category', label: 'Category', type: 'select', options: ['Programmes', 'Operations', 'Events', 'Administration', 'Grants Outbound']},
              {key: 'linkedProject', label: 'Linked Project / Campaign'},
              {key: 'amount', label: 'Amount', type: 'number', required: true},
              {key: 'dateYmd', label: 'Expense Date', type: 'date', defaultValue: todayYmd()},
              {key: 'approvalStatus', label: 'Approval', type: 'select', options: ['Pending', 'Approved', 'Reimbursed']},
              {key: 'notes', label: 'Receipt Ref & Notes', type: 'textarea', hideInTable: true},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1692':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <BudgetVarianceTool />
        </ToolShell>
      );

    case 'b17-1693':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister
            store="business"
            kind="b17_np_project"
            title="Community Project Register"
            filenamePrefix="community-projects"
            fields={[
              {key: 'projectName', label: 'Project Name', required: true},
              {key: 'leadCoordinator', label: 'Project Lead'},
              {key: 'region', label: 'Community / Ward'},
              {key: 'startDate', label: 'Start Date', type: 'date', defaultValue: todayYmd()},
              {key: 'status', label: 'Status', type: 'select', options: ['Planned', 'Active', 'Completed', 'Paused']},
              {key: 'objectives', label: 'Project Objectives', type: 'textarea', hideInTable: true},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1694':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <B15PrivacyPinGate configKey="b17_np_beneficiary_pin" label="Beneficiary Register" notice="Privacy-first register: prefer anonymised Case / Reference IDs rather than full personal details unless strictly required.">
            <GenericCrudRegister
              store="contacts"
              kind="b17_np_beneficiary"
              title="Beneficiary Assistance Register"
              filenamePrefix="beneficiary-assistance"
              fields={[
                {key: 'caseRefId', label: 'Case / Reference ID', required: true, placeholder: 'CASE-2026-101'},
                {key: 'programme', label: 'Assistance Programme', required: true},
                {key: 'assistanceType', label: 'Support Type', type: 'select', options: ['Food Aid', 'Medical Kit', 'Education Stipend', 'Shelter Support', 'Counselling']},
                {key: 'dateYmd', label: 'Delivery Date', type: 'date', defaultValue: todayYmd()},
                {key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Delivered', 'Follow-up Due']},
                {key: 'notes', label: 'Minimised Case Notes', type: 'textarea', hideInTable: true},
              ]}
            />
          </B15PrivacyPinGate>
        </ToolShell>
      );

    case 'b17-1695':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister
            store="business"
            kind="b17_np_event"
            title="Community Event Participation Register"
            filenamePrefix="community-event-participation"
            fields={[
              {key: 'eventTitle', label: 'Community Event Title', required: true},
              {key: 'participantName', label: 'Participant / Group', required: true},
              {key: 'role', label: 'Role', type: 'select', options: ['Attendee', 'Volunteer', 'Speaker', 'Partner']},
              {key: 'eventDate', label: 'Event Date', type: 'date', defaultValue: todayYmd()},
              {key: 'checkIn', label: 'Check-In Status', type: 'select', options: ['Registered', 'Checked In', 'Completed', 'No-Show']},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1696':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister
            store="notes"
            kind="b17_np_meeting"
            title="Organisation Meeting & Resolution Register"
            filenamePrefix="board-meetings-resolutions"
            notice="Records AGM, board, and committee meeting agendas, quorum, formal resolutions, and PDF minutes packs locally."
            noticeTone="blue"
            fields={[
              {key: 'meetingTitle', label: 'Meeting Title', required: true, placeholder: 'Q4 Board Meeting / AGM'},
              {key: 'meetingDate', label: 'Meeting Date', type: 'date', defaultValue: todayYmd()},
              {key: 'quorumStatus', label: 'Quorum', type: 'select', options: ['Quorum Met', 'No Quorum']},
              {key: 'resolutions', label: 'Formal Resolutions Passed', type: 'textarea', required: true},
              {key: 'actionItems', label: 'Assigned Action Items', type: 'textarea', hideInTable: true},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1697':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <GenericCrudRegister
            store="contacts"
            kind="b17_np_board"
            title="Board Member & Committee Register"
            filenamePrefix="board-committee-register"
            fields={[
              {key: 'memberName', label: 'Board / Committee Member', required: true},
              {key: 'roleTitle', label: 'Governance Role', required: true, placeholder: 'Chair / Treasurer / Trustee'},
              {key: 'committee', label: 'Committee', type: 'select', options: ['Executive Board', 'Finance & Audit', 'Fundraising', 'Governance', 'Programme Advisory']},
              {key: 'termStart', label: 'Term Start', type: 'date'},
              {key: 'termEnd', label: 'Term End', type: 'date'},
              {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Ex-Officio', 'Vacant Seat', 'Retired']},
            ]}
          />
        </ToolShell>
      );

    case 'b17-1698':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <MembershipCertificateTool />
        </ToolShell>
      );

    case 'b17-1699':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <ImpactMeasurementTool />
        </ToolShell>
      );

    case 'b17-1700':
      return (
        <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
          <NonprofitDashboardTool onOpenTool={onOpenTool} />
        </ToolShell>
      );

    default:
      return null;
  }
}
