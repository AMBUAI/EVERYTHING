import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut, type StoreName} from '../../storage/db';
import {downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  clearAppObjectStore,
  deleteOriginCache,
  inspectCacheStorage,
  inspectIndexedDbOrigin,
  inspectPwaReadiness,
  inspectServiceWorkerStatus,
  inspectStorageSnapshot,
  makeDeviceId,
  measureOriginLocalStorage,
  queryBrowserPermissions,
  runOfflineReadinessChecks,
  triggerServiceWorkerUpdateCheck,
  type CacheBucketDetail,
  type IndexedDbOriginInspection,
  type LocalStorageEntryInfo,
  type OfflineReadinessReport,
  type PermissionStateItem,
  type PwaReadinessReport,
  type ServiceWorkerStatusReport,
  type StorageSnapshot,
} from './batch10DeviceEngines';

export const BrowserBoundaryBanner: React.FC<{extra?: string}> = ({extra}) => (
  <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs leading-relaxed">
    <strong>Browser &amp; PWA Security Boundary:</strong> Reports only information genuinely exposed to this application origin by standard Web APIs. Browsers intentionally cap, pad, or withhold hardware serials, exact RAM, background OS telemetry, and cross-origin data for privacy.{extra ? ` ${extra}` : ''}
  </div>
);

const DASHBOARD_ID = 'b10-1000-everything-system-health-dashboard';

// #976 Browser Storage Usage Inspector
const BrowserStorageUsageTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [snap, setSnap] = useState<StorageSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    setLoading(true);
    const res = await inspectStorageSnapshot();
    setSnap(res);
    setLoading(false);
  };

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="StorageManager quota and usage numbers are browser-reported estimates, not raw disk capacity." />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void refresh()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Inspecting…' : 'Refresh Storage Snapshot'}
          </button>
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool(DASHBOARD_ID)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
              Open System Health Dashboard (#1000)
            </button>
          )}
        </div>
        {snap && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="px-4 py-3 flex justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-400">IndexedDB Availability</span>
              <span className={`font-mono font-semibold ${snap.indexedDbAvailable ? 'text-emerald-600' : 'text-rose-600'}`}>
                {snap.indexedDbAvailable ? 'Available' : 'Unavailable'}
              </span>
            </div>
            <div className="px-4 py-3 flex justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-400">localStorage Availability</span>
              <span className={`font-mono font-semibold ${snap.localStorageAvailable ? 'text-emerald-600' : 'text-rose-600'}`}>
                {snap.localStorageAvailable ? 'Available' : 'Unavailable / Blocked'}
              </span>
            </div>
            <div className="px-4 py-3 flex justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Estimated Origin Usage</span>
              <span className="font-mono">{snap.usageBytes !== null ? `${formatBytes(snap.usageBytes)} (browser estimate)` : 'Unavailable'}</span>
            </div>
            <div className="px-4 py-3 flex justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Estimated Origin Quota</span>
              <span className="font-mono">{snap.quotaBytes !== null ? `${formatBytes(snap.quotaBytes)} (browser estimate)` : 'Unavailable'}</span>
            </div>
            <div className="px-4 py-3 flex justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Estimated Share Used</span>
              <span className="font-mono">{snap.percentUsed !== null ? `${snap.percentUsed.toFixed(3)}%` : 'Unavailable'}</span>
            </div>
            <div className="px-4 py-3 flex justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Persistent Storage Flag</span>
              <span className="font-mono">{snap.persistedGranted === null ? 'Unavailable' : snap.persistedGranted ? 'Persisted (granted)' : 'Best-effort'}</span>
            </div>
            {snap.usageDetails && (
              <div className="px-4 py-3 space-y-1">
                <div className="font-semibold text-slate-600 dark:text-slate-400">Usage Breakdown (Browser-Exposed)</div>
                <div className="font-mono text-[11px] flex flex-wrap gap-3">
                  {Object.entries(snap.usageDetails).map(([k, v]) => (
                    <span key={k} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{k}: {formatBytes(v)}</span>
                  ))}
                </div>
              </div>
            )}
            <div className="px-4 py-2.5 text-slate-500">{snap.note}</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #977 Local Storage Key Inspector
const LocalStorageKeyInspectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [entries, setEntries] = useState<LocalStorageEntryInfo[]>([]);
  const [available, setAvailable] = useState(true);
  const [totalBytes, setTotalBytes] = useState(0);
  const [query, setQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [revealSensitive, setRevealSensitive] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const reload = () => {
    const res = measureOriginLocalStorage();
    setAvailable(res.available);
    setEntries(res.entries);
    setTotalBytes(res.totalApproxBytes);
  };

  useEffect(() => {
    reload();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => e.key.toLowerCase().includes(q) || e.value.toLowerCase().includes(q));
  }, [entries, query]);

  const saveEdit = () => {
    if (!selectedKey) return;
    try {
      window.localStorage.setItem(selectedKey, editValue);
      setStatusMsg(`Updated key "${selectedKey}".`);
      setSelectedKey(null);
      reload();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to write localStorage key.');
    }
  };

  const addEntry = () => {
    const k = newKey.trim();
    if (!k) { setStatusMsg('Enter a key name before saving.'); return; }
    try {
      window.localStorage.setItem(k, newValue);
      setNewKey('');
      setNewValue('');
      setStatusMsg(`Saved key "${k}".`);
      reload();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to create localStorage key.');
    }
  };

  const deleteEntry = (key: string) => {
    try {
      window.localStorage.removeItem(key);
      setConfirmDeleteKey(null);
      if (selectedKey === key) setSelectedKey(null);
      setStatusMsg(`Deleted key "${key}".`);
      reload();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Inspects only this origin's localStorage keys (UTF-16 approximate size). Cannot inspect other websites or bypass browser origin isolation." />
        {!available ? (
          <div className="p-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200">
            window.localStorage is unavailable or blocked in this browsing context.
          </div>
        ) : (
          <>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center justify-between">
              <div className="font-mono">
                Origin keys: <strong>{entries.length}</strong> · Approx UTF-16 size: <strong>{formatBytes(totalBytes)}</strong>
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter keys or values..."
                  className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                  <input type="checkbox" checked={revealSensitive} onChange={(e) => setRevealSensitive(e.target.checked)} />
                  Reveal sensitive-named keys
                </label>
                <button type="button" onClick={reload} className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Refresh</button>
              </div>
            </div>

            {statusMsg && <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono">{statusMsg}</div>}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="font-bold">Add / Set Origin Key</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input value={newKey} onChange={(e) => setNewKey(e.target.value)} placeholder="Key name" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input value={newValue} onChange={(e) => setNewValue(e.target.value)} placeholder="Value string" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <button type="button" onClick={addEntry} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">Set Key</button>
              </div>
            </div>

            {selectedKey !== null && (
              <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="font-bold font-mono">Editing: {selectedKey}</div>
                <textarea value={editValue} onChange={(e) => setEditValue(e.target.value)} rows={4} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <div className="flex gap-2">
                  <button type="button" onClick={saveEdit} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">Save Changes</button>
                  <button type="button" onClick={() => setSelectedKey(null)} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {filtered.length === 0 ? (
                <div className="p-4 text-slate-500">No matching localStorage keys found for this origin.</div>
              ) : (
                filtered.map((item) => {
                  const masked = item.sensitiveHint && !revealSensitive;
                  const preview = masked ? '•••••••• (masked — toggle reveal to inspect)' : item.value.slice(0, 180) + (item.value.length > 180 ? '…' : '');
                  return (
                    <div key={item.key} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-mono font-bold break-all">
                          {item.key} <span className="font-normal text-slate-500">({formatBytes(item.approxBytes)} est.)</span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all">{preview}</div>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => { setSelectedKey(item.key); setEditValue(item.value); }}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-medium"
                        >
                          Edit
                        </button>
                        {confirmDeleteKey === item.key ? (
                          <>
                            <button type="button" onClick={() => deleteEntry(item.key)} className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold">Confirm Delete</button>
                            <button type="button" onClick={() => setConfirmDeleteKey(null)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
                          </>
                        ) : (
                          <button type="button" onClick={() => setConfirmDeleteKey(item.key)} className="px-2.5 py-1 rounded text-rose-600 border border-rose-200 dark:border-rose-900">
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #978 IndexedDB Database Inspector
const IndexedDbInspectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [info, setInfo] = useState<IndexedDbOriginInspection | null>(null);
  const [confirmStore, setConfirmStore] = useState<StoreName | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const load = async () => {
    const res = await inspectIndexedDbOrigin();
    setInfo(res);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleClearStore = async (name: StoreName) => {
    await clearAppObjectStore(name);
    setConfirmStore(null);
    setStatusMsg(`Cleared object store "${name}" in ${info?.appDbName}.`);
    await load();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Read-only inspection by default for this origin's IndexedDB databases and object stores. Clearing a store requires explicit confirmation." />
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Refresh IndexedDB Scan</button>
        </div>
        {statusMsg && <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono">{statusMsg}</div>}
        {info && (
          <>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="font-bold text-sm">Same-Origin Databases ({info.databasesSupported ? info.databases.length : 'indexedDB.databases() unsupported'})</div>
              {info.databasesSupported ? (
                <div className="flex flex-wrap gap-2 font-mono">
                  {info.databases.map((d) => (
                    <span key={d.name} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800">{d.name} (v{d.version})</span>
                  ))}
                  {info.databases.length === 0 && <span className="text-slate-500">No databases reported yet.</span>}
                </div>
              ) : (
                <div className="text-slate-500">This browser does not expose indexedDB.databases(); inspecting EVERYTHING app database "{info.appDbName}" directly.</div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="p-3">Object Store</th>
                    <th className="p-3">KeyPath</th>
                    <th className="p-3">Indexes</th>
                    <th className="p-3 text-right">Records</th>
                    <th className="p-3 text-right">Guarded Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                  {info.stores.map((s) => (
                    <tr key={s.name}>
                      <td className="p-3 font-bold">{s.name}</td>
                      <td className="p-3">{s.keyPath}</td>
                      <td className="p-3">{s.indexes.length ? s.indexes.join(', ') : 'None'}</td>
                      <td className="p-3 text-right">{s.recordCount}</td>
                      <td className="p-3 text-right">
                        {confirmStore === s.name ? (
                          <span className="inline-flex gap-1.5">
                            <button type="button" onClick={() => void handleClearStore(s.name as StoreName)} className="px-2 py-1 rounded bg-rose-600 text-white font-semibold">Confirm Clear</button>
                            <button type="button" onClick={() => setConfirmStore(null)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
                          </span>
                        ) : (
                          <button type="button" onClick={() => setConfirmStore(s.name as StoreName)} className="px-2 py-1 rounded border border-rose-200 dark:border-rose-900 text-rose-600">
                            Clear Store…
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {info.errors.length > 0 && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-mono">
                {info.errors.join(' · ')}
              </div>
            )}
          </>
        )}
      </div>
    </ToolShell>
  );
};

// #979 PWA Installation Readiness Checker
const PwaReadinessCheckerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [report, setReport] = useState<PwaReadinessReport | null>(null);
  const [loading, setLoading] = useState(true);

  const runCheck = async () => {
    setLoading(true);
    setReport(await inspectPwaReadiness());
    setLoading(false);
  };

  useEffect(() => {
    void runCheck();
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Browser installability rules vary across Chrome, Edge, Safari, and Firefox; passing technical checks does not guarantee every browser will show an automatic install banner." />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void runCheck()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">
            {loading ? 'Checking…' : 'Re-run PWA Audit'}
          </button>
          {onOpenTool && (
            <>
              <button type="button" onClick={() => onOpenTool('b10-980-service-worker-status-viewer')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
                Service Worker Viewer (#980)
              </button>
              <button type="button" onClick={() => onOpenTool(DASHBOARD_ID)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
                Health Dashboard (#1000)
              </button>
            </>
          )}
        </div>
        {report && (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {report.checks.map((c) => (
                <div key={c.label} className="p-3.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-bold">{c.label}</div>
                    <div className="text-slate-600 dark:text-slate-400 mt-0.5">{c.detail}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded font-mono font-semibold shrink-0 ${c.passed ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'}`}>
                    {c.passed ? 'PASS' : 'UNMET'}
                  </span>
                </div>
              ))}
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono">
              Current Display Mode: <strong>{report.standaloneActive ? 'standalone (installed PWA)' : 'browser tab'}</strong> · Manifest URL: <strong>{report.manifestHref || 'none active'}</strong>
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #980 Service Worker Status Viewer
const ServiceWorkerStatusTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [sw, setSw] = useState<ServiceWorkerStatusReport | null>(null);
  const [updateMsg, setUpdateMsg] = useState('');

  const refresh = async () => {
    setSw(await inspectServiceWorkerStatus());
  };

  useEffect(() => {
    void refresh();
  }, []);

  const checkUpdate = async () => {
    const res = await triggerServiceWorkerUpdateCheck();
    setUpdateMsg(res.message);
    await refresh();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Inspects only this application origin's Service Worker registration; never reads or alters unrelated origins." />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void refresh()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Refresh SW Status</button>
          <button type="button" onClick={() => void checkUpdate()} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Check for SW Update</button>
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b10-998-pwa-update-status-manager')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
              Open PWA Update Manager (#998)
            </button>
          )}
        </div>
        {updateMsg && <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono">{updateMsg}</div>}
        {sw && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {[
              ['Service Worker API Supported', sw.supported ? 'Yes' : 'No'],
              ['Registration Found', sw.registered ? 'Registered' : 'None active'],
              ['Scope', sw.scope || 'Unavailable'],
              ['Page Controlled Now', sw.controllerPresent ? 'Yes' : 'No'],
              ['Active Worker State', sw.activeState ? `${sw.activeState} (${sw.activeScriptUrl || ''})` : 'None'],
              ['Waiting Worker State', sw.waitingState ? `${sw.waitingState} (${sw.waitingScriptUrl || ''})` : 'None'],
              ['Installing Worker State', sw.installingState ? `${sw.installingState} (${sw.installingScriptUrl || ''})` : 'None'],
              ['updateViaCache Mode', sw.updateViaCache || 'Unavailable'],
            ].map(([k, v]) => (
              <div key={k} className="px-4 py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                <span className="font-semibold text-slate-600 dark:text-slate-400">{k}</span>
                <span className="font-mono break-all sm:text-right">{v}</span>
              </div>
            ))}
            {sw.error && <div className="px-4 py-3 text-rose-600 font-mono">{sw.error}</div>}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #981 Offline Readiness Tester
const OfflineReadinessTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [report, setReport] = useState<OfflineReadinessReport | null>(null);
  const [lastSavedTest, setLastSavedTest] = useState<string | null>(null);
  const [onlineState, setOnlineState] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const onChange = () => setOnlineState(navigator.onLine);
    window.addEventListener('online', onChange);
    window.addEventListener('offline', onChange);
    dbGetAll<{id: string; kind?: string; testedAt?: string}>('toolState').then((all) => {
      const rec = all.find((x) => x.kind === 'b10_offline_test');
      if (rec?.testedAt) setLastSavedTest(rec.testedAt);
    });
    return () => {
      window.removeEventListener('online', onChange);
      window.removeEventListener('offline', onChange);
    };
  }, []);

  const runTests = async () => {
    const res = await runOfflineReadinessChecks();
    setReport(res);
    setLastSavedTest(res.checkedAt);
    await dbPut('toolState', {id: 'b10_offline_readiness_latest', kind: 'b10_offline_test', testedAt: res.checkedAt, summary: res.summary});
  };

  useEffect(() => {
    void runTests();
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="navigator.onLine only indicates network interface attachment, NOT genuine internet connectivity. Cached pages require a built PWA Service Worker + Cache Storage." />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void runTests()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Run Offline Readiness Checks</button>
          {onOpenTool && (
            <button type="button" onClick={() => onOpenTool('b10-982-cache-storage-inspector')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
              Inspect Cache Storage (#982)
            </button>
          )}
        </div>
        {report && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="px-4 py-3 flex justify-between">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Browser Interface State (navigator.onLine)</span>
              <span className="font-mono font-bold">{onlineState ? 'Online interface attached' : 'Offline mode reported'}</span>
            </div>
            <div className="px-4 py-3 flex justify-between">
              <span className="font-semibold text-slate-600 dark:text-slate-400">IndexedDB Persistence Check</span>
              <span className={`font-mono font-bold ${report.indexedDbOk ? 'text-emerald-600' : 'text-rose-600'}`}>{report.indexedDbOk ? 'Passed' : 'Failed'}</span>
            </div>
            <div className="px-4 py-3 flex justify-between">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Cached Shell (/ or /index.html)</span>
              <span className="font-mono">{report.rootShellCached ? 'Cached in Cache Storage' : 'Not cached yet'}</span>
            </div>
            <div className="px-4 py-3 flex justify-between">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Cached Asset Entries</span>
              <span className="font-mono">{report.cachedEntryCount} entries across {report.cacheCount} caches</span>
            </div>
            <div className="px-4 py-3 flex justify-between">
              <span className="font-semibold text-slate-600 dark:text-slate-400">Last Successful Test</span>
              <span className="font-mono">{lastSavedTest ? new Date(lastSavedTest).toLocaleString() : 'None recorded'}</span>
            </div>
            <div className="px-4 py-3 text-slate-600 dark:text-slate-300">{report.summary}</div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #982 Cache Storage Inspector
const CacheStorageInspectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [supported, setSupported] = useState(true);
  const [buckets, setBuckets] = useState<CacheBucketDetail[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmCache, setConfirmCache] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const refresh = async () => {
    const res = await inspectCacheStorage();
    setSupported(res.supported);
    setBuckets(res.caches);
    setError(res.error);
  };

  useEffect(() => {
    void refresh();
  }, []);

  const clearBucket = async (name: string) => {
    const ok = await deleteOriginCache(name);
    setConfirmCache(null);
    setStatusMsg(ok ? `Cleared cache "${name}" for this origin.` : `Cache "${name}" could not be deleted.`);
    await refresh();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Inspects only Cache Storage belonging to this origin. Clearing a cache only removes this app's cache bucket—never the entire Android device or browser cache." />
        <button type="button" onClick={() => void refresh()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Refresh Cache Storage</button>
        {statusMsg && <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono">{statusMsg}</div>}
        {error && <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-mono">{error}</div>}
        {supported && buckets.length === 0 && !error && (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500">
            No Cache Storage buckets currently exist for this origin (normal in uncached dev sessions).
          </div>
        )}
        <div className="space-y-3">
          {buckets.map((b) => (
            <div key={b.name} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-mono font-bold">
                  {b.name} · {b.entryCount} entries · Known size: {formatBytes(b.knownBytes)}
                </div>
                {confirmCache === b.name ? (
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => void clearBucket(b.name)} className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold">Confirm Clear Cache</button>
                    <button type="button" onClick={() => setConfirmCache(null)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Cancel</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmCache(b.name)} className="px-2.5 py-1 rounded border border-rose-200 dark:border-rose-900 text-rose-600">Clear This Cache…</button>
                )}
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
                {b.entries.map((e) => (
                  <div key={e.url} className="py-1 flex justify-between gap-2">
                    <span className="truncate">{e.url}</span>
                    <span className="shrink-0 text-slate-500">
                      {e.opaque ? 'opaque (size unavailable)' : e.approxBytes !== null ? formatBytes(e.approxBytes) : 'size unavailable'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #983 Browser Permission Status Viewer
const PermissionStatusViewerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<PermissionStateItem[]>([]);
  const [apiAvailable, setApiAvailable] = useState(true);

  const load = async () => {
    const res = await queryBrowserPermissions();
    setApiAvailable(res.apiAvailable);
    setItems(res.items);
  };

  useEffect(() => {
    void load();
  }, []);

  const badge = (state: PermissionStateItem['state']) => {
    if (state === 'granted') return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
    if (state === 'denied') return 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
    if (state === 'prompt') return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
    return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Read-only Permissions API query. Never triggers silent permission prompts or modifies OS/browser permissions." />
        <button type="button" onClick={() => void load()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Re-query Permission States</button>
        {!apiAvailable && <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">Permissions API is unsupported in this browser.</div>}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((it) => (
            <div key={it.name} className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-bold">{it.label} <span className="font-mono font-normal text-slate-500">({it.name})</span></div>
                <div className="text-slate-500 mt-0.5">{it.note}</div>
              </div>
              <span className={`px-2.5 py-0.5 rounded font-mono font-semibold uppercase ${badge(it.state)}`}>{it.state}</span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #984 Device Display Information Viewer
const DeviceDisplayInfoTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const read = () => ({
    screenW: window.screen.width,
    screenH: window.screen.height,
    availW: window.screen.availWidth,
    availH: window.screen.availHeight,
    vpW: window.innerWidth,
    vpH: window.innerHeight,
    dpr: window.devicePixelRatio,
    orient: window.screen.orientation?.type || (window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait'),
    colorDepth: window.screen.colorDepth,
    pixelDepth: window.screen.pixelDepth,
    gamut: window.matchMedia('(color-gamut: p3)').matches ? 'Display-P3' : window.matchMedia('(color-gamut: srgb)').matches ? 'sRGB' : 'Unavailable',
    hdr: window.matchMedia('(dynamic-range: high)').matches ? 'HDR supported' : 'SDR',
  });
  const [d, setD] = useState(read);

  useEffect(() => {
    const onResize = () => setD(read());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Displays CSS screen/viewport metrics and colour depth exposed by window.screen; cannot identify physical monitor/panel model names or serial numbers." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {[
            ['Screen Dimensions (CSS px)', `${d.screenW} × ${d.screenH}`],
            ['Available Screen Area (CSS px)', `${d.availW} × ${d.availH}`],
            ['Current Browser Viewport', `${d.vpW} × ${d.vpH}`],
            ['Device Pixel Ratio (DPR)', `${d.dpr}× (scaled physical est. ${Math.round(d.screenW * d.dpr)} × ${Math.round(d.screenH * d.dpr)} px)`],
            ['Orientation Type', d.orient],
            ['Colour / Pixel Depth', `${d.colorDepth}-bit colour · ${d.pixelDepth}-bit pixel`],
            ['Colour Gamut & Dynamic Range', `${d.gamut} · ${d.hdr}`],
          ].map(([k, v]) => (
            <div key={k} className="px-4 py-3 flex justify-between gap-2">
              <span className="font-semibold text-slate-600 dark:text-slate-400">{k}</span>
              <span className="font-mono text-right">{v}</span>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #985 Device Orientation Tester
const DeviceOrientationTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const readOrient = () => ({
    vw: window.innerWidth,
    vh: window.innerHeight,
    mode: window.innerWidth >= window.innerHeight ? 'Landscape' : 'Portrait',
    type: window.screen.orientation?.type || 'Unavailable',
    angle: typeof window.screen.orientation?.angle === 'number' ? window.screen.orientation.angle : null,
  });
  const [st, setSt] = useState(readOrient);

  useEffect(() => {
    const update = () => setSt(readOrient());
    window.addEventListener('resize', update);
    window.screen.orientation?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.screen.orientation?.removeEventListener?.('change', update);
    };
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Tracks viewport & Screen Orientation API changes passively without requesting motion/gyroscope permissions." />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Viewport Orientation</div>
            <div className="text-xl font-bold mt-1">{st.mode}</div>
            <div className="font-mono text-slate-500 mt-1">{st.vw} × {st.vh} CSS px</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">ScreenOrientation.type</div>
            <div className="text-base font-bold font-mono mt-1">{st.type}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-slate-500">Orientation Angle</div>
            <div className="text-xl font-bold font-mono mt-1">{st.angle !== null ? `${st.angle}°` : 'Unavailable'}</div>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Visual Framing &amp; Alignment Guide</div>
          <div className="mx-auto border-2 border-dashed border-blue-500 rounded-lg relative flex items-center justify-center bg-slate-50 dark:bg-slate-950" style={{width: st.mode === 'Landscape' ? 240 : 140, height: st.mode === 'Landscape' ? 140 : 220}}>
            <div className="w-full h-px bg-blue-300 dark:bg-blue-800 absolute" />
            <div className="h-full w-px bg-blue-300 dark:bg-blue-800 absolute" />
            <span className="px-2 py-1 rounded bg-white dark:bg-slate-900 font-mono text-[11px] z-10 border border-slate-200 dark:border-slate-800">
              {st.mode} {st.angle !== null ? `(${st.angle}°)` : ''}
            </span>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #986 Device Motion Tester
const DeviceMotionTesterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [active, setActive] = useState(false);
  const [permState, setPermState] = useState<'idle' | 'granted' | 'denied' | 'unsupported'>('idle');
  const [acc, setAcc] = useState<{x: number | null; y: number | null; z: number | null} | null>(null);
  const [rot, setRot] = useState<{alpha: number | null; beta: number | null; gamma: number | null} | null>(null);
  const [intervalMs, setIntervalMs] = useState<number | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!active) return;
    const onMotion = (ev: DeviceMotionEvent) => {
      const a = ev.accelerationIncludingGravity;
      if (a) setAcc({x: a.x, y: a.y, z: a.z});
      const r = ev.rotationRate;
      if (r) setRot({alpha: r.alpha, beta: r.beta, gamma: r.gamma});
      if (typeof ev.interval === 'number') setIntervalMs(ev.interval);
    };
    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [active]);

  const start = async () => {
    setMsg('');
    if (typeof DeviceMotionEvent === 'undefined') {
      setPermState('unsupported');
      setMsg('DeviceMotionEvent is unavailable in this browser.');
      return;
    }
    const dm = DeviceMotionEvent as unknown as {requestPermission?: () => Promise<string>};
    if (typeof dm.requestPermission === 'function') {
      try {
        const res = await dm.requestPermission();
        if (res !== 'granted') {
          setPermState('denied');
          setMsg('Motion sensor permission was denied by user/browser.');
          return;
        }
      } catch {
        setPermState('denied');
        setMsg('Motion sensor permission prompt failed.');
        return;
      }
    }
    setPermState('granted');
    setActive(true);
    setMsg('Listening for devicemotion events. Desktop browsers without accelerometers will emit null or no events.');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Motion events require explicit button activation. Many desktop devices lack physical accelerometers and return null values." />
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={() => void start()} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">
            {active ? 'Motion Listener Active' : 'Activate Motion Sensor Listener'}
          </button>
          {active && (
            <button type="button" onClick={() => setActive(false)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">Stop</button>
          )}
          <span className="font-mono text-slate-500">Permission state: <strong>{permState}</strong></span>
        </div>
        {msg && <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800">{msg}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="font-sans font-bold text-slate-600 dark:text-slate-400">Acceleration (with gravity, m/s²)</div>
            {acc ? (
              <div>X: {acc.x?.toFixed(3) ?? 'null'} · Y: {acc.y?.toFixed(3) ?? 'null'} · Z: {acc.z?.toFixed(3) ?? 'null'}</div>
            ) : (
              <div className="text-slate-500">No acceleration events received yet.</div>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
            <div className="font-sans font-bold text-slate-600 dark:text-slate-400">Rotation Rate (°/s)</div>
            {rot ? (
              <div>α: {rot.alpha?.toFixed(3) ?? 'null'} · β: {rot.beta?.toFixed(3) ?? 'null'} · γ: {rot.gamma?.toFixed(3) ?? 'null'}</div>
            ) : (
              <div className="text-slate-500">No rotation events received yet.</div>
            )}
            <div className="text-slate-500">Sample interval: {intervalMs !== null ? `${intervalMs} ms` : 'Unavailable'}</div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

interface BatteryLogRec {
  id: string;
  kind: 'b10_battery_log';
  recordedAt: string;
  levelPct: number;
  charging: boolean;
  note: string;
}

// #987 Battery Status Logger
const BatteryStatusLoggerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [live, setLive] = useState<{levelPct: number; charging: boolean; chargingTime: number; dischargingTime: number} | null>(null);
  const [logs, setLogs] = useState<BatteryLogRec[]>([]);
  const [manualPct, setManualPct] = useState('80');
  const [manualCharging, setManualCharging] = useState(false);
  const [manualNote, setManualNote] = useState('');

  useEffect(() => {
    dbGetAll<BatteryLogRec>('toolState').then((all) => setLogs(all.filter((x) => x.kind === 'b10_battery_log')));
    const nav = navigator as unknown as {
      getBattery?: () => Promise<{level: number; charging: boolean; chargingTime: number; dischargingTime: number}>;
    };
    if (typeof nav.getBattery !== 'function') {
      setSupported(false);
      return;
    }
    nav
      .getBattery()
      .then((b) => {
        setSupported(true);
        setLive({
          levelPct: Math.round(b.level * 100),
          charging: b.charging,
          chargingTime: b.chargingTime,
          dischargingTime: b.dischargingTime,
        });
        setManualPct(String(Math.round(b.level * 100)));
        setManualCharging(b.charging);
      })
      .catch(() => setSupported(false));
  }, []);

  const formatSecs = (s: number) => (!Number.isFinite(s) || s <= 0 ? 'Unknown / ∞' : `${Math.round(s / 60)} min (${s}s)`);

  const addLog = async (pct: number, charging: boolean, note: string) => {
    const rec: BatteryLogRec = {
      id: makeDeviceId('bat'),
      kind: 'b10_battery_log',
      recordedAt: new Date().toISOString(),
      levelPct: Math.max(0, Math.min(100, pct)),
      charging,
      note: note.trim(),
    };
    await dbPut('toolState', rec);
    setLogs((p) => [rec, ...p]);
    setManualNote('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="Uses navigator.getBattery() only where supported (Safari and privacy-hardened browsers intentionally omit Battery Status API)." />
        {supported === false ? (
          <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
            Battery Status API (`navigator.getBattery`) is not exposed by this browser. You can still record battery levels manually below.
          </div>
        ) : live ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div><div className="text-slate-500 font-sans">Battery Level</div><div className="text-lg font-bold">{live.levelPct}%</div></div>
            <div><div className="text-slate-500 font-sans">Charging Status</div><div className="text-sm font-bold">{live.charging ? 'Charging' : 'Discharging'}</div></div>
            <div><div className="text-slate-500 font-sans">Charging Time</div><div>{formatSecs(live.chargingTime)}</div></div>
            <div><div className="text-slate-500 font-sans">Discharging Time</div><div>{formatSecs(live.dischargingTime)}</div></div>
          </div>
        ) : null}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold">Record Battery Snapshot to Local History</div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
            <input type="number" min={0} max={100} value={manualPct} onChange={(e) => setManualPct(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" placeholder="%" />
            <label className="inline-flex items-center gap-1.5">
              <input type="checkbox" checked={manualCharging} onChange={(e) => setManualCharging(e.target.checked)} />
              Charging
            </label>
            <input value={manualNote} onChange={(e) => setManualNote(e.target.value)} placeholder="Optional note..." className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => void addLog(Number(manualPct) || 0, manualCharging, manualNote)} className="h-8 px-3 rounded bg-blue-600 text-white font-semibold">
              Log Snapshot
            </button>
          </div>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={() => downloadText(JSON.stringify(logs, null, 2), 'battery-history.json', 'application/json')}
              className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium"
            >
              Export History JSON
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {logs.length === 0 ? (
            <div className="p-4 text-slate-500">No battery readings logged yet.</div>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="p-3 flex justify-between items-center gap-2 font-mono">
                <span>
                  <strong>{l.levelPct}%</strong> ({l.charging ? 'Charging' : 'Discharging'}) · {new Date(l.recordedAt).toLocaleString()} {l.note ? `· ${l.note}` : ''}
                </span>
                <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600 font-sans">Delete</button>
              </div>
            ))
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #988 Device Memory Information Viewer
const DeviceMemoryInfoTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const devMem = (navigator as unknown as {deviceMemory?: number}).deviceMemory;
  const perfMem = (performance as unknown as {memory?: {jsHeapSizeLimit?: number; totalJSHeapSize?: number; usedJSHeapSize?: number}}).memory;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <BrowserBoundaryBanner extra="navigator.deviceMemory returns coarse privacy buckets (typically 0.25 to 8 GiB max), NOT an exact physical RAM inventory." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          <div className="px-4 py-3 flex justify-between gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-400">navigator.deviceMemory (Privacy-Bucketed Estimate)</span>
            <span className="font-mono font-bold">{typeof devMem === 'number' ? `~${devMem} GiB (browser cap/bucket)` : 'Not exposed by this browser'}</span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-400">JS Heap Used (performance.memory)</span>
            <span className="font-mono">{perfMem?.usedJSHeapSize ? formatBytes(perfMem.usedJSHeapSize) : 'Not exposed by this browser'}</span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-400">JS Heap Total Allocated</span>
            <span className="font-mono">{perfMem?.totalJSHeapSize ? formatBytes(perfMem.totalJSHeapSize) : 'Not exposed by this browser'}</span>
          </div>
          <div className="px-4 py-3 flex justify-between gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-400">JS Heap Limit</span>
            <span className="font-mono">{perfMem?.jsHeapSizeLimit ? formatBytes(perfMem.jsHeapSizeLimit) : 'Not exposed by this browser'}</span>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch10DevicePartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b10-976': return <BrowserStorageUsageTool {...props} />;
    case 'b10-977': return <LocalStorageKeyInspectorTool {...props} />;
    case 'b10-978': return <IndexedDbInspectorTool {...props} />;
    case 'b10-979': return <PwaReadinessCheckerTool {...props} />;
    case 'b10-980': return <ServiceWorkerStatusTool {...props} />;
    case 'b10-981': return <OfflineReadinessTesterTool {...props} />;
    case 'b10-982': return <CacheStorageInspectorTool {...props} />;
    case 'b10-983': return <PermissionStatusViewerTool {...props} />;
    case 'b10-984': return <DeviceDisplayInfoTool {...props} />;
    case 'b10-985': return <DeviceOrientationTesterTool {...props} />;
    case 'b10-986': return <DeviceMotionTesterTool {...props} />;
    case 'b10-987': return <BatteryStatusLoggerTool {...props} />;
    case 'b10-988': return <DeviceMemoryInfoTool {...props} />;
    default: return null;
  }
}
