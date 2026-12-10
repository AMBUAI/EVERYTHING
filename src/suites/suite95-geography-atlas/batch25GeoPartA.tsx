import React, {useMemo, useState} from 'react';
import {Download, Globe, RotateCcw, WifiOff, ZoomIn, ZoomOut} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import {MiniBarSvgChart, SuiteNotice} from '../../utils/batch16Shared';
import {buildCsv, todayYmd} from '../../utils/batch14Shared';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {useApp} from '../../storage/settingsContext';
import {shuffleWithCrypto} from '../suite94-arms-military-history/batch25ArmsDiagrams';
import {
  CLIMATE_AND_BIOMES,
  CONTINENTS,
  COUNTRIES,
  LANDFORMS_GUIDE,
  PHYSICAL_FEATURES,
  RAINFALL_HIGHLIGHTS,
  type CountryEntry,
  type PhysicalFeatureEntry,
} from './batch25GeoData';
import {
  CountryFlagSvg,
  WorldAtlasSvg,
  fetchRestCountryProfile,
  type LiveRestCountry,
} from './batch25GeoMaps';

const PhysicalFeaturePanel: React.FC<{
  kind: PhysicalFeatureEntry['kind'];
  title: string;
  subtitle: string;
  showBarChart?: boolean;
}> = ({kind, title, subtitle, showBarChart = true}) => {
  const [search, setSearch] = useState('');
  const [continent, setContinent] = useState('All');

  const base = useMemo(() => PHYSICAL_FEATURES.filter((p) => p.kind === kind), [kind]);
  const continents = useMemo(() => ['All', ...Array.from(new Set(base.map((b) => b.continent)))], [base]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return base.filter((b) => {
      if (continent !== 'All' && b.continent !== continent) return false;
      if (!q) return true;
      return b.name.toLowerCase().includes(q) || b.regionOrCountry.toLowerCase().includes(q) || b.notes.toLowerCase().includes(q);
    });
  }, [base, continent, search]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
          <p className="text-slate-500">{subtitle}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by feature name or region..."
            className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <select value={continent} onChange={(e) => setContinent(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {continents.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {showBarChart && filtered.length > 1 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-3">
            <MiniBarSvgChart
              data={filtered.slice(0, 7).map((f) => ({
                label: f.name.split(' (')[0],
                value: f.numericMeasure > 1000000 ? Math.round(f.numericMeasure / 1000000) : f.numericMeasure,
              }))}
              unit={filtered[0].numericMeasure > 1000000 ? 'M km²' : ''}
            />
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((f) => (
            <div key={f.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-bold text-sm text-slate-900 dark:text-white">{f.name}</span>
                <span className="font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">{f.metricValue}</span>
              </div>
              <div className="text-[11px] text-slate-500">
                {f.regionOrCountry} · {f.continent} · {f.metricLabel}
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{f.notes}</p>
              <div className="text-[11px] text-slate-500">Source: {f.sourceCitation}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const InteractiveAtlasTool: React.FC<{allowOnlineLookup?: boolean}> = ({allowOnlineLookup = true}) => {
  const isOnline = useOnlineStatus();
  const [selected, setSelected] = useState<CountryEntry>(COUNTRIES[0]);
  const [zoom, setZoom] = useState(1);
  const [continentFilter, setContinentFilter] = useState('');
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveResults, setLiveResults] = useState<LiveRestCountry[]>([]);

  const handleFetchLive = async (countryName: string) => {
    if (!isOnline) {
      setLiveError('Offline mode: internet connectivity is required for REST Countries lookups.');
      return;
    }
    setLiveLoading(true);
    setLiveError(null);
    try {
      const rows = await fetchRestCountryProfile(countryName);
      setLiveResults(rows);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Unable to reach REST Countries API (offline mode active).');
    } finally {
      setLiveLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <SuiteNotice
        tone="blue"
        text="Offline vector atlas derived from generalized Natural Earth public-domain continental geometry & UN WPP reference figures. Optional live REST Countries v3.1 lookup is available when online."
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Interactive World Atlas</h2>
            <p className="text-slate-500">Click any marker on the map or pick a continent highlight to inspect spatial profile and coordinates.</p>
          </div>
          <div className="flex items-center gap-1.5">
            <select
              value={continentFilter}
              onChange={(e) => setContinentFilter(e.target.value)}
              className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">All Continents</option>
              {CONTINENTS.map((c) => (
                <option key={c.id} value={c.name}>
                  Highlight {c.name}
                </option>
              ))}
            </select>
            <button type="button" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700" title="Zoom out">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => setZoom((z) => Math.min(2.5, z + 0.5))} className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700" title="Zoom in">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <WorldAtlasSvg selectedIso={selected.iso2} onSelectCountry={(c) => { setSelected(c); setLiveResults([]); setLiveError(null); }} zoom={zoom} highlightContinent={continentFilter} />

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-4">
          <div className="md:col-span-3 max-w-[140px]">
            <CountryFlagSvg iso2={selected.iso2} name={selected.name} />
          </div>
          <div className="md:col-span-9 space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {selected.name} ({selected.iso2})
              </h3>
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {selected.lat.toFixed(2)}°, {selected.lon.toFixed(2)}° · UTC{selected.utcOffsetHours >= 0 ? `+${selected.utcOffsetHours}` : selected.utcOffsetHours}
              </span>
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Capital: <strong>{selected.capital}</strong> · Region: {selected.subregion} ({selected.continent})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Area</div>
                <div className="font-mono font-bold tabular-nums">{selected.areaKm2.toLocaleString()} km²</div>
              </div>
              <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Population ({selected.popRefYear})</div>
                <div className="font-mono font-bold tabular-nums">{selected.populationM.toFixed(1)} M</div>
              </div>
              <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500">Land Borders</div>
                <div className="font-semibold">{selected.landBorders.length || 'Island / None'}</div>
              </div>
            </div>
            <div className="text-[11px] text-slate-500">Languages: {selected.officialOrMajorLanguages}</div>
            {allowOnlineLookup && (
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={liveLoading || !isOnline}
                  onClick={() => void handleFetchLive(selected.name)}
                  className="h-8 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isOnline ? <Globe className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                  {liveLoading
                    ? 'Fetching live REST Countries...'
                    : isOnline
                      ? 'Fetch Live REST Countries Details (Internet)'
                      : 'Offline — Live Lookup Unavailable'}
                </button>
                {liveError && <span className="text-amber-700 dark:text-amber-300">{liveError}</span>}
              </div>
            )}
            {liveResults.length > 0 && (
              <div className="rounded-lg border border-blue-300 dark:border-blue-800 bg-white dark:bg-slate-900 p-2.5 text-[11px] space-y-1">
                <div className="font-semibold text-blue-600 dark:text-blue-400">Live REST Countries API Response:</div>
                {liveResults.slice(0, 1).map((r) => (
                  <div key={r.officialName}>
                    <strong>{r.officialName}</strong> · Capital: {r.capital} · Currencies: {r.currencies} · Exact Population: {r.population.toLocaleString()}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const CountryExplorerTool: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [search, setSearch] = useState('');
  const [onlineQuery, setOnlineQuery] = useState('');
  const [liveRows, setLiveRows] = useState<LiveRestCountry[]>([]);
  const [liveMsg, setLiveMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return COUNTRIES.filter((c) => !q || c.name.toLowerCase().includes(q) || c.capital.toLowerCase().includes(q) || c.continent.toLowerCase().includes(q));
  }, [search]);

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Country Explorer (Verified Offline &amp; Optional REST Countries API)</h2>
          <span className="text-[11px] text-slate-500">{isOnline ? 'Online · Live lookup ready' : 'Offline · Verified dataset active'}</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter verified local countries by name, capital, continent..."
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!onlineQuery.trim()) return;
              if (!isOnline) {
                setLiveMsg('You are currently offline. Internet access is required for REST Countries lookups.');
                return;
              }
              setLoading(true);
              setLiveMsg(null);
              try {
                const res = await fetchRestCountryProfile(onlineQuery);
                setLiveRows(res);
              } catch (err) {
                setLiveMsg(err instanceof Error ? err.message : 'REST Countries lookup unavailable offline.');
              } finally {
                setLoading(false);
              }
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={onlineQuery}
              onChange={(e) => setOnlineQuery(e.target.value)}
              placeholder="Live REST Countries search (any UN state)..."
              className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button type="submit" disabled={loading || !isOnline} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold shrink-0 disabled:opacity-50 inline-flex items-center gap-1">
              {!isOnline && <WifiOff className="w-3.5 h-3.5" />}
              {loading ? '...' : isOnline ? 'Online Lookup' : 'Offline'}
            </button>
          </form>
        </div>

        {liveMsg && <SuiteNotice tone="amber" text={liveMsg} />}
        {liveRows.length > 0 && (
          <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 p-3 space-y-1.5">
            <div className="font-bold text-slate-900 dark:text-white">REST Countries Live Results (restcountries.com)</div>
            {liveRows.map((r) => (
              <div key={r.officialName} className="text-slate-700 dark:text-slate-300">
                <strong>{r.name}</strong> ({r.officialName}) — Capital: {r.capital} · {r.region}/{r.subregion} · Area: {r.area.toLocaleString()} km² · Pop: {r.population.toLocaleString()} · Currencies: {r.currencies}
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((c) => (
            <div key={c.iso2} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
              <div className="flex items-center gap-2.5">
                <div className="w-12 shrink-0">
                  <CountryFlagSvg iso2={c.iso2} name={c.name} />
                </div>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{c.name}</div>
                  <div className="text-[11px] text-slate-500">Capital: {c.capital}</div>
                </div>
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                {c.areaKm2.toLocaleString()} km² · {c.populationM.toFixed(1)}M ({c.popRefYear})
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">{c.subregion} · {c.officialOrMajorLanguages}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const CountryLocationQuizTool: React.FC = () => {
  const [deck, setDeck] = useState<CountryEntry[]>(() => shuffleWithCrypto(COUNTRIES));
  const [idx, setIdx] = useState(0);
  const [clicked, setClicked] = useState<CountryEntry | null>(null);
  const [score, setScore] = useState(0);
  const [rounds, setRounds] = useState(0);

  const target = deck[idx % deck.length];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Country Location Quiz (Map Pin Challenge)</h2>
            <p className="text-slate-500">Click the matching country marker dot on the world map below.</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums font-semibold">
              Score: {score} / {rounds}
            </span>
            <button
              type="button"
              onClick={() => {
                setDeck(shuffleWithCrypto(COUNTRIES));
                setIdx(0);
                setClicked(null);
                setScore(0);
                setRounds(0);
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restart
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            Locate: <span className="text-blue-600 dark:text-blue-400">{target.name}</span> (Capital: {target.capital})
          </div>
          {clicked && (
            <div className="flex items-center gap-2">
              <span className={clicked.iso2 === target.iso2 ? 'font-bold text-emerald-700 dark:text-emerald-300' : 'font-bold text-rose-600'}>
                {clicked.iso2 === target.iso2 ? 'Exact match!' : `Selected ${clicked.name} — ${target.name} is in ${target.subregion}.`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIdx((n) => n + 1);
                  setClicked(null);
                }}
                className="h-7 px-3 rounded-lg bg-blue-600 text-white font-semibold"
              >
                Next Target
              </button>
            </div>
          )}
        </div>

        <WorldAtlasSvg
          hideLabels
          selectedIso={clicked ? target.iso2 : undefined}
          onSelectCountry={(c) => {
            if (clicked) return;
            setClicked(c);
            setRounds((r) => r + 1);
            if (c.iso2 === target.iso2) setScore((s) => s + 1);
          }}
        />
      </div>
    </div>
  );
};

const CapitalQuizTool: React.FC = () => {
  const [deck, setDeck] = useState<CountryEntry[]>(() => shuffleWithCrypto(COUNTRIES));
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);

  const target = deck[idx % deck.length];
  const options = useMemo(() => {
    const distractors = COUNTRIES.filter((c) => c.iso2 !== target.iso2).slice(idx % 10, (idx % 10) + 3);
    const fallback = distractors.length < 3 ? COUNTRIES.filter((c) => c.iso2 !== target.iso2).slice(0, 3) : distractors;
    return shuffleWithCrypto([target.capital, ...fallback.map((d) => d.capital)]);
  }, [idx, target]);

  return (
    <div className="max-w-3xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Capital City Quiz</h2>
          <span className="font-mono tabular-nums">
            Score: {score} / {attempts}
          </span>
        </div>
        <div className="text-sm font-bold text-slate-900 dark:text-white">
          What is the capital city of <span className="text-blue-600 dark:text-blue-400">{target.name}</span> ({target.continent})?
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {options.map((cap) => {
            const isCorrect = picked !== null && cap === target.capital;
            const isWrong = picked === cap && cap !== target.capital;
            return (
              <button
                key={cap}
                type="button"
                disabled={picked !== null}
                onClick={() => {
                  setPicked(cap);
                  setAttempts((a) => a + 1);
                  if (cap === target.capital) setScore((s) => s + 1);
                }}
                className={`p-3 rounded-lg border text-left font-medium ${
                  isCorrect
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 font-bold'
                    : isWrong
                      ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/30'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                {cap}
              </button>
            );
          })}
        </div>
        {picked !== null && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                setIdx((n) => n + 1);
                setPicked(null);
              }}
              className="h-8 px-4 rounded-lg bg-blue-600 text-white font-semibold"
            >
              Next Capital
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export function renderBatch25GeoPartA({tool}: ToolComponentProps): React.ReactNode | null {
  switch (tool.componentKey) {
    case 'b25-2451':
      return <InteractiveAtlasTool allowOnlineLookup />;
    case 'b25-2452':
      return <CountryExplorerTool />;
    case 'b25-2453': {
      return <CountryCompareTool />;
    }
    case 'b25-2454':
      return <CapitalsDirectoryPanel />;
    case 'b25-2455':
      return (
        <div className="max-w-5xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Continents Explorer (All 7 Continents)</h2>
            <MiniBarSvgChart data={CONTINENTS.map((c) => ({label: c.name, value: Math.round(c.areaKm2 / 1000000)}))} unit="M km²" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {CONTINENTS.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{c.name}</span>
                    <span className="font-mono tabular-nums text-[11px] text-blue-600 dark:text-blue-400">
                      {c.areaKm2.toLocaleString()} km² ({c.pctEarthLand})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {c.sovereignStatesNote} · High: {c.highestPeak} · Low: {c.lowestPoint}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{c.geographicNotes}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2456':
      return <CountriesDirectoryTable />;
    case 'b25-2457':
      return <WorldBordersPanel />;
    case 'b25-2458':
      return (
        <div className="max-w-5xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">World Flags Explorer (Geometric Vector Plates & Symbolism)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {COUNTRIES.map((c) => (
                <div key={c.iso2} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div className="w-28">
                    <CountryFlagSvg iso2={c.iso2} name={c.name} />
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {c.name} ({c.iso2})
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{c.flagSummary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2459':
      return <CountryLocationQuizTool />;
    case 'b25-2460':
      return <CapitalQuizTool />;
    case 'b25-2461':
      return <PhysicalFeaturePanel kind="Range" title="Mountain Range Explorer" subtitle="Major fold, block, and cordilleran mountain systems across Earth." />;
    case 'b25-2462':
      return <PhysicalFeaturePanel kind="Peak" title="World Peaks Catalogue" subtitle="Verified highest summits with 2020 joint survey & national survey altitudes." />;
    case 'b25-2463':
      return <PhysicalFeaturePanel kind="River" title="River Explorer" subtitle="Major international & Indian drainage basins by approximate length." />;
    case 'b25-2464':
      return <PhysicalFeaturePanel kind="Lake" title="World Lakes Explorer" subtitle="Tectonic rift, glacial, and endorheic lakes with surface areas and depths." />;
    case 'b25-2465':
      return <PhysicalFeaturePanel kind="OceanSea" title="Ocean & Sea Explorer" subtitle="Earth’s five recognised oceans with IHO/NOAA basin measurements." />;
    case 'b25-2466':
      return <PhysicalFeaturePanel kind="Desert" title="Desert Explorer" subtitle="Subtropical, rain-shadow, and coastal arid belts worldwide." />;
    case 'b25-2467':
      return <PhysicalFeaturePanel kind="Volcano" title="Volcano Explorer" subtitle="Notable active shield and stratovolcanoes including Barren Island & Mauna Loa." showBarChart={false} />;
    case 'b25-2468':
      return <PhysicalFeaturePanel kind="Island" title="Island Explorer" subtitle="Major continental & oceanic islands across Earth." />;
    case 'b25-2469':
      return <PhysicalFeaturePanel kind="Waterfall" title="Waterfall Explorer" subtitle="Notable plunge and curtain waterfalls worldwide." />;
    case 'b25-2470':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Landforms Learning Guide</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {LANDFORMS_GUIDE.map((lf) => (
                <div key={lf.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{lf.name}</span>
                    <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400">{lf.category}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{lf.definition}</p>
                  <div className="text-[11px] text-slate-500">Examples: {lf.famousExamples}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2471':
    case 'b25-2472':
    case 'b25-2473': {
      const targetGroup =
        tool.componentKey === 'b25-2471' ? 'Climate Zone' : tool.componentKey === 'b25-2472' ? 'Biome' : 'Natural Vegetation';
      const matching = CLIMATE_AND_BIOMES.filter((c) => c.group === targetGroup || tool.componentKey === 'b25-2472');
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {tool.componentKey === 'b25-2471'
                ? 'World Climate Zones Explorer (Köppen-Geiger Classification)'
                : tool.componentKey === 'b25-2472'
                  ? 'Biomes Explorer'
                  : 'Natural Vegetation Explorer'}
            </h2>
            <div className="space-y-2.5">
              {matching.map((cb) => (
                <div key={cb.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{cb.name}</span>
                    <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">{cb.code}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">Regions: {cb.typicalRegions}</div>
                  <p className="text-slate-600 dark:text-slate-300">
                    <strong>Profile:</strong> {cb.precipitationTempProfile}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    <strong>Ecology:</strong> {cb.ecologicalTraits}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }
    case 'b25-2474':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">World Rainfall Map & Extremes Explorer</h2>
              <p className="text-slate-500">Comparing annual mean precipitation across tropical orographic, temperate maritime, and hyper-arid belts.</p>
            </div>
            <MiniBarSvgChart data={RAINFALL_HIGHLIGHTS.map((r) => ({label: r.location.split(',')[0], value: r.annualMm}))} unit="mm/yr" />
            <div className="space-y-2">
              {RAINFALL_HIGHLIGHTS.map((r) => (
                <div key={r.location} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{r.location}</div>
                    <div className="text-slate-600 dark:text-slate-300">{r.note}</div>
                  </div>
                  <div className="font-mono font-bold tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                    ~{r.annualMm.toLocaleString()} mm/yr
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2475':
      return <TemperatureBeltsPanel />;
    default:
      return null;
  }
}

const CountryCompareTool: React.FC = () => {
  const [leftIso, setLeftIso] = useState('IN');
  const [rightIso, setRightIso] = useState('BR');
  const a = COUNTRIES.find((c) => c.iso2 === leftIso) || COUNTRIES[0];
  const b = COUNTRIES.find((c) => c.iso2 === rightIso) || COUNTRIES[3];

  const densA = ((a.populationM * 1_000_000) / a.areaKm2).toFixed(1);
  const densB = ((b.populationM * 1_000_000) / b.areaKm2).toFixed(1);

  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Country Comparison Tool</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select value={leftIso} onChange={(e) => setLeftIso(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {COUNTRIES.map((c) => (
              <option key={c.iso2} value={c.iso2}>{c.name}</option>
            ))}
          </select>
          <select value={rightIso} onChange={(e) => setRightIso(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {COUNTRIES.map((c) => (
              <option key={c.iso2} value={c.iso2}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3">Metric</th>
                <th className="py-2 pr-3">{a.name}</th>
                <th className="py-2">{b.name}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr><td className="py-2 pr-3 text-slate-500">Capital</td><td className="py-2 pr-3 font-semibold">{a.capital}</td><td className="py-2 font-semibold">{b.capital}</td></tr>
              <tr><td className="py-2 pr-3 text-slate-500">Continent / Region</td><td className="py-2 pr-3">{a.continent} ({a.subregion})</td><td className="py-2">{b.continent} ({b.subregion})</td></tr>
              <tr><td className="py-2 pr-3 text-slate-500">Area</td><td className="py-2 pr-3 font-mono tabular-nums">{a.areaKm2.toLocaleString()} km²</td><td className="py-2 font-mono tabular-nums">{b.areaKm2.toLocaleString()} km²</td></tr>
              <tr><td className="py-2 pr-3 text-slate-500">Population ({a.popRefYear})</td><td className="py-2 pr-3 font-mono tabular-nums">{a.populationM.toFixed(1)} M</td><td className="py-2 font-mono tabular-nums">{b.populationM.toFixed(1)} M</td></tr>
              <tr><td className="py-2 pr-3 text-slate-500">Calculated Density</td><td className="py-2 pr-3 font-mono tabular-nums">{densA} / km²</td><td className="py-2 font-mono tabular-nums">{densB} / km²</td></tr>
              <tr><td className="py-2 pr-3 text-slate-500">Land Neighbours</td><td className="py-2 pr-3">{a.landBorders.length ? a.landBorders.join(', ') : 'None (Island)'}</td><td className="py-2">{b.landBorders.length ? b.landBorders.join(', ') : 'None (Island)'}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const CapitalsDirectoryPanel: React.FC = () => {
  const [search, setSearch] = useState('');
  const filtered = COUNTRIES.filter((c) => {
    const q = search.trim().toLowerCase();
    return !q || c.capital.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
  });
  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Capital Cities Explorer</h2>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search capital or country..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.map((c) => (
            <div key={c.iso2} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <span className="font-bold text-slate-900 dark:text-white">{c.capital}</span>
                <span className="text-slate-500"> — {c.name}</span>
              </div>
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {c.lat.toFixed(1)}°, {c.lon.toFixed(1)}°
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const CountriesDirectoryTable: React.FC = () => {
  const {showToast} = useApp();
  const [cont, setCont] = useState('All');
  const rows = COUNTRIES.filter((c) => cont === 'All' || c.continent.includes(cont));
  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Countries & Territories Directory</h2>
          <div className="flex items-center gap-2">
            <select value={cont} onChange={(e) => setCont(e.target.value)} className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="All">All Continents</option>
              <option value="Asia">Asia</option>
              <option value="Africa">Africa</option>
              <option value="Europe">Europe</option>
              <option value="North America">North America</option>
              <option value="South America">South America</option>
              <option value="Oceania">Oceania</option>
            </select>
            <button
              type="button"
              onClick={() => {
                downloadText(
                  buildCsv(['ISO2', 'Country', 'Capital', 'Continent', 'Area km2', 'Pop (M)', 'Ref Year'], rows.map((r) => [r.iso2, r.name, r.capital, r.continent, r.areaKm2, r.populationM, r.popRefYear])),
                  `world-countries-${todayYmd()}.csv`,
                  'text/csv;charset=utf-8'
                );
                showToast('Countries CSV exported.', 'success');
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3">ISO</th>
                <th className="py-2 pr-3">Country</th>
                <th className="py-2 pr-3">Capital</th>
                <th className="py-2 pr-3">Region</th>
                <th className="py-2 pr-3">Area</th>
                <th className="py-2">Population</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r) => (
                <tr key={r.iso2}>
                  <td className="py-2 pr-3 font-mono">{r.iso2}</td>
                  <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">{r.name}</td>
                  <td className="py-2 pr-3">{r.capital}</td>
                  <td className="py-2 pr-3 text-slate-500">{r.subregion}</td>
                  <td className="py-2 pr-3 font-mono tabular-nums">{r.areaKm2.toLocaleString()} km²</td>
                  <td className="py-2 font-mono tabular-nums">{r.populationM.toFixed(1)}M ({r.popRefYear})</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const WorldBordersPanel: React.FC = () => {
  const [iso, setIso] = useState('IN');
  const selected = COUNTRIES.find((c) => c.iso2 === iso) || COUNTRIES[0];
  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">World Borders Explorer</h2>
        <select value={iso} onChange={(e) => setIso(e.target.value)} className="w-full sm:w-72 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
          {COUNTRIES.map((c) => (
            <option key={c.iso2} value={c.iso2}>{c.name}</option>
          ))}
        </select>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <div className="font-bold text-sm text-slate-900 dark:text-white">
            {selected.name} — {selected.landBorders.length} Documented Land Neighbours
          </div>
          {selected.landBorders.length === 0 ? (
            <p className="text-slate-500">Island nation with exclusively maritime Exclusive Economic Zone (EEZ) boundaries.</p>
          ) : (
            <div className="flex flex-wrap gap-2 pt-1">
              {selected.landBorders.map((b) => (
                <span key={b} className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-medium">
                  {b}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const TemperatureBeltsPanel: React.FC = () => {
  const [elevM, setElevM] = useState(1500);
  const [seaTempC, setSeaTempC] = useState(28);
  // Standard environmental lapse rate ~6.5 °C per 1,000 m
  const estTempC = (seaTempC - (elevM / 1000) * 6.5).toFixed(1);
  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Temperature Geography Explorer (Latitude & Environmental Lapse Rate)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/60 dark:bg-slate-950/60">
          <label className="space-y-1">
            <span className="font-medium text-slate-600 dark:text-slate-300">Sea-Level Base Temperature (°C)</span>
            <input type="number" value={seaTempC} onChange={(e) => setSeaTempC(Number(e.target.value))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-slate-600 dark:text-slate-300">Elevation (m above sea level)</span>
            <input type="number" min={0} max={9000} step={100} value={elevM} onChange={(e) => setElevM(Number(e.target.value))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          </label>
          <div className="sm:col-span-2 text-sm font-bold text-slate-900 dark:text-white">
            Estimated Mean Altitude Temperature (using 6.5 °C / km normal lapse rate):{' '}
            <span className="font-mono text-blue-600 dark:text-blue-400">{estTempC} °C</span>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {zone: 'Torrid Zone (0° – 23.5°)', desc: 'Between Tropics of Cancer & Capricorn; Sun reaches overhead zenith twice yearly.'},
            {zone: 'Temperate Zones (23.5° – 66.5°)', desc: 'Moderate solar angles and four seasonal shifts between tropics and polar circles.'},
            {zone: 'Frigid Zones (66.5° – 90°)', desc: 'Oblique sunlight producing polar day/night extremes north and south of polar circles.'},
          ].map((z) => (
            <div key={z.zone} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
              <div className="font-bold text-slate-900 dark:text-white">{z.zone}</div>
              <p className="text-slate-600 dark:text-slate-300">{z.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
