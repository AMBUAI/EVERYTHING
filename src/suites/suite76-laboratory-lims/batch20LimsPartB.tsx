import React, {useMemo, useState} from 'react';
import {buildCsv, sha256Hex, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  VERIFIED_LAB_UNIT_CONVERSIONS,
  addDaysYmd,
  convertLabResultValue,
  evaluateQcControlSeries,
  verifyAuditHashChain,
} from './batch20LimsEngines';

export function renderBatch20LimsPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b20-1914') return <QcControlChartBuilder />;
  if (key === 'b20-1915') return <TestResultEntryWorkspace />;
  if (key === 'b20-1916') return <LabResultUnitNormaliser />;
  if (key === 'b20-1917') return <LabReferenceRangeManager />;
  if (key === 'b20-1918') return <ResultReviewApprovalRegister />;
  if (key === 'b20-1919') return <LaboratoryReportBuilder />;
  if (key === 'b20-1920') return <LabReportRevisionTracker />;
  if (key === 'b20-1921') return <LabNonConformanceRegister />;
  if (key === 'b20-1922') return <LabCapaManager />;
  if (key === 'b20-1923') return <SampleRetentionPlanner />;
  if (key === 'b20-1924') return <LabAuditTrailViewer />;
  if (key === 'b20-1925') return <LimsDashboard onOpenTool={onOpenTool} />;
  return null;
}

function QcControlChartBuilder() {
  const {showToast} = useApp();
  const [targetMean, setTargetMean] = useState('100');
  const [lcl, setLcl] = useState('94');
  const [ucl, setUcl] = useState('106');
  const [rawSeries, setRawSeries] = useState('Day1:100.2\nDay2:99.5\nDay3:101.8\nDay4:104.9\nDay5:107.1\nDay6:100.9\nDay7:93.2\nDay8:99.8');

  const parsedSeries = useMemo(() => {
    return rawSeries
      .split(/\r?\n/)
      .map((line, i) => {
        const parts = line.split(/[:,]/);
        const value = parts.length > 1 ? Number(parts[1].trim()) : Number(parts[0].trim());
        const label = parts.length > 1 ? parts[0].trim() : `Run ${i + 1}`;
        return {label, value};
      })
      .filter((x) => Number.isFinite(x.value));
  }, [rawSeries]);

  const analysis = useMemo(
    () =>
      evaluateQcControlSeries({
        values: parsedSeries,
        targetMean: Number(targetMean || 0),
        lcl: Number(lcl || 0),
        ucl: Number(ucl || 0),
      }),
    [parsedSeries, targetMean, lcl, ucl]
  );

  const svgMarkup = useMemo(() => {
    if (!analysis.valid || analysis.points.length === 0) return '';
    const w = 640;
    const h = 240;
    const padL = 44;
    const padR = 20;
    const padT = 20;
    const padB = 30;
    const lo = Math.min(Number(lcl), ...analysis.points.map((p) => p.value)) - 2;
    const hi = Math.max(Number(ucl), ...analysis.points.map((p) => p.value)) + 2;
    const span = Math.max(1e-6, hi - lo);
    const toY = (val: number) => Math.round(padT + ((hi - val) / span) * (h - padT - padB));
    const toX = (i: number) =>
      analysis.points.length === 1
        ? Math.round((padL + w - padR) / 2)
        : Math.round(padL + (i / (analysis.points.length - 1)) * (w - padL - padR));
    const poly = analysis.points.map((p, i) => `${toX(i)},${toY(p.value)}`).join(' ');
    const yUcl = toY(Number(ucl));
    const yLcl = toY(Number(lcl));
    const yMean = toY(Number(targetMean));
    const dots = analysis.points
      .map((p, i) => {
        const fill = p.status === 'ABOVE_UCL' || p.status === 'BELOW_LCL' ? '#dc2626' : p.status === 'WARN_HIGH' || p.status === 'WARN_LOW' ? '#d97706' : '#2563eb';
        return `<circle cx="${toX(i)}" cy="${toY(p.value)}" r="4.5" fill="${fill}" stroke="#ffffff" stroke-width="1"><title>${p.label}: ${p.value} (${p.status})</title></circle>`;
      })
      .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" style="background:#ffffff">
      <line x1="${padL}" y1="${yUcl}" x2="${w - padR}" y2="${yUcl}" stroke="#dc2626" stroke-dasharray="5 3"/>
      <text x="6" y="${yUcl + 4}" font-size="10" fill="#dc2626">UCL ${ucl}</text>
      <line x1="${padL}" y1="${yMean}" x2="${w - padR}" y2="${yMean}" stroke="#16a34a" stroke-dasharray="3 3"/>
      <text x="6" y="${yMean + 4}" font-size="10" fill="#16a34a">Mean ${targetMean}</text>
      <line x1="${padL}" y1="${yLcl}" x2="${w - padR}" y2="${yLcl}" stroke="#dc2626" stroke-dasharray="5 3"/>
      <text x="6" y="${yLcl + 4}" font-size="10" fill="#dc2626">LCL ${lcl}</text>
      <polyline points="${poly}" fill="none" stroke="#1e293b" stroke-width="1.8"/>
      ${dots}
    </svg>`;
  }, [analysis, lcl, targetMean, ucl]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <label>LCL<input type="number" step="any" value={lcl} onChange={(e) => setLcl(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Target<input type="number" step="any" value={targetMean} onChange={(e) => setTargetMean(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>UCL<input type="number" step="any" value={ucl} onChange={(e) => setUcl(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <label className="block font-semibold">Measurements (Label:Value per line)</label>
          <textarea rows={6} value={rawSeries} onChange={(e) => setRawSeries(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button
            type="button"
            onClick={() => {
              if (!svgMarkup) return;
              downloadText(svgMarkup, 'qc-control-chart.svg', 'image/svg+xml');
              showToast('QC control chart SVG exported.', 'success');
            }}
            className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold"
          >
            Export Chart SVG
          </button>
        </div>

        <div className="lg:col-span-2 space-y-3">
          {!analysis.valid ? (
            <div className="text-rose-600 font-semibold">{analysis.error}</div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5"><div>Points / Mean</div><div className="text-base font-bold">{analysis.count} / {analysis.mean}</div></div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5"><div>Sample SD</div><div className="text-base font-bold">{analysis.sd}</div></div>
                <div className={`rounded-lg border p-2.5 ${analysis.outOfLimitCount > 0 ? 'border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200' : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30'}`}><div>Out of Limit</div><div className="text-base font-bold">{analysis.outOfLimitCount}</div></div>
                <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2.5"><div>Warning Zone</div><div className="text-base font-bold">{analysis.warningCount}</div></div>
              </div>
              {svgMarkup && <img alt="QC Levey-Jennings Chart" className="w-full rounded-lg border border-slate-200" src={`data:image/svg+xml;utf8,${encodeURIComponent(svgMarkup)}`} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function TestResultEntryWorkspace() {
  return (
    <B15PrivacyPinGate
      configKey="b20_lims_results_pin"
      label="Laboratory Test Result Entry Workspace"
      notice="Protected locally with privacy PIN for analytical test result integrity."
    >
      <GenericCrudRegister
        store="business"
        kind="b20_lab_results"
        title="Laboratory Test Result Entry Workspace"
        filenamePrefix="lab-test-results"
        fields={[
          {key: 'accessionNo', label: 'Accession #', required: true, placeholder: 'ACC-2026-0041'},
          {key: 'testCode', label: 'Test ID / Analyte', required: true, placeholder: 'CHEM-PH-01'},
          {key: 'measuredValue', label: 'Result Value', required: true, placeholder: '7.14'},
          {key: 'unit', label: 'Reporting Unit', required: true, placeholder: 'pH units'},
          {key: 'resultDate', label: 'Result Date', type: 'date', defaultValue: todayYmd()},
          {key: 'reviewerStatus', label: 'Reviewer Status', type: 'select', options: ['Entered — Pending Review', 'Verified', 'Flagged for Rerun', 'Approved']},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function LabResultUnitNormaliser() {
  const [valStr, setValStr] = useState('126');
  const [convId, setConvId] = useState(VERIFIED_LAB_UNIT_CONVERSIONS[0].id);
  const [customFactor, setCustomFactor] = useState('1.0');

  const res = convertLabResultValue(Number(valStr), convId, Number(customFactor));

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Preserves original entered values alongside converted results using transparent documented molecular-weight / SI factors." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label>Original Numeric Result<input type="number" step="any" value={valStr} onChange={(e) => setValStr(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="sm:col-span-2">Verified Conversion Factor
          <select value={convId} onChange={(e) => setConvId(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {VERIFIED_LAB_UNIT_CONVERSIONS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            <option value="custom">Custom Multiplier Factor</option>
          </select>
        </label>
        {convId === 'custom' && (
          <label>Custom Factor (×)<input type="number" step="any" value={customFactor} onChange={(e) => setCustomFactor(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        )}
      </div>

      {res.valid ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"><div className="text-slate-500">Original Preserved Result</div><div className="text-2xl font-bold">{res.originalValue} {res.fromUnit}</div></div>
          <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4"><div className="text-blue-700 dark:text-blue-300">Converted Result ({res.basisNote})</div><div className="text-2xl font-bold">{res.convertedValue} {res.toUnit}</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function LabReferenceRangeManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_ref_ranges"
      title="Laboratory Reference Range Manager"
      filenamePrefix="lab-reference-ranges"
      notice="CRITICAL INTEGRITY NOTICE: Stores ONLY user-entered reference intervals with explicit method and authoritative source attribution. This tool NEVER invents clinical or medical reference ranges."
      fields={[
        {key: 'analyte', label: 'Analyte / Parameter', required: true, placeholder: 'Surface Water pH'},
        {key: 'cohort', label: 'Age Group / Population', required: true, placeholder: 'Adult Fasting / Class A Water'},
        {key: 'sampleType', label: 'Sample Matrix', required: true, placeholder: 'Grab Water / Serum'},
        {key: 'method', label: 'Analytical Method', required: true, placeholder: 'ISO 10523'},
        {key: 'lowLimit', label: 'Lower Limit', required: true, placeholder: '6.5'},
        {key: 'highLimit', label: 'Upper Limit', required: true, placeholder: '8.5'},
        {key: 'units', label: 'Units', required: true, placeholder: 'pH units'},
        {key: 'sourceRef', label: 'Authoritative Source Ref', required: true, placeholder: 'WHO Guidelines 4th Ed.'},
      ]}
    />
  );
}

function ResultReviewApprovalRegister() {
  return (
    <B15PrivacyPinGate
      configKey="b20_lims_approval_pin"
      label="Laboratory Result Review & Approval Register"
      notice="PIN-locked sign-off and amendment audit log."
    >
      <GenericCrudRegister
        store="business"
        kind="b20_lab_approvals"
        title="Laboratory Result Review & Approval Register"
        filenamePrefix="lab-result-approvals"
        fields={[
          {key: 'accessionNo', label: 'Accession #', required: true, placeholder: 'ACC-2026-0041'},
          {key: 'reviewStage', label: 'Review Stage', type: 'select', options: ['Technical Review', 'Senior Peer Review', 'Final Sign-Off', 'Amended Report']},
          {key: 'reviewerRef', label: 'Reviewer Name / ID', required: true, placeholder: 'Dr. R. Singh (Lab Dir)'},
          {key: 'approvalDate', label: 'Approval Date', type: 'date', defaultValue: todayYmd()},
          {key: 'comments', label: 'Comments / Amendment Reason', required: true, placeholder: 'QC verified within 2SD limits'},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function LaboratoryReportBuilder() {
  const {showToast} = useApp();
  const [labTitle, setLabTitle] = useState('Northside Analytical Testing Lab');
  const [accessionNo, setAccessionNo] = useState('ACC-2026-0041');
  const [sampleDesc, setSampleDesc] = useState('Effluent Water Grab Sample — Outlet 2');
  const [analystRef, setAnalystRef] = useState('Reviewed by: K. Gomez');
  const [resultsText, setResultsText] = useState('pH (ISO 10523): 7.14 pH units [Ref: 6.5–8.5]\nConductivity: 412 µS/cm [Ref: < 1500]');
  const [reviewedConfirm, setReviewedConfirm] = useState(false);

  const exportPdf = async () => {
    if (!reviewedConfirm) {
      showToast('Confirm authorised reviewer check before exporting report.', 'error');
      return;
    }
    const bytes = await generateStructuredPdf(
      `LABORATORY TEST REPORT — ${accessionNo}`,
      `${labTitle} | Non-accredited administrative summary draft`,
      [
        {heading: 'Specimen & Authority', lines: [`Sample: ${sampleDesc}`, analystRef, `Report Date: ${todayYmd()}`]},
        {heading: 'Entered Analytical Results', lines: resultsText.split('\n')},
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `lab-report-${accessionNo}.pdf`);
    showToast('Laboratory report PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Formats entered laboratory results into printable reports. Does NOT substitute for accredited NATA/ISO 17025 certified release." tone="amber" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Laboratory Name<input value={labTitle} onChange={(e) => setLabTitle(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Accession #<input value={accessionNo} onChange={(e) => setAccessionNo(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Authorised Sign-Off Ref<input value={analystRef} onChange={(e) => setAnalystRef(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <label className="block">Specimen Description<input value={sampleDesc} onChange={(e) => setSampleDesc(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="block">Results & Reference Intervals<textarea rows={4} value={resultsText} onChange={(e) => setResultsText(e.target.value)} className="mt-1 w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={reviewedConfirm} onChange={(e) => setReviewedConfirm(e.target.checked)} /> I confirm entered results & reference intervals have been verified against signed laboratory records.</label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              if (!reviewedConfirm) {
                showToast('Confirm verification checkbox first.', 'error');
                return;
              }
              const html = `<h2>${labTitle}</h2><p><strong>Accession:</strong> ${accessionNo} | ${sampleDesc}</p><pre>${resultsText}</pre><p><em>${analystRef} · ${todayYmd()}</em></p>`;
              downloadBlob(buildHtmlDocumentBlob(`Lab Report ${accessionNo}`, html), `lab-report-${accessionNo}.html`);
            }}
            className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 font-semibold"
          >
            Export HTML
          </button>
          <button type="button" onClick={exportPdf} className="px-3 py-2 rounded bg-blue-600 text-white font-semibold">Export PDF Report</button>
        </div>
      </div>
    </div>
  );
}

function LabReportRevisionTracker() {
  const {showToast} = useApp();
  const {items, saveItem} = useLocalKindStore<{id: string; kind: string; reportId: string; version: string; reason: string; status: string; savedAt: string}>('business', 'b20_lab_report_revisions');
  const [reportId, setReportId] = useState('RPT-2026-0041');
  const [version, setVersion] = useState('v1.1');
  const [reason, setReason] = useState('Added conductivity re-test confirmation');
  const [status, setStatus] = useState('Approved');

  const appendRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportId.trim() || !version.trim() || !reason.trim()) {
      showToast('Report ID, version, and reason are required.', 'error');
      return;
    }
    await saveItem({
      reportId: reportId.trim(),
      version: version.trim(),
      reason: reason.trim(),
      status,
      savedAt: new Date().toISOString(),
    });
    showToast('Immutable report revision appended (prior revisions preserved).', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Append-only revision tracker — prior report revisions cannot be silently overwritten or deleted here." tone="blue" />
      <form onSubmit={appendRevision} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <label>Report ID<input value={reportId} onChange={(e) => setReportId(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>New Version<input value={version} onChange={(e) => setVersion(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Status<select value={status} onChange={(e) => setStatus(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Draft Revision</option><option>Under Review</option><option>Approved</option><option>Superseded</option></select></label>
        <div className="flex items-end"><button type="submit" className="w-full h-8 rounded bg-blue-600 text-white font-semibold">Append Revision</button></div>
        <label className="sm:col-span-4">Revision Reason & Change Summary<input value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </form>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="flex justify-between items-center">
          <strong>Preserved Revision History ({items.length})</strong>
          <button type="button" onClick={() => downloadText(buildCsv(['Report', 'Version', 'Status', 'Reason', 'Timestamp'], items.map((i) => [i.reportId, i.version, i.status, i.reason, i.savedAt])), 'lab-report-revisions.csv', 'text/csv')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>
        {items.map((r) => (
          <div key={r.id} className="p-2 rounded border border-slate-100 dark:border-slate-800 flex flex-wrap justify-between gap-2">
            <span><strong>{r.reportId} ({r.version})</strong> — {r.reason}</span>
            <span className="font-mono text-slate-500">{r.status} · {r.savedAt.slice(0, 19)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LabNonConformanceRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_ncr"
      title="Laboratory Non-Conformance Register"
      filenamePrefix="lab-ncr"
      fields={[
        {key: 'ncrId', label: 'NCR #', required: true, placeholder: 'NCR-2026-012'},
        {key: 'category', label: 'Deviation Type', type: 'select', options: ['Failed QC Control', 'Specimen Integrity Issue', 'Method / SOP Deviation', 'Instrument Malfunction', 'Clerical Error']},
        {key: 'detectedDate', label: 'Detected Date', type: 'date', defaultValue: todayYmd()},
        {key: 'description', label: 'Deviation Summary', required: true, placeholder: 'Sample temperature 11°C upon arrival (spec 2–8°C)'},
        {key: 'immediateAction', label: 'Containment / Action', required: true, placeholder: 'Sample flagged, submitter notified for recollection'},
        {key: 'closureStatus', label: 'Closure Status', type: 'select', options: ['Open', 'Under Investigation', 'Closed — Verified']},
      ]}
    />
  );
}

function LabCapaManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_capa"
      title="Laboratory Corrective & Preventive Action (CAPA) Manager"
      filenamePrefix="lab-capa"
      fields={[
        {key: 'capaId', label: 'CAPA #', required: true, placeholder: 'CAPA-2026-005'},
        {key: 'linkedNcr', label: 'Linked NCR Ref', required: true, placeholder: 'NCR-2026-012'},
        {key: 'actionType', label: 'Action Type', type: 'select', options: ['Corrective', 'Preventive', 'Both Corrective & Preventive']},
        {key: 'assignee', label: 'Assigned Owner', required: true, placeholder: 'QA Lead M. Cho'},
        {key: 'deadline', label: 'Target Deadline', type: 'date', defaultValue: todayYmd()},
        {key: 'evidence', label: 'Verification Evidence / Effectiveness', placeholder: 'Courier ice-pack SOP updated & 10 clean receipts'},
        {key: 'status', label: 'Completion Status', type: 'select', options: ['Open', 'In Progress', 'Effectiveness Check Pending', 'Closed']},
      ]}
    />
  );
}

function SampleRetentionPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b20_lab_retention"
      title="Laboratory Sample Retention Planner"
      filenamePrefix="lab-sample-retention"
      fields={[
        {key: 'accessionNo', label: 'Accession #', required: true, placeholder: 'ACC-2026-0041'},
        {key: 'storageLocation', label: 'Freezer / Shelf Location', required: true, placeholder: 'ULT-02 / Rack B / Box 4'},
        {key: 'storedDate', label: 'Storage Start Date', type: 'date', defaultValue: todayYmd()},
        {key: 'retentionDays', label: 'Policy Retention (days)', type: 'number', required: true, defaultValue: 90},
        {key: 'policyRef', label: 'User Retention Policy Ref', required: true, placeholder: 'SOP-RET-04 Water Samples'},
        {key: 'reviewStatus', label: 'Review Status', type: 'select', options: ['Retained', 'Review Due', 'Cleared for Disposal', 'Disposed']},
      ]}
      extraBadges={(it) => {
        const eligible = addDaysYmd(String(it.storedDate || todayYmd()), Number(it.retentionDays || 0));
        const due = eligible <= todayYmd();
        return (
          <span className={`px-2 py-0.5 rounded font-mono ${due ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 dark:bg-slate-800'}`}>
            Eligible: {eligible}
          </span>
        );
      }}
    />
  );
}

function LabAuditTrailViewer() {
  const {showToast} = useApp();
  const {items, saveItem} = useLocalKindStore<{id: string; kind: string; timestamp: string; userRef: string; action: string; summary: string; prevHash: string; entryHash: string}>('business', 'b20_lab_audit_chain');
  const [userRef, setUserRef] = useState('QA Lead M. Cho');
  const [action, setAction] = useState<'CREATED' | 'MODIFIED' | 'APPROVED' | 'DELETED'>('APPROVED');
  const [summary, setSummary] = useState('Signed off ACC-2026-0041 QC and final report v1.0');
  const [chainValidMsg, setChainValidMsg] = useState<string>('');

  const sorted = useMemo(() => [...items].sort((a, b) => a.timestamp.localeCompare(b.timestamp)), [items]);

  const appendEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim() || !userRef.trim()) return;
    const prevHash = sorted.length > 0 ? sorted[sorted.length - 1].entryHash : 'GENESIS';
    const timestamp = new Date().toISOString();
    const entryHash = await sha256Hex(`${prevHash}|${timestamp}|${action}|${summary.trim()}`);
    await saveItem({timestamp, userRef: userRef.trim(), action, summary: summary.trim(), prevHash, entryHash});
    setChainValidMsg('');
    showToast('Hash-chained audit event appended locally.', 'success');
  };

  const verifyChain = async () => {
    const res = await verifyAuditHashChain(sorted, sha256Hex);
    setChainValidMsg(
      res.valid
        ? `Integrity Verified: All ${res.checkedCount} audit events match cryptographic SHA-256 chain links.`
        : `Tamper / Link Mismatch Detected at record #${(res.brokenIndex ?? 0) + 1}.`
    );
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Cryptographic SHA-256 hash-chained local audit log (tamper-evident within browser IndexedDB limits; enterprise WORM server logs recommended for statutory compliance)." tone="blue" />
      <form onSubmit={appendEvent} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
        <input value={userRef} onChange={(e) => setUserRef(e.target.value)} placeholder="User Ref" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <select value={action} onChange={(e) => setAction(e.target.value as 'CREATED' | 'MODIFIED' | 'APPROVED' | 'DELETED')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="CREATED">CREATED</option>
          <option value="MODIFIED">MODIFIED</option>
          <option value="APPROVED">APPROVED</option>
          <option value="DELETED">DELETED</option>
        </select>
        <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Audit event details" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button type="submit" className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Append Sealed Event</button>
        <button type="button" onClick={verifyChain} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold">Verify SHA-256 Chain</button>
        <button type="button" onClick={() => downloadText(JSON.stringify(sorted, null, 2), 'lab-audit-trail.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export JSON</button>
      </form>
      {chainValidMsg && <div className="p-3 rounded-lg border border-blue-300 bg-blue-50 dark:bg-blue-950/30 font-semibold">{chainValidMsg}</div>}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
        {sorted.slice().reverse().map((ev) => (
          <div key={ev.id} className="p-2 rounded border border-slate-100 dark:border-slate-800">
            <div className="flex justify-between"><strong>[{ev.action}] {ev.userRef}</strong><span>{ev.timestamp}</span></div>
            <div className="font-sans text-slate-700 dark:text-slate-300">{ev.summary}</div>
            <div className="text-[10px] text-slate-400 truncate">hash: {ev.entryHash} ← prev: {ev.prevHash.slice(0, 14)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

const LIMS_SHORTCUTS = [
  {id: 'b20-1901-laboratory-sample-accession-manager', label: '1901 Sample Accession'},
  {id: 'b20-1902-laboratory-sample-barcode-generator', label: '1902 Sample Barcode'},
  {id: 'b20-1903-laboratory-sample-tracking-workspace', label: '1903 Sample Tracking'},
  {id: 'b20-1904-laboratory-test-request-manager', label: '1904 Test Requests'},
  {id: 'b20-1905-laboratory-test-catalogue-manager', label: '1905 Test Catalogue'},
  {id: 'b20-1906-laboratory-test-assignment-planner', label: '1906 Assignments'},
  {id: 'b20-1907-laboratory-specimen-preparation-register', label: '1907 Specimen Prep'},
  {id: 'b20-1908-laboratory-reagent-preparation-calculator', label: '1908 Reagent Prep'},
  {id: 'b20-1909-laboratory-reagent-inventory-manager', label: '1909 Reagent Stock'},
  {id: 'b20-1910-laboratory-chemical-safety-reference-register', label: '1910 Chem Safety'},
  {id: 'b20-1911-laboratory-instrument-usage-log', label: '1911 Instrument Usage'},
  {id: 'b20-1912-laboratory-instrument-calibration-planner', label: '1912 Calibration Plan'},
  {id: 'b20-1913-laboratory-quality-control-sample-register', label: '1913 QC Samples'},
  {id: 'b20-1914-laboratory-quality-control-chart-builder', label: '1914 QC Charts'},
  {id: 'b20-1915-laboratory-test-result-entry-workspace', label: '1915 Result Entry'},
  {id: 'b20-1916-laboratory-result-unit-normaliser', label: '1916 Unit Normaliser'},
  {id: 'b20-1917-laboratory-reference-range-manager', label: '1917 Ref Ranges'},
  {id: 'b20-1918-laboratory-result-review-and-approval-register', label: '1918 Result Review'},
  {id: 'b20-1919-laboratory-report-builder', label: '1919 Lab Reports'},
  {id: 'b20-1920-laboratory-report-revision-tracker', label: '1920 Revisions'},
  {id: 'b20-1921-laboratory-non-conformance-register', label: '1921 Non-Conformance'},
  {id: 'b20-1922-laboratory-corrective-and-preventive-action-manager', label: '1922 CAPA Manager'},
  {id: 'b20-1923-laboratory-sample-retention-planner', label: '1923 Retention Plan'},
  {id: 'b20-1924-laboratory-data-audit-trail-viewer', label: '1924 Audit Trail'},
];

function LimsDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: acc} = useLocalKindStore<{id: string; kind: string}>('business', 'b20_lab_accession');
  const {items: reqs} = useLocalKindStore<{id: string; kind: string; status: string}>('business', 'b20_lab_requests');
  const {items: reagents} = useLocalKindStore<{id: string; kind: string}>('business', 'b20_lab_reagents');
  const {items: ncrs} = useLocalKindStore<{id: string; kind: string; closureStatus: string}>('business', 'b20_lab_ncr');

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Registered Samples</div><div className="text-2xl font-bold">{acc.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Pending Requests</div><div className="text-2xl font-bold">{reqs.filter((r) => r.status !== 'Completed').length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Reagent Lots</div><div className="text-2xl font-bold">{reagents.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="font-sans text-slate-500">Open NCRs</div><div className="text-2xl font-bold">{ncrs.filter((n) => n.closureStatus !== 'Closed — Verified').length}</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold text-sm">Suite 76 LIMS Modules (1901–1924)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {LIMS_SHORTCUTS.map((s) => (
            <button key={s.id} type="button" onClick={() => onOpenTool?.(s.id)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left font-medium hover:border-blue-500">
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
