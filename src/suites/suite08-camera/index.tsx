import React, {useEffect, useRef, useState} from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import JsBarcode from 'jsbarcode';
import JSZip from 'jszip';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  BarcodeGeneratorB3Tool,
  BarcodeScannerB3Tool,
  QrCompareB3Tool,
  QrContactB3Tool,
  QrCustomiserB3Tool,
  QrEmailB3Tool,
  QrGeneratorB3Tool,
  QrHistoryB3Tool,
  QrLocationB3Tool,
  QrPhoneB3Tool,
  QrScannerB3Tool,
  QrUrlB3Tool,
  QrValidatorB3Tool,
  QrWifiB3Tool,
} from './batch03Qr';
import {
  BizCardExporterB3Tool,
  BusinessCardScannerB3Tool,
  DocCameraScannerB3Tool,
  DocDeskewerB3Tool,
  HandwritingScannerB3Tool,
  IdCardScannerB3Tool,
  MultiPageDocScannerB3Tool,
  OcrTextSharedB3Tool,
  ReceiptScannerB3Tool,
  SearchablePdfB3Tool,
} from './batch03ScanOcr';

const QrGeneratorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'text' | 'wifi' | 'vcard' | 'geo' | 'vevent'>('text');
  const [text, setText] = useState('https://example.org');
  const [ssid, setSsid] = useState('HomeWiFi');
  const [wifiPass, setWifiPass] = useState('');
  const [name, setName] = useState('Alex Rivera');
  const [phone, setPhone] = useState('+15551234567');
  const [lat, setLat] = useState('37.7749');
  const [lon, setLon] = useState('-122.4194');
  const [evTitle, setEvTitle] = useState('Project Sync');
  const [evStart, setEvStart] = useState('20261201T100000Z');
  const [evEnd, setEvEnd] = useState('20261201T110000Z');
  const [evLoc, setEvLoc] = useState('Main Room');
  const [fg, setFg] = useState('#0f172a');
  const [bg, setBg] = useState('#ffffff');
  const [dataUrl, setDataUrl] = useState('');

  const payload =
    mode === 'text' ? text :
    mode === 'wifi' ? `WIFI:T:WPA;S:${ssid};P:${wifiPass};;` :
    mode === 'vcard' ? `BEGIN:VCARD\nVERSION:3.0\nFN:${name}\nTEL:${phone}\nEND:VCARD` :
    mode === 'vevent' ? `BEGIN:VEVENT\nSUMMARY:${evTitle}\nDTSTART:${evStart}\nDTEND:${evEnd}\nLOCATION:${evLoc}\nEND:VEVENT` :
    `geo:${lat},${lon}`;

  useEffect(() => {
    QRCode.toDataURL(payload || ' ', {width: 320, margin: 2, color: {dark: fg, light: bg}})
      .then(setDataUrl)
      .catch(() => setDataUrl(''));
  }, [payload, fg, bg]);

  const downloadSvg = async () => {
    const svg = await QRCode.toString(payload || ' ', {type: 'svg', color: {dark: fg, light: bg}});
    downloadText(svg, 'qr-code.svg', 'image/svg+xml');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={payload}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 md:grid-cols-[1fr_260px] gap-5 items-start">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {([['text', 'URL / Text'], ['wifi', 'Wi-Fi'], ['vcard', 'vCard Contact'], ['geo', 'Geo Location'], ['vevent', 'Calendar VEVENT']] as const).map(([m, lbl]) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={`px-3 py-1.5 rounded-lg font-medium ${mode === m ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800'}`}>{lbl}</button>
            ))}
          </div>
          {mode === 'text' && <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />}
          {mode === 'wifi' && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <input type="text" value={ssid} onChange={(e) => setSsid(e.target.value)} placeholder="SSID" className="h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="text" value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} placeholder="Password" className="h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
          )}
          {mode === 'vcard' && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" className="h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" className="h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
          )}
          {mode === 'geo' && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <input type="text" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Latitude" className="h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="text" value={lon} onChange={(e) => setLon(e.target.value)} placeholder="Longitude" className="h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          )}
          {mode === 'vevent' && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <input type="text" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Event Title" className="h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="text" value={evLoc} onChange={(e) => setEvLoc(e.target.value)} placeholder="Location" className="h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="text" value={evStart} onChange={(e) => setEvStart(e.target.value)} placeholder="DTSTART (YYYYMMDDTHHMMSSZ)" className="h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="text" value={evEnd} onChange={(e) => setEvEnd(e.target.value)} placeholder="DTEND (YYYYMMDDTHHMMSSZ)" className="h-10 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          )}
          <div className="flex gap-4 text-xs">
            <label className="flex items-center gap-2">Foreground <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} /></label>
            <label className="flex items-center gap-2">Background <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
          </div>
        </div>
        <div className="flex flex-col items-center gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          {dataUrl && <img src={dataUrl} alt="Generated QR code" className="w-52 h-52 rounded-lg" />}
          <div className="flex gap-2">
            <a href={dataUrl} download="qr-code.png" className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold">PNG</a>
            <button type="button" onClick={downloadSvg} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold">SVG</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const QrScannerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [result, setResult] = useState('');
  const [history, setHistory] = useState<Array<{id: string; text: string; at: number}>>([]);
  const [camActive, setCamActive] = useState(false);
  const [err, setErr] = useState('');
  const hasBarcodeDetector = typeof window !== 'undefined' && 'BarcodeDetector' in window;
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    dbGetAll<{id: string; text: string; at: number}>('qrHistory').then((list) => setHistory(list.sort((a, b) => b.at - a.at)));
    return () => { streamRef.current?.getTracks().forEach((t) => t.stop()); };
  }, []);

  const saveScan = async (val: string) => {
    setResult(val);
    const entry = {id: `qr_${Date.now()}`, text: val, at: Date.now()};
    await dbPut('qrHistory', entry);
    setHistory((h) => [entry, ...h.slice(0, 19)]);
  };

  const scanFile = (f: File | undefined) => {
    if (!f) return;
    const objUrl = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const ctx = cv.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(objUrl);
      const code = jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
      if (code) saveScan(code.data);
      else setErr('No QR code detected in this image.');
    };
    img.src = objUrl;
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
      const tick = () => {
        const v = videoRef.current;
        if (!v || !streamRef.current?.active) return;
        if (v.readyState === v.HAVE_ENOUGH_DATA) {
          const cv = document.createElement('canvas');
          cv.width = v.videoWidth; cv.height = v.videoHeight;
          const ctx = cv.getContext('2d')!;
          ctx.drawImage(v, 0, 0);
          const code = jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
          if (code) {
            saveScan(code.data);
            stream.getTracks().forEach((t) => t.stop());
            setCamActive(false);
            return;
          }
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Camera access denied. Use image upload fallback below.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={result}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={toggleCam} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">
            {camActive ? 'Stop Camera' : 'Scan with Camera'}
          </button>
          <label className="text-xs">Or upload QR image: <input type="file" accept="image/*" onChange={(e) => scanFile(e.target.files?.[0])} className="ml-2" /></label>
        </div>
        <div className="text-[11px] font-mono text-slate-500">
          Scanner engine: jsQR local decoder · Native Shape/BarcodeDetector API: {hasBarcodeDetector ? 'Available in this browser' : 'Unsupported in this browser (using jsQR fallback)'}
        </div>
        {err && <p className="text-xs text-rose-600">{err}</p>}
        <video ref={videoRef} className={camActive ? 'w-full max-w-md rounded-lg bg-black' : 'hidden'} muted playsInline />
        {result && <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 font-mono text-xs break-all">Decoded: <strong>{result}</strong></div>}
        {history.length > 0 && (
          <div className="space-y-1 text-xs font-mono">
            <div className="text-slate-500">Recent Scans (IndexedDB)</div>
            {history.slice(0, 6).map((h) => <div key={h.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950 truncate">{h.text}</div>)}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const QrBatchTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lines, setLines] = useState('https://example.org/a\nhttps://example.org/b\nhttps://example.org/c');
  const buildZip = async () => {
    const items = lines.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const zip = new JSZip();
    for (let i = 0; i < items.length; i++) {
      const url = await QRCode.toDataURL(items[i], {width: 300});
      const bin = atob(url.split(',')[1]);
      const arr = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      zip.file(`qr-${i + 1}.png`, arr);
    }
    downloadBlob(await zip.generateAsync({type: 'blob'}), 'batch-qr-codes.zip');
  };
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={5} value={lines} onChange={(e) => setLines(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <button type="button" onClick={buildZip} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Generate & Download ZIP</button>
      </div>
    </ToolShell>
  );
};

const BarcodeGenTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [val, setVal] = useState('EVERYTHING-01');
  const [fmt, setFmt] = useState('CODE128');
  const [err, setErr] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current) return;
    try {
      setErr('');
      JsBarcode(svgRef.current, val || '0', {format: fmt, displayValue: true, lineColor: '#0f172a', background: '#ffffff'});
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Invalid value for barcode format');
    }
  }, [val, fmt]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <input type="text" value={val} onChange={(e) => setVal(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <select value={fmt} onChange={(e) => setFmt(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="CODE128">CODE128</option>
            <option value="EAN13">EAN-13 (12-13 digits)</option>
            <option value="UPC">UPC-A (11-12 digits)</option>
            <option value="CODE39">CODE39</option>
            <option value="ITF14">ITF-14 (14 digits)</option>
          </select>
        </div>
        {err ? <p className="text-xs text-rose-600">{err}</p> : (
          <div className="p-4 rounded-lg bg-white border border-slate-200 inline-block">
            <svg ref={svgRef} />
          </div>
        )}
        {!err && (
          <div>
            <button type="button" onClick={() => svgRef.current && downloadText(svgRef.current.outerHTML, 'barcode.svg', 'image/svg+xml')} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold">Download SVG</button>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const CameraAssistsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srcUrl, setSrcUrl] = useState('');
  const [zoom, setZoom] = useState(1.5);
  const [showGrid, setShowGrid] = useState(true);
  const [showRuler, setShowRuler] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [pickedHex, setPickedHex] = useState('');
  const [timerSec, setTimerSec] = useState(3);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [camOn, setCamOn] = useState(false);
  const [tilt, setTilt] = useState<{beta: number; gamma: number} | null>(null);
  const [err, setErr] = useState('');
  const imgRef = useRef<HTMLImageElement>(null);
  const vidRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => () => { if (srcUrl) URL.revokeObjectURL(srcUrl); }, [srcUrl]);
  useEffect(() => () => { streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);

  useEffect(() => {
    const onOrient = (e: DeviceOrientationEvent) => {
      if (typeof e.beta === 'number' && typeof e.gamma === 'number') setTilt({beta: e.beta, gamma: e.gamma});
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, []);

  const toggleLiveCam = async () => {
    setErr('');
    if (camOn) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      setCamOn(false);
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}});
      streamRef.current = s;
      if (vidRef.current) { vidRef.current.srcObject = s; await vidRef.current.play(); }
      setCamOn(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Camera permission unavailable.');
    }
  };

  const captureTimed = () => {
    if (!vidRef.current || !camOn) return;
    let rem = timerSec;
    setCountdown(rem);
    const id = setInterval(() => {
      rem--;
      if (rem <= 0) {
        clearInterval(id);
        setCountdown(null);
        const v = vidRef.current!;
        const cv = document.createElement('canvas');
        cv.width = v.videoWidth; cv.height = v.videoHeight;
        cv.getContext('2d')!.drawImage(v, 0, 0);
        cv.toBlob((b) => { if (b) setSrcUrl(URL.createObjectURL(b)); }, 'image/png');
      } else {
        setCountdown(rem);
      }
    }, 1000);
  };

  const exportReceiptContrast = () => {
    const img = imgRef.current;
    if (!img) return;
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d')!;
    ctx.filter = highContrast ? 'grayscale(100%) contrast(220%) brightness(110%)' : 'none';
    ctx.drawImage(img, 0, 0);
    cv.toBlob((b) => b && downloadBlob(b, 'enhanced-receipt.png'), 'image/png');
  };

  const pickPixel = (e: React.MouseEvent<HTMLImageElement>) => {
    const img = imgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * img.naturalWidth);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * img.naturalHeight);
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const p = ctx.getImageData(x, y, 1, 1).data;
    setPickedHex('#' + [p[0], p[1], p[2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Timed camera capture, pixel magnifier, rule-of-thirds & bubble level overlays, and receipt high-contrast cleanup.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <input type="file" accept="image/*" capture="environment" onChange={(e) => e.target.files?.[0] && setSrcUrl(URL.createObjectURL(e.target.files[0]))} />
          <button type="button" onClick={toggleLiveCam} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">{camOn ? 'Stop Live Camera' : 'Open Timed Camera'}</button>
          {camOn && (
            <>
              <select value={timerSec} onChange={(e) => setTimerSec(Number(e.target.value))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value={3}>3s Timer</option><option value={5}>5s Timer</option><option value={10}>10s Timer</option>
              </select>
              <button type="button" onClick={captureTimed} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">
                {countdown !== null ? `Capturing in ${countdown}...` : 'Capture Snapshot'}
              </button>
            </>
          )}
        </div>
        {err && <p className="text-xs text-rose-600">{err}</p>}
        <video ref={vidRef} className={camOn ? 'w-full max-w-md rounded-lg bg-black' : 'hidden'} muted playsInline />
        <div className="flex flex-wrap gap-4 text-xs items-center">
          <label>Magnify ({zoom}×)<input type="range" min={1} max={4} step={0.5} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="ml-2" /></label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} /> Rule-of-Thirds Grid</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={showRuler} onChange={(e) => setShowRuler(e.target.checked)} /> Crosshair Pixel Ruler</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={highContrast} onChange={(e) => setHighContrast(e.target.checked)} /> Receipt B&W High Contrast</label>
          {pickedHex && <span className="font-mono inline-flex items-center gap-1.5"><span className="w-4 h-4 rounded border" style={{background: pickedHex}} /> {pickedHex}</span>}
          {tilt && <span className="font-mono text-slate-500">Level: Pitch {tilt.beta.toFixed(1)}° · Roll {tilt.gamma.toFixed(1)}°</span>}
        </div>
        {srcUrl && (
          <div className="space-y-3">
            <div className="relative overflow-auto max-h-80 rounded-lg border border-slate-200 dark:border-slate-800 inline-block">
              <img
                ref={imgRef}
                src={srcUrl}
                alt="Inspect"
                onClick={pickPixel}
                style={{transform: `scale(${zoom})`, transformOrigin: 'top left', filter: highContrast ? 'grayscale(100%) contrast(220%) brightness(110%)' : 'none'}}
                className="max-w-md cursor-crosshair"
              />
              {showGrid && (
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({length: 9}).map((_, i) => <div key={i} className="border border-white/40" />)}
                </div>
              )}
              {showRuler && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-full h-px bg-rose-500/60" />
                  <div className="h-full w-px bg-rose-500/60 absolute" />
                </div>
              )}
            </div>
            <div>
              <button type="button" onClick={exportReceiptContrast} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold">Download Processed Snapshot PNG</button>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const Suite08View: React.FC<ToolComponentProps> = (props) => {
  switch (props.tool.componentKey) {
    case 's08-qrgen': return <QrGeneratorTool {...props} />;
    case 's08-qrscan': return <QrScannerTool {...props} />;
    case 's08-qrbatch': return <QrBatchTool {...props} />;
    case 's08-barcode': return <BarcodeGenTool {...props} />;
    case 's08-docscan':
    case 's08-assists': return <CameraAssistsTool {...props} />;
    // Batch 03 (201–225)
    case 's08-b3-qr-gen': return <QrGeneratorB3Tool {...props} />;
    case 's08-b3-qr-scan': return <QrScannerB3Tool {...props} />;
    case 's08-b3-barcode-gen': return <BarcodeGeneratorB3Tool {...props} />;
    case 's08-b3-barcode-scan': return <BarcodeScannerB3Tool {...props} />;
    case 's08-b3-bizcard-scan': return <BusinessCardScannerB3Tool {...props} />;
    case 's08-b3-doc-cam': return <DocCameraScannerB3Tool {...props} />;
    case 's08-b3-multipage': return <MultiPageDocScannerB3Tool {...props} />;
    case 's08-b3-id-card': return <IdCardScannerB3Tool {...props} />;
    case 's08-b3-vcf-export': return <BizCardExporterB3Tool {...props} />;
    case 's08-b3-qr-wifi': return <QrWifiB3Tool {...props} />;
    case 's08-b3-qr-contact': return <QrContactB3Tool {...props} />;
    case 's08-b3-qr-email': return <QrEmailB3Tool {...props} />;
    case 's08-b3-qr-phone': return <QrPhoneB3Tool {...props} />;
    case 's08-b3-qr-location': return <QrLocationB3Tool {...props} />;
    case 's08-b3-qr-url': return <QrUrlB3Tool {...props} />;
    case 's08-b3-qr-history': return <QrHistoryB3Tool {...props} />;
    case 's08-b3-qr-compare': return <QrCompareB3Tool {...props} />;
    case 's08-b3-qr-custom': return <QrCustomiserB3Tool {...props} />;
    case 's08-b3-ocr-text': return <OcrTextSharedB3Tool {...props} cameraFirst />;
    case 's08-b3-img-to-text': return <OcrTextSharedB3Tool {...props} cameraFirst={false} />;
    case 's08-b3-handwriting': return <HandwritingScannerB3Tool {...props} />;
    case 's08-b3-receipt-scan': return <ReceiptScannerB3Tool {...props} />;
    case 's08-b3-qr-validate': return <QrValidatorB3Tool {...props} />;
    case 's08-b3-deskewer': return <DocDeskewerB3Tool {...props} />;
    case 's08-b3-searchable-pdf': return <SearchablePdfB3Tool {...props} />;
    default: return <QrGeneratorTool {...props} />;
  }
};

export default Suite08View;
