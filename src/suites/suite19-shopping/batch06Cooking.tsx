import React, {useEffect, useMemo, useState} from 'react';
import {AlertCircle, Pause, Play, RotateCcw, Star} from 'lucide-react';
import {PDFDocument, StandardFonts} from 'pdf-lib';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {runLazyTesseractOcr} from '../suite08-camera/cameraEngines';
import {
  FOOD_NUTRITION_DATASET,
  GAS_MARK_TABLE,
  INGREDIENT_DENSITIES,
  calcBakersPercentages,
  calcCoffeeBrewRatio,
  calcCostPerServingExtras,
  calcDoughHydration,
  calcRecipeIngredientCost,
  combineGroceryIngredients,
  convertIngredientUnit,
  convertOvenTemp,
  convertRecipeToSystem,
  parseNutritionLabelText,
  reverseBakersWeights,
  scaleCookingTime,
  scaleFoodNutrition,
  scaleIngredients,
  type IngredientUnit,
} from './cookingEngines';

function newUid(prefix: string): string {
  const r = new Uint32Array(1);
  crypto.getRandomValues(r);
  return `${prefix}_${Date.now()}_${r[0].toString(36)}`;
}

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

const CookingNotice: React.FC<{text: string}> = ({text}) => (
  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
    <span>{text}</span>
  </div>
);

export interface StoredRecipe {
  id: string;
  kind: 'b6_recipe';
  title: string;
  category: string;
  servings: number;
  prepMin: number;
  cookMin: number;
  favorite: boolean;
  ingredients: Array<{name: string; quantity: number; unit: string}>;
  instructions: string[];
  updatedAt: number;
}

const STARTER_RECIPES: Array<Omit<StoredRecipe, 'id' | 'updatedAt'>> = [
  {
    kind: 'b6_recipe',
    title: 'Everyday Sourdough Boule',
    category: 'Baking',
    servings: 8,
    prepMin: 25,
    cookMin: 40,
    favorite: true,
    ingredients: [
      {name: 'Bread Flour', quantity: 500, unit: 'g'},
      {name: 'Water', quantity: 350, unit: 'ml'},
      {name: 'Active Starter', quantity: 100, unit: 'g'},
      {name: 'Fine Sea Salt', quantity: 10, unit: 'g'},
    ],
    instructions: ['Mix flour and water for 30 min autolyse.', 'Add starter and salt; fold 4 times over 2 hours.', 'Bulk ferment, shape, chill overnight, bake at 230°C covered 20m then uncovered 20m.'],
  },
  {
    kind: 'b6_recipe',
    title: 'Garlic Lemon Roasted Chicken',
    category: 'Dinner',
    servings: 4,
    prepMin: 15,
    cookMin: 45,
    favorite: false,
    ingredients: [
      {name: 'Chicken Thighs', quantity: 800, unit: 'g'},
      {name: 'Olive Oil', quantity: 2, unit: 'tbsp'},
      {name: 'Garlic Cloves', quantity: 4, unit: 'clove'},
      {name: 'Lemon Juice', quantity: 30, unit: 'ml'},
    ],
    instructions: ['Toss chicken with olive oil, minced garlic, and lemon juice.', 'Roast at 200°C until internal temp reaches safe minimum.'],
  },
];

// #526 Recipe Manager
const RecipeManagerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [recipes, setRecipes] = useState<StoredRecipe[]>([]);
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Dinner');
  const [servings, setServings] = useState('4');
  const [prepMin, setPrepMin] = useState('15');
  const [cookMin, setCookMin] = useState('30');
  const [ingText, setIngText] = useState('250 g Flour\n180 ml Milk\n2 egg Egg');
  const [stepsText, setStepsText] = useState('Whisk wet and dry ingredients.\nBake until golden.');

  useEffect(() => {
    dbGetAll<StoredRecipe>('toolState').then((all) =>
      setRecipes(all.filter((x) => x.kind === 'b6_recipe').sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt))
    );
  }, []);

  const parseIngLines = (raw: string) =>
    raw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const m = /^(\d+(?:\.\d+)?)\s+(\S+)\s+(.+)$/.exec(line);
        if (m) return {quantity: Number(m[1]), unit: m[2], name: m[3]};
        return {quantity: 1, unit: 'unit', name: line};
      });

  const saveRecipe = async () => {
    if (!title.trim()) return;
    const rec: StoredRecipe = {
      id: newUid('rcp'),
      kind: 'b6_recipe',
      title: title.trim(),
      category: category.trim() || 'General',
      servings: Math.max(1, Number(servings) || 4),
      prepMin: Math.max(0, Number(prepMin) || 0),
      cookMin: Math.max(0, Number(cookMin) || 0),
      favorite: false,
      ingredients: parseIngLines(ingText),
      instructions: stepsText.split('\n').map((s) => s.trim()).filter(Boolean),
      updatedAt: Date.now(),
    };
    await dbPut('toolState', rec);
    setRecipes((p) => [rec, ...p]);
    setTitle('');
  };

  const loadStarters = async () => {
    const added: StoredRecipe[] = [];
    for (const st of STARTER_RECIPES) {
      const it: StoredRecipe = {...st, id: newUid('rcp'), updatedAt: Date.now()};
      await dbPut('toolState', it);
      added.push(it);
    }
    setRecipes((p) => [...added, ...p]);
  };

  const filtered = recipes.filter(
    (r) => !search.trim() || r.title.toLowerCase().includes(search.toLowerCase()) || r.category.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Add Recipe to Local Cookbook</h3>
            {recipes.length === 0 && (
              <button type="button" onClick={loadStarters} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">Load 2 Starter Recipes</button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Recipe title" className="col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={1} value={servings} onChange={(e) => setServings(e.target.value)} placeholder="Servings" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="flex gap-1">
              <input type="number" min={0} value={prepMin} onChange={(e) => setPrepMin(e.target.value)} title="Prep min" className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" min={0} value={cookMin} onChange={(e) => setCookMin(e.target.value)} title="Cook min" className="w-1/2 h-9 px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label>Ingredients (`qty unit name` per line)
              <textarea rows={4} value={ingText} onChange={(e) => setIngText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </label>
            <label>Instructions (one step per line)
              <textarea rows={4} value={stepsText} onChange={(e) => setStepsText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </label>
          </div>
          <button type="button" onClick={saveRecipe} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Recipe</button>
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-center gap-2">
            <h3 className="font-bold text-sm">Saved Recipes ({filtered.length})</h3>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search recipes or category..." className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          </div>
          {filtered.map((r) => (
            <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const upd = {...r, favorite: !r.favorite};
                      await dbPut('toolState', upd);
                      setRecipes((p) => p.map((x) => (x.id === r.id ? upd : x)));
                    }}
                    className={r.favorite ? 'text-amber-500' : 'text-slate-400'}
                    aria-label="Toggle favorite"
                  >
                    <Star className="w-4 h-4 fill-current" />
                  </button>
                  <strong className="text-sm">{r.title}</strong>
                  <span className="text-slate-500 font-mono">· {r.category} · {r.servings} servings · {r.prepMin}m prep / {r.cookMin}m cook</span>
                </div>
                <button type="button" onClick={async () => { await dbDelete('toolState', r.id); setRecipes((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-600">Delete</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                <ul className="list-disc pl-4 font-mono">{r.ingredients.map((i, idx) => <li key={idx}>{i.quantity} {i.unit} {i.name}</li>)}</ul>
                <ol className="list-decimal pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">{r.instructions.map((s, idx) => <li key={idx}>{s}</li>)}</ol>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #527 Recipe Scaler
const RecipeScalerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [savedRecipes, setSavedRecipes] = useState<StoredRecipe[]>([]);
  const [origServings, setOrigServings] = useState('4');
  const [targetServings, setTargetServings] = useState('6');
  const [rows, setRows] = useState<Array<{name: string; quantity: number; unit: string}>>([
    {name: 'All-Purpose Flour', quantity: 250, unit: 'g'},
    {name: 'Milk', quantity: 180, unit: 'ml'},
    {name: 'Salt', quantity: 1, unit: 'tsp'},
  ]);

  useEffect(() => {
    dbGetAll<StoredRecipe>('toolState').then((all) => setSavedRecipes(all.filter((x) => x.kind === 'b6_recipe')));
  }, []);

  const res = scaleIngredients(rows, Number(origServings), Number(targetServings));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {savedRecipes.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">Import from Recipe Manager (#526):</span>
              <select
                defaultValue=""
                onChange={(e) => {
                  const found = savedRecipes.find((r) => r.id === e.target.value);
                  if (found) {
                    setOrigServings(String(found.servings));
                    setRows(found.ingredients);
                  }
                }}
                className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="" disabled>Select saved recipe...</option>
                {savedRecipes.map((r) => <option key={r.id} value={r.id}>{r.title} ({r.servings} srv)</option>)}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <label>Original Servings<input type="number" min={1} value={origServings} onChange={(e) => setOrigServings(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>New Target Servings<input type="number" min={0.5} step="0.5" value={targetServings} onChange={(e) => setTargetServings(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-4 gap-2">
                <input value={r.name} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? {...x, name: e.target.value} : x)))} placeholder="Ingredient" className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" step="0.1" value={r.quantity} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? {...x, quantity: Number(e.target.value)} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <input value={r.unit} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? {...x, unit: e.target.value} : x)))} placeholder="Unit" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            ))}
            <button type="button" onClick={() => setRows((p) => [...p, {name: '', quantity: 1, unit: 'g'}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Ingredient</button>
          </div>
          {res.ok ? (
            <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 space-y-1.5 font-mono">
              <div className="font-sans font-bold">Scaling Factor: ×{res.factor}</div>
              {res.scaled.map((s, idx) => (
                <div key={idx} className="flex flex-wrap justify-between gap-2 border-b border-slate-200 dark:border-slate-800 py-1 last:border-0">
                  <span><strong>{s.formattedQty} {s.unit}</strong> {s.name} <span className="text-slate-400">(orig {s.originalQty})</span></span>
                  {s.reviewNote && <span className="font-sans text-amber-600">{s.reviewNote}</span>}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #528 Ingredient Unit Converter
const IngredientUnitConverterB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [amount, setAmount] = useState('1');
  const [fromUnit, setFromUnit] = useState<IngredientUnit>('cup');
  const [toUnit, setToUnit] = useState<IngredientUnit>('g');
  const [ingredientId, setIngredientId] = useState('ap_flour');

  const res = convertIngredientUnit({amount: Number(amount), fromUnit, toUnit, ingredientId});
  const units: IngredientUnit[] = ['g', 'kg', 'oz', 'lb', 'ml', 'l', 'tsp', 'tbsp', 'cup'];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CookingNotice text="Weight ↔ volume conversions depend strictly on ingredient density (e.g., 1 cup flour ≈ 125 g vs 1 cup honey ≈ 336 g). Packed/sifted compaction varies slightly." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label>Ingredient Density
              <select value={ingredientId} onChange={(e) => setIngredientId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {INGREDIENT_DENSITIES.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
            <label>Amount<input type="number" step="0.1" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>From Unit
              <select value={fromUnit} onChange={(e) => setFromUnit(e.target.value as IngredientUnit)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                {units.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
            <label>To Unit
              <select value={toUnit} onChange={(e) => setToUnit(e.target.value as IngredientUnit)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono">
                {units.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
          </div>
          {res.ok ? (
            <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
              <div className="text-2xl font-bold text-blue-600">{amount} {fromUnit} = {res.value} {toUnit}</div>
              <div className="font-sans text-slate-500">{res.formulaNote}</div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #529 Cooking Time Scaler
const CookingTimeScalerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [origMin, setOrigMin] = useState('35');
  const [origBatch, setOrigBatch] = useState('4');
  const [targetBatch, setTargetBatch] = useState('8');
  const res = scaleCookingTime(Number(origMin), Number(origBatch), Number(targetBatch));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CookingNotice text="Thermal warning: Doubling a recipe rarely doubles cooking time. Heat penetrates by depth and pan surface area — never blindly multiply oven or stovetop times." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <label>Original Time (min)<input type="number" value={origMin} onChange={(e) => setOrigMin(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Original Batch / Servings<input type="number" value={origBatch} onChange={(e) => setOrigBatch(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>New Batch / Servings<input type="number" value={targetBatch} onChange={(e) => setTargetBatch(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {res.ok ? (
            <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 space-y-2">
              <div className="font-mono text-lg font-bold text-blue-600">Suggested Check Window: {res.suggestedRangeMin[0]} – {res.suggestedRangeMin[1]} minutes</div>
              <div className="font-mono text-slate-500">Pure linear proportion (usually overestimates): {res.linearEstimateMin} min</div>
              <div className="text-slate-600 dark:text-slate-300">{res.guidance}</div>
            </div>
          ) : (
            <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #530 Oven Temperature Reference
const OvenTempRefB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [temp, setTemp] = useState('180');
  const [unit, setUnit] = useState<'C' | 'F'>('C');
  const conv = convertOvenTemp(Number(temp) || 0, unit);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label>Temperature<input type="number" value={temp} onChange={(e) => setTemp(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Input Scale
              <select value={unit} onChange={(e) => setUnit(e.target.value as 'C' | 'F')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option value="C">Celsius (°C)</option><option value="F">Fahrenheit (°F)</option></select>
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Conventional °C</div><div className="text-xl font-bold">{conv.celsius} °C</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Conventional °F</div><div className="text-xl font-bold">{conv.fahrenheit} °F</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Fan / Convection (-20°C)</div><div className="text-xl font-bold text-blue-600">{conv.fanCelsius}°C / {conv.fanFahrenheit}°F</div></div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Nearest Gas Mark</div><div className="text-sm font-bold">{conv.nearestGasMark}</div></div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 font-mono">
            {GAS_MARK_TABLE.map((row) => (
              <div key={row.mark} className="p-2 rounded border border-slate-200 dark:border-slate-800">
                <strong>Gas {row.mark}</strong> · {row.celsius}°C / {row.fahrenheit}°F
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #531 Kitchen Timer Board
interface KitchenTimer {
  id: string;
  label: string;
  initialSec: number;
  leftSec: number;
  running: boolean;
}

const KitchenTimerBoardB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [timers, setTimers] = useState<KitchenTimer[]>([
    {id: 'kt1', label: 'Pasta Boil', initialSec: 540, leftSec: 540, running: false},
    {id: 'kt2', label: 'Sauce Simmer', initialSec: 900, leftSec: 900, running: false},
  ]);
  const [newLabel, setNewLabel] = useState('Oven Roast');
  const [newMins, setNewMins] = useState('20');
  const [finishedAlert, setFinishedAlert] = useState('');

  const playChime = (label: string) => {
    setFinishedAlert(`Timer finished: ${label}`);
    try {
      const ctx = new AudioContext();
      const o = ctx.createOscillator();
      o.frequency.value = 784;
      o.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.35);
      o.onended = () => ctx.close();
    } catch {}
  };

  useEffect(() => {
    const anyRunning = timers.some((t) => t.running);
    if (!anyRunning) return;
    const id = setInterval(() => {
      setTimers((prev) =>
        prev.map((t) => {
          if (!t.running) return t;
          if (t.leftSec <= 1) {
            playChime(t.label);
            return {...t, leftSec: 0, running: false};
          }
          return {...t, leftSec: t.leftSec - 1};
        })
      );
    }, 1000);
    return () => clearInterval(id);
  }, [timers]);

  const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        {finishedAlert && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-400 text-emerald-800 dark:text-emerald-200 font-semibold flex justify-between">
            <span>{finishedAlert}</span>
            <button type="button" onClick={() => setFinishedAlert('')}>Dismiss</button>
          </div>
        )}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2">
          <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Timer label" className="flex-1 min-w-[160px] h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="number" min={1} value={newMins} onChange={(e) => setNewMins(e.target.value)} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button
            type="button"
            onClick={() => {
              const sec = Math.max(10, Math.round((Number(newMins) || 5) * 60));
              setTimers((p) => [...p, {id: newUid('kt'), label: newLabel.trim() || 'Timer', initialSec: sec, leftSec: sec, running: false}]);
            }}
            className="h-9 px-4 rounded bg-blue-600 text-white font-semibold"
          >
            + Add Timer
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {timers.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex justify-between items-center gap-2">
                <input value={t.label} onChange={(e) => setTimers((p) => p.map((x) => (x.id === t.id ? {...x, label: e.target.value} : x)))} className="font-bold text-sm bg-transparent border-b border-transparent focus:border-slate-400 outline-none" />
                <button type="button" onClick={() => setTimers((p) => p.filter((x) => x.id !== t.id))} className="text-rose-600">Remove</button>
              </div>
              <div className="font-mono text-3xl font-bold tabular-nums text-blue-600">{fmt(t.leftSec)}</div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setTimers((p) => p.map((x) => (x.id === t.id ? {...x, running: !x.running} : x)))} className="px-3 py-1.5 rounded bg-blue-600 text-white font-medium flex items-center gap-1">
                  {t.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />} {t.running ? 'Pause' : 'Start'}
                </button>
                <button type="button" onClick={() => setTimers((p) => p.map((x) => (x.id === t.id ? {...x, running: false, leftSec: x.initialSec} : x)))} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1">
                  <RotateCcw className="w-3.5 h-3.5" /> Reset
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #532 Food Portion Calculator
const FoodPortionCalcB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [basePortions, setBasePortions] = useState('2');
  const [desiredPortions, setDesiredPortions] = useState('5');
  const [rows, setRows] = useState([
    {name: 'Dry Rice', qty: 180, unit: 'g'},
    {name: 'Water', qty: 360, unit: 'ml'},
    {name: 'Chicken Breast', qty: 300, unit: 'g'},
  ]);

  const ratio = Number(basePortions) > 0 ? Number(desiredPortions) / Number(basePortions) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <label>Original Portions<input type="number" min={1} value={basePortions} onChange={(e) => setBasePortions(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Desired Portions<input type="number" min={1} value={desiredPortions} onChange={(e) => setDesiredPortions(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {rows.map((r, idx) => (
          <div key={idx} className="grid grid-cols-5 gap-2 items-center">
            <input value={r.name} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? {...x, name: e.target.value} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" value={r.qty} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? {...x, qty: Number(e.target.value)} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={r.unit} onChange={(e) => setRows((p) => p.map((x, i) => (i === idx ? {...x, unit: e.target.value} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="font-mono font-bold text-blue-600">{(r.qty * ratio).toFixed(1)} {r.unit}</div>
          </div>
        ))}
        <button type="button" onClick={() => setRows((p) => [...p, {name: '', qty: 100, unit: 'g'}])} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">+ Add Item Row</button>
      </div>
    </ToolShell>
  );
};

// #533 Meal Planner
export interface MealPlanEntry {
  id: string;
  kind: 'b6_meal_plan';
  dateYmd: string;
  slot: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
  mealTitle: string;
  recipeId?: string;
}

const MealPlannerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [meals, setMeals] = useState<MealPlanEntry[]>([]);
  const [recipes, setRecipes] = useState<StoredRecipe[]>([]);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [slot, setSlot] = useState<MealPlanEntry['slot']>('Dinner');
  const [mealTitle, setMealTitle] = useState('');
  const [selectedRecipeId, setSelectedRecipeId] = useState('');

  useEffect(() => {
    dbGetAll<MealPlanEntry | StoredRecipe>('toolState').then((all) => {
      setMeals(all.filter((x): x is MealPlanEntry => x.kind === 'b6_meal_plan').sort((a, b) => a.dateYmd.localeCompare(b.dateYmd)));
      setRecipes(all.filter((x): x is StoredRecipe => x.kind === 'b6_recipe'));
    });
  }, []);

  const addMeal = async () => {
    const rec = recipes.find((r) => r.id === selectedRecipeId);
    const title = mealTitle.trim() || rec?.title || '';
    if (!title) return;
    const item: MealPlanEntry = {
      id: newUid('meal'),
      kind: 'b6_meal_plan',
      dateYmd,
      slot,
      mealTitle: title,
      recipeId: rec?.id,
    };
    await dbPut('toolState', item);
    setMeals((p) => [...p, item].sort((a, b) => a.dateYmd.localeCompare(b.dateYmd)));
    setMealTitle('');
    setSelectedRecipeId('');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={slot} onChange={(e) => setSlot(e.target.value as MealPlanEntry['slot'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Breakfast</option><option>Lunch</option><option>Dinner</option><option>Snack</option>
            </select>
            <select value={selectedRecipeId} onChange={(e) => setSelectedRecipeId(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">Custom meal text...</option>
              {recipes.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
            </select>
            <input value={mealTitle} onChange={(e) => setMealTitle(e.target.value)} placeholder="Or type meal name..." className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <button type="button" onClick={addMeal} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Assign Meal to Calendar</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {meals.length === 0 && <div className="p-4 text-slate-500">No meals planned yet.</div>}
          {meals.map((m) => (
            <div key={m.id} className="p-3 flex justify-between items-center">
              <span><strong className="font-mono">{m.dateYmd}</strong> · <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{m.slot}</span> · <strong>{m.mealTitle}</strong></span>
              <button type="button" onClick={async () => { await dbDelete('toolState', m.id); setMeals((p) => p.filter((x) => x.id !== m.id)); }} className="text-rose-600">Remove</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #534 Meal Prep Planner
interface PrepTask {
  id: string;
  kind: 'b6_meal_prep';
  prepDate: string;
  task: string;
  done: boolean;
}

const MealPrepPlannerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [tasks, setTasks] = useState<PrepTask[]>([]);
  const [meals, setMeals] = useState<MealPlanEntry[]>([]);
  const [recipes, setRecipes] = useState<StoredRecipe[]>([]);
  const [prepDate, setPrepDate] = useState(todayYmd);
  const [taskText, setTaskText] = useState('');

  useEffect(() => {
    dbGetAll<PrepTask | MealPlanEntry | StoredRecipe>('toolState').then((all) => {
      setTasks(all.filter((x): x is PrepTask => x.kind === 'b6_meal_prep'));
      setMeals(all.filter((x): x is MealPlanEntry => x.kind === 'b6_meal_plan'));
      setRecipes(all.filter((x): x is StoredRecipe => x.kind === 'b6_recipe'));
    });
  }, []);

  const generateFromPlannedMeals = async () => {
    const created: PrepTask[] = [];
    for (const m of meals) {
      const rec = recipes.find((r) => r.id === m.recipeId);
      const label = rec ? `Prep "${m.mealTitle}" (${rec.ingredients.length} ingredients)` : `Prep ${m.slot}: ${m.mealTitle}`;
      const it: PrepTask = {id: newUid('prep'), kind: 'b6_meal_prep', prepDate, task: label, done: false};
      await dbPut('toolState', it);
      created.push(it);
    }
    setTasks((p) => [...created, ...p]);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CookingNotice text="Organizes personal prep steps and dates only; always follow safe refrigeration and thawing practices for perishable ingredients." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input type="date" value={prepDate} onChange={(e) => setPrepDate(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={taskText} onChange={(e) => setTaskText(e.target.value)} placeholder="Manual prep step (e.g. Chop onions, cook rice batch)" className="flex-1 min-w-[200px] h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={async () => {
                if (!taskText.trim()) return;
                const it: PrepTask = {id: newUid('prep'), kind: 'b6_meal_prep', prepDate, task: taskText.trim(), done: false};
                await dbPut('toolState', it);
                setTasks((p) => [it, ...p]);
                setTaskText('');
              }}
              className="h-9 px-3 rounded bg-blue-600 text-white font-semibold"
            >
              Add Step
            </button>
            {meals.length > 0 && (
              <button type="button" onClick={generateFromPlannedMeals} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 font-medium">
                Import {meals.length} Planned Meals (#533)
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {tasks.map((t) => (
              <div key={t.id} className="py-2 flex justify-between items-center gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={t.done} onChange={async () => { const u = {...t, done: !t.done}; await dbPut('toolState', u); setTasks((p) => p.map((x) => (x.id === u.id ? u : x))); }} />
                  <span className={t.done ? 'line-through text-slate-400' : ''}><span className="font-mono text-slate-500 mr-2">{t.prepDate}</span>{t.task}</span>
                </label>
                <button type="button" onClick={async () => { await dbDelete('toolState', t.id); setTasks((p) => p.filter((x) => x.id !== t.id)); }} className="text-rose-600">Del</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #535 Grocery List Generator
const GroceryListGeneratorB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [recipes, setRecipes] = useState<StoredRecipe[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [manualText, setManualText] = useState('200 g Pasta\n1 can Tomatoes\n50 g Flour');
  const [pushedMsg, setPushedMsg] = useState('');

  useEffect(() => {
    dbGetAll<StoredRecipe>('toolState').then((all) => setRecipes(all.filter((x) => x.kind === 'b6_recipe')));
  }, []);

  const combined = useMemo(() => {
    const items = [];
    for (const r of recipes) {
      if (selectedIds.includes(r.id)) {
        for (const ing of r.ingredients) items.push({name: ing.name, quantity: ing.quantity, unit: ing.unit, category: r.category});
      }
    }
    for (const line of manualText.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const m = /^(\d+(?:\.\d+)?)\s+(\S+)\s+(.+)$/.exec(line);
      if (m) items.push({quantity: Number(m[1]), unit: m[2], name: m[3], category: 'Pantry'});
      else items.push({quantity: 1, unit: 'unit', name: line, category: 'Pantry'});
    }
    return combineGroceryIngredients(items);
  }, [recipes, selectedIds, manualText]);

  const sendToShoppingList = async () => {
    for (const c of combined) {
      await dbPut('toolState', {
        id: newUid('shpit'),
        kind: 'b6_shopping_list',
        listName: 'Groceries',
        name: `${c.name} (${c.quantity} ${c.unit})`,
        qty: 1,
        estPrice: 0,
        category: c.category,
        purchased: false,
      });
    }
    setPushedMsg(`Sent ${combined.length} grocery items to Shopping List Manager (#576).`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {recipes.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-bold">Select Recipes (#526) to Combine:</div>
              <div className="flex flex-wrap gap-2">
                {recipes.map((r) => (
                  <label key={r.id} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={selectedIds.includes(r.id)} onChange={() => setSelectedIds((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id]))} />
                    <span>{r.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <label className="block">Additional Manual Items (`qty unit name`)
            <textarea rows={3} value={manualText} onChange={(e) => setManualText(e.target.value)} className="w-full p-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={sendToShoppingList} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Add All to Shopping List (#576)</button>
            <button type="button" onClick={() => downloadText(combined.map((c) => `[ ] ${c.quantity} ${c.unit} ${c.name} (${c.category})`).join('\n'), 'grocery-list.txt')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export TXT</button>
          </div>
          {pushedMsg && <div className="text-emerald-600 font-medium">{pushedMsg}</div>}
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
            {combined.map((c, idx) => (
              <div key={idx} className="p-2.5 flex justify-between items-center font-mono">
                <span><strong>{c.quantity} {c.unit}</strong> {c.name}</span>
                <span className="font-sans text-slate-500">{c.incompatibleConflict ? 'Separate units kept' : c.category}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #536 Food Calorie Log
interface CalorieLogRecord {
  id: string;
  kind: 'b6_food_calorie_log';
  dateYmd: string;
  foodName: string;
  portionLabel: string;
  kcal: number;
  proteinG?: number;
  source: string;
  createdAt: number;
}

const FoodCalorieLogB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [logs, setLogs] = useState<CalorieLogRecord[]>([]);
  const [dateYmd, setDateYmd] = useState(todayYmd);
  const [refId, setRefId] = useState('');
  const [foodName, setFoodName] = useState('');
  const [portionLabel, setPortionLabel] = useState('1 serving');
  const [kcal, setKcal] = useState('250');

  useEffect(() => {
    dbGetAll<CalorieLogRecord>('toolState').then((all) =>
      setLogs(all.filter((x) => x.kind === 'b6_food_calorie_log').sort((a, b) => b.createdAt - a.createdAt))
    );
  }, []);

  const pickRef = (id: string) => {
    setRefId(id);
    const f = FOOD_NUTRITION_DATASET.find((x) => x.id === id);
    if (f) {
      const scaled = scaleFoodNutrition(f, 'perServing');
      setFoodName(f.name);
      setPortionLabel(f.servingLabel);
      setKcal(String(scaled.kcal));
    }
  };

  const todayKcal = logs.filter((l) => l.dateYmd === dateYmd).reduce((s, l) => s + l.kcal, 0);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CookingNotice text="Uses explicit manual entries or our built-in verified USDA FDC reference subset — never invents nutrition figures for unlisted dishes." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="font-mono text-xl font-bold text-blue-600">Total for {dateYmd}: {todayKcal} kcal</div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input type="date" value={dateYmd} onChange={(e) => setDateYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <select value={refId} onChange={(e) => pickRef(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="">Manual entry or USDA Ref...</option>
              {FOOD_NUTRITION_DATASET.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.servingLabel})</option>)}
            </select>
            <input value={foodName} onChange={(e) => setFoodName(e.target.value)} placeholder="Food name" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={portionLabel} onChange={(e) => setPortionLabel(e.target.value)} placeholder="Portion" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex gap-1">
              <input type="number" value={kcal} onChange={(e) => setKcal(e.target.value)} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <button
                type="button"
                onClick={async () => {
                  if (!foodName.trim()) return;
                  const it: CalorieLogRecord = {
                    id: newUid('kcal'),
                    kind: 'b6_food_calorie_log',
                    dateYmd,
                    foodName: foodName.trim(),
                    portionLabel: portionLabel.trim() || '1 serving',
                    kcal: Math.max(0, Math.round(Number(kcal) || 0)),
                    source: refId ? 'USDA FDC Ref' : 'Manual Entry',
                    createdAt: Date.now(),
                  };
                  await dbPut('toolState', it);
                  setLogs((p) => [it, ...p]);
                  setFoodName('');
                  setRefId('');
                }}
                className="flex-1 h-9 px-3 rounded bg-blue-600 text-white font-semibold"
              >
                Log
              </button>
            </div>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {logs.map((l) => (
              <div key={l.id} className="py-2 flex justify-between items-center">
                <span><strong>{l.foodName}</strong> ({l.portionLabel}) · <strong className="font-mono">{l.kcal} kcal</strong> · <span className="text-slate-400">{l.dateYmd} · {l.source}</span></span>
                <button type="button" onClick={async () => { await dbDelete('toolState', l.id); setLogs((p) => p.filter((x) => x.id !== l.id)); }} className="text-rose-600">Del</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #537 Nutrition Label Reader
const NutritionLabelReaderB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ocrStatus, setOcrStatus] = useState('');
  const [rawText, setRawText] = useState('Serving Size: 1 cup (240 mL)\nCalories: 150\nTotal Fat: 8g\nTotal Carbohydrate: 12g\nTotal Sugars: 11g\nProtein: 8g\nSodium: 125mg');
  const [fields, setFields] = useState(() => parseNutritionLabelText(rawText));
  const [itemTitle, setItemTitle] = useState('Scanned Food Item');
  const [savedMsg, setSavedMsg] = useState('');

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    setOcrStatus('Running local Tesseract OCR...');
    try {
      const res = await runLazyTesseractOcr(file, (msg, pct) => setOcrStatus(`${msg} (${pct}%)`));
      setRawText(res.text);
      setFields(parseNutritionLabelText(res.text));
      setOcrStatus(`OCR finished (${res.confidence}% confidence). Please inspect and edit values below before saving.`);
    } catch (e) {
      setOcrStatus(e instanceof Error ? e.message : 'OCR failed — enter label figures manually below.');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CookingNotice text="OCR text extraction from nutrition labels can misread small fonts or fractions. Always confirm and correct extracted fields below before saving to your Calorie Log (#536)." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <input type="file" accept="image/*" onChange={(e) => handleUpload(e.target.files?.[0])} className="text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-blue-600 file:text-white" />
            <button type="button" onClick={() => setFields(parseNutritionLabelText(rawText))} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Re-parse Text</button>
            {ocrStatus && <span className="text-blue-600">{ocrStatus}</span>}
          </div>
          <textarea rows={4} value={rawText} onChange={(e) => setRawText(e.target.value)} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label>Food Name<input value={itemTitle} onChange={(e) => setItemTitle(e.target.value)} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" /></label>
            <label>Serving Size<input value={fields.servingSize} onChange={(e) => setFields({...fields, servingSize: e.target.value})} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Calories (kcal)<input value={fields.calories} onChange={(e) => setFields({...fields, calories: e.target.value})} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Protein (g)<input value={fields.proteinG} onChange={(e) => setFields({...fields, proteinG: e.target.value})} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Carbs (g)<input value={fields.carbsG} onChange={(e) => setFields({...fields, carbsG: e.target.value})} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Total Fat (g)<input value={fields.fatG} onChange={(e) => setFields({...fields, fatG: e.target.value})} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Sugars (g)<input value={fields.sugarsG} onChange={(e) => setFields({...fields, sugarsG: e.target.value})} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Sodium (mg)<input value={fields.sodiumMg} onChange={(e) => setFields({...fields, sodiumMg: e.target.value})} className="w-full h-8 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          <button
            type="button"
            onClick={async () => {
              await dbPut('toolState', {
                id: newUid('kcal'),
                kind: 'b6_food_calorie_log',
                dateYmd: todayYmd(),
                foodName: itemTitle.trim() || 'Label Entry',
                portionLabel: fields.servingSize || '1 serving',
                kcal: Math.round(Number(fields.calories) || 0),
                source: 'Verified Label Reader',
                createdAt: Date.now(),
              });
              setSavedMsg('Verified label saved to Food Calorie Log (#536).');
            }}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold"
          >
            Confirm & Save to Calorie Log
          </button>
          {savedMsg && <div className="text-emerald-600 font-medium">{savedMsg}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// #538 Food Nutrient Comparison
const FoodNutrientComparisonB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [foodAId, setFoodAId] = useState('chicken_breast');
  const [foodBId, setFoodBId] = useState('lentils');
  const [mode, setMode] = useState<'per100g' | 'perServing'>('per100g');

  const foodA = FOOD_NUTRITION_DATASET.find((f) => f.id === foodAId) || FOOD_NUTRITION_DATASET[0];
  const foodB = FOOD_NUTRITION_DATASET.find((f) => f.id === foodBId) || FOOD_NUTRITION_DATASET[1];
  const a = scaleFoodNutrition(foodA, mode);
  const b = scaleFoodNutrition(foodB, mode);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label>Food A
              <select value={foodAId} onChange={(e) => setFoodAId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {FOOD_NUTRITION_DATASET.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </label>
            <label>Food B
              <select value={foodBId} onChange={(e) => setFoodBId(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {FOOD_NUTRITION_DATASET.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </label>
            <label>Comparison Basis
              <select value={mode} onChange={(e) => setMode(e.target.value as 'per100g' | 'perServing')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="per100g">Per 100 g</option>
                <option value="perServing">Per Typical Serving</option>
              </select>
            </label>
          </div>
          <table className="w-full text-left border-collapse font-mono">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 font-sans text-slate-500">
                <th className="py-2">Nutrient</th>
                <th className="py-2">{foodA.name} ({mode === 'per100g' ? '100g' : foodA.servingLabel})</th>
                <th className="py-2">{foodB.name} ({mode === 'per100g' ? '100g' : foodB.servingLabel})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              <tr><td className="py-2 font-sans">Energy (kcal)</td><td>{a.kcal}</td><td>{b.kcal}</td></tr>
              <tr><td className="py-2 font-sans">Protein (g)</td><td>{a.proteinG}</td><td>{b.proteinG}</td></tr>
              <tr><td className="py-2 font-sans">Carbohydrates (g)</td><td>{a.carbsG}</td><td>{b.carbsG}</td></tr>
              <tr><td className="py-2 font-sans">Total Fat (g)</td><td>{a.fatG}</td><td>{b.fatG}</td></tr>
              <tr><td className="py-2 font-sans">Dietary Fiber (g)</td><td>{a.fiberG}</td><td>{b.fiberG}</td></tr>
              <tr><td className="py-2 font-sans">Sodium (mg)</td><td>{a.sodiumMg}</td><td>{b.sodiumMg}</td></tr>
            </tbody>
          </table>
          <div className="text-slate-500">Source: Built-in verified {foodA.source} values; unmeasured fields display N/A rather than assumed zeroes.</div>
        </div>
      </div>
    </ToolShell>
  );
};

// #539 Food Cost Calculator
const FoodCostCalcB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [servings, setServings] = useState('4');
  const [currency, setCurrency] = useState('$');
  const [rows, setRows] = useState([
    {name: 'Flour', usedQty: '300', packageQty: '1000', packagePrice: '2.50'},
    {name: 'Butter', usedQty: '125', packageQty: '250', packagePrice: '3.20'},
    {name: 'Vanilla Extract', usedQty: '5', packageQty: '50', packagePrice: ''},
  ]);

  const res = calcRecipeIngredientCost(rows, Number(servings));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label>Recipe Servings<input type="number" min={1} value={servings} onChange={(e) => setServings(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label>Currency Symbol<input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          </div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
              <input value={r.name} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? {...x, name: e.target.value} : x)))} placeholder="Ingredient" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input type="number" value={r.usedQty} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? {...x, usedQty: e.target.value} : x)))} placeholder="Used qty" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" value={r.packageQty} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? {...x, packageQty: e.target.value} : x)))} placeholder="Pack qty" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" step="0.01" value={r.packagePrice} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? {...x, packagePrice: e.target.value} : x)))} placeholder="Pack price" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <div className="font-mono">
                {res.rows[i].missingPrice ? <span className="text-amber-600 font-sans">Missing price</span> : <strong>{currency}{res.rows[i].lineCost}</strong>}
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setRows((p) => [...p, {name: '', usedQty: '100', packageQty: '500', packagePrice: ''}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Ingredient</button>
          <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono flex flex-wrap justify-between gap-2">
            <span>Total Known Cost: <strong>{currency}{res.totalCost}</strong></span>
            <span>Cost Per Serving: <strong className="text-blue-600 text-base">{currency}{res.costPerServing}</strong></span>
            {res.missingCount > 0 && <span className="font-sans text-amber-600">{res.missingCount} item(s) missing price excluded from total.</span>}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #540 Cost Per Serving Calculator
const CostPerServingB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [baseCost, setBaseCost] = useState('18.50');
  const [servings, setServings] = useState('6');
  const [extras, setExtras] = useState([
    {label: 'Containers / Packaging', amount: '2.40'},
    {label: 'Prep Energy / Overhead', amount: '1.10'},
  ]);
  const res = calcCostPerServingExtras(baseCost, Number(servings), extras);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <label>Total Ingredient / Recipe Cost ($)<input type="number" step="0.01" value={baseCost} onChange={(e) => setBaseCost(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          <label>Servings Produced<input type="number" min={1} value={servings} onChange={(e) => setServings(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {extras.map((e, i) => (
          <div key={i} className="grid grid-cols-3 gap-2">
            <input value={e.label} onChange={(ev) => setExtras((p) => p.map((x, idx) => (idx === i ? {...x, label: ev.target.value} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.01" value={e.amount} onChange={(ev) => setExtras((p) => p.map((x, idx) => (idx === i ? {...x, amount: ev.target.value} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        ))}
        <button type="button" onClick={() => setExtras((p) => [...p, {label: 'Extra Component', amount: '0.00'}])} className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Cost Component</button>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Base Food</div><div className="font-bold text-base">${res.baseCost}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Additional Costs</div><div className="font-bold text-base">${res.extrasTotal}</div></div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950"><div className="text-slate-500 font-sans">Total Batch</div><div className="font-bold text-base">${res.grandTotal}</div></div>
          <div className="p-3 rounded bg-blue-50 dark:bg-blue-950/30"><div className="text-slate-500 font-sans">Per Serving</div><div className="font-bold text-lg text-blue-600">${res.perServing}</div></div>
        </div>
      </div>
    </ToolShell>
  );
};

// #541 Kitchen Inventory Manager
interface KitchenStockItem {
  id: string;
  kind: 'b6_kitchen_inventory';
  name: string;
  qty: number;
  unit: string;
  lowThreshold: number;
  location: 'Pantry' | 'Fridge' | 'Freezer';
  expiryYmd: string;
}

const KitchenInventoryB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<KitchenStockItem[]>([]);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('2');
  const [unit, setUnit] = useState('pcs');
  const [lowThreshold, setLowThreshold] = useState('1');
  const [location, setLocation] = useState<KitchenStockItem['location']>('Pantry');
  const [expiryYmd, setExpiryYmd] = useState('');

  useEffect(() => {
    dbGetAll<KitchenStockItem>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b6_kitchen_inventory')));
  }, []);

  const add = async () => {
    if (!name.trim()) return;
    const it: KitchenStockItem = {
      id: newUid('kinv'),
      kind: 'b6_kitchen_inventory',
      name: name.trim(),
      qty: Math.max(0, Number(qty) || 0),
      unit: unit.trim() || 'unit',
      lowThreshold: Math.max(0, Number(lowThreshold) || 1),
      location,
      expiryYmd,
    };
    await dbPut('toolState', it);
    setItems((p) => [it, ...p]);
    setName('');
  };

  const adjust = async (it: KitchenStockItem, delta: number) => {
    const upd = {...it, qty: Math.max(0, Number((it.qty + delta).toFixed(2)))};
    await dbPut('toolState', upd);
    setItems((p) => p.map((x) => (x.id === it.id ? upd : x)));
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ingredient" className="col-span-2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex gap-1">
            <input type="number" step="0.5" value={qty} onChange={(e) => setQty(e.target.value)} className="w-16 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="unit" className="w-16 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <select value={location} onChange={(e) => setLocation(e.target.value as KitchenStockItem['location'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option>Pantry</option><option>Fridge</option><option>Freezer</option>
          </select>
          <input type="number" min={0} value={lowThreshold} onChange={(e) => setLowThreshold(e.target.value)} title="Low stock threshold" placeholder="Min" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="flex gap-1">
            <input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="flex-1 h-9 px-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <button type="button" onClick={add} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">Add</button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {items.map((it) => {
            const isLow = it.qty <= it.lowThreshold;
            return (
              <div key={it.id} className="p-3 flex flex-wrap justify-between items-center gap-2">
                <div>
                  <strong>{it.name}</strong> · <span className="font-mono">{it.qty} {it.unit}</span> · <span className="text-slate-500">{it.location}</span>
                  {it.expiryYmd && <span className="ml-2 font-mono text-slate-400">Exp {it.expiryYmd}</span>}
                  {isLow && <span className="ml-2 text-amber-600 font-semibold">Low Stock</span>}
                </div>
                <div className="flex gap-1.5 font-mono">
                  <button type="button" onClick={() => adjust(it, -1)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">-1</button>
                  <button type="button" onClick={() => adjust(it, 1)} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">+1</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600 font-sans ml-1">Del</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #542 Food Expiry Tracker
interface FoodExpiryEntry {
  id: string;
  kind: 'b6_food_expiry';
  foodName: string;
  expiryYmd: string;
  consumed: boolean;
}

const FoodExpiryTrackerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<FoodExpiryEntry[]>([]);
  const [foodName, setFoodName] = useState('');
  const [expiryYmd, setExpiryYmd] = useState(todayYmd);

  useEffect(() => {
    dbGetAll<FoodExpiryEntry>('toolState').then((all) =>
      setItems(all.filter((x) => x.kind === 'b6_food_expiry').sort((a, b) => a.expiryYmd.localeCompare(b.expiryYmd)))
    );
  }, []);

  const daysLeft = (ymd: string) => Math.ceil((new Date(`${ymd}T00:00:00Z`).getTime() - new Date(`${todayYmd()}T00:00:00Z`).getTime()) / 86400000);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CookingNotice text="Tracks user-entered best-before / use-by dates only. Date tracking does not automatically guarantee food safety; inspect food and follow official storage standards." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2">
          <input value={foodName} onChange={(e) => setFoodName(e.target.value)} placeholder="Food item" className="flex-1 min-w-[160px] h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input type="date" value={expiryYmd} onChange={(e) => setExpiryYmd(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button
            type="button"
            onClick={async () => {
              if (!foodName.trim()) return;
              const it: FoodExpiryEntry = {id: newUid('fexp'), kind: 'b6_food_expiry', foodName: foodName.trim(), expiryYmd, consumed: false};
              await dbPut('toolState', it);
              setItems((p) => [...p, it].sort((a, b) => a.expiryYmd.localeCompare(b.expiryYmd)));
              setFoodName('');
            }}
            className="h-9 px-4 rounded bg-blue-600 text-white font-semibold"
          >
            Track Expiry
          </button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {items.map((it) => {
            const d = daysLeft(it.expiryYmd);
            return (
              <div key={it.id} className="p-3 flex justify-between items-center gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={it.consumed} onChange={async () => { const u = {...it, consumed: !it.consumed}; await dbPut('toolState', u); setItems((p) => p.map((x) => (x.id === u.id ? u : x))); }} />
                  <span className={it.consumed ? 'line-through text-slate-400' : ''}>
                    <strong>{it.foodName}</strong> · <span className="font-mono">{it.expiryYmd}</span>
                    {!it.consumed && <span className={`ml-2 font-mono font-bold ${d < 0 ? 'text-rose-600' : d <= 3 ? 'text-amber-600' : 'text-emerald-600'}`}>({d < 0 ? `${Math.abs(d)}d past` : `${d}d left`})</span>}
                  </span>
                </label>
                <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600">Remove</button>
              </div>
            );
          })}
        </div>
      </div>
    </ToolShell>
  );
};

// #543 Leftover Food Tracker
interface LeftoverEntry {
  id: string;
  kind: 'b6_leftover';
  dish: string;
  prepYmd: string;
  useByYmd: string;
  storage: 'Refrigerator' | 'Freezer';
  qtyLabel: string;
}

const LeftoverTrackerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<LeftoverEntry[]>([]);
  const [dish, setDish] = useState('');
  const [prepYmd, setPrepYmd] = useState(todayYmd);
  const [useByYmd, setUseByYmd] = useState(todayYmd);
  const [storage, setStorage] = useState<'Refrigerator' | 'Freezer'>('Refrigerator');
  const [qtyLabel, setQtyLabel] = useState('2 portions');

  useEffect(() => {
    dbGetAll<LeftoverEntry>('toolState').then((all) => setItems(all.filter((x) => x.kind === 'b6_leftover')));
  }, []);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CookingNotice text="Logs personal storage reminders only and does not guarantee food safety. Refer to official cold storage charts (e.g. FoodSafety.gov / USDA) for perishable dishes." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2">
          <input value={dish} onChange={(e) => setDish(e.target.value)} placeholder="Leftover dish" className="sm:col-span-2 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={storage} onChange={(e) => setStorage(e.target.value as 'Refrigerator' | 'Freezer')} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option>Refrigerator</option><option>Freezer</option>
          </select>
          <input type="date" value={prepYmd} onChange={(e) => setPrepYmd(e.target.value)} title="Prepared date" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="date" value={useByYmd} onChange={(e) => setUseByYmd(e.target.value)} title="Reminder use-by date" className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="flex gap-1">
            <input value={qtyLabel} onChange={(e) => setQtyLabel(e.target.value)} className="w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={async () => {
                if (!dish.trim()) return;
                const it: LeftoverEntry = {id: newUid('lft'), kind: 'b6_leftover', dish: dish.trim(), prepYmd, useByYmd, storage, qtyLabel};
                await dbPut('toolState', it);
                setItems((p) => [it, ...p]);
                setDish('');
              }}
              className="flex-1 h-9 px-2 rounded bg-blue-600 text-white font-semibold"
            >
              Add
            </button>
          </div>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {items.map((it) => (
            <div key={it.id} className="p-3 flex justify-between items-center">
              <span><strong>{it.dish}</strong> ({it.qtyLabel}) · {it.storage} · <span className="font-mono">Prep {it.prepYmd} → Use by {it.useByYmd}</span></span>
              <button type="button" onClick={async () => { await dbDelete('toolState', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-600">Remove</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// #544 Food Unit Portion Reference
const PORTION_REF = [
  {measure: '1 US Teaspoon (tsp)', vol: '4.93 mL', approx: 'Water: ~5 g · Salt: ~6 g · Sugar: ~4.2 g'},
  {measure: '1 US Tablespoon (tbsp)', vol: '14.79 mL (3 tsp)', approx: 'Water/Milk: ~15 g · Oil: ~13.5 g · Flour: ~7.8 g · Honey: ~21 g'},
  {measure: '1 US Cup (dry/liquid)', vol: '236.59 mL (16 tbsp)', approx: 'Water: ~237 g · AP Flour: ~125 g · Granulated Sugar: ~200 g · Oats: ~90 g'},
  {measure: '1 Metric Cup', vol: '250.00 mL', approx: 'Water: 250 g · AP Flour: ~132 g'},
  {measure: '1 US Butter Stick', vol: '1/2 cup (8 tbsp)', approx: '113.4 g (4 oz)'},
  {measure: '1 Pinched Salt (culinary approx)', vol: '~0.3 – 0.5 mL', approx: 'Roughly 1/16–1/8 tsp (~0.4 g fine salt, varies widely)'},
];

const FoodPortionRefB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [q, setQ] = useState('');
  const filtered = PORTION_REF.filter((p) => !q || p.measure.toLowerCase().includes(q.toLowerCase()) || p.approx.toLowerCase().includes(q.toLowerCase()));
  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CookingNotice text="All gram weights for cup/spoon/pinch dry measures are approximate kitchen reference estimates based on standard scooping density." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter cup, butter, flour, tsp..." className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((p) => (
              <div key={p.measure} className="py-2.5 space-y-0.5">
                <div className="font-bold text-sm">{p.measure} <span className="font-mono text-xs text-blue-600 ml-2">{p.vol}</span></div>
                <div className="text-slate-600 dark:text-slate-300 font-mono">{p.approx}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #545 Baking Ratio Calculator
const BakingRatioCalcB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [mode, setMode] = useState<'forward' | 'reverse'>('forward');
  const [flourG, setFlourG] = useState('500');
  const [targetTotalG, setTargetTotalG] = useState('1000');
  const [items, setItems] = useState([
    {name: 'Water', grams: 350, pct: 70},
    {name: 'Starter / Levain', grams: 100, pct: 20},
    {name: 'Salt', grams: 10, pct: 2},
  ]);

  const fwd = calcBakersPercentages(Number(flourG), items.map((i) => ({name: i.name, grams: i.grams})));
  const rev = reverseBakersWeights(Number(targetTotalG), items.map((i) => ({name: i.name, bakerPct: i.pct})));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode('forward')} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'forward' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Weights → Baker’s %</button>
            <button type="button" onClick={() => setMode('reverse')} className={`px-3 py-1.5 rounded-lg border font-medium ${mode === 'reverse' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Target Dough Weight → Grams</button>
          </div>
          {mode === 'forward' ? (
            <>
              <label className="block">Total Flour Weight (100% Base, g)<input type="number" value={flourG} onChange={(e) => setFlourG(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              {items.map((it, i) => (
                <div key={i} className="grid grid-cols-3 gap-2">
                  <input value={it.name} onChange={(e) => setItems((p) => p.map((x, idx) => (idx === i ? {...x, name: e.target.value} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" value={it.grams} onChange={(e) => setItems((p) => p.map((x, idx) => (idx === i ? {...x, grams: Number(e.target.value)} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
              ))}
              {fwd.ok && (
                <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
                  <div>Flour: {flourG} g (<strong>100.0%</strong>) · Total Dough: <strong>{fwd.totalDoughWeightG} g</strong></div>
                  {fwd.rows.map((r, i) => <div key={i}>{r.name}: {r.grams} g (<strong>{r.bakerPct}%</strong>)</div>)}
                </div>
              )}
            </>
          ) : (
            <>
              <label className="block">Target Total Dough Weight (g)<input type="number" value={targetTotalG} onChange={(e) => setTargetTotalG(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
              {items.map((it, i) => (
                <div key={i} className="grid grid-cols-3 gap-2">
                  <input value={it.name} onChange={(e) => setItems((p) => p.map((x, idx) => (idx === i ? {...x, name: e.target.value} : x)))} className="col-span-2 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" value={it.pct} onChange={(e) => setItems((p) => p.map((x, idx) => (idx === i ? {...x, pct: Number(e.target.value)} : x)))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </div>
              ))}
              {rev.ok && (
                <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono space-y-1">
                  <div>Flour (100%): <strong className="text-blue-600">{rev.flourG} g</strong></div>
                  {rev.rows.map((r, i) => <div key={i}>{r.name} ({r.bakerPct}%): <strong>{r.grams} g</strong></div>)}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </ToolShell>
  );
};

// #546 Dough Hydration Calculator
const DoughHydrationB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [flours, setFlours] = useState([{name: 'Bread Flour', g: 400}, {name: 'Whole Wheat Flour', g: 100}]);
  const [liquids, setLiquids] = useState([{name: 'Water', g: 350}, {name: 'Milk', g: 25}]);
  const res = calcDoughHydration(flours.map((f) => f.g), liquids.map((l) => l.g));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="font-bold">Flours (g)</div>
            {flours.map((f, i) => (
              <div key={i} className="flex gap-2">
                <input value={f.name} onChange={(e) => setFlours((p) => p.map((x, idx) => (idx === i ? {...x, name: e.target.value} : x)))} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" value={f.g} onChange={(e) => setFlours((p) => p.map((x, idx) => (idx === i ? {...x, g: Number(e.target.value)} : x)))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            ))}
            <button type="button" onClick={() => setFlours((p) => [...p, {name: 'Rye Flour', g: 50}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Flour</button>
          </div>
          <div className="space-y-2">
            <div className="font-bold">Liquids (g / mL water)</div>
            {liquids.map((l, i) => (
              <div key={i} className="flex gap-2">
                <input value={l.name} onChange={(e) => setLiquids((p) => p.map((x, idx) => (idx === i ? {...x, name: e.target.value} : x)))} className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input type="number" value={l.g} onChange={(e) => setLiquids((p) => p.map((x, idx) => (idx === i ? {...x, g: Number(e.target.value)} : x)))} className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </div>
            ))}
            <button type="button" onClick={() => setLiquids((p) => [...p, {name: 'Water', g: 50}])} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">+ Add Liquid</button>
          </div>
        </div>
        {res.ok ? (
          <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono">
            <div className="text-2xl font-bold text-blue-600">{res.hydrationPct}% Hydration</div>
            <div className="text-slate-500 mt-1">Total Liquid ({res.totalLiquidG} g) ÷ Total Flour ({res.totalFlourG} g) × 100</div>
          </div>
        ) : (
          <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// #547 Coffee Brew Ratio Calculator
const CoffeeBrewRatioB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [solveFor, setSolveFor] = useState<'water' | 'coffee'>('water');
  const [coffeeG, setCoffeeG] = useState('20');
  const [waterMl, setWaterMl] = useState('320');
  const [ratio, setRatio] = useState('16');
  const res = calcCoffeeBrewRatio({solveFor, coffeeG: Number(coffeeG), waterMl: Number(waterMl), ratioWaterPerCoffee: Number(ratio)});

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <div className="flex flex-wrap gap-2">
          {[['15', 'Strong Pour-Over (1:15)'], ['16', 'Balanced V60 (1:16)'], ['17', 'Light Drip (1:17)'], ['12', 'French Press Rich (1:12)'], ['8', 'Cold Brew Concentrate (1:8)']].map(([r, lbl]) => (
            <button key={r} type="button" onClick={() => setRatio(r)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">{lbl}</button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label>Solve For
            <select value={solveFor} onChange={(e) => setSolveFor(e.target.value as 'water' | 'coffee')} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="water">Required Water (mL)</option>
              <option value="coffee">Required Coffee (g)</option>
            </select>
          </label>
          <label>Ratio (1 : N)<input type="number" step="0.5" value={ratio} onChange={(e) => setRatio(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          {solveFor === 'water' ? (
            <label>Coffee Dose (g)<input type="number" step="0.5" value={coffeeG} onChange={(e) => setCoffeeG(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          ) : (
            <label>Water Volume (mL)<input type="number" step="10" value={waterMl} onChange={(e) => setWaterMl(e.target.value)} className="w-full h-9 px-2 mt-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
          )}
        </div>
        {res.ok ? (
          <div className="p-4 rounded bg-slate-50 dark:bg-slate-950 font-mono">
            <div className="text-2xl font-bold text-blue-600">{res.coffeeG} g coffee : {res.waterMl} mL water</div>
            <div className="text-slate-500 mt-1">Ratio {res.ratioText}</div>
          </div>
        ) : (
          <div className="p-3 rounded bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// #548 Tea Brewing Timer
interface TeaPreset {
  id: string;
  kind: 'b6_tea_preset';
  name: string;
  seconds: number;
  tempNote: string;
}

const DEFAULT_TEAS: TeaPreset[] = [
  {id: 'tea_green', kind: 'b6_tea_preset', name: 'Green Tea', seconds: 150, tempNote: '75–80°C (167–176°F)'},
  {id: 'tea_black', kind: 'b6_tea_preset', name: 'Black Tea', seconds: 240, tempNote: '95–100°C (203–212°F)'},
  {id: 'tea_oolong', kind: 'b6_tea_preset', name: 'Oolong Tea', seconds: 180, tempNote: '85–90°C (185–194°F)'},
  {id: 'tea_white', kind: 'b6_tea_preset', name: 'White Tea', seconds: 210, tempNote: '75–85°C (167–185°F)'},
  {id: 'tea_herbal', kind: 'b6_tea_preset', name: 'Herbal Tisane', seconds: 360, tempNote: '100°C (212°F)'},
];

const TeaBrewingTimerB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [presets, setPresets] = useState<TeaPreset[]>(DEFAULT_TEAS);
  const [selected, setSelected] = useState<TeaPreset>(DEFAULT_TEAS[0]);
  const [leftSec, setLeftSec] = useState(DEFAULT_TEAS[0].seconds);
  const [running, setRunning] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customSec, setCustomSec] = useState('180');
  const [customTemp, setCustomTemp] = useState('85°C');

  useEffect(() => {
    dbGetAll<TeaPreset>('toolState').then((all) => {
      const saved = all.filter((x) => x.kind === 'b6_tea_preset');
      if (saved.length > 0) setPresets([...DEFAULT_TEAS, ...saved]);
    });
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setLeftSec((s) => {
        if (s <= 1) {
          setRunning(false);
          try {
            const ctx = new AudioContext();
            const o = ctx.createOscillator();
            o.frequency.value = 660;
            o.connect(ctx.destination);
            o.start();
            o.stop(ctx.currentTime + 0.35);
            o.onended = () => ctx.close();
          } catch {}
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const choose = (p: TeaPreset) => {
    setRunning(false);
    setSelected(p);
    setLeftSec(p.seconds);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CookingNotice text="Suggested starting guidelines only — loose-leaf grade, water mineral content, and personal taste preferences vary." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-center space-y-4">
          <div className="flex flex-wrap justify-center gap-2">
            {presets.map((p) => (
              <button key={p.id} type="button" onClick={() => choose(p)} className={`px-3 py-1.5 rounded-lg border font-medium ${selected.id === p.id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>{p.name}</button>
            ))}
          </div>
          <div className="text-slate-500">Water Temp Note: <strong>{selected.tempNote}</strong></div>
          <div className="font-mono text-5xl font-bold text-emerald-600">
            {String(Math.floor(leftSec / 60)).padStart(2, '0')}:{String(leftSec % 60).padStart(2, '0')}
          </div>
          <div className="flex justify-center gap-2">
            <button type="button" onClick={() => setRunning((r) => !r)} className="px-5 py-2 rounded-xl bg-blue-600 text-white font-semibold">{running ? 'Pause' : 'Start Steep'}</button>
            <button type="button" onClick={() => { setRunning(false); setLeftSec(selected.seconds); }} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700">Reset</button>
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2 text-left">
            <input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Save custom tea name" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={15} value={customSec} onChange={(e) => setCustomSec(e.target.value)} placeholder="Seconds" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <input value={customTemp} onChange={(e) => setCustomTemp(e.target.value)} placeholder="Temp note" className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={async () => {
                if (!customName.trim()) return;
                const it: TeaPreset = {id: newUid('tea'), kind: 'b6_tea_preset', name: customName.trim(), seconds: Math.max(15, Number(customSec) || 180), tempNote: customTemp.trim()};
                await dbPut('toolState', it);
                setPresets((p) => [...p, it]);
                choose(it);
                setCustomName('');
              }}
              className="h-8 px-3 rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium"
            >
              Save Preset
            </button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #549 Food Recipe Converter
const FoodRecipeConverterB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [targetSystem, setTargetSystem] = useState<'metric' | 'imperial'>('metric');
  const [linesText, setLinesText] = useState('2 cup ap_flour All-Purpose Flour\n0.5 cup olive_oil Olive Oil\n2 large Eggs\n1 pinch Fine Salt');

  const parsed = linesText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const mDensity = /^(\d+(?:\.\d+)?)\s+(\S+)\s+([a-z_]+)\s+(.+)$/.exec(line);
      if (mDensity && INGREDIENT_DENSITIES.some((d) => d.id === mDensity[3])) {
        return {quantity: Number(mDensity[1]), unit: mDensity[2], ingredientId: mDensity[3], name: mDensity[4]};
      }
      const mBasic = /^(\d+(?:\.\d+)?)\s+(\S+)\s+(.+)$/.exec(line);
      if (mBasic) return {quantity: Number(mBasic[1]), unit: mBasic[2], name: mBasic[3]};
      return {quantity: 1, unit: 'item', name: line};
    });

  const converted = convertRecipeToSystem(parsed, targetSystem);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <CookingNotice text="Preserves count or descriptive measures (e.g., eggs, pinch) and flags them for manual review rather than guessing weights." />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex gap-2">
            <button type="button" onClick={() => setTargetSystem('metric')} className={`px-3 py-1.5 rounded-lg border font-medium ${targetSystem === 'metric' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Convert to Metric (g / mL)</button>
            <button type="button" onClick={() => setTargetSystem('imperial')} className={`px-3 py-1.5 rounded-lg border font-medium ${targetSystem === 'imperial' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent' : 'border-slate-300 dark:border-slate-700'}`}>Convert to US/Imperial (oz/lb/cups)</button>
          </div>
          <textarea rows={4} value={linesText} onChange={(e) => setLinesText(e.target.value)} className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
            {converted.map((c, idx) => (
              <div key={idx} className="p-3 flex flex-wrap justify-between gap-2 font-mono">
                <span><strong>{c.name}</strong>: {c.original} → <strong className="text-blue-600">{c.converted}</strong></span>
                {c.needsReview && <span className="font-sans text-amber-600">{c.note}</span>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// #550 Kitchen Recipe Exporter
const KitchenRecipeExporterB6: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [recipes, setRecipes] = useState<StoredRecipe[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [includeSteps, setIncludeSteps] = useState(true);

  useEffect(() => {
    dbGetAll<StoredRecipe>('toolState').then((all) => {
      const list = all.filter((x) => x.kind === 'b6_recipe');
      setRecipes(list);
      setSelectedIds(list.map((r) => r.id));
    });
  }, []);

  const chosen = recipes.filter((r) => selectedIds.includes(r.id));

  const exportPdf = async () => {
    if (chosen.length === 0) return;
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    for (const r of chosen) {
      let page = doc.addPage([595, 842]);
      let y = 795;
      const write = (txt: string, isBold = false, size = 11) => {
        if (y < 60) {
          page = doc.addPage([595, 842]);
          y = 795;
        }
        const safe = txt.replace(/[^\x20-\x7e]/g, ' ');
        page.drawText(safe.slice(0, 95), {x: 42, y, size, font: isBold ? bold : font});
        y -= size + 6;
      };
      write(r.title, true, 16);
      write(`${r.category} | ${r.servings} servings | Prep ${r.prepMin}m | Cook ${r.cookMin}m`, false, 10);
      y -= 8;
      write('Ingredients:', true, 12);
      for (const ing of r.ingredients) write(`- ${ing.quantity} ${ing.unit} ${ing.name}`);
      if (includeSteps) {
        y -= 8;
        write('Instructions:', true, 12);
        r.instructions.forEach((st, i) => write(`${i + 1}. ${st}`));
      }
    }
    const bytes = new Uint8Array(await doc.save());
    downloadBlob(new Blob([bytes], {type: 'application/pdf'}), 'cookbook-export.pdf');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
        <h3 className="font-bold text-sm">Export Saved Recipes (#526)</h3>
        {recipes.length === 0 ? (
          <div className="text-slate-500">No saved recipes found yet. Add recipes in Recipe Manager (#526) first.</div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {recipes.map((r) => (
                <label key={r.id} className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={selectedIds.includes(r.id)} onChange={() => setSelectedIds((p) => (p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id]))} />
                  <span>{r.title}</span>
                </label>
              ))}
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={includeSteps} onChange={(e) => setIncludeSteps(e.target.checked)} />
              Include cooking instructions
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={exportPdf} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Export PDF</button>
              <button type="button" onClick={() => downloadText(chosen.map((r) => `# ${r.title}\n\n## Ingredients\n${r.ingredients.map((i) => `- ${i.quantity} ${i.unit} ${i.name}`).join('\n')}${includeSteps ? `\n\n## Instructions\n${r.instructions.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : ''}`).join('\n\n---\n\n'), 'recipes.md')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export Markdown</button>
              <button type="button" onClick={() => downloadText(chosen.map((r) => `${r.title} (${r.servings} srv)\n${r.ingredients.map((i) => `* ${i.quantity} ${i.unit} ${i.name}`).join('\n')}`).join('\n\n'), 'recipes.txt')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export TXT</button>
              <button type="button" onClick={() => downloadText(JSON.stringify(chosen, null, 2), 'recipes.json', 'application/json')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export JSON</button>
            </div>
          </>
        )}
      </div>
    </ToolShell>
  );
};

export function renderBatch06CookingTool(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b6-526': return <RecipeManagerB6 {...props} />;
    case 'b6-527': return <RecipeScalerB6 {...props} />;
    case 'b6-528': return <IngredientUnitConverterB6 {...props} />;
    case 'b6-529': return <CookingTimeScalerB6 {...props} />;
    case 'b6-530': return <OvenTempRefB6 {...props} />;
    case 'b6-531': return <KitchenTimerBoardB6 {...props} />;
    case 'b6-532': return <FoodPortionCalcB6 {...props} />;
    case 'b6-533': return <MealPlannerB6 {...props} />;
    case 'b6-534': return <MealPrepPlannerB6 {...props} />;
    case 'b6-535': return <GroceryListGeneratorB6 {...props} />;
    case 'b6-536': return <FoodCalorieLogB6 {...props} />;
    case 'b6-537': return <NutritionLabelReaderB6 {...props} />;
    case 'b6-538': return <FoodNutrientComparisonB6 {...props} />;
    case 'b6-539': return <FoodCostCalcB6 {...props} />;
    case 'b6-540': return <CostPerServingB6 {...props} />;
    case 'b6-541': return <KitchenInventoryB6 {...props} />;
    case 'b6-542': return <FoodExpiryTrackerB6 {...props} />;
    case 'b6-543': return <LeftoverTrackerB6 {...props} />;
    case 'b6-544': return <FoodPortionRefB6 {...props} />;
    case 'b6-545': return <BakingRatioCalcB6 {...props} />;
    case 'b6-546': return <DoughHydrationB6 {...props} />;
    case 'b6-547': return <CoffeeBrewRatioB6 {...props} />;
    case 'b6-548': return <TeaBrewingTimerB6 {...props} />;
    case 'b6-549': return <FoodRecipeConverterB6 {...props} />;
    case 'b6-550': return <KitchenRecipeExporterB6 {...props} />;
    default: return null;
  }
}
