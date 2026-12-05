import React, {useEffect, useMemo, useState} from 'react';
import JSZip from 'jszip';
import {diffLines} from 'diff';
import {ConfirmDialog} from '../../components/ui/ConfirmDialog';
import {ToolShell} from '../../components/ui/ToolShell';
import {
  STORE_NAMES,
  dbClearStore,
  dbDelete,
  dbGetAll,
  dbPut,
  type StoreName,
} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {
  downloadBlob,
  downloadText,
  formatBytes,
  getTrackedObjectUrls,
  releaseTrackedObjectUrls,
  type ToolComponentProps,
  type TrackedObjectUrlEntry,
} from '../../utils/toolHelpers';
import {
  EXTENSION_DATABASE,
  UNIT_FACTORS,
  analyzeFilenameOrPath,
  categorizeFilename,
  computeBufferDigest,
  convertFileSizeUnits,
  exportFileListingText,
  findExactDuplicates,
  generateRenamedPreview,
  identifyExtension,
  identifyFileMagicSignature,
  joinChunksWithManifest,
  sanitizeArchiveEntryPath,
  splitBytesIntoChunks,
  validateSelectiveBackupBundle,
  type ChunkManifest,
  type StorageUnit,
} from './fileEngines';

function makeFileRecordId(prefix: string): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return `${prefix}_${Date.now()}_${arr[0].toString(36)}`;
}

async function readFileBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

// 376. File Information Viewer
const FileInfoViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [info, setInfo] = useState<{
    name: string;
    extension: string;
    mime: string;
    size: number;
    lastModified: string;
    classification: string;
  } | null>(null);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const sample = new Uint8Array(await f.slice(0, 512).arrayBuffer());
    let classification = 'Empty (0 bytes)';
    if (f.size > 0) {
      let hasControl = false;
      for (let i = 0; i < sample.length; i++) {
        const b = sample[i];
        if (b === 0 || (b < 32 && b !== 9 && b !== 10 && b !== 13)) {
          hasControl = true;
          break;
        }
      }
      classification = hasControl ? 'Binary Data' : 'UTF-8 / Printable Text';
    }
    const dot = f.name.lastIndexOf('.');
    setInfo({
      name: f.name,
      extension: dot > 0 ? f.name.slice(dot + 1) : '(none)',
      mime: f.type || 'Unavailable / Browser Unassigned',
      size: f.size,
      lastModified: f.lastModified ? new Date(f.lastModified).toISOString() : 'Unavailable',
      classification,
    });
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" onChange={onPick} className="block" />
        {info && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono">
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">Filename: <strong>{info.name}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Extension: <strong>{info.extension}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Declared MIME: <strong>{info.mime}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Size: <strong>{formatBytes(info.size)} ({info.size.toLocaleString()} B)</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Modified (ISO): <strong>{info.lastModified}</strong></div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Content Kind: <strong>{info.classification}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 377. File Size Converter
const FileSizeConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState(1);
  const [unit, setUnit] = useState<StorageUnit>('GiB');
  const converted = useMemo(() => convertFileSizeUnits(val, unit), [val, unit]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <input type="number" min={0} step="any" value={val} onChange={(e) => setVal(Number(e.target.value))} className="w-40 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={unit} onChange={(e) => setUnit(e.target.value as StorageUnit)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            {(Object.keys(UNIT_FACTORS) as StorageUnit[]).map((u) => (
              <option key={u} value={u}>{UNIT_FACTORS[u].label}</option>
            ))}
          </select>
        </div>
        {!converted ? <div className="text-rose-600">Enter a non-negative finite number.</div> : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <div className="font-bold text-slate-600 dark:text-slate-300">Decimal SI Units (Base 1000)</div>
              {(['B', 'KB', 'MB', 'GB', 'TB'] as StorageUnit[]).map((u) => (
                <div key={u} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between font-mono">
                  <span>{u}</span><strong>{converted[u]}</strong>
                </div>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="font-bold text-slate-600 dark:text-slate-300">Binary IEC Units (Base 1024)</div>
              {(['KiB', 'MiB', 'GiB', 'TiB'] as StorageUnit[]).map((u) => (
                <div key={u} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between font-mono">
                  <span>{u}</span><strong>{converted[u]}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 378. File Size Calculator
const FileSizeCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<Array<{name: string; size: number}>>([]);
  const stats = useMemo(() => {
    if (!files.length) return null;
    let total = 0;
    let largest = files[0];
    let smallest = files[0];
    let emptyCount = 0;
    for (const f of files) {
      total += f.size;
      if (f.size === 0) emptyCount++;
      if (f.size > largest.size) largest = f;
      if (f.size < smallest.size) smallest = f;
    }
    return {count: files.length, total, avg: total / files.length, largest, smallest, emptyCount};
  }, [files]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input
          type="file"
          multiple
          onChange={(e) => setFiles(Array.from(e.target.files || []).map((f) => ({name: f.name, size: f.size})))}
          className="block"
        />
        {stats && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Count: <strong>{stats.count}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Total: <strong>{formatBytes(stats.total)} ({stats.total.toLocaleString()} B)</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Average: <strong>{formatBytes(Math.round(stats.avg))}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Empty (0 B): <strong>{stats.emptyCount}</strong></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Largest: <strong>{stats.largest.name}</strong> ({formatBytes(stats.largest.size)})</div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Smallest: <strong>{stats.smallest.name}</strong> ({formatBytes(stats.smallest.size)})</div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 379. File Extension Identifier
const FileExtensionIdentifierTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [extInput, setExtInput] = useState('.ts');
  const exact = useMemo(() => identifyExtension(extInput), [extInput]);
  const filtered = useMemo(() => {
    const q = extInput.trim().replace(/^\./, '').toLowerCase();
    if (!q) return EXTENSION_DATABASE;
    return EXTENSION_DATABASE.filter((e) => e.ext.includes(q) || e.likelyType.toLowerCase().includes(q));
  }, [extInput]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="text" value={extInput} onChange={(e) => setExtInput(e.target.value)} placeholder="Enter extension (e.g. .pdf, .ts, .dat)" className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {exact && (
          <div className={`p-3 rounded-lg border ${exact.ambiguous ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800' : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800'}`}>
            <div className="font-bold font-mono">.{exact.ext} — {exact.likelyType}</div>
            <div className="mt-1 font-mono">MIME: {exact.mime}</div>
            <div className="mt-1">Typical Apps: {exact.apps}</div>
            {exact.ambiguous && <div className="mt-1 font-semibold text-amber-800 dark:text-amber-300">Ambiguity Note: {exact.ambiguousNote}</div>}
          </div>
        )}
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
          {filtered.map((item) => (
            <button key={item.ext} type="button" onClick={() => setExtInput(`.${item.ext}`)} className="w-full p-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex justify-between items-center gap-2">
              <span className="font-mono font-bold">.{item.ext}</span>
              <span className="flex-1 truncate">{item.likelyType}</span>
              {item.ambiguous && <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-[10px]">Ambiguous</span>}
            </button>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 380. File Signature Identifier
const FileSignatureIdentifierTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [res, setRes] = useState<ReturnType<typeof identifyFileMagicSignature> & {name: string; size: number} | null>(null);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const head = new Uint8Array(await f.slice(0, 512).arrayBuffer());
    setRes({...identifyFileMagicSignature(head, f.name), name: f.name, size: f.size});
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" onChange={onFile} className="block" />
        {res && (
          <div className="space-y-3 font-mono">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">File: <strong>{res.name}</strong> ({formatBytes(res.size)})</div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Detected Format: <strong>{res.detectedFormat}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">MIME / Category: <strong>{res.detectedMime} ({res.category})</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                Extension Check: <strong className={res.extensionMatches === 'mismatch' ? 'text-rose-600' : res.extensionMatches === 'match' ? 'text-emerald-600' : ''}>{res.extensionMatches.toUpperCase()}</strong>
              </div>
            </div>
            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">Leading Hex Bytes: <strong>{res.hexHeader}</strong></div>
            <div className={`p-3 rounded-lg font-sans ${res.extensionMatches === 'mismatch' ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800' : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800'}`}>
              {res.note}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 381. File Hash Calculator
const FileHashCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [hashes, setHashes] = useState<{name: string; size: number; sha256: string; sha384: string; sha512: string} | null>(null);
  const [expected, setExpected] = useState('');
  const [computing, setComputing] = useState(false);

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setComputing(true);
    const bytes = await readFileBytes(f);
    const [sha256, sha384, sha512] = await Promise.all([
      computeBufferDigest(bytes, 'SHA-256'),
      computeBufferDigest(bytes, 'SHA-384'),
      computeBufferDigest(bytes, 'SHA-512'),
    ]);
    setHashes({name: f.name, size: f.size, sha256, sha384, sha512});
    setComputing(false);
  };

  const normExp = expected.trim().toLowerCase();
  const matchesExpected = hashes && normExp
    ? [hashes.sha256, hashes.sha384, hashes.sha512].some((h) => h === normExp)
    : null;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" onChange={onFile} className="block" />
        <input type="text" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="Optional: paste expected SHA-256 / SHA-384 / SHA-512 checksum to verify..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {computing && <div>Computing cryptographic digests via Web Crypto...</div>}
        {hashes && (
          <div className="space-y-2 font-mono">
            <div className="text-slate-500">{hashes.name} · {formatBytes(hashes.size)}</div>
            {matchesExpected !== null && (
              <div className={`p-2.5 rounded font-sans font-bold ${matchesExpected ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'}`}>
                {matchesExpected ? 'Verified: Expected checksum matches computed digest!' : 'Mismatch: Expected checksum does not match any computed digest.'}
              </div>
            )}
            {([['SHA-256', hashes.sha256], ['SHA-384', hashes.sha384], ['SHA-512', hashes.sha512]] as const).map(([label, val]) => (
              <div key={label} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex justify-between items-center">
                  <strong>{label}</strong>
                  <button type="button" onClick={() => navigator.clipboard?.writeText(val)} className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-sans">Copy</button>
                </div>
                <div className="break-all select-all">{val}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 382. File Duplicate Finder
const FileDuplicateFinderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [scanning, setScanning] = useState(false);
  const [fileCount, setFileCount] = useState(0);
  const [groups, setGroups] = useState<Array<{size: number; sha256: string; files: Array<{id: string; name: string; size: number}>}>>([]);

  const onFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (!picked.length) return;
    setScanning(true);
    setFileCount(picked.length);
    const loaded = await Promise.all(
      picked.map(async (f, i) => ({
        id: `${i}_${f.name}`,
        name: f.webkitRelativePath || f.name,
        size: f.size,
        bytes: await readFileBytes(f),
      }))
    );
    const dup = await findExactDuplicates(loaded);
    setGroups(dup.map((g) => ({size: g.size, sha256: g.sha256, files: g.files.map((x) => ({id: x.id, name: x.name, size: x.size}))})));
    setScanning(false);
  };

  const wastedBytes = groups.reduce((s, g) => s + g.size * (g.files.length - 1), 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="text-slate-500">Groups exact duplicates using byte size pre-filtering + SHA-256 verification. Browser tools never auto-delete local disk files.</div>
        <input type="file" multiple onChange={onFiles} className="block" />
        {scanning && <div>Hashing candidate files...</div>}
        {fileCount > 0 && !scanning && (
          <div className="space-y-3">
            <div className="font-mono">Scanned <strong>{fileCount}</strong> files · Found <strong>{groups.length}</strong> duplicate group(s) · Reclaimable space: <strong>{formatBytes(wastedBytes)}</strong></div>
            {groups.length === 0 ? (
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-emerald-600 font-semibold">No byte-identical duplicates found.</div>
            ) : (
              groups.map((g) => (
                <div key={g.sha256} className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 space-y-1 font-mono">
                  <div className="font-bold">{g.files.length} identical copies · {formatBytes(g.size)} each · SHA-256: {g.sha256.slice(0, 16)}…</div>
                  {g.files.map((f) => <div key={f.id}>• {f.name}</div>)}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 383. File Comparison Tool
const FileComparisonTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fileA, setFileA] = useState<{name: string; bytes: Uint8Array} | null>(null);
  const [fileB, setFileB] = useState<{name: string; bytes: Uint8Array} | null>(null);
  const [report, setReport] = useState<{
    identical: boolean;
    shaA: string;
    shaB: string;
    isText: boolean;
    firstDiffOffset: number | null;
    lines?: Array<{added?: boolean; removed?: boolean; value: string}>;
  } | null>(null);

  const runCompare = async () => {
    if (!fileA || !fileB) return;
    const [shaA, shaB] = await Promise.all([computeBufferDigest(fileA.bytes, 'SHA-256'), computeBufferDigest(fileB.bytes, 'SHA-256')]);
    const identical = shaA === shaB;
    let firstDiffOffset: number | null = null;
    const minLen = Math.min(fileA.bytes.length, fileB.bytes.length);
    for (let i = 0; i < minLen; i++) {
      if (fileA.bytes[i] !== fileB.bytes[i]) {
        firstDiffOffset = i;
        break;
      }
    }
    if (firstDiffOffset === null && fileA.bytes.length !== fileB.bytes.length) firstDiffOffset = minLen;

    const looksText = (b: Uint8Array) => !b.slice(0, 512).some((x) => x === 0 || (x < 32 && x !== 9 && x !== 10 && x !== 13));
    const isText = looksText(fileA.bytes) && looksText(fileB.bytes);
    const lines = isText
      ? diffLines(new TextDecoder().decode(fileA.bytes), new TextDecoder().decode(fileB.bytes))
      : undefined;

    setReport({identical, shaA, shaB, isText, firstDiffOffset, lines});
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1"><span className="font-semibold block">File A</span><input type="file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFileA({name: f.name, bytes: await readFileBytes(f)}); }} /></label>
          <label className="space-y-1"><span className="font-semibold block">File B</span><input type="file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setFileB({name: f.name, bytes: await readFileBytes(f)}); }} /></label>
        </div>
        <button type="button" disabled={!fileA || !fileB} onClick={runCompare} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">Compare Files</button>
        {report && fileA && fileB && (
          <div className="space-y-3 font-mono">
            <div className={`p-3 rounded-lg border font-sans font-bold ${report.identical ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
              {report.identical ? 'Files are byte-for-byte identical.' : `Files differ (first difference at byte offset ${report.firstDiffOffset ?? 0}).`}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">{fileA.name} ({formatBytes(fileA.bytes.length)})<br />SHA-256: {report.shaA.slice(0, 24)}…</div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">{fileB.name} ({formatBytes(fileB.bytes.length)})<br />SHA-256: {report.shaB.slice(0, 24)}…</div>
            </div>
            {report.lines && (
              <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 max-h-72 overflow-auto whitespace-pre-wrap">
                {report.lines.map((part, i) => (
                  <span key={i} className={part.added ? 'bg-emerald-200/60 dark:bg-emerald-900/50 block' : part.removed ? 'bg-rose-200/60 dark:bg-rose-900/50 block' : ''}>
                    {part.added ? '+ ' : part.removed ? '- ' : '  '}{part.value}
                  </span>
                ))}
              </pre>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 384. File Type Converter
const FileTypeConverterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [picked, setPicked] = useState<File | null>(null);
  const [targetFmt, setTargetFmt] = useState('');
  const [status, setStatus] = useState('');

  const availableTargets = useMemo(() => {
    if (!picked) return [] as Array<{value: string; label: string}>;
    const ext = picked.name.split('.').pop()?.toLowerCase() || '';
    if (picked.type.startsWith('image/') && ext !== 'svg') {
      return [
        {value: 'image/png', label: 'PNG Image (.png)'},
        {value: 'image/jpeg', label: 'JPEG Image (.jpg)'},
        {value: 'image/webp', label: 'WebP Image (.webp)'},
      ];
    }
    if (ext === 'json') return [{value: 'csv', label: 'CSV Table (.csv)'}, {value: 'txt', label: 'Plain Text (.txt)'}];
    if (ext === 'csv') return [{value: 'json', label: 'JSON Array (.json)'}, {value: 'txt', label: 'Plain Text (.txt)'}];
    if (ext === 'md' || ext === 'txt') return [{value: 'html', label: 'HTML Document (.html)'}, {value: 'txt', label: 'Plain Text (.txt)'}];
    return [];
  }, [picked]);

  const convertNow = async () => {
    if (!picked || !targetFmt) return;
    setStatus('');
    const baseName = picked.name.replace(/\.[^.]+$/, '') || 'converted';
    try {
      if (targetFmt.startsWith('image/')) {
        const url = URL.createObjectURL(picked);
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Failed to decode image in browser.'));
          el.src = url;
        });
        URL.revokeObjectURL(url);
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable.');
        if (targetFmt === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0);
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, targetFmt, 0.92));
        if (!blob) throw new Error('Image encoding failed.');
        const ext = targetFmt.split('/')[1] === 'jpeg' ? 'jpg' : targetFmt.split('/')[1];
        downloadBlob(blob, `${baseName}.${ext}`);
        setStatus(`Converted image to ${baseName}.${ext}`);
        return;
      }

      const text = await picked.text();
      if (targetFmt === 'txt') {
        downloadText(text, `${baseName}.txt`);
        setStatus(`Exported ${baseName}.txt`);
      } else if (targetFmt === 'html') {
        const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        downloadText(`<!doctype html><html><meta charset="utf-8"><title>${baseName}</title><body><pre>${escaped}</pre></body></html>`, `${baseName}.html`, 'text/html');
        setStatus(`Exported ${baseName}.html`);
      } else if (targetFmt === 'csv') {
        const arr = JSON.parse(text);
        if (!Array.isArray(arr) || arr.length === 0 || typeof arr[0] !== 'object') throw new Error('JSON must be a non-empty array of objects for CSV conversion.');
        const cols = Array.from(new Set(arr.flatMap((row) => Object.keys(row as Record<string, unknown>))));
        const esc = (v: unknown) => {
          const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
          return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        const lines = [cols.join(','), ...arr.map((r) => cols.map((c) => esc((r as Record<string, unknown>)[c])).join(','))];
        downloadText(lines.join('\n'), `${baseName}.csv`, 'text/csv');
        setStatus(`Converted JSON array (${arr.length} rows) to ${baseName}.csv`);
      } else if (targetFmt === 'json') {
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) throw new Error('CSV must include header row and at least one data row.');
        const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
        const rows = lines.slice(1).map((line) => {
          const vals = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
          const obj: Record<string, string> = {};
          headers.forEach((h, i) => { obj[h] = vals[i] ?? ''; });
          return obj;
        });
        downloadText(JSON.stringify(rows, null, 2), `${baseName}.json`, 'application/json');
        setStatus(`Converted CSV (${rows.length} rows) to ${baseName}.json`);
      }
    } catch (err) {
      setStatus(err instanceof Error ? `Error: ${err.message}` : 'Conversion failed.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="text-slate-500">Supports genuine client-side conversions only: raster images (PNG/JPEG/WebP), JSON↔CSV tables, and TXT/MD→HTML. Proprietary formats (DOCX, RAW video, etc.) are never faked.</div>
        <input type="file" onChange={(e) => { const f = e.target.files?.[0] || null; setPicked(f); setTargetFmt(''); setStatus(''); }} className="block" />
        {picked && availableTargets.length === 0 && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200">
            No safe client-side conversion available for <strong>{picked.name}</strong> ({picked.type || 'unknown MIME'}).
          </div>
        )}
        {availableTargets.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <select value={targetFmt || availableTargets[0].value} onChange={(e) => setTargetFmt(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {availableTargets.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <button type="button" onClick={() => { if (!targetFmt) setTargetFmt(availableTargets[0].value); convertNow(); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
              Convert & Download
            </button>
          </div>
        )}
        {status && <div className="font-mono text-slate-700 dark:text-slate-200">{status}</div>}
      </div>
    </ToolShell>
  );
};

// 385. File Splitter
const FileSplitterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'chunkSize' | 'chunkCount'>('chunkSize');
  const [sizeKb, setSizeKb] = useState(256);
  const [chunkCount, setChunkCount] = useState(4);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{manifest: ChunkManifest; chunks: Array<{name: string; bytes: Uint8Array}>} | null>(null);

  const runSplit = async () => {
    if (!file) return;
    setError('');
    setResult(null);
    const bytes = await readFileBytes(file);
    const val = mode === 'chunkSize' ? Math.max(1, Math.round(sizeKb * 1024)) : chunkCount;
    const res = await splitBytesIntoChunks(bytes, file.name, mode, val);
    if (!res.ok || !res.manifest || !res.chunks) {
      setError(res.error || 'Split failed.');
      return;
    }
    setResult({manifest: res.manifest, chunks: res.chunks});
  };

  const downloadBundleZip = async () => {
    if (!result) return;
    const zip = new JSZip();
    zip.file(`${result.manifest.originalName}.manifest.json`, JSON.stringify(result.manifest, null, 2));
    result.chunks.forEach((c) => zip.file(c.name, c.bytes));
    const blob = await zip.generateAsync({type: 'blob'});
    downloadBlob(blob, `${result.manifest.originalName}-chunks.zip`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" onChange={(e) => { setFile(e.target.files?.[0] || null); setResult(null); }} className="block" />
        <div className="flex flex-wrap gap-2 items-center">
          <select value={mode} onChange={(e) => setMode(e.target.value as 'chunkSize' | 'chunkCount')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="chunkSize">By Chunk Size (KB)</option>
            <option value="chunkCount">By Number of Parts</option>
          </select>
          {mode === 'chunkSize' ? (
            <input type="number" min={1} value={sizeKb} onChange={(e) => setSizeKb(Number(e.target.value))} className="w-32 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          ) : (
            <input type="number" min={1} max={200} value={chunkCount} onChange={(e) => setChunkCount(Number(e.target.value))} className="w-32 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          )}
          <button type="button" disabled={!file} onClick={runSplit} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">Split File</button>
        </div>
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{error}</div>}
        {result && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => downloadText(JSON.stringify(result.manifest, null, 2), `${result.manifest.originalName}.manifest.json`, 'application/json')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
                Download Manifest JSON
              </button>
              <button type="button" onClick={downloadBundleZip} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">
                Download All Parts + Manifest (.zip)
              </button>
            </div>
            <div className="space-y-1 font-mono max-h-60 overflow-y-auto">
              {result.chunks.map((c) => (
                <div key={c.name} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <span>{c.name} ({formatBytes(c.bytes.length)})</span>
                  <button type="button" onClick={() => downloadBlob(new Blob([new Uint8Array(c.bytes)]), c.name)} className="px-2 py-0.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-sans">Download</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 386. File Joiner
const FileJoinerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [manifestText, setManifestText] = useState('');
  const [chunkFiles, setChunkFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const joinNow = async () => {
    setError('');
    setSuccess('');
    try {
      const provided = await Promise.all(chunkFiles.map(async (f) => ({name: f.name, bytes: await readFileBytes(f)})));
      const res = await joinChunksWithManifest(manifestText, provided);
      if (!res.ok || !res.bytes || !res.outputName) {
        setError(res.error || 'Join failed.');
        return;
      }
      downloadBlob(new Blob([new Uint8Array(res.bytes)]), res.outputName);
      setSuccess(`Verified SHA-256 (${res.sha256?.slice(0, 16)}…) and reassembled ${res.outputName} (${formatBytes(res.bytes.length)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join chunks.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="font-semibold block">1. Select .manifest.json</span>
            <input type="file" accept=".json" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setManifestText(await f.text()); }} />
          </label>
          <label className="space-y-1">
            <span className="font-semibold block">2. Select all .partXXX chunk files</span>
            <input type="file" multiple onChange={(e) => setChunkFiles(Array.from(e.target.files || []))} />
          </label>
        </div>
        <button type="button" disabled={!manifestText || chunkFiles.length === 0} onClick={joinNow} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
          Verify & Join Chunks ({chunkFiles.length} parts)
        </button>
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{error}</div>}
        {success && <div className="p-3 rounded-lg bg-emerald-50 text-emerald-700 font-mono">{success}</div>}
      </div>
    </ToolShell>
  );
};

// 387. ZIP Archive Creator
const ZipArchiveCreatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [archiveName, setArchiveName] = useState('archive.zip');
  const [level, setLevel] = useState(6);
  const [busy, setBusy] = useState(false);

  const createZip = async () => {
    if (!files.length) return;
    setBusy(true);
    try {
      const zip = new JSZip();
      for (const f of files) {
        const rel = f.webkitRelativePath || f.name;
        const safe = sanitizeArchiveEntryPath(rel);
        const pathInZip = safe.safe ? safe.normalizedPath : f.name;
        zip.file(pathInZip, await f.arrayBuffer());
      }
      const blob = await zip.generateAsync({
        type: 'blob',
        compression: level === 0 ? 'STORE' : 'DEFLATE',
        compressionOptions: {level},
      });
      const outName = archiveName.trim().toLowerCase().endsWith('.zip') ? archiveName.trim() : `${archiveName.trim() || 'archive'}.zip`;
      downloadBlob(blob, outName);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1"><span className="font-semibold block">Add Files</span><input type="file" multiple onChange={(e) => setFiles((p) => [...p, ...Array.from(e.target.files || [])])} /></label>
          <label className="space-y-1"><span className="font-semibold block">Or Add Folder</span><input type="file" multiple {...({webkitdirectory: ''} as Record<string, string>)} onChange={(e) => setFiles((p) => [...p, ...Array.from(e.target.files || [])])} /></label>
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          <input type="text" value={archiveName} onChange={(e) => setArchiveName(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <label className="flex items-center gap-2 font-mono">DEFLATE Level ({level}):<input type="range" min={0} max={9} value={level} onChange={(e) => setLevel(Number(e.target.value))} /></label>
          <button type="button" disabled={!files.length || busy} onClick={createZip} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
            {busy ? 'Compressing...' : `Build ZIP (${files.length} files)`}
          </button>
          {files.length > 0 && <button type="button" onClick={() => setFiles([])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Clear</button>}
        </div>
      </div>
    </ToolShell>
  );
};

// 388. ZIP Archive Extractor
const ZipArchiveExtractorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [zipObj, setZipObj] = useState<JSZip | null>(null);
  const [entries, setEntries] = useState<Array<{rawName: string; safe: boolean; normalized: string; reason?: string; dir: boolean}>>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const loadZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError('');
    setStatus('');
    setZipObj(null);
    setEntries([]);
    setSelected({});
    try {
      const loaded = await JSZip.loadAsync(await f.arrayBuffer());
      const rows = Object.values(loaded.files).map((entry) => {
        const chk = sanitizeArchiveEntryPath(entry.name);
        return {rawName: entry.name, safe: chk.safe, normalized: chk.normalizedPath, reason: chk.reason, dir: entry.dir};
      });
      const initSel: Record<string, boolean> = {};
      rows.forEach((r) => {
        if (r.safe && !r.dir) initSel[r.rawName] = true;
      });
      setZipObj(loaded);
      setEntries(rows);
      setSelected(initSel);
    } catch {
      setError('Invalid, corrupted, or encrypted ZIP archive (cannot parse central directory).');
    }
  };

  const extractOne = async (rawName: string, normalized: string) => {
    if (!zipObj) return;
    const entry = zipObj.file(rawName);
    if (!entry) return;
    const blob = await entry.async('blob');
    const safeFilename = normalized.split('/').pop() || 'extracted-file';
    downloadBlob(blob, safeFilename);
  };

  const extractBatch = async (targets: Array<{rawName: string; normalized: string}>) => {
    if (!zipObj || !targets.length) return;
    if (targets.length === 1) {
      await extractOne(targets[0].rawName, targets[0].normalized);
      setStatus(`Extracted 1 file (${targets[0].normalized}).`);
      return;
    }
    const outZip = new JSZip();
    for (const t of targets) {
      const entry = zipObj.file(t.rawName);
      if (!entry) continue;
      const bytes = await entry.async('uint8array');
      outZip.file(t.normalized, bytes);
    }
    const blob = await outZip.generateAsync({type: 'blob'});
    downloadBlob(blob, 'extracted-safe-files.zip');
    setStatus(`Extracted ${targets.length} safe files as extracted-safe-files.zip.`);
  };

  const safeFiles = entries.filter((e) => e.safe && !e.dir);
  const selectedSafe = safeFiles.filter((e) => selected[e.rawName]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="text-slate-500">Validates every archive entry against path-traversal attacks (<code>../</code>, backslashes, drive prefixes, and absolute paths) before extraction.</div>
        <input type="file" accept=".zip" onChange={loadZip} className="block" />
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{error}</div>}
        {status && <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-700 font-medium">{status}</div>}
        {entries.length > 0 && (
          <>
            <div className="flex flex-wrap gap-2 items-center">
              <button
                type="button"
                onClick={() => {
                  const next: Record<string, boolean> = {};
                  safeFiles.forEach((f) => { next[f.rawName] = true; });
                  setSelected(next);
                }}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
              >
                Select All Safe ({safeFiles.length})
              </button>
              <button type="button" onClick={() => setSelected({})} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">
                Select None
              </button>
              <button
                type="button"
                disabled={selectedSafe.length === 0}
                onClick={() => void extractBatch(selectedSafe)}
                className="px-3 py-1 rounded bg-blue-600 text-white font-semibold disabled:opacity-50"
              >
                Extract Selected ({selectedSafe.length})
              </button>
              <button
                type="button"
                disabled={safeFiles.length === 0}
                onClick={() => void extractBatch(safeFiles)}
                className="px-3 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold disabled:opacity-50"
              >
                Extract All Safe Files ({safeFiles.length})
              </button>
            </div>
            <div className="space-y-1.5 font-mono max-h-80 overflow-y-auto">
              {entries.map((ent) => (
                <div key={ent.rawName} className={`p-2 rounded border flex flex-wrap justify-between items-center gap-2 ${ent.safe ? 'border-slate-200 dark:border-slate-800' : 'border-rose-300 bg-rose-50 dark:bg-rose-950/30'}`}>
                  <div className="flex items-start gap-2 min-w-0">
                    {ent.safe && !ent.dir && (
                      <input
                        type="checkbox"
                        checked={!!selected[ent.rawName]}
                        onChange={(e) => setSelected((prev) => ({...prev, [ent.rawName]: e.target.checked}))}
                        className="mt-0.5"
                      />
                    )}
                    <div>
                      <span className="font-semibold break-all">{ent.rawName}</span>
                      {!ent.safe && <div className="text-rose-600 text-[11px]">Blocked Unsafe Path: {ent.reason}</div>}
                    </div>
                  </div>
                  {ent.safe && !ent.dir && (
                    <button type="button" onClick={() => extractOne(ent.rawName, ent.normalized)} className="px-2.5 py-1 rounded bg-blue-600 text-white font-sans font-semibold">
                      Extract
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// 389. Archive Content Viewer
const ArchiveContentViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rows, setRows] = useState<Array<{name: string; dir: boolean; compressedSize: number; uncompressedSize: number; safe: boolean; reason?: string}>>([]);
  const [error, setError] = useState('');

  const inspectZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError('');
    setRows([]);
    try {
      const zip = await JSZip.loadAsync(await f.arrayBuffer());
      const out = Object.values(zip.files).map((entry) => {
        const chk = sanitizeArchiveEntryPath(entry.name);
        const internal = entry as unknown as {_data?: {compressedSize?: number; uncompressedSize?: number}};
        return {
          name: entry.name,
          dir: entry.dir,
          compressedSize: Number(internal._data?.compressedSize ?? 0),
          uncompressedSize: Number(internal._data?.uncompressedSize ?? 0),
          safe: chk.safe,
          reason: chk.reason,
        };
      });
      setRows(out);
    } catch {
      setError('Unable to read ZIP structure (corrupted or unsupported archive).');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" accept=".zip" onChange={inspectZip} className="block" />
        {error && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{error}</div>}
        {rows.length > 0 && (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg max-h-96 overflow-y-auto">
            <table className="w-full text-left font-mono">
              <thead className="bg-slate-50 dark:bg-slate-950">
                <tr><th className="p-2">Entry Path</th><th className="p-2">Uncompressed</th><th className="p-2">Compressed</th><th className="p-2">Safety</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {rows.map((r) => (
                  <tr key={r.name}>
                    <td className="p-2 break-all">{r.name}</td>
                    <td className="p-2">{r.dir ? 'DIR' : formatBytes(r.uncompressedSize)}</td>
                    <td className="p-2">{r.dir ? '—' : formatBytes(r.compressedSize)}</td>
                    <td className={`p-2 ${r.safe ? 'text-emerald-600' : 'text-rose-600'}`}>{r.safe ? 'Safe' : r.reason}</td>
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

// 390. Folder Size Calculator
const FolderSizeCalculatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [summary, setSummary] = useState<{
    folderName: string;
    totalFiles: number;
    totalBytes: number;
    subfolderCount: number;
    largestFiles: Array<{path: string; size: number}>;
  } | null>(null);
  const [note, setNote] = useState('');

  const summarizeFileList = (list: Array<{path: string; size: number}>, folderName: string) => {
    const folders = new Set<string>();
    let totalBytes = 0;
    for (const item of list) {
      totalBytes += item.size;
      const parts = item.path.split('/');
      if (parts.length > 1) folders.add(parts.slice(0, -1).join('/'));
    }
    const largestFiles = [...list].sort((a, b) => b.size - a.size).slice(0, 10);
    setSummary({folderName, totalFiles: list.length, totalBytes, subfolderCount: folders.size, largestFiles});
  };

  const pickModernDir = async () => {
    setNote('');
    const win = window as unknown as {showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>};
    if (!win.showDirectoryPicker) {
      setNote('showDirectoryPicker() is unavailable in this browser; use the fallback folder/multi-file picker below.');
      return;
    }
    try {
      const rootHandle = await win.showDirectoryPicker();
      const collected: Array<{path: string; size: number}> = [];
      const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
        for await (const [name, handle] of (dir as unknown as AsyncIterable<[string, FileSystemHandle]>)) {
          if (handle.kind === 'file') {
            const f = await (handle as FileSystemFileHandle).getFile();
            collected.push({path: `${prefix}${name}`, size: f.size});
          } else if (handle.kind === 'directory') {
            await walk(handle as FileSystemDirectoryHandle, `${prefix}${name}/`);
          }
        }
      };
      await walk(rootHandle, '');
      summarizeFileList(collected, rootHandle.name);
    } catch {
      setNote('Folder selection cancelled or blocked.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center">
          <button type="button" onClick={pickModernDir} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Pick Folder (File System Access API)</button>
          <label className="space-x-2">
            <span>Fallback Directory Picker:</span>
            <input
              type="file"
              multiple
              {...({webkitdirectory: ''} as Record<string, string>)}
              onChange={(e) => {
                const list = Array.from(e.target.files || []).map((f) => ({path: f.webkitRelativePath || f.name, size: f.size}));
                if (list.length) summarizeFileList(list, list[0].path.split('/')[0] || 'Selected Files');
              }}
            />
          </label>
        </div>
        {note && <div className="text-amber-600">{note}</div>}
        {summary && (
          <div className="space-y-3 font-mono">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Folder: <strong>{summary.folderName}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Total Size: <strong>{formatBytes(summary.totalBytes)}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Files: <strong>{summary.totalFiles}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Folders: <strong>{summary.subfolderCount}</strong></div>
            </div>
            <div className="space-y-1">
              <div className="font-sans font-bold">Top Largest Files</div>
              {summary.largestFiles.map((lf) => (
                <div key={lf.path} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex justify-between">
                  <span className="truncate">{lf.path}</span><strong>{formatBytes(lf.size)}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 391. File Organiser
const FileOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [rules, setRules] = useState<Array<{id: string; pattern: string; category: string}>>([
    {id: 'r1', pattern: 'invoice', category: 'Finance'},
    {id: 'r2', pattern: 'screenshot', category: 'Screenshots'},
  ]);

  const plan = useMemo(() => {
    const activeRules = rules.filter((r) => r.pattern.trim()).map((r) => ({pattern: r.pattern.trim(), category: r.category.trim() || 'Custom'}));
    const grouped: Record<string, File[]> = {};
    for (const f of files) {
      const cat = categorizeFilename(f.name, f.type, activeRules);
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(f);
    }
    return grouped;
  }, [files, rules]);

  const exportOrganizedZip = async () => {
    const zip = new JSZip();
    Object.entries(plan).forEach(([cat, group]) => {
      group.forEach((f) => zip.file(`${cat}/${f.name}`, f));
    });
    const blob = await zip.generateAsync({type: 'blob'});
    downloadBlob(blob, 'organized-files.zip');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <input type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} />
          {files.length > 0 && (
            <button type="button" onClick={exportOrganizedZip} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Organized ZIP</button>
          )}
        </div>
        <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Custom Classification Rules (applied top-to-bottom before MIME/extension groups)</span>
            <button
              type="button"
              onClick={() => setRules((prev) => [...prev, {id: makeFileRecordId('rule'), pattern: '', category: ''}])}
              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium"
            >
              + Add Rule
            </button>
          </div>
          {rules.map((r) => (
            <div key={r.id} className="flex flex-wrap gap-2 items-center">
              <input
                type="text"
                value={r.pattern}
                onChange={(e) => setRules((prev) => prev.map((x) => (x.id === r.id ? {...x, pattern: e.target.value} : x)))}
                placeholder="Filename contains (e.g. receipt)"
                className="flex-1 min-w-[160px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <span>→</span>
              <input
                type="text"
                value={r.category}
                onChange={(e) => setRules((prev) => prev.map((x) => (x.id === r.id ? {...x, category: e.target.value} : x)))}
                placeholder="Target folder"
                className="flex-1 min-w-[140px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <button
                type="button"
                onClick={() => setRules((prev) => prev.filter((x) => x.id !== r.id))}
                className="px-2.5 py-1 rounded border border-rose-300 text-rose-600"
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        {Object.entries(plan).map(([cat, list]) => (
          <div key={cat} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-mono">
            <div className="font-bold">{cat}/ ({list.length})</div>
            <div className="text-slate-500 mt-1">{list.map((f) => f.name).join(', ')}</div>
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

// 392. File Renamer
const FileRenamerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [newName, setNewName] = useState('');
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');
  const [useSequence, setUseSequence] = useState(true);
  const [preserveExtension, setPreserveExtension] = useState(true);

  const preview = useMemo(() => {
    if (!files.length) return null;
    if (mode === 'single') {
      return generateRenamedPreview([files[0].name], {
        mode: 'single',
        singleIndex: 0,
        singleNewName: newName || files[0].name,
      });
    }
    return generateRenamedPreview(files.map((f) => f.name), {
      mode: 'batch',
      prefix,
      suffix,
      find,
      replace,
      useSequence,
      preserveExtension,
    });
  }, [files, mode, newName, prefix, suffix, find, replace, useSequence, preserveExtension]);

  const downloadRenamed = async () => {
    if (!files.length || !preview || preview.hasInvalid || preview.hasCollisions) return;
    if (mode === 'single' || files.length === 1) {
      downloadBlob(files[0], preview.rows[0].newName);
      return;
    }
    const zip = new JSZip();
    preview.rows.forEach((r, idx) => zip.file(r.newName, files[idx]));
    const blob = await zip.generateAsync({type: 'blob'});
    downloadBlob(blob, 'renamed-files.zip');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="text-slate-500">Web browsers never overwrite existing files silently on OS disk; this tool validates naming rules/collisions, previews all target names, and exports safe renamed copies.</div>
        <div className="flex flex-wrap gap-3 items-center">
          <input
            type="file"
            multiple
            onChange={(e) => {
              const list = Array.from(e.target.files || []);
              setFiles(list);
              if (list[0]) setNewName(list[0].name);
              if (list.length > 1) setMode('batch');
            }}
          />
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setMode('single')} className={`px-2.5 py-1 rounded ${mode === 'single' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Single File</button>
            <button type="button" onClick={() => setMode('batch')} className={`px-2.5 py-1 rounded ${mode === 'batch' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>Batch Pattern</button>
          </div>
        </div>
        {files.length > 0 && preview && (
          <div className="space-y-3">
            {mode === 'single' ? (
              <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input type="text" value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="Prefix" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <input type="text" value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="Suffix" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <input type="text" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find text" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                  <input type="text" value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="Replace with" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={useSequence} onChange={(e) => setUseSequence(e.target.checked)} />Add Sequence (_001)</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={preserveExtension} onChange={(e) => setPreserveExtension(e.target.checked)} />Preserve Extension</label>
                </div>
              </>
            )}
            {(preview.hasInvalid || preview.hasCollisions) && (
              <div className="p-2 rounded bg-rose-50 text-rose-700 font-semibold">Resolve duplicate or invalid target filenames before downloading.</div>
            )}
            <div className="space-y-1 font-mono max-h-52 overflow-y-auto">
              {preview.rows.map((r) => (
                <div key={r.index} className={`p-2 rounded border flex justify-between gap-2 ${r.collision || r.invalidReason ? 'border-rose-300 bg-rose-50 dark:bg-rose-950/20' : 'border-slate-200 dark:border-slate-800'}`}>
                  <span className="truncate">{r.originalName}</span>
                  <span>→</span>
                  <strong className="truncate">{r.newName}</strong>
                </div>
              ))}
            </div>
            <button type="button" disabled={preview.hasInvalid || preview.hasCollisions} onClick={() => void downloadRenamed()} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
              {mode === 'single' || files.length === 1 ? 'Download Renamed Copy' : `Download ${files.length} Renamed Files (ZIP)`}
            </button>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 393. Batch File Renamer
const BatchFileRenamerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');
  const [useDatePrefix, setUseDatePrefix] = useState(false);
  const [datePrefixValue, setDatePrefixValue] = useState(() => new Date().toISOString().slice(0, 10));
  const [useSequence, setUseSequence] = useState(true);
  const [preserveExtension, setPreserveExtension] = useState(true);

  const preview = useMemo(
    () =>
      generateRenamedPreview(files.map((f) => f.name), {
        mode: 'batch',
        prefix,
        suffix,
        find,
        replace,
        datePrefix: useDatePrefix ? datePrefixValue.trim() : '',
        useSequence,
        preserveExtension,
      }),
    [files, prefix, suffix, find, replace, useDatePrefix, datePrefixValue, useSequence, preserveExtension]
  );

  const exportZip = async () => {
    if (!files.length || preview.hasCollisions || preview.hasInvalid) return;
    const zip = new JSZip();
    preview.rows.forEach((r, idx) => zip.file(r.newName, files[idx]));
    const blob = await zip.generateAsync({type: 'blob'});
    downloadBlob(blob, 'batch-renamed-files.zip');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <input type="text" value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="Prefix" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="text" value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="Suffix" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="text" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find text" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="text" value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="Replace with" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div className="flex flex-wrap gap-4 items-center">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={useDatePrefix} onChange={(e) => setUseDatePrefix(e.target.checked)} />Add Date Prefix</label>
          {useDatePrefix && (
            <input type="date" value={datePrefixValue} onChange={(e) => setDatePrefixValue(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          )}
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={useSequence} onChange={(e) => setUseSequence(e.target.checked)} />Add Sequence (_001)</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={preserveExtension} onChange={(e) => setPreserveExtension(e.target.checked)} />Preserve Extension</label>
          <button type="button" disabled={!files.length || preview.hasCollisions || preview.hasInvalid} onClick={exportZip} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
            Export Renamed ZIP
          </button>
        </div>
        {(preview.hasCollisions || preview.hasInvalid) && (
          <div className="p-2.5 rounded bg-rose-50 text-rose-700 font-semibold">Collisions or invalid filenames detected — export blocked until resolved.</div>
        )}
        {preview.rows.length > 0 && (
          <div className="space-y-1 font-mono max-h-64 overflow-y-auto">
            {preview.rows.map((r) => (
              <div key={r.index} className={`p-2 rounded border flex justify-between gap-2 ${r.collision || r.invalidReason ? 'border-rose-300 bg-rose-50 dark:bg-rose-950/20' : 'border-slate-200 dark:border-slate-800'}`}>
                <span className="truncate">{r.originalName}</span>
                <span>→</span>
                <strong className="truncate">{r.newName}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 394. File Metadata Report
const FileMetadataReportTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const report = useMemo(() => {
    if (!files.length) return null;
    const extCounts: Record<string, number> = {};
    let totalBytes = 0;
    const sorted = [...files].sort((a, b) => b.size - a.size);
    for (const f of files) {
      totalBytes += f.size;
      const ext = f.name.includes('.') ? f.name.split('.').pop()!.toLowerCase() : '(none)';
      extCounts[ext] = (extCounts[ext] || 0) + 1;
    }
    return {
      generatedAt: new Date().toISOString(),
      fileCount: files.length,
      totalBytes,
      extCounts,
      largest: sorted[0].name,
      smallest: sorted[sorted.length - 1].name,
      items: files.map((f) => ({name: f.name, size: f.size, type: f.type || 'unknown', lastModified: f.lastModified ? new Date(f.lastModified).toISOString() : ''})),
    };
  }, [files]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <input type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} />
          {report && (
            <>
              <button type="button" onClick={() => downloadText(JSON.stringify(report, null, 2), 'file-metadata-report.json', 'application/json')} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Export JSON</button>
              <button type="button" onClick={() => downloadText(JSON.stringify(report, null, 2), 'file-metadata-report.txt')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export TXT</button>
            </>
          )}
        </div>
        {report && <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono max-h-80 overflow-auto">{JSON.stringify(report, null, 2)}</pre>}
      </div>
    </ToolShell>
  );
};

// 395. Storage Quota Analyser
const StorageQuotaAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [quotaInfo, setQuotaInfo] = useState<{usage: number; quota: number; persisted: boolean | null} | null>(null);
  const [error, setError] = useState('');

  const refresh = async () => {
    setError('');
    if (!navigator.storage?.estimate) {
      setError('navigator.storage.estimate() is unavailable in this browser.');
      return;
    }
    try {
      const est = await navigator.storage.estimate();
      const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : null;
      setQuotaInfo({usage: est.usage ?? 0, quota: est.quota ?? 0, persisted});
    } catch {
      setError('Failed to query browser storage quota.');
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const pct = quotaInfo && quotaInfo.quota > 0 ? Math.min(100, (quotaInfo.usage / quotaInfo.quota) * 100) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="text-slate-500">Measures origin storage allocated to EVERYTHING (IndexedDB / Cache Storage). This is NOT your phone or PC&apos;s total physical drive capacity.</div>
        <button type="button" onClick={refresh} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Refresh Quota Estimate</button>
        {error && <div className="text-rose-600">{error}</div>}
        {quotaInfo && (
          <div className="space-y-3 font-mono">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Used by Origin: <strong>{formatBytes(quotaInfo.usage)}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Available Remaining: <strong>{formatBytes(Math.max(0, quotaInfo.quota - quotaInfo.usage))}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Origin Quota: <strong>{formatBytes(quotaInfo.quota)}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Persistent Storage: <strong>{quotaInfo.persisted === null ? 'Unknown' : quotaInfo.persisted ? 'Granted' : 'Best-effort'}</strong></div>
            </div>
            <div className="w-full h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-blue-600" style={{width: `${Math.max(2, pct)}%`}} />
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 396. Local Download Manager (App-retained files in IndexedDB)
interface RetainedDownloadRecord {
  id: string;
  kind: 'b4_download_item';
  name: string;
  mime: string;
  size: number;
  savedAt: string;
  base64Data: string;
}

const LocalDownloadManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<RetainedDownloadRecord[]>([]);

  const reload = async () => {
    const all = await dbGetAll<RetainedDownloadRecord>('files');
    setItems(all.filter((x) => x.kind === 'b4_download_item').sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
  };

  useEffect(() => {
    reload();
  }, []);

  const saveSampleCopy = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) return;
    const bytes = await readFileBytes(f);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const rec: RetainedDownloadRecord = {
      id: makeFileRecordId('dl'),
      kind: 'b4_download_item',
      name: f.name,
      mime: f.type || 'application/octet-stream',
      size: f.size,
      savedAt: new Date().toISOString(),
      base64Data: btoa(bin),
    };
    await dbPut('files', rec);
    await reload();
  };

  const redownload = (rec: RetainedDownloadRecord) => {
    if (!rec.base64Data) return;
    const bin = atob(rec.base64Data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    downloadBlob(new Blob([bytes], {type: rec.mime}), rec.name, {skipLog: true});
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="text-slate-500">Automatically logs files generated in EVERYTHING plus any files manually retained here (copies up to 2 MB can be re-downloaded offline). Browsers cannot read or delete your OS &quot;Downloads&quot; folder.</div>
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <label className="space-x-2">
            <span className="font-semibold">Retain Copy in App Ledger:</span>
            <input type="file" onChange={saveSampleCopy} />
          </label>
          <button type="button" onClick={() => void reload()} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">Refresh Ledger</button>
        </div>
        {items.length === 0 ? (
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500">No download ledger items recorded yet. Export a file from any tool or add a copy above.</div>
        ) : (
          <div className="space-y-1.5 font-mono">
            {items.map((it) => (
              <div key={it.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong>{it.name}</strong> ({formatBytes(it.size)}) · {it.savedAt.slice(0, 19)}
                  {!it.base64Data && <span className="ml-2 text-slate-500">(metadata only, &gt;2 MB)</span>}
                </div>
                <div className="flex gap-2">
                  {it.base64Data && (
                    <button type="button" onClick={() => redownload(it)} className="px-2.5 py-1 rounded bg-blue-600 text-white font-sans font-semibold">Re-download</button>
                  )}
                  <button type="button" onClick={async () => { await dbDelete('files', it.id); await reload(); }} className="px-2.5 py-1 rounded border border-rose-300 text-rose-600 font-sans">Delete Entry</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 397. Temporary File Cleaner (App-internal temporary state, Cache Storage & Object URLs)
const TemporaryFileCleanerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tempRecords, setTempRecords] = useState<Array<{id: string; kind?: string}>>([]);
  const [cacheKeys, setCacheKeys] = useState<string[]>([]);
  const [objectUrls, setObjectUrls] = useState<TrackedObjectUrlEntry[]>([]);
  const [selectedTemp, setSelectedTemp] = useState<Record<string, boolean>>({});
  const [selectedCaches, setSelectedCaches] = useState<Record<string, boolean>>({});
  const [selectedUrls, setSelectedUrls] = useState<Record<string, boolean>>({});
  const [summary, setSummary] = useState('');

  const scan = async () => {
    const ts = await dbGetAll<{id: string; kind?: string}>('toolState');
    setTempRecords(ts);
    const tempSel: Record<string, boolean> = {};
    ts.forEach((r) => {
      tempSel[r.id] = (r.kind || '').startsWith('temp') || r.id.startsWith('temp_');
    });
    setSelectedTemp(tempSel);

    if ('caches' in window) {
      const keys = await caches.keys();
      setCacheKeys(keys);
      const cacheSel: Record<string, boolean> = {};
      keys.forEach((k) => { cacheSel[k] = true; });
      setSelectedCaches(cacheSel);
    } else {
      setCacheKeys([]);
      setSelectedCaches({});
    }

    const activeUrls = getTrackedObjectUrls();
    setObjectUrls(activeUrls);
    const urlSel: Record<string, boolean> = {};
    activeUrls.forEach((u) => { urlSel[u.url] = true; });
    setSelectedUrls(urlSel);
  };

  useEffect(() => {
    void scan();
  }, []);

  const clearSelected = async () => {
    const tempIds = tempRecords.filter((r) => selectedTemp[r.id]).map((r) => r.id);
    for (const id of tempIds) {
      await dbDelete('toolState', id);
    }

    let deletedCaches = 0;
    if ('caches' in window) {
      const targetCaches = cacheKeys.filter((k) => selectedCaches[k]);
      await Promise.all(
        targetCaches.map(async (k) => {
          if (await caches.delete(k)) deletedCaches++;
        })
      );
    }

    const targetUrls = objectUrls.filter((u) => selectedUrls[u.url]).map((u) => u.url);
    const releasedUrls = releaseTrackedObjectUrls(targetUrls);

    setSummary(
      `Cleanup complete: removed ${tempIds.length} app state record(s), ${deletedCaches} Cache Storage bucket(s), and released ${releasedUrls} blob object URL(s).`
    );
    await scan();
  };

  const releaseAllObjectUrls = async () => {
    const released = releaseTrackedObjectUrls(objectUrls.map((u) => u.url));
    setSummary(`Released ${released} active blob object URL(s) from memory.`);
    await scan();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="text-slate-500">Lists application-managed temporary/state records, Cache Storage buckets, and active blob object URLs in this origin. Never accesses OS temp folders or external apps.</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800">App State Records: <strong>{tempRecords.length}</strong></div>
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Cache Storage Buckets: <strong>{cacheKeys.length}</strong></div>
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800">Active Blob Object URLs: <strong>{objectUrls.length}</strong></div>
        </div>

        <div className="space-y-3">
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="font-semibold">App IndexedDB State Records ({tempRecords.length})</div>
            {tempRecords.length === 0 ? (
              <div className="text-slate-500">No app state records present.</div>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1 font-mono">
                {tempRecords.map((r) => (
                  <label key={r.id} className="flex items-center gap-2">
                    <input type="checkbox" checked={!!selectedTemp[r.id]} onChange={(e) => setSelectedTemp((p) => ({...p, [r.id]: e.target.checked}))} />
                    <span className="truncate">{r.id}</span>
                    {r.kind && <span className="text-slate-500">({r.kind})</span>}
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="font-semibold">Cache Storage Buckets ({cacheKeys.length})</div>
            {cacheKeys.length === 0 ? (
              <div className="text-slate-500">No Cache Storage buckets present.</div>
            ) : (
              <div className="max-h-28 overflow-y-auto space-y-1 font-mono">
                {cacheKeys.map((k) => (
                  <label key={k} className="flex items-center gap-2">
                    <input type="checkbox" checked={!!selectedCaches[k]} onChange={(e) => setSelectedCaches((p) => ({...p, [k]: e.target.checked}))} />
                    <span className="truncate">{k}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="font-semibold">Active Tracked Object URLs ({objectUrls.length})</div>
            {objectUrls.length === 0 ? (
              <div className="text-slate-500">No unreleased blob object URLs currently held.</div>
            ) : (
              <div className="max-h-28 overflow-y-auto space-y-1 font-mono">
                {objectUrls.map((u) => (
                  <label key={u.url} className="flex items-center gap-2">
                    <input type="checkbox" checked={!!selectedUrls[u.url]} onChange={(e) => setSelectedUrls((p) => ({...p, [u.url]: e.target.checked}))} />
                    <span className="truncate">{u.url}</span>
                    {typeof u.size === 'number' && <span className="text-slate-500">({formatBytes(u.size)})</span>}
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void clearSelected()} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold">
            Clear Selected Items
          </button>
          <button type="button" disabled={objectUrls.length === 0} onClick={() => void releaseAllObjectUrls()} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold disabled:opacity-50">
            Release All Unused Object URLs
          </button>
          <button type="button" onClick={() => void scan()} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
            Rescan
          </button>
        </div>
        {summary && <div className="p-2.5 rounded bg-emerald-50 text-emerald-700 font-mono">{summary}</div>}
      </div>
    </ToolShell>
  );
};

// 398. File List Exporter
const FileListExporterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [format, setFormat] = useState<'csv' | 'json' | 'txt'>('csv');
  const [cols, setCols] = useState<Array<'name' | 'extension' | 'size' | 'lastModified' | 'type'>>(['name', 'extension', 'size', 'lastModified']);

  const toggleCol = (c: 'name' | 'extension' | 'size' | 'lastModified' | 'type') => {
    setCols((p) => (p.includes(c) ? (p.length > 1 ? p.filter((x) => x !== c) : p) : [...p, c]));
  };

  const exportedText = useMemo(() => {
    const rows = files.map((f) => ({
      name: f.webkitRelativePath || f.name,
      extension: f.name.includes('.') ? f.name.split('.').pop()!.toLowerCase() : '',
      size: f.size,
      lastModified: f.lastModified,
      type: f.type || 'application/octet-stream',
    }));
    return exportFileListingText(rows, format, cols);
  }, [files, format, cols]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} />
        <div className="flex flex-wrap gap-3 items-center">
          <select value={format} onChange={(e) => setFormat(e.target.value as 'csv' | 'json' | 'txt')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value="csv">CSV</option><option value="json">JSON</option><option value="txt">TXT</option>
          </select>
          {(['name', 'extension', 'size', 'lastModified', 'type'] as const).map((c) => (
            <label key={c} className="flex items-center gap-1 font-mono"><input type="checkbox" checked={cols.includes(c)} onChange={() => toggleCol(c)} />{c}</label>
          ))}
          {files.length > 0 && (
            <button type="button" onClick={() => downloadText(exportedText, `file-list.${format}`)} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Download {format.toUpperCase()}</button>
          )}
        </div>
        {files.length > 0 && <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono max-h-64 overflow-auto">{exportedText}</pre>}
      </div>
    </ToolShell>
  );
};

// 399. File Path and Name Analyser
const FilePathAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('/Users/alex/Documents/2026-Q4_Report.final.pdf');
  const analysis = useMemo(() => analyzeFilenameOrPath(input), [input]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="text-slate-500">Pick a file (browsers expose filename only for privacy) or paste any full POSIX/Windows path below.</div>
        <input type="file" onChange={(e) => { const f = e.target.files?.[0]; if (f) setInput(f.webkitRelativePath || f.name); }} />
        <input type="text" value={input} onChange={(e) => setInput(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono">
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">Directory: <strong>{analysis.directory || '(none — filename only)'}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 break-all">Filename: <strong>{analysis.filename}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Base Name: <strong>{analysis.baseName}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Extension: <strong>{analysis.extension || '(none)'}</strong></div>
          <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Hidden Dotfile: <strong>{analysis.isHidden ? 'Yes' : 'No'}</strong></div>
        </div>
        {analysis.warnings.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 space-y-1">
            {analysis.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 400. File Backup Exporter
const FileBackupExporterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {settings, favorites, recentTools, updateSettings, setAllFavorites, setAllRecent, showToast} = useApp();
  const [incFavorites, setIncFavorites] = useState(true);
  const [incSettings, setIncSettings] = useState(true);
  const [incHistory, setIncHistory] = useState(true);
  const [incNotes, setIncNotes] = useState(true);
  const [incConfigs, setIncConfigs] = useState(true);
  const [incFiles, setIncFiles] = useState(true);
  const [incSensitive, setIncSensitive] = useState(false); // Explicitly opt-in, unchecked by default!
  const [exportFormat, setExportFormat] = useState<'json' | 'zip'>('json');
  const [pendingRestore, setPendingRestore] = useState<ReturnType<typeof validateSelectiveBackupBundle> extends infer _ ? unknown : never>(null);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const [restoreError, setRestoreError] = useState('');

  const exportBackup = async () => {
    const includedSections: string[] = [];
    const stores: Record<string, unknown[]> = {};
    if (incFavorites) includedSections.push('favorites');
    if (incSettings) includedSections.push('settings');
    if (incHistory) { includedSections.push('history'); stores.history = await dbGetAll('history'); }
    if (incNotes) { includedSections.push('notes'); stores.notes = await dbGetAll('notes'); }
    if (incConfigs) { includedSections.push('toolState'); stores.toolState = await dbGetAll('toolState'); }
    if (incFiles) { includedSections.push('files'); stores.files = await dbGetAll('files'); }
    if (incSensitive) {
      includedSections.push('vault', 'finance', 'health');
      stores.vault = await dbGetAll('vault');
      stores.finance = await dbGetAll('finance');
      stores.health = await dbGetAll('health');
    }

    const bundle = {
      app: 'EVERYTHING',
      schemaVersion: 1,
      backupType: 'selective',
      exportedAt: new Date().toISOString(),
      includedSections,
      ...(incFavorites ? {favorites, recentTools} : {}),
      ...(incSettings ? {settings} : {}),
      stores,
    };

    const jsonStr = JSON.stringify(bundle, null, 2);
    if (exportFormat === 'json') {
      downloadText(jsonStr, `everything-selective-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    } else {
      const zip = new JSZip();
      zip.file('everything-backup.json', jsonStr);
      const blob = await zip.generateAsync({type: 'blob'});
      downloadBlob(blob, `everything-selective-backup-${new Date().toISOString().slice(0, 10)}.zip`);
    }
    showToast('Selective backup exported.', 'success');
  };

  const handleRestorePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setRestoreError('');
    try {
      let jsonStr = '';
      if (f.name.toLowerCase().endsWith('.zip')) {
        const zip = await JSZip.loadAsync(await f.arrayBuffer());
        const entry = zip.file('everything-backup.json') || Object.values(zip.files).find((x) => !x.dir && x.name.endsWith('.json'));
        if (!entry) throw new Error('ZIP archive does not contain an EVERYTHING JSON backup.');
        jsonStr = await entry.async('string');
      } else {
        jsonStr = await f.text();
      }
      const parsed = JSON.parse(jsonStr);
      if (!validateSelectiveBackupBundle(parsed)) {
        throw new Error('Invalid or incompatible EVERYTHING selective backup schema.');
      }
      setPendingRestore(parsed);
      setConfirmRestoreOpen(true);
    } catch (err) {
      setRestoreError(err instanceof Error ? err.message : 'Failed to parse backup file.');
    }
  };

  const confirmRestore = async () => {
    setConfirmRestoreOpen(false);
    if (!validateSelectiveBackupBundle(pendingRestore)) return;
    if (pendingRestore.settings) updateSettings(pendingRestore.settings);
    if (pendingRestore.favorites) setAllFavorites(pendingRestore.favorites);
    if (pendingRestore.recentTools) setAllRecent(pendingRestore.recentTools);
    for (const [storeName, items] of Object.entries(pendingRestore.stores)) {
      if ((STORE_NAMES as readonly string[]).includes(storeName) && Array.isArray(items)) {
        await dbClearStore(storeName as StoreName);
        for (const item of items) {
          if (item && typeof item === 'object' && 'id' in item) {
            await dbPut(storeName as StoreName, item as {id: string});
          }
        }
      }
    }
    setPendingRestore(null);
    showToast('Selective backup restored.', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          <label className="flex items-center gap-2"><input type="checkbox" checked={incFavorites} onChange={(e) => setIncFavorites(e.target.checked)} />Favorites & Recents</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={incSettings} onChange={(e) => setIncSettings(e.target.checked)} />App Settings</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={incHistory} onChange={(e) => setIncHistory(e.target.checked)} />Tool Usage History</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={incNotes} onChange={(e) => setIncNotes(e.target.checked)} />Notes & Saved Entries</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={incConfigs} onChange={(e) => setIncConfigs(e.target.checked)} />Saved Tool Configs</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={incFiles} onChange={(e) => setIncFiles(e.target.checked)} />App-Retained Files</label>
        </div>

        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30">
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" checked={incSensitive} onChange={(e) => setIncSensitive(e.target.checked)} className="mt-0.5" />
            <span>
              <strong>Include Sensitive Vault, Finance & Health Data (Off by default)</strong> — Only enable this if storing the backup in a secure location.
            </span>
          </label>
        </div>

        <div className="flex flex-wrap gap-3 items-center">
          <select value={exportFormat} onChange={(e) => setExportFormat(e.target.value as 'json' | 'zip')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value="json">JSON (.json)</option>
            <option value="zip">ZIP Archive (.zip)</option>
          </select>
          <button type="button" onClick={exportBackup} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            Export Selective Backup
          </button>
          <label className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer">
            Import & Restore Backup (.json/.zip)
            <input type="file" accept=".json,.zip" onChange={handleRestorePick} className="hidden" />
          </label>
        </div>
        {restoreError && <div className="p-3 rounded-lg bg-rose-50 text-rose-700">{restoreError}</div>}

        <ConfirmDialog
          open={confirmRestoreOpen}
          danger
          title="Overwrite Existing App Sections?"
          description="Restoring this selective backup will overwrite the matching sections currently saved in EVERYTHING. Proceed?"
          confirmLabel="Restore Sections"
          onConfirm={confirmRestore}
          onCancel={() => { setConfirmRestoreOpen(false); setPendingRestore(null); }}
        />
      </div>
    </ToolShell>
  );
};

export function renderBatch04Suite15Tool(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b4-376': return <FileInfoViewerTool {...props} />;
    case 'b4-377': return <FileSizeConverterTool {...props} />;
    case 'b4-378': return <FileSizeCalculatorTool {...props} />;
    case 'b4-379': return <FileExtensionIdentifierTool {...props} />;
    case 'b4-380': return <FileSignatureIdentifierTool {...props} />;
    case 'b4-381': return <FileHashCalculatorTool {...props} />;
    case 'b4-382': return <FileDuplicateFinderTool {...props} />;
    case 'b4-383': return <FileComparisonTool {...props} />;
    case 'b4-384': return <FileTypeConverterTool {...props} />;
    case 'b4-385': return <FileSplitterTool {...props} />;
    case 'b4-386': return <FileJoinerTool {...props} />;
    case 'b4-387': return <ZipArchiveCreatorTool {...props} />;
    case 'b4-388': return <ZipArchiveExtractorTool {...props} />;
    case 'b4-389': return <ArchiveContentViewerTool {...props} />;
    case 'b4-390': return <FolderSizeCalculatorTool {...props} />;
    case 'b4-391': return <FileOrganiserTool {...props} />;
    case 'b4-392': return <FileRenamerTool {...props} />;
    case 'b4-393': return <BatchFileRenamerTool {...props} />;
    case 'b4-394': return <FileMetadataReportTool {...props} />;
    case 'b4-395': return <StorageQuotaAnalyserTool {...props} />;
    case 'b4-396': return <LocalDownloadManagerTool {...props} />;
    case 'b4-397': return <TemporaryFileCleanerTool {...props} />;
    case 'b4-398': return <FileListExporterTool {...props} />;
    case 'b4-399': return <FilePathAnalyserTool {...props} />;
    case 'b4-400': return <FileBackupExporterTool {...props} />;
    default: return null;
  }
}
