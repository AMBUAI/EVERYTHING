import React, {useMemo, useState} from 'react';
import {Shield, Truck} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbGetAll} from '../../storage/db';
import {createSharedReminderB14, daysBetweenYmd, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice} from '../../utils/batch16Shared';
import {
  calcFleetOperatingCost,
  calcTripProfitability,
  checkPayloadCapacity,
  evaluateVehicleReplacement,
} from './batch17FleetEngines';

const OperatingCostTool: React.FC = () => {
  const [km, setKm] = useState(12500);
  const [fuel, setFuel] = useState(2950);
  const [maint, setMaint] = useState(840);
  const [ins, setIns] = useState(420);
  const [misc, setMisc] = useState(310);
  const res = useMemo(() => calcFleetOperatingCost({distanceKm: km, fuelCost: fuel, maintenanceCost: maint, insuranceCost: ins, tollsAndMiscCost: misc}), [km, fuel, maint, ins, misc]);
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          ['Total Distance (km)', km, setKm],
          ['Fuel Cost', fuel, setFuel],
          ['Maintenance', maint, setMaint],
          ['Insurance', ins, setIns],
          ['Tolls & Misc', misc, setMisc],
        ].map(([label, val, setter]) => (
          <label key={String(label)} className="space-y-1"><span className="text-slate-500">{String(label)}</span><input type="number" step="any" value={Number(val)} onChange={(e) => (setter as React.Dispatch<React.SetStateAction<number>>)(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        ))}
      </div>
      {!res.ok ? <div className="text-rose-600">{res.error}</div> : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold">{res.totalCost.toFixed(2)}</div><div className="font-sans text-slate-500">Total Operating Cost</div></div>
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-xl font-bold">{res.costPerKm.toFixed(4)} / km</div><div className="font-sans text-slate-600">Cost Per Kilometre</div></div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <MiniBarSvgChart data={res.breakdownPct.map((b) => ({label: `${b.label} (${b.pct}%)`, value: b.amount}))} />
          </div>
        </div>
      )}
    </div>
  );
};

const LoadPlannerTool: React.FC = () => {
  const [maxPayload, setMaxPayload] = useState(1800);
  const [items, setItems] = useState([
    {id: 'l1', label: 'Pallet A (Beverages)', weightKg: 640},
    {id: 'l2', label: 'Pallet B (Dry Goods)', weightKg: 520},
    {id: 'l3', label: 'Pallet C (Hardware)', weightKg: 490},
  ]);
  const [lbl, setLbl] = useState('');
  const [wt, setWt] = useState(200);
  const res = useMemo(() => checkPayloadCapacity(maxPayload, items), [maxPayload, items]);
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-end">
        <label className="space-y-1"><span className="text-slate-500">Vehicle Payload Cap (kg)</span><input type="number" value={maxPayload} onChange={(e) => setMaxPayload(Number(e.target.value))} className="block w-36 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <input value={lbl} onChange={(e) => setLbl(e.target.value)} placeholder="Cargo item" className="flex-1 min-w-[160px] h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <label className="space-y-1"><span className="text-slate-500">Weight (kg)</span><input type="number" value={wt} onChange={(e) => setWt(Number(e.target.value))} className="block w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <button type="button" onClick={() => { if (!lbl.trim()) return; setItems([...items, {id: makeB14Id('ld'), label: lbl.trim(), weightKg: wt}]); setLbl(''); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Cargo</button>
      </div>
      <div className={`rounded-xl border p-4 font-mono ${res.overloaded ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-emerald-300 bg-emerald-50 text-emerald-800'}`}>
        <div className="text-lg font-bold">{res.totalLoadKg} / {maxPayload} kg ({res.utilisationPct}%) — {res.overloaded ? 'OVERLOAD WARNING!' : `${res.remainingKg} kg headroom`}</div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
        {items.map((it) => (
          <div key={it.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
            <span>{it.label}</span>
            <span className="font-mono">{it.weightKg} kg <button type="button" onClick={() => setItems(items.filter((x) => x.id !== it.id))} className="ml-2 text-rose-600 font-sans">Remove</button></span>
          </div>
        ))}
      </div>
    </div>
  );
};

const TripProfitabilityTool: React.FC = () => {
  const [rev, setRev] = useState(950);
  const [fuel, setFuel] = useState(210);
  const [tolls, setTolls] = useState(45);
  const [driver, setDriver] = useState(260);
  const [other, setOther] = useState(35);
  const res = useMemo(() => calcTripProfitability({freightRevenue: rev, fuelCost: fuel, tollsCost: tolls, driverAllowance: driver, otherTripCost: other}), [rev, fuel, tolls, driver, other]);
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          ['Freight Revenue', rev, setRev],
          ['Fuel Cost', fuel, setFuel],
          ['Tolls / Ferries', tolls, setTolls],
          ['Driver Pay', driver, setDriver],
          ['Other Trip Costs', other, setOther],
        ].map(([label, val, setter]) => (
          <label key={String(label)} className="space-y-1"><span className="text-slate-500">{String(label)}</span><input type="number" value={Number(val)} onChange={(e) => (setter as React.Dispatch<React.SetStateAction<number>>)(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.totalCosts.toFixed(2)}</div><div className="font-sans text-slate-500">Total Trip Costs</div></div>
        <div className={`rounded-xl border p-3 ${res.profitable ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-rose-300 bg-rose-50 text-rose-800'}`}><div className="text-lg font-bold">{res.netContribution.toFixed(2)}</div><div className="font-sans">Net Contribution</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{res.marginPct}%</div><div className="font-sans text-slate-500">Contribution Margin</div></div>
      </div>
    </div>
  );
};

const FleetInsuranceLinkerTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [policies, setPolicies] = useState<Array<{id: string; policyName?: string; insurer?: string; insuredPersonOrAsset?: string; endDate?: string}>>([]);
  const [claims, setClaims] = useState<Array<{id: string; claimNo?: string; category?: string; status?: string; claimedAmount?: number}>>([]);
  React.useEffect(() => {
    dbGetAll<{id: string; kind?: string; category?: string; policyName?: string; insurer?: string; insuredPersonOrAsset?: string; endDate?: string; claimNo?: string; status?: string; claimedAmount?: number}>('business').then((all) => {
      setPolicies(all.filter((x) => x.kind === 'b15_ins_policy'));
      setClaims(all.filter((x) => x.kind === 'b15_ins_claim'));
    });
  }, []);
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Reads directly from your existing Insurance Policy (#1401) and Insurance Claim (#1405) stores without duplicating records." />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onOpenTool?.('b15-1401-policy-register')} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5"><Shield className="w-3.5 h-3.5" /> Open Insurance Policies (#1401)</button>
        <button type="button" onClick={() => onOpenTool?.('b15-1405-claim-register')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5">Open Insurance Claims (#1405)</button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Registered Insurance Policies ({policies.length})</div>
          {policies.length === 0 ? <div className="text-slate-500">No policies saved yet in Suite 56.</div> : policies.map((p) => (
            <div key={p.id} className="border-b border-slate-100 dark:border-slate-800 py-1.5">{p.policyName} — {p.insurer} ({p.insuredPersonOrAsset}, exp {p.endDate})</div>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Registered Insurance Claims ({claims.length})</div>
          {claims.length === 0 ? <div className="text-slate-500">No claims saved yet in Suite 56.</div> : claims.map((c) => (
            <div key={c.id} className="border-b border-slate-100 dark:border-slate-800 py-1.5">{c.claimNo} · {c.status} · {c.claimedAmount}</div>
          ))}
        </div>
      </div>
    </div>
  );
};

const ReplacementPlannerTool: React.FC = () => {
  const [age, setAge] = useState(6);
  const [maxAge, setMaxAge] = useState(5);
  const [odo, setOdo] = useState(215000);
  const [maxOdo, setMaxOdo] = useState(200000);
  const [maintCost, setMaintCost] = useState(7200);
  const [resale, setResale] = useState(16000);
  const [newCost, setNewCost] = useState(52000);
  const [savings, setSavings] = useState(8500);

  const res = useMemo(() => evaluateVehicleReplacement({ageYears: age, maxAgeThreshold: maxAge, odometerKm: odo, maxKmThreshold: maxOdo, annualMaintenanceCost: maintCost, currentResaleValue: resale, newVehicleNetCost: newCost, newVehicleAnnualSavings: savings}), [age, maxAge, odo, maxOdo, maintCost, resale, newCost, savings]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Manual capital planning aid only — never initiates procurement or purchasing decisions automatically." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Current Age (yrs)', age, setAge],
          ['Age Threshold (yrs)', maxAge, setMaxAge],
          ['Current Odometer km', odo, setOdo],
          ['Km Threshold', maxOdo, setMaxOdo],
          ['Annual Maint Cost', maintCost, setMaintCost],
          ['Current Resale Value', resale, setResale],
          ['New Vehicle Cost', newCost, setNewCost],
          ['Est Annual Op Savings', savings, setSavings],
        ].map(([label, val, setter]) => (
          <label key={String(label)} className="space-y-1"><span className="text-slate-500">{String(label)}</span><input type="number" value={Number(val)} onChange={(e) => (setter as React.Dispatch<React.SetStateAction<number>>)(Number(e.target.value))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold text-sm">{res.recommendation} · Simple Net Payback: {res.simplePaybackYears ?? 'N/A'} yrs</div>
        {res.flagsTriggered.map((f) => <div key={f} className="text-amber-700 dark:text-amber-300">• {f}</div>)}
      </div>
    </div>
  );
};

const FleetDashboardTool: React.FC<{onOpenTool?: (id: string) => void}> = ({onOpenTool}) => {
  const [counts, setCounts] = useState({vehicles: 0, dispatches: 0, maintenance: 0, downtime: 0, spares: 0});
  React.useEffect(() => {
    dbGetAll<{kind?: string}>('business').then((all) => {
      const k = (kind: string) => all.filter((x) => x.kind === kind).length;
      setCounts({vehicles: k('b17_flt_vehicle'), dispatches: k('b17_flt_dispatch'), maintenance: k('b17_flt_maint'), downtime: k('b17_flt_downtime'), spares: k('b17_flt_spares')});
    });
  }, []);
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {Object.entries(counts).map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-xl font-bold font-mono">{v}</div><div className="capitalize text-slate-500">{k}</div></div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {[
          ['b17-1601-fleet-vehicle-register', 'Vehicles'],
          ['b17-1607-fleet-fuel-consumption-analyser', 'Fuel Analyser'],
          ['b17-1609-fleet-maintenance-planner', 'Maintenance'],
          ['b17-1613-fleet-operating-cost-analyser', 'Cost / km'],
          ['b17-1619-fleet-trip-profitability-calculator', 'Trip Margin'],
        ].map(([id, label]) => (
          <button key={id} type="button" onClick={() => onOpenTool?.(id)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center gap-1.5"><Truck className="w-3.5 h-3.5 text-blue-600" /> {label}</button>
        ))}
      </div>
    </div>
  );
};

export function renderBatch17FleetPartB(props: ToolComponentProps): React.ReactElement | null {
  const {showToast} = useApp();
  const k = props.tool.componentKey;
  if (!['b17-1613', 'b17-1614', 'b17-1615', 'b17-1616', 'b17-1617', 'b17-1618', 'b17-1619', 'b17-1620', 'b17-1621', 'b17-1622', 'b17-1623', 'b17-1624', 'b17-1625'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b17-1613' && <OperatingCostTool />}
      {k === 'b17-1614' && (
        <GenericCrudRegister store="business" kind="b17_flt_hos" title="Fleet Driver Duty Hours Register" filenamePrefix="driver-duty-hours" notice="Manual shift & break recordkeeping only — does NOT substitute for certified statutory ELD / Tachograph HOS compliance systems." fields={[
          {key: 'driverName', label: 'Driver Name', required: true},
          {key: 'dateYmd', label: 'Shift Date', type: 'date', defaultValue: todayYmd()},
          {key: 'drivingHours', label: 'Driving Hours', type: 'number', required: true, defaultValue: 7.5},
          {key: 'onDutyOtherHours', label: 'Non-Driving Duty Hrs', type: 'number', defaultValue: 1.5},
          {key: 'breakMinutes', label: 'Rest Break (min)', type: 'number', defaultValue: 45},
        ]} />
      )}
      {k === 'b17-1615' && (
        <GenericCrudRegister store="contacts" kind="b17_flt_driver_doc" title="Fleet Driver Licence & Document Monitor" filenamePrefix="driver-documents" fields={[
          {key: 'driverName', label: 'Driver Name', required: true},
          {key: 'docType', label: 'Document Type', type: 'select', options: ['Driving Licence', 'Medical Certificate', 'Hazmat Endorsement', 'Defensive Driving Cert']},
          {key: 'expiryDate', label: 'Expiry Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'status', label: 'Verification', type: 'select', options: ['Valid', 'Renewal Pending', 'Expired']},
        ]} extraBadges={(it) => {
          const left = daysBetweenYmd(todayYmd(), String(it.expiryDate || todayYmd()));
          return <button type="button" onClick={() => { void createSharedReminderB14({title: `Driver Doc Expiry: ${it.driverName}`, description: String(it.docType), date: String(it.expiryDate)}); showToast('Reminder created.', 'success'); }} className={`px-2 py-0.5 rounded font-mono ${left <= 30 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{left}d (+Rem)</button>;
        }} />
      )}
      {k === 'b17-1616' && <LoadPlannerTool />}
      {k === 'b17-1617' && (
        <GenericCrudRegister store="business" kind="b17_flt_cargo" title="Fleet Cargo Delivery Register" filenamePrefix="cargo-deliveries" fields={[
          {key: 'waybillRef', label: 'Waybill / POD Ref', required: true},
          {key: 'vehicleId', label: 'Assigned Vehicle', required: true},
          {key: 'consignee', label: 'Recipient / Client', required: true},
          {key: 'deliveryDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'packagesCount', label: 'Packages / Pallets', type: 'number', defaultValue: 1},
          {key: 'status', label: 'Delivery Status', type: 'select', options: ['Loaded', 'Out for Delivery', 'Delivered (POD)', 'Exception']},
        ]} />
      )}
      {k === 'b17-1618' && (
        <GenericCrudRegister store="finance" kind="b17_flt_route_exp" title="Fleet Route Expense Register" filenamePrefix="route-expenses" fields={[
          {key: 'tripRef', label: 'Trip / Dispatch Ref', required: true},
          {key: 'vehicleId', label: 'Vehicle', required: true},
          {key: 'expenseType', label: 'Type', type: 'select', options: ['Toll', 'Parking', 'Ferry / Border Fee', 'Permit', 'Driver Subsistence']},
          {key: 'amount', label: 'Amount', type: 'number', required: true, defaultValue: 0},
          {key: 'dateYmd', label: 'Date', type: 'date', defaultValue: todayYmd()},
        ]} />
      )}
      {k === 'b17-1619' && <TripProfitabilityTool />}
      {k === 'b17-1620' && (
        <B15PrivacyPinGate configKey="pin_b17_flt_accident" label="Fleet Accident & Incident Register" notice="Sensitive incident logs and witness details guarded locally by optional PIN.">
          <GenericCrudRegister store="business" kind="b17_flt_accident" title="Fleet Accident & Incident Register" filenamePrefix="fleet-incidents" fields={[
            {key: 'incidentRef', label: 'Incident Ref', required: true},
            {key: 'vehicleId', label: 'Vehicle', required: true},
            {key: 'driverName', label: 'Driver'},
            {key: 'dateYmd', label: 'Incident Date', type: 'date', defaultValue: todayYmd()},
            {key: 'severity', label: 'Severity', type: 'select', options: ['Minor Scrape', 'Property Damage', 'Roadside Breakdown', 'Major Collision']},
            {key: 'description', label: 'Summary & Actions', type: 'textarea', required: true},
          ]} />
        </B15PrivacyPinGate>
      )}
      {k === 'b17-1621' && <FleetInsuranceLinkerTool onOpenTool={props.onOpenTool} />}
      {k === 'b17-1622' && (
        <GenericCrudRegister store="business" kind="b17_flt_spares" title="Fleet Spare Parts Register" filenamePrefix="fleet-spare-parts" fields={[
          {key: 'partNo', label: 'Part SKU / No', required: true},
          {key: 'partName', label: 'Spare Part Name', required: true},
          {key: 'compatibleVehicles', label: 'Compatible Fleet Vehicles'},
          {key: 'qtyInStock', label: 'Stock Qty', type: 'number', required: true, defaultValue: 4},
          {key: 'reorderLevel', label: 'Reorder Threshold', type: 'number', defaultValue: 2},
          {key: 'unitCost', label: 'Unit Cost', type: 'number', defaultValue: 0},
        ]} extraBadges={(it) => {
          const low = Number(it.qtyInStock || 0) <= Number(it.reorderLevel || 0);
          return <span className={`px-2 py-0.5 rounded ${low ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>{low ? 'Reorder Alert' : 'In Stock'}</span>;
        }} />
      )}
      {k === 'b17-1623' && <ReplacementPlannerTool />}
      {k === 'b17-1624' && (
        <GenericCrudRegister store="business" kind="b17_flt_compliance" title="Fleet Compliance Document Checklist" filenamePrefix="fleet-compliance" fields={[
          {key: 'vehicleOrRegion', label: 'Vehicle / Jurisdiction', required: true},
          {key: 'requirement', label: 'Document / Permit Item', required: true},
          {key: 'expiryDate', label: 'Renewal Due', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Check Status', type: 'select', options: ['Compliant / On File', 'Renewal Needed', 'Missing']},
        ]} />
      )}
      {k === 'b17-1625' && <FleetDashboardTool onOpenTool={props.onOpenTool} />}
    </ToolShell>
  );
}
