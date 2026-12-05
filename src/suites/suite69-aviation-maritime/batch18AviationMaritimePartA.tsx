import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {createSharedReminderB14, daysBetweenYmd, escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {buildHtmlDocumentBlob, GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  calcComponentRemainingLife,
  calcFlightScheduleDelays,
  detectResourceTimeOverlaps,
  hmToMinutes,
  validateManifestPassenger,
  type FlightScheduleRow,
} from './batch18AviationMaritimeEngines';

const OPS_NOTICE =
  'Planning, scheduling & manual recordkeeping aid ONLY — NOT a certified flight planning, air traffic control, airworthiness, or maritime navigation safety system.';

const StandAllocationTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; standCode: string; aircraftTail: string; dateYmd: string; startHm: string; endHm: string}>('business', 'b18_avm_stands');
  const [standCode, setStandCode] = useState('Stand A4');
  const [aircraftTail, setAircraftTail] = useState('N402AV');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [startHm, setStartHm] = useState('08:30');
  const [endHm, setEndHm] = useState('10:15');

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={OPS_NOTICE} tone="amber" />
      <form onSubmit={async (e) => {
        e.preventDefault();
        const chk = detectResourceTimeOverlaps(
          {resourceKey: standCode, dateYmd, startHm, endHm},
          items.map((i) => ({id: i.id, resourceKey: i.standCode, dateYmd: i.dateYmd, startHm: i.startHm, endHm: i.endHm}))
        );
        if (!chk.ok) { showToast(chk.error || 'Stand overlap detected.', 'error'); return; }
        await saveItem({standCode, aircraftTail, dateYmd, startHm, endHm});
        showToast('Airport stand allocated.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
        <label className="space-y-1"><span className="text-slate-500">Stand / Gate</span><input value={standCode} onChange={(e) => setStandCode(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Aircraft Tail</span><input value={aircraftTail} onChange={(e) => setAircraftTail(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Date</span><input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Arrival (HH:MM)</span><input type="time" value={startHm} onChange={(e) => setStartHm(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Departure (HH:MM)</span><input type="time" value={endHm} onChange={(e) => setEndHm(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <button type="submit" className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Assign Stand</button>
      </form>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold text-sm">Visual Stand Occupancy Timeline (24h Window)</div>
        {items.length > 0 && (
          <svg viewBox={`0 0 600 ${items.length * 26 + 18}`} className="w-full h-auto">
            {items.map((it, idx) => {
              const s = Math.max(0, hmToMinutes(it.startHm) || 0);
              const e = Math.max(s + 30, hmToMinutes(it.endHm) || s + 60);
              const x = 140 + Math.round((s / 1440) * 430);
              const w = Math.max(12, Math.round(((e - s) / 1440) * 430));
              const y = 8 + idx * 26;
              return (
                <g key={it.id}>
                  <text x="4" y={y + 13} fontSize="10" fill="currentColor" className="text-slate-600 dark:text-slate-300">{it.standCode} ({it.aircraftTail})</text>
                  <rect x={x} y={y + 2} width={w} height="15" rx="3" fill="#0284c7" />
                  <text x={x + w + 4} y={y + 13} fontSize="9" fill="currentColor" className="font-mono text-slate-500">{it.startHm}-{it.endHm}</text>
                </g>
              );
            })}
          </svg>
        )}
        {items.map((it) => (
          <div key={it.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
            <span><strong>{it.standCode}</strong> — {it.aircraftTail} on {it.dateYmd} ({it.startHm}–{it.endHm})</span>
            <button type="button" onClick={() => void removeItem(it.id)} className="text-rose-600">Remove</button>
          </div>
        ))}
      </div>
    </div>
  );
};

const FlightScheduleComparisonTool: React.FC = () => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<FlightScheduleRow[]>([
    {flightNo: 'AM-104', route: 'LHR–FRA', dateYmd: todayYmd(), scheduledDepHm: '08:00', actualDepHm: '08:12', scheduledArrHm: '10:30', actualArrHm: '10:38', sourceLabel: 'Manual Operator Log'},
    {flightNo: 'AM-212', route: 'FRA–MAD', dateYmd: todayYmd(), scheduledDepHm: '12:00', actualDepHm: '12:35', scheduledArrHm: '14:40', actualArrHm: '15:10', sourceLabel: 'Manual Operator Log'},
  ]);
  const [csvText, setCsvText] = useState('');
  const [flightNo, setFlightNo] = useState('AM-305');
  const [route, setRoute] = useState('MAD–LIS');
  const [sDep, setSDep] = useState('16:00');
  const [aDep, setADep] = useState('16:04');
  const [sArr, setSArr] = useState('17:20');
  const [aArr, setAArr] = useState('17:22');
  const analysis = useMemo(() => calcFlightScheduleDelays(rows), [rows]);

  const handleImportCsv = () => {
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed: FlightScheduleRow[] = [];
    for (const line of lines) {
      const parts = line.split(',').map((p) => p.trim());
      if (parts.length >= 6 && parts[0].toLowerCase() !== 'flightno') {
        parsed.push({
          flightNo: parts[0],
          route: parts[1],
          dateYmd: todayYmd(),
          scheduledDepHm: parts[2],
          actualDepHm: parts[3],
          scheduledArrHm: parts[4],
          actualArrHm: parts[5],
          sourceLabel: 'Imported CSV File',
        });
      }
    }
    if (!parsed.length) { showToast('Provide rows: FlightNo,Route,SchDep,ActDep,SchArr,ActArr', 'error'); return; }
    setRows([...rows, ...parsed]);
    setCsvText('');
    showToast(`Imported ${parsed.length} flight rows from CSV.`, 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Delay & punctuality figures are calculated strictly from manually entered or user-imported schedule files — NOT live ATC/radar feeds." tone="amber" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-end">
          <input value={flightNo} onChange={(e) => setFlightNo(e.target.value)} placeholder="Flight #" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={route} onChange={(e) => setRoute(e.target.value)} placeholder="Route" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="time" value={sDep} onChange={(e) => setSDep(e.target.value)} title="Scheduled Dep" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="time" value={aDep} onChange={(e) => setADep(e.target.value)} title="Actual Dep" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="time" value={sArr} onChange={(e) => setSArr(e.target.value)} title="Scheduled Arr" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="time" value={aArr} onChange={(e) => setAArr(e.target.value)} title="Actual Arr" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={() => setRows([...rows, {flightNo, route, dateYmd: todayYmd(), scheduledDepHm: sDep, actualDepHm: aDep, scheduledArrHm: sArr, actualArrHm: aArr, sourceLabel: 'Manual Operator Entry'}])} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Flight</button>
        </div>
        <div className="flex flex-wrap gap-2">
          <textarea rows={2} value={csvText} onChange={(e) => setCsvText(e.target.value)} placeholder="Optional CSV lines: AM-401,LHR-AMS,09:00,09:20,11:15,11:30" className="flex-1 p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={handleImportCsv} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 self-end">Import CSV</button>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{analysis.totalFlights}</div><div className="font-sans text-slate-500">Flights Logged</div></div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 p-3"><div className="text-xl font-bold">{analysis.onTimePct}%</div><div className="font-sans text-emerald-800 dark:text-emerald-200">On-Time (&le;15m Arr)</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{analysis.avgArrDelayMin} min</div><div className="font-sans text-slate-500">Avg Arrival Variance</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <MiniBarSvgChart data={analysis.rows.map((r) => ({label: `${r.flightNo} (${r.route})`, value: Math.max(0, r.arrDelayMin), color: r.onTime ? '#10b981' : '#e11d48'}))} unit="min" />
        <div className="mt-2 space-y-1 text-[11px] text-slate-500">
          {analysis.rows.map((r, i) => (
            <div key={i}>{r.flightNo} ({r.route}) — Arr Delay: {r.arrDelayMin} min — Source: <strong>{r.sourceLabel}</strong></div>
          ))}
        </div>
      </div>
    </div>
  );
};

const PassengerManifestTool: React.FC = () => {
  const {items} = useLocalKindStore<{id: string; kind: string; flightRef: string; passengerRef: string; passengerName: string; seatNo: string; boardStatus: string}>('contacts', 'b18_avm_pax');
  return (
    <B15PrivacyPinGate configKey="pin_b18_avm_pax" label="Passenger Manifest Builder" notice="Passenger manifests are personal operational records protected by optional local PIN.">
      <GenericCrudRegister
        store="contacts"
        kind="b18_avm_pax"
        title="Passenger Manifest Builder"
        filenamePrefix="passenger-manifest"
        fields={[
          {key: 'flightRef', label: 'Flight Ref', required: true, defaultValue: 'FL-102'},
          {key: 'passengerRef', label: 'Booking / Ref #', required: true},
          {key: 'passengerName', label: 'Passenger Name (or Initials)', required: true},
          {key: 'seatNo', label: 'Seat #', required: true},
          {key: 'boardStatus', label: 'Status', type: 'select', options: ['Manifested', 'Checked In', 'Boarded', 'Offloaded']},
        ]}
        validateBeforeSave={(draft, existing) =>
          validateManifestPassenger(
            {flightRef: String(draft.flightRef), passengerRef: String(draft.passengerRef), seatNo: String(draft.seatNo)},
            existing.map((e) => ({id: e.id, flightRef: String(e.flightRef || ''), passengerRef: String(e.passengerRef || ''), seatNo: String(e.seatNo || '')}))
          )
        }
        headerActions={
          <div className="flex gap-1.5">
            <button type="button" onClick={async () => {
              const bytes = await generateStructuredPdf('Passenger Manifest', `Total Manifested: ${items.length}`, items.map((p) => ({heading: `${p.flightRef} — Seat ${p.seatNo}`, lines: [`Ref: ${p.passengerRef} | Name: ${p.passengerName} | Status: ${p.boardStatus}`]})));
              downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'passenger-manifest.pdf');
            }} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Manifest PDF</button>
            <button type="button" onClick={() => downloadBlob(buildHtmlDocumentBlob('Passenger Manifest', `<h1>Passenger Manifest</h1><table><tr><th>Flight</th><th>Seat</th><th>Ref</th><th>Passenger</th><th>Status</th></tr>${items.map((p) => `<tr><td>${escHtml(p.flightRef)}</td><td>${escHtml(p.seatNo)}</td><td>${escHtml(p.passengerRef)}</td><td>${escHtml(p.passengerName)}</td><td>${escHtml(p.boardStatus)}</td></tr>`).join('')}</table>`), 'passenger-manifest.html')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">HTML</button>
          </div>
        }
      />
    </B15PrivacyPinGate>
  );
};

export function renderBatch18AviationMaritimePartA(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  const {showToast} = useApp();
  if (!['b18-1726', 'b18-1727', 'b18-1728', 'b18-1729', 'b18-1730', 'b18-1731', 'b18-1732', 'b18-1733', 'b18-1734', 'b18-1735', 'b18-1736', 'b18-1737', 'b18-1738'].includes(k)) {
    return null;
  }

  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b18-1726' && (
        <GenericCrudRegister store="business" kind="b18_avm_aircraft" title="Aircraft Register" filenamePrefix="aircraft-register" notice={OPS_NOTICE} fields={[
          {key: 'tailNo', label: 'Tail / Registration #', required: true},
          {key: 'model', label: 'Manufacturer & Model', required: true},
          {key: 'aircraftType', label: 'Category', type: 'select', options: ['Narrowbody Jet', 'Widebody Jet', 'Turboprop', 'Light Piston', 'Helicopter']},
          {key: 'operator', label: 'Operator'},
          {key: 'status', label: 'Operational Status', type: 'select', options: ['Active', 'Scheduled Maintenance', 'AOG / Parked']},
          {key: 'docRefs', label: 'Local Doc References'},
        ]} />
      )}
      {k === 'b18-1727' && (
        <GenericCrudRegister store="business" kind="b18_avm_flightlog" title="Aircraft Flight Logbook" filenamePrefix="flight-logbook" notice="Manual operator logbook ONLY — entries represent user-recorded figures and are NOT independently verified official/certified flight hours." fields={[
          {key: 'flightDate', label: 'Flight Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'tailNo', label: 'Aircraft Tail', required: true},
          {key: 'departure', label: 'Departure', required: true},
          {key: 'arrival', label: 'Arrival', required: true},
          {key: 'durationHours', label: 'Duration (hrs)', type: 'number', required: true, defaultValue: 1.5},
          {key: 'category', label: 'Flight Category', type: 'select', options: ['Commercial', 'Training', 'Ferry / Positioning', 'Private / Charter']},
        ]} summaryMetrics={(items) => [
          {label: 'Logged Sectors', value: items.length},
          {label: 'Total Manual Hours', value: items.reduce((a, b) => a + Number(b.durationHours || 0), 0).toFixed(1)},
        ]} />
      )}
      {k === 'b18-1728' && (
        <GenericCrudRegister
          store="contacts"
          kind="b18_avm_crew_duty"
          title="Flight Duty Schedule Planner"
          filenamePrefix="flight-duty-schedule"
          notice="Administrative roster tool ONLY — does NOT guarantee FAA/EASA/CAA FTL regulatory compliance unless validated against certified jurisdiction rule sets."
          fields={[
            {key: 'crewName', label: 'Crew Member / ID', required: true},
            {key: 'role', label: 'Role', type: 'select', options: ['Captain', 'First Officer', 'Cabin Lead', 'Flight Attendant', 'Dispatcher']},
            {key: 'dateYmd', label: 'Duty Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'startHm', label: 'Report (HH:MM)', type: 'time', required: true, defaultValue: '06:00'},
            {key: 'endHm', label: 'Release (HH:MM)', type: 'time', required: true, defaultValue: '14:00'},
            {key: 'restNote', label: 'Configured Min Rest Note', defaultValue: '12h planned rest assumption'},
          ]}
          validateBeforeSave={(draft, existing) => {
            const res = detectResourceTimeOverlaps(
              {resourceKey: String(draft.crewName), dateYmd: String(draft.dateYmd), startHm: String(draft.startHm), endHm: String(draft.endHm)},
              existing.map((e) => ({id: e.id, resourceKey: String(e.crewName || ''), dateYmd: String(e.dateYmd || ''), startHm: String(e.startHm || ''), endHm: String(e.endHm || '')}))
            );
            return res.ok ? null : (res.error || 'Crew duty overlap detected.');
          }}
        />
      )}
      {k === 'b18-1729' && (
        <GenericCrudRegister store="business" kind="b18_avm_ac_maint" title="Aircraft Maintenance History Register" filenamePrefix="aircraft-maintenance" notice={OPS_NOTICE} fields={[
          {key: 'tailNo', label: 'Aircraft Tail', required: true},
          {key: 'eventTitle', label: 'Check / Task Description', required: true},
          {key: 'serviceDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'provider', label: 'MRO / Workshop', required: true},
          {key: 'workOrderRef', label: 'Work Order Ref'},
          {key: 'status', label: 'Item Status', type: 'select', options: ['Open Item', 'In Work', 'Closed / Recorded']},
        ]} />
      )}
      {k === 'b18-1730' && (
        <GenericCrudRegister
          store="business"
          kind="b18_avm_comp_life"
          title="Aircraft Component Life Tracker"
          filenamePrefix="component-life"
          notice="Administrative component counter ONLY — does NOT certify airworthiness or substitute for approved Continuing Airworthiness Management software."
          fields={[
            {key: 'partSerial', label: 'Serial / Part ID', required: true},
            {key: 'componentName', label: 'Component Name', required: true},
            {key: 'tailNo', label: 'Installed Aircraft', required: true},
            {key: 'lifeLimitHours', label: 'Configured Limit (Hrs)', type: 'number', defaultValue: 5000},
            {key: 'usedHours', label: 'Manual Used (Hrs)', type: 'number', defaultValue: 4100},
            {key: 'lifeLimitCycles', label: 'Limit (Cycles)', type: 'number', defaultValue: 2500},
            {key: 'usedCycles', label: 'Manual Used (Cycles)', type: 'number', defaultValue: 2250},
          ]}
          extraBadges={(it) => {
            const calc = calcComponentRemainingLife({
              lifeLimitHours: Number(it.lifeLimitHours || 0),
              usedHours: Number(it.usedHours || 0),
              lifeLimitCycles: Number(it.lifeLimitCycles || 0),
              usedCycles: Number(it.usedCycles || 0),
            });
            return <span className={`px-2 py-0.5 rounded font-mono ${calc.approachingLimit ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{calc.remainingHours}h / {calc.remainingCycles}c left</span>;
          }}
        />
      )}
      {k === 'b18-1731' && (
        <GenericCrudRegister store="business" kind="b18_avm_docs" title="Aviation Document Expiry Monitor" filenamePrefix="aviation-documents" notice={OPS_NOTICE} fields={[
          {key: 'docType', label: 'Document Type', type: 'select', options: ['Airworthiness Review', 'Pilot Licence / Medical', 'Radio Station Permit', 'Insurance Cert', 'AOC / Ops Spec']},
          {key: 'docId', label: 'Document ID', required: true},
          {key: 'linkedEntity', label: 'Aircraft Tail / Crew', required: true},
          {key: 'issueDate', label: 'Issue Date', type: 'date', defaultValue: todayYmd()},
          {key: 'expiryDate', label: 'Expiry Date', type: 'date', required: true, defaultValue: todayYmd()},
        ]} extraBadges={(it) => {
          const d = daysBetweenYmd(todayYmd(), String(it.expiryDate || todayYmd()));
          return <button type="button" onClick={() => { void createSharedReminderB14({title: `Aviation Doc Expiry: ${it.docId}`, description: `${it.docType} (${it.linkedEntity})`, date: String(it.expiryDate || todayYmd())}); showToast('Reminder created.', 'success'); }} className={`px-2 py-0.5 rounded font-mono ${d <= 30 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{d}d (+Rem)</button>;
        }} />
      )}
      {k === 'b18-1732' && (
        <GenericCrudRegister store="business" kind="b18_avm_movements" title="Airport Operations Movement Register" filenamePrefix="airport-movements" notice="Local manual movement log ONLY — does NOT retrieve live airport/radar/ACARS operational feeds." fields={[
          {key: 'flightRef', label: 'Flight / Callsign', required: true},
          {key: 'tailNo', label: 'Aircraft Tail', required: true},
          {key: 'movementType', label: 'Movement Type', type: 'select', options: ['Arrival', 'Departure', 'Turnaround', 'Tech Stop']},
          {key: 'dateYmd', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'scheduledHm', label: 'Scheduled (HH:MM)', type: 'time', defaultValue: '10:00'},
          {key: 'actualHm', label: 'Actual Logged (HH:MM)', type: 'time', defaultValue: '10:08'},
        ]} />
      )}
      {k === 'b18-1733' && <StandAllocationTool />}
      {k === 'b18-1734' && (
        <GenericCrudRegister store="business" kind="b18_avm_gse" title="Airport Ground Service Task Register" filenamePrefix="ground-service-tasks" notice={OPS_NOTICE} fields={[
          {key: 'flightRef', label: 'Flight Ref', required: true},
          {key: 'taskName', label: 'Turnaround Task', type: 'select', options: ['Baggage Unload/Load', 'Refuelling', 'Cabin Cleaning', 'Catering Uplift', 'GPU / Pushback']},
          {key: 'team', label: 'Assigned Team', required: true},
          {key: 'targetHm', label: 'Target Finish (HH:MM)', type: 'time', defaultValue: '11:30'},
          {key: 'actualHm', label: 'Actual Finish (HH:MM)', type: 'time'},
          {key: 'status', label: 'Status', type: 'select', options: ['Queued', 'In Progress', 'Completed']},
        ]} extraBadges={(it) => {
          const overdue = it.status !== 'Completed' && it.actualHm && hmToMinutes(String(it.actualHm)) > hmToMinutes(String(it.targetHm));
          return <span className={`px-2 py-0.5 rounded ${overdue ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>{overdue ? 'Delayed' : String(it.status)}</span>;
        }} />
      )}
      {k === 'b18-1735' && <FlightScheduleComparisonTool />}
      {k === 'b18-1736' && (
        <GenericCrudRegister store="finance" kind="b18_avm_fuel" title="Aviation Fuel Consumption Register" filenamePrefix="aviation-fuel" notice="Local fuel uplift & consumption log ONLY — incomplete logs cannot derive certified aircraft performance." fields={[
          {key: 'tailNo', label: 'Aircraft Tail', required: true},
          {key: 'flightRef', label: 'Flight / Sector Ref', required: true},
          {key: 'dateYmd', label: 'Uplift Date', type: 'date', defaultValue: todayYmd()},
          {key: 'fuelQty', label: 'Fuel Uplift Qty', type: 'number', required: true, defaultValue: 2400},
          {key: 'unit', label: 'Unit', type: 'select', options: ['Litres', 'US Gallons', 'kg']},
        ]} summaryMetrics={(items) => [
          {label: 'Fuel Uplift Logs', value: items.length},
          {label: 'Total Qty Logged', value: items.reduce((a, b) => a + Number(b.fuelQty || 0), 0).toFixed(0)},
        ]} />
      )}
      {k === 'b18-1737' && <PassengerManifestTool />}
      {k === 'b18-1738' && (
        <GenericCrudRegister store="business" kind="b18_avm_baggage" title="Baggage Register" filenamePrefix="baggage-register" notice="Local baggage tag registry ONLY — does NOT track live SITA/airline RFID feeds without external integration." fields={[
          {key: 'bagTagRef', label: 'Baggage Tag #', required: true},
          {key: 'passengerRef', label: 'Passenger / Journey Ref', required: true},
          {key: 'pieces', label: 'Pieces', type: 'number', defaultValue: 1},
          {key: 'weightKg', label: 'Total Weight (kg)', type: 'number', defaultValue: 20},
          {key: 'status', label: 'Recorded Event', type: 'select', options: ['Checked', 'Loaded', 'Transferred', 'Delivered / Claimed', 'Delayed / Trace']},
        ]} />
      )}
    </ToolShell>
  );
}
