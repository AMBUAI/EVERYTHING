import React, {useMemo, useState} from 'react';
import {Download, Search, Shield} from 'lucide-react';
import {buildCsv, escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {calcRiskMatrixScore, classifyAssetCriticality, parseSecurityLogs} from './batch22CyberEngines';

export function renderBatch22CyberPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b22-2126') return <CyberAssetInventory />;
  if (k === 'b22-2127') return <AssetCriticalityClassifier />;
  if (k === 'b22-2128') return <SecurityRiskRegister />;
  if (k === 'b22-2129') return <CyberRiskScoringCalculator />;
  if (k === 'b22-2130') return <SecurityControlRegister />;
  if (k === 'b22-2131') return <SecurityPolicyRegister />;
  if (k === 'b22-2132') return <SecurityAwarenessTrainingTracker />;
  if (k === 'b22-2133') return <SecurityIncidentIntake />;
  if (k === 'b22-2134') return <SecurityIncidentTimelineBuilder />;
  if (k === 'b22-2135') return <IncidentResponseChecklistBuilder />;
  if (k === 'b22-2136') return <SecurityIncidentEvidenceRegister />;
  if (k === 'b22-2137') return <SecurityLogFileViewer />;
  if (k === 'b22-2138') return <SecurityLogSearchWorkspace />;
  return null;
}

const SAMPLE_SECURITY_LOGS =
  '2026-12-07T08:12:01Z INFO 10.20.1.15 sshd Accepted publickey for ops-admin\n' +
  '2026-12-07T08:14:11Z WARN 203.0.113.45 nginx 404 probe /wp-login.php\n' +
  '2026-12-07T08:14:25Z ERROR 203.0.113.45 sshd Failed password for invalid user admin\n' +
  '2026-12-07T08:14:40Z ERROR 203.0.113.45 sshd Failed password for root\n' +
  '2026-12-07T08:19:02Z CRITICAL 10.20.2.88 backup-agent Checksum verification mismatch on archive_04\n' +
  '2026-12-07T08:25:00Z INFO 10.20.1.10 certbot Renewed TLS certificate cleanly';

function CyberAssetInventory() {
  return (
    <B15PrivacyPinGate
      configKey="b22_sec_asset_pin"
      label="Cybersecurity Asset Inventory Manager"
      notice="Defensive inventory for authorised organisational hosts and infrastructure only. Do NOT store passwords, SSH private keys, or API secrets."
    >
      <GenericCrudRegister
        store="business"
        kind="b22_sec_assets"
        title="Cybersecurity Asset Inventory Manager"
        filenamePrefix="sec-asset-inventory"
        notice="Registers authorised hosts, servers, cloud workloads, network devices, and endpoints with secret-blocking validation."
        noticeTone="blue"
        fields={[
          {key: 'assetId', label: 'Asset ID / Hostname', required: true, placeholder: 'SRV-PROD-AUTH-01'},
          {key: 'assetType', label: 'Asset Category', type: 'select', options: ['Server / VM', 'Container / Cluster', 'Network / Firewall', 'Workstation / Mobile', 'Cloud Storage / DB', 'SaaS Application']},
          {key: 'owner', label: 'System Owner', required: true, placeholder: 'Platform Security Team'},
          {key: 'environment', label: 'Environment', type: 'select', options: ['Production', 'Staging', 'Corporate LAN', 'DMZ', 'Development']},
          {key: 'criticality', label: 'Criticality Tier', type: 'select', options: ['Critical', 'High', 'Medium', 'Low']},
          {key: 'ipOrRef', label: 'Internal IP / Ref', placeholder: '10.20.1.15'},
          {key: 'status', label: 'Lifecycle Status', type: 'select', options: ['Active', 'Hardening', 'Maintenance', 'Decommissioned']},
        ]}
        validateBeforeSave={(draft, existing) => {
          const aid = String(draft.assetId || '').trim().toUpperCase();
          if (existing.some((x) => String(x.assetId || '').trim().toUpperCase() === aid)) {
            return `Asset ID "${aid}" already exists.`;
          }
          const combined = Object.values(draft).map(String).join(' ');
          if (/BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY|password\s*=|secret\s*=/i.test(combined)) {
            return 'Blocked: Do not store passwords, private keys, or secrets in asset inventory records.';
          }
          return null;
        }}
        summaryMetrics={(items) => [
          {label: 'Registered Assets', value: items.length},
          {label: 'Critical / High', value: items.filter((i) => ['Critical', 'High'].includes(String(i.criticality))).length},
          {label: 'Production', value: items.filter((i) => i.environment === 'Production').length},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function AssetCriticalityClassifier() {
  const [assetName, setAssetName] = useState('Customer Identity & SSO Gateway');
  const [business, setBusiness] = useState(5);
  const [sensitivity, setSensitivity] = useState(5);
  const [availability, setAvailability] = useState(5);
  const [operational, setOperational] = useState(4);

  const res = useMemo(
    () =>
      classifyAssetCriticality({
        businessImportance: business,
        dataSensitivity: sensitivity,
        availabilityNeed: availability,
        operationalImpact: operational,
      }),
    [business, sensitivity, availability, operational]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Calculates weighted asset criticality tiers using Business Importance (30%), Data Sensitivity (30%), Availability (20%), and Operational Impact (20%)." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <label className="space-y-1 block max-w-md">
          <span className="font-medium text-slate-600 dark:text-slate-400">Asset / System Evaluated</span>
          <input type="text" value={assetName} onChange={(e) => setAssetName(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {label: 'Business Importance (1–5)', val: business, set: setBusiness},
            {label: 'Data Sensitivity / PII (1–5)', val: sensitivity, set: setSensitivity},
            {label: 'Availability Requirement (1–5)', val: availability, set: setAvailability},
            {label: 'Operational Blast Radius (1–5)', val: operational, set: setOperational},
          ].map((d) => (
            <label key={d.label} className="space-y-1 block">
              <span className="font-medium text-slate-600 dark:text-slate-400">{d.label}</span>
              <input type="range" min={1} max={5} value={d.val} onChange={(e) => d.set(Number(e.target.value))} className="w-full" />
              <div className="font-mono font-bold text-sm">{d.val} / 5</div>
            </label>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-slate-500">Classified Tier — {assetName}</div>
          <div className="text-xl font-bold text-blue-600">{res.tier}</div>
        </div>
        <div className="text-right">
          <div className="text-slate-500">Weighted Score</div>
          <div className="text-xl font-bold font-mono">{res.weighted} / {res.maxScore}</div>
        </div>
      </div>
    </div>
  );
}

function SecurityRiskRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_sec_risks"
      title="Security Risk Register Manager"
      filenamePrefix="sec-risk-register"
      notice="Maintain cybersecurity risk records, affected assets, likelihood/impact ratings, existing controls, owners, and treatment plans."
      noticeTone="amber"
      fields={[
        {key: 'riskId', label: 'Risk Ref', required: true, placeholder: 'RSK-014'},
        {key: 'title', label: 'Risk Statement', required: true, placeholder: 'Unpatched public TLS proxy dependency'},
        {key: 'affectedAsset', label: 'Affected Asset(s)', required: true, placeholder: 'EDGE-LB-01'},
        {key: 'likelihood', label: 'Likelihood (1–5)', type: 'number', defaultValue: 3},
        {key: 'impact', label: 'Impact (1–5)', type: 'number', defaultValue: 4},
        {key: 'existingControls', label: 'Existing Controls', placeholder: 'WAF rules + MFA admin bastion'},
        {key: 'owner', label: 'Risk Owner', required: true, placeholder: 'CISO / SecOps Lead'},
        {key: 'treatmentStatus', label: 'Treatment Status', type: 'select', options: ['Mitigating', 'Open - Accepted', 'Open - Action Due', 'Transferred', 'Closed']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const rid = String(draft.riskId || '').trim().toUpperCase();
        if (existing.some((x) => String(x.riskId || '').trim().toUpperCase() === rid)) {
          return `Risk Ref "${rid}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Total Risks', value: items.length},
        {label: 'High / Critical (LxI >= 12)', value: items.filter((i) => Number(i.likelihood) * Number(i.impact) >= 12).length},
        {label: 'Open Actions', value: items.filter((i) => String(i.treatmentStatus).startsWith('Open') || i.treatmentStatus === 'Mitigating').length},
      ]}
    />
  );
}

function CyberRiskScoringCalculator() {
  const [maxScale, setMaxScale] = useState(5);
  const [likelihood, setLikelihood] = useState(4);
  const [impact, setImpact] = useState(5);
  const [controlReductionPct, setControlReductionPct] = useState(40);

  const res = useMemo(
    () =>
      calcRiskMatrixScore({
        likelihood,
        maxLikelihood: maxScale,
        impact,
        maxImpact: maxScale,
        controlReductionPct,
      }),
    [likelihood, impact, maxScale, controlReductionPct]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={`${res.methodology} Qualitative risk matrices are prioritisation aids and depend on analyst estimation inputs.`} tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Matrix Scale</span>
          <select value={maxScale} onChange={(e) => setMaxScale(Number(e.target.value))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value={3}>3 x 3 (Max 9)</option>
            <option value={5}>5 x 5 (Max 25)</option>
            <option value={10}>10 x 10 (Max 100)</option>
          </select>
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Likelihood (1–{maxScale})</span>
          <input type="number" min={1} max={maxScale} value={likelihood} onChange={(e) => setLikelihood(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Impact (1–{maxScale})</span>
          <input type="number" min={1} max={maxScale} value={impact} onChange={(e) => setImpact(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Control Mitigation (%)</span>
          <input type="number" min={0} max={95} value={controlReductionPct} onChange={(e) => setControlReductionPct(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-xl font-bold font-mono">{res.inherentScore} / {res.maxScale}</div>
          <div className="text-[11px] text-slate-500">Inherent Risk Score</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-xl font-bold font-mono text-blue-600">{res.residualScore} / {res.maxScale}</div>
          <div className="text-[11px] text-slate-500">Residual Risk Score</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-xl font-bold">{res.rating}</div>
          <div className="text-[11px] text-slate-500">Residual Band</div>
        </div>
      </div>
    </div>
  );
}

function SecurityControlRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_sec_controls"
      title="Security Control Register"
      filenamePrefix="sec-controls"
      notice="Track defensive safeguards (MFA, encryption at rest, least privilege, logging), control owners, evidence references, and gaps."
      noticeTone="slate"
      fields={[
        {key: 'controlId', label: 'Control ID', required: true, placeholder: 'CTL-AC-02'},
        {key: 'frameworkRef', label: 'Framework / Clause', placeholder: 'ISO 27001 A.9 / NIST AC-2'},
        {key: 'controlName', label: 'Control Title', required: true, placeholder: 'Phishing-Resistant MFA for Admin Accounts'},
        {key: 'owner', label: 'Control Owner', required: true, placeholder: 'IAM Team'},
        {key: 'status', label: 'Implementation Status', type: 'select', options: ['Implemented', 'Partially Implemented', 'Planned', 'Gap / Exception']},
        {key: 'reviewDate', label: 'Last Review Date', type: 'date', defaultValue: todayYmd()},
        {key: 'evidenceRef', label: 'Evidence / Gap Notes', type: 'textarea', placeholder: 'Verified on Okta prod tenant; legacy service account exception documented.'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Total Controls', value: items.length},
        {label: 'Implemented', value: items.filter((i) => i.status === 'Implemented').length},
        {label: 'Gaps / Partial', value: items.filter((i) => ['Partially Implemented', 'Gap / Exception'].includes(String(i.status))).length},
      ]}
    />
  );
}

function SecurityPolicyRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_sec_policies"
      title="Security Policy Register"
      filenamePrefix="sec-policies"
      notice="Track organisational security policies, approval dates, revision history, review cadences, and lifecycle status."
      noticeTone="slate"
      fields={[
        {key: 'policyId', label: 'Policy ID', required: true, placeholder: 'POL-SEC-001'},
        {key: 'title', label: 'Policy Title', required: true, placeholder: 'Acceptable Use & Access Control Policy'},
        {key: 'owner', label: 'Policy Owner', required: true, placeholder: 'Information Security Governance'},
        {key: 'version', label: 'Version', defaultValue: 'v2.1'},
        {key: 'approvedDate', label: 'Approval Date', type: 'date', defaultValue: todayYmd()},
        {key: 'nextReviewDate', label: 'Next Review Date', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'Status', type: 'select', options: ['Approved / Active', 'Under Review', 'Draft', 'Retired']},
        {key: 'revisionNotes', label: 'Revision History Notes', type: 'textarea', placeholder: 'Added MFA and remote VPN split-tunnel rule.'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Registered Policies', value: items.length},
        {label: 'Approved Active', value: items.filter((i) => i.status === 'Approved / Active').length},
      ]}
    />
  );
}

function SecurityAwarenessTrainingTracker() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_sec_training"
      title="Security Awareness Training Tracker"
      filenamePrefix="sec-awareness-training"
      notice="Record staff security training completions, quiz scores, and annual renewal dates locally."
      noticeTone="blue"
      fields={[
        {key: 'staffRef', label: 'Staff / Emp Ref', required: true, placeholder: 'EMP-204'},
        {key: 'department', label: 'Department', required: true, placeholder: 'Customer Operations'},
        {key: 'courseTitle', label: 'Course / Module', required: true, placeholder: 'Annual Phishing & Data Handling 2026'},
        {key: 'completionDate', label: 'Completion Date', type: 'date', defaultValue: todayYmd()},
        {key: 'scorePct', label: 'Assessment Score (%)', type: 'number', defaultValue: 90},
        {key: 'renewalDate', label: 'Next Renewal Date', type: 'date', defaultValue: todayYmd()},
        {key: 'status', label: 'Status', type: 'select', options: ['Completed', 'Due Soon', 'Overdue', 'Enrolled']},
      ]}
      summaryMetrics={(items) => [
        {label: 'Training Records', value: items.length},
        {label: 'Completed', value: items.filter((i) => i.status === 'Completed').length},
        {label: 'Overdue', value: items.filter((i) => i.status === 'Overdue').length},
      ]}
    />
  );
}

function SecurityIncidentIntake() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_sec_incidents"
      title="Security Incident Intake Manager"
      filenamePrefix="sec-incidents"
      notice="Defensive incident intake and triage record with unique Incident ID enforcement."
      noticeTone="amber"
      fields={[
        {key: 'incidentId', label: 'Incident ID', required: true, placeholder: 'INC-2026-077'},
        {key: 'discoveredAt', label: 'Discovery Date / Time', required: true, placeholder: `${todayYmd()} 08:15 UTC`},
        {key: 'affectedAssets', label: 'Affected Assets / Services', required: true, placeholder: 'SRV-PROD-AUTH-01'},
        {key: 'severity', label: 'Initial Severity', type: 'select', options: ['SEV-1 Critical', 'SEV-2 High', 'SEV-3 Medium', 'SEV-4 Low']},
        {key: 'reporter', label: 'Reported By', placeholder: 'SOC Tier 1 / Automated Alert'},
        {key: 'status', label: 'Incident Status', type: 'select', options: ['New', 'Containment', 'Investigation', 'Recovery', 'Post-Incident Review', 'Closed']},
        {key: 'symptoms', label: 'Observed Indicators & Symptoms', type: 'textarea', required: true, placeholder: 'Repeated failed SSH logins followed by integrity mismatch alert.'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const iid = String(draft.incidentId || '').trim().toUpperCase();
        if (existing.some((x) => String(x.incidentId || '').trim().toUpperCase() === iid)) {
          return `Incident ID "${iid}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Incidents Logged', value: items.length},
        {label: 'Active (Non-Closed)', value: items.filter((i) => i.status !== 'Closed').length},
        {label: 'SEV-1 / SEV-2', value: items.filter((i) => String(i.severity).startsWith('SEV-1') || String(i.severity).startsWith('SEV-2')).length},
      ]}
    />
  );
}

interface TimelineEntry {
  id: string;
  kind: string;
  incidentId: string;
  timestampIso: string;
  actor: string;
  evidenceRef: string;
  eventSummary: string;
}

function SecurityIncidentTimelineBuilder() {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<TimelineEntry>('business', 'b22_sec_timeline');
  const [incidentId, setIncidentId] = useState('INC-2026-077');
  const [timestampIso, setTimestampIso] = useState(`${todayYmd()}T08:15:00Z`);
  const [actor, setActor] = useState('SOC Analyst - A. Verma');
  const [evidenceRef, setEvidenceRef] = useState('LOG-20261207-01');
  const [eventSummary, setEventSummary] = useState('');

  const ordered = useMemo(
    () => [...items].sort((a, b) => a.timestampIso.localeCompare(b.timestampIso)),
    [items]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="space-y-1 block">
            <span className="font-medium text-slate-500">Incident Ref</span>
            <input type="text" value={incidentId} onChange={(e) => setIncidentId(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-500">Event Timestamp (UTC ISO)</span>
            <input type="text" value={timestampIso} onChange={(e) => setTimestampIso(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-500">Responder / Source</span>
            <input type="text" value={actor} onChange={(e) => setActor(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>
          <label className="space-y-1 block">
            <span className="font-medium text-slate-500">Evidence Ref</span>
            <input type="text" value={evidenceRef} onChange={(e) => setEvidenceRef(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={eventSummary}
            onChange={(e) => setEventSummary(e.target.value)}
            placeholder="Describe verified observation or containment action..."
            className="flex-1 min-w-[220px] h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="button"
            onClick={async () => {
              if (!eventSummary.trim()) {
                showToast('Enter an event description.', 'error');
                return;
              }
              await saveItem({incidentId, timestampIso, actor, evidenceRef, eventSummary: eventSummary.trim()});
              setEventSummary('');
              showToast('Timeline event recorded.', 'success');
            }}
            className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Add Event
          </button>
          <button
            type="button"
            onClick={() => {
              const html = `<h1>Incident Timeline: ${escHtml(incidentId)}</h1><table><tr><th>Timestamp</th><th>Responder</th><th>Evidence</th><th>Observation</th></tr>${ordered
                .map((e) => `<tr><td>${escHtml(e.timestampIso)}</td><td>${escHtml(e.actor)}</td><td>${escHtml(e.evidenceRef)}</td><td>${escHtml(e.eventSummary)}</td></tr>`)
                .join('')}</table>`;
              downloadBlob(buildHtmlDocumentBlob(`Incident Timeline ${incidentId}`, html), `timeline-${incidentId}.html`);
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> HTML
          </button>
          <button
            type="button"
            onClick={async () => {
              const bytes = await generateStructuredPdf(
                `Security Incident Timeline — ${incidentId}`,
                `${ordered.length} chronological event(s)`,
                ordered.map((e) => ({
                  heading: `${e.timestampIso} (${e.actor})`,
                  lines: [`Evidence Ref: ${e.evidenceRef || '—'}`, e.eventSummary],
                }))
              );
              downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `timeline-${incidentId}.pdf`);
              showToast('Timeline PDF exported.', 'success');
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> PDF
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        {ordered.length === 0 ? (
          <div className="text-slate-500 py-4 text-center">No chronological events added yet.</div>
        ) : (
          ordered.map((e) => (
            <div key={e.id} className="flex flex-wrap items-start justify-between gap-2 border-l-2 border-blue-500 pl-3 py-1">
              <div>
                <div className="font-mono text-[11px] text-slate-500">{e.timestampIso} · {e.incidentId} · Ref: {e.evidenceRef || '—'}</div>
                <div className="font-medium text-slate-900 dark:text-white">{e.eventSummary}</div>
                <div className="text-[11px] text-slate-500">Responder: {e.actor}</div>
              </div>
              <button type="button" onClick={() => void removeItem(e.id)} className="text-rose-600 hover:underline">Remove</button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

interface IrStep {
  phase: 'Identification' | 'Containment' | 'Eradication & Investigation' | 'Recovery' | 'Post-Incident Review';
  task: string;
  done: boolean;
}

const DEFAULT_IR_STEPS: IrStep[] = [
  {phase: 'Identification', task: 'Confirm scope, affected hostnames, and initial IOCs from logs', done: false},
  {phase: 'Containment', task: 'Isolate affected hosts/accounts via authorised admin control plane', done: false},
  {phase: 'Eradication & Investigation', task: 'Collect volatile/disk hashes and remove unauthorised persistence', done: false},
  {phase: 'Recovery', task: 'Restore from verified clean backup and rotate compromised credentials', done: false},
  {phase: 'Post-Incident Review', task: 'Complete timeline, root-cause writeup, and control gap updates', done: false},
];

function IncidentResponseChecklistBuilder() {
  const {showToast} = useApp();
  const [steps, setSteps] = useState<IrStep[]>(DEFAULT_IR_STEPS);
  const [newPhase, setNewPhase] = useState<IrStep['phase']>('Containment');
  const [newTask, setNewTask] = useState('');

  const completed = steps.filter((s) => s.done).length;

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-sm flex items-center gap-1.5"><Shield className="w-4 h-4 text-blue-600" /> IR Playbook Checklist ({completed}/{steps.length} complete)</div>
          <div className="text-slate-500">Defensive NIST-style response phases with customisable verification steps.</div>
        </div>
        <button
          type="button"
          onClick={async () => {
            const bytes = await generateStructuredPdf(
              'Security Incident Response Checklist',
              `Completed: ${completed}/${steps.length}`,
              steps.map((s) => ({heading: `[${s.done ? 'DONE' : 'OPEN'}] ${s.phase}`, lines: [s.task]}))
            );
            downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'ir-checklist.pdf');
            showToast('IR checklist PDF downloaded.', 'success');
          }}
          className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
        >
          <Download className="w-3.5 h-3.5" /> PDF
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
        <div className="flex flex-wrap gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
          <select value={newPhase} onChange={(e) => setNewPhase(e.target.value as IrStep['phase'])} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['Identification', 'Containment', 'Eradication & Investigation', 'Recovery', 'Post-Incident Review'].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <input type="text" value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="Add defensive playbook step..." className="flex-1 min-w-[200px] h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={() => {
              if (!newTask.trim()) return;
              setSteps([...steps, {phase: newPhase, task: newTask.trim(), done: false}]);
              setNewTask('');
            }}
            className="h-9 px-4 rounded-lg bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 font-semibold"
          >
            Add Step
          </button>
        </div>

        {steps.map((s, idx) => (
          <label key={`${s.phase}-${idx}`} className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
            <input
              type="checkbox"
              checked={s.done}
              onChange={(e) => setSteps(steps.map((x, i) => (i === idx ? {...x, done: e.target.checked} : x)))}
              className="mt-0.5"
            />
            <div className="flex-1">
              <span className="font-semibold text-blue-600 dark:text-blue-400 mr-2">[{s.phase}]</span>
              <span className={s.done ? 'line-through text-slate-400' : ''}>{s.task}</span>
            </div>
            <button type="button" onClick={() => setSteps(steps.filter((_, i) => i !== idx))} className="text-rose-600">Remove</button>
          </label>
        ))}
      </div>
    </div>
  );
}

function SecurityIncidentEvidenceRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_sec_evidence"
      title="Security Incident Evidence Register"
      filenamePrefix="sec-incident-evidence"
      notice="NOTICE: This administrative register logs hashes, collection timestamps, sources, and custodians locally. It does NOT establish legal admissibility or forensic chain-of-custody without institutional legal and forensic procedures."
      noticeTone="amber"
      fields={[
        {key: 'evidenceId', label: 'Evidence Ref', required: true, placeholder: 'EVD-001'},
        {key: 'incidentId', label: 'Incident ID', required: true, placeholder: 'INC-2026-077'},
        {key: 'sourceHost', label: 'Source System / File', required: true, placeholder: 'SRV-PROD-AUTH-01:/var/log/auth.log'},
        {key: 'sha256Hash', label: 'SHA-256 Digest', required: true, placeholder: 'e3b0c44298fc1c149afbf4c8996fb924...'},
        {key: 'collectedAt', label: 'Collected Date/Time', required: true, placeholder: `${todayYmd()} 08:40 UTC`},
        {key: 'custodian', label: 'Custodian / Handler', required: true, placeholder: 'A. Verma (IR Lead)'},
        {key: 'handlingNotes', label: 'Handling & Storage Notes', type: 'textarea', placeholder: 'Copied read-only to encrypted WORM bucket ref #B-12.'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const eid = String(draft.evidenceId || '').trim().toUpperCase();
        if (existing.some((x) => String(x.evidenceId || '').trim().toUpperCase() === eid)) {
          return `Evidence Ref "${eid}" already exists.`;
        }
        return null;
      }}
    />
  );
}

function SecurityLogFileViewer() {
  const [rawLogs, setRawLogs] = useState(SAMPLE_SECURITY_LOGS);
  const events = useMemo(() => parseSecurityLogs(rawLogs), [rawLogs]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-sm">Paste or Upload Security Log File (JSON, CSV, Syslog, Nginx, Auth logs)</span>
          <input
            type="file"
            accept=".log,.txt,.json,.csv"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setRawLogs(await f.text());
            }}
            className="text-xs"
          />
        </div>
        <textarea rows={5} value={rawLogs} onChange={(e) => setRawLogs(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        <div className="mb-2 font-semibold">Parsed Events: {events.length}</div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3">#</th>
              <th className="py-2 pr-3">Timestamp</th>
              <th className="py-2 pr-3">Severity</th>
              <th className="py-2 pr-3">Source</th>
              <th className="py-2">Message</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
            {events.map((ev) => (
              <tr key={ev.index}>
                <td className="py-1.5 pr-3 text-slate-400">{ev.index}</td>
                <td className="py-1.5 pr-3 whitespace-nowrap">{ev.timestamp}</td>
                <td className={`py-1.5 pr-3 font-semibold ${ev.severity === 'CRITICAL' || ev.severity === 'ERROR' ? 'text-rose-600' : ev.severity === 'WARN' ? 'text-amber-600' : 'text-slate-600 dark:text-slate-300'}`}>
                  {ev.severity}
                </td>
                <td className="py-1.5 pr-3">{ev.source}</td>
                <td className="py-1.5 font-sans text-xs">{ev.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SecurityLogSearchWorkspace() {
  const [rawLogs, setRawLogs] = useState(SAMPLE_SECURITY_LOGS);
  const [query, setQuery] = useState('Failed');
  const [useRegex, setUseRegex] = useState(false);
  const [sevFilter, setSevFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('');

  const events = useMemo(() => parseSecurityLogs(rawLogs), [rawLogs]);

  const {filtered, regexError} = useMemo(() => {
    let re: RegExp | null = null;
    if (useRegex && query.trim()) {
      try {
        re = new RegExp(query.trim(), 'i');
      } catch (err) {
        return {filtered: [] as typeof events, regexError: err instanceof Error ? err.message : 'Invalid regex'};
      }
    }
    const qLower = query.trim().toLowerCase();
    const sLower = sourceFilter.trim().toLowerCase();
    return {
      regexError: '',
      filtered: events.filter((ev) => {
        if (sevFilter !== 'ALL' && ev.severity !== sevFilter) return false;
        if (sLower && !ev.source.toLowerCase().includes(sLower)) return false;
        if (!qLower) return true;
        if (re) return re.test(ev.raw);
        return ev.raw.toLowerCase().includes(qLower);
      }),
    };
  }, [events, query, useRegex, sevFilter, sourceFilter]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <textarea rows={4} value={rawLogs} onChange={(e) => setRawLogs(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search log message..." className="w-full h-9 pl-8 pr-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <label className="flex items-center gap-1.5 px-2">
            <input type="checkbox" checked={useRegex} onChange={(e) => setUseRegex(e.target.checked)} />
            <span>Regex</span>
          </label>
          <select value={sevFilter} onChange={(e) => setSevFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {['ALL', 'CRITICAL', 'ERROR', 'WARN', 'INFO', 'DEBUG'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <input type="text" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} placeholder="Source IP/host..." className="w-36 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={() =>
              downloadText(
                buildCsv(['Timestamp', 'Severity', 'Source', 'Message'], filtered.map((f) => [f.timestamp, f.severity, f.source, f.message])),
                'sec-log-subset.csv',
                'text/csv'
              )
            }
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> Export Subset
          </button>
        </div>
        {regexError && <div className="text-rose-600">{regexError}</div>}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
        <div className="font-semibold mb-1">Matched {filtered.length} of {events.length} event(s)</div>
        {filtered.map((ev) => (
          <div key={ev.index} className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px]">
            <span className="font-semibold mr-2">[{ev.severity}]</span>
            <span className="text-slate-500 mr-2">{ev.timestamp}</span>
            <span className="text-blue-600 dark:text-blue-400 mr-2">{ev.source}</span>
            <span>{ev.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
