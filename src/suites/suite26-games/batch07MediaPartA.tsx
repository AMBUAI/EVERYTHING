import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AlertCircle, ArrowDown, ArrowUp, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {detectFileSignature} from '../../utils/fileValidation';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcAudioPlaylistDuration,
  calcVideoWatchTime,
  estimateMediaStorage,
  formatDurationHms,
  parseSubtitles,
  serializeSubtitles,
  shiftSubtitles,
} from './mediaEngines';

export function newMediaUid(prefix: string): string {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return `${prefix}_${Date.now()}_${r[0].toString(36)}`;
}

export const MediaNotice: React.FC<{text: string}> = ({text}) => (
  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>{text}</span>
  </div>
);

export const sessionMediaFiles = new Map<string, File>();

export interface StoredPlaylistTrack {
  id: string;
  name: string;
  size: number;
  type: string;
  durationSec: number;
}

export interface StoredPlaylistDoc {
  id: string;
  kind: 'b7_audio_playlist' | 'b7_video_playlist';
  name: string;
  tracks: StoredPlaylistTrack[];
  updatedAt: string;
}

export async function logRecentMedia(name: string, mediaType: 'Audio' | 'Video', durationSec: number): Promise<void> {
  await dbPut('toolState', {
    id: newMediaUid('rmed'),
    kind: 'b7_recent_media',
    name,
    mediaType,
    durationSec: Math.round(durationSec || 0),
    playedAt: new Date().toISOString(),
  });
}

function probeMediaDuration(file: File, kind: 'audio' | 'video'): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement(kind);
    el.preload = 'metadata';
    el.onloadedmetadata = () => {
      const d = Number.isFinite(el.duration) ? el.duration : 0;
      URL.revokeObjectURL(url);
      resolve(d);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    el.src = url;
  });
}

// #676 Playlist Organiser (Audio)
const AudioPlaylistOrganiserB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [playlists, setPlaylists] = useState<StoredPlaylistDoc[]>([]);
  const [name, setName] = useState('Evening Focus Mix');
  const [tracks, setTracks] = useState<StoredPlaylistTrack[]>([]);
  const [status, setStatus] = useState('');

  useEffect(() => {
    dbGetAll<StoredPlaylistDoc>('toolState').then((all) => setPlaylists(all.filter((x) => x.kind === 'b7_audio_playlist')));
  }, []);

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const added: StoredPlaylistTrack[] = [];
    for (const f of Array.from(files)) {
      const id = newMediaUid('atrk');
      sessionMediaFiles.set(id, f);
      const dur = await probeMediaDuration(f, 'audio');
      added.push({id, name: f.name, size: f.size, type: f.type || 'audio/*', durationSec: Math.round(dur)});
    }
    setTracks((p) => [...p, ...added]);
  };

  const moveTrack = (idx: number, dir: -1 | 1) => {
    const nxt = idx + dir;
    if (nxt < 0 || nxt >= tracks.length) return;
    const copy = [...tracks];
    [copy[idx], copy[nxt]] = [copy[nxt], copy[idx]];
    setTracks(copy);
  };

  const savePlaylist = async () => {
    if (!name.trim() || !tracks.length) return;
    const doc: StoredPlaylistDoc = {
      id: newMediaUid('aplay'),
      kind: 'b7_audio_playlist',
      name: name.trim(),
      tracks,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    await dbPut('toolState', doc);
    setPlaylists((p) => [doc, ...p]);
    setStatus(`Saved "${doc.name}" (${doc.tracks.length} tracks) locally. Load it directly inside Local Audio Player (#677).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <MediaNotice text="Playlists store track metadata locally in IndexedDB; selected audio file handles stay playable during the active browser session without uploading anywhere." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label>Playlist Name<input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Add Local Audio Files<input type="file" multiple accept="audio/*" onChange={(e) => addFiles(e.target.files)} className="w-full mt-1 text-xs" /></label>
          </div>
          {tracks.length > 0 && (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {tracks.map((t, i) => (
                <div key={t.id} className="py-1.5 flex justify-between items-center gap-2">
                  <span>{i + 1}. <strong>{t.name}</strong> · <span className="font-mono text-slate-500">{formatDurationHms(t.durationSec)} ({formatBytes(t.size)})</span></span>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => moveTrack(i, -1)} className="p-1 rounded border border-slate-200 dark:border-slate-700"><ArrowUp className="w-3 h-3" /></button>
                    <button type="button" onClick={() => moveTrack(i, 1)} className="p-1 rounded border border-slate-200 dark:border-slate-700"><ArrowDown className="w-3 h-3" /></button>
                    <button type="button" onClick={() => setTracks((p) => p.filter((x) => x.id !== t.id))} className="p-1 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-3 items-center">
            <button type="button" onClick={savePlaylist} disabled={!tracks.length} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">Save Playlist Locally</button>
            {status && <span className="text-emerald-600 font-medium">{status}</span>}
          </div>
        </div>
        {playlists.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
            {playlists.map((pl) => (
              <div key={pl.id} className="py-2 flex justify-between items-center">
                <span><strong>{pl.name}</strong> ({pl.tracks.length} tracks · saved {pl.updatedAt})</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setName(pl.name); setTracks(pl.tracks); }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Load</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', pl.id); setPlaylists((p) => p.filter((x) => x.id !== pl.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #677 Local Audio Player
const LocalAudioPlayerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [savedPlaylists, setSavedPlaylists] = useState<StoredPlaylistDoc[]>([]);
  const [queue, setQueue] = useState<StoredPlaylistTrack[]>([]);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currTime, setCurrTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [speed, setSpeed] = useState(1);
  const [srcUrl, setSrcUrl] = useState('');
  const [missingHandleMsg, setMissingHandleMsg] = useState('');

  useEffect(() => {
    dbGetAll<StoredPlaylistDoc>('toolState').then((all) => setSavedPlaylists(all.filter((x) => x.kind === 'b7_audio_playlist')));
  }, []);

  const currentTrack = queue[idx] || null;

  useEffect(() => {
    if (!currentTrack) { setSrcUrl(''); return; }
    const file = sessionMediaFiles.get(currentTrack.id);
    if (!file) {
      setSrcUrl('');
      setMissingHandleMsg(`"${currentTrack.name}" metadata is saved, but browsers require re-selecting local files after a reload.`);
      return;
    }
    setMissingHandleMsg('');
    const url = URL.createObjectURL(file);
    setSrcUrl(url);
    void logRecentMedia(currentTrack.name, 'Audio', currentTrack.durationSec);
    return () => URL.revokeObjectURL(url);
  }, [currentTrack]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
      audioRef.current.playbackRate = speed;
    }
  }, [volume, speed, srcUrl]);

  const pickAudioFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const items: StoredPlaylistTrack[] = [];
    for (const f of Array.from(files)) {
      const id = newMediaUid('aud');
      sessionMediaFiles.set(id, f);
      const d = await probeMediaDuration(f, 'audio');
      items.push({id, name: f.name, size: f.size, type: f.type, durationSec: Math.round(d)});
    }
    setQueue(items);
    setIdx(0);
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !srcUrl) return;
    if (el.paused) {
      void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Select Local Audio Files (MP3, WAV, OGG, M4A, FLAC)<input type="file" multiple accept="audio/*" onChange={(e) => pickAudioFiles(e.target.files)} className="w-full mt-1" /></label>
          <label>Or Import Playlist from #676
            <select defaultValue="" onChange={(e) => { const f = savedPlaylists.find((p) => p.id === e.target.value); if (f) { setQueue(f.tracks); setIdx(0); } }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">Choose saved playlist...</option>
              {savedPlaylists.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.tracks.length} tracks)</option>)}
            </select>
          </label>
        </div>
        {missingHandleMsg && <MediaNotice text={missingHandleMsg} />}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <audio
            ref={audioRef}
            src={srcUrl || undefined}
            onTimeUpdate={(e) => setCurrTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onEnded={() => { setPlaying(false); if (idx + 1 < queue.length) setIdx(idx + 1); }}
          />
          <div className="font-bold text-sm">{currentTrack ? currentTrack.name : 'No audio track loaded'}</div>
          <input type="range" min={0} max={Math.max(1, duration)} step={0.5} value={currTime} onChange={(e) => { const v = Number(e.target.value); setCurrTime(v); if (audioRef.current) audioRef.current.currentTime = v; }} className="w-full" />
          <div className="flex flex-wrap justify-between items-center gap-3 font-mono">
            <span>{formatDurationHms(currTime)} / {formatDurationHms(duration)}</span>
            <div className="flex items-center gap-2 font-sans">
              <button type="button" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Prev</button>
              <button type="button" onClick={togglePlay} disabled={!srcUrl} className="px-4 py-1.5 rounded bg-blue-600 text-white font-semibold disabled:opacity-40">{playing ? 'Pause' : 'Play'}</button>
              <button type="button" onClick={() => setIdx((i) => Math.min(queue.length - 1, i + 1))} disabled={idx >= queue.length - 1} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Next</button>
            </div>
            <div className="flex items-center gap-2">
              <label>Vol <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-20" /></label>
              <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {[0.75, 1, 1.25, 1.5, 2].map((s) => <option key={s} value={s}>{s}x</option>)}
              </select>
            </div>
          </div>
          {queue.length > 0 && (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 pt-2">
              {queue.map((t, i) => (
                <button key={t.id} type="button" onClick={() => setIdx(i)} className={`w-full py-1.5 text-left flex justify-between ${i === idx ? 'font-bold text-blue-600' : ''}`}>
                  <span>{i + 1}. {t.name}</span>
                  <span className="font-mono">{formatDurationHms(t.durationSec)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #678 Video Playlist Organiser
const VideoPlaylistOrganiserB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [playlists, setPlaylists] = useState<StoredPlaylistDoc[]>([]);
  const [name, setName] = useState('Course Clips Queue');
  const [tracks, setTracks] = useState<StoredPlaylistTrack[]>([]);
  const [status, setStatus] = useState('');

  useEffect(() => {
    dbGetAll<StoredPlaylistDoc>('toolState').then((all) => setPlaylists(all.filter((x) => x.kind === 'b7_video_playlist')));
  }, []);

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const added: StoredPlaylistTrack[] = [];
    for (const f of Array.from(files)) {
      const id = newMediaUid('vtrk');
      sessionMediaFiles.set(id, f);
      const dur = await probeMediaDuration(f, 'video');
      added.push({id, name: f.name, size: f.size, type: f.type || 'video/*', durationSec: Math.round(dur)});
    }
    setTracks((p) => [...p, ...added]);
  };

  const moveTrack = (idx: number, dir: -1 | 1) => {
    const nxt = idx + dir;
    if (nxt < 0 || nxt >= tracks.length) return;
    const copy = [...tracks];
    [copy[idx], copy[nxt]] = [copy[nxt], copy[idx]];
    setTracks(copy);
  };

  const savePlaylist = async () => {
    if (!name.trim() || !tracks.length) return;
    const doc: StoredPlaylistDoc = {id: newMediaUid('vplay'), kind: 'b7_video_playlist', name: name.trim(), tracks, updatedAt: new Date().toISOString().slice(0, 10)};
    await dbPut('toolState', doc);
    setPlaylists((p) => [doc, ...p]);
    setStatus(`Saved video playlist "${doc.name}" locally. Open it in Local Video Player (#679).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label>Video Playlist Name<input value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Select Local Videos<input type="file" multiple accept="video/*" onChange={(e) => addFiles(e.target.files)} className="w-full mt-1" /></label>
          </div>
          {tracks.length > 0 && (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {tracks.map((t, i) => (
                <div key={t.id} className="py-1.5 flex justify-between items-center">
                  <span>{i + 1}. <strong>{t.name}</strong> · <span className="font-mono text-slate-500">{formatDurationHms(t.durationSec)}</span></span>
                  <div className="flex gap-1">
                    <button type="button" onClick={() => moveTrack(i, -1)} className="p-1 rounded border border-slate-200 dark:border-slate-700"><ArrowUp className="w-3 h-3" /></button>
                    <button type="button" onClick={() => moveTrack(i, 1)} className="p-1 rounded border border-slate-200 dark:border-slate-700"><ArrowDown className="w-3 h-3" /></button>
                    <button type="button" onClick={() => setTracks((p) => p.filter((x) => x.id !== t.id))} className="p-1 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-3 items-center">
            <button type="button" onClick={savePlaylist} disabled={!tracks.length} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50">Save Video Playlist</button>
            {status && <span className="text-emerald-600 font-medium">{status}</span>}
          </div>
        </div>
        {playlists.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
            {playlists.map((pl) => (
              <div key={pl.id} className="py-2 flex justify-between items-center">
                <span><strong>{pl.name}</strong> ({pl.tracks.length} videos)</span>
                <button type="button" onClick={async () => { await dbDelete('toolState', pl.id); setPlaylists((p) => p.filter((x) => x.id !== pl.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #679 Local Video Player
const LocalVideoPlayerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [savedPlaylists, setSavedPlaylists] = useState<StoredPlaylistDoc[]>([]);
  const [queue, setQueue] = useState<StoredPlaylistTrack[]>([]);
  const [idx, setIdx] = useState(0);
  const [videoUrl, setVideoUrl] = useState('');
  const [subTrackUrl, setSubTrackUrl] = useState('');
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    dbGetAll<StoredPlaylistDoc>('toolState').then((all) => setSavedPlaylists(all.filter((x) => x.kind === 'b7_video_playlist')));
  }, []);

  const current = queue[idx] || null;
  useEffect(() => {
    if (!current) { setVideoUrl(''); return; }
    const file = sessionMediaFiles.get(current.id);
    if (!file) { setVideoUrl(''); return; }
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    void logRecentMedia(current.name, 'Video', current.durationSec);
    return () => URL.revokeObjectURL(url);
  }, [current]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = speed;
  }, [speed, videoUrl]);

  const onVideoPick = async (files: FileList | null) => {
    if (!files?.length) return;
    const items: StoredPlaylistTrack[] = [];
    for (const f of Array.from(files)) {
      const id = newMediaUid('vid');
      sessionMediaFiles.set(id, f);
      const d = await probeMediaDuration(f, 'video');
      items.push({id, name: f.name, size: f.size, type: f.type, durationSec: Math.round(d)});
    }
    setQueue(items);
    setIdx(0);
  };

  const onSubtitlePick = async (file: File | null) => {
    if (!file) return;
    const raw = await file.text();
    const parsed = parseSubtitles(raw);
    const vtt = serializeSubtitles(parsed.cues, 'vtt');
    const url = URL.createObjectURL(new Blob([vtt], {type: 'text/vtt'}));
    setSubTrackUrl(url);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label>Select Local Video File(s)<input type="file" multiple accept="video/*" onChange={(e) => onVideoPick(e.target.files)} className="w-full mt-1" /></label>
          <label>Optional SRT / VTT Subtitle File<input type="file" accept=".srt,.vtt,text/vtt" onChange={(e) => onSubtitlePick(e.target.files?.[0] || null)} className="w-full mt-1" /></label>
          <label>Or Import Playlist from #678
            <select defaultValue="" onChange={(e) => { const f = savedPlaylists.find((p) => p.id === e.target.value); if (f) { setQueue(f.tracks); setIdx(0); } }} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">Choose saved playlist...</option>
              {savedPlaylists.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.tracks.length})</option>)}
            </select>
          </label>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {videoUrl ? (
            <video ref={videoRef} src={videoUrl} controls className="w-full max-h-[420px] rounded bg-black">
              {subTrackUrl && <track kind="subtitles" src={subTrackUrl} default label="Local Subtitles" />}
            </video>
          ) : (
            <div className="h-44 rounded bg-slate-100 dark:bg-slate-950 flex items-center justify-center text-slate-500">Select a local MP4 / WebM / browser-compatible video file to play locally.</div>
          )}
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Prev</button>
              <button type="button" onClick={() => setIdx((i) => Math.min(queue.length - 1, i + 1))} disabled={idx >= queue.length - 1} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Next</button>
              <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => <option key={s} value={s}>Speed {s}x</option>)}
              </select>
            </div>
            <button type="button" onClick={() => videoRef.current?.requestFullscreen?.()} disabled={!videoUrl} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40">Fullscreen</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #680 Subtitle File Viewer
const SubtitleFileViewerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('1\n00:00:01,000 --> 00:00:04,000\nWelcome to the local subtitle viewer.\n\n2\n00:00:05,200 --> 00:00:08,500\nSearch keywords or inspect cue timings cleanly.');
  const [q, setQ] = useState('');
  const parsed = useMemo(() => parseSubtitles(raw), [raw]);
  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? parsed.cues.filter((c) => c.text.toLowerCase().includes(s)) : parsed.cues;
  }, [parsed, q]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <label>Open .srt / .vtt File <input type="file" accept=".srt,.vtt,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRaw(await f.text()); }} className="ml-2" /></label>
            <span className="font-mono">Detected: <strong>{parsed.format.toUpperCase()}</strong> · {parsed.cues.length} cues</span>
          </div>
          <textarea rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter subtitle lines by keyword..." className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800 max-h-96 overflow-y-auto">
          {visible.map((c) => (
            <div key={c.id} className="py-2 flex gap-3">
              <span className="font-mono text-blue-600 shrink-0">#{c.id} [{formatDurationHms(c.startMs / 1000)} → {formatDurationHms(c.endMs / 1000)}]</span>
              <span className="whitespace-pre-wrap">{c.text}</span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #681 Subtitle Synchroniser
const SubtitleSynchroniserB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('1\n00:00:02,000 --> 00:00:05,000\nFirst cue line.\n\n2\n00:00:06,000 --> 00:00:09,500\nSecond cue line.');
  const [offsetMs, setOffsetMs] = useState('1500');
  const [fromIdx, setFromIdx] = useState('1');
  const [toIdx, setToIdx] = useState('999');
  const [outFmt, setOutFmt] = useState<'srt' | 'vtt'>('srt');

  const parsed = useMemo(() => parseSubtitles(raw), [raw]);
  const shifted = useMemo(
    () => shiftSubtitles(parsed.cues, Number(offsetMs) || 0, {fromCueIndex: Number(fromIdx) || 1, toCueIndex: Number(toIdx) || parsed.cues.length}),
    [parsed.cues, offsetMs, fromIdx, toIdx],
  );
  const outputText = useMemo(() => serializeSubtitles(shifted.cues, outFmt), [shifted.cues, outFmt]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label>Time Shift (ms, ±)<input type="number" step="100" value={offsetMs} onChange={(e) => setOffsetMs(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>From Cue #<input type="number" min={1} value={fromIdx} onChange={(e) => setFromIdx(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>To Cue #<input type="number" min={1} value={toIdx} onChange={(e) => setToIdx(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Output Format<select value={outFmt} onChange={(e) => setOutFmt(e.target.value as 'srt' | 'vtt')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="srt">SRT</option><option value="vtt">WebVTT</option></select></label>
          </div>
          <input type="file" accept=".srt,.vtt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRaw(await f.text()); }} />
          <textarea rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]" />
          {shifted.clampedCount > 0 && <div className="text-amber-600">{shifted.clampedCount} cue(s) clamped at 00:00:00 to avoid negative timestamps.</div>}
          <pre className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono text-[11px] max-h-52 overflow-auto">{outputText}</pre>
          <button type="button" onClick={() => downloadText(outputText, `synced.${outFmt}`)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download .{outFmt}</button>
        </div>
      </div>
    </ToolShell>
  );
};

// #682 Subtitle Format Converter
const SubtitleFormatConverterB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [raw, setRaw] = useState('WEBVTT\n\n00:00:01.000 --> 00:00:03.500\nHello from WebVTT!\n\n00:00:04.000 --> 00:00:07.000\nConverting cleanly to SRT.');
  const [target, setTarget] = useState<'srt' | 'vtt'>('srt');
  const parsed = parseSubtitles(raw);
  const converted = serializeSubtitles(parsed.cues, target);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <input type="file" accept=".srt,.vtt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setRaw(await f.text()); }} />
            <div className="flex items-center gap-2">
              <span>Convert to:</span>
              <select value={target} onChange={(e) => setTarget(e.target.value as 'srt' | 'vtt')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                <option value="srt">SRT (.srt)</option>
                <option value="vtt">WebVTT (.vtt)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <textarea rows={8} value={raw} onChange={(e) => setRaw(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]" />
            <textarea rows={8} readOnly value={converted} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]" />
          </div>
          <button type="button" onClick={() => downloadText(converted, `converted.${target}`)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download .{target}</button>
        </div>
      </div>
    </ToolShell>
  );
};

// #683 Media Metadata Organiser
const MediaMetadataOrganiserB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  type MediaMeta = {id: string; kind: 'b7_media_meta'; filename: string; title: string; creator: string; category: string; mime: string; sizeBytes: number; durationSec: number; tags: string; notes: string};
  const [items, setItems] = useState<MediaMeta[]>([]);
  const [filename, setFilename] = useState('sample-clip.mp4');
  const [title, setTitle] = useState('Studio Session Take 2');
  const [creator, setCreator] = useState('Home Archive');
  const [category, setCategory] = useState('Video');
  const [mime, setMime] = useState('video/mp4');
  const [sizeBytes, setSizeBytes] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [tags, setTags] = useState('demo, archive');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    dbGetAll<MediaMeta>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b7_media_meta')));
  }, []);

  const inspectFile = async (f: File | null) => {
    if (!f) return;
    setFilename(f.name);
    setTitle(f.name.replace(/\.[^.]+$/, ''));
    setSizeBytes(f.size);
    const sig = detectFileSignature(new Uint8Array(await f.slice(0, 16).arrayBuffer()));
    setMime(f.type || (sig !== 'unknown' ? `media/${sig}` : 'application/octet-stream'));
    if (f.type.startsWith('audio/')) {
      setCategory('Audio');
      setDurationSec(Math.round(await probeMediaDuration(f, 'audio')));
    } else if (f.type.startsWith('video/')) {
      setCategory('Video');
      setDurationSec(Math.round(await probeMediaDuration(f, 'video')));
    }
  };

  const save = async () => {
    const it: MediaMeta = {id: newMediaUid('mmeta'), kind: 'b7_media_meta', filename, title, creator, category, mime, sizeBytes, durationSec, tags, notes};
    await dbPut('toolState', it);
    setItems((p) => [it, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <MediaNotice text="Inspects browser-exposed container/file metadata and saves personal notes locally — does not write embedded ID3/MP4 tags back to disk files." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label className="col-span-2 sm:col-span-3">Inspect Local File <input type="file" accept="audio/*,video/*,image/*" onChange={(e) => inspectFile(e.target.files?.[0] || null)} className="ml-2" /></label>
          <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Artist / Creator<input value={creator} onChange={(e) => setCreator(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Tags<input value={tags} onChange={(e) => setTags(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="col-span-2 sm:col-span-3 font-mono text-slate-500">File: {filename} · {mime} · {formatBytes(sizeBytes)} · {formatDurationHms(durationSec)}</div>
          <label className="col-span-2 sm:col-span-3">Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <div className="col-span-2 sm:col-span-3 flex gap-2">
            <button type="button" onClick={save} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">+ Save Metadata Entry</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(items, null, 2), 'media-metadata.json', 'application/json')} className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {items.map((it) => (
            <div key={it.id} className="py-2 flex justify-between items-center">
              <span><strong>{it.title}</strong> ({it.creator}) · <span className="font-mono text-slate-500">{it.mime} · {formatDurationHms(it.durationSec)}</span> · {it.tags}</span>
              <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #684 Video Frame Contact Sheet Maker
const VideoContactSheetB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [frameMode, setFrameMode] = useState<'count' | 'interval'>('count');
  const [cols, setCols] = useState('4');
  const [rows, setRows] = useState('3');
  const [intervalSec, setIntervalSec] = useState('10');
  const [thumbWidth, setThumbWidth] = useState('320');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sheetUrl, setSheetUrl] = useState('');

  const buildSheet = async (file: File | null) => {
    if (!file) return;
    setBusy(true);
    setErr('');
    setSheetUrl('');
    const url = URL.createObjectURL(file);
    try {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.src = url;
      await new Promise<void>((res, rej) => {
        video.onloadedmetadata = () => res();
        video.onerror = () => rej(new Error('Browser could not decode this video file.'));
      });
      const dur = Math.max(0.5, Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1);
      const cCount = Math.max(1, Math.min(8, Number(cols) || 4));
      let times: number[] = [];
      if (frameMode === 'interval') {
        const step = Math.max(1, Number(intervalSec) || 10);
        for (let t = 0; t < dur && times.length < 64; t += step) times.push(t);
        if (!times.length) times = [0];
      } else {
        const totalFrames = cCount * Math.max(1, Math.min(8, Number(rows) || 3));
        times = Array.from({length: totalFrames}, (_, i) => ((i + 0.5) / totalFrames) * dur);
      }
      const rCount = Math.max(1, Math.ceil(times.length / cCount));
      const thumbW = Math.max(160, Math.min(640, Number(thumbWidth) || 320));
      const thumbH = Math.max(90, Math.round((thumbW * (video.videoHeight || 9)) / (video.videoWidth || 16)));
      const canvas = document.createElement('canvas');
      canvas.width = cCount * thumbW;
      canvas.height = rCount * thumbH + 36;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(`${file.name} (${video.videoWidth}x${video.videoHeight}, ${formatDurationHms(video.duration)})`, 12, 23);

      for (let i = 0; i < times.length; i++) {
        const targetTime = times[i];
        video.currentTime = targetTime;
        await new Promise<void>((res) => { video.onseeked = () => res(); });
        const gx = (i % cCount) * thumbW;
        const gy = Math.floor(i / cCount) * thumbH + 36;
        ctx.drawImage(video, gx, gy, thumbW, thumbH);
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(gx + 6, gy + thumbH - 22, 68, 18);
        ctx.fillStyle = '#ffffff';
        ctx.font = '11px monospace';
        ctx.fillText(formatDurationHms(targetTime), gx + 10, gy + thumbH - 9);
      }
      setSheetUrl(canvas.toDataURL('image/png'));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to extract frames.');
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
          <label>Sampling Mode<select value={frameMode} onChange={(e) => setFrameMode(e.target.value as 'count' | 'interval')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="count">Grid Count</option><option value="interval">Interval (sec)</option></select></label>
          <label>Columns<input type="number" min={1} max={8} value={cols} onChange={(e) => setCols(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {frameMode === 'count' ? (
            <label>Rows<input type="number" min={1} max={8} value={rows} onChange={(e) => setRows(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          ) : (
            <label>Interval (s)<input type="number" min={1} max={3600} value={intervalSec} onChange={(e) => setIntervalSec(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          )}
          <label>Thumb Width<select value={thumbWidth} onChange={(e) => setThumbWidth(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"><option value="240">240 px</option><option value="320">320 px</option><option value="480">480 px</option></select></label>
          <label className="col-span-2">Select Local Video<input type="file" accept="video/*" onChange={(e) => buildSheet(e.target.files?.[0] || null)} className="w-full mt-1" /></label>
        </div>
        {busy && <div className="p-3 rounded bg-blue-50 text-blue-700">Seeking and rendering video frames locally...</div>}
        {err && <div className="p-3 rounded bg-rose-50 text-rose-700">{err}</div>}
        {sheetUrl && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <img src={sheetUrl} alt="Video contact sheet" className="w-full rounded border border-slate-200" />
            <button type="button" onClick={() => { const a = document.createElement('a'); a.href = sheetUrl; a.download = 'contact-sheet.png'; a.click(); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download Contact Sheet PNG</button>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #685 Audio Playlist Duration Calculator
const AudioPlaylistDurationB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tracksText, setTracksText] = useState('03:45\n04:12\n05:08\n02:55');
  const [speed, setSpeed] = useState('1');

  const durationsSec = useMemo(() => tracksText.split(/\r?\n/).map((line) => {
    const clean = line.trim();
    if (!clean) return 0;
    const parts = clean.split(':').map(Number);
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return Number(clean) || 0;
  }).filter((s) => s > 0), [tracksText]);

  const res = calcAudioPlaylistDuration(durationsSec, Number(speed));

  const appendAudioFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const lines: string[] = [];
    for (const f of Array.from(files)) {
      const d = Math.round(await probeMediaDuration(f, 'audio'));
      const m = Math.floor(d / 60);
      const s = d % 60;
      lines.push(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
    }
    setTracksText((p) => (p.trim() ? `${p.trim()}\n${lines.join('\n')}` : lines.join('\n')));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <label>Load Local Audio Files <input type="file" multiple accept="audio/*" onChange={(e) => appendAudioFiles(e.target.files)} className="ml-2" /></label>
            <label>Speed <input type="number" step="0.05" min="0.25" value={speed} onChange={(e) => setSpeed(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <textarea rows={5} value={tracksText} onChange={(e) => setTracksText(e.target.value)} placeholder="One MM:SS or seconds value per line..." className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Tracks</div><div className="text-xl font-bold">{res.trackCount}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total (1.0x)</div><div className="text-2xl font-bold text-blue-600">{res.formattedTotal}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Average Track</div><div className="text-xl font-bold">{res.formattedAverage}</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">At {speed}x Speed</div><div className="text-xl font-bold text-emerald-600">{res.formattedAdjusted}</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #686 Video Watch Time Calculator
const VideoWatchTimeB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [episodes, setEpisodes] = useState('8');
  const [minsEach, setMinsEach] = useState('42');
  const [speed, setSpeed] = useState('1.25');
  const [breakMins, setBreakMins] = useState('5');
  const durs = Array.from({length: Math.max(0, Math.min(500, Number(episodes) || 0))}, () => Number(minsEach) || 0);
  const res = calcVideoWatchTime({durationsMinutes: durs, playbackSpeed: Number(speed), breakMinutesPerVideo: Number(breakMins)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Episodes / Videos<input type="number" min={1} max={500} value={episodes} onChange={(e) => setEpisodes(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Avg Length (min)<input type="number" min={1} step="0.5" value={minsEach} onChange={(e) => setMinsEach(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Playback Speed<input type="number" step="0.05" min="0.25" value={speed} onChange={(e) => setSpeed(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Break Between Videos (min)<input type="number" min={0} value={breakMins} onChange={(e) => setBreakMins(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Raw Runtime</div><div className="text-lg font-bold">{res.rawMinutes} min</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Watch @ {speed}x</div><div className="text-lg font-bold">{res.watchMinutesAtSpeed} min</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Break Time</div><div className="text-lg font-bold">{res.totalBreakMinutes} min</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Total Session Time</div><div className="text-2xl font-bold text-blue-600">{res.formattedTotal}</div></div>
          </div>
        ) : <div className="p-3 rounded bg-rose-50 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// #687 Media Storage Estimator
const MediaStorageEstimatorB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [audKbps, setAudKbps] = useState('192');
  const [audSec, setAudSec] = useState('210');
  const [audFiles, setAudFiles] = useState('40');
  const [vidKbps, setVidKbps] = useState('6000');
  const [vidSec, setVidSec] = useState('600');
  const [vidFiles, setVidFiles] = useState('5');
  const [imgW, setImgW] = useState('4000');
  const [imgH, setImgH] = useState('3000');
  const [imgBpp, setImgBpp] = useState('4');
  const [imgFiles, setImgFiles] = useState('100');

  const res = estimateMediaStorage({
    audioBitrateKbps: Number(audKbps), audioDurationSec: Number(audSec), audioFiles: Number(audFiles),
    videoBitrateKbps: Number(vidKbps), videoDurationSec: Number(vidSec), videoFiles: Number(vidFiles),
    imageWidthPx: Number(imgW), imageHeightPx: Number(imgH), imageBitsPerPixel: Number(imgBpp), imageFiles: Number(imgFiles),
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <strong>Audio Batch</strong>
            <label className="block">Bitrate (kbps)<input type="number" value={audKbps} onChange={(e) => setAudKbps(e.target.value)} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="block">Duration / file (s)<input type="number" value={audSec} onChange={(e) => setAudSec(e.target.value)} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="block">File Count<input type="number" value={audFiles} onChange={(e) => setAudFiles(e.target.value)} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="space-y-2">
            <strong>Video Batch</strong>
            <label className="block">Total Bitrate (kbps)<input type="number" value={vidKbps} onChange={(e) => setVidKbps(e.target.value)} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="block">Duration / file (s)<input type="number" value={vidSec} onChange={(e) => setVidSec(e.target.value)} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="block">File Count<input type="number" value={vidFiles} onChange={(e) => setVidFiles(e.target.value)} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="space-y-2">
            <strong>Image Batch</strong>
            <label className="block">Width × Height (px)<div className="flex gap-1 mt-0.5"><input type="number" value={imgW} onChange={(e) => setImgW(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" value={imgH} onChange={(e) => setImgH(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
            <label className="block">Effective Bits / Pixel (e.g. 2–24)<input type="number" step="0.5" value={imgBpp} onChange={(e) => setImgBpp(e.target.value)} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="block">File Count<input type="number" value={imgFiles} onChange={(e) => setImgFiles(e.target.value)} className="w-full h-8 px-2 mt-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Audio Total</div><div className="text-lg font-bold">{formatBytes(res.audioBytes)}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Video Total</div><div className="text-lg font-bold">{formatBytes(res.videoBytes)}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Image Total</div><div className="text-lg font-bold">{formatBytes(res.imageBytes)}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500">Combined Storage</div><div className="text-2xl font-bold text-blue-600">{formatBytes(res.totalBytes)}</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// #688 Audio Format Support Checker
const AudioFormatCheckerB7: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [report, setReport] = useState<{name: string; mime: string; sig: string; canPlay: string; decodedDur: string} | null>(null);
  const probeList = useMemo(() => {
    const a = typeof document !== 'undefined' ? document.createElement('audio') : null;
    return [
      {label: 'MP3 (audio/mpeg)', mime: 'audio/mpeg'},
      {label: 'AAC / M4A (audio/mp4)', mime: 'audio/mp4; codecs="mp4a.40.2"'},
      {label: 'OGG Vorbis (audio/ogg)', mime: 'audio/ogg; codecs="vorbis"'},
      {label: 'Opus WebM (audio/webm)', mime: 'audio/webm; codecs="opus"'},
      {label: 'WAV PCM (audio/wav)', mime: 'audio/wav'},
      {label: 'FLAC (audio/flac)', mime: 'audio/flac'},
    ].map((x) => ({...x, support: a ? a.canPlayType(x.mime) || 'no' : 'unavailable'}));
  }, []);

  const inspectAudio = async (file: File | null) => {
    if (!file) return;
    const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const sig = detectFileSignature(head);
    const mime = file.type || (sig !== 'unknown' ? `audio/${sig}` : 'unknown');
    const a = document.createElement('audio');
    const canPlay = mime !== 'unknown' ? a.canPlayType(mime) || 'no' : 'unknown';
    const dur = await probeMediaDuration(file, 'audio');
    setReport({name: file.name, mime, sig: sig !== 'unknown' ? sig.toUpperCase() : 'Unrecognized header', canPlay, decodedDur: dur > 0 ? formatDurationHms(dur) : 'Metadata unreadable'});
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <label className="block font-semibold">Inspect Local Audio File <input type="file" accept="audio/*" onChange={(e) => inspectAudio(e.target.files?.[0] || null)} className="ml-2 font-normal" /></label>
          {report && (
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div>File: <strong>{report.name}</strong></div>
              <div>Signature: <strong>{report.sig}</strong> · MIME: <strong>{report.mime}</strong></div>
              <div>Browser canPlayType(): <strong>{report.canPlay}</strong> · HTML5 Metadata: <strong>{report.decodedDur}</strong></div>
            </div>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <strong className="text-sm">Browser Audio Codec Support Matrix</strong>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
            {probeList.map((p) => (
              <div key={p.label} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex justify-between">
                <span>{p.label}</span>
                <span className={p.support === 'probably' ? 'text-emerald-600 font-bold' : p.support === 'maybe' ? 'text-amber-600 font-bold' : 'text-rose-600'}>{p.support}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch07MediaPartA(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b7-676': return <AudioPlaylistOrganiserB7 {...props} />;
    case 'b7-677': return <LocalAudioPlayerB7 {...props} />;
    case 'b7-678': return <VideoPlaylistOrganiserB7 {...props} />;
    case 'b7-679': return <LocalVideoPlayerB7 {...props} />;
    case 'b7-680': return <SubtitleFileViewerB7 {...props} />;
    case 'b7-681': return <SubtitleSynchroniserB7 {...props} />;
    case 'b7-682': return <SubtitleFormatConverterB7 {...props} />;
    case 'b7-683': return <MediaMetadataOrganiserB7 {...props} />;
    case 'b7-684': return <VideoContactSheetB7 {...props} />;
    case 'b7-685': return <AudioPlaylistDurationB7 {...props} />;
    case 'b7-686': return <VideoWatchTimeB7 {...props} />;
    case 'b7-687': return <MediaStorageEstimatorB7 {...props} />;
    case 'b7-688': return <AudioFormatCheckerB7 {...props} />;
    default: return null;
  }
}
