import React, {useMemo, useState} from 'react';
import {ArrowLeftRight} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {formatNumber, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  CLOTHING_SIZE_MEN,
  CLOTHING_SIZE_WOMEN,
  COOKING_INGREDIENTS,
  type CookingUnit,
  SHOE_SIZE_CHART,
  type TypographyUnit,
  convertCookingMeasurement,
  convertDimensionValue,
  convertMapScale,
  convertScreenPpi,
  convertSoundLevel,
  convertTypographyUnits,
  speedOfSoundCelsius,
} from './conversionEngines';
import {
  CookingTempConverter,
  ElectricalCombinedConverter,
  FabricWeightConverter,
  ImageResolutionConverter,
  LightCombinedConverter,
  MagneticCombinedConverter,
  PressureAltitudeConverter,
  RainfallCombinedConverter,
  ViscosityCombinedConverter,
} from './extras';
import {DIMENSIONS} from './unitTables';

const UniversalUnitConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const dimKey = tool.defaultParams?.dim || 'length';
  const dim = DIMENSIONS[dimKey] || DIMENSIONS.length;
  const {logToolUsage} = useApp();

  const [valueStr, setValueStr] = useState('1');
  const [fromId, setFromId] = useState(dim.units[0]?.id || '');
  const [toId, setToId] = useState(dim.units[Math.min(1, dim.units.length - 1)]?.id || '');
  const [precision, setPrecision] = useState(6);
  const [unitQuery, setUnitQuery] = useState('');
  const [machTempC, setMachTempC] = useState('15');
  const [normAngle, setNormAngle] = useState<'none' | '0_360' | '-180_180'>('none');

  const filteredUnits = useMemo(() => {
    const q = unitQuery.trim().toLowerCase();
    if (!q) return dim.units;
    const matches = dim.units.filter(
      (u) =>
        u.label.toLowerCase().includes(q) ||
        u.symbol.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
    );
    return matches.length ? matches : dim.units;
  }, [dim.units, unitQuery]);

  const activeFrom = dim.units.find((u) => u.id === fromId) || dim.units[0];
  const activeTo = dim.units.find((u) => u.id === toId) || dim.units[Math.min(1, dim.units.length - 1)];

  const machSpeedMs = useMemo(() => {
    const t = Number(machTempC);
    return speedOfSoundCelsius(Number.isFinite(t) ? t : 15);
  }, [machTempC]);

  const conv = useMemo(
    () =>
      convertDimensionValue(dimKey, valueStr, activeFrom.id, activeTo.id, {
        machSpeedMs,
        normalizeAngle: dimKey === 'angle' ? normAngle : 'none',
      }),
    [dimKey, valueStr, activeFrom.id, activeTo.id, machSpeedMs, normAngle]
  );

  const formattedResult = conv.ok ? formatNumber(conv.data.output, precision) : '—';

  const handleSwap = () => {
    const prevFrom = activeFrom.id;
    const prevTo = activeTo.id;
    setFromId(prevTo);
    setToId(prevFrom);
  };

  const resetAll = () => {
    setValueStr('1');
    setPrecision(6);
    setUnitQuery('');
    setMachTempC('15');
    setNormAngle('none');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation={dim.formulaHint}
      copyText={conv.ok ? `${valueStr} ${activeFrom.symbol} = ${formattedResult} ${activeTo.symbol}` : undefined}
      onReset={resetAll}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <input
            type="search"
            value={unitQuery}
            onChange={(e) => setUnitQuery(e.target.value)}
            placeholder={`Search ${dim.title.toLowerCase()} units (name or symbol)...`}
            className="w-full sm:max-w-sm min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
          />
          {unitQuery && (
            <span className="text-[11px] font-mono text-slate-500">
              Showing {filteredUnits.length} of {dim.units.length} units
            </span>
          )}
        </div>

        {(dimKey === 'speed' || dimKey === 'angle') && (
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center gap-4 text-xs">
            {dimKey === 'speed' && (
              <>
                <label className="flex items-center gap-2">
                  <span>ISA Air Temp for Mach (°C):</span>
                  <input
                    type="number"
                    value={machTempC}
                    onChange={(e) => setMachTempC(e.target.value)}
                    className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </label>
                <span className="font-mono text-slate-500">Mach 1 = {machSpeedMs.toFixed(2)} m/s</span>
              </>
            )}
            {dimKey === 'angle' && (
              <div className="flex flex-wrap items-center gap-2">
                <span>Normalize Angle:</span>
                {(
                  [
                    ['none', 'Raw'],
                    ['0_360', '[0°, 360°)'],
                    ['-180_180', '[−180°, 180°)'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setNormAngle(k)}
                    className={`px-2.5 py-1 rounded text-xs font-mono ${
                      normAngle === k
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-end">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              From Value ({activeFrom.symbol})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={valueStr}
              onChange={(e) => setValueStr(e.target.value)}
              placeholder="Enter number or e-notation (e.g. 1.5e6)"
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm text-slate-900 dark:text-white"
            />
            <select
              value={activeFrom.id}
              onChange={(e) => setFromId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-800 dark:text-slate-100"
            >
              {filteredUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol}){u.note ? ` — ${u.note}` : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap units"
            className="min-h-[44px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center self-center md:mb-1"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Converted Result ({activeTo.symbol})
            </label>
            <div className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30 font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums break-all">
              {conv.ok ? `${formattedResult} ${activeTo.symbol}` : '—'}
            </div>
            <select
              value={activeTo.id}
              onChange={(e) => setToId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-800 dark:text-slate-100"
            >
              {filteredUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol}){u.note ? ` — ${u.note}` : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!conv.ok && (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {conv.error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <label htmlFor="prec-range" className="font-medium">
              Precision: <span className="font-mono font-bold text-slate-900 dark:text-white">{precision}</span> digits
            </label>
            <input
              id="prec-range"
              type="range"
              min={2}
              max={12}
              value={precision}
              onChange={(e) => setPrecision(Number(e.target.value))}
              className="w-28"
            />
          </div>
          <button
            type="button"
            disabled={!conv.ok}
            onClick={() =>
              conv.ok &&
              logToolUsage(
                tool.id,
                tool.name,
                tool.category,
                `${valueStr} ${activeFrom.symbol} = ${formattedResult} ${activeTo.symbol}`
              )
            }
            className="min-h-[44px] px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium disabled:opacity-40"
          >
            Save to History
          </button>
        </div>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            All {dim.title} Equivalents
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredUnits.map((u) => {
              const row = conv.ok ? conv.data.all.find((x) => x.id === u.id) : null;
              const v = row ? row.value : NaN;
              return (
                <div
                  key={u.id}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-slate-600 dark:text-slate-400 truncate">{u.label}</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                    {Number.isFinite(v) ? formatNumber(v, precision) : '—'} {u.symbol}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const TimeDurationConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'units' | 'calendar'>('units');
  const [val, setVal] = useState('365');
  const [unit, setUnit] = useState('days');
  const [startDate, setStartDate] = useState('2026-01-01');
  const [endDate, setEndDate] = useState('2026-12-31');

  const factors: Record<string, {label: string; sec: number}> = {
    ns: {label: 'Nanoseconds', sec: 1e-9},
    us: {label: 'Microseconds', sec: 1e-6},
    ms: {label: 'Milliseconds', sec: 1e-3},
    s: {label: 'Seconds', sec: 1},
    min: {label: 'Minutes', sec: 60},
    hr: {label: 'Hours', sec: 3600},
    days: {label: 'Days (24h)', sec: 86400},
    wk: {label: 'Weeks', sec: 604800},
    mo: {label: 'Mean Gregorian Month (30.436875 d)', sec: 2629746},
    yr: {label: 'Gregorian Year (365.2425 d)', sec: 31556952},
    dec: {label: 'Decade', sec: 315569520},
    cen: {label: 'Century', sec: 3155695200},
    mil: {label: 'Millennium', sec: 31556952000},
  };

  const num = Number(val);
  const validNum = val.trim() !== '' && Number.isFinite(num) && num >= 0;
  const totalSec = validNum ? num * (factors[unit]?.sec || 1) : NaN;
  const calendarMs = new Date(endDate).getTime() - new Date(startDate).getTime();
  const calendarDays = Number.isFinite(calendarMs) ? calendarMs / 86400000 : NaN;

  const calBreakdown = useMemo(() => {
    const s = new Date(startDate + 'T00:00:00Z');
    const e = new Date(endDate + 'T00:00:00Z');
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
    const sign = e >= s ? 1 : -1;
    const [d1, d2] = e >= s ? [s, e] : [e, s];
    let years = d2.getUTCFullYear() - d1.getUTCFullYear();
    let months = d2.getUTCMonth() - d1.getUTCMonth();
    let days = d2.getUTCDate() - d1.getUTCDate();
    if (days < 0) {
      months -= 1;
      const prevMonthDays = new Date(Date.UTC(d2.getUTCFullYear(), d2.getUTCMonth(), 0)).getUTCDate();
      days += prevMonthDays;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    const leapYears: number[] = [];
    for (let y = d1.getUTCFullYear(); y <= d2.getUTCFullYear(); y++) {
      if ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) leapYears.push(y);
    }
    return {sign, years, months, days, totalMonths: years * 12 + months, leapYears};
  }, [startDate, endDate]);

  const copySummary =
    mode === 'units'
      ? Number.isFinite(totalSec)
        ? `${val} ${factors[unit]?.label} = ${formatNumber(totalSec, 6)} seconds`
        : undefined
      : Number.isFinite(calendarDays)
        ? `${startDate} to ${endDate}: ${calendarDays} days`
        : undefined;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Unit mode uses exact mean Gregorian lengths (365.2425 days/year). Calendar-date mode calculates exact elapsed days between two dates including leap years."
      copyText={copySummary}
      onReset={() => {
        setVal('365');
        setUnit('days');
        setStartDate('2026-01-01');
        setEndDate('2026-12-31');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMode('units')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-medium ${mode === 'units' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}
          >
            Standard Time Units
          </button>
          <button
            type="button"
            onClick={() => setMode('calendar')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-medium ${mode === 'calendar' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}
          >
            Calendar-Date Mode
          </button>
        </div>

        {mode === 'units' ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="number"
                min={0}
                value={val}
                onChange={(e) => setVal(e.target.value)}
                className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {Object.entries(factors).map(([k, f]) => (
                  <option key={k} value={k}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            {!validNum && (
              <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
                Enter a non-negative duration value.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {Object.entries(factors).map(([k, f]) => (
                <div key={k} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between text-xs">
                  <span className="text-slate-500">{f.label}</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {Number.isFinite(totalSec) ? formatNumber(totalSec / f.sec, 6) : '—'}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Start Date</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">End Date</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-sm space-y-1">
              {calBreakdown && (
                <div>
                  Exact Calendar Span:{' '}
                  <strong>
                    {calBreakdown.sign < 0 ? '−' : ''}
                    {calBreakdown.years} yr, {calBreakdown.months} mo, {calBreakdown.days} d
                  </strong>{' '}
                  ({calBreakdown.totalMonths} full calendar months)
                </div>
              )}
              <div>Exact Days: <strong>{Number.isFinite(calendarDays) ? calendarDays : '—'}</strong> days</div>
              <div>Weeks: <strong>{Number.isFinite(calendarDays) ? (calendarDays / 7).toFixed(3) : '—'}</strong> weeks</div>
              <div>Hours: <strong>{Number.isFinite(calendarDays) ? (calendarDays * 24).toLocaleString() : '—'}</strong> hours</div>
              <div>Seconds: <strong>{Number.isFinite(calendarDays) ? (calendarDays * 86400).toLocaleString() : '—'}</strong> s</div>
              {calBreakdown && (
                <div className="text-xs text-slate-500">
                  Leap years in span: {calBreakdown.leapYears.length ? calBreakdown.leapYears.join(', ') : 'None'}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const CookingConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState<CookingUnit>('cup');
  const [system, setSystem] = useState<'us' | 'metric'>('us');
  const [ing, setIng] = useState<string>('flour');

  const res = useMemo(
    () => convertCookingMeasurement(amount, unit, system, ing),
    [amount, unit, system, ing]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Supports pure volume conversions (tsp, tbsp, fl oz, cup, pint, quart, mL, L) across US Customary (236.59 mL/cup) and Metric (250 mL/cup) standards, plus density-based gram conversions."
      copyText={
        res.ok
          ? `${amount} ${unit} (${system.toUpperCase()}) = ${res.data.ml.toFixed(1)} mL (${res.data.cup.toFixed(3)} cups${res.data.grams !== null ? `, ${res.data.grams.toFixed(1)} g` : ''})`
          : undefined
      }
      onReset={() => {
        setAmount('1');
        setUnit('cup');
        setSystem('us');
        setIng('flour');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {([['us', 'US Customary (1 cup = 236.6 mL)'], ['metric', 'Metric Culinary (1 cup = 250 mL)']] as const).map(
            ([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSystem(k)}
                className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-medium ${
                  system === k
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                {lbl}
              </button>
            )
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Amount</label>
            <input
              type="number"
              min={0}
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Unit</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as CookingUnit)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="tsp">Teaspoons (tsp)</option>
              <option value="tbsp">Tablespoons (tbsp)</option>
              <option value="floz">Fluid Ounces (fl oz)</option>
              <option value="cup">Cups</option>
              <option value="pt">Pints (pt)</option>
              <option value="qt">Quarts (qt)</option>
              <option value="ml">Milliliters (mL)</option>
              <option value="l">Liters (L)</option>
              <option value="g">Grams (g, needs ingredient)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Ingredient Density</label>
            <select
              value={ing}
              onChange={(e) => setIng(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="none">None (volume only)</option>
              {COOKING_INGREDIENTS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.note})
                </option>
              ))}
            </select>
          </div>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {(
              [
                ['Cups', res.data.cup.toFixed(3)],
                ['Tablespoons', res.data.tbsp.toFixed(2)],
                ['Teaspoons', res.data.tsp.toFixed(2)],
                ['Fluid Ounces', res.data.floz.toFixed(2)],
                ['Pints', res.data.pt.toFixed(3)],
                ['Quarts', res.data.qt.toFixed(3)],
                ['Milliliters (mL)', res.data.ml.toFixed(1)],
                ['Liters (L)', res.data.l.toFixed(4)],
                ['Grams (weight)', res.data.grams !== null ? `${res.data.grams.toFixed(1)} g` : 'Select ingredient'],
              ] as const
            ).map(([label, v]) => (
              <div key={label} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-500">{label}</div>
                <div className="font-mono font-bold text-sm tabular-nums mt-0.5">{v}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const TypographyConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState('16');
  const [unit, setUnit] = useState<TypographyUnit>('px');
  const [rootPx, setRootPx] = useState(16);
  const [dpi, setDpi] = useState(96);

  const res = useMemo(
    () => convertTypographyUnits(val, unit, rootPx, dpi),
    [val, unit, rootPx, dpi]
  );

  const outputs = res.ok
    ? ([
        ['Pixels (px)', res.data.px],
        ['Points (pt)', res.data.pt],
        ['Picas (pc)', res.data.pc],
        ['rem (Root)', res.data.rem],
        ['em (Parent)', res.data.em],
        ['Millimeters (mm)', res.data.mm],
        ['Centimeters (cm)', res.data.cm],
        ['Inches (in)', res.data.in],
      ] as const)
    : [];

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="CSS reference pixel standard is 96 DPI (1 in = 72 pt = 6 pc = 2.54 cm = 96 CSS px). em scales relative to the parent element font size; rem scales relative to the root (<html>) font size."
      copyText={res.ok ? `${val} ${unit} = ${formatNumber(res.data.px, 4)} px (${formatNumber(res.data.pt, 4)} pt, ${formatNumber(res.data.rem, 4)} rem)` : undefined}
      onReset={() => {
        setVal('16');
        setUnit('px');
        setRootPx(16);
        setDpi(96);
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Value</label>
            <input
              type="number"
              step="any"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Unit</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as TypographyUnit)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="px">px</option>
              <option value="pt">pt</option>
              <option value="pc">pc</option>
              <option value="rem">rem</option>
              <option value="em">em</option>
              <option value="mm">mm</option>
              <option value="cm">cm</option>
              <option value="in">in</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Root / Parent (px)</label>
            <input
              type="number"
              min={1}
              value={rootPx}
              onChange={(e) => setRootPx(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">DPI / PPI</label>
            <input
              type="number"
              min={1}
              value={dpi}
              onChange={(e) => setDpi(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {outputs.map(([lbl, num]) => (
              <div key={lbl} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between text-xs">
                <span className="text-slate-500">{lbl}</span>
                <span className="font-mono font-bold tabular-nums">{formatNumber(num, 5)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const RadiationConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState('1');
  const [quantity, setQuantity] = useState<'equivalent' | 'absorbed' | 'activity'>('equivalent');
  const [unit, setUnit] = useState('mSv');

  const groups = {
    equivalent: {
      label: 'Equivalent / Effective Dose (1 Sv = 100 rem)',
      units: {Sv: 1, mSv: 1e-3, uSv: 1e-6, rem: 0.01, mrem: 1e-5},
    },
    absorbed: {
      label: 'Absorbed Dose (1 Gy = 100 rad)',
      units: {Gy: 1, mGy: 1e-3, rad: 0.01},
    },
    activity: {
      label: 'Radioactivity (1 Ci = 3.7 × 10¹⁰ Bq)',
      units: {Bq: 1, kBq: 1e3, MBq: 1e6, Ci: 3.7e10, mCi: 3.7e7},
    },
  };
  const g = groups[quantity];
  const factor = (g.units as Record<string, number>)[unit] ?? Object.values(g.units)[0];
  const numVal = Number(val);
  const valid = val.trim() !== '' && Number.isFinite(numVal) && numVal >= 0;
  const base = valid ? numVal * factor : NaN;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Absorbed dose (Gy/rad), equivalent dose (Sv/rem), and radioactivity (Bq/Ci) measure distinct physical quantities and cannot be converted directly across groups without radiation weighting factors or decay physics."
      copyText={valid ? Object.entries(g.units).map(([u, f]) => `${formatNumber(base / f, 6)} ${u}`).join(' = ') : undefined}
      onReset={() => {
        setQuantity('equivalent');
        setUnit('mSv');
        setVal('1');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {(['equivalent', 'absorbed', 'activity'] as const).map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQuantity(q);
                setUnit(Object.keys(groups[q].units)[0]);
              }}
              className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-medium capitalize ${quantity === q ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}
            >
              {q === 'equivalent' ? 'Equivalent Dose (Sv/rem)' : q === 'absorbed' ? 'Absorbed Dose (Gy/rad)' : 'Activity (Bq/Ci)'}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">{g.label}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="number"
            min={0}
            step="any"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            {Object.keys(g.units).map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>
        {!valid ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            Enter a non-negative radiation measurement.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {Object.entries(g.units).map(([u, f]) => (
              <div key={u} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between text-xs">
                <span className="font-semibold">{u}</span>
                <span className="font-mono tabular-nums">{formatNumber(base / f, 6)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const ConcentrationConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState('1');
  const [unit, setUnit] = useState<'pct' | 'permille' | 'M' | 'mM' | 'uM' | 'gL' | 'mgL' | 'ppm' | 'ppb'>('mM');
  const [molarMass, setMolarMass] = useState('58.44');

  const mm = Number(molarMass);
  const v = Number(val);
  const valid = val.trim() !== '' && Number.isFinite(v) && v >= 0 && Number.isFinite(mm) && mm > 0;

  // Aqueous approximation: 1 kg/L = 1,000 g/L => 1% w/v = 10 g/L, 1‰ = 1 g/L, 1 ppm ≈ 1 mg/L
  const gPerL = !valid
    ? NaN
    : unit === 'pct'
      ? v * 10
      : unit === 'permille' || unit === 'gL'
        ? v
        : unit === 'mgL' || unit === 'ppm'
          ? v * 1e-3
          : unit === 'ppb'
            ? v * 1e-6
            : unit === 'M'
              ? v * mm
              : unit === 'mM'
                ? v * 1e-3 * mm
                : v * 1e-6 * mm;

  const molPerL = valid ? gPerL / mm : NaN;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Percentage (%, 10 g/L w/v), permille (‰, 1 g/L), ppm (≈ 1 mg/L), and ppb (≈ 1 μg/L) assume dilute aqueous solution (~1 kg/L). Molarity (M, mM, μM) uses Molar Mass (g/mol)."
      copyText={valid ? `${val} ${unit} = ${formatNumber(molPerL, 6)} mol/L = ${formatNumber(gPerL * 1e3, 4)} ppm` : undefined}
      onReset={() => {
        setVal('1');
        setUnit('mM');
        setMolarMass('58.44');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Value</label>
            <input
              type="number"
              min={0}
              step="any"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Unit</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as typeof unit)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="pct">Percentage (% w/v / aqueous)</option>
              <option value="permille">Permille (‰ / g/L)</option>
              <option value="ppm">ppm (mg/L aqueous)</option>
              <option value="ppb">ppb (μg/L aqueous)</option>
              <option value="gL">g/L</option>
              <option value="mgL">mg/L</option>
              <option value="M">Molar (M / mol/L)</option>
              <option value="mM">Millimolar (mM)</option>
              <option value="uM">Micromolar (μM)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Molar Mass (g/mol)</label>
            <input
              type="number"
              min={0.001}
              step="any"
              value={molarMass}
              onChange={(e) => setMolarMass(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
        </div>
        {!valid ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            Enter a non-negative value and a strictly positive molar mass (&gt; 0 g/mol).
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
            {[
              ['Percentage (%)', gPerL / 10],
              ['Permille (‰)', gPerL],
              ['ppm (aqueous)', gPerL * 1e3],
              ['ppb (aqueous)', gPerL * 1e6],
              ['g/L', gPerL],
              ['mg/L', gPerL * 1e3],
              ['M (mol/L)', molPerL],
              ['mM', molPerL * 1e3],
              ['μM', molPerL * 1e6],
            ].map(([lbl, num]) => (
              <div key={String(lbl)} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">{lbl}</div>
                <div className="font-mono font-bold tabular-nums mt-0.5">{formatNumber(num as number, 6)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const SoundLevelConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [valStr, setValStr] = useState('80');
  const [mode, setMode] = useState<'dB' | 'Pa' | 'mPa' | 'uPa'>('dB');
  const [refMicroPa, setRefMicroPa] = useState('20');

  const p0Pa = (Number(refMicroPa) || 0) * 1e-6;
  const res = useMemo(() => convertSoundLevel(valStr, mode, p0Pa), [valStr, mode, p0Pa]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Bidirectional sound pressure level converter: L_p (dB) = 20·log₁₀(p / p₀). Standard airborne hearing threshold reference p₀ = 20 μPa (underwater acoustics uses 1 μPa)."
      copyText={
        res.ok
          ? `${res.data.dB.toFixed(2)} dB SPL = ${formatNumber(res.data.pa, 5)} Pa (${formatNumber(res.data.nepers, 4)} Np)`
          : undefined
      }
      onReset={() => {
        setValStr('80');
        setMode('dB');
        setRefMicroPa('20');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Input Value</label>
            <input
              type="number"
              step="any"
              value={valStr}
              onChange={(e) => setValStr(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Input Scale</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="dB">Decibels (dB SPL)</option>
              <option value="Pa">Acoustic Pressure (Pa)</option>
              <option value="mPa">Millipascals (mPa)</option>
              <option value="uPa">Micropascals (μPa)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Reference p₀ (μPa)</label>
            <input
              type="number"
              step="any"
              value={refMicroPa}
              onChange={(e) => setRefMicroPa(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Level (dB SPL)</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">{formatNumber(res.data.dB, 4)} dB</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Pressure (Pa)</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">{formatNumber(res.data.pa, 5)} Pa</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Pressure (μPa)</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">{formatNumber(res.data.upa, 5)} μPa</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Acoustic Intensity</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">{formatNumber(res.data.intensityWm2, 5)} W/m²</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Amplitude Ratio</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">{formatNumber(res.data.nepers, 5)} Np</div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const AltitudeConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [valStr, setValStr] = useState('1500');
  const [unit, setUnit] = useState<'m' | 'km' | 'ft' | 'yd' | 'mi'>('m');

  const n = Number(valStr);
  const valid = valStr.trim() !== '' && Number.isFinite(n);
  const factors: Record<typeof unit, number> = {m: 1, km: 1000, ft: 0.3048, yd: 0.9144, mi: 1609.344};
  const m = valid ? n * factors[unit] : NaN;
  const km = valid ? m / 1000 : NaN;
  const feet = valid ? m / 0.3048 : NaN;
  const yards = valid ? m / 0.9144 : NaN;
  const miles = valid ? m / 1609.344 : NaN;
  const fl = valid ? feet / 100 : NaN;
  const clampedAlt = Math.max(-5000, Math.min(m, 11000));
  const isaPressureHpa = valid ? 1013.25 * Math.pow(1 - (0.0065 * clampedAlt) / 288.15, 5.25588) : NaN;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Converts elevation across meters, kilometers, feet, yards, and miles, plus optional International Standard Atmosphere (ISA) troposphere pressure estimate (up to 11,000 m)."
      copyText={valid ? `${formatNumber(m, 2)} m = ${formatNumber(feet, 2)} ft (FL${Math.max(0, Math.round(fl)).toString().padStart(3, '0')})` : undefined}
      onReset={() => {
        setValStr('1500');
        setUnit('m');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Altitude / Elevation</label>
            <input
              type="number"
              step="any"
              value={valStr}
              onChange={(e) => setValStr(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Input Unit</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as typeof unit)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="m">Meters (m)</option>
              <option value="km">Kilometers (km)</option>
              <option value="ft">Feet (ft)</option>
              <option value="yd">Yards (yd)</option>
              <option value="mi">Miles (mi)</option>
            </select>
          </div>
        </div>
        {!valid ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            Enter a valid elevation number.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Meters</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">{formatNumber(m, 3)} m</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Kilometers</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">{formatNumber(km, 5)} km</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Feet</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">{formatNumber(feet, 2)} ft</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Yards</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">{formatNumber(yards, 2)} yd</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Miles</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">{formatNumber(miles, 5)} mi</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Flight Level</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">
                FL{Math.max(0, Math.round(fl)).toString().padStart(3, '0')}
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 sm:col-span-2">
              <div className="text-slate-500">ISA Barometric Model (Tropo ≤ 11 km)</div>
              <div className="font-mono font-bold text-base tabular-nums mt-1">
                {isaPressureHpa.toFixed(2)} hPa ({m > 11000 ? 'clamped to 11 km' : 'nominal ISA'})
              </div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const ShoeSizeConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [selectedCm, setSelectedCm] = useState(26.0);
  const [lookupSystem, setLookupSystem] = useState<'cm' | 'uk' | 'usMen' | 'usWomen' | 'eu'>('uk');

  const activeRow = useMemo(() => {
    let best = SHOE_SIZE_CHART[0];
    for (const r of SHOE_SIZE_CHART) {
      if (Math.abs(r.cm - selectedCm) < Math.abs(best.cm - selectedCm)) best = r;
    }
    return best;
  }, [selectedCm]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Bidirectional lookup table based on ISO 9407 Mondopoint (foot length in cm/mm) and standard UK/India, US Men, US Women, and EU footwear lasts."
      copyText={`Foot ${activeRow.cm} cm (Mondopoint ${Math.round(activeRow.cm * 10)} mm) — UK/IN ${activeRow.uk}, US Men ${activeRow.usMen}, US Women ${activeRow.usWomen}, EU ${activeRow.eu}`}
      onReset={() => {
        setSelectedCm(26.0);
        setLookupSystem('uk');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Look Up By Size System</label>
            <select
              value={lookupSystem}
              onChange={(e) => setLookupSystem(e.target.value as typeof lookupSystem)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="uk">UK / India Size</option>
              <option value="usMen">US Men</option>
              <option value="usWomen">US Women</option>
              <option value="eu">EU Size</option>
              <option value="cm">Foot Length (cm)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Select Size</label>
            <select
              value={String(activeRow.cm)}
              onChange={(e) => setSelectedCm(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
            >
              {SHOE_SIZE_CHART.map((r) => (
                <option key={r.cm} value={String(r.cm)}>
                  {lookupSystem === 'uk'
                    ? `UK/India ${r.uk} (${r.cm} cm)`
                    : lookupSystem === 'usMen'
                      ? `US Men ${r.usMen} (${r.cm} cm)`
                      : lookupSystem === 'usWomen'
                        ? `US Women ${r.usWomen} (${r.cm} cm)`
                        : lookupSystem === 'eu'
                          ? `EU ${r.eu} (${r.cm} cm)`
                          : `${r.cm.toFixed(1)} cm / ${Math.round(r.cm * 10)} mm`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          {[
            ['UK / India', activeRow.uk],
            ['US Men', activeRow.usMen],
            ['US Women', activeRow.usWomen],
            ['EU', activeRow.eu],
            ['Mondopoint', `${activeRow.cm.toFixed(1)} cm (${Math.round(activeRow.cm * 10)} mm)`],
          ].map(([lbl, v]) => (
            <div key={lbl} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">{lbl}</div>
              <div className="font-mono font-bold text-base mt-0.5">{v}</div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

const ClothingSizeConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fitGroup, setFitGroup] = useState<'men' | 'women'>('men');
  const [selectedIntl, setSelectedIntl] = useState<'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL'>('M');

  const rows = fitGroup === 'men' ? CLOTHING_SIZE_MEN : CLOTHING_SIZE_WOMEN;
  const active = rows.find((r) => r.intl === selectedIntl) || rows[2];

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Interactive regional apparel size converter for Men and Women across International (XS–XXL), US, UK, and EU sizing with typical body measurement guides."
      copyText={`${fitGroup === 'men' ? "Men's" : "Women's"} ${active.intl}: US ${active.us}, UK ${active.uk}, EU ${active.eu} (${fitGroup === 'men' ? 'Chest' : 'Bust'} ${active.chestOrBustCm}, Waist ${active.waistCm})`}
      onReset={() => {
        setFitGroup('men');
        setSelectedIntl('M');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {([['men', "Men's Sizing"], ['women', "Women's Sizing"]] as const).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFitGroup(k)}
                className={`min-h-[44px] px-4 py-1.5 rounded-lg text-xs font-semibold ${
                  fitGroup === k
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {rows.map((r) => (
              <button
                key={r.intl}
                type="button"
                onClick={() => setSelectedIntl(r.intl)}
                className={`min-h-[44px] px-3.5 rounded-lg font-mono text-xs font-bold ${
                  selectedIntl === r.intl
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {r.intl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          {[
            ['International', active.intl],
            ['US Size', active.us],
            ['UK Size', active.uk],
            ['EU Size', active.eu],
            [fitGroup === 'men' ? 'Chest' : 'Bust', active.chestOrBustCm],
            ['Waist', active.waistCm],
          ].map(([lbl, val]) => (
            <div key={lbl} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">{lbl}</div>
              <div className="font-mono font-bold text-base mt-0.5">{val}</div>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-3">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 px-3">Intl</th>
                <th className="py-2 px-3">US</th>
                <th className="py-2 px-3">UK</th>
                <th className="py-2 px-3">EU</th>
                <th className="py-2 px-3">{fitGroup === 'men' ? 'Chest' : 'Bust'}</th>
                <th className="py-2 px-3">Waist</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {rows.map((r) => (
                <tr
                  key={r.intl}
                  onClick={() => setSelectedIntl(r.intl)}
                  className={`cursor-pointer ${r.intl === selectedIntl ? 'bg-blue-50/70 dark:bg-blue-950/30 font-bold' : ''}`}
                >
                  <td className="py-2 px-3">{r.intl}</td>
                  <td className="py-2 px-3">{r.us}</td>
                  <td className="py-2 px-3">{r.uk}</td>
                  <td className="py-2 px-3">{r.eu}</td>
                  <td className="py-2 px-3">{r.chestOrBustCm}</td>
                  <td className="py-2 px-3">{r.waistCm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

const ScreenPpiCalculator: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [wStr, setWStr] = useState('2560');
  const [hStr, setHStr] = useState('1440');
  const [diagStr, setDiagStr] = useState('27');

  const diag = diagStr.trim() ? Number(diagStr) : undefined;
  const res = useMemo(() => convertScreenPpi(Number(wStr), Number(hStr), diag), [wStr, hStr, diag]);

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="PPI = √(W² + H²) ÷ diagonal inches. Leave diagonal blank to calculate pixel count, megapixels, and simplified aspect ratio without PPI."
      copyText={
        res.ok
          ? `${wStr}×${hStr} (${res.data.aspectRatio}, ${res.data.megapixels.toFixed(2)} MP${res.data.ppi !== null ? `, ${res.data.ppi.toFixed(1)} PPI` : ''})`
          : undefined
      }
      onReset={() => {
        setWStr('2560');
        setHStr('1440');
        setDiagStr('27');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Width (px)</label>
            <input
              type="number"
              min={1}
              value={wStr}
              onChange={(e) => setWStr(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Height (px)</label>
            <input
              type="number"
              min={1}
              value={hStr}
              onChange={(e) => setHStr(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Diagonal (inches, optional)</label>
            <input
              type="number"
              step="0.1"
              min={0.1}
              value={diagStr}
              onChange={(e) => setDiagStr(e.target.value)}
              placeholder="Optional"
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
        </div>
        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
              {[
                ['Total Pixels', res.data.totalPixels.toLocaleString()],
                ['Aspect Ratio', res.data.aspectRatio],
                ['Megapixels', `${res.data.megapixels.toFixed(2)} MP`],
                ['Pixel Density', res.data.ppi !== null ? `${res.data.ppi.toFixed(2)} PPI` : '—'],
                ['Dot Pitch', res.data.dotPitchMm !== null ? `${res.data.dotPitchMm.toFixed(4)} mm` : '—'],
                ['Retina Dist.', res.data.retinaCm !== null ? `≥ ${res.data.retinaCm.toFixed(0)} cm` : '—'],
              ].map(([lbl, v]) => (
                <div key={lbl} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-500">{lbl}</div>
                  <div className="font-mono font-bold tabular-nums mt-0.5">{v}</div>
                </div>
              ))}
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs">
              Density Category: <strong>{res.data.densityClass}</strong>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const MapScaleConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solveFor, setSolveFor] = useState<'ground' | 'map' | 'scale'>('ground');
  const [scaleN, setScaleN] = useState('50000');
  const [mapValue, setMapValue] = useState('4.5');
  const [mapUnit, setMapUnit] = useState<'mm' | 'cm' | 'in'>('cm');
  const [groundValue, setGroundValue] = useState('2.25');
  const [groundUnit, setGroundUnit] = useState<'m' | 'km' | 'mi'>('km');

  const res = useMemo(
    () =>
      convertMapScale({
        solveFor,
        scaleN: Number(scaleN),
        mapValue: Number(mapValue),
        mapUnit,
        groundValue: Number(groundValue),
        groundUnit,
      }),
    [solveFor, scaleN, mapValue, mapUnit, groundValue, groundUnit]
  );

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Bidirectionally solves Ground Distance = Map Distance × Scale N, Map Distance = Ground Distance ÷ N, or Scale Ratio 1 : (Ground ÷ Map)."
      copyText={
        res.ok
          ? `1:${formatNumber(res.data.scaleN, 2)} | Map ${formatNumber(res.data.mapValue, 3)} ${mapUnit} = Ground ${formatNumber(res.data.groundKm, 4)} km`
          : undefined
      }
      onReset={() => {
        setSolveFor('ground');
        setScaleN('50000');
        setMapValue('4.5');
        setMapUnit('cm');
        setGroundValue('2.25');
        setGroundUnit('km');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['ground', 'Solve Real-World Distance'],
              ['map', 'Solve Map Measurement'],
              ['scale', 'Solve Scale Ratio (1:N)'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSolveFor(k)}
              className={`min-h-[44px] px-3 py-1.5 rounded-lg text-xs font-semibold ${
                solveFor === k
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Scale Denominator (1 : N)</label>
            <input
              type="number"
              disabled={solveFor === 'scale'}
              value={scaleN}
              onChange={(e) => setScaleN(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Map Measurement</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                step="any"
                disabled={solveFor === 'map'}
                value={mapValue}
                onChange={(e) => setMapValue(e.target.value)}
                className="flex-1 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-50"
              />
              <select
                value={mapUnit}
                onChange={(e) => setMapUnit(e.target.value as 'mm' | 'cm' | 'in')}
                className="min-h-[44px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
              >
                <option value="mm">mm</option>
                <option value="cm">cm</option>
                <option value="in">in</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Real-World Ground Distance</label>
            <div className="flex gap-1.5">
              <input
                type="number"
                step="any"
                disabled={solveFor === 'ground'}
                value={groundValue}
                onChange={(e) => setGroundValue(e.target.value)}
                className="flex-1 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono disabled:opacity-50"
              />
              <select
                value={groundUnit}
                onChange={(e) => setGroundUnit(e.target.value as 'm' | 'km' | 'mi')}
                className="min-h-[44px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
              >
                <option value="m">m</option>
                <option value="km">km</option>
                <option value="mi">mi</option>
              </select>
            </div>
          </div>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Scale Ratio</div>
              <div className="font-mono font-bold text-base mt-0.5">1 : {formatNumber(res.data.scaleN, 2)}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Map Distance</div>
              <div className="font-mono font-bold text-base mt-0.5">{formatNumber(res.data.mapValue, 4)} {mapUnit}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Meters</div>
              <div className="font-mono font-bold text-base mt-0.5">{formatNumber(res.data.groundMeters, 3)} m</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Kilometers</div>
              <div className="font-mono font-bold text-base mt-0.5">{formatNumber(res.data.groundKm, 5)} km</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Miles</div>
              <div className="font-mono font-bold text-base mt-0.5">{formatNumber(res.data.groundMi, 5)} mi</div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const Suite01View: React.FC<ToolComponentProps> = (props) => {
  switch (props.tool.componentKey) {
    case 's01-time': return <TimeDurationConverter {...props} />;
    case 's01-cooking': return <CookingConverter {...props} />;
    case 's01-typography': return <TypographyConverter {...props} />;
    case 's01-electrical': return <ElectricalCombinedConverter {...props} />;
    case 's01-magnetic': return <MagneticCombinedConverter {...props} />;
    case 's01-light': return <LightCombinedConverter {...props} />;
    case 's01-radiation': return <RadiationConverter {...props} />;
    case 's01-viscosity': return <ViscosityCombinedConverter {...props} />;
    case 's01-concentration': return <ConcentrationConverter {...props} />;
    case 's01-sound': return <SoundLevelConverter {...props} />;
    case 's01-altitude': return <AltitudeConverter {...props} />;
    case 's01-rainfall': return <RainfallCombinedConverter {...props} />;
    case 's01-shoe': return <ShoeSizeConverter {...props} />;
    case 's01-clothing': return <ClothingSizeConverter {...props} />;
    case 's01-screen': return <ScreenPpiCalculator {...props} />;
    case 's01-mapscale': return <MapScaleConverter {...props} />;
    case 's01-image-res': return <ImageResolutionConverter {...props} />;
    case 's01-cooking-temp': return <CookingTempConverter {...props} />;
    case 's01-fabric-weight': return <FabricWeightConverter {...props} />;
    case 's01-pressure-altitude': return <PressureAltitudeConverter {...props} />;
    case 's01-unit':
    default:
      return <UniversalUnitConverter {...props} />;
  }
};

export default Suite01View;
