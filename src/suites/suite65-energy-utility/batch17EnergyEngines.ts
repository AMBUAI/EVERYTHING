import Decimal from 'decimal.js';

// ============================================================================
// 1627 & 1645. Tiered / Slab Utility Bill Breakdown (Electricity & Water)
// ============================================================================
export interface TariffSlab {
  upToUnits: number | null; // null = infinity
  ratePerUnit: number;
  label: string;
}

export function calcTieredUtilityBill(params: {
  unitsConsumed: number;
  fixedStandingCharge: number;
  taxPct: number;
  slabs: TariffSlab[];
}): {
  ok: boolean;
  error?: string;
  energyChargeTotal: number;
  taxAmount: number;
  totalBill: number;
  effectiveUnitCost: number;
  tierRows: Array<{label: string; units: number; rate: number; amount: number}>;
} {
  if (!Number.isFinite(params.unitsConsumed) || params.unitsConsumed < 0) {
    return {ok: false, error: 'Consumed units must be >= 0.', energyChargeTotal: 0, taxAmount: 0, totalBill: 0, effectiveUnitCost: 0, tierRows: []};
  }
  let remaining = new Decimal(params.unitsConsumed);
  let prevLimit = new Decimal(0);
  let energyTotal = new Decimal(0);
  const tierRows: Array<{label: string; units: number; rate: number; amount: number}> = [];

  for (const s of params.slabs) {
    if (remaining.lte(0)) break;
    let unitsInSlab = remaining;
    if (s.upToUnits !== null && Number.isFinite(s.upToUnits)) {
      const cap = Decimal.max(0, new Decimal(s.upToUnits).sub(prevLimit));
      unitsInSlab = Decimal.min(remaining, cap);
      prevLimit = new Decimal(s.upToUnits);
    }
    const amt = unitsInSlab.mul(Math.max(0, s.ratePerUnit));
    energyTotal = energyTotal.add(amt);
    remaining = remaining.sub(unitsInSlab);
    tierRows.push({
      label: s.label,
      units: unitsInSlab.toDecimalPlaces(3).toNumber(),
      rate: s.ratePerUnit,
      amount: amt.toDecimalPlaces(2).toNumber(),
    });
  }

  const fixed = new Decimal(Math.max(0, params.fixedStandingCharge));
  const sub = energyTotal.add(fixed);
  const tax = sub.mul(Math.max(0, params.taxPct)).div(100);
  const total = sub.add(tax);
  const eff = params.unitsConsumed > 0 ? total.div(params.unitsConsumed).toDecimalPlaces(4).toNumber() : 0;

  return {
    ok: true,
    energyChargeTotal: energyTotal.toDecimalPlaces(2).toNumber(),
    taxAmount: tax.toDecimalPlaces(2).toNumber(),
    totalBill: total.toDecimalPlaces(2).toNumber(),
    effectiveUnitCost: eff,
    tierRows,
  };
}

// ============================================================================
// 1628 & 1629. Tariff Comparator & Time-of-Use Electricity Cost
// ============================================================================
export function calcTimeOfUseBill(params: {
  peakKwh: number;
  shoulderKwh: number;
  offPeakKwh: number;
  peakRate: number;
  shoulderRate: number;
  offPeakRate: number;
  fixedDailyCharge: number;
  days: number;
}): {totalKwh: number; energyCost: number; fixedCost: number; totalBill: number; avgRatePerKwh: number} {
  const totalKwh = Math.max(0, params.peakKwh) + Math.max(0, params.shoulderKwh) + Math.max(0, params.offPeakKwh);
  const eCost = new Decimal(Math.max(0, params.peakKwh))
    .mul(params.peakRate)
    .add(new Decimal(Math.max(0, params.shoulderKwh)).mul(params.shoulderRate))
    .add(new Decimal(Math.max(0, params.offPeakKwh)).mul(params.offPeakRate));
  const fixedCost = new Decimal(Math.max(0, params.fixedDailyCharge)).mul(Math.max(0, params.days));
  const totalBill = eCost.add(fixedCost);
  return {
    totalKwh: Number(totalKwh.toFixed(2)),
    energyCost: eCost.toDecimalPlaces(2).toNumber(),
    fixedCost: fixedCost.toDecimalPlaces(2).toNumber(),
    totalBill: totalBill.toDecimalPlaces(2).toNumber(),
    avgRatePerKwh: totalKwh > 0 ? totalBill.div(totalKwh).toDecimalPlaces(4).toNumber() : 0,
  };
}

// ============================================================================
// 1630. Appliance Energy Calculator
// ============================================================================
export function calcApplianceEnergy(params: {
  powerWatts: number;
  hoursPerDay: number;
  daysPerMonth?: number;
  tariffPerKwh: number;
}): {ok: boolean; error?: string; dailyKwh: number; monthlyKwh: number; annualKwh: number; monthlyCost: number; annualCost: number} {
  if (params.powerWatts < 0 || params.hoursPerDay < 0 || params.hoursPerDay > 24 || params.tariffPerKwh < 0) {
    return {ok: false, error: 'Check watts (>=0), hours/day (0–24), and tariff (>=0).', dailyKwh: 0, monthlyKwh: 0, annualKwh: 0, monthlyCost: 0, annualCost: 0};
  }
  const daysMo = params.daysPerMonth ?? 30;
  const daily = new Decimal(params.powerWatts).div(1000).mul(params.hoursPerDay);
  const monthly = daily.mul(daysMo);
  const annual = daily.mul(365);
  return {
    ok: true,
    dailyKwh: daily.toDecimalPlaces(3).toNumber(),
    monthlyKwh: monthly.toDecimalPlaces(2).toNumber(),
    annualKwh: annual.toDecimalPlaces(2).toNumber(),
    monthlyCost: monthly.mul(params.tariffPerKwh).toDecimalPlaces(2).toNumber(),
    annualCost: annual.mul(params.tariffPerKwh).toDecimalPlaces(2).toNumber(),
  };
}

// ============================================================================
// 1632–1636. Solar Engineering Estimators (Output, String, Battery, Inverter, Payback)
// ============================================================================
export function estimateSolarPvOutput(params: {
  systemKw: number;
  peakSunHoursPerDay: number;
  performanceRatio?: number;
}): {dailyKwh: number; monthlyKwh: number; annualKwh: number} {
  const pr = Math.max(0.4, Math.min(0.95, params.performanceRatio ?? 0.78));
  const daily = Math.max(0, params.systemKw) * Math.max(0, params.peakSunHoursPerDay) * pr;
  return {
    dailyKwh: Number(daily.toFixed(2)),
    monthlyKwh: Number((daily * 30).toFixed(1)),
    annualKwh: Number((daily * 365).toFixed(0)),
  };
}

export function calcSolarStringConfig(params: {
  panelVoc: number;
  panelVmp: number;
  panelIsc: number;
  panelImp: number;
  seriesCount: number;
  parallelStrings: number;
  inverterMaxVoc: number;
  inverterMpptMinV: number;
  inverterMpptMaxV: number;
  inverterMaxInputCurrent: number;
  coldTempVocFactor?: number;
}): {
  stringVocCold: number;
  stringVmp: number;
  arrayIsc: number;
  arrayImp: number;
  arrayPeakWatts: number;
  warnings: string[];
  withinLimits: boolean;
} {
  const cold = params.coldTempVocFactor ?? 1.12;
  const s = Math.max(1, Math.floor(params.seriesCount));
  const p = Math.max(1, Math.floor(params.parallelStrings));
  const stringVocCold = Number((params.panelVoc * s * cold).toFixed(1));
  const stringVmp = Number((params.panelVmp * s).toFixed(1));
  const arrayIsc = Number((params.panelIsc * p).toFixed(2));
  const arrayImp = Number((params.panelImp * p).toFixed(2));
  const arrayPeakWatts = Math.round(stringVmp * arrayImp);

  const warnings: string[] = [];
  if (stringVocCold > params.inverterMaxVoc) warnings.push(`Cold-adjusted Voc (${stringVocCold} V) exceeds inverter max Voc (${params.inverterMaxVoc} V)`);
  if (stringVmp < params.inverterMpptMinV) warnings.push(`String Vmp (${stringVmp} V) is below MPPT minimum (${params.inverterMpptMinV} V)`);
  if (stringVmp > params.inverterMpptMaxV) warnings.push(`String Vmp (${stringVmp} V) exceeds MPPT maximum (${params.inverterMpptMaxV} V)`);
  if (arrayIsc > params.inverterMaxInputCurrent) warnings.push(`Array Isc (${arrayIsc} A) exceeds inverter max input current (${params.inverterMaxInputCurrent} A)`);

  return {stringVocCold, stringVmp, arrayIsc, arrayImp, arrayPeakWatts, warnings, withinLimits: warnings.length === 0};
}

export function calcSolarBatteryBank(params: {
  dailyLoadKwh: number;
  daysAutonomy: number;
  depthOfDischargePct: number;
  systemVoltageV: 12 | 24 | 48;
  roundTripEfficiencyPct?: number;
}): {usableKwhRequired: number; grossKwhRequired: number; bankAmpHours: number} {
  const dod = Math.max(0.2, Math.min(1, (params.depthOfDischargePct || 80) / 100));
  const eff = Math.max(0.5, Math.min(1, (params.roundTripEfficiencyPct ?? 90) / 100));
  const usable = Math.max(0, params.dailyLoadKwh) * Math.max(0.1, params.daysAutonomy);
  const grossKwh = usable / (dod * eff);
  const bankAmpHours = (grossKwh * 1000) / params.systemVoltageV;
  return {
    usableKwhRequired: Number(usable.toFixed(2)),
    grossKwhRequired: Number(grossKwh.toFixed(2)),
    bankAmpHours: Number(bankAmpHours.toFixed(1)),
  };
}

export function calcSolarInverterSizing(params: {
  continuousLoadWatts: number;
  surgeLoadWatts: number;
  headroomPct?: number;
  powerFactor?: number;
}): {recommendedContinuousWatts: number; requiredSurgeWatts: number; recommendedKva: number} {
  const head = 1 + Math.max(0, params.headroomPct ?? 25) / 100;
  const pf = Math.max(0.5, Math.min(1, params.powerFactor ?? 0.85));
  const recommendedContinuousWatts = Math.ceil(Math.max(0, params.continuousLoadWatts) * head);
  const requiredSurgeWatts = Math.ceil(Math.max(0, params.continuousLoadWatts + params.surgeLoadWatts));
  const recommendedKva = Number((recommendedContinuousWatts / (1000 * pf)).toFixed(2));
  return {recommendedContinuousWatts, requiredSurgeWatts, recommendedKva};
}

export function calcSolarPayback(params: {
  netSystemCost: number;
  annualElectricitySavings: number;
  annualMaintenanceCost: number;
}): {netAnnualBenefit: number; simplePaybackYears: number | null; fiveYearNet: number; tenYearNet: number} {
  const netAnnual = params.annualElectricitySavings - params.annualMaintenanceCost;
  const payback = netAnnual > 0 ? Number((params.netSystemCost / netAnnual).toFixed(2)) : null;
  return {
    netAnnualBenefit: Number(netAnnual.toFixed(2)),
    simplePaybackYears: payback,
    fiveYearNet: Number((netAnnual * 5 - params.netSystemCost).toFixed(2)),
    tenYearNet: Number((netAnnual * 10 - params.netSystemCost).toFixed(2)),
  };
}

// ============================================================================
// 1638 & 1639 & 1641 & 1642 & 1643. Generator, Power Factor, 3-Phase & Carbon
// ============================================================================
export function calcGeneratorFuelAndRuntime(params: {
  tankLitres: number;
  reservePct: number;
  burnRateLitresPerHr: number;
}): {usableLitres: number; runtimeHours: number} {
  const usable = Math.max(0, params.tankLitres) * (1 - Math.max(0, Math.min(90, params.reservePct)) / 100);
  const runtime = params.burnRateLitresPerHr > 0 ? usable / params.burnRateLitresPerHr : 0;
  return {usableLitres: Number(usable.toFixed(2)), runtimeHours: Number(runtime.toFixed(2))};
}

export function calcPowerFactorValues(params: {
  realPowerKw: number;
  powerFactor: number;
  mode: 'lagging' | 'leading';
}): {ok: boolean; error?: string; apparentKva: number; reactiveKvar: number; phaseAngleDeg: number} {
  if (!Number.isFinite(params.realPowerKw) || params.realPowerKw < 0 || !Number.isFinite(params.powerFactor) || params.powerFactor <= 0 || params.powerFactor > 1) {
    return {ok: false, error: 'Real power kW >= 0 and Power Factor in (0, 1] are required.', apparentKva: 0, reactiveKvar: 0, phaseAngleDeg: 0};
  }
  const apparentKva = params.realPowerKw / params.powerFactor;
  const thetaRad = Math.acos(params.powerFactor);
  const qMag = apparentKva * Math.sin(thetaRad);
  const reactiveKvar = params.mode === 'leading' ? -qMag : qMag;
  const phaseAngleDeg = (thetaRad * 180) / Math.PI * (params.mode === 'leading' ? -1 : 1);
  return {
    ok: true,
    apparentKva: Number(apparentKva.toFixed(3)),
    reactiveKvar: Number(reactiveKvar.toFixed(3)),
    phaseAngleDeg: Number(phaseAngleDeg.toFixed(2)),
  };
}

export function calcThreePhasePower(params: {
  lineVoltageV: number;
  lineCurrentA: number;
  powerFactor: number;
}): {ok: boolean; error?: string; realPowerKw: number; apparentPowerKva: number; reactivePowerKvar: number} {
  if (params.lineVoltageV <= 0 || params.lineCurrentA < 0 || params.powerFactor <= 0 || params.powerFactor > 1) {
    return {ok: false, error: 'Line voltage > 0, current >= 0, and PF in (0, 1] required.', realPowerKw: 0, apparentPowerKva: 0, reactivePowerKvar: 0};
  }
  const sKva = (Math.sqrt(3) * params.lineVoltageV * params.lineCurrentA) / 1000;
  const pKw = sKva * params.powerFactor;
  const qKvar = Math.sqrt(Math.max(0, sKva * sKva - pKw * pKw));
  return {
    ok: true,
    realPowerKw: Number(pKw.toFixed(3)),
    apparentPowerKva: Number(sKva.toFixed(3)),
    reactivePowerKvar: Number(qKvar.toFixed(3)),
  };
}

export function calcElectricityEmissions(kwh: number, gridFactorKgCo2ePerKwh: number): {kgCo2e: number; metricTonnesCo2e: number} {
  const kg = Math.max(0, kwh) * Math.max(0, gridFactorKgCo2ePerKwh);
  return {kgCo2e: Number(kg.toFixed(2)), metricTonnesCo2e: Number((kg / 1000).toFixed(4))};
}
