import Decimal from 'decimal.js';

export function calcFishStocking(params: {
  mode: 'area' | 'volume';
  dimensionValue: number; // m² if area, m³ if volume
  stockingDensity: number; // fish per m² or per m³
  survivalBufferPct: number;
}) {
  const baseQty = new Decimal(Math.max(0, params.dimensionValue || 0)).mul(
    Math.max(0, params.stockingDensity || 0)
  );
  const bufferedQty = baseQty.mul(new Decimal(1).plus(new Decimal(Math.max(0, params.survivalBufferPct || 0)).div(100)));
  return {
    baseFishCount: Math.round(baseQty.toNumber()),
    bufferedFishCount: Math.round(bufferedQty.toNumber()),
  };
}

export function calcFishPopulationBalance(stocked: number, added: number, harvested: number, mortality: number) {
  const totalIn = Math.max(0, stocked) + Math.max(0, added);
  const totalOut = Math.max(0, harvested) + Math.max(0, mortality);
  if (stocked < 0 || added < 0 || harvested < 0 || mortality < 0) {
    return {valid: false, balance: 0, error: 'Stock counts cannot be negative.'};
  }
  if (totalOut > totalIn) {
    return {
      valid: false,
      balance: totalIn - totalOut,
      error: `Harvest + mortality (${totalOut}) exceeds available stocked count (${totalIn}).`,
    };
  }
  return {valid: true, balance: totalIn - totalOut, error: null as string | null};
}

export function calcFishGrowthRate(initialWeightG: number, finalWeightG: number, days: number) {
  if (days <= 0 || initialWeightG <= 0 || finalWeightG <= 0) {
    return {valid: false, totalGainG: 0, adgGPerDay: 0, sgrPctPerDay: 0};
  }
  const totalGainG = Number((finalWeightG - initialWeightG).toFixed(2));
  const adgGPerDay = Number(((finalWeightG - initialWeightG) / days).toFixed(3));
  const sgrPctPerDay = Number((((Math.log(finalWeightG) - Math.log(initialWeightG)) / days) * 100).toFixed(3));
  return {valid: true, totalGainG, adgGPerDay, sgrPctPerDay};
}

export function calcFeedRequirement(standingBiomassKg: number, feedingRatePct: number, days: number) {
  const dailyKg = new Decimal(Math.max(0, standingBiomassKg || 0)).mul(Math.max(0, feedingRatePct || 0)).div(100);
  const periodKg = dailyKg.mul(Math.max(0, days || 0));
  return {
    dailyFeedKg: Number(dailyKg.toFixed(2)),
    periodFeedKg: Number(periodKg.toFixed(2)),
  };
}

export function calcFcr(feedConsumedKg: number, initialBiomassKg: number, finalBiomassKg: number) {
  const netGainKg = finalBiomassKg - initialBiomassKg;
  if (netGainKg <= 0 || feedConsumedKg < 0) {
    return {valid: false, netGainKg: Number(netGainKg.toFixed(2)), fcr: 0, feedEfficiencyPct: 0};
  }
  const fcr = Number((feedConsumedKg / netGainKg).toFixed(3));
  const feedEfficiencyPct = feedConsumedKg > 0 ? Number(((netGainKg / feedConsumedKg) * 100).toFixed(1)) : 0;
  return {valid: true, netGainKg: Number(netGainKg.toFixed(2)), fcr, feedEfficiencyPct};
}

export function calcHarvestEstimate(populationCount: number, avgWeightG: number, survivalPct: number) {
  const surviving = Math.max(0, populationCount) * (Math.min(100, Math.max(0, survivalPct)) / 100);
  const totalKg = (surviving * Math.max(0, avgWeightG)) / 1000;
  return {
    survivingCount: Math.round(surviving),
    estimatedKg: Number(totalKg.toFixed(2)),
    estimatedTonnes: Number((totalKg / 1000).toFixed(3)),
  };
}

export function calcPondVolume(params: {
  shape: 'rectangular' | 'circular' | 'trapezoidal';
  lengthM: number;
  widthM: number;
  bottomLengthM?: number;
  bottomWidthM?: number;
  radiusM?: number;
  depthM: number;
}) {
  const d = Math.max(0, params.depthM || 0);
  let volumeM3 = 0;
  let surfaceAreaM2 = 0;
  if (params.shape === 'rectangular') {
    surfaceAreaM2 = Math.max(0, params.lengthM) * Math.max(0, params.widthM);
    volumeM3 = surfaceAreaM2 * d;
  } else if (params.shape === 'circular') {
    const r = Math.max(0, params.radiusM || 0);
    surfaceAreaM2 = Math.PI * r * r;
    volumeM3 = surfaceAreaM2 * d;
  } else {
    const a1 = Math.max(0, params.lengthM) * Math.max(0, params.widthM);
    const a2 = Math.max(0, params.bottomLengthM ?? params.lengthM) * Math.max(0, params.bottomWidthM ?? params.widthM);
    surfaceAreaM2 = a1;
    volumeM3 = ((a1 + a2 + Math.sqrt(a1 * a2)) / 3) * d;
  }
  return {
    surfaceAreaM2: Number(surfaceAreaM2.toFixed(2)),
    volumeM3: Number(volumeM3.toFixed(2)),
    volumeLitres: Math.round(volumeM3 * 1000),
  };
}

export function calcWaterExchange(pondVolumeM3: number, exchangePct: number, pumpFlowM3PerHr = 0) {
  const volM3 = Math.max(0, pondVolumeM3) * (Math.min(100, Math.max(0, exchangePct)) / 100);
  const pumpHours = pumpFlowM3PerHr > 0 ? volM3 / pumpFlowM3PerHr : 0;
  return {
    exchangeVolumeM3: Number(volM3.toFixed(2)),
    exchangeLitres: Math.round(volM3 * 1000),
    pumpHours: Number(pumpHours.toFixed(2)),
  };
}

export function analyseWaterQualitySeries(
  readings: Array<{label: string; value: number}>,
  minThreshold: number,
  maxThreshold: number
) {
  if (!readings.length) {
    return {count: 0, min: 0, max: 0, avg: 0, outOfRangeCount: 0, evaluated: [] as Array<{label: string; value: number; inRange: boolean}>};
  }
  const vals = readings.map((r) => r.value);
  const sum = vals.reduce((a, b) => a + b, 0);
  const evaluated = readings.map((r) => ({
    ...r,
    inRange: r.value >= minThreshold && r.value <= maxThreshold,
  }));
  return {
    count: readings.length,
    min: Number(Math.min(...vals).toFixed(2)),
    max: Number(Math.max(...vals).toFixed(2)),
    avg: Number((sum / readings.length).toFixed(2)),
    outOfRangeCount: evaluated.filter((e) => !e.inRange).length,
    evaluated,
  };
}

export function calcAerationPlan(units: number, kwPerUnit: number, hoursPerDay: number, days: number, ratePerKwh: number) {
  const dailyKwh = new Decimal(Math.max(0, units)).mul(Math.max(0, kwPerUnit)).mul(Math.max(0, hoursPerDay));
  const totalKwh = dailyKwh.mul(Math.max(0, days));
  const totalCost = totalKwh.mul(Math.max(0, ratePerKwh));
  return {
    dailyKwh: Number(dailyKwh.toFixed(2)),
    totalKwh: Number(totalKwh.toFixed(2)),
    totalCost: Number(totalCost.toFixed(2)),
  };
}

export function calcFisheriesProfit(params: {
  fingerlingsCost: number;
  feedCost: number;
  labourCost: number;
  energyCost: number;
  equipmentCost: number;
  transportOtherCost: number;
  harvestedKg: number;
  salePricePerKg: number;
}) {
  const totalCost = new Decimal(Math.max(0, params.fingerlingsCost))
    .plus(Math.max(0, params.feedCost))
    .plus(Math.max(0, params.labourCost))
    .plus(Math.max(0, params.energyCost))
    .plus(Math.max(0, params.equipmentCost))
    .plus(Math.max(0, params.transportOtherCost));
  const totalRevenue = new Decimal(Math.max(0, params.harvestedKg)).mul(Math.max(0, params.salePricePerKg));
  const netProfit = totalRevenue.minus(totalCost);
  const marginPct = totalRevenue.gt(0) ? netProfit.div(totalRevenue).mul(100) : new Decimal(0);
  const breakEvenPricePerKg = params.harvestedKg > 0 ? totalCost.div(params.harvestedKg) : new Decimal(0);

  return {
    totalCost: Number(totalCost.toFixed(2)),
    totalRevenue: Number(totalRevenue.toFixed(2)),
    netProfit: Number(netProfit.toFixed(2)),
    marginPct: Number(marginPct.toFixed(1)),
    breakEvenPricePerKg: Number(breakEvenPricePerKg.toFixed(2)),
  };
}
