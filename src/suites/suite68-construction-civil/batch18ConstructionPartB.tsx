import React, {useEffect, useMemo, useState} from 'react';
import {HardHat, Upload} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbGetAll} from '../../storage/db';
import {createSharedReminderB14, daysBetweenYmd, readFileAsDataUrlSafe, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {calcCostToComplete, calcMaterialVariance} from './batch18ConstructionEngines';

const InspectionManagerTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; checklistType: string; location: string; inspector: string; inspectionDate: string; findings: string; correctiveActions: string; passedItems: number; totalItems: number; photoDataUrl?: string}>('business', 'b18_con_insp');
  const [checklistType, setChecklistType] = useState('Pre-Pour Reinforcement Check');
  const [location, setLocation] = useState('Grid C-4 Columns');
  const [inspector, setInspector] = useState('');
  const [findings, setFindings] = useState('Cover spacers verified; tie wire tidy');
  const [correctiveActions, setCorrectiveActions] = useState('None');
  const [passedItems, setPassedItems] = useState(10);
  const [totalItems, setTotalItems] = useState(10);
  const [photoDataUrl, setPhotoDataUrl] = useState('');

  return (
    <div className="space-y-4 text-xs">
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (!inspector.trim()) { showToast('Inspector name is required.', 'error'); return; }
        await saveItem({checklistType, location, inspector, inspectionDate: todayYmd(), findings, correctiveActions, passedItems, totalItems, photoDataUrl});
        setPhotoDataUrl('');
        showToast('Site inspection saved.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <label className="space-y-1"><span className="text-slate-500">Checklist Template</span><select value={checklistType} onChange={(e) => setChecklistType(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Pre-Pour Reinforcement Check</option><option>Excavation & Shoring Check</option><option>Formwork & Falsework Check</option><option>MEP Rough-In Inspection</option><option>Finishing & Snagging</option></select></label>
        <label className="space-y-1"><span className="text-slate-500">Location</span><input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Inspector *</span><input value={inspector} onChange={(e) => setInspector(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Checklist Passed / Total</span><div className="flex gap-1"><input type="number" min={0} value={passedItems} onChange={(e) => setPassedItems(Number(e.target.value))} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" min={1} value={totalItems} onChange={(e) => setTotalItems(Number(e.target.value))} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
        <label className="space-y-1"><span className="text-slate-500">Findings</span><input value={findings} onChange={(e) => setFindings(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Corrective Actions</span><input value={correctiveActions} onChange={(e) => setCorrectiveActions(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <div className="sm:col-span-3 flex flex-wrap gap-2">
          <label className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Photo
            <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try { setPhotoDataUrl(await readFileAsDataUrlSafe(f)); showToast('Photo attached.', 'success'); } catch (err) { showToast(String(err), 'error'); }
            }} />
          </label>
          <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Record Inspection</button>
          <button type="button" onClick={async () => {
            const bytes = await generateStructuredPdf('Site Inspection Reports', `${items.length} reports`, items.map((r) => ({heading: `${r.checklistType} (${r.inspectionDate})`, lines: [`Location: ${r.location} | Inspector: ${r.inspector}`, `Score: ${r.passedItems}/${r.totalItems}`, `Findings: ${r.findings}`, `Actions: ${r.correctiveActions}`]})));
            downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'site-inspections.pdf');
          }} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export PDF</button>
        </div>
      </form>
      <div className="space-y-2">
        {items.map((r) => (
          <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between gap-2">
            <div className="space-y-0.5">
              <div className="font-semibold">{r.checklistType} — {r.location} ({r.passedItems}/{r.totalItems})</div>
              <div className="text-slate-500">Inspector: {r.inspector} ({r.inspectionDate}) | {r.findings}</div>
              {r.photoDataUrl && <img src={r.photoDataUrl} alt={r.location} className="w-20 h-14 object-cover rounded border mt-1" />}
            </div>
            <button type="button" onClick={() => void removeItem(r.id)} className="text-rose-600 self-start">Remove</button>
          </div>
        ))}
      </div>
    </div>
  );
};

const CostToCompleteTool: React.FC = () => {
  const [originalBudget, setOriginalBudget] = useState(450000);
  const [approvedVariations, setApprovedVariations] = useState(28000);
  const [actualSpendToDate, setActualSpendToDate] = useState(310000);
  const [estimatedRemainingCost, setEstimatedRemainingCost] = useState(182000);
  const res = useMemo(() => calcCostToComplete({originalBudget, approvedVariations, actualSpendToDate, estimatedRemainingCost}), [originalBudget, approvedVariations, actualSpendToDate, estimatedRemainingCost]);
  const optimistic = useMemo(() => calcCostToComplete({originalBudget, approvedVariations, actualSpendToDate, estimatedRemainingCost: estimatedRemainingCost * 0.9}), [originalBudget, approvedVariations, actualSpendToDate, estimatedRemainingCost]);
  const pessimistic = useMemo(() => calcCostToComplete({originalBudget, approvedVariations, actualSpendToDate, estimatedRemainingCost: estimatedRemainingCost * 1.15}), [originalBudget, approvedVariations, actualSpendToDate, estimatedRemainingCost]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Scenario estimates depend strictly on manual spend and remaining cost assumptions; pending variations and uncertified claims should be reviewed separately." tone="slate" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Original Budget</span><input type="number" step="any" value={originalBudget} onChange={(e) => setOriginalBudget(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Approved Variations</span><input type="number" step="any" value={approvedVariations} onChange={(e) => setApprovedVariations(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Actual Spend To Date</span><input type="number" step="any" value={actualSpendToDate} onChange={(e) => setActualSpendToDate(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Estimated Remaining (ETC)</span><input type="number" step="any" value={estimatedRemainingCost} onChange={(e) => setEstimatedRemainingCost(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.revisedBudget.toFixed(0)}</div><div className="font-sans text-slate-500">Revised Budget</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.actualSpendToDate.toFixed(0)}</div><div className="font-sans text-slate-500">Spent To Date</div></div>
        <div className="rounded-xl border border-blue-200 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{res.projectedFinalCostEac.toFixed(0)}</div><div className="font-sans text-blue-800 dark:text-blue-200">Projected EAC</div></div>
        <div className={`rounded-xl border p-3 ${res.overrunRisk ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-emerald-300 bg-emerald-50 text-emerald-800'}`}><div className="text-lg font-bold">{res.budgetVariance.toFixed(0)}</div><div className="font-sans">{res.overrunRisk ? 'Projected Overrun' : 'Projected Under-Budget'}</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart data={[
          {label: 'Revised Budget', value: res.revisedBudget, color: '#0f172a'},
          {label: 'Optimistic EAC (-10% ETC)', value: optimistic.projectedFinalCostEac, color: '#10b981'},
          {label: 'Baseline EAC', value: res.projectedFinalCostEac, color: '#2563eb'},
          {label: 'Pessimistic EAC (+15% ETC)', value: pessimistic.projectedFinalCostEac, color: '#e11d48'},
        ]} />
      </div>
    </div>
  );
};

const SUITE68_SHORTCUTS: Array<[string, string]> = [
  ['b18-1701-construction-project-register', 'Project Register'],
  ['b18-1702-construction-work-breakdown-structure-builder', 'WBS Builder'],
  ['b18-1703-construction-boq-builder', 'BOQ Builder'],
  ['b18-1704-construction-material-takeoff-calculator', 'Material Takeoff'],
  ['b18-1705-construction-labour-estimator', 'Labour Estimator'],
  ['b18-1706-construction-equipment-allocation-planner', 'Equipment Planner'],
  ['b18-1707-construction-project-schedule-builder', 'Schedule & Gantt'],
  ['b18-1708-construction-progress-measurement-register', 'Progress Register'],
  ['b18-1709-construction-daily-site-diary', 'Daily Site Diary'],
  ['b18-1710-construction-site-instruction-register', 'Site Instructions'],
  ['b18-1711-construction-variation-order-manager', 'Variation Orders'],
  ['b18-1712-construction-payment-certificate-worksheet', 'Payment Worksheet'],
  ['b18-1713-construction-retention-money-tracker', 'Retention Tracker'],
  ['b18-1714-construction-subcontract-register', 'Subcontracts'],
  ['b18-1715-construction-material-delivery-register', 'Material Deliveries'],
  ['b18-1716-construction-material-consumption-register', 'Consumption Register'],
  ['b18-1717-construction-site-inspection-manager', 'Site Inspections'],
  ['b18-1718-construction-non-conformance-register', 'NCR Register'],
  ['b18-1719-construction-defect-liability-tracker', 'Defect Liability'],
  ['b18-1720-construction-safety-observation-register', 'Safety Observations'],
  ['b18-1721-construction-permit-approval-register', 'Permits & Approvals'],
  ['b18-1722-construction-drawing-register', 'Drawing Register'],
  ['b18-1723-construction-rfi-manager', 'RFI Manager'],
  ['b18-1724-construction-cost-to-complete-estimator', 'Cost-to-Complete'],
];

const ConstructionDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [counts, setCounts] = useState({projects: 0, boqTotal: 0, openNcr: 0, overdueRfi: 0, openSafety: 0, defects: 0});

  useEffect(() => {
    Promise.all([
      dbGetAll<{id: string; kind?: string; status?: string; dueDate?: string}>('business'),
      dbGetAll<{id: string; kind?: string; quantity?: number; rate?: number}>('finance'),
    ]).then(([biz, fin]) => {
      const today = todayYmd();
      const projects = biz.filter((x) => x.kind === 'b18_con_projects').length;
      const openNcr = biz.filter((x) => x.kind === 'b18_con_ncr' && x.status !== 'Closed').length;
      const overdueRfi = biz.filter((x) => x.kind === 'b18_con_rfi' && x.status !== 'Closed' && x.dueDate && x.dueDate < today).length;
      const openSafety = biz.filter((x) => x.kind === 'b18_con_safety' && x.status !== 'Resolved').length;
      const defects = biz.filter((x) => x.kind === 'b18_con_dlp' && x.status !== 'Rectified').length;
      const boqTotal = fin.filter((x) => x.kind === 'b18_con_boq').reduce((a, b) => a + (Number(b.quantity || 0) * Number(b.rate || 0)), 0);
      setCounts({projects, boqTotal: Number(boqTotal.toFixed(0)), openNcr, overdueRfi, openSafety, defects});
    });
  }, []);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center gap-2 font-bold text-sm"><HardHat className="w-4 h-4 text-amber-600" /> Construction & Civil Project Executive Dashboard</div>
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.projects}</div><div className="font-sans text-slate-500">Projects</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.boqTotal}</div><div className="font-sans text-slate-500">BOQ Value</div></div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-3"><div className="text-xl font-bold">{counts.openNcr}</div><div className="font-sans text-amber-800 dark:text-amber-300">Open NCRs</div></div>
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-3"><div className="text-xl font-bold">{counts.overdueRfi}</div><div className="font-sans text-rose-800 dark:text-rose-300">Overdue RFIs</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.openSafety}</div><div className="font-sans text-slate-500">Open Safety</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.defects}</div><div className="font-sans text-slate-500">Open Defects</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold text-sm">All Suite 68 Construction & Civil Tools</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SUITE68_SHORTCUTS.map(([id, label]) => (
            <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left font-medium truncate">
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export function renderBatch18ConstructionPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  const {showToast} = useApp();
  if (!['b18-1714', 'b18-1715', 'b18-1716', 'b18-1717', 'b18-1718', 'b18-1719', 'b18-1720', 'b18-1721', 'b18-1722', 'b18-1723', 'b18-1724', 'b18-1725'].includes(k)) {
    return null;
  }

  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b18-1714' && (
        <B15PrivacyPinGate configKey="pin_b18_con_subcontract" label="Construction Subcontract Register" notice="Commercial subcontract sums and settlement terms guarded locally by optional PIN.">
          <GenericCrudRegister store="business" kind="b18_con_sub" title="Construction Subcontract Register" filenamePrefix="subcontracts" fields={[
            {key: 'packageRef', label: 'Package Ref', required: true},
            {key: 'subcontractor', label: 'Subcontractor', required: true},
            {key: 'workPackage', label: 'Scope / Trade', required: true},
            {key: 'agreedSum', label: 'Contract Sum', type: 'number', required: true, defaultValue: 0},
            {key: 'expiryDate', label: 'Completion / Expiry', type: 'date', defaultValue: todayYmd()},
            {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Substantially Complete', 'Final Account Agreed']},
          ]} extraBadges={(it) => {
            const d = daysBetweenYmd(todayYmd(), String(it.expiryDate || todayYmd()));
            return <span className={`px-2 py-0.5 rounded font-mono ${d <= 14 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>{d}d</span>;
          }} />
        </B15PrivacyPinGate>
      )}
      {k === 'b18-1715' && (
        <GenericCrudRegister store="business" kind="b18_con_deliv" title="Construction Material Delivery Register" filenamePrefix="material-deliveries" fields={[
          {key: 'deliveryRef', label: 'Delivery Note #', required: true},
          {key: 'poRef', label: 'PO Reference'},
          {key: 'supplier', label: 'Supplier', required: true},
          {key: 'material', label: 'Material', required: true},
          {key: 'orderedQty', label: 'Ordered Qty', type: 'number', defaultValue: 100},
          {key: 'deliveredQty', label: 'Delivered Qty', type: 'number', defaultValue: 100},
          {key: 'condition', label: 'Condition', type: 'select', options: ['Accepted intact', 'Shortage noted', 'Damaged — rejected']},
        ]} extraBadges={(it) => {
          const short = Number(it.deliveredQty || 0) < Number(it.orderedQty || 0);
          return <span className={`px-2 py-0.5 rounded ${short ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>{short ? `Short ${Number(it.orderedQty) - Number(it.deliveredQty)}` : 'Full'}</span>;
        }} />
      )}
      {k === 'b18-1716' && (
        <GenericCrudRegister store="business" kind="b18_con_consump" title="Construction Material Consumption Register" filenamePrefix="material-consumption" fields={[
          {key: 'material', label: 'Material Item', required: true},
          {key: 'zone', label: 'Work Zone', required: true},
          {key: 'estimatedQty', label: 'Estimated Qty', type: 'number', defaultValue: 100},
          {key: 'issuedQty', label: 'Issued Qty', type: 'number', defaultValue: 105},
          {key: 'returnedQty', label: 'Returned Qty', type: 'number', defaultValue: 2},
          {key: 'logDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
        ]} extraBadges={(it) => {
          const v = calcMaterialVariance({issuedQty: Number(it.issuedQty || 0), returnedQty: Number(it.returnedQty || 0), estimatedQty: Number(it.estimatedQty || 0)});
          return <span className={`px-2 py-0.5 rounded font-mono ${v.overEstimate ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>Net {v.netConsumed} ({v.variancePct > 0 ? `+${v.variancePct}%` : `${v.variancePct}%`})</span>;
        }} />
      )}
      {k === 'b18-1717' && <InspectionManagerTool />}
      {k === 'b18-1718' && (
        <GenericCrudRegister
          store="business"
          kind="b18_con_ncr"
          title="Construction Non-Conformance Register"
          filenamePrefix="ncr-register"
          fields={[
            {key: 'ncrRef', label: 'NCR Ref #', required: true},
            {key: 'location', label: 'Location / Grid', required: true},
            {key: 'severity', label: 'Severity', type: 'select', options: ['Minor', 'Major', 'Critical']},
            {key: 'status', label: 'Status', type: 'select', options: ['Open', 'Corrective Action Active', 'Verification Pending', 'Closed']},
            {key: 'correctiveAction', label: 'Corrective & Preventive Action', type: 'textarea', required: true},
          ]}
          validateBeforeSave={(draft, existing) => {
            const ref = String(draft.ncrRef || '').trim().toUpperCase();
            return existing.some((e) => String(e.ncrRef || '').trim().toUpperCase() === ref) ? `NCR Ref ${draft.ncrRef} already exists.` : null;
          }}
        />
      )}
      {k === 'b18-1719' && (
        <GenericCrudRegister store="business" kind="b18_con_dlp" title="Construction Defect Liability Tracker" filenamePrefix="defect-liability" fields={[
          {key: 'handoverRef', label: 'Handover Ref', required: true},
          {key: 'contractor', label: 'Responsible Contractor', required: true},
          {key: 'defectSummary', label: 'Defect Description', required: true},
          {key: 'dlpEndDate', label: 'DLP Expiry Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'status', label: 'Status', type: 'select', options: ['Notified', 'Under Rectification', 'Rectified']},
        ]} extraBadges={(it) => {
          const left = daysBetweenYmd(todayYmd(), String(it.dlpEndDate || todayYmd()));
          return <span className={`px-2 py-0.5 rounded font-mono ${left <= 30 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>{left}d DLP</span>;
        }} />
      )}
      {k === 'b18-1720' && (
        <GenericCrudRegister
          store="business"
          kind="b18_con_safety"
          title="Construction Safety Observation Register"
          filenamePrefix="safety-observations"
          notice="Site observation recordkeeping aid ONLY — does NOT replace statutory HSE/OSHA qualified safety inspections or mandatory incident notifications."
          fields={[
            {key: 'dateYmd', label: 'Observation Date', type: 'date', defaultValue: todayYmd()},
            {key: 'location', label: 'Site Zone', required: true},
            {key: 'obsType', label: 'Category', type: 'select', options: ['Unsafe Condition', 'Near Miss', 'Positive Observation', 'PPE Compliance']},
            {key: 'status', label: 'Action Status', type: 'select', options: ['Open', 'Immediate Action Taken', 'Resolved']},
            {key: 'actionNotes', label: 'Details & Corrective Action', type: 'textarea', required: true},
          ]}
        />
      )}
      {k === 'b18-1721' && (
        <GenericCrudRegister
          store="business"
          kind="b18_con_permits"
          title="Construction Permit & Approval Register"
          filenamePrefix="construction-permits"
          notice="Administrative permit tracker only — never presume an authority approval is granted unless official confirmation reference is recorded."
          fields={[
            {key: 'permitType', label: 'Permit / Approval Type', required: true},
            {key: 'authority', label: 'Authority / Agency', required: true},
            {key: 'applicationRef', label: 'Application / Approval Ref', required: true},
            {key: 'submissionDate', label: 'Submitted Date', type: 'date', defaultValue: todayYmd()},
            {key: 'expiryDate', label: 'Expiry / Renewal Date', type: 'date', defaultValue: todayYmd()},
            {key: 'status', label: 'Recorded Status', type: 'select', options: ['Submitted (Pending)', 'Confirmed Approved', 'Renewal Required', 'Expired']},
          ]}
          extraBadges={(it) => (
            <button type="button" onClick={() => { void createSharedReminderB14({title: `Permit Expiry: ${it.permitType}`, description: String(it.authority), date: String(it.expiryDate || todayYmd())}); showToast('Reminder created.', 'success'); }} className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-mono">
              {daysBetweenYmd(todayYmd(), String(it.expiryDate || todayYmd()))}d (+Rem)
            </button>
          )}
        />
      )}
      {k === 'b18-1722' && (
        <GenericCrudRegister store="business" kind="b18_con_dwg" title="Construction Drawing Register" filenamePrefix="drawing-register" fields={[
          {key: 'drawingNo', label: 'Drawing Number', required: true},
          {key: 'discipline', label: 'Discipline', type: 'select', options: ['Architectural', 'Structural', 'Civil / External', 'MEP Services', 'Landscape']},
          {key: 'revision', label: 'Revision', required: true, defaultValue: 'Rev A'},
          {key: 'issueStatus', label: 'Status', type: 'select', options: ['For Information', 'For Tender', 'Issued For Construction (IFC)', 'Superseded']},
          {key: 'fileRef', label: 'Local File Reference'},
        ]} extraBadges={(it) => (
          <span className={`px-2 py-0.5 rounded ${it.issueStatus === 'Superseded' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{String(it.issueStatus || '')}</span>
        )} />
      )}
      {k === 'b18-1723' && (
        <GenericCrudRegister store="business" kind="b18_con_rfi" title="Construction RFI Manager" filenamePrefix="rfi-register" fields={[
          {key: 'rfiNo', label: 'RFI #', required: true},
          {key: 'drawingRef', label: 'Drawing / Spec Ref'},
          {key: 'assignedTo', label: 'Responsible Party', required: true},
          {key: 'submittedDate', label: 'Submitted', type: 'date', defaultValue: todayYmd()},
          {key: 'dueDate', label: 'Response Due', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Status', type: 'select', options: ['Open', 'Awaiting Clarification', 'Closed']},
          {key: 'questionAndResponse', label: 'Query & Response Log', type: 'textarea', required: true},
        ]} extraBadges={(it) => {
          const overdue = it.status !== 'Closed' && String(it.dueDate || '') < todayYmd();
          return <span className={`px-2 py-0.5 rounded ${overdue ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>{overdue ? 'Overdue' : String(it.status)}</span>;
        }} />
      )}
      {k === 'b18-1724' && <CostToCompleteTool />}
      {k === 'b18-1725' && <ConstructionDashboardTool onOpenTool={props.onOpenTool} />}
    </ToolShell>
  );
}
