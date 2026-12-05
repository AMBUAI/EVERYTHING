import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, BellPlus, Download, FileText, ShieldCheck} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, createSharedReminderB14, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {generateStructuredPdf} from './batch09BizEngines';
import {
  analyzeAttendanceRecords,
  calculateLeaveLedgerSummary,
  calculatePayrollWorksheet,
  calculateSalaryStructure,
  type AttendanceRecordInput,
  type PayrollLine,
  type SalaryComponent,
} from './batch14HrEngines';
import {HrPrivacyPinGate, type HrApplicantRec, type HrEmployeeRec, type HrTrainingRec, type HrVacancyRec} from './batch14HrPartA';

export interface HrGrievanceRec {
  id: string;
  kind: 'b14_hr_grievance';
  caseRef: string;
  dateYmd: string;
  handler: string;
  category: string;
  summary: string;
  status: 'Logged' | 'Under Review' | 'Action Planned' | 'Closed';
}

export interface HrIncidentRec {
  id: string;
  kind: 'b14_hr_incident';
  incidentRef: string;
  dateYmd: string;
  location: string;
  severity: 'Near Miss' | 'First Aid' | 'Recordable' | 'Property Damage';
  description: string;
  followUpAction: string;
}

export interface HrDocExpiryRec {
  id: string;
  kind: 'b14_hr_docexp';
  employee: string;
  docType: string;
  docRef: string;
  expiryDate: string;
  status: 'Valid' | 'Renewal Started' | 'Renewed';
}

export interface HrAssetAssignRec {
  id: string;
  kind: 'b14_hr_asset';
  assetTag: string;
  assetName: string;
  employee: string;
  issuedDate: string;
  returnedDate: string;
  condition: string;
}

// ============================================================================
// #1364 Employee Payroll Worksheet
// ============================================================================
const PayrollWorksheetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [employee, setEmployee] = useState('Jordan Lee');
  const [period, setPeriod] = useState('2026-11');
  const [currency, setCurrency] = useState('$');
  const [baseSalary, setBaseSalary] = useState('4200');
  const [overtimePay, setOvertimePay] = useState('240');
  const [allowances, setAllowances] = useState<PayrollLine[]>([
    {id: 'a1', label: 'Transport Allowance', amount: 150},
    {id: 'a2', label: 'Meal Stipend', amount: 100},
  ]);
  const [deductions, setDeductions] = useState<PayrollLine[]>([
    {id: 'd1', label: 'Withholding (user-entered)', amount: 720},
    {id: 'd2', label: 'Health Plan Share', amount: 180},
  ]);

  const res = useMemo(
    () => calculatePayrollWorksheet({baseSalary: Number(baseSalary), overtimePay: Number(overtimePay), allowances, deductions}),
    [baseSalary, overtimePay, allowances, deductions]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          <strong>Non-Statutory Worksheet Disclaimer:</strong> Calculates pay strictly from user-entered earnings and deductions. Does <strong>not</strong> compute statutory income tax, social security, pension, or jurisdiction-specific payroll compliance withholdings.
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <label>Employee<input value={employee} onChange={(e) => setEmployee(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Pay Period<input value={period} onChange={(e) => setPeriod(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Currency<input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Base Salary<input type="number" min={0} value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Overtime Pay<input type="number" min={0} value={overtimePay} onChange={(e) => setOvertimePay(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="font-semibold">Allowances &amp; Bonuses</div>
              {allowances.map((a) => (
                <div key={a.id} className="flex gap-2">
                  <input value={a.label} onChange={(e) => setAllowances((p) => p.map((x) => (x.id === a.id ? {...x, label: e.target.value} : x)))} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" min={0} value={a.amount} onChange={(e) => setAllowances((p) => p.map((x) => (x.id === a.id ? {...x, amount: Number(e.target.value)} : x)))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
              ))}
              <button type="button" onClick={() => setAllowances((p) => [...p, {id: makeB14Id('alw'), label: 'Allowance', amount: 0}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Allowance</button>
            </div>
            <div className="space-y-2">
              <div className="font-semibold">Deductions</div>
              {deductions.map((d) => (
                <div key={d.id} className="flex gap-2">
                  <input value={d.label} onChange={(e) => setDeductions((p) => p.map((x) => (x.id === d.id ? {...x, label: e.target.value} : x)))} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" min={0} value={d.amount} onChange={(e) => setDeductions((p) => p.map((x) => (x.id === d.id ? {...x, amount: Number(e.target.value)} : x)))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
              ))}
              <button type="button" onClick={() => setDeductions((p) => [...p, {id: makeB14Id('ded'), label: 'Deduction', amount: 0}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Deduction</button>
            </div>
          </div>

          {res.ok && (
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap justify-between items-center gap-3">
              <span>Gross Pay: <strong>{currency}{res.grossPay.toFixed(2)}</strong> · Deductions: <strong>-{currency}{res.totalDeductions.toFixed(2)}</strong></span>
              <span className="text-base font-bold text-blue-600 dark:text-blue-400">Net Worksheet Pay: {currency}{res.netPay.toFixed(2)}</span>
              <button type="button" onClick={() => downloadText(buildCsv(['Employee', 'Period', 'Base', 'Overtime', 'Allowances', 'Gross', 'Deductions', 'Net'], [[employee, period, baseSalary, overtimePay, res.totalAllowances, res.grossPay, res.totalDeductions, res.netPay]]), `payroll-${period}.csv`, 'text/csv')} className="font-sans px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1365 Salary Structure Builder
// ============================================================================
const SalaryStructureTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [roleTitle, setRoleTitle] = useState('Senior Operations Specialist');
  const [basePay, setBasePay] = useState('4000');
  const [components, setComponents] = useState<SalaryComponent[]>([
    {id: '1', name: 'Housing / Location Allowance', category: 'Earning', mode: 'pct_of_base', value: 25},
    {id: '2', name: 'Skill Premium', category: 'Earning', mode: 'fixed', value: 400},
    {id: '3', name: 'Employer Health & Retirement Contrib.', category: 'Benefit', mode: 'pct_of_base', value: 12},
    {id: '4', name: 'Employee Plan Contribution', category: 'Deduction', mode: 'pct_of_base', value: 6},
  ]);

  const res = useMemo(() => calculateSalaryStructure(Number(basePay), components), [basePay, components]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label>Package Title<input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Monthly / Annual Base Pay ($)<input type="number" min={1} value={basePay} onChange={(e) => setBasePay(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="space-y-2">
            {components.map((c) => (
              <div key={c.id} className="grid grid-cols-12 gap-2 items-center">
                <input value={c.name} onChange={(e) => setComponents((p) => p.map((x) => (x.id === c.id ? {...x, name: e.target.value} : x)))} className="col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <select value={c.category} onChange={(e) => setComponents((p) => p.map((x) => (x.id === c.id ? {...x, category: e.target.value as SalaryComponent['category']} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="Earning">Earning</option>
                  <option value="Benefit">Employer Benefit</option>
                  <option value="Deduction">Deduction</option>
                </select>
                <select value={c.mode} onChange={(e) => setComponents((p) => p.map((x) => (x.id === c.id ? {...x, mode: e.target.value as SalaryComponent['mode']} : x)))} className="col-span-2 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="pct_of_base">% Base</option>
                  <option value="fixed">Fixed $</option>
                </select>
                <input type="number" min={0} value={c.value} onChange={(e) => setComponents((p) => p.map((x) => (x.id === c.id ? {...x, value: Number(e.target.value)} : x)))} className="col-span-1 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setComponents((p) => p.filter((x) => x.id !== c.id))} className="col-span-1 text-rose-600 font-bold">×</button>
              </div>
            ))}
            <button type="button" onClick={() => setComponents((p) => [...p, {id: makeB14Id('sal'), name: 'Component', category: 'Earning', mode: 'fixed', value: 100}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Component</button>
          </div>
          {res.ok && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono pt-2">
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Gross Cash: <strong>${res.grossCash.toLocaleString()}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Employer Benefits: <strong>${res.employerBenefits.toLocaleString()}</strong></div>
              <div className="p-2.5 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Total CTC: <strong>${res.totalCtc.toLocaleString()}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Est. Cash After Ded.: <strong>${res.estimatedNetCash.toLocaleString()}</strong></div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1366 Leave Balance Calculator
// ============================================================================
const LeaveBalanceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [carryover, setCarryover] = useState('6');
  const [maxCarryCap, setMaxCarryCap] = useState('5');
  const [accrualRate, setAccrualRate] = useState('1.5');
  const [periods, setPeriods] = useState('10');
  const [ledger, setLedger] = useState<Array<{id: string; dateYmd: string; type: 'Usage' | 'Adjustment'; days: number; note: string}>>([
    {id: '1', dateYmd: '2026-06-15', type: 'Usage', days: 4, note: 'Annual summer leave'},
    {id: '2', dateYmd: '2026-09-02', type: 'Usage', days: 2.5, note: 'Personal days'},
  ]);

  const usedDays = ledger.filter((l) => l.type === 'Usage').reduce((s, l) => s + l.days, 0);
  const adjDays = ledger.filter((l) => l.type === 'Adjustment').reduce((s, l) => s + l.days, 0);
  const res = useMemo(
    () => calculateLeaveLedgerSummary({carryoverFromPriorYear: Number(carryover), maxCarryoverCap: Number(maxCarryCap), accrualRatePerPeriod: Number(accrualRate), periodsCompleted: Number(periods), adjustmentsDays: adjDays, usedDays}),
    [carryover, maxCarryCap, accrualRate, periods, adjDays, usedDays]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex justify-end">
          <button type="button" onClick={() => onOpenTool?.('b9-820-employee-leave-register')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Employee Leave Register (#820)</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Prior Year Carryover (d)<input type="number" min={0} step="0.5" value={carryover} onChange={(e) => setCarryover(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Carryover Cap (d)<input type="number" min={0} step="0.5" value={maxCarryCap} onChange={(e) => setMaxCarryCap(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Accrual / Period (d)<input type="number" min={0} step="0.1" value={accrualRate} onChange={(e) => setAccrualRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Completed Periods<input type="number" min={0} step="1" value={periods} onChange={(e) => setPeriods(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {res.ok && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Capped Carryover: <strong>{res.effectiveCarryover} d</strong></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Accrued YTD: <strong>{res.accruedYtd} d</strong></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Used Total: <strong>{res.usedDays} d</strong></div>
            <div className="p-2.5 rounded bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">Remaining Balance: <strong className="text-base">{res.remainingBalance} d</strong></div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center font-semibold">
            <span>Usage &amp; Adjustment Ledger</span>
            <button type="button" onClick={() => setLedger((p) => [...p, {id: makeB14Id('lv'), dateYmd: todayYmd(), type: 'Usage', days: 1, note: 'Leave day'}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Entry</button>
          </div>
          {ledger.map((l) => (
            <div key={l.id} className="grid grid-cols-12 gap-2 items-center">
              <input type="date" value={l.dateYmd} onChange={(e) => setLedger((p) => p.map((x) => (x.id === l.id ? {...x, dateYmd: e.target.value} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <select value={l.type} onChange={(e) => setLedger((p) => p.map((x) => (x.id === l.id ? {...x, type: e.target.value as 'Usage' | 'Adjustment'} : x)))} className="col-span-2 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="Usage">Usage (-)</option>
                <option value="Adjustment">Grant (+)</option>
              </select>
              <input type="number" step="0.5" value={l.days} onChange={(e) => setLedger((p) => p.map((x) => (x.id === l.id ? {...x, days: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input value={l.note} onChange={(e) => setLedger((p) => p.map((x) => (x.id === l.id ? {...x, note: e.target.value} : x)))} className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" onClick={() => setLedger((p) => p.filter((x) => x.id !== l.id))} className="col-span-1 text-rose-600 font-bold">×</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1367 Employee Performance Review Builder
// ============================================================================
const PerformanceReviewTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [employee, setEmployee] = useState('Priya Nair');
  const [reviewer, setReviewer] = useState('Operations Manager');
  const [reviewDate, setReviewDate] = useState(todayYmd());
  const [rating, setRating] = useState('4 - Exceeds Expectations');
  const [achievements, setAchievements] = useState('- Reduced receiving variance by 18% in Q3\n- Mentored 2 new warehouse associates');
  const [feedback, setFeedback] = useState('- Continue documenting SOP edge cases for seasonal peaks.');

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `PERFORMANCE REVIEW — ${employee}`,
      `Reviewer: ${reviewer} | Date: ${reviewDate} | Overall Rating: ${rating}`,
      [
        {heading: 'Key Goals & Achievements', lines: achievements.split('\n').filter(Boolean)},
        {heading: 'Constructive Feedback & Development Plan', lines: feedback.split('\n').filter(Boolean)},
      ],
      'Performance Appraisal generated offline in EVERYTHING'
    );
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `review-${employee.toLowerCase().replace(/\s+/g, '-')}.pdf`);
    showToast('Performance review PDF exported.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label>Employee<input value={employee} onChange={(e) => setEmployee(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Reviewer<input value={reviewer} onChange={(e) => setReviewer(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Review Date<input type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Rating
              <select value={rating} onChange={(e) => setRating(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['5 - Outstanding', '4 - Exceeds Expectations', '3 - Meets Expectations', '2 - Needs Improvement', '1 - Unsatisfactory'].map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
          </div>
          <label className="block">Goals &amp; Achievements<textarea rows={4} value={achievements} onChange={(e) => setAchievements(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="block">Development Feedback<textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="flex gap-2">
            <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Export PDF</button>
            <button type="button" onClick={() => downloadText(`# Performance Review: ${employee}\nReviewer: ${reviewer} (${reviewDate})\nRating: ${rating}\n\n## Achievements\n${achievements}\n\n## Feedback\n${feedback}\n`, `review-${employee.toLowerCase().replace(/\s+/g, '-')}.md`, 'text/markdown')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export Markdown</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1368 Employee Goal and KPI Tracker
// ============================================================================
const EmployeeKpiTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [kpis, setKpis] = useState([
    {id: '1', employee: 'Priya Nair', goal: 'On-Time Shipment Dispatch %', target: 98, actual: 96.5, unit: '%'},
    {id: '2', employee: 'Alex Rivera', goal: 'QC First Pass Yield %', target: 95, actual: 96.2, unit: '%'},
  ]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <button type="button" onClick={() => setKpis((p) => [...p, {id: makeB14Id('kpi'), employee: 'Employee', goal: 'Quarterly KPI', target: 100, actual: 75, unit: '%'}])} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">+ Add KPI Goal</button>
          {kpis.map((k) => {
            const pct = k.target > 0 ? Math.min(120, (k.actual / k.target) * 100) : 0;
            return (
              <div key={k.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="grid grid-cols-12 gap-2 items-center">
                  <input value={k.employee} onChange={(e) => setKpis((p) => p.map((x) => (x.id === k.id ? {...x, employee: e.target.value} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
                  <input value={k.goal} onChange={(e) => setKpis((p) => p.map((x) => (x.id === k.id ? {...x, goal: e.target.value} : x)))} className="col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" step="0.1" value={k.target} onChange={(e) => setKpis((p) => p.map((x) => (x.id === k.id ? {...x, target: Number(e.target.value)} : x)))} title="Target" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <input type="number" step="0.1" value={k.actual} onChange={(e) => setKpis((p) => p.map((x) => (x.id === k.id ? {...x, actual: Number(e.target.value)} : x)))} title="Actual" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <span className="col-span-1 text-right font-mono font-bold">{pct.toFixed(0)}%</span>
                </div>
                <div className="h-2 rounded bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className={`h-full ${pct >= 100 ? 'bg-emerald-600' : 'bg-blue-600'}`} style={{width: `${Math.min(100, pct)}%`}} /></div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1369 Employee Recognition Register
// ============================================================================
const RecognitionRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<Array<{id: string; kind: 'b14_hr_recog'; employee: string; award: string; dateYmd: string; note: string}>>([]);
  const [employee, setEmployee] = useState('');
  const [award, setAward] = useState('Safety Champion');
  const [note, setNote] = useState('');

  useEffect(() => {
    dbGetAll<{id: string; kind: string; employee: string; award: string; dateYmd: string; note: string}>('business').then((all) =>
      setRows(all.filter((x): x is {id: string; kind: 'b14_hr_recog'; employee: string; award: string; dateYmd: string; note: string} => x.kind === 'b14_hr_recog').reverse())
    );
  }, []);

  const addRec = async () => {
    if (!employee.trim() || !award.trim()) return;
    const rec = {id: makeB14Id('recog'), kind: 'b14_hr_recog' as const, employee: employee.trim(), award: award.trim(), dateYmd: todayYmd(), note: note.trim()};
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setEmployee('');
    setNote('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
          <label>Employee *<input value={employee} onChange={(e) => setEmployee(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Award / Milestone<input value={award} onChange={(e) => setAward(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Notes<input value={note} onChange={(e) => setNote(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={addRec} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Record Award</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? <div className="p-6 text-center text-slate-500">No recognition notes saved yet.</div> : rows.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center">
              <span><strong>{r.employee}</strong> — {r.award} <span className="text-slate-500">({r.dateYmd}) {r.note}</span></span>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1370 Workplace Grievance Register
// ============================================================================
const GrievanceRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<HrGrievanceRec[]>([]);
  const [caseRef, setCaseRef] = useState('GRV-2026-001');
  const [handler, setHandler] = useState('HR Officer');
  const [category, setCategory] = useState('Scheduling / Shift Fairness');
  const [summary, setSummary] = useState('');

  useEffect(() => {
    dbGetAll<HrGrievanceRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_hr_grievance').reverse()));
  }, []);

  const addCase = async () => {
    if (!summary.trim()) {
      showToast('Enter concern summary.', 'error');
      return;
    }
    const rec: HrGrievanceRec = {id: makeB14Id('grv'), kind: 'b14_hr_grievance', caseRef: caseRef.trim(), dateYmd: todayYmd(), handler: handler.trim(), category, summary: summary.trim(), status: 'Logged'};
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setCaseRef((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
    setSummary('');
    showToast('Grievance entry saved locally.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <HrPrivacyPinGate label="Confidential Workplace Grievance Log">
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
            <strong>Internal Local Register Only:</strong> Not a legal case-management system or statutory whistleblower portal. Consult qualified HR/legal counsel for formal investigations.
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label>Case Ref<input value={caseRef} onChange={(e) => setCaseRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Assigned Handler<input value={handler} onChange={(e) => setHandler(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              <label>Category<input value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            </div>
            <div className="flex gap-2">
              <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Factual summary and requested follow-up..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" onClick={addCase} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Log Case</button>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
            {rows.length === 0 ? <div className="p-6 text-center text-slate-500">No grievance records stored.</div> : rows.map((r) => (
              <div key={r.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{r.caseRef}</span> · {r.category} ({r.dateYmd})</div>
                  <div className="text-slate-500">Handler: {r.handler} · {r.summary}</div>
                </div>
                <div className="flex items-center gap-2">
                  <select value={r.status} onChange={async (e) => { const up = {...r, status: e.target.value as HrGrievanceRec['status']}; await dbPut('business', up); setRows((p) => p.map((x) => (x.id === r.id ? up : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {['Logged', 'Under Review', 'Action Planned', 'Closed'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                  <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </HrPrivacyPinGate>
    </ToolShell>
  );
};

// ============================================================================
// #1371 Workplace Incident Register
// ============================================================================
const IncidentRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<HrIncidentRec[]>([]);
  const [incidentRef, setIncidentRef] = useState('INC-2026-001');
  const [location, setLocation] = useState('Loading Bay B');
  const [severity, setSeverity] = useState<HrIncidentRec['severity']>('Near Miss');
  const [description, setDescription] = useState('');
  const [followUpAction, setFollowUpAction] = useState('');

  useEffect(() => {
    dbGetAll<HrIncidentRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_hr_incident').reverse()));
  }, []);

  const addInc = async () => {
    if (!description.trim()) return;
    const rec: HrIncidentRec = {id: makeB14Id('inc'), kind: 'b14_hr_incident', incidentRef: incidentRef.trim(), dateYmd: todayYmd(), location: location.trim(), severity, description: description.trim(), followUpAction: followUpAction.trim()};
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setDescription('');
    setFollowUpAction('');
    showToast('Incident logged.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200">
          <strong>Local Operational Safety Log:</strong> Does not replace statutory health &amp; safety reporting obligations (such as OSHA/HSE filings).
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label>Incident Ref<input value={incidentRef} onChange={(e) => setIncidentRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Location<input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Severity
              <select value={severity} onChange={(e) => setSeverity(e.target.value as HrIncidentRec['severity'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Near Miss', 'First Aid', 'Recordable', 'Property Damage'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What happened..." className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-2">
            <input value={followUpAction} onChange={(e) => setFollowUpAction(e.target.value)} placeholder="Corrective action / owner..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addInc} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Log Incident</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? <div className="p-6 text-center text-slate-500">No workplace incidents recorded yet.</div> : rows.map((r) => (
            <div key={r.id} className="p-3.5 flex justify-between gap-2">
              <div>
                <div className="font-semibold"><span className="font-mono">{r.incidentRef}</span> · {r.severity} at {r.location} ({r.dateYmd})</div>
                <div className="text-slate-500">{r.description} · Action: {r.followUpAction || 'None'}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600 shrink-0">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1372 Employee Document Expiry Tracker
// ============================================================================
const DocumentExpiryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<HrDocExpiryRec[]>([]);
  const [employee, setEmployee] = useState('');
  const [docType, setDocType] = useState('Work Permit / Visa');
  const [docRef, setDocRef] = useState('');
  const [expiryDate, setExpiryDate] = useState(todayYmd());

  useEffect(() => {
    dbGetAll<HrDocExpiryRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_hr_docexp')));
  }, []);

  const addDoc = async () => {
    if (!employee.trim() || !docType.trim()) return;
    const rec: HrDocExpiryRec = {id: makeB14Id('dexp'), kind: 'b14_hr_docexp', employee: employee.trim(), docType: docType.trim(), docRef: docRef.trim(), expiryDate, status: 'Valid'};
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setEmployee('');
    setDocRef('');
    showToast('Document expiry saved.', 'success');
  };

  const today = todayYmd();
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
          <label>Employee *<input value={employee} onChange={(e) => setEmployee(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Document Type<input value={docType} onChange={(e) => setDocType(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Reference #<input value={docRef} onChange={(e) => setDocRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Expiry Date<input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={addDoc} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Track Document</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? <div className="p-6 text-center text-slate-500">No employee documents tracked yet.</div> : rows.map((r) => (
            <div key={r.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold">{r.employee} — {r.docType} {r.expiryDate <= today && <span className="ml-2 px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-mono">EXPIRING / DUE</span>}</div>
                <div className="text-slate-500 font-mono">Ref: {r.docRef || 'N/A'} · Expires: {r.expiryDate}</div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={async () => { await createSharedReminderB14({title: `HR Document Renewal: ${r.employee}`, description: `${r.docType} (${r.docRef})`, date: r.expiryDate}); showToast('Added to Reminder Center (#314).', 'success'); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><BellPlus className="w-3.5 h-3.5" /> Remind</button>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1373 Employee Asset Assignment Register
// ============================================================================
const AssetAssignmentTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<HrAssetAssignRec[]>([]);
  const [assetTag, setAssetTag] = useState('IT-LAP-014');
  const [assetName, setAssetName] = useState('ThinkPad Laptop 14"');
  const [employee, setEmployee] = useState('');
  const [issuedDate, setIssuedDate] = useState(todayYmd());
  const [condition, setCondition] = useState('Good');

  useEffect(() => {
    dbGetAll<HrAssetAssignRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_hr_asset').reverse()));
  }, []);

  const addAssign = async () => {
    if (!assetTag.trim() || !employee.trim()) return;
    const rec: HrAssetAssignRec = {id: makeB14Id('ast'), kind: 'b14_hr_asset', assetTag: assetTag.trim(), assetName: assetName.trim(), employee: employee.trim(), issuedDate, returnedDate: '', condition};
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setEmployee('');
    showToast('Asset assignment saved.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onOpenTool?.('b9-814-inventory-stock-register')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Inventory Stock Register (#814)</button>
          <button type="button" onClick={() => onOpenTool?.('b9-812-product-catalogue-manager')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Product / Equipment Catalogue (#812)</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
          <label>Asset Tag<input value={assetTag} onChange={(e) => setAssetTag(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Item / Model<input value={assetName} onChange={(e) => setAssetName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Assigned Employee *<input value={employee} onChange={(e) => setEmployee(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Condition<input value={condition} onChange={(e) => setCondition(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={addAssign} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Assign Asset</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? <div className="p-6 text-center text-slate-500">No assigned company assets logged yet.</div> : rows.map((r) => (
            <div key={r.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{r.assetTag}</span> · {r.assetName} → {r.employee}</div>
                <div className="text-slate-500 font-mono">Issued: {r.issuedDate} · Condition: {r.condition} {r.returnedDate ? `· Returned: ${r.returnedDate}` : '· (Issued)'}</div>
              </div>
              <div className="flex gap-2">
                {!r.returnedDate && <button type="button" onClick={async () => { const up = {...r, returnedDate: todayYmd()}; await dbPut('business', up); setRows((p) => p.map((x) => (x.id === r.id ? up : x))); }} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold">Mark Returned</button>}
                <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1374 Workforce Attendance Analytics
// ============================================================================
const AttendanceAnalyticsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [lateThreshold, setLateThreshold] = useState('5');
  const [csvText, setCsvText] = useState('Alex,2026-11-02,Present,0\nAlex,2026-11-03,Late,14\nPriya,2026-11-02,Present,0\nPriya,2026-11-03,Present,2\nSam,2026-11-02,Absent,0\nSam,2026-11-03,Leave,0');

  const records = useMemo<AttendanceRecordInput[]>(() => {
    return csvText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [emp, dateYmd, statusRaw, lateRaw] = l.split(',').map((s) => s.trim());
        const status = (['Present', 'Late', 'Absent', 'Leave'].includes(statusRaw) ? statusRaw : 'Present') as AttendanceRecordInput['status'];
        return {employee: emp || 'Staff', dateYmd: dateYmd || todayYmd(), status, lateMinutes: Number(lateRaw) || 0};
      });
  }, [csvText]);

  const stats = useMemo(() => analyzeAttendanceRecords(records, Number(lateThreshold) || 0), [records, lateThreshold]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex justify-between items-center">
          <button type="button" onClick={() => onOpenTool?.('b9-819-employee-attendance-register')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Daily Attendance Register (#819)</button>
          <label className="flex items-center gap-2">Late Threshold (min):<input type="number" min={0} value={lateThreshold} onChange={(e) => setLateThreshold(e.target.value)} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" /></label>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <label className="block">Attendance CSV Lines (Format: employee,YYYY-MM-DD,Present|Late|Absent|Leave,late_minutes)
            <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-emerald-50 dark:bg-emerald-950/30">Presence Rate (excl. approved leave): <strong className="text-base">{stats.presenceRatePct}%</strong></div>
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30">Absence Rate: <strong className="text-base">{stats.absenceRatePct}%</strong></div>
            <div className="p-3 rounded bg-amber-50 dark:bg-amber-950/30">Lateness Rate (&gt;{lateThreshold}m): <strong className="text-base">{stats.latenessRatePct}%</strong></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950">Avg Late Delay: <strong>{stats.avgLateMinutes} min</strong></div>
          </div>
          <p className="text-slate-500">Rules: Presence Rate = (On-time + Late) ÷ (Total logs − Leave logs); Lateness flags entries marked &quot;Late&quot; or exceeding {lateThreshold} minutes late.</p>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1375 Human Resources Dashboard
// ============================================================================
const HrDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [counts, setCounts] = useState({employees: 0, vacancies: 0, applicants: 0, trainings: 0, grievances: 0, expiringDocs: 0, assetsOut: 0});
  const [rawBackup, setRawBackup] = useState<unknown[]>([]);

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      const hr = all.filter((x) => typeof x.kind === 'string' && x.kind.startsWith('b14_hr_'));
      setRawBackup(hr);
      const today = todayYmd();
      const docs = hr.filter((x): x is HrDocExpiryRec & Record<string, unknown> => x.kind === 'b14_hr_docexp');
      const assets = hr.filter((x): x is HrAssetAssignRec & Record<string, unknown> => x.kind === 'b14_hr_asset');
      setCounts({
        employees: hr.filter((x): x is HrEmployeeRec & Record<string, unknown> => x.kind === 'b14_hr_emp').length,
        vacancies: hr.filter((x): x is HrVacancyRec & Record<string, unknown> => x.kind === 'b14_hr_vacancy' && x.status === 'Open').length,
        applicants: hr.filter((x): x is HrApplicantRec & Record<string, unknown> => x.kind === 'b14_hr_applicant').length,
        trainings: hr.filter((x): x is HrTrainingRec & Record<string, unknown> => x.kind === 'b14_hr_training').length,
        grievances: hr.filter((x): x is HrGrievanceRec & Record<string, unknown> => x.kind === 'b14_hr_grievance' && x.status !== 'Closed').length,
        expiringDocs: docs.filter((d) => d.expiryDate <= today).length,
        assetsOut: assets.filter((a) => !a.returnedDate).length,
      });
    });
  }, []);

  const shortcuts: Array<[string, string]> = [
    ['b14-1351-employee-profile-manager', 'Employee Profiles (#1351)'],
    ['b14-1353-job-vacancy-manager', 'Job Vacancies (#1353)'],
    ['b14-1354-applicant-tracking-register', 'Applicants (#1354)'],
    ['b14-1355-candidate-interview-scheduler', 'Interviews (#1355)'],
    ['b14-1361-employee-skills-matrix', 'Skills Matrix (#1361)'],
    ['b14-1362-workforce-shift-rotation-planner', 'Shift Rotation (#1362)'],
    ['b14-1363-overtime-calculator', 'Overtime Calc (#1363)'],
    ['b14-1364-employee-payroll-worksheet', 'Payroll Worksheet (#1364)'],
    ['b14-1366-leave-balance-calculator', 'Leave Accrual (#1366)'],
    ['b14-1370-workplace-grievance-register', 'Grievance Log (#1370)'],
    ['b14-1372-employee-document-expiry-tracker', 'Document Expiry (#1372)'],
    ['b14-1374-workforce-attendance-analytics', 'Attendance Stats (#1374)'],
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <HrPrivacyPinGate label="Human Resources Dashboard">
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Employees (Local)</div><strong className="text-lg">{counts.employees}</strong></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Open Vacancies / Applicants</div><strong className="text-lg">{counts.vacancies} / {counts.applicants}</strong></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Open Grievances / Doc Alerts</div><strong className="text-lg">{counts.grievances} / {counts.expiringDocs}</strong></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="font-sans text-slate-500">Trainings / Assets Out</div><strong className="text-lg">{counts.trainings} / {counts.assetsOut}</strong></div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h3 className="font-bold text-sm">HR &amp; Workforce Shortcuts</h3>
              <button type="button" onClick={() => downloadText(JSON.stringify({exportedAt: new Date().toISOString(), recordCount: rawBackup.length, records: rawBackup}, null, 2), `hr-local-backup-${todayYmd()}.json`, 'application/json')} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Download className="w-3.5 h-3.5" /> Backup HR JSON ({rawBackup.length})</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {shortcuts.map(([id, lbl]) => (
                <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-left font-medium hover:bg-slate-50 dark:hover:bg-slate-800">{lbl}</button>
              ))}
            </div>
          </div>
        </div>
      </HrPrivacyPinGate>
    </ToolShell>
  );
};

export function renderBatch14HrPartB(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b14-1364': return <PayrollWorksheetTool {...props} />;
    case 'b14-1365': return <SalaryStructureTool {...props} />;
    case 'b14-1366': return <LeaveBalanceTool {...props} />;
    case 'b14-1367': return <PerformanceReviewTool {...props} />;
    case 'b14-1368': return <EmployeeKpiTool {...props} />;
    case 'b14-1369': return <RecognitionRegisterTool {...props} />;
    case 'b14-1370': return <GrievanceRegisterTool {...props} />;
    case 'b14-1371': return <IncidentRegisterTool {...props} />;
    case 'b14-1372': return <DocumentExpiryTool {...props} />;
    case 'b14-1373': return <AssetAssignmentTool {...props} />;
    case 'b14-1374': return <AttendanceAnalyticsTool {...props} />;
    case 'b14-1375': return <HrDashboardTool {...props} />;
    default: return null;
  }
}

export {AlertTriangle, ShieldCheck};
