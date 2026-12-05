import React, {useMemo, useState} from 'react';
import {buildCsv, escHtml} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice, buildHtmlDocumentBlob, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcArchitecturalTakeoff,
  calcParkingLayout,
  checkAccessibleRouteCriteria,
  parseAsciiDxf,
  serializeAsciiDxf,
  transformCadCoordinate,
  type DxfEntity,
} from './batch19CadBimEngines';

const SAMPLE_ASCII_DXF = `  0
SECTION
  2
HEADER
  9
$INSUNITS
 70
6
  0
ENDSEC
  0
SECTION
  2
ENTITIES
  0
LINE
  8
WALLS
 10
0
 20
0
 11
120
 21
0
  0
LINE
  8
WALLS
 10
120
 20
0
 11
120
 21
80
  0
LWPOLYLINE
  8
BOUNDARY
 90
4
 70
1
 10
10
 20
10
 10
110
 20
10
 10
110
 20
70
 10
10
 20
70
  0
CIRCLE
  8
FIXTURES
 10
60
 20
40
 40
14
  0
TEXT
  8
LABELS
 10
35
 20
22
 40
5
  1
GALLERY HALL
  0
INSERT
  8
BLOCKS
  2
SAMPLE_BLOCK_PRESERVED
 10
15
 20
15
  0
ENDSEC
  0
EOF`;

export function renderBatch19CadBimPartB({tool, onOpenTool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b19-1839') return <ParkingLayoutPlanner />;
  if (key === 'b19-1840') return <AccessibleRouteChecker />;
  if (key === 'b19-1841') return <BuildingTakeoffWorkspace />;
  if (key === 'b19-1842') return <DrawingSheetComposer />;
  if (key === 'b19-1843') return <CadLayerManager />;
  if (key === 'b19-1844') return <DxfDrawingViewer />;
  if (key === 'b19-1845') return <DxfGeometryEditor />;
  if (key === 'b19-1846') return <CadCoordinateConverter />;
  if (key === 'b19-1847') return <BimElementRegister />;
  if (key === 'b19-1848') return <BimRoomSpaceManager />;
  if (key === 'b19-1849') return <BimAssetScheduleGenerator />;
  if (key === 'b19-1850') return <ArchitectureBimDashboard onOpenTool={onOpenTool} />;
  return null;
}

function ParkingLayoutPlanner() {
  const [siteW, setSiteW] = useState(34);
  const [siteL, setSiteL] = useState(40);
  const [stallW, setStallW] = useState(2.5);
  const [stallD, setStallD] = useState(5.0);
  const [aisleW, setAisleW] = useState(6.0);

  const res = calcParkingLayout({
    siteWidthM: siteW,
    siteLengthM: siteL,
    stallWidthM: stallW,
    stallDepthM: stallD,
    aisleWidthM: aisleW,
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label>Site Width (m)<input type="number" value={siteW} onChange={(e) => setSiteW(Number(e.target.value || 34))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Site Length (m)<input type="number" value={siteL} onChange={(e) => setSiteL(Number(e.target.value || 40))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Stall Width (m)<input type="number" step="0.1" value={stallW} onChange={(e) => setStallW(Number(e.target.value || 2.5))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Stall Depth (m)<input type="number" step="0.1" value={stallD} onChange={(e) => setStallD(Number(e.target.value || 5))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Drive Aisle (m)<input type="number" step="0.5" value={aisleW} onChange={(e) => setAisleW(Number(e.target.value || 6))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-blue-700 dark:text-blue-300">Estimated Total Stalls</div><div className="text-2xl font-bold">{res.totalStalls}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Rows × Stalls/Row</div><div className="text-xl font-bold">{res.baysCount} × {res.stallsPerRow}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Parking Bay Area</div><div className="text-xl font-bold">{res.stallAreaM2} m²</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Circulation Area</div><div className="text-xl font-bold">{res.circulationAreaM2} m²</div></div>
      </div>
    </div>
  );
}

function AccessibleRouteChecker() {
  const [corridorClear, setCorridorClear] = useState(1200);
  const [minCorridor, setMinCorridor] = useState(1200);
  const [doorClear, setDoorClear] = useState(850);
  const [minDoor, setMinDoor] = useState(815);
  const [rampSlope, setRampSlope] = useState(8.0);
  const [maxRampSlope, setMaxRampSlope] = useState(8.33);
  const [turningDia, setTurningDia] = useState(1500);
  const [minTurningDia, setMinTurningDia] = useState(1500);

  const checks = checkAccessibleRouteCriteria({
    corridorClearWidthMm: corridorClear,
    minCorridorWidthMm: minCorridor,
    doorClearWidthMm: doorClear,
    minDoorWidthMm: minDoor,
    rampSlopePercent: rampSlope,
    maxRampSlopePercent: maxRampSlope,
    turningCircleMm: turningDia,
    minTurningCircleMm: minTurningDia,
  });

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Planning aid ONLY — checks user-entered geometry against user-selected criteria. Does NOT certify regulatory accessibility compliance under ADA, Approved Document M, or local codes."
        tone="amber"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Corridor Width (mm)<input type="number" value={corridorClear} onChange={(e) => setCorridorClear(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Target Corridor ≥ (mm)<input type="number" value={minCorridor} onChange={(e) => setMinCorridor(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Door Clear Width (mm)<input type="number" value={doorClear} onChange={(e) => setDoorClear(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Target Door ≥ (mm)<input type="number" value={minDoor} onChange={(e) => setMinDoor(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Ramp Slope (%)<input type="number" step="0.1" value={rampSlope} onChange={(e) => setRampSlope(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Max Slope ≤ (%)<input type="number" step="0.1" value={maxRampSlope} onChange={(e) => setMaxRampSlope(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Turning Circle (mm)<input type="number" value={turningDia} onChange={(e) => setTurningDia(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Target Turning ≥ (mm)<input type="number" value={minTurningDia} onChange={(e) => setMinTurningDia(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        {checks.map((c) => (
          <div key={c.criterion} className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
            <div><strong>{c.criterion}</strong> — Measured: {c.measured} (Criteria {c.target})</div>
            <span className={`px-2 py-0.5 rounded font-bold ${c.pass ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'}`}>
              {c.pass ? 'Meets Criterion' : 'Below Criterion'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BuildingTakeoffWorkspace() {
  const [wallLen, setWallLen] = useState(28);
  const [wallH, setWallH] = useState(3.0);
  const [openingsArea, setOpeningsArea] = useState(9.6);
  const [floorArea, setFloorArea] = useState(48);
  const [perim, setPerim] = useState(28);
  const [doorWidths, setDoorWidths] = useState(2.7);
  const [wastePct, setWastePct] = useState(10);

  const res = calcArchitecturalTakeoff({
    wallLengthM: wallLen,
    wallHeightM: wallH,
    openingsAreaM2: openingsArea,
    floorAreaM2: floorArea,
    roomPerimeterM: perim,
    doorOpeningWidthsM: doorWidths,
    wastagePercent: wastePct,
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Total Wall Length (m)<input type="number" value={wallLen} onChange={(e) => setWallLen(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Wall Height (m)<input type="number" step="0.1" value={wallH} onChange={(e) => setWallH(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Openings Deduction (m²)<input type="number" step="0.1" value={openingsArea} onChange={(e) => setOpeningsArea(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Floor / Ceiling Area (m²)<input type="number" step="0.5" value={floorArea} onChange={(e) => setFloorArea(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Room Perimeter (m)<input type="number" value={perim} onChange={(e) => setPerim(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Door Widths Total (m)<input type="number" step="0.1" value={doorWidths} onChange={(e) => setDoorWidths(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Wastage Allowance (%)<input type="number" value={wastePct} onChange={(e) => setWastePct(Number(e.target.value || 0))} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Net Wall Finish Area</div><div className="text-xl font-bold">{res.netWallM2} m² (w/ waste: {res.netWallWithWasteM2})</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Floor Finish (w/ waste)</div><div className="text-xl font-bold">{res.floorWithWasteM2} m²</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Net Skirting / Ceiling</div><div className="text-xl font-bold">{res.skirtingLengthM} m / {res.ceilingM2} m²</div></div>
      </div>
    </div>
  );
}

function DrawingSheetComposer() {
  const {showToast} = useApp();
  const [project, setProject] = useState('Northgate Community Annex');
  const [sheetNo, setSheetNo] = useState('A-101');
  const [sheetTitle, setSheetTitle] = useState('GROUND FLOOR PLAN');
  const [scale, setScale] = useState('1:100 @ A3');
  const [revision, setRevision] = useState('Rev P02 — Preliminary Coordination');
  const [notes, setNotes] = useState('1. All dimensions in millimetres unless noted.\n2. Do not scale directly from PDF printouts.');

  const exportHtml = () => {
    const html = `<div style="border:3px solid #0f172a;padding:18px;font-family:sans-serif">
      <div style="height:260px;border:1px dashed #64748b;display:flex;align-items:center;justify-content:center;color:#475569">Drawing Viewport Frame (${escHtml(sheetNo)})</div>
      <div style="display:grid;grid-template-columns:2fr 1fr;gap:12px;margin-top:14px;border-top:2px solid #0f172a;padding-top:10px">
        <div><strong>General Notes:</strong><pre style="font-family:sans-serif;margin:4px 0">${escHtml(notes)}</pre></div>
        <div style="border-left:2px solid #0f172a;padding-left:12px">
          <div><strong>Project:</strong> ${escHtml(project)}</div>
          <div><strong>Sheet:</strong> ${escHtml(sheetNo)} — ${escHtml(sheetTitle)}</div>
          <div><strong>Scale:</strong> ${escHtml(scale)}</div>
          <div><strong>Revision:</strong> ${escHtml(revision)}</div>
        </div>
      </div>
    </div>`;
    downloadBlob(buildHtmlDocumentBlob(`${sheetNo} ${sheetTitle}`, html), `sheet-${sheetNo}.html`);
    showToast('Drawing sheet HTML exported.', 'success');
  };

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      `${sheetNo} — ${sheetTitle}`,
      `Project: ${project} | Scale: ${scale}`,
      [
        {heading: 'Revision', lines: [revision]},
        {heading: 'General Notes', lines: notes.split('\n')},
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `sheet-${sheetNo}.pdf`);
    showToast('Drawing sheet PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label className="font-semibold">Project Title</label><input value={project} onChange={(e) => setProject(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Sheet Number</label><input value={sheetNo} onChange={(e) => setSheetNo(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Sheet Title</label><input value={sheetTitle} onChange={(e) => setSheetTitle(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Scale & Paper Size</label><input value={scale} onChange={(e) => setScale(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Revision Entry</label><input value={revision} onChange={(e) => setRevision(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        <div><label className="font-semibold">Notes & Legend</label><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1 w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={exportHtml} className="px-3 py-2 rounded bg-blue-600 text-white font-semibold">Export Printable Sheet HTML</button>
        <button type="button" onClick={exportPdf} className="px-3 py-2 rounded bg-slate-800 text-white font-semibold">Export Sheet PDF</button>
      </div>
    </div>
  );
}

function CadLayerManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_cad_layer"
      title="CAD Layer Manager"
      filenamePrefix="cad-layers"
      fields={[
        {key: 'layerName', label: 'Layer Name', required: true, placeholder: 'A-WALL-FULL'},
        {key: 'colorHex', label: 'Colour / Hex', defaultValue: '#1e293b'},
        {key: 'lineType', label: 'Line Type', type: 'select', options: ['Continuous', 'Dashed', 'Center', 'Dotted', 'Hidden']},
        {key: 'lineWeightMm', label: 'Line Weight (mm)', type: 'number', defaultValue: 0.35},
        {key: 'visible', label: 'Visible', type: 'checkbox', defaultValue: true},
        {key: 'locked', label: 'Locked', type: 'checkbox', defaultValue: false},
      ]}
      validateBeforeSave={(draft, existing) => {
        const name = String(draft.layerName || '').trim().toUpperCase();
        if (existing.some((x) => String(x.layerName || '').trim().toUpperCase() === name)) {
          return `CAD Layer "${name}" already exists.`;
        }
        return null;
      }}
    />
  );
}

function DxfSvgPreview({entities, extents, hiddenLayers}: {
  entities: DxfEntity[];
  extents: {minX: number; minY: number; maxX: number; maxY: number} | null;
  hiddenLayers: Set<string>;
}) {
  const box = extents || {minX: 0, minY: 0, maxX: 120, maxY: 80};
  const w = Math.max(20, box.maxX - box.minX);
  const h = Math.max(20, box.maxY - box.minY);
  const pad = Math.max(w, h) * 0.1;

  return (
    <svg viewBox={`${box.minX - pad} ${box.minY - pad} ${w + pad * 2} ${h + pad * 2}`} className="w-full h-72 bg-white border border-slate-200 rounded-lg">
      {entities.map((e) => {
        if (hiddenLayers.has(e.layer)) return null;
        if (e.type === 'LINE') return <line key={e.id} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke="#0f172a" strokeWidth={Math.max(0.4, w / 220)} />;
        if (e.type === 'CIRCLE') return <circle key={e.id} cx={e.cx} cy={e.cy} r={e.r} fill="none" stroke="#2563eb" strokeWidth={Math.max(0.4, w / 220)} />;
        if (e.type === 'ARC') return <circle key={e.id} cx={e.cx} cy={e.cy} r={e.r} fill="none" stroke="#0891b2" strokeDasharray="3 2" strokeWidth={Math.max(0.4, w / 220)} />;
        if (e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') {
          const d = e.points.map((p) => `${p.x},${p.y}`).join(' ');
          return e.closed ? (
            <polygon key={e.id} points={d} fill="none" stroke="#16a34a" strokeWidth={Math.max(0.4, w / 220)} />
          ) : (
            <polyline key={e.id} points={d} fill="none" stroke="#16a34a" strokeWidth={Math.max(0.4, w / 220)} />
          );
        }
        if (e.type === 'TEXT' || e.type === 'MTEXT') {
          return <text key={e.id} x={e.x} y={e.y} fontSize={Math.max(3, e.height || 4)} fill="#334155">{e.text}</text>;
        }
        return null;
      })}
    </svg>
  );
}

function DxfDrawingViewer() {
  const [dxfText, setDxfText] = useState(SAMPLE_ASCII_DXF);
  const [hiddenLayers, setHiddenLayers] = useState<string[]>([]);

  const parsed = useMemo(() => parseAsciiDxf(dxfText), [dxfText]);
  const hiddenSet = new Set(hiddenLayers);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Reads ASCII DXF entities (LINE, CIRCLE, ARC, LWPOLYLINE, TEXT/MTEXT). Unsupported DXF sections/entities (such as INSERT blocks) are detected and preserved verbatim instead of discarded silently."
        tone="blue"
      />
      <div className="flex flex-wrap gap-2 items-center">
        <label className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold cursor-pointer">
          Load ASCII .dxf File
          <input
            type="file"
            accept=".dxf,text/plain"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setDxfText(await f.text());
            }}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {parsed.layers.map((l) => (
            <label key={l} className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700">
              <input
                type="checkbox"
                checked={!hiddenSet.has(l)}
                onChange={(e) => setHiddenLayers((p) => (e.target.checked ? p.filter((x) => x !== l) : [...p, l]))}
              />
              {l}
            </label>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <DxfSvgPreview entities={parsed.entities} extents={parsed.extents} hiddenLayers={hiddenSet} />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
          <div className="font-sans font-bold text-sm">DXF Metadata & Extents</div>
          <div>Total Entities: <strong>{parsed.entities.length}</strong></div>
          <div>Preserved Unsupported: <strong>{parsed.unsupportedCount}</strong></div>
          <div>
            Extents: {parsed.extents ? `X[${parsed.extents.minX}..${parsed.extents.maxX}] Y[${parsed.extents.minY}..${parsed.extents.maxY}]` : 'Empty'}
          </div>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="font-sans font-semibold mb-1">Entity Counts:</div>
            {Object.entries(parsed.entityTypeCounts).map(([k, v]) => (
              <div key={k} className="flex justify-between"><span>{k}</span><strong>{v}</strong></div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function DxfGeometryEditor() {
  const {showToast} = useApp();
  const [doc, setDoc] = useState(() => parseAsciiDxf(SAMPLE_ASCII_DXF));
  const [newLayer, setNewLayer] = useState('EDITED');
  const [x1, setX1] = useState('15');
  const [y1, setY1] = useState('15');
  const [x2, setX2] = useState('95');
  const [y2, setY2] = useState('65');

  const addLine = () => {
    const id = `ent-${Date.now()}`;
    const line: DxfEntity = {id, type: 'LINE', layer: newLayer || '0', x1: Number(x1 || 0), y1: Number(y1 || 0), x2: Number(x2 || 0), y2: Number(y2 || 0), rawPairs: []};
    setDoc((d) => ({...d, entities: [...d.entities, line]}));
  };

  const addCircle = () => {
    const id = `ent-${Date.now()}`;
    const c: DxfEntity = {id, type: 'CIRCLE', layer: newLayer || '0', cx: Number(x1 || 50), cy: Number(y1 || 40), r: 10, rawPairs: []};
    setDoc((d) => ({...d, entities: [...d.entities, c]}));
  };

  const exportDxf = () => {
    const output = serializeAsciiDxf(doc);
    downloadText(output, 'edited-drawing.dxf', 'text/plain');
    showToast('Valid ASCII DXF exported with unsupported blocks preserved untouched.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice
        text="Edit supported DXF entities (LINE, CIRCLE, ARC, LWPOLYLINE) or add new primitives. Existing unsupported DXF entities/metadata are preserved verbatim on export."
        tone="blue"
      />
      <div className="flex flex-wrap gap-2 items-center">
        <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer">
          Load .dxf
          <input type="file" accept=".dxf,text/plain" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setDoc(parseAsciiDxf(await f.text())); }} />
        </label>
        <input value={newLayer} onChange={(e) => setNewLayer(e.target.value)} placeholder="Layer" className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input type="number" value={x1} onChange={(e) => setX1(e.target.value)} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="X1" />
        <input type="number" value={y1} onChange={(e) => setY1(e.target.value)} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Y1" />
        <input type="number" value={x2} onChange={(e) => setX2(e.target.value)} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="X2" />
        <input type="number" value={y2} onChange={(e) => setY2(e.target.value)} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" placeholder="Y2" />
        <button type="button" onClick={addLine} className="px-2.5 py-1.5 rounded bg-blue-600 text-white font-semibold">+ LINE</button>
        <button type="button" onClick={addCircle} className="px-2.5 py-1.5 rounded bg-slate-800 text-white font-semibold">+ CIRCLE</button>
        <button type="button" onClick={exportDxf} className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold">Export ASCII .DXF</button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <DxfSvgPreview entities={doc.entities} extents={doc.extents} hiddenLayers={new Set()} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 max-h-72 overflow-y-auto space-y-2">
          {doc.entities.map((ent) => (
            <div key={ent.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              {ent.type === 'LINE' ? (
                <div className="flex flex-wrap gap-1 items-center">
                  <strong className="w-16">LINE</strong>
                  <input type="number" value={ent.x1} onChange={(e) => setDoc((d) => ({...d, entities: d.entities.map((x) => (x.id === ent.id && x.type === 'LINE' ? {...x, x1: Number(e.target.value || 0)} : x))}))} className="w-14 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" value={ent.y1} onChange={(e) => setDoc((d) => ({...d, entities: d.entities.map((x) => (x.id === ent.id && x.type === 'LINE' ? {...x, y1: Number(e.target.value || 0)} : x))}))} className="w-14 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <span>→</span>
                  <input type="number" value={ent.x2} onChange={(e) => setDoc((d) => ({...d, entities: d.entities.map((x) => (x.id === ent.id && x.type === 'LINE' ? {...x, x2: Number(e.target.value || 0)} : x))}))} className="w-14 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" value={ent.y2} onChange={(e) => setDoc((d) => ({...d, entities: d.entities.map((x) => (x.id === ent.id && x.type === 'LINE' ? {...x, y2: Number(e.target.value || 0)} : x))}))} className="w-14 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              ) : ent.type === 'CIRCLE' ? (
                <div className="flex gap-1 items-center">
                  <strong className="w-16">CIRCLE</strong>
                  <span>R:</span>
                  <input type="number" value={ent.r} onChange={(e) => setDoc((d) => ({...d, entities: d.entities.map((x) => (x.id === ent.id && x.type === 'CIRCLE' ? {...x, r: Math.max(0.1, Number(e.target.value || 1))} : x))}))} className="w-14 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <span className="text-slate-500">({ent.cx},{ent.cy})</span>
                </div>
              ) : ent.type === 'UNSUPPORTED' ? (
                <span className="text-amber-700 dark:text-amber-300">{ent.entityName} (preserved untouched)</span>
              ) : (
                <span><strong>{ent.type}</strong> on layer {ent.layer}</span>
              )}
              {ent.type !== 'UNSUPPORTED' && (
                <button type="button" onClick={() => setDoc((d) => ({...d, entities: d.entities.filter((x) => x.id !== ent.id)}))} className="text-red-600">Del</button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CadCoordinateConverter() {
  const [x, setX] = useState('3');
  const [y, setY] = useState('4');
  const [ox, setOx] = useState('100');
  const [oy, setOy] = useState('200');
  const [rot, setRot] = useState('90');
  const [scale, setScale] = useState('1');

  const res = transformCadCoordinate({
    x: Number(x || 0),
    y: Number(y || 0),
    originOffsetX: Number(ox || 0),
    originOffsetY: Number(oy || 0),
    rotationDeg: Number(rot || 0),
    scaleFactor: Number(scale || 1),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2">
        <label>Local X<input type="number" step="0.1" value={x} onChange={(e) => setX(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Local Y<input type="number" step="0.1" value={y} onChange={(e) => setY(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>UCS Origin X<input type="number" value={ox} onChange={(e) => setOx(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>UCS Origin Y<input type="number" value={oy} onChange={(e) => setOy(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>UCS Rotation (°)<input type="number" value={rot} onChange={(e) => setRot(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Scale Factor<input type="number" step="0.1" value={scale} onChange={(e) => setScale(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">Polar Coordinates: <strong>r = {res.polarRadius}</strong>, <strong>θ = {res.polarAngleDeg}°</strong></div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-4">Transformed World Coords: <strong>({res.worldX}, {res.worldY})</strong></div>
      </div>
    </div>
  );
}

function BimElementRegister() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_bim_element"
      title="BIM Building Element Register"
      filenamePrefix="bim-elements"
      notice="Structured tabular BIM element inventory (not an IFC geometry engine or structural solver)."
      noticeTone="blue"
      fields={[
        {key: 'typeMark', label: 'Type Mark / ID', required: true, placeholder: 'WL-EXT-230'},
        {key: 'category', label: 'BIM Category', type: 'select', options: ['Wall', 'Floor Slab', 'Door', 'Window', 'Roof', 'Structural Column', 'Beam', 'MEP Fixture']},
        {key: 'level', label: 'Level', placeholder: 'Level 01'},
        {key: 'material', label: 'Primary Material', placeholder: 'Reinforced Concrete / Brick'},
        {key: 'fireRating', label: 'Fire / Acoustic Note', placeholder: 'REI 90 / 48 dB'},
        {key: 'qtyValue', label: 'Qty / Units', type: 'number', defaultValue: 1},
        {key: 'specUnit', label: 'Measure Unit', placeholder: 'm² / ea / m'},
        {key: 'location', label: 'Location / Zone', placeholder: 'North Wing'},
      ]}
    />
  );
}

function BimRoomSpaceManager() {
  return (
    <GenericCrudRegister
      store="business"
      kind="b19_bim_space"
      title="BIM Room & Space Information Manager"
      filenamePrefix="bim-spaces"
      fields={[
        {key: 'roomId', label: 'Room ID', required: true, placeholder: 'RM-101'},
        {key: 'roomName', label: 'Room Name', required: true, placeholder: 'Conference Room A'},
        {key: 'level', label: 'Level', placeholder: 'Level 01'},
        {key: 'widthM', label: 'Width (m)', type: 'number', defaultValue: 6.0},
        {key: 'lengthM', label: 'Length (m)', type: 'number', defaultValue: 8.5},
        {key: 'occupancy', label: 'Occupancy Type', placeholder: 'Assembly / Office'},
        {key: 'finishes', label: 'Floor / Wall / Ceiling Finishes', placeholder: 'Carpet Tile / Gypsum / Acoustic Grid'},
      ]}
      extraBadges={(it) => {
        const area = Number(it.widthM || 0) * Number(it.lengthM || 0);
        return <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-200 font-mono">{area.toFixed(1)} m²</span>;
      }}
    />
  );
}

function BimAssetScheduleGenerator() {
  const {showToast} = useApp();
  const {items: elements} = useLocalKindStore<{id: string; kind: string; typeMark: string; category: string; level: string; material: string; qtyValue: number; specUnit: string; location: string}>('business', 'b19_bim_element');

  const grouped = useMemo(() => {
    const map = new Map<string, {category: string; count: number; totalQty: number; marks: Set<string>}>();
    for (const el of elements) {
      const cat = el.category || 'Other';
      const prev = map.get(cat) || {category: cat, count: 0, totalQty: 0, marks: new Set()};
      prev.count += 1;
      prev.totalQty += Number(el.qtyValue || 0);
      prev.marks.add(el.typeMark || '—');
      map.set(cat, prev);
    }
    return Array.from(map.values());
  }, [elements]);

  const exportPdf = async () => {
    const bytes = await generateStructuredPdf(
      'BIM Asset & Component Schedule',
      'Aggregated from saved BIM Building Element Register records (1847)',
      [
        {
          heading: 'Component Schedule',
          lines: grouped.map(
            (g) => `${g.category} (${g.count} entries) — Total Qty: ${g.totalQty} | Marks: ${Array.from(g.marks).join(', ')}`
          ),
        },
      ]
    );
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), 'bim-component-schedule.pdf');
    showToast('BIM schedule PDF exported.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex justify-between items-center">
        <span className="font-bold text-sm">Aggregated BIM Schedule ({elements.length} Registered Elements)</span>
        <div className="flex gap-2">
          <button type="button" onClick={() => downloadText(buildCsv(['Category', 'Entries', 'Total Qty', 'Marks'], grouped.map((g) => [g.category, g.count, g.totalQty, Array.from(g.marks).join('; ')])), 'bim-schedule.csv', 'text/csv')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">CSV</button>
          <button type="button" onClick={exportPdf} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">PDF Schedule</button>
        </div>
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        {grouped.length === 0 ? (
          <div className="text-slate-500">Add elements in 1847 BIM Building Element Register to populate component schedules automatically.</div>
        ) : (
          grouped.map((g) => (
            <div key={g.category} className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
              <span><strong>{g.category}</strong> — {g.count} element types ({Array.from(g.marks).join(', ')})</span>
              <span className="font-mono font-bold">Total Qty: {g.totalQty}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

const CAD_SHORTCUTS = [
  {id: 'b19-1826-architectural-floor-plan-designer', label: '1826 Floor Plan Designer'},
  {id: 'b19-1827-room-layout-designer', label: '1827 Room Layout'},
  {id: 'b19-1828-architectural-wall-layout-planner', label: '1828 Wall Layout'},
  {id: 'b19-1829-door-and-window-placement-planner', label: '1829 Doors & Windows'},
  {id: 'b19-1830-room-area-and-perimeter-schedule-generator', label: '1830 Area Schedule'},
  {id: 'b19-1831-architectural-dimension-annotation-tool', label: '1831 Dimension Tool'},
  {id: 'b19-1832-architectural-scale-drawing-converter', label: '1832 Scale Converter'},
  {id: 'b19-1833-site-plan-layout-designer', label: '1833 Site Plan'},
  {id: 'b19-1834-building-elevation-drawing-workspace', label: '1834 Elevation Drawing'},
  {id: 'b19-1835-building-section-drawing-workspace', label: '1835 Section Drawing'},
  {id: 'b19-1836-staircase-geometry-designer', label: '1836 Staircase Geometry'},
  {id: 'b19-1837-roof-geometry-planner', label: '1837 Roof Geometry'},
  {id: 'b19-1838-architectural-column-grid-planner', label: '1838 Column Grid'},
  {id: 'b19-1839-parking-layout-planner', label: '1839 Parking Layout'},
  {id: 'b19-1840-accessible-route-layout-checker', label: '1840 Accessible Route'},
  {id: 'b19-1841-building-material-quantity-takeoff-workspace', label: '1841 Material Takeoff'},
  {id: 'b19-1842-architectural-drawing-sheet-composer', label: '1842 Sheet Composer'},
  {id: 'b19-1843-cad-layer-manager', label: '1843 CAD Layers'},
  {id: 'b19-1844-dxf-drawing-viewer-and-inspector', label: '1844 DXF Viewer'},
  {id: 'b19-1845-dxf-geometry-editor', label: '1845 DXF Editor'},
  {id: 'b19-1846-cad-coordinate-and-geometry-converter', label: '1846 Coord Converter'},
  {id: 'b19-1847-bim-building-element-register', label: '1847 BIM Elements'},
  {id: 'b19-1848-bim-room-and-space-information-manager', label: '1848 BIM Spaces'},
  {id: 'b19-1849-bim-asset-and-component-schedule-generator', label: '1849 BIM Schedules'},
];

function ArchitectureBimDashboard({onOpenTool}: {onOpenTool?: (id: string) => void}) {
  const {items: elements} = useLocalKindStore<{id: string; kind: string}>('business', 'b19_bim_element');
  const {items: spaces} = useLocalKindStore<{id: string; kind: string; widthM: number; lengthM: number}>('business', 'b19_bim_space');
  const {items: openings} = useLocalKindStore<{id: string; kind: string}>('business', 'b19_arch_openings');
  const {items: layers} = useLocalKindStore<{id: string; kind: string}>('business', 'b19_cad_layer');

  const totalSpaceArea = spaces.reduce((s, r) => s + Number(r.widthM || 0) * Number(r.lengthM || 0), 0);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">BIM Elements</div><div className="text-2xl font-bold font-mono">{elements.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">BIM Spaces / Area</div><div className="text-xl font-bold font-mono">{spaces.length} ({totalSpaceArea.toFixed(0)} m²)</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Door/Window Openings</div><div className="text-2xl font-bold font-mono">{openings.length}</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">CAD Layers</div><div className="text-2xl font-bold font-mono">{layers.length}</div></div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="font-bold text-sm">Suite 73 Quick-Launch Tools (1826–1849)</div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {CAD_SHORTCUTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onOpenTool?.(s.id)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left font-medium hover:border-blue-500 transition-colors"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
