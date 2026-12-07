import React, {useMemo, useState} from 'react';
import {ArrowRight, Download, GitCommit, Plus, Trash2} from 'lucide-react';
import {todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcUptimeMetrics,
  parseCiTestResults,
  summariseResourceMetrics,
  validateAndBumpSemver,
} from './batch22CloudEngines';

export function renderBatch22CloudPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b22-2163') return <DeploymentPipelineDesigner />;
  if (k === 'b22-2164') return <DeploymentReleasePlanner />;
  if (k === 'b22-2165') return <DeploymentChangeLogManager />;
  if (k === 'b22-2166') return <SoftwareReleaseVersionManager />;
  if (k === 'b22-2167') return <BuildHistoryRegister />;
  if (k === 'b22-2168') return <CiTestResultAnalyser />;
  if (k === 'b22-2169') return <DeploymentRollbackPlanner />;
  if (k === 'b22-2170') return <ServerMaintenanceWindowPlanner />;
  if (k === 'b22-2171') return <ServerUptimeDowntimeLogger />;
  if (k === 'b22-2172') return <ServerResourceUsageAnalyser />;
  if (k === 'b22-2173') return <ApplicationLogWorkspace />;
  if (k === 'b22-2174') return <ServerBackupRestorePlanner />;
  if (k === 'b22-2175') return <CloudDevOpsDashboard onOpenTool={onOpenTool} />;
  return null;
}

interface PipelineStage {
  id: string;
  name: string;
  stageType: 'Build' | 'Test' | 'Security Scan' | 'Manual Approval' | 'Deploy' | 'Verify';
  command: string;
  manualGate: boolean;
}

function DeploymentPipelineDesigner() {
  const {showToast} = useApp();
  const [pipelineName, setPipelineName] = useState('web-service-ci-cd');
  const [stages, setStages] = useState<PipelineStage[]>([
    {id: 's1', name: 'Install & Build', stageType: 'Build', command: 'npm ci && npm run build', manualGate: false},
    {id: 's2', name: 'Unit & Lint', stageType: 'Test', command: 'npm run lint && npm test', manualGate: false},
    {id: 's3', name: 'Prod Release Gate', stageType: 'Manual Approval', command: 'Require SRE Lead sign-off', manualGate: true},
    {id: 's4', name: 'Deploy Rolling', stageType: 'Deploy', command: 'kubectl rollout status deploy/web', manualGate: false},
  ]);

  const yamlOut = useMemo(() => {
    const lines = [`name: ${pipelineName}`, 'stages:'];
    for (const s of stages) {
      lines.push(`  - name: "${s.name}"`);
      lines.push(`    type: ${s.stageType}`);
      if (s.manualGate) lines.push('    manual_approval: true');
      lines.push(`    run: "${s.command.replace(/"/g, '\\"')}"`);
    }
    return lines.join('\n');
  }, [pipelineName, stages]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <input type="text" value={pipelineName} onChange={(e) => setPipelineName(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStages([...stages, {id: String(Date.now()), name: 'Post-Deploy Smoke', stageType: 'Verify', command: 'curl -f https://app.local/health', manualGate: false}])}
              className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Stage
            </button>
            <button
              type="button"
              onClick={() => {
                downloadText(yamlOut, `${pipelineName}.yml`, 'text/yaml');
                showToast('Pipeline YAML exported.', 'success');
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Export YAML
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 py-2 overflow-x-auto">
          {stages.map((s, idx) => (
            <React.Fragment key={s.id}>
              <div className="px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 min-w-[140px]">
                <div className="text-[10px] font-mono text-blue-600">{s.stageType}</div>
                <div className="font-semibold">{s.name}</div>
              </div>
              {idx < stages.length - 1 && <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />}
            </React.Fragment>
          ))}
        </div>

        <div className="space-y-2">
          {stages.map((s, idx) => (
            <div key={s.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center border-t border-slate-100 dark:border-slate-800 pt-2">
              <input type="text" value={s.name} onChange={(e) => setStages(stages.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="sm:col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={s.stageType} onChange={(e) => setStages(stages.map((x, i) => (i === idx ? {...x, stageType: e.target.value as PipelineStage['stageType']} : x)))} className="sm:col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Build', 'Test', 'Security Scan', 'Manual Approval', 'Deploy', 'Verify'].map((t) => <option key={t}>{t}</option>)}
              </select>
              <input type="text" value={s.command} onChange={(e) => setStages(stages.map((x, i) => (i === idx ? {...x, command: e.target.value} : x)))} className="sm:col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <label className="sm:col-span-1 flex items-center gap-1">
                <input type="checkbox" checked={s.manualGate} onChange={(e) => setStages(stages.map((x, i) => (i === idx ? {...x, manualGate: e.target.checked} : x)))} />
                <span>Gate</span>
              </label>
              <button type="button" onClick={() => setStages(stages.filter((_, i) => i !== idx))} className="sm:col-span-1 text-rose-600 flex justify-end"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>

      <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-4 font-mono text-[11px] overflow-x-auto">{yamlOut}</pre>
    </div>
  );
}

function DeploymentReleasePlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cloud_releases"
      title="Deployment Release Planner"
      filenamePrefix="deployment-releases"
      notice="Plan software release versions, target environments, release owners, change notes, and CAB approval status."
      noticeTone="blue"
      fields={[
        {key: 'version', label: 'Release Version', required: true, placeholder: 'v2.14.0'},
        {key: 'service', label: 'Application / Service', required: true, placeholder: 'billing-core-api'},
        {key: 'targetEnv', label: 'Target Environment', type: 'select', options: ['Production', 'Staging', 'UAT / QA', 'Canary']},
        {key: 'releaseDate', label: 'Target Release Date', type: 'date', defaultValue: todayYmd()},
        {key: 'owner', label: 'Release Manager', required: true, placeholder: 'R. Kapoor'},
        {key: 'approval', label: 'Approval Status', type: 'select', options: ['Draft', 'Peer Reviewed', 'Approved for Deploy', 'Deployed', 'Aborted']},
        {key: 'releaseNotes', label: 'Release Summary', type: 'textarea'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Planned Releases', value: items.length},
        {label: 'Deployed', value: items.filter((i) => i.approval === 'Deployed').length},
      ]}
    />
  );
}

function DeploymentChangeLogManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cloud_changelogs"
      title="Deployment Change Log Manager"
      filenamePrefix="deployment-changelog"
      notice="Maintain a permanent deployment history of changes, git commit SHAs, affected services, and outcomes."
      noticeTone="slate"
      fields={[
        {key: 'changeRef', label: 'Change Ref', required: true, placeholder: 'CHG-2026-441'},
        {key: 'deployDate', label: 'Deploy Date', type: 'date', defaultValue: todayYmd()},
        {key: 'services', label: 'Affected Services', required: true, placeholder: 'auth-proxy, gateway'},
        {key: 'commitSha', label: 'Revision / Commit Ref', required: true, placeholder: '9f4c2a1e'},
        {key: 'outcome', label: 'Deployment Outcome', type: 'select', options: ['Succeeded', 'Succeeded w/ Hotfix', 'Rolled Back', 'Failed']},
        {key: 'notes', label: 'Summary', type: 'textarea'},
      ]}
    />
  );
}

function SoftwareReleaseVersionManager() {
  const [currentVer, setCurrentVer] = useState('2.14.3');
  const [bumpType, setBumpType] = useState<'major' | 'minor' | 'patch'>('minor');
  const semver = useMemo(() => validateAndBumpSemver(currentVer, bumpType), [currentVer, bumpType]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Current SemVer (MAJOR.MINOR.PATCH)</span>
          <input type="text" value={currentVer} onChange={(e) => setCurrentVer(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Bump Level</span>
          <select value={bumpType} onChange={(e) => setBumpType(e.target.value as 'major' | 'minor' | 'patch')} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="patch">Patch (Bug fixes)</option>
            <option value="minor">Minor (Backwards-compatible feature)</option>
            <option value="major">Major (Breaking API change)</option>
          </select>
        </label>
        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <div className="text-[11px] text-slate-500">Suggested Next Version</div>
          <div className={`font-mono font-bold text-base ${semver.valid ? 'text-blue-600' : 'text-rose-600'}`}>
            {semver.valid ? `v${semver.nextVersion}` : 'Invalid SemVer format'}
          </div>
        </div>
      </div>

      <GenericCrudRegister
        store="business"
        kind="b22_cloud_versions"
        title="Release Version Catalogue"
        filenamePrefix="release-versions"
        fields={[
          {key: 'versionTag', label: 'SemVer Tag', required: true, placeholder: '2.15.0'},
          {key: 'component', label: 'Component / Repo', required: true, placeholder: 'core-backend'},
          {key: 'releaseDate', label: 'Release Date', type: 'date', defaultValue: todayYmd()},
          {key: 'environment', label: 'Promoted Environment', type: 'select', options: ['Development', 'Staging', 'Production']},
          {key: 'changelog', label: 'Changelog Highlights', type: 'textarea', required: true},
        ]}
        validateBeforeSave={(draft) => {
          const chk = validateAndBumpSemver(String(draft.versionTag || ''), 'patch');
          if (!chk.valid) return 'Version Tag must follow Semantic Versioning (e.g. 2.15.0 or v2.15.0).';
          return null;
        }}
      />
    </div>
  );
}

function BuildHistoryRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cloud_builds"
      title="Application Build History Register"
      filenamePrefix="build-history"
      notice="Record CI build numbers, source commit revisions, target environments, artifact digests, and pass/fail results."
      noticeTone="slate"
      fields={[
        {key: 'buildId', label: 'Build #', required: true, placeholder: 'BLD-2026-1904'},
        {key: 'commitRef', label: 'Git Revision / Branch', required: true, placeholder: 'main@7c1e90d'},
        {key: 'environment', label: 'Target Env', type: 'select', options: ['CI / Preview', 'Staging', 'Production']},
        {key: 'result', label: 'Build Result', type: 'select', options: ['Passed', 'Failed', 'Cancelled']},
        {key: 'artefactRef', label: 'Artefact / Image Ref', placeholder: 'ghcr.io/org/api:2.14.3'},
        {key: 'timestamp', label: 'Timestamp', defaultValue: `${todayYmd()} 09:00 UTC`},
      ]}
      summaryMetrics={(items) => [
        {label: 'Total Builds', value: items.length},
        {label: 'Passed', value: items.filter((i) => i.result === 'Passed').length},
        {label: 'Failed', value: items.filter((i) => i.result === 'Failed').length},
      ]}
    />
  );
}

function CiTestResultAnalyser() {
  const [raw, setRaw] = useState('<testsuite name="api-unit" tests="128" failures="3" errors="1" skipped="4" />');
  const summary = useMemo(() => parseCiTestResults(raw), [raw]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <span className="font-semibold text-sm block">Paste JUnit XML, JSON Summary, or Line-Based Test Output</span>
        <textarea rows={5} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        {[
          {label: 'Total Tests', value: summary.total},
          {label: 'Passed', value: summary.passed},
          {label: 'Failed', value: summary.failed},
          {label: 'Errored', value: summary.errored},
          {label: 'Skipped', value: summary.skipped},
          {label: 'Pass Rate', value: `${summary.passRatePct}%`},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart
          data={[
            {label: 'Passed', value: summary.passed, color: '#059669'},
            {label: 'Failed', value: summary.failed, color: '#dc2626'},
            {label: 'Errored', value: summary.errored, color: '#9333ea'},
            {label: 'Skipped', value: summary.skipped, color: '#64748b'},
          ]}
          unit="tests"
        />
      </div>
    </div>
  );
}

function DeploymentRollbackPlanner() {
  const {showToast} = useApp();
  const [releaseRef, setReleaseRef] = useState('v2.15.0-rc1');
  const [prevStable, setPrevStable] = useState('v2.14.3');
  const [backupRef, setBackupRef] = useState('pg-snap-20261207-predeploy');
  const [prereqs, setPrereqs] = useState('Confirm DB schema migration is backwards-compatible or execute down-migration script.');
  const [stepsRaw, setStepsRaw] = useState(
    '1. Announce rollback in #ops-incidents\n2. Re-deploy artefact tag v2.14.3 on prod cluster\n3. Verify /health and error rate < 0.2% for 15 minutes'
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="DOCUMENTATION ONLY: Prepares manual rollback procedures, backup checkpoints, and post-rollback verification steps. NEVER executes live or automated rollbacks against production systems."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 block">
            <span className="font-medium text-slate-500">Current Release Ref</span>
            <input type="text" value={releaseRef} onChange={(e) => setReleaseRef(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-500">Previous Known-Good Version</span>
            <input type="text" value={prevStable} onChange={(e) => setPrevStable(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-500">Pre-Deploy Snapshot / Backup Ref</span>
            <input type="text" value={backupRef} onChange={(e) => setBackupRef(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Prerequisites & Compatibility Checks</span>
          <textarea rows={2} value={prereqs} onChange={(e) => setPrereqs(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Manual Recovery & Verification Steps</span>
          <textarea rows={4} value={stepsRaw} onChange={(e) => setStepsRaw(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <button
          type="button"
          onClick={async () => {
            const bytes = await generateStructuredPdf(
              `Manual Deployment Rollback Runbook (${releaseRef} -> ${prevStable})`,
              `Documentation only · Backup Ref: ${backupRef}`,
              [
                {heading: 'Prerequisites', lines: [prereqs]},
                {heading: 'Manual Recovery & Verification Checklist', lines: stepsRaw.split(/\r?\n/).filter(Boolean)},
              ]
            );
            downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `rollback-plan-${releaseRef}.pdf`);
            showToast('Rollback plan PDF exported.', 'success');
          }}
          className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
        >
          <Download className="w-3.5 h-3.5" /> Export Rollback Plan PDF
        </button>
      </div>
    </div>
  );
}

function ServerMaintenanceWindowPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cloud_maintenance"
      title="Server Maintenance Window Planner"
      filenamePrefix="server-maintenance-windows"
      notice="Schedule maintenance windows with automatic time-overlap detection for the same host/cluster."
      noticeTone="blue"
      fields={[
        {key: 'windowRef', label: 'Window Ref', required: true, placeholder: 'MNT-2026-12A'},
        {key: 'serverTarget', label: 'Affected Server / Cluster', required: true, placeholder: 'prod-k8s-eu-01'},
        {key: 'maintDate', label: 'Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'startTime', label: 'Start Time (UTC)', type: 'time', required: true, defaultValue: '02:00'},
        {key: 'endTime', label: 'End Time (UTC)', type: 'time', required: true, defaultValue: '04:00'},
        {key: 'status', label: 'Approval & Status', type: 'select', options: ['Planned', 'Approved', 'In Progress', 'Completed', 'Deferred']},
        {key: 'plan', label: 'Maintenance Scope', type: 'textarea', placeholder: 'Kernel security upgrade & node drain'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const s = String(draft.startTime || '');
        const e = String(draft.endTime || '');
        if (s && e && e <= s) return 'End Time must be later than Start Time.';
        const conflict = existing.find(
          (x) =>
            String(x.serverTarget || '').trim().toLowerCase() === String(draft.serverTarget || '').trim().toLowerCase() &&
            String(x.maintDate) === String(draft.maintDate) &&
            String(x.startTime) < e &&
            s < String(x.endTime)
        );
        if (conflict) return `Conflicting window ${String(conflict.windowRef)} already scheduled for ${String(draft.serverTarget)}.`;
        return null;
      }}
    />
  );
}

function ServerUptimeDowntimeLogger() {
  const [periodDays, setPeriodDays] = useState(30);
  const [downtimeMin, setDowntimeMin] = useState(22);
  const [slaTargetPct, setSlaTargetPct] = useState(99.9);

  const metrics = useMemo(() => calcUptimeMetrics(periodDays, downtimeMin, slaTargetPct), [periodDays, downtimeMin, slaTargetPct]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Reporting Period (Days)</span>
          <input type="number" min={1} value={periodDays} onChange={(e) => setPeriodDays(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Logged Downtime (Minutes)</span>
          <input type="number" min={0} step="0.5" value={downtimeMin} onChange={(e) => setDowntimeMin(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Target Availability SLA (%)</span>
          <input type="number" step="0.01" max={100} value={slaTargetPct} onChange={(e) => setSlaTargetPct(Number(e.target.value) || 99.9)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className={`text-xl font-bold font-mono ${metrics.slaBreached ? 'text-rose-600' : 'text-emerald-600'}`}>
            {metrics.availabilityPct}%
          </div>
          <div className="text-[11px] text-slate-500">Calculated Availability</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold">{metrics.slaBreached ? 'SLA Breached' : 'Within SLA'}</div>
          <div className="text-[11px] text-slate-500">Target {slaTargetPct}%</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{metrics.maxAllowedDown} min</div>
          <div className="text-[11px] text-slate-500">Max Allowed Downtime</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{metrics.uptimeMinutes} min</div>
          <div className="text-[11px] text-slate-500">Total Uptime Minutes</div>
        </div>
      </div>

      <GenericCrudRegister
        store="business"
        kind="b22_cloud_outages"
        title="Outage & Downtime Event Log"
        filenamePrefix="uptime-downtime-log"
        fields={[
          {key: 'service', label: 'Host / Service', required: true, placeholder: 'api-gateway-prod'},
          {key: 'outageDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'durationMin', label: 'Downtime (min)', type: 'number', required: true, defaultValue: 10},
          {key: 'cause', label: 'Root Cause', placeholder: 'BGP route flap / TLS reload timeout'},
        ]}
      />
    </div>
  );
}

function ServerResourceUsageAnalyser() {
  const [metricLabel, setMetricLabel] = useState('CPU Utilisation (%)');
  const [threshold, setThreshold] = useState(80);
  const [samplesRaw, setSamplesRaw] = useState('42, 48, 55, 76, 84, 91, 88, 63, 52, 49, 71, 82');

  const nums = useMemo(
    () =>
      samplesRaw
        .split(/[\s,;]+/)
        .filter(Boolean)
        .map(Number)
        .filter((n) => Number.isFinite(n)),
    [samplesRaw]
  );

  const stats = useMemo(() => summariseResourceMetrics(nums, threshold), [nums, threshold]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Metric Name</span>
          <input type="text" value={metricLabel} onChange={(e) => setMetricLabel(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Alert Threshold</span>
          <input type="number" value={threshold} onChange={(e) => setThreshold(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Paste Numeric Samples</span>
          <input type="text" value={samplesRaw} onChange={(e) => setSamplesRaw(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        {[
          {label: 'Samples', value: stats.count},
          {label: 'Average', value: stats.avg},
          {label: 'Minimum', value: stats.min},
          {label: 'Maximum', value: stats.max},
          {label: 'P95', value: stats.p95},
          {label: `> ${threshold} Breaches`, value: stats.breaches},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>

      {nums.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <MiniBarSvgChart data={nums.slice(0, 16).map((v, i) => ({label: `Sample #${i + 1}`, value: v, color: v > threshold ? '#dc2626' : '#2563eb'}))} />
        </div>
      )}
    </div>
  );
}

function ApplicationLogWorkspace() {
  const [raw, setRaw] = useState(
    '2026-12-07T09:00:01Z INFO Listening on port 3000\n' +
      '2026-12-07T09:02:14Z ERROR DB connection pool exhausted\n' +
      '2026-12-07T09:02:28Z WARN Retry attempt 1 for /api/orders\n' +
      '2026-12-07T09:03:02Z ERROR DB connection pool exhausted\n' +
      '2026-12-07T09:04:10Z ERROR Upstream timeout from payment-svc'
  );
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const parsed = useMemo(() => {
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const freq = new Map<string, number>();
    const rows = lines.map((l, idx) => {
      const level = /\b(ERROR|FATAL)\b/i.test(l) ? 'ERROR' : /\bWARN\b/i.test(l) ? 'WARN' : 'INFO';
      const msg = l.replace(/^\S+\s+(INFO|WARN|ERROR|FATAL)\s*/i, '');
      if (level === 'ERROR') freq.set(msg, (freq.get(msg) || 0) + 1);
      return {idx: idx + 1, level, raw: l, msg};
    });
    const topErrors = Array.from(freq.entries()).sort((a, b) => b[1] - a[1]);
    return {rows, topErrors};
  }, [raw]);

  const filtered = parsed.rows.filter((r) => {
    if (levelFilter !== 'ALL' && r.level !== levelFilter) return false;
    if (search.trim() && !r.raw.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <textarea rows={5} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="flex flex-wrap gap-2 items-center">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter logs..." className="flex-1 min-w-[180px] h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['ALL', 'ERROR', 'WARN', 'INFO'].map((lv) => <option key={lv}>{lv}</option>)}
          </select>
          <button type="button" onClick={() => downloadText(filtered.map((f) => f.raw).join('\n'), 'filtered-app-logs.log')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
            <Download className="w-3.5 h-3.5" /> Export Subset
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Top Repeated Errors</div>
          {parsed.topErrors.length === 0 ? (
            <div className="text-slate-500">No ERROR entries detected.</div>
          ) : (
            parsed.topErrors.map(([msg, count]) => (
              <div key={msg} className="flex justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-1">
                <span className="font-mono text-[11px] truncate">{msg}</span>
                <span className="font-mono font-bold text-rose-600">x{count}</span>
              </div>
            ))
          )}
        </div>
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <div className="font-semibold mb-1">Matched Lines ({filtered.length})</div>
          {filtered.map((r) => (
            <div key={r.idx} className="font-mono text-[11px] p-1.5 rounded bg-slate-50 dark:bg-slate-950">{r.raw}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ServerBackupRestorePlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cloud_backups"
      title="Server Backup & Restore Planner"
      filenamePrefix="server-backup-plans"
      notice="Document server backup schedules, retention windows, restore points, recovery procedures, and restore-test verification."
      noticeTone="slate"
      fields={[
        {key: 'jobId', label: 'Backup Job Ref', required: true, placeholder: 'PG-PROD-HOURLY'},
        {key: 'targetHost', label: 'Server / Database', required: true, placeholder: 'db-primary-01'},
        {key: 'schedule', label: 'Schedule / Retention', required: true, placeholder: 'Daily 01:00 UTC / 30 days'},
        {key: 'lastRestoreTest', label: 'Last Restore Drill Date', type: 'date', defaultValue: todayYmd()},
        {key: 'drillOutcome', label: 'Restore Drill Result', type: 'select', options: ['Verified Pass', 'Partial Pass', 'Failed - Needs Fix', 'Not Tested']},
        {key: 'recoverySteps', label: 'Recovery Runbook Steps', type: 'textarea', required: true},
      ]}
    />
  );
}

const CLOUD_SHORTCUTS = [
  ['b22-2151-cloud-account-inventory-manager', '#2151 Cloud Accounts'],
  ['b22-2152-cloud-resource-inventory-manager', '#2152 Cloud Resources'],
  ['b22-2153-cloud-resource-tagging-planner', '#2153 Tagging Audit'],
  ['b22-2154-cloud-cost-allocation-worksheet', '#2154 Cost Allocation'],
  ['b22-2155-cloud-cost-comparison-analyser', '#2155 Cost Comparison'],
  ['b22-2156-cloud-budget-and-spending-alert-planner', '#2156 Cloud Budgets'],
  ['b22-2157-cloud-infrastructure-architecture-diagrammer', '#2157 Architecture SVG'],
  ['b22-2158-infrastructure-environment-configuration-manager', '#2158 Env Configs'],
  ['b22-2159-environment-variable-manager', '#2159 Env Vars (Masked)'],
  ['b22-2160-infrastructure-configuration-comparison-tool', '#2160 Config Diff'],
  ['b22-2161-infrastructure-as-code-file-viewer', '#2161 IaC File Viewer'],
  ['b22-2162-infrastructure-as-code-format-validator', '#2162 IaC Validator'],
  ['b22-2163-deployment-pipeline-designer', '#2163 Pipeline Designer'],
  ['b22-2164-deployment-release-planner', '#2164 Release Planner'],
  ['b22-2165-deployment-change-log-manager', '#2165 Change Logs'],
  ['b22-2166-software-release-version-manager', '#2166 SemVer Manager'],
  ['b22-2167-application-build-history-register', '#2167 Build History'],
  ['b22-2168-continuous-integration-test-result-analyser', '#2168 CI Test Analyser'],
  ['b22-2169-deployment-rollback-planner', '#2169 Rollback Plans'],
  ['b22-2170-server-maintenance-window-planner', '#2170 Maint Windows'],
  ['b22-2171-server-uptime-and-downtime-logger', '#2171 Uptime Logger'],
  ['b22-2172-server-resource-usage-report-analyser', '#2172 Resource Metrics'],
  ['b22-2173-application-log-management-workspace', '#2173 App Logs'],
  ['b22-2174-server-backup-and-restore-planner', '#2174 Backup & Restore'],
] as const;

function CloudDevOpsDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: accounts} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cloud_accounts');
  const {items: resources} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cloud_resources');
  const {items: budgets} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cloud_budgets');
  const {items: releases} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cloud_releases');
  const {items: builds} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cloud_builds');
  const {items: backups} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cloud_backups');

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-center gap-2 text-slate-600 dark:text-slate-300">
        <GitCommit className="w-4 h-4 text-blue-600" />
        <span>Offline Cloud, DevOps & Infrastructure Operations hub. Secrets, passwords, and API tokens are masked/blocked locally.</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          {label: 'Cloud Accounts', value: accounts.length},
          {label: 'Cloud Resources', value: resources.length},
          {label: 'Tracked Budgets', value: budgets.length},
          {label: 'Planned Releases', value: releases.length},
          {label: 'Recorded Builds', value: builds.length},
          {label: 'Backup Plans', value: backups.length},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-xl font-bold font-mono">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold text-sm">Quick Launch — Suite 86 Cloud, DevOps & Server Management (#2151–#2174)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {CLOUD_SHORTCUTS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onOpenTool?.(id)}
              className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
