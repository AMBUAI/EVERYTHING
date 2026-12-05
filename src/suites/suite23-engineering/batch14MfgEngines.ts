export interface MachineScheduleJob {
  id: string;
  jobName: string;
  machine: string;
  shiftDate: string;
  startHm: string;
  endHm: string;
}

export interface ScheduleConflict {
  jobAId: string;
  jobBId: string;
  machine: string;
  shiftDate: string;
  message: string;
}

function hmToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return NaN;
  return h * 60 + m;
}

export function detectMachineScheduleOverlaps(jobs: MachineScheduleJob[]): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  for (let i = 0; i < jobs.length; i++) {
    for (let j = i + 1; j < jobs.length; j++) {
      const a = jobs[i];
      const b = jobs[j];
      if (a.machine.trim().toLowerCase() !== b.machine.trim().toLowerCase()) continue;
      if (a.shiftDate !== b.shiftDate) continue;
      const aStart = hmToMinutes(a.startHm);
      const aEnd = hmToMinutes(a.endHm);
      const bStart = hmToMinutes(b.startHm);
      const bEnd = hmToMinutes(b.endHm);
      if ([aStart, aEnd, bStart, bEnd].some(Number.isNaN)) continue;
      if (aStart < bEnd && bStart < aEnd) {
        conflicts.push({
          jobAId: a.id,
          jobBId: b.id,
          machine: a.machine,
          shiftDate: a.shiftDate,
          message: `Overlap on ${a.machine} (${a.shiftDate}): "${a.jobName}" (${a.startHm}-${a.endHm}) & "${b.jobName}" (${b.startHm}-${b.endHm})`,
        });
      }
    }
  }
  return conflicts;
}

export function calculateProductionCapacity(params: {
  machines: number;
  shiftsPerDay: number;
  hoursPerShift: number;
  plannedDowntimeMinPerShift: number;
  unitsPerMachineHour: number;
  efficiencyPct: number;
}): {
  ok: boolean;
  error?: string;
  theoreticalHoursPerDay: number;
  netOperatingHoursPerDay: number;
  theoreticalUnitsPerDay: number;
  adjustedUnitsPerDay: number;
} {
  const {machines, shiftsPerDay, hoursPerShift, plannedDowntimeMinPerShift, unitsPerMachineHour, efficiencyPct} = params;
  if (
    ![machines, shiftsPerDay, hoursPerShift, plannedDowntimeMinPerShift, unitsPerMachineHour, efficiencyPct].every(Number.isFinite) ||
    machines <= 0 ||
    shiftsPerDay <= 0 ||
    hoursPerShift <= 0 ||
    plannedDowntimeMinPerShift < 0 ||
    unitsPerMachineHour < 0 ||
    efficiencyPct <= 0 ||
    efficiencyPct > 150
  ) {
    return {ok: false, error: 'Machines, shifts, hours, and efficiency must be valid positive inputs.', theoreticalHoursPerDay: 0, netOperatingHoursPerDay: 0, theoreticalUnitsPerDay: 0, adjustedUnitsPerDay: 0};
  }
  const theoreticalHoursPerDay = machines * shiftsPerDay * hoursPerShift;
  const downtimeHours = machines * shiftsPerDay * (plannedDowntimeMinPerShift / 60);
  const netOperatingHoursPerDay = Math.max(0, theoreticalHoursPerDay - downtimeHours);
  const theoreticalUnitsPerDay = theoreticalHoursPerDay * unitsPerMachineHour;
  const adjustedUnitsPerDay = netOperatingHoursPerDay * unitsPerMachineHour * (efficiencyPct / 100);
  return {
    ok: true,
    theoreticalHoursPerDay: Number(theoreticalHoursPerDay.toFixed(2)),
    netOperatingHoursPerDay: Number(netOperatingHoursPerDay.toFixed(2)),
    theoreticalUnitsPerDay: Number(theoreticalUnitsPerDay.toFixed(1)),
    adjustedUnitsPerDay: Number(adjustedUnitsPerDay.toFixed(1)),
  };
}

export function calculateOee(params: {
  plannedProductionMin: number;
  downtimeMin: number;
  idealCycleSecPerUnit: number;
  totalCount: number;
  goodCount: number;
}): {
  ok: boolean;
  error?: string;
  runTimeMin: number;
  availabilityPct: number;
  performancePct: number;
  qualityPct: number;
  oeePct: number;
} {
  const {plannedProductionMin, downtimeMin, idealCycleSecPerUnit, totalCount, goodCount} = params;
  if (
    ![plannedProductionMin, downtimeMin, idealCycleSecPerUnit, totalCount, goodCount].every(Number.isFinite) ||
    plannedProductionMin <= 0 ||
    downtimeMin < 0 ||
    downtimeMin > plannedProductionMin ||
    idealCycleSecPerUnit <= 0 ||
    totalCount < 0 ||
    goodCount < 0 ||
    goodCount > totalCount
  ) {
    return {ok: false, error: 'Check time values, cycle time (>0), and counts (0 <= good <= total).', runTimeMin: 0, availabilityPct: 0, performancePct: 0, qualityPct: 0, oeePct: 0};
  }
  const runTimeMin = plannedProductionMin - downtimeMin;
  const availability = runTimeMin / plannedProductionMin;
  const performance = runTimeMin > 0 ? (idealCycleSecPerUnit * totalCount) / (runTimeMin * 60) : 0;
  const quality = totalCount > 0 ? goodCount / totalCount : 0;
  const oee = availability * performance * quality;
  return {
    ok: true,
    runTimeMin: Number(runTimeMin.toFixed(2)),
    availabilityPct: Number((availability * 100).toFixed(2)),
    performancePct: Number((performance * 100).toFixed(2)),
    qualityPct: Number((quality * 100).toFixed(2)),
    oeePct: Number((oee * 100).toFixed(2)),
  };
}

export interface BomLineItem {
  id: string;
  parentAssembly: string;
  componentSku: string;
  componentName: string;
  qtyPerParent: number;
  unit: string;
  scrapPct: number;
  subassemblyMultiplier?: number;
}

export interface BomRequirementSummary {
  componentSku: string;
  componentName: string;
  unit: string;
  netRequired: number;
  grossWithScrap: number;
}

export function explodeBomRequirements(lines: BomLineItem[], targetBuildQty: number): BomRequirementSummary[] {
  const safeTarget = Math.max(0, Number(targetBuildQty) || 0);
  const map = new Map<string, BomRequirementSummary>();
  for (const l of lines) {
    const subMult = Math.max(0, Number(l.subassemblyMultiplier ?? 1));
    const net = safeTarget * (Number(l.qtyPerParent) || 0) * subMult;
    const gross = net * (1 + Math.max(0, Number(l.scrapPct) || 0) / 100);
    const key = `${l.componentSku.trim().toUpperCase()}||${l.unit.trim()}`;
    const existing = map.get(key);
    if (existing) {
      existing.netRequired = Number((existing.netRequired + net).toFixed(3));
      existing.grossWithScrap = Number((existing.grossWithScrap + gross).toFixed(3));
    } else {
      map.set(key, {
        componentSku: l.componentSku.trim(),
        componentName: l.componentName.trim(),
        unit: l.unit.trim() || 'pcs',
        netRequired: Number(net.toFixed(3)),
        grossWithScrap: Number(gross.toFixed(3)),
      });
    }
  }
  return Array.from(map.values());
}

export function calculateProductionWaste(params: {
  inputQty: number;
  goodOutputQty: number;
  scrapQty: number;
}): {
  ok: boolean;
  error?: string;
  scrapPctOfInput: number;
  goodYieldPct: number;
  unaccountedGap: number;
} {
  const {inputQty, goodOutputQty, scrapQty} = params;
  if (![inputQty, goodOutputQty, scrapQty].every(Number.isFinite) || inputQty <= 0 || goodOutputQty < 0 || scrapQty < 0) {
    return {ok: false, error: 'Input must be positive and output/scrap non-negative.', scrapPctOfInput: 0, goodYieldPct: 0, unaccountedGap: 0};
  }
  const scrapPctOfInput = (scrapQty / inputQty) * 100;
  const goodYieldPct = (goodOutputQty / inputQty) * 100;
  const unaccountedGap = inputQty - (goodOutputQty + scrapQty);
  return {
    ok: true,
    scrapPctOfInput: Number(scrapPctOfInput.toFixed(2)),
    goodYieldPct: Number(goodYieldPct.toFixed(2)),
    unaccountedGap: Number(unaccountedGap.toFixed(3)),
  };
}

export function calculateYieldFpyRty(stages: Array<{name: string; unitsStarted: number; unitsPassedFirstPass: number}>): {
  ok: boolean;
  error?: string;
  stageFpyPcts: Array<{name: string; fpyPct: number}>;
  rtyPct: number;
} {
  if (!stages.length) return {ok: false, error: 'Add at least one process step.', stageFpyPcts: [], rtyPct: 0};
  let rty = 1;
  const stageFpyPcts: Array<{name: string; fpyPct: number}> = [];
  for (const st of stages) {
    if (!Number.isFinite(st.unitsStarted) || st.unitsStarted <= 0 || !Number.isFinite(st.unitsPassedFirstPass) || st.unitsPassedFirstPass < 0 || st.unitsPassedFirstPass > st.unitsStarted) {
      return {ok: false, error: `Invalid counts in step "${st.name}" (0 <= passed <= started, started > 0).`, stageFpyPcts: [], rtyPct: 0};
    }
    const fpy = st.unitsPassedFirstPass / st.unitsStarted;
    rty *= fpy;
    stageFpyPcts.push({name: st.name, fpyPct: Number((fpy * 100).toFixed(2))});
  }
  return {ok: true, stageFpyPcts, rtyPct: Number((rty * 100).toFixed(2))};
}

export interface GenealogyLink {
  id: string;
  inputLot: string;
  outputBatch: string;
  materialName: string;
  qtyUsed: string;
  dateYmd: string;
}

export function traceLotGenealogy(links: GenealogyLink[], seedLot: string): {
  forwardAffectedBatches: string[];
  backwardSourceLots: string[];
  relatedLinks: GenealogyLink[];
} {
  const target = seedLot.trim().toLowerCase();
  if (!target) return {forwardAffectedBatches: [], backwardSourceLots: [], relatedLinks: []};

  // BFS forward: inputLot -> outputBatch
  const fwdVisited = new Set<string>([target]);
  const fwdQueue = [target];
  const forwardAffectedBatches: string[] = [];
  while (fwdQueue.length) {
    const cur = fwdQueue.shift()!;
    for (const l of links) {
      if (l.inputLot.trim().toLowerCase() === cur) {
        const outKey = l.outputBatch.trim().toLowerCase();
        if (!fwdVisited.has(outKey)) {
          fwdVisited.add(outKey);
          fwdQueue.push(outKey);
          forwardAffectedBatches.push(l.outputBatch.trim());
        }
      }
    }
  }

  // BFS backward: outputBatch -> inputLot
  const bwdVisited = new Set<string>([target]);
  const bwdQueue = [target];
  const backwardSourceLots: string[] = [];
  while (bwdQueue.length) {
    const cur = bwdQueue.shift()!;
    for (const l of links) {
      if (l.outputBatch.trim().toLowerCase() === cur) {
        const inKey = l.inputLot.trim().toLowerCase();
        if (!bwdVisited.has(inKey)) {
          bwdVisited.add(inKey);
          bwdQueue.push(inKey);
          backwardSourceLots.push(l.inputLot.trim());
        }
      }
    }
  }

  const relatedLinks = links.filter((l) => {
    const inp = l.inputLot.trim().toLowerCase();
    const out = l.outputBatch.trim().toLowerCase();
    return fwdVisited.has(inp) || fwdVisited.has(out) || bwdVisited.has(inp) || bwdVisited.has(out);
  });

  return {forwardAffectedBatches, backwardSourceLots, relatedLinks};
}

export function computeDefectPareto(entries: Array<{defectType: string; qty: number}>): Array<{
  defectType: string;
  qty: number;
  pct: number;
  cumulativePct: number;
}> {
  const map = new Map<string, number>();
  for (const e of entries) {
    const key = e.defectType.trim() || 'Unspecified';
    map.set(key, (map.get(key) || 0) + Math.max(0, Number(e.qty) || 0));
  }
  const sorted = Array.from(map.entries())
    .map(([defectType, qty]) => ({defectType, qty}))
    .sort((a, b) => b.qty - a.qty);
  const total = sorted.reduce((s, x) => s + x.qty, 0);
  let cum = 0;
  return sorted.map((s) => {
    const pct = total > 0 ? (s.qty / total) * 100 : 0;
    cum += pct;
    return {
      defectType: s.defectType,
      qty: s.qty,
      pct: Number(pct.toFixed(1)),
      cumulativePct: Number(Math.min(100, cum).toFixed(1)),
    };
  });
}

// ASTM E2587 / Montgomery SPC Constants for subgroup sizes n = 2..10
export const SPC_CONSTANTS: Record<number, {A2: number; D3: number; D4: number; d2: number}> = {
  2: {A2: 1.88, D3: 0, D4: 3.267, d2: 1.128},
  3: {A2: 1.023, D3: 0, D4: 2.574, d2: 1.693},
  4: {A2: 0.729, D3: 0, D4: 2.282, d2: 2.059},
  5: {A2: 0.577, D3: 0, D4: 2.114, d2: 2.326},
  6: {A2: 0.483, D3: 0, D4: 2.004, d2: 2.534},
  7: {A2: 0.419, D3: 0.076, D4: 1.924, d2: 2.704},
  8: {A2: 0.373, D3: 0.136, D4: 1.864, d2: 2.847},
  9: {A2: 0.337, D3: 0.184, D4: 1.816, d2: 2.97},
  10: {A2: 0.308, D3: 0.223, D4: 1.777, d2: 3.078},
};

export interface SpcChartPoint {
  index: number;
  value: number;
  ucl: number;
  cl: number;
  lcl: number;
  outOfControl: boolean;
}

export function computeXbarRChart(subgroups: number[][]): {
  ok: boolean;
  error?: string;
  subgroupSize: number;
  xDoubleBar: number;
  rBar: number;
  xChart: SpcChartPoint[];
  rChart: SpcChartPoint[];
} {
  if (subgroups.length < 2) return {ok: false, error: 'Enter at least 2 subgroups.', subgroupSize: 0, xDoubleBar: 0, rBar: 0, xChart: [], rChart: []};
  const n = subgroups[0].length;
  if (n < 2 || n > 10 || subgroups.some((sg) => sg.length !== n || sg.some((v) => !Number.isFinite(v)))) {
    return {ok: false, error: 'All subgroups must have identical size (between 2 and 10 measurements per subgroup).', subgroupSize: n, xDoubleBar: 0, rBar: 0, xChart: [], rChart: []};
  }
  const c = SPC_CONSTANTS[n];
  const means = subgroups.map((sg) => sg.reduce((s, x) => s + x, 0) / n);
  const ranges = subgroups.map((sg) => Math.max(...sg) - Math.min(...sg));
  const xDoubleBar = means.reduce((s, x) => s + x, 0) / means.length;
  const rBar = ranges.reduce((s, x) => s + x, 0) / ranges.length;
  const xUcl = xDoubleBar + c.A2 * rBar;
  const xLcl = xDoubleBar - c.A2 * rBar;
  const rUcl = c.D4 * rBar;
  const rLcl = c.D3 * rBar;

  return {
    ok: true,
    subgroupSize: n,
    xDoubleBar: Number(xDoubleBar.toFixed(4)),
    rBar: Number(rBar.toFixed(4)),
    xChart: means.map((v, i) => ({
      index: i + 1,
      value: Number(v.toFixed(4)),
      ucl: Number(xUcl.toFixed(4)),
      cl: Number(xDoubleBar.toFixed(4)),
      lcl: Number(xLcl.toFixed(4)),
      outOfControl: v > xUcl || v < xLcl,
    })),
    rChart: ranges.map((v, i) => ({
      index: i + 1,
      value: Number(v.toFixed(4)),
      ucl: Number(rUcl.toFixed(4)),
      cl: Number(rBar.toFixed(4)),
      lcl: Number(rLcl.toFixed(4)),
      outOfControl: v > rUcl || v < rLcl,
    })),
  };
}

export function computePChart(samples: Array<{inspected: number; defective: number}>): {
  ok: boolean;
  error?: string;
  pBar: number;
  points: SpcChartPoint[];
} {
  if (samples.length < 2) return {ok: false, error: 'Enter at least 2 inspection samples.', pBar: 0, points: []};
  for (const s of samples) {
    if (!Number.isFinite(s.inspected) || s.inspected <= 0 || !Number.isFinite(s.defective) || s.defective < 0 || s.defective > s.inspected) {
      return {ok: false, error: 'Each sample requires inspected > 0 and 0 <= defective <= inspected.', pBar: 0, points: []};
    }
  }
  const sumN = samples.reduce((a, b) => a + b.inspected, 0);
  const sumD = samples.reduce((a, b) => a + b.defective, 0);
  const pBar = sumD / sumN;
  const points: SpcChartPoint[] = samples.map((s, i) => {
    const p = s.defective / s.inspected;
    const sigma = Math.sqrt(Math.max(0, (pBar * (1 - pBar)) / s.inspected));
    const ucl = Math.min(1, pBar + 3 * sigma);
    const lcl = Math.max(0, pBar - 3 * sigma);
    return {
      index: i + 1,
      value: Number(p.toFixed(4)),
      ucl: Number(ucl.toFixed(4)),
      cl: Number(pBar.toFixed(4)),
      lcl: Number(lcl.toFixed(4)),
      outOfControl: p > ucl || p < lcl,
    };
  });
  return {ok: true, pBar: Number(pBar.toFixed(4)), points};
}

export function computeCChart(counts: number[]): {
  ok: boolean;
  error?: string;
  cBar: number;
  points: SpcChartPoint[];
} {
  if (counts.length < 2 || counts.some((c) => !Number.isFinite(c) || c < 0)) {
    return {ok: false, error: 'Enter at least 2 non-negative defect counts.', cBar: 0, points: []};
  }
  const cBar = counts.reduce((s, x) => s + x, 0) / counts.length;
  const ucl = cBar + 3 * Math.sqrt(cBar);
  const lcl = Math.max(0, cBar - 3 * Math.sqrt(cBar));
  return {
    ok: true,
    cBar: Number(cBar.toFixed(3)),
    points: counts.map((v, i) => ({
      index: i + 1,
      value: v,
      ucl: Number(ucl.toFixed(3)),
      cl: Number(cBar.toFixed(3)),
      lcl: Number(lcl.toFixed(3)),
      outOfControl: v > ucl || v < lcl,
    })),
  };
}

export function calculateProcessCapability(params: {
  values: number[];
  lsl: number;
  usl: number;
}): {
  ok: boolean;
  error?: string;
  n: number;
  mean: number;
  sigma: number;
  cp: number;
  cpu: number;
  cpl: number;
  cpk: number;
  outOfSpecCount: number;
  warnings: string[];
} {
  const {values, lsl, usl} = params;
  if (!Number.isFinite(lsl) || !Number.isFinite(usl) || usl <= lsl) {
    return {ok: false, error: 'USL must be strictly greater than LSL.', n: 0, mean: 0, sigma: 0, cp: 0, cpu: 0, cpl: 0, cpk: 0, outOfSpecCount: 0, warnings: []};
  }
  if (values.length < 2) {
    return {ok: false, error: 'Enter at least 2 numeric measurements.', n: values.length, mean: 0, sigma: 0, cp: 0, cpu: 0, cpl: 0, cpk: 0, outOfSpecCount: 0, warnings: []};
  }
  const n = values.length;
  const mean = values.reduce((s, x) => s + x, 0) / n;
  const variance = values.reduce((s, x) => s + (x - mean) * (x - mean), 0) / (n - 1);
  const sigma = Math.sqrt(variance);
  if (sigma <= 0) {
    return {ok: false, error: 'Sample standard deviation is zero (all measurements identical); Cp/Cpk undefined.', n, mean, sigma: 0, cp: 0, cpu: 0, cpl: 0, cpk: 0, outOfSpecCount: 0, warnings: []};
  }
  const cp = (usl - lsl) / (6 * sigma);
  const cpu = (usl - mean) / (3 * sigma);
  const cpl = (mean - lsl) / (3 * sigma);
  const cpk = Math.min(cpu, cpl);
  const outOfSpecCount = values.filter((v) => v < lsl || v > usl).length;

  const warnings: string[] = [];
  if (n < 30) {
    warnings.push(`Small sample size (n=${n} < 30): capability indices carry wide confidence uncertainty.`);
  }
  warnings.push('Assumes an in-control (statistically stable) and approximately normal process distribution.');

  return {
    ok: true,
    n,
    mean: Number(mean.toFixed(4)),
    sigma: Number(sigma.toFixed(4)),
    cp: Number(cp.toFixed(3)),
    cpu: Number(cpu.toFixed(3)),
    cpl: Number(cpl.toFixed(3)),
    cpk: Number(cpk.toFixed(3)),
    outOfSpecCount,
    warnings,
  };
}

export interface ToleranceStackContributor {
  id: string;
  label: string;
  direction: 1 | -1;
  nominal: number;
  plusTol: number;
  minusTol: number;
}

export function calculateToleranceStackUp(items: ToleranceStackContributor[]): {
  ok: boolean;
  error?: string;
  nominalResult: number;
  meanShiftResult: number;
  worstCasePlus: number;
  worstCaseMinus: number;
  worstCaseMin: number;
  worstCaseMax: number;
  rssHalfBand: number;
  rssMin: number;
  rssMax: number;
  contributors: Array<{label: string; halfBand: number; wcSharePct: number; rssVarianceSharePct: number}>;
} {
  if (!items.length) {
    return {ok: false, error: 'Add at least one dimension to the stack.', nominalResult: 0, meanShiftResult: 0, worstCasePlus: 0, worstCaseMinus: 0, worstCaseMin: 0, worstCaseMax: 0, rssHalfBand: 0, rssMin: 0, rssMax: 0, contributors: []};
  }
  let nominalResult = 0;
  let meanShiftResult = 0;
  let wcMax = 0;
  let wcMin = 0;
  let sumHalfBands = 0;
  let sumVar = 0;

  const prepared = items.map((it) => {
    const dir = it.direction === -1 ? -1 : 1;
    const nom = Number(it.nominal) || 0;
    const pTol = Math.max(0, Number(it.plusTol) || 0);
    const mTol = Math.max(0, Number(it.minusTol) || 0);
    const signedMax = dir === 1 ? nom + pTol : -(nom - mTol);
    const signedMin = dir === 1 ? nom - mTol : -(nom + pTol);
    const midpoint = (signedMax + signedMin) / 2;
    const halfBand = (signedMax - signedMin) / 2;
    nominalResult += dir * nom;
    meanShiftResult += midpoint;
    wcMax += signedMax;
    wcMin += signedMin;
    sumHalfBands += halfBand;
    sumVar += halfBand * halfBand;
    return {label: it.label || 'Dimension', halfBand};
  });

  const rssHalfBand = Math.sqrt(sumVar);
  const contributors = prepared.map((p) => ({
    label: p.label,
    halfBand: Number(p.halfBand.toFixed(4)),
    wcSharePct: sumHalfBands > 0 ? Number(((p.halfBand / sumHalfBands) * 100).toFixed(1)) : 0,
    rssVarianceSharePct: sumVar > 0 ? Number((((p.halfBand * p.halfBand) / sumVar) * 100).toFixed(1)) : 0,
  }));

  return {
    ok: true,
    nominalResult: Number(nominalResult.toFixed(4)),
    meanShiftResult: Number(meanShiftResult.toFixed(4)),
    worstCasePlus: Number((wcMax - nominalResult).toFixed(4)),
    worstCaseMinus: Number((nominalResult - wcMin).toFixed(4)),
    worstCaseMin: Number(wcMin.toFixed(4)),
    worstCaseMax: Number(wcMax.toFixed(4)),
    rssHalfBand: Number(rssHalfBand.toFixed(4)),
    rssMin: Number((meanShiftResult - rssHalfBand).toFixed(4)),
    rssMax: Number((meanShiftResult + rssHalfBand).toFixed(4)),
    contributors,
  };
}

export function calculateCuttingSpeedAndFeed(params: {
  unitSystem: 'metric' | 'imperial';
  toolDiameter: number;
  surfaceSpeed: number;
  flutes: number;
  chipLoadPerTooth: number;
}): {
  ok: boolean;
  error?: string;
  spindleRpm: number;
  feedRate: number;
  plungeFeedEst: number;
  speedUnit: string;
  feedUnit: string;
} {
  const {unitSystem, toolDiameter, surfaceSpeed, flutes, chipLoadPerTooth} = params;
  if (![toolDiameter, surfaceSpeed, flutes, chipLoadPerTooth].every(Number.isFinite) || toolDiameter <= 0 || surfaceSpeed <= 0 || flutes <= 0 || chipLoadPerTooth <= 0) {
    return {ok: false, error: 'Tool diameter, surface speed, flutes, and chip load must be positive.', spindleRpm: 0, feedRate: 0, plungeFeedEst: 0, speedUnit: '', feedUnit: ''};
  }
  const rpm =
    unitSystem === 'metric'
      ? (1000 * surfaceSpeed) / (Math.PI * toolDiameter)
      : (12 * surfaceSpeed) / (Math.PI * toolDiameter);
  const feedRate = rpm * flutes * chipLoadPerTooth;
  return {
    ok: true,
    spindleRpm: Math.round(rpm),
    feedRate: Number(feedRate.toFixed(1)),
    plungeFeedEst: Number((feedRate * 0.4).toFixed(1)),
    speedUnit: unitSystem === 'metric' ? 'm/min' : 'SFM',
    feedUnit: unitSystem === 'metric' ? 'mm/min' : 'IPM',
  };
}

export function generateBoltHoleCircle(params: {
  centerX: number;
  centerY: number;
  pcdRadius: number;
  holeCount: number;
  startAngleDeg: number;
}): Array<{index: number; angleDeg: number; x: number; y: number}> {
  const {centerX, centerY, pcdRadius, holeCount, startAngleDeg} = params;
  const count = Math.max(1, Math.min(72, Math.round(holeCount)));
  const r = Math.max(0, pcdRadius);
  const out: Array<{index: number; angleDeg: number; x: number; y: number}> = [];
  for (let i = 0; i < count; i++) {
    const angleDeg = startAngleDeg + (360 * i) / count;
    const rad = (angleDeg * Math.PI) / 180;
    out.push({
      index: i + 1,
      angleDeg: Number((angleDeg % 360).toFixed(2)),
      x: Number((centerX + r * Math.cos(rad)).toFixed(4)),
      y: Number((centerY + r * Math.sin(rad)).toFixed(4)),
    });
  }
  return out;
}
