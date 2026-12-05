import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Download, Edit3, Eye, EyeOff, Plus, Trash2, Upload} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {readFileAsDataUrlSafe, todayYmd} from '../suite17-health/batch12PetEngines';
import {
  buildCollectiblesCsv,
  COLLECTION_CATALOGUES,
  makeColId,
  maskSerialNumber,
  normalizeCollectionRecord,
  type CatalogueSchema,
} from './batch12CollectiblesEngines';

export interface CollectibleChecklistEntry {
  id: string;
  label: string;
  checked: boolean;
}

export interface WatchServiceEntry {
  id: string;
  dateYmd: string;
  note: string;
}

export interface StoredCollectibleItem extends Record<string, unknown> {
  id: string;
  kind: string;
  title: string;
  userIdentifier?: string;
  condition: string;
  storageLocation: string;
  quantity: number;
  estimatedValue: number;
  currency: string;
  photoDataUrl?: string;
  notes: string;
  // Optional specialized attachments
  cibHasCartDisc?: boolean;
  cibHasCase?: boolean;
  cibHasManual?: boolean;
  checklist?: CollectibleChecklistEntry[];
  serviceLog?: WatchServiceEntry[];
  documents?: Array<{id: string; name: string; dataUrl: string}>;
  remainingPct?: number;
}

export interface CollectibleExtraProps {
  onSendBookToReadingList?: (item: StoredCollectibleItem) => Promise<void>;
  onOpenTool?: (toolId: string) => void;
}

export const CollectibleCatalogueShell: React.FC<
  ToolComponentProps & {schema: CatalogueSchema} & CollectibleExtraProps
> = ({tool, onBack, onSelectSuite, schema, onSendBookToReadingList, onOpenTool}) => {
  const {showToast} = useApp();
  const [items, setItems] = useState<StoredCollectibleItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [userIdentifier, setUserIdentifier] = useState('');
  const [fieldVals, setFieldVals] = useState<Record<string, string>>({});
  const [condition, setCondition] = useState('Near Mint / Excellent');
  const [storageLocation, setStorageLocation] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [estimatedValue, setEstimatedValue] = useState('0');
  const [currency, setCurrency] = useState('USD');
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();
  const [documents, setDocuments] = useState<Array<{id: string; name: string; dataUrl: string}>>([]);
  const [err, setErr] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const [revealIds, setRevealIds] = useState<Record<string, boolean>>({});
  const [redactExport, setRedactExport] = useState(true);

  // CIB flags for #1184
  const [cibCart, setCibCart] = useState(true);
  const [cibCase, setCibCase] = useState(true);
  const [cibManual, setCibManual] = useState(true);

  // Checklist input (#1183 Board Game missing components / #1185 Action Figure accessories)
  const [checklistSeed, setChecklistSeed] = useState('');
  const [newCheckDrafts, setNewCheckDrafts] = useState<Record<string, string>>({});
  // Watch service log draft (#1187)
  const [serviceDrafts, setServiceDrafts] = useState<Record<string, {dateYmd: string; note: string}>>({});

  const resetDefaults = () => {
    const defaults: Record<string, string> = {};
    schema.fields.forEach((f) => {
      defaults[f.key] = f.options?.[0] ?? '';
    });
    setFieldVals(defaults);
    setEditingId(null);
    setTitle('');
    setUserIdentifier('');
    setStorageLocation('');
    setQuantity('1');
    setEstimatedValue('0');
    setNotes('');
    setChecklistSeed('');
    setPhotoDataUrl(undefined);
    setDocuments([]);
    setErr('');
  };

  useEffect(() => {
    resetDefaults();
    dbGetAll<StoredCollectibleItem>('toolState').then((all) =>
      setItems(all.filter((x) => x.kind === schema.kind))
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schema]);

  const saveItem = async () => {
    if (!title.trim()) {
      setErr(`Please enter a ${schema.singular} Title / Name.`);
      return;
    }
    setErr('');
    const existing = editingId ? items.find((x) => x.id === editingId) : undefined;
    const checklist = checklistSeed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((label) => {
        const prevMatch = existing?.checklist?.find((c) => c.label.toLowerCase() === label.toLowerCase());
        return prevMatch || {id: makeColId('cchk'), label, checked: true};
      });

    const rec: StoredCollectibleItem = {
      id: editingId || makeColId('col'),
      kind: schema.kind,
      title: title.trim(),
      userIdentifier: userIdentifier.trim() || undefined,
      ...fieldVals,
      condition,
      storageLocation,
      quantity: Math.max(1, Number(quantity) || 1),
      estimatedValue: Math.max(0, Number(estimatedValue) || 0),
      currency: currency.trim().toUpperCase() || 'USD',
      photoDataUrl,
      notes,
      ...(schema.componentKey === 'b12-1184'
        ? {cibHasCartDisc: cibCart, cibHasCase: cibCase, cibHasManual: cibManual}
        : {}),
      ...(checklist.length ? {checklist} : {}),
      ...(schema.componentKey === 'b12-1187' ? {serviceLog: existing?.serviceLog || [], documents} : {}),
      ...(schema.componentKey === 'b12-1188' ? {remainingPct: Number(fieldVals.remainingPct?.replace(/[^0-9.]/g, '')) || existing?.remainingPct || 100} : {}),
    };
    await dbPut('toolState', rec);
    setItems((p) => (editingId ? p.map((x) => (x.id === editingId ? rec : x)) : [rec, ...p]));
    resetDefaults();
    showToast(editingId ? `${schema.singular} updated` : `${schema.singular} saved`);
  };

  const duplicateCounts = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((it) => {
      const k = `${it.title.trim().toLowerCase()}|${String(it.catalogueRef || '').trim().toLowerCase()}`;
      map.set(k, (map.get(k) || 0) + 1);
    });
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) => JSON.stringify(it).toLowerCase().includes(q));
  }, [items, searchQ]);

  const exportCsvFile = () => {
    const norms = items.map((r) => normalizeCollectionRecord(r)).filter((x): x is NonNullable<typeof x> => x !== null);
    downloadText(buildCollectiblesCsv(norms, redactExport), `${schema.kind}.csv`);
  };

  const exportJsonFile = () => {
    const payload = items.map((it) => {
      if (redactExport && schema.privacyMaskField && typeof it[schema.privacyMaskField] === 'string') {
        return {...it, [schema.privacyMaskField]: maskSerialNumber(String(it[schema.privacyMaskField]))};
      }
      return it;
    });
    downloadText(JSON.stringify(payload, null, 2), `${schema.kind}.json`, 'application/json');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {schema.disclaimer && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{schema.disclaimer}</span>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">{editingId ? `Edit ${schema.singular}` : `Add ${schema.singular}`} ({schema.toolNumber})</h3>
            <div className="flex flex-wrap items-center gap-2">
              {schema.privacyMaskField && (
                <label className="flex items-center gap-1 cursor-pointer text-[11px]">
                  <input type="checkbox" checked={redactExport} onChange={(e) => setRedactExport(e.target.checked)} />
                  Redact serials on export
                </label>
              )}
              <button type="button" onClick={exportCsvFile} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1"><Download className="w-3 h-3" /> CSV</button>
              <button type="button" onClick={exportJsonFile} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">JSON</button>
            </div>
          </div>

          {err && <div className="p-2 rounded bg-rose-50 text-rose-700">{err}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="sm:col-span-2">{schema.singular} Title / Name
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`Enter ${schema.singular.toLowerCase()} name`} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
            <label>Condition (Owner-Recorded)
              <input value={condition} onChange={(e) => setCondition(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>

            {schema.fields.map((f) => (
              <label key={f.key}>{f.label}
                {f.type === 'select' ? (
                  <select value={fieldVals[f.key] || ''} onChange={(e) => setFieldVals((p) => ({...p, [f.key]: e.target.value}))} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {(f.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                ) : (
                  <input value={fieldVals[f.key] || ''} onChange={(e) => setFieldVals((p) => ({...p, [f.key]: e.target.value}))} placeholder={f.placeholder || ''} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                )}
              </label>
            ))}

            <label>Custom ID / Tag (Optional)<input value={userIdentifier} onChange={(e) => setUserIdentifier(e.target.value)} placeholder="Personal ID #001" className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Quantity<input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Owner Est. Value
              <div className="flex gap-1 mt-1">
                <input value={currency} onChange={(e) => setCurrency(e.target.value)} maxLength={4} className="w-16 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase" />
                <input type="number" step="0.01" value={estimatedValue} onChange={(e) => setEstimatedValue(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            </label>
            <label>Storage Location<input value={storageLocation} onChange={(e) => setStorageLocation(e.target.value)} placeholder="Cabinet B · Shelf 2" className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>

          {schema.componentKey === 'b12-1184' && (
            <div className="flex flex-wrap gap-4 p-2 rounded bg-slate-50 dark:bg-slate-950">
              <strong className="text-[11px]">CIB Completeness:</strong>
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={cibCart} onChange={(e) => setCibCart(e.target.checked)} /> Cart / Disc</label>
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={cibCase} onChange={(e) => setCibCase(e.target.checked)} /> Original Case / Box</label>
              <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={cibManual} onChange={(e) => setCibManual(e.target.checked)} /> Manual / Insert</label>
            </div>
          )}

          {(schema.componentKey === 'b12-1183' || schema.componentKey === 'b12-1185') && (
            <label className="block">{schema.componentKey === 'b12-1183' ? 'Component Checklist (comma-separated)' : 'Accessories Checklist (comma-separated)'}
              <input value={checklistSeed} onChange={(e) => setChecklistSeed(e.target.value)} placeholder={schema.componentKey === 'b12-1183' ? '120 wooden cubes, 5 boards, rulebook' : 'Blaster, Alternate Head, Display Stand'} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          )}

          {schema.componentKey === 'b12-1187' && (
            <div className="flex flex-wrap items-center gap-2 p-2 rounded bg-slate-50 dark:bg-slate-950">
              <label className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 cursor-pointer bg-white dark:bg-slate-900">
                <Upload className="w-3.5 h-3.5" /> Attach Receipt / Warranty Doc
                <input type="file" accept="image/*,.pdf" className="hidden" onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    const dataUrl = await readFileAsDataUrlSafe(f);
                    setDocuments((d) => [...d, {id: makeColId('wdoc'), name: f.name, dataUrl}]);
                  }
                }} />
              </label>
              {documents.map((doc) => (
                <span key={doc.id} className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 flex items-center gap-1">
                  {doc.name}
                  <button type="button" onClick={() => setDocuments((d) => d.filter((x) => x.id !== doc.id))} className="text-rose-600">×</button>
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2 items-center">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Owner notes..." className="flex-1 min-w-[180px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <label className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Photo
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setPhotoDataUrl(await readFileAsDataUrlSafe(f));
              }} />
            </label>
            <button type="button" onClick={saveItem} className="h-8 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? `Update ${schema.singular}` : `Save ${schema.singular}`}</button>
            {editingId && <button type="button" onClick={resetDefaults} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="flex justify-between items-center gap-2">
          <input type="search" value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder={`Search ${items.length} saved item(s)...`} className="w-full sm:w-80 h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <span className="font-mono text-slate-500">{filtered.length} shown</span>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
            {items.length === 0
              ? `No ${schema.singular.toLowerCase()} entries saved yet. Add your first item above.`
              : `No entries match "${searchQ}".`}
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((it) => {
            const dupKey = `${it.title.trim().toLowerCase()}|${String(it.catalogueRef || '').trim().toLowerCase()}`;
            const isDup = it.quantity > 1 || (duplicateCounts.get(dupKey) || 0) > 1;
            const isCib = Boolean(it.cibHasCartDisc && it.cibHasCase && it.cibHasManual);
            const revealed = Boolean(revealIds[it.id]);

            return (
              <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <strong className="text-sm">{it.title}</strong>
                    {it.userIdentifier && <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px]">#{it.userIdentifier}</span>}
                    {isDup && <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">Duplicate / Qty {it.quantity}</span>}
                    {schema.componentKey === 'b12-1194' && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">Owner-Entered Status</span>
                    )}
                    <div className="text-slate-500 font-mono text-[11px] mt-0.5">
                      Cond: {it.condition} · Qty: {it.quantity} · Est: {it.currency} {Number(it.estimatedValue || 0).toFixed(2)} · Loc: {it.storageLocation || 'Unassigned'}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => {
                      setEditingId(it.id);
                      setTitle(it.title);
                      setUserIdentifier(it.userIdentifier || '');
                      setCondition(it.condition);
                      setStorageLocation(it.storageLocation || '');
                      setQuantity(String(it.quantity || 1));
                      setEstimatedValue(String(it.estimatedValue ?? 0));
                      setCurrency(it.currency || 'USD');
                      setNotes(it.notes || '');
                      setPhotoDataUrl(it.photoDataUrl);
                      setDocuments(it.documents || []);
                      setCibCart(Boolean(it.cibHasCartDisc ?? true));
                      setCibCase(Boolean(it.cibHasCase ?? true));
                      setCibManual(Boolean(it.cibHasManual ?? true));
                      setChecklistSeed((it.checklist || []).map((c) => c.label).join(', '));
                      const nextVals: Record<string, string> = {};
                      schema.fields.forEach((f) => { nextVals[f.key] = String(it[f.key] ?? f.options?.[0] ?? ''); });
                      setFieldVals(nextVals);
                      setErr('');
                    }} className="text-blue-600"><Edit3 className="w-4 h-4" /></button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>

                {it.photoDataUrl && <img src={it.photoDataUrl} alt={it.title} className="w-full h-28 object-cover rounded-lg border border-slate-200 dark:border-slate-700" />}

                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {schema.fields.map((f) => {
                    const rawVal = String(it[f.key] || '');
                    const isMasked = schema.privacyMaskField === f.key && !revealed;
                    return (
                      <div key={f.key} className="flex items-center gap-1">
                        <span className="text-slate-500">{f.label}:</span>{' '}
                        <strong className="font-mono">{isMasked ? maskSerialNumber(rawVal) : (rawVal || '—')}</strong>
                        {schema.privacyMaskField === f.key && (
                          <button type="button" onClick={() => setRevealIds((r) => ({...r, [it.id]: !revealed}))} className="text-blue-600 ml-1" title="Show/Hide">
                            {revealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {schema.componentKey === 'b12-1187' && (it.documents?.length || 0) > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {it.documents!.map((doc) => (
                      <a key={doc.id} href={doc.dataUrl} download={doc.name} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-blue-600 underline text-[10px]">
                        Doc: {doc.name}
                      </a>
                    ))}
                  </div>
                )}

                {schema.componentKey === 'b12-1184' && (
                  <div className="flex flex-wrap gap-2 items-center pt-1">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${isCib ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'}`}>
                      {isCib ? 'CIB Complete' : 'Partial'}
                    </span>
                    {(['cibHasCartDisc', 'cibHasCase', 'cibHasManual'] as const).map((k) => {
                      const label = k === 'cibHasCartDisc' ? 'Cart/Disc' : k === 'cibHasCase' ? 'Case' : 'Manual';
                      const active = Boolean(it[k]);
                      return (
                        <button key={k} type="button" onClick={async () => {
                          const next = {...it, [k]: !active};
                          await dbPut('toolState', next);
                          setItems((p) => p.map((x) => (x.id === it.id ? next : x)));
                        }} className={`px-2 py-0.5 rounded border text-[10px] ${active ? 'border-emerald-500 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30' : 'border-slate-300 text-slate-400 line-through'}`}>
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {schema.componentKey === 'b12-1188' && (
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-slate-500">Fill Remaining:</span>
                    <input type="range" min={0} max={100} value={Number(it.remainingPct ?? 100)} onChange={async (e) => {
                      const pct = Number(e.target.value);
                      const next = {...it, remainingPct: pct, remainingPctDisplay: `${pct}%`};
                      await dbPut('toolState', next);
                      setItems((p) => p.map((x) => (x.id === it.id ? next : x)));
                    }} className="flex-1" />
                    <strong className="font-mono">{Number(it.remainingPct ?? 100)}%</strong>
                  </div>
                )}

                {(schema.componentKey === 'b12-1183' || schema.componentKey === 'b12-1185') && (
                  <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <div className="font-semibold text-[11px]">
                      {schema.componentKey === 'b12-1183' ? 'Component Completeness' : 'Accessories Checklist'}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(it.checklist || []).map((c) => (
                        <button key={c.id} type="button" onClick={async () => {
                          const nextList = (it.checklist || []).map((x) => (x.id === c.id ? {...x, checked: !x.checked} : x));
                          const next = {...it, checklist: nextList};
                          await dbPut('toolState', next);
                          setItems((p) => p.map((x) => (x.id === it.id ? next : x)));
                        }} className={`px-2 py-0.5 rounded border text-[10px] ${c.checked ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-rose-400 bg-rose-50 text-rose-700'}`}>
                          {c.checked ? '✓ ' : 'Missing: '}{c.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1">
                      <input value={newCheckDrafts[it.id] || ''} onChange={(e) => setNewCheckDrafts((d) => ({...d, [it.id]: e.target.value}))} placeholder="Add item/part..." className="flex-1 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                      <button type="button" onClick={async () => {
                        const lbl = (newCheckDrafts[it.id] || '').trim();
                        if (!lbl) return;
                        const next = {...it, checklist: [...(it.checklist || []), {id: makeColId('cchk'), label: lbl, checked: true}]};
                        await dbPut('toolState', next);
                        setItems((p) => p.map((x) => (x.id === it.id ? next : x)));
                        setNewCheckDrafts((d) => ({...d, [it.id]: ''}));
                      }} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700"><Plus className="w-3 h-3" /></button>
                    </div>
                  </div>
                )}

                {schema.componentKey === 'b12-1187' && (
                  <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <div className="font-semibold text-[11px]">Service History Log</div>
                    {(it.serviceLog || []).map((s) => (
                      <div key={s.id} className="font-mono text-[10px] text-slate-600 dark:text-slate-300">{s.dateYmd} — {s.note}</div>
                    ))}
                    <div className="flex gap-1">
                      <input type="date" value={serviceDrafts[it.id]?.dateYmd || todayYmd()} onChange={(e) => setServiceDrafts((d) => ({...d, [it.id]: {dateYmd: e.target.value, note: d[it.id]?.note || ''}}))} className="h-7 px-1 rounded border border-slate-300 dark:border-slate-700 font-mono text-[10px]" />
                      <input value={serviceDrafts[it.id]?.note || ''} onChange={(e) => setServiceDrafts((d) => ({...d, [it.id]: {dateYmd: d[it.id]?.dateYmd || todayYmd(), note: e.target.value}}))} placeholder="Battery / regulation / service..." className="flex-1 h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                      <button type="button" onClick={async () => {
                        const dr = serviceDrafts[it.id];
                        if (!dr?.note?.trim()) return;
                        const next = {...it, serviceLog: [{id: makeColId('wsrv'), dateYmd: dr.dateYmd || todayYmd(), note: dr.note.trim()}, ...(it.serviceLog || [])]};
                        await dbPut('toolState', next);
                        setItems((p) => p.map((x) => (x.id === it.id ? next : x)));
                        setServiceDrafts((d) => ({...d, [it.id]: {dateYmd: todayYmd(), note: ''}}));
                      }} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700">Log</button>
                    </div>
                  </div>
                )}

                {schema.componentKey === 'b12-1189' && onSendBookToReadingList && (
                  <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <button type="button" onClick={() => onSendBookToReadingList(it)} className="px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-semibold">Send to Reading List (#411)</button>
                    {onOpenTool && (
                      <>
                        <button type="button" onClick={() => onOpenTool('b5-411-reading-list')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Open Reading List (#411)</button>
                        <button type="button" onClick={() => onOpenTool('b8-716-book-reading-time-estimator')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Reading Time Estimator (#716)</button>
                      </>
                    )}
                  </div>
                )}

                {it.notes && <p className="text-slate-600 dark:text-slate-300">{it.notes}</p>}
              </div>
            );
          })}
        </div>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch12CollectiblesPartA(props: ToolComponentProps): React.ReactNode | null {
  const byKey = (key: string) => COLLECTION_CATALOGUES.find((c) => c.componentKey === key)!;
  switch (props.tool.componentKey) {
    case 'b12-1176': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1176')} />;
    case 'b12-1177': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1177')} />;
    case 'b12-1178': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1178')} />;
    case 'b12-1179': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1179')} />;
    case 'b12-1180': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1180')} />;
    case 'b12-1181': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1181')} />;
    case 'b12-1182': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1182')} />;
    case 'b12-1183': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1183')} />;
    case 'b12-1184': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1184')} />;
    case 'b12-1185': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1185')} />;
    case 'b12-1186': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1186')} />;
    case 'b12-1187': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1187')} />;
    default: return null;
  }
}
