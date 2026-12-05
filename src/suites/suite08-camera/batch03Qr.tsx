import React, {useEffect, useMemo, useRef, useState} from 'react';
import JsBarcode from 'jsbarcode';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbClearStore, dbDelete, dbGetAll, dbGetById, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  buildGeoQrPayload,
  buildMailtoQrPayload,
  buildTelQrPayload,
  buildUrlQrPayload,
  buildVCard30,
  buildWifiQrPayload,
  calcQrContrast,
  validateAndNormalizeBarcode,
  validateQrPayload,
  type SupportedBarcodeFormat,
} from './cameraEngines';

const QR_HISTORY_ENABLED_KEY = 's08_qr_history_enabled';

interface QrHistoryItem {
  id: string;
  text: string;
  at: number;
}

async function decodeImageFileQr(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image'));
      el.src = url;
    });
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, cv.width, cv.height);
    const hit = jsQR(data.data, cv.width, cv.height);
    return hit ? hit.data : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function saveQrScanIfEnabled(text: string): Promise<void> {
  try {
    const pref = await dbGetById<{id: string; enabled: boolean}>('toolState', QR_HISTORY_ENABLED_KEY);
    if (pref && pref.enabled === false) return;
    await dbPut('qrHistory', {id: `qr_${Date.now()}_${crypto.getRandomValues(new Uint16Array(1))[0]}`, text, at: Date.now()});
  } catch { /* ignore storage errors */ }
}

const QrPreviewBox: React.FC<{
  payload: string;
  fg: string;
  bg: string;
  size: number;
  margin: number;
  ecl: 'L' | 'M' | 'Q' | 'H';
  filenameBase?: string;
}> = ({payload, fg, bg, size, margin, ecl, filenameBase = 'qr-code'}) => {
  const [dataUrl, setDataUrl] = useState('');
  const [err, setErr] = useState('');
  const contrast = useMemo(() => calcQrContrast(fg, bg), [fg, bg]);

  useEffect(() => {
    let active = true;
    if (!payload) {
      setDataUrl('');
      setErr('Enter valid content to render QR.');
      return;
    }
    QRCode.toDataURL(payload, {width: size, margin, errorCorrectionLevel: ecl, color: {dark: fg, light: bg}})
      .then((url) => {
        if (active) {
          setDataUrl(url);
          setErr('');
        }
      })
      .catch((e) => {
        if (active) {
          setDataUrl('');
          setErr(e instanceof Error ? e.message : 'Unable to encode QR');
        }
      });
    return () => { active = false; };
  }, [payload, fg, bg, size, margin, ecl]);

  const downloadSvg = async () => {
    if (!payload) return;
    const svg = await QRCode.toString(payload, {type: 'svg', width: size, margin, errorCorrectionLevel: ecl, color: {dark: fg, light: bg}});
    downloadText(svg, `${filenameBase}.svg`, 'image/svg+xml');
  };

  return (
    <div className="flex flex-col items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
      {err ? (
        <div className="w-52 h-52 flex items-center justify-center text-center text-xs text-rose-600 p-3">{err}</div>
      ) : dataUrl ? (
        <img src={dataUrl} alt="QR Code Preview" className="w-52 h-52 rounded-lg border border-slate-200 dark:border-slate-800 bg-white" />
      ) : null}
      {contrast.lowContrastWarning && (
        <div className="text-[11px] p-2 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-center">
          {contrast.lowContrastWarning}
        </div>
      )}
      {dataUrl && !err && (
        <div className="flex gap-2">
          <a href={dataUrl} download={`${filenameBase}.png`} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold">Download PNG</a>
          <button type="button" onClick={downloadSvg} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">Download SVG</button>
        </div>
      )}
      <div className="text-[11px] font-mono text-slate-500">Contrast: {contrast.ratio}:1 · ECL {ecl}</div>
    </div>
  );
};

// 201. QR Code Generator
export const QrGeneratorB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [kind, setKind] = useState<'text' | 'url' | 'email' | 'phone' | 'wifi' | 'contact'>('text');
  const [textVal, setTextVal] = useState('https://example.org');
  const [emailTo, setEmailTo] = useState('hello@example.org');
  const [emailSub, setEmailSub] = useState('Inquiry');
  const [phone, setPhone] = useState('+15551234567');
  const [ssid, setSsid] = useState('OfficeWiFi');
  const [wifiAuth, setWifiAuth] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [wifiPass, setWifiPass] = useState('secure-pass');
  const [cName, setCName] = useState('Jordan Lee');
  const [cPhone, setCPhone] = useState('+15550199');
  const [cEmail, setCEmail] = useState('jordan@example.org');

  const [size, setSize] = useState(320);
  const [margin, setMargin] = useState(2);
  const [ecl, setEcl] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [fg, setFg] = useState('#0f172a');
  const [bg, setBg] = useState('#ffffff');

  const built = useMemo<{ok: boolean; payload: string; error?: string}>(() => {
    if (kind === 'text') return textVal.trim() ? {ok: true, payload: textVal} : {ok: false, payload: '', error: 'Enter text.'};
    if (kind === 'url') {
      const r = buildUrlQrPayload(textVal);
      return r.ok ? {ok: true, payload: r.payload} : {ok: false, payload: '', error: r.error};
    }
    if (kind === 'email') {
      const r = buildMailtoQrPayload({to: emailTo, subject: emailSub});
      return r.ok ? {ok: true, payload: r.payload} : {ok: false, payload: '', error: r.error};
    }
    if (kind === 'phone') {
      const r = buildTelQrPayload(phone);
      return r.ok ? {ok: true, payload: r.payload} : {ok: false, payload: '', error: r.error};
    }
    if (kind === 'wifi') {
      const r = buildWifiQrPayload({ssid, auth: wifiAuth, password: wifiPass});
      return r.ok ? {ok: true, payload: r.payload} : {ok: false, payload: '', error: r.error};
    }
    const r = buildVCard30({name: cName, phone: cPhone, email: cEmail});
    return r.ok ? {ok: true, payload: r.vcard} : {ok: false, payload: '', error: r.error};
  }, [kind, textVal, emailTo, emailSub, phone, ssid, wifiAuth, wifiPass, cName, cPhone, cEmail]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={built.payload}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-[1fr_270px] gap-5">
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {([['text', 'Plain Text'], ['url', 'URL'], ['email', 'Email'], ['phone', 'Phone'], ['wifi', 'Wi-Fi'], ['contact', 'Contact']] as const).map(([k, lbl]) => (
              <button key={k} type="button" onClick={() => setKind(k)} className={`px-3 py-1.5 rounded-lg font-medium ${kind === k ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>
                {lbl}
              </button>
            ))}
          </div>
          {(kind === 'text' || kind === 'url') && (
            <textarea rows={3} value={textVal} onChange={(e) => setTextVal(e.target.value)} placeholder={kind === 'url' ? 'https://example.org' : 'Any text...'} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          )}
          {kind === 'email' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input value={emailTo} onChange={(e) => setEmailTo(e.target.value)} placeholder="Recipient email" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={emailSub} onChange={(e) => setEmailSub(e.target.value)} placeholder="Subject" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
          )}
          {kind === 'phone' && (
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+15551234567" className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          )}
          {kind === 'wifi' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder="SSID" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={wifiAuth} onChange={(e) => setWifiAuth(e.target.value as typeof wifiAuth)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="WPA">WPA/WPA2</option><option value="WEP">WEP</option><option value="nopass">Open</option>
              </select>
              <input value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} placeholder="Password" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
          )}
          {kind === 'contact' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Name" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="Phone" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input value={cEmail} onChange={(e) => setCEmail(e.target.value)} placeholder="Email" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
          )}

          {built.error && <p className="text-rose-600">{built.error}</p>}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label>Size ({size}px)<input type="range" min={160} max={640} step={32} value={size} onChange={(e) => setSize(Number(e.target.value))} className="w-full" /></label>
            <label>Margin ({margin})<input type="range" min={0} max={8} value={margin} onChange={(e) => setMargin(Number(e.target.value))} className="w-full" /></label>
            <label>Error Correction
              <select value={ecl} onChange={(e) => setEcl(e.target.value as typeof ecl)} className="w-full h-8 mt-1 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="L">L (7%)</option><option value="M">M (15%)</option><option value="Q">Q (25%)</option><option value="H">H (30%)</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-4 items-center">
            <label className="flex items-center gap-2">Foreground <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} /></label>
            <label className="flex items-center gap-2">Background <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
          </div>
          {built.payload && <pre className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px] overflow-x-auto">{built.payload}</pre>}
        </div>
        <QrPreviewBox payload={built.payload} fg={fg} bg={bg} size={size} margin={margin} ecl={ecl} filenameBase={`qr-${kind}`} />
      </div>
    </ToolShell>
  );
};

// 202. QR Code Scanner
export const QrScannerB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [camActive, setCamActive] = useState(false);
  const [decoded, setDecoded] = useState('');
  const [err, setErr] = useState('');
  const [confirmUrl, setConfirmUrl] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const hasBarcodeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;

  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);

  const handleDecoded = async (text: string) => {
    setDecoded(text);
    setConfirmUrl(null);
    await saveQrScanIfEnabled(text);
  };

  const scanFile = async (f: File | undefined) => {
    if (!f) return;
    setErr('');
    try {
      const hit = await decodeImageFileQr(f);
      if (hit) await handleDecoded(hit);
      else setErr('No QR code detected in the uploaded image.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to read image.');
    }
  };

  const toggleCam = async () => {
    setErr('');
    if (camActive) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setCamActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}});
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCamActive(true);
      const Bd = hasBarcodeDetector ? (window as unknown as {BarcodeDetector: new (opts: {formats: string[]}) => {detect: (src: HTMLVideoElement) => Promise<Array<{rawValue?: string}>>}}).BarcodeDetector : null;
      const detector = Bd ? new Bd({formats: ['qr_code']}) : null;

      const tick = async () => {
        const v = videoRef.current;
        if (!v || !streamRef.current?.active) return;
        if (v.readyState === v.HAVE_ENOUGH_DATA) {
          if (detector) {
            try {
              const hits = await detector.detect(v);
              if (hits[0]?.rawValue) {
                await handleDecoded(hits[0].rawValue);
                stream.getTracks().forEach((t) => t.stop());
                setCamActive(false);
                return;
              }
            } catch { /* fall through to jsQR */ }
          }
          const cv = document.createElement('canvas');
          cv.width = v.videoWidth;
          cv.height = v.videoHeight;
          const ctx = cv.getContext('2d')!;
          ctx.drawImage(v, 0, 0);
          const code = jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
          if (code) {
            await handleDecoded(code.data);
            stream.getTracks().forEach((t) => t.stop());
            setCamActive(false);
            return;
          }
        }
        requestAnimationFrame(() => { void tick(); });
      };
      requestAnimationFrame(() => { void tick(); });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Camera permission denied or unavailable. Use image upload below.');
    }
  };

  const validation = useMemo(() => (decoded ? validateQrPayload(decoded) : null), [decoded]);
  const isSafeWebUrl = useMemo(() => {
    try {
      const u = new URL(decoded.trim());
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch { return false; }
  }, [decoded]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={decoded} explanation="Scans QR codes locally. External URLs are NEVER opened automatically — always inspect the raw payload first.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center">
          <button type="button" onClick={toggleCam} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            {camActive ? 'Stop Camera' : 'Start Camera Scanner'}
          </button>
          <label>Or upload image: <input type="file" accept="image/*" onChange={(e) => scanFile(e.target.files?.[0])} className="ml-1" /></label>
          {decoded && <button type="button" onClick={() => { setDecoded(''); setConfirmUrl(null); }} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Clear</button>}
        </div>
        <div className="text-[11px] font-mono text-slate-500">
          Browser BarcodeDetector: {hasBarcodeDetector ? 'Supported' : 'Unavailable (using local jsQR decoder)'}
        </div>
        {err && <div className="p-2.5 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{err}</div>}
        <video ref={videoRef} className={camActive ? 'w-full max-w-md rounded-lg bg-black' : 'hidden'} muted playsInline />
        {decoded && validation && (
          <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/20 space-y-2">
            <div className="font-semibold">Detected Type: {validation.category}</div>
            <pre className="p-2.5 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono break-all whitespace-pre-wrap">{decoded}</pre>
            {validation.warnings.map((w, i) => <div key={i} className="text-amber-700 dark:text-amber-300">{w}</div>)}
            {isSafeWebUrl && !confirmUrl && (
              <button type="button" onClick={() => setConfirmUrl(decoded.trim())} className="px-3 py-1.5 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium">
                Inspect &amp; Open Link...
              </button>
            )}
            {confirmUrl && (
              <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 space-y-2">
                <div className="font-semibold">Confirm External Navigation</div>
                <div className="font-mono break-all">{confirmUrl}</div>
                <div className="flex gap-2">
                  <a href={confirmUrl} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Yes, Open External Link ↗</a>
                  <button type="button" onClick={() => setConfirmUrl(null)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 203. Barcode Generator
export const BarcodeGeneratorB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [format, setFormat] = useState<SupportedBarcodeFormat>('CODE128');
  const [value, setValue] = useState('EVERYTHING-203');
  const [barWidth, setBarWidth] = useState(2);
  const [barHeight, setBarHeight] = useState(90);
  const [showText, setShowText] = useState(true);
  const svgRef = useRef<SVGSVGElement>(null);

  const check = useMemo(() => validateAndNormalizeBarcode(format, value), [format, value]);
  const [renderErr, setRenderErr] = useState('');

  useEffect(() => {
    if (!svgRef.current || !check.ok) return;
    try {
      setRenderErr('');
      JsBarcode(svgRef.current, check.normalized, {
        format,
        width: barWidth,
        height: barHeight,
        displayValue: showText,
        background: '#ffffff',
        lineColor: '#0f172a',
        margin: 10,
      });
    } catch (e) {
      setRenderErr(e instanceof Error ? e.message : 'Unable to draw barcode');
    }
  }, [check, format, barWidth, barHeight, showText]);

  const downloadPng = () => {
    if (!svgRef.current) return;
    const svgStr = new XMLSerializer().serializeToString(svgRef.current);
    const svgBlob = new Blob([svgStr], {type: 'image/svg+xml;charset=utf-8'});
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = img.width || 480;
      cv.height = img.height || 180;
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => b && downloadBlob(b, `barcode-${format.toLowerCase()}.png`), 'image/png');
    };
    img.src = url;
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={check.ok ? check.normalized : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-semibold">Symbology</label>
            <select value={format} onChange={(e) => {
              const next = e.target.value as SupportedBarcodeFormat;
              setFormat(next);
              if (next === 'EAN13') setValue('590123412345');
              else if (next === 'EAN8') setValue('9638507');
              else if (next === 'UPC') setValue('03600029145');
              else if (next === 'UPCE') setValue('01234565');
              else if (next === 'ITF') setValue('12345678');
              else setValue('EVERYTHING-203');
            }} className="w-full h-9 mt-1 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="CODE128">Code 128</option>
              <option value="CODE39">Code 39</option>
              <option value="EAN13">EAN-13 (12 or 13 digits)</option>
              <option value="EAN8">EAN-8 (7 or 8 digits)</option>
              <option value="UPC">UPC-A (11 or 12 digits)</option>
              <option value="UPCE">UPC-E (6 or 8 digits)</option>
              <option value="ITF">ITF (even digit count)</option>
            </select>
          </div>
          <div>
            <label className="font-semibold">Value</label>
            <input value={value} onChange={(e) => setValue(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>
        <div className="flex flex-wrap gap-4 items-center">
          <label>Bar Width ({barWidth}px)<input type="range" min={1} max={4} step={0.5} value={barWidth} onChange={(e) => setBarWidth(Number(e.target.value))} className="ml-2" /></label>
          <label>Height ({barHeight}px)<input type="range" min={40} max={160} value={barHeight} onChange={(e) => setBarHeight(Number(e.target.value))} className="ml-2" /></label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} /> Show human-readable text</label>
        </div>
        {!check.ok ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{check.error}</div>
        ) : renderErr ? (
          <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 text-rose-700">{renderErr}</div>
        ) : (
          <div className="space-y-3">
            {check.checkDigitNote && <div className="font-mono text-emerald-700 dark:text-emerald-400">{check.checkDigitNote} → {check.normalized}</div>}
            <div className="p-4 rounded-xl bg-white border border-slate-200 inline-block overflow-x-auto max-w-full">
              <svg ref={svgRef} />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => svgRef.current && downloadText(svgRef.current.outerHTML, `barcode-${format.toLowerCase()}.svg`, 'image/svg+xml')} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Download SVG</button>
              <button type="button" onClick={downloadPng} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Download PNG</button>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 204. Barcode Scanner
export const BarcodeScannerB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [camActive, setCamActive] = useState(false);
  const [hits, setHits] = useState<Array<{value: string; format: string}>>([]);
  const [err, setErr] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const hasBarcodeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;

  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);

  const detectFromSource = async (src: ImageBitmapSource) => {
    setErr('');
    if (!hasBarcodeDetector) {
      setErr('Your browser does not expose the native BarcodeDetector API for 1D linear barcodes (EAN/UPC/Code128/Code39). Chromium/Android Chrome supports BarcodeDetector natively; Safari/Firefox desktop lack 1D BarcodeDetector without native bridge.');
      return;
    }
    try {
      const Bd = (window as unknown as {BarcodeDetector: new (opts?: {formats?: string[]}) => {detect: (s: ImageBitmapSource) => Promise<Array<{rawValue?: string; format?: string}>>}}).BarcodeDetector;
      const detector = new Bd({formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code']});
      const res = await detector.detect(src);
      if (!res.length) setErr('No barcode detected in frame/image.');
      else setHits(res.map((r) => ({value: r.rawValue || '', format: r.format || 'unknown'})));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Barcode detection failed.');
    }
  };

  const scanFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const bmp = await createImageBitmap(f);
      await detectFromSource(bmp);
      bmp.close();
    } catch {
      setErr('Failed to decode uploaded image.');
    }
  };

  const toggleCam = async () => {
    setErr('');
    if (camActive) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setCamActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}});
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setCamActive(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Camera permission unavailable.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={hits[0]?.value || ''} explanation="Decodes 1D/2D barcode numbers locally without querying any commercial product database.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          Native <span className="font-mono">BarcodeDetector</span> API status: <strong>{hasBarcodeDetector ? 'Available in this browser' : 'Unsupported in this browser'}</strong>
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          <button type="button" onClick={toggleCam} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">{camActive ? 'Stop Camera' : 'Open Camera'}</button>
          {camActive && <button type="button" onClick={() => videoRef.current && detectFromSource(videoRef.current)} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">Detect Current Frame</button>}
          <label>Upload image: <input type="file" accept="image/*" onChange={(e) => scanFile(e.target.files?.[0])} className="ml-1" /></label>
        </div>
        <video ref={videoRef} className={camActive ? 'w-full max-w-md rounded-lg bg-black' : 'hidden'} muted playsInline />
        {err && <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">{err}</div>}
        {hits.map((h, i) => (
          <div key={i} className="p-3 rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 font-mono">
            Format: <strong>{h.format}</strong> · Value: <strong>{h.value}</strong>
          </div>
        ))}
      </div>
    </ToolShell>
  );
};

// 210. QR WiFi Generator
export const QrWifiB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ssid, setSsid] = useState('GuestNetwork');
  const [auth, setAuth] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [password, setPassword] = useState('GuestPass2026');
  const [showPw, setShowPw] = useState(false);
  const [hidden, setHidden] = useState(false);

  const built = useMemo(() => buildWifiQrPayload({ssid, auth, password, hidden}), [ssid, auth, password, hidden]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={built.ok ? built.payload : ''} explanation="Generates standard WIFI: QR locally. Never transmits credentials externally. Remember anyone scanning this QR receives the network password.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-[1fr_260px] gap-5 text-xs">
        <div className="space-y-3">
          <div><label className="font-semibold">Network SSID</label><input value={ssid} onChange={(e) => setSsid(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div>
            <label className="font-semibold">Security Type</label>
            <select value={auth} onChange={(e) => setAuth(e.target.value as typeof auth)} className="w-full h-9 mt-1 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="WPA">WPA / WPA2 / WPA3</option><option value="WEP">WEP (legacy)</option><option value="nopass">None (Open Network)</option>
            </select>
          </div>
          {auth !== 'nopass' && (
            <div>
              <label className="font-semibold">Wi-Fi Password</label>
              <div className="flex gap-2 mt-1">
                <input type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={() => setShowPw((s) => !s)} className="px-3 rounded border border-slate-300 dark:border-slate-700">{showPw ? 'Hide' : 'Show'}</button>
              </div>
            </div>
          )}
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> Hidden SSID</label>
          {!built.ok && <div className="text-rose-600">{built.error}</div>}
          <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
            Security reminder: Wi-Fi QR codes embed plaintext credentials so devices can join easily. Print or share only with trusted guests.
          </div>
        </div>
        <QrPreviewBox payload={built.ok ? built.payload : ''} fg="#0f172a" bg="#ffffff" size={300} margin={2} ecl="M" filenameBase={`wifi-${ssid || 'qr'}`} />
      </div>
    </ToolShell>
  );
};

// 211. Contact QR Generator
export const QrContactB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [name, setName] = useState('Jordan Lee');
  const [org, setOrg] = useState('Northstar Labs');
  const [phone, setPhone] = useState('+15550199');
  const [email, setEmail] = useState('jordan@northstar.example');
  const [website, setWebsite] = useState('https://northstar.example');
  const [address, setAddress] = useState('100 Market St, San Francisco');

  const built = useMemo(() => buildVCard30({name, org, phone, email, website, address}), [name, org, phone, email, website, address]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={built.ok ? built.vcard : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-[1fr_260px] gap-5 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="font-semibold">Full Name *</label><input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="font-semibold">Organisation</label><input value={org} onChange={(e) => setOrg(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="font-semibold">Phone</label><input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label className="font-semibold">Email</label><input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="font-semibold">Website</label><input value={website} onChange={(e) => setWebsite(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="font-semibold">Address</label><input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          {!built.ok && <div className="sm:col-span-2 text-rose-600">{built.error}</div>}
          {built.ok && <pre className="sm:col-span-2 p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px] overflow-x-auto">{built.vcard}</pre>}
        </div>
        <QrPreviewBox payload={built.ok ? built.vcard : ''} fg="#0f172a" bg="#ffffff" size={320} margin={2} ecl="M" filenameBase="contact-qr" />
      </div>
    </ToolShell>
  );
};

// 212. Email QR Generator
export const QrEmailB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [to, setTo] = useState('support@example.org');
  const [subject, setSubject] = useState('Product Feedback');
  const [body, setBody] = useState('Hello team,');
  const built = useMemo(() => buildMailtoQrPayload({to, subject, body}), [to, subject, body]);
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={built.ok ? built.payload : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-[1fr_260px] gap-5 text-xs">
        <div className="space-y-3">
          <div><label className="font-semibold">Recipient Email *</label><input value={to} onChange={(e) => setTo(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="font-semibold">Subject</label><input value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          <div><label className="font-semibold">Body</label><textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} className="w-full mt-1 p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          {!built.ok && <div className="text-rose-600">{built.error}</div>}
          {built.ok && <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px] break-all">{built.payload}</div>}
        </div>
        <QrPreviewBox payload={built.ok ? built.payload : ''} fg="#0f172a" bg="#ffffff" size={300} margin={2} ecl="M" filenameBase="email-qr" />
      </div>
    </ToolShell>
  );
};

// 213. Phone QR Generator
export const QrPhoneB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [phone, setPhone] = useState('+1 555 234 5678');
  const built = useMemo(() => buildTelQrPayload(phone), [phone]);
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={built.ok ? built.payload : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-[1fr_260px] gap-5 text-xs">
        <div className="space-y-3">
          <div><label className="font-semibold">Telephone Number (E.164 or local digits)</label><input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-10 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          {!built.ok ? <div className="text-rose-600">{built.error}</div> : <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">Payload: {built.payload}</div>}
        </div>
        <QrPreviewBox payload={built.ok ? built.payload : ''} fg="#0f172a" bg="#ffffff" size={280} margin={2} ecl="M" filenameBase="phone-qr" />
      </div>
    </ToolShell>
  );
};

// 214. Location QR Generator
export const QrLocationB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lat, setLat] = useState('37.7749');
  const [lon, setLon] = useState('-122.4194');
  const [label, setLabel] = useState('Meeting Point');
  const built = useMemo(() => buildGeoQrPayload({lat, lon, label}), [lat, lon, label]);
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={built.ok ? built.payload : ''}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-[1fr_260px] gap-5 text-xs">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="font-semibold">Latitude (-90 to 90)</label><input value={lat} onChange={(e) => setLat(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            <div><label className="font-semibold">Longitude (-180 to 180)</label><input value={lon} onChange={(e) => setLon(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          </div>
          <div><label className="font-semibold">Optional Location Label</label><input value={label} onChange={(e) => setLabel(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
          {!built.ok ? <div className="text-rose-600">{built.error}</div> : <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono break-all">{built.payload}</div>}
        </div>
        <QrPreviewBox payload={built.ok ? built.payload : ''} fg="#0f172a" bg="#ffffff" size={280} margin={2} ecl="M" filenameBase="location-qr" />
      </div>
    </ToolShell>
  );
};

// 215. URL QR Generator
export const QrUrlB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('https://example.com/guide');
  const built = useMemo(() => buildUrlQrPayload(url), [url]);
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={built.ok ? built.payload : ''} explanation="Encodes your exact destination URL offline without external URL shorteners or tracking redirects.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-[1fr_260px] gap-5 text-xs">
        <div className="space-y-3">
          <div><label className="font-semibold">Destination URL (http:// or https://)</label><input value={url} onChange={(e) => setUrl(e.target.value)} className="w-full h-10 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          {!built.ok ? <div className="text-rose-600">{built.error}</div> : <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono break-all">Encoded raw destination: {built.payload}</div>}
        </div>
        <QrPreviewBox payload={built.ok ? built.payload : ''} fg="#0f172a" bg="#ffffff" size={300} margin={2} ecl="M" filenameBase="url-qr" />
      </div>
    </ToolShell>
  );
};

// 216. QR Code Reader History
export const QrHistoryB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [items, setItems] = useState<QrHistoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [recordingEnabled, setRecordingEnabled] = useState(true);

  const load = async () => {
    const all = await dbGetAll<QrHistoryItem>('qrHistory');
    setItems(all.sort((a, b) => b.at - a.at));
    const pref = await dbGetById<{id: string; enabled: boolean}>('toolState', QR_HISTORY_ENABLED_KEY);
    if (pref) setRecordingEnabled(pref.enabled);
  };
  useEffect(() => { void load(); }, []);

  const toggleRecording = async (next: boolean) => {
    setRecordingEnabled(next);
    await dbPut('toolState', {id: QR_HISTORY_ENABLED_KEY, enabled: next});
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? items.filter((i) => i.text.toLowerCase().includes(q)) : items;
  }, [items, search]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Local scan history in IndexedDB. Links are displayed as plain text and never auto-opened.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <label className="inline-flex items-center gap-2 font-medium">
            <input type="checkbox" checked={recordingEnabled} onChange={(e) => toggleRecording(e.target.checked)} />
            Record new QR scans to local history
          </label>
          <div className="flex gap-2">
            {onOpenTool && <button type="button" onClick={() => onOpenTool('b3-qr-scanner')} className="px-3 py-1.5 rounded bg-blue-600 text-white font-medium">Open Scanner</button>}
            <button type="button" onClick={async () => { await dbClearStore('qrHistory'); load(); }} className="px-3 py-1.5 rounded border border-rose-300 text-rose-600">Clear All History</button>
          </div>
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search scan history..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">No saved scans match your filter.</div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((it) => (
              <div key={it.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono break-all text-slate-900 dark:text-white">{it.text}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{new Date(it.at).toLocaleString()}</div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button type="button" onClick={() => navigator.clipboard?.writeText(it.text)} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800">Copy</button>
                  <button type="button" onClick={async () => { await dbDelete('qrHistory', it.id); load(); }} className="px-2.5 py-1 rounded text-rose-600">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 217. QR Code Comparison Tool
export const QrCompareB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [textA, setTextA] = useState('https://example.com/pay?id=101&ref=a');
  const [textB, setTextB] = useState('https://example.com/pay?id=101&ref=b');
  const [err, setErr] = useState('');

  const exactMatch = textA === textB;
  const maxLen = Math.max(textA.length, textB.length);
  const diffIndices = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < maxLen; i++) if (textA[i] !== textB[i]) out.push(i);
    return out;
  }, [textA, textB, maxLen]);

  const urlCompare = useMemo(() => {
    try {
      const a = new URL(textA.trim());
      const b = new URL(textB.trim());
      return {
        protocolSame: a.protocol === b.protocol,
        hostSame: a.hostname === b.hostname,
        pathSame: a.pathname === b.pathname,
        querySame: a.search === b.search,
        aHost: a.hostname,
        bHost: b.hostname,
      };
    } catch { return null; }
  }, [textA, textB]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-semibold">QR A Payload or Image</span>
              <input type="file" accept="image/*" onChange={async (e) => {
                setErr('');
                const f = e.target.files?.[0];
                if (!f) return;
                const d = await decodeImageFileQr(f);
                if (d !== null) setTextA(d);
                else setErr('Could not decode QR A image.');
              }} />
            </div>
            <textarea rows={3} value={textA} onChange={(e) => setTextA(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="font-semibold">QR B Payload or Image</span>
              <input type="file" accept="image/*" onChange={async (e) => {
                setErr('');
                const f = e.target.files?.[0];
                if (!f) return;
                const d = await decodeImageFileQr(f);
                if (d !== null) setTextB(d);
                else setErr('Could not decode QR B image.');
              }} />
            </div>
            <textarea rows={3} value={textB} onChange={(e) => setTextB(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>
        {err && <div className="text-rose-600">{err}</div>}
        <div className={`p-3 rounded-lg border font-semibold ${exactMatch ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300' : 'border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'}`}>
          {exactMatch ? 'Exact Match — Both QR payloads are byte-for-byte identical.' : `Mismatch — ${diffIndices.length} character position(s) differ.`}
        </div>
        {urlCompare && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Scheme: <strong>{urlCompare.protocolSame ? 'Match' : 'Differs'}</strong></div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Host: <strong>{urlCompare.hostSame ? 'Match' : `${urlCompare.aHost} ≠ ${urlCompare.bHost}`}</strong></div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Path: <strong>{urlCompare.pathSame ? 'Match' : 'Differs'}</strong></div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-950">Query: <strong>{urlCompare.querySame ? 'Match' : 'Differs'}</strong></div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 218. QR Code Image Customiser
export const QrCustomiserB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [text, setText] = useState('https://example.org');
  const [fg, setFg] = useState('#0f172a');
  const [bg, setBg] = useState('#ffffff');
  const [style, setStyle] = useState<'square' | 'rounded' | 'dots'>('rounded');
  const [marginModules, setMarginModules] = useState(3);
  const [logoUrl, setLogoUrl] = useState('');
  const [logoScale, setLogoScale] = useState(0.2);
  const [scanCheck, setScanCheck] = useState<'idle' | 'pass' | 'fail'>('idle');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => () => { if (logoUrl) URL.revokeObjectURL(logoUrl); }, [logoUrl]);

  const contrast = useMemo(() => calcQrContrast(fg, bg), [fg, bg]);

  useEffect(() => {
    let active = true;
    const draw = async () => {
      const cv = canvasRef.current;
      if (!cv || !text.trim()) return;
      const qr = QRCode.create(text, {errorCorrectionLevel: logoUrl ? 'H' : 'Q'});
      const count = qr.modules.size;
      const pxSize = 360;
      cv.width = pxSize;
      cv.height = pxSize;
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, pxSize, pxSize);

      const totalModules = count + marginModules * 2;
      const cell = pxSize / totalModules;
      ctx.fillStyle = fg;

      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (!qr.modules.get(r, c)) continue;
          const x = (c + marginModules) * cell;
          const y = (r + marginModules) * cell;
          if (style === 'dots') {
            ctx.beginPath();
            ctx.arc(x + cell / 2, y + cell / 2, cell * 0.42, 0, Math.PI * 2);
            ctx.fill();
          } else if (style === 'rounded') {
            ctx.beginPath();
            ctx.roundRect(x + 0.5, y + 0.5, Math.max(1, cell - 1), Math.max(1, cell - 1), cell * 0.28);
            ctx.fill();
          } else {
            ctx.fillRect(x, y, Math.ceil(cell), Math.ceil(cell));
          }
        }
      }

      if (logoUrl) {
        const img = new Image();
        img.onload = () => {
          if (!active) return;
          const box = pxSize * logoScale;
          const pad = 6;
          ctx.fillStyle = bg;
          ctx.fillRect((pxSize - box) / 2 - pad, (pxSize - box) / 2 - pad, box + pad * 2, box + pad * 2);
          ctx.drawImage(img, (pxSize - box) / 2, (pxSize - box) / 2, box, box);
          const decoded = jsQR(ctx.getImageData(0, 0, pxSize, pxSize).data, pxSize, pxSize);
          setScanCheck(decoded && decoded.data === text ? 'pass' : 'fail');
        };
        img.src = logoUrl;
      } else {
        const decoded = jsQR(ctx.getImageData(0, 0, pxSize, pxSize).data, pxSize, pxSize);
        if (active) setScanCheck(decoded && decoded.data === text ? 'pass' : 'fail');
      }
    };
    void draw();
    return () => { active = false; };
  }, [text, fg, bg, style, marginModules, logoUrl, logoScale]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Uses High (H) error correction when adding a centre logo and tests decodability locally with jsQR. Physical camera readability still depends on print contrast and distance.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-[1fr_300px] gap-5 text-xs">
        <div className="space-y-3">
          <div><label className="font-semibold">QR Content</label><input value={text} onChange={(e) => setText(e.target.value)} className="w-full h-9 mt-1 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label>Module Style
              <select value={style} onChange={(e) => setStyle(e.target.value as typeof style)} className="w-full h-8 mt-1 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="square">Square</option><option value="rounded">Rounded</option><option value="dots">Dots</option>
              </select>
            </label>
            <label>Quiet Margin ({marginModules})<input type="range" min={1} max={6} value={marginModules} onChange={(e) => setMarginModules(Number(e.target.value))} className="w-full mt-2" /></label>
            <label>Logo Size ({Math.round(logoScale * 100)}%)<input type="range" min={0.12} max={0.28} step={0.02} value={logoScale} onChange={(e) => setLogoScale(Number(e.target.value))} className="w-full mt-2" /></label>
          </div>
          <div className="flex flex-wrap gap-4 items-center">
            <label className="flex items-center gap-2">Foreground <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} /></label>
            <label className="flex items-center gap-2">Background <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
            <label>Optional Logo: <input type="file" accept="image/*" onChange={(e) => {
              const f = e.target.files?.[0];
              if (logoUrl) URL.revokeObjectURL(logoUrl);
              setLogoUrl(f ? URL.createObjectURL(f) : '');
            }} /></label>
            {logoUrl && <button type="button" onClick={() => setLogoUrl('')} className="text-rose-600 underline">Remove Logo</button>}
          </div>
          {contrast.lowContrastWarning && <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">{contrast.lowContrastWarning}</div>}
          <div className={`p-2.5 rounded-lg border font-medium ${scanCheck === 'pass' ? 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300' : scanCheck === 'fail' ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-200'}`}>
            {scanCheck === 'pass' ? 'Local jsQR check passed — stylized image decoded cleanly.' : scanCheck === 'fail' ? 'Local jsQR check failed! Reduce logo size, increase contrast, or switch to Square modules.' : 'Checking...'}
          </div>
        </div>
        <div className="flex flex-col items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <canvas ref={canvasRef} className="w-60 h-60 rounded-lg border border-slate-200 bg-white" />
          <button type="button" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'custom-qr.png'), 'image/png')} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">
            Download Custom PNG
          </button>
        </div>
      </div>
    </ToolShell>
  );
};

// 223. QR Code Validator
export const QrValidatorB3Tool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [payload, setPayload] = useState('https://example.org/login?next=dashboard');
  const [err, setErr] = useState('');
  const res = useMemo(() => validateQrPayload(payload), [payload]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <label className="font-semibold">Decode QR Image or Paste Raw Payload</label>
          <input type="file" accept="image/*" onChange={async (e) => {
            setErr('');
            const f = e.target.files?.[0];
            if (!f) return;
            const decoded = await decodeImageFileQr(f);
            if (decoded !== null) setPayload(decoded);
            else setErr('No QR code detected in the uploaded image.');
          }} />
        </div>
        <textarea rows={4} value={payload} onChange={(e) => setPayload(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        {err && <div className="text-rose-600">{err}</div>}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
          <div className="flex items-center justify-between">
            <span>Classified Type: <strong>{res.category}</strong></span>
            <span className={`font-semibold ${res.validSyntax ? 'text-emerald-600' : 'text-rose-600'}`}>
              {res.validSyntax ? 'Syntax Valid' : 'Syntax / Scheme Warning'}
            </span>
          </div>
          {res.details.map((d) => (
            <div key={d.label} className="font-mono flex justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-1">
              <span className="text-slate-500">{d.label}</span>
              <span className="break-all">{d.value}</span>
            </div>
          ))}
          {res.warnings.map((w, i) => <div key={i} className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">{w}</div>)}
          <div className="text-[11px] text-slate-500 pt-1">{res.safetyNote}</div>
        </div>
      </div>
    </ToolShell>
  );
};
