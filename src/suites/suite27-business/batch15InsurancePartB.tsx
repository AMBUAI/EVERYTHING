import React, {useEffect, useMemo, useState} from 'react';
import {Download, FileText, Plus, ShieldCheck, Trash2} from 'lucide-react';
import Decimal from 'decimal.js';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, createSharedReminderB14, daysBetweenYmd, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15Notice, B15PrivacyPinGate, listB15Audit, maskIdentifier, recordB15Audit, type B15AuditEntry} from '../../utils/batch15Shared';
import {generateStructuredPdf} from './batch09BizEngines';
import {calcInsuranceSettlement, calcRtoRpoCompliance, annualisePremium} from './batch15InsuranceEngines';
import {INSURANCE_DISCLAIMER, type InsAssetScheduleRec, type InsClaimRec, type InsPolicyRec, type InsRiskRec} from './batch15InsurancePartA';

// ============================================================================
// #1414 Business Continuity Plan Builder
// ============================================================================
interface BcpRec { id: string; kind: 'b15_ins_bcp'; title: string; scope: string; criticalFunctions: string; fallbackSite: string; callTree: string; activationSteps: string; updatedAt: string; }
const BcpBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [plans, setPlans] = useState<BcpRec[]>([]);
  const [title, setTitle] = useState('Operations Continuity Plan 2026');
  const [scope, setScope] = useState('Head Office, Retail Storefront, Cloud Order Processing');
  const [criticalFunctions, setCriticalFunctions] = useState('Customer POS checkout, Daily fulfillment, Payroll');
  const [fallbackSite, setFallbackSite] = useState('Secondary Depot / Remote Work Protocol');
  const [callTree, setCallTree] = useState('Incident Lead -> IT Lead -> Facilities -> Insurance Broker');
  const [activationSteps, setActivationSteps] = useState('1. Confirm staff safety.\n2. Assess facility access.\n3. Activate backup power / remote POS.\n4. Notify key suppliers and insurer.');

  const reload = async () => {
    const all = await dbGetAll<BcpRec>('business');
    setPlans(all.filter((x) => x.kind === 'b15_ins_bcp'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Internal Business Continuity documentation template. Does not assert ISO 22301 certification or emergency services integration." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label>Plan Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Fallback / Alternate Site<input value={fallbackSite} onChange={(e) => setFallbackSite(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Scope<textarea rows={2} value={scope} onChange={(e) => setScope(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Critical Functions<textarea rows={2} value={criticalFunctions} onChange={(e) => setCriticalFunctions(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Escalation Call Tree<textarea rows={2} value={callTree} onChange={(e) => setCallTree(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Activation Steps<textarea rows={3} value={activationSteps} onChange={(e) => setActivationSteps(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={async () => { await dbPut('business', {id: makeB14Id('bcp'), kind: 'b15_ins_bcp', title, scope, criticalFunctions, fallbackSite, callTree, activationSteps, updatedAt: todayYmd()}); await reload(); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save BCP Draft</button>
            <button type="button" onClick={async () => { const bytes = await generateStructuredPdf(title, `Internal Continuity Draft · ${todayYmd()}`, [{heading: 'Scope & Alternate Site', lines: [scope, `Fallback: ${fallbackSite}`]}, {heading: 'Critical Functions', lines: [criticalFunctions]}, {heading: 'Call Tree', lines: [callTree]}, {heading: 'Activation Steps', lines: activationSteps.split('\n')}]); downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'business-continuity-plan.pdf'); }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Export PDF</button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {plans.map((p) => (
            <div key={p.id} className="p-3 flex justify-between items-center">
              <div><strong>{p.title}</strong> · Updated {p.updatedAt} · Fallback: {p.fallbackSite}</div>
              <button type="button" onClick={async () => { await dbDelete('business', p.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1415 Business Impact Analysis Worksheet
// ============================================================================
interface BiaRec { id: string; kind: 'b15_ins_bia'; processName: string; dept: string; lossPerHour: number; mtdHours: number; operationalImpact: 'Low' | 'Moderate' | 'Severe' | 'Critical'; dependencies: string; }
const BiaWorksheetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<BiaRec[]>([]);
  const [processName, setProcessName] = useState('');
  const [dept, setDept] = useState('Sales / POS');
  const [lossPerHour, setLossPerHour] = useState('400');
  const [mtdHours, setMtdHours] = useState('4');
  const [opImpact, setOpImpact] = useState<BiaRec['operationalImpact']>('Severe');
  const [deps, setDeps] = useState('Internet, Power, Payment Terminal');

  const reload = async () => {
    const all = await dbGetAll<BiaRec>('business');
    setRows(all.filter((x) => x.kind === 'b15_ins_bia').sort((a, b) => a.mtdHours - b.mtdHours));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Process Name<input value={processName} onChange={(e) => setProcessName(e.target.value)} placeholder="Order Dispatch" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Department<input value={dept} onChange={(e) => setDept(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Est Loss / Hr<input type="number" value={lossPerHour} onChange={(e) => setLossPerHour(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>MTD (Hours)<input type="number" step="0.5" value={mtdHours} onChange={(e) => setMtdHours(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Impact<select value={opImpact} onChange={(e) => setOpImpact(e.target.value as BiaRec['operationalImpact'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Low', 'Moderate', 'Severe', 'Critical'] as const).map((i) => <option key={i} value={i}>{i}</option>)}</select></label>
          <button type="button" onClick={async () => { if (!processName.trim()) return; await dbPut('business', {id: makeB14Id('bia'), kind: 'b15_ins_bia', processName: processName.trim(), dept, lossPerHour: Math.max(0, Number(lossPerHour) || 0), mtdHours: Math.max(0.5, Number(mtdHours) || 1), operationalImpact: opImpact, dependencies: deps}); setProcessName(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Process</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rows.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center gap-2">
              <div><strong>{r.processName}</strong> ({r.dept}) · Impact: <strong>{r.operationalImpact}</strong> · Max Tolerable Downtime: <strong>{r.mtdHours}h</strong> · 24h Outage Est Loss: <span className="font-mono">{(r.lossPerHour * 24).toFixed(2)}</span></div>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1416 Recovery Time Objective Planner & #1417 Recovery Point Objective Planner
// ============================================================================
interface ContinuityObjRec { id: string; kind: 'b15_ins_rto' | 'b15_ins_rpo'; systemName: string; tier: string; targetMinutes: number; actualMinutes: number; notes: string; }
const RtoRpoPlannerTool: React.FC<ToolComponentProps & {mode: 'rto' | 'rpo'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const recKind = mode === 'rto' ? 'b15_ins_rto' : 'b15_ins_rpo';
  const [rows, setRows] = useState<ContinuityObjRec[]>([]);
  const [systemName, setSystemName] = useState('');
  const [tier, setTier] = useState('Tier 1 — Mission Critical');
  const [targetMinutes, setTargetMinutes] = useState(mode === 'rto' ? '120' : '60');
  const [actualMinutes, setActualMinutes] = useState(mode === 'rto' ? '180' : '30');
  const [notes, setNotes] = useState('');

  const reload = async () => {
    const all = await dbGetAll<ContinuityObjRec>('business');
    setRows(all.filter((x) => x.kind === recKind));
  };
  useEffect(() => { void reload(); }, [recKind]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>System / Database<input value={systemName} onChange={(e) => setSystemName(e.target.value)} placeholder="POS Server" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Tier<input value={tier} onChange={(e) => setTier(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>{mode === 'rto' ? 'Target RTO (min)' : 'Target RPO (min)'}<input type="number" min={1} value={targetMinutes} onChange={(e) => setTargetMinutes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>{mode === 'rto' ? 'Simulated Recovery (min)' : 'Backup Interval (min)'}<input type="number" min={0} value={actualMinutes} onChange={(e) => setActualMinutes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Runbook / Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Snapshot + failover" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={async () => { if (!systemName.trim()) return; await dbPut('business', {id: makeB14Id(mode), kind: recKind, systemName: systemName.trim(), tier, targetMinutes: Math.max(1, Number(targetMinutes) || 1), actualMinutes: Math.max(0, Number(actualMinutes) || 0), notes}); setSystemName(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add System</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rows.map((r) => {
            const c = calcRtoRpoCompliance(r.targetMinutes, r.actualMinutes);
            return (
              <div key={r.id} className="p-3 flex justify-between items-center gap-2">
                <div>
                  <strong>{r.systemName}</strong> ({r.tier}) · Target: {r.targetMinutes}m vs Actual: {r.actualMinutes}m ·{' '}
                  <span className={c.compliant ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>{c.compliant ? 'Meets Objective' : `Gap +${c.gapMinutes}m`}</span>
                  {r.notes && <span className="text-slate-500"> · {r.notes}</span>}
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
// #1418 Incident Risk Assessment Form
// ============================================================================
interface IncidentFormRec { id: string; kind: 'b15_ins_ira'; title: string; date: string; location: string; assessor: string; hazards: string; affectedPersons: string; likelihood: number; severity: number; controls: string; }
const IncidentRiskFormTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [forms, setForms] = useState<IncidentFormRec[]>([]);
  const [title, setTitle] = useState('Loading Dock Slip & Forklift Hazard Check');
  const [location, setLocation] = useState('Warehouse Bay 2');
  const [assessor, setAssessor] = useState('Safety Coordinator');
  const [hazards, setHazards] = useState('Wet floor near dock door; blind corner during reversing');
  const [affectedPersons, setAffectedPersons] = useState('Warehouse drivers, receiving clerks');
  const [likelihood, setLikelihood] = useState('3');
  const [severity, setSeverity] = useState('4');
  const [controls, setControls] = useState('Anti-slip mats, convex mirror, high-vis vest mandatory');

  const reload = async () => {
    const all = await dbGetAll<IncidentFormRec>('business');
    setForms(all.filter((x) => x.kind === 'b15_ins_ira'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Assessment Title" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={assessor} onChange={(e) => setAssessor(e.target.value)} placeholder="Assessor Name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label>Hazards Identified<textarea rows={2} value={hazards} onChange={(e) => setHazards(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Controls & Actions<textarea rows={2} value={controls} onChange={(e) => setControls(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
            <label>Affected Groups<input value={affectedPersons} onChange={(e) => setAffectedPersons(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <div className="flex gap-2">
              <label className="flex-1">Likelihood (1-5)<input type="number" min={1} max={5} value={likelihood} onChange={(e) => setLikelihood(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="flex-1">Severity (1-5)<input type="number" min={1} max={5} value={severity} onChange={(e) => setSeverity(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={async () => { await dbPut('business', {id: makeB14Id('ira'), kind: 'b15_ins_ira', title, date: todayYmd(), location, assessor, hazards, affectedPersons, likelihood: Number(likelihood) || 3, severity: Number(severity) || 3, controls}); await reload(); }} className="flex-1 h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Save Form</button>
              <button type="button" onClick={async () => { const bytes = await generateStructuredPdf(title, `${location} · Assessor: ${assessor} · ${todayYmd()}`, [{heading: 'Hazards & People', lines: [`Hazards: ${hazards}`, `Affected: ${affectedPersons}`, `Score: L${likelihood} × S${severity} = ${Number(likelihood) * Number(severity)}`]}, {heading: 'Immediate Controls', lines: [controls]}]); downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'risk-assessment.pdf'); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">PDF</button>
            </div>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {forms.map((f) => (
            <div key={f.id} className="p-3 flex justify-between items-center">
              <div><strong>{f.title}</strong> · {f.date} · {f.location} · Score: <strong>{f.likelihood * f.severity}</strong></div>
              <button type="button" onClick={async () => { await dbDelete('business', f.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1419 Vendor Risk Register
// ============================================================================
interface VendorRiskRec { id: string; kind: 'b15_ins_vrsk'; vendorName: string; serviceType: string; criticality: 'Low' | 'Medium' | 'High' | 'Critical'; hasInsuranceCert: boolean; certExpiry: string; fallbackVendor: string; lastReviewed: string; }
const VendorRiskTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<VendorRiskRec[]>([]);
  const [vendorName, setVendorName] = useState('');
  const [serviceType, setServiceType] = useState('Cold-Chain Courier');
  const [criticality, setCriticality] = useState<VendorRiskRec['criticality']>('High');
  const [hasCert, setHasCert] = useState(true);
  const [certExpiry, setCertExpiry] = useState('2027-01-31');
  const [fallbackVendor, setFallbackVendor] = useState('');

  const reload = async () => {
    const all = await dbGetAll<VendorRiskRec>('business');
    setRows(all.filter((x) => x.kind === 'b15_ins_vrsk'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Vendor<input value={vendorName} onChange={(e) => setVendorName(e.target.value)} placeholder="Supplier Ltd" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Service<input value={serviceType} onChange={(e) => setServiceType(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Criticality<select value={criticality} onChange={(e) => setCriticality(e.target.value as VendorRiskRec['criticality'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Low', 'Medium', 'High', 'Critical'] as const).map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label>COI Expiry<input type="date" value={certExpiry} onChange={(e) => setCertExpiry(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Fallback Vendor<input value={fallbackVendor} onChange={(e) => setFallbackVendor(e.target.value)} placeholder="Backup vendor" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={async () => { if (!vendorName.trim()) return; await dbPut('business', {id: makeB14Id('vrsk'), kind: 'b15_ins_vrsk', vendorName: vendorName.trim(), serviceType, criticality, hasInsuranceCert: hasCert, certExpiry, fallbackVendor: fallbackVendor.trim() || 'None specified', lastReviewed: todayYmd()}); setVendorName(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Vendor</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rows.map((v) => (
            <div key={v.id} className="p-3 flex justify-between items-center">
              <div><strong>{v.vendorName}</strong> ({v.serviceType}) · Criticality: <strong>{v.criticality}</strong> · COI Expiry: {v.certExpiry} · Fallback: {v.fallbackVendor}</div>
              <button type="button" onClick={async () => { await dbDelete('business', v.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1420 Insurance Asset Schedule Builder
// ============================================================================
const AssetScheduleTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [policies, setPolicies] = useState<InsPolicyRec[]>([]);
  const [assets, setAssets] = useState<InsAssetScheduleRec[]>([]);
  const [assetTag, setAssetTag] = useState('AST-001');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Machinery / Equipment');
  const [serialOrReg, setSerialOrReg] = useState('');
  const [valuation, setValuation] = useState('15000');
  const [linkedPolicyId, setLinkedPolicyId] = useState('');
  const [location, setLocation] = useState('Main Facility');

  const reload = async () => {
    const all = await dbGetAll<InsPolicyRec | InsAssetScheduleRec>('business');
    const p = all.filter((x): x is InsPolicyRec => x.kind === 'b15_ins_policy');
    setPolicies(p);
    if (!linkedPolicyId && p[0]) setLinkedPolicyId(p[0].id);
    setAssets(all.filter((x): x is InsAssetScheduleRec => x.kind === 'b15_ins_asset'));
  };
  useEffect(() => { void reload(); }, []);

  const totalValue = assets.reduce((s, a) => s.plus(a.valuation), new Decimal(0)).toFixed(2);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice tone="slate" text="Linked with #1410 Coverage Gap Analyser. Looking for room-by-room household belongings? Try #597 Home Inventory Manager." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center font-mono"><span>Total Scheduled Insured Value: <strong>{totalValue}</strong></span>
            <button type="button" onClick={async () => { const bytes = await generateStructuredPdf('Insurance Asset Schedule', `As of ${todayYmd()} · Total Valuation: ${totalValue}`, [{heading: 'Insured Assets', lines: assets.map((a) => `${a.assetTag} | ${a.name} (${a.serialOrReg}) | ${a.valuation.toFixed(2)} | ${a.location}`)}]); downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'insurance-asset-schedule.pdf'); }} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Export PDF</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
            <label>Tag<input value={assetTag} onChange={(e) => setAssetTag(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Asset Name *<input value={name} onChange={(e) => setName(e.target.value)} placeholder="CNC Router / Van" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Serial / Reg #<input value={serialOrReg} onChange={(e) => setSerialOrReg(e.target.value)} placeholder="SN-84920" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Valuation<input type="number" value={valuation} onChange={(e) => setValuation(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Linked Policy<select value={linkedPolicyId} onChange={(e) => setLinkedPolicyId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">Unlinked</option>{policies.map((p) => <option key={p.id} value={p.id}>{p.policyName}</option>)}</select></label>
            <button type="button" onClick={async () => { if (!name.trim()) return; await dbPut('business', {id: makeB14Id('ast'), kind: 'b15_ins_asset', assetTag, name: name.trim(), category, serialOrReg: serialOrReg.trim() || 'N/A', valuation: Math.max(0, Number(valuation) || 0), linkedPolicyId, location}); setName(''); setSerialOrReg(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /> Add</button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {assets.map((a) => (
            <div key={a.id} className="p-3 flex justify-between items-center">
              <div><strong>{a.assetTag}</strong> · {a.name} ({a.serialOrReg}) · Policy: {policies.find((p) => p.id === a.linkedPolicyId)?.policyName || 'Unlinked'} · <span className="font-mono font-bold">{a.valuation.toFixed(2)}</span></div>
              <button type="button" onClick={async () => { await dbDelete('business', a.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1421 Insurance Beneficiary Record Organiser (PIN-protected, 100% split validation)
// ============================================================================
interface BeneficiaryRec { id: string; kind: 'b15_ins_ben'; policyId: string; fullName: string; relationship: string; tier: 'Primary' | 'Contingent'; sharePct: number; contactNote: string; }
const BeneficiaryOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [policies, setPolicies] = useState<InsPolicyRec[]>([]);
  const [rows, setRows] = useState<BeneficiaryRec[]>([]);
  const [policyId, setPolicyId] = useState('');
  const [fullName, setFullName] = useState('');
  const [relationship, setRelationship] = useState('Spouse');
  const [tier, setTier] = useState<'Primary' | 'Contingent'>('Primary');
  const [sharePct, setSharePct] = useState('100');
  const [contactNote, setContactNote] = useState('');

  const reload = async () => {
    const all = await dbGetAll<InsPolicyRec | BeneficiaryRec>('business');
    const p = all.filter((x): x is InsPolicyRec => x.kind === 'b15_ins_policy');
    setPolicies(p);
    if (!policyId && p[0]) setPolicyId(p[0].id);
    setRows(all.filter((x): x is BeneficiaryRec => x.kind === 'b15_ins_ben'));
  };
  useEffect(() => { void reload(); }, []);

  const primaryTotal = rows.filter((r) => (!policyId || r.policyId === policyId) && r.tier === 'Primary').reduce((s, r) => s + r.sharePct, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <B15PrivacyPinGate configKey="b15_ins_pin_cfg" label="Beneficiary Records" notice="Personal nominee records stay exclusively on this device. Optional PIN lock hashes locally with SHA-256.">
        <div className="space-y-4 text-xs">
          <div className={`p-3 rounded-xl border font-mono ${primaryTotal === 100 ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200' : 'border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'}`}>
            Primary Beneficiary Split Total (selected policy): <strong>{primaryTotal.toFixed(1)}%</strong> {primaryTotal === 100 ? '— Balanced to 100%' : '— Adjust shares to equal 100%'}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
            <label>Policy<select value={policyId} onChange={(e) => setPolicyId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="">General</option>{policies.map((p) => <option key={p.id} value={p.id}>{p.policyName}</option>)}</select></label>
            <label>Beneficiary Name *<input value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Relationship<input value={relationship} onChange={(e) => setRelationship(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Tier<select value={tier} onChange={(e) => setTier(e.target.value as 'Primary' | 'Contingent')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Primary">Primary</option><option value="Contingent">Contingent</option></select></label>
            <label>Share %<input type="number" min={0} max={100} value={sharePct} onChange={(e) => setSharePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={async () => { if (!fullName.trim()) return; const pct = Number(sharePct); if (pct <= 0 || pct > 100) { showToast('Share % must be between 1 and 100.', 'error'); return; } await dbPut('business', {id: makeB14Id('ben'), kind: 'b15_ins_ben', policyId, fullName: fullName.trim(), relationship, tier, sharePct: pct, contactNote}); setFullName(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Nominee</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {rows.map((b) => (
              <div key={b.id} className="p-3 flex justify-between items-center">
                <div><strong>{b.fullName}</strong> ({b.relationship}) · {b.tier} · <strong>{b.sharePct}%</strong></div>
                <button type="button" onClick={async () => { await dbDelete('business', b.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
          </div>
        </div>
      </B15PrivacyPinGate>
    </ToolShell>
  );
};

// ============================================================================
// #1422 Insurance Correspondence Register
// ============================================================================
interface InsCorrRec { id: string; kind: 'b15_ins_corr'; date: string; counterparty: string; channel: 'Email' | 'Phone' | 'Portal' | 'Letter'; refNo: string; summary: string; followUpDate: string; }
const InsCorrespondenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<InsCorrRec[]>([]);
  const [counterparty, setCounterparty] = useState('');
  const [channel, setChannel] = useState<InsCorrRec['channel']>('Email');
  const [refNo, setRefNo] = useState('');
  const [summary, setSummary] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  const reload = async () => {
    const all = await dbGetAll<InsCorrRec>('business');
    setRows(all.filter((x) => x.kind === 'b15_ins_corr').sort((a, b) => b.date.localeCompare(a.date)));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input value={counterparty} onChange={(e) => setCounterparty(e.target.value)} placeholder="Insurer / Adjuster / Broker *" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={channel} onChange={(e) => setChannel(e.target.value as InsCorrRec['channel'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Email', 'Phone', 'Portal', 'Letter'] as const).map((c) => <option key={c} value={c}>{c}</option>)}</select>
            <input value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="Case / Ticket Ref" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} title="Follow-up date" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={async () => { if (!counterparty.trim() || !summary.trim()) return; await dbPut('business', {id: makeB14Id('corr'), kind: 'b15_ins_corr', date: todayYmd(), counterparty: counterparty.trim(), channel, refNo, summary: summary.trim(), followUpDate}); setCounterparty(''); setSummary(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Log Entry</button>
          </div>
          <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Communication summary & commitments..." className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rows.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center">
              <div><span className="font-mono text-slate-400 mr-2">{r.date}</span><strong>{r.counterparty}</strong> ({r.channel}) {r.refNo && `#${r.refNo}`} — {r.summary} {r.followUpDate && `(Follow-up: ${r.followUpDate})`}</div>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1423 Insurance Settlement Calculator
// ============================================================================
const SettlementCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [assessedLoss, setAssessedLoss] = useState('20000');
  const [depPct, setDepPct] = useState('15');
  const [subLimit, setSubLimit] = useState('0');
  const [dedExc, setDedExc] = useState('1500');
  const [interimPaid, setInterimPaid] = useState('2500');

  const res = useMemo(() => calcInsuranceSettlement({
    assessedLoss: Number(assessedLoss),
    depreciationPct: Number(depPct),
    subLimit: Number(subLimit),
    deductibleAndExcess: Number(dedExc),
    priorInterimPaid: Number(interimPaid),
  }), [assessedLoss, depPct, subLimit, dedExc, interimPaid]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Illustrative claim settlement worksheet only. Final settlement figures depend on formal loss adjuster assessment and policy wording." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label>Assessed Loss<input type="number" value={assessedLoss} onChange={(e) => setAssessedLoss(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Depreciation %<input type="number" value={depPct} onChange={(e) => setDepPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Sub-Limit (0=None)<input type="number" value={subLimit} onChange={(e) => setSubLimit(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Deductible + Excess<input type="number" value={dedExc} onChange={(e) => setDedExc(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Prior Interim Paid<input type="number" value={interimPaid} onChange={(e) => setInterimPaid(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {!res.ok ? <div className="text-rose-600 font-semibold">{res.error}</div> : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Depreciated Value: <div className="font-bold text-base">{res.depreciatedValue.toFixed(2)}</div></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">After Sub-Limit & Ded: <div className="font-bold text-base">{res.afterDeductible.toFixed(2)}</div></div>
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">Net Balance Payable: <div className="font-bold text-lg text-emerald-700 dark:text-emerald-300">{res.netPayableBalance.toFixed(2)}</div></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Over-Paid Difference: <div className="font-bold text-base">{res.overpaidRefundable.toFixed(2)}</div></div>
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1424 Insurance Document Expiry Monitor
// ============================================================================
interface InsDocExpRec { id: string; kind: 'b15_ins_docexp'; docName: string; docType: string; issuer: string; expiryDate: string; refNo: string; }
const InsDocExpiryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [docs, setDocs] = useState<InsDocExpRec[]>([]);
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState('Certificate of Insurance (COI)');
  const [issuer, setIssuer] = useState('');
  const [expiryDate, setExpiryDate] = useState(todayYmd());
  const [refNo, setRefNo] = useState('');

  const reload = async () => {
    const all = await dbGetAll<InsDocExpRec>('business');
    setDocs(all.filter((x) => x.kind === 'b15_ins_docexp').sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <label>Document Name *<input value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="Fire Safety Cert" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Type<input value={docType} onChange={(e) => setDocType(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Issuer<input value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="Authority / Broker" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Expiry Date<input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => { if (!docName.trim()) return; await dbPut('business', {id: makeB14Id('dexp'), kind: 'b15_ins_docexp', docName: docName.trim(), docType, issuer, expiryDate, refNo}); setDocName(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Track Document</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {docs.map((d) => {
            const left = daysBetweenYmd(todayYmd(), d.expiryDate);
            return (
              <div key={d.id} className="p-3 flex justify-between items-center gap-2">
                <div><strong>{d.docName}</strong> ({d.docType}) · {d.issuer} · Expires: <strong className={left <= 30 ? 'text-rose-600' : ''}>{d.expiryDate} ({left}d)</strong></div>
                <div className="flex gap-2">
                  <button type="button" onClick={async () => { await createSharedReminderB14({title: `Insurance Doc Expiry: ${d.docName}`, description: `${d.docType} expires ${d.expiryDate}`, date: d.expiryDate}); showToast('Reminder saved.', 'success'); }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Remind</button>
                  <button type="button" onClick={async () => { await dbDelete('business', d.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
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
// #1425 Insurance & Risk Dashboard
// ============================================================================
const InsuranceRiskDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [policies, setPolicies] = useState<InsPolicyRec[]>([]);
  const [claims, setClaims] = useState<InsClaimRec[]>([]);
  const [risks, setRisks] = useState<InsRiskRec[]>([]);
  const [audit, setAudit] = useState<B15AuditEntry[]>([]);

  useEffect(() => {
    dbGetAll<InsPolicyRec | InsClaimRec | InsRiskRec>('business').then((all) => {
      setPolicies(all.filter((x): x is InsPolicyRec => x.kind === 'b15_ins_policy'));
      setClaims(all.filter((x): x is InsClaimRec => x.kind === 'b15_ins_claim'));
      setRisks(all.filter((x): x is InsRiskRec => x.kind === 'b15_ins_risk'));
    });
    listB15Audit('business', 'insurance').then(setAudit);
  }, []);

  const annualPremiums = policies.filter((p) => p.status === 'Active' || p.status === 'Expiring').reduce((s, p) => s + annualisePremium(p.premiumAmount, p.frequency), 0);
  const renewals30 = policies.filter((p) => p.status !== 'Cancelled' && daysBetweenYmd(todayYmd(), p.endDate) <= 30).length;
  const openClaims = claims.filter((c) => !['Settled', 'Closed', 'Rejected'].includes(c.status)).length;
  const highRisks = risks.filter((r) => r.likelihood * r.impact >= 10).length;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <B15PrivacyPinGate configKey="b15_ins_pin_cfg" label="Insurance & Risk Hub" notice={INSURANCE_DISCLAIMER}>
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Policies / Annual Premium</div><div className="text-lg font-bold">{policies.length} · {annualPremiums.toFixed(0)}</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Renewals ≤ 30d</div><div className="text-lg font-bold text-amber-600">{renewals30}</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Open Claims</div><div className="text-lg font-bold text-blue-600">{openClaims}</div></div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">High/Critical Risks</div><div className="text-lg font-bold text-rose-600">{highRisks}</div></div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap justify-between items-center gap-2">
            <span className="font-bold flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-emerald-600" /> Local Suite Backup & Audit History</span>
            <button type="button" onClick={() => downloadText(JSON.stringify({exportedAt: new Date().toISOString(), policies: policies.map((p) => ({...p, policyNumber: maskIdentifier(p.policyNumber)})), claims, risks}, null, 2), 'insurance-risk-backup.json', 'application/json')} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export Masked JSON</button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h4 className="font-bold">Recent Audit Log ({audit.length})</h4>
            {audit.length === 0 ? <p className="text-slate-500">No insurance edits recorded yet.</p> : audit.slice(0, 8).map((a) => (
              <div key={a.id} className="font-mono text-[11px] text-slate-600 dark:text-slate-400">[{a.timestamp.slice(0, 16)}] {a.action.toUpperCase()} · {a.summary}</div>
            ))}
          </div>
        </div>
      </B15PrivacyPinGate>
    </ToolShell>
  );
};

export function renderBatch15InsurancePartB(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b15-1414': return <BcpBuilderTool {...props} />;
    case 'b15-1415': return <BiaWorksheetTool {...props} />;
    case 'b15-1416': return <RtoRpoPlannerTool {...props} mode="rto" />;
    case 'b15-1417': return <RtoRpoPlannerTool {...props} mode="rpo" />;
    case 'b15-1418': return <IncidentRiskFormTool {...props} />;
    case 'b15-1419': return <VendorRiskTool {...props} />;
    case 'b15-1420': return <AssetScheduleTool {...props} />;
    case 'b15-1421': return <BeneficiaryOrganiserTool {...props} />;
    case 'b15-1422': return <InsCorrespondenceTool {...props} />;
    case 'b15-1423': return <SettlementCalculatorTool {...props} />;
    case 'b15-1424': return <InsDocExpiryTool {...props} />;
    case 'b15-1425': return <InsuranceRiskDashboardTool {...props} />;
    default: return null;
  }
}
