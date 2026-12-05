import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Box, CheckCircle2, Download, FileText, Package, Plus, Trash2, Truck} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, escHtml, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {generateStructuredPdf} from './batch09BizEngines';
import {
  calculateChargeableWeight,
  calculateContainerLoad,
  calculateDimensionalWeight,
  calculateFreightCost,
  calculatePalletPlan,
} from './batch14LogisticsEngines';

// ============================================================================
// Shared Record Types (exported for Part B / Logistics Dashboard #1325)
// ============================================================================
export interface LogShipmentRec {
  id: string;
  kind: 'b14_log_shipment';
  shipmentNo: string;
  sender: string;
  recipient: string;
  origin: string;
  destination: string;
  dispatchDate: string;
  carrier: string;
  status: 'Booked' | 'Dispatched' | 'In Transit' | 'Delivered' | 'Delayed';
  notes: string;
  updatedAt: number;
}

export interface LogMilestoneRec {
  id: string;
  kind: 'b14_log_event';
  shipmentNo: string;
  eventDateTime: string;
  location: string;
  stage: 'Dispatched' | 'In Transit' | 'Customs Hold' | 'Arrived Hub' | 'Delayed' | 'Delivered';
  notes: string;
  createdAt: number;
}

export interface LogBolRec {
  id: string;
  kind: 'b14_log_bol';
  bolRef: string;
  shipper: string;
  consignee: string;
  carrierVessel: string;
  portLoad: string;
  portDischarge: string;
  issueDate: string;
  goodsSummary: string;
  attachmentName?: string;
  attachmentDataUrl?: string;
  createdAt: number;
}

export interface LogBinRec {
  id: string;
  kind: 'b14_log_bin';
  zone: string;
  aisle: string;
  rack: string;
  shelf: string;
  bin: string;
  sku: string;
  productName: string;
  qty: number;
  notes: string;
}

export interface LogReceivingRec {
  id: string;
  kind: 'b14_log_recv';
  deliveryRef: string;
  supplier: string;
  receivedDate: string;
  sku: string;
  itemName: string;
  expectedQty: number;
  receivedQty: number;
  damagedQty: number;
  notes: string;
}

export interface LogDispatchRec {
  id: string;
  kind: 'b14_log_disp';
  dispatchRef: string;
  orderRef: string;
  shipmentNo: string;
  customer: string;
  dispatchDate: string;
  itemsSummary: string;
  totalQty: number;
  carrier: string;
  status: 'Staged' | 'Loaded' | 'Dispatched' | 'Confirmed';
  notes: string;
}

export interface LogPickLine {
  id: string;
  binCode: string;
  sku: string;
  name: string;
  requestedQty: number;
  pickedQty: number;
}

export interface LogPickListRec {
  id: string;
  kind: 'b14_log_pick';
  listName: string;
  pickDate: string;
  picker: string;
  lines: LogPickLine[];
  updatedAt: number;
}

// ============================================================================
// #1301 Shipment Register
// ============================================================================
const ShipmentRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const [items, setItems] = useState<LogShipmentRec[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [shipmentNo, setShipmentNo] = useState('SHP-2026-001');
  const [sender, setSender] = useState('');
  const [recipient, setRecipient] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [dispatchDate, setDispatchDate] = useState(todayYmd());
  const [carrier, setCarrier] = useState('');
  const [status, setStatus] = useState<LogShipmentRec['status']>('Booked');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<LogShipmentRec>('business').then((all) =>
      setItems(all.filter((x) => x.kind === 'b14_log_shipment').sort((a, b) => b.updatedAt - a.updatedAt))
    );
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (!q) return true;
      return [r.shipmentNo, r.sender, r.recipient, r.origin, r.destination, r.carrier].some((v) =>
        v.toLowerCase().includes(q)
      );
    });
  }, [items, query, statusFilter]);

  const addRecord = async () => {
    if (!shipmentNo.trim() || !recipient.trim()) {
      showToast('Enter a shipment ID and recipient.', 'error');
      return;
    }
    const rec: LogShipmentRec = {
      id: makeB14Id('shp'),
      kind: 'b14_log_shipment',
      shipmentNo: shipmentNo.trim(),
      sender: sender.trim() || 'Main Warehouse',
      recipient: recipient.trim(),
      origin: origin.trim() || 'Origin Hub',
      destination: destination.trim() || 'Destination',
      dispatchDate,
      carrier: carrier.trim() || 'Unassigned',
      status,
      notes: notes.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setItems((p) => [rec, ...p]);
    setShipmentNo((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
    setRecipient('');
    setDestination('');
    setNotes('');
    showToast('Shipment saved locally.', 'success');
  };

  const updateStatus = async (rec: LogShipmentRec, nextStatus: LogShipmentRec['status']) => {
    const updated = {...rec, status: nextStatus, updatedAt: Date.now()};
    await dbPut('business', updated);
    setItems((p) => p.map((x) => (x.id === rec.id ? updated : x)));
  };

  const exportCsv = () => {
    const csv = buildCsv(
      ['ShipmentID', 'Sender', 'Recipient', 'Origin', 'Destination', 'DispatchDate', 'Carrier', 'Status', 'Notes'],
      filtered.map((r) => [r.shipmentNo, r.sender, r.recipient, r.origin, r.destination, r.dispatchDate, r.carrier, r.status, r.notes])
    );
    downloadText(csv, 'shipment-register.csv', 'text/csv');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="All shipment records are saved locally in your browser's IndexedDB. Export CSV or JSON anytime."
    >
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onOpenTool?.('b14-1302-shipment-tracking-timeline')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">Open Milestone Timeline (#1302)</button>
            <button type="button" onClick={() => onOpenTool?.('b14-1303-consignment-note-generator')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">Consignment Note (#1303)</button>
            <button type="button" onClick={() => onOpenTool?.('b9-805-delivery-note-generator')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800">Delivery Note (#805)</button>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={exportCsv} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> CSV</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(filtered, null, 2), 'shipment-register.json', 'application/json')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">JSON</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">New Shipment Record</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <label>Shipment ID<input value={shipmentNo} onChange={(e) => setShipmentNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Sender<input value={sender} onChange={(e) => setSender(e.target.value)} placeholder="Warehouse / Consignor" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Recipient *<input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="Client / Receiver" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Carrier / Mode<input value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="Road / Air / Sea" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Origin<input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="City / Hub" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Destination<input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="City / Hub" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Dispatch Date<input type="date" value={dispatchDate} onChange={(e) => setDispatchDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Status
              <select value={status} onChange={(e) => setStatus(e.target.value as LogShipmentRec['status'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Booked', 'Dispatched', 'In Transit', 'Delayed', 'Delivered'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reference notes, seal #, container #..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addRecord} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" /> Add Shipment</button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search ID, sender, recipient, route..." className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="All">All Statuses ({items.length})</option>
            {['Booked', 'Dispatched', 'In Transit', 'Delayed', 'Delivered'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-slate-500">No shipments logged yet. Add a shipment above.</div>
          ) : (
            filtered.map((r) => (
              <div key={r.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="font-semibold text-sm flex flex-wrap items-center gap-2">
                    <span className="font-mono text-blue-600 dark:text-blue-400">{r.shipmentNo}</span>
                    <span>{r.sender} → {r.recipient}</span>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{r.dispatchDate}</span>
                  </div>
                  <div className="text-slate-500">{r.origin} → {r.destination} · Carrier: {r.carrier}{r.notes ? ` · ${r.notes}` : ''}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select value={r.status} onChange={(e) => updateStatus(r, e.target.value as LogShipmentRec['status'])} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium">
                    {['Booked', 'Dispatched', 'In Transit', 'Delayed', 'Delivered'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                  <button type="button" onClick={async () => { await dbDelete('business', r.id); setItems((p) => p.filter((x) => x.id !== r.id)); }} className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1302 Shipment Tracking Timeline
// ============================================================================
const ShipmentTimelineTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [events, setEvents] = useState<LogMilestoneRec[]>([]);
  const [shipments, setShipments] = useState<LogShipmentRec[]>([]);
  const [shipmentNo, setShipmentNo] = useState('SHP-2026-001');
  const [eventDateTime, setEventDateTime] = useState(() => new Date().toISOString().slice(0, 16));
  const [location, setLocation] = useState('');
  const [stage, setStage] = useState<LogMilestoneRec['stage']>('Dispatched');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<LogMilestoneRec | LogShipmentRec>('business').then((all) => {
      setEvents(all.filter((x): x is LogMilestoneRec => x.kind === 'b14_log_event'));
      setShipments(all.filter((x): x is LogShipmentRec => x.kind === 'b14_log_shipment'));
    });
  }, []);

  const filteredEvents = useMemo(
    () =>
      events
        .filter((e) => !shipmentNo.trim() || e.shipmentNo.toLowerCase().includes(shipmentNo.trim().toLowerCase()))
        .sort((a, b) => a.eventDateTime.localeCompare(b.eventDateTime)),
    [events, shipmentNo]
  );

  const addEvent = async () => {
    if (!shipmentNo.trim() || !location.trim()) {
      showToast('Enter a shipment ID and milestone location.', 'error');
      return;
    }
    const rec: LogMilestoneRec = {
      id: makeB14Id('mile'),
      kind: 'b14_log_event',
      shipmentNo: shipmentNo.trim(),
      eventDateTime,
      location: location.trim(),
      stage,
      notes: notes.trim(),
      createdAt: Date.now(),
    };
    await dbPut('business', rec);
    setEvents((p) => [...p, rec]);
    setLocation('');
    setNotes('');
    showToast('Manual milestone logged.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span><strong>Manual Tracking Log Only:</strong> Milestones recorded here are user-entered internal transit logs. This offline tool does not poll live external carrier GPS or tracking APIs.</span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <label>Shipment ID (filter &amp; target)
              <input list="b14-ship-list" value={shipmentNo} onChange={(e) => setShipmentNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <datalist id="b14-ship-list">{shipments.map((s) => <option key={s.id} value={s.shipmentNo} />)}</datalist>
            </label>
            <label>Date &amp; Time<input type="datetime-local" value={eventDateTime} onChange={(e) => setEventDateTime(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Location / Facility *<input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Rotterdam Port Gate 4" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Milestone Stage
              <select value={stage} onChange={(e) => setStage(e.target.value as LogMilestoneRec['stage'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Dispatched', 'In Transit', 'Arrived Hub', 'Customs Hold', 'Delayed', 'Delivered'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Handler, seal check, delay explanation..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addEvent} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Milestone</button>
            <button type="button" onClick={() => downloadText(buildCsv(['ShipmentID', 'Timestamp', 'Stage', 'Location', 'Notes'], filteredEvents.map((e) => [e.shipmentNo, e.eventDateTime, e.stage, e.location, e.notes])), 'shipment-timeline.csv', 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Chronological Timeline ({filteredEvents.length} milestones)</h3>
          {filteredEvents.length === 0 ? (
            <div className="text-slate-500 py-4 text-center">No milestones recorded for this filter.</div>
          ) : (
            <div className="border-l-2 border-blue-500/40 pl-4 space-y-3">
              {filteredEvents.map((ev) => (
                <div key={ev.id} className="relative flex justify-between gap-3 bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{ev.shipmentNo}</span> · {ev.stage} — {ev.location}</div>
                    <div className="text-slate-500 font-mono text-[11px] mt-0.5">{ev.eventDateTime.replace('T', ' ')}</div>
                    {ev.notes && <div className="mt-1 text-slate-700 dark:text-slate-300">{ev.notes}</div>}
                  </div>
                  <button type="button" onClick={async () => { await dbDelete('business', ev.id); setEvents((p) => p.filter((x) => x.id !== ev.id)); }} className="text-rose-600 shrink-0 self-start">Delete</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1303 Consignment Note Generator
// ============================================================================
const ConsignmentNoteTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [noteNo, setNoteNo] = useState('CN-2026-001');
  const [issueDate, setIssueDate] = useState(todayYmd());
  const [sender, setSender] = useState('Northside Logistics Depot, Dock 3');
  const [receiver, setReceiver] = useState('Apex Retail Distribution');
  const [carrier, setCarrier] = useState('Regional Freight Express');
  const [vehicleRef, setVehicleRef] = useState('TRK-408');
  const [items, setItems] = useState([
    {desc: 'Packaged Hardware Cartons', pkgs: 12, grossKg: 145, volumeCbm: 1.8},
  ]);
  const [instructions, setInstructions] = useState('Keep dry. Forklift unload at Bay 2.');

  const totals = useMemo(
    () => ({
      pkgs: items.reduce((s, i) => s + (Number(i.pkgs) || 0), 0),
      kg: items.reduce((s, i) => s + (Number(i.grossKg) || 0), 0),
      cbm: items.reduce((s, i) => s + (Number(i.volumeCbm) || 0), 0),
    }),
    [items]
  );

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `CONSIGNMENT NOTE ${noteNo}`,
      `Date: ${issueDate} | Carrier: ${carrier} (${vehicleRef})`,
      [
        {heading: 'Parties', lines: [`Consignor / Sender: ${sender}`, `Consignee / Receiver: ${receiver}`]},
        {
          heading: 'Goods Schedule',
          lines: [
            ...items.map((it, i) => `${i + 1}. ${it.desc} | Packages: ${it.pkgs} | Weight: ${it.grossKg} kg | Volume: ${it.volumeCbm} m3`),
            `TOTALS: ${totals.pkgs} packages | ${totals.kg.toFixed(2)} kg | ${totals.cbm.toFixed(3)} m3`,
          ],
        },
        {heading: 'Handling Instructions', lines: [instructions || 'None']},
      ],
      'Consignment Note generated offline in EVERYTHING'
    );
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), `${noteNo}.pdf`);
    showToast('Consignment Note PDF exported.', 'success');
  };

  const exportHtml = () => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escHtml(noteNo)}</title><style>body{font-family:sans-serif;max-width:760px;margin:24px auto;color:#0f172a}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:13px}</style></head><body><h1>Consignment Note: ${escHtml(noteNo)}</h1><p><strong>Date:</strong> ${escHtml(issueDate)} &nbsp;|&nbsp; <strong>Carrier:</strong> ${escHtml(carrier)} (${escHtml(vehicleRef)})</p><p><strong>Sender:</strong> ${escHtml(sender)}<br><strong>Receiver:</strong> ${escHtml(receiver)}</p><table><thead><tr><th>Goods Description</th><th>Packages</th><th>Gross Weight (kg)</th><th>Volume (m³)</th></tr></thead><tbody>${items.map((i) => `<tr><td>${escHtml(i.desc)}</td><td>${i.pkgs}</td><td>${i.grossKg}</td><td>${i.volumeCbm}</td></tr>`).join('')}</tbody><tfoot><tr><th>Total</th><th>${totals.pkgs}</th><th>${totals.kg.toFixed(2)}</th><th>${totals.cbm.toFixed(3)}</th></tr></tfoot></table><p><strong>Instructions:</strong> ${escHtml(instructions)}</p></body></html>`;
    downloadText(html, `${noteNo}.html`, 'text/html');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <label>Consignment #<input value={noteNo} onChange={(e) => setNoteNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Issue Date<input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Carrier<input value={carrier} onChange={(e) => setCarrier(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Vehicle / Trailer<input value={vehicleRef} onChange={(e) => setVehicleRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label>Sender / Consignor<input value={sender} onChange={(e) => setSender(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Receiver / Consignee<input value={receiver} onChange={(e) => setReceiver(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>

          <div className="space-y-2">
            <div className="font-semibold">Goods Lines</div>
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input value={it.desc} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, desc: e.target.value} : x)))} placeholder="Goods description" className="col-span-5 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" min={0} value={it.pkgs} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, pkgs: Number(e.target.value)} : x)))} placeholder="Pkgs" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={0} step="0.1" value={it.grossKg} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, grossKg: Number(e.target.value)} : x)))} placeholder="kg" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={0} step="0.01" value={it.volumeCbm} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, volumeCbm: Number(e.target.value)} : x)))} placeholder="m³" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600 font-bold">×</button>
              </div>
            ))}
            <button type="button" onClick={() => setItems((p) => [...p, {desc: 'Additional Carton', pkgs: 1, grossKg: 10, volumeCbm: 0.1}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Line</button>
          </div>

          <label className="block">Special Transport Instructions
            <input value={instructions} onChange={(e) => setInstructions(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </label>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap justify-between items-center gap-2">
            <span>Totals: <strong>{totals.pkgs} pkgs</strong> · <strong>{totals.kg.toFixed(2)} kg</strong> · <strong>{totals.cbm.toFixed(3)} m³</strong></span>
            <div className="flex flex-wrap gap-2 font-sans">
              <button type="button" onClick={exportPdf} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Export PDF</button>
              <button type="button" onClick={exportHtml} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export HTML</button>
              <button type="button" onClick={() => window.print()} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 print:hidden">Print</button>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1304 Bill of Lading Record Manager
// ============================================================================
const BolManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [records, setRecords] = useState<LogBolRec[]>([]);
  const [bolRef, setBolRef] = useState('BOL-DRAFT-001');
  const [shipper, setShipper] = useState('');
  const [consignee, setConsignee] = useState('');
  const [carrierVessel, setCarrierVessel] = useState('');
  const [portLoad, setPortLoad] = useState('');
  const [portDischarge, setPortDischarge] = useState('');
  const [issueDate, setIssueDate] = useState(todayYmd());
  const [goodsSummary, setGoodsSummary] = useState('');
  const [attachmentName, setAttachmentName] = useState('');

  useEffect(() => {
    dbGetAll<LogBolRec>('business').then((all) =>
      setRecords(all.filter((x) => x.kind === 'b14_log_bol').sort((a, b) => b.createdAt - a.createdAt))
    );
  }, []);

  const saveBol = async () => {
    if (!bolRef.trim() || !shipper.trim()) {
      showToast('Enter a draft BoL reference and shipper.', 'error');
      return;
    }
    const rec: LogBolRec = {
      id: makeB14Id('bol'),
      kind: 'b14_log_bol',
      bolRef: bolRef.trim(),
      shipper: shipper.trim(),
      consignee: consignee.trim() || 'To Order',
      carrierVessel: carrierVessel.trim() || 'TBA',
      portLoad: portLoad.trim() || 'POL',
      portDischarge: portDischarge.trim() || 'POD',
      issueDate,
      goodsSummary: goodsSummary.trim(),
      attachmentName: attachmentName || undefined,
      createdAt: Date.now(),
    };
    await dbPut('business', rec);
    setRecords((p) => [rec, ...p]);
    setBolRef((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
    setGoodsSummary('');
    setAttachmentName('');
    showToast('Draft Bill of Lading saved.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span><strong>Internal Draft &amp; Reference Register:</strong> Records here are internal preparation drafts and archive references—not legally negotiable or carrier-issued Bills of Lading.</span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label>Draft BoL Reference *<input value={bolRef} onChange={(e) => setBolRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Shipper *<input value={shipper} onChange={(e) => setShipper(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Consignee<input value={consignee} onChange={(e) => setConsignee(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Carrier / Vessel / Voyage<input value={carrierVessel} onChange={(e) => setCarrierVessel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Port of Loading (POL)<input value={portLoad} onChange={(e) => setPortLoad(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Port of Discharge (POD)<input value={portDischarge} onChange={(e) => setPortDischarge(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <label>Draft Date<input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Attach Reference Filename (optional)<input type="file" onChange={(e) => setAttachmentName(e.target.files?.[0]?.name || '')} className="w-full text-[11px] mt-1" /></label>
            <button type="button" onClick={saveBol} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save Draft BoL</button>
          </div>
          <textarea value={goodsSummary} onChange={(e) => setGoodsSummary(e.target.value)} rows={2} placeholder="Container numbers, HS summary, marks & packages..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {records.length === 0 ? (
            <div className="p-6 text-center text-slate-500">No draft Bills of Lading saved yet.</div>
          ) : (
            records.map((r) => (
              <div key={r.id} className="p-3.5 flex justify-between gap-3">
                <div>
                  <div className="font-bold font-mono text-sm">{r.bolRef} <span className="font-sans text-xs font-normal text-slate-500">({r.issueDate})</span></div>
                  <div>{r.shipper} → {r.consignee} · {r.portLoad} to {r.portDischarge} · {r.carrierVessel}</div>
                  {r.goodsSummary && <div className="text-slate-500 mt-0.5">{r.goodsSummary}</div>}
                  {r.attachmentName && <div className="text-[11px] text-blue-600 dark:text-blue-400">Ref file: {r.attachmentName}</div>}
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); setRecords((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600 shrink-0 self-start">Delete</button>
              </div>
            ))
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1305 Freight Cost Calculator
// ============================================================================
const FreightCostTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [currency, setCurrency] = useState('$');
  const [weightKg, setWeightKg] = useState('450');
  const [volumeCbm, setVolumeCbm] = useState('2.4');
  const [distanceKm, setDistanceKm] = useState('680');
  const [ratePerKg, setRatePerKg] = useState('0.85');
  const [ratePerCbm, setRatePerCbm] = useState('45');
  const [ratePerKm, setRatePerKm] = useState('0.50');
  const [handlingFee, setHandlingFee] = useState('75');
  const [fuelSurchargePct, setFuelSurchargePct] = useState('12');
  const [flatSurcharge, setFlatSurcharge] = useState('25');

  const res = useMemo(
    () =>
      calculateFreightCost({
        weightKg: Number(weightKg),
        volumeCbm: Number(volumeCbm),
        distanceKm: Number(distanceKm),
        ratePerKg: Number(ratePerKg),
        ratePerCbm: Number(ratePerCbm),
        ratePerKm: Number(ratePerKm),
        handlingFee: Number(handlingFee),
        fuelSurchargePct: Number(fuelSurchargePct),
        flatSurcharge: Number(flatSurcharge),
      }),
    [weightKg, volumeCbm, distanceKm, ratePerKg, ratePerCbm, ratePerKm, handlingFee, fuelSurchargePct, flatSurcharge]
  );

  const summary = res.ok
    ? `Estimated Freight Quote: ${currency}${res.totalEstimatedCost.toFixed(2)} (Base ${currency}${res.baseFreight.toFixed(2)}, Handling ${currency}${res.handlingFee.toFixed(2)}, Fuel ${currency}${res.fuelSurcharge.toFixed(2)}, Flat ${currency}${res.flatSurcharge.toFixed(2)})`
    : '';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={summary} onReset={() => { setWeightKg('450'); setVolumeCbm('2.4'); setDistanceKm('680'); setRatePerKg('0.85'); setRatePerCbm('45'); setRatePerKm('0.50'); setHandlingFee('75'); setFuelSurchargePct('12'); setFlatSurcharge('25'); }}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Currency Symbol<input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Weight (kg)<input type="number" min={0} step="0.1" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Volume (m³)<input type="number" min={0} step="0.01" value={volumeCbm} onChange={(e) => setVolumeCbm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Distance (km)<input type="number" min={0} step="1" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rate / kg<input type="number" min={0} step="0.01" value={ratePerKg} onChange={(e) => setRatePerKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rate / m³<input type="number" min={0} step="0.1" value={ratePerCbm} onChange={(e) => setRatePerCbm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Rate / km<input type="number" min={0} step="0.01" value={ratePerKm} onChange={(e) => setRatePerKm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Handling Fee<input type="number" min={0} step="0.5" value={handlingFee} onChange={(e) => setHandlingFee(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Fuel Surcharge (%)<input type="number" min={0} step="0.1" value={fuelSurchargePct} onChange={(e) => setFuelSurchargePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Flat Surcharge<input type="number" min={0} step="0.5" value={flatSurcharge} onChange={(e) => setFlatSurcharge(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Weight Charge: <strong>{currency}{res.weightCharge.toFixed(2)}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Volume Charge: <strong>{currency}{res.volumeCharge.toFixed(2)}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Distance Charge: <strong>{currency}{res.distanceCharge.toFixed(2)}</strong></div>
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950">Fuel ({fuelSurchargePct}%): <strong>{currency}{res.fuelSurcharge.toFixed(2)}</strong></div>
            </div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 flex flex-wrap justify-between items-center">
              <span>Base: {currency}{res.baseFreight.toFixed(2)} + Handling {currency}{res.handlingFee.toFixed(2)} + Flat {currency}{res.flatSurcharge.toFixed(2)}</span>
              <span className="text-base font-bold">Total Estimate: {currency}{res.totalEstimatedCost.toFixed(2)}</span>
            </div>
            <p className="font-sans text-slate-500">Estimation model using your entered tariffs and surcharges; live carrier tariffs, customs duties, and accessorials are not queried.</p>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1306 Chargeable Weight Calculator
// ============================================================================
const ChargeableWeightTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lengthCm, setLengthCm] = useState('60');
  const [widthCm, setWidthCm] = useState('40');
  const [heightCm, setHeightCm] = useState('40');
  const [pieces, setPieces] = useState('5');
  const [actualWeight, setActualWeight] = useState('14');
  const [divisor, setDivisor] = useState('5000');

  const res = useMemo(
    () =>
      calculateChargeableWeight({
        lengthCm: Number(lengthCm),
        widthCm: Number(widthCm),
        heightCm: Number(heightCm),
        pieces: Number(pieces),
        actualWeightPerPieceKg: Number(actualWeight),
        divisorCm3PerKg: Number(divisor),
      }),
    [lengthCm, widthCm, heightCm, pieces, actualWeight, divisor]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Volumetric weight = (L × W × H × Pieces) ÷ Divisor. Carriers typically bill the higher of Actual Weight or Volumetric Weight.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {[
            ['5000', 'Express Courier (5000)'],
            ['6000', 'Air Freight IATA (6000)'],
            ['1000', 'Sea LCL W/M (1000 = 1t/CBM)'],
            ['4000', 'Road Freight (4000)'],
          ].map(([val, lbl]) => (
            <button key={val} type="button" onClick={() => setDivisor(val)} className={`px-3 py-1.5 rounded-lg border font-medium ${divisor === val ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{lbl}</button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <label>Length (cm)<input type="number" min={0.1} value={lengthCm} onChange={(e) => setLengthCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Width (cm)<input type="number" min={0.1} value={widthCm} onChange={(e) => setWidthCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Height (cm)<input type="number" min={0.1} value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Pieces<input type="number" min={1} value={pieces} onChange={(e) => setPieces(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Actual kg / pc<input type="number" min={0} step="0.1" value={actualWeight} onChange={(e) => setActualWeight(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Divisor (cm³/kg)<input type="number" min={1} value={divisor} onChange={(e) => setDivisor(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950">Total Volume: <strong>{res.totalVolumeCbm} m³</strong></div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950">Actual Gross: <strong>{res.actualWeightKg} kg</strong></div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950">Volumetric: <strong>{res.volumetricWeightKg} kg</strong></div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">
              <div className="text-[11px] font-sans text-blue-700 dark:text-blue-300">Chargeable ({res.basis})</div>
              <strong className="text-base">{res.chargeableWeightKg} kg</strong>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1307 Dimensional Weight Calculator
// ============================================================================
const DimensionalWeightTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [unit, setUnit] = useState<'cm' | 'm' | 'in'>('cm');
  const [length, setLength] = useState('50');
  const [width, setWidth] = useState('40');
  const [height, setHeight] = useState('30');
  const [basis, setBasis] = useState<'cm3_per_kg' | 'in3_per_lb'>('cm3_per_kg');
  const [dimFactor, setDimFactor] = useState('5000');

  const res = useMemo(
    () =>
      calculateDimensionalWeight({
        length: Number(length),
        width: Number(width),
        height: Number(height),
        unit,
        dimFactor: Number(dimFactor),
        factorBasis: basis,
      }),
    [length, width, height, unit, dimFactor, basis]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setBasis('cm3_per_kg'); setDimFactor('5000'); setUnit('cm'); }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Metric Courier (5000 cm³/kg)</button>
          <button type="button" onClick={() => { setBasis('cm3_per_kg'); setDimFactor('6000'); setUnit('cm'); }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Metric Air (6000 cm³/kg)</button>
          <button type="button" onClick={() => { setBasis('in3_per_lb'); setDimFactor('139'); setUnit('in'); }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">US Commercial (139 in³/lb)</button>
          <button type="button" onClick={() => { setBasis('in3_per_lb'); setDimFactor('166'); setUnit('in'); }} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">US Retail (166 in³/lb)</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <label>Unit
            <select value={unit} onChange={(e) => setUnit(e.target.value as 'cm' | 'm' | 'in')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="cm">Centimetres (cm)</option>
              <option value="m">Metres (m)</option>
              <option value="in">Inches (in)</option>
            </select>
          </label>
          <label>Length<input type="number" min={0.01} step="0.1" value={length} onChange={(e) => setLength(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Width<input type="number" min={0.01} step="0.1" value={width} onChange={(e) => setWidth(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Height<input type="number" min={0.01} step="0.1" value={height} onChange={(e) => setHeight(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Factor Basis
            <select value={basis} onChange={(e) => setBasis(e.target.value as 'cm3_per_kg' | 'in3_per_lb')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="cm3_per_kg">cm³ / kg</option>
              <option value="in3_per_lb">in³ / lb</option>
            </select>
          </label>
          <label>DIM Factor<input type="number" min={1} value={dimFactor} onChange={(e) => setDimFactor(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950">Volume (cm³): <strong>{res.volumeCm3.toLocaleString()}</strong></div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950">Volume (in³): <strong>{res.volumeIn3.toLocaleString()}</strong></div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30">DIM Weight (kg): <strong className="text-sm">{res.dimWeightKg} kg</strong></div>
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30">DIM Weight (lb): <strong className="text-sm">{res.dimWeightLb} lb</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1308 Container Load Planner
// ============================================================================
const ContainerLoadTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [preset, setPreset] = useState<'20ft' | '40ft' | '40hc' | 'custom'>('20ft');
  const [contL, setContL] = useState('589');
  const [contW, setContW] = useState('235');
  const [contH, setContH] = useState('239');
  const [maxPayload, setMaxPayload] = useState('28200');
  const [boxL, setBoxL] = useState('60');
  const [boxW, setBoxW] = useState('40');
  const [boxH, setBoxH] = useState('40');
  const [boxWeight, setBoxWeight] = useState('18');
  const [allowRotation, setAllowRotation] = useState(true);

  const applyPreset = (p: typeof preset) => {
    setPreset(p);
    if (p === '20ft') { setContL('589'); setContW('235'); setContH('239'); setMaxPayload('28200'); }
    else if (p === '40ft') { setContL('1203'); setContW('235'); setContH('239'); setMaxPayload('26700'); }
    else if (p === '40hc') { setContL('1203'); setContW('235'); setContH('269'); setMaxPayload('26500'); }
  };

  const res = useMemo(
    () =>
      calculateContainerLoad({
        contLcm: Number(contL),
        contWcm: Number(contW),
        contHcm: Number(contH),
        maxPayloadKg: Number(maxPayload),
        boxLcm: Number(boxL),
        boxWcm: Number(boxW),
        boxHcm: Number(boxH),
        boxWeightKg: Number(boxWeight),
        allowRotation,
      }),
    [contL, contW, contH, maxPayload, boxL, boxW, boxH, boxWeight, allowRotation]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {([['20ft', '20ft Standard Dry'], ['40ft', '40ft Standard Dry'], ['40hc', '40ft High Cube'], ['custom', 'Custom Container']] as const).map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => applyPreset(k)} className={`px-3 py-1.5 rounded-lg border font-medium ${preset === k ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{lbl}</button>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label>Internal Length (cm)<input type="number" value={contL} onChange={(e) => { setPreset('custom'); setContL(e.target.value); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Internal Width (cm)<input type="number" value={contW} onChange={(e) => { setPreset('custom'); setContW(e.target.value); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Internal Height (cm)<input type="number" value={contH} onChange={(e) => { setPreset('custom'); setContH(e.target.value); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Max Payload (kg)<input type="number" value={maxPayload} onChange={(e) => setMaxPayload(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Carton L (cm)<input type="number" value={boxL} onChange={(e) => setBoxL(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Carton W (cm)<input type="number" value={boxW} onChange={(e) => setBoxW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Carton H (cm)<input type="number" value={boxH} onChange={(e) => setBoxH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Carton Weight (kg)<input type="number" step="0.1" value={boxWeight} onChange={(e) => setBoxWeight(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={allowRotation} onChange={(e) => setAllowRotation(e.target.checked)} /> Test all 6 axis-aligned 90° carton orientations (uncheck for "This Side Up" upright only)</label>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">
                <div className="text-[11px] font-sans text-slate-500">Effective Loadable Cartons</div>
                <strong className="text-lg">{res.effectiveCount}</strong>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950">
                <div className="text-[11px] font-sans text-slate-500">Grid ({res.bestOrientationDims.join('×')} cm)</div>
                <strong>{res.bestGrid.join(' × ')} = {res.bestOrientationCount}</strong>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950">
                <div className="text-[11px] font-sans text-slate-500">Volume Utilisation</div>
                <strong>{res.volumeUtilPct}% ({(res.effectiveCount * res.boxVolumeCbm).toFixed(2)} / {res.containerVolumeCbm} m³)</strong>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950">
                <div className="text-[11px] font-sans text-slate-500">Payload Weight</div>
                <strong>{res.totalCargoWeightKg} kg {res.weightUtilPct !== null ? `(${res.weightUtilPct}%)` : ''}</strong>
              </div>
            </div>
            <div className="h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-blue-600" style={{width: `${res.volumeUtilPct}%`}} /></div>
            <p className="font-sans text-slate-500"><strong>Model Assumptions:</strong> Single uniform carton size packed cleanly on orthogonal axes without dunnage, pallet bases, axle-weight balance constraints, or irregular overhang.</p>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1309 Pallet Loading Planner
// ============================================================================
const PalletLoadingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [palletPreset, setPalletPreset] = useState<'eur' | 'iso' | 'us' | 'custom'>('eur');
  const [pL, setPL] = useState('120');
  const [pW, setPW] = useState('80');
  const [deckH, setDeckH] = useState('14.4');
  const [maxH, setMaxH] = useState('160');
  const [maxKg, setMaxKg] = useState('1000');
  const [boxL, setBoxL] = useState('38');
  const [boxW, setBoxW] = useState('25');
  const [boxH, setBoxH] = useState('22');
  const [boxKg, setBoxKg] = useState('8.5');
  const [orientation, setOrientation] = useState<'auto' | 'lengthwise' | 'crosswise' | 'mixed'>('auto');

  const applyPallet = (p: typeof palletPreset) => {
    setPalletPreset(p);
    if (p === 'eur') { setPL('120'); setPW('80'); setDeckH('14.4'); }
    else if (p === 'iso') { setPL('120'); setPW('100'); setDeckH('15'); }
    else if (p === 'us') { setPL('121.9'); setPW('101.6'); setDeckH('15'); }
  };

  const res = useMemo(
    () =>
      calculatePalletPlan({
        palletLcm: Number(pL),
        palletWcm: Number(pW),
        palletDeckHeightCm: Number(deckH),
        maxStackHeightCm: Number(maxH),
        maxPayloadKg: Number(maxKg),
        boxLcm: Number(boxL),
        boxWcm: Number(boxW),
        boxHcm: Number(boxH),
        boxWeightKg: Number(boxKg),
        orientation,
      }),
    [pL, pW, deckH, maxH, maxKg, boxL, boxW, boxH, boxKg, orientation]
  );

  const svgW = 360;
  const svgH = Math.max(180, Math.round((Number(pW) / Math.max(1, Number(pL))) * svgW));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          {([['eur', 'EUR / EPAL (120×80 cm)'], ['iso', 'ISO Standard (120×100 cm)'], ['us', 'GMA / US (48×40 in)'], ['custom', 'Custom Pallet']] as const).map(([k, lbl]) => (
            <button key={k} type="button" onClick={() => applyPallet(k)} className={`px-3 py-1.5 rounded-lg border font-medium ${palletPreset === k ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{lbl}</button>
          ))}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <label>Pallet L (cm)<input type="number" value={pL} onChange={(e) => { setPalletPreset('custom'); setPL(e.target.value); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Pallet W (cm)<input type="number" value={pW} onChange={(e) => { setPalletPreset('custom'); setPW(e.target.value); }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Pallet Base H (cm)<input type="number" step="0.1" value={deckH} onChange={(e) => setDeckH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Max Load H (cm)<input type="number" value={maxH} onChange={(e) => setMaxH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Max Load (kg)<input type="number" value={maxKg} onChange={(e) => setMaxKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Box L (cm)<input type="number" value={boxL} onChange={(e) => setBoxL(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Box W (cm)<input type="number" value={boxW} onChange={(e) => setBoxW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Box H (cm)<input type="number" value={boxH} onChange={(e) => setBoxH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Box Weight (kg)<input type="number" step="0.1" value={boxKg} onChange={(e) => setBoxKg(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Pattern
            <select value={orientation} onChange={(e) => setOrientation(e.target.value as typeof orientation)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="auto">Auto Best Pattern</option>
              <option value="lengthwise">Lengthwise Only</option>
              <option value="crosswise">Crosswise Only</option>
              <option value="mixed">Mixed Pinwheel/Strip</option>
            </select>
          </label>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
              <div className="font-sans font-bold text-sm">Pallet Summary ({res.selectedMode})</div>
              <div>TI (Boxes / Layer): <strong>{res.boxesPerLayer}</strong></div>
              <div>HI (Stack Layers): <strong>{res.layers}</strong></div>
              <div>Effective Boxes (incl. weight cap): <strong className="text-base text-blue-600 dark:text-blue-400">{res.effectiveBoxes}</strong></div>
              <div>Total Load Height: <strong>{res.totalLoadHeightCm} cm</strong> (Cargo {res.stackHeightCm} cm)</div>
              <div>Footprint Utilisation: <strong>{res.footprintUtilPct}%</strong> · Cargo Weight: <strong>{res.totalCargoWeightKg} kg</strong></div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col items-center">
              <div className="font-semibold mb-2">Top-Down Single Layer Layout ({pL} × {pW} cm)</div>
              <svg viewBox={`0 0 ${Number(pL)} ${Number(pW)}`} style={{width: '100%', maxWidth: svgW, height: 'auto', maxHeight: svgH}} className="border-2 border-slate-400 dark:border-slate-600 bg-amber-50 dark:bg-slate-950 rounded">
                {res.rects.map((r, i) => (
                  <rect key={i} x={r.x + 0.4} y={r.y + 0.4} width={Math.max(0.5, r.w - 0.8)} height={Math.max(0.5, r.h - 0.8)} fill="#3b82f6" fillOpacity={0.28} stroke="#2563eb" strokeWidth={0.8} />
                ))}
              </svg>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1310 Warehouse Bin Location Manager
// ============================================================================
const WarehouseBinTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const [bins, setBins] = useState<LogBinRec[]>([]);
  const [zone, setZone] = useState('Z1');
  const [aisle, setAisle] = useState('A01');
  const [rack, setRack] = useState('R02');
  const [shelf, setShelf] = useState('S3');
  const [bin, setBin] = useState('B04');
  const [sku, setSku] = useState('');
  const [productName, setProductName] = useState('');
  const [qty, setQty] = useState('10');
  const [notes, setNotes] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    dbGetAll<LogBinRec>('business').then((all) => setBins(all.filter((x) => x.kind === 'b14_log_bin')));
  }, []);

  const binCode = (b: Pick<LogBinRec, 'zone' | 'aisle' | 'rack' | 'shelf' | 'bin'>) =>
    `${b.zone}-${b.aisle}-${b.rack}-${b.shelf}-${b.bin}`.toUpperCase();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bins
      .filter((b) => !q || [binCode(b), b.sku, b.productName, b.notes].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => binCode(a).localeCompare(binCode(b)));
  }, [bins, query]);

  const addBin = async () => {
    if (!zone.trim() || !aisle.trim() || !bin.trim()) {
      showToast('Zone, Aisle, and Bin are required.', 'error');
      return;
    }
    const rec: LogBinRec = {
      id: makeB14Id('bin'),
      kind: 'b14_log_bin',
      zone: zone.trim().toUpperCase(),
      aisle: aisle.trim().toUpperCase(),
      rack: rack.trim().toUpperCase() || 'R01',
      shelf: shelf.trim().toUpperCase() || 'S1',
      bin: bin.trim().toUpperCase(),
      sku: sku.trim() || 'UNASSIGNED',
      productName: productName.trim() || 'Empty / Reserve Slot',
      qty: Math.max(0, Number(qty) || 0),
      notes: notes.trim(),
    };
    await dbPut('business', rec);
    setBins((p) => [...p, rec]);
    setSku('');
    setProductName('');
    setNotes('');
    showToast(`Bin ${binCode(rec)} saved.`, 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onOpenTool?.('b9-814-inventory-stock-register')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Stock Register (#814)</button>
            <button type="button" onClick={() => onOpenTool?.('b14-1313-picking-list-generator')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Picking List (#1313)</button>
          </div>
          <button type="button" onClick={() => downloadText(buildCsv(['BinCode', 'Zone', 'Aisle', 'Rack', 'Shelf', 'Bin', 'SKU', 'Product', 'Qty', 'Notes'], filtered.map((b) => [binCode(b), b.zone, b.aisle, b.rack, b.shelf, b.bin, b.sku, b.productName, b.qty, b.notes])), 'warehouse-bins.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export CSV</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label>Zone<input value={zone} onChange={(e) => setZone(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Aisle<input value={aisle} onChange={(e) => setAisle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Rack<input value={rack} onChange={(e) => setRack(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Shelf<input value={shelf} onChange={(e) => setShelf(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Bin<input value={bin} onChange={(e) => setBin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
            <label>SKU / Item Code<input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU-1042" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Product Description<input value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="Stainless Brackets" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Qty<input type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={addBin} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Assign Bin</button>
          </div>
        </div>

        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by Bin Code (Z1-A01...), SKU, or Product..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-slate-500">No warehouse bins configured yet.</div>
          ) : (
            filtered.map((b) => (
              <div key={b.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono font-bold text-blue-600 dark:text-blue-400 mr-2">{binCode(b)}</span>
                  <span className="font-mono">{b.sku}</span> · <span>{b.productName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold">Qty: {b.qty}</span>
                  <button type="button" onClick={async () => { await dbDelete('business', b.id); setBins((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-600">Delete</button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1311 Warehouse Receiving Register
// ============================================================================
const WarehouseReceivingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<LogReceivingRec[]>([]);
  const [deliveryRef, setDeliveryRef] = useState('GRN-2026-001');
  const [supplier, setSupplier] = useState('');
  const [receivedDate, setReceivedDate] = useState(todayYmd());
  const [sku, setSku] = useState('');
  const [itemName, setItemName] = useState('');
  const [expectedQty, setExpectedQty] = useState('50');
  const [receivedQty, setReceivedQty] = useState('50');
  const [damagedQty, setDamagedQty] = useState('0');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<LogReceivingRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_log_recv').reverse()));
  }, []);

  const addReceiving = async () => {
    if (!deliveryRef.trim() || !itemName.trim()) {
      showToast('Enter delivery reference and item description.', 'error');
      return;
    }
    const rec: LogReceivingRec = {
      id: makeB14Id('rcv'),
      kind: 'b14_log_recv',
      deliveryRef: deliveryRef.trim(),
      supplier: supplier.trim() || 'Supplier',
      receivedDate,
      sku: sku.trim() || 'SKU',
      itemName: itemName.trim(),
      expectedQty: Math.max(0, Number(expectedQty) || 0),
      receivedQty: Math.max(0, Number(receivedQty) || 0),
      damagedQty: Math.max(0, Number(damagedQty) || 0),
      notes: notes.trim(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setItemName('');
    setNotes('');
    showToast('Receiving entry logged.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap justify-between gap-2">
          <div className="flex gap-2">
            <button type="button" onClick={() => onOpenTool?.('b9-804-purchase-order-generator')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Purchase Orders (#804)</button>
            <button type="button" onClick={() => onOpenTool?.('b9-815-stock-movement-register')} className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Stock Movements (#815)</button>
          </div>
          <button type="button" onClick={() => downloadText(buildCsv(['Ref', 'Date', 'Supplier', 'SKU', 'Item', 'Expected', 'Received', 'Damaged', 'Variance', 'Notes'], rows.map((r) => [r.deliveryRef, r.receivedDate, r.supplier, r.sku, r.itemName, r.expectedQty, r.receivedQty, r.damagedQty, r.receivedQty - r.expectedQty, r.notes])), 'warehouse-receiving.csv', 'text/csv')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label>GRN / Delivery Ref *<input value={deliveryRef} onChange={(e) => setDeliveryRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Supplier<input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Vendor Name" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Date<input type="date" value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>SKU<input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU-001" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Item Name *<input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Steel Fasteners Box" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Expected Qty<input type="number" min={0} value={expectedQty} onChange={(e) => setExpectedQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Received Qty<input type="number" min={0} value={receivedQty} onChange={(e) => setReceivedQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Damaged Qty<input type="number" min={0} value={damagedQty} onChange={(e) => setDamagedQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Dock inspector notes, carton condition..." className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addReceiving} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Log Receipt</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? (
            <div className="p-6 text-center text-slate-500">No incoming deliveries recorded yet.</div>
          ) : (
            rows.map((r) => {
              const variance = r.receivedQty - r.expectedQty;
              const flag = r.damagedQty > 0 ? 'DAMAGED' : variance < 0 ? `SHORT (${variance})` : variance > 0 ? `OVER (+${variance})` : 'MATCH';
              return (
                <div key={r.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <div className="font-semibold"><span className="font-mono">{r.deliveryRef}</span> · {r.itemName} ({r.sku}) — {r.supplier}</div>
                    <div className="text-slate-500 font-mono">{r.receivedDate} · Exp: {r.expectedQty} | Rcv: {r.receivedQty} | Dmg: {r.damagedQty} {r.notes ? `· ${r.notes}` : ''}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded font-mono font-semibold ${flag === 'MATCH' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'}`}>{flag}</span>
                    <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1312 Warehouse Dispatch Register
// ============================================================================
const WarehouseDispatchTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [rows, setRows] = useState<LogDispatchRec[]>([]);
  const [dispatchRef, setDispatchRef] = useState('DSP-2026-001');
  const [orderRef, setOrderRef] = useState('ORD-104');
  const [shipmentNo, setShipmentNo] = useState('SHP-2026-001');
  const [customer, setCustomer] = useState('');
  const [dispatchDate, setDispatchDate] = useState(todayYmd());
  const [itemsSummary, setItemsSummary] = useState('');
  const [totalQty, setTotalQty] = useState('25');
  const [carrier, setCarrier] = useState('');
  const [status, setStatus] = useState<LogDispatchRec['status']>('Staged');

  useEffect(() => {
    dbGetAll<LogDispatchRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b14_log_disp').reverse()));
  }, []);

  const addDispatch = async () => {
    if (!dispatchRef.trim() || !customer.trim()) {
      showToast('Enter dispatch ID and customer.', 'error');
      return;
    }
    const rec: LogDispatchRec = {
      id: makeB14Id('dsp'),
      kind: 'b14_log_disp',
      dispatchRef: dispatchRef.trim(),
      orderRef: orderRef.trim(),
      shipmentNo: shipmentNo.trim(),
      customer: customer.trim(),
      dispatchDate,
      itemsSummary: itemsSummary.trim() || 'Outbound order',
      totalQty: Math.max(0, Number(totalQty) || 0),
      carrier: carrier.trim() || 'Courier',
      status,
      notes: '',
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setDispatchRef((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
    setCustomer('');
    setItemsSummary('');
    showToast('Dispatch record added.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label>Dispatch Ref *<input value={dispatchRef} onChange={(e) => setDispatchRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Order Ref<input value={orderRef} onChange={(e) => setOrderRef(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Linked Shipment ID<input value={shipmentNo} onChange={(e) => setShipmentNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Customer *<input value={customer} onChange={(e) => setCustomer(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Date<input type="date" value={dispatchDate} onChange={(e) => setDispatchDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Items Summary<input value={itemsSummary} onChange={(e) => setItemsSummary(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Total Qty<input type="number" min={0} value={totalQty} onChange={(e) => setTotalQty(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Status
              <select value={status} onChange={(e) => setStatus(e.target.value as LogDispatchRec['status'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Staged', 'Loaded', 'Dispatched', 'Confirmed'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <div className="flex justify-between gap-2">
            <button type="button" onClick={() => downloadText(buildCsv(['DispatchRef', 'OrderRef', 'ShipmentID', 'Customer', 'Date', 'Items', 'Qty', 'Status'], rows.map((r) => [r.dispatchRef, r.orderRef, r.shipmentNo, r.customer, r.dispatchDate, r.itemsSummary, r.totalQty, r.status])), 'warehouse-dispatches.csv', 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
            <button type="button" onClick={addDispatch} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Record Dispatch</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {rows.length === 0 ? (
            <div className="p-6 text-center text-slate-500">No dispatches logged yet.</div>
          ) : (
            rows.map((r) => (
              <div key={r.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div className="font-semibold"><span className="font-mono text-blue-600 dark:text-blue-400">{r.dispatchRef}</span> → {r.customer} <span className="text-slate-500 font-mono">({r.orderRef} / {r.shipmentNo})</span></div>
                  <div className="text-slate-500">{r.dispatchDate} · {r.itemsSummary} · Qty: {r.totalQty}</div>
                </div>
                <div className="flex items-center gap-2">
                  <select value={r.status} onChange={async (e) => { const up = {...r, status: e.target.value as LogDispatchRec['status']}; await dbPut('business', up); setRows((p) => p.map((x) => (x.id === r.id ? up : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {['Staged', 'Loaded', 'Dispatched', 'Confirmed'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                  <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1313 Picking List Generator
// ============================================================================
const PickingListTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [lists, setLists] = useState<LogPickListRec[]>([]);
  const [listName, setListName] = useState('WAVE-2026-AM');
  const [picker, setPicker] = useState('Warehouse Team A');
  const [lines, setLines] = useState<LogPickLine[]>([
    {id: makeB14Id('pk'), binCode: 'Z1-A01-R02-S1-B01', sku: 'SKU-101', name: 'Packing Tape 48mm', requestedQty: 20, pickedQty: 20},
    {id: makeB14Id('pk'), binCode: 'Z1-A03-R01-S2-B05', sku: 'SKU-204', name: 'Cardboard Box M', requestedQty: 40, pickedQty: 25},
  ]);

  useEffect(() => {
    dbGetAll<LogPickListRec>('business').then((all) => setLists(all.filter((x) => x.kind === 'b14_log_pick')));
  }, []);

  const sortedLines = useMemo(() => [...lines].sort((a, b) => a.binCode.localeCompare(b.binCode)), [lines]);
  const totalReq = sortedLines.reduce((s, l) => s + (Number(l.requestedQty) || 0), 0);
  const totalPicked = sortedLines.reduce((s, l) => s + (Number(l.pickedQty) || 0), 0);

  const saveWave = async () => {
    const rec: LogPickListRec = {
      id: makeB14Id('pick'),
      kind: 'b14_log_pick',
      listName: listName.trim() || 'Pick Wave',
      pickDate: todayYmd(),
      picker: picker.trim(),
      lines: sortedLines,
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setLists((p) => [rec, ...p.filter((x) => x.listName !== rec.listName)]);
    showToast('Picking list saved.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <label>Wave / List Name<input value={listName} onChange={(e) => setListName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Assigned Picker<input value={picker} onChange={(e) => setPicker(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <div className="flex gap-2">
              <button type="button" onClick={saveWave} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Save List</button>
              <button type="button" onClick={() => window.print()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 print:hidden">Print</button>
              <button type="button" onClick={() => downloadText(buildCsv(['Bin', 'SKU', 'Item', 'Requested', 'Picked', 'Remaining'], sortedLines.map((l) => [l.binCode, l.sku, l.name, l.requestedQty, l.pickedQty, Math.max(0, l.requestedQty - l.pickedQty)])), `${listName}.csv`, 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">CSV</button>
            </div>
          </div>

          <div className="space-y-2">
            {sortedLines.map((l) => {
              const rem = Math.max(0, l.requestedQty - l.pickedQty);
              return (
                <div key={l.id} className="grid grid-cols-12 gap-2 items-center">
                  <input value={l.binCode} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, binCode: e.target.value} : x)))} placeholder="Bin" className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <input value={l.sku} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, sku: e.target.value} : x)))} placeholder="SKU" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <input value={l.name} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, name: e.target.value} : x)))} placeholder="Item" className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" min={0} value={l.requestedQty} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, requestedQty: Number(e.target.value)} : x)))} className="col-span-1 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <input type="number" min={0} value={l.pickedQty} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, pickedQty: Number(e.target.value)} : x)))} className="col-span-1 h-8 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <span className={`col-span-1 font-mono text-right font-bold ${rem > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{rem}</span>
                  <button type="button" onClick={() => setLines((p) => p.filter((x) => x.id !== l.id))} className="col-span-1 text-rose-600 font-bold">×</button>
                </div>
              );
            })}
            <button type="button" onClick={() => setLines((p) => [...p, {id: makeB14Id('pk'), binCode: 'Z1-A02-R01-S1-B01', sku: 'SKU-NEW', name: 'New Item', requestedQty: 10, pickedQty: 0}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Pick Line</button>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">Sorted automatically by Bin Location · Requested: <strong>{totalReq}</strong> · Picked: <strong>{totalPicked}</strong> · Remaining: <strong>{Math.max(0, totalReq - totalPicked)}</strong></div>
        </div>

        {lists.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
            <div className="font-semibold">Saved Pick Waves ({lists.length})</div>
            <div className="flex flex-wrap gap-2">
              {lists.map((w) => (
                <button key={w.id} type="button" onClick={() => { setListName(w.listName); setPicker(w.picker); setLines(w.lines); }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono hover:bg-slate-100 dark:hover:bg-slate-800">
                  {w.listName} ({w.lines.length} lines)
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch14LogisticsPartA(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b14-1301': return <ShipmentRegisterTool {...props} />;
    case 'b14-1302': return <ShipmentTimelineTool {...props} />;
    case 'b14-1303': return <ConsignmentNoteTool {...props} />;
    case 'b14-1304': return <BolManagerTool {...props} />;
    case 'b14-1305': return <FreightCostTool {...props} />;
    case 'b14-1306': return <ChargeableWeightTool {...props} />;
    case 'b14-1307': return <DimensionalWeightTool {...props} />;
    case 'b14-1308': return <ContainerLoadTool {...props} />;
    case 'b14-1309': return <PalletLoadingTool {...props} />;
    case 'b14-1310': return <WarehouseBinTool {...props} />;
    case 'b14-1311': return <WarehouseReceivingTool {...props} />;
    case 'b14-1312': return <WarehouseDispatchTool {...props} />;
    case 'b14-1313': return <PickingListTool {...props} />;
    default: return null;
  }
}

export {Box, CheckCircle2, Package, Truck};
