import React, {useEffect, useMemo, useState} from 'react';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import {buildCsv, escHtml, todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcBundleComparison,
  calcDimensionalWeight,
  calcMarketplaceCommission,
  calcOrderProfit,
  calcRefundWorksheet,
  calcSeoSnippetMetrics,
  calcShippingRateFromTiers,
  type ShippingRateTier,
} from './batch19EcommerceEngines';

interface EcomProductRecord {
  id: string;
  kind: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  costPrice: number;
  stockQty: number;
  imageRef: string;
  variantsNote: string;
  availability: string;
  pubStatus: string;
  description: string;
}

interface CartSimLine {
  id: string;
  name: string;
  unitPrice: number;
  qty: number;
}

const DEFAULT_RATE_TIERS: ShippingRateTier[] = [
  {zone: 'Local / Metro', method: 'Standard', maxKg: 5, baseFee: 4.5, perKgRate: 1.2},
  {zone: 'Local / Metro', method: 'Standard', maxKg: 30, baseFee: 8.0, perKgRate: 0.9},
  {zone: 'Local / Metro', method: 'Express', maxKg: 30, baseFee: 11.0, perKgRate: 1.8},
  {zone: 'National', method: 'Standard', maxKg: 10, baseFee: 7.5, perKgRate: 1.6},
  {zone: 'National', method: 'Standard', maxKg: 50, baseFee: 14.0, perKgRate: 1.25},
  {zone: 'National', method: 'Express', maxKg: 50, baseFee: 19.0, perKgRate: 2.6},
  {zone: 'International', method: 'Express', maxKg: 50, baseFee: 32.0, perKgRate: 6.5},
];

export function renderBatch19EcommercePartA({tool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b19-1801') return <ProductListingManager />;
  if (key === 'b19-1802') return <ProductVariantManager />;
  if (key === 'b19-1803') return <ProductSeoPreviewTool />;
  if (key === 'b19-1804') return <OrderManagementWorkspace />;
  if (key === 'b19-1805') return <ShoppingCartSimulation />;
  if (key === 'b19-1806') return <ShippingRateCalculator />;
  if (key === 'b19-1807') return <DimensionalWeightCalculator />;
  if (key === 'b19-1808') return <ShippingLabelGenerator />;
  if (key === 'b19-1809') return <ReturnRequestManager />;
  if (key === 'b19-1810') return <RefundCalculationWorksheet />;
  if (key === 'b19-1811') return <MarketplaceCommissionTool />;
  if (key === 'b19-1812') return <ProfitPerOrderTool />;
  if (key === 'b19-1813') return <ProductBundleBuilder />;
  return null;
}

function ProductListingManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_ecom_product"
      title="Online Store Product Listing Manager"
      filenamePrefix="ecom-products"
      notice="Local online catalogue workspace (does not auto-sync with external marketplaces without store integration)."
      noticeTone="blue"
      fields={[
        {key: 'sku', label: 'SKU Code', required: true, placeholder: 'SKU-1001'},
        {key: 'name', label: 'Product Title', required: true, placeholder: 'Stainless Insulated Flask 750ml'},
        {key: 'category', label: 'Category', placeholder: 'Drinkware'},
        {key: 'price', label: 'Selling Price', type: 'number', defaultValue: 29.99},
        {key: 'costPrice', label: 'Unit Cost', type: 'number', defaultValue: 11.5},
        {key: 'stockQty', label: 'Available Stock', type: 'number', defaultValue: 40},
        {key: 'availability', label: 'Availability', type: 'select', options: ['In Stock', 'Low Stock', 'Preorder', 'Out of Stock']},
        {key: 'pubStatus', label: 'Publication Status', type: 'select', options: ['Published', 'Draft', 'Archived']},
        {key: 'imageRef', label: 'Image File / URL Ref', placeholder: 'flask-750-main.jpg', hideInTable: true},
        {key: 'variantsNote', label: 'Variants Summary', placeholder: 'Matte Black, Cobalt, Silver'},
        {key: 'description', label: 'Product Description', type: 'textarea', hideInTable: true},
      ]}
      validateBeforeSave={(draft, existing) => {
        const sku = String(draft.sku || '').trim().toUpperCase();
        if (existing.some((r) => String(r.sku || '').trim().toUpperCase() === sku)) {
          return `SKU "${sku}" already exists in the product catalogue.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Total Listings', value: items.length},
        {label: 'Published', value: items.filter((i) => i.pubStatus === 'Published').length},
        {label: 'Total Stock Units', value: items.reduce((s, i) => s + Number(i.stockQty || 0), 0)},
      ]}
    />
  );
}

function ProductVariantManager() {
  const {items: products} = useLocalKindStore<EcomProductRecord>('business', 'b19_ecom_product');
  return (
    <div className="space-y-4">
      <GenericCrudRegister
        store="business"
        kind="b19_ecom_variant"
        title="E-commerce Product Variant Manager"
        filenamePrefix="ecom-variants"
        notice={`Linked local products available: ${products.length}. Duplicate Size/Colour/Material/Model/Packaging combinations per product are automatically blocked.`}
        noticeTone="blue"
        fields={[
          {key: 'productRef', label: 'Parent Product SKU / Name', required: true, placeholder: 'SKU-1001'},
          {key: 'variantId', label: 'Unique Variant SKU', required: true, placeholder: 'SKU-1001-BLK-M'},
          {key: 'size', label: 'Size', placeholder: 'Medium / 750ml'},
          {key: 'color', label: 'Colour', placeholder: 'Matte Black'},
          {key: 'material', label: 'Material', placeholder: '304 Steel'},
          {key: 'model', label: 'Model / Edition', placeholder: 'Standard'},
          {key: 'packaging', label: 'Packaging Option', placeholder: 'Gift Box', hideInTable: true},
          {key: 'price', label: 'Variant Price', type: 'number', defaultValue: 29.99},
          {key: 'stockQty', label: 'Variant Stock', type: 'number', defaultValue: 15},
        ]}
        validateBeforeSave={(draft, existing) => {
          const vid = String(draft.variantId || '').trim().toUpperCase();
          if (existing.some((x) => String(x.variantId || '').trim().toUpperCase() === vid)) {
            return `Variant SKU "${vid}" already exists.`;
          }
          const sig = [draft.productRef, draft.size, draft.color, draft.material, draft.model, draft.packaging]
            .map((v) => String(v || '').trim().toLowerCase())
            .join('|');
          if (
            existing.some(
              (x) =>
                [x.productRef, x.size, x.color, x.material, x.model, x.packaging]
                  .map((v) => String(v || '').trim().toLowerCase())
                  .join('|') === sig
            )
          ) {
            return 'A variant with the exact same product, size, colour, material, model, and packaging already exists.';
          }
          return null;
        }}
      />
    </div>
  );
}

function ProductSeoPreviewTool() {
  const [domain, setDomain] = useState('shop.example.com/products');
  const [title, setTitle] = useState('Insulated Stainless Steel Water Bottle 750ml — Leakproof Flask');
  const [slug, setSlug] = useState('insulated-steel-bottle-750ml');
  const [description, setDescription] = useState(
    'Keep drinks cold for 24h or hot for 12h with our BPA-free double-wall insulated bottle. Ideal for travel, office, and outdoor trails.'
  );
  const [keywords, setKeywords] = useState('insulated, water bottle, 750ml, stainless');
  const [ogImageUrl, setOgImageUrl] = useState('https://shop.example.com/images/bottle-750.jpg');

  const metrics = useMemo(
    () => calcSeoSnippetMetrics({title, description, slug, keywordsCsv: keywords}),
    [title, description, slug, keywords]
  );

  const exportSnippet = () => {
    const htmlTags = `<title>${escHtml(title)}</title>\n<meta name="description" content="${escHtml(description)}" />\n<meta property="og:title" content="${escHtml(title)}" />\n<meta property="og:description" content="${escHtml(description)}" />\n<meta property="og:url" content="https://${escHtml(domain)}/${escHtml(metrics.normalizedSlug)}" />\n<meta property="og:image" content="${escHtml(ogImageUrl)}" />`;
    downloadText(htmlTags, 'product-seo-tags.html', 'text/html');
  };

  return (
    <div className="space-y-4">
      <SuiteNotice
        text="SEO formatting preview and character-length check only. This tool inspects snippet presentation locally and does NOT guarantee or predict search engine rankings."
        tone="amber"
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <div>
            <label className="font-semibold">Store Base Path</label>
            <input value={domain} onChange={(e) => setDomain(e.target.value)} className="mt-1 w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <div className="flex justify-between font-semibold">
              <label>SEO Page Title</label>
              <span className={metrics.titleStatus === 'Optimal' ? 'text-emerald-600' : 'text-amber-600'}>
                {metrics.titleLength} chars ({metrics.titleStatus}, target 30–60)
              </span>
            </div>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="font-semibold">URL Slug Input</label>
            <input value={slug} onChange={(e) => setSlug(e.target.value)} className="mt-1 w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="text-[11px] text-slate-500 mt-0.5">Normalized slug: <span className="font-mono">{metrics.normalizedSlug}</span></div>
          </div>
          <div>
            <div className="flex justify-between font-semibold">
              <label>Meta Description</label>
              <span className={metrics.descriptionStatus === 'Optimal' ? 'text-emerald-600' : 'text-amber-600'}>
                {metrics.descriptionLength} chars ({metrics.descriptionStatus}, target 70–160)
              </span>
            </div>
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="font-semibold">Target Keywords (CSV)</label>
              <input value={keywords} onChange={(e) => setKeywords(e.target.value)} className="mt-1 w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="font-semibold">Social OG Image URL Ref</label>
              <input value={ogImageUrl} onChange={(e) => setOgImageUrl(e.target.value)} className="mt-1 w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
          </div>
          <button type="button" onClick={exportSnippet} className="px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            Export Meta & OG HTML Snippet
          </button>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Search Snippet Preview</div>
            <div className="text-xs text-emerald-700 dark:text-emerald-400 truncate">
              https://{domain}/{metrics.normalizedSlug}
            </div>
            <div className="text-base font-semibold text-blue-700 dark:text-blue-400 leading-snug">
              {title.slice(0, 62)}{title.length > 62 ? '…' : ''}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {description.slice(0, 162)}{description.length > 162 ? '…' : ''}
            </p>
            <div className="pt-2 text-[11px] text-slate-500 flex gap-4">
              <span>Keywords in title: <strong>{metrics.keywordMatchesInTitle}</strong></span>
              <span>Keywords in description: <strong>{metrics.keywordMatchesInDesc}</strong></span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Social Share Card Preview (OpenGraph)</div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">{domain}</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">{title || 'Untitled Product'}</div>
              <div className="text-xs text-slate-500 line-clamp-2">{description}</div>
              <div className="text-[10px] text-slate-400 font-mono truncate">og:image → {ogImageUrl || '(none)'}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function OrderManagementWorkspace() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_ecom_order"
      title="E-commerce Order Management Workspace"
      filenamePrefix="ecom-orders"
      notice="Track online orders across fulfillment stages locally. Totals are computed directly from your order entries."
      noticeTone="blue"
      fields={[
        {key: 'orderRef', label: 'Order #', required: true, placeholder: 'ORD-2026-001'},
        {key: 'orderDate', label: 'Order Date', type: 'date', defaultValue: todayYmd()},
        {key: 'customerRef', label: 'Customer Ref', required: true, placeholder: 'CUST-102'},
        {key: 'channel', label: 'Sales Channel', type: 'select', options: ['Webstore', 'Marketplace A', 'Marketplace B', 'Social Store']},
        {key: 'productName', label: 'Primary Product / Summary', required: true, placeholder: 'Insulated Flask × 2'},
        {key: 'grossAmount', label: 'Order Total', type: 'number', defaultValue: 59.98},
        {key: 'refundAmount', label: 'Refunded Amount', type: 'number', defaultValue: 0},
        {key: 'status', label: 'Order Status', type: 'select', options: ['Pending', 'Confirmed', 'Processing', 'Dispatched', 'Delivered', 'Cancelled', 'Returned']},
        {key: 'trackingRef', label: 'Tracking Ref', placeholder: 'TRK-88412'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const ref = String(draft.orderRef || '').trim().toUpperCase();
        if (existing.some((r) => String(r.orderRef || '').trim().toUpperCase() === ref)) {
          return `Order reference "${ref}" already exists.`;
        }
        return null;
      }}
      summaryMetrics={(items) => [
        {label: 'Total Orders', value: items.length},
        {label: 'Open / Processing', value: items.filter((i) => ['Pending', 'Confirmed', 'Processing', 'Dispatched'].includes(String(i.status))).length},
        {label: 'Gross Value', value: items.reduce((s, i) => s + Number(i.grossAmount || 0), 0).toFixed(2)},
      ]}
    />
  );
}

function ShoppingCartSimulation() {
  const {items: catalog} = useLocalKindStore<EcomProductRecord>('business', 'b19_ecom_product');
  const [cart, setCart] = useState<CartSimLine[]>([
    {id: 'sim-1', name: 'Sample Wireless Mouse', unitPrice: 34.5, qty: 2},
    {id: 'sim-2', name: 'Braided USB-C Cable', unitPrice: 12.0, qty: 1},
  ]);
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('19.99');
  const [discountPercent, setDiscountPercent] = useState('10');
  const [shippingFee, setShippingFee] = useState('6.50');
  const [taxPercent, setTaxPercent] = useState('8');

  const subtotal = cart.reduce((s, c) => s + c.unitPrice * c.qty, 0);
  const discAmt = subtotal * (Math.max(0, Math.min(100, Number(discountPercent || 0))) / 100);
  const afterDisc = Math.max(0, subtotal - discAmt);
  const taxAmt = afterDisc * (Math.max(0, Number(taxPercent || 0)) / 100);
  const shipAmt = Math.max(0, Number(shippingFee || 0));
  const grandTotal = afterDisc + taxAmt + shipAmt;

  return (
    <div className="space-y-4">
      <SuiteNotice
        text="Cart simulation only for testing pricing, discounts, shipping, and order totals locally. Does NOT connect to payment gateways or process real payments."
        tone="amber"
      />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="font-bold text-sm">Cart Line Items</div>
          {catalog.length > 0 && (
            <div className="flex flex-wrap gap-1.5 items-center pb-2 border-b border-slate-200 dark:border-slate-800">
              <span className="text-slate-500">Quick-add from Product Catalogue:</span>
              {catalog.slice(0, 6).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    setCart((prev) => {
                      const found = prev.find((x) => x.name === p.name);
                      if (found) return prev.map((x) => (x.name === p.name ? {...x, qty: x.qty + 1} : x));
                      return [...prev, {id: p.id, name: p.name, unitPrice: Number(p.price || 0), qty: 1}];
                    })
                  }
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  + {p.name} ({Number(p.price || 0).toFixed(2)})
                </button>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input value={newItemName} onChange={(e) => setNewItemName(e.target.value)} placeholder="Custom item name" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.01" value={newItemPrice} onChange={(e) => setNewItemPrice(e.target.value)} placeholder="Unit price" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={() => {
                if (!newItemName.trim()) return;
                setCart((p) => [...p, {id: `line-${Date.now()}`, name: newItemName.trim(), unitPrice: Math.max(0, Number(newItemPrice || 0)), qty: 1}]);
                setNewItemName('');
              }}
              className="h-9 rounded bg-blue-600 text-white font-semibold"
            >
              Add Item
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {cart.map((item) => (
              <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{item.name}</div>
                  <div className="text-slate-500">Unit: {item.unitPrice.toFixed(2)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setCart((p) => p.map((x) => (x.id === item.id ? {...x, qty: Math.max(1, x.qty - 1)} : x)))} className="w-7 h-7 rounded border border-slate-300 dark:border-slate-700">-</button>
                  <span className="w-6 text-center font-mono">{item.qty}</span>
                  <button type="button" onClick={() => setCart((p) => p.map((x) => (x.id === item.id ? {...x, qty: x.qty + 1} : x)))} className="w-7 h-7 rounded border border-slate-300 dark:border-slate-700">+</button>
                  <span className="w-20 text-right font-mono font-semibold">{(item.unitPrice * item.qty).toFixed(2)}</span>
                  <button type="button" onClick={() => setCart((p) => p.filter((x) => x.id !== item.id))} className="px-2 py-1 text-red-600 hover:underline">Remove</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="font-bold text-sm">Simulated Checkout Summary</div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-slate-500">Promo %</label>
              <input type="number" value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">Shipping</label>
              <input type="number" value={shippingFee} onChange={(e) => setShippingFee(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">Est. Tax %</label>
              <input type="number" value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
          </div>
          <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800 font-mono">
            <div className="flex justify-between"><span>Subtotal</span><span>{subtotal.toFixed(2)}</span></div>
            <div className="flex justify-between text-emerald-600"><span>Discount ({discountPercent || 0}%)</span><span>-{discAmt.toFixed(2)}</span></div>
            <div className="flex justify-between"><span>Estimated Tax</span><span>{taxAmt.toFixed(2)}</span></div>
            <div className="flex justify-between"><span>Shipping</span><span>{shipAmt.toFixed(2)}</span></div>
            <div className="flex justify-between text-base font-bold pt-2 border-t border-slate-200 dark:border-slate-800">
              <span>Simulated Total</span><span>{grandTotal.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ShippingRateCalculator() {
  const [tiers, setTiers] = useState<ShippingRateTier[]>(DEFAULT_RATE_TIERS);
  const [zone, setZone] = useState('National');
  const [method, setMethod] = useState('Standard');
  const [actualKg, setActualKg] = useState('2.4');
  const [lCm, setLCm] = useState('40');
  const [wCm, setWCm] = useState('30');
  const [hCm, setHCm] = useState('20');
  const [divisor, setDivisor] = useState('5000');
  const [handling, setHandling] = useState('1.50');

  const dim = calcDimensionalWeight({
    lengthCm: Number(lCm || 0),
    widthCm: Number(wCm || 0),
    heightCm: Number(hCm || 0),
    actualWeightKg: Number(actualKg || 0),
    divisor: Number(divisor || 5000),
  });
  const rate = calcShippingRateFromTiers({
    chargeableWeightKg: dim.chargeableWeightKg,
    zone,
    method,
    tiers,
    handlingFee: Number(handling || 0),
  });

  const zones = Array.from(new Set(tiers.map((t) => t.zone)));
  const methods = Array.from(new Set(tiers.map((t) => t.method)));

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Calculates shipping estimates exclusively from your user-supplied zone/method rate table tiers below." tone="blue" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="font-semibold">Destination Zone</label>
              <select value={zone} onChange={(e) => setZone(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {zones.map((z) => <option key={z}>{z}</option>)}
              </select>
            </div>
            <div>
              <label className="font-semibold">Shipping Method</label>
              <select value={method} onChange={(e) => setMethod(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {methods.map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div><label className="font-semibold">Actual Weight (kg)</label><input type="number" step="0.1" value={actualKg} onChange={(e) => setActualKg(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Handling Surcharge</label><input type="number" step="0.1" value={handling} onChange={(e) => setHandling(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Length (cm)</label><input type="number" value={lCm} onChange={(e) => setLCm(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Width (cm)</label><input type="number" value={wCm} onChange={(e) => setWCm(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Height (cm)</label><input type="number" value={hCm} onChange={(e) => setHCm(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Dim Divisor</label><input type="number" value={divisor} onChange={(e) => setDivisor(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          </div>

          <div className="rounded-lg bg-slate-50 dark:bg-slate-950 p-3 space-y-1 font-mono">
            <div>Chargeable Weight: <strong>{dim.chargeableWeightKg} kg</strong> ({dim.billedBasis})</div>
            <div>Matched Tier: <strong>{rate.matchedTier ? `Up to ${rate.matchedTier.maxKg} kg (Base ${rate.matchedTier.baseFee} + ${rate.matchedTier.perKgRate}/kg)` : 'No matching tier for weight/zone/method'}</strong></div>
            <div className="text-base font-bold text-blue-600 dark:text-blue-400">Estimated Shipping: {rate.shippingCost.toFixed(2)}</div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 overflow-x-auto">
          <div className="font-bold text-sm">Editable Rate Table Tiers</div>
          <table className="w-full text-left border-collapse">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="py-1">Zone</th><th>Method</th><th>Max kg</th><th>Base</th><th>/kg</th></tr></thead>
            <tbody>
              {tiers.map((t, idx) => (
                <tr key={`${t.zone}-${t.method}-${idx}`} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="py-1 pr-1">{t.zone}</td>
                  <td className="pr-1">{t.method}</td>
                  <td className="pr-1"><input type="number" value={t.maxKg} onChange={(e) => setTiers((p) => p.map((x, i) => (i === idx ? {...x, maxKg: Number(e.target.value || 0)} : x)))} className="w-16 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></td>
                  <td className="pr-1"><input type="number" step="0.5" value={t.baseFee} onChange={(e) => setTiers((p) => p.map((x, i) => (i === idx ? {...x, baseFee: Number(e.target.value || 0)} : x)))} className="w-16 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></td>
                  <td><input type="number" step="0.1" value={t.perKgRate} onChange={(e) => setTiers((p) => p.map((x, i) => (i === idx ? {...x, perKgRate: Number(e.target.value || 0)} : x)))} className="w-16 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function DimensionalWeightCalculator() {
  const [unit, setUnit] = useState<'cm' | 'in'>('cm');
  const [l, setL] = useState('45');
  const [w, setW] = useState('35');
  const [h, setH] = useState('25');
  const [actualKg, setActualKg] = useState('3.2');
  const [divisor, setDivisor] = useState('5000');

  const toCm = (v: number) => (unit === 'in' ? v * 2.54 : v);
  const res = calcDimensionalWeight({
    lengthCm: toCm(Number(l || 0)),
    widthCm: toCm(Number(w || 0)),
    heightCm: toCm(Number(h || 0)),
    actualWeightKg: Number(actualKg || 0),
    divisor: Number(divisor || 5000),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div>
          <label className="font-semibold">Dimension Unit</label>
          <select value={unit} onChange={(e) => setUnit(e.target.value as 'cm' | 'in')} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="cm">Centimetres (cm)</option>
            <option value="in">Inches (converted to cm)</option>
          </select>
        </div>
        <div><label className="font-semibold">Length ({unit})</label><input type="number" value={l} onChange={(e) => setL(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Width ({unit})</label><input type="number" value={w} onChange={(e) => setW(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Height ({unit})</label><input type="number" value={h} onChange={(e) => setH(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Actual Weight (kg)</label><input type="number" step="0.1" value={actualKg} onChange={(e) => setActualKg(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Carrier Divisor (cm³/kg)</label><input type="number" value={divisor} onChange={(e) => setDivisor(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Volume (cm³)</div><div className="text-xl font-bold font-mono">{res.volumeCm3}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Actual Weight</div><div className="text-xl font-bold font-mono">{res.actualWeightKg} kg</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Dimensional Weight</div><div className="text-xl font-bold font-mono">{res.dimensionalWeightKg} kg</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-blue-700 dark:text-blue-300">Chargeable ({res.billedBasis})</div><div className="text-xl font-bold font-mono">{res.chargeableWeightKg} kg</div></div>
      </div>
    </div>
  );
}

function ShippingLabelGenerator() {
  const {showToast} = useApp();
  const [senderName, setSenderName] = useState('Northline Webstore Fulfilment');
  const [senderAddress, setSenderAddress] = useState('Unit 4, Harbour Logistics Park, Bristol BS1 4AB');
  const [recipientName, setRecipientName] = useState('Jordan Patel');
  const [recipientAddress, setRecipientAddress] = useState('22 Oakwood Avenue, Manchester M20 2AB');
  const [orderRef, setOrderRef] = useState('ORD-2026-8410');
  const [weightKg, setWeightKg] = useState('1.8 kg');
  const [dimensions, setDimensions] = useState('32 × 24 × 14 cm');
  const [barcodeValue, setBarcodeValue] = useState('ORD-2026-8410-PKG1');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [barcodeSvg, setBarcodeSvg] = useState('');

  useEffect(() => {
    const val = barcodeValue.trim() || 'ORD-SAMPLE';
    QRCode.toDataURL(val, {margin: 1, width: 140})
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));

    try {
      if (typeof document !== 'undefined') {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        JsBarcode(svg, val, {format: 'CODE128', displayValue: true, height: 48, margin: 4});
        setBarcodeSvg(svg.outerHTML);
      }
    } catch {
      setBarcodeSvg('');
    }
  }, [barcodeValue]);

  const exportHtml = () => {
    const html = `<div style="border:2px solid #0f172a;padding:18px;max-width:520px;font-family:sans-serif">
      <div style="display:flex;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:10px">
        <div><strong>FROM:</strong><br/>${escHtml(senderName)}<br/>${escHtml(senderAddress)}</div>
        <div>${qrDataUrl ? `<img src="${qrDataUrl}" width="84" height="84" alt="QR"/>` : ''}</div>
      </div>
      <div style="padding:14px 0;border-bottom:1px solid #cbd5e1">
        <div style="font-size:11px;color:#475569">SHIP TO:</div>
        <div style="font-size:18px;font-weight:700">${escHtml(recipientName)}</div>
        <div>${escHtml(recipientAddress)}</div>
      </div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;font-size:12px">
        <span>Order Ref: <strong>${escHtml(orderRef)}</strong></span>
        <span>Weight: <strong>${escHtml(weightKg)}</strong></span>
        <span>Dims: <strong>${escHtml(dimensions)}</strong></span>
      </div>
      <div style="text-align:center;padding-top:8px">${barcodeSvg}</div>
    </div>`;
    downloadBlob(buildHtmlDocumentBlob(`Shipping Label ${orderRef}`, html), `shipping-label-${orderRef}.html`);
    showToast('Shipping label HTML exported.', 'success');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `SHIPPING LABEL - ${orderRef}`,
      'Generated locally from user-supplied order & barcode data (not a carrier postage label)',
      [
        {
          heading: 'Dispatch Details',
          lines: [
            `Sender: ${senderName} - ${senderAddress}`,
            `Recipient: ${recipientName} - ${recipientAddress}`,
            `Order Ref: ${orderRef}`,
            `Package Weight / Dims: ${weightKg} | ${dimensions}`,
            `Barcode / QR Payload: ${barcodeValue}`,
          ],
        },
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `shipping-label-${orderRef}.pdf`);
    showToast('Shipping label PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Generates printable dispatch label layouts from your entered details and barcode/QR values. Does NOT purchase or validate official carrier postage." tone="blue" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div><label className="font-semibold">Sender Name</label><input value={senderName} onChange={(e) => setSenderName(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Order Ref</label><input value={orderRef} onChange={(e) => setOrderRef(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          </div>
          <div><label className="font-semibold">Sender Address</label><input value={senderAddress} onChange={(e) => setSenderAddress(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="font-semibold">Recipient Name</label><input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="font-semibold">Recipient Address</label><input value={recipientAddress} onChange={(e) => setRecipientAddress(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div className="grid grid-cols-3 gap-2">
            <div><label className="font-semibold">Weight</label><input value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Dimensions</label><input value={dimensions} onChange={(e) => setDimensions(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Barcode / QR Text</label><input value={barcodeValue} onChange={(e) => setBarcodeValue(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          </div>
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={exportHtml} className="px-3 py-2 rounded bg-blue-600 text-white font-semibold">Export Printable HTML</button>
            <button type="button" onClick={exportPdf} className="px-3 py-2 rounded bg-slate-800 text-white font-semibold">Export PDF</button>
          </div>
        </div>

        <div className="rounded-xl border-2 border-slate-900 dark:border-slate-300 bg-white text-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3 gap-3">
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">FROM</div>
              <div className="font-bold">{senderName}</div>
              <div className="text-[11px]">{senderAddress}</div>
            </div>
            {qrDataUrl && <img src={qrDataUrl} alt="Shipping QR" className="w-20 h-20 border border-slate-200" />}
          </div>
          <div className="border-b border-slate-300 pb-3">
            <div className="text-[10px] uppercase font-bold text-slate-500">SHIP TO</div>
            <div className="text-base font-extrabold">{recipientName}</div>
            <div className="text-xs">{recipientAddress}</div>
          </div>
          <div className="flex justify-between text-[11px] font-mono">
            <span>ORDER: <strong>{orderRef}</strong></span>
            <span>WT: <strong>{weightKg}</strong></span>
            <span>DIMS: <strong>{dimensions}</strong></span>
          </div>
          <div className="pt-1 flex justify-center">
            {qrDataUrl && (
              <div className="text-center font-mono text-[11px]">
                <div className="px-3 py-1.5 border border-slate-300 rounded bg-slate-50">
                  CODE128: {barcodeValue}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ReturnRequestManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_ecom_rma"
      title="Online Seller Return Request Manager"
      filenamePrefix="ecom-returns"
      fields={[
        {key: 'rmaRef', label: 'RMA #', required: true, placeholder: 'RMA-2026-014'},
        {key: 'orderRef', label: 'Order #', required: true, placeholder: 'ORD-2026-001'},
        {key: 'requestDate', label: 'Request Date', type: 'date', defaultValue: todayYmd()},
        {key: 'reason', label: 'Return Reason', type: 'select', options: ['Damaged in Transit', 'Wrong Item Sent', 'Size / Fit Issue', 'Defective', 'Changed Mind']},
        {key: 'requestedAction', label: 'Requested Action', type: 'select', options: ['Full Refund', 'Replacement', 'Store Credit']},
        {key: 'receivedItems', label: 'Received Item Details', placeholder: '1 × Insulated Flask'},
        {key: 'inspectionOutcome', label: 'Inspection Result', type: 'select', options: ['Pending Receipt', 'Resellable', 'Damaged / Scrap', 'Missing Parts']},
        {key: 'status', label: 'RMA Status', type: 'select', options: ['Requested', 'Approved', 'Received', 'Inspected', 'Refunded', 'Rejected']},
      ]}
      summaryMetrics={(items) => [
        {label: 'Total RMAs', value: items.length},
        {label: 'Open / Pending', value: items.filter((i) => !['Refunded', 'Rejected'].includes(String(i.status))).length},
        {label: 'Refunded', value: items.filter((i) => i.status === 'Refunded').length},
      ]}
    />
  );
}

function RefundCalculationWorksheet() {
  const {showToast} = useApp();
  const [orderRef, setOrderRef] = useState('ORD-2026-001');
  const [unitPrice, setUnitPrice] = useState('45');
  const [orderedQty, setOrderedQty] = useState('3');
  const [returnedQty, setReturnedQty] = useState('2');
  const [orderDiscountTotal, setOrderDiscountTotal] = useState('15');
  const [taxRatePercent, setTaxRatePercent] = useState('10');
  const [refundableShipping, setRefundableShipping] = useState('0');
  const [restockingFeePercent, setRestockingFeePercent] = useState('5');

  const res = calcRefundWorksheet({
    unitPrice: Number(unitPrice || 0),
    orderedQty: Number(orderedQty || 1),
    returnedQty: Number(returnedQty || 0),
    orderDiscountTotal: Number(orderDiscountTotal || 0),
    taxRatePercent: Number(taxRatePercent || 0),
    refundableShipping: Number(refundableShipping || 0),
    restockingFeePercent: Number(restockingFeePercent || 0),
  });

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `Refund Calculation Worksheet - ${orderRef}`,
      'Pro-rated order discount, tax adjustment, shipping, and restocking breakdown',
      [
        {
          heading: 'Refund Breakdown',
          lines: [
            `Gross Returned Items Value: ${res.grossReturnedAmount.toFixed(2)}`,
            `Pro-Rated Discount Deduction: -${res.proRatedDiscount.toFixed(2)}`,
            `Pro-Rated Tax Refund: ${res.proRatedTax.toFixed(2)}`,
            `Shipping Refunded: ${res.shippingRefunded.toFixed(2)}`,
            `Restocking Fee Deduction: -${res.restockingFee.toFixed(2)}`,
            `Net Refund Amount: ${res.netRefund.toFixed(2)}`,
          ],
        },
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `refund-worksheet-${orderRef}.pdf`);
    showToast('Refund worksheet PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div><label className="font-semibold">Order Ref</label><input value={orderRef} onChange={(e) => setOrderRef(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Unit Price</label><input type="number" step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Ordered Qty</label><input type="number" value={orderedQty} onChange={(e) => setOrderedQty(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Returned Qty</label><input type="number" value={returnedQty} onChange={(e) => setReturnedQty(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Total Order Discount</label><input type="number" step="0.01" value={orderDiscountTotal} onChange={(e) => setOrderDiscountTotal(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Tax Rate %</label><input type="number" step="0.1" value={taxRatePercent} onChange={(e) => setTaxRatePercent(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Shipping Refunded</label><input type="number" step="0.01" value={refundableShipping} onChange={(e) => setRefundableShipping(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Restocking Fee %</label><input type="number" step="0.1" value={restockingFeePercent} onChange={(e) => setRestockingFeePercent(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
        <div className="flex justify-between"><span>Gross Returned Value</span><span>{res.grossReturnedAmount.toFixed(2)}</span></div>
        <div className="flex justify-between text-amber-600"><span>Pro-Rated Discount Deduction</span><span>-{res.proRatedDiscount.toFixed(2)}</span></div>
        <div className="flex justify-between"><span>Pro-Rated Tax</span><span>+{res.proRatedTax.toFixed(2)}</span></div>
        <div className="flex justify-between"><span>Refundable Shipping</span><span>+{res.shippingRefunded.toFixed(2)}</span></div>
        <div className="flex justify-between text-red-600"><span>Restocking Fee ({restockingFeePercent}%)</span><span>-{res.restockingFee.toFixed(2)}</span></div>
        <div className="flex justify-between text-base font-bold pt-2 border-t border-slate-200 dark:border-slate-800">
          <span>Net Refund Payable</span><span>{res.netRefund.toFixed(2)}</span>
        </div>
        <button type="button" onClick={exportPdf} className="mt-2 px-3 py-2 rounded bg-blue-600 text-white font-sans font-semibold">
          Export Refund Breakdown PDF
        </button>
      </div>
    </div>
  );
}

function MarketplaceCommissionTool() {
  const [grossSale, setGrossSale] = useState('120');
  const [marketplaceFeePercent, setMarketplaceFeePercent] = useState('15');
  const [paymentFeePercent, setPaymentFeePercent] = useState('2.9');
  const [fixedFee, setFixedFee] = useState('0.30');

  const res = calcMarketplaceCommission({
    grossSale: Number(grossSale || 0),
    marketplaceFeePercent: Number(marketplaceFeePercent || 0),
    paymentFeePercent: Number(paymentFeePercent || 0),
    fixedFee: Number(fixedFee || 0),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div><label className="font-semibold">Gross Sale Amount</label><input type="number" step="0.01" value={grossSale} onChange={(e) => setGrossSale(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Marketplace Fee %</label><input type="number" step="0.1" value={marketplaceFeePercent} onChange={(e) => setMarketplaceFeePercent(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Payment Processing %</label><input type="number" step="0.1" value={paymentFeePercent} onChange={(e) => setPaymentFeePercent(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Fixed Per-Order Fee</label><input type="number" step="0.05" value={fixedFee} onChange={(e) => setFixedFee(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Marketplace Fee</div><div className="text-xl font-bold font-mono">{res.marketplaceFee.toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Payment + Fixed Fee</div><div className="text-xl font-bold font-mono">{(res.paymentFee + res.fixedFee).toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Effective Take Rate</div><div className="text-xl font-bold font-mono">{res.effectiveFeePercent.toFixed(2)}%</div></div>
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3"><div className="text-emerald-700 dark:text-emerald-300">Net Proceeds</div><div className="text-xl font-bold font-mono">{res.netProceeds.toFixed(2)}</div></div>
      </div>
    </div>
  );
}

function ProfitPerOrderTool() {
  const [grossRevenue, setGrossRevenue] = useState('85');
  const [discountAmount, setDiscountAmount] = useState('8.50');
  const [cogs, setCogs] = useState('26');
  const [packagingCost, setPackagingCost] = useState('2.20');
  const [shippingCost, setShippingCost] = useState('6.80');
  const [platformFees, setPlatformFees] = useState('11.50');
  const [adCost, setAdCost] = useState('9.00');

  const res = calcOrderProfit({
    grossRevenue: Number(grossRevenue || 0),
    discountAmount: Number(discountAmount || 0),
    cogs: Number(cogs || 0),
    packagingCost: Number(packagingCost || 0),
    shippingCost: Number(shippingCost || 0),
    platformFees: Number(platformFees || 0),
    adCost: Number(adCost || 0),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div><label className="font-semibold">Gross Order Revenue</label><input type="number" step="0.01" value={grossRevenue} onChange={(e) => setGrossRevenue(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Discounts Given</label><input type="number" step="0.01" value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Product Cost (COGS)</label><input type="number" step="0.01" value={cogs} onChange={(e) => setCogs(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Packaging Cost</label><input type="number" step="0.01" value={packagingCost} onChange={(e) => setPackagingCost(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Seller Shipping Cost</label><input type="number" step="0.01" value={shippingCost} onChange={(e) => setShippingCost(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Platform / Payment Fees</label><input type="number" step="0.01" value={platformFees} onChange={(e) => setPlatformFees(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Attributed Ad Cost</label><input type="number" step="0.01" value={adCost} onChange={(e) => setAdCost(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Net Revenue</div><div className="text-xl font-bold font-mono">{res.netRevenue.toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total Order Costs</div><div className="text-xl font-bold font-mono">{res.totalCosts.toFixed(2)}</div></div>
        <div className={`rounded-xl border p-3 ${res.netProfit >= 0 ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30' : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30'}`}>
          <div className="text-slate-600 dark:text-slate-300">Net Profit Per Order</div>
          <div className="text-xl font-bold font-mono">{res.netProfit.toFixed(2)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Profit Margin</div><div className="text-xl font-bold font-mono">{res.profitMarginPercent.toFixed(2)}%</div></div>
      </div>
    </div>
  );
}

function ProductBundleBuilder() {
  const {showToast} = useApp();
  const {items: savedBundles, saveItem, removeItem} = useLocalKindStore<{
    id: string;
    kind: string;
    bundleName: string;
    bundlePrice: number;
    individualTotal: number;
    savingsPercent: number;
    itemsSummary: string;
  }>('business', 'b19_ecom_bundle');
  const [bundleName, setBundleName] = useState('Travel Hydration & Mug Kit');
  const [bundlePrice, setBundlePrice] = useState('44.00');
  const [rows, setRows] = useState([
    {name: 'Insulated Flask 750ml', unitPrice: 29.99, qty: 1, unitCost: 11.5},
    {name: 'Commuter Travel Mug', unitPrice: 22.0, qty: 1, unitCost: 8.5},
  ]);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('15');
  const [itemCost, setItemCost] = useState('6');

  const res = calcBundleComparison({items: rows, bundlePrice: Number(bundlePrice || 0)});

  const saveBundle = async () => {
    await saveItem({
      bundleName: bundleName.trim() || 'Untitled Bundle',
      bundlePrice: res.bundlePrice,
      individualTotal: res.individualTotal,
      savingsPercent: res.savingsPercent,
      itemsSummary: rows.map((r) => `${r.qty}× ${r.name}`).join('; '),
    });
    showToast('Bundle saved locally.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div><label className="font-semibold">Bundle Name</label><input value={bundleName} onChange={(e) => setBundleName(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
            <div><label className="font-semibold">Bundle Selling Price</label><input type="number" step="0.01" value={bundlePrice} onChange={(e) => setBundlePrice(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Component name" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.01" value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} placeholder="Price" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={() => {
                if (!itemName.trim()) return;
                setRows((p) => [...p, {name: itemName.trim(), unitPrice: Number(itemPrice || 0), qty: 1, unitCost: Number(itemCost || 0)}]);
                setItemName('');
              }}
              className="h-8 rounded bg-slate-800 text-white font-semibold"
            >
              Add Item
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {rows.map((r, i) => (
              <div key={`${r.name}-${i}`} className="py-1.5 flex items-center justify-between gap-2">
                <span>{r.qty}× {r.name} (Price {r.unitPrice.toFixed(2)}, Cost {r.unitCost.toFixed(2)})</span>
                <button type="button" onClick={() => setRows((p) => p.filter((_, idx) => idx !== i))} className="text-red-600">Remove</button>
              </div>
            ))}
          </div>
          <div className="rounded bg-slate-50 dark:bg-slate-950 p-3 font-mono space-y-1">
            <div>Sum of Individual Prices: <strong>{res.individualTotal.toFixed(2)}</strong></div>
            <div>Customer Savings: <strong className="text-emerald-600">{res.customerSavings.toFixed(2)} ({res.savingsPercent.toFixed(1)}%)</strong></div>
            <div>Est. Bundle Gross Margin: <strong>{res.estimatedMarginPercent.toFixed(1)}%</strong></div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={saveBundle} className="px-3 py-2 rounded bg-blue-600 text-white font-semibold">Save Bundle</button>
            <button type="button" onClick={() => downloadText(buildCsv(['Bundle', 'Price', 'Indiv Total', 'Savings %', 'Items'], savedBundles.map((b) => [b.bundleName, b.bundlePrice, b.individualTotal, b.savingsPercent, b.itemsSummary])), 'ecom-bundles.csv', 'text/csv')} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export CSV</button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-sm">Saved Product Bundles ({savedBundles.length})</div>
          {savedBundles.map((b) => (
            <div key={b.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 flex justify-between items-center">
              <div>
                <div className="font-semibold">{b.bundleName} — {Number(b.bundlePrice).toFixed(2)} <span className="text-emerald-600">(-{Number(b.savingsPercent).toFixed(1)}%)</span></div>
                <div className="text-[11px] text-slate-500">{b.itemsSummary}</div>
              </div>
              <button type="button" onClick={() => void removeItem(b.id)} className="text-red-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
