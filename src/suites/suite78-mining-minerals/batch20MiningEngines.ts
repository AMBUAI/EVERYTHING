import Decimal from 'decimal.js';

Decimal.set({precision: 24});

export type OreContentUnit = 'g' | 'kg' | 't' | 'oz_troy';
export type OreMassUnit = 'kg' | 't' | 'lb' | 'st';

const CONTENT_TO_GRAMS: Record<OreContentUnit, number> = {
  g: 1,
  kg: 1000,
  t: 1_000_000,
  oz_troy: 31.1034768,
};

const MASS_TO_TONNES: Record<OreMassUnit, number> = {
  kg: 0.001,
  t: 1,
  lb: 0.00045359237,
  st: 0.90718474,
};

export interface OreGradeResult {
  valid: boolean;
  error?: string;
  pct: string;
  ppmGPerT: string;
  ppb: string;
  ozTroyPerShortTon: string;
  originalSummary: string;
  formulaSummary: string;
}

export function calcOreGrade(
  mineralContent: number,
  contentUnit: OreContentUnit,
  sampleMass: number,
  massUnit: OreMassUnit
): OreGradeResult {
  const fail = (error: string): OreGradeResult => ({
    valid: false,
    error,
    pct: '0',
    ppmGPerT: '0',
    ppb: '0',
    ozTroyPerShortTon: '0',
    originalSummary: '',
    formulaSummary: '',
  });
  if (!Number.isFinite(mineralContent) || mineralContent < 0) return fail('Mineral content must be zero or positive.');
  if (!Number.isFinite(sampleMass) || sampleMass <= 0) return fail('Total sample mass must be greater than zero.');

  const mineralGrams = new Decimal(mineralContent).times(CONTENT_TO_GRAMS[contentUnit]);
  const sampleTonnes = new Decimal(sampleMass).times(MASS_TO_TONNES[massUnit]);
  const sampleGrams = sampleTonnes.times(1_000_000);
  if (mineralGrams.gt(sampleGrams)) return fail('Mineral content mass cannot exceed total sample mass.');

  const ppm = mineralGrams.div(sampleTonnes); // g / metric tonne = ppm
  const pct = mineralGrams.div(sampleGrams).times(100);
  const ppb = ppm.times(1000);
  const sampleShortTons = sampleTonnes.div(0.90718474);
  const mineralTroyOz = mineralGrams.div(31.1034768);
  const ozPerSt = mineralTroyOz.div(sampleShortTons);

  return {
    valid: true,
    pct: pct.toDecimalPlaces(4).toString(),
    ppmGPerT: ppm.toDecimalPlaces(3).toString(),
    ppb: ppb.toDecimalPlaces(1).toString(),
    ozTroyPerShortTon: ozPerSt.toDecimalPlaces(4).toString(),
    originalSummary: `${mineralContent} ${contentUnit} mineral in ${sampleMass} ${massUnit} ore`,
    formulaSummary: 'Grade (%) = (Mineral Mass / Sample Mass) × 100; 1% = 10,000 ppm (g/t); 1 troy oz/short ton = 34.2857 g/t',
  };
}

export interface RecoveryRateResult {
  valid: boolean;
  error?: string;
  recoveryPct: string;
  massPullPct?: string;
  tailingsLossPct: string;
  formulaSummary: string;
}

export function calcMineralRecoveryRate(
  feedQty: number,
  recoveredQty: number,
  useGradeMode = false,
  feedGradePct = 100,
  concentrateGradePct = 100
): RecoveryRateResult {
  const fail = (error: string): RecoveryRateResult => ({
    valid: false,
    error,
    recoveryPct: '0',
    tailingsLossPct: '0',
    formulaSummary: '',
  });
  if (!Number.isFinite(feedQty) || feedQty <= 0) return fail('Feed quantity must be positive.');
  if (!Number.isFinite(recoveredQty) || recoveredQty < 0) return fail('Recovered quantity cannot be negative.');

  if (!useGradeMode) {
    if (recoveredQty > feedQty) return fail('Recovered mineral quantity cannot exceed feed mineral quantity.');
    const rec = new Decimal(recoveredQty).div(feedQty).times(100);
    return {
      valid: true,
      recoveryPct: rec.toDecimalPlaces(2).toString(),
      tailingsLossPct: new Decimal(100).minus(rec).toDecimalPlaces(2).toString(),
      formulaSummary: 'Recovery (%) = (Recovered Mineral / Feed Mineral) × 100',
    };
  }

  if (!Number.isFinite(feedGradePct) || feedGradePct <= 0 || feedGradePct > 100) {
    return fail('Feed grade must be between 0 and 100%.');
  }
  if (!Number.isFinite(concentrateGradePct) || concentrateGradePct <= 0 || concentrateGradePct > 100) {
    return fail('Concentrate grade must be between 0 and 100%.');
  }
  const feedMetal = new Decimal(feedQty).times(feedGradePct).div(100);
  const concMetal = new Decimal(recoveredQty).times(concentrateGradePct).div(100);
  if (concMetal.gt(feedMetal)) return fail('Recovered contained metal cannot exceed feed contained metal.');
  const rec = concMetal.div(feedMetal).times(100);
  const pull = new Decimal(recoveredQty).div(feedQty).times(100);

  return {
    valid: true,
    recoveryPct: rec.toDecimalPlaces(2).toString(),
    massPullPct: pull.toDecimalPlaces(2).toString(),
    tailingsLossPct: new Decimal(100).minus(rec).toDecimalPlaces(2).toString(),
    formulaSummary: 'Recovery (%) = [(Concentrate Mass × Conc Grade) / (Feed Mass × Feed Grade)] × 100',
  };
}

export interface OreTonnageResult {
  valid: boolean;
  error?: string;
  tonnes: string;
  kilograms: string;
  shortTons: string;
}

export function calcOreTonnage(volumeM3: number, bulkDensityTPerM3: number): OreTonnageResult {
  if (!Number.isFinite(volumeM3) || volumeM3 <= 0 || !Number.isFinite(bulkDensityTPerM3) || bulkDensityTPerM3 <= 0) {
    return {valid: false, error: 'Volume (m³) and bulk density (t/m³) must be positive.', tonnes: '0', kilograms: '0', shortTons: '0'};
  }
  const t = new Decimal(volumeM3).times(bulkDensityTPerM3);
  return {
    valid: true,
    tonnes: t.toDecimalPlaces(2).toString(),
    kilograms: t.times(1000).toDecimalPlaces(1).toString(),
    shortTons: t.div(0.90718474).toDecimalPlaces(2).toString(),
  };
}

export interface BulkDensityResult {
  valid: boolean;
  error?: string;
  kgPerM3: string;
  tPerM3: string;
  lbPerFt3: string;
  originalSummary: string;
}

export function calcBulkDensity(
  mass: number,
  massUnit: 'kg' | 't' | 'g',
  volume: number,
  volUnit: 'm3' | 'L' | 'cm3'
): BulkDensityResult {
  if (!Number.isFinite(mass) || mass <= 0 || !Number.isFinite(volume) || volume <= 0) {
    return {valid: false, error: 'Measured mass and volume must be positive.', kgPerM3: '0', tPerM3: '0', lbPerFt3: '0', originalSummary: ''};
  }
  const massKg = massUnit === 't' ? new Decimal(mass).times(1000) : massUnit === 'g' ? new Decimal(mass).div(1000) : new Decimal(mass);
  const volM3 = volUnit === 'L' ? new Decimal(volume).div(1000) : volUnit === 'cm3' ? new Decimal(volume).div(1_000_000) : new Decimal(volume);
  const kgM3 = massKg.div(volM3);
  const tM3 = kgM3.div(1000);
  const lbFt3 = kgM3.div(16.01846337);
  return {
    valid: true,
    kgPerM3: kgM3.toDecimalPlaces(1).toString(),
    tPerM3: tM3.toDecimalPlaces(3).toString(),
    lbPerFt3: lbFt3.toDecimalPlaces(2).toString(),
    originalSummary: `${mass} ${massUnit} / ${volume} ${volUnit}`,
  };
}

export type ExcavationShape = 'bench' | 'frustum_pit' | 'shaft' | 'arched_tunnel';

export interface ExcavationVolResult {
  valid: boolean;
  error?: string;
  volumeM3: string;
  volumeYd3: string;
  formulaSummary: string;
}

export function calcMiningExcavationVolume(
  shape: ExcavationShape,
  dims: {
    lenM?: number;
    widM?: number;
    heightM?: number;
    topLenM?: number;
    topWidM?: number;
    botLenM?: number;
    botWidM?: number;
    diaM?: number;
    wallHeightM?: number;
  }
): ExcavationVolResult {
  const fail = (error: string): ExcavationVolResult => ({valid: false, error, volumeM3: '0', volumeYd3: '0', formulaSummary: ''});
  let vol = new Decimal(0);
  let formula = '';

  if (shape === 'bench') {
    const l = dims.lenM ?? 0;
    const w = dims.widM ?? 0;
    const h = dims.heightM ?? 0;
    if (!Number.isFinite(l) || !Number.isFinite(w) || !Number.isFinite(h) || l <= 0 || w <= 0 || h <= 0) {
      return fail('Length, width, and bench height must be positive.');
    }
    vol = new Decimal(l).times(w).times(h);
    formula = 'V = Length × Width × Bench Height';
  } else if (shape === 'frustum_pit') {
    const l1 = dims.topLenM ?? 0;
    const w1 = dims.topWidM ?? 0;
    const l2 = dims.botLenM ?? 0;
    const w2 = dims.botWidM ?? 0;
    const h = dims.heightM ?? 0;
    if ([l1, w1, l2, w2, h].some((x) => !Number.isFinite(x) || x <= 0)) {
      return fail('Top/bottom dimensions and pit depth must be positive.');
    }
    const a1 = new Decimal(l1).times(w1);
    const a2 = new Decimal(l2).times(w2);
    const amid = new Decimal(l1).plus(l2).times(new Decimal(w1).plus(w2));
    vol = new Decimal(h).div(6).times(a1.plus(a2).plus(amid));
    formula = 'Prismoidal Frustum: V = (H/6) × [L₁W₁ + L₂W₂ + (L₁+L₂)(W₁+W₂)]';
  } else if (shape === 'shaft') {
    const d = dims.diaM ?? 0;
    const h = dims.heightM ?? 0;
    if (!Number.isFinite(d) || !Number.isFinite(h) || d <= 0 || h <= 0) {
      return fail('Shaft diameter and depth must be positive.');
    }
    const r = new Decimal(d).div(2);
    vol = new Decimal(Math.PI).times(r.pow(2)).times(h);
    formula = 'Cylindrical Shaft: V = π × (D/2)² × Depth';
  } else {
    const w = dims.widM ?? 0;
    const hw = dims.wallHeightM ?? 0;
    const l = dims.lenM ?? 0;
    if (!Number.isFinite(w) || !Number.isFinite(hw) || !Number.isFinite(l) || w <= 0 || hw < 0 || l <= 0) {
      return fail('Tunnel width and drive length must be positive (wall height ≥ 0).');
    }
    const rectArea = new Decimal(w).times(hw);
    const crownArea = new Decimal(Math.PI).times(new Decimal(w).div(2).pow(2)).div(2);
    vol = rectArea.plus(crownArea).times(l);
    formula = 'Arched Tunnel: V = [W·H_wall + (π·(W/2)²)/2] × Drive Length';
  }

  return {
    valid: true,
    volumeM3: vol.toDecimalPlaces(2).toString(),
    volumeYd3: vol.div(0.764554857984).toDecimalPlaces(2).toString(),
    formulaSummary: formula,
  };
}

export type StockpileShape = 'cone' | 'frustum_cone' | 'windrow_wedge';

export interface StockpileEstResult {
  valid: boolean;
  error?: string;
  looseVolumeM3: string;
  bankEquivalentM3: string;
  isEstimate: true;
  formulaSummary: string;
}

export function calcStockpileVolume(
  shape: StockpileShape,
  dims: {baseDiaM?: number; topDiaM?: number; heightM?: number; lengthM?: number; baseWidM?: number; topWidM?: number; swellFactor?: number}
): StockpileEstResult {
  const fail = (error: string): StockpileEstResult => ({
    valid: false,
    error,
    looseVolumeM3: '0',
    bankEquivalentM3: '0',
    isEstimate: true,
    formulaSummary: '',
  });
  const h = dims.heightM ?? 0;
  const swell = dims.swellFactor ?? 1.25;
  if (!Number.isFinite(h) || h <= 0) return fail('Stockpile height must be positive.');
  if (!Number.isFinite(swell) || swell < 1) return fail('Swell factor must be ≥ 1.0.');

  let v = new Decimal(0);
  let formula = '';
  if (shape === 'cone') {
    const bd = dims.baseDiaM ?? 0;
    if (!Number.isFinite(bd) || bd <= 0) return fail('Base diameter must be positive.');
    const r = new Decimal(bd).div(2);
    v = new Decimal(Math.PI).times(r.pow(2)).times(h).div(3);
    formula = 'Conical Approximation: V = (1/3) × π × r² × h';
  } else if (shape === 'frustum_cone') {
    const bd = dims.baseDiaM ?? 0;
    const td = dims.topDiaM ?? 0;
    if (!Number.isFinite(bd) || bd <= 0 || !Number.isFinite(td) || td < 0 || td > bd) {
      return fail('Base diameter > 0 and 0 ≤ Top diameter ≤ Base diameter required.');
    }
    const R = new Decimal(bd).div(2);
    const r = new Decimal(td).div(2);
    v = new Decimal(Math.PI).times(h).div(3).times(R.pow(2).plus(R.times(r)).plus(r.pow(2)));
    formula = 'Truncated Cone Approximation: V = (π·h/3) × (R² + R·r + r²)';
  } else {
    const l = dims.lengthM ?? 0;
    const bw = dims.baseWidM ?? 0;
    const tw = dims.topWidM ?? 0;
    if (!Number.isFinite(l) || l <= 0 || !Number.isFinite(bw) || bw <= 0 || !Number.isFinite(tw) || tw < 0) {
      return fail('Length and base width must be positive (top width ≥ 0).');
    }
    v = new Decimal(l).times(new Decimal(bw).plus(tw).div(2)).times(h);
    formula = 'Windrow Trapezoidal Prism: V = L × ((W_base + W_top)/2) × H';
  }

  return {
    valid: true,
    looseVolumeM3: v.toDecimalPlaces(2).toString(),
    bankEquivalentM3: v.div(swell).toDecimalPlaces(2).toString(),
    isEstimate: true,
    formulaSummary: formula,
  };
}

export interface UtilisationResult {
  valid: boolean;
  error?: string;
  availabilityPct: string;
  useOfAvailabilityPct: string;
  effectiveUtilisationPct: string;
  unaccountedHours: string;
}

export function calcEquipmentUtilisation(
  shiftHours: number,
  operatingHours: number,
  idleStandbyHours: number,
  unavailableMaintHours: number
): UtilisationResult {
  const fail = (error: string): UtilisationResult => ({
    valid: false,
    error,
    availabilityPct: '0',
    useOfAvailabilityPct: '0',
    effectiveUtilisationPct: '0',
    unaccountedHours: '0',
  });
  if (!Number.isFinite(shiftHours) || shiftHours <= 0) return fail('Scheduled shift hours must be positive.');
  if ([operatingHours, idleStandbyHours, unavailableMaintHours].some((x) => !Number.isFinite(x) || x < 0)) {
    return fail('Operating, idle, and maintenance hours cannot be negative.');
  }
  const sum = new Decimal(operatingHours).plus(idleStandbyHours).plus(unavailableMaintHours);
  if (sum.gt(new Decimal(shiftHours).plus(0.001))) {
    return fail('Sum of operating + idle + unavailable hours exceeds total shift hours.');
  }
  const availHours = new Decimal(shiftHours).minus(unavailableMaintHours);
  const availPct = availHours.div(shiftHours).times(100);
  const uoa = availHours.gt(0) ? new Decimal(operatingHours).div(availHours).times(100) : new Decimal(0);
  const effUtil = new Decimal(operatingHours).div(shiftHours).times(100);
  const unacc = Decimal.max(0, new Decimal(shiftHours).minus(sum));
  return {
    valid: true,
    availabilityPct: availPct.toDecimalPlaces(1).toString(),
    useOfAvailabilityPct: uoa.toDecimalPlaces(1).toString(),
    effectiveUtilisationPct: effUtil.toDecimalPlaces(1).toString(),
    unaccountedHours: unacc.toDecimalPlaces(2).toString(),
  };
}

export interface HaulCycleResult {
  valid: boolean;
  error?: string;
  totalCycleMin: string;
  tripsPerHourPerTruck: string;
  fleetTph: string;
}

export function calcHaulCycleTime(
  loadMin: number,
  haulLoadedMin: number,
  dumpMin: number,
  returnEmptyMin: number,
  payloadTonnes: number,
  truckCount: number,
  effectiveMinPerHr = 50
): HaulCycleResult {
  const fail = (error: string): HaulCycleResult => ({valid: false, error, totalCycleMin: '0', tripsPerHourPerTruck: '0', fleetTph: '0'});
  if ([loadMin, haulLoadedMin, dumpMin, returnEmptyMin].some((x) => !Number.isFinite(x) || x < 0)) {
    return fail('Segment durations cannot be negative.');
  }
  const cycle = new Decimal(loadMin).plus(haulLoadedMin).plus(dumpMin).plus(returnEmptyMin);
  if (cycle.lte(0)) return fail('Total cycle time must be greater than zero.');
  if (!Number.isFinite(payloadTonnes) || payloadTonnes <= 0 || !Number.isFinite(truckCount) || truckCount <= 0) {
    return fail('Payload and truck count must be positive.');
  }
  if (!Number.isFinite(effectiveMinPerHr) || effectiveMinPerHr <= 0 || effectiveMinPerHr > 60) {
    return fail('Effective minutes per hour must be between 1 and 60.');
  }
  const tripsHr = new Decimal(effectiveMinPerHr).div(cycle);
  const fleetTph = tripsHr.times(payloadTonnes).times(truckCount);
  return {
    valid: true,
    totalCycleMin: cycle.toDecimalPlaces(2).toString(),
    tripsPerHourPerTruck: tripsHr.toDecimalPlaces(2).toString(),
    fleetTph: fleetTph.toDecimalPlaces(1).toString(),
  };
}

export interface HaulageCostResult {
  valid: boolean;
  error?: string;
  totalTonnes: string;
  totalCost: string;
  fuelCost: string;
  costPerTonne: string;
  costPerTonneKm: string;
}

export function calcHaulageCost(
  oneWayDistanceKm: number,
  payloadTonnes: number,
  trips: number,
  fuelLPerTrip: number,
  fuelPricePerL: number,
  otherOperatingCostTotal: number
): HaulageCostResult {
  const fail = (error: string): HaulageCostResult => ({valid: false, error, totalTonnes: '0', totalCost: '0', fuelCost: '0', costPerTonne: '0', costPerTonneKm: '0'});
  if (!Number.isFinite(oneWayDistanceKm) || oneWayDistanceKm <= 0 || !Number.isFinite(payloadTonnes) || payloadTonnes <= 0 || !Number.isFinite(trips) || trips <= 0) {
    return fail('Distance, payload, and number of trips must be positive.');
  }
  if ([fuelLPerTrip, fuelPricePerL, otherOperatingCostTotal].some((x) => !Number.isFinite(x) || x < 0)) {
    return fail('Fuel and operating cost inputs cannot be negative.');
  }
  const tonnes = new Decimal(payloadTonnes).times(trips);
  const fuel = new Decimal(trips).times(fuelLPerTrip).times(fuelPricePerL);
  const total = fuel.plus(otherOperatingCostTotal);
  const tonneKm = tonnes.times(oneWayDistanceKm);
  return {
    valid: true,
    totalTonnes: tonnes.toDecimalPlaces(1).toString(),
    totalCost: total.toDecimalPlaces(2).toString(),
    fuelCost: fuel.toDecimalPlaces(2).toString(),
    costPerTonne: total.div(tonnes).toDecimalPlaces(2).toString(),
    costPerTonneKm: total.div(tonneKm).toDecimalPlaces(3).toString(),
  };
}

export interface MiningProdCostResult {
  valid: boolean;
  error?: string;
  totalCost: string;
  costPerTonne: string;
  breakdown: Array<{label: string; amount: string; pct: string}>;
}

export function calcMiningProductionCost(input: {
  labour: number;
  fuel: number;
  equipment: number;
  materials: number;
  maintenance: number;
  tonnageProduced: number;
}): MiningProdCostResult {
  const vals = [input.labour, input.fuel, input.equipment, input.materials, input.maintenance];
  if (vals.some((v) => !Number.isFinite(v) || v < 0)) {
    return {valid: false, error: 'Cost components cannot be negative.', totalCost: '0', costPerTonne: '0', breakdown: []};
  }
  if (!Number.isFinite(input.tonnageProduced) || input.tonnageProduced <= 0) {
    return {valid: false, error: 'Production quantity (tonnes) must be positive.', totalCost: '0', costPerTonne: '0', breakdown: []};
  }
  const items = [
    {label: 'Labour', amount: new Decimal(input.labour)},
    {label: 'Fuel & Energy', amount: new Decimal(input.fuel)},
    {label: 'Equipment Hire/Dep', amount: new Decimal(input.equipment)},
    {label: 'Explosives & Materials', amount: new Decimal(input.materials)},
    {label: 'Maintenance', amount: new Decimal(input.maintenance)},
  ];
  const total = items.reduce((s, x) => s.plus(x.amount), new Decimal(0));
  const perTonne = total.div(input.tonnageProduced);
  return {
    valid: true,
    totalCost: total.toDecimalPlaces(2).toString(),
    costPerTonne: perTonne.toDecimalPlaces(2).toString(),
    breakdown: items.map((i) => ({
      label: i.label,
      amount: i.amount.toDecimalPlaces(2).toString(),
      pct: total.gt(0) ? i.amount.div(total).times(100).toDecimalPlaces(1).toString() : '0',
    })),
  };
}
