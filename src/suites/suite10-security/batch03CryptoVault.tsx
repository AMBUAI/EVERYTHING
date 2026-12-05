import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AlertTriangle, CheckCircle2, KeyRound, Lock, ShieldAlert, Unlock} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  decryptFileEnvelope,
  decryptTextEnvelope,
  encryptFileEnvelopeV2,
  encryptTextEnvelope,
  estimatePasswordStrength,
  generateEncryptionKey,
  generatePassphrase,
  generateRandomToken,
  generateSecurePassword,
  PASSPHRASE_WORDS,
} from './securityEngines';

// 256. Password Strength Estimator
export const B3PasswordStrengthTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const report = useMemo(() => estimatePasswordStrength(pw), [pw]);
  const barColors = ['bg-slate-300', 'bg-rose-500', 'bg-amber-500', 'bg-sky-500', 'bg-emerald-500'];

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Evaluates password length, character pools, repeated sequences, keyboard walks, and common weak patterns strictly in-memory on your device."
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex gap-2">
          <input
            type={show ? 'text' : 'password'}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            placeholder="Enter password to evaluate locally (never saved or sent)..."
            className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="px-3 h-10 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
          >
            {show ? 'Hide' : 'Show'}
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between font-semibold">
            <span>Strength Rating: {report.label}</span>
            <span className="font-mono">Approx. {report.approxEntropyBits} bits · Pool {report.poolSize}</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 h-2">
            {[1, 2, 3, 4].map((step) => (
              <div
                key={step}
                className={`rounded ${report.score >= step ? barColors[report.score] : 'bg-slate-200 dark:bg-slate-800'}`}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">Lowercase: <strong>{report.hasLower ? 'Yes' : 'No'}</strong></div>
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">Uppercase: <strong>{report.hasUpper ? 'Yes' : 'No'}</strong></div>
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">Digits: <strong>{report.hasDigits ? 'Yes' : 'No'}</strong></div>
          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">Symbols: <strong>{report.hasSymbols ? 'Yes' : 'No'}</strong></div>
        </div>

        {report.warnings.length > 0 && (
          <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 space-y-1">
            {report.warnings.map((w, i) => <div key={i}>• {w}</div>)}
          </div>
        )}

        <p className="text-[11px] text-slate-500">{report.disclaimer}</p>
      </div>
    </ToolShell>
  );
};

// 257. Password Generator — Secure Mode
export const B3SecurePasswordTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [length, setLength] = useState(20);
  const [count, setCount] = useState(5);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [excludeChars, setExcludeChars] = useState('0OlI1');
  const [list, setList] = useState<string[]>([]);

  const generate = () => {
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      out.push(generateSecurePassword({length, upper, lower, digits, symbols, excludeChars}));
    }
    setList(out);
  };

  useEffect(() => { generate(); }, []);

  const primary = list[0] || '';
  const est = estimatePasswordStrength(primary);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={list.join('\n')}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-base font-bold break-all">
          {primary}
        </div>
        <div className="text-slate-500 font-mono">
          CSPRNG (`crypto.getRandomValues` rejection sampling) · Estimated {est.approxEntropyBits} bits ({est.label})
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">Length ({length})<input type="range" min={8} max={64} value={length} onChange={(e) => setLength(Number(e.target.value))} className="w-full mt-1" /></label>
          <label className="block">Batch Count ({count})<input type="range" min={1} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full mt-1" /></label>
          <label className="block">Exclude Characters<input type="text" value={excludeChars} onChange={(e) => setExcludeChars(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        <div className="flex flex-wrap gap-4">
          <label><input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} /> Uppercase (A-Z)</label>
          <label><input type="checkbox" checked={lower} onChange={(e) => setLower(e.target.checked)} /> Lowercase (a-z)</label>
          <label><input type="checkbox" checked={digits} onChange={(e) => setDigits(e.target.checked)} /> Digits (0-9)</label>
          <label><input type="checkbox" checked={symbols} onChange={(e) => setSymbols(e.target.checked)} /> Symbols</label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={generate} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Generate Passwords</button>
          <button type="button" onClick={() => downloadText(list.join('\n'), 'secure-passwords.txt')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Download TXT</button>
        </div>
        {list.length > 1 && (
          <div className="space-y-1 font-mono text-[11px]">
            {list.map((p, idx) => (
              <div key={idx} className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 break-all">{p}</div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 258. Passphrase Generator
export const B3PassphraseTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [wordCount, setWordCount] = useState(5);
  const [separator, setSeparator] = useState('-');
  const [capitalize, setCapitalize] = useState(true);
  const [addNumber, setAddNumber] = useState(true);
  const [results, setResults] = useState<Array<{phrase: string; entropyBits: number}>>([]);

  const generate = () => {
    setResults(Array.from({length: 5}, () => generatePassphrase({wordCount, separator, capitalize, addNumber})));
  };

  useEffect(() => { generate(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={results[0]?.phrase || ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-base font-bold break-all">
          {results[0]?.phrase}
        </div>
        <div className="font-mono text-slate-500">
          Wordlist size: {PASSPHRASE_WORDS.length} words · Entropy: ~{results[0]?.entropyBits ?? 0} bits (unbiased CSPRNG)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
          <label className="block">Words ({wordCount})<input type="range" min={3} max={12} value={wordCount} onChange={(e) => setWordCount(Number(e.target.value))} className="w-full mt-1" /></label>
          <label className="block">Separator
            <select value={separator} onChange={(e) => setSeparator(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              <option value="-">Hyphen (-)</option>
              <option value=".">Dot (.)</option>
              <option value="_">Underscore (_)</option>
              <option value=" ">Space ( )</option>
            </select>
          </label>
          <div className="flex flex-col gap-2 pt-3">
            <label><input type="checkbox" checked={capitalize} onChange={(e) => setCapitalize(e.target.checked)} /> Capitalize Words</label>
            <label><input type="checkbox" checked={addNumber} onChange={(e) => setAddNumber(e.target.checked)} /> Append 3-digit Number</label>
          </div>
        </div>
        <button type="button" onClick={generate} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Generate 5 Passphrases</button>
        <div className="space-y-1 font-mono text-[11px]">
          {results.map((r, i) => (
            <div key={i} className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex justify-between gap-2">
              <span className="break-all">{r.phrase}</span>
              <span className="text-slate-500 shrink-0">{r.entropyBits}b</span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 259. Random Token Generator
export const B3RandomTokenTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [byteLength, setByteLength] = useState(32);
  const [format, setFormat] = useState<'hex' | 'base64url' | 'base64' | 'alphanumeric'>('base64url');
  const [tokens, setTokens] = useState<string[]>([]);

  const generate = () => {
    setTokens(Array.from({length: 5}, () => generateRandomToken({byteLength, format})));
  };

  useEffect(() => { generate(); }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={tokens.join('\n')}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Byte / Character Length ({byteLength})
            <input type="range" min={8} max={128} value={byteLength} onChange={(e) => setByteLength(Number(e.target.value))} className="w-full mt-1" />
          </label>
          <label>Output Encoding
            <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
              <option value="base64url">Base64URL (API / JWT secret)</option>
              <option value="hex">Hexadecimal</option>
              <option value="base64">Base64 Standard</option>
              <option value="alphanumeric">Alphanumeric (A-Z, a-z, 0-9)</option>
            </select>
          </label>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={generate} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Generate Tokens</button>
          <button type="button" onClick={() => downloadText(tokens.join('\n'), 'tokens.txt')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Export TXT</button>
        </div>
        <div className="space-y-1.5 font-mono text-[11px]">
          {tokens.map((t, i) => (
            <div key={i} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 break-all">{t}</div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 260. Hash Verifier
export const B3HashVerifierTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [alg, setAlg] = useState<'SHA-256' | 'SHA-384' | 'SHA-512'>('SHA-256');
  const [text, setText] = useState('EVERYTHING-integrity-check');
  const [fileName, setFileName] = useState('');
  const [computed, setComputed] = useState('');
  const [expected, setExpected] = useState('');

  const computeHash = async (buf: ArrayBuffer, sourceLabel = '') => {
    const digest = await crypto.subtle.digest(alg, buf);
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    setComputed(hex);
    setFileName(sourceLabel);
  };

  useEffect(() => {
    computeHash(new TextEncoder().encode(text).buffer);
  }, [alg]);

  const cleanExpected = expected.trim().toLowerCase();
  const isMatch = Boolean(cleanExpected && computed && cleanExpected === computed.toLowerCase());

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={computed}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center">
          <select value={alg} onChange={(e) => setAlg(e.target.value as typeof alg)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value="SHA-256">SHA-256</option>
            <option value="SHA-384">SHA-384</option>
            <option value="SHA-512">SHA-512</option>
          </select>
          <input
            type="file"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) await computeHash(await f.arrayBuffer(), `${f.name} (${formatBytes(f.size)})`);
            }}
          />
        </div>
        <div className="flex gap-2">
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={() => computeHash(new TextEncoder().encode(text).buffer, 'Text input')} className="px-4 rounded-lg bg-blue-600 text-white font-semibold">Hash Text</button>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono break-all">
          <div className="text-slate-500 mb-1">Computed {alg} ({fileName || 'Text input'}):</div>
          <div className="font-semibold">{computed}</div>
        </div>
        <input type="text" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="Paste expected hex checksum to verify..." className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {cleanExpected && computed && (
          <div className={`p-3 rounded-lg border font-semibold flex items-center gap-2 ${isMatch ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300' : 'border-rose-300 bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-300'}`}>
            {isMatch ? <CheckCircle2 className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
            <span>{isMatch ? `Exact ${alg} Match Confirmed` : 'Checksum Mismatch — values differ'}</span>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 261. File Checksum Calculator
export const B3FileChecksumTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [info, setInfo] = useState<{name: string; size: number; sha256: string; sha384: string; sha512: string} | null>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const buf = await f.arrayBuffer();
      const [d256, d384, d512] = await Promise.all([
        crypto.subtle.digest('SHA-256', buf),
        crypto.subtle.digest('SHA-384', buf),
        crypto.subtle.digest('SHA-512', buf),
      ]);
      const hex = (ab: ArrayBuffer) => Array.from(new Uint8Array(ab), (b) => b.toString(16).padStart(2, '0')).join('');
      setInfo({name: f.name, size: f.size, sha256: hex(d256), sha384: hex(d384), sha512: hex(d512)});
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={info?.sha256}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" onChange={(e) => onFile(e.target.files?.[0])} />
        {busy && <p className="text-slate-500">Computing cryptographic digests locally...</p>}
        {info && (
          <div className="space-y-2 font-mono">
            <div className="text-slate-600 dark:text-slate-400">File: <strong>{info.name}</strong> ({formatBytes(info.size)})</div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 break-all">
              <div className="text-slate-500">SHA-256</div>
              <div className="font-semibold">{info.sha256}</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 break-all">
              <div className="text-slate-500">SHA-384</div>
              <div>{info.sha384}</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 break-all">
              <div className="text-slate-500">SHA-512</div>
              <div>{info.sha512}</div>
            </div>
            <button
              type="button"
              onClick={() => downloadText(`${info.sha256}  ${info.name}\n`, `${info.name}.sha256`)}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white font-sans font-semibold"
            >
              Download .sha256 Verification File
            </button>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 262. Text Encryption Tool
export const B3TextEncryptTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [plain, setPlain] = useState('Confidential recovery note or key material.');
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [out, setOut] = useState('');
  const [err, setErr] = useState('');
  const [clearSec, setClearSec] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  const encryptNow = async () => {
    setErr('');
    if (!pass) { setErr('Enter a passphrase.'); return; }
    if (confirm && pass !== confirm) { setErr('Passphrases do not match.'); return; }
    try {
      const env = await encryptTextEnvelope(plain, pass);
      setOut(env);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Encryption failed.');
    }
  };

  const copyAutoClear = async () => {
    if (!out) return;
    await navigator.clipboard.writeText(out);
    setClearSec(15);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setClearSec((s) => {
        if (s <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          navigator.clipboard?.writeText('').catch(() => {});
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={out}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Encryption Passphrase (never stored)" className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm Passphrase (optional)" className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <textarea rows={4} value={plain} onChange={(e) => setPlain(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={encryptNow} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Encrypt (PBKDF2 + AES-256-GCM)</button>
          {out && (
            <>
              <button type="button" onClick={copyAutoClear} className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">
                {clearSec > 0 ? `Clipboard clears in ${clearSec}s` : 'Copy Envelope (15s Clear)'}
              </button>
              <button type="button" onClick={() => downloadText(out, 'encrypted-message.enc.json', 'application/json')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">
                Download .enc.json
              </button>
            </>
          )}
        </div>
        {err && <p className="text-rose-600">{err}</p>}
        {out && <textarea readOnly rows={4} value={out} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]" />}
      </div>
    </ToolShell>
  );
};

// 263. File Encryption Tool
export const B3FileEncryptTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pass, setPass] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('');

  const handleEncrypt = async () => {
    setErr(''); setStatus('');
    if (!file || !pass) { setErr('Select a file and enter a passphrase.'); return; }
    setBusy(true);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const env = await encryptFileEnvelopeV2(buf, pass, {name: file.name, mime: file.type});
      downloadBlob(new Blob([env as BlobPart], {type: 'application/octet-stream'}), `${file.name}.eenc2`);
      setStatus(`Encrypted ${file.name} (${formatBytes(file.size)}) -> ${file.name}.eenc2 (${formatBytes(env.length)}).`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'File encryption failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          Browser Web Crypto buffers files in RAM — best suited for files under ~250 MB. Forgot passphrase = permanent unrecoverable data loss (no key recovery exists).
        </div>
        <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Encryption Passphrase..." className="w-full sm:w-96 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div>
          <button type="button" disabled={busy} onClick={handleEncrypt} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">
            {busy ? 'Encrypting...' : 'Encrypt File -> .eenc2'}
          </button>
        </div>
        {err && <p className="text-rose-600">{err}</p>}
        {status && <p className="text-emerald-600 font-medium">{status}</p>}
      </div>
    </ToolShell>
  );
};

// 264. Text Decryption Tool
export const B3TextDecryptTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [payload, setPayload] = useState('');
  const [pass, setPass] = useState('');
  const [plain, setPlain] = useState('');
  const [err, setErr] = useState('');

  const handleDecrypt = async () => {
    setErr(''); setPlain('');
    if (!payload.trim() || !pass) { setErr('Paste encrypted JSON envelope and enter passphrase.'); return; }
    try {
      const dec = await decryptTextEnvelope(payload, pass);
      setPlain(dec);
    } catch {
      setErr('Authentication failed: wrong passphrase or tampered/corrupted ciphertext.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={plain}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Decryption Passphrase..." className="flex-1 min-w-[220px] h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input
            type="file"
            accept=".json,.txt"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setPayload(await f.text());
            }}
          />
        </div>
        <textarea rows={4} value={payload} onChange={(e) => setPayload(e.target.value)} placeholder='Paste {"v":2,"alg":"AES-256-GCM",...} payload...' className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]" />
        <button type="button" onClick={handleDecrypt} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Decrypt & Verify Tag</button>
        {err && <p className="text-rose-600 font-medium">{err}</p>}
        {plain && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 font-mono whitespace-pre-wrap">
            {plain}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 265. File Decryption Tool
export const B3FileDecryptTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [pass, setPass] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const [status, setStatus] = useState('');

  const handleDecrypt = async () => {
    setErr(''); setStatus('');
    if (!file || !pass) { setErr('Select an .eenc2 or .eenc file and enter passphrase.'); return; }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const out = await decryptFileEnvelope(bytes, pass);
      const restoreName = out.originalName !== 'decrypted.bin' ? out.originalName : file.name.replace(/\.eenc2?$/i, '') || 'decrypted.bin';
      downloadBlob(new Blob([out.bytes as BlobPart], {type: out.mime}), restoreName);
      setStatus(`Verified and decrypted "${restoreName}" (${formatBytes(out.bytes.length)}).`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'File decryption failed (wrong passphrase or corrupted file).');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <input type="file" accept=".eenc2,.eenc" onChange={(e) => setFile(e.target.files?.[0] || null)} />
        <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Decryption Passphrase..." className="w-full sm:w-96 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div>
          <button type="button" onClick={handleDecrypt} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Decrypt & Download Original File</button>
        </div>
        {err && <p className="text-rose-600 font-medium">{err}</p>}
        {status && <p className="text-emerald-600 font-medium">{status}</p>}
      </div>
    </ToolShell>
  );
};

// 266. Secure Password Storage Notebook
interface NotebookVaultRow {
  id: string;
  label: string;
  ciphertext: string;
  updatedAt: number;
}
interface DecryptedNoteFields {
  username: string;
  password: string;
  notes: string;
}

const NOTEBOOK_VERIFIER_ID = 'b3nb_verifier';
const AUTO_LOCK_OPTIONS = [60, 180, 300, 600, 900] as const;

export const B3PasswordNotebookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [master, setMaster] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [autoLockSec, setAutoLockSec] = useState<number>(300);
  const [idleRemaining, setIdleRemaining] = useState<number>(300);
  const [rows, setRows] = useState<NotebookVaultRow[]>([]);
  const [hasVerifier, setHasVerifier] = useState(false);
  const [label, setLabel] = useState('');
  const [username, setUsername] = useState('');
  const [secretPw, setSecretPw] = useState('');
  const [notes, setNotes] = useState('');
  const [revealed, setRevealed] = useState<Record<string, DecryptedNoteFields>>({});
  const [err, setErr] = useState('');

  const loadVault = async () => {
    const all = await dbGetAll<NotebookVaultRow>('vault');
    const verifier = all.find((x) => x.id === NOTEBOOK_VERIFIER_ID);
    setHasVerifier(Boolean(verifier));
    setRows(all.filter((x) => x.id.startsWith('b3nb_entry_')).sort((a, b) => b.updatedAt - a.updatedAt));
  };

  useEffect(() => { loadVault(); }, []);

  // Inactivity auto-lock countdown
  useEffect(() => {
    if (!unlocked) return;
    setIdleRemaining(autoLockSec);
    const resetTimer = () => setIdleRemaining(autoLockSec);
    window.addEventListener('pointerdown', resetTimer);
    window.addEventListener('keydown', resetTimer);
    const id = window.setInterval(() => {
      setIdleRemaining((sec) => {
        if (sec <= 1) {
          setUnlocked(false);
          setMaster('');
          setRevealed({});
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => {
      clearInterval(id);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
    };
  }, [unlocked, autoLockSec]);

  const handleUnlockOrInit = async () => {
    setErr('');
    if (!master) { setErr('Enter a master password.'); return; }
    const all = await dbGetAll<NotebookVaultRow>('vault');
    const verifier = all.find((x) => x.id === NOTEBOOK_VERIFIER_ID);
    if (!verifier) {
      const probe = await encryptTextEnvelope(JSON.stringify({ok: true}), master);
      await dbPut('vault', {id: NOTEBOOK_VERIFIER_ID, label: 'verifier', ciphertext: probe, updatedAt: Date.now()});
      setHasVerifier(true);
      setUnlocked(true);
      setIdleRemaining(autoLockSec);
      return;
    }
    try {
      const dec = JSON.parse(await decryptTextEnvelope(verifier.ciphertext, master));
      if (!dec?.ok) throw new Error('Invalid probe');
      setUnlocked(true);
      setIdleRemaining(autoLockSec);
    } catch {
      setErr('Incorrect master password — AEAD verification failed.');
    }
  };

  const lockNow = () => {
    setUnlocked(false);
    setMaster('');
    setRevealed({});
  };

  const saveEntry = async () => {
    if (!unlocked || !master || !label.trim()) return;
    const payload = await encryptTextEnvelope(JSON.stringify({username, password: secretPw, notes}), master);
    await dbPut('vault', {
      id: `b3nb_entry_${Date.now()}`,
      label: label.trim(),
      ciphertext: payload,
      updatedAt: Date.now(),
    });
    setLabel(''); setUsername(''); setSecretPw(''); setNotes('');
    await loadVault();
  };

  const revealEntry = async (row: NotebookVaultRow) => {
    setErr('');
    try {
      const dec = JSON.parse(await decryptTextEnvelope(row.ciphertext, master)) as DecryptedNoteFields;
      setRevealed((r) => ({...r, [row.id]: dec}));
    } catch {
      setErr(`Failed to decrypt "${row.label}" — this entry may have been encrypted with a different passphrase.`);
    }
  };

  const exportEncryptedBackup = () => {
    downloadText(JSON.stringify({exportedAt: new Date().toISOString(), entries: rows}, null, 2), 'encrypted-password-notebook.json', 'application/json');
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      onReset={() => {
        lockNow();
        setLabel(''); setUsername(''); setSecretPw(''); setNotes('');
        setAutoLockSec(300); setIdleRemaining(300); setErr('');
      }}
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
          Browser IndexedDB stores encrypted AES-256-GCM records locally. Your master password is never saved and is verified strictly by AEAD decryption. Remember to export backups in case browser site data is cleared.
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span>Auto-lock:</span>
            <select
              value={autoLockSec}
              onChange={(e) => {
                const sec = Number(e.target.value);
                setAutoLockSec(sec);
                setIdleRemaining(sec);
              }}
              className="h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            >
              {AUTO_LOCK_OPTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  {sec / 60} min ({sec}s)
                </option>
              ))}
            </select>
          </label>
          {!unlocked ? (
            <>
              <input
                type="password"
                value={master}
                onChange={(e) => setMaster(e.target.value)}
                placeholder={hasVerifier ? 'Enter Master Password to Unlock...' : 'Create Master Password for Local Notebook...'}
                className="flex-1 min-w-[220px] h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button type="button" onClick={handleUnlockOrInit} className="px-4 h-10 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5">
                <Unlock className="w-4 h-4" />
                <span>{hasVerifier ? 'Unlock Notebook' : 'Initialize Encrypted Notebook'}</span>
              </button>
            </>
          ) : (
            <div className="w-full flex flex-wrap justify-between items-center gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                Session Unlocked · Auto-locks in {Math.floor(idleRemaining / 60)}:{String(idleRemaining % 60).padStart(2, '0')}
              </span>
              <div className="flex gap-2">
                <button type="button" onClick={exportEncryptedBackup} className="px-3 py-1.5 rounded border border-emerald-400 font-semibold">Export Encrypted Backup</button>
                <button type="button" onClick={lockNow} className="px-3 py-1.5 rounded bg-slate-900 text-white font-semibold inline-flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" /> Lock Now
                </button>
              </div>
            </div>
          )}
        </div>

        {err && <p className="text-rose-600 font-medium">{err}</p>}

        {unlocked && (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="font-semibold">Add Encrypted Account Entry</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Service / Label" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username / Email" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="text" value={secretPw} onChange={(e) => setSecretPw(e.target.value)} placeholder="Password / Recovery Code" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional private notes / backup codes..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={saveEntry} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Encrypt & Save Entry</button>
          </div>
        )}

        <div className="space-y-2">
          <div className="font-semibold">Stored Encrypted Entries ({rows.length})</div>
          {rows.length === 0 && <p className="text-slate-500">No entries saved yet.</p>}
          {rows.map((r) => (
            <div key={r.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-start gap-2">
              <div className="space-y-1">
                <div className="font-semibold">{r.label}</div>
                {revealed[r.id] && (
                  <div className="font-mono text-[11px] bg-slate-50 dark:bg-slate-950 p-2 rounded border border-slate-200 dark:border-slate-800 space-y-0.5">
                    <div>User: {revealed[r.id].username || '—'}</div>
                    <div>Secret: <strong>{revealed[r.id].password || '—'}</strong></div>
                    {revealed[r.id].notes && <div>Notes: {revealed[r.id].notes}</div>}
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                {unlocked && (
                  <button
                    type="button"
                    onClick={() => (revealed[r.id] ? setRevealed((x) => { const n = {...x}; delete n[r.id]; return n; }) : revealEntry(r))}
                    className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-medium"
                  >
                    {revealed[r.id] ? 'Hide' : 'Decrypt'}
                  </button>
                )}
                <button type="button" onClick={async () => { await dbDelete('vault', r.id); loadVault(); }} className="px-2.5 py-1 rounded text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 279. Encryption Key Generator
export const B3EncryptionKeyTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [bits, setBits] = useState<128 | 192 | 256>(256);
  const [keyData, setKeyData] = useState(() => generateEncryptionKey(256));

  const regen = (b = bits) => setKeyData(generateEncryptionKey(b));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={keyData.hex}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          {([128, 192, 256] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => { setBits(b); regen(b); }}
              className={`px-3 py-1.5 rounded-lg border font-mono font-semibold ${bits === b ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
            >
              {b}-bit ({b / 8} bytes)
            </button>
          ))}
          <button type="button" onClick={() => regen()} className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold inline-flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5" /> Regenerate CSPRNG Key
          </button>
        </div>

        <div className="space-y-2 font-mono text-[11px]">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 break-all">
            <div className="text-slate-500 mb-0.5">Hexadecimal</div>
            <div className="font-bold">{keyData.hex}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 break-all">
            <div className="text-slate-500 mb-0.5">Base64</div>
            <div>{keyData.base64}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 break-all">
            <div className="text-slate-500 mb-0.5">Base64URL</div>
            <div>{keyData.base64url}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 break-all">
            <div className="text-slate-500 mb-0.5">Byte Array</div>
            <div>{keyData.byteArray}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => downloadText(JSON.stringify(keyData, null, 2), `aes-${keyData.bits}-key.json`, 'application/json')}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
        >
          Export Key Formats JSON
        </button>
      </div>
    </ToolShell>
  );
};
