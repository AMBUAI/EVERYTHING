import React, {useEffect, useMemo, useRef, useState} from 'react';
import JsBarcode from 'jsbarcode';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcBizExpiryStatus,
  calcKpiPerformance,
  calcLeaveDaysInclusive,
  calcPaymentBalance,
  calcShiftDurationMinutes,
  calcStockLedgerBalance,
  calcWorkHoursBreakdown,
  detectLeaveOverlaps,
  detectShiftOverlaps,
  formatMoney,
  validateBarcodeValue,
  type LeaveRequestEntry,
  type ShiftScheduleEntry,
  type StockMovementEntry,
  type StockMovementType,
  type SupportedBarcodeType,
  type WorkIntervalInput,
} from './batch09BizEngines';
import type {
  BizCustomerRec,
  BizExpenseRec,
  BizLedgerAccountRec,
  BizProductRec,
  BizRevenueRec,
} from './batch09BizPartA';

function genId(prefix: string): string {
  const arr = new Uint32Array(2);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}`;
}

function csvEsc(v: string | number | undefined): string {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const todayYmd = () => new Date().toISOString().slice(0, 10);

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100';
const btnPrimaryCls =
  'h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40';
const btnGhostCls =
  'h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800';

export interface BizStockItemRec {
  id: string;
  kind: 'b9_stock_item';
  sku: string;
  name: string;
  openingStock: number;
  reorderThreshold: number;
  unit: string;
  location: string;
  updatedAt: number;
}

export interface BizStockMoveRec extends StockMovementEntry {
  kind: 'b9_stock_movement';
}

export interface BizOrderRec {
  id: string;
  kind: 'b9_order';
  orderNumber: string;
  customer: string;
  itemsSummary: string;
  orderDate: string;
  expectedDate: string;
  status: 'pending' | 'processing' | 'dispatched' | 'completed' | 'cancelled';
  notes: string;
  updatedAt: number;
}

export interface BizShiftRec extends ShiftScheduleEntry {
  kind: 'b9_shift';
}

export interface BizAttendanceRec {
  id: string;
  kind: 'b9_attendance';
  employee: string;
  dateYmd: string;
  checkIn: string;
  checkOut: string;
  breakMinutes: number;
  status: 'Present' | 'Late' | 'Absent' | 'Half-Day' | 'Remote';
  notes: string;
  updatedAt: number;
}

export interface BizLeavePolicyRec {
  id: string;
  kind: 'b9_leave_policy';
  employee: string;
  leaveType: string;
  annualAllowanceDays: number;
}

export interface BizLeaveReqRec extends LeaveRequestEntry {
  kind: 'b9_leave_req';
}

export interface BizDocRegRec {
  id: string;
  kind: 'b9_biz_doc';
  title: string;
  docType: string;
  refNumber: string;
  issueDate: string;
  expiryDate: string;
  storageLocation: string;
  fileName?: string;
  fileDataUrl?: string;
  notes: string;
  updatedAt: number;
}

export interface BizLicenseRec {
  id: string;
  kind: 'b9_license';
  licenceName: string;
  authority: string;
  licenceNumber: string;
  issueDate: string;
  expiryDate: string;
  renewalStatus: 'Active' | 'Renewal Initiated' | 'Pending Inspection' | 'Renewed' | 'Lapsed';
  reminderDays: number;
  notes: string;
  updatedAt: number;
}

export interface BizKpiRec {
  id: string;
  kind: 'b9_kpi';
  name: string;
  category: string;
  period: string;
  unit: string;
  target: number;
  actual: number;
  direction: 'higher_better' | 'lower_better';
  notes: string;
  updatedAt: number;
}

// #814 Inventory Stock Register
const InventoryStockRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<BizStockItemRec[]>([]);
  const [movements, setMovements] = useState<BizStockMoveRec[]>([]);
  const [products, setProducts] = useState<BizProductRec[]>([]);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [openingStock, setOpeningStock] = useState('0');
  const [reorderThreshold, setReorderThreshold] = useState('5');
  const [unit, setUnit] = useState('pcs');
  const [location, setLocation] = useState('Main Store');

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      setItems((all.filter((x) => x.kind === 'b9_stock_item') as unknown as BizStockItemRec[]).sort((a, b) => a.sku.localeCompare(b.sku)));
      setMovements(all.filter((x) => x.kind === 'b9_stock_movement') as unknown as BizStockMoveRec[]);
      setProducts(all.filter((x) => x.kind === 'b9_product') as unknown as BizProductRec[]);
    });
  }, []);

  const addItem = async () => {
    if (!sku.trim() || !name.trim()) return;
    const rec: BizStockItemRec = {
      id: genId('stk'),
      kind: 'b9_stock_item',
      sku: sku.trim().toUpperCase(),
      name: name.trim(),
      openingStock: Number(openingStock) || 0,
      reorderThreshold: Number(reorderThreshold) || 0,
      unit: unit.trim() || 'pcs',
      location: location.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setItems((p) => [rec, ...p]);
    setSku(''); setName(''); setOpeningStock('0');
  };

  const rowsWithLedger = useMemo(() => {
    return items.map((it) => {
      const itemMoves = movements.filter((m) => m.sku.trim().toUpperCase() === it.sku.trim().toUpperCase());
      return {
        item: it,
        ledger: calcStockLedgerBalance(it.openingStock, itemMoves, it.reorderThreshold),
      };
    });
  }, [items, movements]);

  const lowCount = rowsWithLedger.filter((r) => r.ledger.belowReorder).length;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="text-sm font-semibold">Add Business Stock Item</h3>
            <span className="text-slate-500 font-mono">Items: {items.length} · Low Stock Alerts: <strong className={lowCount > 0 ? 'text-rose-600' : ''}>{lowCount}</strong></span>
          </div>
          {products.length > 0 && (
            <select
              onChange={(e) => {
                const p = products.find((x) => x.id === e.target.value);
                if (p) { setSku(p.sku || p.name.slice(0, 8).toUpperCase()); setName(p.name); setUnit(p.unit); }
              }}
              defaultValue=""
              className={inputCls}
            >
              <option value="">Optional: Pre-fill from Product Catalogue (#812)...</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.sku ? `[${p.sku}] ` : ''}{p.name}</option>)}
            </select>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2">
            <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU *" className={`${inputCls} font-mono`} />
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Item Name *" className={`${inputCls} sm:col-span-2`} />
            <input type="number" value={openingStock} onChange={(e) => setOpeningStock(e.target.value)} placeholder="Opening Qty" className={`${inputCls} font-mono`} />
            <input type="number" value={reorderThreshold} onChange={(e) => setReorderThreshold(e.target.value)} placeholder="Reorder At" className={`${inputCls} font-mono`} />
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Unit" className={inputCls} />
          </div>
          <div className="flex gap-2">
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Shelf / Warehouse" className={`${inputCls} max-w-xs`} />
            <button type="button" onClick={addItem} className={btnPrimaryCls}>Add Stock Item</button>
            <button
              type="button"
              onClick={() => downloadText(['SKU,Name,Opening,Received,Issued,CurrentBalance,ReorderAt,Status', ...rowsWithLedger.map(({item, ledger}) => [item.sku, item.name, ledger.openingStock, ledger.received, ledger.issued, ledger.currentBalance, item.reorderThreshold, ledger.belowReorder ? 'REORDER' : 'OK'].map(csvEsc).join(','))].join('\n'), 'inventory-stock-register.csv', 'text/csv')}
              className={btnGhostCls}
            >
              Export CSV
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="p-3">SKU</th><th className="p-3">Item</th><th className="p-3 text-right">Opening</th><th className="p-3 text-right">Received</th><th className="p-3 text-right">Issued</th><th className="p-3 text-right">Balance</th><th className="p-3">Alert</th><th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
              {rowsWithLedger.map(({item, ledger}) => (
                <tr key={item.id}>
                  <td className="p-3 font-semibold">{item.sku}</td>
                  <td className="p-3 font-sans">{item.name} <span className="text-slate-500">({item.location || 'Main'})</span></td>
                  <td className="p-3 text-right">{ledger.openingStock}</td>
                  <td className="p-3 text-right text-emerald-600">+{ledger.received}</td>
                  <td className="p-3 text-right text-amber-600">-{ledger.issued}</td>
                  <td className="p-3 text-right font-bold">{ledger.currentBalance} {item.unit}</td>
                  <td className="p-3 font-sans">{ledger.belowReorder ? <span className="text-rose-600 font-bold">Reorder (&le;{item.reorderThreshold})</span> : <span className="text-emerald-600">Healthy</span>}</td>
                  <td className="p-3 text-right font-sans"><button type="button" onClick={async () => { await dbDelete('business', item.id); setItems((p) => p.filter((x) => x.id !== item.id)); }} className="text-rose-600">Delete</button></td>
                </tr>
              ))}
              {rowsWithLedger.length === 0 && <tr><td colSpan={8} className="p-6 text-center font-sans text-slate-500">No inventory stock items registered. Add movements in Tool #815 Stock Movement Register.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// #815 Stock Movement Register
const StockMovementRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [moves, setMoves] = useState<BizStockMoveRec[]>([]);
  const [items, setItems] = useState<BizStockItemRec[]>([]);
  const [sku, setSku] = useState('');
  const [type, setType] = useState<StockMovementType>('Purchase');
  const [quantity, setQuantity] = useState('1');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      setMoves((all.filter((x) => x.kind === 'b9_stock_movement') as unknown as BizStockMoveRec[]).sort((a, b) => b.timestamp.localeCompare(a.timestamp)));
      setItems(all.filter((x) => x.kind === 'b9_stock_item') as unknown as BizStockItemRec[]);
    });
  }, []);

  const addMovement = async () => {
    const qty = Number(quantity);
    if (!sku.trim() || !Number.isFinite(qty) || (type !== 'Adjustment' && qty <= 0)) return;
    const rec: BizStockMoveRec = {
      id: genId('smv'),
      kind: 'b9_stock_movement',
      sku: sku.trim().toUpperCase(),
      type,
      quantity: qty,
      timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
      reference: reference.trim(),
      notes: notes.trim(),
    };
    await dbPut('business', rec);
    setMoves((p) => [rec, ...p]);
    setQuantity('1'); setReference(''); setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <p className="text-slate-500">Logged movements automatically recalculate item balances inside #814 Inventory Stock Register.</p>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input list="b9-sku-list" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU *" className={`${inputCls} font-mono`} />
            <datalist id="b9-sku-list">{items.map((it) => <option key={it.id} value={it.sku}>{it.name}</option>)}</datalist>
            <select value={type} onChange={(e) => setType(e.target.value as StockMovementType)} className={inputCls}>
              {(['Purchase', 'Sale', 'Return', 'Transfer', 'Adjustment', 'Damaged'] as const).map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input type="number" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Qty" className={`${inputCls} font-mono`} />
            <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="PO / Invoice / Ref #" className={inputCls} />
            <button type="button" onClick={addMovement} className={btnPrimaryCls}>Record Movement</button>
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Adjustment reason or movement notes" className={inputCls} />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="p-3">Timestamp</th><th className="p-3">SKU</th><th className="p-3">Type</th><th className="p-3 text-right">Qty</th><th className="p-3">Ref &amp; Notes</th><th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {moves.map((m) => (
                <tr key={m.id}>
                  <td className="p-3 whitespace-nowrap">{m.timestamp}</td>
                  <td className="p-3 font-semibold">{m.sku}</td>
                  <td className="p-3 font-sans">{m.type}</td>
                  <td className="p-3 text-right font-bold">{m.quantity}</td>
                  <td className="p-3 font-sans text-slate-500">{m.reference ? `#${m.reference} · ` : ''}{m.notes || '-'}</td>
                  <td className="p-3 text-right font-sans"><button type="button" onClick={async () => { await dbDelete('business', m.id); setMoves((p) => p.filter((x) => x.id !== m.id)); }} className="text-rose-600">Delete</button></td>
                </tr>
              ))}
              {moves.length === 0 && <tr><td colSpan={6} className="p-6 text-center font-sans text-slate-500">No stock movements logged yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// #816 Barcode Label Sheet Generator
const LABEL_DIMENSION_PRESETS: Record<string, {label: string; minHeightMm: number}> = {
  '50x25': {label: '50 × 25 mm (Small Retail)', minHeightMm: 25},
  '63x38': {label: '63.5 × 38.1 mm (Avery 3x7)', minHeightMm: 38},
  '70x36': {label: '70 × 36 mm (Warehouse)', minHeightMm: 36},
  '100x50': {label: '100 × 50 mm (Shipping)', minHeightMm: 50},
};

const BarcodeLabelItem: React.FC<{code: string; format: SupportedBarcodeType; title: string; skuText: string; priceText: string; heightPx: number; dimKey: string}> = ({
  code, format, title, skuText, priceText, heightPx, dimKey,
}) => {
  const ref = useRef<SVGSVGElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    try {
      JsBarcode(ref.current, code, {
        format: format === 'UPC' ? 'UPC' : format,
        height: heightPx,
        width: 1.4,
        fontSize: 11,
        margin: 4,
        displayValue: true,
      });
    } catch { /* validated upstream */ }
  }, [code, format, heightPx]);

  const minH = LABEL_DIMENSION_PRESETS[dimKey]?.minHeightMm || 38;

  return (
    <div
      className="p-2.5 border border-slate-300 dark:border-slate-700 rounded bg-white text-slate-900 flex flex-col items-center justify-center text-center"
      style={{minHeight: `${Math.round(minH * 2.8)}px`}}
    >
      {title && <div className="text-[11px] font-semibold truncate w-full">{title}</div>}
      {skuText && <div className="text-[10px] font-mono text-slate-500">SKU: {skuText}</div>}
      <svg ref={ref} className="max-w-full" />
      {priceText && <div className="text-[11px] font-mono font-bold">{priceText}</div>}
    </div>
  );
};

const BarcodeLabelSheetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [format, setFormat] = useState<SupportedBarcodeType>('CODE128');
  const [codeValue, setCodeValue] = useState('SKU-2026-0042');
  const [labelTitle, setLabelTitle] = useState('Wireless Mouse');
  const [skuLabel, setSkuLabel] = useState('WM-0042');
  const [priceText, setPriceText] = useState('$24.99');
  const [labelDims, setLabelDims] = useState('63x38');
  const [labelCount, setLabelCount] = useState('12');
  const [columns, setColumns] = useState('3');
  const [barcodeHeight, setBarcodeHeight] = useState('40');

  const check = useMemo(() => validateBarcodeValue(codeValue, format), [codeValue, format]);
  const countNum = Math.max(1, Math.min(60, Number(labelCount) || 1));
  const colsNum = Math.max(1, Math.min(5, Number(columns) || 3));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 print:hidden">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span>Barcode Type</span>
              <select value={format} onChange={(e) => setFormat(e.target.value as SupportedBarcodeType)} className={inputCls}>
                <option value="CODE128">Code 128 (Alphanumeric SKU)</option>
                <option value="CODE39">Code 39 (Upper / Numeric)</option>
                <option value="EAN13">EAN-13 (12 or 13 digits)</option>
                <option value="EAN8">EAN-8 (7 or 8 digits)</option>
                <option value="UPC">UPC-A (11 or 12 digits)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span>Barcode Value</span>
              <input value={codeValue} onChange={(e) => setCodeValue(e.target.value)} className={`${inputCls} font-mono`} />
            </label>
            <label className="space-y-1">
              <span>Product Name</span>
              <input value={labelTitle} onChange={(e) => setLabelTitle(e.target.value)} className={inputCls} />
            </label>
            <label className="space-y-1">
              <span>SKU Text</span>
              <input value={skuLabel} onChange={(e) => setSkuLabel(e.target.value)} className={`${inputCls} font-mono`} />
            </label>
            <label className="space-y-1">
              <span>Price / Subtext</span>
              <input value={priceText} onChange={(e) => setPriceText(e.target.value)} className={`${inputCls} font-mono`} />
            </label>
            <label className="space-y-1">
              <span>Label Dimensions</span>
              <select value={labelDims} onChange={(e) => setLabelDims(e.target.value)} className={inputCls}>
                {Object.entries(LABEL_DIMENSION_PRESETS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span>Number of Labels (1–60)</span>
              <input type="number" min={1} max={60} value={labelCount} onChange={(e) => setLabelCount(e.target.value)} className={`${inputCls} font-mono`} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span>Columns</span>
                <input type="number" min={1} max={5} value={columns} onChange={(e) => setColumns(e.target.value)} className={`${inputCls} font-mono`} />
              </label>
              <label className="space-y-1">
                <span>Height (px)</span>
                <input type="number" min={24} max={90} value={barcodeHeight} onChange={(e) => setBarcodeHeight(e.target.value)} className={`${inputCls} font-mono`} />
              </label>
            </div>
          </div>
          {!check.ok ? (
            <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{check.error}</div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="font-mono text-slate-500">Validated Payload: <strong>{check.normalized}</strong> · Size: {LABEL_DIMENSION_PRESETS[labelDims]?.label}</span>
              <button type="button" onClick={() => window.print()} className={btnPrimaryCls}>Print / Save Label Sheet PDF</button>
            </div>
          )}
        </div>

        {check.ok && (
          <div className="grid gap-3" style={{gridTemplateColumns: `repeat(${colsNum}, minmax(0, 1fr))`}}>
            {Array.from({length: countNum}).map((_, idx) => (
              <BarcodeLabelItem key={idx} code={check.normalized} format={format} title={labelTitle} skuText={skuLabel} priceText={priceText} heightPx={Math.max(24, Number(barcodeHeight) || 40)} dimKey={labelDims} />
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #817 Customer Order Manager
const CustomerOrderManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [orders, setOrders] = useState<BizOrderRec[]>([]);
  const [customers, setCustomers] = useState<BizCustomerRec[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [orderNumber, setOrderNumber] = useState(`ORD-${new Date().getFullYear()}-001`);
  const [customer, setCustomer] = useState('');
  const [itemsSummary, setItemsSummary] = useState('');
  const [orderDate, setOrderDate] = useState(todayYmd());
  const [expectedDate, setExpectedDate] = useState(todayYmd());
  const [status, setStatus] = useState<BizOrderRec['status']>('pending');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      setOrders((all.filter((x) => x.kind === 'b9_order') as unknown as BizOrderRec[]).sort((a, b) => b.updatedAt - a.updatedAt));
      setCustomers(all.filter((x) => x.kind === 'b9_customer') as unknown as BizCustomerRec[]);
    });
  }, []);

  const addOrder = async () => {
    if (!orderNumber.trim() || !customer.trim()) return;
    const rec: BizOrderRec = {
      id: genId('ord'),
      kind: 'b9_order',
      orderNumber: orderNumber.trim(),
      customer: customer.trim(),
      itemsSummary: itemsSummary.trim(),
      orderDate,
      expectedDate,
      status,
      notes: notes.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setOrders((p) => [rec, ...p]);
    setOrderNumber((prev) => prev.replace(/(\d+)$/, (m) => String(Number(m) + 1).padStart(m.length, '0')));
    setCustomer(''); setItemsSummary(''); setNotes('');
  };

  const visible = orders.filter((o) => filterStatus === 'all' || o.status === filterStatus);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="Order ID *" className={`${inputCls} font-mono`} />
            <input list="b9-ord-cust" value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Customer Name *" className={inputCls} />
            <datalist id="b9-ord-cust">{customers.map((c) => <option key={c.id} value={c.name} />)}</datalist>
            <input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} className={`${inputCls} font-mono`} title="Order Date" />
            <input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} className={`${inputCls} font-mono`} title="Expected Delivery Date" />
            <input value={itemsSummary} onChange={(e) => setItemsSummary(e.target.value)} placeholder="Items & quantities (e.g. 2x Desk Lamp, 1x Hub)" className={`${inputCls} sm:col-span-2`} />
            <select value={status} onChange={(e) => setStatus(e.target.value as BizOrderRec['status'])} className={inputCls}>
              <option value="pending">Pending</option><option value="processing">Processing</option><option value="dispatched">Dispatched</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option>
            </select>
            <button type="button" onClick={addOrder} className={btnPrimaryCls}>Create Order</button>
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Order fulfillment notes" className={inputCls} />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {(['all', 'pending', 'processing', 'dispatched', 'completed', 'cancelled'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setFilterStatus(s)}
                className={`h-9 px-3 rounded-lg border font-medium capitalize ${filterStatus === s ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-200 dark:border-slate-700'}`}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((o) => (
              <div key={o.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold"><span className="font-mono">{o.orderNumber}</span> · {o.customer}</div>
                  <div className="text-slate-500">{o.itemsSummary || 'No items noted'} · Ordered {o.orderDate} · Expected {o.expectedDate}</div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={o.status}
                    onChange={async (e) => {
                      const next = {...o, status: e.target.value as BizOrderRec['status'], updatedAt: Date.now()};
                      await dbPut('business', next);
                      setOrders((p) => p.map((x) => (x.id === o.id ? next : x)));
                    }}
                    className="h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 capitalize"
                  >
                    <option value="pending">pending</option><option value="processing">processing</option><option value="dispatched">dispatched</option><option value="completed">completed</option><option value="cancelled">cancelled</option>
                  </select>
                  <button type="button" onClick={async () => { await dbDelete('business', o.id); setOrders((p) => p.filter((x) => x.id !== o.id)); }} className="text-rose-600">Del</button>
                </div>
              </div>
            ))}
            {visible.length === 0 && <p className="text-slate-500 py-3">No orders matching filter.</p>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #818 Work Shift Scheduler
const WorkShiftSchedulerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [shifts, setShifts] = useState<BizShiftRec[]>([]);
  const [employee, setEmployee] = useState('');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [breakMinutes, setBreakMinutes] = useState('30');
  const [role, setRole] = useState('Front Desk');
  const [viewMode, setViewMode] = useState<'weekly' | 'monthly'>('weekly');

  useEffect(() => {
    dbGetAll<BizShiftRec>('business').then((all) => setShifts(all.filter((x) => x.kind === 'b9_shift').sort((a, b) => a.dateYmd.localeCompare(b.dateYmd))));
  }, []);

  const overlaps = useMemo(() => detectShiftOverlaps(shifts), [shifts]);

  const addShift = async () => {
    if (!employee.trim()) return;
    const rec: BizShiftRec = {
      id: genId('shf'),
      kind: 'b9_shift',
      employee: employee.trim(),
      dateYmd,
      startTime,
      endTime,
      breakMinutes: Math.max(0, Number(breakMinutes) || 0),
      role: role.trim() || 'Staff',
    };
    await dbPut('business', rec);
    setShifts((p) => [...p, rec].sort((a, b) => a.dateYmd.localeCompare(b.dateYmd)));
  };

  const filtered = useMemo(() => {
    const base = new Date(`${todayYmd()}T00:00:00Z`).getTime();
    return shifts.filter((s) => {
      const ms = new Date(`${s.dateYmd}T00:00:00Z`).getTime();
      if (Number.isNaN(ms)) return true;
      const diffDays = (ms - base) / 86400000;
      return viewMode === 'weekly' ? diffDays >= -7 && diffDays <= 14 : diffDays >= -31 && diffDays <= 45;
    });
  }, [shifts, viewMode]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {overlaps.length > 0 && (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 space-y-1">
            <strong>Shift Overlap Detected ({overlaps.length}):</strong>
            {overlaps.map((ov, i) => (
              <div key={i} className="font-mono">{ov.a.employee} on {ov.a.dateYmd}: {ov.a.startTime}-{ov.a.endTime} overlaps {ov.b.startTime}-{ov.b.endTime} by {ov.overlapMinutes} min</div>
            ))}
          </div>
        )}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end">
            <label className="space-y-1"><span>Employee *</span><input value={employee} onChange={(e) => setEmployee(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>Date</span><input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>Start</span><input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>End</span><input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>Break (min)</span><input type="number" min={0} value={breakMinutes} onChange={(e) => setBreakMinutes(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>Role</span><input value={role} onChange={(e) => setRole(e.target.value)} className={inputCls} /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={addShift} className={btnPrimaryCls}>Assign Shift</button>
            <button type="button" onClick={() => setViewMode(viewMode === 'weekly' ? 'monthly' : 'weekly')} className={btnGhostCls}>View: {viewMode === 'weekly' ? 'Weekly Roster' : 'Monthly Roster'}</button>
            <button type="button" onClick={() => downloadText(['Employee,Date,Start,End,BreakMin,Role,NetHours', ...shifts.map((s) => [s.employee, s.dateYmd, s.startTime, s.endTime, s.breakMinutes, s.role, (calcShiftDurationMinutes(s.startTime, s.endTime, s.breakMinutes).netMinutes / 60).toFixed(2)].map(csvEsc).join(','))].join('\n'), 'shift-schedule.csv', 'text/csv')} className={btnGhostCls}>Export CSV</button>
          </div>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {filtered.map((s) => {
            const dur = calcShiftDurationMinutes(s.startTime, s.endTime, s.breakMinutes);
            return (
              <div key={s.id} className="p-3.5 flex justify-between items-center gap-3">
                <div>
                  <div className="font-semibold">{s.employee} · {s.role}</div>
                  <div className="font-mono text-slate-500">{s.dateYmd} · {s.startTime}–{s.endTime} (Break {s.breakMinutes}m) · Net {(dur.netMinutes / 60).toFixed(2)}h</div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', s.id); setShifts((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600">Delete</button>
              </div>
            );
          })}
          {filtered.length === 0 && <div className="p-6 text-center text-slate-500">No shifts in {viewMode} window.</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// #819 Employee Attendance Register
const EmployeeAttendanceRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<BizAttendanceRec[]>([]);
  const [employee, setEmployee] = useState('');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [checkIn, setCheckIn] = useState('09:00');
  const [checkOut, setCheckOut] = useState('17:30');
  const [breakMinutes, setBreakMinutes] = useState('30');
  const [status, setStatus] = useState<BizAttendanceRec['status']>('Present');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<BizAttendanceRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b9_attendance').sort((a, b) => b.dateYmd.localeCompare(a.dateYmd))));
  }, []);

  const addEntry = async () => {
    if (!employee.trim()) return;
    const rec: BizAttendanceRec = {
      id: genId('att'),
      kind: 'b9_attendance',
      employee: employee.trim(),
      dateYmd,
      checkIn,
      checkOut,
      breakMinutes: Math.max(0, Number(breakMinutes) || 0),
      status,
      notes: notes.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Manual Attendance Log:</strong> Times and statuses are recorded manually by the operator; this tool does not perform biometric or GPS verification.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end">
            <label className="space-y-1"><span>Employee *</span><input value={employee} onChange={(e) => setEmployee(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>Date</span><input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>Check-in</span><input type="time" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>Check-out</span><input type="time" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>Break (min)</span><input type="number" min={0} value={breakMinutes} onChange={(e) => setBreakMinutes(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1">
              <span>Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value as BizAttendanceRec['status'])} className={inputCls}>
                <option>Present</option><option>Late</option><option>Half-Day</option><option>Remote</option><option>Absent</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Attendance notes" className={`${inputCls} flex-1 min-w-[200px]`} />
            <button type="button" onClick={addEntry} className={btnPrimaryCls}>Log Attendance</button>
            <button type="button" onClick={() => downloadText(['Date,Employee,CheckIn,CheckOut,BreakMin,NetHours,Status,Notes', ...rows.map((r) => [r.dateYmd, r.employee, r.checkIn, r.checkOut, r.breakMinutes, r.status === 'Absent' ? '0.00' : (calcShiftDurationMinutes(r.checkIn, r.checkOut, r.breakMinutes).netMinutes / 60).toFixed(2), r.status, r.notes].map(csvEsc).join(','))].join('\n'), 'attendance-register.csv', 'text/csv')} className={btnGhostCls}>Export CSV</button>
          </div>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rows.map((r) => {
            const netH = r.status === 'Absent' ? 0 : calcShiftDurationMinutes(r.checkIn, r.checkOut, r.breakMinutes).netMinutes / 60;
            return (
              <div key={r.id} className="p-3.5 flex justify-between items-center gap-3">
                <div>
                  <div className="font-semibold">{r.employee} · {r.status}</div>
                  <div className="font-mono text-slate-500">{r.dateYmd} · {r.checkIn}–{r.checkOut} · Worked {netH.toFixed(2)}h {r.notes ? `· ${r.notes}` : ''}</div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Del</button>
              </div>
            );
          })}
          {rows.length === 0 && <div className="p-6 text-center text-slate-500">No attendance entries logged yet.</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// #820 Employee Leave Register
const EmployeeLeaveRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [policies, setPolicies] = useState<BizLeavePolicyRec[]>([]);
  const [requests, setRequests] = useState<BizLeaveReqRec[]>([]);
  const [employee, setEmployee] = useState('');
  const [leaveType, setLeaveType] = useState('Annual Leave');
  const [allowanceDays, setAllowanceDays] = useState('15');
  const [startDateYmd, setStartDateYmd] = useState(todayYmd());
  const [endDateYmd, setEndDateYmd] = useState(todayYmd());
  const [status, setStatus] = useState<LeaveRequestEntry['status']>('Approved');
  const [reason, setReason] = useState('');

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      setPolicies(all.filter((x) => x.kind === 'b9_leave_policy') as unknown as BizLeavePolicyRec[]);
      setRequests((all.filter((x) => x.kind === 'b9_leave_req') as unknown as BizLeaveReqRec[]).sort((a, b) => b.startDateYmd.localeCompare(a.startDateYmd)));
    });
  }, []);

  const overlaps = useMemo(() => detectLeaveOverlaps(requests), [requests]);

  const addPolicy = async () => {
    if (!employee.trim()) return;
    const rec: BizLeavePolicyRec = {
      id: genId('lp'),
      kind: 'b9_leave_policy',
      employee: employee.trim(),
      leaveType: leaveType.trim() || 'Annual Leave',
      annualAllowanceDays: Math.max(0, Number(allowanceDays) || 0),
    };
    await dbPut('business', rec);
    setPolicies((p) => [rec, ...p]);
  };

  const addRequest = async () => {
    if (!employee.trim()) return;
    const check = calcLeaveDaysInclusive(startDateYmd, endDateYmd);
    if (!check.ok) return;
    const rec: BizLeaveReqRec = {
      id: genId('lr'),
      kind: 'b9_leave_req',
      employee: employee.trim(),
      leaveType: leaveType.trim() || 'Annual Leave',
      startDateYmd,
      endDateYmd,
      status,
      reason: reason.trim(),
    };
    await dbPut('business', rec);
    setRequests((p) => [rec, ...p]);
    setReason('');
  };

  const balances = useMemo(() => {
    return policies.map((pol) => {
      const used = requests
        .filter((r) => r.employee.toLowerCase() === pol.employee.toLowerCase() && r.leaveType.toLowerCase() === pol.leaveType.toLowerCase() && r.status === 'Approved')
        .reduce((s, r) => s + calcLeaveDaysInclusive(r.startDateYmd, r.endDateYmd).days, 0);
      return {...pol, used, remaining: pol.annualAllowanceDays - used};
    });
  }, [policies, requests]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {overlaps.length > 0 && (
          <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
            <strong>Overlapping Leave Dates Detected:</strong>{' '}
            {overlaps.map((o, i) => `${o.a.employee} (${o.a.startDateYmd}..${o.a.endDateYmd} & ${o.b.startDateYmd}..${o.b.endDateYmd}, ${o.overlapDays}d)`).join(' · ')}
          </div>
        )}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
            <label className="space-y-1"><span>Employee *</span><input value={employee} onChange={(e) => setEmployee(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>Leave Type</span><input value={leaveType} onChange={(e) => setLeaveType(e.target.value)} className={inputCls} /></label>
            <label className="space-y-1"><span>Annual Allowance (days)</span><input type="number" value={allowanceDays} onChange={(e) => setAllowanceDays(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <button type="button" onClick={addPolicy} className={btnGhostCls}>Set Leave Policy</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="space-y-1"><span>Start Date</span><input type="date" value={startDateYmd} onChange={(e) => setStartDateYmd(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>End Date</span><input type="date" value={endDateYmd} onChange={(e) => setEndDateYmd(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1">
              <span>Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value as LeaveRequestEntry['status'])} className={inputCls}>
                <option>Approved</option><option>Pending</option><option>Rejected</option>
              </select>
            </label>
            <label className="space-y-1"><span>Reason</span><input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} /></label>
            <button type="button" onClick={addRequest} className={btnPrimaryCls}>Log Leave ({calcLeaveDaysInclusive(startDateYmd, endDateYmd).days}d)</button>
          </div>
        </div>

        {balances.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h4 className="font-semibold">Configured Leave Balances</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono">
              {balances.map((b) => (
                <div key={b.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex justify-between">
                  <span>{b.employee} ({b.leaveType})</span>
                  <strong>{b.remaining} / {b.annualAllowanceDays}d</strong>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {requests.map((r) => (
            <div key={r.id} className="p-3.5 flex justify-between items-center gap-3">
              <div>
                <div className="font-semibold">{r.employee} · {r.leaveType} · <span className="font-mono">{r.status}</span></div>
                <div className="font-mono text-slate-500">{r.startDateYmd} to {r.endDateYmd} ({calcLeaveDaysInclusive(r.startDateYmd, r.endDateYmd).days} days) {r.reason ? `· ${r.reason}` : ''}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); setRequests((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Del</button>
            </div>
          ))}
          {requests.length === 0 && <div className="p-6 text-center text-slate-500">No leave requests logged yet.</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// #821 Work Hours Calculator
const WorkHoursCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [intervals, setIntervals] = useState<WorkIntervalInput[]>([
    {id: '1', label: 'Monday', startTime: '09:00', endTime: '17:30', breakMinutes: 30},
    {id: '2', label: 'Night Shift', startTime: '22:00', endTime: '06:00', breakMinutes: 30},
  ]);
  const [overtimeThreshold, setOvertimeThreshold] = useState('40');
  const [hourlyRate, setHourlyRate] = useState('25');

  const res = useMemo(() => calcWorkHoursBreakdown(intervals, Number(overtimeThreshold) || 0), [intervals, overtimeThreshold]);
  const rate = Number(hourlyRate) || 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="text-sm font-semibold">Work Intervals (Supports Midnight Crossing)</h3>
            <button type="button" onClick={() => setIntervals((p) => [...p, {id: genId('iv'), label: `Shift ${p.length + 1}`, startTime: '09:00', endTime: '17:00', breakMinutes: 30}])} className={btnGhostCls}>+ Add Interval</button>
          </div>
          <div className="space-y-2">
            {intervals.map((iv, idx) => (
              <div key={iv.id} className="grid grid-cols-12 gap-2 items-center">
                <input value={iv.label} onChange={(e) => setIntervals((p) => p.map((x, i) => (i === idx ? {...x, label: e.target.value} : x)))} className="col-span-4 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="time" value={iv.startTime} onChange={(e) => setIntervals((p) => p.map((x, i) => (i === idx ? {...x, startTime: e.target.value} : x)))} className="col-span-3 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="time" value={iv.endTime} onChange={(e) => setIntervals((p) => p.map((x, i) => (i === idx ? {...x, endTime: e.target.value} : x)))} className="col-span-3 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input type="number" min={0} value={iv.breakMinutes} onChange={(e) => setIntervals((p) => p.map((x, i) => (i === idx ? {...x, breakMinutes: Number(e.target.value)} : x)))} title="Break min" className="col-span-1 h-9 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => intervals.length > 1 && setIntervals((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600 font-bold">×</button>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="space-y-1"><span>Overtime Threshold (hours)</span><input type="number" value={overtimeThreshold} onChange={(e) => setOvertimeThreshold(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>Optional Base Hourly Rate</span><input type="number" step="0.01" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} className={`${inputCls} font-mono`} /></label>
          </div>
        </div>

        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 font-mono tabular-nums">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div><span className="text-slate-500 font-sans block">Total Net Hours</span><strong className="text-lg">{res.totalHours} h</strong> ({res.totalMinutes}m)</div>
              <div><span className="text-slate-500 font-sans block">Regular Hours</span><strong className="text-lg">{res.regularHours} h</strong></div>
              <div><span className="text-slate-500 font-sans block">Overtime Hours</span><strong className="text-lg text-amber-600">{res.overtimeHours} h</strong></div>
              <div><span className="text-slate-500 font-sans block">Pay (1.5x OT)</span><strong className="text-lg">${(res.regularHours * rate + res.overtimeHours * rate * 1.5).toFixed(2)}</strong></div>
            </div>
            <div className="text-[11px] font-sans text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">{res.methodSummary}</div>
          </div>
        ) : (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// #822 Business Document Register
const BusinessDocumentRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<BizDocRegRec[]>([]);
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState('Contract');
  const [refNumber, setRefNumber] = useState('');
  const [issueDate, setIssueDate] = useState(todayYmd());
  const [expiryDate, setExpiryDate] = useState('');
  const [storageLocation, setStorageLocation] = useState('Binder A / Cloud Backup');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<BizDocRegRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b9_biz_doc').sort((a, b) => b.updatedAt - a.updatedAt)));
  }, []);

  const addDoc = async () => {
    if (!title.trim()) return;
    const rec: BizDocRegRec = {
      id: genId('bdoc'),
      kind: 'b9_biz_doc',
      title: title.trim(),
      docType,
      refNumber: refNumber.trim(),
      issueDate,
      expiryDate,
      storageLocation: storageLocation.trim(),
      notes: notes.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setTitle(''); setRefNumber(''); setNotes('');
  };

  const filtered = rows.filter((r) => !search || r.title.toLowerCase().includes(search.toLowerCase()) || r.docType.toLowerCase().includes(search.toLowerCase()) || r.refNumber.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Document Title *" className={inputCls} />
            <input value={docType} onChange={(e) => setDocType(e.target.value)} placeholder="Type (Tax, Insurance, Contract...)" className={inputCls} />
            <input value={refNumber} onChange={(e) => setRefNumber(e.target.value)} placeholder="Reference #" className={`${inputCls} font-mono`} />
            <label className="space-y-1"><span>Issue Date</span><input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>Expiry Date (optional)</span><input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>Storage Reference</span><input value={storageLocation} onChange={(e) => setStorageLocation(e.target.value)} className={inputCls} /></label>
          </div>
          <div className="flex gap-2">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className={`${inputCls} flex-1`} />
            <button type="button" onClick={addDoc} className={btnPrimaryCls}>Register Document</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search documents..." className={inputCls} />
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((r) => {
              const exp = calcBizExpiryStatus(r.expiryDate);
              return (
                <div key={r.id} className="py-3 flex justify-between items-center gap-3">
                  <div>
                    <div className="font-semibold">{r.title} · <span className="font-normal text-slate-500">{r.docType} {r.refNumber ? `· #${r.refNumber}` : ''}</span></div>
                    <div className="font-mono text-slate-500">
                      Issued {r.issueDate} {r.expiryDate ? `· Expires ${r.expiryDate} (${exp.status})` : '· No expiry'} · Loc: {r.storageLocation || '-'}
                    </div>
                  </div>
                  <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Del</button>
                </div>
              );
            })}
            {filtered.length === 0 && <p className="text-slate-500 py-3">No business documents registered yet.</p>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #823 Business License Renewal Tracker
const BusinessLicenseRenewalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<BizLicenseRec[]>([]);
  const [licenceName, setLicenceName] = useState('');
  const [authority, setAuthority] = useState('');
  const [licenceNumber, setLicenceNumber] = useState('');
  const [issueDate, setIssueDate] = useState(todayYmd());
  const [expiryDate, setExpiryDate] = useState(todayYmd());
  const [renewalStatus, setRenewalStatus] = useState<BizLicenseRec['renewalStatus']>('Active');
  const [reminderDays, setReminderDays] = useState('30');
  const [notifMsg, setNotifMsg] = useState('');

  useEffect(() => {
    dbGetAll<BizLicenseRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b9_license').sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))));
  }, []);

  const addLicence = async () => {
    if (!licenceName.trim() || !expiryDate) return;
    const rec: BizLicenseRec = {
      id: genId('lic'),
      kind: 'b9_license',
      licenceName: licenceName.trim(),
      authority: authority.trim(),
      licenceNumber: licenceNumber.trim(),
      issueDate,
      expiryDate,
      renewalStatus,
      reminderDays: Math.max(1, Number(reminderDays) || 30),
      notes: '',
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setRows((p) => [...p, rec].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)));
    setLicenceName(''); setAuthority(''); setLicenceNumber('');
  };

  const triggerReminderCheck = async () => {
    const due = rows.filter((r) => {
      const st = calcBizExpiryStatus(r.expiryDate, r.reminderDays);
      return st.status === 'Expired' || st.status === 'Expiring Soon';
    });
    if (!due.length) {
      setNotifMsg('All tracked licences are outside their reminder lead windows.');
      return;
    }
    if ('Notification' in window) {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        new Notification('Business Licence Renewal Alert', {body: `${due.length} licence(s) expiring or expired: ${due.map((d) => d.licenceName).join(', ')}`});
        setNotifMsg(`Browser notification sent for ${due.length} licence(s).`);
        return;
      }
    }
    setNotifMsg(`Browser notifications not permitted; ${due.length} licence(s) require attention below.`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Compliance Notice:</strong> Tracks self-entered dates and reminder thresholds only. This tool does not verify legal compliance or regulatory validity with any authority.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={licenceName} onChange={(e) => setLicenceName(e.target.value)} placeholder="Licence / Permit Name *" className={inputCls} />
            <input value={authority} onChange={(e) => setAuthority(e.target.value)} placeholder="Issuing Authority" className={inputCls} />
            <input value={licenceNumber} onChange={(e) => setLicenceNumber(e.target.value)} placeholder="Licence / Permit #" className={`${inputCls} font-mono`} />
            <label className="space-y-1"><span>Issue Date</span><input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>Expiry Date *</span><input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className={`${inputCls} font-mono`} /></label>
            <label className="space-y-1"><span>Reminder Lead (days)</span><input type="number" min={1} value={reminderDays} onChange={(e) => setReminderDays(e.target.value)} className={`${inputCls} font-mono`} /></label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={renewalStatus} onChange={(e) => setRenewalStatus(e.target.value as BizLicenseRec['renewalStatus'])} className={`${inputCls} max-w-xs`}>
              <option>Active</option><option>Renewal Initiated</option><option>Pending Inspection</option><option>Renewed</option><option>Lapsed</option>
            </select>
            <button type="button" onClick={addLicence} className={btnPrimaryCls}>Save Licence</button>
            <button type="button" onClick={triggerReminderCheck} className={btnGhostCls}>Check / Notify Renewals</button>
            {notifMsg && <span className="text-slate-600 dark:text-slate-300">{notifMsg}</span>}
          </div>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rows.map((r) => {
            const st = calcBizExpiryStatus(r.expiryDate, r.reminderDays);
            return (
              <div key={r.id} className="p-4 flex flex-wrap justify-between items-center gap-3">
                <div>
                  <div className="font-semibold text-sm">{r.licenceName} <span className="font-normal text-slate-500">· {r.authority || 'Authority unset'} {r.licenceNumber ? `· #${r.licenceNumber}` : ''}</span></div>
                  <div className="font-mono text-slate-500">
                    Expires {r.expiryDate} ·{' '}
                    <span className={st.status === 'Expired' ? 'text-rose-600 font-bold' : st.status === 'Expiring Soon' ? 'text-amber-600 font-bold' : 'text-emerald-600 font-bold'}>
                      {st.status} ({st.daysRemaining}d)
                    </span>{' '}
                    · Status: {r.renewalStatus}
                  </div>
                </div>
                <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Del</button>
              </div>
            );
          })}
          {rows.length === 0 && <div className="p-6 text-center text-slate-500">No licences tracked yet.</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// #824 Business Performance KPI Tracker
const BusinessKpiTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<BizKpiRec[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Sales');
  const [period, setPeriod] = useState(todayYmd().slice(0, 7));
  const [unit, setUnit] = useState('$');
  const [target, setTarget] = useState('');
  const [actual, setActual] = useState('');
  const [direction, setDirection] = useState<'higher_better' | 'lower_better'>('higher_better');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<BizKpiRec>('business').then((all) => setRows(all.filter((x) => x.kind === 'b9_kpi').sort((a, b) => b.period.localeCompare(a.period))));
  }, []);

  const addKpi = async () => {
    const t = Number(target);
    const a = Number(actual);
    if (!name.trim() || !Number.isFinite(t) || t === 0 || !Number.isFinite(a)) return;
    const rec: BizKpiRec = {
      id: genId('kpi'),
      kind: 'b9_kpi',
      name: name.trim(),
      category: category.trim() || 'Operations',
      period,
      unit: unit.trim(),
      target: t,
      actual: a,
      direction,
      notes: notes.trim(),
      updatedAt: Date.now(),
    };
    await dbPut('business', rec);
    setRows((p) => [rec, ...p]);
    setName(''); setTarget(''); setActual(''); setNotes('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="KPI Name (e.g. Monthly Sales) *" className={inputCls} />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className={inputCls} />
            <input value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="Period (e.g. 2026-11)" className={`${inputCls} font-mono`} />
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Unit ($, %, orders)" className={inputCls} />
            <input type="number" step="any" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Target Value *" className={`${inputCls} font-mono`} />
            <input type="number" step="any" value={actual} onChange={(e) => setActual(e.target.value)} placeholder="Actual Value *" className={`${inputCls} font-mono`} />
            <select value={direction} onChange={(e) => setDirection(e.target.value as BizKpiRec['direction'])} className={inputCls}>
              <option value="higher_better">Higher is Better</option>
              <option value="lower_better">Lower is Better (e.g. Defect / Cost)</option>
            </select>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes / Context" className={inputCls} />
          </div>
          <button type="button" onClick={addKpi} className={btnPrimaryCls}>Record KPI</button>
        </div>

        {rows.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h4 className="font-semibold">Recorded KPI Target vs Actual</h4>
            <div className="space-y-3">
              {rows.map((r) => {
                const perf = calcKpiPerformance(r.target, r.actual, r.direction);
                const pctBar = Math.max(0, Math.min(100, perf.achievementPct));
                return (
                  <div key={r.id} className="space-y-1.5 border-b border-slate-100 dark:border-slate-800 pb-3 last:border-0">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <strong>{r.name}</strong> <span className="text-slate-500">· {r.category} · {r.period}</span>
                        {r.notes && <span className="text-slate-500"> · {r.notes}</span>}
                      </div>
                      <div className="flex items-center gap-3 font-mono tabular-nums">
                        <span>Target: {r.target}{r.unit}</span>
                        <span>Actual: <strong>{r.actual}{r.unit}</strong></span>
                        <span className={perf.status === 'Target Met' ? 'text-emerald-600 font-bold' : perf.status === 'Near Target' ? 'text-amber-600 font-bold' : 'text-rose-600 font-bold'}>
                          {perf.achievementPct}% ({perf.status})
                        </span>
                        <button type="button" onClick={async () => { await dbDelete('business', r.id); setRows((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600 font-sans">Del</button>
                      </div>
                    </div>
                    <div className="h-2 w-full rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-slate-900 dark:bg-slate-200" style={{width: `${pctBar}%`}} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {rows.length === 0 && <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-slate-500">No KPI records yet. Metrics are calculated strictly from manually entered target and actual figures.</div>}
      </div>
    </ToolShell>
  );
};

// #825 Small Business Dashboard
const SmallBusinessDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showFinance, setShowFinance] = useState(true);
  const [showOps, setShowOps] = useState(true);
  const [showCompliance, setShowCompliance] = useState(true);

  const [revs, setRevs] = useState<BizRevenueRec[]>([]);
  const [exps, setExps] = useState<BizExpenseRec[]>([]);
  const [ars, setArs] = useState<BizLedgerAccountRec[]>([]);
  const [aps, setAps] = useState<BizLedgerAccountRec[]>([]);
  const [stockItems, setStockItems] = useState<BizStockItemRec[]>([]);
  const [stockMoves, setStockMoves] = useState<BizStockMoveRec[]>([]);
  const [orders, setOrders] = useState<BizOrderRec[]>([]);
  const [attendance, setAttendance] = useState<BizAttendanceRec[]>([]);
  const [docs, setDocs] = useState<BizDocRegRec[]>([]);
  const [licences, setLicences] = useState<BizLicenseRec[]>([]);
  const [kpis, setKpis] = useState<BizKpiRec[]>([]);

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      setRevs(all.filter((x) => x.kind === 'b9_revenue') as unknown as BizRevenueRec[]);
      setExps(all.filter((x) => x.kind === 'b9_expense') as unknown as BizExpenseRec[]);
      setArs(all.filter((x) => x.kind === 'b9_ar') as unknown as BizLedgerAccountRec[]);
      setAps(all.filter((x) => x.kind === 'b9_ap') as unknown as BizLedgerAccountRec[]);
      setStockItems(all.filter((x) => x.kind === 'b9_stock_item') as unknown as BizStockItemRec[]);
      setStockMoves(all.filter((x) => x.kind === 'b9_stock_movement') as unknown as BizStockMoveRec[]);
      setOrders(all.filter((x) => x.kind === 'b9_order') as unknown as BizOrderRec[]);
      setAttendance(all.filter((x) => x.kind === 'b9_attendance') as unknown as BizAttendanceRec[]);
      setDocs(all.filter((x) => x.kind === 'b9_biz_doc') as unknown as BizDocRegRec[]);
      setLicences(all.filter((x) => x.kind === 'b9_license') as unknown as BizLicenseRec[]);
      setKpis(all.filter((x) => x.kind === 'b9_kpi') as unknown as BizKpiRec[]);
    });
  }, []);

  const inRange = (ymd: string) => (!fromDate || ymd >= fromDate) && (!toDate || ymd <= toDate);

  const revenueSum = revs.filter((r) => inRange(r.dateYmd)).reduce((s, r) => s + r.amount, 0);
  const expenseSum = exps.filter((e) => inRange(e.dateYmd)).reduce((s, e) => s + e.amount, 0);
  const arOutstanding = ars.reduce((s, a) => s + calcPaymentBalance(a.totalAmount, a.payments, a.dueDateYmd).remainingBalance, 0);
  const apOutstanding = aps.reduce((s, a) => s + calcPaymentBalance(a.totalAmount, a.payments, a.dueDateYmd).remainingBalance, 0);

  const lowStock = stockItems.filter((it) => {
    const moves = stockMoves.filter((m) => m.sku.toUpperCase() === it.sku.toUpperCase());
    return calcStockLedgerBalance(it.openingStock, moves, it.reorderThreshold).belowReorder;
  });
  const pendingOrders = orders.filter((o) => o.status === 'pending' || o.status === 'processing');
  const todayAtt = attendance.filter((a) => a.dateYmd === todayYmd());
  const expiringLic = licences.filter((l) => {
    const st = calcBizExpiryStatus(l.expiryDate, l.reminderDays);
    return st.status === 'Expired' || st.status === 'Expiring Soon';
  });
  const expiringDocs = docs.filter((d) => {
    const st = calcBizExpiryStatus(d.expiryDate, 30);
    return st.status === 'Expired' || st.status === 'Expiring Soon';
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-5 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">Date Filter (Rev/Exp):</span>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <span>to</span>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={showFinance} onChange={(e) => setShowFinance(e.target.checked)} /> Finance</label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={showOps} onChange={(e) => setShowOps(e.target.checked)} /> Inventory &amp; Orders</label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={showCompliance} onChange={(e) => setShowCompliance(e.target.checked)} /> Staff, Licences &amp; KPIs</label>
          </div>
        </div>

        {showFinance && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-slate-500">Revenue Summary</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-1">{formatMoney(revenueSum, 'USD')}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{revs.length} total records</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-slate-500">Expense Summary</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-1">{formatMoney(expenseSum, 'USD')}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{exps.length} total records</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-slate-500">Receivable Outstanding</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-1">{formatMoney(arOutstanding, 'USD')}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{ars.length} AR accounts</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-slate-500">Payable Outstanding</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-1">{formatMoney(apOutstanding, 'USD')}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{aps.length} AP bills</div>
            </div>
          </div>
        )}

        {showOps && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h4 className="font-semibold">Low Stock Alerts ({lowStock.length} / {stockItems.length} SKUs)</h4>
              {lowStock.length === 0 ? <p className="text-slate-500">No low-stock SKUs triggered.</p> : (
                <div className="space-y-1 font-mono">{lowStock.map((it) => <div key={it.id}>{it.sku} · {it.name} (reorder &le;{it.reorderThreshold})</div>)}</div>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h4 className="font-semibold">Pending / Processing Orders ({pendingOrders.length})</h4>
              {pendingOrders.length === 0 ? <p className="text-slate-500">No open orders in pending/processing queue.</p> : (
                <div className="space-y-1">{pendingOrders.slice(0, 6).map((o) => <div key={o.id} className="font-mono">{o.orderNumber} · {o.customer} ({o.status})</div>)}</div>
              )}
            </div>
          </div>
        )}

        {showCompliance && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <h4 className="font-semibold">Today&apos;s Attendance ({todayYmd()})</h4>
              <div className="font-mono text-lg font-bold">{todayAtt.length} logged</div>
              <div className="text-slate-500">Present: {todayAtt.filter((a) => a.status === 'Present' || a.status === 'Remote').length} · Late: {todayAtt.filter((a) => a.status === 'Late').length}</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <h4 className="font-semibold">Expiring Documents &amp; Licences</h4>
              <div className="font-mono text-lg font-bold">{expiringLic.length + expiringDocs.length} flagged</div>
              <div className="text-slate-500">{expiringLic.length} licences · {expiringDocs.length} documents due/expired</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <h4 className="font-semibold">KPI Snapshots ({kpis.length})</h4>
              {kpis.length === 0 ? <div className="text-slate-500">No KPI entries logged.</div> : (
                kpis.slice(0, 3).map((k) => <div key={k.id} className="font-mono truncate">{k.name}: {k.actual}/{k.target}{k.unit}</div>)
              )}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch09BizPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b9-814': return <InventoryStockRegisterTool {...props} />;
    case 'b9-815': return <StockMovementRegisterTool {...props} />;
    case 'b9-816': return <BarcodeLabelSheetTool {...props} />;
    case 'b9-817': return <CustomerOrderManagerTool {...props} />;
    case 'b9-818': return <WorkShiftSchedulerTool {...props} />;
    case 'b9-819': return <EmployeeAttendanceRegisterTool {...props} />;
    case 'b9-820': return <EmployeeLeaveRegisterTool {...props} />;
    case 'b9-821': return <WorkHoursCalculatorTool {...props} />;
    case 'b9-822': return <BusinessDocumentRegisterTool {...props} />;
    case 'b9-823': return <BusinessLicenseRenewalTool {...props} />;
    case 'b9-824': return <BusinessKpiTrackerTool {...props} />;
    case 'b9-825': return <SmallBusinessDashboardTool {...props} />;
    default: return null;
  }
}
