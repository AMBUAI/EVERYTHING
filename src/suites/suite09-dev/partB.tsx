import React, {useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';

interface TableData {
  cols: string[];
  rows: Record<string, string | number>[];
}

export const SqlSandboxTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [query, setQuery] = useState(
    "CREATE TABLE items (id, name, price);\nINSERT INTO items VALUES (1, 'Notebook', 12), (2, 'Pen', 3), (3, 'Lamp', 45);\nSELECT id, name, price FROM items WHERE price >= 10 ORDER BY price DESC;"
  );
  const [result, setResult] = useState<{cols: string[]; rows: Record<string, string | number>[]; msg: string}>({
    cols: [], rows: [], msg: 'Click Run SQL to execute against the in-memory sandbox.',
  });

  const runSql = () => {
    const tables: Record<string, TableData> = {};
    const stmts = query.split(';').map((s) => s.trim()).filter(Boolean);
    let lastCols: string[] = [];
    let lastRows: Record<string, string | number>[] = [];
    let msg = '';

    try {
      for (const st of stmts) {
        const createM = st.match(/^CREATE\s+TABLE\s+(\w+)\s*\(([^)]+)\)$/i);
        if (createM) {
          const cols = createM[2].split(',').map((c) => c.trim().split(/\s+/)[0]);
          tables[createM[1].toLowerCase()] = {cols, rows: []};
          msg = `Created table ${createM[1]}`;
          continue;
        }
        const insM = st.match(/^INSERT\s+INTO\s+(\w+)\s+VALUES\s+(.+)$/i);
        if (insM) {
          const tbl = tables[insM[1].toLowerCase()];
          if (!tbl) throw new Error(`Unknown table: ${insM[1]}`);
          const tuples = [...insM[2].matchAll(/\(([^)]+)\)/g)];
          for (const tup of tuples) {
            const vals = tup[1].split(',').map((v) => {
              const s = v.trim();
              if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) return s.slice(1, -1);
              const n = Number(s);
              return Number.isFinite(n) && s !== '' ? n : s;
            });
            const row: Record<string, string | number> = {};
            tbl.cols.forEach((c, idx) => { row[c] = vals[idx] ?? ''; });
            tbl.rows.push(row);
          }
          msg = `Inserted ${tuples.length} row(s) into ${insM[1]}`;
          continue;
        }
        const selM = st.match(/^SELECT\s+(.+?)\s+FROM\s+(\w+)(?:\s+WHERE\s+(.+?))?(?:\s+ORDER\s+BY\s+(\w+)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i);
        if (selM) {
          const tbl = tables[selM[2].toLowerCase()];
          if (!tbl) throw new Error(`Unknown table: ${selM[2]}`);
          const cols = selM[1].trim() === '*' ? tbl.cols : selM[1].split(',').map((c) => c.trim());
          let rows = [...tbl.rows];
          if (selM[3]) {
            const w = selM[3].match(/^(\w+)\s*(=|!=|>=|<=|>|<)\s*(.+)$/);
            if (w) {
              const [, col, op, rawV] = w;
              const vStr = rawV.trim().replace(/^['"]|['"]$/g, '');
              const vNum = Number(vStr);
              rows = rows.filter((r) => {
                const cell = r[col];
                const cmp = typeof cell === 'number' && Number.isFinite(vNum) ? cell - vNum : String(cell).localeCompare(vStr);
                if (op === '=') return cmp === 0;
                if (op === '!=') return cmp !== 0;
                if (op === '>') return cmp > 0;
                if (op === '<') return cmp < 0;
                if (op === '>=') return cmp >= 0;
                if (op === '<=') return cmp <= 0;
                return true;
              });
            }
          }
          if (selM[4]) {
            const oCol = selM[4];
            const desc = selM[5]?.toUpperCase() === 'DESC';
            rows.sort((a, b) => {
              const va = a[oCol], vb = b[oCol];
              const d = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
              return desc ? -d : d;
            });
          }
          if (selM[6]) rows = rows.slice(0, Number(selM[6]));
          lastCols = cols;
          lastRows = rows;
          msg = `${rows.length} row(s) returned`;
          continue;
        }
        throw new Error(`Unsupported or malformed statement: ${st}`);
      }
      setResult({cols: lastCols, rows: lastRows, msg});
    } catch (e) {
      setResult({cols: [], rows: [], msg: e instanceof Error ? e.message : 'SQL execution error'});
    }
  };

  const formatSql = () => {
    const kws = ['SELECT', 'FROM', 'WHERE', 'ORDER BY', 'GROUP BY', 'HAVING', 'LIMIT', 'INSERT INTO', 'VALUES', 'CREATE TABLE', 'LEFT JOIN', 'INNER JOIN'];
    let formatted = query.replace(/\s+/g, ' ').trim();
    for (const kw of kws) {
      formatted = formatted.replace(new RegExp(`\\b${kw}\\b`, 'gi'), `\n${kw}`);
    }
    setQuery(formatted.replace(/;\s*/g, ';\n').trim());
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Executes CREATE TABLE, INSERT INTO, and SELECT ... WHERE ... ORDER BY ... LIMIT entirely in a safe local memory table.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={5} value={query} onChange={(e) => setQuery(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <button type="button" onClick={runSql} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Run SQL</button>
            <button type="button" onClick={formatSql} className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium">Format SQL</button>
          </div>
          <span className="text-xs font-mono text-slate-500">{result.msg}</span>
        </div>
        {result.cols.length > 0 && (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left text-xs font-mono">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">{result.cols.map((c) => <th key={c} className="p-2">{c}</th>)}</tr></thead>
              <tbody>{result.rows.map((r, i) => <tr key={i} className="border-t border-slate-100 dark:border-slate-800">{result.cols.map((c) => <td key={c} className="p-2">{String(r[c] ?? '')}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

export const HexViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fileInfo, setFileInfo] = useState<{name: string; size: number; dump: string} | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const slice = new Uint8Array(await file.slice(0, 2048).arrayBuffer());
    const lines: string[] = [];
    for (let i = 0; i < slice.length; i += 16) {
      const row = slice.slice(i, i + 16);
      const offset = i.toString(16).padStart(8, '0');
      const hex = Array.from(row, (b) => b.toString(16).padStart(2, '0')).join(' ').padEnd(47, ' ');
      const ascii = Array.from(row, (b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.')).join('');
      lines.push(`${offset}  ${hex}  |${ascii}|`);
    }
    setFileInfo({name: file.name, size: file.size, dump: lines.join('\n')});
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Inspects the first 2,048 bytes of any selected file locally as offset + hex + ASCII.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
        {fileInfo && (
          <>
            <div className="text-xs font-mono text-slate-500">{fileInfo.name} · {formatBytes(fileInfo.size)}</div>
            <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] overflow-x-auto max-h-80">{fileInfo.dump}</pre>
          </>
        )}
      </div>
    </ToolShell>
  );
};

export const WebDevUtilsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [urlStr, setUrlStr] = useState('https://example.org:8080/tools/convert?from=cm&to=in#result');
  const [hexColor, setHexColor] = useState('#2563eb');
  const [b64DataUri, setB64DataUri] = useState('');

  const parsedUrl = useMemo(() => {
    try {
      const u = new URL(urlStr);
      return {ok: true, protocol: u.protocol, host: u.host, pathname: u.pathname, params: [...u.searchParams.entries()], hash: u.hash};
    } catch {
      return {ok: false};
    }
  }, [urlStr]);

  const rgb = useMemo(() => {
    const clean = hexColor.replace('#', '');
    const n = parseInt(clean.length === 3 ? clean.replace(/./g, (c) => c + c) : clean, 16);
    if (Number.isNaN(n)) return {r: 0, g: 0, b: 0};
    return {r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255};
  }, [hexColor]);

  const onFileB64 = (f: File | undefined) => {
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setB64DataUri(String(reader.result || ''));
    reader.readAsDataURL(f);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">URL & Query String Parser</h3>
          <input type="text" value={urlStr} onChange={(e) => setUrlStr(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          {parsedUrl.ok ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs">
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Protocol: {parsedUrl.protocol} · Host: {parsedUrl.host}</div>
              <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Path: {parsedUrl.pathname} · Hash: {parsedUrl.hash || '—'}</div>
              <div className="sm:col-span-2 p-2.5 rounded border border-slate-200 dark:border-slate-800">Params: {JSON.stringify(parsedUrl.params)}</div>
            </div>
          ) : <p className="text-xs text-rose-600">Enter a valid URL including scheme (https://...)</p>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-bold">Color Code Converter</h3>
            <div className="flex items-center gap-3">
              <input type="color" value={hexColor} onChange={(e) => setHexColor(e.target.value)} className="w-12 h-10 rounded cursor-pointer" />
              <div className="font-mono text-xs space-y-0.5">
                <div>HEX: {hexColor.toUpperCase()}</div>
                <div>RGB: rgb({rgb.r}, {rgb.g}, {rgb.b})</div>
              </div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="text-sm font-bold">File → Base64 Data URI</h3>
            <input type="file" onChange={(e) => onFileB64(e.target.files?.[0])} className="text-xs" />
            {b64DataUri && <textarea rows={2} readOnly value={b64DataUri} className="w-full p-2 rounded border border-slate-200 dark:border-slate-800 font-mono text-[10px]" />}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export const IdsHashesCronTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('EVERYTHING-local-hash');
  const [sha256, setSha256] = useState('');
  const [uuids, setUuids] = useState<string[]>(() => [crypto.randomUUID()]);
  const [cron, setCron] = useState('0 9 * * 1-5');

  const computeSha = async (val: string) => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(val));
    setSha256(Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join(''));
  };

  const makeUlid = () => {
    const ENCODING = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    let t = Date.now();
    let ts = '';
    for (let i = 0; i < 10; i++) { ts = ENCODING[t % 32] + ts; t = Math.floor(t / 32); }
    const rnd = crypto.getRandomValues(new Uint8Array(16));
    let rand = '';
    for (let i = 0; i < 16; i++) rand += ENCODING[rnd[i] % 32];
    return ts + rand;
  };

  const cronParts = cron.trim().split(/\s+/);
  const cronDesc = cronParts.length === 5
    ? `Minute(${cronParts[0]}) · Hour(${cronParts[1]}) · Day(${cronParts[2]}) · Month(${cronParts[3]}) · Weekday(${cronParts[4]})`
    : 'Standard 5-field cron requires 5 space-separated tokens.';

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="text-sm font-bold">SHA-256 Hash Generator</h3>
          <div className="flex gap-2">
            <input type="text" value={text} onChange={(e) => setText(e.target.value)} className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
            <button type="button" onClick={() => computeSha(text)} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-medium">Hash</button>
          </div>
          {sha256 && <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono text-xs break-all">{sha256}</div>}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">UUID v4 & ULID Generator</h3>
            <div className="flex gap-2">
              <button type="button" onClick={() => setUuids((u) => [crypto.randomUUID(), ...u.slice(0, 9)])} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium">+ UUID v4</button>
              <button type="button" onClick={() => setUuids((u) => [makeUlid(), ...u.slice(0, 9)])} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium">+ ULID</button>
            </div>
          </div>
          <div className="space-y-1 font-mono text-xs">{uuids.map((id, i) => <div key={i} className="p-2 rounded bg-slate-50 dark:bg-slate-950">{id}</div>)}</div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="text-sm font-bold">Cron Expression Inspector</h3>
          <input type="text" value={cron} onChange={(e) => setCron(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
          <p className="text-xs font-mono text-slate-600 dark:text-slate-400">{cronDesc}</p>
        </div>
      </div>
    </ToolShell>
  );
};

export const JwtInspectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [token, setToken] = useState('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkRlbW8gVXNlciIsImlhdCI6MTUxNjIzOTAyMn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c');

  const decoded = useMemo(() => {
    const parts = token.trim().split('.');
    if (parts.length < 2) return {err: 'A JWT must contain at least header.payload separated by dots.'};
    const b64Decode = (s: string) => {
      const norm = s.replace(/-/g, '+').replace(/_/g, '/').padEnd(s.length + ((4 - (s.length % 4)) % 4), '=');
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(norm), (c) => c.charCodeAt(0))));
    };
    try {
      const header = b64Decode(parts[0]);
      const payload = b64Decode(parts[1]);
      return {header, payload, sig: parts[2] || '', err: ''};
    } catch {
      return {err: 'Unable to decode Base64URL JSON sections.'};
    }
  }, [token]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200">
          <strong>Important Notice:</strong> Decoding inspects the Base64URL header and payload only. It does <strong>not</strong> verify the cryptographic signature or trust the claims.
        </div>
        <textarea rows={3} value={token} onChange={(e) => setToken(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        {decoded.err ? <p className="text-xs text-rose-600">{decoded.err}</p> : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500 mb-1">Header</div><pre>{JSON.stringify(decoded.header, null, 2)}</pre></div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800"><div className="text-slate-500 mb-1">Payload</div><pre>{JSON.stringify(decoded.payload, null, 2)}</pre></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};
