import React, {useMemo, useState} from 'react';
import {AlertTriangle, CheckCircle2, FileCheck2, ShieldAlert} from 'lucide-react';
import {todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {fetchWithTimeout, type ToolComponentProps} from '../../utils/toolHelpers';
import {useApp} from '../../storage/settingsContext';
import {
  auditSecurityConfig,
  calcCvss31Base,
  correlateSecurityEvents,
  inspectSecurityHeaders,
  parsePemCertificate,
  parseSecurityLogs,
  type Cvss31Input,
} from './batch22CyberEngines';

export function renderBatch22CyberPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b22-2139') return <EventCorrelationWorkspace />;
  if (k === 'b22-2140') return <SecurityAlertTriage />;
  if (k === 'b22-2141') return <VulnerabilityAssessmentRegister />;
  if (k === 'b22-2142') return <CvssScoreCalculator />;
  if (k === 'b22-2143') return <SecurityPatchPlanner />;
  if (k === 'b22-2144') return <SecurityConfigChecklistAuditor />;
  if (k === 'b22-2145') return <WebsiteSecurityHeaderInspector />;
  if (k === 'b22-2146') return <TlsCertificateViewer />;
  if (k === 'b22-2147') return <FileIntegrityHashMonitor />;
  if (k === 'b22-2148') return <BackupSecurityVerificationRegister />;
  if (k === 'b22-2149') return <SecurityRemediationTracker />;
  if (k === 'b22-2150') return <CybersecurityDashboard onOpenTool={onOpenTool} />;
  return null;
}

function EventCorrelationWorkspace() {
  const [rawLogs, setRawLogs] = useState(
    '2026-12-07T08:14:11Z WARN 203.0.113.45 nginx 404 probe /wp-login.php\n' +
      '2026-12-07T08:14:25Z ERROR 203.0.113.45 sshd Failed password for admin\n' +
      '2026-12-07T08:14:40Z ERROR 203.0.113.45 sshd Failed password for root\n' +
      '2026-12-07T08:15:05Z INFO 10.20.1.15 app Health check ok'
  );
  const [windowSeconds, setWindowSeconds] = useState(120);
  const [minEvents, setMinEvents] = useState(2);

  const groups = useMemo(() => {
    const parsed = parseSecurityLogs(rawLogs);
    return correlateSecurityEvents(parsed, windowSeconds, minEvents);
  }, [rawLogs, windowSeconds, minEvents]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="ANALYST AID ONLY: Groups events sharing sources within configurable time windows to surface candidate relationships. Does NOT provide automated threat confirmation or intrusion attribution."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 block">
            <span className="font-medium text-slate-600 dark:text-slate-400">Correlation Time Window (seconds)</span>
            <input type="number" min={1} value={windowSeconds} onChange={(e) => setWindowSeconds(Number(e.target.value) || 60)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-600 dark:text-slate-400">Minimum Events per Cluster</span>
            <input type="number" min={2} value={minEvents} onChange={(e) => setMinEvents(Number(e.target.value) || 2)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        <textarea rows={5} value={rawLogs} onChange={(e) => setRawLogs(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>

      <div className="space-y-2.5">
        {groups.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-slate-500 text-center">
            No candidate clusters met threshold within {windowSeconds}s.
          </div>
        ) : (
          groups.map((g, i) => (
            <div key={`${g.key}-${i}`} className="rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="font-semibold text-sm flex items-center justify-between">
                <span>Source Cluster: <code className="font-mono text-blue-600">{g.key}</code></span>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200">
                  {g.count} events
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-400">{g.note}</p>
              <div className="space-y-1 font-mono text-[11px] bg-slate-50 dark:bg-slate-950 p-2.5 rounded">
                {g.events.map((ev) => (
                  <div key={ev.index}>{ev.timestamp} [{ev.severity}] {ev.message}</div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function SecurityAlertTriage() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_sec_alerts"
      title="Security Alert Triage Manager"
      filenamePrefix="sec-alert-triage"
      notice="Log SIEM/EDR/WAF alerts, severity, affected hosts, assigned analysts, investigation verdicts, and closures."
      noticeTone="amber"
      fields={[
        {key: 'alertId', label: 'Alert ID', required: true, placeholder: 'ALT-8821'},
        {key: 'source', label: 'Detection Source', required: true, placeholder: 'WAF / Auth Gateway'},
        {key: 'affectedAsset', label: 'Affected Asset', required: true, placeholder: 'SRV-PROD-AUTH-01'},
        {key: 'severity', label: 'Severity', type: 'select', options: ['Critical', 'High', 'Medium', 'Low', 'Informational']},
        {key: 'analyst', label: 'Assigned Analyst', placeholder: 'A. Verma'},
        {key: 'status', label: 'Triage Status', type: 'select', options: ['New', 'Investigating', 'Escalated to Incident', 'True Positive - Resolved', 'False Positive - Tuned']},
        {key: 'resolutionNotes', label: 'Triage & Investigation Notes', type: 'textarea', placeholder: 'Verified legitimate scanner IP from approved pentest window.'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Total Alerts', value: items.length},
        {label: 'Open / Investigating', value: items.filter((i) => ['New', 'Investigating', 'Escalated to Incident'].includes(String(i.status))).length},
        {label: 'Critical / High', value: items.filter((i) => ['Critical', 'High'].includes(String(i.severity))).length},
      ]}
    />
  );
}

function VulnerabilityAssessmentRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_sec_vulns"
      title="Vulnerability Assessment Register"
      filenamePrefix="sec-vuln-register"
      notice="Stores findings exclusively from authorised vulnerability scans or approved internal reviews. Assign remediation owners and due dates."
      noticeTone="blue"
      fields={[
        {key: 'vulnRef', label: 'Finding Ref', required: true, placeholder: 'VULN-2026-031'},
        {key: 'cveId', label: 'CVE / Advisory Ref', placeholder: 'CVE-2025-XXXXX'},
        {key: 'affectedAsset', label: 'Affected System', required: true, placeholder: 'EDGE-PROXY-02'},
        {key: 'severity', label: 'Severity', type: 'select', options: ['Critical', 'High', 'Medium', 'Low']},
        {key: 'cvssScore', label: 'CVSS v3.1 Score', type: 'number', defaultValue: 7.5},
        {key: 'owner', label: 'Remediation Owner', required: true, placeholder: 'Infra Ops'},
        {key: 'status', label: 'Remediation Status', type: 'select', options: ['Open', 'Patch Scheduled', 'Mitigated', 'Verified Fixed', 'Accepted Risk']},
        {key: 'notes', label: 'Verification & Remediation Plan', type: 'textarea'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Tracked Findings', value: items.length},
        {label: 'Open Critical/High', value: items.filter((i) => ['Open', 'Patch Scheduled'].includes(String(i.status)) && ['Critical', 'High'].includes(String(i.severity))).length},
        {label: 'Verified Fixed', value: items.filter((i) => i.status === 'Verified Fixed').length},
      ]}
    />
  );
}

function CvssScoreCalculator() {
  const [vec, setVec] = useState<Cvss31Input>({AV: 'N', AC: 'L', PR: 'N', UI: 'N', S: 'U', C: 'H', I: 'H', A: 'H'});
  const res = useMemo(() => calcCvss31Base(vec), [vec]);

  const metrics: Array<{key: keyof Cvss31Input; label: string; opts: Array<[string, string]>}> = [
    {key: 'AV', label: 'Attack Vector (AV)', opts: [['N', 'Network (N)'], ['A', 'Adjacent (A)'], ['L', 'Local (L)'], ['P', 'Physical (P)']]},
    {key: 'AC', label: 'Attack Complexity (AC)', opts: [['L', 'Low (L)'], ['H', 'High (H)']]},
    {key: 'PR', label: 'Privileges Required (PR)', opts: [['N', 'None (N)'], ['L', 'Low (L)'], ['H', 'High (H)']]},
    {key: 'UI', label: 'User Interaction (UI)', opts: [['N', 'None (N)'], ['R', 'Required (R)']]},
    {key: 'S', label: 'Scope (S)', opts: [['U', 'Unchanged (U)'], ['C', 'Changed (C)']]},
    {key: 'C', label: 'Confidentiality (C)', opts: [['N', 'None (N)'], ['L', 'Low (L)'], ['H', 'High (H)']]},
    {key: 'I', label: 'Integrity (I)', opts: [['N', 'None (N)'], ['L', 'Low (L)'], ['H', 'High (H)']]},
    {key: 'A', label: 'Availability (A)', opts: [['N', 'None (N)'], ['L', 'Low (L)'], ['H', 'High (H)']]},
  ];

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={res.assumptions} tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {metrics.map((m) => (
          <label key={m.key} className="space-y-1 block">
            <span className="font-medium text-slate-600 dark:text-slate-400">{m.label}</span>
            <select
              value={vec[m.key]}
              onChange={(e) => setVec({...vec, [m.key]: e.target.value as never})}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {m.opts.map(([val, text]) => (
                <option key={val} value={val}>{text}</option>
              ))}
            </select>
          </label>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-slate-500">CVSS v3.1 Base Score & Severity</div>
          <div className="text-2xl font-bold font-mono text-blue-600">
            {res.baseScore.toFixed(1)} <span className="text-base font-sans text-slate-800 dark:text-slate-100">({res.severity})</span>
          </div>
          <div className="font-mono text-[11px] text-slate-500 mt-1">{res.vector}</div>
        </div>
        <div className="flex gap-4 text-right">
          <div>
            <div className="text-slate-500">Impact Subscore</div>
            <div className="font-mono font-bold text-base">{res.impactScore}</div>
          </div>
          <div>
            <div className="text-slate-500">Exploitability</div>
            <div className="font-mono font-bold text-base">{res.exploitabilityScore}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SecurityPatchPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_sec_patches"
      title="Security Patch Management Planner"
      filenamePrefix="sec-patch-plan"
      notice="Plan authorised OS/runtime security updates, staging test validation, maintenance windows, and completion records."
      noticeTone="slate"
      fields={[
        {key: 'patchRef', label: 'Patch / Advisory Ref', required: true, placeholder: 'PTCH-2026-12-OPENSSL'},
        {key: 'affectedSystems', label: 'Affected Systems', required: true, placeholder: 'All Ubuntu 24.04 Prod Nodes'},
        {key: 'targetVersion', label: 'Target Package / Version', required: true, placeholder: 'openssl 3.0.13-0ubuntu3.5'},
        {key: 'maintenanceDate', label: 'Maintenance Date', type: 'date', defaultValue: todayYmd()},
        {key: 'stagingTested', label: 'Staging Test Passed?', type: 'checkbox', defaultValue: false},
        {key: 'status', label: 'Rollout Status', type: 'select', options: ['Planned', 'Staging Test', 'Approved Window', 'Deployed - Verified', 'Deferred']},
        {key: 'deploymentNotes', label: 'Rollout & Rollback Plan', type: 'textarea', placeholder: 'Snapshot root volume before unattended-upgrade.'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Patch Plans', value: items.length},
        {label: 'Deployed & Verified', value: items.filter((i) => i.status === 'Deployed - Verified').length},
        {label: 'Staging Tested', value: items.filter((i) => Boolean(i.stagingTested)).length},
      ]}
    />
  );
}

function SecurityConfigChecklistAuditor() {
  const [baseline, setBaseline] = useState(
    'PermitRootLogin=no\nPasswordAuthentication=no\nX11Forwarding=no\nMaxAuthTries=3\nProtocol=2\nTLSMinVersion=1.2'
  );
  const [candidate, setCandidate] = useState(
    'PermitRootLogin=no\nPasswordAuthentication=yes\nX11Forwarding=no\nMaxAuthTries=6\nProtocol=2'
  );

  const findings = useMemo(() => auditSecurityConfig(baseline, candidate), [baseline, candidate]);
  const passCount = findings.filter((f) => f.status === 'PASS').length;
  const driftCount = findings.filter((f) => f.status !== 'PASS').length;

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <label className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 block">
          <span className="font-semibold text-sm block">Hardened Baseline Settings (JSON or key=value)</span>
          <textarea rows={7} value={baseline} onChange={(e) => setBaseline(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 block">
          <span className="font-semibold text-sm block">Target System Config Snapshot (JSON or key=value)</span>
          <textarea rows={7} value={candidate} onChange={(e) => setCandidate(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto space-y-2">
        <div className="font-semibold">Audit Result: {passCount} Passed · {driftCount} Drift / Missing</div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3">Setting Key</th>
              <th className="py-2 pr-3">Expected Baseline</th>
              <th className="py-2 pr-3">Target Value</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
            {findings.map((f) => (
              <tr key={f.key}>
                <td className="py-2 pr-3 font-medium">{f.key}</td>
                <td className="py-2 pr-3">{f.expected}</td>
                <td className="py-2 pr-3">{f.actual}</td>
                <td className={`py-2 font-bold ${f.status === 'PASS' ? 'text-emerald-600' : 'text-rose-600'}`}>{f.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function WebsiteSecurityHeaderInspector() {
  const {showToast} = useApp();
  const [url, setUrl] = useState('https://example.com');
  const [rawHeaders, setRawHeaders] = useState(
    'Content-Security-Policy: default-src \'self\'\n' +
      'Strict-Transport-Security: max-age=31536000; includeSubDomains\n' +
      'X-Content-Type-Options: nosniff\n' +
      'Referrer-Policy: strict-origin-when-cross-origin'
  );
  const [fetchStatus, setFetchStatus] = useState('');
  const [loading, setLoading] = useState(false);

  const report = useMemo(() => inspectSecurityHeaders(rawHeaders), [rawHeaders]);

  const handleFetch = async () => {
    setLoading(true);
    setFetchStatus('');
    try {
      const res = await fetchWithTimeout(url.trim(), {method: 'GET'}, 8000);
      const lines: string[] = [];
      res.headers.forEach((v, k) => lines.push(`${k}: ${v}`));
      if (lines.length === 0) {
        setFetchStatus('Response succeeded, but browser CORS policy exposed zero readable headers. Paste output of `curl -I <url>` below for full inspection.');
      } else {
        setRawHeaders(lines.join('\n'));
        setFetchStatus(`Fetched ${lines.length} CORS-exposed header(s) (HTTP ${res.status}). Note: headers hidden by Access-Control-Expose-Headers will not appear in browser fetches.`);
      }
      showToast('Header inspection updated.', 'success');
    } catch (err) {
      setFetchStatus(`Live browser fetch blocked/failed (${err instanceof Error ? err.message : 'CORS / network error'}). Paste raw HTTP headers from curl -I below to inspect offline.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="BROWSER & AUDIT LIMITATION: Browser CORS policies often restrict reading target headers directly; use manual raw header paste (e.g. from curl -I) when needed. Header presence does NOT represent a complete security audit."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-authorised-site.example" className="flex-1 min-w-[220px] h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" disabled={loading} onClick={() => void handleFetch()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
            {loading ? 'Fetching...' : 'Fetch Authorised URL'}
          </button>
        </div>
        {fetchStatus && <div className="text-slate-600 dark:text-slate-300">{fetchStatus}</div>}
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Raw HTTP Response Headers (Manual Paste or Fetched)</span>
          <textarea rows={5} value={rawHeaders} onChange={(e) => setRawHeaders(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        {report.map((r) => (
          <div key={r.header} className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2 last:border-b-0">
            <div>
              <div className="font-semibold flex items-center gap-1.5">
                {r.present ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-amber-600" />}
                {r.header}
              </div>
              <div className="text-[11px] text-slate-500">{r.guidance}</div>
            </div>
            <div className="font-mono text-[11px] max-w-md break-all text-right">
              {r.present ? r.value : <span className="text-amber-600 font-semibold">Not detected</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function TlsCertificateViewer() {
  const [pem, setPem] = useState('');
  const parsed = useMemo(() => (pem.trim() ? parsePemCertificate(pem) : null), [pem]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="BROWSER TLS API LIMITATION: Standard web browsers cannot read raw TLS handshake certificate chains from external servers via JavaScript. Paste an exported PEM / Base64 DER X.509 certificate below (e.g. from openssl s_client or your CDN console) to inspect validity dates, serial number, and DN attributes locally."
        tone="blue"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-sm">Paste X.509 PEM / Base64 Certificate</span>
          <input
            type="file"
            accept=".pem,.crt,.cer,.txt"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setPem(await f.text());
            }}
          />
        </div>
        <textarea
          rows={6}
          value={pem}
          onChange={(e) => setPem(e.target.value)}
          placeholder={'-----BEGIN CERTIFICATE-----\nMIID...\n-----END CERTIFICATE-----'}
          className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
        />
      </div>

      {parsed && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          {parsed.error ? (
            <div className="text-rose-600">{parsed.error}</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><span className="text-slate-500 block">Serial Number (Hex)</span><span className="font-mono break-all">{parsed.serialHex}</span></div>
              <div>
                <span className="text-slate-500 block">Validity Status</span>
                <span className={`font-bold ${parsed.expired ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {parsed.notAfterIso ? (parsed.expired ? 'EXPIRED' : `Valid (${parsed.daysRemaining} days left)`) : 'Parsed (check dates)'}
                </span>
              </div>
              <div><span className="text-slate-500 block">Valid From (Not Before)</span><span className="font-mono">{parsed.notBeforeIso || '—'}</span></div>
              <div><span className="text-slate-500 block">Valid To (Not After)</span><span className="font-mono">{parsed.notAfterIso || '—'}</span></div>
              <div className="sm:col-span-2">
                <span className="text-slate-500 block">Extracted Issuer / Subject / SAN Strings</span>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {parsed.dnStrings.map((s) => (
                    <span key={s} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px]">{s}</span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface BaselineHashRecord {
  id: string;
  kind: string;
  fileName: string;
  algorithm: 'SHA-256' | 'SHA-384' | 'SHA-512';
  digestHex: string;
  recordedAt: string;
}

function FileIntegrityHashMonitor() {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<BaselineHashRecord>('business', 'b22_sec_file_hashes');
  const [algo, setAlgo] = useState<'SHA-256' | 'SHA-384' | 'SHA-512'>('SHA-256');
  const [lastCheck, setLastCheck] = useState<{fileName: string; digest: string; matchStatus: string} | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>, saveBaseline: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const hashBuf = await crypto.subtle.digest(algo, buf);
    const hex = Array.from(new Uint8Array(hashBuf), (b) => b.toString(16).padStart(2, '0')).join('');
    const existing = items.find((i) => i.fileName === file.name && i.algorithm === algo);
    let matchStatus = 'No baseline saved for this filename/algorithm yet';
    if (existing) {
      matchStatus = existing.digestHex === hex ? 'MATCHES BASELINE' : 'CHANGED — HASH MISMATCH';
    }
    setLastCheck({fileName: file.name, digest: hex, matchStatus});
    if (saveBaseline) {
      await saveItem({id: existing?.id, fileName: file.name, algorithm: algo, digestHex: hex, recordedAt: new Date().toISOString()});
      showToast(`Baseline ${algo} saved for ${file.name}.`, 'success');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="LIMITATION NOTICE: Client-side WebCrypto file hashing verifies changes against locally stored baselines only. It does NOT provide runtime kernel integrity protection or defence against a compromised OS."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap gap-3 items-center">
          <select value={algo} onChange={(e) => setAlgo(e.target.value as 'SHA-256' | 'SHA-384' | 'SHA-512')} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value="SHA-256">SHA-256</option>
            <option value="SHA-384">SHA-384</option>
            <option value="SHA-512">SHA-512</option>
          </select>
          <label className="px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
            <FileCheck2 className="w-4 h-4" /> Record Baseline File Hash
            <input type="file" className="hidden" onChange={(e) => void handleFile(e, true)} />
          </label>
          <label className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer inline-flex items-center gap-1.5">
            Verify File Against Baseline
            <input type="file" className="hidden" onChange={(e) => void handleFile(e, false)} />
          </label>
        </div>

        {lastCheck && (
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold">{lastCheck.fileName} — <span className={lastCheck.matchStatus.includes('MISMATCH') ? 'text-rose-600' : lastCheck.matchStatus.includes('MATCHES') ? 'text-emerald-600' : 'text-amber-600'}>{lastCheck.matchStatus}</span></div>
            <div className="font-mono text-[11px] break-all">{lastCheck.digest}</div>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold">Stored File Baselines ({items.length})</div>
        {items.map((it) => (
          <div key={it.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2">
            <div>
              <div className="font-semibold">{it.fileName} ({it.algorithm})</div>
              <div className="font-mono text-[11px] text-slate-500 break-all">{it.digestHex}</div>
            </div>
            <button type="button" onClick={() => void removeItem(it.id)} className="text-rose-600 hover:underline">Delete</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function BackupSecurityVerificationRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_sec_backup_checks"
      title="Backup Security Verification Register"
      filenamePrefix="sec-backup-verification"
      notice="Tracks backup locations, user-reported encryption at rest, offline/immutable copies, verification dates, and restore-test results."
      noticeTone="slate"
      fields={[
        {key: 'backupRef', label: 'Backup Vault / Job Ref', required: true, placeholder: 'BKP-PROD-DB-DAILY'},
        {key: 'location', label: 'Repository / Immutable Target', required: true, placeholder: 'S3 Object-Lock Vault (eu-west-1)'},
        {key: 'encryptionReported', label: 'Encryption Confirmed (User-Reported)', type: 'checkbox', defaultValue: true},
        {key: 'owner', label: 'Custodian / Owner', required: true, placeholder: 'SRE Backup Lead'},
        {key: 'verifiedDate', label: 'Restore Test Date', type: 'date', defaultValue: todayYmd()},
        {key: 'outcome', label: 'Restore Test Outcome', type: 'select', options: ['Passed - Full Integrity', 'Passed - Partial Check', 'Failed - Action Required', 'Scheduled']},
        {key: 'notes', label: 'Verification Evidence Notes', type: 'textarea'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Backup Checks', value: items.length},
        {label: 'Passed Restore Tests', value: items.filter((i) => String(i.outcome).startsWith('Passed')).length},
        {label: 'Failed / Action', value: items.filter((i) => String(i.outcome).startsWith('Failed')).length},
      ]}
    />
  );
}

function SecurityRemediationTracker() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_sec_remediations"
      title="Security Remediation Tracker"
      filenamePrefix="sec-remediations"
      notice="Track remediation action items from assessments, audits, or incidents through verification closure."
      noticeTone="blue"
      fields={[
        {key: 'remId', label: 'Remediation ID', required: true, placeholder: 'REM-2026-09'},
        {key: 'findingRef', label: 'Source Finding / Incident', required: true, placeholder: 'VULN-2026-031'},
        {key: 'owner', label: 'Assigned Owner', required: true, placeholder: 'Platform SecOps'},
        {key: 'priority', label: 'Priority', type: 'select', options: ['P1 - Immediate', 'P2 - High', 'P3 - Medium', 'P4 - Low']},
        {key: 'dueDate', label: 'Target Due Date', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'Verification Status', type: 'select', options: ['Open', 'In Progress', 'Awaiting Retest', 'Verified Closed']},
        {key: 'evidenceNotes', label: 'Closure Evidence & Retest Notes', type: 'textarea'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Remediation Tasks', value: items.length},
        {label: 'Open / Retest', value: items.filter((i) => i.status !== 'Verified Closed').length},
        {label: 'Verified Closed', value: items.filter((i) => i.status === 'Verified Closed').length},
      ]}
    />
  );
}

const SEC_SHORTCUTS = [
  ['b22-2126-cybersecurity-asset-inventory-manager', '#2126 Asset Inventory'],
  ['b22-2127-cybersecurity-asset-criticality-classifier', '#2127 Asset Criticality'],
  ['b22-2128-security-risk-register-manager', '#2128 Risk Register'],
  ['b22-2129-cybersecurity-risk-scoring-calculator', '#2129 Risk Calculator'],
  ['b22-2130-security-control-register', '#2130 Control Register'],
  ['b22-2131-security-policy-register', '#2131 Policy Register'],
  ['b22-2132-security-awareness-training-tracker', '#2132 Awareness Training'],
  ['b22-2133-security-incident-intake-manager', '#2133 Incident Intake'],
  ['b22-2134-security-incident-timeline-builder', '#2134 Incident Timeline'],
  ['b22-2135-security-incident-response-checklist-builder', '#2135 IR Checklist'],
  ['b22-2136-security-incident-evidence-register', '#2136 Evidence Register'],
  ['b22-2137-security-log-file-viewer', '#2137 Log File Viewer'],
  ['b22-2138-security-log-search-and-filter-workspace', '#2138 Log Search'],
  ['b22-2139-security-event-correlation-workspace', '#2139 Event Correlation'],
  ['b22-2140-security-alert-triage-manager', '#2140 Alert Triage'],
  ['b22-2141-vulnerability-assessment-register', '#2141 Vuln Register'],
  ['b22-2142-cvss-score-reference-calculator', '#2142 CVSS v3.1 Calc'],
  ['b22-2143-security-patch-management-planner', '#2143 Patch Planner'],
  ['b22-2144-security-configuration-checklist-auditor', '#2144 Config Auditor'],
  ['b22-2145-website-security-header-inspector', '#2145 Header Inspector'],
  ['b22-2146-tls-certificate-information-viewer', '#2146 TLS Cert Viewer'],
  ['b22-2147-file-integrity-hash-monitor', '#2147 File Hash Monitor'],
  ['b22-2148-backup-security-verification-register', '#2148 Backup Security'],
  ['b22-2149-security-remediation-tracker', '#2149 Remediations'],
] as const;

function CybersecurityDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: assets} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_sec_assets');
  const {items: risks} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_sec_risks');
  const {items: incidents} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_sec_incidents');
  const {items: alerts} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_sec_alerts');
  const {items: vulns} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_sec_vulns');
  const {items: remediations} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_sec_remediations');

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-center gap-2 text-slate-600 dark:text-slate-300">
        <ShieldAlert className="w-4 h-4 text-blue-600" />
        <span>Defensive Cybersecurity Operations workbench. All registers operate offline in browser IndexedDB for authorised security governance.</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          {label: 'Protected Assets', value: assets.length},
          {label: 'Open Risks', value: risks.filter((r) => r.treatmentStatus !== 'Closed').length},
          {label: 'Active Incidents', value: incidents.filter((i) => i.status !== 'Closed').length},
          {label: 'Alerts in Triage', value: alerts.filter((a) => ['New', 'Investigating'].includes(String(a.status))).length},
          {label: 'Open Vulns', value: vulns.filter((v) => ['Open', 'Patch Scheduled'].includes(String(v.status))).length},
          {label: 'Open Remediations', value: remediations.filter((r) => r.status !== 'Verified Closed').length},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-xl font-bold font-mono">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold text-sm">Quick Launch — Suite 85 Cybersecurity Operations (#2126–#2149)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {SEC_SHORTCUTS.map(([id, label]) => (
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
