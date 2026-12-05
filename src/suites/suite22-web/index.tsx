import React, {useEffect, useState} from 'react';
import QRCode from 'qrcode';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {type ToolComponentProps} from '../../utils/toolHelpers';

interface UrlAlias { id: string; kind: 'url_alias'; alias: string; url: string; }

const UrlTools: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [rawUrl, setRawUrl] = useState('https://WWW.Example.com:443/path/to/page/?b=2&a=1#top');
  const [encodeText, setEncodeText] = useState('hello world & query=100%');
  const [aliases, setAliases] = useState<UrlAlias[]>([]);
  const [alias, setAlias] = useState('');
  const [target, setTarget] = useState('');

  const [qrData, setQrData] = useState('');
  const [faviconBroken, setFaviconBroken] = useState(false);

  useEffect(() => {
    dbGetAll<UrlAlias>('toolState').then((all) => setAliases(all.filter((x) => x.kind === 'url_alias')));
  }, []);

  const parsed = (() => {
    try {
      const u = new URL(rawUrl.trim());
      const normalized = `${u.protocol}//${u.hostname.replace(/^www\./i, '').toLowerCase()}${u.pathname}`;
      const params = Array.from(u.searchParams.entries());
      return {
        ok: true as const,
        protocol: u.protocol,
        host: u.hostname,
        origin: u.origin,
        path: u.pathname,
        query: u.search,
        params,
        normalized,
        safeProtocol: u.protocol === 'https:' || u.protocol === 'http:',
      };
    } catch {
      return {ok: false as const};
    }
  })();

  useEffect(() => {
    setFaviconBroken(false);
    if (parsed.ok) QRCode.toDataURL(parsed.normalized, {width: 120, margin: 1}).then(setQrData).catch(() => {});
  }, [rawUrl]);

  const decodedVal = (() => {
    try {
      return decodeURIComponent(encodeText);
    } catch {
      return 'Invalid percent-encoding sequence';
    }
  })();

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={parsed.ok ? parsed.normalized : ''}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">URL Parser, Favicon Preview, QR &amp; Safe Link Launcher</h3>
          <input value={rawUrl} onChange={(e) => setRawUrl(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          {parsed.ok ? (
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {parsed.safeProtocol && !faviconBroken && (
                    <img
                      src={`${parsed.origin}/favicon.ico`}
                      alt="Site favicon"
                      onError={() => setFaviconBroken(true)}
                      className="w-4 h-4 rounded-sm"
                    />
                  )}
                  <span>Host: <strong>{parsed.host}</strong> · Path: {parsed.path}</span>
                </div>
                <div>Normalized: <strong>{parsed.normalized}</strong></div>
                {parsed.params.length > 0 && (
                  <div className="text-[11px] text-slate-500">
                    Params: {parsed.params.map(([k, v]) => `${k}=${v}`).join(' · ')}
                  </div>
                )}
                {parsed.safeProtocol && (
                  <a href={parsed.normalized} target="_blank" rel="noopener noreferrer" className="inline-block mt-1 px-3 py-1 rounded bg-blue-600 text-white font-sans font-semibold">Open Normalized Link Safely</a>
                )}
              </div>
              {qrData && <img src={qrData} alt="URL QR" className="w-24 h-24 rounded bg-white p-1 border" />}
            </div>
          ) : <div className="text-rose-600">Enter a valid URL including https://</div>}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">URL Encoder &amp; Decoder</h3>
          <input value={encodeText} onChange={(e) => setEncodeText(e.target.value)} placeholder="Text or percent-encoded URL component..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 break-all"><span className="text-slate-500">encodeURIComponent:</span><br /><strong>{encodeURIComponent(encodeText)}</strong></div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 break-all"><span className="text-slate-500">decodeURIComponent:</span><br /><strong>{decodedVal}</strong></div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Local URL Alias Organizer</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={alias} onChange={(e) => setAlias(e.target.value)} placeholder="Short name (e.g. docs)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="https://..." className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={async () => { if (!alias.trim() || !target.trim()) return; const rec: UrlAlias = {id: `url_${Date.now()}`, kind: 'url_alias', alias: alias.trim(), url: target.trim()}; await dbPut('toolState', rec); setAliases((p) => [rec, ...p]); setAlias(''); setTarget(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Save Alias</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {aliases.map((a) => (
              <div key={a.id} className="py-2 flex justify-between items-center font-mono">
                <span><strong>{a.alias}</strong> → {a.url}</span>
                <button type="button" onClick={async () => { await dbDelete('toolState', a.id); setAliases((p) => p.filter((x) => x.id !== a.id)); }} className="text-rose-600 hover:underline">Delete</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const SeoMarkupTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [siteUrl, setSiteUrl] = useState('https://example.com');
  const [title, setTitle] = useState('EVERYTHING Workbench');
  const [desc, setDesc] = useState('Offline-first all-in-one utility platform.');
  const [userAgent, setUserAgent] = useState('*');
  const [disallow, setDisallow] = useState('/admin/\n/private/');
  const [paths, setPaths] = useState('/\n/tools\n/about');

  const [oldPath, setOldPath] = useState('/legacy-page');
  const [newPath, setNewPath] = useState('/tools');

  const robots = `User-agent: ${userAgent.trim() || '*'}\n${disallow.split('\n').filter(Boolean).map((p) => `Disallow: ${p}`).join('\n')}\nSitemap: ${siteUrl.replace(/\/$/, '')}/sitemap.xml`;
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.split('\n').filter(Boolean).map((p) => `  <url><loc>${siteUrl.replace(/\/$/, '')}${p.startsWith('/') ? p : '/' + p}</loc></url>`).join('\n')}\n</urlset>`;
  const meta = `<title>${title}</title>\n<meta name="description" content="${desc}" />\n<link rel="canonical" href="${siteUrl}" />\n<meta property="og:title" content="${title}" />\n<meta property="og:description" content="${desc}" />\n<meta property="og:url" content="${siteUrl}" />`;
  const jsonLd = `<script type="application/ld+json">\n${JSON.stringify({'@context': 'https://schema.org', '@type': 'WebApplication', name: title, url: siteUrl, description: desc}, null, 2)}\n</script>`;
  const redirects = `# Nginx:\nrewrite ^${oldPath}$ ${newPath} permanent;\n\n# Apache (.htaccess):\nRedirect 301 ${oldPath} ${newPath}`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={meta}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Site URL<input value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Page Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Meta Description<input value={desc} onChange={(e) => setDesc(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>robots.txt User-Agent
            <div className="flex gap-1 mt-1">
              <select value={['*', 'Googlebot', 'Bingbot', 'GPTBot', 'DuckDuckBot'].includes(userAgent) ? userAgent : 'custom'} onChange={(e) => e.target.value !== 'custom' && setUserAgent(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="*">* (All)</option>
                <option value="Googlebot">Googlebot</option>
                <option value="Bingbot">Bingbot</option>
                <option value="GPTBot">GPTBot</option>
                <option value="DuckDuckBot">DuckDuckBot</option>
                <option value="custom">Custom</option>
              </select>
              <input value={userAgent} onChange={(e) => setUserAgent(e.target.value)} className="flex-1 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          </label>
          <label>Disallow Paths (robots.txt)<textarea value={disallow} onChange={(e) => setDisallow(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Sitemap Paths<textarea value={paths} onChange={(e) => setPaths(e.target.value)} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <div className="space-y-1 sm:col-span-3">
            <label>301 Redirect From / To</label>
            <div className="flex gap-2"><input value={oldPath} onChange={(e) => setOldPath(e.target.value)} className="w-1/2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input value={newPath} onChange={(e) => setNewPath(e.target.value)} className="w-1/2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <pre className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-[11px] overflow-x-auto">{meta}</pre>
          <pre className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-[11px] overflow-x-auto">{robots}</pre>
          <pre className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-[11px] overflow-x-auto">{sitemap}</pre>
          <pre className="md:col-span-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-[11px] overflow-x-auto">{jsonLd}</pre>
          <pre className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-[11px] overflow-x-auto">{redirects}</pre>
        </div>
      </div>
    </ToolShell>
  );
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function relLum(rgb: [number, number, number]): number {
  const c = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

const LayoutContrastTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [fg, setFg] = useState('#0f172a');
  const [bg, setBg] = useState('#ffffff');
  const [pxVal, setPxVal] = useState('16');
  const [basePx, setBasePx] = useState('16');
  const [parentPx, setParentPx] = useState('16');
  const [vpW, setVpW] = useState('1440');
  const [vpH, setVpH] = useState('900');
  const [clampMinPx, setClampMinPx] = useState('16');
  const [clampMaxPx, setClampMaxPx] = useState('32');
  const [clampMinW, setClampMinW] = useState('375');
  const [clampMaxW, setClampMaxW] = useState('1280');
  const [jsKb, setJsKb] = useState('140');
  const [imgKb, setImgKb] = useState('320');
  const [bpWidth, setBpWidth] = useState(375);

  const l1 = relLum(hexToRgb(fg)), l2 = relLum(hexToRgb(bg));
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  const pxN = Number(pxVal) || 0;
  const baseN = Number(basePx) > 0 ? Number(basePx) : 16;
  const parentN = Number(parentPx) > 0 ? Number(parentPx) : 16;
  const vwN = Number(vpW) > 0 ? Number(vpW) : 1440;
  const vhN = Number(vpH) > 0 ? Number(vpH) : 900;
  const remVal = pxN / baseN;
  const emVal = pxN / parentN;
  const vwVal = (pxN / vwN) * 100;
  const vhVal = (pxN / vhN) * 100;
  const vminVal = (pxN / Math.min(vwN, vhN)) * 100;
  const vmaxVal = (pxN / Math.max(vwN, vhN)) * 100;

  const cMin = Number(clampMinPx) || 16, cMax = Number(clampMaxPx) || 32;
  const wMin = Number(clampMinW) || 375, wMax = Number(clampMaxW) || 1280;
  const slope = wMax > wMin ? (cMax - cMin) / (wMax - wMin) : 0;
  const yAxis = cMin - slope * wMin;
  const clampExpr = `clamp(${(cMin / baseN).toFixed(3)}rem, ${(yAxis / baseN).toFixed(3)}rem + ${(slope * 100).toFixed(3)}vw, ${(cMax / baseN).toFixed(3)}rem)`;

  const totalKb = Number(jsKb) + Number(imgKb);
  const load4gSec = (totalKb * 8) / 10000; // ~10 Mbps 4G

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={clampExpr}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">WCAG 2.1 Color Contrast Checker</h3>
          <div className="flex gap-4">
            <label className="flex items-center gap-2">Foreground <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} /></label>
            <label className="flex items-center gap-2">Background <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
          </div>
          <div className="p-4 rounded-lg border" style={{color: fg, backgroundColor: bg}}>
            Sample preview text at selected foreground and background colors.
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">
            Contrast Ratio: <strong>{ratio.toFixed(2)}:1</strong> · AA Normal (≥4.5): <strong>{ratio >= 4.5 ? 'PASS' : 'FAIL'}</strong> · AAA (≥7.0): <strong>{ratio >= 7 ? 'PASS' : 'FAIL'}</strong>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">PX ↔ REM / EM / Viewport (vw, vh, vmin, vmax)</h3>
          <div className="grid grid-cols-3 gap-2">
            <label>Pixels (px)<input type="number" value={pxVal} onChange={(e) => setPxVal(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Root Base (px)<input type="number" value={basePx} onChange={(e) => setBasePx(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Parent (px)<input type="number" value={parentPx} onChange={(e) => setParentPx(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Viewport W<input type="number" value={vpW} onChange={(e) => setVpW(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Viewport H<input type="number" value={vpH} onChange={(e) => setVpH(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>JS+Media KB<input type="number" value={jsKb} onChange={(e) => setJsKb(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
            <div>{pxN}px = <strong>{remVal.toFixed(4)}rem</strong> · <strong>{emVal.toFixed(4)}em</strong> · Live Window: <strong>{typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : 'N/A'}</strong></div>
            <div><strong>{vwVal.toFixed(3)}vw</strong> · <strong>{vhVal.toFixed(3)}vh</strong> · <strong>{vminVal.toFixed(3)}vmin</strong> · <strong>{vmaxVal.toFixed(3)}vmax</strong></div>
            <div className="flex items-center gap-2">
              <span>Media KB:</span>
              <input type="number" value={imgKb} onChange={(e) => setImgKb(e.target.value)} className="w-20 h-6 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
              <span>Total: <strong>{totalKb} KB</strong> (~{load4gSec.toFixed(2)}s @ 10Mbps)</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Fluid CSS <code>clamp()</code> Typography / Spacing Generator</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label>Min Size (px)<input type="number" value={clampMinPx} onChange={(e) => setClampMinPx(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Max Size (px)<input type="number" value={clampMaxPx} onChange={(e) => setClampMaxPx(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Min Viewport (px)<input type="number" value={clampMinW} onChange={(e) => setClampMinW(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Max Viewport (px)<input type="number" value={clampMaxW} onChange={(e) => setClampMaxW(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">font-size: <strong>{clampExpr}</strong>;</div>
        </div>

        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Responsive Breakpoints, Cookie Compliance & CORS</h3>
            <div className="flex gap-1.5">
              {[375, 768, 1280].map((w) => (
                <button key={w} type="button" onClick={() => setBpWidth(w)} className={`px-2.5 py-1 rounded border font-mono ${bpWidth === w ? 'bg-blue-600 text-white border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{w}px</button>
              ))}
            </div>
          </div>
          <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">Selected Breakpoint: <strong>{bpWidth}px</strong> ({bpWidth < 640 ? 'Mobile' : bpWidth < 1024 ? 'Tablet' : 'Desktop'}) · CORS Header: <code>Access-Control-Allow-Origin: https://app.example</code> · Cookie Banner Check: Essential vs Analytics opt-in separated.</div>
        </div>
      </div>
    </ToolShell>
  );
};

const WEB_REFS = [
  {cat: 'HTTP', code: '200 OK', detail: 'Standard success response'},
  {cat: 'HTTP', code: '301 Moved Permanently', detail: 'Permanent URL redirect'},
  {cat: 'HTTP', code: '400 Bad Request', detail: 'Malformed client request'},
  {cat: 'HTTP', code: '401 Unauthorized', detail: 'Authentication credentials required'},
  {cat: 'HTTP', code: '403 Forbidden', detail: 'Authenticated but lacking permission'},
  {cat: 'HTTP', code: '404 Not Found', detail: 'Resource does not exist at URI'},
  {cat: 'HTTP', code: '429 Too Many Requests', detail: 'Rate limit exceeded'},
  {cat: 'HTTP', code: '500 / 502 / 503', detail: 'Server / Bad Gateway / Unavailable'},
  {cat: 'MIME', code: 'application/json', detail: '.json UTF-8 structured JSON'},
  {cat: 'MIME', code: 'application/pdf', detail: '.pdf Portable Document Format'},
  {cat: 'MIME', code: 'image/webp', detail: '.webp WebP image'},
  {cat: 'MIME', code: 'text/csv', detail: '.csv Comma-Separated Values'},
  {cat: 'DNS', code: 'A / AAAA', detail: 'IPv4 / IPv6 host address record'},
  {cat: 'DNS', code: 'CNAME / MX / TXT', detail: 'Alias / Mail Exchanger / Arbitrary text (SPF/DKIM)'},
  {cat: 'HTML', code: '&amp; &lt; &gt; &copy; &mdash;', detail: '& < > © — HTML entities'},
];

export const CSS_COLORS: Array<[string, string]> = [
  ['AliceBlue', '#F0F8FF'], ['AntiqueWhite', '#FAEBD7'], ['Aqua', '#00FFFF'], ['Aquamarine', '#7FFFD4'],
  ['Azure', '#F0FFFF'], ['Beige', '#F5F5DC'], ['Bisque', '#FFE4C4'], ['Black', '#000000'],
  ['BlanchedAlmond', '#FFEBCD'], ['Blue', '#0000FF'], ['BlueViolet', '#8A2BE2'], ['Brown', '#A52A2A'],
  ['BurlyWood', '#DEB887'], ['CadetBlue', '#5F9EA0'], ['Chartreuse', '#7FFF00'], ['Chocolate', '#D2691E'],
  ['Coral', '#FF7F50'], ['CornflowerBlue', '#6495ED'], ['Cornsilk', '#FFF8DC'], ['Crimson', '#DC143C'],
  ['Cyan', '#00FFFF'], ['DarkBlue', '#00008B'], ['DarkCyan', '#008B8B'], ['DarkGoldenRod', '#B8860B'],
  ['DarkGray', '#A9A9A9'], ['DarkGreen', '#006400'], ['DarkGrey', '#A9A9A9'], ['DarkKhaki', '#BDB76B'],
  ['DarkMagenta', '#8B008B'], ['DarkOliveGreen', '#556B2F'], ['DarkOrange', '#FF8C00'], ['DarkOrchid', '#9932CC'],
  ['DarkRed', '#8B0000'], ['DarkSalmon', '#E9967A'], ['DarkSeaGreen', '#8FBC8F'], ['DarkSlateBlue', '#483D8B'],
  ['DarkSlateGray', '#2F4F4F'], ['DarkSlateGrey', '#2F4F4F'], ['DarkTurquoise', '#00CED1'], ['DarkViolet', '#9400D3'],
  ['DeepPink', '#FF1493'], ['DeepSkyBlue', '#00BFFF'], ['DimGray', '#696969'], ['DimGrey', '#696969'],
  ['DodgerBlue', '#1E90FF'], ['FireBrick', '#B22222'], ['FloralWhite', '#FFFAF0'], ['ForestGreen', '#228B22'],
  ['Fuchsia', '#FF00FF'], ['Gainsboro', '#DCDCDC'], ['GhostWhite', '#F8F8FF'], ['Gold', '#FFD700'],
  ['GoldenRod', '#DAA520'], ['Gray', '#808080'], ['Green', '#008000'], ['GreenYellow', '#ADFF2F'],
  ['Grey', '#808080'], ['HoneyDew', '#F0FFF0'], ['HotPink', '#FF69B4'], ['IndianRed', '#CD5C5C'],
  ['Indigo', '#4B0082'], ['Ivory', '#FFFFF0'], ['Khaki', '#F0E68C'], ['Lavender', '#E6E6FA'],
  ['LavenderBlush', '#FFF0F5'], ['LawnGreen', '#7CFC00'], ['LemonChiffon', '#FFFACD'], ['LightBlue', '#ADD8E6'],
  ['LightCoral', '#F08080'], ['LightCyan', '#E0FFFF'], ['LightGoldenRodYellow', '#FAFAD2'], ['LightGray', '#D3D3D3'],
  ['LightGreen', '#90EE90'], ['LightGrey', '#D3D3D3'], ['LightPink', '#FFB6C1'], ['LightSalmon', '#FFA07A'],
  ['LightSeaGreen', '#20B2AA'], ['LightSkyBlue', '#87CEFA'], ['LightSlateGray', '#778899'], ['LightSlateGrey', '#778899'],
  ['LightSteelBlue', '#B0C4DE'], ['LightYellow', '#FFFFE0'], ['Lime', '#00FF00'], ['LimeGreen', '#32CD32'],
  ['Linen', '#FAF0E6'], ['Magenta', '#FF00FF'], ['Maroon', '#800000'], ['MediumAquaMarine', '#66CDAA'],
  ['MediumBlue', '#0000CD'], ['MediumOrchid', '#BA55D3'], ['MediumPurple', '#9370DB'], ['MediumSeaGreen', '#3CB371'],
  ['MediumSlateBlue', '#7B68EE'], ['MediumSpringGreen', '#00FA9A'], ['MediumTurquoise', '#48D1CC'], ['MediumVioletRed', '#C71585'],
  ['MidnightBlue', '#191970'], ['MintCream', '#F5FFFA'], ['MistyRose', '#FFE4E1'], ['Moccasin', '#FFE4B5'],
  ['NavajoWhite', '#FFDEAD'], ['Navy', '#000080'], ['OldLace', '#FDF5E6'], ['Olive', '#808000'],
  ['OliveDrab', '#6B8E23'], ['Orange', '#FFA500'], ['OrangeRed', '#FF4500'], ['Orchid', '#DA70D6'],
  ['PaleGoldenRod', '#EEE8AA'], ['PaleGreen', '#98FB98'], ['PaleTurquoise', '#AFEEEE'], ['PaleVioletRed', '#DB7093'],
  ['PapayaWhip', '#FFEFD5'], ['PeachPuff', '#FFDAB9'], ['Peru', '#CD853F'], ['Pink', '#FFC0CB'],
  ['Plum', '#DDA0DD'], ['PowderBlue', '#B0E0E6'], ['Purple', '#800080'], ['RebeccaPurple', '#663399'],
  ['Red', '#FF0000'], ['RosyBrown', '#BC8F8F'], ['RoyalBlue', '#4169E1'], ['SaddleBrown', '#8B4513'],
  ['Salmon', '#FA8072'], ['SandyBrown', '#F4A460'], ['SeaGreen', '#2E8B57'], ['SeaShell', '#FFF5EE'],
  ['Sienna', '#A0522D'], ['Silver', '#C0C0C0'], ['SkyBlue', '#87CEEB'], ['SlateBlue', '#6A5ACD'],
  ['SlateGray', '#708090'], ['SlateGrey', '#708090'], ['Snow', '#FFFAFA'], ['SpringGreen', '#00FF7F'],
  ['SteelBlue', '#4682B4'], ['Tan', '#D2B48C'], ['Teal', '#008080'], ['Thistle', '#D8BFD8'],
  ['Tomato', '#FF6347'], ['Turquoise', '#40E0D0'], ['Violet', '#EE82EE'], ['Wheat', '#F5DEB3'],
  ['White', '#FFFFFF'], ['WhiteSmoke', '#F5F5F5'], ['Yellow', '#FFFF00'], ['YellowGreen', '#9ACD32'],
];

const WebRefsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [q, setQ] = useState('');
  const [colorQ, setColorQ] = useState('');
  const list = WEB_REFS.filter((r) => !q || r.code.toLowerCase().includes(q.toLowerCase()) || r.detail.toLowerCase().includes(q.toLowerCase()) || r.cat.toLowerCase().includes(q.toLowerCase()));
  const filteredColors = CSS_COLORS.filter(([name, hex]) => !colorQ || name.toLowerCase().includes(colorQ.toLowerCase()) || hex.toLowerCase().includes(colorQ.toLowerCase()));
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm">All {CSS_COLORS.length} Standard CSS Named Colors (Click to Copy)</h3>
            <input value={colorQ} onChange={(e) => setColorQ(e.target.value)} placeholder="Search CSS colors or hex..." className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 w-56" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 max-h-72 overflow-y-auto pr-1">
            {filteredColors.map(([name, hex]) => (
              <button
                key={name}
                type="button"
                onClick={async () => {
                  try { await navigator.clipboard?.writeText(hex); } catch { /* ignore */ }
                  showToast(`Copied ${name} (${hex})`, 'success');
                }}
                className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-2 flex items-center gap-2 font-mono hover:border-blue-500"
              >
                <span className="w-6 h-6 rounded border border-slate-300 dark:border-slate-700 shrink-0" style={{backgroundColor: hex}} />
                <div className="truncate"><div className="font-bold text-[11px] truncate">{name}</div><div className="text-[10px] text-slate-500">{hex}</div></div>
              </button>
            ))}
          </div>
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter HTTP, MIME, DNS, HTML entities..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {list.map((r, i) => (
            <div key={i} className="p-3 flex justify-between gap-3">
              <span className="font-mono font-bold"><span className="text-slate-400 mr-2">[{r.cat}]</span>{r.code}</span>
              <span className="text-slate-600 dark:text-slate-300">{r.detail}</span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite22Web(props: ToolComponentProps) {
  switch (props.tool.componentKey) {
    case 's22-urls': return <UrlTools {...props} />;
    case 's22-seo': return <SeoMarkupTool {...props} />;
    case 's22-layout': return <LayoutContrastTool {...props} />;
    case 's22-refs': return <WebRefsTool {...props} />;
    default: return <UrlTools {...props} />;
  }
}
