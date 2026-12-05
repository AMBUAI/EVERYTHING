import React, {useMemo, useState} from 'react';
import {buildCsv, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {useApp} from '../../storage/settingsContext';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyzeStorePerformance,
  calcAffiliatePayout,
  calcDiscountCampaignStatus,
  calcInventoryReorderPlan,
  calcSalesTaxWorksheet,
} from './batch19EcommerceEngines';

interface EcomOrderRec {
  id: string;
  kind: string;
  orderRef: string;
  channel: string;
  productName: string;
  grossAmount: number;
  refundAmount?: number;
  status: string;
}

interface EcomReviewRec {
  id: string;
  kind: string;
  productRef: string;
  rating: number;
  moderationStatus: string;
}

interface EcomChannelRec {
  id: string;
  kind: string;
  channelName: string;
  grossRevenue: number;
  platformFees: number;
  orderCount: number;
}

export function renderBatch19EcommercePartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b19-1814') return <DiscountCampaignPlanner />;
  if (key === 'b19-1815') return <AbandonedCartManager />;
  if (key === 'b19-1816') return <CustomerOrderHistory />;
  if (key === 'b19-1817') return <ProductReviewManager />;
  if (key === 'b19-1818') return <SalesChannelComparison />;
  if (key === 'b19-1819') return <AffiliateCommissionCalculator />;
  if (key === 'b19-1820') return <InventoryReorderPlanner />;
  if (key === 'b19-1821') return <CouponCodeManager />;
  if (key === 'b19-1822') return <ProductFeedFormatter />;
  if (key === 'b19-1823') return <SalesTaxWorksheet />;
  if (key === 'b19-1824') return <StorePerformanceAnalyser />;
  if (key === 'b19-1825') return <EcommerceOperationsDashboard onOpenTool={onOpenTool} />;
  return null;
}

function DiscountCampaignPlanner() {
  const today = todayYmd();
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_ecom_campaign"
      title="E-commerce Discount Campaign Planner"
      filenamePrefix="ecom-campaigns"
      fields={[
        {key: 'campaignName', label: 'Campaign Name', required: true, placeholder: 'Spring Hydration Sale'},
        {key: 'discountType', label: 'Discount Type', type: 'select', options: ['Percentage (%)', 'Fixed Amount']},
        {key: 'discountValue', label: 'Discount Value', type: 'number', defaultValue: 15},
        {key: 'minOrderValue', label: 'Min Order Value', type: 'number', defaultValue: 40},
        {key: 'eligibleScope', label: 'Eligible Products / Categories', placeholder: 'Drinkware, Travel Kits'},
        {key: 'startDate', label: 'Start Date', type: 'date', defaultValue: today},
        {key: 'endDate', label: 'End Date', type: 'date', defaultValue: today},
      ]}
      extraBadges={(item) => {
        const status = calcDiscountCampaignStatus(String(item.startDate || ''), String(item.endDate || ''), today);
        const cls =
          status === 'Active'
            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
            : status === 'Ended'
              ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200';
        return <span className={`px-2 py-0.5 rounded font-semibold ${cls}`}>{status}</span>;
      }}
    />
  );
}

function AbandonedCartManager() {
  const {showToast} = useApp();
  const {saveItem} = useLocalKindStore<{
    id: string;
    kind: string;
    cartRef: string;
    customerRef: string;
    cartValue: number;
    abandonedDate: string;
    followUpStatus: string;
    itemsNote: string;
  }>('business', 'b19_ecom_abandoned_cart');
  const [csvText, setCsvText] = useState('');

  const importCsv = async () => {
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let count = 0;
    for (const line of lines) {
      const [cartRef, customerRef, valStr, abandonedDate, followUpStatus, itemsNote] = line.split(',').map((c) => c.trim());
      if (!cartRef || cartRef.toLowerCase() === 'cartref') continue;
      await saveItem({
        cartRef,
        customerRef: customerRef || 'ANON-CUST',
        cartValue: Number(valStr || 0),
        abandonedDate: abandonedDate || todayYmd(),
        followUpStatus: followUpStatus || 'Pending Follow-Up',
        itemsNote: itemsNote || '',
      });
      count++;
    }
    setCsvText('');
    showToast(`Imported ${count} abandoned cart records.`, 'success');
  };

  return (
    <div className="space-y-4">
      <SuiteNotice
        text="Manual log & CSV import only. Automatic live abandoned-cart capture requires direct external store webhook/platform integration."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
        <div className="font-semibold">Quick CSV Import (cartRef, customerRef, cartValue, YYYY-MM-DD, followUpStatus, itemsNote)</div>
        <textarea rows={2} value={csvText} onChange={(e) => setCsvText(e.target.value)} placeholder="CART-101, CUST-44, 68.50, 2026-12-01, Email Sent, 2x Travel Mug" className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <button type="button" onClick={importCsv} className="px-3 py-1.5 rounded bg-slate-800 text-white font-semibold">Import CSV Lines</button>
      </div>
      <GenericCrudRegister
        store="business"
        kind="b19_ecom_abandoned_cart"
        title="Abandoned Cart Record Manager"
        filenamePrefix="abandoned-carts"
        fields={[
          {key: 'cartRef', label: 'Cart Ref', required: true, placeholder: 'CART-901'},
          {key: 'customerRef', label: 'Customer Ref', required: true, placeholder: 'CUST-44'},
          {key: 'cartValue', label: 'Cart Value', type: 'number', defaultValue: 49.9},
          {key: 'abandonedDate', label: 'Date', type: 'date', defaultValue: todayYmd()},
          {key: 'followUpStatus', label: 'Follow-Up Status', type: 'select', options: ['Pending Follow-Up', 'Reminder Sent', 'Recovered', 'Closed']},
          {key: 'itemsNote', label: 'Cart Items Summary', placeholder: 'Insulated Flask × 1'},
        ]}
      />
    </div>
  );
}

function CustomerOrderHistory() {
  return (
    <B15PrivacyPinGate
      configKey="b19_ecom_customer_pin"
      label="Customer Order History"
      notice="Protected locally with an optional privacy PIN to restrict access to stored customer references and order logs."
    >
      <GenericCrudRegister
        store="business"
        kind="b19_ecom_cust_history"
        title="Online Store Customer Order History"
        filenamePrefix="customer-order-history"
        fields={[
          {key: 'customerRef', label: 'Customer ID / Ref', required: true, placeholder: 'CUST-102'},
          {key: 'customerName', label: 'Customer Name / Alias', required: true, placeholder: 'J. Patel'},
          {key: 'orderRef', label: 'Order #', required: true, placeholder: 'ORD-2026-001'},
          {key: 'orderDate', label: 'Order Date', type: 'date', defaultValue: todayYmd()},
          {key: 'productsSummary', label: 'Products & Quantities', placeholder: 'Flask × 2'},
          {key: 'orderValue', label: 'Order Value', type: 'number', defaultValue: 59.98},
          {key: 'paymentRef', label: 'Payment Ref (Last 4 / ID)', placeholder: 'PAY-8812', maskDisplay: true},
          {key: 'deliveryStatus', label: 'Delivery Status', type: 'select', options: ['Pending', 'In Transit', 'Delivered', 'Returned']},
        ]}
      />
    </B15PrivacyPinGate>
  );
}

function ProductReviewManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_ecom_review"
      title="E-commerce Product Review Manager"
      filenamePrefix="product-reviews"
      notice="Manage manually entered or imported product reviews locally for moderation and rating summaries."
      noticeTone="blue"
      fields={[
        {key: 'productRef', label: 'Product SKU / Name', required: true, placeholder: 'SKU-1001'},
        {key: 'reviewerAlias', label: 'Reviewer Name / Alias', required: true, placeholder: 'Verified Buyer #12'},
        {key: 'reviewDate', label: 'Review Date', type: 'date', defaultValue: todayYmd()},
        {key: 'rating', label: 'Rating (1–5)', type: 'number', defaultValue: 5},
        {key: 'reviewText', label: 'Review Comment', type: 'textarea', required: true},
        {key: 'moderationStatus', label: 'Moderation Status', type: 'select', options: ['Approved', 'Pending Moderation', 'Flagged', 'Hidden']},
      ]}
      validateBeforeSave={(draft) => {
        const r = Number(draft.rating || 0);
        if (r < 1 || r > 5) return 'Rating must be between 1 and 5.';
        return null;
      }}
      summaryMetrics={(items) => {
        const avg = items.length ? items.reduce((s, i) => s + Number(i.rating || 0), 0) / items.length : 0;
        return [
          {label: 'Total Reviews', value: items.length},
          {label: 'Average Rating', value: `${avg.toFixed(2)} / 5`},
          {label: 'Approved', value: items.filter((i) => i.moderationStatus === 'Approved').length},
        ];
      }}
    />
  );
}

function SalesChannelComparison() {
  const {items} = useLocalKindStore<EcomChannelRec>('business', 'b19_ecom_channels');
  const chartData = items.map((c) => ({
    label: c.channelName || 'Channel',
    value: Number((Number(c.grossRevenue || 0) - Number(c.platformFees || 0)).toFixed(2)),
    color: '#2563eb',
  }));

  return (
    <div className="space-y-4">
      <GenericCrudRegister
        store="business"
        kind="b19_ecom_channels"
        title="E-commerce Sales Channel Comparison"
        filenamePrefix="channel-comparison"
        notice="Compare net proceeds across your manually entered sales channels (marketplace, own webstore, social commerce)."
        noticeTone="blue"
        fields={[
          {key: 'channelName', label: 'Sales Channel', required: true, placeholder: 'Own Webstore'},
          {key: 'periodLabel', label: 'Reporting Period', placeholder: '2026-Q4'},
          {key: 'orderCount', label: 'Orders', type: 'number', defaultValue: 120},
          {key: 'grossRevenue', label: 'Gross Revenue', type: 'number', defaultValue: 5400},
          {key: 'platformFees', label: 'Platform / Payment Fees', type: 'number', defaultValue: 220},
        ]}
        extraBadges={(it) => {
          const net = Number(it.grossRevenue || 0) - Number(it.platformFees || 0);
          return <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 font-mono">Net: {net.toFixed(2)}</span>;
        }}
      />
      {chartData.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-xs uppercase tracking-wider text-slate-500">Net Channel Proceeds Chart</div>
          <MiniBarSvgChart data={chartData} />
        </div>
      )}
    </div>
  );
}

function AffiliateCommissionCalculator() {
  const [salesAmount, setSalesAmount] = useState('4500');
  const [conversions, setConversions] = useState('42');
  const [tiers, setTiers] = useState([
    {label: 'Starter (0+)', minSales: 0, ratePercent: 8, bonusPerConversion: 1},
    {label: 'Silver (2000+)', minSales: 2000, ratePercent: 10, bonusPerConversion: 1.5},
    {label: 'Gold (5000+)', minSales: 5000, ratePercent: 12.5, bonusPerConversion: 2},
  ]);

  const res = calcAffiliatePayout({
    salesAmount: Number(salesAmount || 0),
    conversions: Number(conversions || 0),
    tiers,
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label className="font-semibold">Attributed Affiliate Sales</label><input type="number" step="0.01" value={salesAmount} onChange={(e) => setSalesAmount(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Verified Conversions</label><input type="number" value={conversions} onChange={(e) => setConversions(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold text-sm">Configurable Tier Rates</div>
        {tiers.map((t, idx) => (
          <div key={t.label} className="grid grid-cols-4 gap-2 items-center">
            <span className="font-semibold">{t.label}</span>
            <input type="number" value={t.minSales} onChange={(e) => setTiers((p) => p.map((x, i) => (i === idx ? {...x, minSales: Number(e.target.value || 0)} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" title="Min Sales" />
            <input type="number" step="0.5" value={t.ratePercent} onChange={(e) => setTiers((p) => p.map((x, i) => (i === idx ? {...x, ratePercent: Number(e.target.value || 0)} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" title="Rate %" />
            <input type="number" step="0.5" value={t.bonusPerConversion} onChange={(e) => setTiers((p) => p.map((x, i) => (i === idx ? {...x, bonusPerConversion: Number(e.target.value || 0)} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" title="Bonus / Conv" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Matched Tier</div><div className="text-lg font-bold">{res.matchedTier} ({res.appliedRatePercent}%)</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">% Commission</div><div className="text-xl font-bold font-mono">{res.percentagePayout.toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Conversion Bonuses</div><div className="text-xl font-bold font-mono">{res.conversionBonusTotal.toFixed(2)}</div></div>
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3"><div className="text-emerald-700 dark:text-emerald-300">Total Payout</div><div className="text-xl font-bold font-mono">{res.totalCommission.toFixed(2)}</div></div>
      </div>
    </div>
  );
}

function InventoryReorderPlanner() {
  const [sku, setSku] = useState('SKU-1001');
  const [stockOnHand, setStockOnHand] = useState('42');
  const [avgDailySales, setAvgDailySales] = useState('4.5');
  const [leadTimeDays, setLeadTimeDays] = useState('10');
  const [safetyStock, setSafetyStock] = useState('20');
  const [moq, setMoq] = useState('50');

  const res = calcInventoryReorderPlan({
    stockOnHand: Number(stockOnHand || 0),
    avgDailySales: Number(avgDailySales || 0),
    leadTimeDays: Number(leadTimeDays || 0),
    safetyStock: Number(safetyStock || 0),
    moq: Number(moq || 1),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div><label className="font-semibold">Product / SKU</label><input value={sku} onChange={(e) => setSku(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Stock on Hand</label><input type="number" value={stockOnHand} onChange={(e) => setStockOnHand(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Avg Daily Sales</label><input type="number" step="0.1" value={avgDailySales} onChange={(e) => setAvgDailySales(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Supplier Lead Time (days)</label><input type="number" value={leadTimeDays} onChange={(e) => setLeadTimeDays(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Safety Stock Buffer</label><input type="number" value={safetyStock} onChange={(e) => setSafetyStock(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Minimum Order Qty (MOQ)</label><input type="number" value={moq} onChange={(e) => setMoq(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Reorder Point</div><div className="text-xl font-bold font-mono">{res.reorderPoint} units</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Est. Days Cover</div><div className="text-xl font-bold font-mono">{res.daysRemaining} d</div></div>
        <div className={`rounded-xl border p-3 ${res.needsReorder ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30' : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30'}`}>
          <div className="text-slate-600 dark:text-slate-300">Status ({sku})</div>
          <div className="text-lg font-bold">{res.needsReorder ? 'Reorder Recommended' : 'Healthy Stock'}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Suggested Order Qty (MOQ)</div><div className="text-xl font-bold font-mono">{res.suggestedOrderQty} units</div></div>
      </div>
    </div>
  );
}

function CouponCodeManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_ecom_coupon"
      title="Online Store Coupon Code Manager"
      filenamePrefix="ecom-coupons"
      fields={[
        {key: 'code', label: 'Coupon Code', required: true, placeholder: 'SPRING15'},
        {key: 'discountRule', label: 'Discount Rule', required: true, placeholder: '15% OFF'},
        {key: 'minSpend', label: 'Minimum Spend', type: 'number', defaultValue: 35},
        {key: 'usageLimit', label: 'Usage Limit', type: 'number', defaultValue: 500},
        {key: 'validFrom', label: 'Valid From', type: 'date', defaultValue: todayYmd()},
        {key: 'validTo', label: 'Valid To', type: 'date', defaultValue: todayYmd()},
        {key: 'categories', label: 'Applicable Categories', placeholder: 'All Storefront'},
      ]}
      validateBeforeSave={(draft, existing) => {
        const c = String(draft.code || '').trim().toUpperCase();
        if (existing.some((x) => String(x.code || '').trim().toUpperCase() === c)) {
          return `Coupon code "${c}" already exists.`;
        }
        draft.code = c;
        return null;
      }}
    />
  );
}

function ProductFeedFormatter() {
  const {showToast} = useApp();
  const {items: catalog} = useLocalKindStore<{id: string; kind: string; sku: string; name: string; category: string; price: number; availability: string; description: string}>('business', 'b19_ecom_product');
  const [sourceJson, setSourceJson] = useState(
    JSON.stringify(
      [
        {sku: 'SKU-1001', title: 'Insulated Steel Bottle', category: 'Drinkware', price: '29.99', stock_status: 'in stock'},
        {sku: 'SKU-1002', title: 'Travel Coffee Mug', category: 'Drinkware', price: '22.00', stock_status: 'in stock'},
      ],
      null,
      2
    )
  );
  const [idField, setIdField] = useState('sku');
  const [titleField, setTitleField] = useState('title');
  const [priceField, setPriceField] = useState('price');
  const [availField, setAvailField] = useState('stock_status');

  const formattedRows = useMemo(() => {
    try {
      const parsed = JSON.parse(sourceJson);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((row) => ({
        id: String(row[idField] ?? ''),
        title: String(row[titleField] ?? ''),
        price: String(row[priceField] ?? ''),
        availability: String(row[availField] ?? ''),
        category: String(row.category ?? ''),
      }));
    } catch {
      return [];
    }
  }, [sourceJson, idField, titleField, priceField, availField]);

  const loadFromCatalogue = () => {
    if (!catalog.length) {
      showToast('No local catalogue items found yet in 1801.', 'error');
      return;
    }
    setSourceJson(
      JSON.stringify(
        catalog.map((c) => ({
          sku: c.sku,
          title: c.name,
          category: c.category,
          price: c.price,
          stock_status: c.availability,
        })),
        null,
        2
      )
    );
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={loadFromCatalogue} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">
          Load from Product Catalogue ({catalog.length})
        </button>
        <button type="button" onClick={() => downloadText(buildCsv(['id', 'title', 'price', 'availability', 'category'], formattedRows.map((r) => [r.id, r.title, r.price, r.availability, r.category])), 'formatted-feed.csv', 'text/csv')} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">
          Export Feed CSV
        </button>
        <button type="button" onClick={() => downloadText(JSON.stringify(formattedRows, null, 2), 'formatted-feed.json', 'application/json')} className="px-3 py-1.5 rounded bg-slate-800 text-white font-semibold">
          Export Feed JSON
        </button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div><label className="font-semibold">Map ID ←</label><input value={idField} onChange={(e) => setIdField(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        <div><label className="font-semibold">Map Title ←</label><input value={titleField} onChange={(e) => setTitleField(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        <div><label className="font-semibold">Map Price ←</label><input value={priceField} onChange={(e) => setPriceField(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        <div><label className="font-semibold">Map Availability ←</label><input value={availField} onChange={(e) => setAvailField(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <textarea rows={9} value={sourceJson} onChange={(e) => setSourceJson(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <pre className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-auto max-h-64 font-mono">
          {JSON.stringify(formattedRows, null, 2)}
        </pre>
      </div>
    </div>
  );
}

function SalesTaxWorksheet() {
  const [rows, setRows] = useState([
    {category: 'Standard Goods', taxableValue: 2500, taxRatePercent: 20},
    {category: 'Reduced / Books', taxableValue: 600, taxRatePercent: 5},
    {category: 'Zero-Rated / Exempt', taxableValue: 400, taxRatePercent: 0},
  ]);
  const [cat, setCat] = useState('');
  const [val, setVal] = useState('1000');
  const [rate, setRate] = useState('10');

  const res = calcSalesTaxWorksheet(rows);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Estimation worksheet calculated strictly from user-entered tax rates and values. Does NOT claim automated multi-jurisdiction sales tax or VAT compliance."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-4 gap-2">
          <input value={cat} onChange={(e) => setCat(e.target.value)} placeholder="Tax Category" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" value={val} onChange={(e) => setVal(e.target.value)} placeholder="Taxable Value" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-1">
            <input type="number" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Rate %" className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => { if (!cat.trim()) return; setRows((p) => [...p, {category: cat.trim(), taxableValue: Number(val || 0), taxRatePercent: Number(rate || 0)}]); setCat(''); }} className="flex-1 h-8 rounded bg-blue-600 text-white font-semibold">Add</button>
          </div>
        </div>
        {rows.map((r, i) => (
          <div key={`${r.category}-${i}`} className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800">
            <span>{r.category} — Value {r.taxableValue.toFixed(2)} @ {r.taxRatePercent}%</span>
            <button type="button" onClick={() => setRows((p) => p.filter((_, idx) => idx !== i))} className="text-red-600">Remove</button>
          </div>
        ))}
        <div className="grid grid-cols-3 gap-3 pt-2 font-mono">
          <div className="rounded bg-slate-50 dark:bg-slate-950 p-2.5">Taxable Base: <strong>{res.totalTaxable.toFixed(2)}</strong></div>
          <div className="rounded bg-amber-50 dark:bg-amber-950/30 p-2.5">Estimated Tax: <strong>{res.totalEstimatedTax.toFixed(2)}</strong></div>
          <div className="rounded bg-slate-50 dark:bg-slate-950 p-2.5">Gross Total: <strong>{res.grossTotal.toFixed(2)}</strong></div>
        </div>
      </div>
    </div>
  );
}

function StorePerformanceAnalyser() {
  const {items: savedOrders} = useLocalKindStore<EcomOrderRec>('business', 'b19_ecom_order');
  const [manualCsv, setManualCsv] = useState(
    'ORD-101,Webstore,Insulated Flask,89.97,0,Delivered\nORD-102,Marketplace A,Travel Mug,44.00,0,Delivered\nORD-103,Marketplace A,Insulated Flask,29.99,29.99,Returned'
  );
  const [useSaved, setUseSaved] = useState(true);

  const sourceOrders = useMemo(() => {
    if (useSaved && savedOrders.length > 0) return savedOrders;
    return manualCsv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [orderRef, channel, productName, grossStr, refStr, status] = line.split(',').map((c) => c.trim());
        return {
          orderRef: orderRef || 'ORD',
          channel: channel || 'Direct',
          productName: productName || 'Product',
          grossAmount: Number(grossStr || 0),
          refundAmount: Number(refStr || 0),
          status: status || 'Delivered',
        };
      });
  }, [useSaved, savedOrders, manualCsv]);

  const metrics = useMemo(() => analyzeStorePerformance(sourceOrders), [sourceOrders]);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center gap-3">
        <label className="inline-flex items-center gap-1.5 font-semibold">
          <input type="checkbox" checked={useSaved} onChange={(e) => setUseSaved(e.target.checked)} />
          Use Saved Orders from 1804 ({savedOrders.length} stored; falls back to CSV below if empty)
        </label>
      </div>
      <textarea rows={4} value={manualCsv} onChange={(e) => setManualCsv(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Orders</div><div className="text-xl font-bold font-mono">{metrics.orderCount}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Gross Revenue</div><div className="text-xl font-bold font-mono">{metrics.grossRevenue.toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Refunds</div><div className="text-xl font-bold font-mono text-amber-600">{metrics.totalRefunds.toFixed(2)}</div></div>
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3"><div className="text-emerald-700 dark:text-emerald-300">Net Revenue</div><div className="text-xl font-bold font-mono">{metrics.netRevenue.toFixed(2)}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Avg Order Value</div><div className="text-xl font-bold font-mono">{metrics.averageOrderValue.toFixed(2)}</div></div>
      </div>
      {metrics.byChannel.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold uppercase tracking-wider text-slate-500">Net Revenue by Channel</div>
          <MiniBarSvgChart data={metrics.byChannel} />
        </div>
      )}
    </div>
  );
}

const ECOM_SHORTCUTS: Array<{id: string; label: string}> = [
  {id: 'b19-1801-online-store-product-listing-manager', label: '1801 Product Listings'},
  {id: 'b19-1802-ecommerce-product-variant-manager', label: '1802 Variants'},
  {id: 'b19-1803-online-product-seo-preview-tool', label: '1803 SEO Preview'},
  {id: 'b19-1804-ecommerce-order-management-workspace', label: '1804 Orders'},
  {id: 'b19-1805-shopping-cart-simulation-builder', label: '1805 Cart Simulator'},
  {id: 'b19-1806-ecommerce-shipping-rate-calculator', label: '1806 Shipping Rates'},
  {id: 'b19-1807-package-dimensional-weight-calculator', label: '1807 Dim Weight'},
  {id: 'b19-1808-ecommerce-shipping-label-layout-generator', label: '1808 Shipping Labels'},
  {id: 'b19-1809-online-seller-return-request-manager', label: '1809 Returns / RMA'},
  {id: 'b19-1810-ecommerce-refund-calculation-worksheet', label: '1810 Refund Worksheet'},
  {id: 'b19-1811-marketplace-commission-calculator', label: '1811 Marketplace Fees'},
  {id: 'b19-1812-ecommerce-profit-per-order-calculator', label: '1812 Order Profit'},
  {id: 'b19-1813-product-bundle-builder', label: '1813 Bundles'},
  {id: 'b19-1814-ecommerce-discount-campaign-planner', label: '1814 Campaigns'},
  {id: 'b19-1815-abandoned-cart-record-manager', label: '1815 Abandoned Carts'},
  {id: 'b19-1816-online-store-customer-order-history', label: '1816 Customer History'},
  {id: 'b19-1817-ecommerce-product-review-manager', label: '1817 Reviews'},
  {id: 'b19-1818-ecommerce-sales-channel-comparison', label: '1818 Channels'},
  {id: 'b19-1819-affiliate-commission-calculator', label: '1819 Affiliates'},
  {id: 'b19-1820-ecommerce-inventory-reorder-planner', label: '1820 Reorder Planner'},
  {id: 'b19-1821-online-store-coupon-code-manager', label: '1821 Coupons'},
  {id: 'b19-1822-ecommerce-product-feed-formatter', label: '1822 Feed Formatter'},
  {id: 'b19-1823-online-store-sales-tax-worksheet', label: '1823 Tax Worksheet'},
  {id: 'b19-1824-ecommerce-store-performance-analyser', label: '1824 Analytics'},
];

function EcommerceOperationsDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: products} = useLocalKindStore<{id: string; kind: string}>('business', 'b19_ecom_product');
  const {items: orders} = useLocalKindStore<EcomOrderRec>('business', 'b19_ecom_order');
  const {items: rmas} = useLocalKindStore<{id: string; kind: string; status: string}>('business', 'b19_ecom_rma');
  const {items: reviews} = useLocalKindStore<EcomReviewRec>('business', 'b19_ecom_review');

  const openOrders = orders.filter((o) => !['Delivered', 'Cancelled', 'Returned'].includes(String(o.status))).length;
  const openRmas = rmas.filter((r) => !['Refunded', 'Rejected'].includes(String(r.status))).length;

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Product Listings</div><div className="text-2xl font-bold font-mono">{products.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Open Orders / Total</div><div className="text-2xl font-bold font-mono">{openOrders} / {orders.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Active Returns (RMA)</div><div className="text-2xl font-bold font-mono">{openRmas}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Customer Reviews</div><div className="text-2xl font-bold font-mono">{reviews.length}</div></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold text-sm">Suite 72 Quick-Launch Tools (1801–1824)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {ECOM_SHORTCUTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onOpenTool?.(s.id)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left font-medium hover:border-blue-500 transition-colors"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
