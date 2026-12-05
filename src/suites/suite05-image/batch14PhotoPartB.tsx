import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Archive, Calendar, CheckCircle2, DollarSign, FolderTree, Plus, Search, Shield, Trash2} from 'lucide-react';
import {useApp} from '../../storage/settingsContext';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {buildCsv, buildIcsEvent, escHtml, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {parseExifMetadata, parseImageBinaryInfo} from './imageEngines';
import {loadImageFromFile} from './partA';
import type {PhotoSessionRec, PhotoShotListRec} from './batch14PhotoPartA';
import {
  calcMiredShift,
  calculateAspectCropDimensions,
  calculateLightingRatio,
  calculatePhotographyPackageQuote,
  detectPhotoBookingConflicts,
  estimateArchiveStorage,
  expandPhotoFileNamingTemplate,
  kelvinToApproximateSrgb,
} from './batch14PhotoEngines';

export interface PhotoCatalogRec {
  id: string;
  kind: 'b14_photo_catalog';
  filename: string;
  sizeBytes: number;
  format: string;
  widthPx: number;
  heightPx: number;
  cameraMake: string;
  cameraModel: string;
  captureDate: string;
  exposureTime: string;
  fNumber: string;
  iso: string;
  focalLength: string;
  hasGps: boolean;
  tags: string;
  addedAt: string;
}

export interface PhotoClientRec {
  id: string;
  kind: 'b14_photo_client';
  name: string;
  contact: string;
  projectRef: string;
  sessionHistoryNote: string;
  notes: string;
}

export interface PhotoBookingRec {
  id: string;
  kind: 'b14_photo_booking';
  title: string;
  clientName: string;
  sessionType: string;
  dateYmd: string;
  startHm: string;
  endHm: string;
  location: string;
}

export interface PhotoDeliveryRec {
  id: string;
  kind: 'b14_photo_delivery';
  projectName: string;
  clientName: string;
  stage: 'Ingested' | 'Culling' | 'Editing' | 'Client Review' | 'Approved' | 'Delivered';
  galleryNote: string;
  dueDate: string;
}

// ============================================================================
// #1390 Image Aspect Ratio Crop Planner
// ============================================================================
const AspectCropPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [origW, setOrigW] = useState('6000');
  const [origH, setOrigH] = useState('4000');
  const [preset, setPreset] = useState('4:5');
  const [customRw, setCustomRw] = useState('4');
  const [customRh, setCustomRh] = useState('5');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape' | 'square' | 'as_entered'>('portrait');

  const [rw, rh] = preset === 'custom' ? [Number(customRw), Number(customRh)] : preset.split(':').map(Number);
  const res = calculateAspectCropDimensions({origW: Number(origW), origH: Number(origH), ratioW: rw, ratioH: rh, orientation});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 justify-end">
          {onOpenTool && <button type="button" onClick={() => onOpenTool('img-crop-tool')} className="px-3 py-1.5 rounded-lg border border-blue-400 text-blue-600 font-medium">Open Interactive Image Cropper (#134)</button>}
          {onOpenTool && <button type="button" onClick={() => onOpenTool('img-print-dpi')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Image Print Size (#160)</button>}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <label>Original W (px)<input type="number" value={origW} onChange={(e) => setOrigW(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Original H (px)<input type="number" value={origH} onChange={(e) => setOrigH(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Ratio Preset<select value={preset} onChange={(e) => setPreset(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['3:2', '4:3', '16:9', '1:1', '4:5', '9:16', '5:7', 'custom'].map((r) => <option key={r}>{r}</option>)}</select></label>
          <label>Orientation<select value={orientation} onChange={(e) => setOrientation(e.target.value as typeof orientation)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="portrait">Portrait</option><option value="landscape">Landscape</option><option value="square">Square (1:1)</option><option value="as_entered">As Entered</option></select></label>
          {preset === 'custom' && (
            <div className="flex gap-1 items-end">
              <input type="number" value={customRw} onChange={(e) => setCustomRw(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <span className="pb-2">:</span>
              <input type="number" value={customRh} onChange={(e) => setCustomRh(e.target.value)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          )}
        </div>
        {res.ok && (
          <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 font-mono flex flex-wrap gap-6">
            <div>Cropped Output: <strong className="text-base">{res.outW} × {res.outH} px</strong> ({res.targetRatioLabel})</div>
            <div>Remaining MP: <strong>{res.croppedMp} MP</strong> (of {res.origMp} MP)</div>
            <div>Pixel Area Removed: <strong>{res.croppedAreaLossPct}%</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1391 Photography Colour Temperature Converter
// ============================================================================
const ColorTempConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [kelvin, setKelvin] = useState(5600);
  const [targetK, setTargetK] = useState(3200);
  const swatch = kelvinToApproximateSrgb(kelvin);
  const shift = calcMiredShift(kelvin, targetK);

  const presets = [
    {label: 'Candle (1900K)', k: 1900},
    {label: 'Tungsten (3200K)', k: 3200},
    {label: 'Golden Hour (4200K)', k: 4200},
    {label: 'Daylight / Flash (5600K)', k: 5600},
    {label: 'Overcast (6500K)', k: 6500},
    {label: 'Open Shade (8000K)', k: 8000},
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Produces an uncalibrated approximate sRGB visual swatch (Tanner Helland curve) and mired shift calculation for gel/WB planning — not a colour-managed spectrophotometer.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => <button key={p.k} type="button" onClick={() => setKelvin(p.k)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-mono hover:border-blue-400">{p.label}</button>)}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label>Source Colour Temp: <strong className="font-mono">{kelvin} K</strong> ({swatch.mired} mired)</label>
              <input type="range" min={1500} max={15000} step={50} value={kelvin} onChange={(e) => setKelvin(Number(e.target.value))} className="w-full mt-2" />
            </div>
            <div>
              <label>Target WB / Gel Temp: <strong className="font-mono">{targetK} K</strong></label>
              <input type="range" min={1500} max={15000} step={50} value={targetK} onChange={(e) => setTargetK(Number(e.target.value))} className="w-full mt-2" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <div className="w-24 h-16 rounded-xl border border-slate-300 dark:border-slate-700 shadow-inner" style={{backgroundColor: swatch.hex}} />
            <div className="font-mono space-y-1">
              <div>Approximate sRGB Swatch (Visual Guide): <strong>{swatch.hex}</strong> (rgb({swatch.r}, {swatch.g}, {swatch.b}))</div>
              <div>Mired Shift ({kelvin}K → {targetK}K): <strong>{shift > 0 ? `+${shift}` : shift} mireds</strong> ({shift > 0 ? 'Warming / CTO direction' : shift < 0 ? 'Cooling / CTB direction' : 'Neutral'})</div>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1392 Studio Lighting Ratio Calculator
// ============================================================================
const LightingRatioTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [unitMode, setUnitMode] = useState<'lux' | 'ws' | 'ev'>('ws');
  const [keyVal, setKeyVal] = useState('200');
  const [fillVal, setFillVal] = useState('50');

  const res = calculateLightingRatio({keyVal: Number(keyVal), fillVal: Number(fillVal), unitMode});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Computes ratios strictly from manual light-meter or strobe-power entries you enter (never claims live sensor or strobe metering).">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label>Measurement Unit<select value={unitMode} onChange={(e) => setUnitMode(e.target.value as typeof unitMode)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="ws">Strobe Watt-Seconds (Ws)</option><option value="lux">Light Meter Lux (lx)</option><option value="ev">Metered EV Stops (EV)</option></select></label>
          <label>Key Light Reading<input type="number" step="0.1" value={keyVal} onChange={(e) => setKeyVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Fill Light Reading<input type="number" step="0.1" value={fillVal} onChange={(e) => setFillVal(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30"><div className="text-slate-500">Direct Key : Fill Output Ratio</div><div className="text-xl font-bold">{res.keyToFillRatio} : 1</div></div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Incident Ratio (Key+Fill) : Fill</div><div className="text-xl font-bold">{res.incidentTotalToFillRatio} : 1</div></div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Key-to-Fill Stop Difference</div><div className="text-xl font-bold">{res.stopDelta > 0 ? `+${res.stopDelta}` : res.stopDelta} stops</div></div>
          </div>
        ) : <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1393 Photo Metadata Catalogue (Honest Real EXIF Extraction Only)
// ============================================================================
const PhotoMetadataCatalogueTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const {showToast} = useApp();
  const [records, setRecords] = useState<PhotoCatalogRec[]>([]);
  const [query, setQuery] = useState('');
  const [tags, setTags] = useState('');

  useEffect(() => {
    dbGetAll<PhotoCatalogRec>('business').then((all) => setRecords(all.filter((x) => x.kind === 'b14_photo_catalog').reverse()));
  }, []);

  const handleFiles = async (files: File[]) => {
    const added: PhotoCatalogRec[] = [];
    for (const file of files) {
      const buf = new Uint8Array(await file.arrayBuffer());
      const bin = parseImageBinaryInfo(buf);
      const exif = parseExifMetadata(buf);
      let w = bin.width ?? 0;
      let h = bin.height ?? 0;
      if (w === 0 || h === 0) {
        try {
          const {img, url} = await loadImageFromFile(file);
          w = img.naturalWidth;
          h = img.naturalHeight;
          URL.revokeObjectURL(url);
        } catch {
          // leave 0 if unrenderable
        }
      }
      const rec: PhotoCatalogRec = {
        id: makeB14Id('pcat'),
        kind: 'b14_photo_catalog',
        filename: file.name,
        sizeBytes: file.size,
        format: bin.format.toUpperCase(),
        widthPx: w,
        heightPx: h,
        cameraMake: exif.make || 'Unavailable',
        cameraModel: exif.model || 'Unavailable',
        captureDate: exif.dateTimeOriginal || exif.dateTime || 'Unavailable',
        exposureTime: exif.exposureTime || 'Unavailable',
        fNumber: exif.fNumber || 'Unavailable',
        iso: exif.iso !== undefined ? String(exif.iso) : 'Unavailable',
        focalLength: exif.focalLength || 'Unavailable',
        hasGps: exif.gpsWarning,
        tags: tags.trim(),
        addedAt: todayYmd(),
      };
      await dbPut('business', rec);
      added.push(rec);
    }
    if (added.length) {
      setRecords((p) => [...added, ...p]);
      showToast(`Catalogued ${added.length} file(s) from embedded headers.`, 'success');
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => !q || [r.filename, r.cameraMake, r.cameraModel, r.tags, r.captureDate].some((v) => v.toLowerCase().includes(q)));
  }, [records, query]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Extracts only genuine embedded binary/EXIF IFD0+EXIF headers from imported files. Missing EXIF fields (such as PNG/WebP or stripped JPEGs) display 'Unavailable' and are never fabricated.">
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Optional shoot tag for new imports (e.g. Studio-Portrait)" className="flex-1 min-w-48 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          {onOpenTool && <button type="button" onClick={() => onOpenTool('img-metadata-viewer')} className="px-3 py-1.5 rounded-lg border border-blue-400 text-blue-600 font-medium">Deep EXIF Inspector (#150)</button>}
        </div>
        <FileDropZone accept="image/*" multiple label="Drop photographs (JPEG/PNG/WebP/GIF) to extract real metadata into local IndexedDB catalogue" onFiles={handleFiles} />
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1"><Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search filename, camera model, date, or tag..." className="w-full h-9 pl-8 pr-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" /></div>
          <button type="button" onClick={() => downloadText(buildCsv(['File', 'Format', 'Width', 'Height', 'Make', 'Model', 'Date', 'Shutter', 'Aperture', 'ISO', 'Focal', 'GPS', 'Tags'], filtered.map((r) => [r.filename, r.format, r.widthPx, r.heightPx, r.cameraMake, r.cameraModel, r.captureDate, r.exposureTime, r.fNumber, r.iso, r.focalLength, r.hasGps ? 'Present' : 'None', r.tags])), 'photo-metadata-catalogue.csv', 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.length === 0 ? <div className="p-6 text-center text-slate-500">No catalogued photos yet.</div> : filtered.map((r) => (
            <div key={r.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div>
                <div className="font-semibold font-mono">{r.filename} <span className="text-slate-500">· {r.format} · {r.widthPx}×{r.heightPx}px · {formatBytes(r.sizeBytes)}</span></div>
                <div className="text-slate-500 font-mono">Camera: {r.cameraMake} {r.cameraModel !== 'Unavailable' ? r.cameraModel : ''} · Shutter: {r.exposureTime} · {r.fNumber} · ISO {r.iso} · {r.focalLength} · Date: {r.captureDate}{r.hasGps ? ' · [GPS Present]' : ''}</div>
              </div>
              <button type="button" onClick={async () => { await dbDelete('business', r.id); setRecords((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1394 Photography File Naming Planner
// ============================================================================
const PhotoFileNamingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [template, setTemplate] = useState('{date}_{client}_{shoot}_{seq}');
  const [dateStr, setDateStr] = useState(todayYmd());
  const [client, setClient] = useState('AcmeStudio');
  const [shoot, setShoot] = useState('Headshots');
  const [customTag, setCustomTag] = useState('Select');
  const [startSeq, setStartSeq] = useState('1');
  const [padDigits, setPadDigits] = useState('4');
  const [count, setCount] = useState('12');
  const [ext, setExt] = useState('cr3');

  const res = expandPhotoFileNamingTemplate({
    template, dateStr, client, shoot, customTag, startSeq: Number(startSeq) || 1, padDigits: Number(padDigits) || 4, count: Number(count) || 1, ext,
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="font-mono text-slate-500">Supported tokens: <code>{'{date}'}</code> <code>{'{client}'}</code> <code>{'{shoot}'}</code> <code>{'{tag}'}</code> <code>{'{seq}'}</code></div>
          {onOpenTool && <button type="button" onClick={() => onOpenTool('b9-826-file-batch-renamer')} className="px-3 py-1.5 rounded-lg border border-blue-400 text-blue-600 font-medium">Open File Batch Renamer (#826)</button>}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <label className="col-span-2">Template Pattern<input value={template} onChange={(e) => setTemplate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Date Token<input value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Client Token<input value={client} onChange={(e) => setClient(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Shoot Token<input value={shoot} onChange={(e) => setShoot(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Tag / Ext<div className="flex gap-1 mt-1"><input value={customTag} onChange={(e) => setCustomTag(e.target.value)} className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /><input value={ext} onChange={(e) => setExt(e.target.value)} className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <label>Start # / Pad Digits<div className="flex gap-1 mt-1"><input type="number" value={startSeq} onChange={(e) => setStartSeq(e.target.value)} className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" min={1} max={8} value={padDigits} onChange={(e) => setPadDigits(e.target.value)} className="w-1/2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
          <label>Preview Count<input type="number" min={1} max={200} value={count} onChange={(e) => setCount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.duplicates.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-800 flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" /> Collision warning: template lacks unique <code>{'{seq}'}</code>! Duplicate filename: {res.duplicates[0]}
          </div>
        )}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center"><span className="font-semibold">Sequence Preview ({res.filenames.length} files)</span><button type="button" onClick={() => downloadText(res.filenames.join('\n'), 'photo-filename-plan.txt', 'text/plain')} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Export List</button></div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 font-mono text-[11px]">{res.filenames.map((f, idx) => <div key={idx} className="p-1.5 rounded bg-slate-50 dark:bg-slate-950 truncate">{f}</div>)}</div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1395 Photography Client Register (Local Private Records)
// ============================================================================
const PhotoClientRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [clients, setClients] = useState<PhotoClientRec[]>([]);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [projectRef, setProjectRef] = useState('');
  const [sessionHistoryNote, setSessionHistoryNote] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    dbGetAll<PhotoClientRec>('business').then((all) => setClients(all.filter((x) => x.kind === 'b14_photo_client').reverse()));
  }, []);

  const addClient = async () => {
    if (!name.trim()) { showToast('Enter client name.', 'error'); return; }
    const rec: PhotoClientRec = {
      id: makeB14Id('pcl'), kind: 'b14_photo_client', name: name.trim(), contact: contact.trim(),
      projectRef: projectRef.trim(), sessionHistoryNote: sessionHistoryNote.trim(), notes: '',
    };
    await dbPut('business', rec);
    setClients((p) => [rec, ...p]);
    setName(''); setContact(''); setProjectRef(''); setSessionHistoryNote('');
    showToast('Client profile stored locally.', 'success');
  };

  const filtered = clients.filter((c) => !query.trim() || [c.name, c.contact, c.projectRef, c.sessionHistoryNote].some((v) => v.toLowerCase().includes(query.toLowerCase())));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 flex items-center gap-2"><Shield className="w-4 h-4 text-blue-600 shrink-0" /> Private Local Studio CRM: Client contacts remain inside IndexedDB on your browser and are never indexed globally.</div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Client Name *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Email / Phone" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={projectRef} onChange={(e) => setProjectRef(e.target.value)} placeholder="Project Ref" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={sessionHistoryNote} onChange={(e) => setSessionHistoryNote(e.target.value)} placeholder="Session History" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={addClient} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">+ Add Client</button>
        </div>
        <div className="flex gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter private client list..." className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <button type="button" onClick={() => downloadText(buildCsv(['Name', 'Contact', 'ProjectRef', 'History'], filtered.map((c) => [c.name, c.contact, c.projectRef, c.sessionHistoryNote])), 'photo-clients.csv', 'text/csv')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export CSV</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.length === 0 ? <div className="p-6 text-center text-slate-500">No studio clients saved.</div> : filtered.map((c) => (
            <div key={c.id} className="p-3.5 flex justify-between items-center gap-2">
              <div><div className="font-semibold">{c.name} <span className="font-mono text-slate-500">· {c.projectRef || 'No Ref'}</span></div><div className="text-slate-500">{c.contact} · {c.sessionHistoryNote || 'No history notes'}</div></div>
              <button type="button" onClick={async () => { await dbDelete('business', c.id); setClients((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1396 Photography Booking Calendar (+ Conflict Detector + .ics Export)
// ============================================================================
const PhotoBookingCalendarTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [bookings, setBookings] = useState<PhotoBookingRec[]>([]);
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [sessionType, setSessionType] = useState('Portrait');
  const [dateYmd, setDateYmd] = useState(todayYmd());
  const [startHm, setStartHm] = useState('10:00');
  const [endHm, setEndHm] = useState('12:00');
  const [location, setLocation] = useState('Main Studio');

  useEffect(() => {
    dbGetAll<PhotoBookingRec>('business').then((all) => setBookings(all.filter((x) => x.kind === 'b14_photo_booking')));
  }, []);

  const conflicts = useMemo(() => detectPhotoBookingConflicts(bookings), [bookings]);

  const addBooking = async () => {
    if (!title.trim()) { showToast('Enter booking title.', 'error'); return; }
    const rec: PhotoBookingRec = {
      id: makeB14Id('pbk'), kind: 'b14_photo_booking', title: title.trim(), clientName: clientName.trim() || 'Client',
      sessionType, dateYmd, startHm, endHm, location: location.trim() || 'Studio',
    };
    await dbPut('business', rec);
    setBookings((p) => [...p, rec]);
    setTitle('');
    showToast('Shoot booking scheduled.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Booking Title *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Client Name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={sessionType} onChange={(e) => setSessionType(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">{['Portrait', 'Commercial', 'Wedding', 'Product', 'Event', 'Architecture'].map((t) => <option key={t}>{t}</option>)}</select>
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="time" value={startHm} onChange={(e) => setStartHm(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="time" value={endHm} onChange={(e) => setEndHm(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={addBooking} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">+ Add Booking</button>
        </div>
        {conflicts.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 space-y-1">
            {conflicts.map((c, idx) => <div key={idx} className="flex items-center gap-1.5 font-medium"><AlertTriangle className="w-4 h-4 shrink-0" /> {c.message}</div>)}
          </div>
        )}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {bookings.length === 0 ? <div className="p-6 text-center text-slate-500">No bookings scheduled.</div> : [...bookings].sort((a, b) => a.dateYmd.localeCompare(b.dateYmd) || a.startHm.localeCompare(b.startHm)).map((b) => (
            <div key={b.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div><div className="font-semibold"><Calendar className="w-3.5 h-3.5 inline mr-1 text-blue-600" />{b.title} ({b.sessionType})</div><div className="font-mono text-slate-500">{b.dateYmd} · {b.startHm}–{b.endHm} · {b.clientName} @ {b.location}</div></div>
              <div className="flex gap-2">
                <button type="button" onClick={() => {
                  const [sh, sm] = b.startHm.split(':').map(Number);
                  const [eh, em] = b.endHm.split(':').map(Number);
                  const dur = (!Number.isNaN(sh) && !Number.isNaN(eh)) ? Math.max(30, (eh * 60 + em) - (sh * 60 + sm)) : 120;
                  downloadText(buildIcsEvent({title: `${b.title} (${b.clientName})`, dateYmd: b.dateYmd, startTimeHm: b.startHm, durationMinutes: dur, location: b.location, description: b.sessionType}), `${b.dateYmd}-booking.ics`, 'text/calendar');
                }} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">.ics</button>
                <button type="button" onClick={async () => { await dbDelete('business', b.id); setBookings((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1397 Photography Project Delivery Tracker
// ============================================================================
const PhotoDeliveryTrackerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [items, setItems] = useState<PhotoDeliveryRec[]>([]);
  const [projectName, setProjectName] = useState('');
  const [clientName, setClientName] = useState('');
  const [galleryNote, setGalleryNote] = useState('');
  const [dueDate, setDueDate] = useState(todayYmd());

  useEffect(() => {
    dbGetAll<PhotoDeliveryRec>('business').then((all) => setItems(all.filter((x) => x.kind === 'b14_photo_delivery').reverse()));
  }, []);

  const addItem = async () => {
    if (!projectName.trim()) { showToast('Enter project name.', 'error'); return; }
    const rec: PhotoDeliveryRec = {
      id: makeB14Id('pdel'), kind: 'b14_photo_delivery', projectName: projectName.trim(),
      clientName: clientName.trim() || 'Client', stage: 'Editing', galleryNote: galleryNote.trim(), dueDate,
    };
    await dbPut('business', rec);
    setItems((p) => [rec, ...p]);
    setProjectName(''); setGalleryNote('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Tracks local post-production status and reference links. Marks recorded workflow stages only — does not upload or host external online client galleries.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
          <input value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="Project / Shoot *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Client Name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={galleryNote} onChange={(e) => setGalleryNote(e.target.value)} placeholder="Local Folder / Gallery Ref Note" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={addItem} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold"><Plus className="w-3.5 h-3.5 inline mr-1" />Track Project</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          {items.length === 0 ? <div className="p-6 text-center text-slate-500">No projects tracked yet.</div> : items.map((d) => (
            <div key={d.id} className="p-3.5 flex flex-wrap justify-between items-center gap-2">
              <div><div className="font-semibold">{d.projectName} · <span className="text-slate-500">{d.clientName}</span></div><div className="font-mono text-slate-500">Due {d.dueDate} · Ref: {d.galleryNote || '—'}</div></div>
              <div className="flex items-center gap-2">
                <select value={d.stage} onChange={async (e) => { const up = {...d, stage: e.target.value as PhotoDeliveryRec['stage']}; await dbPut('business', up); setItems((p) => p.map((x) => (x.id === d.id ? up : x))); }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {['Ingested', 'Culling', 'Editing', 'Client Review', 'Approved', 'Delivered'].map((st) => <option key={st}>{st}</option>)}
                </select>
                <button type="button" onClick={async () => { await dbDelete('business', d.id); setItems((p) => p.filter((x) => x.id !== d.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1398 Photography Package Price Calculator
// ============================================================================
const PhotoPackagePriceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pkgTitle, setPkgTitle] = useState('Half-Day Commercial Portrait Package');
  const [shootHours, setShootHours] = useState('4');
  const [shootRate, setShootRate] = useState('220');
  const [editHours, setEditHours] = useState('5');
  const [editRate, setEditRate] = useState('95');
  const [travelDist, setTravelDist] = useState('35');
  const [travelRate, setTravelRate] = useState('0.70');
  const [extras, setExtras] = useState('250');
  const [discountPct, setDiscountPct] = useState('0');
  const [taxPct, setTaxPct] = useState('10');

  const q = calculatePhotographyPackageQuote({
    shootHours: Number(shootHours) || 0, shootRate: Number(shootRate) || 0,
    editHours: Number(editHours) || 0, editRate: Number(editRate) || 0,
    travelDistance: Number(travelDist) || 0, travelRate: Number(travelRate) || 0,
    licensingAndPrints: Number(extras) || 0, discountPct: Number(discountPct) || 0, taxPct: Number(taxPct) || 0,
  });

  const exportQuoteHtml = () => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(pkgTitle)}</title><style>body{font-family:sans-serif;padding:28px;max-width:680px;margin:auto}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{border:1px solid #cbd5e1;padding:8px;text-align:left}.num{text-align:right;font-family:monospace}</style></head><body><h2>Photography Service Quote: ${escHtml(pkgTitle)}</h2><table><tr><th>Component</th><th class="num">Amount</th></tr><tr><td>On-Site Shooting (${shootHours}h @ $${shootRate}/h)</td><td class="num">$${q.shootFee.toFixed(2)}</td></tr><tr><td>Culling &amp; Retouching (${editHours}h @ $${editRate}/h)</td><td class="num">$${q.editFee.toFixed(2)}</td></tr><tr><td>Travel (${travelDist} @ $${travelRate})</td><td class="num">$${q.travelFee.toFixed(2)}</td></tr><tr><td>Usage Licensing / Prints</td><td class="num">$${q.extrasFee.toFixed(2)}</td></tr><tr><td>Discount (${discountPct}%)</td><td class="num">-$${q.discountAmt.toFixed(2)}</td></tr><tr><td>Tax (${taxPct}%)</td><td class="num">$${q.taxAmt.toFixed(2)}</td></tr><tr><th>Total Estimated Quote</th><th class="num">$${q.totalQuote.toFixed(2)}</th></tr></table></body></html>`;
    downloadText(html, 'photography-package-quote.html', 'text/html');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <label className="col-span-2 sm:col-span-5">Package / Quote Name<input value={pkgTitle} onChange={(e) => setPkgTitle(e.target.value)} className="w-full h-9 px-2.5 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Shoot Hours<input type="number" step="0.5" value={shootHours} onChange={(e) => setShootHours(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Shoot Rate ($/h)<input type="number" value={shootRate} onChange={(e) => setShootRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Edit Hours<input type="number" step="0.5" value={editHours} onChange={(e) => setEditHours(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Edit Rate ($/h)<input type="number" value={editRate} onChange={(e) => setEditRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Licensing / Prints ($)<input type="number" value={extras} onChange={(e) => setExtras(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Travel Distance<input type="number" value={travelDist} onChange={(e) => setTravelDist(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Travel Rate ($/unit)<input type="number" step="0.05" value={travelRate} onChange={(e) => setTravelRate(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Discount (%)<input type="number" value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Tax (%)<input type="number" value={taxPct} onChange={(e) => setTaxPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="flex items-end"><button type="button" onClick={exportQuoteHtml} className="w-full h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Export Quote HTML</button></div>
        </div>
        <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 font-mono flex flex-wrap justify-between gap-4 items-center">
          <div>Shoot ${q.shootFee.toFixed(2)} + Edit ${q.editFee.toFixed(2)} + Travel ${q.travelFee.toFixed(2)} + Extras ${q.extrasFee.toFixed(2)} − Disc ${q.discountAmt.toFixed(2)} + Tax ${q.taxAmt.toFixed(2)}</div>
          <div className="text-lg font-bold"><DollarSign className="w-4 h-4 inline" /> Total: ${q.totalQuote.toFixed(2)}</div>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1399 Photo Archive Storage Planner
// ============================================================================
const PhotoArchiveStorageTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [shootsPerYr, setShootsPerYr] = useState('45');
  const [photosPerShoot, setPhotosPerShoot] = useState('650');
  const [rawPct, setRawPct] = useState('100');
  const [rawMb, setRawMb] = useState('48');
  const [jpegMb, setJpegMb] = useState('12');
  const [years, setYears] = useState('5');

  const res = estimateArchiveStorage({
    shootsPerYear: Number(shootsPerYr) || 0, photosPerShoot: Number(photosPerShoot) || 0,
    rawPct: Number(rawPct) || 0, rawMb: Number(rawMb) || 0, jpegMb: Number(jpegMb) || 0, years: Number(years) || 1,
  });

  const folderTree = `2026-Photography-Archive/\n├── 01_Client-Shoots/\n│   └── 2026-06-15_Client_Shoot/\n│       ├── 01_RAW/\n│       ├── 02_Lightroom-Catalog/\n│       ├── 03_Selects-PSD-TIFF/\n│       └── 04_Exports-Print-Web/\n├── 02_Personal-Projects/\n└── 03_Offsite-Cloud-Manifest.txt`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <label>Shoots / Year<input type="number" value={shootsPerYr} onChange={(e) => setShootsPerYr(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Frames / Shoot<input type="number" value={photosPerShoot} onChange={(e) => setPhotosPerShoot(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>RAW Kept (%)<input type="number" min={0} max={100} value={rawPct} onChange={(e) => setRawPct(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Avg RAW (MB)<input type="number" value={rawMb} onChange={(e) => setRawMb(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Avg JPEG (MB)<input type="number" value={jpegMb} onChange={(e) => setJpegMb(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Horizon (Yrs)<input type="number" min={1} value={years} onChange={(e) => setYears(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Annual Footprint (1× Copy)</div><div className="text-xl font-bold">{res.annualPrimaryGb} GB / yr</div><div className="text-slate-500">{res.totalPhotosPerYear.toLocaleString()} frames/yr</div></div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">{years}-Year Primary Archive</div><div className="text-xl font-bold">{res.multiYearPrimaryTb} TB</div></div>
          <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30"><div className="text-slate-500">3-2-1 Backup Total (3× Copies)</div><div className="text-xl font-bold">{res.backup321TotalTb} TB</div><div className="text-slate-500">Primary + Local NAS + Offsite Cloud</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center"><span className="font-semibold flex items-center gap-1.5"><FolderTree className="w-4 h-4" /> Recommended Folder Structure Template</span><button type="button" onClick={() => downloadText(folderTree, 'photo-archive-structure.txt', 'text/plain')} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Download TXT</button></div>
          <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px] overflow-x-auto">{folderTree}</pre>
        </div>
      </div>
    </ToolShell>
  );
};

// ============================================================================
// #1400 Photography Studio Dashboard
// ============================================================================
const PhotoStudioDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [counts, setCounts] = useState({sessions: 0, shots: 0, catalog: 0, clients: 0, bookings: 0, deliveries: 0, pendingDeliveries: 0});
  const [exportPayload, setExportPayload] = useState<unknown[]>([]);

  useEffect(() => {
    dbGetAll<Record<string, unknown>>('business').then((all) => {
      const studioRows = all.filter((x) => typeof x.kind === 'string' && String(x.kind).startsWith('b14_photo_'));
      setExportPayload(studioRows);
      const sessions = studioRows.filter((x) => x.kind === 'b14_photo_session') as unknown as PhotoSessionRec[];
      const shots = studioRows.filter((x) => x.kind === 'b14_photo_shotlist') as unknown as PhotoShotListRec[];
      const deliveries = studioRows.filter((x) => x.kind === 'b14_photo_delivery') as unknown as PhotoDeliveryRec[];
      setCounts({
        sessions: sessions.length,
        shots: shots.length,
        catalog: studioRows.filter((x) => x.kind === 'b14_photo_catalog').length,
        clients: studioRows.filter((x) => x.kind === 'b14_photo_client').length,
        bookings: studioRows.filter((x) => x.kind === 'b14_photo_booking').length,
        deliveries: deliveries.length,
        pendingDeliveries: deliveries.filter((d) => d.stage !== 'Delivered').length,
      });
    });
  }, []);

  const links = [
    {id: 'b14-1376-photography-session-planner', label: 'Session Planner (#1376)'},
    {id: 'b14-1378-camera-exposure-calculator', label: 'Exposure & EV100 (#1378)'},
    {id: 'b14-1380-depth-of-field-calculator', label: 'Depth of Field (#1380)'},
    {id: 'b14-1385-long-exposure-planning-calculator', label: 'Long Exposure & Timer (#1385)'},
    {id: 'img-print-dpi', label: 'Print Size & DPI (#160)'},
    {id: 'b10-930-print-resolution-checker', label: 'Print Resolution Checker (#930)'},
    {id: 'b14-1393-photo-metadata-catalogue', label: 'EXIF Catalogue (#1393)'},
    {id: 'b14-1396-photography-booking-calendar', label: 'Booking Calendar (#1396)'},
    {id: 'b14-1398-photography-package-price-calculator', label: 'Package Quotes (#1398)'},
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 font-mono">
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Sessions</div><div className="text-lg font-bold">{counts.sessions}</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Shot Items</div><div className="text-lg font-bold">{counts.shots}</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Catalogued Photos</div><div className="text-lg font-bold">{counts.catalog}</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Private Clients</div><div className="text-lg font-bold">{counts.clients}</div></div>
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Bookings</div><div className="text-lg font-bold">{counts.bookings}</div></div>
          <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30"><div className="text-slate-500">Active Edits</div><div className="text-lg font-bold">{counts.pendingDeliveries} / {counts.deliveries}</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <span className="font-semibold flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> Photography Studio Quick Launch</span>
            <button type="button" onClick={() => downloadText(JSON.stringify(exportPayload, null, 2), 'photography-studio-backup.json', 'application/json')} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1"><Archive className="w-3.5 h-3.5" /> Backup Studio JSON</button>
          </div>
          {onOpenTool && (
            <div className="flex flex-wrap gap-2">
              {links.map((l) => (
                <button key={l.id} type="button" onClick={() => onOpenTool(l.id)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-blue-500 font-medium">{l.label}</button>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch14PhotoPartB(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b14-1390': return <AspectCropPlannerTool {...props} />;
    case 'b14-1391': return <ColorTempConverterTool {...props} />;
    case 'b14-1392': return <LightingRatioTool {...props} />;
    case 'b14-1393': return <PhotoMetadataCatalogueTool {...props} />;
    case 'b14-1394': return <PhotoFileNamingTool {...props} />;
    case 'b14-1395': return <PhotoClientRegisterTool {...props} />;
    case 'b14-1396': return <PhotoBookingCalendarTool {...props} />;
    case 'b14-1397': return <PhotoDeliveryTrackerTool {...props} />;
    case 'b14-1398': return <PhotoPackagePriceTool {...props} />;
    case 'b14-1399': return <PhotoArchiveStorageTool {...props} />;
    case 'b14-1400': return <PhotoStudioDashboardTool {...props} />;
    default: return null;
  }
}
