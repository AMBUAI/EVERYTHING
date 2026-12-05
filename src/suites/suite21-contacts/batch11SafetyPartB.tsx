import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbGetAll, dbGetById, dbPut, encryptJsonWithPassphrase} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyseSupplyInventory,
  exportSafetyPackPdf,
  isVerificationStale,
  sanitizeTelHref,
  type SupplyItem,
} from './batch11SafetyEngines';
import {PreparednessChecklistTool} from './batch11SafetyPartA';

function cryptoHex(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

// #1092 Emergency Supply Inventory
const EmergencySupplyInventoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<SupplyItem[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Water & Food');
  const [qty, setQty] = useState(6);
  const [minTarget, setMinTarget] = useState(12);
  const [expiryYmd, setExpiryYmd] = useState('2027-12-31');
  const [location, setLocation] = useState('Pantry Shelf');

  useEffect(() => {
    dbGetById<{items?: SupplyItem[]}>('toolState', 'b11_supply_inv').then((s) => {
      if (s?.items) setItems(s.items);
    });
  }, []);

  const persist = async (next: SupplyItem[]) => {
    setItems(next);
    await dbPut('toolState', {id: 'b11_supply_inv', kind: 'b11_supply_inv', items: next});
  };

  const loadStarter = () => {
    persist([
      {id: `sup_${cryptoHex()}`, name: 'Potable Drinking Water (1L Bottles)', category: 'Water & Food', qty: 12, minTarget: 18, expiryYmd: '2027-08-01', location: 'Utility Closet'},
      {id: `sup_${cryptoHex()}`, name: 'Non-perishable Canned Meals', category: 'Water & Food', qty: 8, minTarget: 8, expiryYmd: '2028-04-01', location: 'Pantry'},
      {id: `sup_${cryptoHex()}`, name: 'AA / AAA Alkaline Batteries (Pack)', category: 'Power', qty: 1, minTarget: 2, expiryYmd: '2029-01-01', location: 'Drawer'},
      {id: `sup_${cryptoHex()}`, name: 'N95 / FFP2 Dust Masks', category: 'Safety', qty: 4, minTarget: 4, expiryYmd: '2026-01-01', location: 'Grab Bag'},
    ]);
  };

  const summary = useMemo(() => analyseSupplyInventory(items), [items]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Total SKUs</div><div className="text-lg font-bold">{summary.totalItems}</div></div>
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-3"><div className="text-emerald-700 dark:text-emerald-300">Healthy</div><div className="text-lg font-bold">{summary.healthyCount}</div></div>
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3"><div className="text-amber-700 dark:text-amber-300">Low / Missing</div><div className="text-lg font-bold">{summary.lowStock.length + summary.missing.length}</div></div>
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3"><div className="text-rose-700 dark:text-rose-300">Expired</div><div className="text-lg font-bold">{summary.expired.length}</div></div>
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3"><div className="text-amber-700 dark:text-amber-300">Expiring &lt;=30d</div><div className="text-lg font-bold">{summary.expiringSoon.length}</div></div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Supply item name" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" min={0} value={qty} onChange={(e) => setQty(Number(e.target.value))} placeholder="Qty" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="number" min={1} value={minTarget} onChange={(e) => setMinTarget(Number(e.target.value))} placeholder="Min Target" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Storage Location" className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={() => {
              if (!name.trim()) return;
              persist([{id: `sup_${cryptoHex()}`, name: name.trim(), category, qty, minTarget, expiryYmd, location}, ...items]);
              setName('');
            }}
            className="sm:col-span-2 h-8 px-3 rounded bg-blue-600 text-white font-semibold"
          >
            Add Supply
          </button>
          <button type="button" onClick={loadStarter} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Load Starter Bundle</button>
          <button type="button" onClick={() => downloadText(JSON.stringify(items, null, 2), 'emergency-supplies.json', 'application/json')} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {items.length === 0 ? <div className="text-slate-500">No emergency supplies recorded.</div> : items.map((item) => (
            <div key={item.id} className="py-2 flex flex-wrap justify-between items-center gap-2 font-mono">
              <div>
                <strong className="font-sans">{item.name}</strong> [{item.category}] · Qty: <strong>{item.qty}</strong>/{item.minTarget} · Loc: {item.location} · Exp: {item.expiryYmd}
                {summary.expired.includes(item) && <span className="ml-2 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-sans font-bold text-[10px]">EXPIRED</span>}
                {(summary.lowStock.includes(item) || summary.missing.includes(item)) && <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-sans font-bold text-[10px]">SHORTAGE</span>}
              </div>
              <div className="flex gap-2 font-sans">
                <button type="button" onClick={() => persist(items.map((x) => (x.id === item.id ? {...x, qty: x.qty + 1} : x)))} className="px-2 py-0.5 rounded border border-slate-300">+1</button>
                <button type="button" onClick={() => persist(items.map((x) => (x.id === item.id ? {...x, qty: Math.max(0, x.qty - 1)} : x)))} className="px-2 py-0.5 rounded border border-slate-300">-1</button>
                <button type="button" onClick={() => persist(items.filter((x) => x.id !== item.id))} className="text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1093 Personal Safety Incident Log
interface SafetyIncident {
  id: string;
  occurredAt: string;
  category: string;
  location: string;
  summary: string;
  followUp: string;
}

const PersonalSafetyIncidentLogTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [incidents, setIncidents] = useState<SafetyIncident[]>([]);
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [category, setCategory] = useState('Near Miss / Hazard');
  const [location, setLocation] = useState('');
  const [summary, setSummary] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    dbGetById<{items?: SafetyIncident[]}>('toolState', 'b11_safety_incident').then((s) => {
      if (s?.items) setIncidents(s.items);
    });
  }, []);

  const persist = async (next: SafetyIncident[]) => {
    setIncidents(next);
    await dbPut('toolState', {id: 'b11_safety_incident', kind: 'b11_safety_incident', items: next});
  };

  const exportEncrypted = async () => {
    if (passphrase.length < 6) {
      setNotice('Use a passphrase of at least 6 characters for encrypted export.');
      return;
    }
    const enc = await encryptJsonWithPassphrase(incidents, passphrase);
    downloadText(enc, 'safety-incident-log.enc.json', 'application/json');
    setNotice('Exported AES-256-GCM encrypted incident log.');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Strictly local personal incident journal stored in browser IndexedDB with zero remote upload and AES-256-GCM encrypted export.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="datetime-local" value={occurredAt} onChange={(e) => setOccurredAt(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Type" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={2} placeholder="Factual incident notes & witnesses..." className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={followUp} onChange={(e) => setFollowUp(e.target.value)} placeholder="Follow-up action / reference number" className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-2 items-center pt-1">
            <button
              type="button"
              onClick={() => {
                if (!summary.trim()) return;
                persist([{id: `inc_${cryptoHex()}`, occurredAt, category, location, summary: summary.trim(), followUp: followUp.trim()}, ...incidents]);
                setSummary(''); setFollowUp('');
              }}
              className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
            >
              Log Locally
            </button>
            <input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder="Passphrase for encrypted export" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={exportEncrypted} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Export Encrypted Log</button>
            {notice && <span className="text-emerald-600 font-semibold">{notice}</span>}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {incidents.length === 0 ? <div className="text-slate-500">No private incident records stored.</div> : incidents.map((i) => (
            <div key={i.id} className="py-2 flex justify-between gap-2">
              <div>
                <strong>{i.category}</strong> · <span className="font-mono">{i.occurredAt.replace('T', ' ')}</span> · {i.location}
                <div>{i.summary}</div>
                {i.followUp && <div className="text-slate-500">Follow-up: {i.followUp}</div>}
              </div>
              <button type="button" onClick={() => persist(incidents.filter((x) => x.id !== i.id))} className="text-rose-600">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1094 Lost Item Report Builder
const LostItemReportBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('Wallet / ID / Bag');
  const [lastSeenPlace, setLastSeenPlace] = useState('');
  const [lastSeenDate, setLastSeenDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [marks, setMarks] = useState('');
  const [ownerContact, setOwnerContact] = useState('');
  const [imageName, setImageName] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');

  const reportText = `LOST ITEM REPORT (OFFLINE HANDOFF SHEET)\nItem: ${itemName || '[Item]'}\nCategory: ${category}\nLast Seen: ${lastSeenPlace || '[Location]'} on ${lastSeenDate}\nDistinguishing Marks: ${marks || 'None specified'}\nSupporting Image: ${imageName || 'None attached'}\nOwner Contact: ${ownerContact || '[Contact]'}\nNote: Compiled locally for submission to venues, transit offices, or police.`;

  const exportPdf = async () => {
    const bytes = await exportSafetyPackPdf('LOST ITEM REPORT', [
      {heading: 'Item Details', lines: [`Item: ${itemName || 'Unspecified'}`, `Category: ${category}`, `Distinguishing Features: ${marks || 'None listed'}`, `Supporting Photo Ref: ${imageName || 'None attached'}`]},
      {heading: 'Last Seen', lines: [`Location: ${lastSeenPlace || 'Unspecified'}`, `Date: ${lastSeenDate}`]},
      {heading: 'Contact Details', lines: [ownerContact || 'Not provided']},
    ]);
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'lost-item-report.pdf');
  };

  const handleImage = (f: File) => {
    setImageName(f.name);
    const r = new FileReader();
    r.onload = () => {
      if (typeof r.result === 'string') setImageDataUrl(r.result);
    };
    r.readAsDataURL(f);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={reportText} explanation="Creates a structured lost-property PDF or text report for manual submission to venues, transit agencies, or authorities. Supporting images stay strictly on your device.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Item Name / Model" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={lastSeenPlace} onChange={(e) => setLastSeenPlace(e.target.value)} placeholder="Last Seen Location / Transit Line" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={lastSeenDate} onChange={(e) => setLastSeenDate(e.target.value)} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <textarea value={marks} onChange={(e) => setMarks(e.target.value)} rows={2} placeholder="Colour, stickers, serial suffix, contents..." className="sm:col-span-2 p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={ownerContact} onChange={(e) => setOwnerContact(e.target.value)} placeholder="Owner contact info (phone / email)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex items-center gap-2">
            <label className="px-3 py-2 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">
              Supporting Image (Optional)
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImage(f); }} />
            </label>
            {imageDataUrl && <button type="button" onClick={() => { setImageDataUrl(''); setImageName(''); }} className="text-rose-600">Remove</button>}
          </div>
          {imageDataUrl && <img src={imageDataUrl} alt="Lost item reference" className="sm:col-span-2 h-28 rounded border border-slate-200 dark:border-slate-800 object-contain" />}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Download PDF Report</button>
          <button type="button" onClick={() => downloadText(reportText, 'lost-item-report.txt')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Download TXT</button>
        </div>
      </div>
    </ToolShell>
  );
};

// #1095 Found Item Register
interface FoundItemEntry {
  id: string;
  itemDesc: string;
  condition?: string;
  foundWhere: string;
  foundDate: string;
  storageLoc: string;
  status: 'Holding' | 'Handed to Authority' | 'Returned';
  claimantPrivateNote: string;
}

const FoundItemRegisterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<FoundItemEntry[]>([]);
  const [itemDesc, setItemDesc] = useState('');
  const [condition, setCondition] = useState('Intact / Good');
  const [foundWhere, setFoundWhere] = useState('');
  const [storageLoc, setStorageLoc] = useState('Front Desk');
  const [claimantPrivateNote, setClaimantPrivateNote] = useState('');
  const [revealClaimant, setRevealClaimant] = useState(false);

  useEffect(() => {
    dbGetById<{items?: FoundItemEntry[]}>('toolState', 'b11_found_item').then((s) => {
      if (s?.items) setItems(s.items);
    });
  }, []);

  const persist = async (next: FoundItemEntry[]) => {
    setItems(next);
    await dbPut('toolState', {id: 'b11_found_item', kind: 'b11_found_item', items: next});
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Local found-property register that masks claimant personal details in summary lists unless explicitly revealed.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={itemDesc} onChange={(e) => setItemDesc(e.target.value)} placeholder="Found item description" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={condition} onChange={(e) => setCondition(e.target.value)} placeholder="Condition (e.g. Good, Scratched)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={foundWhere} onChange={(e) => setFoundWhere(e.target.value)} placeholder="Found location" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={storageLoc} onChange={(e) => setStorageLoc(e.target.value)} placeholder="Custody / Storage box" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={claimantPrivateNote} onChange={(e) => setClaimantPrivateNote(e.target.value)} placeholder="Claimant contact (masked)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button
            type="button"
            onClick={() => {
              if (!itemDesc.trim()) return;
              persist([{id: `fnd_${cryptoHex()}`, itemDesc: itemDesc.trim(), condition: condition.trim() || 'Intact', foundWhere, foundDate: new Date().toISOString().slice(0, 10), storageLoc, status: 'Holding', claimantPrivateNote}, ...items]);
              setItemDesc(''); setFoundWhere(''); setClaimantPrivateNote('');
            }}
            className="sm:col-span-5 h-9 px-4 rounded bg-blue-600 text-white font-semibold"
          >
            Register Found Item
          </button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <strong>Register ({items.length})</strong>
            <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={revealClaimant} onChange={(e) => setRevealClaimant(e.target.checked)} /> Reveal private claimant notes</label>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((it) => (
              <div key={it.id} className="py-2 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong>{it.itemDesc}</strong> ({it.condition || 'Unspecified'}) · Found: {it.foundWhere} ({it.foundDate}) · Custody: {it.storageLoc} · Status: <strong>{it.status}</strong>
                  {it.claimantPrivateNote && <div className="text-slate-500">Claimant: {revealClaimant ? it.claimantPrivateNote : '[REDACTED — check Reveal]'}</div>}
                </div>
                <div className="flex gap-2">
                  <select value={it.status} onChange={(e) => persist(items.map((x) => (x.id === it.id ? {...x, status: e.target.value as FoundItemEntry['status']} : x)))} className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option>Holding</option><option>Handed to Authority</option><option>Returned</option>
                  </select>
                  <button type="button" onClick={() => persist(items.filter((x) => x.id !== it.id))} className="text-rose-600">Delete</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #1097 Home Emergency Plan Builder
interface HomePlanState {
  id: string;
  kind: 'b11_home_plan';
  addressLabel: string;
  householdMembers: string;
  primaryExit: string;
  secondaryExit: string;
  meetingPoint: string;
  utilityShutoffs: string;
  petsPlan: string;
  outOfAreaContact: string;
}

const HomeEmergencyPlanBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [plan, setPlan] = useState<HomePlanState>({
    id: 'b11_home_plan',
    kind: 'b11_home_plan',
    addressLabel: '',
    householdMembers: '',
    primaryExit: '',
    secondaryExit: '',
    meetingPoint: '',
    utilityShutoffs: '',
    petsPlan: '',
    outOfAreaContact: '',
  });
  const [saved, setSaved] = useState('');

  useEffect(() => {
    dbGetById<HomePlanState>('toolState', 'b11_home_plan').then((s) => { if (s) setPlan(s); });
  }, []);

  const save = async () => {
    await dbPut('toolState', plan);
    setSaved('Home Emergency Plan saved offline.');
  };

  const exportPdf = async () => {
    const bytes = await exportSafetyPackPdf('HOME EMERGENCY PLAN', [
      {heading: 'Household', lines: [`Residence: ${plan.addressLabel || 'N/A'}`, `Members: ${plan.householdMembers || 'N/A'}`]},
      {heading: 'Exits & Meeting Point', lines: [`Primary Exit: ${plan.primaryExit || 'N/A'}`, `Secondary Exit: ${plan.secondaryExit || 'N/A'}`, `Outside Meeting Point: ${plan.meetingPoint || 'N/A'}`]},
      {heading: 'Utilities, Pets & Contacts', lines: [`Utility Shutoffs: ${plan.utilityShutoffs || 'N/A'}`, `Pets Plan: ${plan.petsPlan || 'N/A'}`, `Out-of-Area Contact: ${plan.outOfAreaContact || 'N/A'}`]},
    ]);
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'home-emergency-plan.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label>Residence / Home Label<input value={plan.addressLabel} onChange={(e) => setPlan({...plan, addressLabel: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Household Members<input value={plan.householdMembers} onChange={(e) => setPlan({...plan, householdMembers: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Primary Exit Route<input value={plan.primaryExit} onChange={(e) => setPlan({...plan, primaryExit: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Secondary Exit Route<input value={plan.secondaryExit} onChange={(e) => setPlan({...plan, secondaryExit: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Outdoor Assembly / Meeting Point<input value={plan.meetingPoint} onChange={(e) => setPlan({...plan, meetingPoint: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Out-of-Area Family Contact<input value={plan.outOfAreaContact} onChange={(e) => setPlan({...plan, outOfAreaContact: e.target.value})} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Gas / Water / Breaker Shutoff Locations<textarea value={plan.utilityShutoffs} onChange={(e) => setPlan({...plan, utilityShutoffs: e.target.value})} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Pets &amp; Accessibility Plan<textarea value={plan.petsPlan} onChange={(e) => setPlan({...plan, petsPlan: e.target.value})} rows={2} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <button type="button" onClick={save} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Home Plan</button>
          <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Export Printable PDF</button>
          {saved && <span className="text-emerald-600 font-semibold">{saved}</span>}
        </div>
      </div>
    </ToolShell>
  );
};

// #1098 Emergency Document Pack Builder
interface DocPackItem {
  id: string;
  docTitle: string;
  storagePlace: string;
  fileRefs?: string;
  expiryYmd: string;
  readyInGrabBag: boolean;
}

const EmergencyDocumentPackTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [docs, setDocs] = useState<DocPackItem[]>([]);
  const [docTitle, setDocTitle] = useState('');
  const [storagePlace, setStoragePlace] = useState('Fireproof Pouch / Safe');
  const [fileRefs, setFileRefs] = useState('');
  const [expiryYmd, setExpiryYmd] = useState('');
  const [emergencyContacts, setEmergencyContacts] = useState('');
  const [importantInstructions, setImportantInstructions] = useState('');

  useEffect(() => {
    dbGetById<{items?: DocPackItem[]; emergencyContacts?: string; importantInstructions?: string}>('toolState', 'b11_doc_pack').then((s) => {
      if (s?.items) setDocs(s.items);
      if (s?.emergencyContacts) setEmergencyContacts(s.emergencyContacts);
      if (s?.importantInstructions) setImportantInstructions(s.importantInstructions);
    });
  }, []);

  const persist = async (
    next: DocPackItem[],
    contacts = emergencyContacts,
    instructions = importantInstructions
  ) => {
    setDocs(next);
    await dbPut('toolState', {
      id: 'b11_doc_pack',
      kind: 'b11_doc_pack',
      items: next,
      emergencyContacts: contacts,
      importantInstructions: instructions,
    });
  };

  const exportPdf = async () => {
    const bytes = await exportSafetyPackPdf('EMERGENCY DOCUMENT PACK INDEX', [
      {
        heading: 'Indexed Essential Documents (Zero Cloud Upload)',
        lines: docs.map((d) => `[${d.readyInGrabBag ? 'IN PACK' : 'LOCATE'}] ${d.docTitle} | Storage: ${d.storagePlace} | File Ref: ${d.fileRefs || 'Physical'} | Exp: ${d.expiryYmd || 'N/A'}`),
      },
      {
        heading: 'Emergency Contacts & Key Pack Instructions',
        lines: [
          `Key Contacts: ${emergencyContacts || 'Not specified'}`,
          `Important Instructions: ${importantInstructions || 'None specified'}`,
        ],
      },
    ]);
    downloadBlob(new Blob([bytes.buffer as ArrayBuffer], {type: 'application/pdf'}), 'emergency-document-pack.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Indexes where physical/encrypted emergency documents are stored without uploading sensitive scans to any external server.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Document (e.g. Passports, Insurance)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={storagePlace} onChange={(e) => setStoragePlace(e.target.value)} placeholder="Physical Location" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={fileRefs} onChange={(e) => setFileRefs(e.target.value)} placeholder="File / Encrypted Drive Ref" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button
            type="button"
            onClick={() => {
              if (!docTitle.trim()) return;
              persist([{id: `doc_${cryptoHex()}`, docTitle: docTitle.trim(), storagePlace, fileRefs: fileRefs.trim() || undefined, expiryYmd, readyInGrabBag: false}, ...docs]);
              setDocTitle('');
              setFileRefs('');
            }}
            className="h-9 px-4 rounded bg-blue-600 text-white font-semibold"
          >
            Index Document
          </button>
          <input
            value={emergencyContacts}
            onChange={(e) => {
              setEmergencyContacts(e.target.value);
              void persist(docs, e.target.value, importantInstructions);
            }}
            placeholder="Pack emergency contacts (insurer, embassy, attorney, family)..."
            className="sm:col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <input
            value={importantInstructions}
            onChange={(e) => {
              setImportantInstructions(e.target.value);
              void persist(docs, emergencyContacts, e.target.value);
            }}
            placeholder="Important instructions (safe code hint, medical alerts, grab-bag location)..."
            className="sm:col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Export Index PDF</button>
          <button type="button" onClick={() => downloadText(JSON.stringify({items: docs, emergencyContacts, importantInstructions}, null, 2), 'emergency-doc-pack.json', 'application/json')} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export JSON</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {docs.length === 0 ? <div className="text-slate-500">No documents indexed yet.</div> : docs.map((d) => (
            <div key={d.id} className="py-2 flex justify-between items-center gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={d.readyInGrabBag} onChange={() => persist(docs.map((x) => (x.id === d.id ? {...x, readyInGrabBag: !x.readyInGrabBag} : x)))} />
                <span><strong>{d.docTitle}</strong> · {d.storagePlace} {d.fileRefs ? `· Ref: ${d.fileRefs}` : ''} {d.expiryYmd && `(Exp: ${d.expiryYmd})`}</span>
              </label>
              <button type="button" onClick={() => persist(docs.filter((x) => x.id !== d.id))} className="text-rose-600">Remove</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #1099 Personal Safety Resource Directory
interface SafetyResourceEntry {
  id: string;
  name: string;
  category: string;
  phone: string;
  source: string;
  lastVerifiedYmd: string;
}

const PersonalSafetyResourceDirectoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [resources, setResources] = useState<SafetyResourceEntry[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Hospital / Urgent Care');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('');
  const [lastVerifiedYmd, setLastVerifiedYmd] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    dbGetById<{items?: SafetyResourceEntry[]}>('toolState', 'b11_safety_resource').then((s) => {
      if (s?.items) setResources(s.items);
    });
  }, []);

  const persist = async (next: SafetyResourceEntry[]) => {
    setResources(next);
    await dbPut('toolState', {id: 'b11_safety_resource', kind: 'b11_safety_resource', items: next});
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="User-verified local hospitals, clinics, poison control, and civic helplines with source attribution and stale-verification alerts (>365 days). Never supplies unverified synthetic helpline numbers.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Facility / Helpline Name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Verified Phone" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Official Source (e.g. City Gov)" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={lastVerifiedYmd} onChange={(e) => setLastVerifiedYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button
            type="button"
            onClick={() => {
              if (!name.trim()) return;
              persist([{id: `res_${cryptoHex()}`, name: name.trim(), category, phone: phone.trim(), source: source.trim() || 'User verified', lastVerifiedYmd}, ...resources]);
              setName(''); setPhone(''); setSource('');
            }}
            className="sm:col-span-5 h-9 px-4 rounded bg-blue-600 text-white font-semibold"
          >
            Save Verified Resource
          </button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 divide-y divide-slate-200 dark:divide-slate-800">
          {resources.length === 0 ? <div className="text-slate-500">Add locally verified clinics, fire stations, or helplines here.</div> : resources.map((r) => {
            const stale = isVerificationStale(r.lastVerifiedYmd);
            const tel = sanitizeTelHref(r.phone);
            return (
              <div key={r.id} className="py-2 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong>{r.name}</strong> [{r.category}] · <span className="font-mono">{r.phone || 'No phone'}</span> · Source: {r.source} · Verified: {r.lastVerifiedYmd}
                  {stale && <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">NEEDS RE-VERIFICATION (&gt;1y)</span>}
                </div>
                <div className="flex gap-3">
                  {tel && <a href={tel} className="text-blue-600 font-semibold hover:underline">Call</a>}
                  <button type="button" onClick={() => persist(resources.filter((x) => x.id !== r.id))} className="text-rose-600">Delete</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #1100 Emergency & Safety Dashboard
const EmergencySafetyDashboardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite, onOpenTool}) => {
  const [iceCount, setIceCount] = useState(0);
  const [checkInsOpen, setCheckInsOpen] = useState(0);
  const [journeysActive, setJourneysActive] = useState(0);
  const [kitIssues, setKitIssues] = useState(0);
  const [supplyIssues, setSupplyIssues] = useState(0);
  const [homePlanReady, setHomePlanReady] = useState(false);
  const [travelDone, setTravelDone] = useState(0);
  const [docCount, setDocCount] = useState(0);

  useEffect(() => {
    dbGetAll<{ice?: boolean}>('contacts').then((c) => setIceCount(c.filter((x) => x.ice).length));
    dbGetAll<{kind?: string; status?: string}>('toolState').then((rows) => {
      setCheckInsOpen(rows.filter((r) => r.kind === 'b11_safety_checkin' && r.status !== 'Checked In').length);
      setJourneysActive(rows.filter((r) => r.kind === 'b11_journey_log' && r.status === 'In Transit').length);
    });
    dbGetById<{items?: SupplyItem[]}>('toolState', 'b11_firstaid_kit').then((s) => {
      if (s?.items) {
        const a = analyseSupplyInventory(s.items);
        setKitIssues(a.expired.length + a.missing.length + a.lowStock.length);
      }
    });
    dbGetById<{items?: SupplyItem[]}>('toolState', 'b11_supply_inv').then((s) => {
      if (s?.items) {
        const a = analyseSupplyInventory(s.items);
        setSupplyIssues(a.expired.length + a.missing.length + a.lowStock.length);
      }
    });
    dbGetById<{meetingPoint?: string; primaryExit?: string}>('toolState', 'b11_home_plan').then((p) => {
      setHomePlanReady(Boolean(p?.meetingPoint || p?.primaryExit));
    });
    dbGetById<{items?: Array<{done?: boolean}>}>('toolState', 'b11_prep_travel').then((t) => {
      if (t?.items) setTravelDone(t.items.filter((i) => i.done).length);
    });
    dbGetById<{items?: DocPackItem[]}>('toolState', 'b11_doc_pack').then((d) => {
      if (d?.items) setDocCount(d.items.length);
    });
  }, []);

  const links = [
    {id: 'b11-1076-emergency-sos-launcher', title: '#1076 SOS Launcher'},
    {id: 'b11-1077-emergency-info-card', title: '#1077 ICE Card'},
    {id: 'b11-1078-emergency-message-builder', title: '#1078 Emergency Message'},
    {id: 'b11-1079-safety-check-in-planner', title: '#1079 Check-In Plans'},
    {id: 'b11-1080-personal-safety-timer', title: '#1080 Safety Timer'},
    {id: 'b11-1081-journey-check-in-log', title: '#1081 Journey Log'},
    {id: 'b11-1082-emergency-contact-directory', title: '#1082 Contact Directory'},
    {id: 'b11-1083-emergency-number-reference', title: '#1083 Emergency Numbers'},
    {id: 'b11-1084-first-aid-quick-reference', title: '#1084 First Aid Reference'},
    {id: 'b11-1085-first-aid-kit-checklist', title: '#1085 First Aid Kit'},
    {id: 'b11-1092-emergency-supply-inventory', title: '#1092 Supply Inventory'},
    {id: 'b11-1096-travel-safety-checklist', title: '#1096 Travel Checklist'},
    {id: 'b11-1097-home-emergency-plan-builder', title: '#1097 Home Emergency Plan'},
    {id: 'b11-1098-emergency-document-pack-builder', title: '#1098 Document Pack'},
    {id: 'b11-1099-personal-safety-resource-directory', title: '#1099 Safety Resources'},
  ];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">ICE Contacts</div><div className="text-xl font-bold">{iceCount}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Open Check-Ins</div><div className="text-xl font-bold">{checkInsOpen}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Active Journeys</div><div className="text-xl font-bold">{journeysActive}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Kit Alerts</div><div className="text-xl font-bold">{kitIssues}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Supply Alerts</div><div className="text-xl font-bold">{supplyIssues}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Home Plan</div><div className="text-xl font-bold">{homePlanReady ? 'Ready' : 'Draft'}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Travel Ready</div><div className="text-xl font-bold">{travelDone}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-slate-500">Doc Pack</div><div className="text-xl font-bold">{docCount}</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-bold text-sm">Quick Launch Emergency &amp; Preparedness Tools</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {links.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => onOpenTool?.(l.id)}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-left hover:bg-blue-50 dark:hover:bg-blue-950/30 font-medium"
              >
                {l.title} →
              </button>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export function renderBatch11SafetyPartB(props: ToolComponentProps): React.ReactNode | null {
  switch (props.tool.componentKey) {
    case 'b11-1089': return <PreparednessChecklistTool {...props} templateKey="flood" />;
    case 'b11-1090': return <PreparednessChecklistTool {...props} templateKey="cyclone" />;
    case 'b11-1091': return <PreparednessChecklistTool {...props} templateKey="outage" />;
    case 'b11-1092': return <EmergencySupplyInventoryTool {...props} />;
    case 'b11-1093': return <PersonalSafetyIncidentLogTool {...props} />;
    case 'b11-1094': return <LostItemReportBuilderTool {...props} />;
    case 'b11-1095': return <FoundItemRegisterTool {...props} />;
    case 'b11-1096': return <PreparednessChecklistTool {...props} templateKey="travel" />;
    case 'b11-1097': return <HomeEmergencyPlanBuilderTool {...props} />;
    case 'b11-1098': return <EmergencyDocumentPackTool {...props} />;
    case 'b11-1099': return <PersonalSafetyResourceDirectoryTool {...props} />;
    case 'b11-1100': return <EmergencySafetyDashboardTool {...props} />;
    default: return null;
  }
}
