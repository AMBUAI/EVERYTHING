import React, {useMemo, useState} from 'react';
import {Download, ExternalLink, Plus, RotateCcw, Trash2} from 'lucide-react';
import {escHtml, todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {ALL_TOOLS} from '../../registry/toolsRegistry';
import {downloadBlob, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcProductConsumptionCost,
  calcSalonCommission,
  calcSalonReceiptTotals,
  calcSalonServiceProfit,
} from './batch21SalonEngines';

export function renderBatch21SalonPartB(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (k === 'b21-2064') return <SalonRetailInventory />;
  if (k === 'b21-2065') return <SalonProductConsumptionTracker />;
  if (k === 'b21-2066') return <SalonServiceProfitCalculator />;
  if (k === 'b21-2067') return <SalonBillingReceiptGenerator />;
  if (k === 'b21-2068') return <SalonCashPaymentRegister />;
  if (k === 'b21-2069') return <SalonDiscountPlanner />;
  if (k === 'b21-2070') return <SalonFeedbackManager />;
  if (k === 'b21-2071') return <SalonStaffCommissionCalculator />;
  if (k === 'b21-2072') return <SalonStaffAttendanceRegister />;
  if (k === 'b21-2073') return <SalonEquipmentMaintenanceRegister />;
  if (k === 'b21-2074') return <SalonHygieneChecklist />;
  if (k === 'b21-2075') return <SalonDashboard onOpenTool={props.onOpenTool} />;
  return null;
}

function SalonRetailInventory() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_retail_inv"
      title="Salon Retail Product Inventory Manager"
      filenamePrefix="salon-retail-inventory"
      fields={[
        {key: 'sku', label: 'Product SKU', required: true, placeholder: 'RET-SERUM-01'},
        {key: 'productName', label: 'Product Name', required: true, placeholder: 'Argan Repair Serum 100ml'},
        {key: 'supplier', label: 'Supplier', placeholder: 'Botanical Pro Distributors'},
        {key: 'stockQty', label: 'Current Stock', type: 'number', defaultValue: 18},
        {key: 'reorderLevel', label: 'Reorder Alert Threshold', type: 'number', defaultValue: 5},
        {key: 'unitPrice', label: 'Retail Unit Price', type: 'number', defaultValue: 34},
      ]}
      extraBadges={(it) => {
        const low = Number(it.stockQty || 0) <= Number(it.reorderLevel || 0);
        return <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${low ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>{low ? 'LOW STOCK' : 'IN STOCK'}</span>;
      }}
    />
  );
}

function SalonProductConsumptionTracker() {
  const [productName, setProductName] = useState('Professional Colour Tube + Oxidant');
  const [usedAmount, setUsedAmount] = useState(65);
  const [packSize, setPackSize] = useState(100);
  const [packPrice, setPackPrice] = useState(18);
  const calc = useMemo(() => calcProductConsumptionCost(usedAmount, packSize, packPrice), [usedAmount, packSize, packPrice]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Product / Chemical</span><input value={productName} onChange={(e) => setProductName(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Used Qty (ml / g)</span><input type="number" step="any" value={usedAmount} onChange={(e) => setUsedAmount(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Pack Size (ml / g)</span><input type="number" step="any" value={packSize} onChange={(e) => setPackSize(Number(e.target.value || 1))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Pack Purchase Price</span><input type="number" step="any" value={packPrice} onChange={(e) => setPackPrice(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 font-mono">
        Unit Cost: <b>{calc.unitCost.toFixed(4)}</b> per ml/g · Service Backbar Cost: <b>{calc.consumptionCost.toFixed(2)}</b>
      </div>
      <GenericCrudRegister
        store="business"
        kind="b21_salon_consumption"
        title="Backbar Consumption Log"
        filenamePrefix="salon-product-consumption"
        fields={[
          {key: 'serviceRef', label: 'Appointment / Service', required: true, placeholder: 'Balayage (APT-2026-401)'},
          {key: 'product', label: 'Backbar Product', required: true, placeholder: 'Colour 6.35 + Developer'},
          {key: 'usedQty', label: 'Quantity (ml / g)', type: 'number', defaultValue: 65},
          {key: 'cost', label: 'Calculated Cost', type: 'number', defaultValue: 11.7},
          {key: 'logDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
        ]}
      />
    </div>
  );
}

function SalonServiceProfitCalculator() {
  const [serviceRevenue, setServiceRevenue] = useState(140);
  const [labourCost, setLabourCost] = useState(48);
  const [backbarProductCost, setBackbarProductCost] = useState(14);
  const [overheadCost, setOverheadCost] = useState(18);
  const res = useMemo(() => calcSalonServiceProfit({serviceRevenue, labourCost, backbarProductCost, overheadCost}), [serviceRevenue, labourCost, backbarProductCost, overheadCost]);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Service Price / Revenue</span><input type="number" step="any" value={serviceRevenue} onChange={(e) => setServiceRevenue(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Stylist Labour Cost</span><input type="number" step="any" value={labourCost} onChange={(e) => setLabourCost(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Backbar Product Cost</span><input type="number" step="any" value={backbarProductCost} onChange={(e) => setBackbarProductCost(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Room / Utility Overhead</span><input type="number" step="any" value={overheadCost} onChange={(e) => setOverheadCost(Number(e.target.value || 0))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[
          ['Total Cost', res.totalCost.toFixed(2)],
          ['Gross Profit', res.grossProfit.toFixed(2)],
          ['Profit Margin', `${res.marginPct}%`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{v}</div>
            <div className="text-[11px] text-slate-500">{l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SalonBillingReceiptGenerator() {
  const {showToast} = useApp();
  const [receiptNo, setReceiptNo] = useState('RCP-2026-309');
  const [clientName, setClientName] = useState('Maya Kulkarni');
  const [currency, setCurrency] = useState('USD');
  const [discountPct, setDiscountPct] = useState(0);
  const [flatDiscount, setFlatDiscount] = useState(0);
  const [taxPct, setTaxPct] = useState(8);
  const [items, setItems] = useState<Array<{label: string; qty: number; unitPrice: number}>>([
    {label: 'Balayage Colour & Gloss (Service)', qty: 1, unitPrice: 110},
    {label: 'Argan Repair Serum 100ml (Retail)', qty: 1, unitPrice: 34},
  ]);

  const totals = useMemo(() => calcSalonReceiptTotals(items, discountPct, flatDiscount, taxPct), [items, discountPct, flatDiscount, taxPct]);

  const exportHtml = () => {
    const rows = items.map((i) => `<tr><td>${escHtml(i.label)}</td><td>${i.qty}</td><td>${escHtml(currency)} ${i.unitPrice.toFixed(2)}</td><td>${escHtml(currency)} ${(i.qty * i.unitPrice).toFixed(2)}</td></tr>`).join('');
    const html = `<h1>Salon Receipt — ${escHtml(receiptNo)}</h1><p class="muted">Client: ${escHtml(clientName)} · Date: ${escHtml(todayYmd())}</p><table><thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table><p>Subtotal: ${escHtml(currency)} ${totals.subtotal.toFixed(2)} · Discount: -${escHtml(currency)} ${totals.totalDiscount.toFixed(2)} · Tax: +${escHtml(currency)} ${totals.taxAmount.toFixed(2)} · <b>Grand Total: ${escHtml(currency)} ${totals.grandTotal.toFixed(2)}</b></p>`;
    downloadBlob(buildHtmlDocumentBlob(`Receipt ${receiptNo}`, html), `salon-receipt-${receiptNo}.html`);
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `SALON BILLING RECEIPT — ${receiptNo}`,
      `Client: ${clientName} · ${todayYmd()}`,
      [
        {heading: 'Items', lines: items.map((i) => `${i.label} × ${i.qty} = ${currency} ${(i.qty * i.unitPrice).toFixed(2)}`)},
        {heading: 'Totals', lines: [`Subtotal: ${currency} ${totals.subtotal.toFixed(2)}`, `Discount: -${currency} ${totals.totalDiscount.toFixed(2)}`, `Tax (${taxPct}%): +${currency} ${totals.taxAmount.toFixed(2)}`, `Grand Total: ${currency} ${totals.grandTotal.toFixed(2)}`]},
      ]
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `salon-receipt-${receiptNo}.pdf`);
    showToast('PDF receipt generated.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Receipt #</span><input value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Client Name</span><input value={clientName} onChange={(e) => setClientName(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Currency</span><input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Disc % / Flat</span><div className="grid grid-cols-2 gap-1.5"><input type="number" step="any" value={discountPct} onChange={(e) => setDiscountPct(Number(e.target.value || 0))} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" step="any" value={flatDiscount} onChange={(e) => setFlatDiscount(Number(e.target.value || 0))} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Tax %</span><input type="number" step="any" value={taxPct} onChange={(e) => setTaxPct(Number(e.target.value || 0))} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="space-y-2">
          {items.map((it, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
              <input value={it.label} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, label: e.target.value} : x)))} className="col-span-6 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" min={1} value={it.qty} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value || 1)} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" step="any" value={it.unitPrice} onChange={(e) => setItems((p) => p.map((x, i) => (i === idx ? {...x, unitPrice: Number(e.target.value || 0)} : x)))} className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button type="button" onClick={() => setItems((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600 justify-self-end"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="font-mono font-bold text-sm">Grand Total: {currency} {totals.grandTotal.toFixed(2)}</div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setItems((p) => [...p, {label: 'Additional Service / Product', qty: 1, unitPrice: 0}])} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Line</button>
            <button type="button" onClick={exportHtml} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> HTML</button>
            <button type="button" onClick={() => void exportPdf()} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Download className="w-3.5 h-3.5" /> PDF</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SalonCashPaymentRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_cash"
      title="Salon Cash & Payment Register"
      filenamePrefix="salon-cash-register"
      notice="Local cash drawer & payment reference log ONLY. Does NOT process live credit card or UPI payments."
      fields={[
        {key: 'txDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
        {key: 'receiptRef', label: 'Receipt Ref', required: true, placeholder: 'RCP-2026-309'},
        {key: 'method', label: 'Method', type: 'select', options: ['Cash', 'Card Terminal Ref', 'Digital Wallet Ref', 'Gift Voucher', 'Refund Out']},
        {key: 'amount', label: 'Amount', type: 'number', defaultValue: 155.52},
        {key: 'countedCashDrawer', label: 'Cash Drawer Reconciliation Note', placeholder: 'Opening 200 + Cash Sales - Refunds = Balanced'},
      ]}
      summaryMetrics={(items) => [
        {label: 'Entries', value: items.length},
        {label: 'Net Total', value: items.reduce((s, i) => s + (i.method === 'Refund Out' ? -Number(i.amount || 0) : Number(i.amount || 0)), 0).toFixed(2)},
      ]}
    />
  );
}

function SalonDiscountPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_promos"
      title="Salon Discount & Promotion Planner"
      filenamePrefix="salon-promotions"
      fields={[
        {key: 'promoCode', label: 'Promo Code', required: true, placeholder: 'GLOW20'},
        {key: 'title', label: 'Campaign Name', required: true, placeholder: 'Midweek Facial & Spa Special'},
        {key: 'discountRule', label: 'Discount Value', required: true, placeholder: '20% off Facials / $15 flat on >$100'},
        {key: 'eligibleServices', label: 'Eligible Services', placeholder: 'Skincare & Facial, Spa & Massage'},
        {key: 'startDate', label: 'Start Date', type: 'date', defaultValue: todayYmd()},
        {key: 'endDate', label: 'End Date', type: 'date', defaultValue: '2027-01-31'},
      ]}
      validateBeforeSave={(draft) => (String(draft.endDate || '') < String(draft.startDate || '') ? 'End date cannot precede start date.' : null)}
      extraBadges={(it) => {
        const active = String(it.startDate || '') <= todayYmd() && todayYmd() <= String(it.endDate || '');
        return <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>{active ? 'ACTIVE' : 'SCHEDULED / EXPIRED'}</span>;
      }}
    />
  );
}

function SalonFeedbackManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_feedback"
      title="Salon Customer Feedback Manager"
      filenamePrefix="salon-feedback"
      fields={[
        {key: 'clientName', label: 'Client Name / Ref', required: true, placeholder: 'Maya Kulkarni'},
        {key: 'staffService', label: 'Staff & Service', required: true, placeholder: 'Rhea · Balayage Colour'},
        {key: 'rating', label: 'Rating (1–5)', type: 'number', defaultValue: 5},
        {key: 'comments', label: 'Feedback Notes', required: true, type: 'textarea', placeholder: 'Loved the gloss tone and gentle consultation.'},
        {key: 'resolution', label: 'Follow-Up Status', type: 'select', options: ['Logged', 'Compliment Shared', 'Follow-Up Needed', 'Resolved']},
      ]}
      validateBeforeSave={(draft) => {
        const r = Number(draft.rating || 0);
        if (r < 1 || r > 5) return 'Rating must be between 1 and 5.';
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Total Reviews', value: items.length},
        {label: 'Avg Rating', value: items.length ? (items.reduce((s, i) => s + Number(i.rating || 0), 0) / items.length).toFixed(2) : '—'},
      ]}
    />
  );
}

function SalonStaffCommissionCalculator() {
  const [serviceSales, setServiceSales] = useState(4200);
  const [serviceTierThreshold, setServiceTierThreshold] = useState(3500);
  const [serviceBaseRatePct, setServiceBaseRatePct] = useState(30);
  const [serviceTierBonusPct, setServiceTierBonusPct] = useState(5);
  const [retailSales, setRetailSales] = useState(600);
  const [retailRatePct, setRetailRatePct] = useState(12);
  const [tipsAmount, setTipsAmount] = useState(180);

  const res = useMemo(
    () => calcSalonCommission({serviceSales, serviceTierThreshold, serviceBaseRatePct, serviceTierBonusPct, retailSales, retailRatePct, tipsAmount}),
    [serviceSales, serviceTierThreshold, serviceBaseRatePct, serviceTierBonusPct, retailSales, retailRatePct, tipsAmount]
  );

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Service Revenue</span><input type="number" step="any" value={serviceSales} onChange={(e) => setServiceSales(Number(e.target.value || 0))} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Base % / Tier Bonus %</span><div className="grid grid-cols-2 gap-1.5"><input type="number" step="any" value={serviceBaseRatePct} onChange={(e) => setServiceBaseRatePct(Number(e.target.value || 0))} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" step="any" value={serviceTierBonusPct} onChange={(e) => setServiceTierBonusPct(Number(e.target.value || 0))} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Tier Threshold</span><input type="number" step="any" value={serviceTierThreshold} onChange={(e) => setServiceTierThreshold(Number(e.target.value || 0))} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Retail Sales & Rate %</span><div className="grid grid-cols-2 gap-1.5"><input type="number" step="any" value={retailSales} onChange={(e) => setRetailSales(Number(e.target.value || 0))} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" step="any" value={retailRatePct} onChange={(e) => setRetailRatePct(Number(e.target.value || 0))} className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
        <label className="space-y-1"><span className="text-[11px] text-slate-500">Recorded Tips</span><input type="number" step="any" value={tipsAmount} onChange={(e) => setTipsAmount(Number(e.target.value || 0))} className="w-full h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          [`Service Comm (${res.effectiveServiceRatePct}%)`, res.serviceCommission.toFixed(2)],
          ['Retail Comm', res.retailCommission.toFixed(2)],
          ['Total Staff Commission + Tips', res.totalPayout.toFixed(2)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{v}</div>
            <div className="text-[11px] text-slate-500">{l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SalonStaffAttendanceRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_attendance"
      title="Salon Staff Shift & Attendance Register"
      filenamePrefix="salon-staff-attendance"
      fields={[
        {key: 'staffName', label: 'Staff Member', required: true, placeholder: 'Rhea Kapoor'},
        {key: 'date', label: 'Shift Date', type: 'date', defaultValue: todayYmd()},
        {key: 'shiftStart', label: 'Clock In', type: 'time', defaultValue: '09:30'},
        {key: 'shiftEnd', label: 'Clock Out', type: 'time', defaultValue: '18:30'},
        {key: 'hoursWorked', label: 'Net Hours Worked', type: 'number', defaultValue: 8.5},
        {key: 'status', label: 'Attendance Status', type: 'select', options: ['Present', 'Half-Day', 'Paid Leave', 'Unplanned Absence']},
      ]}
    />
  );
}

function SalonEquipmentMaintenanceRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b21_salon_equipment"
      title="Salon Equipment Maintenance Register"
      filenamePrefix="salon-equipment"
      fields={[
        {key: 'assetId', label: 'Equipment ID', required: true, placeholder: 'EQ-AUTO-02'},
        {key: 'equipmentName', label: 'Equipment Name', required: true, placeholder: 'UV Tool Steriliser & Autoclave'},
        {key: 'nextServiceDate', label: 'Next Maintenance Due', type: 'date', defaultValue: todayYmd()},
        {key: 'condition', label: 'Condition / Status', type: 'select', options: ['Operational', 'Due Inspection', 'Under Service', 'Out of Service']},
        {key: 'notes', label: 'Service Notes', placeholder: 'Seal ring replaced; temperature verified'},
      ]}
    />
  );
}

const DEFAULT_HYGIENE = [
  'Sanitise styling stations, chairs, and mirrors between clients',
  'Autoclave / UV-sterilise metal scissors, tweezers & manicure implements',
  'Replace fresh disposable towels, neck strips & treatment bed linens',
  'Flush spa pedicure jets with approved disinfectant solution',
  'Verify floor disinfection & closed waste-bin disposal before closing',
];

function SalonHygieneChecklist() {
  const {showToast} = useApp();
  const [date, setDate] = useState(todayYmd());
  const [inspector, setInspector] = useState('Floor Supervisor');
  const [checks, setChecks] = useState(DEFAULT_HYGIENE.map((task) => ({task, done: false})));

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Daily operational sanitation checklist for local record-keeping; follow all local health authority regulations." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Inspection Date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label className="space-y-1"><span className="text-[11px] text-slate-500">Checked By</span><input value={inspector} onChange={(e) => setInspector(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="space-y-1.5">
          {checks.map((c, idx) => (
            <label key={idx} className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
              <input type="checkbox" checked={c.done} onChange={() => setChecks((p) => p.map((x, i) => (i === idx ? {...x, done: !x.done} : x)))} />
              <span className={c.done ? 'line-through text-slate-400' : ''}>{c.task}</span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap justify-between items-center gap-2">
          <span className="font-mono">{checks.filter((c) => c.done).length}/{checks.length} completed</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setChecks(DEFAULT_HYGIENE.map((task) => ({task, done: false})))} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" /> Reset</button>
            <button
              type="button"
              onClick={async () => {
                const bytes = await generateStructuredPdf(
                  `SALON HYGIENE & CLEANING LOG — ${date}`,
                  `Supervisor: ${inspector}`,
                  [{heading: 'Sanitation Items', lines: checks.map((c) => `[${c.done ? 'DONE' : 'PENDING'}] ${c.task}`)}]
                );
                downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `salon-hygiene-${date}.pdf`);
                showToast('Hygiene checklist PDF exported.', 'success');
              }}
              className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Export PDF Log
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SalonDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: customers} = useLocalKindStore('business', 'b21_salon_customer');
  const {items: appts} = useLocalKindStore('business', 'b21_salon_appts');
  const {items: retail} = useLocalKindStore<{id: string; kind: string; stockQty?: number; reorderLevel?: number}>('business', 'b21_salon_retail_inv');
  const {items: promos} = useLocalKindStore('business', 'b21_salon_promos');
  const suiteTools = useMemo(() => ALL_TOOLS.filter((t) => t.suiteId === 'suite-82' && t.componentKey !== 'b21-2075'), []);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ['Client Profiles', customers.length],
          ['Appointments', appts.length],
          ['Low Stock SKUs', retail.filter((r) => Number(r.stockQty || 0) <= Number(r.reorderLevel || 0)).length],
          ['Active Promos', promos.length],
        ].map(([l, v]) => (
          <div key={String(l)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
            <div className="text-lg font-bold font-mono">{v}</div>
            <div className="text-[11px] text-slate-500">{l}</div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-semibold text-sm">Salon, Spa & Beauty Business Modules (#2051–#2074)</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {suiteTools.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onOpenTool?.(t.id)}
              className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-left"
            >
              <span className="truncate font-medium">#{t.batchNumber} {t.name}</span>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-2" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
