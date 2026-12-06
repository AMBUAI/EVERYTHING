import Decimal from 'decimal.js';

export type OilVolUnit = 'bbl' | 'm3' | 'L' | 'US gal' | 'Imp gal';
export type GasVolUnit = 'Mcf' | 'MMcf' | 'm3' | 'Sm3';
export type TimeUnit = 'hours' | 'days';

// 1 bbl (US petroleum barrel) = 42 US gal = 0.158987294928 m3
const OIL_VOL_TO_BBL: Record<OilVolUnit, number> = {
  bbl: 1,
  m3: 6.28981077,
  L: 0.00628981077,
  'US gal': 1 / 42,
  'Imp gal': 0.02859403,
};

const GAS_VOL_TO_MCF: Record<GasVolUnit, number> = {
  Mcf: 1,
  MMcf: 1000,
  m3: 0.0353146667,
  Sm3: 0.0353146667,
};

export function calcOilProductionRate(volume: number, volUnit: OilVolUnit, duration: number, timeUnit: TimeUnit) {
  if (!Number.isFinite(volume) || volume < 0 || !Number.isFinite(duration) || duration <= 0) {
    return {valid: false, error: 'Volume must be non-negative and duration must be greater than zero.', bblPerDay: 0, m3PerDay: 0, bblPerHour: 0};
  }
  const totalBbl = new Decimal(volume).times(OIL_VOL_TO_BBL[volUnit]);
  const days = timeUnit === 'days' ? new Decimal(duration) : new Decimal(duration).div(24);
  const bpd = totalBbl.div(days);
  const m3pd = bpd.div(OIL_VOL_TO_BBL.m3);
  return {
    valid: true,
    bblPerDay: Number(bpd.toDecimalPlaces(3)),
    m3PerDay: Number(m3pd.toDecimalPlaces(3)),
    bblPerHour: Number(bpd.div(24).toDecimalPlaces(3)),
  };
}

export function calcGasProductionRate(volume: number, volUnit: GasVolUnit, duration: number, timeUnit: TimeUnit) {
  if (!Number.isFinite(volume) || volume < 0 || !Number.isFinite(duration) || duration <= 0) {
    return {valid: false, error: 'Gas volume must be non-negative and duration positive.', mcfPerDay: 0, mmcfPerDay: 0, m3PerDay: 0};
  }
  const totalMcf = new Decimal(volume).times(GAS_VOL_TO_MCF[volUnit]);
  const days = timeUnit === 'days' ? new Decimal(duration) : new Decimal(duration).div(24);
  const mcfd = totalMcf.div(days);
  return {
    valid: true,
    mcfPerDay: Number(mcfd.toDecimalPlaces(3)),
    mmcfPerDay: Number(mcfd.div(1000).toDecimalPlaces(4)),
    m3PerDay: Number(mcfd.div(GAS_VOL_TO_MCF.m3).toDecimalPlaces(2)),
  };
}

export function calcWaterCut(waterVol: number, totalLiquidVol: number) {
  if (!Number.isFinite(waterVol) || waterVol < 0 || !Number.isFinite(totalLiquidVol) || totalLiquidVol <= 0) {
    return {valid: false, error: 'Total liquid volume must be greater than zero and water non-negative.', waterCutPercent: 0, oilCutPercent: 0, netOilVol: 0};
  }
  if (waterVol > totalLiquidVol) {
    return {valid: false, error: 'Water volume cannot exceed total liquid production volume.', waterCutPercent: 0, oilCutPercent: 0, netOilVol: 0};
  }
  const wc = new Decimal(waterVol).div(totalLiquidVol).times(100);
  const oc = new Decimal(100).minus(wc);
  return {
    valid: true,
    waterCutPercent: Number(wc.toDecimalPlaces(2)),
    oilCutPercent: Number(oc.toDecimalPlaces(2)),
    netOilVol: Number(new Decimal(totalLiquidVol).minus(waterVol).toDecimalPlaces(3)),
  };
}

export function calcGasOilRatio(gasMcf: number, oilBbl: number) {
  if (!Number.isFinite(gasMcf) || gasMcf < 0 || !Number.isFinite(oilBbl) || oilBbl <= 0) {
    return {valid: false, error: 'Oil volume must be greater than zero and gas volume non-negative.', scfPerBbl: 0, mcfPerBbl: 0, sm3PerM3: 0};
  }
  const scfPerBbl = new Decimal(gasMcf).times(1000).div(oilBbl);
  // 1 scf/bbl = 0.1781076 Sm3/m3
  const sm3PerM3 = scfPerBbl.times(0.1781076067);
  return {
    valid: true,
    scfPerBbl: Number(scfPerBbl.toDecimalPlaces(2)),
    mcfPerBbl: Number(scfPerBbl.div(1000).toDecimalPlaces(4)),
    sm3PerM3: Number(sm3PerM3.toDecimalPlaces(2)),
  };
}

export function calcOilTankCapacity(params: {
  shape: 'vertical_cyl' | 'horizontal_cyl' | 'rectangular';
  diameterM: number;
  lengthOrHeightM: number;
  widthM?: number;
  liquidDepthM?: number;
}) {
  const {shape, diameterM, lengthOrHeightM, widthM = 0} = params;
  if (shape === 'rectangular') {
    if (diameterM <= 0 || lengthOrHeightM <= 0 || widthM <= 0) {
      return {valid: false, error: 'All tank dimensions must be greater than zero.', totalM3: 0, totalBbl: 0, fillM3: 0, fillBbl: 0};
    }
    const fillH = Math.min(lengthOrHeightM, Math.max(0, params.liquidDepthM ?? lengthOrHeightM));
    const totalM3 = diameterM * widthM * lengthOrHeightM;
    const fillM3 = diameterM * widthM * fillH;
    return {
      valid: true,
      totalM3: Number(totalM3.toFixed(3)),
      totalBbl: Number((totalM3 * OIL_VOL_TO_BBL.m3).toFixed(2)),
      fillM3: Number(fillM3.toFixed(3)),
      fillBbl: Number((fillM3 * OIL_VOL_TO_BBL.m3).toFixed(2)),
    };
  }

  if (diameterM <= 0 || lengthOrHeightM <= 0) {
    return {valid: false, error: 'Diameter and height/length must be positive.', totalM3: 0, totalBbl: 0, fillM3: 0, fillBbl: 0};
  }
  const r = diameterM / 2;
  const totalM3 = Math.PI * r * r * lengthOrHeightM;

  if (shape === 'vertical_cyl') {
    const fillH = Math.min(lengthOrHeightM, Math.max(0, params.liquidDepthM ?? lengthOrHeightM));
    const fillM3 = Math.PI * r * r * fillH;
    return {
      valid: true,
      totalM3: Number(totalM3.toFixed(3)),
      totalBbl: Number((totalM3 * OIL_VOL_TO_BBL.m3).toFixed(2)),
      fillM3: Number(fillM3.toFixed(3)),
      fillBbl: Number((fillM3 * OIL_VOL_TO_BBL.m3).toFixed(2)),
    };
  }

  // Horizontal cylinder partial volume via circular segment height h in [0, 2r]
  const h = Math.min(diameterM, Math.max(0, params.liquidDepthM ?? diameterM));
  const segArea =
    h === 0
      ? 0
      : h === diameterM
        ? Math.PI * r * r
        : r * r * Math.acos((r - h) / r) - (r - h) * Math.sqrt(Math.max(0, 2 * r * h - h * h));
  const fillM3 = segArea * lengthOrHeightM;
  return {
    valid: true,
    totalM3: Number(totalM3.toFixed(3)),
    totalBbl: Number((totalM3 * OIL_VOL_TO_BBL.m3).toFixed(2)),
    fillM3: Number(fillM3.toFixed(3)),
    fillBbl: Number((fillM3 * OIL_VOL_TO_BBL.m3).toFixed(2)),
  };
}

export function convertTankVolume(val: number, from: OilVolUnit) {
  if (!Number.isFinite(val) || val < 0) return null;
  const bbl = new Decimal(val).times(OIL_VOL_TO_BBL[from]);
  return {
    bbl: Number(bbl.toDecimalPlaces(4)),
    m3: Number(bbl.div(OIL_VOL_TO_BBL.m3).toDecimalPlaces(4)),
    L: Number(bbl.div(OIL_VOL_TO_BBL.L).toDecimalPlaces(2)),
    usGal: Number(bbl.div(OIL_VOL_TO_BBL['US gal']).toDecimalPlaces(3)),
    impGal: Number(bbl.div(OIL_VOL_TO_BBL['Imp gal']).toDecimalPlaces(3)),
  };
}

export function calcPetroleumDensityAndApi(massKg: number, volumeM3: number, waterRefDensityKgM3 = 999.016) {
  if (!Number.isFinite(massKg) || massKg <= 0 || !Number.isFinite(volumeM3) || volumeM3 <= 0 || waterRefDensityKgM3 <= 0) {
    return {valid: false, error: 'Mass, volume, and reference water density must be greater than zero.', densityKgM3: 0, specificGravity: 0, apiGravity: 0};
  }
  const densityKgM3 = massKg / volumeM3;
  const sg = densityKgM3 / waterRefDensityKgM3;
  const api = 141.5 / sg - 131.5;
  return {
    valid: true,
    densityKgM3: Number(densityKgM3.toFixed(2)),
    specificGravity: Number(sg.toFixed(4)),
    apiGravity: Number(api.toFixed(2)),
  };
}

export function calcApiFromSg(sg60F: number) {
  if (!Number.isFinite(sg60F) || sg60F <= 0.4 || sg60F > 1.5) {
    return {valid: false, error: 'Specific Gravity @ 60°F typically falls between 0.40 and 1.50.', api: 0, grade: ''};
  }
  const api = 141.5 / sg60F - 131.5;
  const grade = api > 31.1 ? 'Light Crude (> 31.1° API)' : api >= 22.3 ? 'Medium Crude (22.3–31.1° API)' : api >= 10 ? 'Heavy Crude (10–22.3° API)' : 'Extra Heavy / Bitumen (< 10° API)';
  return {valid: true, api: Number(api.toFixed(2)), grade};
}

export function calcSgFromApi(api: number) {
  if (!Number.isFinite(api) || api < -10 || api > 120) {
    return {valid: false, error: 'API gravity must be within reasonable hydrocarbon bounds (-10 to 120).', sg: 0};
  }
  const sg = 141.5 / (api + 131.5);
  return {valid: true, sg: Number(sg.toFixed(4))};
}

export function calcDarcyPressureDrop(params: {
  lengthM: number;
  diameterMm: number;
  flowRateM3PerHour: number;
  densityKgM3: number;
  frictionFactor: number;
}) {
  const {lengthM, diameterMm, flowRateM3PerHour, densityKgM3, frictionFactor} = params;
  if (lengthM <= 0 || diameterMm <= 0 || flowRateM3PerHour < 0 || densityKgM3 <= 0 || frictionFactor <= 0) {
    return {valid: false, error: 'Pipe geometry, density, and friction factor must be greater than zero.', velocityMs: 0, deltaPBar: 0, deltaPPsi: 0, deltaPKpa: 0};
  }
  const dM = diameterMm / 1000;
  const area = Math.PI * (dM / 2) * (dM / 2);
  const qM3s = flowRateM3PerHour / 3600;
  const v = qM3s / area;
  const deltaPPa = frictionFactor * (lengthM / dM) * (densityKgM3 * v * v) / 2;
  return {
    valid: true,
    velocityMs: Number(v.toFixed(3)),
    deltaPKpa: Number((deltaPPa / 1000).toFixed(3)),
    deltaPBar: Number((deltaPPa / 1e5).toFixed(4)),
    deltaPPsi: Number((deltaPPa / 6894.757).toFixed(3)),
  };
}

export function calcPipelineInternalVolume(lengthM: number, internalDiameterMm: number) {
  if (!Number.isFinite(lengthM) || lengthM <= 0 || !Number.isFinite(internalDiameterMm) || internalDiameterMm <= 0) {
    return {valid: false, error: 'Pipe length and internal diameter must be positive.', volumeM3: 0, volumeBbl: 0, volumeLitres: 0};
  }
  const r = internalDiameterMm / 2000;
  const volM3 = Math.PI * r * r * lengthM;
  return {
    valid: true,
    volumeM3: Number(volM3.toFixed(3)),
    volumeBbl: Number((volM3 * OIL_VOL_TO_BBL.m3).toFixed(2)),
    volumeLitres: Number((volM3 * 1000).toFixed(1)),
  };
}

export function calcDrillingFluidVolume(params: {
  holeDiameterIn: number;
  sectionLengthFt: number;
  pipeOdIn: number;
  washoutPercent: number;
}) {
  const {holeDiameterIn, sectionLengthFt, pipeOdIn, washoutPercent} = params;
  if (holeDiameterIn <= 0 || sectionLengthFt <= 0 || pipeOdIn < 0 || pipeOdIn >= holeDiameterIn || washoutPercent < 0) {
    return {valid: false, error: 'Ensure hole diameter > pipe OD >= 0 and positive length.', openHoleBbl: 0, annulusBbl: 0, annulusM3: 0};
  }
  const washFactor = 1 + washoutPercent / 100;
  // Capacity formula: bbl/ft = D(in)^2 / 1029.4
  const openHoleBbl = ((holeDiameterIn * holeDiameterIn) / 1029.4) * sectionLengthFt * washFactor;
  const annulusBbl = (((holeDiameterIn * holeDiameterIn * washFactor) - (pipeOdIn * pipeOdIn)) / 1029.4) * sectionLengthFt;
  return {
    valid: true,
    openHoleBbl: Number(openHoleBbl.toFixed(2)),
    annulusBbl: Number(annulusBbl.toFixed(2)),
    annulusM3: Number((annulusBbl / OIL_VOL_TO_BBL.m3).toFixed(2)),
  };
}

export function convertMudDensity(value: number, unit: 'ppg' | 'lb/ft3' | 'SG' | 'kg/m3') {
  if (!Number.isFinite(value) || value <= 0) return null;
  // Base in SG (water = 1.0 = 8.3454 ppg)
  const sg =
    unit === 'SG'
      ? value
      : unit === 'ppg'
        ? value / 8.345404
        : unit === 'lb/ft3'
          ? value / 62.42796
          : value / 1000;
  return {
    ppg: Number((sg * 8.345404).toFixed(3)),
    lbFt3: Number((sg * 62.42796).toFixed(2)),
    sg: Number(sg.toFixed(4)),
    kgM3: Number((sg * 1000).toFixed(1)),
    gradientPsiPerFt: Number((sg * 0.4335).toFixed(4)),
  };
}

export function calcPetroleumStorageLoss(opening: number, receipts: number, transfersOut: number, closingMeasured: number) {
  if ([opening, receipts, transfersOut, closingMeasured].some((n) => !Number.isFinite(n) || n < 0)) {
    return {valid: false, error: 'All stock quantities must be non-negative finite numbers.', bookClosing: 0, difference: 0, differencePct: 0};
  }
  const bookClosing = opening + receipts - transfersOut;
  const difference = bookClosing - closingMeasured;
  const denom = Math.max(1e-6, opening + receipts);
  return {
    valid: true,
    bookClosing: Number(bookClosing.toFixed(3)),
    difference: Number(difference.toFixed(3)),
    differencePct: Number(((difference / denom) * 100).toFixed(3)),
  };
}
