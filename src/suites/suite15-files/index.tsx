import React, {useEffect, useRef, useState} from 'react';
import JSZip from 'jszip';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch04Suite15Tool} from './batch04Files';
import {renderBatch09FilesPartA} from './batch09FilesPartA';
import {renderBatch09FilesPartB} from './batch09FilesPartB';
import {renderBatch10ResearchPartA} from './batch10ResearchPartA';
import {renderBatch10ResearchPartB} from './batch10ResearchPartB';

const detectMagic = async (f: File): Promise<string> => {
  const b = new Uint8Array(await f.slice(0, 12).arrayBuffer());
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  if (h.startsWith('89504e47')) return 'PNG';
  if (h.startsWith('ffd8ff')) return 'JPEG';
  if (h.startsWith('25504446')) return 'PDF';
  if (h.startsWith('504b0304')) return 'ZIP/Office';
  if (h.startsWith('494433') || h.startsWith('fffb')) return 'MP3';
  if (h.slice(8, 16) === '66747970') return 'MP4/MOV';
  if (h.startsWith('52494646')) return 'RIFF/WAV';
  return f.type || 'binary';
};

const computeDHash = (f: File): Promise<string | null> =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 9;
      c.height = 8;
      const ctx = c.getContext('2d');
      if (!ctx) { URL.revokeObjectURL(url); resolve(null); return; }
      ctx.drawImage(img, 0, 0, 9, 8);
      const d = ctx.getImageData(0, 0, 9, 8).data;
      let bits = '';
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const i1 = (y * 9 + x) * 4;
          const i2 = (y * 9 + x + 1) * 4;
          const g1 = d[i1] * 0.3 + d[i1 + 1] * 0.59 + d[i1 + 2] * 0.11;
          const g2 = d[i2] * 0.3 + d[i2 + 1] * 0.59 + d[i2 + 2] * 0.11;
          bits += g1 > g2 ? '1' : '0';
        }
      }
      URL.revokeObjectURL(url);
      resolve(bits);
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });

const hammingDist = (a: string, b: string) => {
  let d = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) d++;
  return d;
};

const FileBrowserWorkspaceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | 'photos' | 'docs' | 'media' | 'archives'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'size'>('name');
  const [magicMap, setMagicMap] = useState<Record<string, string>>({});
  const [simGroups, setSimGroups] = useState<string[][]>([]);

  const loadFiles = async (list: File[]) => {
    setFiles(list);
    setSimGroups([]);
    const m: Record<string, string> = {};
    for (const f of list.slice(0, 80)) m[f.name] = await detectMagic(f);
    setMagicMap(m);
  };

  const findSimilarImages = async () => {
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    const hashes: Array<{name: string; hash: string}> = [];
    for (const f of imgs) {
      const h = await computeDHash(f);
      if (h) hashes.push({name: f.name, hash: h});
    }
    const pairs: string[][] = [];
    for (let i = 0; i < hashes.length; i++) {
      for (let j = i + 1; j < hashes.length; j++) {
        const dist = hammingDist(hashes[i].hash, hashes[j].hash);
        if (dist <= 10) pairs.push([hashes[i].name, hashes[j].name, `${dist} bits diff`]);
      }
    }
    setSimGroups(pairs.length ? pairs : [['No near-duplicate images found (dHash threshold <= 10 bits).']]);
  };

  const matchesCategory = (f: File) => {
    if (catFilter === 'all') return true;
    const ext = f.name.split('.').pop()?.toLowerCase() || '';
    if (catFilter === 'photos') return f.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'heic', 'svg'].includes(ext);
    if (catFilter === 'docs') return ['pdf', 'doc', 'docx', 'txt', 'md', 'csv', 'xlsx', 'json', 'ppt', 'pptx'].includes(ext) || f.type.includes('pdf') || f.type.startsWith('text/');
    if (catFilter === 'media') return f.type.startsWith('audio/') || f.type.startsWith('video/') || ['mp3', 'wav', 'flac', 'mp4', 'mov', 'webm', 'mkv'].includes(ext);
    return ['zip', 'rar', '7z', 'tar', 'gz'].includes(ext);
  };

  const filtered = files
    .filter((f) => matchesCategory(f) && f.name.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (sortBy === 'name' ? a.name.localeCompare(b.name) : b.size - a.size));

  const folderDirs = new Set(files.map((f) => f.webkitRelativePath.split('/').slice(0, -1).join('/')).filter(Boolean));
  const emptyFiles = files.filter((f) => f.size === 0).length;

  const exportList = () => {
    const csv = ['Name,SizeBytes,MagicMIME,LastModified', ...filtered.map((f) => `"${f.name}",${f.size},"${magicMap[f.name] || f.type}",${new Date(f.lastModified).toISOString()}`)].join('\n');
    downloadText(csv, 'file-list.csv', 'text/csv');
  };

  const shareFile = async (f: File) => {
    if ('canShare' in navigator && navigator.canShare({files: [f]})) {
      try { await navigator.share({files: [f], title: f.name}); } catch {}
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-3 items-center text-xs">
          <label className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 cursor-pointer font-medium">
            Pick Files
            <input type="file" multiple className="hidden" onChange={(e) => loadFiles(Array.from(e.target.files || []))} />
          </label>
          <label className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800 cursor-pointer font-medium">
            Pick Folder (webkitdirectory)
            <input type="file" {...({webkitdirectory: ''} as Record<string, string>)} multiple className="hidden" onChange={(e) => loadFiles(Array.from(e.target.files || []))} />
          </label>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search selected files..." className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="name">Sort: Name</option>
            <option value="size">Sort: Size</option>
          </select>
          {files.some((f) => f.type.startsWith('image/')) && <button type="button" onClick={findSimilarImages} className="px-3 py-1.5 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold">Similar Images (dHash)</button>}
          {filtered.length > 0 && <button type="button" onClick={exportList} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Export CSV</button>}
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {([
            ['all', 'All Files'],
            ['photos', 'Photos Organizer'],
            ['docs', 'Documents Organizer'],
            ['media', 'Downloads / Media'],
            ['archives', 'Archives'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCatFilter(key)}
              className={`px-3 py-1 rounded border font-medium ${catFilter === key ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {files.length > 0 && (
          <div className="text-xs font-mono text-slate-500">
            Showing {filtered.length}/{files.length} files · {folderDirs.size} folders · {formatBytes(filtered.reduce((s, f) => s + f.size, 0))} · {emptyFiles} empty (0 B)
          </div>
        )}
        {simGroups.length > 0 && (
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-1">
            {simGroups.map((g, idx) => <div key={idx}>{g.join(' ↔ ')}</div>)}
          </div>
        )}
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono">
          {filtered.map((f, i) => (
            <div key={`${f.name}-${i}`} className="py-2 flex justify-between items-center gap-4">
              <span className="truncate font-sans font-medium">{f.webkitRelativePath || f.name}</span>
              <div className="flex items-center gap-2 shrink-0 text-slate-500">
                <span>{formatBytes(f.size)} · {magicMap[f.name] || f.type || 'binary'}</span>
                {'share' in navigator && <button type="button" onClick={() => shareFile(f)} className="text-blue-600">Share</button>}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

const FileAnalyzerDuplicateTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [minMb, setMinMb] = useState(5);
  const [progress, setProgress] = useState('');
  const cancelRef = useRef(false);
  const [report, setReport] = useState<{totalBytes: number; emptyCount: number; largeFiles: string[]; dupes: Array<{hash: string; names: string[]}>} | null>(null);
  const [busy, setBusy] = useState(false);

  const analyze = async (files: File[]) => {
    if (!files.length) return;
    cancelRef.current = false;
    setBusy(true);
    let totalBytes = 0, emptyCount = 0;
    const largeFiles: string[] = [];
    const byHash: Record<string, string[]> = {};
    for (let i = 0; i < files.length; i++) {
      if (cancelRef.current) break;
      const f = files[i];
      setProgress(`Hashing ${i + 1}/${files.length}: ${f.name}`);
      totalBytes += f.size;
      if (f.size === 0) emptyCount++;
      if (f.size >= minMb * 1024 * 1024) largeFiles.push(`${f.name} (${formatBytes(f.size)})`);
      const digest = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      byHash[hex] = [...(byHash[hex] || []), `${f.name} (${formatBytes(f.size)})`];
    }
    const dupes = Object.entries(byHash).filter(([, names]) => names.length > 1).map(([hash, names]) => ({hash, names}));
    setReport({totalBytes, emptyCount, largeFiles, dupes});
    setBusy(false);
    setProgress(cancelRef.current ? 'Cancelled.' : '');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <input type="file" multiple onChange={(e) => analyze(Array.from(e.target.files || []))} />
          <label>Large Threshold (MB): <input type="number" min={1} value={minMb} onChange={(e) => setMinMb(Math.max(1, Number(e.target.value)))} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {busy && <button type="button" onClick={() => { cancelRef.current = true; }} className="px-3 py-1 rounded bg-rose-600 text-white font-semibold">Cancel</button>}
        </div>
        {progress && <p className="font-mono text-blue-600">{progress}</p>}
        {report && (
          <div className="space-y-3 font-mono">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
              Total Size: <strong>{formatBytes(report.totalBytes)}</strong> · Empty Files: <strong>{report.emptyCount}</strong> · Large (&ge;{minMb}MB): <strong>{report.largeFiles.length}</strong> · Duplicate Groups: <strong>{report.dupes.length}</strong>
            </div>
            {report.largeFiles.length > 0 && (
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">Large Files: {report.largeFiles.join(', ')}</div>
            )}
            {report.dupes.map((d) => (
              <div key={d.hash} className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/30">
                <div className="text-[11px] text-slate-500">SHA-256: {d.hash.slice(0, 24)}...</div>
                <div>{d.names.join(' == ')}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const ZipArchiveTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [entries, setEntries] = useState<Array<{name: string; size: number}>>([]);
  const [zipObj, setZipObj] = useState<JSZip | null>(null);

  const createZip = async (files: File[]) => {
    if (!files.length) return;
    const z = new JSZip();
    for (const f of files) z.file(f.name, await f.arrayBuffer());
    downloadBlob(await z.generateAsync({type: 'blob'}), 'archive.zip');
  };

  const browseZip = async (f: File | undefined) => {
    if (!f) return;
    const z = await JSZip.loadAsync(await f.arrayBuffer());
    setZipObj(z);
    setEntries(Object.values(z.files).filter((x) => !x.dir).map((x) => ({name: x.name, size: 0})));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">Create .ZIP Archive</h3>
          <input type="file" multiple onChange={(e) => createZip(Array.from(e.target.files || []))} />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">Browse & Extract .ZIP</h3>
          <input type="file" accept=".zip" onChange={(e) => browseZip(e.target.files?.[0])} />
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 font-mono">
            {entries.map((en) => (
              <div key={en.name} className="py-1.5 flex justify-between items-center gap-2">
                <span className="truncate">{en.name}</span>
                <button type="button" onClick={async () => { const b = await zipObj?.file(en.name)?.async('blob'); if (b) downloadBlob(b, en.name.split('/').pop() || en.name); }} className="text-blue-600 shrink-0">Extract</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const FileSplitBatchTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [chunkKb, setChunkKb] = useState(512);
  const [newExt, setNewExt] = useState('txt');
  const [cmpResult, setCmpResult] = useState('');

  const splitFile = async (f: File | undefined) => {
    if (!f) return;
    const chunkBytes = Math.max(1024, chunkKb * 1024);
    const zip = new JSZip();
    let idx = 1;
    for (let off = 0; off < f.size; off += chunkBytes) {
      zip.file(`${f.name}.part${String(idx++).padStart(3, '0')}`, await f.slice(off, off + chunkBytes).arrayBuffer());
    }
    downloadBlob(await zip.generateAsync({type: 'blob'}), `${f.name}-chunks.zip`);
  };

  const joinParts = async (files: File[]) => {
    if (!files.length) return;
    const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name));
    const bufs = await Promise.all(sorted.map((f) => f.arrayBuffer()));
    const outName = sorted[0].name.replace(/\.part\d+$/i, '') || 'rejoined.bin';
    downloadBlob(new Blob(bufs), outName);
  };

  const batchRenameExt = async (files: File[]) => {
    if (!files.length) return;
    const z = new JSZip();
    const ext = newExt.replace(/^\./, '').trim() || 'dat';
    for (const f of files) {
      const base = f.name.replace(/\.[^.]+$/, '');
      z.file(`${base}.${ext}`, await f.arrayBuffer());
    }
    downloadBlob(await z.generateAsync({type: 'blob'}), 'renamed-files.zip');
  };

  const exportManifest = async (files: File[]) => {
    if (!files.length) return;
    const lines: string[] = [];
    for (const f of files) {
      const digest = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      lines.push(`${hex}  ${f.name}`);
    }
    downloadText(lines.join('\n'), 'checksums.sha256', 'text/plain');
  };

  const compareTwo = async (files: File[]) => {
    if (files.length < 2) { setCmpResult('Select 2 files to compare.'); return; }
    const [a, b] = files;
    const [ha, hb] = await Promise.all([
      crypto.subtle.digest('SHA-256', await a.arrayBuffer()),
      crypto.subtle.digest('SHA-256', await b.arrayBuffer()),
    ]);
    const hexA = Array.from(new Uint8Array(ha), (x) => x.toString(16).padStart(2, '0')).join('');
    const hexB = Array.from(new Uint8Array(hb), (x) => x.toString(16).padStart(2, '0')).join('');
    setCmpResult(`${a.name} (${formatBytes(a.size)}) vs ${b.name} (${formatBytes(b.size)}) → ${hexA === hexB ? 'IDENTICAL BYTES' : 'DIFFERENT BYTES'}`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="font-bold text-sm">Split & Rejoin File Chunks</div>
          <div>
            <label>Chunk Size (KB)</label>
            <input type="number" min={64} value={chunkKb} onChange={(e) => setChunkKb(Number(e.target.value))} className="w-28 h-8 px-2 ml-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div><span className="block mb-1 font-medium">Split file into ZIP parts:</span><input type="file" onChange={(e) => splitFile(e.target.files?.[0])} /></div>
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800"><span className="block mb-1 font-medium">Rejoin .part001, .part002... files:</span><input type="file" multiple onChange={(e) => joinParts(Array.from(e.target.files || []))} /></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="font-bold text-sm">Batch Renamer, SHA-256 Manifest & Compare</div>
          <div className="flex items-center gap-2">
            <span>New ext:</span>
            <input type="text" value={newExt} onChange={(e) => setNewExt(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="file" multiple onChange={(e) => batchRenameExt(Array.from(e.target.files || []))} />
          </div>
          <div><span className="block mb-1 font-medium">Generate .sha256 Manifest:</span><input type="file" multiple onChange={(e) => exportManifest(Array.from(e.target.files || []))} /></div>
          <div><span className="block mb-1 font-medium">Compare 2 Files:</span><input type="file" multiple onChange={(e) => compareTwo(Array.from(e.target.files || []))} /></div>
          {cmpResult && <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono">{cmpResult}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

interface BinRecord {
  id: string;
  name: string;
  size: number;
  mime: string;
  deletedAt: number;
  data?: ArrayBuffer;
}

interface BackupPlanItem {
  id: string;
  kind: 'backup_plan';
  folder: string;
  target: string;
  done: boolean;
}

const FileCleanupBinTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<BinRecord[]>([]);
  const [rawName, setRawName] = useState('My Final Report (v2)!! 2026.pdf');
  const [binNote, setBinNote] = useState('');
  const [plans, setPlans] = useState<BackupPlanItem[]>([]);
  const [planFolder, setPlanFolder] = useState('');
  const [planTarget, setPlanTarget] = useState('External SSD / Encrypted ZIP');

  const load = async () => {
    setItems(await dbGetAll<BinRecord>('recycleBin'));
    const ts = await dbGetAll<BackupPlanItem | {id: string; kind?: string}>('toolState');
    setPlans(ts.filter((x): x is BackupPlanItem => 'kind' in x && x.kind === 'backup_plan'));
  };
  useEffect(() => { load(); }, []);

  const cleanFilename = rawName.trim().toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '');

  const stageRealFiles = async (selected: File[]) => {
    setBinNote('');
    for (const f of selected) {
      if (f.size > 25 * 1024 * 1024) {
        setBinNote(`Skipped ${f.name}: larger than 25 MB browser staging limit.`);
        continue;
      }
      const data = await f.arrayBuffer();
      const rand = new Uint32Array(1);
      crypto.getRandomValues(rand);
      const rec: BinRecord = {
        id: `rb_${Date.now()}_${rand[0].toString(36)}`,
        name: f.name,
        size: f.size,
        mime: f.type || 'application/octet-stream',
        deletedAt: Date.now(),
        data,
      };
      await dbPut('recycleBin', rec);
    }
    await load();
  };

  const restoreDownload = (it: BinRecord) => {
    if (!it.data) {
      setBinNote(`No binary payload attached for ${it.name}.`);
      return;
    }
    downloadBlob(new Blob([it.data], {type: it.mime || 'application/octet-stream'}), it.name);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Web PWAs cannot silently scan or delete arbitrary Android OS directories without explicit user file picker consent. This Recycle Bin stages real user-picked files into IndexedDB for safe review, restore/download, or permanent purge.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 text-xs">
        <div className="space-y-2">
          <div className="font-semibold">Filename Sanitizer</div>
          <input type="text" value={rawName} onChange={(e) => setRawName(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="font-mono">Clean name: <strong>{cleanFilename}</strong></div>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <span className="font-semibold">App-Local Recycle Bin ({items.length} staged)</span>
            <label className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold cursor-pointer">
              + Stage Files for Review
              <input type="file" multiple className="hidden" onChange={(e) => stageRealFiles(Array.from(e.target.files || []))} />
            </label>
          </div>
          {binNote && <p className="text-amber-600 font-medium">{binNote}</p>}
          {items.length === 0 && <p className="text-slate-500">No files staged in app-local recycle bin.</p>}
          {items.map((it) => (
            <div key={it.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2">
              <div className="font-mono">
                <strong>{it.name}</strong> · {formatBytes(it.size)} · {new Date(it.deletedAt).toLocaleString()}
              </div>
              <div className="flex gap-3">
                {it.data && (
                  <button type="button" onClick={() => restoreDownload(it)} className="text-blue-600 font-semibold hover:underline">
                    Restore / Download
                  </button>
                )}
                <button type="button" onClick={async () => { await dbDelete('recycleBin', it.id); load(); }} className="text-rose-600 font-semibold hover:underline">
                  Purge
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="font-semibold">Folder Backup Planner Checklist</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={planFolder} onChange={(e) => setPlanFolder(e.target.value)} placeholder="Folder (e.g. Documents / Tax 2026)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={planTarget} onChange={(e) => setPlanTarget(e.target.value)} placeholder="Destination (SSD / Archive)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={async () => {
                if (!planFolder.trim()) return;
                const rec: BackupPlanItem = {id: `bp_${Date.now()}`, kind: 'backup_plan', folder: planFolder.trim(), target: planTarget.trim(), done: false};
                await dbPut('toolState', rec);
                setPlans((p) => [rec, ...p]);
                setPlanFolder('');
              }}
              className="h-9 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold"
            >
              Add Backup Item
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {plans.map((pl) => (
              <div key={pl.id} className="py-2 flex justify-between items-center gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pl.done}
                    onChange={async () => {
                      const next = {...pl, done: !pl.done};
                      await dbPut('toolState', next);
                      setPlans((p) => p.map((x) => (x.id === next.id ? next : x)));
                    }}
                  />
                  <span className={pl.done ? 'line-through text-slate-400' : ''}><strong>{pl.folder}</strong> → {pl.target}</span>
                </label>
                <button type="button" onClick={async () => { await dbDelete('toolState', pl.id); setPlans((p) => p.filter((x) => x.id !== pl.id)); }} className="text-rose-600">Remove</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const Suite15View: React.FC<ToolComponentProps> = (props) => {
  const b10a = renderBatch10ResearchPartA(props);
  if (b10a) return b10a;
  const b10b = renderBatch10ResearchPartB(props);
  if (b10b) return b10b;
  const b9a = renderBatch09FilesPartA(props);
  if (b9a) return b9a;
  const b9b = renderBatch09FilesPartB(props);
  if (b9b) return b9b;
  const b4 = renderBatch04Suite15Tool(props);
  if (b4) return b4;
  switch (props.tool.componentKey) {
    case 's15-browser': return <FileBrowserWorkspaceTool {...props} />;
    case 's15-analyze': return <FileAnalyzerDuplicateTool {...props} />;
    case 's15-zip': return <ZipArchiveTool {...props} />;
    case 's15-batch': return <FileSplitBatchTool {...props} />;
    case 's15-cleanup': return <FileCleanupBinTool {...props} />;
    default: return <FileBrowserWorkspaceTool {...props} />;
  }
};

export default Suite15View;
