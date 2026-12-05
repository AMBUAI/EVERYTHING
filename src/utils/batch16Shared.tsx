import React, {useCallback, useEffect, useState} from 'react';
import {AlertTriangle, Download, Plus, Search, Trash2} from 'lucide-react';
import {useApp} from '../storage/settingsContext';
import {dbDelete, dbGetAll, dbPut, type StoreName} from '../storage/db';
import {buildCsv, escHtml, makeB14Id} from './batch14Shared';
import {downloadBlob, downloadText} from './toolHelpers';
import {generateStructuredPdf} from '../suites/suite27-business/batch09BizEngines';

export function useLocalKindStore<T extends {id: string; kind: string}>(store: StoreName, kind: string) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    const all = await dbGetAll<T>(store);
    setItems(all.filter((r) => r.kind === kind));
    setLoading(false);
  }, [store, kind]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const saveItem = useCallback(
    async (record: Omit<T, 'id' | 'kind'> & {id?: string}) => {
      const full = {
        ...record,
        id: record.id || makeB14Id(kind),
        kind,
      } as T;
      await dbPut(store, full);
      await reload();
      return full;
    },
    [store, kind, reload]
  );

  const removeItem = useCallback(
    async (id: string) => {
      await dbDelete(store, id);
      await reload();
    },
    [store, reload]
  );

  return {items, loading, reload, saveItem, removeItem};
}

export const SuiteNotice: React.FC<{text: string; tone?: 'amber' | 'blue' | 'slate'}> = ({text, tone = 'amber'}) => {
  const cls =
    tone === 'amber'
      ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
      : tone === 'blue'
        ? 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200'
        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300';
  return (
    <div className={`rounded-xl border p-3 flex items-start gap-2 text-xs ${cls}`}>
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
      <span>{text}</span>
    </div>
  );
};

export interface CrudFieldDef {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'time' | 'select' | 'textarea' | 'checkbox';
  options?: string[];
  required?: boolean;
  placeholder?: string;
  defaultValue?: string | number | boolean;
  hideInTable?: boolean;
  maskDisplay?: boolean;
}

export interface CrudRegisterProps<T extends {id: string; kind: string} & Record<string, unknown>> {
  store: StoreName;
  kind: string;
  title: string;
  filenamePrefix: string;
  fields: CrudFieldDef[];
  notice?: string;
  noticeTone?: 'amber' | 'blue' | 'slate';
  allowPrintPdf?: boolean;
  validateBeforeSave?: (draft: Record<string, unknown>, existing: T[]) => string | null;
  extraBadges?: (item: T) => React.ReactNode;
  summaryMetrics?: (items: T[]) => Array<{label: string; value: string | number}>;
  headerActions?: React.ReactNode;
}

export function GenericCrudRegister<T extends {id: string; kind: string} & Record<string, unknown>>({
  store,
  kind,
  title,
  filenamePrefix,
  fields,
  notice,
  noticeTone = 'amber',
  allowPrintPdf = true,
  validateBeforeSave,
  extraBadges,
  summaryMetrics,
  headerActions,
}: CrudRegisterProps<T>) {
  const {showToast} = useApp();
  const {items, reload, saveItem, removeItem} = useLocalKindStore<T>(store, kind);

  const initialDraft = () => {
    const d: Record<string, unknown> = {};
    for (const f of fields) {
      if (f.defaultValue !== undefined) d[f.key] = f.defaultValue;
      else if (f.type === 'checkbox') d[f.key] = false;
      else if (f.type === 'select' && f.options?.length) d[f.key] = f.options[0];
      else d[f.key] = '';
    }
    return d;
  };

  const [draft, setDraft] = useState<Record<string, unknown>>(initialDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const filtered = items.filter((it) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return fields.some((f) => String(it[f.key] ?? '').toLowerCase().includes(q));
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const f of fields) {
      if (f.required && !String(draft[f.key] ?? '').trim()) {
        showToast(`${f.label} is required.`, 'error');
        return;
      }
    }
    const clean: Record<string, unknown> = {...draft};
    for (const f of fields) {
      if (f.type === 'number') {
        const num = Number(draft[f.key] || 0);
        if (!Number.isFinite(num)) {
          showToast(`${f.label} must be a valid number.`, 'error');
          return;
        }
        clean[f.key] = num;
      }
    }
    if (validateBeforeSave) {
      const err = validateBeforeSave(clean, items.filter((i) => i.id !== editingId));
      if (err) {
        showToast(err, 'error');
        return;
      }
    }
    await saveItem({...clean, id: editingId || undefined} as unknown as Omit<T, 'id' | 'kind'> & {id?: string});
    setDraft(initialDraft());
    setEditingId(null);
    showToast(editingId ? 'Record updated.' : 'Record saved locally.', 'success');
  };

  const handleExportCsv = () => {
    const headers = fields.map((f) => f.label);
    const rows = filtered.map((it) => fields.map((f) => String(it[f.key] ?? '')));
    downloadText(buildCsv(headers, rows), `${filenamePrefix}.csv`, 'text/csv;charset=utf-8');
    showToast('CSV exported.', 'success');
  };

  const handleExportJson = () => {
    downloadText(JSON.stringify(filtered, null, 2), `${filenamePrefix}.json`, 'application/json;charset=utf-8');
    showToast('JSON exported.', 'success');
  };

  const handleExportPdf = async () => {
    const bytes = await generateStructuredPdf(
      title,
      `Local report (${filtered.length} records)`,
      filtered.slice(0, 60).map((it, idx) => ({
        heading: `Record #${idx + 1}`,
        lines: fields.map((f) => `${f.label}: ${String(it[f.key] ?? '—')}`),
      }))
    );
    downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `${filenamePrefix}.pdf`);
    showToast('PDF downloaded.', 'success');
  };

  const metrics = summaryMetrics ? summaryMetrics(items) : [];
  const tableFields = fields.filter((f) => !f.hideInTable).slice(0, 6);

  return (
    <div className="space-y-4 text-xs">
      {notice && <SuiteNotice text={notice} tone={noticeTone} />}

      {metrics.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {metrics.map((m) => (
            <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
              <div className="text-lg font-bold tabular-nums font-mono text-slate-900 dark:text-white">{m.value}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{m.label}</div>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
            {editingId ? `Edit Entry — ${title}` : `Add Entry — ${title}`}
          </h3>
          {headerActions}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {fields.map((f) => (
            <label key={f.key} className={`block space-y-1 ${f.type === 'textarea' ? 'sm:col-span-2 lg:col-span-3' : ''}`}>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {f.label} {f.required ? <span className="text-rose-500">*</span> : null}
              </span>
              {f.type === 'select' ? (
                <select
                  value={String(draft[f.key] ?? '')}
                  onChange={(e) => setDraft({...draft, [f.key]: e.target.value})}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {(f.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea
                  rows={2}
                  value={String(draft[f.key] ?? '')}
                  onChange={(e) => setDraft({...draft, [f.key]: e.target.value})}
                  placeholder={f.placeholder}
                  className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              ) : f.type === 'checkbox' ? (
                <div className="h-9 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={Boolean(draft[f.key])}
                    onChange={(e) => setDraft({...draft, [f.key]: e.target.checked})}
                    className="rounded border-slate-300"
                  />
                  <span className="text-slate-600 dark:text-slate-300">{f.placeholder || 'Yes'}</span>
                </div>
              ) : (
                <input
                  type={f.type || 'text'}
                  step={f.type === 'number' ? 'any' : undefined}
                  value={String(draft[f.key] ?? '')}
                  onChange={(e) => setDraft({...draft, [f.key]: e.target.value})}
                  placeholder={f.placeholder}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              )}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5 hover:bg-blue-700">
            <Plus className="w-3.5 h-3.5" /> {editingId ? 'Save Changes' : 'Save Record'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setDraft(initialDraft());
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${filtered.length} records...`}
              className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => void reload()} className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700">
              Refresh
            </button>
            <button type="button" onClick={handleExportCsv} className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
              <Download className="w-3 h-3" /> CSV
            </button>
            <button type="button" onClick={handleExportJson} className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
              <Download className="w-3 h-3" /> JSON
            </button>
            {allowPrintPdf && (
              <button type="button" onClick={() => void handleExportPdf()} className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1">
                <Download className="w-3 h-3" /> PDF
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-6 text-center text-slate-500">No records saved yet. Use the form above to add one locally.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  {tableFields.map((f) => (
                    <th key={f.key} className="py-2 pr-3 font-semibold">{f.label}</th>
                  ))}
                  <th className="py-2 pr-3 font-semibold">Flags</th>
                  <th className="py-2 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((it) => (
                  <tr key={it.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    {tableFields.map((f) => {
                      const raw = String(it[f.key] ?? '');
                      const disp = f.maskDisplay && raw.length > 4 ? `****${raw.slice(-4)}` : f.type === 'checkbox' ? (it[f.key] ? 'Yes' : 'No') : raw || '—';
                      return <td key={f.key} className="py-2 pr-3 max-w-[200px] truncate">{disp}</td>;
                    })}
                    <td className="py-2 pr-3">{extraBadges ? extraBadges(it) : '—'}</td>
                    <td className="py-2 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const next: Record<string, unknown> = {};
                          for (const f of fields) next[f.key] = it[f.key] ?? '';
                          setDraft(next);
                          setEditingId(it.id);
                        }}
                        className="text-blue-600 hover:underline font-medium"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeItem(it.id)}
                        className="text-rose-600 hover:underline inline-flex items-center"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function buildHtmlDocumentBlob(title: string, bodyHtml: string): Blob {
  return new Blob(
    [
      `<!doctype html><html><head><meta charset="utf-8"/><title>${escHtml(title)}</title><style>body{font-family:system-ui,sans-serif;max-width:820px;margin:28px auto;color:#0f172a;line-height:1.5;padding:0 16px}h1,h2{margin:0 0 8px}table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;font-size:13px}.muted{color:#64748b;font-size:12px}</style></head><body>${bodyHtml}</body></html>`,
    ],
    {type: 'text/html;charset=utf-8'}
  );
}

export const MiniBarSvgChart: React.FC<{
  data: Array<{label: string; value: number; color?: string}>;
  unit?: string;
}> = ({data, unit = ''}) => {
  if (!data.length) return null;
  const maxVal = Math.max(1, ...data.map((d) => Math.abs(d.value)));
  return (
    <svg viewBox={`0 0 520 ${Math.max(90, data.length * 28 + 16)}`} className="w-full h-auto">
      {data.map((d, idx) => {
        const y = 10 + idx * 28;
        const w = Math.max(4, Math.round((Math.abs(d.value) / maxVal) * 290));
        return (
          <g key={`${d.label}-${idx}`}>
            <text x="4" y={y + 13} fontSize="11" fill="currentColor" className="text-slate-600 dark:text-slate-300">
              {d.label.slice(0, 22)}
            </text>
            <rect x="150" y={y + 2} width={w} height="15" rx="4" fill={d.color || '#2563eb'} />
            <text x={156 + w} y={y + 13} fontSize="11" fill="currentColor" className="text-slate-700 dark:text-slate-200 font-mono">
              {d.value}
              {unit ? ` ${unit}` : ''}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
