import React, {useEffect, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, formatNumber, type ToolComponentProps} from '../../utils/toolHelpers';
import {renderBatch06CookingTool} from './batch06Cooking';
import {renderBatch06EverydayTool} from './batch06Everyday';
import {renderBatch07HomePartA} from './batch07HomePartA';
import {renderBatch07HomePartB} from './batch07HomePartB';
import {renderBatch12CraftPartA} from './batch12CraftPartA';
import {renderBatch12CraftPartB} from './batch12CraftPartB';

interface ShopItem { id: string; kind: 'shop_list' | 'warranty'; name: string; meta: string; checked?: boolean; }

const ShoppingDealsTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [priceA, setPriceA] = useState('4.99');
  const [qtyA, setQtyA] = useState('500');
  const [priceB, setPriceB] = useState('7.49');
  const [qtyB, setQtyB] = useState('900');
  const [origPrice, setOrigPrice] = useState('120');
  const [discPct, setDiscPct] = useState('25');
  const [buyX, setBuyX] = useState('2');
  const [getY, setGetY] = useState('1');
  const [items, setItems] = useState<ShopItem[]>([]);
  const [newItem, setNewItem] = useState('');
  const [itemKind, setItemKind] = useState<'shop_list' | 'warranty'>('shop_list');
  const [meta, setMeta] = useState('$12');

  const [budgetCap, setBudgetCap] = useState('100');
  const [splitPeople, setSplitPeople] = useState('3');
  const [splitBill, setSplitBill] = useState('84.50');

  useEffect(() => {
    dbGetAll<ShopItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'shop_list' || x.kind === 'warranty')));
  }, []);

  const unitA = Number(qtyA) > 0 ? Number(priceA) / Number(qtyA) : 0;
  const unitB = Number(qtyB) > 0 ? Number(priceB) / Number(qtyB) : 0;
  const finalPrice = Number(origPrice) * (1 - Number(discPct) / 100);
  const bxgyEff = Number(buyX) + Number(getY) > 0 ? (Number(getY) / (Number(buyX) + Number(getY))) * 100 : 0;
  const listSpend = items.filter((x) => x.kind === 'shop_list').reduce((s, x) => s + (parseFloat(x.meta.replace(/[^0-9.]/g, '')) || 0), 0);
  const capPct = Math.min(100, Math.round((listSpend / Math.max(1, Number(budgetCap))) * 100));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Unit Price Comparator</h3>
            <div className="grid grid-cols-2 gap-2">
              <label>Option A Price ($)<input type="number" step="0.01" value={priceA} onChange={(e) => setPriceA(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Option A Qty (g/mL)<input type="number" value={qtyA} onChange={(e) => setQtyA(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Option B Price ($)<input type="number" step="0.01" value={priceB} onChange={(e) => setPriceB(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Option B Qty (g/mL)<input type="number" value={qtyB} onChange={(e) => setQtyB(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            </div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">
              A: ${(unitA * 100).toFixed(3)}/100 · B: ${(unitB * 100).toFixed(3)}/100 · <strong>{unitA <= unitB ? 'Option A is better value' : 'Option B is better value'}</strong>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Discount, BXGY & Split Purchase</h3>
            <div className="grid grid-cols-2 gap-2">
              <label>Price ($)<input type="number" value={origPrice} onChange={(e) => setOrigPrice(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Discount (%)<input type="number" value={discPct} onChange={(e) => setDiscPct(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              <label>Buy X / Get Y<div className="flex gap-1 mt-1"><input type="number" value={buyX} onChange={(e) => setBuyX(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" value={getY} onChange={(e) => setGetY(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
              <label>Split Total / N<div className="flex gap-1 mt-1"><input type="number" value={splitBill} onChange={(e) => setSplitBill(e.target.value)} className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" min={1} value={splitPeople} onChange={(e) => setSplitPeople(e.target.value)} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
            </div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono">Sale: <strong>${finalPrice.toFixed(2)}</strong> · BXGY: <strong>{bxgyEff.toFixed(1)}% off</strong> · Split: <strong>${(Number(splitBill) / Math.max(1, Number(splitPeople))).toFixed(2)}/person</strong></div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Grocery Budget, Receipts & Return Window</h3>
            <div className="flex items-center gap-2 font-mono">
              <span>Cap $: <input type="number" value={budgetCap} onChange={(e) => setBudgetCap(e.target.value)} className="w-16 h-7 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></span>
              <span>Spend: <strong>${listSpend.toFixed(2)}</strong> ({capPct}%)</span>
              <button type="button" onClick={() => downloadText(items.map((x) => `${x.kind}: ${x.name} (${x.meta})`).join('\n'), 'shopping-list.txt')} className="text-blue-600 hover:underline">Export TXT</button>
            </div>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className={`h-full ${capPct > 90 ? 'bg-rose-500' : 'bg-blue-600'}`} style={{width: `${capPct}%`}} /></div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select value={itemKind} onChange={(e) => setItemKind(e.target.value as 'shop_list' | 'warranty')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="shop_list">Shopping / Receipt ($)</option>
              <option value="warranty">Warranty / Return (YYYY-MM-DD)</option>
            </select>
            <input value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="Item name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={meta} onChange={(e) => setMeta(e.target.value)} placeholder="$12 or 2026-12-31" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => { if (!newItem.trim()) return; const it: ShopItem = {id: `shp_${Date.now()}`, kind: itemKind, name: newItem.trim(), meta}; await dbPut('toolState', it); setItems((p) => [it, ...p]); setNewItem(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-medium">Add</button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((it) => {
              const dt = it.kind === 'warranty' && /^\d{4}-\d{2}-\d{2}/.test(it.meta) ? Math.ceil((new Date(it.meta).getTime() - Date.now()) / 86400000) : null;
              return (
                <div key={it.id} className="py-2 flex justify-between items-center">
                  <span><span className="uppercase font-mono text-[10px] text-slate-400 mr-2">{it.kind === 'shop_list' ? 'LIST' : 'WARRANTY'}</span><strong>{it.name}</strong> ({it.meta}){dt !== null ? ` · ${dt}d left` : ''}</span>
                  <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600 hover:underline">Delete</button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

const DiyHomeCalcTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lenM, setLenM] = useState('5');
  const [widM, setWidM] = useState('4');
  const [heiM, setHeiM] = useState('2.7');
  const [coats, setCoats] = useState('2');
  const [tileCm, setTileCm] = useState('30');
  const [slabThickCm, setSlabThickCm] = useState('10');
  const [pitchRise, setPitchRise] = useState('4');

  const [lumT, setLumT] = useState('2');
  const [lumW, setLumW] = useState('6');
  const [lumL, setLumL] = useState('8');
  const [doorWcm, setDoorWcm] = useState('80');
  const [furnDcm, setFurnDcm] = useState('72');

  const L = Number(lenM), W = Number(widM), H = Number(heiM);
  const floorArea = L * W;
  const wallArea = 2 * (L + W) * H;
  const paintLiters = (wallArea * Number(coats)) / 10; // ~10 m2/L
  const wallpaperRolls = Math.ceil((wallArea / 5.3) * 1.1); // ~5.3 m2 per standard euro roll
  const flooringPacks = Math.ceil((floorArea / 2.2) * 1.1); // ~2.2 m2 per box
  const brickCount = Math.ceil(wallArea * 60 * 1.05); // ~60 bricks/m2 + 5%
  const tileSizeM2 = Math.pow(Number(tileCm) / 100, 2);
  const tilesNeeded = tileSizeM2 > 0 ? Math.ceil((floorArea / tileSizeM2) * 1.1) : 0; // +10% waste
  const concreteM3 = floorArea * (Number(slabThickCm) / 100);
  const roomVolM3 = floorArea * H;
  const boardFeet = (Number(lumT) * Number(lumW) * Number(lumL)) / 12;
  const doorFits = Number(furnDcm) < Number(doorWcm);
  const roofDeg = (Math.atan(Number(pitchRise) / 12) * 180) / Math.PI;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Room Length (m)<input type="number" step="0.1" value={lenM} onChange={(e) => setLenM(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Room Width (m)<input type="number" step="0.1" value={widM} onChange={(e) => setWidM(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Wall Height (m)<input type="number" step="0.1" value={heiM} onChange={(e) => setHeiM(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Paint Coats<input type="number" value={coats} onChange={(e) => setCoats(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Square Tile (cm)<input type="number" value={tileCm} onChange={(e) => setTileCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Slab Depth (cm)<input type="number" value={slabThickCm} onChange={(e) => setSlabThickCm(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Roof Rise (/12 run)<input type="number" value={pitchRise} onChange={(e) => setPitchRise(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Lumber (T" × W" × L')<div className="flex gap-1 mt-1"><input type="number" value={lumT} onChange={(e) => setLumT(e.target.value)} className="w-full h-9 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" value={lumW} onChange={(e) => setLumW(e.target.value)} className="w-full h-9 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /><input type="number" value={lumL} onChange={(e) => setLumL(e.target.value)} className="w-full h-9 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></div></label>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Floor / Wall / Vol</div><div className="text-sm font-bold mt-1">{floorArea.toFixed(1)}m² / {wallArea.toFixed(1)}m² / {roomVolM3.toFixed(1)}m³</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Paint / Wallpaper</div><div className="text-sm font-bold mt-1">{paintLiters.toFixed(1)} L · {wallpaperRolls} rolls</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Tiles / Floor / Bricks</div><div className="text-sm font-bold mt-1">{tilesNeeded} · {flooringPacks} box · {brickCount}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"><div className="text-slate-500">Concrete / Roof / BoardFt</div><div className="text-sm font-bold mt-1">{concreteM3.toFixed(2)}m³ · {roofDeg.toFixed(1)}° · {boardFeet.toFixed(1)} BF</div></div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center gap-3">
          <span className="font-bold text-sm">Doorway Furniture Fit Checker:</span>
          <label>Door Width (cm) <input type="number" value={doorWcm} onChange={(e) => setDoorWcm(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Min Item Side (cm) <input type="number" value={furnDcm} onChange={(e) => setFurnDcm(e.target.value)} className="w-20 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <span className={`font-mono font-bold ${doorFits ? 'text-emerald-600' : 'text-rose-600'}`}>{doorFits ? 'Fits through doorway' : 'Too wide — pivot or disassemble'}</span>
        </div>
      </div>
    </ToolShell>
  );
};

const SUBSTITUTIONS = [
  ['1 cup buttermilk', '1 cup milk + 1 tbsp lemon juice or white vinegar (rest 5 min)'],
  ['1 large egg (baking)', '1 tbsp ground flaxseed + 3 tbsp water OR 1/4 cup applesauce'],
  ['1 cup cake flour', '1 cup all-purpose flour minus 2 tbsp + 2 tbsp cornstarch'],
  ['1 tsp baking powder', '1/4 tsp baking soda + 1/2 tsp cream of tartar'],
  ['1 cup heavy cream', '3/4 cup milk + 1/4 cup melted butter (cooking/sauces)'],
  ['1 tbsp cornstarch', '2 tbsp all-purpose flour OR 1 tbsp arrowroot powder'],
  ['1 cup sour cream', '1 cup plain Greek yogurt'],
  ['1 cup brown sugar', '1 cup white sugar + 1–2 tbsp molasses'],
  ['1 tsp garlic powder', '1 clove fresh minced garlic'],
  ['1 tbsp fresh herbs', '1 tsp dried herbs'],
  ['1 cup broth / stock', '1 cup water + 1 bouillon cube or 1 tbsp soy/miso paste'],
  ['1 cup honey', '1 1/4 cup sugar + 1/4 cup water OR 1 cup maple syrup'],
  ['1 tbsp lemon juice', '1/2 tbsp white wine vinegar or apple cider vinegar'],
  ['1 cup breadcrumbs', '1 cup crushed oats, crackers, or panko'],
  ['1 cup self-rising flour', '1 cup all-purpose flour + 1 1/2 tsp baking powder + 1/4 tsp salt'],
] as const;

const LAUNDRY_SYMBOLS = [
  {sym: '30° / ●', cat: 'Wash Cold', desc: 'Machine wash 30°C (85°F), delicate/dark fabrics'},
  {sym: '40° / ●●', cat: 'Wash Warm', desc: 'Machine wash 40°C (105°F), everyday cottons'},
  {sym: '60° / ●●●', cat: 'Wash Hot', desc: 'Machine wash 60°C (140°F), towels & whites'},
  {sym: '△', cat: 'Bleach OK', desc: 'Any bleach permitted when needed'},
  {sym: '✕△', cat: 'Do Not Bleach', desc: 'Avoid chlorine & oxygen bleaches'},
  {sym: '▢○', cat: 'Tumble Dry', desc: '● Low · ●● Medium · ✕▢○ Air/Hang dry'},
  {sym: '⏣', cat: 'Dry Clean', desc: 'Circle: dry clean only · ✕○ Do not dry clean'},
  {sym: 'Iron ●/●●/●●●', cat: 'Iron Heat', desc: '● 110°C synthetics · ●● 150°C wool · ●●● 200°C linen'},
] as const;

const KitchenHomeTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [origServings, setOrigServings] = useState('4');
  const [targetServings, setTargetServings] = useState('6');
  const [batchCost, setBatchCost] = useState('14.00');
  const [recipeText, setRecipeText] = useState('200 g flour\n120 ml milk\n2 eggs\n15 g butter');
  const [petType, setPetType] = useState<'dog' | 'cat'>('dog');
  const [petYears, setPetYears] = useState('5');
  const [homeNotes, setHomeNotes] = useState<ShopItem[]>([]);
  const [homeTitle, setHomeTitle] = useState('');
  const [homeKind, setHomeKind] = useState('Chore');
  const [subQuery, setSubQuery] = useState('');
  const [labelItem, setLabelItem] = useState('Homemade Pasta Sauce');
  const [prepDate, setPrepDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shelfDays, setShelfDays] = useState('5');

  useEffect(() => {
    dbGetAll<ShopItem>('toolState').then((all) => setHomeNotes(all.filter((x) => x.kind === 'warranty' && x.id.startsWith('hm_'))));
  }, []);

  const factor = Number(origServings) > 0 ? Number(targetServings) / Number(origServings) : 1;
  const scaledLines = recipeText.split('\n').map((line) =>
    line.replace(/\b(\d+(?:\.\d+)?)\b/, (m) => formatNumber(Number(m) * factor, 4))
  );
  const costPerServing = Number(targetServings) > 0 ? (Number(batchCost) * factor) / Number(targetServings) : 0;

  const py = Number(petYears);
  const humanEq = petType === 'cat'
    ? (py <= 1 ? py * 15 : py <= 2 ? 15 + (py - 1) * 9 : 24 + (py - 2) * 4)
    : (py <= 1 ? py * 15 : py <= 2 ? 15 + (py - 1) * 9 : 24 + (py - 2) * 5);

  const filteredSubs = SUBSTITUTIONS.filter(([k, v]) => !subQuery || k.toLowerCase().includes(subQuery.toLowerCase()) || v.toLowerCase().includes(subQuery.toLowerCase()));

  const useByDate = (() => {
    const dt = new Date(`${prepDate}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return '—';
    dt.setDate(dt.getDate() + Math.max(0, Number(shelfDays) || 0));
    return dt.toISOString().slice(0, 10);
  })();

  const downloadFoodLabelSvg = () => {
    const clean = (s: string) => s.replace(/[<>&]/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="170"><rect width="100%" height="100%" rx="12" fill="#ffffff" stroke="#0f172a" stroke-width="3"/><text x="20" y="42" font-family="sans-serif" font-size="20" font-weight="bold" fill="#0f172a">${clean(labelItem)}</text><text x="20" y="82" font-family="monospace" font-size="14" fill="#334155">PREPARED: ${clean(prepDate)}</text><text x="20" y="114" font-family="monospace" font-size="16" font-weight="bold" fill="#b91c1c">USE BY:   ${clean(useByDate)}</text><text x="20" y="148" font-family="sans-serif" font-size="11" fill="#64748b">EVERYTHING Kitchen Storage Label</text></svg>`;
    const blob = new Blob([svg], {type: 'image/svg+xml'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `food-label-${prepDate}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h3 className="font-bold text-sm">Recipe Scaler & Cost per Serving</h3>
          <div className="grid grid-cols-3 gap-2">
            <label>Original Servings<input type="number" value={origServings} onChange={(e) => setOrigServings(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Target Servings<input type="number" value={targetServings} onChange={(e) => setTargetServings(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Base Cost ($)<input type="number" step="0.5" value={batchCost} onChange={(e) => setBatchCost(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <textarea value={recipeText} onChange={(e) => setRecipeText(e.target.value)} rows={4} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono whitespace-pre-wrap">{scaledLines.join('\n')}</div>
          <div className="font-mono">Cost / Serving: <strong>${costPerServing.toFixed(2)}</strong></div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Pet Age Converter</h3>
            <div className="grid grid-cols-2 gap-2">
              <select value={petType} onChange={(e) => setPetType(e.target.value as 'dog' | 'cat')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="dog">Dog</option><option value="cat">Cat</option></select>
              <input type="number" step="0.5" value={petYears} onChange={(e) => setPetYears(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 font-mono font-bold">≈ {humanEq.toFixed(1)} human years</div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Chores, Food Expiry & Gift Inventory</h3>
            <div className="flex gap-1.5">
              <select value={homeKind} onChange={(e) => setHomeKind(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option>Chore</option><option>Pantry Expiry</option><option>Inventory</option><option>Gift Budget</option>
              </select>
              <input value={homeTitle} onChange={(e) => setHomeTitle(e.target.value)} placeholder="Item / person / date" className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" onClick={async () => { if (!homeTitle.trim()) return; const it: ShopItem = {id: `hm_${Date.now()}`, kind: 'warranty', name: homeTitle.trim(), meta: homeKind}; await dbPut('toolState', it); setHomeNotes((p) => [it, ...p]); setHomeTitle(''); }} className="h-8 px-3 rounded bg-blue-600 text-white font-medium">Add</button>
            </div>
            <div className="max-h-24 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
              {homeNotes.map((h) => <div key={h.id} className="py-1 flex justify-between"><span><strong>[{h.meta}]</strong> {h.name}</span><button type="button" onClick={async () => { await dbDelete('toolState', h.id); setHomeNotes((p) => p.filter((x) => x.id !== h.id)); }} className="text-rose-600">Del</button></div>)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <h3 className="font-bold text-sm">Printable Food Date Label Maker</h3>
            <div className="grid grid-cols-3 gap-2">
              <input value={labelItem} onChange={(e) => setLabelItem(e.target.value)} placeholder="Dish / Food" className="col-span-3 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="date" value={prepDate} onChange={(e) => setPrepDate(e.target.value)} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" min={1} value={shelfDays} onChange={(e) => setShelfDays(e.target.value)} title="Days" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
            <div className="p-2.5 rounded border-2 border-dashed border-slate-400 bg-white text-slate-900 font-mono flex justify-between items-center">
              <div><strong>{labelItem}</strong> · Use by: <strong className="text-rose-700">{useByDate}</strong></div>
              <button type="button" onClick={downloadFoodLabelSvg} className="px-2.5 py-1 rounded bg-blue-600 text-white font-sans font-semibold">Download SVG Label</button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Ingredient Substitutions ({filteredSubs.length})</h3>
            <input type="search" value={subQuery} onChange={(e) => setSubQuery(e.target.value)} placeholder="Filter egg, cream, flour..." className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
            {filteredSubs.map(([need, sub]) => (
              <div key={need} className="py-1.5"><strong>{need}</strong> → <span className="text-slate-600 dark:text-slate-300">{sub}</span></div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <h3 className="font-bold text-sm">Laundry Care Symbols Reference</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {LAUNDRY_SYMBOLS.map((item) => (
              <div key={item.cat} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex items-start gap-2.5">
                <span className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold shrink-0">{item.sym}</span>
                <div><div className="font-semibold">{item.cat}</div><div className="text-slate-500">{item.desc}</div></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

export default function Suite19Shopping(props: ToolComponentProps) {
  const b6 = renderBatch06CookingTool(props) ?? renderBatch06EverydayTool(props);
  if (b6) return b6;
  const b7 = renderBatch07HomePartA(props) ?? renderBatch07HomePartB(props);
  if (b7) return b7;
  const b12 = renderBatch12CraftPartA(props) ?? renderBatch12CraftPartB(props);
  if (b12) return b12;
  switch (props.tool.componentKey) {
    case 's19-shopping': return <ShoppingDealsTool {...props} />;
    case 's19-diy': return <DiyHomeCalcTool {...props} />;
    case 's19-home': return <KitchenHomeTool {...props} />;
    default: return <ShoppingDealsTool {...props} />;
  }
}
