import {SUITES} from '../../registry/suites';
import {ALL_TOOLS} from '../../registry/toolsRegistry';
import {getIntegrityReport, STORE_NAMES, type StoreName, dbClearStore} from '../../storage/db';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';

export const APP_VERSION_LABEL = '1.0.0 (Initial 1,000-Tool Catalogue)';

export function makeDeviceId(prefix: string): string {
  const arr = new Uint32Array(2);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    arr[0] = Date.now() >>> 0;
    arr[1] = (Date.now() * 2654435761) >>> 0;
  }
  return `${prefix}_${Date.now().toString(36)}_${arr[0].toString(36)}${arr[1].toString(36)}`;
}

export function estimateUtf16Bytes(text: string): number {
  return text.length * 2;
}

export interface StorageSnapshot {
  indexedDbAvailable: boolean;
  localStorageAvailable: boolean;
  storageManagerSupported: boolean;
  quotaBytes: number | null;
  usageBytes: number | null;
  percentUsed: number | null;
  usageDetails: Record<string, number> | null;
  persistedGranted: boolean | null;
  note: string;
}

export async function inspectStorageSnapshot(): Promise<StorageSnapshot> {
  const indexedDbAvailable = typeof indexedDB !== 'undefined';
  let localStorageAvailable = false;
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      const probeKey = '__everything_ls_probe__';
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      localStorageAvailable = true;
    }
  } catch {
    localStorageAvailable = false;
  }

  let storageManagerSupported = false;
  let quotaBytes: number | null = null;
  let usageBytes: number | null = null;
  let percentUsed: number | null = null;
  let usageDetails: Record<string, number> | null = null;
  let persistedGranted: boolean | null = null;
  let note = 'StorageManager estimates are browser-reported approximations and may be padded or capped for privacy.';

  if (typeof navigator !== 'undefined' && navigator.storage) {
    storageManagerSupported = true;
    try {
      const est = (await navigator.storage.estimate()) as {
        usage?: number;
        quota?: number;
        usageDetails?: Record<string, number>;
      };
      if (typeof est.quota === 'number') quotaBytes = est.quota;
      if (typeof est.usage === 'number') usageBytes = est.usage;
      if (quotaBytes && quotaBytes > 0 && usageBytes !== null) {
        percentUsed = (usageBytes / quotaBytes) * 100;
      }
      if (est.usageDetails && typeof est.usageDetails === 'object') {
        usageDetails = est.usageDetails;
      }
    } catch {
      note = 'navigator.storage.estimate() threw an error or is restricted in this browsing context.';
    }
    try {
      if (typeof navigator.storage.persisted === 'function') {
        persistedGranted = await navigator.storage.persisted();
      }
    } catch {
      persistedGranted = null;
    }
  } else {
    note = 'StorageManager API (navigator.storage.estimate) is unavailable in this browser/environment.';
  }

  return {
    indexedDbAvailable,
    localStorageAvailable,
    storageManagerSupported,
    quotaBytes,
    usageBytes,
    percentUsed,
    usageDetails,
    persistedGranted,
    note,
  };
}

export interface LocalStorageEntryInfo {
  key: string;
  value: string;
  approxBytes: number;
  sensitiveHint: boolean;
}

export function measureOriginLocalStorage(): {
  available: boolean;
  entries: LocalStorageEntryInfo[];
  totalApproxBytes: number;
} {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return {available: false, entries: [], totalApproxBytes: 0};
    }
    const entries: LocalStorageEntryInfo[] = [];
    let totalApproxBytes = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key === null) continue;
      const value = window.localStorage.getItem(key) ?? '';
      const approxBytes = estimateUtf16Bytes(key) + estimateUtf16Bytes(value);
      const sensitiveHint = /(token|secret|password|passwd|auth|key|credential|session)/i.test(key);
      totalApproxBytes += approxBytes;
      entries.push({key, value, approxBytes, sensitiveHint});
    }
    entries.sort((a, b) => a.key.localeCompare(b.key));
    return {available: true, entries, totalApproxBytes};
  } catch {
    return {available: false, entries: [], totalApproxBytes: 0};
  }
}

export interface IndexedDbStoreInspection {
  name: string;
  keyPath: string;
  indexes: string[];
  recordCount: number;
}

export interface IndexedDbOriginInspection {
  available: boolean;
  databasesSupported: boolean;
  databases: Array<{name: string; version: number}>;
  appDbName: string;
  appDbVersion: number;
  appDbOk: boolean;
  stores: IndexedDbStoreInspection[];
  errors: string[];
}

export async function inspectIndexedDbOrigin(): Promise<IndexedDbOriginInspection> {
  if (typeof indexedDB === 'undefined') {
    return {
      available: false,
      databasesSupported: false,
      databases: [],
      appDbName: 'everything-utility-db',
      appDbVersion: 1,
      appDbOk: false,
      stores: [],
      errors: ['IndexedDB is unavailable in this environment.'],
    };
  }

  let databasesSupported = false;
  let databases: Array<{name: string; version: number}> = [];
  const idbAny = indexedDB as IDBFactory & {
    databases?: () => Promise<Array<{name?: string; version?: number}>>;
  };
  if (typeof idbAny.databases === 'function') {
    databasesSupported = true;
    try {
      const list = await idbAny.databases();
      databases = list.map((d) => ({
        name: d.name || '(unnamed)',
        version: d.version ?? 0,
      }));
    } catch {
      databases = [];
    }
  }

  const integrity = await getIntegrityReport();
  const stores: IndexedDbStoreInspection[] = [];

  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(integrity.dbName, integrity.version);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Could not open app IndexedDB.'));
    });

    for (const storeName of STORE_NAMES) {
      if (db.objectStoreNames.contains(storeName)) {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const keyPath = Array.isArray(store.keyPath)
          ? store.keyPath.join(', ')
          : store.keyPath || '(out-of-line)';
        const indexes = Array.from(store.indexNames || []);
        stores.push({
          name: storeName,
          keyPath,
          indexes,
          recordCount: integrity.storeCounts[storeName] ?? 0,
        });
      }
    }
    db.close();
  } catch (err) {
    integrity.errors.push(err instanceof Error ? err.message : 'Unable to inspect object store metadata.');
  }

  return {
    available: true,
    databasesSupported,
    databases,
    appDbName: integrity.dbName,
    appDbVersion: integrity.version,
    appDbOk: integrity.ok,
    stores,
    errors: integrity.errors,
  };
}

export async function clearAppObjectStore(storeName: StoreName): Promise<void> {
  await dbClearStore(storeName);
}

export interface PwaReadinessReport {
  secureContext: boolean;
  manifestLinkPresent: boolean;
  manifestHref: string | null;
  manifestFetched: boolean;
  manifestName: string | null;
  startUrl: string | null;
  displayMode: string | null;
  has192Icon: boolean;
  has512Icon: boolean;
  serviceWorkerSupported: boolean;
  serviceWorkerRegistered: boolean;
  standaloneActive: boolean;
  checks: Array<{label: string; passed: boolean; detail: string}>;
}

export async function inspectPwaReadiness(): Promise<PwaReadinessReport> {
  const secureContext = typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false;
  const standaloneActive =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)').matches
      : false;

  let manifestHref: string | null = null;
  let manifestLinkPresent = false;
  if (typeof document !== 'undefined') {
    const linkEl = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
    if (linkEl) {
      manifestLinkPresent = true;
      manifestHref = linkEl.getAttribute('href') || '/manifest.webmanifest';
    }
  }

  let manifestFetched = false;
  let manifestName: string | null = null;
  let startUrl: string | null = null;
  let displayMode: string | null = null;
  let has192Icon = false;
  let has512Icon = false;

  const candidateUrls = manifestHref ? [manifestHref] : ['/manifest.webmanifest', '/manifest.json'];
  if (typeof fetch === 'function') {
    for (const url of candidateUrls) {
      try {
        const res = await fetch(url, {cache: 'no-store'});
        if (!res.ok) continue;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('json') && !ct.includes('manifest')) {
          // Verify JSON parse safely before accepting HTML SPA fallback
          const text = await res.text();
          if (!text.trim().startsWith('{')) continue;
          const parsed = JSON.parse(text) as Record<string, unknown>;
          manifestFetched = true;
          manifestHref = manifestHref || url;
          manifestName = typeof parsed.name === 'string' ? parsed.name : null;
          startUrl = typeof parsed.start_url === 'string' ? parsed.start_url : null;
          displayMode = typeof parsed.display === 'string' ? parsed.display : null;
          const icons = Array.isArray(parsed.icons) ? (parsed.icons as Array<{sizes?: string}>) : [];
          has192Icon = icons.some((ic) => String(ic.sizes || '').includes('192x192'));
          has512Icon = icons.some((ic) => String(ic.sizes || '').includes('512x512'));
          break;
        } else {
          const parsed = (await res.json()) as Record<string, unknown>;
          manifestFetched = true;
          manifestHref = manifestHref || url;
          manifestName = typeof parsed.name === 'string' ? parsed.name : null;
          startUrl = typeof parsed.start_url === 'string' ? parsed.start_url : null;
          displayMode = typeof parsed.display === 'string' ? parsed.display : null;
          const icons = Array.isArray(parsed.icons) ? (parsed.icons as Array<{sizes?: string}>) : [];
          has192Icon = icons.some((ic) => String(ic.sizes || '').includes('192x192'));
          has512Icon = icons.some((ic) => String(ic.sizes || '').includes('512x512'));
          break;
        }
      } catch {
        // try next candidate
      }
    }
  }

  const serviceWorkerSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  let serviceWorkerRegistered = false;
  if (serviceWorkerSupported) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      serviceWorkerRegistered = Boolean(reg);
    } catch {
      serviceWorkerRegistered = false;
    }
  }

  const checks = [
    {
      label: 'Secure Context (HTTPS or localhost)',
      passed: secureContext,
      detail: secureContext ? 'window.isSecureContext === true' : 'Not in a secure context; service workers & install prompts are blocked.',
    },
    {
      label: 'Web App Manifest Available',
      passed: manifestFetched,
      detail: manifestFetched
        ? `Manifest parsed from ${manifestHref} (${manifestName || 'unnamed'})`
        : manifestLinkPresent
          ? `Manifest link (${manifestHref}) found but could not be fetched/parsed.`
          : 'No active <link rel="manifest"> or manifest.webmanifest served in current dev/runtime mode (VitePWA generates it on production build).',
    },
    {
      label: 'Required Icons (192×192 & 512×512)',
      passed: has192Icon && has512Icon,
      detail:
        has192Icon && has512Icon
          ? 'Both 192×192 and 512×512 icons declared in manifest.'
          : '192×192 and/or 512×512 manifest icon entries not detected from live manifest.',
    },
    {
      label: 'Valid start_url & Display Mode',
      passed: Boolean(startUrl && displayMode && ['standalone', 'fullscreen', 'minimal-ui'].includes(displayMode)),
      detail: startUrl || displayMode ? `start_url=${startUrl || '?'}, display=${displayMode || '?'}` : 'Unavailable without live manifest.',
    },
    {
      label: 'Service Worker Registered',
      passed: serviceWorkerRegistered,
      detail: serviceWorkerRegistered
        ? 'Active/registered service worker detected on this origin.'
        : serviceWorkerSupported
          ? 'No active registration detected (expected in Vite dev mode when devOptions.enabled=false).'
          : 'Service Worker API unsupported in this browser.',
    },
  ];

  return {
    secureContext,
    manifestLinkPresent,
    manifestHref,
    manifestFetched,
    manifestName,
    startUrl,
    displayMode,
    has192Icon,
    has512Icon,
    serviceWorkerSupported,
    serviceWorkerRegistered,
    standaloneActive,
    checks,
  };
}

export interface ServiceWorkerStatusReport {
  supported: boolean;
  registered: boolean;
  scope: string | null;
  updateViaCache: string | null;
  controllerPresent: boolean;
  activeState: string | null;
  activeScriptUrl: string | null;
  waitingState: string | null;
  waitingScriptUrl: string | null;
  installingState: string | null;
  installingScriptUrl: string | null;
  error: string | null;
}

export async function inspectServiceWorkerStatus(): Promise<ServiceWorkerStatusReport> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return {
      supported: false,
      registered: false,
      scope: null,
      updateViaCache: null,
      controllerPresent: false,
      activeState: null,
      activeScriptUrl: null,
      waitingState: null,
      waitingScriptUrl: null,
      installingState: null,
      installingScriptUrl: null,
      error: 'navigator.serviceWorker is not supported in this environment.',
    };
  }

  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      return {
        supported: true,
        registered: false,
        scope: null,
        updateViaCache: null,
        controllerPresent: Boolean(navigator.serviceWorker.controller),
        activeState: null,
        activeScriptUrl: null,
        waitingState: null,
        waitingScriptUrl: null,
        installingState: null,
        installingScriptUrl: null,
        error: null,
      };
    }

    return {
      supported: true,
      registered: true,
      scope: reg.scope,
      updateViaCache: reg.updateViaCache || null,
      controllerPresent: Boolean(navigator.serviceWorker.controller),
      activeState: reg.active?.state || null,
      activeScriptUrl: reg.active?.scriptURL || null,
      waitingState: reg.waiting?.state || null,
      waitingScriptUrl: reg.waiting?.scriptURL || null,
      installingState: reg.installing?.state || null,
      installingScriptUrl: reg.installing?.scriptURL || null,
      error: null,
    };
  } catch (err) {
    return {
      supported: true,
      registered: false,
      scope: null,
      updateViaCache: null,
      controllerPresent: false,
      activeState: null,
      activeScriptUrl: null,
      waitingState: null,
      waitingScriptUrl: null,
      installingState: null,
      installingScriptUrl: null,
      error: err instanceof Error ? err.message : 'Failed to inspect service worker registration.',
    };
  }
}

export async function triggerServiceWorkerUpdateCheck(): Promise<{checked: boolean; hasWaiting: boolean; message: string}> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return {checked: false, hasWaiting: false, message: 'Service Worker API is unsupported in this browser.'};
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      return {
        checked: false,
        hasWaiting: false,
        message: 'No Service Worker is currently registered for this origin (normal in local Vite dev mode).',
      };
    }
    await reg.update();
    const hasWaiting = Boolean(reg.waiting);
    return {
      checked: true,
      hasWaiting,
      message: hasWaiting
        ? 'An updated Service Worker is waiting to activate.'
        : 'Update check completed. No waiting worker detected.',
    };
  } catch (err) {
    return {
      checked: false,
      hasWaiting: false,
      message: err instanceof Error ? err.message : 'Service Worker update check failed.',
    };
  }
}

export interface CacheEntryDetail {
  url: string;
  approxBytes: number | null;
  opaque: boolean;
}

export interface CacheBucketDetail {
  name: string;
  entryCount: number;
  knownBytes: number;
  entries: CacheEntryDetail[];
}

export async function inspectCacheStorage(): Promise<{
  supported: boolean;
  caches: CacheBucketDetail[];
  error: string | null;
}> {
  if (typeof caches === 'undefined') {
    return {supported: false, caches: [], error: 'Cache Storage API (window.caches) is unavailable in this environment.'};
  }

  try {
    const names = await caches.keys();
    const result: CacheBucketDetail[] = [];
    for (const name of names) {
      const cache = await caches.open(name);
      const requests = await cache.keys();
      const entries: CacheEntryDetail[] = [];
      let knownBytes = 0;
      for (const req of requests.slice(0, 100)) {
        let approxBytes: number | null = null;
        let opaque = false;
        try {
          const res = await cache.match(req);
          if (res) {
            if (res.type === 'opaque') {
              opaque = true;
            } else {
              const lenHdr = res.headers.get('content-length');
              if (lenHdr && Number.isFinite(Number(lenHdr))) {
                approxBytes = Number(lenHdr);
              } else {
                const buf = await res.clone().arrayBuffer();
                approxBytes = buf.byteLength;
              }
              if (approxBytes !== null) knownBytes += approxBytes;
            }
          }
        } catch {
          approxBytes = null;
        }
        entries.push({url: req.url, approxBytes, opaque});
      }
      result.push({
        name,
        entryCount: requests.length,
        knownBytes,
        entries,
      });
    }
    return {supported: true, caches: result, error: null};
  } catch (err) {
    return {
      supported: true,
      caches: [],
      error: err instanceof Error ? err.message : 'Unable to inspect Cache Storage.',
    };
  }
}

export async function deleteOriginCache(name: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  return caches.delete(name);
}

export interface OfflineReadinessReport {
  checkedAt: string;
  navigatorOnLine: boolean;
  indexedDbOk: boolean;
  cacheStorageSupported: boolean;
  cacheCount: number;
  cachedEntryCount: number;
  rootShellCached: boolean;
  serviceWorkerActive: boolean;
  summary: string;
}

export async function runOfflineReadinessChecks(): Promise<OfflineReadinessReport> {
  const checkedAt = new Date().toISOString();
  const navigatorOnLine = typeof navigator !== 'undefined' ? Boolean(navigator.onLine) : false;
  const integrity = await getIntegrityReport();
  const cacheInfo = await inspectCacheStorage();
  const swInfo = await inspectServiceWorkerStatus();

  const cachedEntryCount = cacheInfo.caches.reduce((s, c) => s + c.entryCount, 0);
  const rootShellCached = cacheInfo.caches.some((c) =>
    c.entries.some((e) => {
      try {
        const u = new URL(e.url);
        return u.pathname === '/' || u.pathname === '/index.html';
      } catch {
        return false;
      }
    })
  );

  const readyOffline = integrity.ok && (rootShellCached || swInfo.registered);
  const summary = readyOffline
    ? 'Local IndexedDB and cached application shell/service worker detected for offline startup.'
    : integrity.ok
      ? 'IndexedDB local data storage is ready, but no cached app shell / active service worker was found (expected in dev server mode; full offline shell caching activates on built PWA deployment).'
      : 'IndexedDB reported an error; local persistence checks need attention.';

  return {
    checkedAt,
    navigatorOnLine,
    indexedDbOk: integrity.ok,
    cacheStorageSupported: cacheInfo.supported,
    cacheCount: cacheInfo.caches.length,
    cachedEntryCount,
    rootShellCached,
    serviceWorkerActive: Boolean(swInfo.activeState === 'activated' || swInfo.controllerPresent),
    summary,
  };
}

export interface PermissionStateItem {
  name: string;
  label: string;
  state: 'granted' | 'denied' | 'prompt' | 'unavailable';
  note: string;
}

const DEFAULT_PERMISSION_CHECKS: Array<{name: string; label: string}> = [
  {name: 'camera', label: 'Camera'},
  {name: 'microphone', label: 'Microphone'},
  {name: 'geolocation', label: 'Geolocation'},
  {name: 'notifications', label: 'Notifications'},
  {name: 'persistent-storage', label: 'Persistent Storage'},
  {name: 'clipboard-read', label: 'Clipboard Read'},
];

export async function queryBrowserPermissions(
  checks: Array<{name: string; label: string}> = DEFAULT_PERMISSION_CHECKS
): Promise<{apiAvailable: boolean; items: PermissionStateItem[]}> {
  if (typeof navigator === 'undefined' || !navigator.permissions || typeof navigator.permissions.query !== 'function') {
    return {
      apiAvailable: false,
      items: checks.map((c) => ({
        name: c.name,
        label: c.label,
        state: 'unavailable',
        note: 'Permissions API is not supported in this browser/environment.',
      })),
    };
  }

  const items: PermissionStateItem[] = [];
  for (const c of checks) {
    try {
      const status = await navigator.permissions.query({name: c.name as PermissionName});
      items.push({
        name: c.name,
        label: c.label,
        state: status.state,
        note: `Reported via navigator.permissions.query('${c.name}')`,
      });
    } catch {
      // Check Notification.permission read-only fallback without prompting
      if (c.name === 'notifications' && typeof Notification !== 'undefined') {
        const mapped = Notification.permission === 'default' ? 'prompt' : Notification.permission;
        items.push({
          name: c.name,
          label: c.label,
          state: mapped,
          note: 'Read from Notification.permission (read-only).',
        });
      } else {
        items.push({
          name: c.name,
          label: c.label,
          state: 'unavailable',
          note: `Browser does not expose '${c.name}' via Permissions API.`,
        });
      }
    }
  }
  return {apiAvailable: true, items};
}

export interface PrintDiagnosticResult {
  paperFormat: 'A4' | 'Letter';
  paperWidthMm: number;
  paperHeightMm: number;
  marginsMm: number;
  printableWidthMm: number;
  printableHeightMm: number;
  printableWidthPx96: number;
  printableHeightPx96: number;
  hasPrintCssRules: boolean;
  printRulesCount: number;
  stylesheetsRestricted: number;
  horizontalOverflowPx: number;
  estimatedPages: number;
}

export function analyzePrintConditions(options: {
  paperFormat: 'A4' | 'Letter';
  marginsMm: number;
  documentHeightPx?: number;
  viewportWidthPx?: number;
  scrollWidthPx?: number;
}): PrintDiagnosticResult {
  const paperWidthMm = options.paperFormat === 'A4' ? 210 : 215.9;
  const paperHeightMm = options.paperFormat === 'A4' ? 297 : 279.4;
  const marginsMm = Math.max(0, Math.min(50, Number.isFinite(options.marginsMm) ? options.marginsMm : 12));
  const printableWidthMm = Math.max(20, paperWidthMm - 2 * marginsMm);
  const printableHeightMm = Math.max(20, paperHeightMm - 2 * marginsMm);
  const pxPerMm = 96 / 25.4;
  const printableWidthPx96 = Math.round(printableWidthMm * pxPerMm);
  const printableHeightPx96 = Math.round(printableHeightMm * pxPerMm);

  let printRulesCount = 0;
  let stylesheetsRestricted = 0;
  if (typeof document !== 'undefined' && document.styleSheets) {
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        const mediaText = sheet.media?.mediaText || '';
        if (mediaText.toLowerCase().includes('print')) {
          printRulesCount++;
        }
        const rules = sheet.cssRules;
        if (rules) {
          for (const rule of Array.from(rules)) {
            if (typeof CSSMediaRule !== 'undefined' && rule instanceof CSSMediaRule) {
              if (rule.conditionText?.toLowerCase().includes('print')) {
                printRulesCount++;
              }
            } else if (rule.cssText?.toLowerCase().includes('@media print')) {
              printRulesCount++;
            }
          }
        }
      } catch {
        stylesheetsRestricted++;
      }
    }
  }

  const vw = options.viewportWidthPx ?? (typeof window !== 'undefined' ? window.innerWidth : printableWidthPx96);
  const sw =
    options.scrollWidthPx ??
    (typeof document !== 'undefined' ? document.documentElement?.scrollWidth ?? vw : vw);
  const docH =
    options.documentHeightPx ??
    (typeof document !== 'undefined' ? document.documentElement?.scrollHeight ?? printableHeightPx96 : printableHeightPx96);

  const horizontalOverflowPx = Math.max(0, sw - vw);
  const estimatedPages = Math.max(1, Math.ceil(Math.max(1, docH) / Math.max(1, printableHeightPx96)));

  return {
    paperFormat: options.paperFormat,
    paperWidthMm,
    paperHeightMm,
    marginsMm,
    printableWidthMm: Number(printableWidthMm.toFixed(1)),
    printableHeightMm: Number(printableHeightMm.toFixed(1)),
    printableWidthPx96,
    printableHeightPx96,
    hasPrintCssRules: printRulesCount > 0,
    printRulesCount,
    stylesheetsRestricted,
    horizontalOverflowPx,
    estimatedPages,
  };
}

export interface PrimeSieveResult {
  limit: number;
  primeCount: number;
  durationMs: number;
}

export function countPrimesBounded(rawLimit: number): PrimeSieveResult {
  const limit = Math.max(100, Math.min(500000, Math.floor(Number.isFinite(rawLimit) ? rawLimit : 100000)));
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const isPrime = new Uint8Array(limit + 1);
  isPrime.fill(1);
  isPrime[0] = 0;
  if (limit >= 1) isPrime[1] = 0;
  for (let p = 2; p * p <= limit; p++) {
    if (isPrime[p]) {
      for (let m = p * p; m <= limit; m += p) {
        isPrime[m] = 0;
      }
    }
  }
  let primeCount = 0;
  for (let i = 2; i <= limit; i++) {
    if (isPrime[i]) primeCount++;
  }
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    limit,
    primeCount,
    durationMs: Math.max(0, Number((t1 - t0).toFixed(3))),
  };
}

export interface MediaCodecCapability {
  kind: 'audio' | 'video';
  mime: string;
  canPlayType: '' | 'maybe' | 'probably' | 'unavailable';
  recorderSupported: boolean | null;
}

export interface MediaCapabilitySnapshot {
  htmlMediaAvailable: boolean;
  mediaRecorderAvailable: boolean;
  mediaCapabilitiesApiAvailable: boolean;
  codecs: MediaCodecCapability[];
  decodeHints: Array<{label: string; supported: boolean; smooth: boolean; powerEfficient: boolean}>;
}

const TEST_AUDIO_MIMES = [
  'audio/mpeg',
  'audio/ogg; codecs="vorbis"',
  'audio/wav; codecs="1"',
  'audio/mp4; codecs="mp4a.40.2"',
  'audio/webm; codecs="opus"',
];

const TEST_VIDEO_MIMES = [
  'video/mp4; codecs="avc1.42E01E"',
  'video/webm; codecs="vp8"',
  'video/webm; codecs="vp9"',
  'video/mp4; codecs="hev1.1.6.L93.B0"',
];

export async function inspectMediaCapabilities(): Promise<MediaCapabilitySnapshot> {
  const hasDoc = typeof document !== 'undefined';
  const audioEl = hasDoc ? document.createElement('audio') : null;
  const videoEl = hasDoc ? document.createElement('video') : null;
  const htmlMediaAvailable = Boolean(audioEl && typeof audioEl.canPlayType === 'function');
  const mediaRecorderAvailable = typeof MediaRecorder !== 'undefined';
  const mediaCapabilitiesApiAvailable =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaCapabilities?.decodingInfo);

  const codecs: MediaCodecCapability[] = [];
  for (const mime of TEST_AUDIO_MIMES) {
    const canPlayType = audioEl && typeof audioEl.canPlayType === 'function' ? audioEl.canPlayType(mime) : 'unavailable';
    const recorderSupported =
      mediaRecorderAvailable && typeof MediaRecorder.isTypeSupported === 'function'
        ? MediaRecorder.isTypeSupported(mime)
        : null;
    codecs.push({kind: 'audio', mime, canPlayType, recorderSupported});
  }
  for (const mime of TEST_VIDEO_MIMES) {
    const canPlayType = videoEl && typeof videoEl.canPlayType === 'function' ? videoEl.canPlayType(mime) : 'unavailable';
    const recorderSupported =
      mediaRecorderAvailable && typeof MediaRecorder.isTypeSupported === 'function'
        ? MediaRecorder.isTypeSupported(mime)
        : null;
    codecs.push({kind: 'video', mime, canPlayType, recorderSupported});
  }

  const decodeHints: Array<{label: string; supported: boolean; smooth: boolean; powerEfficient: boolean}> = [];
  if (mediaCapabilitiesApiAvailable) {
    const configs: Array<{label: string; config: MediaDecodingConfiguration}> = [
      {
        label: 'H.264 1080p30 (video/mp4)',
        config: {
          type: 'file',
          video: {contentType: 'video/mp4; codecs="avc1.42E01E"', width: 1920, height: 1080, bitrate: 5000000, framerate: 30},
        },
      },
      {
        label: 'VP9 1080p30 (video/webm)',
        config: {
          type: 'file',
          video: {contentType: 'video/webm; codecs="vp9"', width: 1920, height: 1080, bitrate: 3500000, framerate: 30},
        },
      },
      {
        label: 'Opus 48kHz (audio/webm)',
        config: {
          type: 'file',
          audio: {contentType: 'audio/webm; codecs="opus"', channels: '2', bitrate: 128000, samplerate: 48000},
        },
      },
    ];
    for (const c of configs) {
      try {
        const res = await navigator.mediaCapabilities.decodingInfo(c.config);
        decodeHints.push({
          label: c.label,
          supported: Boolean(res.supported),
          smooth: Boolean(res.smooth),
          powerEfficient: Boolean(res.powerEfficient),
        });
      } catch {
        // skip unsupported config
      }
    }
  }

  return {
    htmlMediaAvailable,
    mediaRecorderAvailable,
    mediaCapabilitiesApiAvailable,
    codecs,
    decodeHints,
  };
}

export interface WebCryptoSelfTestResult {
  secureContext: boolean;
  subtleAvailable: boolean;
  getRandomValuesAvailable: boolean;
  randomSampleHex: string | null;
  sha256Hex: string | null;
  aesGcmRoundTripOk: boolean;
  error: string | null;
}

export async function runWebCryptoSelfTest(sampleInput = 'EVERYTHING-WebCrypto-SelfTest'): Promise<WebCryptoSelfTestResult> {
  const secureContext = typeof window !== 'undefined' ? Boolean(window.isSecureContext) : true;
  const getRandomValuesAvailable = typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function';
  const subtleAvailable = typeof crypto !== 'undefined' && Boolean(crypto.subtle);

  let randomSampleHex: string | null = null;
  if (getRandomValuesAvailable) {
    const rnd = crypto.getRandomValues(new Uint8Array(8));
    randomSampleHex = Array.from(rnd, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  if (!subtleAvailable) {
    return {
      secureContext,
      subtleAvailable: false,
      getRandomValuesAvailable,
      randomSampleHex,
      sha256Hex: null,
      aesGcmRoundTripOk: false,
      error: 'crypto.subtle is unavailable (usually requires HTTPS or localhost secure context).',
    };
  }

  try {
    const enc = new TextEncoder().encode(sampleInput);
    const digestBuf = await crypto.subtle.digest('SHA-256', enc);
    const sha256Hex = Array.from(new Uint8Array(digestBuf), (b) => b.toString(16).padStart(2, '0')).join('');

    const key = await crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, enc);
    const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv}, key, cipher);
    const decoded = new TextDecoder().decode(plain);
    const aesGcmRoundTripOk = decoded === sampleInput;

    return {
      secureContext,
      subtleAvailable: true,
      getRandomValuesAvailable,
      randomSampleHex,
      sha256Hex,
      aesGcmRoundTripOk,
      error: null,
    };
  } catch (err) {
    return {
      secureContext,
      subtleAvailable: true,
      getRandomValuesAvailable,
      randomSampleHex,
      sha256Hex: null,
      aesGcmRoundTripOk: false,
      error: err instanceof Error ? err.message : 'Web Crypto self-test failed.',
    };
  }
}

export function checkToolRegistryHealth(): {
  statusOk: boolean;
  totalTools: number;
  totalSuites: number;
  uniqueIdCount: number;
  uniqueKeyCount: number;
  duplicateIds: string[];
  duplicateKeys: string[];
  offlineReadyCount: number;
} {
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const duplicateIds: string[] = [];
  const duplicateKeys: string[] = [];
  let offlineReadyCount = 0;

  for (const t of ALL_TOOLS) {
    if (seenIds.has(t.id)) duplicateIds.push(t.id);
    else seenIds.add(t.id);

    const suiteKey = `${t.suiteId}:${t.componentKey}`;
    if (seenKeys.has(suiteKey)) duplicateKeys.push(suiteKey);
    else seenKeys.add(suiteKey);

    if (t.availability === 'OFFLINE' || t.availability === 'HYBRID') {
      offlineReadyCount++;
    }
  }

  return {
    statusOk: duplicateIds.length === 0 && ALL_TOOLS.length >= 1000,
    totalTools: ALL_TOOLS.length,
    totalSuites: SUITES.length,
    uniqueIdCount: seenIds.size,
    uniqueKeyCount: seenKeys.size,
    duplicateIds,
    duplicateKeys,
    offlineReadyCount,
  };
}

export async function exportCapabilityReportPdf(
  report: Record<string, unknown>,
  title = 'Browser & Device Capability Report'
): Promise<Uint8Array> {
  const blocks: Array<{heading: string; lines: string[]}> = Object.entries(report).map(([section, val]) => ({
    heading: section.toUpperCase(),
    lines:
      typeof val === 'object' && val !== null
        ? JSON.stringify(val, null, 2).split('\n').slice(0, 40)
        : [String(val)],
  }));
  return generateStructuredPdf(
    title,
    `Generated ${new Date().toISOString()} · Genuine Browser API Snapshot`,
    blocks,
    'Values reflect only APIs exposed to this browser origin. Unavailable fields are marked explicitly.'
  );
}
