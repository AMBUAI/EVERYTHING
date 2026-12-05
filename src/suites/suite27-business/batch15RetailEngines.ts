import Decimal from 'decimal.js';

// ============================================================================
// #1451 Retail Product Variant Matrix Generator
// ============================================================================
export interface VariantAttributeAxis {
  name: string;
  values: string[];
}

export interface GeneratedVariant {
  variantSku: string;
  label: string;
  attributes: Record<string, string>;
  costPrice: number;
  retailPrice: number;
  stockQty: number;
}

export function generateVariantMatrix(
  baseSku: string,
  baseCost: number,
  basePrice: number,
  axes: VariantAttributeAxis[],
  defaultStock = 0
): GeneratedVariant[] {
  const cleanAxes = axes
    .map((a) => ({name: a.name.trim(), values: a.values.map((v) => v.trim()).filter(Boolean)}))
    .filter((a) => a.name && a.values.length > 0);
  if (!cleanAxes.length) return [];

  let combos: Array<Record<string, string>> = [{}];
  for (const ax of cleanAxes) {
    const next: Array<Record<string, string>> = [];
    for (const c of combos) {
      for (const val of ax.values) {
        next.push({...c, [ax.name]: val});
      }
    }
    combos = next;
  }

  return combos.map((attrs) => {
    const tokens = Object.values(attrs).map((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'VAR');
    return {
      variantSku: `${baseSku.trim().toUpperCase() || 'SKU'}-${tokens.join('-')}`,
      label: Object.entries(attrs).map(([k, v]) => `${k}: ${v}`).join(' · '),
      attributes: attrs,
      costPrice: new Decimal(Math.max(0, baseCost)).toDecimalPlaces(2).toNumber(),
      retailPrice: new Decimal(Math.max(0, basePrice)).toDecimalPlaces(2).toNumber(),
      stockQty: Math.max(0, Math.round(defaultStock)),
    };
  });
}

// ============================================================================
// #1455 & #1461 Retail Cart & Promotion Rule Evaluation Engine
// ============================================================================
export interface RetailCartLine {
  id: string;
  sku: string;
  name: string;
  category: string;
  qty: number;
  unitPrice: number;
  lineDiscountPct?: number;
}

export type PromoRuleKind = 'PERCENT_OFF' | 'FIXED_OFF' | 'BXGY' | 'TIERED_QTY' | 'MIN_SPEND_OFF';

export interface RetailPromoRule {
  id: string;
  name: string;
  kind: PromoRuleKind;
  targetCategory?: string; // empty = all
  percentOff?: number;
  fixedAmount?: number;
  buyQty?: number;
  getQty?: number;
  minQty?: number;
  minSpend?: number;
  active: boolean;
}

export interface CartEvalResult {
  grossSubtotal: number;
  lineDiscounts: number;
  promoDiscounts: number;
  appliedPromos: Array<{ruleName: string; savings: number}>;
  netBeforeTax: number;
  taxAmount: number;
  grandTotal: number;
}

export function evaluateRetailCartWithPromos(
  lines: RetailCartLine[],
  rules: RetailPromoRule[],
  taxRatePct = 0
): CartEvalResult {
  let gross = new Decimal(0);
  let lineDisc = new Decimal(0);

  const netLines = lines.map((l) => {
    const qty = Math.max(0, l.qty);
    const price = Math.max(0, l.unitPrice);
    const lineGross = new Decimal(qty).mul(price);
    const dPct = Math.min(100, Math.max(0, l.lineDiscountPct || 0));
    const disc = lineGross.mul(dPct).div(100);
    gross = gross.plus(lineGross);
    lineDisc = lineDisc.plus(disc);
    return {...l, qty, price, lineNet: lineGross.sub(disc)};
  });

  const subtotalAfterLineDisc = gross.sub(lineDisc);
  let promoDisc = new Decimal(0);
  const appliedPromos: Array<{ruleName: string; savings: number}> = [];

  for (const r of rules.filter((x) => x.active)) {
    const eligible = netLines.filter((l) => !r.targetCategory || r.targetCategory.toLowerCase() === 'all' || l.category.toLowerCase() === r.targetCategory.toLowerCase());
    if (!eligible.length) continue;
    const eligibleSub = eligible.reduce((s, l) => s.plus(l.lineNet), new Decimal(0));
    let savings = new Decimal(0);

    if (r.kind === 'PERCENT_OFF') {
      savings = eligibleSub.mul(Math.min(100, Math.max(0, r.percentOff || 0))).div(100);
    } else if (r.kind === 'FIXED_OFF') {
      savings = Decimal.min(eligibleSub, new Decimal(Math.max(0, r.fixedAmount || 0)));
    } else if (r.kind === 'BXGY') {
      const bx = Math.max(1, Math.round(r.buyQty || 1));
      const gy = Math.max(1, Math.round(r.getQty || 1));
      for (const l of eligible) {
        const freeUnits = Math.floor(l.qty / (bx + gy)) * gy;
        if (freeUnits > 0) savings = savings.plus(new Decimal(freeUnits).mul(l.price));
      }
    } else if (r.kind === 'TIERED_QTY') {
      const totalEligibleQty = eligible.reduce((s, l) => s + l.qty, 0);
      if (totalEligibleQty >= Math.max(1, r.minQty || 1)) {
        savings = eligibleSub.mul(Math.min(100, Math.max(0, r.percentOff || 0))).div(100);
      }
    } else if (r.kind === 'MIN_SPEND_OFF') {
      if (eligibleSub.gte(Math.max(0, r.minSpend || 0))) {
        savings = Decimal.min(eligibleSub, new Decimal(Math.max(0, r.fixedAmount || 0)));
      }
    }

    const capAvailable = Decimal.max(0, subtotalAfterLineDisc.sub(promoDisc));
    const finalSavings = Decimal.min(capAvailable, savings);
    if (finalSavings.gt(0)) {
      promoDisc = promoDisc.plus(finalSavings);
      appliedPromos.push({ruleName: r.name, savings: finalSavings.toDecimalPlaces(2).toNumber()});
    }
  }

  const netBeforeTax = Decimal.max(0, subtotalAfterLineDisc.sub(promoDisc));
  const tax = netBeforeTax.mul(Math.max(0, taxRatePct)).div(100);
  const grand = netBeforeTax.plus(tax);

  return {
    grossSubtotal: gross.toDecimalPlaces(2).toNumber(),
    lineDiscounts: lineDisc.toDecimalPlaces(2).toNumber(),
    promoDiscounts: promoDisc.toDecimalPlaces(2).toNumber(),
    appliedPromos,
    netBeforeTax: netBeforeTax.toDecimalPlaces(2).toNumber(),
    taxAmount: tax.toDecimalPlaces(2).toNumber(),
    grandTotal: grand.toDecimalPlaces(2).toNumber(),
  };
}

// ============================================================================
// #1459 Retail Refund Calculator
// ============================================================================
export function calcRetailRefund(params: {
  returnedSubtotal: number;
  orderDiscountPct: number;
  taxRatePct: number;
  restockingFeePct: number;
}) {
  const sub = new Decimal(Math.max(0, params.returnedSubtotal));
  const disc = sub.mul(Math.min(100, Math.max(0, params.orderDiscountPct))).div(100);
  const netItems = sub.sub(disc);
  const taxRefund = netItems.mul(Math.max(0, params.taxRatePct)).div(100);
  const grossRefund = netItems.plus(taxRefund);
  const restockFee = netItems.mul(Math.min(100, Math.max(0, params.restockingFeePct))).div(100);
  const finalRefund = Decimal.max(0, grossRefund.sub(restockFee));
  return {
    netItemCredit: netItems.toDecimalPlaces(2).toNumber(),
    taxRefunded: taxRefund.toDecimalPlaces(2).toNumber(),
    restockingFeeDeducted: restockFee.toDecimalPlaces(2).toNumber(),
    netRefundPayable: finalRefund.toDecimalPlaces(2).toNumber(),
  };
}

// ============================================================================
// #1460 Campaign Overlap Detector
// ============================================================================
export interface CampaignSpan {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  category: string;
}

export function detectCampaignOverlaps(campaigns: CampaignSpan[]): Array<{a: string; b: string; reason: string}> {
  const conflicts: Array<{a: string; b: string; reason: string}> = [];
  for (let i = 0; i < campaigns.length; i++) {
    for (let j = i + 1; j < campaigns.length; j++) {
      const c1 = campaigns[i];
      const c2 = campaigns[j];
      const overlapDates = c1.startDate <= c2.endDate && c2.startDate <= c1.endDate;
      const sameScope =
        c1.category.toLowerCase() === 'all' ||
        c2.category.toLowerCase() === 'all' ||
        c1.category.toLowerCase() === c2.category.toLowerCase();
      if (overlapDates && sameScope) {
        conflicts.push({
          a: c1.name,
          b: c2.name,
          reason: `Date overlap (${c1.startDate}–${c1.endDate} vs ${c2.startDate}–${c2.endDate}) on scope "${c1.category}/${c2.category}"`,
        });
      }
    }
  }
  return conflicts;
}

// ============================================================================
// #1462 Bundle Pricing & #1463 Retail Margin Analyser
// ============================================================================
export function calcBundlePricing(
  items: Array<{name: string; standalonePrice: number; costPrice: number; qty: number}>,
  bundleOfferPrice: number
) {
  const standaloneTotal = items.reduce((s, it) => s.plus(new Decimal(Math.max(0, it.standalonePrice)).mul(Math.max(0, it.qty))), new Decimal(0));
  const totalCost = items.reduce((s, it) => s.plus(new Decimal(Math.max(0, it.costPrice)).mul(Math.max(0, it.qty))), new Decimal(0));
  const offer = new Decimal(Math.max(0, bundleOfferPrice));
  const customerSavings = Decimal.max(0, standaloneTotal.sub(offer));
  const discountPct = standaloneTotal.gt(0) ? customerSavings.div(standaloneTotal).mul(100) : new Decimal(0);
  const profit = offer.sub(totalCost);
  const grossMarginPct = offer.gt(0) ? profit.div(offer).mul(100) : new Decimal(0);
  return {
    standaloneTotal: standaloneTotal.toDecimalPlaces(2).toNumber(),
    totalCost: totalCost.toDecimalPlaces(2).toNumber(),
    customerSavings: customerSavings.toDecimalPlaces(2).toNumber(),
    discountPct: discountPct.toDecimalPlaces(1).toNumber(),
    bundleProfit: profit.toDecimalPlaces(2).toNumber(),
    grossMarginPct: grossMarginPct.toDecimalPlaces(1).toNumber(),
  };
}

export function calcRetailSkuMargin(params: {
  costExTax: number;
  retailPrice: number;
  taxRatePct: number;
  priceIncludesTax: boolean;
  markdownPct: number;
}) {
  const cost = new Decimal(Math.max(0, params.costExTax));
  const rawPrice = new Decimal(Math.max(0, params.retailPrice));
  const discountedPrice = rawPrice.mul(new Decimal(1).sub(new Decimal(Math.min(100, Math.max(0, params.markdownPct))).div(100)));
  const taxFactor = new Decimal(1).plus(new Decimal(Math.max(0, params.taxRatePct)).div(100));
  const netSellingExTax = params.priceIncludesTax ? discountedPrice.div(taxFactor) : discountedPrice;
  const profit = netSellingExTax.sub(cost);
  const marginPct = netSellingExTax.gt(0) ? profit.div(netSellingExTax).mul(100) : new Decimal(0);
  const markupPct = cost.gt(0) ? profit.div(cost).mul(100) : new Decimal(0);
  return {
    effectiveShelfPrice: discountedPrice.toDecimalPlaces(2).toNumber(),
    netSellingExTax: netSellingExTax.toDecimalPlaces(2).toNumber(),
    grossProfit: profit.toDecimalPlaces(2).toNumber(),
    grossMarginPct: marginPct.toDecimalPlaces(2).toNumber(),
    markupPct: markupPct.toDecimalPlaces(2).toNumber(),
  };
}

// ============================================================================
// #1466 Cash Drawer Reconciliation & #1471–#1473 Retail KPIs & Stocktake
// ============================================================================
export function reconcileCashDrawer(
  denominations: Array<{value: number; count: number}>,
  openingFloat: number,
  cashSales: number,
  cashRefunds: number,
  paidOuts: number
) {
  const countedCash = denominations.reduce((s, d) => s.plus(new Decimal(Math.max(0, d.value)).mul(Math.max(0, Math.round(d.count)))), new Decimal(0));
  const expectedCash = new Decimal(openingFloat).plus(cashSales).sub(cashRefunds).sub(paidOuts);
  const variance = countedCash.sub(expectedCash);
  return {
    countedCash: countedCash.toDecimalPlaces(2).toNumber(),
    expectedCash: expectedCash.toDecimalPlaces(2).toNumber(),
    variance: variance.toDecimalPlaces(2).toNumber(),
    status: variance.abs().lte(0.01) ? 'Balanced' : variance.gt(0) ? 'Over' : 'Short',
  };
}

export function calcRetailConversionAndBasket(params: {revenue: number; transactions: number; unitsSold: number; footfall: number}) {
  const rev = new Decimal(Math.max(0, params.revenue));
  const tx = Math.max(0, params.transactions);
  const units = Math.max(0, params.unitsSold);
  const foot = Math.max(0, params.footfall);
  return {
    conversionPct: foot > 0 ? new Decimal(tx).div(foot).mul(100).toDecimalPlaces(2).toNumber() : 0,
    atv: tx > 0 ? rev.div(tx).toDecimalPlaces(2).toNumber() : 0,
    upt: tx > 0 ? new Decimal(units).div(tx).toDecimalPlaces(2).toNumber() : 0,
    salesPerVisitor: foot > 0 ? rev.div(foot).toDecimalPlaces(2).toNumber() : 0,
  };
}

export function calcStocktakeVariance(
  rows: Array<{sku: string; name: string; unitCost: number; expectedQty: number; countedQty: number}>
) {
  let expectedVal = new Decimal(0);
  let varianceVal = new Decimal(0);
  const evaluated = rows.map((r) => {
    const diff = new Decimal(r.countedQty).sub(r.expectedQty);
    const valDiff = diff.mul(r.unitCost);
    expectedVal = expectedVal.plus(new Decimal(r.expectedQty).mul(r.unitCost));
    varianceVal = varianceVal.plus(valDiff);
    return {
      ...r,
      unitVariance: diff.toNumber(),
      valueVariance: valDiff.toDecimalPlaces(2).toNumber(),
    };
  });
  const shrinkagePct = expectedVal.gt(0) ? varianceVal.neg().div(expectedVal).mul(100).toDecimalPlaces(2).toNumber() : 0;
  return {
    rows: evaluated,
    totalValueVariance: varianceVal.toDecimalPlaces(2).toNumber(),
    shrinkagePct,
  };
}
