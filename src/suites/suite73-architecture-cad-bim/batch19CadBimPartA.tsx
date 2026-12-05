import React, {useMemo, useState} from 'react';
import {buildCsv, escHtml} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcPolygonAreaPerimeter,
  calcRoofGeometry,
  calcStaircaseGeometry,
  convertDrawingScale,
} from './batch19CadBimEngines';

const ARCH_DISCLAIMER =
  'Browser-based architectural planning, technical drawing support, and structured BIM data aid ONLY — NOT a complete replacement for licensed professional CAD, BIM, or engineering sign-off.';

interface PlanItem {
  id: string;
  type: 'room' | 'wall' | 'door' | 'window' | 'dim';
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function renderBatch19CadBimPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b19-1826') return <ArchitecturalFloorPlanDesigner />;
  if (key === 'b19-1827') return <RoomLayoutDesigner />;
  if (key === 'b19-1828') return <WallLayoutPlanner />;
  if (key === 'b19-1829') return <DoorWindowPlacementPlanner />;
  if (key === 'b19-1830') return <RoomAreaScheduleGenerator />;
  if (key === 'b19-1831') return <DimensionAnnotationTool />;
  if (key === 'b19-1832') return <ScaleDrawingConverter />;
  if (key === 'b19-1833') return <SitePlanLayoutDesigner />;
  if (key === 'b19-1834') return <BuildingElevationWorkspace />;
  if (key === 'b19-1835') return <BuildingSectionWorkspace />;
  if (key === 'b19-1836') return <StaircaseGeometryDesigner />;
  if (key === 'b19-1837') return <RoofGeometryPlanner />;
  if (key === 'b19-1838') return <ColumnGridPlanner />;
  return null;
}

function ArchitecturalFloorPlanDesigner() {
  const {showToast} = useApp();
  const [snapPx, setSnapPx] = useState(20);
  const [zoom, setZoom] = useState(1);
  const [items, setItems] = useState<PlanItem[]>([
    {id: 'r1', type: 'room', label: 'Living Room (5.0×4.0m)', x: 40, y: 40, w: 200, h: 160},
    {id: 'r2', type: 'room', label: 'Kitchen (3.5×4.0m)', x: 240, y: 40, w: 140, h: 160},
    {id: 'd1', type: 'door', label: 'D1 Entry', x: 110, y: 196, w: 36, h: 8},
    {id: 'w1', type: 'window', label: 'W1 North', x: 90, y: 36, w: 70, h: 8},
  ]);
  const [selectedId, setSelectedId] = useState<string>('r1');
  const [newType, setNewType] = useState<PlanItem['type']>('room');
  const [newLabel, setNewLabel] = useState('Study Room');

  const selected = items.find((i) => i.id === selectedId) || null;
  const snap = (v: number) => (snapPx > 0 ? Math.round(v / snapPx) * snapPx : v);

  const exportSvg = () => {
    const body = items
      .map((it) => {
        const fill = it.type === 'room' ? '#eff6ff' : it.type === 'door' ? '#f59e0b' : it.type === 'window' ? '#0ea5e9' : '#0f172a';
        return `<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" fill="${fill}" stroke="#1e293b" stroke-width="2"/><text x="${it.x + 6}" y="${it.y + 16}" font-size="11" font-family="sans-serif" fill="#0f172a">${escHtml(it.label)}</text>`;
      })
      .join('');
    downloadText(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" style="background:#ffffff">${body}</svg>`, 'floor-plan.svg', 'image/svg+xml');
    showToast('Floor plan SVG exported.', 'success');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      'Architectural Floor Plan Element Summary',
      ARCH_DISCLAIMER,
      [
        {
          heading: 'Placed Elements',
          lines: items.map(
            (i) =>
              `${i.type.toUpperCase()} ${i.label}: X:${i.x} Y:${i.y} | W:${i.w} x H:${i.h} (scaled ${(i.w / 40).toFixed(2)}m x ${(i.h / 40).toFixed(2)}m)`
          ),
        },
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'floor-plan-summary.pdf');
    showToast('Floor plan PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={ARCH_DISCLAIMER} tone="blue" />
      <div className="flex flex-wrap items-center gap-2">
        <select value={newType} onChange={(e) => setNewType(e.target.value as PlanItem['type'])} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          <option value="room">Room</option>
          <option value="wall">Wall</option>
          <option value="door">Door</option>
          <option value="window">Window</option>
          <option value="dim">Dimension Tag</option>
        </select>
        <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Element label" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button
          type="button"
          onClick={() => {
            const id = `el-${Date.now()}`;
            setItems((p) => [...p, {id, type: newType, label: newLabel || newType, x: 80, y: 220, w: newType === 'room' ? 140 : 60, h: newType === 'room' ? 100 : 10}]);
            setSelectedId(id);
          }}
          className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold"
        >
          Add Element
        </button>
        <label className="ml-2">Grid Snap:
          <select value={snapPx} onChange={(e) => setSnapPx(Number(e.target.value))} className="ml-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value={20}>0.5m (20px)</option>
            <option value={10}>0.25m (10px)</option>
            <option value={0}>Free</option>
          </select>
        </label>
        <label>Zoom:
          <input type="range" min="0.7" max="1.6" step="0.1" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="ml-1 align-middle" />
        </label>
        <button type="button" onClick={exportSvg} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">SVG</button>
        <button type="button" onClick={() => downloadText(JSON.stringify(items, null, 2), 'floor-plan.json', 'application/json')} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">JSON</button>
        <button type="button" onClick={exportPdf} className="px-2.5 py-1.5 rounded bg-slate-800 text-white font-semibold">PDF</button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-3 overflow-auto">
          <svg viewBox="0 0 640 380" className="w-full h-80 border border-slate-200 dark:border-slate-800 bg-white" style={{transform: `scale(${zoom})`, transformOrigin: 'top left'}}>
            <defs>
              <pattern id="fp-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e2e8f0" strokeWidth="0.8" />
              </pattern>
            </defs>
            <rect width="640" height="380" fill="url(#fp-grid)" />
            {items.map((it) => {
              const isSel = it.id === selectedId;
              const fill = it.type === 'room' ? 'rgba(59,130,246,0.10)' : it.type === 'door' ? '#f59e0b' : it.type === 'window' ? '#0ea5e9' : '#0f172a';
              return (
                <g key={it.id} onClick={() => setSelectedId(it.id)} className="cursor-pointer">
                  <rect x={it.x} y={it.y} width={it.w} height={it.h} fill={fill} stroke={isSel ? '#2563eb' : '#1e293b'} strokeWidth={isSel ? 3 : 1.5} />
                  <text x={it.x + 6} y={it.y + 15} fontSize="10" fill="#0f172a" fontFamily="sans-serif">{it.label}</text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="font-bold text-sm">Selected Element Inspector</div>
          {selected ? (
            <>
              <div><label className="font-semibold">Label</label><input value={selected.label} onChange={(e) => setItems((p) => p.map((i) => (i.id === selected.id ? {...i, label: e.target.value} : i)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="font-semibold">X (px)</label><input type="number" step={Math.max(1, snapPx)} value={selected.x} onChange={(e) => setItems((p) => p.map((i) => (i.id === selected.id ? {...i, x: snap(Number(e.target.value || 0))} : i)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
                <div><label className="font-semibold">Y (px)</label><input type="number" step={Math.max(1, snapPx)} value={selected.y} onChange={(e) => setItems((p) => p.map((i) => (i.id === selected.id ? {...i, y: snap(Number(e.target.value || 0))} : i)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
                <div><label className="font-semibold">Width (px)</label><input type="number" step={Math.max(1, snapPx)} value={selected.w} onChange={(e) => setItems((p) => p.map((i) => (i.id === selected.id ? {...i, w: Math.max(4, snap(Number(e.target.value || 20)))} : i)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
                <div><label className="font-semibold">Height (px)</label><input type="number" step={Math.max(1, snapPx)} value={selected.h} onChange={(e) => setItems((p) => p.map((i) => (i.id === selected.id ? {...i, h: Math.max(4, snap(Number(e.target.value || 20)))} : i)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
              </div>
              <div className="text-[11px] text-slate-500">Scale: 40px = 1.0m → {(selected.w / 40).toFixed(2)}m × {(selected.h / 40).toFixed(2)}m</div>
              <button type="button" onClick={() => { setItems((p) => p.filter((i) => i.id !== selected.id)); setSelectedId(''); }} className="w-full py-1.5 rounded bg-red-600 text-white font-semibold">
                Delete Element
              </button>
            </>
          ) : (
            <div className="text-slate-500">Click any element on the canvas to inspect or edit coordinates & dimensions.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function RoomLayoutDesigner() {
  const [roomW, setRoomW] = useState(4.5);
  const [roomH, setRoomH] = useState(3.8);
  const [fixtures, setFixtures] = useState([
    {id: 'f1', name: 'Queen Bed', x: 0.4, y: 0.2, w: 1.6, h: 2.1, rot: 0},
    {id: 'f2', name: 'Study Desk', x: 2.8, y: 0.3, w: 1.4, h: 0.7, rot: 0},
    {id: 'f3', name: 'Wardrobe', x: 0.2, y: 3.1, w: 2.0, h: 0.6, rot: 0},
  ]);
  const [sel, setSel] = useState('f1');
  const [newFixture, setNewFixture] = useState('Armchair');

  const active = fixtures.find((f) => f.id === sel);
  const scale = 80;
  const fixtureArea = fixtures.reduce((s, f) => s + f.w * f.h, 0);
  const roomArea = roomW * roomH;

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap gap-2 items-center">
        <label>Room W (m): <input type="number" step="0.1" value={roomW} onChange={(e) => setRoomW(Math.max(1.5, Number(e.target.value || 4)))} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Room L (m): <input type="number" step="0.1" value={roomH} onChange={(e) => setRoomH(Math.max(1.5, Number(e.target.value || 3)))} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <input value={newFixture} onChange={(e) => setNewFixture(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <button type="button" onClick={() => { const id = `fx-${Date.now()}`; setFixtures((p) => [...p, {id, name: newFixture || 'Fixture', x: 1.0, y: 1.5, w: 0.9, h: 0.9, rot: 0}]); setSel(id); }} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Add Furniture</button>
        <button type="button" onClick={() => downloadText(JSON.stringify({roomW, roomH, fixtures}, null, 2), 'room-layout.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export JSON</button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-3 overflow-auto">
          <svg viewBox={`0 0 ${Math.max(320, roomW * scale + 40)} ${Math.max(260, roomH * scale + 40)}`} className="w-full h-72 bg-white">
            <rect x={20} y={20} width={roomW * scale} height={roomH * scale} fill="#f8fafc" stroke="#0f172a" strokeWidth="4" />
            {fixtures.map((f) => {
              const effW = f.rot % 180 === 0 ? f.w : f.h;
              const effH = f.rot % 180 === 0 ? f.h : f.w;
              const outOfBounds = f.x < 0 || f.y < 0 || f.x + effW > roomW || f.y + effH > roomH;
              return (
                <g key={f.id} onClick={() => setSel(f.id)} className="cursor-pointer">
                  <rect x={20 + f.x * scale} y={20 + f.y * scale} width={effW * scale} height={effH * scale} fill={outOfBounds ? '#fecaca' : '#dbeafe'} stroke={f.id === sel ? '#2563eb' : '#475569'} strokeWidth={2} />
                  <text x={24 + f.x * scale} y={36 + f.y * scale} fontSize="11" fill="#0f172a">{f.name}</text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Room Area: {roomArea.toFixed(2)} m² | Furniture Footprint: {fixtureArea.toFixed(2)} m² ({((fixtureArea / Math.max(0.1, roomArea)) * 100).toFixed(0)}%)</div>
          {active && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="font-semibold">{active.name}</div>
              <div className="grid grid-cols-2 gap-2">
                <label>X (m)<input type="number" step="0.1" value={active.x} onChange={(e) => setFixtures((p) => p.map((f) => (f.id === active.id ? {...f, x: Number(e.target.value || 0)} : f)))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label>Y (m)<input type="number" step="0.1" value={active.y} onChange={(e) => setFixtures((p) => p.map((f) => (f.id === active.id ? {...f, y: Number(e.target.value || 0)} : f)))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label>Width (m)<input type="number" step="0.1" value={active.w} onChange={(e) => setFixtures((p) => p.map((f) => (f.id === active.id ? {...f, w: Math.max(0.2, Number(e.target.value || 0.5))} : f)))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
                <label>Depth (m)<input type="number" step="0.1" value={active.h} onChange={(e) => setFixtures((p) => p.map((f) => (f.id === active.id ? {...f, h: Math.max(0.2, Number(e.target.value || 0.5))} : f)))} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setFixtures((p) => p.map((f) => (f.id === active.id ? {...f, rot: (f.rot + 90) % 360} : f)))} className="flex-1 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">Rotate 90°</button>
                <button type="button" onClick={() => setFixtures((p) => p.filter((f) => f.id !== active.id))} className="px-3 py-1.5 rounded bg-red-600 text-white font-semibold">Delete</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function WallLayoutPlanner() {
  const [walls, setWalls] = useState([
    {id: 'w1', label: 'North Exterior', x1: 0, y1: 0, x2: 8, y2: 0, thicknessMm: 230, heightM: 3.0},
    {id: 'w2', label: 'East Exterior', x1: 8, y1: 0, x2: 8, y2: 6, thicknessMm: 230, heightM: 3.0},
    {id: 'w3', label: 'South Exterior', x1: 8, y1: 6, x2: 0, y2: 6, thicknessMm: 230, heightM: 3.0},
    {id: 'w4', label: 'West Exterior', x1: 0, y1: 6, x2: 0, y2: 0, thicknessMm: 230, heightM: 3.0},
    {id: 'w5', label: 'Center Partition', x1: 4, y1: 0, x2: 4, y2: 6, thicknessMm: 115, heightM: 3.0},
  ]);
  const [label, setLabel] = useState('Internal Wall');
  const [x1, setX1] = useState('0');
  const [y1, setY1] = useState('3');
  const [x2, setX2] = useState('4');
  const [y2, setY2] = useState('3');
  const [thick, setThick] = useState('150');

  const totalLen = walls.reduce((s, w) => s + Math.hypot(w.x2 - w.x1, w.y2 - w.y1), 0);
  const totalGrossArea = walls.reduce((s, w) => s + Math.hypot(w.x2 - w.x1, w.y2 - w.y1) * w.heightM, 0);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-7 gap-2 items-end">
        <div className="col-span-2"><label className="font-semibold">Wall Name</label><input value={label} onChange={(e) => setLabel(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label>X1 (m)</label><input type="number" step="0.5" value={x1} onChange={(e) => setX1(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label>Y1 (m)</label><input type="number" step="0.5" value={y1} onChange={(e) => setY1(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label>X2 (m)</label><input type="number" step="0.5" value={x2} onChange={(e) => setX2(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label>Y2 (m)</label><input type="number" step="0.5" value={y2} onChange={(e) => setY2(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <button type="button" onClick={() => setWalls((p) => [...p, {id: `wl-${Date.now()}`, label, x1: Number(x1), y1: Number(y1), x2: Number(x2), y2: Number(y2), thicknessMm: Number(thick || 150), heightM: 3.0}])} className="h-8 rounded bg-blue-600 text-white font-semibold">Add Wall</button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-3">
          <svg viewBox="-1 -1 12 9" className="w-full h-64">
            {walls.map((w) => (
              <g key={w.id}>
                <line x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} stroke="#0f172a" strokeWidth={Math.max(0.1, w.thicknessMm / 1000)} strokeLinecap="square" />
              </g>
            ))}
          </svg>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Total Wall Length: {totalLen.toFixed(2)} m | Gross Wall Area: {totalGrossArea.toFixed(2)} m²</div>
          {walls.map((w) => (
            <div key={w.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span>{w.label} ({w.thicknessMm}mm) — Len {Math.hypot(w.x2 - w.x1, w.y2 - w.y1).toFixed(2)} m</span>
              <button type="button" onClick={() => setWalls((p) => p.filter((x) => x.id !== w.id))} className="text-red-600">Remove</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DoorWindowPlacementPlanner() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_arch_openings"
      title="Door & Window Placement Planner (Schedule of Openings)"
      filenamePrefix="schedule-of-openings"
      notice={ARCH_DISCLAIMER}
      noticeTone="blue"
      fields={[
        {key: 'mark', label: 'Opening Mark', required: true, placeholder: 'D-01'},
        {key: 'kindType', label: 'Type', type: 'select', options: ['Door (Single)', 'Door (Double)', 'Door (Sliding)', 'Window (Casement)', 'Window (Fixed)', 'Window (Sliding)']},
        {key: 'wallRef', label: 'Host Wall / Room', required: true, placeholder: 'Living Room — North Wall'},
        {key: 'widthMm', label: 'Clear Width (mm)', type: 'number', defaultValue: 900},
        {key: 'heightMm', label: 'Height (mm)', type: 'number', defaultValue: 2100},
        {key: 'sillMm', label: 'Sill Height (mm)', type: 'number', defaultValue: 0},
        {key: 'swingDir', label: 'Swing / Operation', type: 'select', options: ['Inward Left', 'Inward Right', 'Outward Left', 'Outward Right', 'Fixed / Sliding']},
      ]}
      summaryMetrics={(items) => [
        {label: 'Total Openings', value: items.length},
        {label: 'Total Opening Area (m²)', value: items.reduce((s, i) => s + (Number(i.widthMm || 0) * Number(i.heightMm || 0)) / 1000000, 0).toFixed(2)},
      ]}
    />
  );
}

function RoomAreaScheduleGenerator() {
  const {showToast} = useApp();
  const [rooms, setRooms] = useState([
    {name: 'Living Room', level: 'Ground', pts: [{x: 0, y: 0}, {x: 5, y: 0}, {x: 5, y: 4}, {x: 0, y: 4}]},
    {name: 'Kitchen L-Shape', level: 'Ground', pts: [{x: 0, y: 0}, {x: 4, y: 0}, {x: 4, y: 2}, {x: 2.5, y: 2}, {x: 2.5, y: 3.5}, {x: 0, y: 3.5}]},
  ]);
  const [rName, setRName] = useState('Bedroom 1');
  const [rLevel, setRLevel] = useState('First');
  const [coordsStr, setCoordsStr] = useState('0,0; 4,0; 4,3.5; 0,3.5');

  const computed = rooms.map((r) => ({...r, ...calcPolygonAreaPerimeter(r.pts)}));
  const totalArea = computed.reduce((s, r) => s + r.area, 0);
  const totalPerim = computed.reduce((s, r) => s + r.perimeter, 0);

  const addRoom = () => {
    const pts = coordsStr
      .split(';')
      .map((pair) => pair.split(',').map((n) => Number(n.trim())))
      .filter((a) => a.length === 2 && Number.isFinite(a[0]) && Number.isFinite(a[1]))
      .map(([x, y]) => ({x, y}));
    if (pts.length < 3) {
      showToast('Provide at least 3 vertex points as "x,y; x,y; x,y".', 'error');
      return;
    }
    setRooms((p) => [...p, {name: rName || 'Room', level: rLevel || 'Ground', pts}]);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
        <div><label className="font-semibold">Room Name</label><input value={rName} onChange={(e) => setRName(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Level</label><input value={rLevel} onChange={(e) => setRLevel(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Polygon Vertices (m)</label><input value={coordsStr} onChange={(e) => setCoordsStr(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
        <div className="flex gap-2">
          <button type="button" onClick={addRoom} className="flex-1 h-8 rounded bg-blue-600 text-white font-semibold">Add Room</button>
          <button type="button" onClick={() => downloadText(buildCsv(['Room', 'Level', 'Area (m2)', 'Perimeter (m)'], computed.map((c) => [c.name, c.level, c.area, c.perimeter])), 'room-area-schedule.csv', 'text/csv')} className="px-3 h-8 rounded border border-slate-300 dark:border-slate-700 font-semibold">CSV</button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold text-sm">Grand Total Area: {totalArea.toFixed(2)} m² | Total Perimeter: {totalPerim.toFixed(2)} m</div>
        {computed.map((c, idx) => (
          <div key={`${c.name}-${idx}`} className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span><strong>{c.name}</strong> ({c.level}) — {c.area.toFixed(2)} m², Perimeter {c.perimeter.toFixed(2)} m</span>
            <button type="button" onClick={() => setRooms((p) => p.filter((_, i) => i !== idx))} className="text-red-600">Remove</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function DimensionAnnotationTool() {
  const [unit, setUnit] = useState<'m' | 'cm' | 'mm' | 'ft'>('m');
  const [precision, setPrecision] = useState(2);
  const [linVal, setLinVal] = useState('4.50');
  const [angVal, setAngVal] = useState('45.0');
  const [radVal, setRadVal] = useState('1.80');
  const [style, setStyle] = useState<'tick' | 'arrow'>('tick');

  const fmt = (v: string) => Number(v || 0).toFixed(precision);
  const svgOut = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 220" style="background:#ffffff">
    <line x1="50" y1="60" x2="270" y2="60" stroke="#0f172a" stroke-width="1.5"/>
    <line x1="50" y1="45" x2="50" y2="75" stroke="#0f172a"/>
    <line x1="270" y1="45" x2="270" y2="75" stroke="#0f172a"/>
    ${style === 'tick' ? '<line x1="44" y1="66" x2="56" y2="54" stroke="#2563eb" stroke-width="2"/><line x1="264" y1="66" x2="276" y2="54" stroke="#2563eb" stroke-width="2"/>' : '<polygon points="50,60 60,55 60,65" fill="#2563eb"/><polygon points="270,60 260,55 260,65" fill="#2563eb"/>'}
    <text x="160" y="50" text-anchor="middle" font-size="13" font-family="monospace" fill="#1e293b">${fmt(linVal)} ${unit}</text>
    <line x1="50" y1="180" x2="180" y2="180" stroke="#475569" stroke-width="1.5"/>
    <line x1="50" y1="180" x2="150" y2="110" stroke="#475569" stroke-width="1.5"/>
    <path d="M 110 180 A 60 60 0 0 0 99 146" fill="none" stroke="#2563eb" stroke-width="1.5"/>
    <text x="122" y="160" font-size="12" font-family="monospace" fill="#1e293b">${Number(angVal || 0).toFixed(1)}°</text>
    <circle cx="410" cy="120" r="65" fill="none" stroke="#475569" stroke-width="1.5"/>
    <line x1="410" y1="120" x2="462" y2="82" stroke="#2563eb" stroke-width="1.5"/>
    <text x="415" y="110" font-size="12" font-family="monospace" fill="#1e293b">R ${fmt(radVal)} ${unit}</text>
  </svg>`;

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2">
        <div><label>Unit</label><select value={unit} onChange={(e) => setUnit(e.target.value as 'm' | 'cm' | 'mm' | 'ft')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="m">m</option><option value="cm">cm</option><option value="mm">mm</option><option value="ft">ft</option></select></div>
        <div><label>Decimals</label><input type="number" min="0" max="4" value={precision} onChange={(e) => setPrecision(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label>Style</label><select value={style} onChange={(e) => setStyle(e.target.value as 'tick' | 'arrow')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="tick">Arch Tick</option><option value="arrow">Arrowhead</option></select></div>
        <div><label>Linear ({unit})</label><input type="number" step="0.1" value={linVal} onChange={(e) => setLinVal(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label>Angle (°)</label><input type="number" step="1" value={angVal} onChange={(e) => setAngVal(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label>Radius ({unit})</label><input type="number" step="0.1" value={radVal} onChange={(e) => setRadVal(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-4 space-y-2">
        <svg viewBox="0 0 540 220" className="w-full h-56">
          <line x1="50" y1="60" x2="270" y2="60" stroke="#0f172a" strokeWidth="1.5" />
          <line x1="50" y1="45" x2="50" y2="75" stroke="#0f172a" />
          <line x1="270" y1="45" x2="270" y2="75" stroke="#0f172a" />
          {style === 'tick' ? (
            <>
              <line x1="44" y1="66" x2="56" y2="54" stroke="#2563eb" strokeWidth="2" />
              <line x1="264" y1="66" x2="276" y2="54" stroke="#2563eb" strokeWidth="2" />
            </>
          ) : (
            <>
              <polygon points="50,60 60,55 60,65" fill="#2563eb" />
              <polygon points="270,60 260,55 260,65" fill="#2563eb" />
            </>
          )}
          <text x="160" y="50" textAnchor="middle" fontSize="13" fontFamily="monospace" fill="#1e293b">{fmt(linVal)} {unit}</text>
          <line x1="50" y1="180" x2="180" y2="180" stroke="#475569" strokeWidth="1.5" />
          <line x1="50" y1="180" x2="150" y2="110" stroke="#475569" strokeWidth="1.5" />
          <path d="M 110 180 A 60 60 0 0 0 99 146" fill="none" stroke="#2563eb" strokeWidth="1.5" />
          <text x="122" y="160" fontSize="12" font-family="monospace" fill="#1e293b">{Number(angVal || 0).toFixed(1)}°</text>
          <circle cx="410" cy="120" r="65" fill="none" stroke="#475569" strokeWidth="1.5" />
          <line x1="410" y1="120" x2="462" y2="82" stroke="#2563eb" strokeWidth="1.5" />
          <text x="415" y="110" fontSize="12" fontFamily="monospace" fill="#1e293b">R {fmt(radVal)} {unit}</text>
        </svg>
        <button type="button" onClick={() => downloadText(svgOut, 'dimension-annotations.svg', 'image/svg+xml')} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Export Annotation SVG</button>
      </div>
    </div>
  );
}

function ScaleDrawingConverter() {
  const [scaleDenom, setScaleDenom] = useState(50);
  const [realMeters, setRealMeters] = useState('4.5');
  const [paperMm, setPaperMm] = useState('90');

  const fromReal = convertDrawingScale({realValueMm: Number(realMeters || 0) * 1000, scaleDenominator: scaleDenom});
  const realFromPaperM = (Number(paperMm || 0) * scaleDenom) / 1000;

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap gap-2 items-center">
          <span className="font-semibold">Drawing Scale Ratio 1 :</span>
          {[10, 20, 25, 50, 100, 200, 48, 96].map((d) => (
            <button key={d} type="button" onClick={() => setScaleDenom(d)} className={`px-2.5 py-1 rounded border font-mono ${scaleDenom === d ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
              1:{d}{d === 48 ? ' (1/4"=1\')' : d === 96 ? ' (1/8"=1\')' : ''}
            </button>
          ))}
          <input type="number" step="1" value={scaleDenom} onChange={(e) => setScaleDenom(Math.max(1, Number(e.target.value || 50)))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="font-bold">Real-World → Paper Drawing</div>
            <label>Real Length (metres): <input type="number" step="0.1" value={realMeters} onChange={(e) => setRealMeters(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <div className="font-mono text-sm">On paper @ 1:{scaleDenom}: <strong>{fromReal.paperMm} mm</strong> ({fromReal.paperCm} cm)</div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
            <div className="font-bold">Paper Drawing → Real-World</div>
            <label>Measured on Paper (mm): <input type="number" step="1" value={paperMm} onChange={(e) => setPaperMm(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <div className="font-mono text-sm">Actual Real Length: <strong>{realFromPaperM.toFixed(3)} m</strong> ({(realFromPaperM * 1000).toFixed(0)} mm)</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SitePlanLayoutDesigner() {
  const [plotW, setPlotW] = useState(25);
  const [plotD, setPlotD] = useState(35);
  const [bldgW, setBldgW] = useState(14);
  const [bldgD, setBldgD] = useState(12);
  const [bldgX, setBldgX] = useState(5);
  const [bldgY, setBldgY] = useState(10);
  const [driveW, setDriveW] = useState(4);
  const [driveD, setDriveD] = useState(10);

  const plotArea = Math.max(1, plotW * plotD);
  const bldgArea = bldgW * bldgD;
  const hardArea = driveW * driveD;
  const lotCoverage = (bldgArea / plotArea) * 100;
  const landscapeArea = Math.max(0, plotArea - bldgArea - hardArea);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
        <label>Plot W (m)<input type="number" value={plotW} onChange={(e) => setPlotW(Math.max(5, Number(e.target.value || 25)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Plot Depth (m)<input type="number" value={plotD} onChange={(e) => setPlotD(Math.max(5, Number(e.target.value || 35)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Building W (m)<input type="number" value={bldgW} onChange={(e) => setBldgW(Math.max(2, Number(e.target.value || 14)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Building D (m)<input type="number" value={bldgD} onChange={(e) => setBldgD(Math.max(2, Number(e.target.value || 12)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Setback Left (m)<input type="number" value={bldgX} onChange={(e) => setBldgX(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Setback Front (m)<input type="number" value={bldgY} onChange={(e) => setBldgY(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Driveway W (m)<input type="number" value={driveW} onChange={(e) => setDriveW(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Driveway D (m)<input type="number" value={driveD} onChange={(e) => setDriveD(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-3">
          <svg viewBox={`-2 -2 ${plotW + 4} ${plotD + 4}`} className="w-full h-72">
            <rect x={0} y={0} width={plotW} height={plotD} fill="#dcfce7" stroke="#0f172a" strokeWidth="0.3" strokeDasharray="0.8 0.4" />
            <rect x={bldgX} y={0} width={driveW} height={driveD} fill="#cbd5e1" stroke="#475569" strokeWidth="0.15" />
            <rect x={bldgX} y={bldgY} width={bldgW} height={bldgD} fill="#bfdbfe" stroke="#1d4ed8" strokeWidth="0.25" />
            <text x={bldgX + 0.5} y={bldgY + bldgD / 2} fontSize="1.2" fill="#0f172a">Building {bldgW}×{bldgD}m</text>
          </svg>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
          <div>Total Plot Area: <strong>{plotArea.toFixed(1)} m²</strong></div>
          <div>Building Footprint: <strong>{bldgArea.toFixed(1)} m²</strong></div>
          <div>Lot Coverage Ratio: <strong>{lotCoverage.toFixed(1)}%</strong></div>
          <div>Hardscape / Driveway: <strong>{hardArea.toFixed(1)} m²</strong></div>
          <div>Open / Landscape Zone: <strong>{landscapeArea.toFixed(1)} m²</strong></div>
        </div>
      </div>
    </div>
  );
}

function BuildingElevationWorkspace() {
  const [widthM, setWidthM] = useState(12);
  const [storeys, setStoreys] = useState(2);
  const [floorH, setFloorH] = useState(3.2);
  const [roofRiseM, setRoofRiseM] = useState(2.2);

  const wallH = storeys * floorH;
  const totalH = wallH + roofRiseM;

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Facade Width (m)<input type="number" step="0.5" value={widthM} onChange={(e) => setWidthM(Math.max(3, Number(e.target.value || 12)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Storeys<input type="number" min="1" max="8" value={storeys} onChange={(e) => setStoreys(Math.max(1, Number(e.target.value || 2)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Floor-to-Floor (m)<input type="number" step="0.1" value={floorH} onChange={(e) => setFloorH(Math.max(2, Number(e.target.value || 3)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Roof Ridge Rise (m)<input type="number" step="0.2" value={roofRiseM} onChange={(e) => setRoofRiseM(Math.max(0, Number(e.target.value || 2)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-4">
        <svg viewBox={`-3 -1 ${widthM + 8} ${totalH + 3}`} className="w-full h-72">
          <line x1={-2} y1={totalH} x2={widthM + 2} y2={totalH} stroke="#16a34a" strokeWidth="0.12" />
          <rect x={0} y={roofRiseM} width={widthM} height={wallH} fill="#f1f5f9" stroke="#0f172a" strokeWidth="0.1" />
          <polygon points={`-0.5,${roofRiseM} ${widthM / 2},0 ${widthM + 0.5},${roofRiseM}`} fill="#e2e8f0" stroke="#0f172a" strokeWidth="0.12" />
          {Array.from({length: storeys}).map((_, idx) => {
            const topY = roofRiseM + idx * floorH;
            return (
              <g key={idx}>
                <line x1={-1.5} y1={topY} x2={widthM + 1.5} y2={topY} stroke="#64748b" strokeWidth="0.05" strokeDasharray="0.3 0.2" />
                <text x={widthM + 1.8} y={topY + 0.2} fontSize="0.55" fill="#0f172a">+{((storeys - idx) * floorH).toFixed(1)}m</text>
                <rect x={widthM * 0.2} y={topY + 0.7} width={1.4} height={1.2} fill="#bae6fd" stroke="#0284c7" strokeWidth="0.06" />
                <rect x={widthM * 0.65} y={topY + 0.7} width={1.4} height={1.2} fill="#bae6fd" stroke="#0284c7" strokeWidth="0.06" />
              </g>
            );
          })}
          <text x={widthM + 1.8} y={0.4} fontSize="0.55" fill="#1d4ed8">Ridge +{totalH.toFixed(1)}m</text>
        </svg>
      </div>
    </div>
  );
}

function BuildingSectionWorkspace() {
  const [spanM, setSpanM] = useState(10);
  const [slabThickM, setSlabThickM] = useState(0.25);
  const [clearH, setClearH] = useState(3.0);
  const [parapetH, setParapetH] = useState(0.9);

  const totalH = slabThickM * 2 + clearH + parapetH + 1.2;

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Section Span (m)<input type="number" value={spanM} onChange={(e) => setSpanM(Math.max(4, Number(e.target.value || 10)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Slab Thickness (m)<input type="number" step="0.05" value={slabThickM} onChange={(e) => setSlabThickM(Math.max(0.1, Number(e.target.value || 0.25)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Clear Height (m)<input type="number" step="0.1" value={clearH} onChange={(e) => setClearH(Math.max(2, Number(e.target.value || 3)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Parapet Height (m)<input type="number" step="0.1" value={parapetH} onChange={(e) => setParapetH(Math.max(0, Number(e.target.value || 0.9)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-4">
        <svg viewBox={`-2 -1 ${spanM + 5} ${totalH + 2}`} className="w-full h-64">
          <rect x={0} y={parapetH} width={0.3} height={clearH + slabThickM * 2} fill="#334155" />
          <rect x={spanM - 0.3} y={parapetH} width={0.3} height={clearH + slabThickM * 2} fill="#334155" />
          <rect x={0} y={parapetH} width={spanM} height={slabThickM} fill="#94a3b8" stroke="#0f172a" strokeWidth="0.06" />
          <rect x={0} y={parapetH + slabThickM + clearH} width={spanM} height={slabThickM} fill="#94a3b8" stroke="#0f172a" strokeWidth="0.06" />
          <rect x={-0.3} y={parapetH + slabThickM * 2 + clearH} width={0.9} height={0.8} fill="#475569" />
          <rect x={spanM - 0.6} y={parapetH + slabThickM * 2 + clearH} width={0.9} height={0.8} fill="#475569" />
          <text x={spanM / 2} y={parapetH + slabThickM + clearH / 2} textAnchor="middle" fontSize="0.55" fill="#0f172a">Clear Ceiling: {clearH.toFixed(2)}m | Slab: {slabThickM.toFixed(2)}m</text>
        </svg>
      </div>
    </div>
  );
}

function StaircaseGeometryDesigner() {
  const [floorH, setFloorH] = useState(3060);
  const [risers, setRisers] = useState(17);
  const [tread, setTread] = useState(260);
  const [widthMm, setWidthMm] = useState(1100);
  const [landingMm, setLandingMm] = useState(1200);

  const res = calcStaircaseGeometry({
    floorHeightMm: floorH,
    riserCount: risers,
    treadDepthMm: tread,
    stairWidthMm: widthMm,
    landingDepthMm: landingMm,
  });

  const stepW = tread / 100;
  const stepH = res.riserHeightMm / 100;

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Planning geometry aid only. Verify all staircase riser, going, headroom, and handrail rules against applicable building regulations." tone="amber" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label>Floor Height (mm)<input type="number" value={floorH} onChange={(e) => setFloorH(Math.max(500, Number(e.target.value || 3000)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Riser Count<input type="number" min="2" max="40" value={risers} onChange={(e) => setRisers(Math.max(2, Number(e.target.value || 17)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Tread Depth (mm)<input type="number" value={tread} onChange={(e) => setTread(Math.max(120, Number(e.target.value || 250)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Stair Width (mm)<input type="number" value={widthMm} onChange={(e) => setWidthMm(Math.max(600, Number(e.target.value || 1000)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Landing Length (mm)<input type="number" value={landingMm} onChange={(e) => setLandingMm(Math.max(0, Number(e.target.value || 0)))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Riser Height</div><div className="text-xl font-bold">{res.riserHeightMm} mm</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total Run (+Landing)</div><div className="text-xl font-bold">{res.totalRunMm} mm</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">2R + T Blondel</div><div className="text-xl font-bold">{res.blondel2RPlusT} mm</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Slope Angle</div><div className="text-xl font-bold">{res.slopeDegrees}°</div></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-4 space-y-2">
        <div className="font-semibold text-slate-700">{res.comfortNote}</div>
        <svg viewBox={`-4 -4 ${res.totalRunMm / 100 + 10} ${floorH / 100 + 8}`} className="w-full h-52">
          {Array.from({length: risers}).map((_, i) => {
            const x = i * stepW;
            const y = floorH / 100 - (i + 1) * stepH;
            return <rect key={i} x={x} y={y} width={stepW} height={stepH} fill="#bfdbfe" stroke="#1e293b" strokeWidth="0.2" />;
          })}
          {landingMm > 0 && (
            <rect x={res.treadCount * stepW} y={0} width={landingMm / 100} height={stepH} fill="#cbd5e1" stroke="#1e293b" strokeWidth="0.2" />
          )}
        </svg>
      </div>
    </div>
  );
}

function RoofGeometryPlanner() {
  const [roofType, setRoofType] = useState<'Gable' | 'Hip' | 'Shed' | 'Flat'>('Gable');
  const [span, setSpan] = useState(8);
  const [length, setLength] = useState(12);
  const [pitch, setPitch] = useState(25);
  const [overhang, setOverhang] = useState(0.5);

  const res = calcRoofGeometry({
    roofType,
    spanMeters: span,
    lengthMeters: length,
    pitchDegrees: pitch,
    overhangMeters: overhang,
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label>Roof Form
          <select value={roofType} onChange={(e) => setRoofType(e.target.value as 'Gable' | 'Hip' | 'Shed' | 'Flat')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="Gable">Gable</option>
            <option value="Hip">Hip</option>
            <option value="Shed">Shed / Mono-pitch</option>
            <option value="Flat">Flat</option>
          </select>
        </label>
        <label>Span Width (m)<input type="number" step="0.5" value={span} onChange={(e) => setSpan(Number(e.target.value || 8))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Building Length (m)<input type="number" step="0.5" value={length} onChange={(e) => setLength(Number(e.target.value || 12))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Pitch Angle (°)<input type="number" step="1" value={pitch} onChange={(e) => setPitch(Number(e.target.value || 25))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Eave Overhang (m)<input type="number" step="0.1" value={overhang} onChange={(e) => setOverhang(Number(e.target.value || 0.5))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Ridge Rise</div><div className="text-xl font-bold">{res.riseMeters} m</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Rafter Length</div><div className="text-xl font-bold">{res.rafterLengthMeters} m</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Plan Area (incl. Ovh)</div><div className="text-xl font-bold">{res.planAreaM2} m²</div></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-blue-700 dark:text-blue-300">Sloped Roof Area</div><div className="text-xl font-bold">{res.slopedAreaM2} m²</div></div>
      </div>
    </div>
  );
}

function ColumnGridPlanner() {
  const [xBaysCsv, setXBaysCsv] = useState('5.0, 5.5, 5.0');
  const [yBaysCsv, setYBaysCsv] = useState('4.5, 4.5');

  const xCoords = useMemo(() => {
    const bays = xBaysCsv.split(',').map((s) => Math.max(0.5, Number(s.trim() || 0)));
    const pts = [0];
    for (const b of bays) pts.push(Number((pts[pts.length - 1] + b).toFixed(2)));
    return pts;
  }, [xBaysCsv]);

  const yCoords = useMemo(() => {
    const bays = yBaysCsv.split(',').map((s) => Math.max(0.5, Number(s.trim() || 0)));
    const pts = [0];
    for (const b of bays) pts.push(Number((pts[pts.length - 1] + b).toFixed(2)));
    return pts;
  }, [yBaysCsv]);

  const totalW = xCoords[xCoords.length - 1] || 10;
  const totalH = yCoords[yCoords.length - 1] || 8;
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  const exportCsv = () => {
    const rows: Array<Array<string | number>> = [];
    xCoords.forEach((x, xi) => {
      yCoords.forEach((y, yi) => {
        rows.push([`${letters[xi] || `X${xi + 1}`}-${yi + 1}`, x, y]);
      });
    });
    downloadText(buildCsv(['Grid Ref', 'X (m)', 'Y (m)'], rows), 'column-grid-coordinates.csv', 'text/csv');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <label>X Bay Spacings (m, CSV)<input value={xBaysCsv} onChange={(e) => setXBaysCsv(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label>Y Bay Spacings (m, CSV)<input value={yBaysCsv} onChange={(e) => setYBaysCsv(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <button type="button" onClick={exportCsv} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">Export Column Coordinates CSV ({xCoords.length * yCoords.length} cols)</button>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white p-4">
        <svg viewBox={`-3 -3 ${totalW + 6} ${totalH + 6}`} className="w-full h-72">
          {xCoords.map((x, xi) => (
            <g key={`gx-${xi}`}>
              <line x1={x} y1={-1.5} x2={x} y2={totalH + 0.5} stroke="#94a3b8" strokeWidth="0.06" strokeDasharray="0.4 0.2" />
              <circle cx={x} cy={-1.8} r={0.55} fill="#ffffff" stroke="#0f172a" strokeWidth="0.08" />
              <text x={x} y={-1.6} textAnchor="middle" fontSize="0.55" fill="#0f172a">{letters[xi] || xi + 1}</text>
            </g>
          ))}
          {yCoords.map((y, yi) => (
            <g key={`gy-${yi}`}>
              <line x1={-1.5} y1={y} x2={totalW + 0.5} y2={y} stroke="#94a3b8" strokeWidth="0.06" strokeDasharray="0.4 0.2" />
              <circle cx={-1.8} cy={y} r={0.55} fill="#ffffff" stroke="#0f172a" strokeWidth="0.08" />
              <text x={-1.8} y={y + 0.2} textAnchor="middle" fontSize="0.55" fill="#0f172a">{yi + 1}</text>
            </g>
          ))}
          {xCoords.map((x, xi) =>
            yCoords.map((y, yi) => (
              <rect key={`c-${xi}-${yi}`} x={x - 0.22} y={y - 0.22} width={0.44} height={0.44} fill="#1e293b" />
            ))
          )}
        </svg>
      </div>
    </div>
  );
}
