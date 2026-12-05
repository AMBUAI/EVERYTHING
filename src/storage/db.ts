import type {AppSettings, BackupPayload, HistoryEntry} from '../types/tool';

const DB_NAME = 'everything-utility-db';
const DB_VERSION = 1;

export const STORE_NAMES = [
  'history',
  'notes',
  'tasks',
  'finance',
  'health',
  'study',
  'vault',
  'files',
  'contacts',
  'environment',
  'qrHistory',
  'business',
  'recycleBin',
  'toolState',
] as const;

export type StoreName = (typeof STORE_NAMES)[number];

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORE_NAMES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, {keyPath: 'id'});
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local database.'));
  });
}

export async function dbGetAll<T = Record<string, unknown>>(storeName: StoreName): Promise<T[]> {
  try {
    const db = await openDB();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function dbPut<T extends {id: string}>(storeName: StoreName, item: T): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbDelete(storeName: StoreName, id: string): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbClearStore(storeName: StoreName): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function dbGetById<T = Record<string, unknown>>(
  storeName: StoreName,
  id: string
): Promise<T | null> {
  try {
    const db = await openDB();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(id);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function appendHistoryEntry(entry: Omit<HistoryEntry, 'id' | 'timestamp'>): Promise<void> {
  const rand = new Uint32Array(1);
  crypto.getRandomValues(rand);
  const item: HistoryEntry = {
    ...entry,
    id: `hist_${Date.now()}_${rand[0].toString(36)}`,
    timestamp: Date.now(),
  };
  await dbPut('history', item);
}

export async function getIntegrityReport(): Promise<{
  ok: boolean;
  dbName: string;
  version: number;
  storeCounts: Record<string, number>;
  errors: string[];
}> {
  const storeCounts: Record<string, number> = {};
  const errors: string[] = [];
  try {
    const db = await openDB();
    for (const name of STORE_NAMES) {
      if (!db.objectStoreNames.contains(name)) {
        errors.push(`Missing object store: ${name}`);
        storeCounts[name] = 0;
      } else {
        const items = await dbGetAll(name);
        storeCounts[name] = items.length;
      }
    }
    return {
      ok: errors.length === 0,
      dbName: DB_NAME,
      version: DB_VERSION,
      storeCounts,
      errors,
    };
  } catch (err) {
    return {
      ok: false,
      dbName: DB_NAME,
      version: DB_VERSION,
      storeCounts,
      errors: [err instanceof Error ? err.message : 'Database unreachable'],
    };
  }
}

export async function exportFullBackup(
  settings: AppSettings,
  favorites: string[],
  recentTools: string[]
): Promise<BackupPayload> {
  const stores: Record<string, unknown[]> = {};
  for (const name of STORE_NAMES) {
    stores[name] = await dbGetAll(name);
  }
  return {
    app: 'EVERYTHING',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings,
    favorites,
    recentTools,
    stores,
  };
}

export function validateBackupPayload(raw: unknown): raw is BackupPayload {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Partial<BackupPayload>;
  if (obj.app !== 'EVERYTHING') return false;
  if (typeof obj.schemaVersion !== 'number') return false;
  if (!obj.settings || typeof obj.settings !== 'object') return false;
  if (!Array.isArray(obj.favorites) || !Array.isArray(obj.recentTools)) return false;
  if (!obj.stores || typeof obj.stores !== 'object') return false;
  return true;
}

export async function restoreFullBackup(payload: BackupPayload): Promise<void> {
  for (const name of STORE_NAMES) {
    await dbClearStore(name);
    const items = payload.stores[name];
    if (Array.isArray(items)) {
      for (const item of items) {
        if (item && typeof item === 'object' && 'id' in item) {
          await dbPut(name, item as {id: string});
        }
      }
    }
  }
}

export async function deleteAllDatabaseData(): Promise<void> {
  for (const name of STORE_NAMES) {
    await dbClearStore(name);
  }
}

// Web Crypto AES-GCM authenticated encryption for backups & vault
async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 150000,
      hash: 'SHA-256',
    },
    baseKey,
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptJsonWithPassphrase(data: unknown, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const ciphertext = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, plaintext);
  const toB64 = (buf: ArrayBuffer | Uint8Array) => {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  };
  return JSON.stringify({
    format: 'EVERYTHING-ENC-V1',
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256-150000',
    salt: toB64(salt),
    iv: toB64(iv),
    ciphertext: toB64(ciphertext),
  });
}

export async function decryptJsonWithPassphrase<T = unknown>(
  encryptedStr: string,
  passphrase: string
): Promise<T> {
  const parsed = JSON.parse(encryptedStr);
  if (parsed?.format !== 'EVERYTHING-ENC-V1') {
    throw new Error('Unrecognized encrypted backup format.');
  }
  const fromB64 = (b64: string) => {
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  };
  const salt = fromB64(parsed.salt);
  const iv = fromB64(parsed.iv);
  const ciphertext = fromB64(parsed.ciphertext);
  const key = await deriveAesKey(passphrase, salt);
  const decrypted = await crypto.subtle.decrypt({name: 'AES-GCM', iv}, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(decrypted)) as T;
}
