import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, CheckCircle2, Globe, ShieldCheck} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbClearStore, dbDelete, dbGetAll, dbGetById, dbPut, getIntegrityReport} from '../../storage/db';
import {downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyzeRandomness,
  analyzeUrlSafetyLocal,
  encryptTextEnvelope,
  evaluateSecurityHeaders,
  fromBase64,
  inspectAndCleanTrackingUrl,
  inspectFilePrivacyMetadata,
  inspectMagicBytes,
  parsePemCertificateInfo,
  redactSensitiveText,
  type PrivacyMetadataReport,
} from './securityEngines';

// 267. Privacy Text Redactor
export const B3PrivacyRedactorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [input, setInput] = useState('Reach alice@example.com or +1 (555) 234-5678 from 192.168.1.42. Card ref 4532 0151 1283 0366.');
  const [emails, setEmails] = useState(true);
  const [phones, setPhones] = useState(true);
  const [cards, setCards] = useState(true);
  const [ips, setIps] = useState(true);
  const [customPattern, setCustomPattern] = useState('');
  const [maskStyle, setMaskStyle] = useState<'label' | 'asterisks'>('label');

  const result = useMemo(
    () => redactSensitiveText(input, {emails, phones, cards, ips, customPattern, maskStyle}),
    [input, emails, phones, cards, ips, customPattern, maskStyle]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={result.redacted}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-4 items-center">
          <label><input type="checkbox" checked={emails} onChange={(e) => setEmails(e.target.checked)} /> Emails ({result.counts.emails})</label>
          <label><input type="checkbox" checked={phones} onChange={(e) => setPhones(e.target.checked)} /> Phones ({result.counts.phones})</label>
          <label><input type="checkbox" checked={cards} onChange={(e) => setCards(e.target.checked)} /> Luhn Cards ({result.counts.cards})</label>
          <label><input type="checkbox" checked={ips} onChange={(e) => setIps(e.target.checked)} /> IPv4/IPv6 ({result.counts.ips})</label>
          <select value={maskStyle} onChange={(e) => setMaskStyle(e.target.value as 'label' | 'asterisks')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="label">[REDACTED_TYPE]</option>
            <option value="asterisks">******** Mask</option>
          </select>
        </div>
        <input type="text" value={customPattern} onChange={(e) => setCustomPattern(e.target.value)} placeholder="Optional custom literal string to redact (e.g. account ID)..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <textarea rows={4} value={input} onChange={(e) => setInput(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono whitespace-pre-wrap">
          {result.redacted}
        </div>
        <button type="button" onClick={() => downloadText(result.redacted, 'redacted.txt')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Redacted TXT</button>
      </div>
    </ToolShell>
  );
};

// 268. Metadata Privacy Checker
export const B3MetadataPrivacyTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [report, setReport] = useState<PrivacyMetadataReport | null>(null);
  const [fileName, setFileName] = useState('');

  const inspectFile = async (f: File | undefined) => {
    if (!f) return;
    setFileName(`${f.name} (${formatBytes(f.size)})`);
    const bytes = new Uint8Array(await f.arrayBuffer());
    setReport(await inspectFilePrivacyMetadata(bytes, f.name));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" accept=".jpg,.jpeg,.png,.pdf,.docx" onChange={(e) => inspectFile(e.target.files?.[0])} />
        {report && (
          <div className="space-y-3">
            <div className="font-semibold">{fileName} — {report.format}</div>
            {report.warnings.map((w, i) => (
              <div key={i} className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 flex gap-2 items-start">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {report.entries.map((entry, idx) => (
                <div key={idx} className="p-2.5 flex justify-between gap-3">
                  <span className="font-semibold">{entry.key}</span>
                  <span className={`font-mono break-all text-right ${entry.risk === 'high' ? 'text-rose-600 font-bold' : entry.risk === 'medium' ? 'text-amber-600' : 'text-slate-600 dark:text-slate-300'}`}>
                    {entry.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 269. Tracking Link Inspector
export const B3TrackingLinksTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [urlInput, setUrlInput] = useState('https://example.com/article?id=42&utm_source=newsletter&utm_medium=email&fbclid=IwAR12345&ref=home');
  const [selectedRemove, setSelectedRemove] = useState<string[] | null>(null);

  const parsed = useMemo(() => inspectAndCleanTrackingUrl(urlInput, selectedRemove ?? undefined), [urlInput, selectedRemove]);

  useEffect(() => { setSelectedRemove(null); }, [urlInput]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={parsed.ok ? parsed.cleanedUrl : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="text" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {!parsed.ok ? (
          <p className="text-rose-600">{parsed.error}</p>
        ) : (
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 font-mono break-all">
              <div className="text-slate-500 mb-1">Cleaned URL:</div>
              <div className="font-semibold">{parsed.cleanedUrl}</div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-semibold">Detected Tracking Parameters ({parsed.detectedTracking.length})</div>
                {parsed.detectedTracking.length === 0 && <p className="text-slate-500">None detected.</p>}
                {parsed.detectedTracking.map((p) => {
                  const activeList = selectedRemove ?? parsed.detectedTracking.map((d) => d.key);
                  const checked = activeList.includes(p.key);
                  return (
                    <label key={p.key} className="flex items-center gap-2 font-mono">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const base = selectedRemove ?? parsed.detectedTracking.map((d) => d.key);
                          setSelectedRemove(e.target.checked ? [...base, p.key] : base.filter((k) => k !== p.key));
                        }}
                      />
                      <span>{p.key}={p.value}</span>
                    </label>
                  );
                })}
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="font-semibold">Preserved Parameters ({parsed.preservedParams.length})</div>
                {parsed.preservedParams.length === 0 && <p className="text-slate-500">None.</p>}
                {parsed.preservedParams.map((p) => (
                  <div key={p.key} className="font-mono text-slate-600 dark:text-slate-300">{p.key}={p.value}</div>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-slate-500">Note: Offline query inspection cannot follow opaque server-side shorteners (e.g., bit.ly) or HTTP 302 redirects.</p>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 270. URL Safety Checker
export const B3UrlSafetyTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [urlInput, setUrlInput] = useState('https://xn--pple-43d.com/signin?next=http://example.org');
  const analysis = useMemo(() => analyzeUrlSafetyLocal(urlInput), [urlInput]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="text" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono">
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">Scheme: <strong>{analysis.scheme || '—'}</strong></div>
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 break-all">ASCII Host: <strong>{analysis.hostname || '—'}</strong></div>
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 break-all">Decoded IDN: <strong>{analysis.decodedHostname || '—'}</strong></div>
        </div>
        <div className="space-y-2">
          {analysis.findings.map((f, i) => (
            <div
              key={i}
              className={`p-3 rounded-lg border font-medium ${
                f.severity === 'high'
                  ? 'border-rose-300 bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-300'
                  : f.severity === 'medium'
                  ? 'border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
              }`}
            >
              [{f.severity.toUpperCase()}] {f.message}
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">{analysis.disclaimer}</p>
      </div>
    </ToolShell>
  );
};

// 271. File Signature Inspector
export const B3FileSignatureTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [info, setInfo] = useState<(ReturnType<typeof inspectMagicBytes> & {name: string; size: number}) | null>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const head = new Uint8Array(await f.slice(0, 64).arrayBuffer());
    setInfo({...inspectMagicBytes(head, f.name), name: f.name, size: f.size});
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" onChange={(e) => onFile(e.target.files?.[0])} />
        {info && (
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono space-y-1">
              <div>File: <strong>{info.name}</strong> ({formatBytes(info.size)})</div>
              <div>Magic Bytes (first 16): <strong>{info.hexHeader || '(empty)'}</strong></div>
              <div>Detected Format: <strong>{info.detectedType}</strong></div>
              <div>Expected Extensions: <strong>{info.expectedExtensions.join(', ') || 'Unknown'}</strong></div>
            </div>
            {info.extensionMismatch ? (
              <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-300 font-semibold">
                Warning: File extension ".{info.fileExtension}" does NOT match the detected binary magic header ({info.detectedType})!
              </div>
            ) : (
              <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300 font-semibold">
                Extension matches detected binary header (or format is generic).
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 272. Randomness Tester
export const B3RandomnessTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [inputMode, setInputMode] = useState<'utf8' | 'hex' | 'base64'>('hex');
  const [raw, setRaw] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    const sample = crypto.getRandomValues(new Uint8Array(512));
    setRaw(Array.from(sample, (b) => b.toString(16).padStart(2, '0')).join(''));
  }, []);

  const report = useMemo(() => {
    setErr('');
    if (!raw.trim()) return null;
    try {
      let bytes: Uint8Array;
      if (inputMode === 'utf8') {
        bytes = new TextEncoder().encode(raw);
      } else if (inputMode === 'hex') {
        const clean = raw.replace(/\s+/g, '');
        if (clean.length % 2 !== 0 || /[^0-9a-f]/i.test(clean)) throw new Error('Invalid hex string.');
        bytes = new Uint8Array(clean.length / 2);
        for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
      } else {
        bytes = fromBase64(raw);
      }
      return analyzeRandomness(bytes);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Invalid input encoding.');
      return null;
    }
  }, [raw, inputMode]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={inputMode} onChange={(e) => setInputMode(e.target.value as typeof inputMode)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value="hex">Hex Bytes</option>
            <option value="base64">Base64</option>
            <option value="utf8">UTF-8 Text</option>
          </select>
          <button
            type="button"
            onClick={() => {
              const s = crypto.getRandomValues(new Uint8Array(512));
              setInputMode('hex');
              setRaw(Array.from(s, (b) => b.toString(16).padStart(2, '0')).join(''));
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
          >
            Load 512 CSPRNG Sample Bytes
          </button>
        </div>
        <textarea rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]" />
        {err && <p className="text-rose-600">{err}</p>}
        {report && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Bytes: <strong>{report.byteCount}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Unique (0–255): <strong>{report.uniqueBytes}</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Shannon Entropy: <strong>{report.shannonEntropyBitsPerByte} / 8</strong></div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Chi-Square (df=255): <strong>{report.chiSquareStat}</strong></div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="font-semibold">{report.uniformityNote}</div>
              <div className="font-mono text-[11px] text-slate-500">Mean byte: {report.meanByte} · Min: {report.minByte} · Max: {report.maxByte} · Adjacent repeats: {report.adjacentRepeats}</div>
              <div className="text-[11px] text-amber-700 dark:text-amber-300 pt-1">{report.disclaimer}</div>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 273. Secure Delete Guidance Tool
export const B3SecureDeleteGuideTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [msg, setMsg] = useState('');

  const refresh = async () => {
    const rep = await getIntegrityReport();
    setCounts(rep.storeCounts);
  };
  useEffect(() => { refresh(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs leading-relaxed">
        <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 font-medium">
          Browser & SSD Reality Check: A web application CANNOT perform physical block-level overwriting or guarantee forensic erasure on SSDs/flash storage due to wear-leveling, TRIM, and copy-on-write filesystems.
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
            <h3 className="font-bold text-sm">1. Standard Delete vs Forensic Erasure</h3>
            <p className="text-slate-600 dark:text-slate-400">Deleting a file normally unlinks filesystem pointers while leaving file contents intact until overwritten. On SSDs, wear-leveling remaps logical blocks.</p>
          </div>
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
            <h3 className="font-bold text-sm">2. Best Practice: Full-Disk Encryption</h3>
            <p className="text-slate-600 dark:text-slate-400">Enable FileVault (macOS), BitLocker (Windows), LUKS (Linux), or File-Based Encryption (Android/iOS) from day one so deleted data was always encrypted at rest.</p>
          </div>
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
            <h3 className="font-bold text-sm">3. Cryptographic Erasure</h3>
            <p className="text-slate-600 dark:text-slate-400">For retired devices, perform an OS factory reset / SSD Secure Erase command that destroys hardware encryption keys rather than multi-pass wiping.</p>
          </div>
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
            <h3 className="font-bold text-sm">4. Browser Site Data Cleanup</h3>
            <p className="text-slate-600 dark:text-slate-400">Clear site IndexedDB stores below or clear browser site data via Browser Settings &gt; Privacy &amp; Site Data.</p>
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-semibold">Local App IndexedDB Logical Store Counts</span>
            <button
              type="button"
              onClick={async () => {
                await dbClearStore('history');
                await dbClearStore('qrHistory');
                setMsg('Cleared local tool history and QR scan history stores logically.');
                refresh();
              }}
              className="px-3 py-1.5 rounded bg-rose-600 text-white font-semibold"
            >
              Clear History &amp; QR Logs
            </button>
          </div>
          <div className="flex flex-wrap gap-2 font-mono text-[11px]">
            {Object.entries(counts).map(([k, v]) => (
              <span key={k} className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">{k}: {v}</span>
            ))}
          </div>
          {msg && <p className="text-emerald-600">{msg}</p>}
        </div>
      </div>
    </ToolShell>
  );
};

// 274. Permission Audit Checklist
const DEFAULT_AUDIT_ITEMS = [
  {id: 'loc', title: 'Location Access (Apps & Browser Sites)', note: 'Restrict to "While Using" or revoke for non-map apps.'},
  {id: 'cam', title: 'Camera & Microphone', note: 'Verify no background/unused sites retain persistent grant.'},
  {id: 'notif', title: 'Notifications', note: 'Revoke marketing or unknown web-push domains.'},
  {id: 'files', title: 'Photos / Storage Scope', note: 'Prefer Android Photo Picker / limited access over All Files.'},
  {id: 'clip', title: 'Clipboard & Accessibility Services', note: 'Audit Android Accessibility & keyboard permissions regularly.'},
];

export const B3PermissionAuditTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [browserPerms, setBrowserPerms] = useState<Array<{name: string; state: string}>>([]);
  const [done, setDone] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const names = ['camera', 'microphone', 'geolocation', 'notifications', 'clipboard-read'] as PermissionName[];
    Promise.all(
      names.map(async (name) => {
        try {
          const st = await navigator.permissions.query({name});
          return {name, state: st.state};
        } catch {
          return {name, state: 'unsupported'};
        }
      })
    ).then(setBrowserPerms);

    dbGetById<{id: string; done?: Record<string, boolean>}>('toolState', 'b3_perm_audit').then((rec) => {
      if (rec?.done) setDone(rec.done);
    });
  }, []);

  const toggleItem = async (id: string) => {
    const next = {...done, [id]: !done[id]};
    setDone(next);
    await dbPut('toolState', {id: 'b3_perm_audit', done: next, updatedAt: Date.now()});
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          Browser Sandbox Boundary: This web app can read permissions granted to this origin via `navigator.permissions`, but cannot inspect permissions granted to third-party websites or other native Android apps.
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <h3 className="font-bold text-sm">Live Origin Browser Permissions</h3>
            {browserPerms.map((p) => (
              <div key={p.name} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex justify-between font-mono">
                <span>{p.name}</span>
                <strong className={p.state === 'granted' ? 'text-emerald-600' : p.state === 'denied' ? 'text-rose-600' : 'text-slate-500'}>{p.state}</strong>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <h3 className="font-bold text-sm">Manual OS &amp; Android Native Audit Checklist</h3>
            {DEFAULT_AUDIT_ITEMS.map((item) => (
              <label key={item.id} className="block p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <div className="flex items-center gap-2 font-semibold">
                  <input type="checkbox" checked={!!done[item.id]} onChange={() => toggleItem(item.id)} />
                  <span>{item.title}</span>
                </div>
                <div className="text-slate-500 pl-5 mt-0.5">{item.note}</div>
              </label>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// 275. Security Header Inspector
export const B3SecurityHeadersTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rawHeaders, setRawHeaders] = useState(
    'Strict-Transport-Security: max-age=31536000; includeSubDomains\nContent-Security-Policy: default-src \'self\'\nX-Content-Type-Options: nosniff\nReferrer-Policy: strict-origin-when-cross-origin'
  );
  const [url, setUrl] = useState('https://example.com');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const parsedMap = useMemo(() => {
    const out: Record<string, string> = {};
    for (const ln of rawHeaders.split(/\r?\n/)) {
      const idx = ln.indexOf(':');
      if (idx > 0) out[ln.slice(0, idx).trim()] = ln.slice(idx + 1).trim();
    }
    return out;
  }, [rawHeaders]);

  const evalRows = useMemo(() => evaluateSecurityHeaders(parsedMap), [parsedMap]);

  const fetchLive = async () => {
    if (!consent) { setErr('Confirm external lookup consent before contacting a remote server.'); return; }
    setErr(''); setBusy(true);
    try {
      const res = await fetch('/api/net/inspect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url, mode: 'headers'}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Header lookup failed.');
      const formatted = Object.entries(data.headers || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join('\n');
      setRawHeaders(formatted);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
          <div className="font-semibold">Optional Live Lookup (or paste raw HTTP response headers below offline)</div>
          <div className="flex flex-wrap gap-2">
            <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} className="flex-1 min-w-[200px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
            <button type="button" disabled={busy || !consent} onClick={fetchLive} className="px-4 h-9 rounded bg-blue-600 text-white font-semibold disabled:opacity-40 inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" /> {busy ? 'Inspecting...' : 'Fetch Live Headers'}
            </button>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>I explicitly consent to send this URL to the backend SSRF-guarded proxy (`/api/net/inspect`) to perform a remote HTTP HEAD request.</span>
          </label>
          {err && <p className="text-rose-600">{err}</p>}
        </div>

        <textarea rows={5} value={rawHeaders} onChange={(e) => setRawHeaders(e.target.value)} placeholder="Paste raw Header: Value lines..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />

        <div className="space-y-2">
          {evalRows.map((row) => (
            <div key={row.header} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-col gap-1">
              <div className="flex justify-between items-center">
                <span className="font-semibold">{row.header}</span>
                <span className={`font-mono font-bold ${row.status === 'good' ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {row.present ? 'PRESENT' : 'MISSING'}
                </span>
              </div>
              <div className="font-mono text-[11px] text-slate-500 break-all">{row.value}</div>
              <div className="text-slate-600 dark:text-slate-400">{row.note}</div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 276. TLS Certificate Information Viewer
export const B3TlsCertViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [host, setHost] = useState('example.com');
  const [port, setPort] = useState(443);
  const [consent, setConsent] = useState(false);
  const [liveCert, setLiveCert] = useState<Record<string, unknown> | null>(null);
  const [pem, setPem] = useState('');
  const [pemResult, setPemResult] = useState<Awaited<ReturnType<typeof parsePemCertificateInfo>> | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const inspectLive = async () => {
    if (!consent) { setErr('Confirm consent before opening a remote TLS connection.'); return; }
    setErr(''); setBusy(true);
    try {
      const res = await fetch('/api/net/tls', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({host, port}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'TLS handshake failed.');
      setLiveCert(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'TLS lookup failed.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!pem.trim()) { setPemResult(null); return; }
    parsePemCertificateInfo(pem).then(setPemResult);
  }, [pem]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
          <div className="font-semibold">Live Remote TLS Certificate Handshake (via SSRF-guarded server proxy)</div>
          <div className="flex flex-wrap gap-2">
            <input type="text" value={host} onChange={(e) => setHost(e.target.value)} placeholder="Domain hostname" className="flex-1 min-w-[180px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
            <input type="number" value={port} onChange={(e) => setPort(Number(e.target.value))} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
            <button type="button" disabled={!consent || busy} onClick={inspectLive} className="px-4 h-9 rounded bg-blue-600 text-white font-semibold disabled:opacity-40">
              {busy ? 'Connecting...' : 'Inspect TLS'}
            </button>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>I explicitly consent to send this hostname to `/api/net/tls` to inspect the peer TLS certificate.</span>
          </label>
          {err && <p className="text-rose-600">{err}</p>}
          {liveCert && (
            <div className="p-3 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[11px] space-y-1 break-all">
              <div>Trusted: <strong>{String(liveCert.authorized)}</strong> · Protocol: <strong>{String(liveCert.protocol)}</strong> · Cipher: {String(liveCert.cipher)}</div>
              <div>Subject: {JSON.stringify(liveCert.subject)}</div>
              <div>Issuer: {JSON.stringify(liveCert.issuer)}</div>
              <div>Valid: {String(liveCert.validFrom)} → {String(liveCert.validTo)}</div>
              <div>SHA-256 Fingerprint: {String(liveCert.fingerprint256)}</div>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="font-semibold">Offline PEM Certificate Envelope Inspector</div>
          <textarea rows={4} value={pem} onChange={(e) => setPem(e.target.value)} placeholder="Paste -----BEGIN CERTIFICATE----- ... -----END CERTIFICATE-----" className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]" />
          {pemResult && (
            pemResult.ok ? (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] space-y-1 break-all">
                <div>DER Size: <strong>{pemResult.byteLength} bytes</strong></div>
                <div>SHA-256 Fingerprint: <strong>{pemResult.sha256Fingerprint}</strong></div>
                {pemResult.extractedStrings && pemResult.extractedStrings.length > 0 && (
                  <div>Readable ASN.1 Strings: {pemResult.extractedStrings.join(' · ')}</div>
                )}
              </div>
            ) : (
              <p className="text-rose-600">{pemResult.error}</p>
            )
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// 277. Personal Data Exposure Checklist
const EXPOSURE_ITEMS = [
  {id: 'mfa_primary', cat: 'Accounts', label: 'Hardware or TOTP 2FA enabled on email, banking, and cloud storage'},
  {id: 'unique_pw', cat: 'Passwords', label: 'Every financial/email account uses a unique 16+ char password'},
  {id: 'recovery', cat: 'Recovery', label: '2FA backup codes stored offline in an encrypted backup'},
  {id: 'breach_alerts', cat: 'Monitoring', label: 'Primary email monitored for breach notifications'},
  {id: 'os_patch', cat: 'Device', label: 'Automatic OS, browser, and router firmware updates active'},
  {id: 'public_profile', cat: 'Privacy', label: 'Phone number / DOB hidden from public social & messaging lookups'},
];

export const B3ExposureChecklistTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetById<{id: string; checked?: Record<string, boolean>; notes?: string}>('toolState', 'b3_exposure_checklist').then((rec) => {
      if (rec?.checked) setChecked(rec.checked);
      if (rec?.notes) setNotes(rec.notes);
    });
  }, []);

  const persist = async (nextChecked: Record<string, boolean>, nextNotes: string) => {
    setChecked(nextChecked);
    setNotes(nextNotes);
    await dbPut('toolState', {id: 'b3_exposure_checklist', checked: nextChecked, notes: nextNotes, updatedAt: Date.now()});
  };

  const completed = EXPOSURE_ITEMS.filter((i) => checked[i.id]).length;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex justify-between items-center">
          <span className="font-bold text-sm">Hygiene Score: {completed}/{EXPOSURE_ITEMS.length}</span>
          <button
            type="button"
            onClick={() => downloadText(JSON.stringify({completed, total: EXPOSURE_ITEMS.length, checked, notes}, null, 2), 'exposure-audit.json', 'application/json')}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
          >
            Export Checklist JSON
          </button>
        </div>
        <div className="space-y-2">
          {EXPOSURE_ITEMS.map((item) => (
            <label key={item.id} className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
              <input type="checkbox" checked={!!checked[item.id]} onChange={() => persist({...checked, [item.id]: !checked[item.id]}, notes)} className="mt-0.5" />
              <div>
                <span className="font-mono text-[10px] uppercase text-slate-400 mr-2">[{item.cat}]</span>
                <span className="font-medium">{item.label}</span>
              </div>
            </label>
          ))}
        </div>
        <textarea rows={3} value={notes} onChange={(e) => persist(checked, e.target.value)} placeholder="Personal action items (saved locally in IndexedDB)..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
      </div>
    </ToolShell>
  );
};

// 278. Password Reuse Audit
interface ReuseRecord {
  id: string;
  account: string;
  fpPrefix: string;
  rotated: boolean;
}

export const B3PasswordReuseTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [account, setAccount] = useState('');
  const [pwInput, setPwInput] = useState('');
  const [records, setRecords] = useState<ReuseRecord[]>([]);

  useEffect(() => {
    dbGetById<{id: string; items?: ReuseRecord[]}>('toolState', 'b3_pw_reuse_audit').then((rec) => {
      if (rec?.items) setRecords(rec.items);
    });
  }, []);

  const saveRecords = async (items: ReuseRecord[]) => {
    setRecords(items);
    await dbPut('toolState', {id: 'b3_pw_reuse_audit', items, updatedAt: Date.now()});
  };

  const addCheck = async () => {
    if (!account.trim() || !pwInput) return;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pwInput));
    const fpPrefix = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12);
    setPwInput(''); // Clear plaintext password immediately
    setAccount('');
    await saveRecords([...records, {id: `pr_${Date.now()}`, account: account.trim(), fpPrefix, rotated: false}]);
  };

  const countsByFp = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of records) {
      if (!r.rotated) map.set(r.fpPrefix, (map.get(r.fpPrefix) || 0) + 1);
    }
    return map;
  }, [records]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
          Zero Plaintext Storage: Passwords are hashed in-memory via SHA-256; only a 12-hex-char fingerprint prefix is kept to detect exact duplicate passwords across your accounts.
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="text" value={account} onChange={(e) => setAccount(e.target.value)} placeholder="Account label (e.g. Forum X)" className="flex-1 min-w-[160px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="password" value={pwInput} onChange={(e) => setPwInput(e.target.value)} placeholder="Password to fingerprint in-memory..." className="flex-1 min-w-[180px] h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={addCheck} className="px-4 h-9 rounded bg-blue-600 text-white font-semibold">Check &amp; Add</button>
        </div>

        <div className="space-y-2">
          {records.map((r) => {
            const reusedCount = countsByFp.get(r.fpPrefix) || 0;
            const isReused = !r.rotated && reusedCount > 1;
            return (
              <div key={r.id} className={`p-3 rounded-lg border flex flex-wrap justify-between items-center gap-2 ${isReused ? 'border-rose-300 bg-rose-50 dark:bg-rose-950/20' : 'border-slate-200 dark:border-slate-800'}`}>
                <div>
                  <span className="font-semibold">{r.account}</span>
                  <span className="ml-2 font-mono text-slate-500">fp:{r.fpPrefix}</span>
                  {isReused && <span className="ml-2 font-bold text-rose-600">REUSED ({reusedCount} accounts)</span>}
                  {r.rotated && <span className="ml-2 font-semibold text-emerald-600">Rotated</span>}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => saveRecords(records.map((x) => (x.id === r.id ? {...x, rotated: !x.rotated} : x)))}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700"
                  >
                    {r.rotated ? 'Unmark Rotated' : 'Mark Rotated'}
                  </button>
                  <button type="button" onClick={() => saveRecords(records.filter((x) => x.id !== r.id))} className="px-2.5 py-1 rounded text-rose-600">Remove</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// 280. Security Incident Notebook
interface IncidentEntry {
  id: string;
  title: string;
  date: string;
  service: string;
  description: string;
  actions: string;
  status: 'Open' | 'Contained' | 'Resolved';
}

export const B3IncidentNotebookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [entries, setEntries] = useState<IncidentEntry[]>([]);
  const [filter, setFilter] = useState<'All' | IncidentEntry['status']>('All');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [service, setService] = useState('');
  const [description, setDescription] = useState('');
  const [actions, setActions] = useState('');
  const [status, setStatus] = useState<IncidentEntry['status']>('Open');
  const [encPass, setEncPass] = useState('');

  useEffect(() => {
    dbGetAll<{id: string; title?: string; date?: string; service?: string; description?: string; actions?: string; status?: IncidentEntry['status']}>('toolState').then((all) => {
      const list = all.filter((x) => x.id.startsWith('b3inc_')) as IncidentEntry[];
      setEntries(list.sort((a, b) => b.date.localeCompare(a.date)));
    });
  }, []);

  const addIncident = async () => {
    if (!title.trim()) return;
    const item: IncidentEntry = {
      id: `b3inc_${Date.now()}`,
      title: title.trim(),
      date,
      service: service.trim(),
      description: description.trim(),
      actions: actions.trim(),
      status,
    };
    await dbPut('toolState', item);
    setEntries((e) => [item, ...e]);
    setTitle(''); setService(''); setDescription(''); setActions('');
  };

  const updateStatus = async (id: string, nextStatus: IncidentEntry['status']) => {
    const target = entries.find((e) => e.id === id);
    if (!target) return;
    const updated = {...target, status: nextStatus};
    await dbPut('toolState', updated);
    setEntries((e) => e.map((x) => (x.id === id ? updated : x)));
  };

  const removeIncident = async (id: string) => {
    await dbDelete('toolState', id);
    setEntries((e) => e.filter((x) => x.id !== id));
  };

  const visible = entries.filter((e) => filter === 'All' || e.status === filter);

  const exportEncrypted = async () => {
    if (!encPass) return;
    const env = await encryptTextEnvelope(JSON.stringify(entries, null, 2), encPass);
    downloadText(env, 'security-incidents.enc.json', 'application/json');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="font-bold text-sm">Log Security Incident</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Incident Title" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input type="text" value={service} onChange={(e) => setService(e.target.value)} placeholder="Affected Service / Account" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What happened / indicators observed..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea rows={2} value={actions} onChange={(e) => setActions(e.target.value)} placeholder="Actions taken (password rotated, sessions revoked)..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-2 items-center">
            <select value={status} onChange={(e) => setStatus(e.target.value as IncidentEntry['status'])} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="Open">Open</option>
              <option value="Contained">Contained</option>
              <option value="Resolved">Resolved</option>
            </select>
            <button type="button" onClick={addIncident} className="px-4 h-9 rounded-lg bg-blue-600 text-white font-semibold">Save Incident Locally</button>
          </div>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-2">
          <div className="flex gap-1.5">
            {(['All', 'Open', 'Contained', 'Resolved'] as const).map((s) => (
              <button key={s} type="button" onClick={() => setFilter(s)} className={`px-3 py-1 rounded border ${filter === s ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'border-slate-300 dark:border-slate-700'}`}>{s}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" onClick={() => downloadText(JSON.stringify(entries, null, 2), 'incidents.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export JSON</button>
            <input type="password" value={encPass} onChange={(e) => setEncPass(e.target.value)} placeholder="Passphrase for encrypted export" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" disabled={!encPass} onClick={exportEncrypted} className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 font-semibold">Export Encrypted</button>
          </div>
        </div>

        <div className="space-y-2">
          {visible.length === 0 && <p className="text-slate-500">No incident logs match this filter.</p>}
          {visible.map((inc) => (
            <div key={inc.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <span className="font-mono text-slate-500 mr-2">{inc.date}</span>
                  <strong className="text-sm">{inc.title}</strong>
                  {inc.service && <span className="ml-2 text-slate-500">({inc.service})</span>}
                </div>
                <div className="flex items-center gap-2">
                  <select value={inc.status} onChange={(e) => updateStatus(inc.id, e.target.value as IncidentEntry['status'])} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="Open">Open</option>
                    <option value="Contained">Contained</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                  <button type="button" onClick={() => removeIncident(inc.id)} className="text-rose-600 px-2">Delete</button>
                </div>
              </div>
              {inc.description && <p className="text-slate-600 dark:text-slate-300">{inc.description}</p>}
              {inc.actions && <p className="text-emerald-700 dark:text-emerald-400">Actions: {inc.actions}</p>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};
