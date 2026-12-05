import React, {useEffect, useRef, useState} from 'react';
import {AlertCircle, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbGetById, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  areaToM2,
  calcBrickQuantity,
  calcConcreteVolume,
  calcCurtainSize,
  calcFlooringMaterials,
  calcPaintQuantity,
  calcRoofArea,
  calcRoomArea,
  calcRoomVolume,
  calcTileLayout,
  calcWallArea,
  calcWallpaperRolls,
  type AreaUnit,
  type ConcreteSectionInput,
  type LengthUnit,
  type RoomSectionInput,
} from './homeEngines';

export function newHomeUid(prefix: string): string {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return `${prefix}_${Date.now()}_${r[0].toString(36)}`;
}

export const HomeNotice: React.FC<{text: string}> = ({text}) => (
  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>{text}</span>
  </div>
);

interface SavedMeasurement {
  id: string;
  areaM2: number;
  label: string;
  updatedAt: string;
}

// #601 Room Area Calculator
const RoomAreaCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sections, setSections] = useState<RoomSectionInput[]>([
    {id: 's1', label: 'Main Living Area', shape: 'rectangle', a: 5.2, b: 4.1, unit: 'm'},
    {id: 's2', label: 'Bay Nook', shape: 'triangle', a: 2.4, b: 1.1, unit: 'm'},
  ]);
  const [savedNotice, setSavedNotice] = useState('');
  const res = calcRoomArea(sections);

  const saveForReuse = async () => {
    if (!res.ok) return;
    await dbPut('toolState', {
      id: 'b7_last_room_area',
      areaM2: res.totalM2,
      label: `Room Area (${sections.length} section${sections.length > 1 ? 's' : ''})`,
      updatedAt: new Date().toISOString(),
    });
    setSavedNotice(`Saved ${res.totalM2} m² for Paint (#603) and Flooring (#604).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Room Sections (Multi-Section Floor Area)</h3>
            <button type="button" onClick={() => setSections((p) => [...p, {id: newHomeUid('sec'), label: `Section ${p.length + 1}`, shape: 'rectangle', a: 3, b: 2, unit: 'm'}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium">+ Add Section</button>
          </div>
          {sections.map((s) => (
            <div key={s.id} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
              <input value={s.label} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, label: e.target.value} : x)))} placeholder="Section name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={s.shape} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, shape: e.target.value as RoomSectionInput['shape']} : x)))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="rectangle">Rectangle</option><option value="square">Square</option><option value="triangle">Triangle</option><option value="circle">Circle (Radius)</option>
              </select>
              <label>{s.shape === 'circle' ? 'Radius' : s.shape === 'triangle' ? 'Base' : s.shape === 'square' ? 'Side' : 'Length'}<input type="number" step="0.01" value={s.a} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, a: Number(e.target.value)} : x)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              {(s.shape === 'rectangle' || s.shape === 'triangle') ? (
                <label>{s.shape === 'triangle' ? 'Height' : 'Width'}<input type="number" step="0.01" value={s.b ?? 1} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, b: Number(e.target.value)} : x)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              ) : <div />}
              <select value={s.unit} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, unit: e.target.value as LengthUnit} : x)))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                <option value="m">m</option><option value="cm">cm</option><option value="ft">ft</option><option value="in">in</option>
              </select>
              <button type="button" onClick={() => sections.length > 1 && setSections((p) => p.filter((x) => x.id !== s.id))} className="h-9 px-2 rounded border border-rose-200 dark:border-rose-900 text-rose-600 flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Area (m²)</div><div className="text-2xl font-bold text-blue-600">{res.totalM2} m²</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Square Feet</div><div className="text-2xl font-bold">{res.totalFt2} ft²</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Square Yards</div><div className="text-2xl font-bold">{res.totalYd2} yd²</div></div>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
              {res.sections.map((s) => (
                <div key={s.id} className="py-1.5 flex justify-between"><span><strong>{s.label}</strong> ({s.shape})</span><span>{s.areaM2} m² · {s.areaFt2} ft²</span></div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={saveForReuse} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Floor Area for Flooring (#604)</button>
              {savedNotice && <span className="text-emerald-600 font-medium">{savedNotice}</span>}
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #602 Wall Area Calculator
const WallAreaCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [wallWidth, setWallWidth] = useState('4.5');
  const [wallHeight, setWallHeight] = useState('2.8');
  const [wallCount, setWallCount] = useState('4');
  const [unit, setUnit] = useState<LengthUnit>('m');
  const [openings, setOpenings] = useState([
    {label: 'Standard Door', width: 0.9, height: 2.1, count: 1},
    {label: 'Window', width: 1.5, height: 1.2, count: 2},
  ]);
  const [savedMsg, setSavedMsg] = useState('');
  const res = calcWallArea({wallWidth: Number(wallWidth), wallHeight: Number(wallHeight), wallCount: Number(wallCount), unit, openings});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Wall Width<input type="number" step="0.05" value={wallWidth} onChange={(e) => setWallWidth(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Wall Height<input type="number" step="0.05" value={wallHeight} onChange={(e) => setWallHeight(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Number of Walls<input type="number" min={1} value={wallCount} onChange={(e) => setWallCount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Unit<select value={unit} onChange={(e) => setUnit(e.target.value as LengthUnit)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="m">Metres (m)</option><option value="ft">Feet (ft)</option><option value="cm">Centimetres (cm)</option></select></label>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800">
            <span className="font-bold">Door &amp; Window Openings</span>
            <button type="button" onClick={() => setOpenings((p) => [...p, {label: 'Window', width: 1.2, height: 1.0, count: 1}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Opening</button>
          </div>
          {openings.map((op, i) => (
            <div key={i} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
              <input value={op.label} onChange={(e) => setOpenings((p) => p.map((x, idx) => (idx === i ? {...x, label: e.target.value} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <label>Width ({unit})<input type="number" step="0.05" value={op.width} onChange={(e) => setOpenings((p) => p.map((x, idx) => (idx === i ? {...x, width: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Height ({unit})<input type="number" step="0.05" value={op.height} onChange={(e) => setOpenings((p) => p.map((x, idx) => (idx === i ? {...x, height: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Qty<input type="number" min={0} value={op.count} onChange={(e) => setOpenings((p) => p.map((x, idx) => (idx === i ? {...x, count: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <button type="button" onClick={() => setOpenings((p) => p.filter((_, idx) => idx !== i))} className="h-8 px-2 rounded border border-rose-200 dark:border-rose-900 text-rose-600">Remove</button>
            </div>
          ))}
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            {res.exceededWarning && <HomeNotice text="Total opening area exceeds gross wall area; net paintable wall area is clamped to 0 m²." />}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Gross Wall Area</div><div className="text-xl font-bold">{res.grossM2} m²</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Excluded Openings</div><div className="text-xl font-bold text-amber-600">-{res.excludedM2} m²</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Net Wall Area</div><div className="text-xl font-bold text-blue-600">{res.netM2} m² ({res.netFt2} ft²)</div></div>
            </div>
            <button type="button" onClick={async () => { await dbPut('toolState', {id: 'b7_last_wall_area', areaM2: res.netM2, label: `Net Wall (${wallCount} walls)`, updatedAt: new Date().toISOString()}); setSavedMsg(`Saved ${res.netM2} m² net wall area for Paint Estimator (#603).`); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Net Wall Area for Paint (#603)</button>
            {savedMsg && <span className="ml-3 text-emerald-600 font-medium">{savedMsg}</span>}
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #603 Paint Quantity Estimator
const PaintQuantityEstimatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [wallArea, setWallArea] = useState('42');
  const [ceilingArea, setCeilingArea] = useState('0');
  const [coats, setCoats] = useState('2');
  const [coverage, setCoverage] = useState('10');
  const [wastagePct, setWastagePct] = useState('10');
  const [savedWall, setSavedWall] = useState<SavedMeasurement | null>(null);
  const [savedRoom, setSavedRoom] = useState<SavedMeasurement | null>(null);

  useEffect(() => {
    dbGetById<SavedMeasurement>('toolState', 'b7_last_wall_area').then(setSavedWall);
    dbGetById<SavedMeasurement>('toolState', 'b7_last_room_area').then(setSavedRoom);
  }, []);

  const res = calcPaintQuantity({wallAreaM2: Number(wallArea), ceilingAreaM2: Number(ceilingArea), coats: Number(coats), coverageM2PerLitre: Number(coverage), wastagePct: Number(wastagePct)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <HomeNotice text="Paint coverage varies significantly by product formula, primer, finish, and wall porosity. Always check the coverage printed on your paint tin rather than assuming identical yield." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {savedWall && <button type="button" onClick={() => setWallArea(String(savedWall.areaM2))} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Import Wall Area #602 ({savedWall.areaM2} m²)</button>}
            {savedRoom && <button type="button" onClick={() => setCeilingArea(String(savedRoom.areaM2))} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Import Ceiling from #601 ({savedRoom.areaM2} m²)</button>}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <label>Wall Area (m²)<input type="number" step="0.1" value={wallArea} onChange={(e) => setWallArea(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Ceiling Area (m², opt.)<input type="number" step="0.1" value={ceilingArea} onChange={(e) => setCeilingArea(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Coats<input type="number" min={1} value={coats} onChange={(e) => setCoats(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Coverage (m²/L)<input type="number" step="0.5" value={coverage} onChange={(e) => setCoverage(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Wastage (%)<input type="number" step="1" value={wastagePct} onChange={(e) => setWastagePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Coat Surface</div><div className="text-lg font-bold">{res.totalCoatAreaM2} m²</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Net Litres</div><div className="text-lg font-bold">{res.baseLitres} L</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Est. With Wastage</div><div className="text-xl font-bold text-blue-600">{res.totalLitresWithWastage} L</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">US Gallons</div><div className="text-lg font-bold">{res.gallonsUs} gal</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #604 Flooring Material Estimator
const FlooringEstimatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [floorArea, setFloorArea] = useState('22');
  const [areaUnit, setAreaUnit] = useState<AreaUnit>('m2');
  const [lenCm, setLenCm] = useState('120');
  const [widCm, setWidCm] = useState('20');
  const [groutMm, setGroutMm] = useState('2');
  const [wastagePct, setWastagePct] = useState('10');
  const [savedRoom, setSavedRoom] = useState<SavedMeasurement | null>(null);

  useEffect(() => {
    dbGetById<SavedMeasurement>('toolState', 'b7_last_room_area').then(setSavedRoom);
  }, []);

  const res = calcFlooringMaterials({floorAreaM2: areaToM2(Number(floorArea), areaUnit), pieceLengthCm: Number(lenCm), pieceWidthCm: Number(widCm), groutMm: Number(groutMm), wastagePct: Number(wastagePct)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {savedRoom && <button type="button" onClick={() => { setAreaUnit('m2'); setFloorArea(String(savedRoom.areaM2)); }} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Import Floor Area #601 ({savedRoom.areaM2} m²)</button>}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <label>Floor Area<input type="number" step="0.1" value={floorArea} onChange={(e) => setFloorArea(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Area Unit<select value={areaUnit} onChange={(e) => setAreaUnit(e.target.value as AreaUnit)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="m2">m²</option><option value="ft2">ft²</option><option value="yd2">yd²</option></select></label>
            <label>Piece Length (cm)<input type="number" value={lenCm} onChange={(e) => setLenCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Piece Width (cm)<input type="number" value={widCm} onChange={(e) => setWidCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Grout Gap (mm)<input type="number" min={0} value={groutMm} onChange={(e) => setGroutMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Wastage (%)<input type="number" min={0} value={wastagePct} onChange={(e) => setWastagePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Required Pieces (+Waste)</div><div className="text-2xl font-bold text-blue-600">{res.totalPieces} pcs</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Net Pieces</div><div className="text-lg font-bold">{res.netPieces} pcs</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Tile Coverage</div><div className="text-lg font-bold">{res.totalCoverageM2} m²</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Extra Material</div><div className="text-lg font-bold">+{res.extraPieces} pcs ({res.extraMaterialM2} m²)</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #605 Tile Layout Calculator
const TileLayoutCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [roomW, setRoomW] = useState('3.6');
  const [roomL, setRoomL] = useState('4.2');
  const [tileW, setTileW] = useState('60');
  const [tileL, setTileL] = useState('30');
  const [orientation, setOrientation] = useState<'standard' | 'rotated90' | 'diagonal45'>('standard');
  const [groutMm, setGroutMm] = useState('3');
  const [wastagePct, setWastagePct] = useState('10');
  const res = calcTileLayout({roomWidthM: Number(roomW), roomLengthM: Number(roomL), tileWidthCm: Number(tileW), tileLengthCm: Number(tileL), orientation, groutMm: Number(groutMm), wastagePct: Number(wastagePct)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Room Width (m)<input type="number" step="0.1" value={roomW} onChange={(e) => setRoomW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Room Length (m)<input type="number" step="0.1" value={roomL} onChange={(e) => setRoomL(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tile Width (cm)<input type="number" value={tileW} onChange={(e) => setTileW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tile Length (cm)<input type="number" value={tileL} onChange={(e) => setTileL(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Orientation<select value={orientation} onChange={(e) => setOrientation(e.target.value as 'standard' | 'rotated90' | 'diagonal45')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="standard">Standard (0°)</option><option value="rotated90">Rotated (90°)</option><option value="diagonal45">Diagonal (45°)</option></select></label>
          <label>Grout Spacing (mm)<input type="number" min={0} value={groutMm} onChange={(e) => setGroutMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Wastage (%)<input type="number" min={0} value={wastagePct} onChange={(e) => setWastagePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
              <div className="text-slate-500">Surface Area: <strong>{res.areaM2} m²</strong></div>
              <div>Grid Estimate: <strong>{res.cols} cols × {res.rows} rows</strong> ({res.gridCount} tiles)</div>
              <div className="text-xl font-bold text-blue-600 pt-1">Order Total: {res.totalWithWastage} tiles</div>
              <div className="font-sans text-slate-500 text-[11px]">Includes {wastagePct}% wastage{orientation === 'diagonal45' ? ' plus 10% diagonal edge-cut allowance' : ''}.</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="font-bold">Layout Grid Preview ({Math.min(12, res.cols)}×{Math.min(12, res.rows)} shown)</div>
              <div className="grid gap-0.5 p-2 rounded bg-slate-200 dark:bg-slate-800" style={{gridTemplateColumns: `repeat(${Math.min(12, res.cols)}, minmax(0, 1fr))`}}>
                {Array.from({length: Math.min(12, res.cols) * Math.min(12, res.rows)}).map((_, idx) => <div key={idx} className="h-4 rounded-[2px] bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600" />)}
              </div>
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #606 Wallpaper Roll Calculator
const WallpaperRollCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [wallW, setWallW] = useState('4.2');
  const [wallH, setWallH] = useState('2.7');
  const [wallCount, setWallCount] = useState('4');
  const [rollWcm, setRollWcm] = useState('53');
  const [rollLm, setRollLm] = useState('10.05');
  const [repeatCm, setRepeatCm] = useState('32');
  const [wastagePct, setWastagePct] = useState('10');
  const res = calcWallpaperRolls({wallWidthM: Number(wallW), wallHeightM: Number(wallH), wallCount: Number(wallCount), rollWidthCm: Number(rollWcm), rollLengthM: Number(rollLm), patternRepeatCm: Number(repeatCm), wastagePct: Number(wastagePct)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Wall Width (m)<input type="number" step="0.1" value={wallW} onChange={(e) => setWallW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Wall Height (m)<input type="number" step="0.1" value={wallH} onChange={(e) => setWallH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Walls Count<input type="number" min={1} value={wallCount} onChange={(e) => setWallCount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Roll Width (cm)<input type="number" step="1" value={rollWcm} onChange={(e) => setRollWcm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Roll Length (m)<input type="number" step="0.05" value={rollLm} onChange={(e) => setRollLm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Pattern Repeat (cm)<input type="number" min={0} value={repeatCm} onChange={(e) => setRepeatCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Wastage (%)<input type="number" min={0} value={wastagePct} onChange={(e) => setWastagePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Estimated Rolls</div><div className="text-2xl font-bold text-blue-600">{res.estimatedRolls} rolls</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Drop Length</div><div className="text-lg font-bold">{res.effectiveDropM} m/strip</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Strips / Roll</div><div className="text-lg font-bold">{res.stripsPerRoll}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Strips</div><div className="text-lg font-bold">{res.stripsNeeded} ({res.totalWallAreaM2} m²)</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #607 Curtain Size Calculator
const CurtainSizeCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [winW, setWinW] = useState('180');
  const [drop, setDrop] = useState('230');
  const [fullness, setFullness] = useState('2.0');
  const [panels, setPanels] = useState('2');
  const [hem, setHem] = useState('25');
  const res = calcCurtainSize({windowWidthCm: Number(winW), desiredDropCm: Number(drop), fullnessRatio: Number(fullness), panels: Number(panels), hemAllowanceCm: Number(hem)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label>Window/Rod Width (cm)<input type="number" value={winW} onChange={(e) => setWinW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Desired Drop (cm)<input type="number" value={drop} onChange={(e) => setDrop(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Fullness Ratio<input type="number" step="0.25" value={fullness} onChange={(e) => setFullness(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Panels<input type="number" min={1} value={panels} onChange={(e) => setPanels(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Top+Bottom Hem (cm)<input type="number" min={0} value={hem} onChange={(e) => setHem(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Gathered Width</div><div className="text-lg font-bold">{res.totalGatheredWidthCm} cm</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Panel Width (+Side Hem)</div><div className="text-lg font-bold">{res.widthPerPanelCm} cm</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Cut Drop / Panel</div><div className="text-lg font-bold">{res.cutDropPerPanelCm} cm</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Fabric Length</div><div className="text-xl font-bold text-blue-600">{res.totalFabricLengthM} m</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #608 Furniture Dimension Planner
const FurnitureDimensionPlannerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [roomW, setRoomW] = useState(400);
  const [roomL, setRoomL] = useState(350);
  const [items, setItems] = useState([
    {id: 'f1', name: 'Sofa', w: 210, d: 95, x: 20, y: 20},
    {id: 'f2', name: 'Coffee Table', w: 110, d: 60, x: 70, y: 150},
    {id: 'f3', name: 'Bookshelf', w: 90, d: 35, x: 280, y: 20},
  ]);

  const roomAreaCm2 = Math.max(1, roomW * roomL);
  const usedAreaCm2 = items.reduce((s, it) => s + Math.max(0, it.w) * Math.max(0, it.d), 0);
  const coveragePct = ((usedAreaCm2 / roomAreaCm2) * 100).toFixed(1);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <HomeNotice text="Visual furniture footprint organizer for planning estimates only — not a substitute for precise architectural or structural measurements." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-3 items-end justify-between">
            <div className="flex gap-3">
              <label>Room Width (cm)<input type="number" value={roomW} onChange={(e) => setRoomW(Math.max(100, Number(e.target.value)))} className="w-24 h-8 px-2 ml-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Room Length (cm)<input type="number" value={roomL} onChange={(e) => setRoomL(Math.max(100, Number(e.target.value)))} className="w-24 h-8 px-2 ml-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono font-bold">Approx. Floor Coverage: {coveragePct}%</span>
              <button type="button" onClick={() => setItems((p) => [...p, {id: newHomeUid('furn'), name: 'Side Table', w: 60, d: 60, x: 40, y: 40}])} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">+ Add Piece</button>
            </div>
          </div>
          <div className="space-y-2">
            {items.map((it) => (
              <div key={it.id} className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-end p-2 rounded border border-slate-200 dark:border-slate-800">
                <input value={it.name} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, name: e.target.value} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <label>W (cm)<input type="number" value={it.w} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, w: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label>D (cm)<input type="number" value={it.d} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, d: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label>X (cm)<input type="number" value={it.x} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, x: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label>Y (cm)<input type="number" value={it.y} onChange={(e) => setItems((p) => p.map((x) => (x.id === it.id ? {...x, y: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <button type="button" onClick={() => setItems((p) => p.map((x) => (x.id === it.id ? {...x, w: x.d, d: x.w} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700">Rotate 90°</button>
                <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="h-8 px-2 rounded border border-rose-200 text-rose-600">Remove</button>
              </div>
            ))}
          </div>
          <svg viewBox={`0 0 ${roomW} ${roomL}`} className="w-full max-h-72 border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 rounded-lg">
            {items.map((it) => (
              <g key={it.id} transform={`translate(${it.x}, ${it.y})`}>
                <rect width={it.w} height={it.d} fill="#3b82f6" fillOpacity="0.22" stroke="#2563eb" strokeWidth="2" rx="4" />
                <text x={it.w / 2} y={it.d / 2} textAnchor="middle" dominantBaseline="middle" fill="#1e3a8a" fontSize="14" fontWeight="bold">{it.name}</text>
              </g>
            ))}
          </svg>
        </div>
      </div>
    </ToolShell>
  );
};

// #609 Room Furniture Layout
interface LayoutShape { id: string; label: string; kind: 'furniture' | 'door' | 'window'; x: number; y: number; w: number; h: number; }

const RoomFurnitureLayoutB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [roomW, setRoomW] = useState(500);
  const [roomH, setRoomH] = useState(400);
  const [snapGrid, setSnapGrid] = useState(true);
  const [shapes, setShapes] = useState<LayoutShape[]>([
    {id: 'd1', label: 'Door', kind: 'door', x: 20, y: 0, w: 90, h: 16},
    {id: 'w1', label: 'Window', kind: 'window', x: 200, y: 0, w: 140, h: 12},
    {id: 's1', label: 'Bed / Sofa', kind: 'furniture', x: 140, y: 120, w: 180, h: 100},
  ]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [savedStatus, setSavedStatus] = useState('');
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    dbGetById<{id: string; shapes?: LayoutShape[]; roomW?: number; roomH?: number}>('toolState', 'b7_room_layout_v1').then((saved) => {
      if (saved?.shapes?.length) setShapes(saved.shapes);
      if (saved?.roomW) setRoomW(saved.roomW);
      if (saved?.roomH) setRoomH(saved.roomH);
    });
  }, []);

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingId || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    let nx = (e.clientX - rect.left) * (roomW / rect.width);
    let ny = (e.clientY - rect.top) * (roomH / rect.height);
    if (snapGrid) { nx = Math.round(nx / 20) * 20; ny = Math.round(ny / 20) * 20; }
    setShapes((p) => p.map((s) => (s.id === draggingId ? {...s, x: Math.max(0, Math.min(roomW - s.w, Math.round(nx))), y: Math.max(0, Math.min(roomH - s.h, Math.round(ny)))} : s)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center">
              <label>W (cm)<input type="number" value={roomW} onChange={(e) => setRoomW(Math.max(200, Number(e.target.value)))} className="w-20 h-8 px-2 ml-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>H (cm)<input type="number" value={roomH} onChange={(e) => setRoomH(Math.max(200, Number(e.target.value)))} className="w-20 h-8 px-2 ml-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label className="inline-flex items-center gap-1.5 px-2"><input type="checkbox" checked={snapGrid} onChange={(e) => setSnapGrid(e.target.checked)} /> Snap 20cm Grid</label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setShapes((p) => [...p, {id: newHomeUid('sh'), label: 'Desk', kind: 'furniture', x: 60, y: 60, w: 120, h: 60}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Furniture</button>
              <button type="button" onClick={() => setShapes((p) => [...p, {id: newHomeUid('sh'), label: 'Door', kind: 'door', x: 20, y: 0, w: 80, h: 16}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Door</button>
              <button type="button" onClick={() => setShapes((p) => [...p, {id: newHomeUid('sh'), label: 'Window', kind: 'window', x: 100, y: 0, w: 120, h: 12}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Window</button>
              <button type="button" onClick={async () => { await dbPut('toolState', {id: 'b7_room_layout_v1', roomW, roomH, shapes}); setSavedStatus('Saved locally'); }} className="px-3 py-1 rounded bg-blue-600 text-white font-semibold">Save</button>
              <button type="button" onClick={() => {
                const rects = shapes.map((s) => `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${s.kind === 'door' ? '#f59e0b' : s.kind === 'window' ? '#06b6d4' : '#3b82f6'}" fill-opacity="0.3" stroke="#0f172a"/><text x="${s.x + s.w / 2}" y="${s.y + s.h / 2}" font-size="12" text-anchor="middle">${s.label}</text>`).join('');
                downloadBlob(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${roomW} ${roomH}"><rect width="100%" height="100%" fill="#ffffff" stroke="#0f172a" stroke-width="4"/>${rects}</svg>`], {type: 'image/svg+xml'}), 'room-layout.svg');
              }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export SVG</button>
              <button type="button" onClick={() => downloadText(JSON.stringify({roomW, roomH, shapes}, null, 2), 'room-layout.json', 'application/json')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
            </div>
          </div>
          {savedStatus && <div className="text-emerald-600 font-medium">{savedStatus}</div>}
          <svg ref={svgRef} viewBox={`0 0 ${roomW} ${roomH}`} onPointerMove={onPointerMove} onPointerUp={() => setDraggingId(null)} onPointerLeave={() => setDraggingId(null)} className="w-full max-h-80 border-2 border-slate-700 bg-slate-50 dark:bg-slate-950 rounded-lg touch-none select-none cursor-crosshair">
            {shapes.map((s) => (
              <g key={s.id} transform={`translate(${s.x}, ${s.y})`} onPointerDown={() => setDraggingId(s.id)} className="cursor-grab">
                <rect width={s.w} height={s.h} fill={s.kind === 'door' ? '#f59e0b' : s.kind === 'window' ? '#06b6d4' : '#3b82f6'} fillOpacity="0.28" stroke={s.kind === 'door' ? '#d97706' : s.kind === 'window' ? '#0891b2' : '#2563eb'} strokeWidth="2" rx="3" />
                <text x={s.w / 2} y={s.h / 2} textAnchor="middle" dominantBaseline="middle" fontSize="12" fontWeight="bold" fill="#0f172a">{s.label}</text>
              </g>
            ))}
          </svg>
          <div className="flex flex-wrap gap-2">
            {shapes.map((s) => (
              <div key={s.id} className="px-2 py-1 rounded border border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <input value={s.label} onChange={(e) => setShapes((p) => p.map((x) => (x.id === s.id ? {...x, label: e.target.value} : x)))} className="w-24 bg-transparent font-medium" />
                <button type="button" onClick={() => setShapes((p) => p.map((x) => (x.id === s.id ? {...x, w: x.h, h: x.w} : x)))} className="text-blue-600 hover:underline">Rotate</button>
                <button type="button" onClick={() => setShapes((p) => p.filter((x) => x.id !== s.id))} className="text-rose-600 hover:underline">Del</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #610 Room Volume Calculator
const RoomVolumeCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sections, setSections] = useState([{id: 'v1', label: 'Main Zone', length: 5, width: 4, height: 2.8, unit: 'm' as LengthUnit}]);
  const res = calcRoomVolume(sections);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm">Room Volume Sections</h3>
            <button type="button" onClick={() => setSections((p) => [...p, {id: newHomeUid('v'), label: `Alcove ${p.length + 1}`, length: 2, width: 2, height: 2.8, unit: 'm'}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Irregular Section</button>
          </div>
          {sections.map((s) => (
            <div key={s.id} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
              <input value={s.label} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, label: e.target.value} : x)))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <label>Length<input type="number" step="0.1" value={s.length} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, length: Number(e.target.value)} : x)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Width<input type="number" step="0.1" value={s.width} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, width: Number(e.target.value)} : x)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Height<input type="number" step="0.1" value={s.height} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, height: Number(e.target.value)} : x)))} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <select value={s.unit} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, unit: e.target.value as LengthUnit} : x)))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="m">m</option><option value="ft">ft</option><option value="cm">cm</option></select>
              <button type="button" onClick={() => sections.length > 1 && setSections((p) => p.filter((x) => x.id !== s.id))} className="h-9 px-2 rounded border border-rose-200 text-rose-600">Remove</button>
            </div>
          ))}
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Cubic Metres</div><div className="text-2xl font-bold text-blue-600">{res.totalM3} m³</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Litres</div><div className="text-2xl font-bold">{res.totalLitres.toLocaleString()} L</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Cubic Feet</div><div className="text-2xl font-bold">{res.totalFt3} ft³</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #611 Concrete Volume Calculator
const ConcreteVolumeCalcB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sections, setSections] = useState<ConcreteSectionInput[]>([
    {id: 'c1', label: 'Patio Slab', type: 'slab', lengthM: 4, widthM: 3, depthM: 0.12, quantity: 1},
    {id: 'c2', label: 'Support Columns', type: 'column', lengthM: 2.8, widthM: 0.3, depthM: 0.3, quantity: 4},
  ]);
  const [wastagePct, setWastagePct] = useState('8');
  const res = calcConcreteVolume(sections, Number(wastagePct));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <HomeNotice text="Result is a volumetric quantity estimate only, NOT a structural engineering design, concrete mix grade specification, or reinforcement calculation." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <label>Wastage Allowance (%)<input type="number" min={0} value={wastagePct} onChange={(e) => setWastagePct(e.target.value)} className="w-20 h-8 px-2 ml-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={() => setSections((p) => [...p, {id: newHomeUid('con'), label: 'Footing', type: 'footing', lengthM: 1, widthM: 1, depthM: 0.4, quantity: 1}])} className="px-3 py-1 rounded bg-blue-600 text-white font-semibold">+ Add Element</button>
          </div>
          {sections.map((s) => (
            <div key={s.id} className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-end">
              <input value={s.label} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, label: e.target.value} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={s.type} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, type: e.target.value as ConcreteSectionInput['type']} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="slab">Slab</option><option value="footing">Rectangular Footing</option><option value="column">Circular Column</option><option value="beam">Beam</option></select>
              <label>{s.type === 'column' ? 'Height (m)' : 'Length (m)'}<input type="number" step="0.05" value={s.lengthM} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, lengthM: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>{s.type === 'column' ? 'Diameter (m)' : 'Width (m)'}<input type="number" step="0.05" value={s.widthM} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, widthM: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              {s.type !== 'column' ? <label>Depth/Thick (m)<input type="number" step="0.01" value={s.depthM} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, depthM: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label> : <div />}
              <label>Qty<input type="number" min={1} value={s.quantity} onChange={(e) => setSections((p) => p.map((x) => (x.id === s.id ? {...x, quantity: Number(e.target.value)} : x)))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <button type="button" onClick={() => sections.length > 1 && setSections((p) => p.filter((x) => x.id !== s.id))} className="h-8 px-2 rounded border border-rose-200 text-rose-600">Del</button>
            </div>
          ))}
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 font-mono">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Net Volume</div><div className="text-lg font-bold">{res.netM3} m³</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Wastage Added</div><div className="text-lg font-bold">+{res.wastageM3} m³</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Estimate (m³)</div><div className="text-2xl font-bold text-blue-600">{res.totalM3} m³</div></div>
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Cubic Yards / Feet</div><div className="text-sm font-bold">{res.totalYd3} yd³ · {res.totalFt3} ft³</div></div>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {res.breakdown.map((b) => <div key={b.id} className="py-1 flex justify-between"><span>{b.label} ({b.type})</span><span>{b.subtotalM3} m³</span></div>)}
            </div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #612 Brick Quantity Estimator
const BrickEstimatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [wallL, setWallL] = useState('6');
  const [wallH, setWallH] = useState('2.8');
  const [brickL, setBrickL] = useState('215');
  const [brickH, setBrickH] = useState('65');
  const [mortarMm, setMortarMm] = useState('10');
  const [wythes, setWythes] = useState<1 | 2>(1);
  const [openingsM2, setOpeningsM2] = useState('1.8');
  const [wastagePct, setWastagePct] = useState('7');
  const res = calcBrickQuantity({wallLengthM: Number(wallL), wallHeightM: Number(wallH), brickLengthMm: Number(brickL), brickHeightMm: Number(brickH), mortarMm: Number(mortarMm), wythes, openingsM2: Number(openingsM2), wastagePct: Number(wastagePct)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Wall Length (m)<input type="number" step="0.1" value={wallL} onChange={(e) => setWallL(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Wall Height (m)<input type="number" step="0.1" value={wallH} onChange={(e) => setWallH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Brick Length (mm)<input type="number" value={brickL} onChange={(e) => setBrickL(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Brick Height (mm)<input type="number" value={brickH} onChange={(e) => setBrickH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Mortar Joint (mm)<input type="number" min={0} value={mortarMm} onChange={(e) => setMortarMm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Wall Thickness<select value={wythes} onChange={(e) => setWythes(Number(e.target.value) as 1 | 2)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value={1}>Single Skin (1×)</option><option value={2}>Double Wythe (2×)</option></select></label>
          <label>Openings Deduct (m²)<input type="number" step="0.1" min={0} value={openingsM2} onChange={(e) => setOpeningsM2(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Wastage (%)<input type="number" min={0} value={wastagePct} onChange={(e) => setWastagePct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Net Wall Area</div><div className="text-lg font-bold">{res.netAreaM2} m²</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Bricks / m²</div><div className="text-lg font-bold">{res.bricksPerM2}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Net Bricks</div><div className="text-lg font-bold">{res.netBricks}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total (+Wastage)</div><div className="text-2xl font-bold text-blue-600">{res.totalBricks}</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #613 Roof Area Estimator
const RoofAreaEstimatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [type, setType] = useState<'flat' | 'single_slope' | 'gable'>('gable');
  const [len, setLen] = useState('10');
  const [wid, setWid] = useState('7');
  const [overhang, setOverhang] = useState('0.4');
  const [slopeMode, setSlopeMode] = useState<'pitch12' | 'degrees'>('pitch12');
  const [slopeVal, setSlopeVal] = useState('6');
  const res = calcRoofArea({type, footprintLengthM: Number(len), footprintWidthM: Number(wid), overhangM: Number(overhang), slopeMode, slopeValue: Number(slopeVal)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Roof Style<select value={type} onChange={(e) => setType(e.target.value as 'flat' | 'single_slope' | 'gable')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="flat">Flat Roof</option><option value="single_slope">Single-Slope (Monopitch)</option><option value="gable">Gable Roof</option></select></label>
          <label>Building Length (m)<input type="number" step="0.1" value={len} onChange={(e) => setLen(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Building Width (m)<input type="number" step="0.1" value={wid} onChange={(e) => setWid(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Eave Overhang (m)<input type="number" step="0.05" min={0} value={overhang} onChange={(e) => setOverhang(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Slope Input<select value={slopeMode} onChange={(e) => setSlopeMode(e.target.value as 'pitch12' | 'degrees')} disabled={type === 'flat'} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="pitch12">Pitch (X : 12)</option><option value="degrees">Angle (Degrees °)</option></select></label>
          <label>{slopeMode === 'pitch12' ? 'Rise per 12' : 'Slope Angle (°)'}<input type="number" step="0.5" disabled={type === 'flat'} value={slopeVal} onChange={(e) => setSlopeVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Projected Footprint</div><div className="text-lg font-bold">{res.projectedAreaM2} m²</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Pitch Angle</div><div className="text-lg font-bold">{res.pitchAngleDeg}° (×{res.slopeFactor})</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Est. Surface Area</div><div className="text-2xl font-bold text-blue-600">{res.surfaceAreaM2} m²</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Square Feet</div><div className="text-lg font-bold">{res.surfaceAreaFt2} ft²</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

export function renderBatch07HomePartA(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b7-601': return <RoomAreaCalcB7 {...props} />;
    case 'b7-602': return <WallAreaCalcB7 {...props} />;
    case 'b7-603': return <PaintQuantityEstimatorB7 {...props} />;
    case 'b7-604': return <FlooringEstimatorB7 {...props} />;
    case 'b7-605': return <TileLayoutCalcB7 {...props} />;
    case 'b7-606': return <WallpaperRollCalcB7 {...props} />;
    case 'b7-607': return <CurtainSizeCalcB7 {...props} />;
    case 'b7-608': return <FurnitureDimensionPlannerB7 {...props} />;
    case 'b7-609': return <RoomFurnitureLayoutB7 {...props} />;
    case 'b7-610': return <RoomVolumeCalcB7 {...props} />;
    case 'b7-611': return <ConcreteVolumeCalcB7 {...props} />;
    case 'b7-612': return <BrickEstimatorB7 {...props} />;
    case 'b7-613': return <RoofAreaEstimatorB7 {...props} />;
    default: return null;
  }
}
