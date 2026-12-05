import React, {useEffect, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut, decryptJsonWithPassphrase, encryptJsonWithPassphrase} from '../../storage/db';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  B3EncryptionKeyTool,
  B3FileChecksumTool,
  B3FileDecryptTool,
  B3FileEncryptTool,
  B3HashVerifierTool,
  B3PassphraseTool,
  B3PasswordNotebookTool,
  B3PasswordStrengthTool,
  B3RandomTokenTool,
  B3SecurePasswordTool,
  B3TextDecryptTool,
  B3TextEncryptTool,
} from './batch03CryptoVault';
import {
  B3ExposureChecklistTool,
  B3FileSignatureTool,
  B3IncidentNotebookTool,
  B3MetadataPrivacyTool,
  B3PasswordReuseTool,
  B3PermissionAuditTool,
  B3PrivacyRedactorTool,
  B3RandomnessTesterTool,
  B3SecureDeleteGuideTool,
  B3SecurityHeadersTool,
  B3TlsCertViewerTool,
  B3TrackingLinksTool,
  B3UrlSafetyTool,
} from './batch03PrivacyInspect';

const WORD_LIST = ['amber', 'anchor', 'breeze', 'canyon', 'cedar', 'cipher', 'cobalt', 'compass', 'coral', 'crest', 'delta', 'ember', 'falcon', 'fjord', 'flint', 'forest', 'galaxy', 'glacier', 'granite', 'harbor', 'horizon', 'indigo', 'island', 'ivory', 'jasper', 'kestrel', 'lagoon', 'lantern', 'marble', 'meadow', 'meteor', 'nebula', 'north', 'obsidian', 'olive', 'opal', 'orbit', 'osprey', 'pebble', 'phoenix', 'pine', 'planet', 'prism', 'quartz', 'raven', 'ridge', 'river', 'saffron', 'sierra', 'silver', 'solar', 'spruce', 'summit', 'timber', 'topaz', 'tundra', 'valley', 'velvet', 'verge', 'willow', 'zenith', 'zephyr'];

const PasswordEntropyTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [len, setLen] = useState(16);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [pw, setPw] = useState('');
  const [phrase, setPhrase] = useState('');
  const [pinLen, setPinLen] = useState(6);
  const [pin, setPin] = useState('');
  const [hexToken, setHexToken] = useState('');

  const generate = () => {
    let pool = '';
    if (upper) pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    if (lower) pool += 'abcdefghijklmnopqrstuvwxyz';
    if (digits) pool += '0123456789';
    if (symbols) pool += '!@#$%^&*()-_=+[]{}|;:,.?';
    if (!pool) pool = 'abcdefghijklmnopqrstuvwxyz';
    const rnd = crypto.getRandomValues(new Uint32Array(len));
    setPw(Array.from(rnd, (x) => pool[x % pool.length]).join(''));

    const prnd = crypto.getRandomValues(new Uint32Array(5));
    setPhrase(Array.from(prnd, (x) => WORD_LIST[x % WORD_LIST.length]).join('-'));

    const pinRnd = crypto.getRandomValues(new Uint32Array(pinLen));
    setPin(Array.from(pinRnd, (x) => String(x % 10)).join(''));

    const tokRnd = crypto.getRandomValues(new Uint8Array(24));
    setHexToken(Array.from(tokRnd, (b) => b.toString(16).padStart(2, '0')).join(''));
  };

  useEffect(() => { generate(); }, []);

  const poolSize = (upper ? 26 : 0) + (lower ? 26 : 0) + (digits ? 10 : 0) + (symbols ? 24 : 0);
  const entropyBits = pw.length * Math.log2(Math.max(1, poolSize || 26));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={pw}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-lg font-bold break-all">
          {pw}
        </div>
        <div className="text-xs font-mono text-slate-600 dark:text-slate-400 space-y-1">
          <div>Estimated Entropy: <strong>{entropyBits.toFixed(1)} bits</strong> · Passphrase: <strong>{phrase}</strong></div>
          <div>PIN ({pinLen} digits): <strong>{pin}</strong> · 192-bit Hex Token: <strong>{hexToken}</strong></div>
        </div>
        <div className="flex flex-wrap gap-4 text-xs items-center">
          <label>Length ({len}) <input type="range" min={8} max={48} value={len} onChange={(e) => setLen(Number(e.target.value))} className="ml-2" /></label>
          <label>PIN ({pinLen}) <input type="range" min={4} max={12} value={pinLen} onChange={(e) => setPinLen(Number(e.target.value))} className="ml-2" /></label>
          <label><input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} /> A-Z</label>
          <label><input type="checkbox" checked={lower} onChange={(e) => setLower(e.target.checked)} /> a-z</label>
          <label><input type="checkbox" checked={digits} onChange={(e) => setDigits(e.target.checked)} /> 0-9</label>
          <label><input type="checkbox" checked={symbols} onChange={(e) => setSymbols(e.target.checked)} /> Symbols</label>
        </div>
        <button type="button" onClick={generate} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Generate New Crypto-Random Set</button>
      </div>
    </ToolShell>
  );
};

const HashChecksumTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [alg, setAlg] = useState<'SHA-256' | 'SHA-512' | 'SHA-1'>('SHA-256');
  const [text, setText] = useState('verify-integrity');
  const [hash, setHash] = useState('');
  const [expected, setExpected] = useState('');

  const hashBuf = async (buf: ArrayBuffer) => {
    const d = await crypto.subtle.digest(alg, buf);
    setHash(Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join(''));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={hash}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-3 items-center text-xs">
          <select value={alg} onChange={(e) => setAlg(e.target.value as typeof alg)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
            <option value="SHA-256">SHA-256</option>
            <option value="SHA-512">SHA-512</option>
            <option value="SHA-1">SHA-1 (legacy)</option>
          </select>
          <input type="file" onChange={async (e) => { const f = e.target.files?.[0]; if (f) await hashBuf(await f.arrayBuffer()); }} />
        </div>
        <div className="flex gap-2">
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <button type="button" onClick={() => hashBuf(new TextEncoder().encode(text).buffer)} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Hash Text</button>
        </div>
        {hash && <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs break-all">{hash}</div>}
        <input type="text" value={expected} onChange={(e) => setExpected(e.target.value)} placeholder="Paste expected checksum to verify match..." className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        {expected && hash && (
          <div className={`text-xs font-semibold ${expected.trim().toLowerCase() === hash.toLowerCase() ? 'text-emerald-600' : 'text-rose-600'}`}>
            {expected.trim().toLowerCase() === hash.toLowerCase() ? 'Checksum Verified: Exact Match' : 'Mismatch: Computed hash differs from expected checksum'}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const EncryptDecryptTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [plain, setPlain] = useState('Sensitive text to encrypt locally.');
  const [pass, setPass] = useState('');
  const [out, setOut] = useState('');
  const [err, setErr] = useState('');
  const [clearSec, setClearSec] = useState(0);

  const deriveAesKey = async (pw: string, salt: Uint8Array, usage: KeyUsage[]) => {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      {name: 'PBKDF2', salt: salt as BufferSource, iterations: 120000, hash: 'SHA-256'},
      base,
      {name: 'AES-GCM', length: 256},
      false,
      usage,
    );
  };

  const encryptFile = async (f: File | undefined) => {
    if (!f || !pass) { setErr('Enter passphrase before encrypting a file.'); return; }
    setErr('');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(pass, salt, ['encrypt']);
    const cipher = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, await f.arrayBuffer()));
    const envelope = new Uint8Array(4 + 16 + 12 + cipher.byteLength);
    envelope.set([69, 69, 78, 67], 0); // EENC
    envelope.set(salt, 4);
    envelope.set(iv, 20);
    envelope.set(cipher, 32);
    downloadBlob(new Blob([envelope], {type: 'application/octet-stream'}), `${f.name}.eenc`);
  };

  const decryptFile = async (f: File | undefined) => {
    if (!f || !pass) { setErr('Enter passphrase before decrypting a file.'); return; }
    setErr('');
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      if (buf.length < 32 || String.fromCharCode(...buf.slice(0, 4)) !== 'EENC') throw new Error('Invalid format');
      const salt = buf.slice(4, 20);
      const iv = buf.slice(20, 32);
      const key = await deriveAesKey(pass, salt, ['decrypt']);
      const plainBuf = await crypto.subtle.decrypt({name: 'AES-GCM', iv}, key, buf.slice(32));
      downloadBlob(new Blob([plainBuf]), f.name.replace(/\.eenc$/i, '') || 'decrypted.bin');
    } catch {
      setErr('Binary file decryption failed (wrong passphrase or invalid .eenc file).');
    }
  };

  const copyWithAutoClear = async (txt: string) => {
    await navigator.clipboard.writeText(txt);
    setClearSec(15);
    const id = setInterval(() => {
      setClearSec((s) => {
        if (s <= 1) {
          clearInterval(id);
          navigator.clipboard?.writeText('').catch(() => {});
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };

  const doEncrypt = async () => {
    setErr('');
    if (!pass) { setErr('Passphrase required.'); return; }
    setOut(await encryptJsonWithPassphrase({text: plain}, pass));
  };

  const doDecrypt = async () => {
    setErr('');
    try {
      const dec = await decryptJsonWithPassphrase<{text: string}>(out || plain, pass);
      setPlain(dec.text);
    } catch {
      setErr('Decryption failed (wrong passphrase or corrupted payload).');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={out}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Master Passphrase (never saved)" className="w-full sm:w-80 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
        <textarea rows={4} value={plain} onChange={(e) => setPlain(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={doEncrypt} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Encrypt Text (AES-256-GCM)</button>
          <button type="button" onClick={doDecrypt} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">Decrypt Text</button>
          {out && (
            <button type="button" onClick={() => copyWithAutoClear(out)} className="px-3 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-semibold">
              {clearSec > 0 ? `Clipboard clears in ${clearSec}s` : 'Copy w/ 15s Auto-Clear'}
            </button>
          )}
        </div>
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div><label className="block font-semibold mb-1">Encrypt Binary File → .eenc</label><input type="file" onChange={(e) => encryptFile(e.target.files?.[0])} /></div>
          <div><label className="block font-semibold mb-1">Decrypt .eenc File</label><input type="file" accept=".eenc" onChange={(e) => decryptFile(e.target.files?.[0])} /></div>
        </div>
        {err && <p className="text-xs text-rose-600">{err}</p>}
        {out && <textarea rows={3} value={out} onChange={(e) => setOut(e.target.value)} className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]" />}
      </div>
    </ToolShell>
  );
};

interface VaultRecord { id: string; title: string; payload: string; updatedAt: number; }

const VaultTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [master, setMaster] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [records, setRecords] = useState<VaultRecord[]>([]);
  const [title, setTitle] = useState('');
  const [secret, setSecret] = useState('');
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');

  const load = async () => {
    const items = await dbGetAll<VaultRecord>('vault');
    setRecords(items.sort((a, b) => b.updatedAt - a.updatedAt));
  };

  useEffect(() => { load(); }, []);

  const addSecret = async () => {
    if (!master || !title.trim() || !secret.trim()) return;
    const payload = await encryptJsonWithPassphrase({secret}, master);
    await dbPut('vault', {id: `v_${Date.now()}`, title: title.trim(), payload, updatedAt: Date.now()});
    setTitle(''); setSecret('');
    load();
  };

  const reveal = async (rec: VaultRecord) => {
    setErr('');
    try {
      const dec = await decryptJsonWithPassphrase<{secret: string}>(rec.payload, master);
      setRevealed((r) => ({...r, [rec.id]: dec.secret}));
    } catch {
      setErr(`Cannot decrypt "${rec.title}" with current passphrase.`);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Secrets are encrypted in-browser with PBKDF2-SHA256 + AES-256-GCM before writing to IndexedDB. Your passphrase is never persisted.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap gap-2 items-center">
          <input type="password" value={master} onChange={(e) => setMaster(e.target.value)} placeholder="Vault Master Passphrase..." className="flex-1 min-w-[200px] h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs" />
          <button type="button" disabled={!master} onClick={() => setUnlocked((u) => !u)} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 text-xs font-semibold">
            {unlocked ? 'Lock Session' : 'Unlock Vault'}
          </button>
        </div>
        {err && <p className="text-xs text-rose-600">{err}</p>}
        {unlocked && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Entry title (e.g. GitHub Recovery Codes)" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="text" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Secret note / codes" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <button type="button" onClick={addSecret} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Encrypt & Save to Vault</button>
          </>
        )}
        <div className="space-y-2">
          {records.map((rec) => (
            <div key={rec.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2 text-xs">
              <div>
                <div className="font-semibold">{rec.title}</div>
                {revealed[rec.id] && <div className="font-mono text-emerald-700 dark:text-emerald-400 mt-1">{revealed[rec.id]}</div>}
              </div>
              <div className="flex gap-2">
                <button type="button" disabled={!master} onClick={() => reveal(rec)} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 disabled:opacity-40">Decrypt</button>
                <button type="button" onClick={async () => { await dbDelete('vault', rec.id); load(); }} className="px-2.5 py-1 rounded text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

function base32ToBytes(b32: string): Uint8Array {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = b32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, val = 0;
  const out: number[] = [];
  for (const ch of clean) {
    val = (val << 5) | alpha.indexOf(ch);
    bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return new Uint8Array(out);
}

const TotpTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [secret, setSecret] = useState('JBSWY3DPEHPK3PXP');
  const [code, setCode] = useState('------');
  const [remSec, setRemSec] = useState(30);

  useEffect(() => {
    const update = async () => {
      try {
        const cleanSecret = secret.startsWith('otpauth://')
          ? new URL(secret).searchParams.get('secret') || ''
          : secret;
        const keyBytes = base32ToBytes(cleanSecret);
        if (!keyBytes.length) { setCode('Invalid Base32'); return; }
        const epoch = Math.floor(Date.now() / 1000);
        setRemSec(30 - (epoch % 30));
        const counter = Math.floor(epoch / 30);
        const buf = new ArrayBuffer(8);
        new DataView(buf).setUint32(4, counter, false);
        const key = await crypto.subtle.importKey('raw', keyBytes as BufferSource, {name: 'HMAC', hash: 'SHA-1'}, false, ['sign']);
        const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
        const offset = sig[sig.length - 1] & 0x0f;
        const bin = ((sig[offset] & 0x7f) << 24) | (sig[offset + 1] << 16) | (sig[offset + 2] << 8) | sig[offset + 3];
        setCode(String(bin % 1000000).padStart(6, '0'));
      } catch {
        setCode('Error');
      }
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [secret]);

  let otpInfo: {issuer: string; label: string; algo: string; digits: string; period: string} | null = null;
  if (secret.startsWith('otpauth://')) {
    try {
      const u = new URL(secret);
      otpInfo = {
        label: decodeURIComponent(u.pathname.replace(/^\/+/, '')),
        issuer: u.searchParams.get('issuer') || '—',
        algo: u.searchParams.get('algorithm') || 'SHA1',
        digits: u.searchParams.get('digits') || '6',
        period: u.searchParams.get('period') || '30',
      };
    } catch { /* ignore */ }
  }

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={code}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="text" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Base32 secret or otpauth:// URI" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="font-mono text-3xl font-extrabold tracking-widest text-blue-600 dark:text-blue-400">{code}</div>
          <div className="text-xs font-mono text-slate-500">Refreshes in {remSec}s</div>
        </div>
        {otpInfo && (
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-mono text-xs">
            otpauth URI: Account <strong>{otpInfo.label}</strong> · Issuer: {otpInfo.issuer} · {otpInfo.algo} / {otpInfo.digits} digits / {otpInfo.period}s
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const PHISH_QUIZ = [
  {prompt: 'https://paypa1.com/login-verify', safe: false, why: 'Lookalike typo domain ("1" instead of "l").'},
  {prompt: 'https://accounts.google.com/signin', safe: true, why: 'Exact official domain over HTTPS.'},
  {prompt: 'http://198.51.100.4/bank/reset?next=http://evil.org', safe: false, why: 'Plain HTTP + raw IPv4 + open redirect query parameter.'},
];

const CertUrlInspectTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [urlInput, setUrlInput] = useState('https://xn--pple-43d.com/login?redirect=http://verify.example');
  const [pem, setPem] = useState('');
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizFeedback, setQuizFeedback] = useState('');

  let safetyNotes: string[] = [];
  try {
    const u = new URL(urlInput);
    if (u.protocol !== 'https:') safetyNotes.push('Warning: Uses unencrypted HTTP.');
    if (u.hostname.startsWith('xn--')) safetyNotes.push('Warning: Punycode / IDN homoglyph domain detected.');
    if (/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) safetyNotes.push('Notice: Direct raw IPv4 host instead of domain.');
    if (u.searchParams.has('redirect') || u.searchParams.has('next') || u.searchParams.has('url')) safetyNotes.push('Notice: Open-redirect query parameter present.');
    if (safetyNotes.length === 0) safetyNotes.push('No obvious structural URL anomalies detected locally.');
  } catch {
    safetyNotes = ['Enter a full URL starting with https:// or http://'];
  }

  const pemInfo = pem.includes('BEGIN CERTIFICATE')
    ? `Valid PEM block envelope detected (${formatBytes(pem.length)}). Use Suite 14 TLS Inspector for live remote server certificate chains.`
    : '';

  const curQ = PHISH_QUIZ[quizIdx % PHISH_QUIZ.length];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="space-y-2">
          <label className="text-xs font-semibold">URL Homoglyph & Phishing Structure Analyzer</label>
          <input type="text" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
            {safetyNotes.map((n, i) => <div key={i}>{n}</div>)}
          </div>
        </div>
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="font-semibold">Phishing Awareness Check ({quizIdx + 1}/{PHISH_QUIZ.length})</div>
          <div className="font-mono p-2 rounded bg-slate-50 dark:bg-slate-950 break-all">{curQ.prompt}</div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setQuizFeedback((curQ.safe ? 'Correct! ' : 'Watch out! ') + curQ.why)} className="px-3 py-1 rounded bg-emerald-600 text-white">Looks Safe</button>
            <button type="button" onClick={() => setQuizFeedback((!curQ.safe ? 'Correct! ' : 'Actually safe: ') + curQ.why)} className="px-3 py-1 rounded bg-rose-600 text-white">Suspicious</button>
            <button type="button" onClick={() => { setQuizIdx((i) => (i + 1) % PHISH_QUIZ.length); setQuizFeedback(''); }} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Next URL</button>
          </div>
          {quizFeedback && <p className="font-medium text-slate-700 dark:text-slate-300">{quizFeedback}</p>}
        </div>
        <div className="space-y-2">
          <label className="text-xs font-semibold">PEM Certificate Envelope Inspector</label>
          <textarea rows={3} value={pem} onChange={(e) => setPem(e.target.value)} placeholder="-----BEGIN CERTIFICATE-----..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          {pemInfo && <p className="text-xs text-slate-600 dark:text-slate-400">{pemInfo}</p>}
        </div>
      </div>
    </ToolShell>
  );
};

const PrivacyToolsView: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('Contact john.doe@example.com or +1-555-234-5678, SSN 123-45-6789');
  const [perms, setPerms] = useState<Array<[string, string]>>([]);
  const [webAuthnSupport, setWebAuthnSupport] = useState<string>('Checking...');
  const [checks, setChecks] = useState<Record<string, boolean>>({mfa: true, vault: false, backup: false, updates: true});

  useEffect(() => {
    const names = ['geolocation', 'notifications', 'camera', 'microphone'] as PermissionName[];
    Promise.all(
      names.map(async (n) => {
        try {
          const r = await navigator.permissions.query({name: n});
          return [n, r.state] as [string, string];
        } catch {
          return [n, 'unsupported'] as [string, string];
        }
      }),
    ).then(setPerms);

    if (typeof window !== 'undefined' && 'PublicKeyCredential' in window && window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
      window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        .then((ok) => setWebAuthnSupport(ok ? 'Supported (Platform Passkey / Biometrics ready)' : 'PublicKeyCredential present, no platform authenticator'))
        .catch(() => setWebAuthnSupport('Unavailable in this browser context'));
    } else {
      setWebAuthnSupport('WebAuthn API unavailable');
    }
  }, []);

  const redacted = raw
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_SSN]')
    .replace(/\+?\d[\d\s-]{8,}\d/g, '[REDACTED_PHONE]');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={redacted}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5 text-xs">
        <div className="space-y-2">
          <h3 className="text-sm font-bold">Sensitive Pattern Redactor (Email, Phone, SSN)</h3>
          <textarea rows={3} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono">{redacted}</div>
          <button type="button" onClick={() => downloadText(redacted, 'redacted.txt')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export Redacted Text</button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="space-y-2">
            <h4 className="font-semibold">Browser Permissions & WebAuthn</h4>
            <div className="space-y-1 font-mono">
              {perms.map(([k, v]) => <div key={k} className="flex justify-between p-1.5 rounded bg-slate-50 dark:bg-slate-950"><span>{k}</span><strong>{v}</strong></div>)}
              <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-950">Passkey: <strong>{webAuthnSupport}</strong></div>
            </div>
          </div>
          <div className="space-y-2">
            <h4 className="font-semibold">Personal Security & Recovery Checklist</h4>
            {([
              ['mfa', 'Hardware/TOTP 2FA enabled on primary accounts'],
              ['vault', 'Unique 16+ char passwords stored in encrypted vault'],
              ['backup', 'Offline encrypted JSON backup exported'],
              ['updates', 'OS & browser security updates current'],
            ] as const).map(([k, lbl]) => (
              <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={!!checks[k]} onChange={(e) => setChecks((c) => ({...c, [k]: e.target.checked}))} /> {lbl}</label>
            ))}
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1 text-slate-600 dark:text-slate-400">
          <div className="font-semibold text-slate-900 dark:text-white">Honest Secure File Deletion Note</div>
          <p>In web browsers and modern flash/SSD storage with wear-leveling, deleting a file or clearing IndexedDB removes logical references only and cannot guarantee forensic erasure of physical NAND blocks. Use full-disk device encryption for sensitive files.</p>
        </div>
      </div>
    </ToolShell>
  );
};

const Suite10View: React.FC<ToolComponentProps> = (props) => {
  switch (props.tool.componentKey) {
    case 's10-passwords': return <PasswordEntropyTool {...props} />;
    case 's10-hash': return <HashChecksumTool {...props} />;
    case 's10-encrypt': return <EncryptDecryptTool {...props} />;
    case 's10-vault': return <VaultTool {...props} />;
    case 's10-totp': return <TotpTool {...props} />;
    case 's10-inspect': return <CertUrlInspectTool {...props} />;
    case 's10-privacy': return <PrivacyToolsView {...props} />;
    // Batch 03 (Tools 256–280)
    case 's10-b3-pw-strength': return <B3PasswordStrengthTool {...props} />;
    case 's10-b3-pw-secure': return <B3SecurePasswordTool {...props} />;
    case 's10-b3-passphrase': return <B3PassphraseTool {...props} />;
    case 's10-b3-token-gen': return <B3RandomTokenTool {...props} />;
    case 's10-b3-hash-verify': return <B3HashVerifierTool {...props} />;
    case 's10-b3-file-checksum': return <B3FileChecksumTool {...props} />;
    case 's10-b3-text-enc': return <B3TextEncryptTool {...props} />;
    case 's10-b3-file-enc': return <B3FileEncryptTool {...props} />;
    case 's10-b3-text-dec': return <B3TextDecryptTool {...props} />;
    case 's10-b3-file-dec': return <B3FileDecryptTool {...props} />;
    case 's10-b3-pw-notebook': return <B3PasswordNotebookTool {...props} />;
    case 's10-b3-redactor': return <B3PrivacyRedactorTool {...props} />;
    case 's10-b3-meta-privacy': return <B3MetadataPrivacyTool {...props} />;
    case 's10-b3-track-links': return <B3TrackingLinksTool {...props} />;
    case 's10-b3-url-safety': return <B3UrlSafetyTool {...props} />;
    case 's10-b3-file-sig': return <B3FileSignatureTool {...props} />;
    case 's10-b3-random-test': return <B3RandomnessTesterTool {...props} />;
    case 's10-b3-delete-guide': return <B3SecureDeleteGuideTool {...props} />;
    case 's10-b3-perm-audit': return <B3PermissionAuditTool {...props} />;
    case 's10-b3-sec-headers': return <B3SecurityHeadersTool {...props} />;
    case 's10-b3-tls-viewer': return <B3TlsCertViewerTool {...props} />;
    case 's10-b3-exposure-list': return <B3ExposureChecklistTool {...props} />;
    case 's10-b3-pw-reuse': return <B3PasswordReuseTool {...props} />;
    case 's10-b3-key-gen': return <B3EncryptionKeyTool {...props} />;
    case 's10-b3-incident-log': return <B3IncidentNotebookTool {...props} />;
    default: return <PasswordEntropyTool {...props} />;
  }
};

export default Suite10View;
