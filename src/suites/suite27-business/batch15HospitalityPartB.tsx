import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Download, FileText, Trash2, Utensils} from 'lucide-react';
import Decimal from 'decimal.js';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15Notice, listB15Audit, recordB15Audit, type B15AuditEntry} from '../../utils/batch15Shared';
import {generateStructuredPdf} from './batch09BizEngines';
import {
  calcFoodCostPercentage,
  calcHotelMetrics,
  calcServiceChargePool,
  calcTableTurnoverAndRevPash,
  detectRoomBookingConflicts,
  splitRestaurantCheckBySeat,
  type CheckLineItem,
  type RoomStayInput,
  type ServicePoolMember,
} from './batch15HospitalityEngines';
import {HOSP_DISCLAIMER} from './batch15HospitalityPartA';

// ============================================================================
// #1489 Food Waste Register
// ============================================================================
interface WasteRec { id: string; kind: 'b15_hosp_waste'; date: string; item: string; weightKg: number; unitCost: number; reason: 'Spoilage' | 'Over-prep' | 'Trim' | 'Burned' | 'Guest Return'; lossValue: number; }
const FoodWasteRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<WasteRec[]>([]);
  const [item, setItem] = useState('');
  const [weightKg, setWeightKg] = useState('1.5');
  const [unitCost, setUnitCost] = useState('8.5');
  const [reason, setReason] = useState<WasteRec['reason']>('Over-prep');

  const reload = async () => {
    const all = await dbGetAll<WasteRec>('business');
    setRows(all.filter((x) => x.kind === 'b15_hosp_waste').sort((a, b) => b.date.localeCompare(a.date)));
  };
  useEffect(() => { void reload(); }, []);

  const byReason = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.reason, (m.get(r.reason) || 0) + r.lossValue);
    return Array.from(m.entries()).map(([k, v]) => ({reason: k, loss: Number(v.toFixed(2))}));
  }, [rows]);
  const totalLoss = rows.reduce((s, r) => s.plus(r.lossValue), new Decimal(0)).toDecimalPlaces(2).toNumber();
  const maxBar = Math.max(10, ...byReason.map((x) => x.loss));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <label>Food Item<input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Prepped Risotto" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Weight (kg/u)<input type="number" step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Cost / kg<input type="number" step="0.1" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Reason<select value={reason} onChange={(e) => setReason(e.target.value as WasteRec['reason'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Spoilage', 'Over-prep', 'Trim', 'Burned', 'Guest Return'] as const).map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
          <button type="button" onClick={async () => {
            if (!item.trim()) return;
            const w = Math.max(0.01, Number(weightKg) || 0.1);
            const c = Math.max(0, Number(unitCost) || 0);
            const lossValue = new Decimal(w).mul(c).toDecimalPlaces(2).toNumber();
            await dbPut('business', {id: makeB14Id('wst'), kind: 'b15_hosp_waste', date: todayYmd(), item: item.trim(), weightKg: w, unitCost: c, reason, lossValue});
            await recordB15Audit({store: 'business', domain: 'hospitality', toolId: tool.id, action: 'create', summary: `Logged food waste: ${item.trim()} (${lossValue.toFixed(2)})`});
            setItem('');
            await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Log Waste</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-mono">Total Logged Waste Loss: <strong>{totalLoss.toFixed(2)}</strong></span>
            <button type="button" onClick={() => downloadText(buildCsv(['Date', 'Item', 'Weight', 'UnitCost', 'Reason', 'LossValue'], rows.map((r) => [r.date, r.item, r.weightKg, r.unitCost, r.reason, r.lossValue.toFixed(2)])), 'food-waste-log.csv', 'text/csv')} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>
          </div>
          {byReason.length > 0 && (
            <svg viewBox="0 0 420 120" className="w-full h-32 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800">
              {byReason.map((b, idx) => {
                const w = (b.loss / maxBar) * 230;
                const y = 12 + idx * 21;
                return (
                  <g key={b.reason}>
                    <text x="8" y={y + 11} fontSize="10" fill="#475569">{b.reason}</text>
                    <rect x="105" y={y} width={Math.max(4, w)} height={14} rx={3} fill="#ef4444" />
                    <text x={112 + Math.max(4, w)} y={y + 11} fontSize="10" fill="#0f172a">{b.loss.toFixed(2)}</text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rows.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center font-mono">
              <span>{r.date} · <span className="font-sans font-semibold">{r.item}</span> ({r.reason}) · {r.weightKg}u · Loss: <strong>{r.lossValue.toFixed(2)}</strong></span>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1490 Restaurant Supplier Delivery Checker
// ============================================================================
interface DeliveryCheckRec { id: string; kind: 'b15_hosp_deliv'; date: string; supplier: string; item: string; orderedQty: number; deliveredQty: number; tempNote: string; status: 'Accepted' | 'Short-Delivered' | 'Rejected'; }
const SupplierDeliveryCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [deliveries, setDeliveries] = useState<DeliveryCheckRec[]>([]);
  const [supplier, setSupplier] = useState('FreshCatch Seafoods');
  const [item, setItem] = useState('Whole Atlantic Salmon');
  const [orderedQty, setOrderedQty] = useState('15');
  const [deliveredQty, setDeliveredQty] = useState('15');
  const [tempNote, setTempNote] = useState('2.8 C (Chilled)');
  const [status, setStatus] = useState<DeliveryCheckRec['status']>('Accepted');

  const reload = async () => {
    const all = await dbGetAll<DeliveryCheckRec>('business');
    setDeliveries(all.filter((x) => x.kind === 'b15_hosp_deliv'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Manual kitchen receiving log for supplier weight & recorded thermometer notes. Not a connected temperature probe or statutory HACCP compliance system." tone="slate" />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Supplier<input value={supplier} onChange={(e) => setSupplier(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Product<input value={item} onChange={(e) => setItem(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Ordered / Received<div className="flex gap-1 mt-1"><input type="number" step="0.1" value={orderedQty} onChange={(e) => setOrderedQty(e.target.value)} className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" step="0.1" value={deliveredQty} onChange={(e) => setDeliveredQty(e.target.value)} className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <label>Recorded Temp<input value={tempNote} onChange={(e) => setTempNote(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Outcome<select value={status} onChange={(e) => setStatus(e.target.value as DeliveryCheckRec['status'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Accepted', 'Short-Delivered', 'Rejected'] as const).map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <button type="button" onClick={async () => {
            await dbPut('business', {id: makeB14Id('deliv'), kind: 'b15_hosp_deliv', date: todayYmd(), supplier, item, orderedQty: Number(orderedQty) || 0, deliveredQty: Number(deliveredQty) || 0, tempNote, status});
            await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Log Delivery</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {deliveries.map((d) => (
            <div key={d.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div><strong>{d.date} · {d.supplier}</strong> — {d.item} · Ord {d.orderedQty} / Rec {d.deliveredQty} · Temp: {d.tempNote} · <strong className={d.status === 'Rejected' ? 'text-rose-600' : d.status === 'Short-Delivered' ? 'text-amber-600' : 'text-emerald-600'}>{d.status}</strong></div>
              <div className="flex items-center gap-2">
                {d.status !== 'Accepted' && (
                  <button type="button" onClick={async () => {
                    const bytes = await generateStructuredPdf('Supplier Delivery Discrepancy Memo', `Date: ${d.date} · Supplier: ${d.supplier}`, [{heading: 'Receiving Finding', lines: [`Item: ${d.item}`, `Ordered Qty: ${d.orderedQty}`, `Delivered Qty: ${d.deliveredQty}`, `Recorded Temp: ${d.tempNote}`, `Disposition: ${d.status}`]}]);
                    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `delivery-memo-${d.id}.pdf`);
                  }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Memo PDF</button>
                )}
                <button type="button" onClick={async () => { await dbDelete('business', d.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1491 Restaurant Staff Roster Planner
// ============================================================================
interface ShiftRec { id: string; kind: 'b15_hosp_shift'; staffName: string; station: 'Host' | 'Server' | 'Bar' | 'Line Cook' | 'Dishwasher'; day: string; hours: number; hourlyRate: number; }
const StaffRosterPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [shifts, setShifts] = useState<ShiftRec[]>([]);
  const [staffName, setStaffName] = useState('');
  const [station, setStation] = useState<ShiftRec['station']>('Server');
  const [day, setDay] = useState('Fri Dinner');
  const [hours, setHours] = useState('6.5');
  const [hourlyRate, setHourlyRate] = useState('18');
  const [projectedSales, setProjectedSales] = useState('5500');

  const reload = async () => {
    const all = await dbGetAll<ShiftRec>('business');
    setShifts(all.filter((x) => x.kind === 'b15_hosp_shift'));
  };
  useEffect(() => { void reload(); }, []);

  const totalHours = shifts.reduce((s, x) => s + x.hours, 0);
  const totalWages = shifts.reduce((s, x) => s.plus(new Decimal(x.hours).mul(x.hourlyRate)), new Decimal(0)).toDecimalPlaces(2).toNumber();
  const labourPct = Number(projectedSales) > 0 ? new Decimal(totalWages).div(Number(projectedSales)).mul(100).toDecimalPlaces(1).toNumber() : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Staff Name<input value={staffName} onChange={(e) => setStaffName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Station<select value={station} onChange={(e) => setStation(e.target.value as ShiftRec['station'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Host', 'Server', 'Bar', 'Line Cook', 'Dishwasher'] as const).map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <label>Shift Slot<input value={day} onChange={(e) => setDay(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Hours / Rate<div className="flex gap-1 mt-1"><input type="number" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" step="0.5" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <label>Projected Sales<input type="number" value={projectedSales} onChange={(e) => setProjectedSales(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => {
            if (!staffName.trim()) return;
            await dbPut('business', {id: makeB14Id('shf'), kind: 'b15_hosp_shift', staffName: staffName.trim(), station, day, hours: Math.max(0.5, Number(hours) || 4), hourlyRate: Math.max(0, Number(hourlyRate) || 15)});
            setStaffName('');
            await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Shift</button>
        </div>

        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono">
          Rostered Hours: <strong>{totalHours.toFixed(1)}h</strong> · Estimated Shift Wages: <strong>{totalWages.toFixed(2)}</strong> · Labour Cost %: <strong className={labourPct > 35 ? 'text-rose-600' : 'text-emerald-600'}>{labourPct.toFixed(1)}%</strong>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {shifts.map((s) => (
            <div key={s.id} className="p-3 flex justify-between items-center">
              <span><strong>{s.staffName}</strong> ({s.station}) · {s.day} · <span className="font-mono">{s.hours}h @ {s.hourlyRate.toFixed(2)} = {(s.hours * s.hourlyRate).toFixed(2)}</span></span>
              <button type="button" onClick={async () => { await dbDelete('business', s.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1492 Restaurant Table Turnover & RevPASH Analyser
// ============================================================================
const TableTurnoverAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [totalSeats, setTotalSeats] = useState('48');
  const [serviceHours, setServiceHours] = useState('4.5');
  const [seatings, setSeatings] = useState([
    {covers: 4, durationMin: 75, revenue: 165},
    {covers: 2, durationMin: 55, revenue: 78},
    {covers: 6, durationMin: 95, revenue: 290},
    {covers: 4, durationMin: 68, revenue: 152},
  ]);

  const res = useMemo(() => calcTableTurnoverAndRevPash(seatings, Number(totalSeats) || 1, Number(serviceHours) || 1), [seatings, totalSeats, serviceHours]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-end">
          <label>Dining Room Seats<input type="number" min={1} value={totalSeats} onChange={(e) => setTotalSeats(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Service Window (Hrs)<input type="number" step="0.5" min={0.5} value={serviceHours} onChange={(e) => setServiceHours(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={() => setSeatings((p) => [...p, {covers: 4, durationMin: 70, revenue: 140}])} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">+ Add Seating Sample</button>
        </div>
        {seatings.map((s, idx) => (
          <div key={idx} className="grid grid-cols-4 gap-2 items-center font-mono">
            <input type="number" min={1} value={s.covers} onChange={(e) => setSeatings((p) => p.map((x, i) => (i === idx ? {...x, covers: Number(e.target.value)} : x)))} placeholder="Covers" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={10} value={s.durationMin} onChange={(e) => setSeatings((p) => p.map((x, i) => (i === idx ? {...x, durationMin: Number(e.target.value)} : x)))} placeholder="Min" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="1" value={s.revenue} onChange={(e) => setSeatings((p) => p.map((x, i) => (i === idx ? {...x, revenue: Number(e.target.value)} : x)))} placeholder="Revenue" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => setSeatings((p) => p.filter((_, i) => i !== idx))} className="text-rose-600 text-left">Remove</button>
          </div>
        ))}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Seat Turnover: <strong>{res.seatTurnover.toFixed(2)}×</strong></div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Avg Dining Duration: <strong>{res.avgDurationMin} min</strong></div>
          <div className="p-2.5 rounded bg-blue-50 dark:bg-blue-950/30">RevPASH: <strong>{res.revPash.toFixed(2)} / seat-hr</strong></div>
          <div className="p-2.5 rounded bg-emerald-50 dark:bg-emerald-950/30">Avg Check / Cover: <strong>{res.avgCheckPerCover.toFixed(2)}</strong></div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1493 Restaurant Daily Sales Summary & #1494 Cash/Payment Reconciliation
// ============================================================================
interface DailySalesRec { id: string; kind: 'b15_hosp_sales'; date: string; food: number; beverage: number; alcohol: number; delivery: number; compsVoids: number; covers: number; cashTender: number; cardTender: number; deliveryPayout: number; tipsPaidOut: number; }
const DailySalesAndReconTool: React.FC<ToolComponentProps & {mode: 'sales' | 'recon'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const {showToast} = useApp();
  const [date, setDate] = useState(todayYmd());
  const [food, setFood] = useState('2450');
  const [beverage, setBeverage] = useState('420');
  const [alcohol, setAlcohol] = useState('860');
  const [delivery, setDelivery] = useState('610');
  const [compsVoids, setCompsVoids] = useState('85');
  const [covers, setCovers] = useState('112');
  const [cashTender, setCashTender] = useState('680');
  const [cardTender, setCardTender] = useState('3015');
  const [deliveryPayout, setDeliveryPayout] = useState('610');
  const [tipsPaidOut, setTipsPaidOut] = useState('50');
  const [saved, setSaved] = useState<DailySalesRec[]>([]);

  const reload = async () => {
    const all = await dbGetAll<DailySalesRec>('business');
    setSaved(all.filter((x) => x.kind === 'b15_hosp_sales').sort((a, b) => b.date.localeCompare(a.date)));
  };
  useEffect(() => { void reload(); }, []);

  const grossSales = new Decimal(Number(food) || 0).plus(Number(beverage) || 0).plus(Number(alcohol) || 0).plus(Number(delivery) || 0);
  const netSales = grossSales.sub(Number(compsVoids) || 0).toDecimalPlaces(2).toNumber();
  const avgCover = Number(covers) > 0 ? new Decimal(netSales).div(Number(covers)).toDecimalPlaces(2).toNumber() : 0;
  const accountedTender = new Decimal(Number(cashTender) || 0).plus(Number(cardTender) || 0).plus(Number(deliveryPayout) || 0).plus(Number(tipsPaidOut) || 0).toDecimalPlaces(2).toNumber();
  const reconVariance = new Decimal(accountedTender).sub(netSales).toDecimalPlaces(2).toNumber();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <label>Shift Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Food Sales<input type="number" step="0.01" value={food} onChange={(e) => setFood(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Beverage<input type="number" step="0.01" value={beverage} onChange={(e) => setBeverage(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Alcohol<input type="number" step="0.01" value={alcohol} onChange={(e) => setAlcohol(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Delivery Apps<input type="number" step="0.01" value={delivery} onChange={(e) => setDelivery(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Comps / Voids (-)<input type="number" step="0.01" value={compsVoids} onChange={(e) => setCompsVoids(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {mode === 'recon' ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label>Cash Drawer Net<input type="number" step="0.01" value={cashTender} onChange={(e) => setCashTender(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Card Terminal Batch<input type="number" step="0.01" value={cardTender} onChange={(e) => setCardTender(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Delivery App Payout<input type="number" step="0.01" value={deliveryPayout} onChange={(e) => setDeliveryPayout(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Tips Paid Out (Cash)<input type="number" step="0.01" value={tipsPaidOut} onChange={(e) => setTipsPaidOut(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
          ) : (
            <label className="block max-w-xs">Total Covers<input type="number" min={1} value={covers} onChange={(e) => setCovers(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          )}
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">
            Net Shift Sales: <strong>{netSales.toFixed(2)}</strong> · Avg Check / Cover: <strong>{avgCover.toFixed(2)}</strong>
            {mode === 'recon' && <> · Accounted Tender: <strong>{accountedTender.toFixed(2)}</strong> · Shift Variance: <strong className={Math.abs(reconVariance) < 0.05 ? 'text-emerald-600' : 'text-amber-600'}>{reconVariance.toFixed(2)}</strong></>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={async () => {
              await dbPut('business', {id: makeB14Id('hsale'), kind: 'b15_hosp_sales', date, food: Number(food) || 0, beverage: Number(beverage) || 0, alcohol: Number(alcohol) || 0, delivery: Number(delivery) || 0, compsVoids: Number(compsVoids) || 0, covers: Number(covers) || 1, cashTender: Number(cashTender) || 0, cardTender: Number(cardTender) || 0, deliveryPayout: Number(deliveryPayout) || 0, tipsPaidOut: Number(tipsPaidOut) || 0});
              await recordB15Audit({store: 'business', domain: 'hospitality', toolId: tool.id, action: 'reconcile', summary: `Saved shift summary (${date}): Net ${netSales.toFixed(2)}`});
              await reload();
              showToast('Shift summary recorded.', 'success');
            }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Shift Record</button>
            <button type="button" onClick={async () => {
              const bytes = await generateStructuredPdf('Restaurant Daily Sales & Tender Report', `Date: ${date}`, [{heading: 'Sales Breakdown', lines: [`Food: ${food}`, `Beverage: ${beverage}`, `Alcohol: ${alcohol}`, `Delivery: ${delivery}`, `Comps/Voids: -${compsVoids}`, `Net Sales: ${netSales.toFixed(2)}`, `Covers: ${covers} (Avg ${avgCover.toFixed(2)})`]}, {heading: 'Tender Reconciliation', lines: [`Cash: ${cashTender}`, `Cards: ${cardTender}`, `Delivery Payout: ${deliveryPayout}`, `Tips Paid Out: ${tipsPaidOut}`, `Variance: ${reconVariance.toFixed(2)}`]}]);
              downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `restaurant-shift-${date}.pdf`);
            }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Export PDF</button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {saved.map((s) => (
            <div key={s.id} className="p-3 flex justify-between items-center font-mono">
              <span>{s.date} · Net: <strong>{(s.food + s.beverage + s.alcohol + s.delivery - s.compsVoids).toFixed(2)}</strong> · Covers: {s.covers}</span>
              <button type="button" onClick={async () => { await dbDelete('business', s.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1495 Service Charge Pool Calculator & #1496 Food Cost % Calculator
// ============================================================================
const ServiceChargePoolTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [totalSales, setTotalSales] = useState('4200');
  const [servicePct, setServicePct] = useState('12.5');
  const [taxOnSvcPct, setTaxOnSvcPct] = useState('0');
  const [staff, setStaff] = useState<ServicePoolMember[]>([
    {staffName: 'Maria (Lead Server)', role: 'FOH', points: 4},
    {staffName: 'Leo (Server)', role: 'FOH', points: 3},
    {staffName: 'Chef Ana (Line)', role: 'BOH', points: 2},
    {staffName: 'Sam (Runner/Dish)', role: 'Support', points: 1},
  ]);

  const res = useMemo(() => calcServiceChargePool(Number(totalSales) || 0, Number(servicePct) || 0, Number(taxOnSvcPct) || 0, staff), [totalSales, servicePct, taxOnSvcPct, staff]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label>Eligible Sales<input type="number" value={totalSales} onChange={(e) => setTotalSales(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Service Charge %<input type="number" step="0.5" value={servicePct} onChange={(e) => setServicePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tax on Service %<input type="number" step="0.5" value={taxOnSvcPct} onChange={(e) => setTaxOnSvcPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {staff.map((m, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
            <input value={m.staffName} onChange={(e) => setStaff((p) => p.map((x, i) => (i === idx ? {...x, staffName: e.target.value} : x)))} className="col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={m.role} onChange={(e) => setStaff((p) => p.map((x, i) => (i === idx ? {...x, role: e.target.value} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={0} step="0.5" value={m.points} onChange={(e) => setStaff((p) => p.map((x, i) => (i === idx ? {...x, points: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="col-span-2 text-right font-mono font-bold">{res.payouts[idx]?.payout.toFixed(2)}</div>
            <button type="button" onClick={() => setStaff((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600"><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
        <div className="flex flex-wrap justify-between items-center p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">
          <span>Gross Service Charge: <strong>{res.serviceChargeGross.toFixed(2)}</strong> · Net Distributable Pool: <strong>{res.distributablePool.toFixed(2)}</strong> ({res.totalPoints} pts)</span>
          <button type="button" onClick={() => setStaff((p) => [...p, {staffName: 'Staff Member', role: 'FOH', points: 2}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-sans">+ Add Member</button>
        </div>
      </div>
    </ToolShell>
  );
};

const FoodCostPctTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [opening, setOpening] = useState('4200');
  const [purchases, setPurchases] = useState('6800');
  const [closing, setClosing] = useState('3900');
  const [foodSales, setFoodSales] = useState('23500');
  const [targetPct, setTargetPct] = useState('29');

  const res = useMemo(() => calcFoodCostPercentage(Number(opening) || 0, Number(purchases) || 0, Number(closing) || 0, Number(foodSales) || 0, Number(targetPct) || 30), [opening, purchases, closing, foodSales, targetPct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <label>Opening Stock<input type="number" value={opening} onChange={(e) => setOpening(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Period Purchases<input type="number" value={purchases} onChange={(e) => setPurchases(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Closing Stock<input type="number" value={closing} onChange={(e) => setClosing(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Food Sales<input type="number" value={foodSales} onChange={(e) => setFoodSales(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Target Food Cost %<input type="number" value={targetPct} onChange={(e) => setTargetPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">
          CoGS: <strong>{res.cogs.toFixed(2)}</strong> · Actual Food Cost %: <strong>{res.foodCostPct.toFixed(2)}%</strong> · Variance vs Target: <strong className={res.variancePct > 1 ? 'text-rose-600' : 'text-emerald-600'}>{res.variancePct >= 0 ? `+${res.variancePct.toFixed(2)}%` : `${res.variancePct.toFixed(2)}%`}</strong> · Food Gross Profit: <strong>{res.grossProfit.toFixed(2)}</strong>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1497 Restaurant Table Bill Splitter (Item-by-Seat + Shared + Tax + Service)
// ============================================================================
const TableBillSplitterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [seats, setSeats] = useState(['Seat 1', 'Seat 2', 'Seat 3', 'Seat 4']);
  const [taxPct, setTaxPct] = useState('8.5');
  const [svcPct, setSvcPct] = useState('12');
  const [items, setItems] = useState<CheckLineItem[]>([
    {id: '1', name: 'Burrata Starter (Shared)', price: 18, qty: 1, assignedSeats: ['Seat 1', 'Seat 2', 'Seat 3', 'Seat 4']},
    {id: '2', name: 'Bottle Sauvignon Blanc', price: 48, qty: 1, assignedSeats: ['Seat 1', 'Seat 2']},
    {id: '3', name: 'Grilled Salmon', price: 29, qty: 1, assignedSeats: ['Seat 1']},
    {id: '4', name: 'Truffle Pasta', price: 24, qty: 1, assignedSeats: ['Seat 2']},
    {id: '5', name: 'Steak Frites', price: 34, qty: 1, assignedSeats: ['Seat 3']},
    {id: '6', name: 'Herb Chicken', price: 22, qty: 1, assignedSeats: ['Seat 4']},
  ]);

  const split = useMemo(() => splitRestaurantCheckBySeat(seats, items, Number(taxPct) || 0, Number(svcPct) || 0), [seats, items, taxPct, svcPct]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-3 items-end">
            <label>Tax %<input type="number" step="0.5" value={taxPct} onChange={(e) => setTaxPct(e.target.value)} className="w-24 h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono block" /></label>
            <label>Service %<input type="number" step="0.5" value={svcPct} onChange={(e) => setSvcPct(e.target.value)} className="w-24 h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono block" /></label>
            <button type="button" onClick={() => setSeats((p) => [...p, `Seat ${p.length + 1}`])} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">+ Add Seat</button>
            <button type="button" onClick={() => setItems((p) => [...p, {id: makeB14Id('ci'), name: 'Dessert', price: 12, qty: 1, assignedSeats: ['Seat 1']}])} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Check Item</button>
          </div>
          {items.map((it, idx) => (
            <div key={it.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="grid grid-cols-12 gap-2 items-center">
                <input value={it.name} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" step="0.5" value={it.price} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, price: Number(e.target.value)} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={1} value={it.qty} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value)} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
              <div className="flex flex-wrap gap-2">
                {seats.map((s) => {
                  const active = it.assignedSeats.includes(s);
                  return (
                    <button key={s} type="button" onClick={() => setItems((p) => p.map((x, i) => (i === idx ? {...x, assignedSeats: active ? x.assignedSeats.filter((z) => z !== s) : [...x.assignedSeats, s]} : x)))} className={`px-2 py-0.5 rounded border ${active ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono">
          Check Subtotal: <strong>{split.checkSubtotal.toFixed(2)}</strong> · Tax: <strong>{split.checkTax.toFixed(2)}</strong> · Service: <strong>{split.checkServiceCharge.toFixed(2)}</strong> · Grand Total: <strong>{split.checkGrandTotal.toFixed(2)}</strong>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {split.seats.map((s) => (
            <div key={s.seatId} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
              <div className="flex justify-between font-bold text-sm"><span>{s.seatId}</span><span className="font-mono text-blue-600">{s.total.toFixed(2)}</span></div>
              <div className="font-mono text-[11px] text-slate-500">Sub: {s.subtotal.toFixed(2)} · Tax: {s.tax.toFixed(2)} · Svc: {s.serviceCharge.toFixed(2)}</div>
              <div className="text-[11px] text-slate-500">{s.itemsSummary.join(', ') || 'No items assigned'}</div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1498 Room Occupancy Tracker & #1499 Hotel Housekeeping Task Planner
// ============================================================================
interface HotelStayRec extends RoomStayInput { kind: 'b15_hosp_stay'; nightlyRate: number; }
interface HousekeepingRec { id: string; kind: 'b15_hosp_hk'; roomNo: string; roomType: string; attendant: string; status: 'Dirty' | 'Cleaning' | 'Inspected' | 'Clean' | 'Out-of-Order'; checklistNote: string; }

const HotelRoomOccupancyTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [stays, setStays] = useState<HotelStayRec[]>([]);
  const [totalRooms, setTotalRooms] = useState('16');
  const [availableDays, setAvailableDays] = useState('30');
  const [roomNo, setRoomNo] = useState('101');
  const [guestName, setGuestName] = useState('');
  const [checkIn, setCheckIn] = useState(todayYmd());
  const [checkOut, setCheckOut] = useState(todayYmd());
  const [nightlyRate, setNightlyRate] = useState('145');

  const reload = async () => {
    const all = await dbGetAll<HotelStayRec>('business');
    setStays(all.filter((x) => x.kind === 'b15_hosp_stay'));
  };
  useEffect(() => { void reload(); }, []);

  const conflicts = useMemo(() => detectRoomBookingConflicts(stays), [stays]);
  const occupiedNights = stays.filter((s) => s.status !== 'Cancelled').reduce((sum, s) => {
    const a = new Date(`${s.checkIn}T00:00:00Z`), b = new Date(`${s.checkOut}T00:00:00Z`);
    const nights = Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) ? 1 : Math.max(1, Math.round((b.getTime() - a.getTime()) / 86400000));
    return sum + nights;
  }, 0);
  const totalRoomRev = stays.filter((s) => s.status !== 'Cancelled').reduce((sum, s) => {
    const a = new Date(`${s.checkIn}T00:00:00Z`), b = new Date(`${s.checkOut}T00:00:00Z`);
    const nights = Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) ? 1 : Math.max(1, Math.round((b.getTime() - a.getTime()) / 86400000));
    return sum.plus(new Decimal(nights).mul(s.nightlyRate));
  }, new Decimal(0)).toNumber();
  const metrics = useMemo(() => calcHotelMetrics(Number(totalRooms) || 1, occupiedNights, totalRoomRev, Number(availableDays) || 1), [totalRooms, occupiedNights, totalRoomRev, availableDays]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Occupancy: <strong>{metrics.occupancyPct.toFixed(1)}%</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">ADR: <strong>{metrics.adr.toFixed(2)}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">RevPAR: <strong>{metrics.revPar.toFixed(2)}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Occupied Nights: <strong>{occupiedNights} / {metrics.availableRoomNights}</strong></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Room #<input value={roomNo} onChange={(e) => setRoomNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Guest<input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Guest Name" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Check-In<input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Check-Out<input type="date" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rate / Total Rooms<div className="flex gap-1 mt-1"><input type="number" value={nightlyRate} onChange={(e) => setNightlyRate(e.target.value)} className="w-1/2 h-9 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" value={totalRooms} onChange={(e) => setTotalRooms(e.target.value)} title="Property Rooms" className="w-1/2 h-9 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <button type="button" onClick={async () => {
            if (!guestName.trim()) return;
            await dbPut('business', {id: makeB14Id('stay'), kind: 'b15_hosp_stay', roomNo, guestName: guestName.trim(), checkIn, checkOut, nightlyRate: Math.max(0, Number(nightlyRate) || 100), status: 'Booked'});
            setGuestName('');
            await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Stay</button>
        </div>

        {conflicts.length > 0 && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 space-y-1 text-rose-800 dark:text-rose-200">
            {conflicts.map((c, idx) => <div key={idx} className="flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" /> {c.message}</div>)}
          </div>
        )}

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {stays.map((s) => (
            <div key={s.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <span><strong>Room {s.roomNo}</strong> · {s.guestName} · <span className="font-mono">{s.checkIn} → {s.checkOut} (@{s.nightlyRate.toFixed(0)}/n)</span></span>
              <div className="flex items-center gap-2">
                <select value={s.status} onChange={async (e) => { await dbPut('business', {...s, status: e.target.value}); await reload(); }} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Booked', 'Checked-In', 'Checked-Out', 'Cancelled'].map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
                <button type="button" onClick={async () => { await dbDelete('business', s.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

const HousekeepingPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rooms, setRooms] = useState<HousekeepingRec[]>([]);
  const [roomNo, setRoomNo] = useState('101');
  const [roomType, setRoomType] = useState('Deluxe King');
  const [attendant, setAttendant] = useState('Staff A');
  const [status, setStatus] = useState<HousekeepingRec['status']>('Dirty');
  const [checklistNote, setChecklistNote] = useState('Linens changed, bath sanitised, amenities stocked');

  const reload = async () => {
    const all = await dbGetAll<HousekeepingRec>('business');
    setRooms(all.filter((x) => x.kind === 'b15_hosp_hk'));
  };
  useEffect(() => { void reload(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <label>Room #<input value={roomNo} onChange={(e) => setRoomNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Room Type<input value={roomType} onChange={(e) => setRoomType(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Attendant<input value={attendant} onChange={(e) => setAttendant(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Status<select value={status} onChange={(e) => setStatus(e.target.value as HousekeepingRec['status'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{(['Dirty', 'Cleaning', 'Inspected', 'Clean', 'Out-of-Order'] as const).map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <button type="button" onClick={async () => {
            if (!roomNo.trim()) return;
            await dbPut('business', {id: makeB14Id('hk'), kind: 'b15_hosp_hk', roomNo: roomNo.trim(), roomType, attendant, status, checklistNote});
            setRoomNo((p) => String((Number(p) || 100) + 1));
            await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add Room Task</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rooms.map((r) => (
            <div key={r.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
              <div><strong>Room {r.roomNo}</strong> ({r.roomType}) · Attendant: {r.attendant} · {r.checklistNote}</div>
              <div className="flex items-center gap-2">
                <select value={r.status} onChange={async (e) => { await dbPut('business', {...r, status: e.target.value as HousekeepingRec['status']}); await reload(); }} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {(['Dirty', 'Cleaning', 'Inspected', 'Clean', 'Out-of-Order'] as const).map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1500 Hospitality Operations Dashboard
// ============================================================================
const HospitalityDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [menuCount, setMenuCount] = useState(0);
  const [activeTables, setActiveTables] = useState(0);
  const [resCount, setResCount] = useState(0);
  const [waitCount, setWaitCount] = useState(0);
  const [wasteLoss, setWasteLoss] = useState(0);
  const [hkDirty, setHkDirty] = useState(0);
  const [audits, setAudits] = useState<B15AuditEntry[]>([]);

  useEffect(() => {
    dbGetAll<{kind: string; status?: string; available?: boolean; lossValue?: number}>('business').then((all) => {
      setMenuCount(all.filter((x) => x.kind === 'b15_hosp_menu' && x.available).length);
      setActiveTables(all.filter((x) => x.kind === 'b15_hosp_table' && x.status !== 'Available' && x.status !== 'Cleaning').length);
      setResCount(all.filter((x) => x.kind === 'b15_hosp_reso' && x.status === 'Confirmed').length);
      setWaitCount(all.filter((x) => x.kind === 'b15_hosp_wait' && x.status === 'Waiting').length);
      setWasteLoss(all.filter((x) => x.kind === 'b15_hosp_waste').reduce((s, x) => s + (x.lossValue || 0), 0));
      setHkDirty(all.filter((x) => x.kind === 'b15_hosp_hk' && x.status === 'Dirty').length);
    });
    listB15Audit('business', 'hospitality').then(setAudits);
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text={HOSP_DISCLAIMER} />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Active Dishes: <strong>{menuCount}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Seated Tables: <strong>{activeTables}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Confirmed Resos: <strong>{resCount}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Waitlist Queue: <strong>{waitCount}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Logged Waste: <strong>{wasteLoss.toFixed(2)}</strong></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Dirty Rooms: <strong>{hkDirty}</strong></div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={async () => {
            const all = await dbGetAll<{id: string; kind: string}>('business');
            const filtered = all.filter((x) => x.kind?.startsWith('b15_hosp_'));
            downloadText(JSON.stringify(filtered, null, 2), `hospitality-backup-${todayYmd()}.json`, 'application/json');
          }} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Utensils className="w-3.5 h-3.5" /> Export Hospitality Backup JSON</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold">Hospitality Activity Audit Log</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
            {audits.length === 0 ? <div className="py-2 text-slate-500">No logged hospitality mutations yet.</div> : audits.slice(0, 20).map((a) => (
              <div key={a.id} className="py-1.5 flex justify-between gap-2 font-mono">
                <span><strong>[{a.action}]</strong> {a.summary}</span>
                <span className="text-slate-400">{a.timestamp.slice(0, 16)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch15HospitalityPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b15-1489': return <FoodWasteRegisterTool {...props} />;
    case 'b15-1490': return <SupplierDeliveryCheckerTool {...props} />;
    case 'b15-1491': return <StaffRosterPlannerTool {...props} />;
    case 'b15-1492': return <TableTurnoverAnalyserTool {...props} />;
    case 'b15-1493': return <DailySalesAndReconTool {...props} mode="sales" />;
    case 'b15-1494': return <DailySalesAndReconTool {...props} mode="recon" />;
    case 'b15-1495': return <ServiceChargePoolTool {...props} />;
    case 'b15-1496': return <FoodCostPctTool {...props} />;
    case 'b15-1497': return <TableBillSplitterTool {...props} />;
    case 'b15-1498': return <HotelRoomOccupancyTool {...props} />;
    case 'b15-1499': return <HousekeepingPlannerTool {...props} />;
    case 'b15-1500': return <HospitalityDashboardTool {...props} />;
    default: return null;
  }
}
