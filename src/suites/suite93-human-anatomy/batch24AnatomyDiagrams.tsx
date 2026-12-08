import React, {useEffect, useRef, useState} from 'react';
import {ZoomIn, ZoomOut, RotateCcw, Eye, EyeOff} from 'lucide-react';

export interface DiagramPin {
  id: string;
  label: string;
  x: number;
  y: number;
  detail: string;
  group?: string;
}

export const InteractiveSvgDiagram: React.FC<{
  title: string;
  viewBox?: string;
  pins: DiagramPin[];
  selectedId: string;
  onSelectPin: (pin: DiagramPin) => void;
  children: (ctx: {showLabels: boolean; selectedId: string; onSelect: (id: string) => void}) => React.ReactNode;
}> = ({title, viewBox = '0 0 260 320', pins, selectedId, onSelectPin, children}) => {
  const [zoom, setZoom] = useState(1);
  const [showLabels, setShowLabels] = useState(true);

  const selectById = (id: string) => {
    const found = pins.find((p) => p.id === id);
    if (found) onSelectPin(found);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{title}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs inline-flex items-center gap-1"
          >
            {showLabels ? <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /> : <Eye className="w-3.5 h-3.5" aria-hidden="true" />}
            {showLabels ? 'Hide Labels' : 'Show Labels'}
          </button>
          <button
            type="button"
            aria-label="Zoom out diagram"
            onClick={() => setZoom((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))))}
            className="h-8 w-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center justify-center"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in diagram"
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
            className="h-8 w-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center justify-center"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Reset diagram zoom"
            onClick={() => setZoom(1)}
            className="h-8 w-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 inline-flex items-center justify-center"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="overflow-auto rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2 max-h-[420px] flex justify-center">
        <svg
          viewBox={viewBox}
          style={{width: `${Math.round(zoom * 100)}%`, maxWidth: `${Math.round(zoom * 360)}px`}}
          className="h-auto select-none touch-manipulation"
          role="img"
          aria-label={title}
        >
          {children({showLabels, selectedId, onSelect: selectById})}
          {pins.map((pin) => {
            const active = pin.id === selectedId;
            return (
              <g
                key={pin.id}
                onClick={() => onSelectPin(pin)}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={pin.label}
              >
                <circle
                  cx={pin.x}
                  cy={pin.y}
                  r={active ? 7 : 5}
                  fill={active ? '#dc2626' : '#0284c7'}
                  stroke="#ffffff"
                  strokeWidth={1.6}
                />
                {showLabels && (
                  <text
                    x={pin.x + 8}
                    y={pin.y + 3}
                    fontSize={8.5}
                    fontWeight={active ? 700 : 500}
                    fill={active ? '#dc2626' : 'currentColor'}
                    className="text-slate-700 dark:text-slate-200"
                  >
                    {pin.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const HumanBodyOutlineSvg: React.FC<{view?: 'anterior' | 'posterior'}> = ({view = 'anterior'}) => (
  <g fill="none" stroke="currentColor" strokeWidth={1.5} className="text-slate-400 dark:text-slate-500">
    {/* Head & Neck */}
    <ellipse cx={130} cy={30} rx={18} ry={22} fill="rgba(148,163,184,0.12)" />
    <path d="M120 51 L120 62 L140 62 L140 51" />
    {/* Torso */}
    <path
      d="M92 66 Q130 60 168 66 L176 112 L162 172 L98 172 L84 112 Z"
      fill="rgba(148,163,184,0.10)"
    />
    {/* Arms */}
    <path d="M92 66 L66 122 L56 172 L66 175 L79 128 L89 88" />
    <path d="M168 66 L194 122 L204 172 L194 175 L181 128 L171 88" />
    {/* Legs */}
    <path d="M98 172 L94 240 L92 302 L108 302 L114 238 L126 184" />
    <path d="M162 172 L166 240 L168 302 L152 302 L146 238 L134 184" />
    {/* Landmark anatomical accents */}
    {view === 'anterior' ? (
      <>
        <ellipse cx={114} cy={95} rx={14} ry={22} stroke="#0284c7" fill="rgba(2,132,199,0.12)" />
        <ellipse cx={146} cy={95} rx={14} ry={22} stroke="#0284c7" fill="rgba(2,132,199,0.12)" />
        <path d="M128 88 C122 82 118 95 130 106 C142 95 138 82 128 88 Z" stroke="#dc2626" fill="rgba(220,38,38,0.22)" />
        <path d="M98 122 L162 122" strokeDasharray="3 2" stroke="#d97706" />
        <path d="M104 125 L132 125 L112 140 Z" stroke="#92400e" fill="rgba(180,83,9,0.18)" />
        <ellipse cx={138} cy={135} rx={12} ry={9} stroke="#059669" fill="rgba(5,150,105,0.16)" />
        <rect x={108} y={146} width={44} height={22} rx={7} stroke="#ca8a04" fill="rgba(234,179,8,0.12)" />
      </>
    ) : (
      <>
        <line x1={130} y1={52} x2={130} y2={166} stroke="#0284c7" strokeWidth={3} strokeDasharray="4 2" />
        <ellipse cx={112} cy={138} rx={7} ry={11} stroke="#059669" fill="rgba(5,150,105,0.2)" />
        <ellipse cx={148} cy={134} rx={7} ry={11} stroke="#059669" fill="rgba(5,150,105,0.2)" />
      </>
    )}
  </g>
);

export const PlanesAndDirectionsSvg: React.FC = () => (
  <g stroke="currentColor" className="text-slate-500">
    {/* Sagittal Vertical Cut */}
    <line x1={130} y1={8} x2={130} y2={312} stroke="#0284c7" strokeWidth={2} strokeDasharray="5 3" />
    <text x={134} y={18} fontSize={8.5} fill="#0284c7" fontWeight={700}>Sagittal Plane (L / R)</text>
    {/* Transverse Horizontal Cut */}
    <line x1={32} y1={132} x2={228} y2={132} stroke="#059669" strokeWidth={2} strokeDasharray="5 3" />
    <text x={14} y={128} fontSize={8.5} fill="#059669" fontWeight={700}>Transverse (Sup/Inf)</text>
    {/* Coronal Diagonal Perspective Plane */}
    <polygon points="82,42 178,42 192,190 68,190" fill="rgba(217,119,6,0.09)" stroke="#d97706" strokeWidth={1.5} strokeDasharray="4 2" />
    <text x={178} y={54} fontSize={8.5} fill="#d97706" fontWeight={700}>Coronal (Ant/Post)</text>
  </g>
);

export const HeartChamberSvg: React.FC<{activeStep?: number}> = ({activeStep}) => (
  <g>
    {/* Four chambers */}
    <rect x={44} y={70} width={72} height={70} rx={12} fill={activeStep === 0 ? '#93c5fd' : '#dbeafe'} stroke="#1d4ed8" strokeWidth={2} />
    <text x={55} y={108} fontSize={10} fontWeight={700} fill="#1e3a8a">Right Atrium</text>
    <rect x={44} y={152} width={72} height={94} rx={14} fill={activeStep === 1 ? '#60a5fa' : '#bfdbfe'} stroke="#1d4ed8" strokeWidth={2} />
    <text x={50} y={202} fontSize={10} fontWeight={700} fill="#1e3a8a">Right Ventricle</text>
    <rect x={144} y={70} width={72} height={70} rx={12} fill={activeStep === 3 ? '#fca5a5' : '#fee2e2'} stroke="#b91c1c" strokeWidth={2} />
    <text x={156} y={108} fontSize={10} fontWeight={700} fill="#7f1d1d">Left Atrium</text>
    <rect x={144} y={152} width={72} height={94} rx={14} fill={activeStep === 4 ? '#f87171' : '#fecaca'} stroke="#b91c1c" strokeWidth={2.5} />
    <text x={152} y={202} fontSize={10} fontWeight={700} fill="#7f1d1d">Left Ventricle</text>
    {/* Septum & Valves */}
    <line x1={130} y1={68} x2={130} y2={248} stroke="#64748b" strokeWidth={4} />
    <rect x={68} y={139} width={24} height={14} rx={4} fill="#fef3c7" stroke="#b45309" />
    <rect x={168} y={139} width={24} height={14} rx={4} fill="#fef3c7" stroke="#b45309" />
    {/* Great Vessels */}
    <path d="M62 70 L62 34" stroke="#2563eb" strokeWidth={8} />
    <path d="M98 152 L98 42 L132 28" stroke="#3b82f6" strokeWidth={7} fill="none" />
    <path d="M164 152 L164 34 L196 28" stroke="#dc2626" strokeWidth={8} fill="none" />
    <text x={32} y={26} fontSize={8} fill="#1d4ed8">SVC / IVC</text>
    <text x={115} y={22} fontSize={8} fill="#1d4ed8">Pulmonary Artery</text>
    <text x={182} y={22} fontSize={8} fill="#b91c1c">Aorta</text>
  </g>
);

export const BrainLobesSvg: React.FC = () => (
  <g>
    {/* Cerebral Cortex Outline */}
    <path d="M46 136 C36 92 64 46 118 42 C170 38 214 68 218 118 C220 152 198 176 168 180 L118 176 L88 180 C62 178 50 158 46 136 Z" fill="#f1f5f9" stroke="#334155" strokeWidth={2} />
    {/* Lobes */}
    <path d="M46 136 C36 92 64 46 118 42 L116 116 L54 142 Z" fill="rgba(59,130,246,0.20)" stroke="#2563eb" />
    <path d="M118 42 C156 40 184 54 198 78 L168 116 L116 116 Z" fill="rgba(16,185,129,0.20)" stroke="#059669" />
    <path d="M198 78 C216 96 220 132 204 158 L168 152 L168 116 Z" fill="rgba(245,158,11,0.22)" stroke="#d97706" />
    <path d="M88 134 L168 116 L172 164 L96 168 Z" fill="rgba(139,92,246,0.20)" stroke="#7c3aed" />
    {/* Cerebellum */}
    <ellipse cx={174} cy={190} rx={30} ry={22} fill="rgba(244,63,94,0.20)" stroke="#e11d48" strokeWidth={1.6} />
    {/* Brainstem */}
    <path d="M126 172 L144 172 L148 250 L130 250 Z" fill="rgba(100,116,139,0.28)" stroke="#475569" strokeWidth={1.6} />
  </g>
);

export const BreathingSimulatorSvg: React.FC<{phase: 'inhale' | 'exhale'}> = ({phase}) => {
  const expanded = phase === 'inhale';
  return (
    <svg viewBox="0 0 260 220" className="w-full max-w-sm mx-auto h-auto" role="img" aria-label="Respiratory mechanics diagram">
      <rect x={12} y={10} width={236} height={200} rx={12} fill="#f8fafc" stroke="#cbd5e1" />
      {/* Trachea */}
      <rect x={122} y={24} width={16} height={52} rx={4} fill="#e2e8f0" stroke="#475569" strokeWidth={1.5} />
      {/* Bronchi */}
      <path d="M126 76 L92 104" stroke="#475569" strokeWidth={6} />
      <path d="M134 76 L168 104" stroke="#475569" strokeWidth={6} />
      {/* Ribcage */}
      <rect
        x={expanded ? 42 : 58}
        y={56}
        width={expanded ? 176 : 144}
        height={expanded ? 116 : 98}
        rx={28}
        fill="none"
        stroke="#0284c7"
        strokeWidth={2}
        strokeDasharray="6 4"
      />
      {/* Lungs */}
      <ellipse cx={90} cy={112} rx={expanded ? 34 : 24} ry={expanded ? 42 : 34} fill="rgba(56,189,248,0.35)" stroke="#0284c7" strokeWidth={2} />
      <ellipse cx={170} cy={112} rx={expanded ? 34 : 24} ry={expanded ? 42 : 34} fill="rgba(56,189,248,0.35)" stroke="#0284c7" strokeWidth={2} />
      {/* Diaphragm */}
      <path
        d={expanded ? 'M54 176 Q130 184 206 176' : 'M64 162 Q130 128 196 162'}
        fill="none"
        stroke="#dc2626"
        strokeWidth={4}
      />
      <text x={130} y={198} textAnchor="middle" fontSize={10} fontWeight={700} fill="#1e293b">
        {expanded ? 'INHALATION: Diaphragm contracts & flattens -> P_alv < P_atm (Air IN)' : 'EXHALATION: Diaphragm relaxes domes upward -> P_alv > P_atm (Air OUT)'}
      </text>
    </svg>
  );
};

export const ReflexArcSvg: React.FC<{activeNode: number}> = ({activeNode}) => {
  const nodes = [
    {label: '1. Receptor', x: 32, y: 150},
    {label: '2. Sensory Neuron', x: 84, y: 80},
    {label: '3. Integration Centre', x: 145, y: 54},
    {label: '4. Motor Neuron', x: 204, y: 80},
    {label: '5. Effector Muscle', x: 228, y: 150},
  ];
  return (
    <svg viewBox="0 0 260 190" className="w-full max-w-md mx-auto h-auto" role="img" aria-label="5-component spinal reflex arc schematic">
      <rect x={10} y={10} width={240} height={170} rx={12} fill="#f8fafc" stroke="#cbd5e1" />
      <ellipse cx={145} cy={56} rx={36} ry={28} fill="#e2e8f0" stroke="#64748b" />
      <path d="M32 150 L84 80 L145 54" fill="none" stroke="#0284c7" strokeWidth={2.5} />
      <path d="M145 54 L204 80 L228 150" fill="none" stroke="#dc2626" strokeWidth={2.5} />
      {nodes.map((n, idx) => (
        <g key={n.label}>
          <circle cx={n.x} cy={n.y} r={idx === activeNode ? 10 : 7} fill={idx === activeNode ? '#d97706' : idx < 2 ? '#0284c7' : idx === 2 ? '#7c3aed' : '#dc2626'} stroke="#fff" strokeWidth={2} />
          <text x={n.x} y={n.y + (idx === 2 ? -15 : 22)} textAnchor="middle" fontSize={7.5} fontWeight={700} fill="#1e293b">
            {n.label}
          </text>
        </g>
      ))}
    </svg>
  );
};

export interface Mesh3DModel {
  name: string;
  description: string;
  points: Array<{x: number; y: number; z: number; label?: string}>;
  edges: Array<[number, number]>;
}

export function buildProceduralAnatomy3DMesh(modelKind: 'cranium' | 'ribcage' | 'spine' | 'heart'): Mesh3DModel {
  if (modelKind === 'spine') {
    const points: Mesh3DModel['points'] = [];
    const edges: Mesh3DModel['edges'] = [];
    for (let i = 0; i < 12; i++) {
      const y = -1.6 + i * 0.3;
      const zCurve = Math.sin((i / 11) * Math.PI * 1.5) * 0.28;
      const base = points.length;
      const lbl = i < 3 ? `C${i * 2 + 1}` : i < 8 ? `T${(i - 2) * 2}` : `L${i - 7}`;
      points.push({x: -0.22, y, z: zCurve - 0.16, label: lbl});
      points.push({x: 0.22, y, z: zCurve - 0.16});
      points.push({x: 0.22, y, z: zCurve + 0.16});
      points.push({x: -0.22, y, z: zCurve + 0.16});
      edges.push([base, base + 1], [base + 1, base + 2], [base + 2, base + 3], [base + 3, base]);
      if (i > 0) {
        const prev = base - 4;
        edges.push([prev, base], [prev + 1, base + 1], [prev + 2, base + 2], [prev + 3, base + 3]);
      }
    }
    return {
      name: 'Vertebral Column (Procedural Educational Geometry)',
      description: 'Schematic multi-segment vertebral column illustrating cervical, thoracic, and lumbar curvature.',
      points,
      edges,
    };
  }

  if (modelKind === 'ribcage') {
    const points: Mesh3DModel['points'] = [];
    const edges: Mesh3DModel['edges'] = [];
    // Sternum vertical axis
    points.push({x: 0, y: -1.1, z: 0.9, label: 'Manubrium'});
    points.push({x: 0, y: 0.4, z: 0.95, label: 'Body of Sternum'});
    points.push({x: 0, y: 0.75, z: 0.9, label: 'Xiphoid Process'});
    edges.push([0, 1], [1, 2]);
    // 6 Schematic rib rings
    for (let r = 0; r < 6; r++) {
      const y = -1.0 + r * 0.32;
      const rx = 0.8 + Math.sin(((r + 1) / 7) * Math.PI) * 0.55;
      const rz = 0.75 + Math.sin(((r + 1) / 7) * Math.PI) * 0.25;
      const segs = 12;
      const start = points.length;
      for (let s = 0; s < segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        points.push({
          x: Math.cos(ang) * rx,
          y: y + (s > 0 && s < segs / 2 ? 0.08 : 0),
          z: Math.sin(ang) * rz,
          label: s === 0 ? `Rib Pair ${r * 2 + 1}` : undefined,
        });
      }
      for (let s = 0; s < segs; s++) {
        edges.push([start + s, start + ((s + 1) % segs)]);
      }
    }
    return {
      name: 'Thoracic Cage & Sternum (Procedural Educational Geometry)',
      description: 'Schematic 3D ribcage showing anterior sternum and curved costal hoops.',
      points,
      edges,
    };
  }

  if (modelKind === 'heart') {
    const points: Mesh3DModel['points'] = [];
    const edges: Mesh3DModel['edges'] = [];
    const rings = [
      {y: -0.9, r: 0.45, zShift: -0.1, lbl: 'Base & Great Vessels'},
      {y: -0.4, r: 0.85, zShift: 0.0, lbl: 'Atria (RA / LA)'},
      {y: 0.25, r: 0.82, zShift: 0.12, lbl: 'Ventricles (RV / LV)'},
      {y: 0.9, r: 0.36, zShift: 0.25, lbl: 'Apex (5th ICS)'},
    ];
    const segs = 10;
    rings.forEach((ring, rIdx) => {
      const base = points.length;
      for (let s = 0; s < segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        points.push({
          x: Math.cos(a) * ring.r,
          y: ring.y,
          z: Math.sin(a) * ring.r * 0.8 + ring.zShift,
          label: s === 0 ? ring.lbl : undefined,
        });
      }
      for (let s = 0; s < segs; s++) {
        edges.push([base + s, base + ((s + 1) % segs)]);
        if (rIdx > 0) edges.push([base - segs + s, base + s]);
      }
    });
    return {
      name: 'Heart Contour & Apex Orientation (Procedural Educational Geometry)',
      description: 'Schematic 3D cardiac ellipsoid oriented from superior base down toward the left anterior apex.',
      points,
      edges,
    };
  }

  // Cranium + Mandible wireframe
  const points: Mesh3DModel['points'] = [];
  const edges: Mesh3DModel['edges'] = [];
  const latitudes = [-1.0, -0.5, 0.0, 0.45, 0.85];
  const radii = [0.45, 0.88, 1.0, 0.85, 0.55];
  const segs = 12;
  latitudes.forEach((y, li) => {
    const base = points.length;
    const rad = radii[li];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      points.push({
        x: Math.cos(a) * rad * 0.85,
        y,
        z: Math.sin(a) * rad * 1.05,
        label: li === 1 && s === 3 ? 'Frontal Bone' : li === 2 && s === 0 ? 'Temporal / Zygomatic' : li === 2 && s === 9 ? 'Occipital Bone' : undefined,
      });
    }
    for (let s = 0; s < segs; s++) {
      edges.push([base + s, base + ((s + 1) % segs)]);
      if (li > 0) edges.push([base - segs + s, base + s]);
    }
  });
  // Mandible U-loop
  const mBase = points.length;
  points.push({x: -0.62, y: 0.55, z: -0.1}, {x: -0.45, y: 1.18, z: 0.75, label: 'Mandible'}, {x: 0.45, y: 1.18, z: 0.75}, {x: 0.62, y: 0.55, z: -0.1});
  edges.push([mBase, mBase + 1], [mBase + 1, mBase + 2], [mBase + 2, mBase + 3]);

  return {
    name: 'Cranium & Mandible (Procedural Educational Geometry)',
    description: 'Schematic 3D cranial vault and mandible landmarks (rotatable educational wireframe).',
    points,
    edges,
  };
}

export function parseObjWireframe(objText: string): Mesh3DModel | null {
  const points: Mesh3DModel['points'] = [];
  const edges: Mesh3DModel['edges'] = [];
  for (const rawLine of objText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('v ')) {
      const parts = line.split(/\s+/);
      if (parts.length >= 4) {
        points.push({x: Number(parts[1]) || 0, y: -(Number(parts[2]) || 0), z: Number(parts[3]) || 0});
      }
    } else if (line.startsWith('f ')) {
      const parts = line.split(/\s+/).slice(1).map((p) => Number(p.split('/')[0]) - 1).filter((n) => n >= 0);
      for (let i = 0; i < parts.length; i++) {
        const a = parts[i];
        const b = parts[(i + 1) % parts.length];
        if (a < points.length && b < points.length) edges.push([a, b]);
      }
    }
  }
  if (points.length === 0) return null;
  let maxAbs = 0.001;
  for (const p of points) maxAbs = Math.max(maxAbs, Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
  for (const p of points) {
    p.x = (p.x / maxAbs) * 1.3;
    p.y = (p.y / maxAbs) * 1.3;
    p.z = (p.z / maxAbs) * 1.3;
  }
  return {
    name: 'User-Loaded Local OBJ Wireframe',
    description: `Loaded ${points.length} vertices and ${edges.length} edges locally.`,
    points,
    edges,
  };
}

export const Anatomy3DCanvasViewer: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [modelType, setModelType] = useState<'cranium' | 'ribcage' | 'spine' | 'heart'>('cranium');
  const [customMesh, setCustomMesh] = useState<Mesh3DModel | null>(null);
  const [rotY, setRotY] = useState(0.5);
  const [rotX, setRotX] = useState(0.25);
  const [zoom, setZoom] = useState(115);
  const [showLabels, setShowLabels] = useState(true);
  const dragRef = useRef<{dragging: boolean; lx: number; ly: number}>({dragging: false, lx: 0, ly: 0});

  const activeMesh = customMesh || buildProceduralAnatomy3DMesh(modelType);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    const cy = Math.cos(rotY);
    const sy = Math.sin(rotY);
    const cx = Math.cos(rotX);
    const sx = Math.sin(rotX);

    const projected = activeMesh.points.map((p) => {
      const x1 = p.x * cy - p.z * sy;
      const z1 = p.x * sy + p.z * cy;
      const y2 = p.y * cx - z1 * sx;
      const z2 = p.y * sx + z1 * cx;
      const depth = 4 + z2;
      const factor = (zoom * 3.2) / Math.max(0.8, depth);
      return {
        sx: w / 2 + x1 * factor,
        sy: h / 2 + y2 * factor,
        z: z2,
        label: p.label,
      };
    });

    ctx.strokeStyle = modelType === 'heart' ? '#f87171' : '#38bdf8';
    ctx.lineWidth = 1.4;
    for (const [a, b] of activeMesh.edges) {
      const pa = projected[a];
      const pb = projected[b];
      if (!pa || !pb) continue;
      ctx.globalAlpha = Math.max(0.25, Math.min(0.95, 0.65 - (pa.z + pb.z) * 0.12));
      ctx.beginPath();
      ctx.moveTo(pa.sx, pa.sy);
      ctx.lineTo(pb.sx, pb.sy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    if (showLabels) {
      ctx.font = '11px sans-serif';
      for (const p of projected) {
        if (!p.label) continue;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(p.label, p.sx + 7, p.sy + 4);
      }
    }
  }, [activeMesh, modelType, rotX, rotY, zoom, showLabels]);

  const handleObjUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseObjWireframe(text);
    if (parsed) setCustomMesh(parsed);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(['cranium', 'ribcage', 'spine', 'heart'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => {
                setCustomMesh(null);
                setModelType(kind);
              }}
              className={`h-9 px-3 rounded-lg text-xs font-medium capitalize border transition-colors ${
                !customMesh && modelType === kind
                  ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
              }`}
            >
              {kind}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
          >
            {showLabels ? 'Hide Landmarks' : 'Show Landmarks'}
          </button>
          <button
            type="button"
            onClick={() => {
              setRotX(0.25);
              setRotY(0.5);
              setZoom(115);
            }}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
          >
            Reset View
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={680}
        height={380}
        onPointerDown={(e) => {
          dragRef.current = {dragging: true, lx: e.clientX, ly: e.clientY};
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.dragging) return;
          const dx = e.clientX - dragRef.current.lx;
          const dy = e.clientY - dragRef.current.ly;
          dragRef.current.lx = e.clientX;
          dragRef.current.ly = e.clientY;
          setRotY((r) => r + dx * 0.01);
          setRotX((r) => Math.max(-1.4, Math.min(1.4, r + dy * 0.01)));
        }}
        onPointerUp={() => {
          dragRef.current.dragging = false;
        }}
        className="w-full h-auto rounded-xl border border-slate-700 cursor-grab active:cursor-grabbing touch-none"
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center text-xs">
        <label className="space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-300">Yaw ({Math.round((rotY * 180) / Math.PI)}°)</span>
          <input type="range" min={-3.14} max={3.14} step={0.05} value={rotY} onChange={(e) => setRotY(Number(e.target.value))} className="w-full accent-blue-600" />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-300">Zoom ({zoom}%)</span>
          <input type="range" min={60} max={200} step={5} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-blue-600" />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-slate-700 dark:text-slate-300">Optional Local .OBJ Mesh</span>
          <input type="file" accept=".obj,.txt" onChange={(e) => void handleObjUpload(e)} className="block w-full text-[11px]" />
        </label>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        {activeMesh.name}: {activeMesh.description} Note: Built-in 3D models render procedural educational wireframe geometry locally; high-detail clinical CAD/photogrammetry meshes are not bundled offline.
      </p>
    </div>
  );
};
