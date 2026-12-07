import React, {useMemo, useState} from 'react';
import {AlertTriangle, CheckCircle2, Download, Plus, Trash2, Upload} from 'lucide-react';
import {buildCsv, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  allocateCloudCosts,
  auditCloudTags,
  compareConfigTexts,
  detectSecretLikeInput,
  inspectIacOutline,
  isSensitiveVarName,
  maskSecretValue,
  validateIacSyntax,
} from './batch22CloudEngines';

export function renderBatch22CloudPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b22-2151') return <CloudAccountInventory />;
  if (k === 'b22-2152') return <CloudResourceInventory />;
  if (k === 'b22-2153') return <CloudResourceTaggingPlanner />;
  if (k === 'b22-2154') return <CloudCostAllocationWorksheet />;
  if (k === 'b22-2155') return <CloudCostComparisonAnalyser />;
  if (k === 'b22-2156') return <CloudBudgetAlertPlanner />;
  if (k === 'b22-2157') return <CloudArchitectureDiagrammer />;
  if (k === 'b22-2158') return <EnvironmentConfigManager />;
  if (k === 'b22-2159') return <EnvironmentVariableManager />;
  if (k === 'b22-2160') return <InfraConfigComparisonTool />;
  if (k === 'b22-2161') return <IacFileViewer />;
  if (k === 'b22-2162') return <IacFormatValidator />;
  return null;
}

function CloudAccountInventory() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cloud_accounts"
      title="Cloud Account Inventory Manager"
      filenamePrefix="cloud-account-inventory"
      notice="SECURITY RULE: Store cloud account IDs, aliases, environments, regions, and owners ONLY. Passwords, IAM access keys, and private tokens are actively blocked."
      noticeTone="amber"
      fields={[
        {key: 'accountRef', label: 'Account / Subscription ID', required: true, placeholder: 'acct-prod-8821'},
        {key: 'accountName', label: 'Account Alias', required: true, placeholder: 'Core Production Platform'},
        {key: 'provider', label: 'Provider Label', type: 'select', options: ['AWS', 'GCP', 'Azure', 'Cloudflare', 'DigitalOcean', 'On-Prem / Private']},
        {key: 'environment', label: 'Environment', type: 'select', options: ['Production', 'Staging', 'Development', 'Shared Security', 'Sandbox']},
        {key: 'primaryRegion', label: 'Primary Region(s)', required: true, placeholder: 'us-east-1, eu-west-1'},
        {key: 'owner', label: 'Account Owner', required: true, placeholder: 'Cloud Platform Lead'},
        {key: 'status', label: 'Status', type: 'select', options: ['Active', 'Onboarding', 'Suspended', 'Decommissioned']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const ref = String(draft.accountRef || '').trim().toUpperCase();
        if (existing.some((x) => String(x.accountRef || '').trim().toUpperCase() === ref)) {
          return `Account ID "${ref}" already exists.`;
        }
        const combined = Object.values(draft).map(String).join(' ');
        if (detectSecretLikeInput(combined)) {
          return 'Blocked: Passwords, IAM keys, or secret credentials must NEVER be entered into Cloud Account Inventory.';
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Cloud Accounts', value: items.length},
        {label: 'Production', value: items.filter((i) => i.environment === 'Production').length},
      ]}
    />
  );
}

function CloudResourceInventory() {
  const {showToast} = useApp();
  const {saveItem} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cloud_resources');

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text()) as Array<Record<string, unknown>>;
      if (!Array.isArray(parsed)) throw new Error('JSON must be an array of resource objects.');
      let imported = 0;
      for (const row of parsed.slice(0, 100)) {
        await saveItem({
          resourceId: String(row.resourceId || row.id || `res-${imported + 1}`),
          resourceType: String(row.resourceType || row.type || 'Compute VM'),
          region: String(row.region || 'us-east-1'),
          owner: String(row.owner || 'Unassigned'),
          tags: String(row.tags || ''),
          status: String(row.status || 'Running'),
        });
        imported++;
      }
      showToast(`Imported ${imported} cloud resource(s) locally.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid JSON file.', 'error');
    }
    e.target.value = '';
  };

  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cloud_resources"
      title="Cloud Resource Inventory Manager"
      filenamePrefix="cloud-resource-inventory"
      notice="Track VMs, buckets, databases, load balancers, and Kubernetes clusters manually or by importing exported JSON resource arrays."
      noticeTone="blue"
      headerActions={
        <label className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 cursor-pointer font-medium">
          <Upload className="w-3.5 h-3.5" /> Import JSON
          <input type="file" accept=".json" className="hidden" onChange={(e) => void handleImportJson(e)} />
        </label>
      }
      fields={[
        {key: 'resourceId', label: 'Resource ID', required: true, placeholder: 'vm-api-prod-01'},
        {key: 'resourceType', label: 'Resource Type', type: 'select', options: ['Compute VM', 'Object Storage', 'Managed Database', 'Load Balancer', 'Kubernetes Cluster', 'Serverless Function']},
        {key: 'region', label: 'Region', required: true, placeholder: 'eu-west-1'},
        {key: 'owner', label: 'Owner / Team', required: true, placeholder: 'Core Backend'},
        {key: 'tags', label: 'Tags (key=val, ...)', placeholder: 'env=prod, owner=core-api, cost-center=CC102'},
        {key: 'status', label: 'Lifecycle Status', type: 'select', options: ['Running', 'Stopped', 'Pending Sunset', 'Decommissioned']},
      ]}
      summaryMetrics={(items) => [
        {label: 'Total Resources', value: items.length},
        {label: 'Running', value: items.filter((i) => i.status === 'Running').length},
      ]}
    />
  );
}

function CloudResourceTaggingPlanner() {
  const {items: savedResources} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cloud_resources');
  const [requiredTags, setRequiredTags] = useState('env, owner, cost-center');
  const [manualSample, setManualSample] = useState('vm-api-prod-01 | env=prod, owner=core, cost-center=CC102\ndb-analytics-02 | env=stage, owner=data');

  const auditRows = useMemo(() => {
    const reqKeys = requiredTags.split(/[,;\s]+/).filter(Boolean);
    const list =
      savedResources.length > 0
        ? savedResources.map((r) => ({resourceId: String(r.resourceId || r.id), tags: String(r.tags || '')}))
        : manualSample
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .map((l) => {
              const [resourceId, tags = ''] = l.split('|').map((p) => p.trim());
              return {resourceId, tags};
            });
    return auditCloudTags(reqKeys, list);
  }, [requiredTags, savedResources, manualSample]);

  const compliantCount = auditRows.filter((r) => r.compliant).length;

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text={`Auditing ${savedResources.length > 0 ? `${savedResources.length} resource(s) from #2152` : 'sample rows below (add resources in #2152 to audit your live local inventory)'}.`}
        tone="blue"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Required Tag Keys (comma-separated)</span>
          <input type="text" value={requiredTags} onChange={(e) => setRequiredTags(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        {savedResources.length === 0 && (
          <label className="space-y-1 block">
            <span className="font-medium text-slate-600 dark:text-slate-400">Sample Input (`resourceId | key=val, ...`)</span>
            <textarea rows={3} value={manualSample} onChange={(e) => setManualSample(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 overflow-x-auto">
        <div className="font-semibold">Tag Compliance: {compliantCount}/{auditRows.length} compliant</div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3">Resource ID</th>
              <th className="py-2 pr-3">Present Tags</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Missing Keys</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {auditRows.map((r) => (
              <tr key={r.resourceId}>
                <td className="py-2 pr-3 font-mono font-medium">{r.resourceId}</td>
                <td className="py-2 pr-3 font-mono">{r.presentCount}</td>
                <td className={`py-2 pr-3 font-semibold ${r.compliant ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {r.compliant ? 'Compliant' : 'Missing Tags'}
                </td>
                <td className="py-2 font-mono">{r.missing.length ? r.missing.join(', ') : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CloudCostAllocationWorksheet() {
  const [totalCost, setTotalCost] = useState(12500);
  const [currency, setCurrency] = useState('USD');
  const [rows, setRows] = useState([
    {target: 'Prod Checkout API', weight: 45},
    {target: 'Data Analytics Warehouse', weight: 35},
    {target: 'Staging & QA', weight: 20},
  ]);

  const result = useMemo(() => allocateCloudCosts(totalCost, rows), [totalCost, rows]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Shared Cloud Bill Total</span>
          <input type="number" min={0} step="0.01" value={totalCost} onChange={(e) => setTotalCost(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Currency</span>
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['USD', 'EUR', 'GBP', 'INR', 'AUD'].map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => setRows([...rows, {target: `Team ${rows.length + 1}`, weight: 10}])} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-1">
          <Plus className="w-3.5 h-3.5" /> Add Cost Centre
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        {rows.map((r, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
            <input type="text" value={r.target} onChange={(e) => setRows(rows.map((x, i) => (i === idx ? {...x, target: e.target.value} : x)))} className="col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={0} value={r.weight} onChange={(e) => setRows(rows.map((x, i) => (i === idx ? {...x, weight: Number(e.target.value) || 0} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" title="Weight / %" />
            <div className="col-span-2 font-mono text-right">{result.rows[idx]?.pct ?? 0}%</div>
            <div className="col-span-2 font-mono font-bold text-right">{currency} {(result.rows[idx]?.allocated ?? 0).toFixed(2)}</div>
            <button type="button" onClick={() => setRows(rows.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600 flex justify-end"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between font-bold">
          <span>Exact Allocated Total (Decimal.js)</span>
          <span className="font-mono">{currency} {result.totalAllocated.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}

function CloudCostComparisonAnalyser() {
  const [options, setOptions] = useState([
    {provider: 'Provider A (us-east)', unitSpec: '8 vCPU / 32GB VM', monthlyCost: 245, source: 'Quote Sheet 2026-12', effectiveDate: todayYmd()},
    {provider: 'Provider B (eu-central)', unitSpec: '8 vCPU / 32GB VM', monthlyCost: 218, source: 'Contract Tier 2', effectiveDate: todayYmd()},
    {provider: 'Self-Hosted Colocation', unitSpec: 'Equivalent node', monthlyCost: 175, source: 'Ops Estimate', effectiveDate: todayYmd()},
  ]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Uses strictly user-entered or imported pricing quotes with explicit source and effective date tracking (does NOT scrape live cloud provider rates)." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 overflow-x-auto">
        <div className="flex justify-between items-center mb-2">
          <span className="font-semibold text-sm">Entered Cloud Pricing Quotes</span>
          <button type="button" onClick={() => setOptions([...options, {provider: 'Option', unitSpec: 'Spec', monthlyCost: 200, source: 'User Quote', effectiveDate: todayYmd()}])} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">
            + Add Quote
          </button>
        </div>
        {options.map((o, idx) => (
          <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input type="text" value={o.provider} onChange={(e) => setOptions(options.map((x, i) => (i === idx ? {...x, provider: e.target.value} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="text" value={o.unitSpec} onChange={(e) => setOptions(options.map((x, i) => (i === idx ? {...x, unitSpec: e.target.value} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={0} value={o.monthlyCost} onChange={(e) => setOptions(options.map((x, i) => (i === idx ? {...x, monthlyCost: Number(e.target.value) || 0} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="text" value={o.source} onChange={(e) => setOptions(options.map((x, i) => (i === idx ? {...x, source: e.target.value} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={o.effectiveDate} onChange={(e) => setOptions(options.map((x, i) => (i === idx ? {...x, effectiveDate: e.target.value} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart data={options.map((o) => ({label: o.provider, value: o.monthlyCost}))} unit="/mo" />
      </div>
    </div>
  );
}

function CloudBudgetAlertPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cloud_budgets"
      title="Cloud Budget & Spending Alert Planner"
      filenamePrefix="cloud-budgets"
      notice="Define monthly cloud budgets, warning/critical % thresholds, and actual entered spend to evaluate local budget status."
      noticeTone="blue"
      fields={[
        {key: 'budgetCode', label: 'Budget Scope', required: true, placeholder: 'Core Production'},
        {key: 'monthlyBudget', label: 'Monthly Limit ($)', type: 'number', required: true, defaultValue: 5000},
        {key: 'actualSpend', label: 'Current Spend ($)', type: 'number', required: true, defaultValue: 4100},
        {key: 'warnPct', label: 'Warning Threshold (%)', type: 'number', defaultValue: 80},
        {key: 'critPct', label: 'Critical Threshold (%)', type: 'number', defaultValue: 95},
        {key: 'owner', label: 'Alert Recipient', placeholder: 'finops@company.local'},
      ]}
      extraBadges={(item) => {
        const bud = Math.max(1, Number(item.monthlyBudget || 1));
        const pct = Math.round((Number(item.actualSpend || 0) / bud) * 100);
        const crit = Number(item.critPct || 95);
        const warn = Number(item.warnPct || 80);
        const cls = pct >= crit ? 'bg-rose-100 text-rose-700' : pct >= warn ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700';
        return <span className={`px-2 py-0.5 rounded font-mono font-semibold ${cls}`}>{pct}%</span>;
      }}
      summaryMetrics={(items) => [
        {label: 'Configured Budgets', value: items.length},
        {label: 'Warning / Critical', value: items.filter((i) => (Number(i.actualSpend || 0) / Math.max(1, Number(i.monthlyBudget || 1))) * 100 >= Number(i.warnPct || 80)).length},
      ]}
    />
  );
}

interface ArchNode {
  id: string;
  label: string;
  kind: 'VPC' | 'LB' | 'Compute' | 'Database' | 'Cache' | 'Storage';
  x: number;
  y: number;
}
interface ArchEdge {
  from: string;
  to: string;
  label: string;
}

function CloudArchitectureDiagrammer() {
  const {showToast} = useApp();
  const [nodes, setNodes] = useState<ArchNode[]>([
    {id: 'lb', label: 'Edge Load Balancer', kind: 'LB', x: 40, y: 95},
    {id: 'app1', label: 'App Cluster (K8s)', kind: 'Compute', x: 220, y: 40},
    {id: 'cache', label: 'Redis Cache', kind: 'Cache', x: 220, y: 155},
    {id: 'db', label: 'Primary PostgreSQL', kind: 'Database', x: 410, y: 40},
    {id: 's3', label: 'Object Storage', kind: 'Storage', x: 410, y: 155},
  ]);
  const [edges, setEdges] = useState<ArchEdge[]>([
    {from: 'lb', to: 'app1', label: 'HTTPS 443'},
    {from: 'app1', to: 'cache', label: '6379'},
    {from: 'app1', to: 'db', label: 'TLS 5432'},
    {from: 'app1', to: 's3', label: 'Backup / Assets'},
  ]);
  const [newLabel, setNewLabel] = useState('Worker Queue');
  const [newKind, setNewKind] = useState<ArchNode['kind']>('Compute');
  const [fromId, setFromId] = useState('lb');
  const [toId, setToId] = useState('app1');
  const [edgeLabel, setEdgeLabel] = useState('gRPC');

  const buildSvgString = () => {
    const nodeBoxes = nodes
      .map((n) => {
        const fill = n.kind === 'Database' ? '#eff6ff' : n.kind === 'LB' ? '#ecfdf5' : '#f8fafc';
        const stroke = n.kind === 'Database' ? '#2563eb' : n.kind === 'LB' ? '#059669' : '#475569';
        return `<g><rect x="${n.x}" y="${n.y}" width="140" height="48" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/><text x="${n.x + 70}" y="${n.y + 18}" text-anchor="middle" font-size="10" font-family="sans-serif" fill="#64748b">${n.kind}</text><text x="${n.x + 70}" y="${n.y + 34}" text-anchor="middle" font-size="11" font-weight="bold" font-family="sans-serif" fill="#0f172a">${n.label}</text></g>`;
      })
      .join('');
    const edgeLines = edges
      .map((e) => {
        const a = nodes.find((n) => n.id === e.from);
        const b = nodes.find((n) => n.id === e.to);
        if (!a || !b) return '';
        const x1 = a.x + 70;
        const y1 = a.y + 24;
        const x2 = b.x + 70;
        const y2 = b.y + 24;
        return `<g><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#94a3b8" stroke-width="1.5"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 4}" text-anchor="middle" font-size="9" font-family="monospace" fill="#475569">${e.label}</text></g>`;
      })
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 250"><rect x="10" y="10" width="580" height="230" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-dasharray="6 4"/><text x="24" y="28" font-size="11" font-family="monospace" fill="#64748b">VPC / Production Environment Boundary</text>${edgeLines}${nodeBoxes}</svg>`;
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap gap-2 items-center">
          <input type="text" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={newKind} onChange={(e) => setNewKind(e.target.value as ArchNode['kind'])} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['VPC', 'LB', 'Compute', 'Database', 'Cache', 'Storage'].map((k) => <option key={k}>{k}</option>)}
          </select>
          <button
            type="button"
            onClick={() => {
              const id = `n${nodes.length + 1}`;
              setNodes([...nodes, {id, label: newLabel.trim() || id, kind: newKind, x: 40 + ((nodes.length * 140) % 420), y: 40 + (nodes.length % 2) * 110}]);
            }}
            className="h-8 px-3 rounded bg-blue-600 text-white font-semibold"
          >
            + Add Node
          </button>
          <select value={fromId} onChange={(e) => setFromId(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
          </select>
          <span>-&gt;</span>
          <select value={toId} onChange={(e) => setToId(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {nodes.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
          </select>
          <input type="text" value={edgeLabel} onChange={(e) => setEdgeLabel(e.target.value)} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={() => fromId !== toId && setEdges([...edges, {from: fromId, to: toId, label: edgeLabel}])} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 font-semibold">
            Connect
          </button>
          <button
            type="button"
            onClick={() => {
              downloadBlob(new Blob([buildSvgString()], {type: 'image/svg+xml'}), 'cloud-architecture.svg');
              showToast('SVG architecture diagram downloaded.', 'success');
            }}
            className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> SVG
          </button>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-2 bg-white overflow-x-auto">
          <svg viewBox="0 0 600 250" className="w-full min-w-[520px] h-auto">
            <rect x="10" y="10" width="580" height="230" rx="12" fill="#ffffff" stroke="#cbd5e1" strokeDasharray="6 4" />
            <text x="24" y="28" fontSize="11" fontFamily="monospace" fill="#64748b">VPC / Production Environment Boundary</text>
            {edges.map((e, i) => {
              const a = nodes.find((n) => n.id === e.from);
              const b = nodes.find((n) => n.id === e.to);
              if (!a || !b) return null;
              return (
                <g key={i}>
                  <line x1={a.x + 70} y1={a.y + 24} x2={b.x + 70} y2={b.y + 24} stroke="#94a3b8" strokeWidth="1.5" />
                  <text x={(a.x + b.x + 140) / 2} y={(a.y + b.y + 48) / 2 - 4} textAnchor="middle" fontSize="9" fontFamily="monospace" fill="#475569">
                    {e.label}
                  </text>
                </g>
              );
            })}
            {nodes.map((n) => (
              <g key={n.id}>
                <rect x={n.x} y={n.y} width="140" height="48" rx="8" fill={n.kind === 'Database' ? '#eff6ff' : '#f8fafc'} stroke={n.kind === 'Database' ? '#2563eb' : '#475569'} strokeWidth="1.5" />
                <text x={n.x + 70} y={n.y + 18} textAnchor="middle" fontSize="10" fill="#64748b">{n.kind}</text>
                <text x={n.x + 70} y={n.y + 34} textAnchor="middle" fontSize="11" fontWeight="bold" fill="#0f172a">{n.label}</text>
              </g>
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
}

function EnvironmentConfigManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cloud_env_configs"
      title="Infrastructure Environment Configuration Manager"
      filenamePrefix="env-configs"
      notice="Organise Dev / Test / Staging / Production parameters, runtime tiers, and configuration change history."
      noticeTone="slate"
      fields={[
        {key: 'envName', label: 'Environment', type: 'select', options: ['Development', 'Testing / QA', 'Staging', 'Production']},
        {key: 'serviceName', label: 'Service / Component', required: true, placeholder: 'orders-api'},
        {key: 'configRef', label: 'Config Key / Parameter', required: true, placeholder: 'MAX_POOL_CONNECTIONS=40'},
        {key: 'changeNotes', label: 'Change Reason & Owner', type: 'textarea', placeholder: 'Increased connection pool from 25 to 40 for peak traffic.'},
        {key: 'updatedDate', label: 'Updated Date', type: 'date', defaultValue: todayYmd()},
      ]}
    />
  );
}

function EnvironmentVariableManager() {
  const {showToast} = useApp();
  const {items} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cloud_env_vars');

  const exportRedactedEnv = () => {
    const lines = items.map((it) => {
      const k = String(it.varName || '');
      const v = String(it.varValue || '');
      return `${k}=${isSensitiveVarName(k) ? '[REDACTED]' : v}`;
    });
    downloadText(lines.join('\n'), 'redacted.env', 'text/plain');
    showToast('Exported .env with sensitive keys redacted.', 'success');
  };

  return (
    <B15PrivacyPinGate
      configKey="b22_cloud_envvar_pin"
      label="Environment Variable Manager"
      notice="Masked locally: variables named KEY/TOKEN/SECRET/PASS are masked automatically in tables and redacted on .env export. Never store live production root secrets here."
    >
      <GenericCrudRegister
        store="business"
        kind="b22_cloud_env_vars"
        title="Environment Variable Manager"
        filenamePrefix="env-variables-masked"
        notice="Stores environment variable templates locally with automatic secret-name masking."
        noticeTone="amber"
        headerActions={
          <button type="button" onClick={exportRedactedEnv} className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> Export Redacted .env
          </button>
        }
        fields={[
          {key: 'environment', label: 'Environment', type: 'select', options: ['Development', 'Staging', 'Production']},
          {key: 'varName', label: 'Variable Name', required: true, placeholder: 'LOG_LEVEL'},
          {key: 'varValue', label: 'Value / Placeholder', required: true, placeholder: 'info', maskDisplay: true},
          {key: 'notes', label: 'Description', placeholder: 'Application stdout verbosity level'},
        ]}
        extraBadges={(it) => {
          const masked = maskSecretValue(String(it.varName || ''), String(it.varValue || ''));
          return <span className="font-mono text-[11px] text-slate-500">{masked}</span>;
        }}
      />
    </B15PrivacyPinGate>
  );
}

function InfraConfigComparisonTool() {
  const [leftText, setLeftText] = useState('PORT=8080\nLOG_LEVEL=debug\nWORKERS=2\nCACHE_TTL=60');
  const [rightText, setRightText] = useState('PORT=8080\nLOG_LEVEL=info\nWORKERS=4\nENABLE_TLS=true');

  const diff = useMemo(() => compareConfigTexts(leftText, rightText), [leftText, rightText]);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <label className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 block">
          <span className="font-semibold text-sm block">Baseline / Staging Config</span>
          <textarea rows={6} value={leftText} onChange={(e) => setLeftText(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 block">
          <span className="font-semibold text-sm block">Target / Production Config</span>
          <textarea rows={6} value={rightText} onChange={(e) => setRightText(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold">Line Diff Summary: +{diff.added} added · -{diff.removed} removed</div>
        <div className="font-mono text-[11px] rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
          {diff.lines.map((l, idx) => (
            <div
              key={idx}
              className={`px-3 py-1 ${
                l.type === 'added'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                  : l.type === 'removed'
                    ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                    : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {l.type === 'added' ? '+ ' : l.type === 'removed' ? '- ' : '  '}
              {l.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function IacFileViewer() {
  const [format, setFormat] = useState<'terraform' | 'yaml' | 'dockerfile' | 'json'>('terraform');
  const [code, setCode] = useState(
    'provider "aws" {\n  region = "us-east-1"\n}\n\nresource "aws_s3_bucket" "logs" {\n  bucket = "org-prod-audit-logs"\n}'
  );

  const outline = useMemo(() => inspectIacOutline(code, format), [code, format]);
  const lines = code.split(/\r?\n/);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="terraform">Terraform HCL (.tf)</option>
            <option value="yaml">Kubernetes / YAML</option>
            <option value="dockerfile">Dockerfile</option>
            <option value="json">Cloud Template JSON</option>
          </select>
          <input
            type="file"
            accept=".tf,.yaml,.yml,.json,.dockerfile,Dockerfile,.txt"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setCode(await f.text());
            }}
          />
        </div>
        <textarea rows={6} value={code} onChange={(e) => setCode(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
          <div className="font-semibold">Structural Outline ({outline.items.length} blocks · {outline.lineCount} lines)</div>
          {outline.items.map((it, idx) => (
            <div key={idx} className="font-mono text-[11px] flex justify-between border-b border-slate-100 dark:border-slate-800 py-1">
              <span><strong className="text-blue-600">{it.kind}</strong> {it.name}</span>
              <span className="text-slate-400">L{it.line}</span>
            </div>
          ))}
        </div>
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-4 font-mono text-[11px] overflow-x-auto">
          {lines.map((l, idx) => (
            <div key={idx} className="flex gap-3">
              <span className="text-slate-500 select-none w-8 text-right">{idx + 1}</span>
              <span className="whitespace-pre">{l}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function IacFormatValidator() {
  const [format, setFormat] = useState<'terraform' | 'yaml' | 'dockerfile' | 'json'>('yaml');
  const [code, setCode] = useState(
    'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web-frontend\nspec:\n  replicas: 3'
  );

  const res = useMemo(() => validateIacSyntax(code, format), [code, format]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="SCOPE NOTICE: Performs local client-side syntax and structural validation only. Syntax validity does NOT guarantee cloud provider schema compliance or live deployment readiness."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="yaml">YAML / Kubernetes Manifest</option>
          <option value="json">JSON Cloud Template</option>
          <option value="terraform">Terraform HCL</option>
          <option value="dockerfile">Dockerfile</option>
        </select>
        <textarea rows={7} value={code} onChange={(e) => setCode(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className={`font-semibold text-sm flex items-center gap-1.5 ${res.valid ? 'text-emerald-600' : 'text-rose-600'}`}>
          {res.valid ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {res.valid ? 'Local Syntax Checks Passed' : `Detected ${res.errors.length} Syntax Issue(s)`}
        </div>
        {res.errors.map((e, i) => (
          <div key={i} className="text-rose-600 font-mono">{e}</div>
        ))}
        {res.warnings.map((w, i) => (
          <div key={i} className="text-amber-600 font-mono">{w}</div>
        ))}
      </div>
    </div>
  );
}
