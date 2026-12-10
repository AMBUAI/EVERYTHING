import React, {useEffect, useState} from 'react';
import {ConfirmDialog} from '../../components/ui/ConfirmDialog';
import {ToolShell} from '../../components/ui/ToolShell';
import {SUITES} from '../../registry/suites';
import {ALL_TOOLS} from '../../registry/toolsRegistry';
import {
  dbClearStore,
  decryptJsonWithPassphrase,
  deleteAllDatabaseData,
  encryptJsonWithPassphrase,
  exportFullBackup,
  getIntegrityReport,
  restoreFullBackup,
  validateBackupPayload,
} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import type {AccentColor, AppSettings, BackupPayload, ThemeMode} from '../../types/tool';
import {downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {TrackerView} from '../../views/TrackerView';

const ACCENTS: AccentColor[] = ['blue', 'emerald', 'indigo', 'amber', 'rose', 'slate'];
const BACKUP_REMINDER_KEY = 'everything_backup_reminder_v1';

const LICENSES = [
  ['React & ReactDOM', 'MIT', 'UI rendering'],
  ['Tailwind CSS & Lucide Icons', 'MIT / ISC', 'Styling and vector icons'],
  ['pdf-lib & pdfjs-dist', 'MIT / Apache-2.0', 'Local PDF parsing & creation'],
  ['JSZip', 'MIT / GPLv3', 'Client-side ZIP archives & OOXML'],
  ['qrcode & jsQR & JsBarcode', 'MIT', 'QR generation, decoding & 1D barcodes'],
  ['marked & diff', 'MIT / BSD-3', 'Markdown rendering & line diffs'],
];

export const SettingsWorkspace: React.FC<{
  initialSection?: 'appearance' | 'backup' | 'diagnostics' | 'tracker';
  onOpenTool: (toolId: string) => void;
}> = ({initialSection = 'appearance', onOpenTool}) => {
  const {settings, updateSettings, resetPreferences, favorites, recentTools, setAllFavorites, setAllRecent, showToast} = useApp();
  const [section, setSection] = useState(initialSection);
  const [passphrase, setPassphrase] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [stagedBackup, setStagedBackup] = useState<{payload: BackupPayload; filename: string} | null>(null);
  const [showTour, setShowTour] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [integrity, setIntegrity] = useState<Awaited<ReturnType<typeof getIntegrityReport>> | null>(null);
  const [quota, setQuota] = useState<{usage?: number; quota?: number} | null>(null);
  const [swCaches, setSwCaches] = useState<string[]>([]);
  const [reminderMeta, setReminderMeta] = useState<{interval: string; lastBackup: string}>(() => {
    try {
      const raw = localStorage.getItem(BACKUP_REMINDER_KEY);
      return raw ? JSON.parse(raw) : {interval: 'monthly', lastBackup: 'Never'};
    } catch { return {interval: 'monthly', lastBackup: 'Never'}; }
  });

  const saveReminder = (patch: Partial<typeof reminderMeta>) => {
    const next = {...reminderMeta, ...patch};
    setReminderMeta(next);
    try { localStorage.setItem(BACKUP_REMINDER_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  const playUiChime = () => {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.value = 660;
    g.gain.value = 0.05;
    osc.connect(g).connect(ctx.destination);
    osc.start();
    setTimeout(() => { osc.stop(); ctx.close(); }, 100);
  };

  const loadDiagnostics = async () => {
    const rep = await getIntegrityReport();
    setIntegrity(rep);
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      setQuota({usage: est.usage, quota: est.quota});
    }
    if ('caches' in window) {
      setSwCaches(await caches.keys());
    }
  };

  useEffect(() => {
    if (section === 'diagnostics') loadDiagnostics();
  }, [section]);

  const handleExportJson = async (encrypted: boolean) => {
    const payload = await exportFullBackup(settings, favorites, recentTools);
    const today = new Date().toISOString().slice(0, 10);
    if (encrypted) {
      if (passphrase.length < 6) {
        showToast('Enter a passphrase (6+ chars) for AES-256 encryption', 'error');
        return;
      }
      const enc = await encryptJsonWithPassphrase(payload, passphrase);
      downloadText(enc, `everything-encrypted-backup-${today}.evbackup`, 'application/json');
      saveReminder({lastBackup: today});
      showToast('Encrypted AES-256-GCM backup exported', 'success');
    } else {
      downloadText(JSON.stringify(payload, null, 2), `everything-backup-${today}.json`, 'application/json');
      saveReminder({lastBackup: today});
      showToast('Full JSON backup exported', 'success');
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      let parsed: unknown = JSON.parse(text);
      if ((parsed as {format?: string})?.format === 'EVERYTHING-ENC-V1') {
        if (!passphrase) {
          showToast('Enter the backup passphrase first to decrypt', 'error');
          return;
        }
        parsed = await decryptJsonWithPassphrase<BackupPayload>(text, passphrase);
      }
      if (!validateBackupPayload(parsed)) throw new Error('Invalid backup schema');
      setStagedBackup({payload: parsed, filename: file.name});
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore validation failed', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const confirmRestoreStaged = async () => {
    if (!stagedBackup) return;
    try {
      await restoreFullBackup(stagedBackup.payload);
      updateSettings(stagedBackup.payload.settings);
      setAllFavorites(stagedBackup.payload.favorites);
      setAllRecent(stagedBackup.payload.recentTools);
      setStagedBackup(null);
      showToast('Backup restored across all local stores', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed', 'error');
      setStagedBackup(null);
    }
  };

  const exportBugReport = () => {
    const report = [
      '# EVERYTHING Diagnostics & Bug Report',
      `Generated: ${new Date().toISOString()}`,
      `Registered Tools: ${ALL_TOOLS.length}`,
      `User Agent: ${navigator.userAgent}`,
      `Language: ${settings.language} | Theme: ${settings.theme} | Scale: ${settings.fontScale}`,
      `Web Crypto: ${Boolean(window.crypto?.subtle)} | IndexedDB: ${'indexedDB' in window} | Service Worker: ${'serviceWorker' in navigator}`,
    ].join('\n');
    downloadText(report, `everything-bug-report-${new Date().toISOString().slice(0, 10)}.md`, 'text/markdown');
    showToast('Diagnostic markdown report downloaded', 'success');
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap gap-2">
        {([['appearance', 'Appearance & Preferences'], ['backup', 'Backup & Restore'], ['diagnostics', 'Privacy & Diagnostics'], ['tracker', 'Tracker, Info & Licenses']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border ${section === id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === 'appearance' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <label className="space-y-1">
              <span className="font-semibold">Theme Mode</span>
              <select value={settings.theme} onChange={(e) => updateSettings({theme: e.target.value as ThemeMode})} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="system">System Default</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Accent Color</span>
              <select value={settings.accentColor} onChange={(e) => updateSettings({accentColor: e.target.value as AccentColor})} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {ACCENTS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">UI Language</span>
              <select value={settings.language} onChange={(e) => updateSettings({language: e.target.value as AppSettings['language']})} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="en">English (en)</option>
                <option value="es">Español (es)</option>
                <option value="fr">Français (fr)</option>
                <option value="de">Deutsch (de)</option>
                <option value="hi">हिन्दी (hi)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold">Text Scale ({Math.round(settings.fontScale * 100)}%)</span>
              <input type="range" min={0.85} max={1.3} step={0.05} value={settings.fontScale} onChange={(e) => updateSettings({fontScale: Number(e.target.value)})} className="w-full mt-2" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            {([
              ['hapticsEnabled', 'Haptic Feedback'],
              ['soundEnabled', 'UI Sound Effects'],
              ['dyslexiaMode', 'Dyslexia Spacing'],
              ['highContrastMode', 'High Contrast'],
              ['largeButtonsMode', 'Large Touch Targets'],
              ['oneHandedMode', 'One-Handed Padding'],
              ['readingRulerEnabled', 'Reading Ruler Overlay'],
              ['notificationsEnabled', 'Timer Desktop Alerts'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={settings[key]}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    if (key === 'notificationsEnabled' && checked && 'Notification' in window && Notification.permission === 'default') {
                      try {
                        const perm = await Notification.requestPermission();
                        if (perm === 'denied') {
                          showToast('Browser notifications blocked; in-app alerts remain active.', 'info');
                        }
                      } catch {
                        // Ignore permission prompt errors
                      }
                    }
                    updateSettings({[key]: checked});
                    if (key === 'soundEnabled' && checked) playUiChime();
                  }}
                />
              </label>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-semibold">Home Screen Section Customizer</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {([
                ['showQuickAccess', 'Quick Access'],
                ['showFavorites', 'Favorites'],
                ['showRecent', 'Recently Used'],
                ['showPopular', 'Popular Tools'],
                ['showCategories', `All ${SUITES.length} Suites`],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex items-center justify-between p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={settings.homeSections[key]}
                    onChange={(e) => updateSettings({homeSections: {...settings.homeSections, [key]: e.target.checked}})}
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap gap-2 justify-between items-center">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => { setTourStep(0); setShowTour(true); }} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-medium">Open Feature Tour &amp; Guide</button>
              <button type="button" onClick={() => { updateSettings({onboardingCompleted: false}); showToast('Home welcome card re-enabled', 'info'); }} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Re-show Onboarding Notice</button>
            </div>
            <button type="button" onClick={() => { resetPreferences(); showToast('Preferences reset to defaults', 'info'); }} className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Reset Preferences</button>
          </div>
        </div>
      )}

      {section === 'backup' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-bold">Full Local Backup, Encrypted Vault Export &amp; Restore</h3>
          <input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder="Passphrase (for AES-256-GCM encrypted backup/restore)" className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => handleExportJson(false)} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium">Export JSON Backup</button>
            <button type="button" onClick={() => handleExportJson(true)} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-medium">Export Encrypted (.evbackup)</button>
            <label className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer font-medium">
              Restore From File
              <input type="file" accept=".json,.evbackup" onChange={handleRestoreFile} className="hidden" />
            </label>
            <button type="button" onClick={() => setConfirmWipe(true)} className="px-4 py-2 rounded-lg border border-rose-300 text-rose-600 font-medium ml-auto">Delete All Local Data</button>
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold">Backup Reminder Cadence:</span>
              <select value={reminderMeta.interval} onChange={(e) => saveReminder({interval: e.target.value})} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="never">Off</option>
              </select>
            </div>
            <span className="font-mono text-slate-500">Last Backup Exported: <strong>{reminderMeta.lastBackup}</strong></span>
          </div>
          <ConfirmDialog
            open={Boolean(stagedBackup)}
            danger
            title="Overwrite local data with backup file?"
            description={stagedBackup ? `Restoring "${stagedBackup.filename}" will overwrite existing records across all 14 IndexedDB stores and replace your current preferences, favorites, and recent tools.` : ''}
            confirmLabel="Overwrite & Restore"
            onCancel={() => setStagedBackup(null)}
            onConfirm={confirmRestoreStaged}
          />
          <ConfirmDialog
            open={confirmWipe}
            danger
            title="Delete all local IndexedDB stores?"
            description="This clears all notes, tasks, finance trackers, health logs, encrypted vault entries, and history stored on this device. Preferences will remain intact."
            confirmLabel="Delete All Data"
            onCancel={() => setConfirmWipe(false)}
            onConfirm={async () => {
              await deleteAllDatabaseData();
              setConfirmWipe(false);
              showToast('All local database stores cleared', 'info');
            }}
          />
        </div>
      )}

      {section === 'diagnostics' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold">IndexedDB Integrity &amp; Storage Quota</h3>
              <button type="button" onClick={loadDiagnostics} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Re-check</button>
            </div>
            {quota && <div className="font-mono">Storage Usage: <strong>{formatBytes(quota.usage || 0)}</strong> / {formatBytes(quota.quota || 0)}</div>}
            {integrity && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono">
                {Object.entries(integrity.storeCounts).map(([name, cnt]) => (
                  <div key={name} className="p-2 rounded bg-slate-50 dark:bg-slate-950">{name}: <strong>{cnt}</strong></div>
                ))}
              </div>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-bold">Crash Recovery, Safe-Mode &amp; Storage Check</h3>
            <p className="text-slate-600 dark:text-slate-300">
              Non-destructive recovery actions if a module fails to render or local caches go stale. Your encrypted vault, notes, finance, and health records remain untouched.
            </p>
            {integrity && (
              <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">
                Database Health: <strong>{integrity.ok ? 'Healthy (All 14 IndexedDB Stores Accessible)' : 'Attention Needed'}</strong>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  await dbClearStore('history');
                  await loadDiagnostics();
                  showToast('Calculation history cleared (vault & notes preserved)', 'info');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
              >
                Clear History Only
              </button>
              <button
                type="button"
                onClick={() => {
                  resetPreferences();
                  showToast('UI preferences reset to safe defaults', 'info');
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
              >
                Reset UI Safe-Mode
              </button>
              <button
                type="button"
                onClick={async () => {
                  if ('caches' in window) {
                    const keys = await caches.keys();
                    for (const k of keys) await caches.delete(k);
                    setSwCaches([]);
                  }
                  await loadDiagnostics();
                  showToast('Static caches cleared and storage re-verified', 'success');
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium"
              >
                Purge Stale Caches &amp; Re-verify
              </button>
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold">Service Worker Caches ({swCaches.length})</h3>
              <button type="button" onClick={async () => { for (const k of swCaches) await caches.delete(k); setSwCaches([]); showToast('Caches cleared', 'info'); }} className="px-3 py-1 rounded border border-rose-300 text-rose-600">Clear Caches</button>
            </div>
            <div className="font-mono text-slate-500">{swCaches.length ? swCaches.join(', ') : 'No CacheStorage entries active'}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 font-mono space-y-1.5">
            <h3 className="text-sm font-bold font-sans">Privacy Center, Dataset Versions &amp; Capability Audit</h3>
            <div>Privacy Guarantee: Zero background telemetry or analytics. All offline tools run exclusively in your browser.</div>
            <div>Zero-API-Key Rule: No user-provided API keys, paid API subscriptions, or mandatory cloud accounts are required across any of the {SUITES.length} suites. Optional online lookups use keyless public APIs only when connected.</div>
            <div>Offline Datasets: <strong>CODATA 2022</strong> · <strong>IUPAC 118 Elements</strong> · <strong>ISO 3166/4217</strong> · <strong>NIST Conversion Factors</strong> · <strong>Curated World Atlas &amp; LEGENDS Catalog (v1.0.0)</strong></div>
            <div>Web Crypto AES-GCM: <strong>{String(Boolean(window.crypto?.subtle))}</strong> · IndexedDB: <strong>{String('indexedDB' in window)}</strong> · Camera: <strong>{String(Boolean(navigator.mediaDevices?.getUserMedia))}</strong> · Speech: <strong>{String('speechSynthesis' in window)}</strong></div>
            <div>Registered Suites: <strong>{SUITES.length}</strong> · Registered Modules: <strong>{ALL_TOOLS.length}</strong> · App Version: <strong>v1.0.0</strong></div>
          </div>
        </div>
      )}

      {showTour && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
            {(() => {
              const steps = [
                {
                  title: `1. Offline-First ${SUITES.length}-Suite Workbench`,
                  body: `Browse ${ALL_TOOLS.length} utility modules across Calculators, PDFs, Media, Security Vault, Finance, Engineering, Geography, Colour Science, LEGENDS, and Reference datasets—running locally with zero user API keys required.`,
                },
                {
                  title: '2. Quick Search & Tool Reset',
                  body: 'Jump to any tool via Search or Favorites. Every tool includes a top-bar Reset control to restore clean inputs without deleting your saved IndexedDB records.',
                },
                {
                  title: '3. AES-256-GCM Encrypted Backups & Privacy',
                  body: 'Export plain JSON or passphrase-encrypted (.evbackup) archives across all 14 IndexedDB stores. Zero telemetry or hidden uploads.',
                },
                {
                  title: '4. Accessibility & Safe Recovery',
                  body: 'Customize theme, text scale, dyslexia spacing, high contrast, and home sections under Preferences, or use Diagnostics for storage health checks.',
                },
              ];
              const cur = steps[tourStep] || steps[0];
              return (
                <>
                  <div className="flex justify-between items-center">
                    <span className="font-mono text-[11px] text-blue-600 font-bold">STEP {tourStep + 1} / {steps.length}</span>
                    <button type="button" onClick={() => setShowTour(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-bold">Close ✕</button>
                  </div>
                  <h3 className="text-base font-bold">{cur.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{cur.body}</p>
                  <div className="flex justify-between items-center pt-2">
                    <button type="button" disabled={tourStep === 0} onClick={() => setTourStep((s) => Math.max(0, s - 1))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40">Previous</button>
                    {tourStep < steps.length - 1 ? (
                      <button type="button" onClick={() => setTourStep((s) => s + 1)} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-medium">Next</button>
                    ) : (
                      <button type="button" onClick={() => { updateSettings({onboardingCompleted: true}); setShowTour(false); showToast('Onboarding tour completed', 'success'); }} className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-medium">Finish Tour</button>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {section === 'tracker' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-sm">What&apos;s New &amp; Quick Diagnostics</h3>
                <button type="button" onClick={exportBugReport} className="px-3 py-1.5 rounded bg-blue-600 text-white font-medium">Export Bug Report (.md)</button>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-300">
                <li><strong>v1.0.0:</strong> Full {SUITES.length}-suite ({ALL_TOOLS.length}-tool) offline-first utility workbench with 14 IndexedDB stores, AES-256-GCM backup encryption, and zero required API keys.</li>
                <li><strong>Capabilities:</strong> Client-side PDF editing, Canvas image/video studio, Web Audio studio, Web Crypto vault &amp; TOTP, CAD/engineering suites, interactive geography, colour science, and the LEGENDS encyclopedia.</li>
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <h3 className="font-bold text-sm">Open-Source Library Credits</h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 font-mono text-[11px]">
                {LICENSES.map(([pkg, lic, role]) => (
                  <div key={pkg} className="py-1 flex justify-between gap-2"><span><strong>{pkg}</strong> ({lic})</span><span className="text-slate-500">{role}</span></div>
                ))}
              </div>
            </div>
          </div>
          <TrackerView onOpenTool={onOpenTool} />
        </div>
      )}
    </div>
  );
};

export default function Suite30Settings(props: ToolComponentProps) {
  let section: 'appearance' | 'backup' | 'diagnostics' | 'tracker' = 'appearance';
  switch (props.tool.componentKey) {
    case 's30-backup':
      section = 'backup';
      break;
    case 's30-diagnostics':
      section = 'diagnostics';
      break;
    case 's30-tracker':
      section = 'tracker';
      break;
    case 's30-settings':
    default:
      section = 'appearance';
      break;
  }

  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      <SettingsWorkspace initialSection={section} onOpenTool={props.onOpenTool || (() => {})} />
    </ToolShell>
  );
}
