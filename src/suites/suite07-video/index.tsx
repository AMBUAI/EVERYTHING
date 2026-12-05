import React, {useEffect, useRef, useState} from 'react';
import JSZip from 'jszip';
import {GIFEncoder, applyPalette, quantize} from 'gifenc';
import {FileDropZone} from '../../components/ui/FileDropZone';
import {ToolShell} from '../../components/ui/ToolShell';
import {sanitizeFilename, stripExtension} from '../../utils/fileValidation';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  VideoConvertCompressB2Tool,
  VideoTransformEffectsB2Tool,
  VideoTrimMergeB2Tool,
} from './batch02VideoEdit';
import {
  GifToVideoB2Tool,
  VideoAudioExtractorB2Tool,
  VideoMetadataViewerB2Tool,
  VideoSpeedAnalyserB2Tool,
  VideoSubtitleEmbedderB2Tool,
  VideoThumbFramesB2Tool,
} from './batch02VideoExtractMeta';

function encodeWavPcm(buffer: AudioBuffer): Blob {
  const numCh = buffer.numberOfChannels, sr = buffer.sampleRate, len = buffer.length;
  const dataSize = len * numCh * 2;
  const ab = new ArrayBuffer(44 + dataSize);
  const v = new DataView(ab);
  const ws = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + dataSize, true); ws(8, 'WAVE'); ws(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, numCh, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * numCh * 2, true); v.setUint16(32, numCh * 2, true); v.setUint16(34, 16, true);
  ws(36, 'data'); v.setUint32(40, dataSize, true);
  let off = 44;
  const chs = Array.from({length: numCh}, (_, c) => buffer.getChannelData(c));
  for (let i = 0; i < len; i++) for (let c = 0; c < numCh; c++) {
    const s = Math.max(-1, Math.min(1, chs[c][i]));
    v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true); off += 2;
  }
  return new Blob([ab], {type: 'audio/wav'});
}

const VideoPlayerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('');
  const [rate, setRate] = useState(1);
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  const [loop, setLoop] = useState(false);
  const vidRef = useRef<HTMLVideoElement>(null);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="video/*" onChange={(e) => e.target.files?.[0] && setUrl(URL.createObjectURL(e.target.files[0]))} className="text-xs" />
        {url && (
          <>
            <video
              ref={vidRef}
              src={url}
              controls
              onTimeUpdate={() => {
                const v = vidRef.current;
                if (v && loop && b > a && (v.currentTime >= b || v.currentTime < a)) v.currentTime = a;
              }}
              className="w-full max-h-96 rounded-lg bg-black"
            />
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button type="button" onClick={() => { if (vidRef.current) { vidRef.current.playbackRate = rate === 1 ? 0.5 : 1; setRate(vidRef.current.playbackRate); } }} className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800">Speed: {rate}×</button>
              <button type="button" onClick={() => vidRef.current && (vidRef.current.currentTime += 1 / 30)} className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800">+1 Frame</button>
              <button type="button" onClick={() => vidRef.current && setA(Number(vidRef.current.currentTime.toFixed(2)))} className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800">Set A ({a}s)</button>
              <button type="button" onClick={() => vidRef.current && setB(Number(vidRef.current.currentTime.toFixed(2)))} className="px-3 py-1.5 rounded bg-slate-100 dark:bg-slate-800">Set B ({b}s)</button>
              <label className="inline-flex items-center gap-1"><input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} /> A-B Loop</label>
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

const VideoReencodeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [url, setUrl] = useState('');
  const [scale, setScale] = useState(0.75);
  const [bitrateKbps, setBitrateKbps] = useState(1200);
  const [rotateDeg, setRotateDeg] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [watermark, setWatermark] = useState('');
  const [cropPreset, setCropPreset] = useState<'full' | '16:9' | '1:1' | '9:16'>('full');
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [mute, setMute] = useState(false);
  const [status, setStatus] = useState('');
  const vidRef = useRef<HTMLVideoElement>(null);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const exportWebM = async () => {
    const v = vidRef.current;
    if (!v || !url) return;
    setStatus('Re-encoding playback stream into WebM via Canvas + MediaRecorder...');
    v.muted = true;
    v.playbackRate = speed;
    const tStart = Math.max(0, Math.min(v.duration || 0, startSec));
    const tEnd = endSec > tStart && endSec <= (v.duration || endSec) ? endSec : (v.duration || 0);
    v.currentTime = tStart;
    await new Promise((r) => { v.onseeked = r; });

    // Compute source crop rectangle
    let sx = 0, sy = 0, sw = v.videoWidth, sh = v.videoHeight;
    if (cropPreset !== 'full') {
      const rMap: Record<string, number> = {'16:9': 16 / 9, '1:1': 1, '9:16': 9 / 16};
      const tr = rMap[cropPreset];
      if (sw / sh > tr) {
        sw = Math.round(sh * tr);
        sx = Math.floor((v.videoWidth - sw) / 2);
      } else {
        sh = Math.round(sw / tr);
        sy = Math.floor((v.videoHeight - sh) / 2);
      }
    }

    const cv = document.createElement('canvas');
    const w = Math.max(16, Math.round(sw * scale));
    const h = Math.max(16, Math.round(sh * scale));
    const swap = rotateDeg % 180 !== 0;
    cv.width = swap ? h : w;
    cv.height = swap ? w : h;
    const ctx = cv.getContext('2d')!;
    const stream = cv.captureStream(30);
    if (!mute && 'captureStream' in v) {
      try {
        const vStream = (v as unknown as {captureStream: () => MediaStream}).captureStream();
        vStream.getAudioTracks().forEach((t) => stream.addTrack(t));
      } catch {
        // Audio track capture unsupported
      }
    }
    const rec = new MediaRecorder(stream, {mimeType: 'video/webm', videoBitsPerSecond: bitrateKbps * 1000});
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunks, {type: 'video/webm'});
      downloadBlob(blob, 'processed-video.webm');
      setStatus(`Exported WebM (${formatBytes(blob.size)}).`);
    };

    rec.start();
    await v.play();
    const draw = () => {
      if (v.paused || v.ended || (tEnd > 0 && v.currentTime >= tEnd)) {
        if (!v.paused) v.pause();
        if (rec.state === 'recording') rec.stop();
        return;
      }
      ctx.save();
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.translate(cv.width / 2, cv.height / 2);
      ctx.rotate((rotateDeg * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(v, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
      ctx.restore();
      if (watermark.trim()) {
        ctx.font = `bold ${Math.max(14, Math.round(cv.width / 28))}px sans-serif`;
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.textAlign = 'right';
        ctx.fillText(watermark, cv.width - 14, cv.height - 14);
      }
      requestAnimationFrame(draw);
    };
    draw();
    v.onended = () => { if (rec.state === 'recording') rec.stop(); };
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Processes browser-playable video in real time using Canvas + MediaRecorder into WebM. Unsupported native codecs cannot be transcoded without server/FFmpeg binaries.">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="video/*" onChange={(e) => { if (e.target.files?.[0]) { setUrl(URL.createObjectURL(e.target.files[0])); setStartSec(0); setEndSec(0); } }} className="text-xs" />
        {url && <video ref={vidRef} src={url} controls onLoadedMetadata={() => vidRef.current && setEndSec(Number(vidRef.current.duration.toFixed(1)))} className="w-full max-h-60 rounded bg-black" />}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div><label>Start Trim (s)</label><input type="number" step="0.5" min={0} value={startSec} onChange={(e) => setStartSec(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>End Trim (s)</label><input type="number" step="0.5" min={0} value={endSec} onChange={(e) => setEndSec(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
          <div><label>Speed ({speed}×)</label><select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={1.5}>1.5×</option><option value={2}>2×</option></select></div>
          <div><label>Crop Aspect</label><select value={cropPreset} onChange={(e) => setCropPreset(e.target.value as typeof cropPreset)} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="full">Original Full</option><option value="16:9">16:9 Landscape</option><option value="1:1">1:1 Square</option><option value="9:16">9:16 Vertical</option></select></div>
          <div><label>Resolution Scale ({Math.round(scale * 100)}%)</label><input type="range" min={0.25} max={1} step={0.25} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full" /></div>
          <div><label>Bitrate ({bitrateKbps} kbps)</label><input type="range" min={300} max={4000} step={100} value={bitrateKbps} onChange={(e) => setBitrateKbps(Number(e.target.value))} className="w-full" /></div>
          <div><label>Rotate ({rotateDeg}°)</label><input type="range" min={0} max={270} step={90} value={rotateDeg} onChange={(e) => setRotateDeg(Number(e.target.value))} className="w-full" /></div>
          <div><label>Watermark Text</label><input type="text" value={watermark} onChange={(e) => setWatermark(e.target.value)} placeholder="Optional overlay" className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></div>
        </div>
        <div className="flex flex-wrap gap-4 text-xs">
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} /> Flip Horizontal</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={flipV} onChange={(e) => setFlipV(e.target.checked)} /> Flip Vertical</label>
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={mute} onChange={(e) => setMute(e.target.checked)} /> Mute audio track</label>
        </div>
        <div><button type="button" disabled={!url} onClick={exportWebM} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Record & Export WebM</button></div>
        {status && <p className="text-xs font-mono text-slate-500">{status}</p>}
      </div>
    </ToolShell>
  );
};

const VideoToGifTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [durationSec, setDurationSec] = useState(0);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(3);
  const [targetWidth, setTargetWidth] = useState(360);
  const [fps, setFps] = useState(10);
  const [loopCount, setLoopCount] = useState(0); // 0 = infinite, 1..10 = finite loops
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState('');
  const [gifPreviewUrl, setGifPreviewUrl] = useState('');
  const [gifSize, setGifSize] = useState(0);
  const cancelRef = useRef(false);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => () => { if (gifPreviewUrl) URL.revokeObjectURL(gifPreviewUrl); }, [gifPreviewUrl]);

  const handleFiles = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (url) URL.revokeObjectURL(url);
    if (gifPreviewUrl) {
      URL.revokeObjectURL(gifPreviewUrl);
      setGifPreviewUrl('');
    }
    const nextUrl = URL.createObjectURL(f);
    setFile(f);
    setUrl(nextUrl);
    setProgress(0);
    setGifSize(0);
    setStatus(`Loaded ${f.name} (${formatBytes(f.size)})`);

    const probe = document.createElement('video');
    probe.src = nextUrl;
    probe.muted = true;
    probe.onloadedmetadata = () => {
      const dur = Number(probe.duration.toFixed(2));
      setDurationSec(dur);
      setStartSec(0);
      setEndSec(Math.min(dur || 3, 4));
    };
  };

  const clipDur = Math.max(0.2, endSec - startSec);
  const estFrames = Math.max(2, Math.round(clipDur * fps));
  const largeGifWarning = estFrames > 80 || (estFrames * targetWidth) > 32000;

  const makeGif = async () => {
    if (!url || running) return;
    cancelRef.current = false;
    setRunning(true);
    setProgress(0);
    setStatus('Loading video frames for palette quantization...');

    const v = document.createElement('video');
    v.src = url;
    v.muted = true;
    v.playsInline = true;

    try {
      await new Promise<void>((res, rej) => {
        v.onloadedmetadata = () => res();
        v.onerror = () => rej(new Error('Browser could not decode this video file.'));
      });

      const clampedStart = Math.max(0, Math.min(v.duration || 0, startSec));
      const clampedEnd = Math.max(clampedStart + 0.1, Math.min(v.duration || clampedStart + 0.1, endSec));
      const safeWidth = Math.max(240, Math.min(640, targetWidth));
      const safeHeight = Math.max(120, Math.round((v.videoHeight / Math.max(1, v.videoWidth)) * safeWidth));
      const safeFps = Math.max(4, Math.min(18, fps));
      const frameCount = Math.min(180, Math.max(2, Math.round((clampedEnd - clampedStart) * safeFps)));
      const delayMs = Math.round(1000 / safeFps);

      const cv = document.createElement('canvas');
      cv.width = safeWidth;
      cv.height = safeHeight;
      const ctx = cv.getContext('2d', {willReadFrequently: true})!;

      const gif = GIFEncoder();

      for (let i = 0; i < frameCount; i++) {
        if (cancelRef.current) {
          setStatus(`Cancelled after ${i} / ${frameCount} frames.`);
          setRunning(false);
          return;
        }
        const t = clampedStart + ((clampedEnd - clampedStart) * i) / Math.max(1, frameCount - 1);
        v.currentTime = Math.min(v.duration || clampedEnd, t);
        await new Promise<void>((res) => {
          v.onseeked = () => res();
        });
        ctx.drawImage(v, 0, 0, safeWidth, safeHeight);
        const rgba = ctx.getImageData(0, 0, safeWidth, safeHeight).data;
        const palette = quantize(rgba, 256);
        const index = applyPalette(rgba, palette);
        gif.writeFrame(index, safeWidth, safeHeight, {
          palette,
          delay: delayMs,
          repeat: loopCount,
        });
        setProgress(Math.round(((i + 1) / frameCount) * 100));
        setStatus(`Quantizing & encoding frame ${i + 1} / ${frameCount}...`);
        if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0));
      }

      gif.finish();
      const bytes = gif.bytes();
      const gifBlob = new Blob([bytes as BlobPart], {type: 'image/gif'});
      if (gifPreviewUrl) URL.revokeObjectURL(gifPreviewUrl);
      const preview = URL.createObjectURL(gifBlob);
      setGifPreviewUrl(preview);
      setGifSize(gifBlob.size);

      const outName = sanitizeFilename(`${stripExtension(file?.name || 'clip')}.gif`);
      downloadBlob(gifBlob, outName);
      setStatus(`Exported ${frameCount}-frame GIF (${safeWidth}×${safeHeight}px, ${formatBytes(gifBlob.size)}).`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to convert video to GIF.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <ToolShell
      tool={tool}
      onBack={onBack}
      onSelectSuite={onSelectSuite}
      explanation="Encodes browser-playable video clips into quantized 256-color animated GIFs locally using gifenc."
    >
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
        <FileDropZone accept="video/*" label="Drop video clip (MP4, WebM, MOV) to convert to animated GIF" onFiles={handleFiles} />

        {url && (
          <video src={url} controls className="w-full max-h-60 rounded-lg bg-black" />
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div>
            <label className="block text-slate-500 mb-1">Start (s)</label>
            <input
              type="number"
              min={0}
              max={Math.max(0, durationSec - 0.2)}
              step={0.1}
              value={startSec}
              onChange={(e) => setStartSec(Math.max(0, Number(e.target.value)))}
              className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">End (s)</label>
            <input
              type="number"
              min={startSec + 0.2}
              max={durationSec || 60}
              step={0.1}
              value={endSec}
              onChange={(e) => setEndSec(Math.max(startSec + 0.2, Number(e.target.value)))}
              className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Width ({targetWidth} px)</label>
            <input
              type="range"
              min={240}
              max={640}
              step={20}
              value={targetWidth}
              onChange={(e) => setTargetWidth(Number(e.target.value))}
              className="w-full mt-2"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">FPS ({fps})</label>
            <input
              type="range"
              min={4}
              max={18}
              step={1}
              value={fps}
              onChange={(e) => setFps(Number(e.target.value))}
              className="w-full mt-2"
            />
          </div>
          <div>
            <label className="block text-slate-500 mb-1">Loop Count</label>
            <select
              value={loopCount}
              onChange={(e) => setLoopCount(Number(e.target.value))}
              className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value={0}>Infinite (0)</option>
              {[1, 2, 3, 5, 10].map((n) => (
                <option key={n} value={n}>{n} loop{n > 1 ? 's' : ''}</option>
              ))}
            </select>
          </div>
        </div>

        {largeGifWarning && (
          <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 text-amber-800 dark:text-amber-300">
            Large GIF warning: ~{estFrames} frames at {targetWidth}px width may produce a large output file and take longer to quantize. Consider trimming duration, lowering FPS, or reducing width.
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!url || running}
            onClick={makeGif}
            className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white font-semibold"
          >
            {running ? `Encoding (${progress}%)...` : 'Generate Animated GIF'}
          </button>
          {running && (
            <button
              type="button"
              onClick={() => { cancelRef.current = true; }}
              className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold"
            >
              Cancel
            </button>
          )}
        </div>

        {running && (
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-blue-600 transition-all" style={{width: `${progress}%`}} />
          </div>
        )}

        {status && <p className="font-mono text-slate-500">{status}</p>}

        {gifPreviewUrl && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-semibold">Animated GIF Preview ({formatBytes(gifSize)})</div>
            <img src={gifPreviewUrl} alt="Animated GIF preview" className="max-h-72 rounded-lg border border-slate-200 dark:border-slate-700" />
          </div>
        )}
      </div>
    </ToolShell>
  );
};

const VideoExtractTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [count, setCount] = useState(6);
  const [msg, setMsg] = useState('');

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const extractFrames = async () => {
    if (!url) return;
    setMsg('Extracting frames...');
    const v = document.createElement('video');
    v.src = url; v.muted = true;
    await new Promise((r) => { v.onloadedmetadata = r; });
    const cv = document.createElement('canvas');
    cv.width = v.videoWidth; cv.height = v.videoHeight;
    const ctx = cv.getContext('2d')!;
    const zip = new JSZip();
    for (let i = 0; i < count; i++) {
      v.currentTime = (v.duration * i) / Math.max(1, count - 1);
      await new Promise((r) => { v.onseeked = r; });
      ctx.drawImage(v, 0, 0);
      const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
      if (blob) zip.file(`frame-${i + 1}.png`, blob);
    }
    downloadBlob(await zip.generateAsync({type: 'blob'}), 'video-frames.zip');
    setMsg(`Extracted ${count} PNG frames.`);
  };

  const makeContactSheet = async () => {
    if (!url) return;
    setMsg('Rendering video contact sheet...');
    const v = document.createElement('video');
    v.src = url; v.muted = true;
    await new Promise((r) => { v.onloadedmetadata = r; });
    const cols = 3, rows = Math.ceil(count / cols), tw = 320, th = Math.max(120, Math.round((v.videoHeight / v.videoWidth) * tw));
    const sheet = document.createElement('canvas');
    sheet.width = cols * tw; sheet.height = rows * (th + 24);
    const ctx = sheet.getContext('2d')!;
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, sheet.width, sheet.height);
    for (let i = 0; i < count; i++) {
      const t = (v.duration * i) / Math.max(1, count - 1);
      v.currentTime = t;
      await new Promise((r) => { v.onseeked = r; });
      const col = i % cols, row = Math.floor(i / cols);
      ctx.drawImage(v, col * tw + 4, row * (th + 24) + 4, tw - 8, th - 8);
      ctx.fillStyle = '#f8fafc'; ctx.font = '12px monospace';
      ctx.fillText(`@${t.toFixed(1)}s`, col * tw + 8, row * (th + 24) + th + 16);
    }
    sheet.toBlob((b) => b && downloadBlob(b, 'video-contact-sheet.png'), 'image/png');
    setMsg(`Exported ${cols}×${rows} Contact Sheet PNG.`);
  };

  const extractAudioWav = async () => {
    if (!file) return;
    setMsg('Decoding embedded audio track via Web Audio API...');
    try {
      const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new Ctx();
      const buf = await ctx.decodeAudioData(await file.arrayBuffer());
      await ctx.close();
      downloadBlob(encodeWavPcm(buf), `${file.name.replace(/\.[^.]+$/, '')}-audio.wav`);
      setMsg(`Extracted audio track (${buf.duration.toFixed(2)}s WAV).`);
    } catch {
      setMsg('Browser Web Audio API could not decode audio from this video container codec.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <input type="file" accept="video/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); setUrl(URL.createObjectURL(f)); } }} className="text-xs" />
        <div className="flex items-center gap-3 text-xs">
          <span>Frames to sample:</span>
          <input type="number" min={1} max={30} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!url} onClick={extractFrames} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Extract Thumbnails → ZIP</button>
          <button type="button" disabled={!url} onClick={makeContactSheet} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 text-xs font-semibold">Video Contact Sheet PNG</button>
          <button type="button" disabled={!file} onClick={extractAudioWav} className="px-4 py-2 rounded-lg bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold">Extract Audio → WAV</button>
        </div>
        {msg && <p className="text-xs font-mono text-slate-500">{msg}</p>}
      </div>
    </ToolShell>
  );
};

const SubtitleToolsView: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [srt, setSrt] = useState('1\n00:00:01,000 --> 00:00:04,500\nWelcome to EVERYTHING.\n\n2\n00:00:05,000 --> 00:00:08,000\nAll utilities run locally.');
  const [shiftMs, setShiftMs] = useState(500);

  const shiftSub = (delta: number) => {
    const toMs = (h: string, m: string, s: string, ms: string) => (+h * 3600 + +m * 60 + +s) * 1000 + +ms;
    const fmt = (tot: number) => {
      const clamped = Math.max(0, tot);
      const h = Math.floor(clamped / 3600000);
      const m = Math.floor((clamped % 3600000) / 60000);
      const s = Math.floor((clamped % 60000) / 1000);
      const ms = clamped % 1000;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
    };
    setSrt((text) => text.replace(/(\d{2}):(\d{2}):(\d{2}),(\d{3})/g, (_, h, m, s, ms) => fmt(toMs(h, m, s, ms) + delta)));
  };

  const toVtt = () => 'WEBVTT\n\n' + srt.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={srt}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <textarea rows={8} value={srt} onChange={(e) => setSrt(e.target.value)} className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs" />
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input type="number" value={shiftMs} onChange={(e) => setShiftMs(Number(e.target.value))} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={() => shiftSub(shiftMs)} className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium">Shift Timestamps (ms)</button>
          <button type="button" onClick={() => downloadText(toVtt(), 'subtitles.vtt', 'text/vtt')} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-medium">Download .VTT</button>
          <button type="button" onClick={() => downloadText(srt, 'subtitles.srt', 'text/plain')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">Download .SRT</button>
        </div>
      </div>
    </ToolShell>
  );
};

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

const VideoMetaEstimatorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [meta, setMeta] = useState<{name: string; w: number; h: number; dur: number; size: number} | null>(null);
  const [bitrateMbps, setBitrateMbps] = useState(5);
  const [durMin, setDurMin] = useState(10);
  const [frameW, setFrameW] = useState(1920);
  const [frameH, setFrameH] = useState(1080);
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [batchStatus, setBatchStatus] = useState('');
  const [running, setRunning] = useState(false);
  const cancelRef = useRef(false);

  const onFile = (f: File | undefined) => {
    if (!f) return;
    const v = document.createElement('video');
    v.src = URL.createObjectURL(f);
    v.onloadedmetadata = () => {
      setMeta({name: f.name, w: v.videoWidth, h: v.videoHeight, dur: v.duration, size: f.size});
      setFrameW(v.videoWidth || 1920);
      setFrameH(v.videoHeight || 1080);
      URL.revokeObjectURL(v.src);
    };
  };

  const runBatchCovers = async () => {
    if (!batchFiles.length || running) return;
    cancelRef.current = false;
    setRunning(true);
    const zip = new JSZip();
    const manifest: string[] = [];
    for (let i = 0; i < batchFiles.length; i++) {
      if (cancelRef.current) {
        setBatchStatus(`Cancelled after ${i} / ${batchFiles.length} videos.`);
        setRunning(false);
        return;
      }
      const f = batchFiles[i];
      setBatchStatus(`Inspecting ${i + 1} / ${batchFiles.length}: ${f.name}`);
      const objUrl = URL.createObjectURL(f);
      try {
        const v = document.createElement('video');
        v.src = objUrl; v.muted = true;
        await new Promise((r, rej) => { v.onloadedmetadata = r; v.onerror = rej; });
        v.currentTime = Math.min(1, v.duration / 2);
        await new Promise((r) => { v.onseeked = r; });
        const cv = document.createElement('canvas');
        cv.width = v.videoWidth; cv.height = v.videoHeight;
        cv.getContext('2d')!.drawImage(v, 0, 0);
        const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/jpeg', 0.85));
        if (blob) zip.file(`${f.name}.poster.jpg`, blob);
        manifest.push(`${f.name}: ${v.videoWidth}x${v.videoHeight}, ${v.duration.toFixed(2)}s, ${formatBytes(f.size)}`);
      } catch {
        manifest.push(`${f.name}: unsupported codec`);
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }
    zip.file('manifest.txt', manifest.join('\n'));
    downloadBlob(await zip.generateAsync({type: 'blob'}), 'batch-video-posters.zip');
    setBatchStatus(`Completed ${batchFiles.length} videos.`);
    setRunning(false);
  };

  const estMb = (bitrateMbps * (durMin * 60)) / 8;
  const div = gcd(Math.max(1, frameW), Math.max(1, frameH));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="space-y-3">
          <input type="file" accept="video/*" onChange={(e) => onFile(e.target.files?.[0])} className="text-xs" />
          {meta && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 font-mono text-xs space-y-1">
              <div>File: <strong>{meta.name}</strong> ({formatBytes(meta.size)})</div>
              <div>Resolution: <strong>{meta.w} × {meta.h}</strong> · Duration: <strong>{meta.dur.toFixed(2)}s</strong></div>
            </div>
          )}
        </div>
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <div className="font-semibold">Video File Size Estimator</div>
            <div className="grid grid-cols-2 gap-2">
              <div><label>Bitrate (Mbps)</label><input type="number" value={bitrateMbps} onChange={(e) => setBitrateMbps(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label>Duration (minutes)</label><input type="number" value={durMin} onChange={(e) => setDurMin(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            </div>
            <div className="font-mono">Estimated Size: <strong>{estMb.toFixed(2)} MB</strong></div>
          </div>
          <div className="space-y-2">
            <div className="font-semibold">Frame Aspect Ratio Calculator</div>
            <div className="grid grid-cols-2 gap-2">
              <div><label>Width (px)</label><input type="number" min={1} value={frameW} onChange={(e) => setFrameW(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
              <div><label>Height (px)</label><input type="number" min={1} value={frameH} onChange={(e) => setFrameH(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div>
            </div>
            <div className="font-mono">Ratio: <strong>{Math.round(frameW / div)}:{Math.round(frameH / div)}</strong> ({(frameW / Math.max(1, frameH)).toFixed(3)}:1 · {(frameW * frameH / 1e6).toFixed(2)} MP)</div>
          </div>
        </div>
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="font-semibold">Batch Video Queue (Metadata Manifest & Poster Frames → ZIP)</div>
          <input type="file" accept="video/*" multiple onChange={(e) => setBatchFiles(Array.from(e.target.files || []))} />
          <div className="flex gap-2">
            <button type="button" disabled={!batchFiles.length || running} onClick={runBatchCovers} className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 text-white text-xs font-semibold">Process {batchFiles.length} Videos</button>
            {running && <button type="button" onClick={() => { cancelRef.current = true; }} className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold">Cancel</button>}
          </div>
          {batchStatus && <p className="font-mono text-slate-500">{batchStatus}</p>}
        </div>
      </div>
    </ToolShell>
  );
};

const Suite07View: React.FC<ToolComponentProps> = (props) => {
  switch (props.tool.componentKey) {
    case 's07-player': return <VideoPlayerTool {...props} />;
    case 's07-trim':
    case 's07-compress':
    case 's07-adjust': return <VideoReencodeTool {...props} />;
    case 's07-gif': return <VideoToGifTool {...props} />;
    case 's07-extract': return <VideoExtractTool {...props} />;
    case 's07-subtitles': return <SubtitleToolsView {...props} />;
    case 's07-meta': return <VideoMetaEstimatorTool {...props} />;
    case 's07-b2-convert': return <VideoConvertCompressB2Tool {...props} mode="convert" />;
    case 's07-b2-compress': return <VideoConvertCompressB2Tool {...props} mode="compress" />;
    case 's07-b2-trim': return <VideoTrimMergeB2Tool {...props} mode="trim" />;
    case 's07-b2-merge': return <VideoTrimMergeB2Tool {...props} mode="merge" />;
    case 's07-b2-resize': return <VideoTransformEffectsB2Tool {...props} mode="resize" />;
    case 's07-b2-rotate': return <VideoTransformEffectsB2Tool {...props} mode="rotate" />;
    case 's07-b2-flip': return <VideoTransformEffectsB2Tool {...props} mode="flip" />;
    case 's07-b2-speed': return <VideoTransformEffectsB2Tool {...props} mode="speed" />;
    case 's07-b2-mute': return <VideoTransformEffectsB2Tool {...props} mode="mute" />;
    case 's07-b2-audio-extract': return <VideoAudioExtractorB2Tool {...props} />;
    case 's07-b2-thumbnail': return <VideoThumbFramesB2Tool {...props} mode="thumbnail" />;
    case 's07-b2-gif-to-vid': return <GifToVideoB2Tool {...props} />;
    case 's07-b2-frames': return <VideoThumbFramesB2Tool {...props} mode="frames" />;
    case 's07-b2-meta-view': return <VideoMetadataViewerB2Tool {...props} />;
    case 's07-b2-aspect': return <VideoTransformEffectsB2Tool {...props} mode="aspect" />;
    case 's07-b2-tone': return <VideoTransformEffectsB2Tool {...props} mode="tone" />;
    case 's07-b2-watermark': return <VideoTransformEffectsB2Tool {...props} mode="watermark" />;
    case 's07-b2-sub-embed': return <VideoSubtitleEmbedderB2Tool {...props} />;
    case 's07-b2-speed-calc': return <VideoSpeedAnalyserB2Tool {...props} />;
    default: return <VideoPlayerTool {...props} />;
  }
};

export default Suite07View;
