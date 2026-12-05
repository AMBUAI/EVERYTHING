import React, {useMemo, useState} from 'react';
import {ArrowLeftRight} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {formatNumber, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  convertCookingTemp,
  convertDimensionValue,
  convertImageResolution,
} from './conversionEngines';
import {DIMENSIONS} from './unitTables';

interface GroupOption {
  dimKey: string;
  label: string;
  note: string;
}

const SeparatedQuantityConverter: React.FC<
  ToolComponentProps & {
    groups: GroupOption[];
    explanation: string;
  }
> = ({tool, onBack, onSelectSuite, groups, explanation}) => {
  const [groupIdx, setGroupIdx] = useState(0);
  const activeGroup = groups[groupIdx] || groups[0];
  const dim = DIMENSIONS[activeGroup.dimKey];

  const [valueStr, setValueStr] = useState('1');
  const [fromId, setFromId] = useState(dim.units[0].id);
  const [toId, setToId] = useState((dim.units[1] || dim.units[0]).id);
  const [precision, setPrecision] = useState(6);
  const [unitQuery, setUnitQuery] = useState('');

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

  const safeFrom = dim.units.some((u) => u.id === fromId) ? fromId : dim.units[0].id;
  const safeTo = dim.units.some((u) => u.id === toId) ? toId : (dim.units[1] || dim.units[0]).id;

  const conv = useMemo(
    () => convertDimensionValue(activeGroup.dimKey, valueStr, safeFrom, safeTo),
    [activeGroup.dimKey, valueStr, safeFrom, safeTo]
  );

  const fromSym = dim.units.find((u) => u.id === safeFrom)?.symbol || '';
  const toSym = dim.units.find((u) => u.id === safeTo)?.symbol || '';
  const outDisplay = conv.ok ? `${formatNumber(conv.data.output, precision)} ${toSym}` : '—';

  const selectGroup = (idx: number) => {
    setGroupIdx(idx);
    setUnitQuery('');
    const nextDim = DIMENSIONS[groups[idx].dimKey];
    setFromId(nextDim.units[0].id);
    setToId((nextDim.units[1] || nextDim.units[0]).id);
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation={explanation}
      copyText={conv.ok ? `${valueStr} ${fromSym} = ${outDisplay}` : undefined}
      onReset={() => {
        setValueStr('1');
        setPrecision(6);
        setUnitQuery('');
        setGroupIdx(0);
        const firstDim = DIMENSIONS[groups[0].dimKey];
        setFromId(firstDim.units[0].id);
        setToId((firstDim.units[1] || firstDim.units[0]).id);
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-wrap gap-2">
          {groups.map((g, idx) => (
            <button
              key={g.dimKey}
              type="button"
              onClick={() => selectGroup(idx)}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                groupIdx === idx
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">{activeGroup.note}</p>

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

        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-end">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              From ({fromSym})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={valueStr}
              onChange={(e) => setValueStr(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
            />
            <select
              value={safeFrom}
              onChange={(e) => setFromId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              {filteredUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              setFromId(safeTo);
              setToId(safeFrom);
            }}
            aria-label="Swap units"
            className="min-h-[44px] px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Converted Result ({toSym})
            </label>
            <div className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30 font-mono text-base font-bold tabular-nums break-all">
              {outDisplay}
            </div>
            <select
              value={safeTo}
              onChange={(e) => setToId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              {filteredUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label htmlFor="sep-prec-range" className="font-medium">
            Precision: <span className="font-mono font-bold text-slate-900 dark:text-white">{precision}</span> digits
          </label>
          <input
            id="sep-prec-range"
            type="range"
            min={2}
            max={12}
            value={precision}
            onChange={(e) => setPrecision(Number(e.target.value))}
            className="w-28"
          />
        </div>

        {!conv.ok && (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {conv.error}
          </div>
        )}

        {conv.ok && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {conv.data.all.map((u) => (
              <div
                key={u.id}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <span className="text-slate-600 dark:text-slate-400 truncate">{u.label}</span>
                <span className="font-mono font-semibold tabular-nums shrink-0">
                  {formatNumber(u.value, precision)} {u.symbol}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 023 Electrical Unit Converter
export const ElectricalCombinedConverter: React.FC<ToolComponentProps> = (props) => (
  <SeparatedQuantityConverter
    {...props}
    explanation="Electrical dimensions are strictly separated: Voltage (V), Current (A), Resistance (Ω), and Capacitance (F) represent distinct physical quantities."
    groups={[
      {dimKey: 'voltage', label: 'Voltage (V)', note: 'Electric potential difference across Volts, millivolts, microvolts, and kilovolts.'},
      {dimKey: 'current', label: 'Current (A)', note: 'Electric current across Amperes, milliamperes, microamperes, kiloamperes, and abamperes.'},
      {dimKey: 'resistance', label: 'Resistance (Ω)', note: 'Electrical resistance across Ohms, milliohms, kilohms, and megohms (non-negative).'},
      {dimKey: 'capacitance', label: 'Capacitance (F)', note: 'Capacitance across Farads, millifarads, microfarads, nanofarads, and picofarads.'},
    ]}
  />
);

// 024 Magnetic Unit Converter
export const MagneticCombinedConverter: React.FC<ToolComponentProps> = (props) => (
  <SeparatedQuantityConverter
    {...props}
    explanation="Magnetic Flux Density (B in tesla/gauss) and Magnetic Flux (Φ in weber/maxwell) are separate dimensions and do not convert across each other without loop area."
    groups={[
      {dimKey: 'magneticField', label: 'Flux Density (T / G)', note: '1 Tesla = 10,000 Gauss = 1,000,000 μT.'},
      {dimKey: 'magneticFlux', label: 'Magnetic Flux (Wb / Mx)', note: '1 Weber = 10⁸ Maxwells.'},
    ]}
  />
);

// 025 Light Unit Converter
export const LightCombinedConverter: React.FC<ToolComponentProps> = (props) => (
  <SeparatedQuantityConverter
    {...props}
    explanation="Photometric quantities are grouped strictly: Illuminance (lux, fc), Luminous Flux (lm), Luminous Intensity (cd), and Luminance (nit, fL)."
    groups={[
      {dimKey: 'illuminance', label: 'Illuminance (lx / fc)', note: 'Light incident on a surface: 1 lux = 1 lumen/m²; 1 foot-candle ≈ 10.7639 lux.'},
      {dimKey: 'lumFlux', label: 'Luminous Flux (lm)', note: 'Total visible light emitted across lumens, millilumens, and kilolumens.'},
      {dimKey: 'lumIntensity', label: 'Luminous Intensity (cd)', note: 'Directional light power per steradian across candela, mcd, kcd, and Hefnerkerze.'},
      {dimKey: 'luminance', label: 'Luminance (nit / cd/m²)', note: 'Surface brightness per unit area: 1 nit = 1 cd/m²; 1 stilb = 10,000 cd/m².'},
    ]}
  />
);

// 027 Viscosity Converter
export const ViscosityCombinedConverter: React.FC<ToolComponentProps> = (props) => (
  <SeparatedQuantityConverter
    {...props}
    explanation="Dynamic viscosity (μ) and kinematic viscosity (ν = μ/ρ) are separated because converting between them requires fluid density ρ."
    groups={[
      {dimKey: 'dynViscosity', label: 'Dynamic (Pa·s / cP)', note: '1 Pa·s = 1,000 mPa·s = 10 Poise = 1,000 Centipoise (cP). Water at 20 °C ≈ 1 cP.'},
      {dimKey: 'kinViscosity', label: 'Kinematic (St / cSt / m²/s)', note: '1 Stokes = 10⁻⁴ m²/s = 100 Centistokes (cSt / mm²/s).'},
    ]}
  />
);

// 031 Rainfall Converter
export const RainfallCombinedConverter: React.FC<ToolComponentProps> = (props) => (
  <SeparatedQuantityConverter
    {...props}
    explanation="1 mm of rainfall depth over 1 square meter equals exactly 1 liter of water per square meter (1 L/m²). Depth and hourly rate are converted independently."
    groups={[
      {dimKey: 'rainfall', label: 'Rainfall Depth (mm / in / L/m²)', note: 'Accumulated precipitation depth across mm, L/m², cm, and inches.'},
      {dimKey: 'rainfallRate', label: 'Rainfall Rate (mm/h / in/h)', note: 'Precipitation intensity per hour across mm/h, cm/h, and in/h.'},
    ]}
  />
);

// 037 Digital Image Resolution Converter
export const ImageResolutionConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [widthStr, setWidthStr] = useState('3840');
  const [heightStr, setHeightStr] = useState('2160');
  const [bpp, setBpp] = useState(24);

  const presets = [
    {label: 'FHD (1920×1080)', w: '1920', h: '1080'},
    {label: '4K UHD (3840×2160)', w: '3840', h: '2160'},
    {label: '12 MP (4000×3000)', w: '4000', h: '3000'},
    {label: '24 MP (6000×4000)', w: '6000', h: '4000'},
  ];

  const res = useMemo(
    () => convertImageResolution(Number(widthStr), Number(heightStr), bpp),
    [widthStr, heightStr, bpp]
  );

  const copySummary = res.ok
    ? `${res.data.width}×${res.data.height} (${res.data.megapixels.toFixed(2)} MP, ${res.data.aspectRatio}) = ${res.data.rawMiB.toFixed(2)} MiB uncompressed at ${bpp}-bit`
    : undefined;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Uncompressed Raw Size = (Width × Height × Color Depth bits) ÷ 8 bytes. Compressed JPEG/PNG/HEIC file sizes depend on image content and codec."
      copyText={copySummary}
      onReset={() => {
        setWidthStr('3840');
        setHeightStr('2160');
        setBpp(24);
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setWidthStr(p.w);
                setHeightStr(p.h);
              }}
              className="min-h-[44px] px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Width (pixels)</label>
            <input
              type="number"
              min={1}
              value={widthStr}
              onChange={(e) => setWidthStr(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Height (pixels)</label>
            <input
              type="number"
              min={1}
              value={heightStr}
              onChange={(e) => setHeightStr(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Color Depth</label>
            <select
              value={bpp}
              onChange={(e) => setBpp(Number(e.target.value))}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value={8}>8-bit Grayscale (1 B/px)</option>
              <option value={24}>24-bit RGB (3 B/px)</option>
              <option value={32}>32-bit RGBA (4 B/px)</option>
              <option value={48}>48-bit HDR RGB (6 B/px)</option>
            </select>
          </div>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Total Pixels</div>
              <div className="font-mono font-bold text-base tabular-nums mt-0.5">{res.data.totalPixels.toLocaleString()} px</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Megapixels</div>
              <div className="font-mono font-bold text-base tabular-nums mt-0.5">{res.data.megapixels.toFixed(3)} MP</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Aspect Ratio</div>
              <div className="font-mono font-bold text-base tabular-nums mt-0.5">{res.data.aspectRatio}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Raw Size (Binary MiB)</div>
              <div className="font-mono font-bold text-base tabular-nums mt-0.5">{formatNumber(res.data.rawMiB, 4)} MiB</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Raw Size (Decimal MB)</div>
              <div className="font-mono font-bold text-base tabular-nums mt-0.5">{formatNumber(res.data.rawMBDecimal, 4)} MB</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Exact Uncompressed Bytes</div>
              <div className="font-mono font-bold text-sm tabular-nums mt-0.5">{res.data.rawBytes.toLocaleString()} B</div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 038 Cooking Temperature Converter
export const CookingTempConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [valStr, setValStr] = useState('180');
  const [fromScale, setFromScale] = useState<'C' | 'F' | 'gas'>('C');

  const res = useMemo(() => convertCookingTemp(valStr, fromScale), [valStr, fromScale]);

  const presets = [
    {label: 'Slow Roast (140 °C / GM 1)', val: '140', scale: 'C' as const},
    {label: 'Moderate Bake (180 °C / GM 4)', val: '180', scale: 'C' as const},
    {label: 'Hot Oven (200 °C / GM 6)', val: '200', scale: 'C' as const},
    {label: '350 °F Classic', val: '350', scale: 'F' as const},
    {label: 'Gas Mark 7', val: '7', scale: 'gas' as const},
  ];

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Converts conventional oven temperatures across °C, °F, and UK Gas Mark (¼–10). Convection/fan ovens typically cook 15–20 °C hotter than conventional dial marks."
      copyText={
        res.ok
          ? `${res.data.celsius.toFixed(1)} °C = ${res.data.fahrenheit.toFixed(1)} °F (${res.data.gasMarkLabel})`
          : undefined
      }
      onReset={() => {
        setValStr('180');
        setFromScale('C');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setValStr(p.val);
                setFromScale(p.scale);
              }}
              className="min-h-[44px] px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Oven Setting</label>
            <input
              type="number"
              step="any"
              value={valStr}
              onChange={(e) => setValStr(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Scale</label>
            <select
              value={fromScale}
              onChange={(e) => setFromScale(e.target.value as 'C' | 'F' | 'gas')}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              <option value="C">Celsius (°C)</option>
              <option value="F">Fahrenheit (°F)</option>
              <option value="gas">Gas Mark (0.25 – 10)</option>
            </select>
          </div>
        </div>

        {!res.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {res.error}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Celsius</div>
              <div className="font-mono font-bold text-lg tabular-nums mt-0.5">{res.data.celsius.toFixed(1)} °C</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Fahrenheit</div>
              <div className="font-mono font-bold text-lg tabular-nums mt-0.5">{res.data.fahrenheit.toFixed(1)} °F</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">UK Gas Mark</div>
              <div className="font-mono font-bold text-sm mt-0.5">{res.data.gasMarkLabel}</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="text-slate-500">Oven Heat Level</div>
              <div className="font-semibold text-sm mt-0.5">{res.data.ovenBand}</div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 039 Clothing Fabric Weight Converter
export const FabricWeightConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [valStr, setValStr] = useState('180');
  const [fromId, setFromId] = useState('gsm');
  const [fabricWidthCm, setFabricWidthCm] = useState('150');

  const conv = useMemo(
    () => convertDimensionValue('fabricWeight', valStr, fromId, 'ozyd2'),
    [valStr, fromId]
  );
  const gsm = conv.ok ? conv.data.base : NaN;
  const widthM = Math.max(0.01, (Number(fabricWidthCm) || 0) / 100);
  const gPerLinearYard = Number.isFinite(gsm) ? gsm * widthM * 0.9144 : NaN;

  const weightClass = !Number.isFinite(gsm)
    ? '—'
    : gsm < 135
      ? 'Lightweight (shirting / summer tee)'
      : gsm < 240
        ? 'Medium-weight (standard jersey / poplin)'
        : gsm < 350
          ? 'Mid-heavyweight (fleece / chino twill)'
          : 'Heavyweight (denim / outerwear canvas)';

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Converts fabric areal density (GSM, oz/yd², kg/m², momme) and derives grams per linear yard using fabric bolt width (1 yd = 0.9144 m)."
      copyText={conv.ok ? `${gsm.toFixed(2)} GSM = ${conv.data.output.toFixed(3)} oz/yd²` : undefined}
      onReset={() => {
        setValStr('180');
        setFromId('gsm');
        setFabricWidthCm('150');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Weight Value</label>
            <input
              type="text"
              inputMode="decimal"
              value={valStr}
              onChange={(e) => setValStr(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Input Unit</label>
            <select
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            >
              {DIMENSIONS.fabricWeight.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Bolt Width (cm, for linear yd)</label>
            <input
              type="number"
              min={1}
              value={fabricWidthCm}
              onChange={(e) => setFabricWidthCm(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
        </div>

        {!conv.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
            {conv.error}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {conv.data.all.map((u) => (
                <div key={u.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <span className="text-slate-500">{u.label}</span>
                  <span className="font-mono font-bold tabular-nums">{formatNumber(u.value, 5)} {u.symbol}</span>
                </div>
              ))}
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <span className="text-slate-500">Per linear yard ({fabricWidthCm} cm)</span>
                <span className="font-mono font-bold tabular-nums">{formatNumber(gPerLinearYard, 2)} g/yd</span>
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs">
              Classification: <strong>{weightClass}</strong>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 040 Pressure Altitude Unit Converter
export const PressureAltitudeConverter: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [altVal, setAltVal] = useState('5000');
  const [altUnit, setAltUnit] = useState<'ft' | 'm'>('ft');
  const [presVal, setPresVal] = useState('1013.25');
  const [presUnit, setPresUnit] = useState<'hPa' | 'mbar' | 'inHg'>('hPa');

  const nAlt = Number(altVal);
  const altValid = altVal.trim() !== '' && Number.isFinite(nAlt);
  const altFeet = altValid ? (altUnit === 'ft' ? nAlt : nAlt / 0.3048) : NaN;
  const altMeters = altValid ? altFeet * 0.3048 : NaN;

  const nPres = Number(presVal);
  const presValid = presVal.trim() !== '' && Number.isFinite(nPres) && nPres > 0;
  const presHpa = presValid
    ? presUnit === 'inHg'
      ? nPres * 33.8638866667
      : nPres
    : NaN;
  const presInHg = presValid ? presHpa / 33.8638866667 : NaN;

  // Aviation Pressure Altitude approximation: PA (ft) = Indicated Alt (ft) + (1013.25 - QNH_hPa) * 27.3
  const estimatedPressureAltFt =
    altValid && presValid ? altFeet + (1013.25 - presHpa) * 27.3 : NaN;

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Converts altitude (ft ↔ m) and barometric pressure (hPa ↔ mbar ↔ inHg) independently, plus calculates aviation ISA pressure altitude when both indicated altitude and altimeter QNH are provided."
      copyText={
        altValid && presValid
          ? `${altFeet.toFixed(1)} ft (${altMeters.toFixed(1)} m) | ${presHpa.toFixed(2)} hPa (${presInHg.toFixed(2)} inHg) | Pressure Alt: ${estimatedPressureAltFt.toFixed(0)} ft`
          : undefined
      }
      onReset={() => {
        setAltVal('5000');
        setAltUnit('ft');
        setPresVal('1013.25');
        setPresUnit('hPa');
      }}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">1. Altitude Unit Conversion</h3>
            <div className="flex gap-2">
              <input
                type="number"
                value={altVal}
                onChange={(e) => setAltVal(e.target.value)}
                className="flex-1 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
              <select
                value={altUnit}
                onChange={(e) => setAltUnit(e.target.value as 'ft' | 'm')}
                className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="ft">Feet (ft)</option>
                <option value="m">Meters (m)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Feet</div>
                <div className="font-bold text-sm mt-0.5">{altValid ? `${altFeet.toFixed(2)} ft` : 'Invalid'}</div>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Meters</div>
                <div className="font-bold text-sm mt-0.5">{altValid ? `${altMeters.toFixed(2)} m` : 'Invalid'}</div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">2. Altimeter Pressure Conversion</h3>
            <div className="flex gap-2">
              <input
                type="number"
                step="0.01"
                value={presVal}
                onChange={(e) => setPresVal(e.target.value)}
                className="flex-1 min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
              />
              <select
                value={presUnit}
                onChange={(e) => setPresUnit(e.target.value as 'hPa' | 'mbar' | 'inHg')}
                className="min-h-[44px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="hPa">hPa</option>
                <option value="mbar">mbar</option>
                <option value="inHg">inHg</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs font-mono">
              <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">hPa</div>
                <div className="font-bold text-sm mt-0.5">{presValid ? presHpa.toFixed(2) : 'Invalid'}</div>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">mbar</div>
                <div className="font-bold text-sm mt-0.5">{presValid ? presHpa.toFixed(2) : 'Invalid'}</div>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">inHg</div>
                <div className="font-bold text-sm mt-0.5">{presValid ? presInHg.toFixed(2) : 'Invalid'}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
          <div className="font-semibold text-slate-700 dark:text-slate-200">
            Estimated Aviation Pressure Altitude (ISA 29.92 inHg / 1013.25 hPa datum)
          </div>
          <div className="font-mono text-lg font-bold text-blue-600 dark:text-blue-400 tabular-nums">
            {Number.isFinite(estimatedPressureAltFt)
              ? `${estimatedPressureAltFt.toFixed(0)} ft (${(estimatedPressureAltFt * 0.3048).toFixed(1)} m)`
              : 'Enter valid altitude and positive pressure (> 0)'}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};
