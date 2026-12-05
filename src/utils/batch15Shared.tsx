import React, {useEffect, useState} from 'react';
import {AlertTriangle, Lock, Unlock} from 'lucide-react';
import {useApp} from '../storage/settingsContext';
import {dbDelete, dbGetAll, dbGetById, dbPut, type StoreName} from '../storage/db';
import {makeB14Id, sha256Hex} from './batch14Shared';

export function maskIdentifier(raw: string, visibleTail = 4): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '—';
  if (trimmed.length <= visibleTail) return '*'.repeat(Math.max(4, trimmed.length));
  return `${'*'.repeat(Math.min(8, Math.max(4, trimmed.length - visibleTail)))}${trimmed.slice(-visibleTail)}`;
}

export interface B15AuditEntry {
  id: string;
  kind: 'b15_audit';
  domain: 'insurance' | 'banking' | 'retail' | 'hospitality';
  toolId: string;
  action: 'create' | 'update' | 'delete' | 'import' | 'reconcile' | 'stocktake';
  summary: string;
  timestamp: string;
}

export async function recordB15Audit(params: {
  store: Extract<StoreName, 'business' | 'finance'>;
  domain: B15AuditEntry['domain'];
  toolId: string;
  action: B15AuditEntry['action'];
  summary: string;
}): Promise<void> {
  const entry: B15AuditEntry = {
    id: makeB14Id('aud'),
    kind: 'b15_audit',
    domain: params.domain,
    toolId: params.toolId,
    action: params.action,
    summary: params.summary,
    timestamp: new Date().toISOString(),
  };
  await dbPut(params.store, entry);
}

export async function listB15Audit(
  store: Extract<StoreName, 'business' | 'finance'>,
  domain: B15AuditEntry['domain']
): Promise<B15AuditEntry[]> {
  const all = await dbGetAll<B15AuditEntry>(store);
  return all
    .filter((x) => x.kind === 'b15_audit' && x.domain === domain)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export const B15Notice: React.FC<{text: string; tone?: 'amber' | 'slate'}> = ({text, tone = 'amber'}) => (
  <div
    className={
      tone === 'amber'
        ? 'rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200'
        : 'rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300'
    }
  >
    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>{text}</span>
  </div>
);

interface PinCfg {
  id: string;
  pinHash: string;
  enabled: boolean;
}

export const B15PrivacyPinGate: React.FC<{
  configKey: string;
  label: string;
  notice: string;
  children: React.ReactNode;
}> = ({configKey, label, notice, children}) => {
  const {showToast} = useApp();
  const [cfg, setCfg] = useState<PinCfg | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [newPin, setNewPin] = useState('');

  useEffect(() => {
    dbGetById<PinCfg>('toolState', configKey).then((c) => {
      setCfg(c);
      setUnlocked(!c || !c.enabled);
      setLoaded(true);
    });
  }, [configKey]);

  if (!loaded) return <div className="p-4 text-xs text-slate-500">Checking local privacy guard...</div>;

  if (!unlocked && cfg?.enabled) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 max-w-md space-y-3 text-xs">
        <div className="flex items-center gap-2 font-bold text-sm">
          <Lock className="w-4 h-4 text-amber-600" /> {label} — Local Privacy Lock
        </div>
        <p className="text-slate-500">{notice}</p>
        <div className="flex gap-2">
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Enter local PIN"
            className="flex-1 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
          />
          <button
            type="button"
            onClick={async () => {
              const h = await sha256Hex(pinInput);
              if (h === cfg.pinHash) {
                setUnlocked(true);
                setPinInput('');
              } else {
                showToast('Incorrect PIN.', 'error');
              }
            }}
            className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Unlock
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-600 dark:text-slate-400">
          <strong>Local-Only Privacy:</strong> {notice}
        </span>
        <div className="flex items-center gap-1.5">
          {!cfg?.enabled ? (
            <>
              <input
                type="password"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="Optional PIN (4+ chars)"
                className="w-36 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
              <button
                type="button"
                onClick={async () => {
                  if (newPin.length < 4) {
                    showToast('Use at least 4 characters.', 'error');
                    return;
                  }
                  const next: PinCfg = {id: configKey, pinHash: await sha256Hex(newPin), enabled: true};
                  await dbPut('toolState', next);
                  setCfg(next);
                  setNewPin('');
                  showToast('Local privacy PIN enabled.', 'success');
                }}
                className="h-7 px-2.5 rounded bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 font-medium inline-flex items-center gap-1"
              >
                <Lock className="w-3 h-3" /> Enable Lock
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setUnlocked(false)}
                className="h-7 px-2.5 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
              >
                <Lock className="w-3 h-3" /> Lock Now
              </button>
              <button
                type="button"
                onClick={async () => {
                  await dbDelete('toolState', configKey);
                  setCfg(null);
                  showToast('Local PIN removed.', 'info');
                }}
                className="h-7 px-2.5 rounded border border-rose-300 text-rose-600 inline-flex items-center gap-1"
              >
                <Unlock className="w-3 h-3" /> Disable PIN
              </button>
            </>
          )}
        </div>
      </div>
      {children}
    </div>
  );
};
