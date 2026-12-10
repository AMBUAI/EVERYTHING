import React, {useMemo, useState} from 'react';
import {Activity, CheckCircle2, Download, ExternalLink, RotateCcw, WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import {GenericCrudRegister, MiniBarSvgChart, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {buildCsv, todayYmd} from '../../utils/batch14Shared';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {useApp} from '../../storage/settingsContext';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {shuffleWithCrypto} from '../suite94-arms-military-history/batch25ArmsDiagrams';
import {
  COUNTRIES,
  GEO_QUESTION_BANK,
  INDIAN_STATES_AND_UTS,
  MARITIME_CHOKEPOINTS,
  TECTONIC_PLATES,
  type GeoQuizQuestion,
} from './batch25GeoData';
import {
  LatLonGraticuleSvg,
  TectonicPlatesSvg,
  TopographicMapSvg,
  fetchUsgsRecentEarthquakes,
  type UsgsQuakeFeature,
} from './batch25GeoMaps';

interface GeoFlashcardRecord {
  id: string;
  kind: string;
  cardId: string;
  status: 'Known' | 'Review';
  updatedAt: string;
}

interface GeoNoteRecord {
  id: string;
  kind: string;
  title: string;
  region: string;
  content: string;
  source: string;
  updatedAt: string;
}

const EarthquakesGeographyTool: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quakes, setQuakes] = useState<UsgsQuakeFeature[]>([]);

  const loadUsgs = async () => {
    if (!isOnline) {
      setError('You are currently offline. Internet connectivity is required for the live USGS feed; seismic belt references remain visible below.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const items = await fetchUsgsRecentEarthquakes();
      setQuakes(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach USGS Earthquake GeoJSON API offline.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <SuiteNotice
        tone="blue"
        text="Includes offline tectonic seismic-belt reference plus optional live M2.5+ past-24h feed from the U.S. Geological Survey (USGS) Public Domain GeoJSON API (no API key required)."
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Earthquakes Geography Explorer</h2>
            <p className="text-slate-500">Global seismic belts &amp; live USGS earthquake feed ({isOnline ? 'Online' : 'Offline — internet required for live feed'}).</p>
          </div>
          <button
            type="button"
            disabled={loading || !isOnline}
            onClick={() => void loadUsgs()}
            className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {isOnline ? <Activity className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {loading ? 'Loading USGS...' : isOnline ? 'Fetch Live USGS Earthquakes' : 'Offline Mode'}
          </button>
        </div>

        {error && <SuiteNotice tone="amber" text={error} />}

        {quakes.length > 0 && (
          <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 p-3 space-y-2">
            <div className="font-bold text-slate-900 dark:text-white">Latest USGS M2.5+ Events (Public Domain USGS Feed)</div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {quakes.map((q) => (
                <div key={q.id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400 mr-2">M {q.mag}</span>
                    <span className="font-medium text-slate-900 dark:text-white">{q.place}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    Depth {q.depthKm} km · {q.timeIso}{' '}
                    <a href={q.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline ml-1 inline-flex items-center gap-0.5">
                      USGS <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {belt: 'Circum-Pacific Belt ("Ring of Fire")', share: '~81% of largest earthquakes', desc: 'Subduction trenches encircling Japan, Indonesia, Alaska, Chile, and New Zealand.'},
            {belt: 'Alpide (Mediterranean–Himalayan) Belt', share: '~17% of largest earthquakes', desc: 'Extends from Java/Sumatra through the Himalayas, Iran, Türkiye, and the Mediterranean.'},
            {belt: 'Mid-Oceanic Ridge Divergent Belts', share: 'Shallow extensional seismicity', desc: 'Follows underwater seafloor-spreading zones along the Mid-Atlantic and East Pacific Ridges.'},
          ].map((b) => (
            <div key={b.belt} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
              <div className="font-bold text-slate-900 dark:text-white">{b.belt}</div>
              <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400">{b.share}</div>
              <p className="text-slate-600 dark:text-slate-300">{b.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const GeoFlashcardsTool: React.FC = () => {
  const {items, saveItem} = useLocalKindStore<GeoFlashcardRecord>('toolState', 'b25_geo_flashcards');
  const baseCards = useMemo(
    () => [
      ...COUNTRIES.slice(0, 14).map((c) => ({
        id: `gf-${c.iso2}`,
        front: `Capital & Region of ${c.name}`,
        back: `${c.capital} (${c.subregion}, ${c.continent}). Area: ${c.areaKm2.toLocaleString()} km².`,
        tag: c.continent,
      })),
      ...INDIAN_STATES_AND_UTS.slice(0, 10).map((s) => ({
        id: `gf-in-${s.name}`,
        front: `Capital of ${s.name} (India)`,
        back: `${s.capital} (${s.type}, ${s.region} India). Features: ${s.majorRiversOrFeatures}.`,
        tag: 'Indian Geography',
      })),
    ],
    []
  );
  const [deck, setDeck] = useState(baseCards);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const cur = deck[pos % deck.length];
  const known = items.filter((i) => i.status === 'Known').length;

  return (
    <div className="max-w-3xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Geography Flashcards</h2>
            <p className="text-slate-500">
              Card {(pos % deck.length) + 1} / {deck.length} · Mastered: {known}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeck(shuffleWithCrypto(baseCards));
              setPos(0);
              setFlipped(false);
            }}
            className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Shuffle
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="w-full min-h-[160px] rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-6 flex flex-col items-center justify-center gap-2 text-center hover:border-blue-500"
        >
          <span className="font-mono text-[11px] text-slate-500">{flipped ? 'Answer & Spatial Context' : cur.tag}</span>
          <span className="text-base font-bold text-slate-900 dark:text-white">{flipped ? cur.back : cur.front}</span>
        </button>

        <div className="flex justify-between gap-2">
          <div className="flex gap-2">
            <button type="button" onClick={() => { setPos((p) => (p - 1 + deck.length) % deck.length); setFlipped(false); }} className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700">
              Prev
            </button>
            <button type="button" onClick={() => { setPos((p) => (p + 1) % deck.length); setFlipped(false); }} className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700">
              Next
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              void saveItem({id: cur.id, cardId: cur.id, status: 'Known', updatedAt: todayYmd()});
              setPos((p) => (p + 1) % deck.length);
              setFlipped(false);
            }}
            className="h-8 px-3 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Mark Known
          </button>
        </div>
      </div>
    </div>
  );
};

const GeoQuizAndExamTool: React.FC<{examMode?: boolean}> = ({examMode = false}) => {
  const {showToast} = useApp();
  const [topic, setTopic] = useState('All');
  const [deck, setDeck] = useState<GeoQuizQuestion[]>(() => shuffleWithCrypto(GEO_QUESTION_BANK));
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);
  const attemptStore = useLocalKindStore<{id: string; kind: string; date: string; scoreText: string; topic: string}>('toolState', 'b25_geo_exam_attempts');
  const customStore = useLocalKindStore<{id: string; kind: string; question: string; optionsText: string; answerIndex: number; explanation: string}>('toolState', 'b25_geo_custom_questions');
  const [qText, setQText] = useState('');
  const [optsText, setOptsText] = useState('A; B; C; D');
  const [ansIdx, setAnsIdx] = useState(0);

  const pool = useMemo(() => {
    const custom: GeoQuizQuestion[] = customStore.items.map((c) => ({
      id: c.id,
      topic: 'Physical Geography',
      question: c.question,
      options: c.optionsText.split(';').map((s) => s.trim()).filter(Boolean),
      answerIndex: c.answerIndex,
      explanation: c.explanation || 'Saved custom geography prompt.',
    }));
    const all = [...custom, ...deck];
    return topic === 'All' ? all : all.filter((q) => q.topic === topic);
  }, [customStore.items, deck, topic]);

  const cur = pool[idx % Math.max(1, pool.length)];

  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{examMode ? 'Geography Exam Practice' : 'Geography Quiz Builder'}</h2>
            <p className="text-slate-500">{examMode ? 'Practise mixed exam questions and save final scores to IndexedDB.' : 'Interactive topic quiz plus custom question builder.'}</p>
          </div>
          <div className="flex items-center gap-2">
            <select value={topic} onChange={(e) => { setTopic(e.target.value); setIdx(0); setPicked(null); }} className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="All">All Topics</option>
              <option value="World Capitals">World Capitals</option>
              <option value="Physical Geography">Physical Geography</option>
              <option value="Climate & Tectonics">Climate & Tectonics</option>
              <option value="Indian Geography">Indian Geography</option>
              <option value="Map Reading">Map Reading</option>
            </select>
            {examMode && (
              <button
                type="button"
                onClick={async () => {
                  await attemptStore.saveItem({date: todayYmd(), scoreText: `${score} / ${answered}`, topic});
                  showToast('Exam score saved locally.', 'success');
                }}
                className="h-8 px-3 rounded-lg bg-emerald-600 text-white font-semibold"
              >
                Save Score
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDeck(shuffleWithCrypto(GEO_QUESTION_BANK));
                setIdx(0);
                setPicked(null);
                setScore(0);
                setAnswered(0);
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Reset
            </button>
          </div>
        </div>

        <div className="font-mono tabular-nums text-[11px] text-slate-500 border-y border-slate-200 dark:border-slate-800 py-2 flex justify-between">
          <span>Question {(idx % Math.max(1, pool.length)) + 1} / {pool.length}</span>
          <span>Score: {score} / {answered}</span>
        </div>

        {cur && (
          <div className="space-y-2.5">
            <div className="text-sm font-bold text-slate-900 dark:text-white">{cur.question}</div>
            <div className="space-y-2">
              {cur.options.map((o, i) => {
                const isOk = picked !== null && i === cur.answerIndex;
                const isNo = picked === i && i !== cur.answerIndex;
                return (
                  <button
                    key={`${cur.id}-${i}`}
                    type="button"
                    disabled={picked !== null}
                    onClick={() => {
                      setPicked(i);
                      setAnswered((a) => a + 1);
                      if (i === cur.answerIndex) setScore((s) => s + 1);
                    }}
                    className={`w-full text-left p-2.5 rounded-lg border ${
                      isOk ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 font-semibold' : isNo ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/30' : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {o}
                  </button>
                );
              })}
            </div>
            {picked !== null && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
                <p className="text-slate-600 dark:text-slate-300">{cur.explanation}</p>
                <button type="button" onClick={() => { setIdx((n) => n + 1); setPicked(null); }} className="h-8 px-3 rounded-lg bg-blue-600 text-white font-semibold">
                  Next
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {!examMode && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!qText.trim()) return;
            await customStore.saveItem({question: qText.trim(), optionsText: optsText.trim(), answerIndex: ansIdx, explanation: ''});
            setQText('');
            showToast('Custom geography question saved.', 'success');
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2"
        >
          <div className="font-semibold text-slate-900 dark:text-white">Add Custom Geography Question</div>
          <input type="text" value={qText} onChange={(e) => setQText(e.target.value)} placeholder="Question..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="text" value={optsText} onChange={(e) => setOptsText(e.target.value)} placeholder="Semicolon-separated options" className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" min={0} max={3} value={ansIdx} onChange={(e) => setAnsIdx(Number(e.target.value))} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <button type="submit" className="h-8 px-3 rounded-lg bg-blue-600 text-white font-semibold">Save Question</button>
        </form>
      )}
    </div>
  );
};

const GeoRevisionNotesTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<GeoNoteRecord>('toolState', 'b25_geo_notes');
  const [title, setTitle] = useState('');
  const [region, setRegion] = useState('Physical / World');
  const [source, setSource] = useState('');
  const [content, setContent] = useState('');

  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Geography Revision Notes</h2>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => {
                downloadText(items.map((n) => `## ${n.title} (${n.region})\n${n.content}\nSource: ${n.source}`).join('\n\n---\n\n') || '# Geography Notes', `geography-notes-${todayYmd()}.md`, 'text/markdown;charset=utf-8');
                showToast('Markdown exported.', 'success');
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> Markdown
            </button>
            <button
              type="button"
              onClick={async () => {
                const bytes = await generateStructuredPdf(
                  'Geography Revision Notes',
                  `Entries: ${items.length}`,
                  items.map((n) => ({heading: `${n.title} (${n.region})`, lines: [n.content, `Source: ${n.source || 'None'}`]}))
                );
                downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `geography-notes-${todayYmd()}.pdf`);
                showToast('PDF downloaded.', 'success');
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> PDF
            </button>
          </div>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim() || !content.trim()) return;
            await saveItem({title: title.trim(), region, source: source.trim(), content: content.trim(), updatedAt: todayYmd()});
            setTitle('');
            setContent('');
            setSource('');
            showToast('Note saved locally.', 'success');
          }}
          className="space-y-2"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Topic heading *" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="text" value={region} onChange={(e) => setRegion(e.target.value)} placeholder="Region / chapter" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="text" value={source} onChange={(e) => setSource(e.target.value)} placeholder="Atlas / textbook citation" className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <textarea rows={3} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Revision summary..." className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="submit" className="h-8 px-3 rounded-lg bg-blue-600 text-white font-semibold">Save Note</button>
        </form>
        <div className="space-y-2">
          {items.map((n) => (
            <div key={n.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
              <div className="flex justify-between">
                <span className="font-bold text-slate-900 dark:text-white">{n.title}</span>
                <button type="button" onClick={() => void removeItem(n.id)} className="text-rose-600 hover:underline">Delete</button>
              </div>
              <div className="text-[11px] text-slate-500">{n.region} · {n.updatedAt}</div>
              <p className="text-slate-700 dark:text-slate-300">{n.content}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const GeoDashboardTool: React.FC<ToolComponentProps> = ({onOpenTool}) => {
  const {items: flashcards} = useLocalKindStore('toolState', 'b25_geo_flashcards');
  const {items: notes} = useLocalKindStore('toolState', 'b25_geo_notes');
  const {items: attempts} = useLocalKindStore('toolState', 'b25_geo_exam_attempts');
  const {items: research} = useLocalKindStore('toolState', 'b25_geo_research');

  const quickLinks = [
    {id: 'b25-2451-interactive-world-atlas', label: 'Interactive World Atlas'},
    {id: 'b25-2459-country-location-quiz', label: 'Map Location Quiz'},
    {id: 'b25-2477-earthquakes-geography-explorer', label: 'USGS Earthquakes Explorer'},
    {id: 'b25-2478-tectonic-plates-explorer', label: 'Tectonic Plates Map'},
    {id: 'b25-2489-indian-geography-explorer', label: 'Indian Geography Explorer'},
    {id: 'b25-2490-indian-states-and-capitals-explorer', label: '28 States & 8 UTs'},
    {id: 'b25-2496-topographic-map-learning-tool', label: 'Topographic Contour Lab'},
    {id: 'b25-2497-latitude-and-longitude-learning-tool', label: 'Lat/Lon Graticule Lab'},
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <SuiteNotice
        tone="blue"
        text="Data & Map Attributions: Natural Earth (Public Domain), UN World Population Prospects (2024 Reference), Survey of India / Nepal Joint Mount Everest Survey (2020), USGS Earthquake GeoJSON Feed (Public Domain), and REST Countries v3.1 API."
      />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {label: 'Countries & Profiles', val: COUNTRIES.length},
          {label: 'Indian States + UTs', val: INDIAN_STATES_AND_UTS.length},
          {label: 'Flashcards & Notes', val: flashcards.length + notes.length + research.length},
          {label: 'Exam Attempts Logged', val: attempts.length},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">{m.val}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Quick Launch — Geography & World Atlas</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {quickLinks.map((ql) => (
            <button
              key={ql.id}
              type="button"
              onClick={() => onOpenTool?.(ql.id)}
              className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-left font-medium hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-blue-950/20"
            >
              {ql.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export function renderBatch25GeoPartB(props: ToolComponentProps): React.ReactNode | null {
  const {tool} = props;
  switch (tool.componentKey) {
    case 'b25-2476':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Natural Resources Explorer</h2>
            {[
              {res: 'Freshwater & Glacial Melt Basins', belts: 'Amazon, Congo, Siberian rivers, Himalayan glacier basins, Great Lakes', note: 'Supports irrigation, hydroelectricity, and domestic water supply across alluvial plains.'},
              {res: 'Alluvial Arable Soils (Chernozem & Alluvium)', belts: 'Indo-Gangetic Plain, North China Plain, Eurasian Steppe, US Midwest', note: 'Deep silt and organic-rich loam sustaining global staple grain production.'},
              {res: 'Iron Ore & Bauxite Belts', belts: 'Pilbara (Australia), Carajás (Brazil), Chota Nagpur (India), Guinea', note: 'Foundational raw minerals for structural metallurgy and aluminium refining.'},
              {res: 'Solar & Wind Corridor Potentials', belts: 'Atacama, Sahara, Thar Desert, North Sea offshore wind shelf', note: 'High solar irradiance deserts and shallow coastal continental shelves powering renewable transition.'},
            ].map((r) => (
              <div key={r.res} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">{r.res}</div>
                <div className="text-[11px] text-blue-600 dark:text-blue-400">Key Belts: {r.belts}</div>
                <p className="text-slate-600 dark:text-slate-300">{r.note}</p>
              </div>
            ))}
          </div>
        </div>
      );
    case 'b25-2477':
      return <EarthquakesGeographyTool />;
    case 'b25-2478':
      return <TectonicPlatesTool />;
    case 'b25-2479':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Glaciers & Ice Regions Explorer</h2>
            {[
              {name: 'East & West Antarctic Ice Sheets', loc: 'Antarctica', metric: '~27M km³ ice', note: 'Largest single mass of ice on Earth, locking ~90% of global glacial ice.'},
              {name: 'Greenland Ice Sheet', loc: 'Greenland (Arctic)', metric: '~1.71M km² area', note: 'Second-largest ice sheet worldwide.'},
              {name: 'Siachen Glacier', loc: 'Eastern Karakoram, Ladakh (India)', metric: '~76 km length', note: 'Longest glacier in the Karakoram non-polar mountain belt; feeds the Nubra river.'},
              {name: 'Gangotri Glacier', loc: 'Uttarkashi, Uttarakhand (India)', metric: '~30 km length', note: 'Source of the Bhagirathi river (headstream of the Ganga) at Gaumukh.'},
            ].map((g) => (
              <div key={g.name} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <div className="flex justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">{g.name}</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400">{g.metric}</span>
                </div>
                <div className="text-[11px] text-slate-500">{g.loc}</div>
                <p className="text-slate-600 dark:text-slate-300">{g.note}</p>
              </div>
            ))}
          </div>
        </div>
      );
    case 'b25-2480':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Environmental Geography Learning Guide</h2>
            {[
              {topic: 'Watershed & Drainage Divide Systems', desc: 'A drainage basin collects precipitation into a trunk river separated from neighbouring basins by topographic ridges (watershed divides).'},
              {topic: 'Seasonal Monsoon Reversal Mechanics', desc: 'Differential summer heating of continental landmass (Tibetan Plateau/Northern India) relative to the Indian Ocean reverses prevailing wind moisture flow.'},
              {topic: 'El Niño–Southern Oscillation (ENSO)', desc: 'Periodic warming/cooling of equatorial Pacific sea surface temperatures altering global rainfall belts from Peru to India and Australia.'},
              {topic: 'Desertification & Soil Conservation', desc: 'Land degradation in drylands countered via shelterbelt afforestation, contour bunding, and watershed harvesting.'},
            ].map((e) => (
              <div key={e.topic} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">{e.topic}</div>
                <p className="text-slate-600 dark:text-slate-300">{e.desc}</p>
              </div>
            ))}
          </div>
        </div>
      );
    case 'b25-2481':
    case 'b25-2482': {
      const sorted = [...COUNTRIES].sort((a, b) =>
        tool.componentKey === 'b25-2482'
          ? b.populationM * 1_000_000 / b.areaKm2 - a.populationM * 1_000_000 / a.areaKm2
          : b.populationM - a.populationM
      );
      return (
        <div className="max-w-5xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {tool.componentKey === 'b25-2482' ? 'Population Density Explorer (Persons / km²)' : 'World Population Explorer (UN WPP 2024 Reference)'}
              </h2>
              <p className="text-slate-500">All population figures cited from United Nations World Population Prospects (2024 reference revision).</p>
            </div>
            <MiniBarSvgChart
              data={sorted.slice(0, 8).map((c) => ({
                label: c.name,
                value: tool.componentKey === 'b25-2482' ? Math.round((c.populationM * 1_000_000) / c.areaKm2) : Math.round(c.populationM),
              }))}
              unit={tool.componentKey === 'b25-2482' ? '/km²' : 'M'}
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-3">Country</th>
                    <th className="py-2 pr-3">Population</th>
                    <th className="py-2 pr-3">Land Area</th>
                    <th className="py-2">Density</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sorted.slice(0, 15).map((c) => (
                    <tr key={c.iso2}>
                      <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">{c.name}</td>
                      <td className="py-2 pr-3 font-mono tabular-nums">{c.populationM.toFixed(1)} M</td>
                      <td className="py-2 pr-3 font-mono tabular-nums">{c.areaKm2.toLocaleString()} km²</td>
                      <td className="py-2 font-mono tabular-nums text-blue-600 dark:text-blue-400">
                        {Math.round((c.populationM * 1_000_000) / c.areaKm2).toLocaleString()} / km²
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    }
    case 'b25-2483':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">World Language Families Reference</h2>
            {[
              {fam: 'Indo-European', regions: 'Europe, Americas, South Asia (Hindi, Bengali, Marathi), Iran', note: 'Largest language family globally by speaker count (~3.3B+ speakers, Ethnologue reference).'},
              {fam: 'Sino-Tibetan', regions: 'East Asia, Tibet, Himalayan belt, Myanmar', note: 'Includes Standard Mandarin, Wu, Cantonese, Burmese, and Tibetic languages.'},
              {fam: 'Niger-Congo', regions: 'Sub-Saharan Africa (Swahili, Yoruba, Zulu, Igbo)', note: 'Includes the expansive Bantu family spanning central to southern Africa.'},
              {fam: 'Afroasiatic', regions: 'North Africa, Horn of Africa, West Asia (Arabic, Amharic, Hausa, Hebrew)', note: 'Deep historical roots across ancient Nile and Levantine regions.'},
              {fam: 'Dravidian', regions: 'Southern India & Northern Sri Lanka (Tamil, Telugu, Kannada, Malayalam)', note: 'Indigenous South Asian family with classical literary traditions.'},
              {fam: 'Austronesian', regions: 'Maritime Southeast Asia, Madagascar, Pacific Polynesia/Micronesia (Indonesian, Tagalog, Māori)', note: 'Historically spread across two oceans by maritime navigators.'},
            ].map((l) => (
              <div key={l.fam} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">{l.fam}</div>
                <div className="text-[11px] text-blue-600 dark:text-blue-400">Primary Regions: {l.regions}</div>
                <p className="text-slate-600 dark:text-slate-300">{l.note}</p>
              </div>
            ))}
          </div>
        </div>
      );
    case 'b25-2484':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <SuiteNotice
            tone="blue"
            text="Strictly objective educational demographic overview based on Pew Research Center Global Religious Landscape reference surveys."
          />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">World Religion Geography Reference (Regional & Historical Distribution)</h2>
            {[
              {trad: 'Christianity', regions: 'Americas, Europe, Sub-Saharan Africa, Oceania, Philippines', note: 'Major Catholic, Protestant, and Eastern Orthodox geographic concentrations.'},
              {trad: 'Islam', regions: 'Middle East & North Africa, Indonesia, South Asia (Pakistan/Bangladesh/India), Central Asia, West Africa', note: 'Indonesia holds the world’s largest national Muslim population alongside deep South Asian presence.'},
              {trad: 'Hinduism', regions: 'India, Nepal, Mauritius, Guyana/Fiji/Suriname diaspora', note: 'Concentrated predominantly across the Indian subcontinent.'},
              {trad: 'Buddhism', regions: 'East Asia, Mainland Southeast Asia (Thailand, Myanmar, Cambodia), Sri Lanka, Himalayan Regions', note: 'Theravada, Mahayana, and Vajrayana regional traditions.'},
              {trad: 'Sikhism, Jainism & Judaism', regions: 'Punjab & Northern India (Sikhism/Jainism); Israel, North America, Europe (Judaism)', note: 'Distinct historical cultural hearths in South Asia and the Levant.'},
            ].map((r) => (
              <div key={r.trad} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">{r.trad}</div>
                <div className="text-[11px] text-slate-500">Regions: {r.regions}</div>
                <p className="text-slate-600 dark:text-slate-300">{r.note}</p>
              </div>
            ))}
          </div>
        </div>
      );
    case 'b25-2485':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">World Urbanisation Explorer (UN Habitat Reference)</h2>
            <p className="text-slate-600 dark:text-slate-300">
              Over 56% of humanity now resides in urban settlements, led by high-density East/South Asian metropolitan corridors and Latin American primate cities.
            </p>
            {[
              {city: 'Tokyo–Yokohama Urban Agglomeration', country: 'Japan', note: 'World’s largest metropolitan agglomeration (~37M), anchored by Pacific coastal rail corridors.'},
              {city: 'Delhi NCR', country: 'India', note: 'Fast-expanding alluvial metropolitan corridor bridging Yamuna floodplains and neighbouring NCR states.'},
              {city: 'Shanghai & Yangtze Delta', country: 'China', note: 'Global manufacturing & port hub situated at the Yangtze estuary.'},
              {city: 'São Paulo & Cairo', country: 'Brazil / Egypt', note: 'Major Southern Hemisphere and Nile Delta megacity anchors exceeding 20M metro inhabitants.'},
            ].map((u) => (
              <div key={u.city} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">{u.city} ({u.country})</div>
                <p className="text-slate-600 dark:text-slate-300">{u.note}</p>
              </div>
            ))}
          </div>
        </div>
      );
    case 'b25-2486':
    case 'b25-2487':
    case 'b25-2488': {
      const mode = tool.componentKey;
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {mode === 'b25-2486'
                ? 'World Agriculture Geography (Agro-Climatic Belts)'
                : mode === 'b25-2487'
                  ? 'World Industry Geography (Industrial Corridors)'
                  : 'World Trade Geography (Maritime Chokepoints & Port Hubs)'}
            </h2>
            {mode === 'b25-2488' ? (
              <div className="space-y-2.5">
                {MARITIME_CHOKEPOINTS.map((mc) => (
                  <div key={mc.name} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                    <div className="flex justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{mc.name}</span>
                      <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400">{mc.region}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">Connects: {mc.connects}</div>
                    <p className="text-slate-600 dark:text-slate-300">{mc.strategicGeography}</p>
                  </div>
                ))}
              </div>
            ) : mode === 'b25-2486' ? (
              <div className="space-y-2.5">
                {[
                  {belt: 'Monsoon Wet-Rice Agriculture', reg: 'Ganga-Brahmaputra Delta, Mekong, Yangtze, Java', desc: 'Intensive paddy cultivation reliant on monsoon rains and alluvial river floodplains.'},
                  {belt: 'Temperate Mechanised Wheat & Maize Plains', reg: 'North American Prairies, Ukrainian/Russian Steppe, Pampas, Punjab', desc: 'Extensive cereal belts enabled by chernozem/loess soils and temperate rainfall.'},
                  {belt: 'Tropical Beverage & Plantation Belts', reg: 'Assam/Darjeeling/Nilgiris (Tea), Brazil/Colombia/Ethiopia (Coffee), Ghana (Cocoa)', desc: 'Frost-free highland slopes and humid tropical lowlands.'},
                ].map((a) => (
                  <div key={a.belt} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                    <div className="font-bold text-slate-900 dark:text-white">{a.belt}</div>
                    <div className="text-[11px] text-blue-600 dark:text-blue-400">{a.reg}</div>
                    <p className="text-slate-600 dark:text-slate-300">{a.desc}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                {[
                  {belt: 'Ruhr–Rhine & Northern European Corridor', reg: 'Germany, Netherlands, Belgium, France', desc: 'Historical coal/steel foundation evolving into precision machinery, chemicals, and Rotterdam logistics.'},
                  {belt: 'East Asian Maritime Manufacturing Arc', reg: 'Tokyo–Osaka, Seoul–Busan, Pearl & Yangtze Deltas', desc: 'Electronics, shipbuilding, semiconductor fabs, and automated container hubs.'},
                  {belt: 'Indian Tech & Industrial Corridors', reg: 'Bengaluru–Chennai, Mumbai–Pune, Delhi–Mumbai Corridor', desc: 'Software R&D clusters alongside automotive, pharmaceuticals, and textiles.'},
                ].map((ind) => (
                  <div key={ind.belt} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                    <div className="font-bold text-slate-900 dark:text-white">{ind.belt}</div>
                    <div className="text-[11px] text-blue-600 dark:text-blue-400">{ind.reg}</div>
                    <p className="text-slate-600 dark:text-slate-300">{ind.desc}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      );
    }
    case 'b25-2489':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Indian Geography Explorer (Physiography, Drainage & Monsoon)</h2>
            {[
              {div: '1. The Himalayan Mountains', sub: 'Himadri (Greater), Himachal (Lesser), Shiwaliks', desc: '2,400 km young fold arc from Nanga Parbat to Namcha Barwa feeding perennial Ganga, Indus, and Brahmaputra river systems.'},
              {div: '2. The Northern (Indo-Gangetic-Brahmaputra) Plains', sub: 'Bhabar, Terai, Bhangar & Khadar alluvium', desc: 'Fertile Quaternary alluvial plain extending ~2,400 km east–west.'},
              {div: '3. The Peninsular Plateau (Deccan & Central Highlands)', sub: 'Aravalli, Vindhya, Satpura, Western & Eastern Ghats', desc: 'Ancient Gondwana crystalline shield capped in the northwest by Cretaceous Deccan Trap basalts.'},
              {div: '4. The Indian Desert (Thar / Marusthali)', sub: 'Western Rajasthan · Luni seasonal drainage', desc: 'Arid sandy plain west of the Aravalli Range.'},
              {div: '5. Coastal Plains & Island Groups', sub: 'Konkan/Malabar (West) · Coromandel/Northern Circars (East) · Andaman-Nicobar & Lakshadweep', desc: '7,516.6 km total coastline (mainland + islands) spanning Arabian Sea and Bay of Bengal.'},
            ].map((d) => (
              <div key={d.div} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">{d.div}</div>
                <div className="text-[11px] text-blue-600 dark:text-blue-400">{d.sub}</div>
                <p className="text-slate-600 dark:text-slate-300">{d.desc}</p>
              </div>
            ))}
          </div>
        </div>
      );
    case 'b25-2490':
      return <IndianStatesExplorerPanel />;
    case 'b25-2491':
      return <GeoFlashcardsTool />;
    case 'b25-2492':
      return <GeoQuizAndExamTool examMode={false} />;
    case 'b25-2493':
      return <GeoQuizAndExamTool examMode />;
    case 'b25-2494':
      return <GeoRevisionNotesTool />;
    case 'b25-2495':
      return <MapReadingTool />;
    case 'b25-2496':
      return <TopographicLearningTool />;
    case 'b25-2497':
      return <LatLonTool />;
    case 'b25-2498':
      return <TimeZoneGeoTool />;
    case 'b25-2499':
      return (
        <div className="max-w-5xl mx-auto">
          <GenericCrudRegister
            store="toolState"
            kind="b25_geo_research"
            title="World Geography Research Notebook & Attribution Log"
            filenamePrefix="geography-research-notebook"
            notice="Log fieldwork coordinates, atlas sources (Natural Earth, USGS, Census/UN WPP), and regional research notes locally in IndexedDB."
            noticeTone="blue"
            fields={[
              {key: 'topic', label: 'Research Topic / Region', required: true},
              {key: 'sourceDataset', label: 'Cited Dataset / Authority'},
              {key: 'refDate', label: 'Data Reference Date', type: 'date', defaultValue: todayYmd()},
              {key: 'findings', label: 'Spatial Findings & Observations', type: 'textarea'},
            ]}
          />
        </div>
      );
    case 'b25-2500':
      return <GeoDashboardTool {...props} />;
    default:
      return null;
  }
}

const TectonicPlatesTool: React.FC = () => {
  const [plateId, setPlateId] = useState(TECTONIC_PLATES[2].id);
  const plate = TECTONIC_PLATES.find((p) => p.id === plateId) || TECTONIC_PLATES[0];
  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Tectonic Plates Explorer</h2>
        <p className="text-slate-500">Click any major lithospheric plate in the diagram to inspect convergent, divergent, and transform zones.</p>
        <TectonicPlatesSvg selectedPlateId={plateId} onSelectPlate={setPlateId} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-950/70 space-y-1">
          <div className="font-bold text-sm text-slate-900 dark:text-white">{plate.name}</div>
          <div className="text-[11px] text-blue-600 dark:text-blue-400">Crustal Type: {plate.type}</div>
          <p className="text-slate-600 dark:text-slate-300">{plate.keyBoundaries}</p>
        </div>
      </div>
    </div>
  );
};

const IndianStatesExplorerPanel: React.FC = () => {
  const {showToast} = useApp();
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'All' | 'State' | 'Union Territory'>('All');

  const rows = INDIAN_STATES_AND_UTS.filter((r) => {
    if (kindFilter !== 'All' && r.type !== kindFilter) return false;
    const q = search.trim().toLowerCase();
    return !q || r.name.toLowerCase().includes(q) || r.capital.toLowerCase().includes(q) || r.region.toLowerCase().includes(q);
  });

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Indian States & Capitals Explorer (28 States + 8 Union Territories)</h2>
            <p className="text-slate-500">Complete verified administrative directory of all 36 entities of the Republic of India.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              downloadText(
                buildCsv(['Name', 'Type', 'Capital', 'Region', 'Status Year', 'Features'], rows.map((r) => [r.name, r.type, r.capital, r.region, r.formedOrStatusYear, r.majorRiversOrFeatures])),
                `india-states-uts-${todayYmd()}.csv`,
                'text/csv;charset=utf-8'
              );
              showToast('Indian States & UTs exported to CSV.', 'success');
            }}
            className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search state, UT, capital, or river..." className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value as 'All' | 'State' | 'Union Territory')} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="All">All (36)</option>
            <option value="State">States (28)</option>
            <option value="Union Territory">Union Territories (8)</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Capital</th>
                <th className="py-2 pr-3">Region</th>
                <th className="py-2">Major Rivers & Features</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r) => (
                <tr key={r.name}>
                  <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">{r.name}</td>
                  <td className="py-2 pr-3 text-slate-500">{r.type}</td>
                  <td className="py-2 pr-3 font-medium text-blue-600 dark:text-blue-400">{r.capital}</td>
                  <td className="py-2 pr-3">{r.region}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-300">{r.majorRiversOrFeatures}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const MapReadingTool: React.FC = () => {
  const [scaleDenom, setScaleDenom] = useState(50000);
  const [mapCm, setMapCm] = useState(4);
  const groundMeters = (mapCm * scaleDenom) / 100;
  const groundKm = groundMeters / 1000;

  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Map Reading Learning Tool (Scale, Bearings & Survey Symbols)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 bg-slate-50/70 dark:bg-slate-950/70">
          <label className="space-y-1">
            <span className="font-medium text-slate-600 dark:text-slate-300">Representative Fraction (1 : N)</span>
            <input type="number" min={1000} step={1000} value={scaleDenom} onChange={(e) => setScaleDenom(Math.max(100, Number(e.target.value)))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-slate-600 dark:text-slate-300">Measured Map Distance (cm)</span>
            <input type="number" min={0} step={0.5} value={mapCm} onChange={(e) => setMapCm(Math.max(0, Number(e.target.value)))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          </label>
          <div className="flex flex-col justify-center">
            <div className="text-slate-500">Ground Distance</div>
            <div className="text-base font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
              {groundKm.toFixed(2)} km ({groundMeters.toLocaleString()} m)
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
            <div className="font-bold text-slate-900 dark:text-white">4-Figure & 6-Figure Grid References</div>
            <p className="text-slate-600 dark:text-slate-300">
              Read <strong>Eastings</strong> (west-to-east vertical lines) first, then <strong>Northings</strong> (south-to-north horizontal lines)—remember the classroom rule: "Along the corridor, then up the stairs."
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
            <div className="font-bold text-slate-900 dark:text-white">Conventional Survey Map Colours</div>
            <p className="text-slate-600 dark:text-slate-300">
              Blue = hydrology (rivers, canals, tanks) · Brown = contour lines & sand · Green = forest/orchard cover · Black/Red = settlements, rails & roads.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

const TopographicLearningTool: React.FC = () => {
  const [terrain, setTerrain] = useState<'conical-hill' | 'steep-escarpment' | 'saddle' | 'river-valley'>('conical-hill');
  const notes: Record<string, string> = {
    'conical-hill': 'Concentric evenly spaced closed contour rings signify a symmetrical conical hill peaking at 500 m.',
    'steep-escarpment': 'Crowded contours on one flank next to wide spacing on the opposite flank indicate an asymmetrical escarpment.',
    saddle: 'Two adjacent hill summits enclosing a lower col or pass between them.',
    'river-valley': 'V-shaped contour bends always point UPSTREAM toward higher elevation.',
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Topographic Map Learning Tool (Contours & Cross-Sections)</h2>
          <div className="flex flex-wrap gap-1.5">
            {([
              ['conical-hill', 'Conical Hill'],
              ['steep-escarpment', 'Steep Escarpment'],
              ['saddle', 'Col / Saddle'],
              ['river-valley', 'River Valley'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTerrain(key)}
                className={`h-8 px-3 rounded-lg border font-medium ${terrain === key ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <TopographicMapSvg terrain={terrain} />
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-slate-700 dark:text-slate-300">
          {notes[terrain]}
        </div>
      </div>
    </div>
  );
};

const LatLonTool: React.FC = () => {
  const [lat, setLat] = useState(28.61);
  const [lon, setLon] = useState(77.21);
  const latHem = lat >= 0 ? 'North (N)' : 'South (S)';
  const lonHem = lon >= 0 ? 'East (E)' : 'West (W)';
  const solarOffsetHours = lon / 15;

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Latitude & Longitude Learning Tool</h2>
        <p className="text-slate-500">Click anywhere on the graticule map or edit latitude/longitude below to inspect hemispheres and local solar time offset (15° = 1 hour).</p>
        <LatLonGraticuleSvg lat={lat} lon={lon} onChangeCoords={(a, b) => { setLat(a); setLon(b); }} />
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="space-y-1">
            <span className="text-slate-500">Latitude (°)</span>
            <input type="number" step={0.1} min={-90} max={90} value={lat} onChange={(e) => setLat(Math.max(-90, Math.min(90, Number(e.target.value))))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Longitude (°)</span>
            <input type="number" step={0.1} min={-180} max={180} value={lon} onChange={(e) => setLon(Math.max(-180, Math.min(180, Number(e.target.value))))} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </label>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
            <div className="text-slate-500">Hemispheres</div>
            <div className="font-bold text-slate-900 dark:text-white mt-0.5">{latHem} / {lonHem}</div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5">
            <div className="text-slate-500">Mean Solar Offset</div>
            <div className="font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400 mt-0.5">
              UTC {solarOffsetHours >= 0 ? `+${solarOffsetHours.toFixed(2)}` : solarOffsetHours.toFixed(2)} hrs
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const TimeZoneGeoTool: React.FC = () => {
  const [baseIso, setBaseIso] = useState('IN');
  const [hourUtc, setHourUtc] = useState(12);
  const baseCountry = COUNTRIES.find((c) => c.iso2 === baseIso) || COUNTRIES[0];

  const formatLocalHm = (utcHr: number, offsetHours: number) => {
    const minsTotal = ((utcHr * 60 + Math.round(offsetHours * 60)) % 1440 + 1440) % 1440;
    const hh = String(Math.floor(minsTotal / 60)).padStart(2, '0');
    const mm = String(minsTotal % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Time Zones Geography Explorer (Solar Meridian & Offset Grid)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-slate-500">Reference Base Capital</span>
            <select value={baseIso} onChange={(e) => setBaseIso(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {COUNTRIES.map((c) => (
                <option key={c.iso2} value={c.iso2}>
                  {c.capital}, {c.name} (UTC{c.utcOffsetHours >= 0 ? `+${c.utcOffsetHours}` : c.utcOffsetHours})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-500">Reference UTC Hour ({String(hourUtc).padStart(2, '0')}:00 UTC)</span>
            <input type="range" min={0} max={23} value={hourUtc} onChange={(e) => setHourUtc(Number(e.target.value))} className="w-full mt-2" />
          </label>
        </div>
        <div className="rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/20 p-3 font-semibold text-slate-900 dark:text-white">
          At {String(hourUtc).padStart(2, '0')}:00 UTC, local standard solar zone in {baseCountry.capital} is{' '}
          <span className="font-mono text-blue-600 dark:text-blue-400">{formatLocalHm(hourUtc, baseCountry.utcOffsetHours)}</span> (approx. {(baseCountry.lon / 15).toFixed(2)}h solar meridian).
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
          {COUNTRIES.slice(0, 12).map((c) => (
            <div key={c.iso2} className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 flex items-center justify-between">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">{c.capital}</div>
                <div className="text-[11px] text-slate-500">
                  {c.name} · UTC{c.utcOffsetHours >= 0 ? `+${c.utcOffsetHours}` : c.utcOffsetHours}
                </div>
              </div>
              <div className="font-mono font-bold tabular-nums text-blue-600 dark:text-blue-400">{formatLocalHm(hourUtc, c.utcOffsetHours)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
