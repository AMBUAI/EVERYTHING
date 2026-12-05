import Decimal from 'decimal.js';

function addDaysYmd(ymd: string, days: number): string {
  const dt = new Date(`${ymd}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return ymd;
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const a = new Date(`${fromYmd}T00:00:00Z`);
  const b = new Date(`${toYmd}T00:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

// ============================================================================
// #1477 Menu Item Costing Calculator (AP vs EP Yield)
// ============================================================================
export interface PlateIngredientInput {
  name: string;
  qty: number;
  unitCost: number; // cost per unit As Purchased (AP)
  yieldPct: number; // Edible Portion yield % (1..100)
}

export interface PlateCostResult {
  ingredients: {
    name: string;
    epQty: number;
    apQtyRequired: number;
    yieldPct: number;
    lineCost: number;
  }[];
  ingredientCost: number;
  prepGarnishCost: number;
  totalPlateCost: number;
  targetFoodCostPct: number;
  suggestedMenuPrice: number;
  grossProfitAtSuggested: number;
}

export function calcDishPlateCost(
  ingredients: PlateIngredientInput[],
  prepGarnishCost: number,
  targetFoodCostPct: number
): PlateCostResult {
  let ingTotal = new Decimal(0);
  const rows = ingredients.map((ing) => {
    const qty = new Decimal(Math.max(0, ing.qty || 0));
    const unitCost = new Decimal(Math.max(0, ing.unitCost || 0));
    const safeYield = Math.min(100, Math.max(1, ing.yieldPct || 100));
    const apQty = qty.div(new Decimal(safeYield).div(100));
    const lineCost = apQty.mul(unitCost).toDecimalPlaces(2);
    ingTotal = ingTotal.plus(lineCost);
    return {
      name: ing.name,
      epQty: qty.toDecimalPlaces(3).toNumber(),
      apQtyRequired: apQty.toDecimalPlaces(3).toNumber(),
      yieldPct: safeYield,
      lineCost: lineCost.toNumber(),
    };
  });
  const garnish = new Decimal(Math.max(0, prepGarnishCost || 0)).toDecimalPlaces(2);
  const totalPlateCost = ingTotal.plus(garnish).toDecimalPlaces(2);
  const safeTarget = Math.min(95, Math.max(5, targetFoodCostPct || 30));
  const suggestedMenuPrice = totalPlateCost.div(new Decimal(safeTarget).div(100)).toDecimalPlaces(2);
  const grossProfit = suggestedMenuPrice.sub(totalPlateCost).toDecimalPlaces(2);

  return {
    ingredients: rows,
    ingredientCost: ingTotal.toDecimalPlaces(2).toNumber(),
    prepGarnishCost: garnish.toNumber(),
    totalPlateCost: totalPlateCost.toNumber(),
    targetFoodCostPct: safeTarget,
    suggestedMenuPrice: suggestedMenuPrice.toNumber(),
    grossProfitAtSuggested: grossProfit.toNumber(),
  };
}

// ============================================================================
// #1478 Menu Profitability Engineering (Kasavana & Smith Matrix)
// ============================================================================
export interface MenuEngItemInput {
  id: string;
  name: string;
  unitsSold: number;
  sellingPrice: number;
  plateCost: number;
}

export type MenuQuadrant = 'Star' | 'Plowhorse' | 'Puzzle' | 'Dog';

export interface MenuEngItemOutput extends MenuEngItemInput {
  unitMargin: number;
  totalMargin: number;
  totalRevenue: number;
  mixPct: number;
  highMargin: boolean;
  highPopularity: boolean;
  category: MenuQuadrant;
  actionHint: string;
}

export interface MenuEngSummary {
  items: MenuEngItemOutput[];
  totalUnitsSold: number;
  totalRevenue: number;
  totalContributionMargin: number;
  avgWeightedMargin: number;
  popularityThresholdPct: number;
  counts: Record<MenuQuadrant, number>;
}

export function classifyMenuEngineering(rawItems: MenuEngItemInput[]): MenuEngSummary {
  const counts: Record<MenuQuadrant, number> = {Star: 0, Plowhorse: 0, Puzzle: 0, Dog: 0};
  if (rawItems.length === 0) {
    return {
      items: [],
      totalUnitsSold: 0,
      totalRevenue: 0,
      totalContributionMargin: 0,
      avgWeightedMargin: 0,
      popularityThresholdPct: 0,
      counts,
    };
  }

  let totalUnits = 0;
  let totalRev = new Decimal(0);
  let totalCM = new Decimal(0);

  const enriched = rawItems.map((it) => {
    const sold = Math.max(0, Math.round(it.unitsSold || 0));
    const price = new Decimal(Math.max(0, it.sellingPrice || 0));
    const cost = new Decimal(Math.max(0, it.plateCost || 0));
    const unitMargin = price.sub(cost).toDecimalPlaces(2);
    const totalMargin = unitMargin.mul(sold).toDecimalPlaces(2);
    const rev = price.mul(sold).toDecimalPlaces(2);
    totalUnits += sold;
    totalRev = totalRev.plus(rev);
    totalCM = totalCM.plus(totalMargin);
    return {...it, unitsSold: sold, unitMargin: unitMargin.toNumber(), totalMargin: totalMargin.toNumber(), totalRevenue: rev.toNumber()};
  });

  const avgWeightedMargin = totalUnits > 0
    ? totalCM.div(totalUnits).toDecimalPlaces(2).toNumber()
    : new Decimal(enriched.reduce((s, x) => s + x.unitMargin, 0)).div(enriched.length).toDecimalPlaces(2).toNumber();

  // Kasavana & Smith benchmark: (1 / N) * 0.7 * 100%
  const popularityThresholdPct = new Decimal(100).div(enriched.length).mul(0.7).toDecimalPlaces(2).toNumber();

  const items: MenuEngItemOutput[] = enriched.map((it) => {
    const mixPct = totalUnits > 0 ? new Decimal(it.unitsSold).div(totalUnits).mul(100).toDecimalPlaces(2).toNumber() : 0;
    const highMargin = it.unitMargin >= avgWeightedMargin;
    const highPopularity = mixPct >= popularityThresholdPct;
    let category: MenuQuadrant = 'Dog';
    let actionHint = 'Consider removing, seasonalising, or re-costing.';
    if (highMargin && highPopularity) {
      category = 'Star';
      actionHint = 'Highlight prominently on menu; maintain strict portion quality.';
    } else if (!highMargin && highPopularity) {
      category = 'Plowhorse';
      actionHint = 'Increase price slightly or trim garnish/portion cost without losing appeal.';
    } else if (highMargin && !highPopularity) {
      category = 'Puzzle';
      actionHint = 'Train servers to upsell, rename dish, or feature as Chef Special.';
    }
    counts[category] += 1;
    return {
      ...it,
      mixPct,
      highMargin,
      highPopularity,
      category,
      actionHint,
    };
  });

  return {
    items,
    totalUnitsSold: totalUnits,
    totalRevenue: totalRev.toDecimalPlaces(2).toNumber(),
    totalContributionMargin: totalCM.toDecimalPlaces(2).toNumber(),
    avgWeightedMargin,
    popularityThresholdPct,
    counts,
  };
}

// ============================================================================
// #1479 Commercial Recipe Production Scaler
// ============================================================================
export interface CommercialIngredientInput {
  name: string;
  qty: number;
  unit: string;
  unitCost?: number;
  potent?: boolean;
}

export interface ScaledCommercialLine {
  name: string;
  scaledQty: number;
  unit: string;
  displayQty: string;
  lineCost: number;
  potentAlert: boolean;
}

export function scaleCommercialRecipe(
  ingredients: CommercialIngredientInput[],
  basePortions: number,
  targetPortions: number,
  yieldPct: number
): {
  multiplier: number;
  effectiveMultiplier: number;
  lines: ScaledCommercialLine[];
  totalBatchCost: number;
  costPerPortion: number;
} {
  const safeBase = Math.max(1, basePortions || 1);
  const safeTarget = Math.max(1, targetPortions || 1);
  const safeYield = Math.min(100, Math.max(10, yieldPct || 100));
  const multiplier = new Decimal(safeTarget).div(safeBase);
  const effectiveMultiplier = multiplier.div(new Decimal(safeYield).div(100));

  let totalCost = new Decimal(0);
  const lines: ScaledCommercialLine[] = ingredients.map((ing) => {
    const rawScaled = new Decimal(Math.max(0, ing.qty || 0)).mul(effectiveMultiplier);
    const uLower = (ing.unit || '').trim().toLowerCase();
    let displayUnit = ing.unit;
    let displayVal = rawScaled;
    if (uLower === 'g' && rawScaled.gte(1000)) {
      displayVal = rawScaled.div(1000);
      displayUnit = 'kg';
    } else if (uLower === 'ml' && rawScaled.gte(1000)) {
      displayVal = rawScaled.div(1000);
      displayUnit = 'L';
    }
    const lineCost = rawScaled.mul(Math.max(0, ing.unitCost || 0)).toDecimalPlaces(2);
    totalCost = totalCost.plus(lineCost);
    const potentAlert = Boolean(ing.potent) && effectiveMultiplier.gte(3);
    return {
      name: ing.name,
      scaledQty: rawScaled.toDecimalPlaces(2).toNumber(),
      unit: ing.unit,
      displayQty: `${displayVal.toDecimalPlaces(2).toNumber()} ${displayUnit}`,
      lineCost: lineCost.toNumber(),
      potentAlert,
    };
  });

  const batchCost = totalCost.toDecimalPlaces(2);
  const costPerPortion = batchCost.div(safeTarget).toDecimalPlaces(2);
  return {
    multiplier: multiplier.toDecimalPlaces(3).toNumber(),
    effectiveMultiplier: effectiveMultiplier.toDecimalPlaces(3).toNumber(),
    lines,
    totalBatchCost: batchCost.toNumber(),
    costPerPortion: costPerPortion.toNumber(),
  };
}

// ============================================================================
// #1480 Kitchen Prep Needs
// ============================================================================
export interface PrepItemInput {
  id: string;
  station: string;
  item: string;
  parLevel: number;
  onHand: number;
  unit: string;
}

export function calcKitchenPrepNeeds(items: PrepItemInput[]): {
  byStation: Record<string, (PrepItemInput & {prepNeeded: number})[]>;
  totalItemsNeedingPrep: number;
} {
  const byStation: Record<string, (PrepItemInput & {prepNeeded: number})[]> = {};
  let totalItemsNeedingPrep = 0;
  for (const it of items) {
    const prepNeeded = Math.max(0, Number(it.parLevel || 0) - Number(it.onHand || 0));
    if (prepNeeded > 0) totalItemsNeedingPrep += 1;
    if (!byStation[it.station]) byStation[it.station] = [];
    byStation[it.station].push({...it, prepNeeded});
  }
  return {byStation, totalItemsNeedingPrep};
}

// ============================================================================
// #1484 Restaurant Reservation Conflict & Capacity Checker
// ============================================================================
export interface ResoInput {
  id: string;
  guestName: string;
  date: string;
  timeStart: string;
  durationMin: number;
  partySize: number;
  tableId: string;
  status: string;
}

export interface DiningTableInput {
  id: string;
  name: string;
  seats: number;
}

export interface ResoConflict {
  reservationId: string;
  type: 'time_overlap' | 'over_capacity';
  message: string;
}

export function detectReservationConflicts(
  reservations: ResoInput[],
  tables: DiningTableInput[]
): ResoConflict[] {
  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const active = reservations.filter((r) => r.status !== 'Cancelled' && r.status !== 'No-Show');
  const conflicts: ResoConflict[] = [];

  for (const r of active) {
    const tbl = tableMap.get(r.tableId);
    if (tbl && r.partySize > tbl.seats) {
      conflicts.push({
        reservationId: r.id,
        type: 'over_capacity',
        message: `${r.guestName} (${r.partySize} covers) exceeds ${tbl.name} capacity (${tbl.seats} seats).`,
      });
    }
  }

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (!a.tableId || a.tableId !== b.tableId || a.date !== b.date) continue;
      const aStart = timeToMinutes(a.timeStart);
      const aEnd = aStart + Math.max(15, a.durationMin || 90);
      const bStart = timeToMinutes(b.timeStart);
      const bEnd = bStart + Math.max(15, b.durationMin || 90);
      if (aStart < bEnd && bStart < aEnd) {
        const tblName = tableMap.get(a.tableId)?.name || a.tableId;
        conflicts.push({
          reservationId: b.id,
          type: 'time_overlap',
          message: `Overlap on ${tblName} (${a.date}): ${a.guestName} (${a.timeStart}) conflicts with ${b.guestName} (${b.timeStart}).`,
        });
      }
    }
  }
  return conflicts;
}

// ============================================================================
// #1488 FEFO Food Expiry & Secondary Opened Shelf-Life Sorter
// ============================================================================
export interface FoodBatchInput {
  id: string;
  itemName: string;
  qty: number;
  unit: string;
  storage: string;
  baseExpiryDate: string;
  openedDate?: string;
  openedShelfLifeDays?: number;
}

export interface FoodBatchSorted extends FoodBatchInput {
  effectiveExpiry: string;
  daysLeft: number;
  fefoStatus: 'Expired' | 'Use First' | 'OK';
}

export function sortFefoFoodStock(batches: FoodBatchInput[], todayYmdStr: string): FoodBatchSorted[] {
  return batches
    .map((b) => {
      let effectiveExpiry = b.baseExpiryDate;
      if (b.openedDate && b.openedShelfLifeDays && b.openedShelfLifeDays > 0) {
        const openedCap = addDaysYmd(b.openedDate, b.openedShelfLifeDays);
        if (openedCap < effectiveExpiry) {
          effectiveExpiry = openedCap;
        }
      }
      const daysLeft = diffDaysYmd(todayYmdStr, effectiveExpiry);
      const fefoStatus: FoodBatchSorted['fefoStatus'] =
        daysLeft < 0 ? 'Expired' : daysLeft <= 3 ? 'Use First' : 'OK';
      return {...b, effectiveExpiry, daysLeft, fefoStatus};
    })
    .sort((a, b) => a.effectiveExpiry.localeCompare(b.effectiveExpiry));
}

// ============================================================================
// #1496 Restaurant Food Cost Percentage (CoGS)
// ============================================================================
export function calcFoodCostPercentage(
  openingStock: number,
  purchases: number,
  closingStock: number,
  foodSales: number,
  targetPct = 30
): {
  cogs: number;
  foodCostPct: number;
  variancePct: number;
  grossProfit: number;
} {
  const cogs = new Decimal(Math.max(0, openingStock || 0))
    .plus(Math.max(0, purchases || 0))
    .sub(Math.max(0, closingStock || 0))
    .toDecimalPlaces(2);
  const sales = new Decimal(Math.max(0, foodSales || 0));
  const foodCostPct = sales.gt(0) ? cogs.div(sales).mul(100).toDecimalPlaces(2) : new Decimal(0);
  const variancePct = foodCostPct.sub(targetPct).toDecimalPlaces(2);
  const grossProfit = sales.sub(cogs).toDecimalPlaces(2);
  return {
    cogs: cogs.toNumber(),
    foodCostPct: foodCostPct.toNumber(),
    variancePct: variancePct.toNumber(),
    grossProfit: grossProfit.toNumber(),
  };
}

// ============================================================================
// #1495 Restaurant Service Charge & Tip Pool Distribution
// ============================================================================
export interface ServicePoolMember {
  staffName: string;
  role: string;
  points: number;
}

export function calcServiceChargePool(
  totalSales: number,
  serviceChargePct: number,
  taxOnServicePct: number,
  allocations: ServicePoolMember[]
): {
  serviceChargeGross: number;
  taxOnService: number;
  distributablePool: number;
  totalPoints: number;
  payouts: (ServicePoolMember & {sharePct: number; payout: number})[];
} {
  const gross = new Decimal(Math.max(0, totalSales || 0))
    .mul(Math.max(0, serviceChargePct || 0))
    .div(100)
    .toDecimalPlaces(2);
  const tax = gross.mul(Math.max(0, taxOnServicePct || 0)).div(100).toDecimalPlaces(2);
  const pool = gross.sub(tax).toDecimalPlaces(2);
  const totalPoints = allocations.reduce((s, a) => s + Math.max(0, a.points || 0), 0);

  if (allocations.length === 0 || totalPoints <= 0) {
    return {
      serviceChargeGross: gross.toNumber(),
      taxOnService: tax.toNumber(),
      distributablePool: pool.toNumber(),
      totalPoints,
      payouts: allocations.map((a) => ({...a, sharePct: 0, payout: 0})),
    };
  }

  const totalCents = pool.mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  const rawCents = allocations.map((a) => {
    const share = Math.max(0, a.points || 0) / totalPoints;
    const exact = totalCents * share;
    const floored = Math.floor(exact);
    return {a, share, floored, rem: exact - floored};
  });

  let leftover = totalCents - rawCents.reduce((s, x) => s + x.floored, 0);
  const order = rawCents.map((x, idx) => ({idx, rem: x.rem})).sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < leftover; i++) {
    rawCents[order[i % order.length].idx].floored += 1;
  }

  const payouts = rawCents.map((x) => ({
    ...x.a,
    sharePct: new Decimal(x.share).mul(100).toDecimalPlaces(2).toNumber(),
    payout: new Decimal(x.floored).div(100).toDecimalPlaces(2).toNumber(),
  }));

  return {
    serviceChargeGross: gross.toNumber(),
    taxOnService: tax.toNumber(),
    distributablePool: pool.toNumber(),
    totalPoints,
    payouts,
  };
}

// ============================================================================
// #1497 Restaurant Item-by-Seat Table Bill Splitter (Cent-Exact Reconciliation)
// ============================================================================
export interface CheckLineItem {
  id: string;
  name: string;
  price: number;
  qty: number;
  assignedSeats: string[];
}

export interface SeatBillBreakdown {
  seatId: string;
  subtotal: number;
  tax: number;
  serviceCharge: number;
  total: number;
  itemsSummary: string[];
}

export function splitRestaurantCheckBySeat(
  seatIds: string[],
  lineItems: CheckLineItem[],
  taxPct: number,
  serviceChargePct: number
): {
  checkSubtotal: number;
  checkTax: number;
  checkServiceCharge: number;
  checkGrandTotal: number;
  seats: SeatBillBreakdown[];
} {
  const safeSeats = seatIds.length > 0 ? seatIds : ['Seat 1'];
  const seatSubCents = new Map<string, number>(safeSeats.map((s) => [s, 0]));
  const seatItems = new Map<string, string[]>(safeSeats.map((s) => [s, []]));

  let checkSubCents = 0;

  for (const item of lineItems) {
    const lineTotalCents = new Decimal(Math.max(0, item.price || 0))
      .mul(Math.max(0, item.qty || 0))
      .mul(100)
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toNumber();
    checkSubCents += lineTotalCents;

    const targets = item.assignedSeats.filter((s) => seatSubCents.has(s));
    const shareSeats = targets.length > 0 ? targets : safeSeats;

    const baseEach = Math.floor(lineTotalCents / shareSeats.length);
    const rem = lineTotalCents - baseEach * shareSeats.length;

    shareSeats.forEach((seat, idx) => {
      const add = baseEach + (idx < rem ? 1 : 0);
      seatSubCents.set(seat, (seatSubCents.get(seat) || 0) + add);
      const label = shareSeats.length > 1 ? `${item.name} (1/${shareSeats.length})` : `${item.name} ×${item.qty}`;
      seatItems.get(seat)?.push(label);
    });
  }

  const checkSub = new Decimal(checkSubCents).div(100);
  const checkTax = checkSub.mul(Math.max(0, taxPct || 0)).div(100).toDecimalPlaces(2);
  const checkSvc = checkSub.mul(Math.max(0, serviceChargePct || 0)).div(100).toDecimalPlaces(2);
  const checkGrandTotal = checkSub.plus(checkTax).plus(checkSvc).toDecimalPlaces(2);

  const allocateCents = (targetTotalCents: number): number[] => {
    if (checkSubCents <= 0) return safeSeats.map(() => 0);
    const parts = safeSeats.map((s) => {
      const exact = (targetTotalCents * (seatSubCents.get(s) || 0)) / checkSubCents;
      const fl = Math.floor(exact);
      return {fl, rem: exact - fl};
    });
    const diff = targetTotalCents - parts.reduce((acc, p) => acc + p.fl, 0);
    const ranked = parts.map((p, idx) => ({idx, rem: p.rem})).sort((a, b) => b.rem - a.rem);
    for (let i = 0; i < diff; i++) {
      parts[ranked[i % ranked.length].idx].fl += 1;
    }
    return parts.map((p) => p.fl);
  };

  const taxCentsPerSeat = allocateCents(checkTax.mul(100).toDecimalPlaces(0).toNumber());
  const svcCentsPerSeat = allocateCents(checkSvc.mul(100).toDecimalPlaces(0).toNumber());

  const seats: SeatBillBreakdown[] = safeSeats.map((seatId, idx) => {
    const subC = seatSubCents.get(seatId) || 0;
    const taxC = taxCentsPerSeat[idx] || 0;
    const svcC = svcCentsPerSeat[idx] || 0;
    return {
      seatId,
      subtotal: new Decimal(subC).div(100).toNumber(),
      tax: new Decimal(taxC).div(100).toNumber(),
      serviceCharge: new Decimal(svcC).div(100).toNumber(),
      total: new Decimal(subC + taxC + svcC).div(100).toNumber(),
      itemsSummary: seatItems.get(seatId) || [],
    };
  });

  return {
    checkSubtotal: checkSub.toDecimalPlaces(2).toNumber(),
    checkTax: checkTax.toNumber(),
    checkServiceCharge: checkSvc.toNumber(),
    checkGrandTotal: checkGrandTotal.toNumber(),
    seats,
  };
}

// ============================================================================
// #1492 Table Turnover & RevPASH Analyser
// ============================================================================
export function calcTableTurnoverAndRevPash(
  seatings: {covers: number; durationMin: number; revenue: number}[],
  totalSeats: number,
  serviceHours: number
): {
  seatingCount: number;
  totalCovers: number;
  totalRevenue: number;
  avgDurationMin: number;
  seatTurnover: number;
  coversPerHour: number;
  revPash: number;
  avgCheckPerCover: number;
} {
  const safeSeats = Math.max(1, totalSeats || 1);
  const safeHours = Math.max(0.5, serviceHours || 1);
  const seatingCount = seatings.length;
  const totalCovers = seatings.reduce((s, x) => s + Math.max(0, x.covers || 0), 0);
  const totalRevenue = seatings.reduce((s, x) => s.plus(Math.max(0, x.revenue || 0)), new Decimal(0)).toDecimalPlaces(2);
  const totalDur = seatings.reduce((s, x) => s + Math.max(0, x.durationMin || 0), 0);

  return {
    seatingCount,
    totalCovers,
    totalRevenue: totalRevenue.toNumber(),
    avgDurationMin: seatingCount > 0 ? new Decimal(totalDur).div(seatingCount).toDecimalPlaces(1).toNumber() : 0,
    seatTurnover: new Decimal(totalCovers).div(safeSeats).toDecimalPlaces(2).toNumber(),
    coversPerHour: new Decimal(totalCovers).div(safeHours).toDecimalPlaces(2).toNumber(),
    revPash: totalRevenue.div(new Decimal(safeSeats).mul(safeHours)).toDecimalPlaces(2).toNumber(),
    avgCheckPerCover: totalCovers > 0 ? totalRevenue.div(totalCovers).toDecimalPlaces(2).toNumber() : 0,
  };
}

// ============================================================================
// #1498 Hotel Room Occupancy, ADR, RevPAR & Booking Overlap Checker
// ============================================================================
export interface RoomStayInput {
  id: string;
  roomNo: string;
  guestName: string;
  checkIn: string;
  checkOut: string;
  status: string;
}

export function detectRoomBookingConflicts(stays: RoomStayInput[]): {stayId: string; message: string}[] {
  const active = stays.filter((s) => s.status !== 'Cancelled' && s.status !== 'Checked-Out');
  const conflicts: {stayId: string; message: string}[] = [];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (a.roomNo !== b.roomNo) continue;
      if (a.checkIn < b.checkOut && b.checkIn < a.checkOut) {
        conflicts.push({
          stayId: b.id,
          message: `Room ${a.roomNo} overlap: ${a.guestName} (${a.checkIn}→${a.checkOut}) vs ${b.guestName} (${b.checkIn}→${b.checkOut}).`,
        });
      }
    }
  }
  return conflicts;
}

export function calcHotelMetrics(
  totalRooms: number,
  occupiedRoomNights: number,
  totalRoomRevenue: number,
  availableDays: number
): {
  availableRoomNights: number;
  occupancyPct: number;
  adr: number;
  revPar: number;
} {
  const safeRooms = Math.max(1, totalRooms || 1);
  const safeDays = Math.max(1, availableDays || 1);
  const availableRoomNights = safeRooms * safeDays;
  const occ = Math.max(0, occupiedRoomNights || 0);
  const rev = new Decimal(Math.max(0, totalRoomRevenue || 0));

  return {
    availableRoomNights,
    occupancyPct: new Decimal(occ).div(availableRoomNights).mul(100).toDecimalPlaces(2).toNumber(),
    adr: occ > 0 ? rev.div(occ).toDecimalPlaces(2).toNumber() : 0,
    revPar: rev.div(availableRoomNights).toDecimalPlaces(2).toNumber(),
  };
}
