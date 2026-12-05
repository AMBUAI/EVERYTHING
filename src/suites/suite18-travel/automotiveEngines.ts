import Decimal from 'decimal.js';

export type EconomyUnit = 'km_l' | 'l_100km' | 'mpg_us' | 'mpg_uk';

export function calcFuelEconomy(params: {
  distance: number;
  distanceUnit: 'km' | 'mi';
  fuelConsumed: number;
  fuelUnit: 'l' | 'gal_us' | 'gal_uk';
}):
  | {ok: true; kmPerL: number; lPer100km: number; mpgUs: number; mpgUk: number}
  | {ok: false; error: string} {
  const {distance, distanceUnit, fuelConsumed, fuelUnit} = params;
  if (!Number.isFinite(distance) || distance <= 0 || !Number.isFinite(fuelConsumed) || fuelConsumed <= 0) {
    return {ok: false, error: 'Distance and fuel consumed must both be positive.'};
  }
  const distKm = distanceUnit === 'km' ? distance : distance * 1.609344;
  const fuelL = fuelUnit === 'l' ? fuelConsumed : fuelUnit === 'gal_us' ? fuelConsumed * 3.785411784 : fuelConsumed * 4.54609;

  const kmPerL = distKm / fuelL;
  const lPer100km = (fuelL / distKm) * 100;
  const mpgUs = kmPerL * (3.785411784 / 1.609344);
  const mpgUk = kmPerL * (4.54609 / 1.609344);

  return {
    ok: true,
    kmPerL: Number(kmPerL.toFixed(2)),
    lPer100km: Number(lPer100km.toFixed(2)),
    mpgUs: Number(mpgUs.toFixed(2)),
    mpgUk: Number(mpgUk.toFixed(2)),
  };
}

export function economyToLPer100Km(value: number, unit: EconomyUnit): number | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  switch (unit) {
    case 'l_100km': return value;
    case 'km_l': return 100 / value;
    case 'mpg_us': return 235.214583 / value;
    case 'mpg_uk': return 282.480936 / value;
  }
}

export function calcFuelCostPerKm(params: {
  fuelPricePerLitre: string;
  economyValue: number;
  economyUnit: EconomyUnit;
  customDistanceKm?: number;
}):
  | {
      ok: true;
      lPer100Km: number;
      costPerKm: string;
      projections: Array<{km: number; cost: string}>;
    }
  | {ok: false; error: string} {
  const l100 = economyToLPer100Km(params.economyValue, params.economyUnit);
  const price = new Decimal(params.fuelPricePerLitre || '0');
  if (l100 === null || price.lte(0)) {
    return {ok: false, error: 'Fuel price and vehicle economy must be positive.'};
  }
  const costPerKmDec = price.mul(l100).div(100);
  const dists = [10, 50, 100, 500];
  if (params.customDistanceKm && params.customDistanceKm > 0 && !dists.includes(params.customDistanceKm)) {
    dists.push(params.customDistanceKm);
  }
  return {
    ok: true,
    lPer100Km: Number(l100.toFixed(2)),
    costPerKm: costPerKmDec.toFixed(4),
    projections: dists.map((km) => ({km, cost: costPerKmDec.mul(km).toFixed(2)})),
  };
}

export function calcVehicleTripCost(params: {
  oneWayDistanceKm: number;
  returnTrip: boolean;
  economyValue: number;
  economyUnit: EconomyUnit;
  fuelPricePerLitre: string;
  tolls: string;
  parking: string;
  otherExpenses: string;
  passengers: number;
}):
  | {
      ok: true;
      totalDistanceKm: number;
      fuelLitres: number;
      fuelCost: string;
      extrasCost: string;
      totalCost: string;
      perPersonCost: string;
    }
  | {ok: false; error: string} {
  const l100 = economyToLPer100Km(params.economyValue, params.economyUnit);
  if (l100 === null || params.oneWayDistanceKm <= 0 || params.passengers < 1) {
    return {ok: false, error: 'Distance, fuel economy, and passenger count (>=1) must be positive.'};
  }
  const totalDist = params.returnTrip ? params.oneWayDistanceKm * 2 : params.oneWayDistanceKm;
  const fuelLitres = (totalDist / 100) * l100;
  const fuelCost = new Decimal(params.fuelPricePerLitre || '0').mul(fuelLitres);
  const extras = new Decimal(params.tolls || '0')
    .plus(new Decimal(params.parking || '0'))
    .plus(new Decimal(params.otherExpenses || '0'));
  const totalCost = fuelCost.plus(extras);
  const perPerson = totalCost.div(Math.floor(params.passengers));
  return {
    ok: true,
    totalDistanceKm: Number(totalDist.toFixed(1)),
    fuelLitres: Number(fuelLitres.toFixed(2)),
    fuelCost: fuelCost.toFixed(2),
    extrasCost: extras.toFixed(2),
    totalCost: totalCost.toFixed(2),
    perPersonCost: perPerson.toFixed(2),
  };
}

export function evaluateMaintenanceReminderStatus(params: {
  dueDateYmd?: string;
  dueOdometer?: number;
  currentOdometer?: number;
  warningDaysThreshold: number;
  warningKmThreshold: number;
  referenceDateYmd: string;
}): {status: 'Overdue' | 'Due Soon' | 'Upcoming'; daysDelta: number | null; kmDelta: number | null} {
  let daysDelta: number | null = null;
  let kmDelta: number | null = null;
  let overdue = false;
  let dueSoon = false;

  if (params.dueDateYmd && /^\d{4}-\d{2}-\d{2}$/.test(params.dueDateYmd)) {
    const dueMs = new Date(`${params.dueDateYmd}T00:00:00Z`).getTime();
    const refMs = new Date(`${params.referenceDateYmd}T00:00:00Z`).getTime();
    daysDelta = Math.round((dueMs - refMs) / 86400000);
    if (daysDelta < 0) overdue = true;
    else if (daysDelta <= params.warningDaysThreshold) dueSoon = true;
  }

  if (params.dueOdometer !== undefined && params.currentOdometer !== undefined && params.dueOdometer > 0) {
    kmDelta = params.dueOdometer - params.currentOdometer;
    if (kmDelta <= 0) overdue = true;
    else if (kmDelta <= params.warningKmThreshold) dueSoon = true;
  }

  return {
    status: overdue ? 'Overdue' : dueSoon ? 'Due Soon' : 'Upcoming',
    daysDelta,
    kmDelta,
  };
}

export function evaluateExpiryStatus(expiryYmd: string, referenceYmd: string, thresholdDays = 30):
  | {ok: true; daysRemaining: number; status: 'Expired' | 'Expiring Soon' | 'Active'}
  | {ok: false; error: string} {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryYmd) || !/^\d{4}-\d{2}-\d{2}$/.test(referenceYmd)) {
    return {ok: false, error: 'Dates must be in YYYY-MM-DD format.'};
  }
  const expMs = new Date(`${expiryYmd}T00:00:00Z`).getTime();
  const refMs = new Date(`${referenceYmd}T00:00:00Z`).getTime();
  const daysRemaining = Math.round((expMs - refMs) / 86400000);
  const status = daysRemaining < 0 ? 'Expired' : daysRemaining <= thresholdDays ? 'Expiring Soon' : 'Active';
  return {ok: true, daysRemaining, status};
}

const SPEED_RATINGS: Record<string, string> = {
  J: '100 km/h (62 mph)',
  K: '110 km/h (68 mph)',
  L: '120 km/h (75 mph)',
  M: '130 km/h (81 mph)',
  N: '140 km/h (87 mph)',
  P: '150 km/h (93 mph)',
  Q: '160 km/h (99 mph)',
  R: '170 km/h (106 mph)',
  S: '180 km/h (112 mph)',
  T: '190 km/h (118 mph)',
  U: '200 km/h (124 mph)',
  H: '210 km/h (130 mph)',
  V: '240 km/h (149 mph)',
  W: '270 km/h (168 mph)',
  Y: '300 km/h (186 mph)',
  ZR: '240+ km/h (149+ mph)',
};

const LOAD_INDEX_KG: Record<number, number> = {
  70: 335, 75: 387, 80: 450, 82: 475, 84: 500, 85: 515, 86: 530, 87: 545, 88: 560, 89: 580,
  90: 600, 91: 615, 92: 630, 93: 650, 94: 670, 95: 690, 96: 710, 97: 730, 98: 750, 99: 775,
  100: 800, 101: 825, 102: 850, 103: 875, 104: 900, 105: 925, 106: 950, 107: 975, 108: 1000,
  110: 1060, 112: 1120, 115: 1215, 118: 1320, 120: 1400, 121: 1450,
};

export function parseTyreSizeNotation(raw: string):
  | {
      ok: true;
      prefix: string;
      widthMm: number;
      aspectRatioPct: number;
      construction: string;
      rimInches: number;
      sidewallMm: number;
      overallDiameterMm: number;
      circumferenceMm: number;
      loadIndex?: number;
      loadMaxKg?: number;
      speedRating?: string;
      speedLimit?: string;
    }
  | {ok: false; error: string} {
  const m = raw.trim().toUpperCase().match(/^(P|LT|ST|C)?\s*(\d{3})\/(\d{2})\s*(ZR|R|D|B)\s*(\d{2}(?:\.\d)?)(?:\s+(\d{2,3})(?:\/\d{2,3})?\s*([A-Z]{1,2}))?$/);
  if (!m) {
    return {ok: false, error: 'Use ISO metric tyre notation such as 205/55R16 91V or LT265/70R17 121S.'};
  }
  const widthMm = Number(m[2]);
  const aspectRatioPct = Number(m[3]);
  const constrCode = m[4];
  const rimInches = Number(m[5]);
  const loadIndex = m[6] ? Number(m[6]) : undefined;
  const speedRating = m[7] || (constrCode === 'ZR' ? 'ZR' : undefined);

  const sidewallMm = (widthMm * aspectRatioPct) / 100;
  const overallDiameterMm = rimInches * 25.4 + 2 * sidewallMm;
  const circumferenceMm = Math.PI * overallDiameterMm;
  const construction = constrCode === 'R' || constrCode === 'ZR'
    ? 'Radial (R)'
    : constrCode === 'B'
      ? 'Bias-Belted (B)'
      : 'Diagonal / Bias-Ply (D)';

  return {
    ok: true,
    prefix: m[1] || 'Standard Euro/Metric',
    widthMm,
    aspectRatioPct,
    construction,
    rimInches,
    sidewallMm: Number(sidewallMm.toFixed(1)),
    overallDiameterMm: Number(overallDiameterMm.toFixed(1)),
    circumferenceMm: Number(circumferenceMm.toFixed(1)),
    loadIndex,
    loadMaxKg: loadIndex ? LOAD_INDEX_KG[loadIndex] : undefined,
    speedRating,
    speedLimit: speedRating ? SPEED_RATINGS[speedRating] : undefined,
  };
}

export type PressureUnit = 'psi' | 'bar' | 'kpa' | 'kgf_cm2';

export function convertTyrePressure(value: number, from: PressureUnit):
  | {ok: true; psi: number; bar: number; kpa: number; kgfCm2: number}
  | {ok: false; error: string} {
  if (!Number.isFinite(value) || value < 0) return {ok: false, error: 'Pressure must be non-negative.'};
  let kpa = value;
  if (from === 'psi') kpa = value * 6.894757293;
  else if (from === 'bar') kpa = value * 100;
  else if (from === 'kgf_cm2') kpa = value * 98.0665;

  return {
    ok: true,
    psi: Number((kpa / 6.894757293).toFixed(2)),
    bar: Number((kpa / 100).toFixed(3)),
    kpa: Number(kpa.toFixed(1)),
    kgfCm2: Number((kpa / 98.0665).toFixed(3)),
  };
}

export function calcVehicleLoan(params: {
  vehiclePrice: string;
  downPayment: string;
  annualInterestPct: number;
  durationMonths: number;
  additionalFees: string;
  rollFeesIntoLoan: boolean;
}):
  | {
      ok: true;
      principalFinanced: string;
      monthlyPayment: string;
      totalLoanPayments: string;
      totalInterest: string;
      totalAllInCost: string;
    }
  | {ok: false; error: string} {
  const price = new Decimal(params.vehiclePrice || '0');
  const down = new Decimal(params.downPayment || '0');
  const fees = new Decimal(params.additionalFees || '0');
  const n = Math.floor(params.durationMonths);
  if (price.lte(0) || down.lt(0) || down.gt(price) || fees.lt(0) || params.annualInterestPct < 0 || n < 1) {
    return {ok: false, error: 'Provide valid price, down payment <= price, rate >= 0, and months >= 1.'};
  }
  const principal = price.minus(down).plus(params.rollFeesIntoLoan ? fees : 0);
  const r = params.annualInterestPct / 100 / 12;
  const pmtNum = r === 0
    ? principal.div(n).toNumber()
    : (principal.toNumber() * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  const pmtDec = new Decimal(pmtNum.toFixed(2));
  const totalPayments = pmtDec.mul(n);
  const totalInterest = Decimal.max(0, totalPayments.minus(principal));
  const totalAllIn = down.plus(totalPayments).plus(params.rollFeesIntoLoan ? 0 : fees);

  return {
    ok: true,
    principalFinanced: principal.toFixed(2),
    monthlyPayment: pmtDec.toFixed(2),
    totalLoanPayments: totalPayments.toFixed(2),
    totalInterest: totalInterest.toFixed(2),
    totalAllInCost: totalAllIn.toFixed(2),
  };
}

export function calcVehicleDepreciation(params: {
  initialValue: string;
  method: 'straight_line' | 'reducing_balance';
  annualRatePct: number;
  years: number;
}):
  | {ok: true; schedule: Array<{year: number; startValue: string; depreciation: string; endValue: string}>}
  | {ok: false; error: string} {
  const init = new Decimal(params.initialValue || '0');
  const years = Math.floor(params.years);
  if (init.lte(0) || params.annualRatePct <= 0 || params.annualRatePct >= 100 || years < 1 || years > 30) {
    return {ok: false, error: 'Value must be > 0, rate between 0 and 100%, and years 1–30.'};
  }
  const rate = new Decimal(params.annualRatePct).div(100);
  const rows: Array<{year: number; startValue: string; depreciation: string; endValue: string}> = [];
  let cur = init;

  for (let y = 1; y <= years; y++) {
    const dep = params.method === 'straight_line'
      ? Decimal.min(cur, init.mul(rate))
      : cur.mul(rate);
    const next = Decimal.max(0, cur.minus(dep));
    rows.push({
      year: y,
      startValue: cur.toFixed(2),
      depreciation: dep.toFixed(2),
      endValue: next.toFixed(2),
    });
    cur = next;
  }
  return {ok: true, schedule: rows};
}

export function analyzeOdometerReadings(
  entries: Array<{id: string; dateYmd: string; reading: number; note?: string}>,
) {
  const sortedAsc = [...entries].sort((a, b) => a.dateYmd.localeCompare(b.dateYmd));
  return sortedAsc.map((e, i) => {
    const prev = i > 0 ? sortedAsc[i - 1] : null;
    const delta = prev ? e.reading - prev.reading : 0;
    return {
      ...e,
      deltaSincePrev: prev ? Number(delta.toFixed(1)) : null,
      suspiciousDecrease: prev !== null && e.reading < prev.reading,
    };
  });
}

export function calcParkingFee(params: {
  durationMinutes: number;
  graceMinutes: number;
  incrementMinutes: number;
  ratePerIncrement: string;
  dailyMax: string;
}):
  | {ok: true; billableMinutes: number; incrementsCharged: number; totalFee: string; cappedDaysApplied: boolean}
  | {ok: false; error: string} {
  const {durationMinutes, graceMinutes, incrementMinutes, ratePerIncrement, dailyMax} = params;
  if (durationMinutes < 0 || graceMinutes < 0 || incrementMinutes <= 0) {
    return {ok: false, error: 'Duration (>=0), grace (>=0), and billing increment (>0) must be valid.'};
  }
  if (durationMinutes <= graceMinutes) {
    return {ok: true, billableMinutes: 0, incrementsCharged: 0, totalFee: '0.00', cappedDaysApplied: false};
  }
  const incRate = new Decimal(ratePerIncrement || '0');
  const maxDay = new Decimal(dailyMax || '0');
  const fullDays = Math.floor(durationMinutes / 1440);
  const remMinutes = durationMinutes % 1440;

  let remInc = Math.ceil(remMinutes / incrementMinutes);
  let remFee = incRate.mul(remInc);
  let capped = false;
  if (maxDay.gt(0) && remFee.gt(maxDay)) {
    remFee = maxDay;
    capped = true;
  }
  const dayFee = maxDay.gt(0) ? maxDay : incRate.mul(Math.ceil(1440 / incrementMinutes));
  const totalFee = dayFee.mul(fullDays).plus(remFee);
  if (fullDays > 0 && maxDay.gt(0)) capped = true;

  return {
    ok: true,
    billableMinutes: durationMinutes,
    incrementsCharged: Math.ceil(durationMinutes / incrementMinutes),
    totalFee: totalFee.toFixed(2),
    cappedDaysApplied: capped,
  };
}

export function splitTransportFare(params: {
  mode: 'equal' | 'custom_allocation';
  sharedTotal: string;
  participants: Array<{id: string; name: string; individualFare: string; shareWeight: number}>;
}):
  | {ok: true; grandTotal: string; shares: Array<{id: string; name: string; amount: string}>}
  | {ok: false; error: string} {
  if (!params.participants.length) return {ok: false, error: 'Add at least one passenger.'};
  const sharedCents = Math.round(new Decimal(params.sharedTotal || '0').mul(100).toNumber());
  const indCents = params.participants.map((p) => Math.round(new Decimal(p.individualFare || '0').mul(100).toNumber()));
  const totalWeight = params.participants.reduce((s, p) => s + (params.mode === 'equal' ? 1 : Math.max(0, p.shareWeight)), 0);
  if (totalWeight <= 0 && sharedCents > 0) return {ok: false, error: 'Total allocation weight must be > 0.'};

  const sharedAlloc = params.participants.map((p) => {
    const w = params.mode === 'equal' ? 1 : Math.max(0, p.shareWeight);
    return totalWeight > 0 ? Math.floor((sharedCents * w) / totalWeight) : 0;
  });
  let rem = sharedCents - sharedAlloc.reduce((a, b) => a + b, 0);
  for (let i = 0; i < sharedAlloc.length && rem > 0; i++) {
    sharedAlloc[i]++;
    rem--;
  }

  let grandCents = 0;
  const shares = params.participants.map((p, i) => {
    const cents = indCents[i] + sharedAlloc[i];
    grandCents += cents;
    return {id: p.id, name: p.name, amount: (cents / 100).toFixed(2)};
  });
  return {ok: true, grandTotal: (grandCents / 100).toFixed(2), shares};
}

export function calcEvRange(params: {
  batteryCapacityKwh: number;
  socPct: number;
  consumptionKwhPer100Km: number;
}):
  | {ok: true; usableKwh: number; estimatedKm: number; estimatedMiles: number}
  | {ok: false; error: string} {
  const {batteryCapacityKwh, socPct, consumptionKwhPer100Km} = params;
  if (batteryCapacityKwh <= 0 || socPct < 0 || socPct > 100 || consumptionKwhPer100Km <= 0) {
    return {ok: false, error: 'Battery capacity (>0), SoC (0–100%), and consumption (>0) must be valid.'};
  }
  const usableKwh = batteryCapacityKwh * (socPct / 100);
  const estimatedKm = (usableKwh / consumptionKwhPer100Km) * 100;
  return {
    ok: true,
    usableKwh: Number(usableKwh.toFixed(2)),
    estimatedKm: Number(estimatedKm.toFixed(1)),
    estimatedMiles: Number((estimatedKm * 0.621371).toFixed(1)),
  };
}

export function calcEvChargingCost(params: {
  energyAddedKwh: number;
  electricityPricePerKwh: string;
  efficiencyPct: number;
  sessionFee: string;
}):
  | {ok: true; energyDrawnFromGridKwh: number; energyCost: string; totalCost: string}
  | {ok: false; error: string} {
  if (params.energyAddedKwh < 0 || params.efficiencyPct <= 0 || params.efficiencyPct > 100) {
    return {ok: false, error: 'Energy must be >= 0 and charging efficiency between 1–100%.'};
  }
  const drawn = params.energyAddedKwh / (params.efficiencyPct / 100);
  const energyCost = new Decimal(params.electricityPricePerKwh || '0').mul(drawn);
  const totalCost = energyCost.plus(new Decimal(params.sessionFee || '0'));
  return {
    ok: true,
    energyDrawnFromGridKwh: Number(drawn.toFixed(2)),
    energyCost: energyCost.toFixed(2),
    totalCost: totalCost.toFixed(2),
  };
}

export function calcEvChargingTime(params: {
  currentPct: number;
  targetPct: number;
  batteryCapacityKwh: number;
  chargerPowerKw: number;
  efficiencyPct: number;
}):
  | {ok: true; energyNeededKwh: number; gridKwh: number; hours: number; formattedDuration: string; includesHighSocTaperNote: boolean}
  | {ok: false; error: string} {
  const {currentPct, targetPct, batteryCapacityKwh, chargerPowerKw, efficiencyPct} = params;
  if (currentPct < 0 || targetPct > 100 || targetPct <= currentPct || batteryCapacityKwh <= 0 || chargerPowerKw <= 0 || efficiencyPct <= 0 || efficiencyPct > 100) {
    return {ok: false, error: 'Target % must exceed current %, with positive capacity, charger kW, and efficiency (1–100%).'};
  }
  const energyNeededKwh = batteryCapacityKwh * ((targetPct - currentPct) / 100);
  const gridKwh = energyNeededKwh / (efficiencyPct / 100);
  const hours = gridKwh / chargerPowerKw;
  const totalMins = Math.round(hours * 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return {
    ok: true,
    energyNeededKwh: Number(energyNeededKwh.toFixed(2)),
    gridKwh: Number(gridKwh.toFixed(2)),
    hours: Number(hours.toFixed(2)),
    formattedDuration: `${h}h ${m}m`,
    includesHighSocTaperNote: targetPct > 80,
  };
}

export function calcVehicleEmissions(distanceKm: number, gCo2PerKm: number):
  | {ok: true; kgCo2e: number; tonnesCo2e: number}
  | {ok: false; error: string} {
  if (!Number.isFinite(distanceKm) || distanceKm < 0 || !Number.isFinite(gCo2PerKm) || gCo2PerKm < 0) {
    return {ok: false, error: 'Distance and emission factor must be non-negative.'};
  }
  const kg = (distanceKm * gCo2PerKm) / 1000;
  return {
    ok: true,
    kgCo2e: Number(kg.toFixed(2)),
    tonnesCo2e: Number((kg / 1000).toFixed(4)),
  };
}

export function calcVehicleOwnershipCost(params: {
  purchasePrice: string;
  financingInterest: string;
  annualFuelOrElec: string;
  annualMaintenance: string;
  annualInsurance: string;
  annualRegistrationAndOther: string;
  resaleEstimate: string;
  years: number;
}):
  | {ok: true; grossOutflow: string; netOwnershipCost: string; annualAverageCost: string; monthlyAverageCost: string}
  | {ok: false; error: string} {
  const y = Math.floor(params.years);
  if (y < 1) return {ok: false, error: 'Ownership period must be at least 1 year.'};
  const upfrontPlusFin = new Decimal(params.purchasePrice || '0').plus(new Decimal(params.financingInterest || '0'));
  const annualOps = new Decimal(params.annualFuelOrElec || '0')
    .plus(new Decimal(params.annualMaintenance || '0'))
    .plus(new Decimal(params.annualInsurance || '0'))
    .plus(new Decimal(params.annualRegistrationAndOther || '0'));
  const grossOutflow = upfrontPlusFin.plus(annualOps.mul(y));
  const netOwnershipCost = grossOutflow.minus(new Decimal(params.resaleEstimate || '0'));
  return {
    ok: true,
    grossOutflow: grossOutflow.toFixed(2),
    netOwnershipCost: netOwnershipCost.toFixed(2),
    annualAverageCost: netOwnershipCost.div(y).toFixed(2),
    monthlyAverageCost: netOwnershipCost.div(y * 12).toFixed(2),
  };
}
