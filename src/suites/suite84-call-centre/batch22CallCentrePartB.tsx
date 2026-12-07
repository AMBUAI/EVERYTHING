import React, {useMemo, useState} from 'react';
import {Copy, Download, Plus, Trash2} from 'lucide-react';
import {todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcAgentScorecard,
  calcAhtMetrics,
  calcFcrMetrics,
  calcNpsScore,
  calcStaffingErlang,
  forecastCallVolume,
  renderResponseTemplate,
  type ForecastOutput,
} from './batch22CallCentreEngines';

export function renderBatch22CallCentrePartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const k = tool.componentKey;
  if (k === 'b22-2113') return <ShiftRosterPlanner />;
  if (k === 'b22-2114') return <StaffingRequirementCalculator />;
  if (k === 'b22-2115') return <CallVolumeForecastingWorksheet />;
  if (k === 'b22-2116') return <AverageHandlingTimeCalculator />;
  if (k === 'b22-2117') return <FirstContactResolutionAnalyser />;
  if (k === 'b22-2118') return <AgentProductivityScorecard />;
  if (k === 'b22-2119') return <CsatSurveyManager />;
  if (k === 'b22-2120') return <NetPromoterScoreCalculator />;
  if (k === 'b22-2121') return <QualityEvaluationFormBuilder />;
  if (k === 'b22-2122') return <KnowledgeBaseManager />;
  if (k === 'b22-2123') return <ResponseTemplateManager />;
  if (k === 'b22-2124') return <ChannelPerformanceAnalyser />;
  if (k === 'b22-2125') return <CallCentreDashboard onOpenTool={onOpenTool} />;
  return null;
}

function ShiftRosterPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cc_shifts"
      title="Call Centre Shift Roster Planner"
      filenamePrefix="cc-shift-roster"
      notice="Plan agent shifts, breaks, leave days, and team coverage while blocking invalid shift times or double-booked agent shifts."
      noticeTone="blue"
      fields={[
        {key: 'agentName', label: 'Agent Name / ID', required: true, placeholder: 'Priya Nair (AGT-101)'},
        {key: 'team', label: 'Team / Queue', required: true, placeholder: 'Billing & Refunds'},
        {key: 'shiftDate', label: 'Shift Date', type: 'date', required: true, defaultValue: todayYmd()},
        {key: 'startTime', label: 'Shift Start', type: 'time', required: true, defaultValue: '09:00'},
        {key: 'endTime', label: 'Shift End', type: 'time', required: true, defaultValue: '17:30'},
        {key: 'breakMinutes', label: 'Scheduled Breaks (min)', type: 'number', defaultValue: 45},
        {key: 'shiftType', label: 'Shift Status', type: 'select', options: ['Scheduled Shift', 'Approved Leave', 'Training Block', 'Standby']},
      ]}
      validateBeforeSave={(draft, existing) => {
        const s = String(draft.startTime || '');
        const e = String(draft.endTime || '');
        if (s && e && e <= s) return 'Shift End time must be later than Shift Start time.';
        const conflict = existing.find(
          (x) =>
            String(x.agentName || '').trim().toLowerCase() === String(draft.agentName || '').trim().toLowerCase() &&
            String(x.shiftDate) === String(draft.shiftDate) &&
            String(x.startTime) < e &&
            s < String(x.endTime)
        );
        if (conflict) return `${String(draft.agentName)} already has an overlapping roster entry on ${String(draft.shiftDate)}.`;
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Roster Entries', value: items.length},
        {label: 'Active Shifts', value: items.filter((i) => i.shiftType === 'Scheduled Shift').length},
        {label: 'On Leave', value: items.filter((i) => i.shiftType === 'Approved Leave').length},
      ]}
    />
  );
}

function StaffingRequirementCalculator() {
  const [contactsPerHour, setContactsPerHour] = useState(120);
  const [ahtSeconds, setAhtSeconds] = useState(270);
  const [targetOccPct, setTargetOccPct] = useState(85);
  const [shrinkagePct, setShrinkagePct] = useState(25);
  const [slTargetPct, setSlTargetPct] = useState(80);
  const [slWaitSec, setSlWaitSec] = useState(20);

  const res = useMemo(
    () =>
      calcStaffingErlang({
        contactsPerHour,
        ahtSeconds,
        targetOccupancyPct: targetOccPct,
        shrinkagePct,
        serviceLevelTargetPct: slTargetPct,
        serviceLevelWaitSeconds: slWaitSec,
      }),
    [contactsPerHour, ahtSeconds, targetOccPct, shrinkagePct, slTargetPct, slWaitSec]
  );

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={res.formulaNote} tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          {label: 'Forecast Contacts / Hour', val: contactsPerHour, set: setContactsPerHour, min: 0},
          {label: 'Average Handle Time (seconds)', val: ahtSeconds, set: setAhtSeconds, min: 10},
          {label: 'Target Max Occupancy (%)', val: targetOccPct, set: setTargetOccPct, min: 10, max: 98},
          {label: 'Shrinkage Allowance (%)', val: shrinkagePct, set: setShrinkagePct, min: 0, max: 80},
          {label: 'Service Level Target (%)', val: slTargetPct, set: setSlTargetPct, min: 10, max: 99},
          {label: 'SL Answer Threshold (seconds)', val: slWaitSec, set: setSlWaitSec, min: 1},
        ].map((f) => (
          <label key={f.label} className="space-y-1 block">
            <span className="font-medium text-slate-600 dark:text-slate-400">{f.label}</span>
            <input
              type="number"
              min={f.min}
              max={f.max}
              value={f.val}
              onChange={(e) => f.set(Number(e.target.value) || 0)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </label>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          {label: 'Workload (Erlangs)', value: res.trafficErlangs},
          {label: 'Occupancy Base Agents', value: res.occupancyAgents},
          {label: 'Erlang-C Agents Needed', value: res.erlangCAgents},
          {label: 'Predicted Service Level', value: `${res.predictedServiceLevelPct}%`},
          {label: 'Agent Occupancy', value: `${res.actualOccupancyPct}%`},
          {label: 'Rostered FTE (w/ Shrink)', value: res.rosteredFteWithShrinkage},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono text-slate-900 dark:text-white">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CallVolumeForecastingWorksheet() {
  const [historyRaw, setHistoryRaw] = useState('420, 445, 430, 470, 495, 510, 505, 540');
  const [horizon, setHorizon] = useState(4);
  const [method, setMethod] = useState<ForecastOutput['method']>('linear_trend');
  const [windowSize, setWindowSize] = useState(3);
  const [seasonalMult, setSeasonalMult] = useState(1.1);

  const history = useMemo(
    () =>
      historyRaw
        .split(/[\s,;]+/)
        .map(Number)
        .filter((n) => Number.isFinite(n) && n >= 0),
    [historyRaw]
  );

  const out = useMemo(() => forecastCallVolume(history, horizon, method, windowSize, seasonalMult), [history, horizon, method, windowSize, seasonalMult]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="space-y-1 block sm:col-span-2 lg:col-span-4">
          <span className="font-medium text-slate-600 dark:text-slate-400">Historical Period Contact Volumes (comma or space separated)</span>
          <input type="text" value={historyRaw} onChange={(e) => setHistoryRaw(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Forecasting Model</span>
          <select value={method} onChange={(e) => setMethod(e.target.value as ForecastOutput['method'])} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="linear_trend">Linear Trend (OLS)</option>
            <option value="moving_average">Simple Moving Average</option>
            <option value="weighted_ma">Weighted Moving Average</option>
            <option value="seasonal">Linear Trend × Seasonal Factor</option>
          </select>
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Forecast Periods</span>
          <input type="number" min={1} max={16} value={horizon} onChange={(e) => setHorizon(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">MA Window (k)</span>
          <input type="number" min={1} max={12} value={windowSize} onChange={(e) => setWindowSize(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Seasonal Factor</span>
          <input type="number" step="0.05" min={0.1} value={seasonalMult} onChange={(e) => setSeasonalMult(Number(e.target.value) || 1)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{history.length}</div>
          <div className="text-[11px] text-slate-500">Historical Periods</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{out.mae}</div>
          <div className="text-[11px] text-slate-500">In-Sample MAE</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{out.slopePerPeriod}</div>
          <div className="text-[11px] text-slate-500">Trend Slope / Period</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{out.forecasts[0] ?? 0}</div>
          <div className="text-[11px] text-slate-500">Next Period Forecast</div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart
          data={[
            ...history.map((v, i) => ({label: `Hist P${i + 1}`, value: v, color: '#64748b'})),
            ...out.forecasts.map((v, i) => ({label: `Fcst F+${i + 1}`, value: v, color: '#2563eb'})),
          ]}
          unit="calls"
        />
      </div>
    </div>
  );
}

function AverageHandlingTimeCalculator() {
  const [contacts, setContacts] = useState(250);
  const [talkSec, setTalkSec] = useState(48000);
  const [holdSec, setHoldSec] = useState(7500);
  const [acwSec, setAcwSec] = useState(12000);
  const res = useMemo(() => calcAhtMetrics(contacts, talkSec, holdSec, acwSec), [contacts, talkSec, holdSec, acwSec]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        {[
          {label: 'Total Handled Contacts', val: contacts, set: setContacts, min: 1},
          {label: 'Total Talk Time (sec)', val: talkSec, set: setTalkSec, min: 0},
          {label: 'Total Hold Time (sec)', val: holdSec, set: setHoldSec, min: 0},
          {label: 'After-Call Work (sec)', val: acwSec, set: setAcwSec, min: 0},
        ].map((f) => (
          <label key={f.label} className="space-y-1 block">
            <span className="font-medium text-slate-600 dark:text-slate-400">{f.label}</span>
            <input type="number" min={f.min} value={f.val} onChange={(e) => f.set(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono text-blue-600">{res.ahtFormatted}</div>
          <div className="text-[11px] text-slate-500">Average Handle Time</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{res.ahtSeconds} s</div>
          <div className="text-[11px] text-slate-500">Exact AHT Seconds</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{res.talkPct}%</div>
          <div className="text-[11px] text-slate-500">Talk Share</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{res.holdPct}%</div>
          <div className="text-[11px] text-slate-500">Hold Share</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono">{res.acwPct}%</div>
          <div className="text-[11px] text-slate-500">Wrap / ACW Share</div>
        </div>
      </div>
    </div>
  );
}

function FirstContactResolutionAnalyser() {
  const [total, setTotal] = useState(400);
  const [fcr, setFcr] = useState(312);
  const metrics = useMemo(() => calcFcrMetrics(total, fcr), [total, fcr]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Total Eligible Closed Contacts</span>
          <input type="number" min={0} value={total} onChange={(e) => setTotal(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-600 dark:text-slate-400">Resolved on First Contact (No Repeat / Escalation)</span>
          <input type="number" min={0} value={fcr} onChange={(e) => setFcr(Number(e.target.value) || 0)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-xl font-bold font-mono text-emerald-600">{metrics.fcrPct}%</div>
          <div className="text-[11px] text-slate-500">First Contact Resolution</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-xl font-bold font-mono text-amber-600">{metrics.repeatPct}%</div>
          <div className="text-[11px] text-slate-500">Repeat Contact Rate</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-xl font-bold font-mono">{metrics.fcrCount}</div>
          <div className="text-[11px] text-slate-500">First-Call Solved</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-xl font-bold font-mono">{metrics.repeatCount}</div>
          <div className="text-[11px] text-slate-500">Repeat / Escalated</div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart
          data={[
            {label: 'First Contact Resolved', value: metrics.fcrCount, color: '#059669'},
            {label: 'Repeat Follow-Ups', value: metrics.repeatCount, color: '#d97706'},
          ]}
          unit="cases"
        />
      </div>
    </div>
  );
}

function AgentProductivityScorecard() {
  const [agent, setAgent] = useState('Priya Nair (AGT-101)');
  const [handledPct, setHandledPct] = useState(92);
  const [handledWeight, setHandledWeight] = useState(25);
  const [fcrPct, setFcrPct] = useState(84);
  const [fcrWeight, setFcrWeight] = useState(30);
  const [slaCompliancePct, setSlaCompliancePct] = useState(89);
  const [slaWeight, setSlaWeight] = useState(25);
  const [qaAttendancePct, setQaAttendancePct] = useState(95);
  const [qaWeight, setQaWeight] = useState(20);

  const res = useMemo(
    () =>
      calcAgentScorecard({
        handledPct,
        handledWeight,
        fcrPct,
        fcrWeight,
        slaCompliancePct,
        slaWeight,
        qaAttendancePct,
        qaWeight,
      }),
    [handledPct, handledWeight, fcrPct, fcrWeight, slaCompliancePct, slaWeight, qaAttendancePct, qaWeight]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <label className="space-y-1 block max-w-md">
          <span className="font-medium text-slate-600 dark:text-slate-400">Agent Evaluated</span>
          <input type="text" value={agent} onChange={(e) => setAgent(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {name: 'Contacts Handled Target %', score: handledPct, setScore: setHandledPct, weight: handledWeight, setWeight: setHandledWeight},
            {name: 'First Contact Resolution %', score: fcrPct, setScore: setFcrPct, weight: fcrWeight, setWeight: setFcrWeight},
            {name: 'Response SLA Compliance %', score: slaCompliancePct, setScore: setSlaCompliancePct, weight: slaWeight, setWeight: setSlaWeight},
            {name: 'QA & Shift Attendance %', score: qaAttendancePct, setScore: setQaAttendancePct, weight: qaWeight, setWeight: setQaWeight},
          ].map((k) => (
            <div key={k.name} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="font-semibold">{k.name}</div>
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-500">Metric Score (0–100)</span>
                <input type="number" min={0} max={100} value={k.score} onChange={(e) => k.setScore(Number(e.target.value) || 0)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-500">Weight</span>
                <input type="number" min={0} max={100} value={k.weight} onChange={(e) => k.setWeight(Number(e.target.value) || 0)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </label>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-slate-500">Overall Weighted Productivity Score — {agent}</div>
          <div className="text-2xl font-bold font-mono text-blue-600">{res.score} / 100</div>
        </div>
        <div className="text-right">
          <div className="text-slate-500">Performance Band (Weight Sum: {res.totalWeight}%)</div>
          <div className="text-base font-semibold">{res.band}</div>
        </div>
      </div>
    </div>
  );
}

function CsatSurveyManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cc_csat"
      title="Customer Satisfaction Survey Manager"
      filenamePrefix="cc-csat-surveys"
      notice="Record 1–5 CSAT customer feedback ratings locally. CSAT % is computed from Satisfied ratings (4 or 5)."
      noticeTone="blue"
      fields={[
        {key: 'surveyId', label: 'Survey Ref', required: true, placeholder: 'CSAT-901'},
        {key: 'ticketNo', label: 'Ticket #', required: true, placeholder: 'TCK-2026-4012'},
        {key: 'channel', label: 'Channel', type: 'select', options: ['Phone', 'Email', 'Live Chat', 'Messaging']},
        {key: 'agentName', label: 'Agent', placeholder: 'Priya Nair'},
        {key: 'rating', label: 'Rating (1–5)', type: 'number', required: true, defaultValue: 5},
        {key: 'surveyDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'feedback', label: 'Customer Feedback', type: 'textarea', placeholder: 'Issue resolved politely on first call.'},
      ]}
      validateBeforeSave={(draft) => {
        const r = Number(draft.rating);
        if (!Number.isFinite(r) || r < 1 || r > 5) return 'CSAT rating must be between 1 and 5.';
        return null;
      }}
      summaryMetrics={(items) => {
        const avg = items.length ? (items.reduce((a, i) => a + Number(i.rating || 0), 0) / items.length).toFixed(2) : '0.00';
        const csatPct = items.length ? Math.round((items.filter((i) => Number(i.rating) >= 4).length / items.length) * 100) : 0;
        return [
          {label: 'Survey Responses', value: items.length},
          {label: 'Average Rating / 5', value: avg},
          {label: 'CSAT Score (4–5)', value: `${csatPct}%`},
        ];
      }}
    />
  );
}

function NetPromoterScoreCalculator() {
  const [raw, setRaw] = useState('10, 9, 9, 8, 7, 10, 6, 9, 4, 10, 8, 9, 5, 10');
  const res = useMemo(() => {
    const nums = raw
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map(Number);
    return calcNpsScore(nums);
  }, [raw]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <span className="font-medium text-slate-600 dark:text-slate-400 block">Enter 0–10 Likelihood-to-Recommend Survey Scores (Promoters 9–10, Passives 7–8, Detractors 0–6)</span>
        <textarea rows={3} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-2xl font-bold font-mono text-blue-600">{res.nps}</div>
          <div className="text-[11px] text-slate-500">Net Promoter Score (-100 to +100)</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono text-emerald-600">{res.promoters} ({res.promoterPct}%)</div>
          <div className="text-[11px] text-slate-500">Promoters (9–10)</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono text-slate-600 dark:text-slate-300">{res.passives} ({res.passivePct}%)</div>
          <div className="text-[11px] text-slate-500">Passives (7–8)</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-lg font-bold font-mono text-rose-600">{res.detractors} ({res.detractorPct}%)</div>
          <div className="text-[11px] text-slate-500">Detractors (0–6)</div>
        </div>
      </div>
    </div>
  );
}

interface QaCriterion {
  id: string;
  label: string;
  weight: number;
  score: number;
  note: string;
}

function QualityEvaluationFormBuilder() {
  const {showToast} = useApp();
  const [agentName, setAgentName] = useState('Priya Nair');
  const [reviewer, setReviewer] = useState('QA Lead - M. Chen');
  const [ticketRef, setTicketRef] = useState('TCK-2026-4012');
  const [criteria, setCriteria] = useState<QaCriterion[]>([
    {id: '1', label: 'Greeting & Identity Verification', weight: 20, score: 20, note: 'Polite opening and verified two identifiers.'},
    {id: '2', label: 'Diagnostic Accuracy & Policy Compliance', weight: 35, score: 32, note: 'Checked billing ledger correctly.'},
    {id: '3', label: 'Empathy & Tone', weight: 25, score: 24, note: 'Calm and reassuring.'},
    {id: '4', label: 'Resolution Summary & Next Steps', weight: 20, score: 18, note: 'Summarised timeline cleanly.'},
  ]);

  const totalMax = criteria.reduce((a, c) => a + c.weight, 0);
  const totalEarned = criteria.reduce((a, c) => a + Math.min(c.weight, Math.max(0, c.score)), 0);
  const pct = totalMax > 0 ? Math.round((totalEarned / totalMax) * 1000) / 10 : 0;

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Agent Evaluated</span>
          <input type="text" value={agentName} onChange={(e) => setAgentName(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">QA Reviewer</span>
          <input type="text" value={reviewer} onChange={(e) => setReviewer(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </label>
        <label className="space-y-1 block">
          <span className="font-medium text-slate-500">Interaction / Ticket Ref</span>
          <input type="text" value={ticketRef} onChange={(e) => setTicketRef(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </label>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-sm">QA Score: <span className="text-blue-600 font-mono">{pct}% ({totalEarned} / {totalMax})</span></div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setCriteria([...criteria, {id: String(Date.now()), label: 'New Criterion', weight: 10, score: 10, note: ''}])}
              className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Criterion
            </button>
            <button
              type="button"
              onClick={async () => {
                const bytes = await generateStructuredPdf(
                  'Call Centre QA Evaluation Report',
                  `Agent: ${agentName} | Reviewer: ${reviewer} | Ref: ${ticketRef} | Score: ${pct}%`,
                  criteria.map((c) => ({
                    heading: `${c.label} (${c.score}/${c.weight})`,
                    lines: [c.note || 'No reviewer note'],
                  }))
                );
                downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `qa-eval-${ticketRef}.pdf`);
                showToast('QA evaluation PDF exported.', 'success');
              }}
              className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Export PDF
            </button>
          </div>
        </div>
        {criteria.map((c, idx) => (
          <div key={c.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center border-t border-slate-100 dark:border-slate-800 pt-2">
            <input
              type="text"
              value={c.label}
              onChange={(e) => setCriteria(criteria.map((x, i) => (i === idx ? {...x, label: e.target.value} : x)))}
              className="sm:col-span-4 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="number"
              min={1}
              value={c.weight}
              onChange={(e) => setCriteria(criteria.map((x, i) => (i === idx ? {...x, weight: Number(e.target.value) || 0} : x)))}
              className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              title="Max Weight"
            />
            <input
              type="number"
              min={0}
              max={c.weight}
              value={c.score}
              onChange={(e) => setCriteria(criteria.map((x, i) => (i === idx ? {...x, score: Number(e.target.value) || 0} : x)))}
              className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              title="Score"
            />
            <input
              type="text"
              value={c.note}
              onChange={(e) => setCriteria(criteria.map((x, i) => (i === idx ? {...x, note: e.target.value} : x)))}
              placeholder="Reviewer observation..."
              className="sm:col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button type="button" onClick={() => setCriteria(criteria.filter((_, i) => i !== idx))} className="sm:col-span-1 text-rose-600 flex justify-end">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function KnowledgeBaseManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b22_cc_kb"
      title="Customer Support Knowledge Base Manager"
      filenamePrefix="cc-knowledge-base"
      notice="Author searchable troubleshooting guides, policy answers, versions, and publication statuses locally."
      noticeTone="slate"
      fields={[
        {key: 'articleCode', label: 'Article ID', required: true, placeholder: 'KB-204'},
        {key: 'title', label: 'Article Title', required: true, placeholder: 'How to Reset Customer 2FA Authenticator'},
        {key: 'category', label: 'Category', required: true, placeholder: 'Account Security'},
        {key: 'version', label: 'Version', defaultValue: 'v1.0'},
        {key: 'status', label: 'Publication Status', type: 'select', options: ['Published', 'Draft', 'Review Needed', 'Archived']},
        {key: 'steps', label: 'Troubleshooting Steps / Body', type: 'textarea', required: true, placeholder: '1. Verify customer photo ID ref...\n2. Clear MFA session...'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const code = String(draft.articleCode || '').trim().toUpperCase();
        if (existing.some((x) => String(x.articleCode || '').trim().toUpperCase() === code)) {
          return `Article ID "${code}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'KB Articles', value: items.length},
        {label: 'Published', value: items.filter((i) => i.status === 'Published').length},
      ]}
    />
  );
}

function ResponseTemplateManager() {
  const {showToast} = useApp();
  const [tpl, setTpl] = useState(
    'Hello {{customer_name}},\n\nThank you for contacting support regarding ticket {{ticket_no}}. Our {{team_name}} specialist has reviewed your request and scheduled an update by {{eta_date}}.\n\nBest regards,\n{{agent_name}}'
  );
  const [varsMap, setVarsMap] = useState<Record<string, string>>({
    customer_name: 'Maya Patel',
    ticket_no: 'TCK-2026-4012',
    team_name: 'Billing Support',
    eta_date: todayYmd(),
    agent_name: 'Priya Nair',
  });

  const rendered = useMemo(() => renderResponseTemplate(tpl, varsMap), [tpl, varsMap]);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-semibold text-sm">Template Editor ({'{{variable}}'} placeholders)</h3>
          <textarea rows={7} value={tpl} onChange={(e) => setTpl(e.target.value)} className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            {rendered.vars.map((v) => (
              <label key={v} className="space-y-0.5 block">
                <span className="text-[11px] font-mono text-slate-500">{`{{${v}}}`}</span>
                <input
                  type="text"
                  value={varsMap[v] ?? ''}
                  onChange={(e) => setVarsMap({...varsMap, [v]: e.target.value})}
                  className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm">Rendered Response Preview</h3>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(rendered.rendered);
                showToast('Rendered response copied.', 'success');
              }}
              className="h-8 px-3 rounded bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
          </div>
          {rendered.missing.length > 0 && (
            <div className="text-amber-600">Unfilled placeholder(s): {rendered.missing.join(', ')}</div>
          )}
          <pre className="whitespace-pre-wrap p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-sans text-xs">
            {rendered.rendered}
          </pre>
        </div>
      </div>

      <GenericCrudRegister
        store="business"
        kind="b22_cc_templates"
        title="Saved Response Templates"
        filenamePrefix="cc-response-templates"
        fields={[
          {key: 'tplCode', label: 'Template Code', required: true, placeholder: 'TPL-REFUND-ACK'},
          {key: 'category', label: 'Category', required: true, placeholder: 'Billing'},
          {key: 'version', label: 'Version', defaultValue: 'v1.2'},
          {key: 'body', label: 'Template Body', type: 'textarea', required: true},
        ]}
      />
    </div>
  );
}

interface ChannelRow {
  channel: string;
  contacts: number;
  avgAhtSec: number;
  fcrPct: number;
  csatPct: number;
}

function ChannelPerformanceAnalyser() {
  const [rows, setRows] = useState<ChannelRow[]>([
    {channel: 'Phone', contacts: 1420, avgAhtSec: 340, fcrPct: 81, csatPct: 88},
    {channel: 'Email', contacts: 980, avgAhtSec: 460, fcrPct: 74, csatPct: 84},
    {channel: 'Live Chat', contacts: 1650, avgAhtSec: 290, fcrPct: 85, csatPct: 91},
    {channel: 'Messaging', contacts: 720, avgAhtSec: 250, fcrPct: 83, csatPct: 89},
  ]);

  const totalContacts = rows.reduce((a, r) => a + r.contacts, 0);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto">
        <div className="font-semibold text-sm mb-2">Omnichannel Support Metrics (Total Contacts: {totalContacts})</div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="py-2 pr-3">Channel</th>
              <th className="py-2 pr-3">Contacts</th>
              <th className="py-2 pr-3">AHT (sec)</th>
              <th className="py-2 pr-3">FCR %</th>
              <th className="py-2 pr-3">CSAT %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r, idx) => (
              <tr key={r.channel}>
                <td className="py-2 pr-3 font-medium">{r.channel}</td>
                <td className="py-2 pr-3">
                  <input type="number" min={0} value={r.contacts} onChange={(e) => setRows(rows.map((x, i) => (i === idx ? {...x, contacts: Number(e.target.value) || 0} : x)))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </td>
                <td className="py-2 pr-3">
                  <input type="number" min={0} value={r.avgAhtSec} onChange={(e) => setRows(rows.map((x, i) => (i === idx ? {...x, avgAhtSec: Number(e.target.value) || 0} : x)))} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </td>
                <td className="py-2 pr-3">
                  <input type="number" min={0} max={100} value={r.fcrPct} onChange={(e) => setRows(rows.map((x, i) => (i === idx ? {...x, fcrPct: Number(e.target.value) || 0} : x)))} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </td>
                <td className="py-2 pr-3">
                  <input type="number" min={0} max={100} value={r.csatPct} onChange={(e) => setRows(rows.map((x, i) => (i === idx ? {...x, csatPct: Number(e.target.value) || 0} : x)))} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="font-semibold mb-2">Volume Share by Channel</div>
          <MiniBarSvgChart data={rows.map((r) => ({label: r.channel, value: r.contacts, color: '#2563eb'}))} unit="contacts" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="font-semibold mb-2">CSAT % by Channel</div>
          <MiniBarSvgChart data={rows.map((r) => ({label: r.channel, value: r.csatPct, color: '#059669'}))} unit="%" />
        </div>
      </div>
    </div>
  );
}

const CC_SHORTCUTS = [
  ['b22-2101-call-centre-agent-profile-manager', '#2101 Agent Profiles'],
  ['b22-2102-call-centre-team-and-department-organiser', '#2102 Teams & Depts'],
  ['b22-2103-customer-support-ticket-intake-manager', '#2103 Ticket Intake'],
  ['b22-2104-support-ticket-classification-manager', '#2104 Classifications'],
  ['b22-2105-customer-support-ticket-assignment-planner', '#2105 Assignments'],
  ['b22-2106-customer-support-ticket-queue-board', '#2106 Queue Board'],
  ['b22-2107-customer-support-sla-calculator', '#2107 SLA Calculator'],
  ['b22-2108-customer-support-response-time-analyser', '#2108 Response Times'],
  ['b22-2109-customer-support-resolution-tracker', '#2109 Resolutions'],
  ['b22-2110-customer-escalation-workflow-manager', '#2110 Escalations'],
  ['b22-2111-customer-complaint-management-workspace', '#2111 Complaints'],
  ['b22-2112-customer-callback-scheduler', '#2112 Callbacks'],
  ['b22-2113-call-centre-shift-roster-planner', '#2113 Shift Roster'],
  ['b22-2114-call-centre-staffing-requirement-calculator', '#2114 Staffing Erlang'],
  ['b22-2115-call-volume-forecasting-worksheet', '#2115 Call Forecast'],
  ['b22-2116-average-handling-time-calculator', '#2116 AHT Calculator'],
  ['b22-2117-first-contact-resolution-analyser', '#2117 FCR Analyser'],
  ['b22-2118-agent-productivity-scorecard', '#2118 Agent Scorecard'],
  ['b22-2119-customer-satisfaction-survey-manager', '#2119 CSAT Surveys'],
  ['b22-2120-net-promoter-score-calculator', '#2120 NPS Calculator'],
  ['b22-2121-call-centre-quality-evaluation-form-builder', '#2121 QA Evaluation'],
  ['b22-2122-customer-support-knowledge-base-manager', '#2122 Knowledge Base'],
  ['b22-2123-customer-support-response-template-manager', '#2123 Templates'],
  ['b22-2124-customer-support-channel-performance-analyser', '#2124 Channel Analytics'],
] as const;

function CallCentreDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: agents} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cc_agent');
  const {items: tickets} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cc_tickets');
  const {items: callbacks} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cc_callbacks');
  const {items: escalations} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cc_escalations');
  const {items: csat} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cc_csat');
  const {items: kb} = useLocalKindStore<{id: string; kind: string} & Record<string, unknown>>('business', 'b22_cc_kb');

  const openTickets = tickets.filter((t) => !['Resolved', 'Closed'].includes(String(t.status))).length;
  const csatAvg = csat.length ? (csat.reduce((a, i) => a + Number(i.rating || 0), 0) / csat.length).toFixed(2) : '—';

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          {label: 'Active Agents', value: agents.filter((a) => a.status === 'Active').length},
          {label: 'Open Tickets', value: openTickets},
          {label: 'Pending Callbacks', value: callbacks.filter((c) => c.status === 'Scheduled').length},
          {label: 'Open Escalations', value: escalations.filter((e) => ['Open', 'Investigating'].includes(String(e.status))).length},
          {label: 'CSAT Avg / 5', value: csatAvg},
          {label: 'KB Articles', value: kb.length},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-xl font-bold font-mono">{m.value}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold text-sm">Quick Launch — Suite 84 Call Centre & Customer Support (#2101–#2124)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {CC_SHORTCUTS.map(([id, label]) => (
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
