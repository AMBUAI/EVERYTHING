import React, {useEffect, useMemo, useState} from 'react';
import {Plane} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbGetAll} from '../../storage/db';
import {escHtml, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {buildHtmlDocumentBlob, GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  analyzeShipFuelConsumption,
  calcCargoManifestTotals,
  detectResourceTimeOverlaps,
  hmToMinutes,
} from './batch18AviationMaritimeEngines';

const BerthAllocationTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; berthCode: string; vesselName: string; dateYmd: string; startHm: string; endHm: string}>('business', 'b18_mar_berths');
  const [berthCode, setBerthCode] = useState('Berth B-02');
  const [vesselName, setVesselName] = useState('MV Horizon');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [startHm, setStartHm] = useState('06:00');
  const [endHm, setEndHm] = useState('18:00');

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Maritime scheduling aid ONLY — not a certified harbour master radar/AIS traffic control system." tone="amber" />
      <form onSubmit={async (e) => {
        e.preventDefault();
        const chk = detectResourceTimeOverlaps(
          {resourceKey: berthCode, dateYmd, startHm, endHm},
          items.map((i) => ({id: i.id, resourceKey: i.berthCode, dateYmd: i.dateYmd, startHm: i.startHm, endHm: i.endHm}))
        );
        if (!chk.ok) { showToast(chk.error || 'Berth conflict detected.', 'error'); return; }
        await saveItem({berthCode, vesselName, dateYmd, startHm, endHm});
        showToast('Berth allocation saved.', 'success');
      }} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
        <label className="space-y-1"><span className="text-slate-500">Berth Code</span><input value={berthCode} onChange={(e) => setBerthCode(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Vessel Name</span><input value={vesselName} onChange={(e) => setVesselName(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Date</span><input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-slate-500">Berth In</span><input type="time" value={startHm} onChange={(e) => setStartHm(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Sail Out</span><input type="time" value={endHm} onChange={(e) => setEndHm(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <button type="submit" className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Assign Berth</button>
      </form>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold text-sm">Berth Occupancy Schedule SVG</div>
        {items.length > 0 && (
          <svg viewBox={`0 0 600 ${items.length * 26 + 18}`} className="w-full h-auto">
            {items.map((it, idx) => {
              const s = Math.max(0, hmToMinutes(it.startHm) || 0);
              const e = Math.max(s + 30, hmToMinutes(it.endHm) || s + 60);
              const x = 150 + Math.round((s / 1440) * 420);
              const w = Math.max(12, Math.round(((e - s) / 1440) * 420));
              const y = 8 + idx * 26;
              return (
                <g key={it.id}>
                  <text x="4" y={y + 13} fontSize="10" fill="currentColor" className="text-slate-600 dark:text-slate-300">{it.berthCode} · {it.vesselName.slice(0, 14)}</text>
                  <rect x={x} y={y + 2} width={w} height="15" rx="3" fill="#0d9488" />
                  <text x={x + w + 4} y={y + 13} fontSize="9" fill="currentColor" className="font-mono text-slate-500">{it.startHm}-{it.endHm}</text>
                </g>
              );
            })}
          </svg>
        )}
        {items.map((it) => (
          <div key={it.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
            <span><strong>{it.berthCode}</strong> — {it.vesselName} ({it.dateYmd} {it.startHm}–{it.endHm})</span>
            <button type="button" onClick={() => void removeItem(it.id)} className="text-rose-600">Remove</button>
          </div>
        ))}
      </div>
    </div>
  );
};

const CargoManifestTool: React.FC = () => {
  const {items} = useLocalKindStore<{id: string; kind: string; voyageRef: string; itemRef: string; description: string; containerRef: string; qty: number; weightKg: number}>('business', 'b18_mar_cargo');
  const totals = useMemo(() => calcCargoManifestTotals(items.map((i) => ({itemRef: i.itemRef, description: i.description, containerRef: i.containerRef, qty: Number(i.qty || 0), weightKg: Number(i.weightKg || 0)}))), [items]);

  return (
    <div className="space-y-3 text-xs">
      {totals.warnings.length > 0 && <SuiteNotice text={`Completeness Notice: ${totals.warnings[0]}`} tone="amber" />}
      <GenericCrudRegister
        store="business"
        kind="b18_mar_cargo"
        title="Cargo Manifest Builder"
        filenamePrefix="cargo-manifest"
        fields={[
          {key: 'voyageRef', label: 'Voyage / Vessel Ref', required: true},
          {key: 'itemRef', label: 'Bill / Item Ref', required: true},
          {key: 'description', label: 'Cargo Description', required: true},
          {key: 'containerRef', label: 'Container / Package ID'},
          {key: 'qty', label: 'Package Qty', type: 'number', required: true, defaultValue: 10},
          {key: 'weightKg', label: 'Gross Weight (kg)', type: 'number', required: true, defaultValue: 4200},
        ]}
        summaryMetrics={() => [
          {label: 'Manifest Lines', value: totals.lineCount},
          {label: 'Total Packages', value: totals.totalQty},
          {label: 'Total Weight (kg)', value: totals.totalWeightKg.toFixed(1)},
          {label: 'Completeness', value: totals.complete ? 'Complete' : `${totals.warnings.length} Warnings`},
        ]}
        headerActions={
          <div className="flex gap-1.5">
            <button type="button" onClick={async () => {
              const bytes = await generateStructuredPdf('Cargo Manifest', `Total Weight: ${totals.totalWeightKg.toFixed(1)} kg`, items.map((c) => ({heading: `${c.voyageRef} — ${c.itemRef}`, lines: [`${c.description} | Container: ${c.containerRef || 'Missing'} | Qty: ${c.qty} | Weight: ${c.weightKg} kg`]})));
              downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), 'cargo-manifest.pdf');
            }} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Manifest PDF</button>
            <button type="button" onClick={() => downloadBlob(buildHtmlDocumentBlob('Cargo Manifest', `<h1>Cargo Manifest</h1><table><tr><th>Voyage</th><th>Ref</th><th>Cargo</th><th>Container</th><th>Qty</th><th>Weight (kg)</th></tr>${items.map((c) => `<tr><td>${escHtml(c.voyageRef)}</td><td>${escHtml(c.itemRef)}</td><td>${escHtml(c.description)}</td><td>${escHtml(c.containerRef)}</td><td>${c.qty}</td><td>${c.weightKg}</td></tr>`).join('')}</table><p><strong>Total Weight: ${totals.totalWeightKg} kg</strong></p>`), 'cargo-manifest.html')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">HTML</button>
          </div>
        }
      />
    </div>
  );
};

const ShipFuelAnalyserTool: React.FC = () => {
  const {items} = useLocalKindStore<{id: string; kind: string; vesselName: string; voyageRef: string; fuelQty: number; unit: string; operatingHours: number}>('finance', 'b18_mar_fuel');
  const analysis = useMemo(() => analyzeShipFuelConsumption(items.map((i) => ({vesselName: i.vesselName, voyageRef: i.voyageRef, fuelLitresOrTonnes: Number(i.fuelQty || 0), unitLabel: i.unit || 'MT', operatingHours: Number(i.operatingHours || 0)}))), [items]);

  return (
    <div className="space-y-4 text-xs">
      {analysis.completenessWarning && <SuiteNotice text={analysis.completenessWarning} tone="amber" />}
      <GenericCrudRegister
        store="finance"
        kind="b18_mar_fuel"
        title="Ship Fuel Consumption Analyser"
        filenamePrefix="ship-fuel-logs"
        fields={[
          {key: 'vesselName', label: 'Vessel Name', required: true},
          {key: 'voyageRef', label: 'Voyage Ref', required: true},
          {key: 'fuelQty', label: 'Fuel Consumed', type: 'number', required: true, defaultValue: 28},
          {key: 'unit', label: 'Unit', type: 'select', options: ['Metric Tonnes', 'Litres']},
          {key: 'operatingHours', label: 'Operating Hours', type: 'number', required: true, defaultValue: 48},
        ]}
        summaryMetrics={() => [
          {label: 'Voyages Logged', value: analysis.perVoyage.length},
          {label: 'Total Fuel Logged', value: analysis.totalFuel},
          {label: 'Operating Hours', value: analysis.totalHours},
          {label: 'Avg Burn / Hr', value: analysis.avgRatePerHour},
        ]}
      />
      {analysis.perVoyage.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <MiniBarSvgChart data={analysis.perVoyage.map((v) => ({label: `${v.vesselName} (${v.voyageRef})`, value: v.ratePerHour}))} unit="/hr" />
        </div>
      )}
    </div>
  );
};

const SUITE69_SHORTCUTS: Array<[string, string]> = [
  ['b18-1726-aircraft-register', 'Aircraft Register'],
  ['b18-1727-aircraft-flight-logbook', 'Flight Logbook'],
  ['b18-1728-flight-duty-schedule-planner', 'Flight Duty Planner'],
  ['b18-1729-aircraft-maintenance-history-register', 'Aircraft Maintenance'],
  ['b18-1730-aircraft-component-life-tracker', 'Component Life'],
  ['b18-1731-aviation-document-expiry-monitor', 'Aviation Doc Expiry'],
  ['b18-1732-airport-operations-movement-register', 'Airport Movements'],
  ['b18-1733-airport-stand-allocation-planner', 'Stand Allocation'],
  ['b18-1734-airport-ground-service-task-register', 'Ground Service Tasks'],
  ['b18-1735-flight-schedule-comparison-tool', 'Schedule Comparison'],
  ['b18-1736-aviation-fuel-consumption-register', 'Aviation Fuel'],
  ['b18-1737-passenger-manifest-builder', 'Passenger Manifest'],
  ['b18-1738-baggage-register', 'Baggage Register'],
  ['b18-1739-aviation-incident-register', 'Aviation Incidents'],
  ['b18-1740-maritime-vessel-register', 'Vessel Register'],
  ['b18-1741-vessel-voyage-register', 'Voyage Register'],
  ['b18-1742-port-call-scheduler', 'Port Call Scheduler'],
  ['b18-1743-berth-allocation-planner', 'Berth Allocation'],
  ['b18-1744-cargo-manifest-builder', 'Cargo Manifest'],
  ['b18-1745-container-movement-register', 'Container Movements'],
  ['b18-1746-maritime-vessel-maintenance-register', 'Vessel Maintenance'],
  ['b18-1747-ship-fuel-consumption-analyser', 'Ship Fuel Analyser'],
  ['b18-1748-maritime-crew-duty-register', 'Maritime Crew Duty'],
  ['b18-1749-port-equipment-allocation-register', 'Port Equipment'],
];

const AviationMaritimeDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [counts, setCounts] = useState({aircraft: 0, vessels: 0, voyages: 0, incidents: 0, cargo: 0, stands: 0});
  useEffect(() => {
    dbGetAll<{id: string; kind?: string}>('business').then((biz) => {
      setCounts({
        aircraft: biz.filter((x) => x.kind === 'b18_avm_aircraft').length,
        vessels: biz.filter((x) => x.kind === 'b18_mar_vessels').length,
        voyages: biz.filter((x) => x.kind === 'b18_mar_voyages').length,
        incidents: biz.filter((x) => x.kind === 'b18_avm_incidents').length,
        cargo: biz.filter((x) => x.kind === 'b18_mar_cargo').length,
        stands: biz.filter((x) => x.kind === 'b18_avm_stands').length,
      });
    });
  }, []);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Planning & operations recordkeeping hub ONLY — NOT a certified navigation, air traffic, or maritime safety management system." tone="amber" />
      <div className="flex items-center gap-2 font-bold text-sm"><Plane className="w-4 h-4 text-sky-600" /> Aviation & Maritime Operations Dashboard</div>
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.aircraft}</div><div className="font-sans text-slate-500">Aircraft</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.stands}</div><div className="font-sans text-slate-500">Stands Assigned</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.vessels}</div><div className="font-sans text-slate-500">Vessels</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.voyages}</div><div className="font-sans text-slate-500">Voyages</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{counts.cargo}</div><div className="font-sans text-slate-500">Cargo Lines</div></div>
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-3"><div className="text-xl font-bold">{counts.incidents}</div><div className="font-sans text-rose-800 dark:text-rose-200">Incidents</div></div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-semibold text-sm">All Suite 69 Aviation & Maritime Tools</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SUITE69_SHORTCUTS.map(([id, label]) => (
            <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left font-medium truncate">
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export function renderBatch18AviationMaritimePartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!['b18-1739', 'b18-1740', 'b18-1741', 'b18-1742', 'b18-1743', 'b18-1744', 'b18-1745', 'b18-1746', 'b18-1747', 'b18-1748', 'b18-1749', 'b18-1750'].includes(k)) {
    return null;
  }

  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b18-1739' && (
        <B15PrivacyPinGate configKey="pin_b18_avm_incidents" label="Aviation Incident Register" notice="Sensitive incident records protected by local PIN. Does NOT replace official statutory aviation authority incident reporting.">
          <GenericCrudRegister store="business" kind="b18_avm_incidents" title="Aviation Incident Register" filenamePrefix="aviation-incidents" fields={[
            {key: 'incidentRef', label: 'Incident Ref', required: true},
            {key: 'tailNo', label: 'Aircraft Tail', required: true},
            {key: 'dateYmd', label: 'Date', type: 'date', defaultValue: todayYmd()},
            {key: 'category', label: 'Category', type: 'select', options: ['Ground Handling', 'Bird Strike', 'Technical / Dispatch', 'Cabin / Passenger', 'Ramp Safety']},
            {key: 'status', label: 'Investigation', type: 'select', options: ['Reported', 'Review Open', 'CAPA Assigned', 'Closed']},
            {key: 'factualSummary', label: 'Factual Notes & CAPA', type: 'textarea', required: true},
          ]} />
        </B15PrivacyPinGate>
      )}
      {k === 'b18-1740' && (
        <GenericCrudRegister store="business" kind="b18_mar_vessels" title="Maritime Vessel Register" filenamePrefix="maritime-vessels" notice="Administrative vessel registry as entered — verify official registry papers independently." fields={[
          {key: 'vesselName', label: 'Vessel Name', required: true},
          {key: 'imoRef', label: 'IMO / Reg Ref (as entered)', required: true},
          {key: 'vesselType', label: 'Vessel Type', type: 'select', options: ['Container Ship', 'Bulk Carrier', 'Tanker', 'Ro-Ro / Ferry', 'Tug / Workboat']},
          {key: 'flagState', label: 'Flag State'},
          {key: 'capacityDwt', label: 'Capacity / DWT'},
          {key: 'status', label: 'Status', type: 'select', options: ['Active', 'In Port', 'Dry Dock', 'Laid Up']},
        ]} />
      )}
      {k === 'b18-1741' && (
        <GenericCrudRegister store="business" kind="b18_mar_voyages" title="Vessel Voyage Register" filenamePrefix="vessel-voyages" fields={[
          {key: 'voyageRef', label: 'Voyage Ref', required: true},
          {key: 'vesselName', label: 'Vessel Name', required: true},
          {key: 'departurePort', label: 'Departure Port', required: true},
          {key: 'arrivalPort', label: 'Arrival Port', required: true},
          {key: 'etd', label: 'Departure Date', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Status', type: 'select', options: ['Planned', 'Underway', 'Arrived', 'Completed']},
        ]} />
      )}
      {k === 'b18-1742' && (
        <GenericCrudRegister
          store="business"
          kind="b18_mar_portcalls"
          title="Port Call Scheduler"
          filenamePrefix="port-calls"
          fields={[
            {key: 'portAndBerth', label: 'Port / Terminal', required: true},
            {key: 'vesselName', label: 'Vessel Name', required: true},
            {key: 'dateYmd', label: 'Call Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'startHm', label: 'Planned ETA (HH:MM)', type: 'time', required: true, defaultValue: '08:00'},
            {key: 'endHm', label: 'Planned ETD (HH:MM)', type: 'time', required: true, defaultValue: '16:00'},
            {key: 'berthReq', label: 'Berth Requirements', defaultValue: 'Draft 11.5m, 2× STS Cranes'},
          ]}
          validateBeforeSave={(draft, existing) => {
            const res = detectResourceTimeOverlaps(
              {resourceKey: String(draft.portAndBerth), dateYmd: String(draft.dateYmd), startHm: String(draft.startHm), endHm: String(draft.endHm)},
              existing.map((e) => ({id: e.id, resourceKey: String(e.portAndBerth || ''), dateYmd: String(e.dateYmd || ''), startHm: String(e.startHm || ''), endHm: String(e.endHm || '')}))
            );
            return res.ok ? null : (res.error || 'Overlapping port berth schedule.');
          }}
        />
      )}
      {k === 'b18-1743' && <BerthAllocationTool />}
      {k === 'b18-1744' && <CargoManifestTool />}
      {k === 'b18-1745' && (
        <GenericCrudRegister store="business" kind="b18_mar_containers" title="Container Movement Register" filenamePrefix="container-movements" fields={[
          {key: 'containerId', label: 'Container ID (ISO)', required: true},
          {key: 'voyageRef', label: 'Vessel / Voyage Ref', required: true},
          {key: 'originPort', label: 'Origin'},
          {key: 'destPort', label: 'Destination'},
          {key: 'eventDate', label: 'Event Date', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Movement Status', type: 'select', options: ['Received at Gate', 'Loaded on Vessel', 'Discharged', 'Released / Empty Returned']},
        ]} />
      )}
      {k === 'b18-1746' && (
        <GenericCrudRegister store="business" kind="b18_mar_maint" title="Maritime Vessel Maintenance Register" filenamePrefix="vessel-maintenance" fields={[
          {key: 'vesselName', label: 'Vessel Name', required: true},
          {key: 'equipmentRef', label: 'Machinery / System', required: true},
          {key: 'serviceDate', label: 'Service Date', type: 'date', defaultValue: todayYmd()},
          {key: 'provider', label: 'Yard / Contractor'},
          {key: 'status', label: 'Status', type: 'select', options: ['Scheduled', 'Open Item', 'Completed']},
        ]} />
      )}
      {k === 'b18-1747' && <ShipFuelAnalyserTool />}
      {k === 'b18-1748' && (
        <GenericCrudRegister
          store="contacts"
          kind="b18_mar_crew_duty"
          title="Maritime Crew Duty Register"
          filenamePrefix="maritime-crew-duty"
          notice="Administrative watch/duty log ONLY — verify statutory STCW/MLC rest rules externally."
          fields={[
            {key: 'crewName', label: 'Crew Member / Rank', required: true},
            {key: 'vesselName', label: 'Vessel', required: true},
            {key: 'dateYmd', label: 'Watch Date', type: 'date', required: true, defaultValue: todayYmd()},
            {key: 'startHm', label: 'Watch Start (HH:MM)', type: 'time', required: true, defaultValue: '04:00'},
            {key: 'endHm', label: 'Watch End (HH:MM)', type: 'time', required: true, defaultValue: '08:00'},
          ]}
          validateBeforeSave={(draft, existing) => {
            const res = detectResourceTimeOverlaps(
              {resourceKey: String(draft.crewName), dateYmd: String(draft.dateYmd), startHm: String(draft.startHm), endHm: String(draft.endHm)},
              existing.map((e) => ({id: e.id, resourceKey: String(e.crewName || ''), dateYmd: String(e.dateYmd || ''), startHm: String(e.startHm || ''), endHm: String(e.endHm || '')}))
            );
            return res.ok ? null : (res.error || 'Watch overlap detected.');
          }}
        />
      )}
      {k === 'b18-1749' && (
        <GenericCrudRegister store="business" kind="b18_mar_equip" title="Port Equipment Allocation Register" filenamePrefix="port-equipment" fields={[
          {key: 'equipmentName', label: 'Crane / Handler ID', required: true},
          {key: 'berthOrYard', label: 'Assigned Berth / Yard', required: true},
          {key: 'dateYmd', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'operatingHours', label: 'Operating Hours', type: 'number', defaultValue: 6},
          {key: 'status', label: 'Status', type: 'select', options: ['Available', 'Allocated', 'Standby / Maintenance']},
        ]} summaryMetrics={(items) => [
          {label: 'Assigned Equipment', value: items.length},
          {label: 'Total Operating Hrs', value: items.reduce((a, b) => a + Number(b.operatingHours || 0), 0).toFixed(1)},
        ]} />
      )}
      {k === 'b18-1750' && <AviationMaritimeDashboardTool onOpenTool={props.onOpenTool} />}
    </ToolShell>
  );
}
