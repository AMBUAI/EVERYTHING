import React, {useEffect, useMemo, useRef, useState} from 'react';
import JsBarcode from 'jsbarcode';
import {Download, Plus, Printer, ShoppingCart, Trash2} from 'lucide-react';
import Decimal from 'decimal.js';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {buildCsv, buildIcsEvent, escHtml, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15Notice, recordB15Audit} from '../../utils/batch15Shared';
import {generateStructuredPdf} from './batch09BizEngines';
import {
  calcBundlePricing,
  calcRetailRefund,
  calcRetailSkuMargin,
  detectCampaignOverlaps,
  evaluateRetailCartWithPromos,
  generateVariantMatrix,
  type PromoRuleKind,
  type RetailCartLine,
  type RetailPromoRule,
} from './batch15RetailEngines';

// ============================================================================
// Shared Retail Record Types (IndexedDB store: 'business')
// ============================================================================
export interface RetailVariantRec {
  id: string;
  kind: 'b15_ret_var';
  baseProduct: string;
  variantSku: string;
  label: string;
  category: string;
  costPrice: number;
  retailPrice: number;
  stockQty: number;
}

export interface RetailSaleRec {
  id: string;
  kind: 'b15_ret_sale';
  receiptNo: string;
  dateTime: string;
  cashier: string;
  paymentMethod: 'Cash' | 'Card' | 'Split';
  lines: RetailCartLine[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  cashTendered: number;
  changeDue: number;
}

export interface RetailReturnRec {
  id: string;
  kind: 'b15_ret_return';
  receiptNo: string;
  date: string;
  itemName: string;
  qty: number;
  reason: string;
  disposition: 'Restockable' | 'Damaged / Defective';
  refundAmount: number;
}

export interface RetailCampaignRec {
  id: string;
  kind: 'b15_ret_camp';
  name: string;
  category: string;
  startDate: string;
  endDate: string;
  discountLabel: string;
  budgetCap: number;
}

export interface RetailPromoStored extends Omit<RetailPromoRule, 'kind'> {
  kind: 'b15_ret_promo';
  ruleKind: PromoRuleKind;
}

export const RETAIL_DISCLAIMER =
  'Offline retail operations workspace only. Never processes live card payments, fiscal printer telemetry, external POS hardware, or cloud inventory sync.';

// ============================================================================
// #1451 Retail Product Variant Manager
// ============================================================================
const VariantManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [variants, setVariants] = useState<RetailVariantRec[]>([]);
  const [baseProduct, setBaseProduct] = useState('Classic Cotton Tee');
  const [baseSku, setBaseSku] = useState('TEE');
  const [category, setCategory] = useState('Apparel');
  const [baseCost, setBaseCost] = useState('8.50');
  const [basePrice, setBasePrice] = useState('24.00');
  const [sizesStr, setSizesStr] = useState('S, M, L, XL');
  const [colorsStr, setColorsStr] = useState('Black, Navy, White');
  const [initStock, setInitStock] = useState('10');

  const reload = async () => {
    const all = await dbGetAll<RetailVariantRec>('business');
    setVariants(all.filter((x) => x.kind === 'b15_ret_var'));
  };
  useEffect(() => { void reload(); }, []);

  const preview = useMemo(() => generateVariantMatrix(baseSku, Number(baseCost) || 0, Number(basePrice) || 0, [
    {name: 'Size', values: sizesStr.split(',')},
    {name: 'Colour', values: colorsStr.split(',')},
  ], Number(initStock) || 0), [baseSku, baseCost, basePrice, sizesStr, colorsStr, initStock]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice tone="slate" text="Creates multi-attribute Size × Colour variant SKUs usable inside POS Sales (#1454) and Stocktake (#1473). For flat SKU master items, see #812 Product Catalogue Manager." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label>Product Name<input value={baseProduct} onChange={(e) => setBaseProduct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Base SKU<input value={baseSku} onChange={(e) => setBaseSku(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Category<input value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Cost<input type="number" step="0.01" value={baseCost} onChange={(e) => setBaseCost(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Retail Price<input type="number" step="0.01" value={basePrice} onChange={(e) => setBasePrice(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
            <label>Sizes (comma-separated)<input value={sizesStr} onChange={(e) => setSizesStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Colours (comma-separated)<input value={colorsStr} onChange={(e) => setColorsStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <button type="button" onClick={async () => {
              for (const g of preview) {
                await dbPut('business', {id: makeB14Id('var'), kind: 'b15_ret_var', baseProduct, variantSku: g.variantSku, label: g.label, category, costPrice: g.costPrice, retailPrice: g.retailPrice, stockQty: g.stockQty});
              }
              await recordB15Audit({store: 'business', domain: 'retail', toolId: tool.id, action: 'create', summary: `Generated ${preview.length} variants for ${baseProduct}`});
              await reload();
            }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Save {preview.length} Matrix Variants</button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {variants.map((v) => (
            <div key={v.id} className="p-3 flex justify-between items-center font-mono">
              <span><strong>{v.variantSku}</strong> · {v.baseProduct} ({v.label}) · Cost {v.costPrice.toFixed(2)} · Price <strong>{v.retailPrice.toFixed(2)}</strong> · Stock: {v.stockQty}</span>
              <button type="button" onClick={async () => { await dbDelete('business', v.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1452 Retail Price Tag Generator & #1453 Shelf Label Sheet Generator
// ============================================================================
const PriceTagAndShelfSheetTool: React.FC<ToolComponentProps & {mode: 'tag' | 'shelf'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const [title, setTitle] = useState('Artisan Arabica Coffee Beans');
  const [subtitle, setSubtitle] = useState(mode === 'tag' ? 'Size M · Roasted Dark' : '250g Bag · $6.40 / 100g');
  const [sku, setSku] = useState('890123456789');
  const [price, setPrice] = useState('$16.00');
  const [compareAt, setCompareAt] = useState('$19.50');
  const [copies, setCopies] = useState('6');
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (svgRef.current && sku.trim()) {
      try { JsBarcode(svgRef.current, sku.trim(), {format: 'CODE128', height: 34, width: 1.5, displayValue: true, fontSize: 10}); } catch { /* ignore */ }
    }
  }, [sku]);

  const count = Math.min(24, Math.max(1, Number(copies) || 1));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end print:hidden">
          <label className="col-span-2">Product Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>{mode === 'tag' ? 'Variant Note' : 'Pack & Unit Price'}<input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Retail Price<input value={price} onChange={(e) => setPrice(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Compare-At<input value={compareAt} onChange={(e) => setCompareAt(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Barcode / Copies<div className="flex gap-1 mt-1"><input value={sku} onChange={(e) => setSku(e.target.value)} className="w-2/3 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" min={1} max={24} value={copies} onChange={(e) => setCopies(e.target.value)} className="w-1/3 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
        </div>

        <div className="flex gap-2 print:hidden">
          <button type="button" onClick={() => window.print()} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Printer className="w-3.5 h-3.5" /> Print {mode === 'tag' ? 'Tags' : 'Shelf Sheet'}</button>
          <button type="button" onClick={async () => { const bytes = await generateStructuredPdf(mode === 'tag' ? 'Retail Price Tags' : 'Shelf Label Sheet', `${title} · ${price}`, [{heading: 'Print Labels', lines: Array.from({length: count}, (_, i) => `#${i + 1}: ${title} | ${subtitle} | Price: ${price} (Was ${compareAt}) | SKU: ${sku}`)}]); downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `${mode}-labels.pdf`); }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export PDF</button>
        </div>

        <div className={`grid gap-3 ${mode === 'tag' ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
          {Array.from({length: count}, (_, idx) => (
            <div key={idx} className="rounded-lg border-2 border-slate-800 dark:border-slate-400 bg-white text-slate-900 p-3 flex flex-col justify-between">
              <div>
                <div className="font-bold text-sm truncate">{title}</div>
                <div className="text-[11px] text-slate-600">{subtitle}</div>
              </div>
              <div className="flex items-baseline justify-between my-2">
                <span className="text-2xl font-black font-mono">{price}</span>
                {compareAt && <span className="text-xs line-through text-slate-400 font-mono">{compareAt}</span>}
              </div>
              {idx === 0 ? <svg ref={svgRef} className="max-w-full h-10" /> : <div className="font-mono text-[10px] text-slate-500">SKU: {sku}</div>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1454 Point-of-Sale Sales Register & #1455 Retail Cart Builder
// ============================================================================
const PosAndCartTool: React.FC<ToolComponentProps & {mode: 'pos' | 'cart'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const {showToast} = useApp();
  const [variants, setVariants] = useState<RetailVariantRec[]>([]);
  const [rules, setRules] = useState<RetailPromoStored[]>([]);
  const [sales, setSales] = useState<RetailSaleRec[]>([]);
  const [lines, setLines] = useState<RetailCartLine[]>([
    {id: makeB14Id('ln'), sku: 'TEE-M-BLK', name: 'Classic Cotton Tee (M · Black)', category: 'Apparel', qty: 2, unitPrice: 24.0, lineDiscountPct: 0},
  ]);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('15.00');
  const [itemCat, setItemCat] = useState('General');
  const [taxRate, setTaxRate] = useState('8');
  const [payMethod, setPayMethod] = useState<'Cash' | 'Card' | 'Split'>('Cash');
  const [cashTendered, setCashTendered] = useState('60');
  const [cashier, setCashier] = useState('Register 1');

  const reload = async () => {
    const all = await dbGetAll<RetailVariantRec | RetailPromoStored | RetailSaleRec>('business');
    setVariants(all.filter((x): x is RetailVariantRec => x.kind === 'b15_ret_var'));
    setRules(all.filter((x): x is RetailPromoStored => x.kind === 'b15_ret_promo'));
    setSales(all.filter((x): x is RetailSaleRec => x.kind === 'b15_ret_sale').sort((a, b) => b.dateTime.localeCompare(a.dateTime)));
  };
  useEffect(() => { void reload(); }, []);

  const evalRes = useMemo(() => evaluateRetailCartWithPromos(lines, rules.map((r) => ({...r, kind: r.ruleKind})), Number(taxRate) || 0), [lines, rules, taxRate]);
  const changeDue = Math.max(0, new Decimal(Number(cashTendered) || 0).sub(evalRes.grandTotal).toDecimalPlaces(2).toNumber());

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text={RETAIL_DISCLAIMER} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {variants.length > 0 && (
            <div className="flex flex-wrap gap-1.5 items-center">
              <span className="font-semibold">Quick Variant Add (#1451):</span>
              {variants.slice(0, 6).map((v) => (
                <button key={v.id} type="button" onClick={() => setLines((p) => [...p, {id: makeB14Id('ln'), sku: v.variantSku, name: `${v.baseProduct} (${v.label})`, category: v.category, qty: 1, unitPrice: v.retailPrice}])} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-mono">
                  + {v.variantSku} ({v.retailPrice.toFixed(2)})
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Item description" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={itemCat} onChange={(e) => setItemCat(e.target.value)} placeholder="Category" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.01" value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} placeholder="Price" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={() => { if (!itemName.trim()) return; setLines((p) => [...p, {id: makeB14Id('ln'), sku: `CUSTOM-${p.length + 1}`, name: itemName.trim(), category: itemCat || 'General', qty: 1, unitPrice: Math.max(0, Number(itemPrice) || 0)}]); setItemName(''); }} className="h-9 px-3 rounded-lg bg-slate-800 text-white font-semibold inline-flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5" /> Add Item</button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {lines.map((l) => (
              <div key={l.id} className="py-2 flex flex-wrap justify-between items-center gap-2 font-mono">
                <span className="flex-1 min-w-40"><strong>{l.name}</strong> ({l.category})</span>
                <div className="flex items-center gap-2">
                  <input type="number" min={1} value={l.qty} onChange={(e) => setLines((p) => p.map((x) => (x.id === l.id ? {...x, qty: Math.max(1, Number(e.target.value) || 1)} : x)))} className="w-16 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <span>× {l.unitPrice.toFixed(2)} = <strong>{(l.qty * l.unitPrice).toFixed(2)}</strong></span>
                  <button type="button" onClick={() => setLines((p) => p.filter((x) => x.id !== l.id))} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 items-end">
            <label>Tax %<input type="number" step="0.5" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Payment<select value={payMethod} onChange={(e) => setPayMethod(e.target.value as 'Cash' | 'Card' | 'Split')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Cash">Cash</option><option value="Card">Card</option><option value="Split">Split</option></select></label>
            <label>Cash Tendered<input type="number" step="0.01" value={cashTendered} onChange={(e) => setCashTendered(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Cashier / Terminal<input value={cashier} onChange={(e) => setCashier(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap justify-between items-center gap-2">
            <div>
              Gross: {evalRes.grossSubtotal.toFixed(2)} · Promos: -{evalRes.promoDiscounts.toFixed(2)} · Tax: {evalRes.taxAmount.toFixed(2)} ·{' '}
              <strong className="text-base">Grand Total: {evalRes.grandTotal.toFixed(2)}</strong>
              {payMethod === 'Cash' && ` · Change Due: ${changeDue.toFixed(2)}`}
            </div>
            <button type="button" onClick={async () => {
              if (!lines.length) return;
              const rec: RetailSaleRec = {id: makeB14Id('sale'), kind: 'b15_ret_sale', receiptNo: `POS-${Date.now().toString().slice(-6)}`, dateTime: new Date().toISOString(), cashier, paymentMethod: payMethod, lines, subtotal: evalRes.grossSubtotal, discountTotal: evalRes.lineDiscounts + evalRes.promoDiscounts, taxTotal: evalRes.taxAmount, grandTotal: evalRes.grandTotal, cashTendered: Number(cashTendered) || 0, changeDue};
              await dbPut('business', rec);
              await recordB15Audit({store: 'business', domain: 'retail', toolId: tool.id, action: 'create', summary: `${mode === 'pos' ? 'POS Sale' : 'Saved Cart'} ${rec.receiptNo} (${rec.grandTotal.toFixed(2)})`});
              showToast(`Recorded sale ${rec.receiptNo}.`, 'success');
              await reload();
            }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><ShoppingCart className="w-3.5 h-3.5" /> Complete &amp; Record Sale</button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {sales.slice(0, 12).map((s) => (
            <div key={s.id} className="p-3 flex justify-between font-mono">
              <span><strong>{s.receiptNo}</strong> · {s.dateTime.slice(0, 16).replace('T', ' ')} · {s.paymentMethod} · {s.lines.length} item(s)</span>
              <div className="flex gap-3"><strong>{s.grandTotal.toFixed(2)}</strong><button type="button" onClick={async () => { await dbDelete('business', s.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button></div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1456 Retail Receipt Generator (58mm/80mm thermal preview + PDF)
// ============================================================================
const RetailReceiptTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [storeName, setStoreName] = useState('Harbour Street Goods');
  const [widthMm, setWidthMm] = useState<'58' | '80'>('80');
  const [receiptNo, setReceiptNo] = useState('POS-409122');
  const [cashier, setCashier] = useState('TILL-02 · Alex');
  const [itemsText, setItemsText] = useState('Canvas Tote Bag,2,18.00\nCeramic Travel Mug,1,22.50');
  const [taxPct, setTaxPct] = useState('8');
  const [footerMsg, setFooterMsg] = useState('Returns accepted within 14 days with original receipt.');

  const parsedItems = itemsText.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const [name, q, p] = l.split(',').map((s) => s.trim());
    const qty = Number(q) || 1;
    const price = Number(p) || 0;
    return {name: name || 'Item', qty, price, total: new Decimal(qty).mul(price).toDecimalPlaces(2).toNumber()};
  });
  const subtotal = parsedItems.reduce((s, i) => s.plus(i.total), new Decimal(0));
  const tax = subtotal.mul(Number(taxPct) || 0).div(100);
  const total = subtotal.plus(tax);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 print:hidden">
          <input value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Store Name" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="grid grid-cols-3 gap-2">
            <input value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={cashier} onChange={(e) => setCashier(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <select value={widthMm} onChange={(e) => setWidthMm(e.target.value as '58' | '80')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="80">80mm Thermal</option><option value="58">58mm Thermal</option></select>
          </div>
          <label className="block">Items (`Name,Qty,UnitPrice`)<textarea rows={4} value={itemsText} onChange={(e) => setItemsText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="grid grid-cols-2 gap-2">
            <label>Tax %<input type="number" value={taxPct} onChange={(e) => setTaxPct(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Return Policy Footer<input value={footerMsg} onChange={(e) => setFooterMsg(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => window.print()} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Print Thermal Slip</button>
            <button type="button" onClick={async () => { const bytes = await generateStructuredPdf(storeName, `Receipt ${receiptNo} · ${cashier}`, [{heading: 'Items', lines: [...parsedItems.map((i) => `${i.name} x${i.qty} @ ${i.price.toFixed(2)} = ${i.total.toFixed(2)}`), `Subtotal: ${subtotal.toFixed(2)}`, `Tax (${taxPct}%): ${tax.toFixed(2)}`, `TOTAL: ${total.toFixed(2)}`, footerMsg]}]); downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `receipt-${receiptNo}.pdf`); }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export PDF</button>
          </div>
        </div>

        <div className="flex justify-center">
          <div className={`${widthMm === '58' ? 'w-60' : 'w-80'} bg-white text-slate-900 border border-slate-300 p-4 font-mono text-[11px] space-y-2 shadow-sm`}>
            <div className="text-center border-b border-dashed border-slate-400 pb-2">
              <div className="font-bold text-sm">{storeName}</div>
              <div>{receiptNo} · {todayYmd()}</div>
              <div>{cashier}</div>
            </div>
            <div className="space-y-1 border-b border-dashed border-slate-400 pb-2">
              {parsedItems.map((i, idx) => (
                <div key={idx} className="flex justify-between"><span>{i.name} x{i.qty}</span><span>{i.total.toFixed(2)}</span></div>
              ))}
            </div>
            <div className="space-y-0.5">
              <div className="flex justify-between"><span>Subtotal</span><span>{subtotal.toFixed(2)}</span></div>
              <div className="flex justify-between"><span>Tax ({taxPct}%)</span><span>{tax.toFixed(2)}</span></div>
              <div className="flex justify-between font-bold text-sm pt-1"><span>TOTAL</span><span>{total.toFixed(2)}</span></div>
            </div>
            <div className="text-center text-[10px] text-slate-600 pt-2 border-t border-dashed border-slate-400">{footerMsg}</div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1457 Return Register & #1458 Exchange Manager & #1459 Refund Calculator
// ============================================================================
const ReturnsExchangesRefundsTool: React.FC<ToolComponentProps & {tab: 'return' | 'exchange' | 'refund'}> = ({tool, onBack, onSelectSuite, tab}) => {
  const [returns, setReturns] = useState<RetailReturnRec[]>([]);
  const [receiptNo, setReceiptNo] = useState('POS-409122');
  const [itemName, setItemName] = useState('Cotton Tee M');
  const [qty, setQty] = useState('1');
  const [reason, setReason] = useState('Size Exchange');
  const [disposition, setDisposition] = useState<RetailReturnRec['disposition']>('Restockable');
  const [refundAmount, setRefundAmount] = useState('24.00');
  const [replacementValue, setReplacementValue] = useState('32.00');
  const [orderDiscPct, setOrderDiscPct] = useState('10');
  const [taxPct, setTaxPct] = useState('8');
  const [restockPct, setRestockPct] = useState('0');

  const reload = async () => {
    const all = await dbGetAll<RetailReturnRec>('business');
    setReturns(all.filter((x) => x.kind === 'b15_ret_return').sort((a, b) => b.date.localeCompare(a.date)));
  };
  useEffect(() => { void reload(); }, []);

  const refundCalc = useMemo(() => calcRetailRefund({
    returnedSubtotal: Number(refundAmount) || 0,
    orderDiscountPct: Number(orderDiscPct) || 0,
    taxRatePct: Number(taxPct) || 0,
    restockingFeePct: Number(restockPct) || 0,
  }), [refundAmount, orderDiscPct, taxPct, restockPct]);

  const exchangeNetDiff = new Decimal(Number(replacementValue) || 0).sub(Number(refundAmount) || 0).toDecimalPlaces(2).toNumber();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <B15Notice text="Local return/exchange ledger & refund calculator — never triggers automated payment gateway refunds." />
        {tab === 'refund' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label>Returned Item Price<input type="number" step="0.01" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Original Order Discount %<input type="number" value={orderDiscPct} onChange={(e) => setOrderDiscPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Tax Rate %<input type="number" value={taxPct} onChange={(e) => setTaxPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Restocking Fee %<input type="number" value={restockPct} onChange={(e) => setRestockPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 font-mono">
              Net Item Credit: {refundCalc.netItemCredit.toFixed(2)} + Tax: {refundCalc.taxRefunded.toFixed(2)} − Restocking Fee: {refundCalc.restockingFeeDeducted.toFixed(2)} = <strong>Refund Payable: {refundCalc.netRefundPayable.toFixed(2)}</strong>
            </div>
          </div>
        )}

        {tab === 'exchange' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <label>Returned Item Credit<input type="number" step="0.01" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Replacement Item Price<input type="number" step="0.01" value={replacementValue} onChange={(e) => setReplacementValue(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 font-mono">
              {exchangeNetDiff > 0 ? `Customer Pays Difference: ${exchangeNetDiff.toFixed(2)}` : exchangeNetDiff < 0 ? `Refund Customer Difference: ${Math.abs(exchangeNetDiff).toFixed(2)}` : 'Even Exchange (0.00 balance due)'}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Receipt #<input value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Item<input value={itemName} onChange={(e) => setItemName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Reason<input value={reason} onChange={(e) => setReason(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Disposition<select value={disposition} onChange={(e) => setDisposition(e.target.value as RetailReturnRec['disposition'])} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="Restockable">Restockable</option><option value="Damaged / Defective">Damaged / Defective</option></select></label>
          <label>Value<input type="number" step="0.01" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <button type="button" onClick={async () => {
            const rec: RetailReturnRec = {id: makeB14Id('ret'), kind: 'b15_ret_return', receiptNo, date: todayYmd(), itemName, qty: Math.max(1, Number(qty) || 1), reason, disposition, refundAmount: Math.max(0, Number(refundAmount) || 0)};
            await dbPut('business', rec);
            await recordB15Audit({store: 'business', domain: 'retail', toolId: tool.id, action: 'create', summary: `Logged return ${rec.itemName} (${rec.refundAmount})`});
            await reload();
          }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Log Return</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {returns.map((r) => (
            <div key={r.id} className="p-3 flex justify-between font-mono">
              <span>{r.date} · {r.receiptNo} · {r.itemName} ({r.disposition}) · {r.refundAmount.toFixed(2)}</span>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1460 Discount Campaign Planner
// ============================================================================
const CampaignPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [campaigns, setCampaigns] = useState<RetailCampaignRec[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('All');
  const [startDate, setStartDate] = useState(todayYmd());
  const [endDate, setEndDate] = useState(todayYmd());
  const [discountLabel, setDiscountLabel] = useState('20% Off Storewide');

  const reload = async () => {
    const all = await dbGetAll<RetailCampaignRec>('business');
    setCampaigns(all.filter((x) => x.kind === 'b15_ret_camp').sort((a, b) => a.startDate.localeCompare(b.startDate)));
  };
  useEffect(() => { void reload(); }, []);

  const overlaps = useMemo(() => detectCampaignOverlaps(campaigns), [campaigns]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {overlaps.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-200 space-y-1">
            <strong>Campaign Overlap Warnings ({overlaps.length}):</strong>
            {overlaps.map((o, idx) => <div key={idx}>{o.a} ↔ {o.b}: {o.reason}</div>)}
          </div>
        )}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <label>Campaign *<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Winter Clearance" className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Category Scope<input value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Start<input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>End<input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Offer<input value={discountLabel} onChange={(e) => setDiscountLabel(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <button type="button" onClick={async () => { if (!name.trim()) return; await dbPut('business', {id: makeB14Id('cmp'), kind: 'b15_ret_camp', name: name.trim(), category, startDate, endDate, discountLabel, budgetCap: 0}); setName(''); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Add</button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {campaigns.map((c) => (
            <div key={c.id} className="p-3 flex justify-between items-center">
              <div><strong>{c.name}</strong> ({c.category}) · {c.startDate} → {c.endDate} · {c.discountLabel}</div>
              <div className="flex gap-2">
                <button type="button" onClick={() => downloadText(buildIcsEvent({title: c.name, dateYmd: c.startDate, description: c.discountLabel}), `${c.id}.ics`, 'text/calendar')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">.ICS</button>
                <button type="button" onClick={async () => { await dbDelete('business', c.id); await reload(); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1461 Retail Promotion Rule Builder
// ============================================================================
const PromoRuleBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rules, setRules] = useState<RetailPromoStored[]>([]);
  const [name, setName] = useState('Buy 2 Get 1 Free Apparel');
  const [kind, setKind] = useState<PromoRuleKind>('BXGY');
  const [targetCategory, setTargetCategory] = useState('Apparel');
  const [percentOff, setPercentOff] = useState('15');
  const [fixedAmt, setFixedAmt] = useState('10');
  const [buyQty, setBuyQty] = useState('2');
  const [getQty, setGetQty] = useState('1');
  const [testQty, setTestQty] = useState('3');
  const [testPrice, setTestPrice] = useState('24');

  const reload = async () => {
    const all = await dbGetAll<RetailPromoStored>('business');
    setRules(all.filter((x) => x.kind === 'b15_ret_promo'));
  };
  useEffect(() => { void reload(); }, []);

  const sim = useMemo(() => evaluateRetailCartWithPromos(
    [{id: 'test', sku: 'TST-1', name: 'Sample Item', category: targetCategory || 'All', qty: Number(testQty) || 1, unitPrice: Number(testPrice) || 0}],
    rules.map((r) => ({...r, kind: r.ruleKind}))
  ), [rules, targetCategory, testQty, testPrice]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
            <label className="col-span-2">Rule Name<input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Rule Type<select value={kind} onChange={(e) => setKind(e.target.value as PromoRuleKind)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="BXGY">Buy X Get Y</option><option value="PERCENT_OFF">Percentage Off</option><option value="FIXED_OFF">Fixed Off</option><option value="TIERED_QTY">Tiered Qty %</option><option value="MIN_SPEND_OFF">Min Spend Off</option></select></label>
            <label>Category (or All)<input value={targetCategory} onChange={(e) => setTargetCategory(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            {kind === 'BXGY' ? (
              <label>Buy / Get<div className="flex gap-1 mt-1"><input type="number" value={buyQty} onChange={(e) => setBuyQty(e.target.value)} className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" value={getQty} onChange={(e) => setGetQty(e.target.value)} className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
            ) : kind === 'PERCENT_OFF' || kind === 'TIERED_QTY' ? (
              <label>% Off<input type="number" value={percentOff} onChange={(e) => setPercentOff(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            ) : (
              <label>Fixed Off ($)<input type="number" value={fixedAmt} onChange={(e) => setFixedAmt(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            )}
            <button type="button" onClick={async () => { if (!name.trim()) return; await dbPut('business', {id: makeB14Id('prm'), kind: 'b15_ret_promo', ruleKind: kind, name: name.trim(), targetCategory, percentOff: Number(percentOff), fixedAmount: Number(fixedAmt), buyQty: Number(buyQty), getQty: Number(getQty), minQty: Number(buyQty), minSpend: 50, active: true}); await reload(); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Save Rule</button>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 flex flex-wrap gap-3 items-center font-mono">
            <span>Live Test Cart:</span>
            <label>Qty: <input type="number" min={1} value={testQty} onChange={(e) => setTestQty(e.target.value)} className="w-14 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" /></label>
            <label>Price: <input type="number" value={testPrice} onChange={(e) => setTestPrice(e.target.value)} className="w-16 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" /></label>
            <span>Gross {sim.grossSubtotal.toFixed(2)} − Promo <strong>{sim.promoDiscounts.toFixed(2)}</strong> = <strong>{sim.grandTotal.toFixed(2)}</strong></span>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {rules.map((r) => (
            <div key={r.id} className="p-3 flex justify-between items-center">
              <span><strong>{r.name}</strong> · Scope: {r.targetCategory || 'All'}</span>
              <div className="flex gap-2">
                <button type="button" onClick={async () => { await dbPut('business', {...r, active: !r.active}); await reload(); }} className={`px-2 py-1 rounded ${r.active ? 'bg-emerald-600 text-white' : 'border border-slate-300'}`}>{r.active ? 'Active' : 'Paused'}</button>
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
// #1462 Bundle Pricing Calculator & #1463 Retail Gross Margin Analyser
// ============================================================================
const BundleAndMarginTool: React.FC<ToolComponentProps & {mode: 'bundle' | 'margin'}> = ({tool, onBack, onSelectSuite, mode}) => {
  const [bundleItemsText, setBundleItemsText] = useState('Espresso Grinder,120,62,1\nGlass Carafe,35,14,1\nPaper Filters Pack,12,4.5,2');
  const [bundlePrice, setBundlePrice] = useState('149');
  const [skuCost, setSkuCost] = useState('18.50');
  const [skuRetail, setSkuRetail] = useState('45.00');
  const [taxRate, setTaxRate] = useState('10');
  const [includesTax, setIncludesTax] = useState(true);
  const [markdownPct, setMarkdownPct] = useState('15');

  const bundleItems = bundleItemsText.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const [name, p, c, q] = l.split(',').map((s) => s.trim());
    return {name: name || 'Item', standalonePrice: Number(p) || 0, costPrice: Number(c) || 0, qty: Number(q) || 1};
  });
  const bundleRes = calcBundlePricing(bundleItems, Number(bundlePrice) || 0);
  const marginRes = calcRetailSkuMargin({costExTax: Number(skuCost) || 0, retailPrice: Number(skuRetail) || 0, taxRatePct: Number(taxRate) || 0, priceIncludesTax: includesTax, markdownPct: Number(markdownPct) || 0});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {mode === 'bundle' ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <label className="block">Bundle Components (`Name,StandalonePrice,CostPrice,Qty`)<textarea rows={4} value={bundleItemsText} onChange={(e) => setBundleItemsText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="block max-w-xs">Bundle Offer Price<input type="number" step="0.01" value={bundlePrice} onChange={(e) => setBundlePrice(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Standalone Sum: <strong>{bundleRes.standaloneTotal.toFixed(2)}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Customer Saves: <strong className="text-blue-600">{bundleRes.customerSavings.toFixed(2)} ({bundleRes.discountPct}%)</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Combined Cost: <strong>{bundleRes.totalCost.toFixed(2)}</strong></div>
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200">Bundle Margin: <strong>{bundleRes.grossMarginPct}% ({bundleRes.bundleProfit.toFixed(2)})</strong></div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <B15Notice tone="slate" text="Clearly separates Gross Margin (Profit ÷ Ex-Tax Selling Price) from Markup (Profit ÷ Cost). Also see #297 Profit & Loss Calculator." />
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
              <label>Unit Cost (Ex-Tax)<input type="number" step="0.01" value={skuCost} onChange={(e) => setSkuCost(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Shelf Retail Price<input type="number" step="0.01" value={skuRetail} onChange={(e) => setSkuRetail(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Tax Rate %<input type="number" step="0.5" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Markdown Sim %<input type="number" step="1" value={markdownPct} onChange={(e) => setMarkdownPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="flex items-center gap-1.5 h-9"><input type="checkbox" checked={includesTax} onChange={(e) => setIncludesTax(e.target.checked)} /> Price Includes Tax</label>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Net Ex-Tax Selling: <strong>{marginRes.netSellingExTax.toFixed(2)}</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Gross Profit: <strong>{marginRes.grossProfit.toFixed(2)}</strong></div>
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200">Gross Margin %: <strong>{marginRes.grossMarginPct}%</strong></div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Markup %: <strong>{marginRes.markupPct}%</strong></div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch15RetailPartA(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b15-1451': return <VariantManagerTool {...props} />;
    case 'b15-1452': return <PriceTagAndShelfSheetTool {...props} mode="tag" />;
    case 'b15-1453': return <PriceTagAndShelfSheetTool {...props} mode="shelf" />;
    case 'b15-1454': return <PosAndCartTool {...props} mode="pos" />;
    case 'b15-1455': return <PosAndCartTool {...props} mode="cart" />;
    case 'b15-1456': return <RetailReceiptTool {...props} />;
    case 'b15-1457': return <ReturnsExchangesRefundsTool {...props} tab="return" />;
    case 'b15-1458': return <ReturnsExchangesRefundsTool {...props} tab="exchange" />;
    case 'b15-1459': return <ReturnsExchangesRefundsTool {...props} tab="refund" />;
    case 'b15-1460': return <CampaignPlannerTool {...props} />;
    case 'b15-1461': return <PromoRuleBuilderTool {...props} />;
    case 'b15-1462': return <BundleAndMarginTool {...props} mode="bundle" />;
    case 'b15-1463': return <BundleAndMarginTool {...props} mode="margin" />;
    default: return null;
  }
}
