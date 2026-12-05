import React, {useEffect, useMemo, useState} from 'react';
import {Download, Edit3, ExternalLink, Search, Trash2, Upload} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {TOOLS_BATCH_12} from '../../registry/toolsBatch12';
import {pushSharedExpense, readFileAsDataUrlSafe, todayYmd} from '../suite17-health/batch12PetEngines';
import {
  ALL_COLLECTION_KINDS,
  buildCollectiblesCsv,
  COLLECTION_CATALOGUES,
  findCollectionDuplicates,
  formatStoragePath,
  makeColId,
  normalizeCollectionRecord,
  searchStorageLocations,
  summarizeCollectionValues,
  type NormalizedCollectionRecord,
  type StorageContainerRecord,
} from './batch12CollectiblesEngines';
import {CollectibleCatalogueShell, type StoredCollectibleItem} from './batch12CollectiblesPartA';

async function loadAllNormalizedCollectibles(): Promise<NormalizedCollectionRecord[]> {
  const all = await dbGetAll<Record<string, unknown>>('toolState');
  return all
    .filter((r) => ALL_COLLECTION_KINDS.has(String(r.kind || '')))
    .map((r) => normalizeCollectionRecord(r))
    .filter((x): x is NormalizedCollectionRecord => x !== null);
}

// #1195 Collectible Acquisition Register
interface AcquisitionRecord {
  id: string;
  kind: 'b12_col_acquisition';
  itemId: string;
  itemLabel: string;
  acqType: 'Purchase' | 'Trade' | 'Gift';
  dateYmd: string;
  sellerSource: string;
  amount: number;
  currency: string;
  conditionAtAcquisition?: string;
  receiptNote: string;
  photoDataUrl?: string;
}

const AcquisitionRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [items, setItems] = useState<NormalizedCollectionRecord[]>([]);
  const [records, setRecords] = useState<AcquisitionRecord[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [itemId, setItemId] = useState('');
  const [acqType, setAcqType] = useState<'Purchase' | 'Trade' | 'Gift'>('Purchase');
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [sellerSource, setSellerSource] = useState('');
  const [amount, setAmount] = useState('45.00');
  const [currency, setCurrency] = useState('USD');
  const [conditionAtAcquisition, setConditionAtAcquisition] = useState('Near Mint / Intact');
  const [receiptNote, setReceiptNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>();

  useEffect(() => {
    loadAllNormalizedCollectibles().then((list) => {
      setItems(list);
      if (list[0]) setItemId(list[0].id);
    });
    dbGetAll<AcquisitionRecord>('toolState').then((all) => setRecords(all.filter((x) => x.kind === 'b12_col_acquisition')));
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setSellerSource('');
    setReceiptNote('');
    setPhotoDataUrl(undefined);
  };

  const saveRecord = async () => {
    const found = items.find((i) => i.id === itemId);
    const label = found ? `${found.title} (${found.categoryLabel})` : 'Unlinked Collectible';
    const rec: AcquisitionRecord = {
      id: editingId || makeColId('cacq'),
      kind: 'b12_col_acquisition',
      itemId: found?.id || '',
      itemLabel: label,
      acqType,
      dateYmd,
      sellerSource,
      amount: Number(amount) || 0,
      currency: currency.trim().toUpperCase() || 'USD',
      conditionAtAcquisition,
      receiptNote,
      photoDataUrl,
    };
    await dbPut('toolState', rec);
    setRecords((p) => (editingId ? p.map((x) => (x.id === editingId ? rec : x)) : [rec, ...p]));
    resetForm();
    showToast(editingId ? 'Acquisition updated' : 'Acquisition recorded');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Collectible Acquisition' : 'Record Collectible Acquisition'}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="sm:col-span-2">Linked Collectible ({items.length} catalogued)
              <select value={itemId} onChange={(e) => setItemId(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="">— Manual / Unlinked Item —</option>
                {items.map((i) => <option key={i.id} value={i.id}>{i.title} — {i.categoryLabel}</option>)}
              </select>
            </label>
            <label>Acquisition Type
              <select value={acqType} onChange={(e) => setAcqType(e.target.value as 'Purchase' | 'Trade' | 'Gift')} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option>Purchase</option><option>Trade</option><option>Gift</option>
              </select>
            </label>
            <label>Date<input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Seller / Trade Partner<input value={sellerSource} onChange={(e) => setSellerSource(e.target.value)} placeholder="Local shop / auction / collector" className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Price / Trade Value
              <div className="flex gap-1 mt-1">
                <input value={currency} onChange={(e) => setCurrency(e.target.value)} maxLength={4} className="w-16 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono uppercase" />
                <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            </label>
            <label className="sm:col-span-3">Condition at Acquisition<input value={conditionAtAcquisition} onChange={(e) => setConditionAtAcquisition(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={receiptNote} onChange={(e) => setReceiptNote(e.target.value)} placeholder="Receipt reference or provenance note" className="flex-1 min-w-[180px] h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <label className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Receipt Photo
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPhotoDataUrl(await readFileAsDataUrlSafe(f)); }} />
            </label>
            <button type="button" onClick={saveRecord} className="h-8 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Record' : 'Save Record'}</button>
            {editingId && <button type="button" onClick={resetForm} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        {records.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
            No acquisition records saved yet. Log purchases, trades, gifts, and receipt photos above.
          </div>
        ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {records.map((r) => (
            <div key={r.id} className="p-3 space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold mr-2">{r.acqType}</span>
                  <strong>{r.itemLabel}</strong>
                  <div className="text-slate-500 font-mono">{r.dateYmd} · {r.currency} {r.amount.toFixed(2)} · {r.sellerSource || '—'} · Cond: {r.conditionAtAcquisition || '—'} {r.receiptNote ? `(${r.receiptNote})` : ''}</div>
                </div>
                <div className="flex gap-2 items-center">
                  {r.acqType === 'Purchase' && r.amount > 0 && (
                    <button type="button" onClick={async () => {
                      await pushSharedExpense({description: `Collectible: ${r.itemLabel}${r.sellerSource ? ` (${r.sellerSource})` : ''}`, category: 'Collectibles', amount: r.amount, dateYmd: r.dateYmd});
                      showToast('Pushed to Expense Logbook (#448)');
                    }} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Push to Expenses (#448)</button>
                  )}
                  <button type="button" onClick={() => {
                    setEditingId(r.id); setItemId(r.itemId); setAcqType(r.acqType); setDateYmd(r.dateYmd);
                    setSellerSource(r.sellerSource); setAmount(String(r.amount)); setCurrency(r.currency);
                    setConditionAtAcquisition(r.conditionAtAcquisition || ''); setReceiptNote(r.receiptNote); setPhotoDataUrl(r.photoDataUrl);
                  }} className="text-blue-600"><Edit3 className="w-4 h-4" /></button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setRecords((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
              {r.photoDataUrl && <img src={r.photoDataUrl} alt={r.itemLabel} className="h-20 rounded border" />}
            </div>
          ))}
        </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1196 Collectible Condition History
interface ConditionHistoryEntry {
  id: string;
  kind: 'b12_col_cond_hist';
  itemId: string;
  itemLabel: string;
  dateYmd: string;
  conditionGrade: string;
  damageDescription?: string;
  restorationNote: string;
  beforePhotoUrl?: string;
  afterPhotoUrl?: string;
}

const ConditionHistoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<NormalizedCollectionRecord[]>([]);
  const [entries, setEntries] = useState<ConditionHistoryEntry[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [itemId, setItemId] = useState('');
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [conditionGrade, setConditionGrade] = useState('Owner Inspect: Clean / Intact');
  const [damageDescription, setDamageDescription] = useState('');
  const [restorationNote, setRestorationNote] = useState('');
  const [beforePhotoUrl, setBeforePhotoUrl] = useState<string | undefined>();
  const [afterPhotoUrl, setAfterPhotoUrl] = useState<string | undefined>();

  useEffect(() => {
    loadAllNormalizedCollectibles().then((list) => {
      setItems(list);
      if (list[0]) setItemId(list[0].id);
    });
    dbGetAll<ConditionHistoryEntry>('toolState').then((all) => setEntries(all.filter((x) => x.kind === 'b12_col_cond_hist')));
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setDamageDescription('');
    setRestorationNote('');
    setBeforePhotoUrl(undefined);
    setAfterPhotoUrl(undefined);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
          Condition Log Notice: Owner inspection notes and photos only — never a substitute for certified professional grading or conservation appraisal.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select value={itemId} onChange={(e) => setItemId(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">— Select Catalogued Item —</option>
              {items.map((i) => <option key={i.id} value={i.id}>{i.title} ({i.categoryLabel})</option>)}
            </select>
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={conditionGrade} onChange={(e) => setConditionGrade(e.target.value)} placeholder="Owner condition state" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <input value={damageDescription} onChange={(e) => setDamageDescription(e.target.value)} placeholder="Observed wear / damage description (spine crease, toning, scuff)" className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={restorationNote} onChange={(e) => setRestorationNote(e.target.value)} placeholder="Preservation / cleaning / re-sleeving action taken" className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-2 items-center">
            <label className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Before Photo
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setBeforePhotoUrl(await readFileAsDataUrlSafe(f)); }} />
            </label>
            <label className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> After Photo
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setAfterPhotoUrl(await readFileAsDataUrlSafe(f)); }} />
            </label>
            <button type="button" onClick={async () => {
              const found = items.find((i) => i.id === itemId);
              const rec: ConditionHistoryEntry = {
                id: editingId || makeColId('chist'), kind: 'b12_col_cond_hist', itemId,
                itemLabel: found ? `${found.title} (${found.categoryLabel})` : 'Unlinked Collectible',
                dateYmd, conditionGrade, damageDescription, restorationNote, beforePhotoUrl, afterPhotoUrl,
              };
              await dbPut('toolState', rec);
              setEntries((p) => (editingId ? p.map((x) => (x.id === editingId ? rec : x)) : [rec, ...p]));
              resetForm();
            }} className="h-8 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Condition Log' : 'Add Condition Log'}</button>
            {editingId && <button type="button" onClick={resetForm} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        {entries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-slate-500">
            No condition history logs recorded yet. Document owner condition notes, wear, and preservation photos above.
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {entries.map((en) => (
            <div key={en.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between">
                <strong>{en.itemLabel}</strong>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => {
                    setEditingId(en.id); setItemId(en.itemId); setDateYmd(en.dateYmd);
                    setConditionGrade(en.conditionGrade); setDamageDescription(en.damageDescription || '');
                    setRestorationNote(en.restorationNote); setBeforePhotoUrl(en.beforePhotoUrl); setAfterPhotoUrl(en.afterPhotoUrl);
                  }} className="text-blue-600"><Edit3 className="w-3.5 h-3.5" /></button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', en.id); setEntries((p) => p.filter((x) => x.id !== en.id)); }} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div className="font-mono text-slate-500">{en.dateYmd} · {en.conditionGrade}</div>
              {en.damageDescription && <div className="text-amber-700 dark:text-amber-300">Observed Wear: {en.damageDescription}</div>}
              {en.restorationNote && <p>{en.restorationNote}</p>}
              {(en.beforePhotoUrl || en.afterPhotoUrl) && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="space-y-1"><div className="text-[10px] font-semibold uppercase text-slate-500">Before</div>{en.beforePhotoUrl ? <img src={en.beforePhotoUrl} alt="Before" className="h-28 w-full object-cover rounded border" /> : <div className="h-28 rounded border border-dashed flex items-center justify-center text-slate-400">None</div>}</div>
                  <div className="space-y-1"><div className="text-[10px] font-semibold uppercase text-slate-500">After</div>{en.afterPhotoUrl ? <img src={en.afterPhotoUrl} alt="After" className="h-28 w-full object-cover rounded border" /> : <div className="h-28 rounded border border-dashed flex items-center justify-center text-slate-400">None</div>}</div>
                </div>
              )}
            </div>
          ))}
        </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1197 Collectible Storage Location Map
const StorageLocationMapTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [containers, setContainers] = useState<StorageContainerRecord[]>([]);
  const [items, setItems] = useState<NormalizedCollectionRecord[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [room, setRoom] = useState('Study');
  const [cabinet, setCabinet] = useState('Display Case A');
  const [shelf, setShelf] = useState('Shelf 2');
  const [boxDrawer, setBoxDrawer] = useState('Archival Box 1');
  const [position, setPosition] = useState('Front Slot');
  const [searchQ, setSearchQ] = useState('');
  const [assignItemId, setAssignItemId] = useState('');

  useEffect(() => {
    dbGetAll<StorageContainerRecord>('toolState').then((all) => setContainers(all.filter((x) => x.kind === 'b12_col_storage')));
    loadAllNormalizedCollectibles().then((list) => {
      setItems(list);
      if (list[0]) setAssignItemId(list[0].id);
    });
  }, []);

  const searchResults = useMemo(() => searchStorageLocations(containers, items, searchQ), [containers, items, searchQ]);

  const assignToContainer = async (c: StorageContainerRecord) => {
    if (!assignItemId || c.assignedItemIds.includes(assignItemId)) return;
    const next: StorageContainerRecord = {...c, assignedItemIds: [...c.assignedItemIds, assignItemId]};
    await dbPut('toolState', next);
    setContainers((p) => p.map((x) => (x.id === c.id ? next : x)));
  };

  const unassignFromContainer = async (c: StorageContainerRecord, idToRemove: string) => {
    const next: StorageContainerRecord = {...c, assignedItemIds: c.assignedItemIds.filter((id) => id !== idToRemove)};
    await dbPut('toolState', next);
    setContainers((p) => p.map((x) => (x.id === c.id ? next : x)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Hierarchical Storage Container' : 'Create Hierarchical Storage Container'}</h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <label>Room<input value={room} onChange={(e) => setRoom(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Cabinet / Rack<input value={cabinet} onChange={(e) => setCabinet(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Shelf<input value={shelf} onChange={(e) => setShelf(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Box / Drawer<input value={boxDrawer} onChange={(e) => setBoxDrawer(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Position<input value={position} onChange={(e) => setPosition(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={async () => {
              const existing = editingId ? containers.find((x) => x.id === editingId) : undefined;
              const c: StorageContainerRecord = {
                id: editingId || makeColId('cstor'),
                kind: 'b12_col_storage',
                room, cabinet, shelf, boxDrawer, position,
                assignedItemIds: existing?.assignedItemIds || [],
                notes: existing?.notes || '',
              };
              await dbPut('toolState', c);
              setContainers((p) => (editingId ? p.map((x) => (x.id === editingId ? c : x)) : [c, ...p]));
              setEditingId(null);
            }} className="h-8 px-4 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Location Path' : 'Add Location Path'}</button>
            {editingId && <button type="button" onClick={() => setEditingId(null)} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <h3 className="font-bold text-sm">Assign Item to Storage Container</h3>
            <select value={assignItemId} onChange={(e) => setAssignItemId(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {items.map((i) => <option key={i.id} value={i.id}>{i.title} ({i.categoryLabel})</option>)}
            </select>
          </div>
          {containers.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-slate-500">
              No storage containers defined yet. Add a Room/Cabinet/Shelf path above.
            </div>
          ) : (
            <div className="space-y-2">
              {containers.map((c) => (
                <div key={c.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 space-y-1.5">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <div className="font-semibold">{formatStoragePath(c)}</div>
                      <div className="text-[11px] text-slate-500">{c.assignedItemIds.length} assigned item(s)</div>
                    </div>
                    <div className="flex gap-2 items-center">
                      <button type="button" disabled={!assignItemId} onClick={() => assignToContainer(c)} className="px-2.5 py-1 rounded bg-blue-600 text-white disabled:opacity-40">Assign Selected</button>
                      <button type="button" onClick={() => {
                        setEditingId(c.id); setRoom(c.room); setCabinet(c.cabinet); setShelf(c.shelf); setBoxDrawer(c.boxDrawer); setPosition(c.position);
                      }} className="text-blue-600"><Edit3 className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={async () => { await dbDelete('toolState', c.id); setContainers((p) => p.filter((x) => x.id !== c.id)); }} className="text-rose-600">Del</button>
                    </div>
                  </div>
                  {c.assignedItemIds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {c.assignedItemIds.map((aid) => {
                        const found = items.find((i) => i.id === aid);
                        return (
                          <span key={aid} className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 inline-flex items-center gap-1">
                            {found?.title || aid}
                            <button type="button" onClick={() => unassignFromContainer(c, aid)} className="text-rose-600" title="Unassign">×</button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400" />
            <input value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="Search any collectible to inspect full storage path..." className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {searchResults.map(({item, path}) => (
              <div key={item.id} className="py-2 flex justify-between items-center gap-2">
                <span><strong>{item.title}</strong> ({item.categoryLabel})</span>
                <span className="font-mono text-blue-600">{path}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1198 Collection Value Record
interface AppraisalSnapshot {
  id: string;
  kind: 'b12_col_value_snap';
  itemId?: string;
  label: string;
  dateYmd: string;
  currency: string;
  amount: number;
  sourceNote: string;
  notes?: string;
}

const CollectionValueRecordTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<NormalizedCollectionRecord[]>([]);
  const [snapshots, setSnapshots] = useState<AppraisalSnapshot[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [itemId, setItemId] = useState('');
  const [label, setLabel] = useState('');
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [currency, setCurrency] = useState('USD');
  const [amount, setAmount] = useState('0');
  const [sourceNote, setSourceNote] = useState('Owner appraisal estimate');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    loadAllNormalizedCollectibles().then(setItems);
    dbGetAll<AppraisalSnapshot>('toolState').then((all) => setSnapshots(all.filter((x) => x.kind === 'b12_col_value_snap')));
  }, []);

  const itemSummary = useMemo(() => summarizeCollectionValues(
    items.map((i) => ({currency: i.currency, amount: i.estimatedValue, quantity: i.quantity, categoryLabel: i.categoryLabel}))
  ), [items]);

  const resetForm = () => {
    setEditingId(null);
    setItemId('');
    setLabel('');
    setNotes('');
    setErr('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
          Valuation Disclaimer: Owner-entered estimates only — no live market pricing lookup, auction feed, or automated appraisals. Distinct currencies are summed strictly separately.
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
          {itemSummary.byCurrency.length === 0 ? (
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">No valued items recorded yet.</div>
          ) : itemSummary.byCurrency.map((row) => (
            <div key={row.currency} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-slate-500">Catalogued Total ({row.currency})</div>
              <div className="text-xl font-bold mt-1">{row.currency} {row.total}</div>
              <div className="text-[11px] text-slate-500">{row.itemCount} unit(s)</div>
            </div>
          ))}
        </div>

        {itemSummary.byCategoryAndCurrency.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Breakdown by Collection Category</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono">
              {itemSummary.byCategoryAndCurrency.map((c, idx) => (
                <div key={idx} className="p-2 rounded bg-slate-50 dark:bg-slate-950 flex justify-between">
                  <span>{c.categoryLabel} ({c.count})</span>
                  <strong>{c.currency} {c.total}</strong>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <h3 className="font-bold text-sm">{editingId ? 'Edit Manual Appraisal Snapshot' : 'Log Manual Appraisal / Insurance Snapshot'}</h3>
          {err && <div className="p-2 rounded bg-rose-50 text-rose-700">{err}</div>}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select value={itemId} onChange={(e) => {
              setItemId(e.target.value);
              const f = items.find((x) => x.id === e.target.value);
              if (f && !label.trim()) setLabel(f.title);
            }} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">— Lot / General Collection —</option>
              {items.map((i) => <option key={i.id} value={i.id}>{i.title} ({i.categoryLabel})</option>)}
            </select>
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Lot / Collection name" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="flex gap-1">
              <input value={currency} onChange={(e) => setCurrency(e.target.value)} maxLength={4} className="w-16 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono uppercase" />
              <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 font-mono" />
            </div>
            <input value={sourceNote} onChange={(e) => setSourceNote(e.target.value)} placeholder="Appraisal source note" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Insurance / condition remarks..." className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1.5">
              <button type="button" onClick={async () => {
                if (!label.trim()) { setErr('Please enter a Snapshot Label.'); return; }
                setErr('');
                const snap: AppraisalSnapshot = {id: editingId || makeColId('cval'), kind: 'b12_col_value_snap', itemId: itemId || undefined, label: label.trim(), dateYmd, currency: currency.trim().toUpperCase() || 'USD', amount: Number(amount) || 0, sourceNote, notes};
                await dbPut('toolState', snap);
                setSnapshots((p) => (editingId ? p.map((x) => (x.id === editingId ? snap : x)) : [snap, ...p]));
                resetForm();
              }} className="flex-1 h-8 px-3 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update' : 'Save Snapshot'}</button>
              {editingId && <button type="button" onClick={resetForm} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700">Cancel</button>}
            </div>
          </div>
          {snapshots.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-slate-500">
              No manual appraisal snapshots logged yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {snapshots.map((s) => (
                <div key={s.id} className="py-2 flex justify-between items-center gap-2">
                  <div>
                    <span><strong>{s.label}</strong> · <span className="font-mono">{s.dateYmd} · {s.currency} {s.amount.toFixed(2)}</span> ({s.sourceNote})</span>
                    {s.notes && <div className="text-slate-500">{s.notes}</div>}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => {
                      setEditingId(s.id); setItemId(s.itemId || ''); setLabel(s.label); setDateYmd(s.dateYmd);
                      setCurrency(s.currency); setAmount(String(s.amount)); setSourceNote(s.sourceNote); setNotes(s.notes || ''); setErr('');
                    }} className="text-blue-600">Edit</button>
                    <button type="button" onClick={async () => { await dbDelete('toolState', s.id); setSnapshots((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-600">Del</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #1199 Collection Duplicate Finder
interface DupReviewRecord {
  id: string;
  kind: 'b12_col_dup_review';
  clusterKey: string;
  decision: 'Pending' | 'Confirmed Duplicate' | 'Marked Distinct';
}

const DuplicateFinderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<NormalizedCollectionRecord[]>([]);
  const [reviews, setReviews] = useState<Record<string, DupReviewRecord>>({});

  useEffect(() => {
    loadAllNormalizedCollectibles().then(setItems);
    dbGetAll<DupReviewRecord>('toolState').then((all) => {
      const m: Record<string, DupReviewRecord> = {};
      all.filter((x) => x.kind === 'b12_col_dup_review').forEach((r) => { m[r.clusterKey] = r; });
      setReviews(m);
    });
  }, []);

  const clusters = useMemo(() => findCollectionDuplicates(items), [items]);

  const setDecision = async (clusterKey: string, decision: DupReviewRecord['decision']) => {
    const rec: DupReviewRecord = {id: reviews[clusterKey]?.id || makeColId('drev'), kind: 'b12_col_dup_review', clusterKey, decision};
    await dbPut('toolState', rec);
    setReviews((p) => ({...p, [clusterKey]: rec}));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          Non-Destructive Duplicate Audit: Scans all 19 collection catalogues ({items.length} entries) for matching titles/references/editions or quantity &gt; 1. Records are never auto-deleted.
        </div>
        {clusters.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-slate-500">
            No duplicate entries or multi-copy quantities detected across your saved catalogues.
          </div>
        ) : (
          <div className="space-y-3">
            {clusters.map((cl) => {
              const decision = reviews[cl.clusterKey]?.decision || 'Pending';
              return (
                <div key={cl.clusterKey} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold mr-2">{cl.reason}</span>
                      <strong className="text-sm">{cl.displayName}</strong> · <span className="text-slate-500">{cl.categoryLabel}</span>
                    </div>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => setDecision(cl.clusterKey, 'Confirmed Duplicate')} className={`px-2.5 py-1 rounded border text-[11px] ${decision === 'Confirmed Duplicate' ? 'bg-amber-600 text-white border-amber-600' : 'border-slate-300 dark:border-slate-700'}`}>Confirmed Duplicate</button>
                      <button type="button" onClick={() => setDecision(cl.clusterKey, 'Marked Distinct')} className={`px-2.5 py-1 rounded border text-[11px] ${decision === 'Marked Distinct' ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-300 dark:border-slate-700'}`}>Marked Distinct</button>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
                    {cl.items.map((it) => (
                      <div key={it.id} className="py-1 flex justify-between">
                        <span>{it.title} {it.catalogueRef ? `[${it.catalogueRef}]` : ''} · Cond: {it.condition}</span>
                        <span>Qty: {it.quantity} · Loc: {it.storageLocation || 'Unassigned'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// #1200 Personal Collections Dashboard
const PersonalCollectionsDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [items, setItems] = useState<NormalizedCollectionRecord[]>([]);
  const [storageCount, setStorageCount] = useState(0);
  const [acqCount, setAcqCount] = useState(0);
  const [condHistCount, setCondHistCount] = useState(0);
  const [valueSnapCount, setValueSnapCount] = useState(0);

  useEffect(() => {
    loadAllNormalizedCollectibles().then(setItems);
    dbGetAll<{kind?: string}>('toolState').then((all) => {
      setStorageCount(all.filter((x) => x.kind === 'b12_col_storage').length);
      setAcqCount(all.filter((x) => x.kind === 'b12_col_acquisition').length);
      setCondHistCount(all.filter((x) => x.kind === 'b12_col_cond_hist').length);
      setValueSnapCount(all.filter((x) => x.kind === 'b12_col_value_snap').length);
    });
  }, []);

  const dups = useMemo(() => findCollectionDuplicates(items), [items]);
  const vals = useMemo(() => summarizeCollectionValues(
    items.map((i) => ({currency: i.currency, amount: i.estimatedValue, quantity: i.quantity, categoryLabel: i.categoryLabel}))
  ), [items]);

  const countsByKind = useMemo(() => {
    const m = new Map<string, number>();
    items.forEach((i) => m.set(i.kind, (m.get(i.kind) || 0) + 1));
    return m;
  }, [items]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono">
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Catalogued Entries</div><div className="text-2xl font-bold mt-1">{items.length}</div></div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Duplicate Alerts</div><div className="text-2xl font-bold mt-1">{dups.length}</div></div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Storage / Acquisitions</div><div className="text-xl font-bold mt-1">{storageCount} / {acqCount}</div></div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"><div className="text-slate-500">Condition History</div><div className="text-2xl font-bold mt-1">{condHistCount}</div></div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="text-slate-500">Owner Est. ({valueSnapCount} snaps)</div>
            <div className="text-sm font-bold mt-1">{vals.byCurrency.map((v) => `${v.currency} ${v.total}`).join(' · ') || '—'}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => downloadText(buildCollectiblesCsv(items, true), 'all-collections-redacted.csv')} className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Full Backup CSV</button>
          <button type="button" onClick={() => downloadText(JSON.stringify(items.map((i) => i.raw), null, 2), 'all-collections-backup.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Full JSON Backup</button>
          {onOpenTool && (
            <>
              <button type="button" onClick={() => onOpenTool('b12-1195-collectible-acquisition-register')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Acquisitions (#1195)</button>
              <button type="button" onClick={() => onOpenTool('b12-1196-collectible-condition-history')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Condition History (#1196)</button>
              <button type="button" onClick={() => onOpenTool('b12-1197-collectible-storage-location-map')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Storage Map (#1197)</button>
              <button type="button" onClick={() => onOpenTool('b12-1198-collection-value-record')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Value Record (#1198)</button>
              <button type="button" onClick={() => onOpenTool('b12-1199-collection-duplicate-finder')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Duplicate Finder (#1199)</button>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {COLLECTION_CATALOGUES.map((c) => {
            const targetId = TOOLS_BATCH_12.find((t) => t.componentKey === c.componentKey)?.id || '';
            return (
            <button key={c.componentKey} type="button" onClick={() => onOpenTool && targetId && onOpenTool(targetId)} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 flex justify-between items-center text-left">
              <div>
                <div className="font-semibold">{c.label}</div>
                <div className="text-[11px] text-slate-500 font-mono">{c.toolNumber}</div>
              </div>
              <div className="flex items-center gap-2 font-mono font-bold text-blue-600">
                <span>{countsByKind.get(c.kind) || 0}</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              </div>
            </button>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch12CollectiblesPartB(props: ToolComponentProps): React.ReactNode | null {
  const {showToast} = useApp();
  const byKey = (key: string) => COLLECTION_CATALOGUES.find((c) => c.componentKey === key)!;

  const sendBookToReadingList = async (it: StoredCollectibleItem) => {
    await dbPut('notes', {
      id: makeColId('rd'),
      kind: 'reading_item',
      title: it.title,
      author: String(it.author || ''),
      sourceUrl: '',
      mediaType: 'Book',
      priority: 'Medium',
      status: 'Queued',
      progressPct: 0,
      notes: `From Book Ownership Catalogue (#1189)${it.catalogueRef ? ` · ISBN: ${String(it.catalogueRef)}` : ''}`,
    });
    showToast('Added to Reading List (#411)');
  };

  switch (props.tool.componentKey) {
    case 'b12-1188': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1188')} />;
    case 'b12-1189': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1189')} onSendBookToReadingList={sendBookToReadingList} onOpenTool={props.onOpenTool} />;
    case 'b12-1190': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1190')} />;
    case 'b12-1191': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1191')} />;
    case 'b12-1192': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1192')} />;
    case 'b12-1193': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1193')} />;
    case 'b12-1194': return <CollectibleCatalogueShell {...props} schema={byKey('b12-1194')} />;
    case 'b12-1195': return <AcquisitionRegisterTool {...props} />;
    case 'b12-1196': return <ConditionHistoryTool {...props} />;
    case 'b12-1197': return <StorageLocationMapTool {...props} />;
    case 'b12-1198': return <CollectionValueRecordTool {...props} />;
    case 'b12-1199': return <DuplicateFinderTool {...props} />;
    case 'b12-1200': return <PersonalCollectionsDashboardTool {...props} />;
    default: return null;
  }
}
