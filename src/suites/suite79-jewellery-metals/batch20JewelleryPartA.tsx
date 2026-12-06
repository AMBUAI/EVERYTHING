import React, {useState} from 'react';
import {Trash2} from 'lucide-react';
import {useApp} from '../../storage/settingsContext';
import {buildCsv, todayYmd} from '../../utils/batch14Shared';
import {GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  calcGoldAlloyMix,
  calcGoldPricePerGram,
  calcJewelleryMakingCost,
  calcJewelleryProfitMargin,
  calcJewelleryWastage,
  calcPreciousMetalValue,
  convertGoldKaratPurity,
  convertPreciousMetalWeight,
  type MetalWeightUnit,
} from './batch20JewelleryEngines';

const JEW_NOTICE =
  'Workshop planning, calculation & record aid ONLY. Always state purity/price assumptions clearly. Digital estimates do NOT authenticate or certify precious metals or gemstones.';

export function renderBatch20JewelleryPartA({tool}: ToolComponentProps): React.ReactElement | null {
  const key = tool.componentKey;
  if (key === 'b20-1976') return <JewelleryCatalogueManager />;
  if (key === 'b20-1977') return <PreciousMetalWeightTool />;
  if (key === 'b20-1978') return <GoldKaratPurityTool />;
  if (key === 'b20-1979') return <GoldAlloyMixingTool />;
  if (key === 'b20-1980') return <GoldPricePerGramTool />;
  if (key === 'b20-1981') return <PreciousMetalValueTool />;
  if (key === 'b20-1982') return <JewelleryMakingCostTool />;
  if (key === 'b20-1983') return <JewelleryWastageTool />;
  if (key === 'b20-1984') return <JewelleryLabourChargeTool />;
  if (key === 'b20-1985') return <ProfitMarginCalculatorTool />;
  if (key === 'b20-1986') return <SilverPurityValueTool />;
  if (key === 'b20-1987') return <PlatinumWeightValueTool />;
  if (key === 'b20-1988') return <HallmarkRecordManager />;
  return null;
}

interface CataloguePhotoRecord {
  id: string;
  kind: string;
  code: string;
  name: string;
  metalType: string;
  purity: string;
  weightG: number;
  gemDetails: string;
  sellingPrice: number;
  photoDataUrl: string;
}

function JewelleryCatalogueManager() {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<CataloguePhotoRecord>('business', 'b20_jew_catalogue');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [metalType, setMetalType] = useState('Yellow Gold');
  const [purity, setPurity] = useState('18K (750)');
  const [weightG, setWeightG] = useState('6.4');
  const [gemDetails, setGemDetails] = useState('0.45 ct Round Diamond SI1/G');
  const [sellingPrice, setSellingPrice] = useState('1850');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const handlePhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      showToast('Please select an image under 1 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPhotoDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      showToast('Product code and description are required.', 'error');
      return;
    }
    const dup = items.some((i) => i.id !== editingId && i.code.toUpperCase() === code.trim().toUpperCase());
    if (dup) {
      showToast(`Product code "${code.trim().toUpperCase()}" already exists.`, 'error');
      return;
    }
    await saveItem({
      id: editingId || undefined,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      metalType,
      purity: purity.trim() || '18K',
      weightG: Math.max(0, Number(weightG || 0)),
      gemDetails: gemDetails.trim(),
      sellingPrice: Math.max(0, Number(sellingPrice || 0)),
      photoDataUrl,
    });
    setCode('');
    setName('');
    setPhotoDataUrl('');
    setEditingId(null);
    showToast(editingId ? 'Catalogue item updated.' : 'Catalogue item saved.', 'success');
  };

  const filtered = items.filter((i) => {
    const q = search.trim().toLowerCase();
    return !q || `${i.code} ${i.name} ${i.metalType} ${i.gemDetails}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text={JEW_NOTICE} tone="amber" />
      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="font-bold text-sm">{editingId ? 'Edit Catalogue Item' : 'Add Jewellery Catalogue Item'}</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <label>Product Code *<input value={code} onChange={(e) => setCode(e.target.value)} placeholder="JW-RG-104" className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Description *<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Solitaire Cathedral Ring" className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Metal Type<select value={metalType} onChange={(e) => setMetalType(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Yellow Gold</option><option>White Gold</option><option>Rose Gold</option><option>Platinum 950</option><option>Sterling Silver 925</option></select></label>
          <label>Purity / Fineness<input value={purity} onChange={(e) => setPurity(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Weight (g)<input type="number" step="0.01" value={weightG} onChange={(e) => setWeightG(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Gemstone Details<input value={gemDetails} onChange={(e) => setGemDetails(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Selling Price<input type="number" step="0.01" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Photograph (&lt;1MB)<input type="file" accept="image/*" onChange={handlePhotoFile} className="mt-1 w-full text-[11px]" /></label>
        </div>
        {photoDataUrl && <img src={photoDataUrl} alt="Preview" className="h-16 w-16 object-cover rounded border border-slate-300" />}
        <div className="flex gap-2">
          <button type="submit" className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">{editingId ? 'Update Item' : 'Save to Catalogue'}</button>
          {editingId && <button type="button" onClick={() => {setEditingId(null); setCode(''); setName(''); setPhotoDataUrl('');}} className="px-3 py-1.5 rounded border border-slate-300">Cancel Edit</button>}
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search SKU, metal, gemstone..." className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 flex-1 min-w-44" />
          <div className="flex gap-2">
            <button type="button" onClick={() => downloadText(buildCsv(['Code', 'Name', 'Metal', 'Purity', 'Weight g', 'Gemstone', 'Price'], filtered.map((i) => [i.code, i.name, i.metalType, i.purity, String(i.weightG), i.gemDetails, String(i.sellingPrice)])), 'jewellery-catalogue.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold">CSV</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(filtered, null, 2), 'jewellery-catalogue.json', 'application/json;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold">JSON</button>
          </div>
        </div>
        {filtered.length === 0 ? (
          <div className="text-slate-500">No jewellery catalogue items recorded yet.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filtered.map((it) => (
              <div key={it.id} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex gap-3 items-start">
                {it.photoDataUrl ? (
                  <img src={it.photoDataUrl} alt={it.code} className="h-14 w-14 rounded object-cover border border-slate-300 shrink-0" />
                ) : (
                  <div className="h-14 w-14 rounded bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px] text-slate-500 shrink-0">No Photo</div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-bold truncate">{it.code} — {it.name}</div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">{it.metalType} ({it.purity}) · {it.weightG} g</div>
                  {it.gemDetails && <div className="text-[11px] text-slate-500 truncate">{it.gemDetails}</div>}
                  <div className="font-mono font-bold mt-0.5">Price: {it.sellingPrice.toFixed(2)}</div>
                </div>
                <div className="flex flex-col gap-1">
                  <button type="button" onClick={() => {setEditingId(it.id); setCode(it.code); setName(it.name); setMetalType(it.metalType); setPurity(it.purity); setWeightG(String(it.weightG)); setGemDetails(it.gemDetails); setSellingPrice(String(it.sellingPrice)); setPhotoDataUrl(it.photoDataUrl);}} className="text-[11px] text-blue-600 font-semibold">Edit</button>
                  <button type="button" onClick={() => removeItem(it.id)} className="text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PreciousMetalWeightTool() {
  const [val, setVal] = useState('31.1035');
  const [unit, setUnit] = useState<MetalWeightUnit>('g');
  const res = convertPreciousMetalWeight(Number(val), unit);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
        <label>Original Weight<input type="number" step="any" value={val} onChange={(e) => setVal(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label>Original Unit<select value={unit} onChange={(e) => setUnit(e.target.value as MetalWeightUnit)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="g">Grams (g)</option><option value="mg">Milligrams (mg)</option><option value="kg">Kilograms (kg)</option><option value="ozt">Troy Ounces (ozt)</option><option value="dwt">Pennyweights (dwt)</option><option value="gr">Grains (gr)</option><option value="tola">Tola (11.6638g)</option></select></label>
      </div>
      {res.valid ? (
        <div className="space-y-2">
          <div className="text-[11px] text-slate-500">Preserved Original: <strong>{res.originalSummary}</strong> · 1 ozt = 31.1034768 g = 20 dwt</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Grams (g)</div><div className="text-lg font-bold">{res.g}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Troy Ounces (ozt)</div><div className="text-lg font-bold">{res.ozt}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Pennyweights (dwt)</div><div className="text-lg font-bold">{res.dwt}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Milligrams (mg)</div><div className="text-lg font-bold">{res.mg}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Tola</div><div className="text-lg font-bold">{res.tola}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Grains (gr)</div><div className="text-lg font-bold">{res.gr}</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Kilograms (kg)</div><div className="text-lg font-bold">{res.kg}</div></div>
          </div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function GoldKaratPurityTool() {
  const [mode, setMode] = useState<'fromKarat' | 'fromPurityPct' | 'fromFineness'>('fromKarat');
  const [val, setVal] = useState('18');
  const res = convertGoldKaratPurity(Number(val), mode);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap gap-2">
        {[
          {id: 'fromKarat', label: 'Enter Karat (K)'},
          {id: 'fromPurityPct', label: 'Enter Purity (%)'},
          {id: 'fromFineness', label: 'Enter Fineness (‰)'},
        ].map((m) => (
          <button key={m.id} type="button" onClick={() => {setMode(m.id as typeof mode); setVal(m.id === 'fromKarat' ? '18' : m.id === 'fromPurityPct' ? '75' : '750');}} className={`px-3 py-1.5 rounded-lg font-semibold ${mode === m.id ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-end">
        <label className="flex-1 min-w-44">Input Value<input type="number" step="any" value={val} onChange={(e) => setVal(e.target.value)} className="mt-1 w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <div className="flex gap-1.5 flex-wrap">
          {[24, 22, 21, 18, 14, 10, 9].map((k) => (
            <button key={k} type="button" onClick={() => {setMode('fromKarat'); setVal(String(k));}} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-mono">{k}K</button>
          ))}
        </div>
      </div>
      {res.valid ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Karat</div><div className="text-xl font-bold">{res.karat} K</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Gold Purity</div><div className="text-xl font-bold">{res.purityPct}%</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Fineness Stamp</div><div className="text-xl font-bold">{res.finenessPerMille}‰</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Other Alloy Metals</div><div className="text-xl font-bold">{res.alloyPct}%</div></div>
          </div>
          <div className="text-[11px] text-slate-500">{res.formulaSummary}</div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function GoldAlloyMixingTool() {
  const [targetW, setTargetW] = useState('25');
  const [targetK, setTargetK] = useState('18');
  const [sourceK, setSourceK] = useState('24');

  const res = calcGoldAlloyMix(Number(targetW), Number(targetK), Number(sourceK));
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label>Target Final Alloy Weight (g)<input type="number" step="any" value={targetW} onChange={(e) => setTargetW(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Target Karat (K)<input type="number" step="0.5" value={targetK} onChange={(e) => setTargetK(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Starting Gold Stock Karat (K)<input type="number" step="0.5" value={sourceK} onChange={(e) => setSourceK(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-3 font-mono">
            <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>{sourceK}K Stock Required</div><div className="text-xl font-bold">{res.existingScrapGrams} g</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Master Alloy to Add</div><div className="text-xl font-bold">{res.masterAlloyGrams} g</div></div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Fine 24K Gold Content</div><div className="text-xl font-bold">{res.pureGoldGrams} g</div></div>
          </div>
          <div className="text-[11px] text-slate-500">{res.assumptions}</div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function GoldPricePerGramTool() {
  const [price, setPrice] = useState('2650');
  const [unit, setUnit] = useState<MetalWeightUnit | '10g' | '100g'>('ozt');
  const [refPurity, setRefPurity] = useState('99.9');
  const [targetK, setTargetK] = useState('18');

  const res = calcGoldPricePerGram(Number(price), unit, Number(refPurity), Number(targetK));
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Uses ONLY your entered reference price and unit. Does NOT fetch or invent live commodity market prices." tone="amber" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>User Reference Price<input type="number" step="any" value={price} onChange={(e) => setPrice(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Original Price Unit<select value={unit} onChange={(e) => setUnit(e.target.value as MetalWeightUnit | '10g' | '100g')} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="ozt">Per Troy Oz (31.1035g)</option><option value="10g">Per 10 Grams</option><option value="100g">Per 100 Grams</option><option value="kg">Per Kilogram</option><option value="tola">Per Tola (11.6638g)</option><option value="g">Per Gram</option></select></label>
        <label>Reference Purity (%)<input type="number" step="0.1" value={refPurity} onChange={(e) => setRefPurity(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Target Karat (K)<input type="number" step="0.5" value={targetK} onChange={(e) => setTargetK(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="space-y-2">
          <div className="text-[11px] text-slate-500">Original Reference: <strong>{res.originalReferenceSummary}</strong></div>
          <div className="grid grid-cols-2 gap-3 font-mono">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Indicative 24K (100%) / gram</div><div className="text-xl font-bold">{res.pricePerGram24k}</div></div>
            <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Indicative {targetK}K / gram</div><div className="text-xl font-bold">{res.pricePerGramAtKarat}</div></div>
          </div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function PreciousMetalValueTool() {
  const [weightG, setWeightG] = useState('12.5');
  const [purityPct, setPurityPct] = useState('75');
  const [rate24k, setRate24k] = useState('85');
  const [making, setMaking] = useState('190');
  const [stonesMargin, setStonesMargin] = useState('320');

  const res = calcPreciousMetalValue(Number(weightG), Number(purityPct), Number(rate24k), Number(making), Number(stonesMargin));
  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Explicitly separates intrinsic metal bullion value from craftsmanship labour, gemstone costs, and retail markup. Indicative worksheet estimate ONLY." tone="blue" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label>Piece Weight (g)<input type="number" step="any" value={weightG} onChange={(e) => setWeightG(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Purity (%)<input type="number" step="0.1" value={purityPct} onChange={(e) => setPurityPct(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>100% Fine Rate / g<input type="number" step="any" value={rate24k} onChange={(e) => setRate24k(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Craftsmanship Fee<input type="number" step="any" value={making} onChange={(e) => setMaking(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Stones & Margin<input type="number" step="any" value={stonesMargin} onChange={(e) => setStonesMargin(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Fine Metal Weight</div><div className="text-lg font-bold">{res.fineMetalGrams} g</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Intrinsic Metal Value</div><div className="text-lg font-bold">{res.pureMetalValue}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Craft + Stones + Margin</div><div className="text-lg font-bold">{res.craftsmanshipAndExtras}</div></div>
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-3"><div>Combined Piece Estimate</div><div className="text-lg font-bold">{res.totalIndicativePieceValue}</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function JewelleryMakingCostTool() {
  const [wt, setWt] = useState('8.2');
  const [rate, setRate] = useState('64');
  const [wastagePct, setWastagePct] = useState('6');
  const [stones, setStones] = useState('210');
  const [labour, setLabour] = useState('95');
  const [overhead, setOverhead] = useState('35');
  const [finishing, setFinishing] = useState('25');

  const res = calcJewelleryMakingCost({
    metalWeightG: Number(wt),
    metalPricePerG: Number(rate),
    wastagePct: Number(wastagePct),
    stoneCost: Number(stones),
    labourCharge: Number(labour),
    overheadCost: Number(overhead),
    finishingCost: Number(finishing),
  });

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Alloy Weight (g)<input type="number" step="any" value={wt} onChange={(e) => setWt(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Alloy Rate / g<input type="number" step="any" value={rate} onChange={(e) => setRate(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Wastage Allowance (%)<input type="number" step="0.5" value={wastagePct} onChange={(e) => setWastagePct(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Gemstones / Findings<input type="number" step="any" value={stones} onChange={(e) => setStones(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Making Labour<input type="number" step="any" value={labour} onChange={(e) => setLabour(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Workshop Overheads<input type="number" step="any" value={overhead} onChange={(e) => setOverhead(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Plating / Hallmarking<input type="number" step="any" value={finishing} onChange={(e) => setFinishing(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Base Metal Cost</div><div className="text-xl font-bold">{res.metalCost}</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Wastage Allowance</div><div className="text-xl font-bold">{res.wastageCost}</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Total Production Cost</div><div className="text-xl font-bold">{res.totalMakingCost}</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function JewelleryWastageTool() {
  const [startG, setStartG] = useState('25.00');
  const [finishedG, setFinishedG] = useState('21.40');
  const [recoveredG, setRecoveredG] = useState('3.15');

  const res = calcJewelleryWastage(Number(startG), Number(finishedG), Number(recoveredG));
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label>Starting Alloy Weight (g)<input type="number" step="any" value={startG} onChange={(e) => setStartG(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Finished Piece Weight (g)<input type="number" step="any" value={finishedG} onChange={(e) => setFinishedG(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Recovered Scrap / Filings (g)<input type="number" step="any" value={recoveredG} onChange={(e) => setRecoveredG(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Gross Scrap + Loss</div><div className="text-lg font-bold">{res.grossWastageG} g ({res.grossWastagePct}%)</div></div>
          <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3"><div>Net Unrecovered Loss</div><div className="text-lg font-bold">{res.netLossG} g</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Net Loss %</div><div className="text-lg font-bold">{res.netLossPct}%</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Finished Metal Yield</div><div className="text-lg font-bold">{res.yieldPct}%</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function JewelleryLabourChargeTool() {
  const [method, setMethod] = useState<'hourly' | 'perGram' | 'fixed' | 'pctMetal'>('perGram');
  const [hours, setHours] = useState('4.5');
  const [hourlyRate, setHourlyRate] = useState('45');
  const [grams, setGrams] = useState('14.2');
  const [perGramRate, setPerGramRate] = useState('12');
  const [fixedFee, setFixedFee] = useState('150');
  const [metalValue, setMetalValue] = useState('920');
  const [pctRate, setPctRate] = useState('14');

  const computed =
    method === 'hourly'
      ? Math.max(0, Number(hours || 0)) * Math.max(0, Number(hourlyRate || 0))
      : method === 'perGram'
        ? Math.max(0, Number(grams || 0)) * Math.max(0, Number(perGramRate || 0))
        : method === 'fixed'
          ? Math.max(0, Number(fixedFee || 0))
          : (Math.max(0, Number(metalValue || 0)) * Math.max(0, Number(pctRate || 0))) / 100;

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap gap-2">
        {[
          {id: 'perGram', label: 'Per-Gram Making Rate'},
          {id: 'hourly', label: 'Bench Hours × Rate'},
          {id: 'pctMetal', label: '% of Metal Value'},
          {id: 'fixed', label: 'Fixed Piece Fee'},
        ].map((m) => (
          <button key={m.id} type="button" onClick={() => setMethod(m.id as typeof method)} className={`px-3 py-1.5 rounded-lg font-semibold ${method === m.id ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 gap-3">
        {method === 'hourly' && (
          <>
            <label>Bench Work Hours<input type="number" step="0.25" value={hours} onChange={(e) => setHours(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Hourly Craft Rate<input type="number" step="any" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </>
        )}
        {method === 'perGram' && (
          <>
            <label>Piece Weight (g)<input type="number" step="0.01" value={grams} onChange={(e) => setGrams(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Making Charge / g<input type="number" step="any" value={perGramRate} onChange={(e) => setPerGramRate(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </>
        )}
        {method === 'pctMetal' && (
          <>
            <label>Metal Value Basis<input type="number" step="any" value={metalValue} onChange={(e) => setMetalValue(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Making Percentage (%)<input type="number" step="0.5" value={pctRate} onChange={(e) => setPctRate(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          </>
        )}
        {method === 'fixed' && (
          <label>Fixed Making Charge<input type="number" step="any" value={fixedFee} onChange={(e) => setFixedFee(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        )}
      </div>
      <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-4 font-mono">
        <div className="text-xs font-sans text-slate-500">Calculated Labour / Making Charge</div>
        <div className="text-2xl font-bold">{computed.toFixed(2)}</div>
      </div>
    </div>
  );
}

function ProfitMarginCalculatorTool() {
  const [mat, setMat] = useState('720');
  const [lab, setLab] = useState('140');
  const [ovh, setOvh] = useState('45');
  const [oth, setOth] = useState('35');
  const [sell, setSell] = useState('1350');

  const res = calcJewelleryProfitMargin(Number(mat), Number(lab), Number(ovh), Number(oth), Number(sell));
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label>Materials & Stones<input type="number" step="any" value={mat} onChange={(e) => setMat(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Labour<input type="number" step="any" value={lab} onChange={(e) => setLab(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Overhead<input type="number" step="any" value={ovh} onChange={(e) => setOvh(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Other Expenses<input type="number" step="any" value={oth} onChange={(e) => setOth(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Selling Price<input type="number" step="any" value={sell} onChange={(e) => setSell(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Total Cost</div><div className="text-xl font-bold">{res.totalCost}</div></div>
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-3"><div>Gross Profit</div><div className="text-xl font-bold">{res.grossProfit}</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Markup %</div><div className="text-xl font-bold">{res.markupPct}%</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Gross Margin %</div><div className="text-xl font-bold">{res.marginPct}%</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function SilverPurityValueTool() {
  const [fineness, setFineness] = useState('925');
  const [weightG, setWeightG] = useState('45');
  const [fineRateG, setFineRateG] = useState('1.05');

  const purityPct = Math.min(100, Math.max(0, Number(fineness || 0) / 10));
  const res = calcPreciousMetalValue(Number(weightG), purityPct, Number(fineRateG), 0, 0);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Indicative calculation from user-entered fineness & price ONLY. Does NOT verify silver authenticity or substitute for XRF/fire-assay hallmarking." tone="amber" />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label>Silver Fineness (‰)<select value={fineness} onChange={(e) => setFineness(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="999">999‰ Fine Silver (99.9%)</option><option value="958">958‰ Britannia Silver (95.8%)</option><option value="925">925‰ Sterling Silver (92.5%)</option><option value="900">900‰ Coin Silver (90.0%)</option><option value="800">800‰ European Silver (80.0%)</option></select></label>
        <label>Gross Weight (g)<input type="number" step="any" value={weightG} onChange={(e) => setWeightG(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>999 Fine Silver Rate / g<input type="number" step="any" value={fineRateG} onChange={(e) => setFineRateG(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {res.valid ? (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Purity</div><div className="text-xl font-bold">{purityPct.toFixed(1)}%</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Fine Silver Mass</div><div className="text-xl font-bold">{res.fineMetalGrams} g</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Indicative Silver Value</div><div className="text-xl font-bold">{res.pureMetalValue}</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{res.error}</div>
      )}
    </div>
  );
}

function PlatinumWeightValueTool() {
  const [fineness, setFineness] = useState('950');
  const [weight, setWeight] = useState('10');
  const [unit, setUnit] = useState<MetalWeightUnit>('g');
  const [ratePerG, setRatePerG] = useState('32.5');

  const wConv = convertPreciousMetalWeight(Number(weight), unit);
  const res = calcPreciousMetalValue(Number(wConv.g), Number(fineness) / 10, Number(ratePerG), 0, 0);

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label>Weight<input type="number" step="any" value={weight} onChange={(e) => setWeight(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
        <label>Unit<select value={unit} onChange={(e) => setUnit(e.target.value as MetalWeightUnit)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="g">Grams (g)</option><option value="ozt">Troy Oz (ozt)</option><option value="dwt">Pennyweights (dwt)</option></select></label>
        <label>Platinum Fineness (‰)<select value={fineness} onChange={(e) => setFineness(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="999">Pt999 (99.9%)</option><option value="950">Pt950 (95.0%)</option><option value="900">Pt900 (90.0%)</option><option value="850">Pt850 (85.0%)</option></select></label>
        <label>999 Fine Pt Rate / g<input type="number" step="any" value={ratePerG} onChange={(e) => setRatePerG(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
      </div>
      {wConv.valid && res.valid ? (
        <div className="grid grid-cols-3 gap-3 font-mono">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Gross Mass</div><div className="text-xl font-bold">{wConv.g} g</div></div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div>Fine Platinum Mass</div><div className="text-xl font-bold">{res.fineMetalGrams} g</div></div>
          <div className="rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 p-3"><div>Indicative Pt Value</div><div className="text-xl font-bold">{res.pureMetalValue}</div></div>
        </div>
      ) : (
        <div className="text-rose-600 font-semibold">{wConv.error || res.error}</div>
      )}
    </div>
  );
}

interface HallmarkPhotoRecord {
  id: string;
  kind: string;
  itemRef: string;
  hallmarkStamp: string;
  assayOffice: string;
  certDocRef: string;
  status: string;
  photoDataUrl: string;
}

function HallmarkRecordManager() {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<HallmarkPhotoRecord>('business', 'b20_jew_hallmarks');
  const [itemRef, setItemRef] = useState('');
  const [hallmarkStamp, setHallmarkStamp] = useState('');
  const [assayOffice, setAssayOffice] = useState('');
  const [certDocRef, setCertDocRef] = useState('');
  const [status, setStatus] = useState('User-Verified From Physical Stamp');
  const [photoDataUrl, setPhotoDataUrl] = useState('');

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 1_000_000) {
      showToast('Please select a photo under 1 MB.', 'error');
      return;
    }
    const r = new FileReader();
    r.onload = () => setPhotoDataUrl(String(r.result || ''));
    r.readAsDataURL(f);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemRef.trim() || !hallmarkStamp.trim()) {
      showToast('Item reference and hallmark stamp details are required.', 'error');
      return;
    }
    await saveItem({
      itemRef: itemRef.trim(),
      hallmarkStamp: hallmarkStamp.trim(),
      assayOffice: assayOffice.trim() || 'Not Recorded',
      certDocRef: certDocRef.trim() || '—',
      status,
      photoDataUrl,
    });
    setItemRef('');
    setHallmarkStamp('');
    setAssayOffice('');
    setCertDocRef('');
    setPhotoDataUrl('');
    showToast('Hallmark record saved locally.', 'success');
  };

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice text="Stores user-supplied hallmark stamps, assay office references, certificates, and photographs. Does NOT replace official assay office hallmarking." tone="amber" />
      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label>Piece / Inventory Ref *<input value={itemRef} onChange={(e) => setItemRef(e.target.value)} placeholder="JW-RG-104" className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Hallmark / Stamp Marks *<input value={hallmarkStamp} onChange={(e) => setHallmarkStamp(e.target.value)} placeholder="750 | Sponsor Mark | Anchor" className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Assay Office / Authority<input value={assayOffice} onChange={(e) => setAssayOffice(e.target.value)} placeholder="Birmingham Assay / BIS HUID" className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>Certificate / HUID Ref<input value={certDocRef} onChange={(e) => setCertDocRef(e.target.value)} placeholder="CERT-88241" className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
          <label>User Verification Status<select value={status} onChange={(e) => setStatus(e.target.value)} className="mt-1 w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>User-Verified From Physical Stamp</option><option>Assay Certificate Attached</option><option>Pending Hallmarking</option><option>Unmarked / Vintage Exempt</option></select></label>
          <label>Macro Photo (&lt;1MB)<input type="file" accept="image/*" onChange={handlePhoto} className="mt-1 w-full text-[11px]" /></label>
        </div>
        <button type="submit" className="px-3 py-1.5 rounded bg-blue-600 text-white font-semibold">Save Hallmark Record</button>
      </form>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="flex justify-between items-center">
          <span className="font-bold">Hallmark Records ({items.length})</span>
          <button type="button" onClick={() => downloadText(buildCsv(['Item', 'Stamp', 'Assay Office', 'Cert Ref', 'Status'], items.map((i) => [i.itemRef, i.hallmarkStamp, i.assayOffice, i.certDocRef, i.status])), 'jewellery-hallmarks.csv', 'text/csv;charset=utf-8')} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold">Export CSV</button>
        </div>
        {items.map((h) => (
          <div key={h.id} className="flex items-center justify-between gap-3 p-2.5 rounded border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
            <div className="flex items-center gap-3">
              {h.photoDataUrl && <img src={h.photoDataUrl} alt={h.itemRef} className="h-10 w-10 rounded object-cover border border-slate-300" />}
              <div>
                <div className="font-bold">{h.itemRef} — {h.hallmarkStamp}</div>
                <div className="text-[11px] text-slate-500">{h.assayOffice} · Ref: {h.certDocRef} · {h.status}</div>
              </div>
            </div>
            <button type="button" onClick={() => removeItem(h.id)} className="text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
