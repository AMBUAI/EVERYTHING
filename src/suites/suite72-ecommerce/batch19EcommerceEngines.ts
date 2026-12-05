import Decimal from 'decimal.js';

export interface SeoMetricsResult {
  titleLength: number;
  titleStatus: 'Too Short' | 'Optimal' | 'Too Long';
  descriptionLength: number;
  descriptionStatus: 'Too Short' | 'Optimal' | 'Too Long';
  normalizedSlug: string;
  keywordMatchesInTitle: number;
  keywordMatchesInDesc: number;
}

export function normalizeSlug(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function calcSeoSnippetMetrics(params: {
  title: string;
  description: string;
  slug: string;
  keywordsCsv: string;
}): SeoMetricsResult {
  const tLen = params.title.trim().length;
  const dLen = params.description.trim().length;
  const titleStatus: SeoMetricsResult['titleStatus'] =
    tLen < 30 ? 'Too Short' : tLen <= 60 ? 'Optimal' : 'Too Long';
  const descriptionStatus: SeoMetricsResult['descriptionStatus'] =
    dLen < 70 ? 'Too Short' : dLen <= 160 ? 'Optimal' : 'Too Long';
  const kws = params.keywordsCsv
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
  const tLow = params.title.toLowerCase();
  const dLow = params.description.toLowerCase();
  return {
    titleLength: tLen,
    titleStatus,
    descriptionLength: dLen,
    descriptionStatus,
    normalizedSlug: normalizeSlug(params.slug || params.title),
    keywordMatchesInTitle: kws.filter((k) => tLow.includes(k)).length,
    keywordMatchesInDesc: kws.filter((k) => dLow.includes(k)).length,
  };
}

export interface DimWeightResult {
  volumeCm3: number;
  dimensionalWeightKg: number;
  actualWeightKg: number;
  chargeableWeightKg: number;
  billedBasis: 'Dimensional' | 'Actual';
}

export function calcDimensionalWeight(params: {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  actualWeightKg: number;
  divisor: number;
}): DimWeightResult {
  const l = new Decimal(Math.max(0, params.lengthCm));
  const w = new Decimal(Math.max(0, params.widthCm));
  const h = new Decimal(Math.max(0, params.heightCm));
  const div = new Decimal(Math.max(1, params.divisor));
  const actual = new Decimal(Math.max(0, params.actualWeightKg));
  const volume = l.mul(w).mul(h);
  const dimKg = volume.div(div);
  const chargeable = Decimal.max(actual, dimKg);
  return {
    volumeCm3: Number(volume.toFixed(2)),
    dimensionalWeightKg: Number(dimKg.toFixed(3)),
    actualWeightKg: Number(actual.toFixed(3)),
    chargeableWeightKg: Number(chargeable.toFixed(3)),
    billedBasis: dimKg.gt(actual) ? 'Dimensional' : 'Actual',
  };
}

export interface ShippingRateTier {
  zone: string;
  method: string;
  maxKg: number;
  baseFee: number;
  perKgRate: number;
}

export function calcShippingRateFromTiers(params: {
  chargeableWeightKg: number;
  zone: string;
  method: string;
  tiers: ShippingRateTier[];
  handlingFee?: number;
}): {matchedTier: ShippingRateTier | null; shippingCost: number} {
  const candidates = params.tiers
    .filter((t) => t.zone === params.zone && t.method === params.method && t.maxKg >= params.chargeableWeightKg)
    .sort((a, b) => a.maxKg - b.maxKg);
  const matched = candidates[0] || null;
  if (!matched) {
    return {matchedTier: null, shippingCost: 0};
  }
  const cost = new Decimal(matched.baseFee)
    .plus(new Decimal(matched.perKgRate).mul(Math.max(0, params.chargeableWeightKg)))
    .plus(Math.max(0, params.handlingFee || 0));
  return {
    matchedTier: matched,
    shippingCost: Number(cost.toFixed(2)),
  };
}

export interface RefundCalcResult {
  grossReturnedAmount: number;
  proRatedDiscount: number;
  proRatedTax: number;
  shippingRefunded: number;
  restockingFee: number;
  netRefund: number;
}

export function calcRefundWorksheet(params: {
  unitPrice: number;
  orderedQty: number;
  returnedQty: number;
  orderDiscountTotal: number;
  taxRatePercent: number;
  refundableShipping: number;
  restockingFeePercent: number;
}): RefundCalcResult {
  const ordered = Math.max(1, params.orderedQty);
  const returned = Math.min(ordered, Math.max(0, params.returnedQty));
  const ratio = new Decimal(returned).div(ordered);
  const gross = new Decimal(Math.max(0, params.unitPrice)).mul(returned);
  const discountShare = new Decimal(Math.max(0, params.orderDiscountTotal)).mul(ratio);
  const netMerch = Decimal.max(0, gross.minus(discountShare));
  const tax = netMerch.mul(Math.max(0, params.taxRatePercent)).div(100);
  const restock = netMerch.mul(Math.max(0, params.restockingFeePercent)).div(100);
  const shipping = new Decimal(Math.max(0, params.refundableShipping));
  const netRefund = Decimal.max(0, netMerch.plus(tax).plus(shipping).minus(restock));
  return {
    grossReturnedAmount: Number(gross.toFixed(2)),
    proRatedDiscount: Number(discountShare.toFixed(2)),
    proRatedTax: Number(tax.toFixed(2)),
    shippingRefunded: Number(shipping.toFixed(2)),
    restockingFee: Number(restock.toFixed(2)),
    netRefund: Number(netRefund.toFixed(2)),
  };
}

export function calcMarketplaceCommission(params: {
  grossSale: number;
  marketplaceFeePercent: number;
  paymentFeePercent: number;
  fixedFee: number;
}): {
  marketplaceFee: number;
  paymentFee: number;
  fixedFee: number;
  totalFees: number;
  netProceeds: number;
  effectiveFeePercent: number;
} {
  const gross = new Decimal(Math.max(0, params.grossSale));
  const mFee = gross.mul(Math.max(0, params.marketplaceFeePercent)).div(100);
  const pFee = gross.mul(Math.max(0, params.paymentFeePercent)).div(100);
  const fFee = new Decimal(Math.max(0, params.fixedFee));
  const total = mFee.plus(pFee).plus(fFee);
  const net = gross.minus(total);
  const effPct = gross.gt(0) ? total.div(gross).mul(100) : new Decimal(0);
  return {
    marketplaceFee: Number(mFee.toFixed(2)),
    paymentFee: Number(pFee.toFixed(2)),
    fixedFee: Number(fFee.toFixed(2)),
    totalFees: Number(total.toFixed(2)),
    netProceeds: Number(net.toFixed(2)),
    effectiveFeePercent: Number(effPct.toFixed(2)),
  };
}

export function calcOrderProfit(params: {
  grossRevenue: number;
  discountAmount: number;
  cogs: number;
  packagingCost: number;
  shippingCost: number;
  platformFees: number;
  adCost: number;
}): {
  netRevenue: number;
  totalCosts: number;
  netProfit: number;
  profitMarginPercent: number;
} {
  const netRev = Decimal.max(0, new Decimal(Math.max(0, params.grossRevenue)).minus(Math.max(0, params.discountAmount)));
  const costs = new Decimal(Math.max(0, params.cogs))
    .plus(Math.max(0, params.packagingCost))
    .plus(Math.max(0, params.shippingCost))
    .plus(Math.max(0, params.platformFees))
    .plus(Math.max(0, params.adCost));
  const profit = netRev.minus(costs);
  const margin = netRev.gt(0) ? profit.div(netRev).mul(100) : new Decimal(0);
  return {
    netRevenue: Number(netRev.toFixed(2)),
    totalCosts: Number(costs.toFixed(2)),
    netProfit: Number(profit.toFixed(2)),
    profitMarginPercent: Number(margin.toFixed(2)),
  };
}

export function calcBundleComparison(params: {
  items: Array<{name: string; unitPrice: number; qty: number; unitCost?: number}>;
  bundlePrice: number;
}): {
  individualTotal: number;
  bundlePrice: number;
  customerSavings: number;
  savingsPercent: number;
  totalCost: number;
  estimatedMarginPercent: number;
} {
  let indiv = new Decimal(0);
  let cost = new Decimal(0);
  for (const it of params.items) {
    const q = Math.max(0, it.qty);
    indiv = indiv.plus(new Decimal(Math.max(0, it.unitPrice)).mul(q));
    cost = cost.plus(new Decimal(Math.max(0, it.unitCost ?? 0)).mul(q));
  }
  const bPrice = new Decimal(Math.max(0, params.bundlePrice));
  const savings = indiv.minus(bPrice);
  const savPct = indiv.gt(0) ? savings.div(indiv).mul(100) : new Decimal(0);
  const marginPct = bPrice.gt(0) ? bPrice.minus(cost).div(bPrice).mul(100) : new Decimal(0);
  return {
    individualTotal: Number(indiv.toFixed(2)),
    bundlePrice: Number(bPrice.toFixed(2)),
    customerSavings: Number(savings.toFixed(2)),
    savingsPercent: Number(savPct.toFixed(2)),
    totalCost: Number(cost.toFixed(2)),
    estimatedMarginPercent: Number(marginPct.toFixed(2)),
  };
}

export function calcAffiliatePayout(params: {
  salesAmount: number;
  conversions: number;
  tiers: Array<{label: string; minSales: number; ratePercent: number; bonusPerConversion: number}>;
}): {
  matchedTier: string;
  appliedRatePercent: number;
  percentagePayout: number;
  conversionBonusTotal: number;
  totalCommission: number;
} {
  const sorted = [...params.tiers].sort((a, b) => b.minSales - a.minSales);
  const tier = sorted.find((t) => params.salesAmount >= t.minSales) || sorted[sorted.length - 1] || {
    label: 'Base',
    minSales: 0,
    ratePercent: 0,
    bonusPerConversion: 0,
  };
  const sales = new Decimal(Math.max(0, params.salesAmount));
  const pctPay = sales.mul(Math.max(0, tier.ratePercent)).div(100);
  const bonus = new Decimal(Math.max(0, params.conversions)).mul(Math.max(0, tier.bonusPerConversion));
  return {
    matchedTier: tier.label,
    appliedRatePercent: tier.ratePercent,
    percentagePayout: Number(pctPay.toFixed(2)),
    conversionBonusTotal: Number(bonus.toFixed(2)),
    totalCommission: Number(pctPay.plus(bonus).toFixed(2)),
  };
}

export function calcInventoryReorderPlan(params: {
  stockOnHand: number;
  avgDailySales: number;
  leadTimeDays: number;
  safetyStock: number;
  moq: number;
  targetDaysCover?: number;
}): {
  reorderPoint: number;
  needsReorder: boolean;
  daysRemaining: number;
  suggestedOrderQty: number;
} {
  const onHand = Math.max(0, params.stockOnHand);
  const daily = Math.max(0, params.avgDailySales);
  const lead = Math.max(0, params.leadTimeDays);
  const safety = Math.max(0, params.safetyStock);
  const moq = Math.max(1, Math.ceil(params.moq));
  const targetDays = Math.max(lead, params.targetDaysCover ?? lead + 14);
  const rop = Math.ceil(daily * lead + safety);
  const daysRemaining = daily > 0 ? Number((onHand / daily).toFixed(1)) : 999;
  const needsReorder = onHand <= rop;
  let suggested = 0;
  if (needsReorder) {
    const rawNeed = Math.max(moq, Math.ceil(daily * targetDays + safety - onHand));
    suggested = Math.ceil(rawNeed / moq) * moq;
  }
  return {reorderPoint: rop, needsReorder, daysRemaining, suggestedOrderQty: suggested};
}

export function calcDiscountCampaignStatus(startYmd: string, endYmd: string, refYmd: string): 'Scheduled' | 'Active' | 'Ended' {
  if (!startYmd || !endYmd) return 'Scheduled';
  if (refYmd < startYmd) return 'Scheduled';
  if (refYmd > endYmd) return 'Ended';
  return 'Active';
}

export function calcSalesTaxWorksheet(rows: Array<{category: string; taxableValue: number; taxRatePercent: number}>): {
  totalTaxable: number;
  totalEstimatedTax: number;
  grossTotal: number;
  byCategory: Array<{category: string; taxable: number; tax: number}>;
} {
  let taxableSum = new Decimal(0);
  let taxSum = new Decimal(0);
  const map = new Map<string, {taxable: Decimal; tax: Decimal}>();
  for (const r of rows) {
    const val = new Decimal(Math.max(0, r.taxableValue));
    const tax = val.mul(Math.max(0, r.taxRatePercent)).div(100);
    taxableSum = taxableSum.plus(val);
    taxSum = taxSum.plus(tax);
    const prev = map.get(r.category) || {taxable: new Decimal(0), tax: new Decimal(0)};
    prev.taxable = prev.taxable.plus(val);
    prev.tax = prev.tax.plus(tax);
    map.set(r.category, prev);
  }
  return {
    totalTaxable: Number(taxableSum.toFixed(2)),
    totalEstimatedTax: Number(taxSum.toFixed(2)),
    grossTotal: Number(taxableSum.plus(taxSum).toFixed(2)),
    byCategory: Array.from(map.entries()).map(([category, v]) => ({
      category,
      taxable: Number(v.taxable.toFixed(2)),
      tax: Number(v.tax.toFixed(2)),
    })),
  };
}

export function analyzeStorePerformance(orders: Array<{
  orderRef: string;
  channel: string;
  productName: string;
  grossAmount: number;
  refundAmount?: number;
  status: string;
}>): {
  orderCount: number;
  grossRevenue: number;
  totalRefunds: number;
  netRevenue: number;
  averageOrderValue: number;
  byChannel: Array<{label: string; value: number}>;
  topProducts: Array<{name: string; revenue: number; orders: number}>;
} {
  let gross = new Decimal(0);
  let refunds = new Decimal(0);
  const chanMap = new Map<string, Decimal>();
  const prodMap = new Map<string, {rev: Decimal; count: number}>();
  let activeCount = 0;

  for (const o of orders) {
    const g = new Decimal(Math.max(0, o.grossAmount));
    const r = new Decimal(Math.max(0, o.refundAmount ?? (o.status === 'Returned' ? o.grossAmount : 0)));
    if (o.status !== 'Cancelled') {
      activeCount++;
      gross = gross.plus(g);
      refunds = refunds.plus(r);
      const ch = o.channel || 'Direct';
      chanMap.set(ch, (chanMap.get(ch) || new Decimal(0)).plus(g.minus(r)));
      const pName = o.productName || 'Unspecified';
      const pPrev = prodMap.get(pName) || {rev: new Decimal(0), count: 0};
      pPrev.rev = pPrev.rev.plus(g);
      pPrev.count += 1;
      prodMap.set(pName, pPrev);
    }
  }
  const net = gross.minus(refunds);
  const aov = activeCount > 0 ? gross.div(activeCount) : new Decimal(0);
  return {
    orderCount: activeCount,
    grossRevenue: Number(gross.toFixed(2)),
    totalRefunds: Number(refunds.toFixed(2)),
    netRevenue: Number(net.toFixed(2)),
    averageOrderValue: Number(aov.toFixed(2)),
    byChannel: Array.from(chanMap.entries()).map(([label, v]) => ({label, value: Number(v.toFixed(2))})),
    topProducts: Array.from(prodMap.entries())
      .map(([name, v]) => ({name, revenue: Number(v.rev.toFixed(2)), orders: v.count}))
      .sort((a, b) => b.revenue - a.revenue),
  };
}
