import React, {useMemo, useState} from 'react';
import JSZip from 'jszip';
import {ToolShell} from '../../components/ui/ToolShell';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  cleanCsvDataset,
  classifyDuplicateFiles,
  planFileOrganisation,
  previewBatchRename,
  previewExtensionRename,
  type BatchRenameOptions,
  type DuplicateCandidate,
} from './batch09FileDataEngines';
import {
  computeBufferDigest,
  identifyExtension,
  identifyFileMagicSignature,
  joinChunksWithManifest,
  splitBytesIntoChunks,
} from './fileEngines';

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100';
const btnPrimaryCls =
  'h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40';
const btnGhostCls =
  'h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800';

// #826 File Batch Renamer
const FileBatchRenamerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [opts, setOpts] = useState<BatchRenameOptions>({
    prefix: '',
    suffix: '',
    find: '',
    replace: '',
    datePattern: '',
    seqEnabled: false,
    seqStart: 1,
    seqPad: 3,
    caseMode: 'keep',
  });
  const [busy, setBusy] = useState(false);

  const preview = useMemo(() => previewBatchRename(files.map((f) => f.name), opts), [files, opts]);

  const exportRenamedZip = async () => {
    if (!files.length || preview.hasCollisions || preview.hasInvalid) return;
    setBusy(true);
    try {
      const zip = new JSZip();
      for (let i = 0; i < files.length; i++) {
        zip.file(preview.rows[i].newName, await files[i].arrayBuffer());
      }
      downloadBlob(await zip.generateAsync({type: 'blob'}), 'batch-renamed-files.zip');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
              Select Multiple Files ({files.length} selected)
              <input type="file" multiple className="hidden" onChange={(e) => setFiles(Array.from(e.target.files || []))} />
            </label>
            <span className="text-slate-500">Originals on disk are never silently overwritten; download renamed package as ZIP.</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={opts.prefix} onChange={(e) => setOpts({...opts, prefix: e.target.value})} placeholder="Prefix (e.g. inv_)" className={inputCls} />
            <input value={opts.suffix} onChange={(e) => setOpts({...opts, suffix: e.target.value})} placeholder="Suffix (e.g. _final)" className={inputCls} />
            <input value={opts.datePattern} onChange={(e) => setOpts({...opts, datePattern: e.target.value})} placeholder="Date Prefix (e.g. 2026-11-30)" className={`${inputCls} font-mono`} />
            <input value={opts.find} onChange={(e) => setOpts({...opts, find: e.target.value})} placeholder="Find text in filename" className={inputCls} />
            <input value={opts.replace} onChange={(e) => setOpts({...opts, replace: e.target.value})} placeholder="Replace with" className={inputCls} />
            <select value={opts.caseMode} onChange={(e) => setOpts({...opts, caseMode: e.target.value as BatchRenameOptions['caseMode']})} className={inputCls}>
              <option value="keep">Case: Keep Original</option>
              <option value="lower">Case: lowercase</option>
              <option value="upper">Case: UPPERCASE</option>
              <option value="title">Case: Title Case</option>
              <option value="slug">Case: url-slug-safe</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={opts.seqEnabled} onChange={(e) => setOpts({...opts, seqEnabled: e.target.checked})} />
              Append Sequence
            </label>
            {opts.seqEnabled && (
              <>
                <label className="inline-flex items-center gap-1">Start <input type="number" value={opts.seqStart} onChange={(e) => setOpts({...opts, seqStart: Number(e.target.value)})} className="w-16 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <label className="inline-flex items-center gap-1">Digits <input type="number" min={1} max={8} value={opts.seqPad} onChange={(e) => setOpts({...opts, seqPad: Number(e.target.value)})} className="w-16 h-9 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              </>
            )}
            <button type="button" disabled={!files.length || preview.hasCollisions || preview.hasInvalid || busy} onClick={exportRenamedZip} className={btnPrimaryCls}>
              {busy ? 'Bundling ZIP...' : 'Download Renamed ZIP'}
            </button>
          </div>

          {(preview.hasCollisions || preview.hasInvalid) && (
            <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">
              {preview.hasCollisions ? 'Target filename collisions detected. Enable Sequence or adjust rules to make every filename unique. ' : ''}
              {preview.hasInvalid ? 'One or more target names contain illegal characters or are empty.' : ''}
            </div>
          )}
        </div>

        {preview.rows.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left font-mono">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-sans">
                  <th className="p-3">#</th><th className="p-3">Original Filename</th><th className="p-3">Preview Target Name</th><th className="p-3">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {preview.rows.map((r) => (
                  <tr key={r.index}>
                    <td className="p-3">{r.index + 1}</td>
                    <td className="p-3 text-slate-500">{r.originalName}</td>
                    <td className="p-3 font-semibold">{r.newName}</td>
                    <td className="p-3 font-sans">
                      {r.invalidReason ? <span className="text-rose-600 font-bold">{r.invalidReason}</span> : r.collision ? <span className="text-rose-600 font-bold">Collision</span> : r.changed ? <span className="text-emerald-600">Ready</span> : <span className="text-slate-400">Unchanged</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #827 File Extension Changer
const FileExtensionChangerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [targetExt, setTargetExt] = useState('txt');

  const preview = useMemo(() => previewExtensionRename(files.map((f) => f.name), targetExt), [files, targetExt]);

  const exportZip = async () => {
    if (!files.length || preview.hasCollisions || preview.hasInvalid) return;
    const zip = new JSZip();
    for (let i = 0; i < files.length; i++) {
      zip.file(preview.rows[i].newName, await files[i].arrayBuffer());
    }
    downloadBlob(await zip.generateAsync({type: 'blob'}), 'extension-renamed-files.zip');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Important Notice:</strong> Changing a file extension only renames the filename suffix and <strong>does NOT transcode or convert</strong> the underlying binary format (for example, renaming <code>.png</code> to <code>.jpg</code> keeps PNG bytes).
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap gap-3 items-end">
            <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
              Select Files ({files.length})
              <input type="file" multiple className="hidden" onChange={(e) => setFiles(Array.from(e.target.files || []))} />
            </label>
            <label className="space-y-1">
              <span>New Extension (without dot)</span>
              <input value={targetExt} onChange={(e) => setTargetExt(e.target.value)} placeholder="txt, md, json..." className={`${inputCls} w-48 font-mono`} />
            </label>
            <button type="button" disabled={!files.length || preview.hasCollisions || preview.hasInvalid} onClick={exportZip} className={btnPrimaryCls}>Download Renamed ZIP</button>
          </div>
          {preview.hasCollisions && <div className="text-rose-600 font-semibold">Multiple files would map to the same target name after extension replacement.</div>}
        </div>
        {preview.rows.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 font-mono">
            {preview.rows.map((r) => (
              <div key={r.index} className="p-3 flex justify-between gap-3">
                <span className="text-slate-500">{r.originalName}</span>
                <span className="font-semibold">{r.newName} {r.collision ? '(COLLISION)' : ''}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #828 File Organisation Planner
const FileOrganisationPlannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [groupByExtension, setGroupByExtension] = useState(true);
  const [dateGrouping, setDateGrouping] = useState<'none' | 'year' | 'year-month'>('year-month');
  const [namePattern, setNamePattern] = useState('invoice');
  const [patternFolder, setPatternFolder] = useState('Invoices');
  const [customExtText, setCustomExtText] = useState('csv=Spreadsheets\njson=API-Data');

  const customExtMap = useMemo(() => {
    const map: Record<string, string> = {};
    customExtText.split('\n').forEach((line) => {
      const [k, v] = line.split('=');
      if (k?.trim() && v?.trim()) map[k.trim().replace(/^\./, '').toLowerCase()] = v.trim();
    });
    return map;
  }, [customExtText]);

  const plan = useMemo(
    () => planFileOrganisation(files.map((f) => ({name: f.name, lastModified: f.lastModified})), {groupByExtension, dateGrouping, namePattern, patternFolder, customExtMap}),
    [files, groupByExtension, dateGrouping, namePattern, patternFolder, customExtMap]
  );

  const downloadOrganizedZip = async () => {
    if (!files.length) return;
    const z = new JSZip();
    for (let i = 0; i < files.length; i++) {
      z.file(plan[i].targetPath, await files[i].arrayBuffer());
    }
    downloadBlob(await z.generateAsync({type: 'blob'}), 'organized-folders.zip');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
              Pick Files ({files.length})
              <input type="file" multiple className="hidden" onChange={(e) => setFiles(Array.from(e.target.files || []))} />
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={groupByExtension} onChange={(e) => setGroupByExtension(e.target.checked)} /> Group by Extension Category</label>
            <select value={dateGrouping} onChange={(e) => setDateGrouping(e.target.value as 'none' | 'year' | 'year-month')} className={`${inputCls} w-44`}>
              <option value="none">Date Subfolder: None</option>
              <option value="year">Date Subfolder: YYYY</option>
              <option value="year-month">Date Subfolder: YYYY-MM</option>
            </select>
            <button type="button" disabled={!files.length} onClick={downloadOrganizedZip} className={btnPrimaryCls}>Download Organised ZIP</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input value={namePattern} onChange={(e) => setNamePattern(e.target.value)} placeholder="Name contains keyword" className={inputCls} />
            <input value={patternFolder} onChange={(e) => setPatternFolder(e.target.value)} placeholder="Target folder for match" className={inputCls} />
            <textarea rows={2} value={customExtText} onChange={(e) => setCustomExtText(e.target.value)} placeholder="Custom ext=Folder map" className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>
        {plan.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 font-mono">
            {plan.map((p, i) => (
              <div key={i} className="p-3 flex flex-wrap justify-between gap-2">
                <span>{p.name}</span>
                <span><strong>{p.targetPath}</strong> <span className="font-sans text-slate-500">({p.matchedRule})</span></span>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #829 Duplicate File Finder
const DuplicateFileFinderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<ReturnType<typeof classifyDuplicateFiles> | null>(null);
  const [totalScanned, setTotalScanned] = useState(0);

  const scan = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setTotalScanned(files.length);
    const items: DuplicateCandidate[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      setProgress(`Hashing ${i + 1}/${files.length}: ${f.name}`);
      const buf = new Uint8Array(await f.arrayBuffer());
      const sha256 = await computeBufferDigest(buf, 'SHA-256');
      items.push({id: `${i}-${f.name}`, name: f.webkitRelativePath || f.name, size: f.size, sha256});
    }
    setResult(classifyDuplicateFiles(items));
    setProgress('');
    setBusy(false);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
              Scan Multiple Files
              <input type="file" multiple className="hidden" onChange={(e) => scan(Array.from(e.target.files || []))} />
            </label>
            <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
              Scan Folder
              <input type="file" {...({webkitdirectory: ''} as Record<string, string>)} multiple className="hidden" onChange={(e) => scan(Array.from(e.target.files || []))} />
            </label>
            <span className="text-slate-500">Exact duplicates match both byte size and SHA-256 hash. Nothing is deleted automatically.</span>
          </div>
          {busy && <div className="font-mono text-blue-600">{progress}</div>}
        </div>

        {result && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h4 className="font-semibold text-sm">Exact Content Matches ({result.exactContentGroups.length} groups / {totalScanned} scanned)</h4>
              {result.exactContentGroups.length === 0 ? <p className="text-slate-500">No byte-identical duplicates found.</p> : (
                result.exactContentGroups.map((g, i) => (
                  <div key={i} className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 font-mono space-y-1">
                    <div className="text-[11px] text-slate-500">SHA-256: {g.sha256.slice(0, 20)}... · {formatBytes(g.size)}</div>
                    {g.items.map((it) => <div key={it.id}>{it.name}</div>)}
                  </div>
                ))
              )}
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <h4 className="font-semibold text-sm">Name-Only Matches (Different Content) ({result.nameOnlyGroups.length})</h4>
              {result.nameOnlyGroups.length === 0 ? <p className="text-slate-500">No name-only collisions found.</p> : (
                result.nameOnlyGroups.map((g, i) => (
                  <div key={i} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-mono space-y-1">
                    <div className="font-semibold">{g.lowerName}</div>
                    {g.items.map((it) => <div key={it.id} className="text-slate-500">{it.name} ({formatBytes(it.size)})</div>)}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #830 File Size Analyser
const FileSizeAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [unit, setUnit] = useState<'auto' | 'B' | 'KB' | 'MB' | 'GiB'>('auto');
  const [sortBy, setSortBy] = useState<'size' | 'name' | 'date'>('size');

  const fmt = (bytes: number) => {
    if (unit === 'auto') return formatBytes(bytes);
    if (unit === 'B') return `${bytes} B`;
    if (unit === 'KB') return `${(bytes / 1e3).toFixed(2)} KB`;
    if (unit === 'MB') return `${(bytes / 1e6).toFixed(3)} MB`;
    return `${(bytes / 1024 ** 3).toFixed(5)} GiB`;
  };

  const sorted = useMemo(() => {
    return [...files].sort((a, b) =>
      sortBy === 'size' ? b.size - a.size : sortBy === 'name' ? a.name.localeCompare(b.name) : b.lastModified - a.lastModified
    );
  }, [files, sortBy]);

  const extSummary = useMemo(() => {
    const map = new Map<string, {count: number; bytes: number}>();
    files.forEach((f) => {
      const ext = f.name.includes('.') ? '.' + f.name.split('.').pop()!.toLowerCase() : '(none)';
      const cur = map.get(ext) || {count: 0, bytes: 0};
      map.set(ext, {count: cur.count + 1, bytes: cur.bytes + f.size});
    });
    return Array.from(map.entries()).sort((a, b) => b[1].bytes - a[1].bytes);
  }, [files]);

  const totalBytes = files.reduce((s, f) => s + f.size, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center gap-3">
          <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
            Pick Files ({files.length})
            <input type="file" multiple className="hidden" onChange={(e) => setFiles(Array.from(e.target.files || []))} />
          </label>
          <select value={unit} onChange={(e) => setUnit(e.target.value as typeof unit)} className={`${inputCls} w-36`}>
            <option value="auto">Auto Unit</option><option value="B">Bytes (B)</option><option value="KB">KB (10³)</option><option value="MB">MB (10⁶)</option><option value="GiB">GiB (2³⁰)</option>
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className={`${inputCls} w-36`}>
            <option value="size">Sort: Size</option><option value="name">Sort: Name</option><option value="date">Sort: Modified</option>
          </select>
          <button
            type="button"
            disabled={!files.length}
            onClick={() => downloadText(['Name,SizeBytes,Type,LastModified', ...sorted.map((f) => `"${f.name.replace(/"/g, '""')}",${f.size},"${f.type}",${new Date(f.lastModified).toISOString()}`)].join('\n'), 'file-size-analysis.csv', 'text/csv')}
            className={btnGhostCls}
          >
            Export CSV
          </button>
        </div>

        {files.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="text-slate-500">Total Size ({files.length} files)</div>
              <div className="text-xl font-bold font-mono tabular-nums">{fmt(totalBytes)}</div>
              <div className="pt-2 space-y-1 font-mono">
                {extSummary.map(([ext, st]) => (
                  <div key={ext} className="flex justify-between"><span>{ext} ({st.count})</span><strong>{fmt(st.bytes)}</strong></div>
                ))}
              </div>
            </div>
            <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              <table className="w-full text-left font-mono">
                <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-sans"><th className="p-3">Filename</th><th className="p-3 text-right">Size</th><th className="p-3">MIME</th><th className="p-3">Modified</th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sorted.map((f, i) => (
                    <tr key={i}><td className="p-3 font-sans">{f.name}</td><td className="p-3 text-right font-bold">{fmt(f.size)}</td><td className="p-3 text-slate-500">{f.type || 'binary'}</td><td className="p-3 text-slate-500">{new Date(f.lastModified).toISOString().slice(0, 10)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #831 Folder Size Analyser (DEVICE_DEPENDENT)
const FolderSizeAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<Array<{path: string; size: number}>>([]);
  const [note, setNote] = useState('');

  const pickViaDirectoryPicker = async () => {
    const win = window as unknown as {showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>};
    if (!win.showDirectoryPicker) {
      setNote('Directory Picker API is unavailable in this browser; use the Folder Input button instead.');
      return;
    }
    try {
      const root = await win.showDirectoryPicker();
      const collected: Array<{path: string; size: number}> = [];
      const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
        for await (const [name, handle] of (dir as unknown as AsyncIterable<[string, FileSystemHandle]>)) {
          const p = prefix ? `${prefix}/${name}` : name;
          if (handle.kind === 'file') {
            const f = await (handle as FileSystemFileHandle).getFile();
            collected.push({path: p, size: f.size});
          } else if (handle.kind === 'directory') {
            await walk(handle as FileSystemDirectoryHandle, p);
          }
        }
      };
      await walk(root, root.name);
      setFiles(collected);
      setNote(`Analysed ${collected.length} visible files in "${root.name}".`);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Folder selection cancelled.');
    }
  };

  const folderTotals = useMemo(() => {
    const map = new Map<string, {count: number; bytes: number}>();
    files.forEach((f) => {
      const parts = f.path.split('/');
      const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : '(root)';
      const cur = map.get(folder) || {count: 0, bytes: 0};
      map.set(folder, {count: cur.count + 1, bytes: cur.bytes + f.size});
    });
    return Array.from(map.entries()).sort((a, b) => b[1].bytes - a[1].bytes);
  }, [files]);

  const largestFiles = useMemo(() => [...files].sort((a, b) => b.size - a.size).slice(0, 15), [files]);
  const extDist = useMemo(() => {
    const map = new Map<string, {count: number; bytes: number}>();
    files.forEach((f) => {
      const base = f.path.split('/').pop() || f.path;
      const ext = base.includes('.') ? '.' + base.split('.').pop()!.toLowerCase() : '(none)';
      const cur = map.get(ext) || {count: 0, bytes: 0};
      map.set(ext, {count: cur.count + 1, bytes: cur.bytes + f.size});
    });
    return Array.from(map.entries()).sort((a, b) => b[1].bytes - a[1].bytes);
  }, [files]);
  const totalBytes = files.reduce((s, f) => s + f.size, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300">
          <strong>Browser Permission Scope:</strong> Browsers only expose files inside the folder you explicitly select; OS hidden/system directories or restricted paths outside that grant are not visible.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center gap-3">
          <label className="h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center cursor-pointer font-semibold">
            Select Folder (webkitdirectory)
            <input
              type="file"
              {...({webkitdirectory: ''} as Record<string, string>)}
              multiple
              className="hidden"
              onChange={(e) => {
                const list = Array.from(e.target.files || []).map((f) => ({path: f.webkitRelativePath || f.name, size: f.size}));
                setFiles(list);
                setNote(`Loaded ${list.length} files.`);
              }}
            />
          </label>
          <button type="button" onClick={pickViaDirectoryPicker} className={btnGhostCls}>Use Directory Picker API</button>
          {note && <span className="font-mono text-slate-500">{note}</span>}
        </div>

        {files.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h4 className="font-semibold">Subfolder Size Breakdown · Total {formatBytes(totalBytes)}</h4>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                {folderTotals.map(([folder, st]) => (
                  <div key={folder} className="py-2 flex justify-between gap-2">
                    <span className="truncate">{folder} ({st.count})</span>
                    <strong>{formatBytes(st.bytes)}</strong>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h4 className="font-semibold">Largest Files (Top 15)</h4>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                {largestFiles.map((f, i) => (
                  <div key={i} className="py-2 flex justify-between gap-2">
                    <span className="truncate">{f.path}</span>
                    <strong>{formatBytes(f.size)}</strong>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h4 className="font-semibold">Extension Distribution</h4>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                {extDist.map(([ext, st]) => (
                  <div key={ext} className="py-2 flex justify-between gap-2">
                    <span className="truncate">{ext} ({st.count})</span>
                    <strong>{formatBytes(st.bytes)}</strong>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #832 File Type Identifier
const FileTypeIdentifierTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [results, setResults] = useState<Array<{fileName: string; browserMime: string; magic: ReturnType<typeof identifyFileMagicSignature>; extInfo: ReturnType<typeof identifyExtension>}>>([]);

  const inspect = async (files: File[]) => {
    const out: typeof results = [];
    for (const f of files) {
      const head = new Uint8Array(await f.slice(0, 512).arrayBuffer());
      const ext = f.name.includes('.') ? f.name.split('.').pop()! : '';
      out.push({
        fileName: f.name,
        browserMime: f.type || '(empty)',
        magic: identifyFileMagicSignature(head, f.name),
        extInfo: identifyExtension(ext),
      });
    }
    setResults(out);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center justify-between gap-3">
          <label className="h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center cursor-pointer font-semibold">
            Inspect File Signatures
            <input type="file" multiple className="hidden" onChange={(e) => inspect(Array.from(e.target.files || []))} />
          </label>
          <span className="text-slate-500">Reads the first 512 bytes for magic-number signature checks without modifying files.</span>
        </div>

        <div className="space-y-3">
          {results.map((r, i) => (
            <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
              <div className="flex flex-wrap justify-between gap-2 font-sans">
                <strong className="text-sm">{r.fileName}</strong>
                <span className={r.magic.extensionMatches === 'mismatch' ? 'text-rose-600 font-bold' : r.magic.extensionMatches === 'match' ? 'text-emerald-600 font-bold' : 'text-amber-600 font-bold'}>
                  {r.magic.extensionMatches.toUpperCase()}
                </span>
              </div>
              <div>Detected Format: <strong>{r.magic.detectedFormat}</strong> ({r.magic.detectedMime})</div>
              <div>Header Hex: {r.magic.hexHeader}</div>
              <div>Browser Reported MIME: {r.browserMime} · Extension: .{r.magic.declaredExtension}</div>
              <div className="font-sans text-slate-600 dark:text-slate-300">{r.magic.note}</div>
              {r.extInfo?.ambiguous && <div className="font-sans text-amber-600">Ambiguous Extension Note: {r.extInfo.ambiguousNote}</div>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #833 File Header Inspector
const FileHeaderInspectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [offset, setOffset] = useState('0');
  const [byteCount, setByteCount] = useState('256');
  const [sliceBytes, setSliceBytes] = useState<Uint8Array>(new Uint8Array(0));

  const readSlice = async (target: File | null, off: number, len: number) => {
    if (!target) return;
    const safeOff = Math.max(0, Math.min(target.size, off));
    const safeLen = Math.max(16, Math.min(4096, len));
    const buf = new Uint8Array(await target.slice(safeOff, safeOff + safeLen).arrayBuffer());
    setSliceBytes(buf);
  };

  const rows = useMemo(() => {
    const startOff = Math.max(0, Number(offset) || 0);
    const out: Array<{addr: string; hex: string; dec: string; ascii: string}> = [];
    for (let i = 0; i < sliceBytes.length; i += 16) {
      const chunk = sliceBytes.slice(i, i + 16);
      out.push({
        addr: (startOff + i).toString(16).padStart(8, '0').toUpperCase(),
        hex: Array.from(chunk, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' '),
        dec: Array.from(chunk, (b) => String(b).padStart(3, ' ')).join(' '),
        ascii: Array.from(chunk, (b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.')).join(''),
      });
    }
    return out;
  }, [sliceBytes, offset]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-end gap-3">
          <label className="h-10 px-4 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center cursor-pointer font-semibold">
            {file ? `${file.name} (${formatBytes(file.size)})` : 'Pick Any File'}
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setFile(f);
                void readSlice(f, Number(offset) || 0, Number(byteCount) || 256);
              }}
            />
          </label>
          <label className="space-y-1"><span>Start Offset (bytes)</span><input type="number" min={0} value={offset} onChange={(e) => setOffset(e.target.value)} className={`${inputCls} w-32 font-mono`} /></label>
          <label className="space-y-1"><span>Length (16–4096 B)</span><input type="number" min={16} max={4096} value={byteCount} onChange={(e) => setByteCount(e.target.value)} className={`${inputCls} w-32 font-mono`} /></label>
          <button type="button" disabled={!file} onClick={() => readSlice(file, Number(offset) || 0, Number(byteCount) || 256)} className={btnGhostCls}>Read Bounded Slice</button>
        </div>

        {rows.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 overflow-x-auto font-mono text-[11px]">
            <table className="w-full text-left">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="py-2 pr-3">Offset</th><th className="py-2 pr-3">Hex Bytes</th><th className="py-2 pr-3">Decimal</th><th className="py-2">ASCII</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) => (
                  <tr key={r.addr}><td className="py-1.5 pr-3 text-slate-500">{r.addr}</td><td className="py-1.5 pr-3 whitespace-pre">{r.hex}</td><td className="py-1.5 pr-3 text-slate-500 whitespace-pre">{r.dec}</td><td className="py-1.5 font-bold whitespace-pre">{r.ascii}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #834 File Splitter
const FileSplitterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'chunkSize' | 'chunkCount'>('chunkSize');
  const [chunkKb, setChunkKb] = useState('256');
  const [chunkCount, setChunkCount] = useState('4');
  const [prefixOverride, setPrefixOverride] = useState('');
  const [status, setStatus] = useState('');

  const runSplit = async () => {
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const val = mode === 'chunkSize' ? Math.max(1024, Math.floor((Number(chunkKb) || 256) * 1024)) : Math.max(1, Number(chunkCount) || 2);
    const baseName = prefixOverride.trim() || file.name;
    const res = await splitBytesIntoChunks(bytes, baseName, mode, val);
    if (!res.ok || !res.manifest || !res.chunks) {
      setStatus(res.error || 'Split failed.');
      return;
    }
    const zip = new JSZip();
    zip.file(`${baseName}.manifest.json`, JSON.stringify(res.manifest, null, 2));
    res.chunks.forEach((c) => zip.file(c.name, c.bytes));
    downloadBlob(await zip.generateAsync({type: 'blob'}), `${baseName}.split-bundle.zip`);
    setStatus(`Split into ${res.chunks.length} verified chunks + manifest inside ZIP.`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-end gap-3">
          <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
            {file ? `${file.name} (${formatBytes(file.size)})` : 'Choose File to Split'}
            <input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0] || null; setFile(f); if (f) setPrefixOverride(f.name); }} />
          </label>
          <select value={mode} onChange={(e) => setMode(e.target.value as 'chunkSize' | 'chunkCount')} className={`${inputCls} w-40`}>
            <option value="chunkSize">By Chunk Size (KB)</option>
            <option value="chunkCount">By Part Count</option>
          </select>
          {mode === 'chunkSize' ? (
            <label className="space-y-1"><span>Chunk Size (KB)</span><input type="number" min={1} value={chunkKb} onChange={(e) => setChunkKb(e.target.value)} className={`${inputCls} w-28 font-mono`} /></label>
          ) : (
            <label className="space-y-1"><span>Part Count (1–200)</span><input type="number" min={1} max={200} value={chunkCount} onChange={(e) => setChunkCount(e.target.value)} className={`${inputCls} w-28 font-mono`} /></label>
          )}
          <label className="space-y-1"><span>Output Prefix</span><input value={prefixOverride} onChange={(e) => setPrefixOverride(e.target.value)} className={`${inputCls} w-44 font-mono`} /></label>
          <button type="button" disabled={!file} onClick={runSplit} className={btnPrimaryCls}>Split &amp; Download ZIP</button>
        </div>
        {status && <div className="font-mono text-emerald-600">{status}</div>}
      </div>
    </ToolShell>
  );
};

// #835 File Joiner
const FileJoinerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [manifestText, setManifestText] = useState('');
  const [chunkFiles, setChunkFiles] = useState<File[]>([]);
  const [status, setStatus] = useState('');

  const join = async () => {
    if (!manifestText.trim() || !chunkFiles.length) return;
    const loaded = await Promise.all(chunkFiles.map(async (f) => ({name: f.name, bytes: new Uint8Array(await f.arrayBuffer())})));
    const res = await joinChunksWithManifest(manifestText, loaded);
    if (!res.ok || !res.bytes || !res.outputName) {
      setStatus(res.error || 'Join failed.');
      return;
    }
    downloadBlob(new Blob([res.bytes.buffer as ArrayBuffer]), res.outputName);
    setStatus(`Reassembled "${res.outputName}" (${formatBytes(res.bytes.length)}) · SHA-256 verified.`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3">
          <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
            Load Manifest JSON
            <input type="file" accept=".json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setManifestText(await f.text()); }} />
          </label>
          <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
            Select Chunk Files ({chunkFiles.length})
            <input type="file" multiple className="hidden" onChange={(e) => setChunkFiles(Array.from(e.target.files || []))} />
          </label>
          <button type="button" disabled={!manifestText.trim() || !chunkFiles.length} onClick={join} className={btnPrimaryCls}>Verify &amp; Join File</button>
        </div>
        <textarea rows={4} value={manifestText} onChange={(e) => setManifestText(e.target.value)} placeholder="Manifest JSON will appear here..." className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {status && <div className="font-mono text-slate-700 dark:text-slate-200">{status}</div>}
      </div>
    </ToolShell>
  );
};

// #836 Binary File Comparator
const BinaryFileComparatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);
  const [report, setReport] = useState<{
    identical: boolean;
    sizeA: number;
    sizeB: number;
    firstDiffOffset: number | null;
    differingBytes: number;
    sampleHexA: string;
    sampleHexB: string;
  } | null>(null);

  const compare = async () => {
    if (!fileA || !fileB) return;
    const minLen = Math.min(fileA.size, fileB.size);
    const maxLen = Math.max(fileA.size, fileB.size);
    const block = 262144;
    let firstDiffOffset: number | null = null;
    let differingBytes = maxLen - minLen;
    let sampleHexA = '';
    let sampleHexB = '';

    for (let off = 0; off < minLen; off += block) {
      const end = Math.min(minLen, off + block);
      const a = new Uint8Array(await fileA.slice(off, end).arrayBuffer());
      const b = new Uint8Array(await fileB.slice(off, end).arrayBuffer());
      for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) {
          differingBytes++;
          if (firstDiffOffset === null) {
            firstDiffOffset = off + i;
            sampleHexA = Array.from(a.slice(i, i + 16), (x) => x.toString(16).padStart(2, '0')).join(' ');
            sampleHexB = Array.from(b.slice(i, i + 16), (x) => x.toString(16).padStart(2, '0')).join(' ');
          }
        }
      }
    }
    if (firstDiffOffset === null && fileA.size !== fileB.size) {
      firstDiffOffset = minLen;
    }
    setReport({
      identical: fileA.size === fileB.size && differingBytes === 0,
      sizeA: fileA.size,
      sizeB: fileB.size,
      firstDiffOffset,
      differingBytes,
      sampleHexA,
      sampleHexB,
    });
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center gap-3">
          <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
            File A: {fileA ? `${fileA.name} (${formatBytes(fileA.size)})` : 'Choose'}
            <input type="file" className="hidden" onChange={(e) => setFileA(e.target.files?.[0] || null)} />
          </label>
          <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
            File B: {fileB ? `${fileB.name} (${formatBytes(fileB.size)})` : 'Choose'}
            <input type="file" className="hidden" onChange={(e) => setFileB(e.target.files?.[0] || null)} />
          </label>
          <button type="button" disabled={!fileA || !fileB} onClick={compare} className={btnPrimaryCls}>Compare Binary Files</button>
        </div>
        {report && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 font-mono space-y-2">
            <div className={`text-sm font-sans font-bold ${report.identical ? 'text-emerald-600' : 'text-amber-600'}`}>
              {report.identical ? 'Files are byte-for-byte identical.' : 'Files differ.'}
            </div>
            <div>Size A: {report.sizeA} B · Size B: {report.sizeB} B · Differing Bytes: {report.differingBytes}</div>
            {report.firstDiffOffset !== null && (
              <>
                <div>First Differing Offset: 0x{report.firstDiffOffset.toString(16).toUpperCase()} ({report.firstDiffOffset} bytes)</div>
                {report.sampleHexA && <div>A @ offset: {report.sampleHexA}</div>}
                {report.sampleHexB && <div>B @ offset: {report.sampleHexB}</div>}
              </>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #837 CSV Data Cleaner
const CsvDataCleanerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rawCsv, setRawCsv] = useState('Name, Email , Role\n"Alice, Smith", alice@example.com , Admin\n , , \nBob,bob@example.com,Editor\nBob,bob@example.com,Editor');
  const [removeEmptyRows, setRemoveEmptyRows] = useState(true);
  const [trimWhitespace, setTrimWhitespace] = useState(true);
  const [removeDuplicateRows, setRemoveDuplicateRows] = useState(true);
  const [delimiter, setDelimiter] = useState(',');

  const cleaned = useMemo(
    () => cleanCsvDataset(rawCsv, {removeEmptyRows, trimWhitespace, removeDuplicateRows, delimiter}),
    [rawCsv, removeEmptyRows, trimWhitespace, removeDuplicateRows, delimiter]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="h-10 px-4 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center cursor-pointer font-semibold">
              Import CSV File
              <input type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRawCsv(await f.text()); }} />
            </label>
            <select value={delimiter} onChange={(e) => setDelimiter(e.target.value)} className={`${inputCls} w-36`}>
              <option value=",">Comma (,)</option><option value=";">Semicolon (;)</option><option value={'\t'}>Tab</option>
            </select>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={removeEmptyRows} onChange={(e) => setRemoveEmptyRows(e.target.checked)} /> Remove Empty Rows</label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={trimWhitespace} onChange={(e) => setTrimWhitespace(e.target.checked)} /> Trim Cells</label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={removeDuplicateRows} onChange={(e) => setRemoveDuplicateRows(e.target.checked)} /> Deduplicate Rows</label>
            <button type="button" onClick={() => downloadText(cleaned.cleanedCsv, 'cleaned-data.csv', 'text/csv')} className={btnPrimaryCls}>Download Cleaned CSV</button>
          </div>
          <textarea rows={5} value={rawCsv} onChange={(e) => setRawCsv(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="font-mono text-slate-500 flex flex-wrap gap-4">
            <span>Rows Kept: <strong>{cleaned.rows.length}</strong></span>
            <span>Empty Removed: <strong>{cleaned.removedEmptyCount}</strong></span>
            <span>Cells Trimmed: <strong>{cleaned.trimmedCellCount}</strong></span>
            <span>Duplicates Removed: <strong>{cleaned.removedDuplicateCount}</strong></span>
            {cleaned.inconsistentRowNumbers.length > 0 && (
              <span className="text-amber-600 font-bold">Inconsistent column counts at CSV line(s): {cleaned.inconsistentRowNumbers.join(', ')}</span>
            )}
          </div>
        </div>
        {cleaned.headers.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">{cleaned.headers.map((h, i) => <th key={i} className="p-2.5">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cleaned.rows.slice(0, 50).map((r, ri) => (
                  <tr key={ri}>{cleaned.headers.map((_, ci) => <td key={ci} className="p-2.5">{r[ci] ?? ''}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch09FilesPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b9-826': return <FileBatchRenamerTool {...props} />;
    case 'b9-827': return <FileExtensionChangerTool {...props} />;
    case 'b9-828': return <FileOrganisationPlannerTool {...props} />;
    case 'b9-829': return <DuplicateFileFinderTool {...props} />;
    case 'b9-830': return <FileSizeAnalyserTool {...props} />;
    case 'b9-831': return <FolderSizeAnalyserTool {...props} />;
    case 'b9-832': return <FileTypeIdentifierTool {...props} />;
    case 'b9-833': return <FileHeaderInspectorTool {...props} />;
    case 'b9-834': return <FileSplitterTool {...props} />;
    case 'b9-835': return <FileJoinerTool {...props} />;
    case 'b9-836': return <BinaryFileComparatorTool {...props} />;
    case 'b9-837': return <CsvDataCleanerTool {...props} />;
    default: return null;
  }
}
