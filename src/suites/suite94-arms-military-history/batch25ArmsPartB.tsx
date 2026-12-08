import React, {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, Download, ExternalLink, RotateCcw} from 'lucide-react';
import {GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {todayYmd} from '../../utils/batch14Shared';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {useApp} from '../../storage/settingsContext';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  ACCIDENT_PREVENTION_RULES,
  ARMS_LAW_REFERENCES,
  ARMS_MULTILINGUAL_TERMS,
  ARMS_QUESTION_BANK,
  FIREARM_GLOSSARY,
  HISTORICAL_FIREARMS,
  MILITARY_BIBLIOGRAPHY,
  MILITARY_CONFLICT_TIMELINE,
  MILITARY_MUSEUMS,
  MILITARY_ORG_HIERARCHY,
  SAFE_STORAGE_PRINCIPLES,
  type ArmsQuizQuestion,
} from './batch25ArmsData';
import {HistoricalSilhouetteSvg, shuffleWithCrypto} from './batch25ArmsDiagrams';

interface ArmsFlashcardProgressRecord {
  id: string;
  kind: string;
  cardId: string;
  status: 'Known' | 'Review';
  updatedAt: string;
}

interface ArmsNoteRecord {
  id: string;
  kind: string;
  title: string;
  topic: string;
  content: string;
  citation: string;
  updatedAt: string;
}

const QuizRunnerPanel: React.FC<{
  title: string;
  subtitle: string;
  presetTopic?: string;
  allowCustomQuestionBuilder?: boolean;
}> = ({title, subtitle, presetTopic = 'All', allowCustomQuestionBuilder = false}) => {
  const {showToast} = useApp();
  const [topic, setTopic] = useState(presetTopic);
  const [deck, setDeck] = useState<ArmsQuizQuestion[]>(() => shuffleWithCrypto(ARMS_QUESTION_BANK));
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);

  const customStore = useLocalKindStore<{id: string; kind: string; question: string; optionsText: string; answerIndex: number; explanation: string}>(
    'toolState',
    'b25_arms_custom_quiz'
  );
  const [newQ, setNewQ] = useState('');
  const [newOpts, setNewOpts] = useState('Option A; Option B; Option C; Option D');
  const [newAns, setNewAns] = useState(0);
  const [newExp, setNewExp] = useState('');

  const activePool = useMemo(() => {
    const mappedCustom: ArmsQuizQuestion[] = customStore.items.map((c) => ({
      id: c.id,
      topic: 'Firearms History',
      question: c.question,
      options: c.optionsText.split(';').map((s) => s.trim()).filter(Boolean),
      answerIndex: c.answerIndex,
      explanation: c.explanation || 'User-created study question.',
    }));
    const all = [...mappedCustom, ...deck];
    return topic === 'All' ? all : all.filter((q) => q.topic === topic);
  }, [customStore.items, deck, topic]);

  const current = activePool[idx % Math.max(1, activePool.length)];

  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
            <p className="text-slate-500">{subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                setIdx(0);
                setPicked(null);
              }}
              className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="All">All Topics</option>
              <option value="Firearms History">Firearms History</option>
              <option value="Ammunition Science">Ammunition Science</option>
              <option value="Military Technology">Military Technology</option>
              <option value="Museums & Law">Museums & Law</option>
              <option value="Safety Education">Safety Education</option>
            </select>
            <button
              type="button"
              onClick={() => {
                setDeck(shuffleWithCrypto(ARMS_QUESTION_BANK));
                setIdx(0);
                setPicked(null);
                setScore(0);
                setAnswered(0);
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Shuffle
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 border-y border-slate-200 dark:border-slate-800 py-2">
          <span>
            Question {activePool.length ? (idx % activePool.length) + 1 : 0} / {activePool.length}
          </span>
          <span>
            Score: {score} / {answered}
          </span>
        </div>

        {current ? (
          <div className="space-y-3">
            <div className="font-semibold text-sm text-slate-900 dark:text-white">{current.question}</div>
            <div className="space-y-2">
              {current.options.map((opt, i) => {
                const isCorrect = picked !== null && i === current.answerIndex;
                const isWrong = picked === i && i !== current.answerIndex;
                return (
                  <button
                    key={`${current.id}-${i}`}
                    type="button"
                    disabled={picked !== null}
                    onClick={() => {
                      setPicked(i);
                      setAnswered((a) => a + 1);
                      if (i === current.answerIndex) setScore((s) => s + 1);
                    }}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                      isCorrect
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 font-semibold'
                        : isWrong
                          ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
            {picked !== null && (
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  {picked === current.answerIndex ? 'Correct' : 'Explanation'}
                </div>
                <p className="text-slate-600 dark:text-slate-300">{current.explanation}</p>
                <button
                  type="button"
                  onClick={() => {
                    setIdx((n) => n + 1);
                    setPicked(null);
                  }}
                  className="h-8 px-3 rounded-lg bg-blue-600 text-white font-semibold"
                >
                  Next Question
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {allowCustomQuestionBuilder && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newQ.trim()) return;
            await customStore.saveItem({
              question: newQ.trim(),
              optionsText: newOpts.trim(),
              answerIndex: Math.max(0, Number(newAns) || 0),
              explanation: newExp.trim(),
            });
            setNewQ('');
            setNewExp('');
            showToast('Custom study question added locally.', 'success');
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
        >
          <div className="font-semibold text-slate-900 dark:text-white">Add Custom Military History Question</div>
          <input
            type="text"
            value={newQ}
            onChange={(e) => setNewQ(e.target.value)}
            placeholder="Question prompt..."
            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={newOpts}
              onChange={(e) => setNewOpts(e.target.value)}
              placeholder="Semicolon-separated options"
              className="sm:col-span-2 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="number"
              min={0}
              max={3}
              value={newAns}
              onChange={(e) => setNewAns(Number(e.target.value))}
              placeholder="Correct index (0-3)"
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <input
            type="text"
            value={newExp}
            onChange={(e) => setNewExp(e.target.value)}
            placeholder="Explanation / citation..."
            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button type="submit" className="h-8 px-3 rounded-lg bg-blue-600 text-white font-semibold">
            Save Question
          </button>
        </form>
      )}
    </div>
  );
};

const ArmsFlashcardsTool: React.FC = () => {
  const {items, saveItem} = useLocalKindStore<ArmsFlashcardProgressRecord>('toolState', 'b25_arms_flashcards');
  const cards = useMemo(
    () => [
      ...FIREARM_GLOSSARY.map((g) => ({id: `fc-${g.term}`, front: g.term, back: g.definition, tag: `${g.domain} · ${g.eraNote}`})),
      ...HISTORICAL_FIREARMS.slice(0, 8).map((f) => ({
        id: `fc-${f.id}`,
        front: f.name,
        back: `${f.ignitionSystem} (c. ${f.yearIntroduced}, ${f.origin}). ${f.historicalContext}`,
        tag: f.museumClassification,
      })),
    ],
    []
  );
  const [deck, setDeck] = useState(cards);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const current = deck[pos % Math.max(1, deck.length)];
  const statusMap = useMemo(() => new Map(items.map((r) => [r.cardId, r.status])), [items]);
  const knownCount = Array.from(statusMap.values()).filter((s) => s === 'Known').length;

  return (
    <div className="max-w-3xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Military History Flashcards</h2>
            <p className="text-slate-500">
              Card {(pos % deck.length) + 1} of {deck.length} · Mastered: {knownCount}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeck(shuffleWithCrypto(cards));
              setPos(0);
              setFlipped(false);
            }}
            className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Crypto Shuffle
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="w-full min-h-[170px] rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-6 text-center flex flex-col items-center justify-center gap-2 hover:border-blue-500 transition-colors"
        >
          <span className="text-[11px] font-mono text-slate-500">{flipped ? 'Definition & Context' : current.tag}</span>
          <span className="text-base font-bold text-slate-900 dark:text-white">
            {flipped ? current.back : current.front}
          </span>
          <span className="text-[11px] text-blue-600 dark:text-blue-400">Click card to flip</span>
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPos((p) => (p - 1 + deck.length) % deck.length);
                setFlipped(false);
              }}
              className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => {
                setPos((p) => (p + 1) % deck.length);
                setFlipped(false);
              }}
              className="h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700"
            >
              Next
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void saveItem({id: current.id, cardId: current.id, status: 'Review', updatedAt: todayYmd()});
                setPos((p) => (p + 1) % deck.length);
                setFlipped(false);
              }}
              className="h-8 px-3 rounded-lg border border-amber-400 text-amber-700 dark:text-amber-300"
            >
              Needs Review
            </button>
            <button
              type="button"
              onClick={() => {
                void saveItem({id: current.id, cardId: current.id, status: 'Known', updatedAt: todayYmd()});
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
    </div>
  );
};

const ResearchNotebookTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<ArmsNoteRecord>('toolState', 'b25_arms_notes');
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('Museum Provenance');
  const [citation, setCitation] = useState('');
  const [content, setContent] = useState('');

  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Historical Arms Research Notebook</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const md = items
                  .map((n) => `## ${n.title}\nTopic: ${n.topic} | Citation: ${n.citation}\n\n${n.content}\n`)
                  .join('\n---\n\n');
                downloadText(md || '# Arms Research Notebook\n(No entries yet.)', `arms-research-notes-${todayYmd()}.md`, 'text/markdown;charset=utf-8');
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
                  'Historical Arms Research Notebook',
                  `Saved entries: ${items.length}`,
                  items.map((n) => ({heading: `${n.title} (${n.topic})`, lines: [n.content, `Citation: ${n.citation || 'None'}`]}))
                );
                downloadBlob(new Blob([bytes as BlobPart], {type: 'application/pdf'}), `arms-research-notes-${todayYmd()}.pdf`);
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
            await saveItem({title: title.trim(), topic, citation: citation.trim(), content: content.trim(), updatedAt: todayYmd()});
            setTitle('');
            setContent('');
            setCitation('');
            showToast('Research note saved locally.', 'success');
          }}
          className="space-y-2"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title *"
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Historical era / topic"
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              value={citation}
              onChange={(e) => setCitation(e.target.value)}
              placeholder="Archive / museum citation"
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <textarea
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write research observations, archival ledger notes, or exhibit reflections..."
            className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button type="submit" className="h-8 px-3 rounded-lg bg-blue-600 text-white font-semibold">
            Save Research Note
          </button>
        </form>
        <div className="space-y-2">
          {items.map((n) => (
            <div key={n.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 dark:text-white">{n.title}</span>
                <button type="button" onClick={() => void removeItem(n.id)} className="text-rose-600 hover:underline">
                  Delete
                </button>
              </div>
              <div className="text-[11px] text-slate-500">
                {n.topic} · {n.updatedAt} {n.citation ? `· Citation: ${n.citation}` : ''}
              </div>
              <p className="text-slate-700 dark:text-slate-300">{n.content}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const HistoricalWeaponsComparisonTool: React.FC = () => {
  const [leftId, setLeftId] = useState(HISTORICAL_FIREARMS[3].id);
  const [rightId, setRightId] = useState(HISTORICAL_FIREARMS[8].id);
  const left = HISTORICAL_FIREARMS.find((f) => f.id === leftId) || HISTORICAL_FIREARMS[0];
  const right = HISTORICAL_FIREARMS.find((f) => f.id === rightId) || HISTORICAL_FIREARMS[1];

  return (
    <div className="max-w-4xl mx-auto space-y-4 text-xs">
      <SuiteNotice
        tone="amber"
        text="Strictly Non-Operational Historical Comparison: Compares museum era, country of origin, ignition family, and archival context only—no performance metrics, ballistics, or operational selection."
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Historical Weapons Comparison (Museum Era & Origin)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select value={leftId} onChange={(e) => setLeftId(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {HISTORICAL_FIREARMS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} (c. {f.yearIntroduced})
              </option>
            ))}
          </select>
          <select value={rightId} onChange={(e) => setRightId(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {HISTORICAL_FIREARMS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} (c. {f.yearIntroduced})
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3">Archival Attribute</th>
                <th className="py-2 pr-3">{left.name}</th>
                <th className="py-2">{right.name}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr>
                <td className="py-2 pr-3 font-medium text-slate-500">Historical Era</td>
                <td className="py-2 pr-3">{left.era}</td>
                <td className="py-2">{right.era}</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-medium text-slate-500">Year Introduced</td>
                <td className="py-2 pr-3 font-mono tabular-nums">c. {left.yearIntroduced}</td>
                <td className="py-2 font-mono tabular-nums">c. {right.yearIntroduced}</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-medium text-slate-500">Origin Country / Region</td>
                <td className="py-2 pr-3">{left.origin}</td>
                <td className="py-2">{right.origin}</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-medium text-slate-500">Ignition Family</td>
                <td className="py-2 pr-3">{left.ignitionSystem}</td>
                <td className="py-2">{right.ignitionSystem}</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-medium text-slate-500">Museum Classification</td>
                <td className="py-2 pr-3">{left.museumClassification}</td>
                <td className="py-2">{right.museumClassification}</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-medium text-slate-500">Source Citation</td>
                <td className="py-2 pr-3 text-slate-500">{left.sourceCitation}</td>
                <td className="py-2 text-slate-500">{right.sourceCitation}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const ArmsDashboardTool: React.FC<ToolComponentProps> = ({onOpenTool}) => {
  const {items: artefacts} = useLocalKindStore('toolState', 'b25_arms_artefacts');
  const {items: notes} = useLocalKindStore('toolState', 'b25_arms_notes');
  const {items: flashcards} = useLocalKindStore<ArmsFlashcardProgressRecord>('toolState', 'b25_arms_flashcards');
  const {items: collection} = useLocalKindStore('toolState', 'b25_arms_collection');

  useEffect(() => {
    // Keep lightweight read
  }, []);

  const knownCount = flashcards.filter((c) => c.status === 'Known').length;
  const quickTools = [
    {id: 'b25-2401-firearms-history-explorer', label: 'Firearms History Explorer'},
    {id: 'b25-2413-cartridge-anatomy-reference', label: 'Cartridge Anatomy Diagram'},
    {id: 'b25-2422-artillery-history-explorer', label: 'Artillery History'},
    {id: 'b25-2434-military-museum-directory', label: 'World Military Museums'},
    {id: 'b25-2437-firearm-ownership-law-information-guide', label: 'Sourced Firearms Law Guide'},
    {id: 'b25-2439-firearm-accident-prevention-guide', label: 'Accident Prevention Guide'},
    {id: 'b25-2442-military-history-flashcards', label: 'History Flashcards'},
    {id: 'b25-2443-historical-weapons-comparison', label: 'Non-Operational Era Comparison'},
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-4 text-xs">
      <SuiteNotice
        tone="blue"
        text="Suite 94 combines museum history, archival classification, statutory source overviews, and accident-prevention literacy without weapon construction, reloading, or operational content."
      />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {label: 'Historical Models', val: HISTORICAL_FIREARMS.length},
          {label: 'Verified Museums', val: MILITARY_MUSEUMS.length},
          {label: 'Flashcards Known', val: knownCount},
          {label: 'Saved Artefacts & Notes', val: artefacts.length + notes.length + collection.length},
        ].map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
            <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">{m.val}</div>
            <div className="text-[11px] text-slate-500">{m.label}</div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Quick Launch — Suite 94 Modules</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {quickTools.map((qt) => (
            <button
              key={qt.id}
              type="button"
              onClick={() => onOpenTool?.(qt.id)}
              className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-left font-medium hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-blue-950/20"
            >
              {qt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export function renderBatch25ArmsPartB(props: ToolComponentProps): React.ReactNode | null {
  const {tool} = props;
  switch (tool.componentKey) {
    case 'b25-2431': {
      const plates: Array<{eraKey: 'handgonne' | 'matchlock' | 'flintlock' | 'revolver' | 'bolt-rifle' | 'artillery'; label: string; period: string; commonsUrl: string}> = [
        {eraKey: 'handgonne', label: 'Medieval Bronze Handgonne Silhouette', period: 'c. 1326–1450', commonsUrl: 'https://commons.wikimedia.org/wiki/Category:Hand_cannons'},
        {eraKey: 'matchlock', label: 'Matchlock Arquebus Silhouette', period: 'c. 1475–1680', commonsUrl: 'https://commons.wikimedia.org/wiki/Category:Matchlocks'},
        {eraKey: 'flintlock', label: 'Flintlock Musket Silhouette', period: 'c. 1650–1840', commonsUrl: 'https://commons.wikimedia.org/wiki/Category:Flintlock_muskets'},
        {eraKey: 'revolver', label: '19th-Century Revolver Silhouette', period: 'c. 1836–1890', commonsUrl: 'https://commons.wikimedia.org/wiki/Category:Historic_revolvers'},
        {eraKey: 'bolt-rifle', label: 'Bolt-Action Service Rifle Silhouette', period: 'c. 1886–1945', commonsUrl: 'https://commons.wikimedia.org/wiki/Category:Bolt-action_rifles'},
        {eraKey: 'artillery', label: 'Hydro-Pneumatic Field Artillery Silhouette', period: 'c. 1897–1945', commonsUrl: 'https://commons.wikimedia.org/wiki/Category:Field_artillery'},
      ];
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <SuiteNotice
            tone="blue"
            text="Displays offline vector museum silhouettes for non-operational visual identification. High-resolution museum photographs are linked online via Wikimedia Commons public-domain/CC categories (no unverified external image files are bundled offline)."
          />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Historical Weapon Image & Silhouette Reference</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {plates.map((p) => (
                <div key={p.eraKey} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">{p.label}</span>
                    <span className="font-mono text-[11px] text-slate-500">{p.period}</span>
                  </div>
                  <HistoricalSilhouetteSvg eraKey={p.eraKey} label={p.label} />
                  <a
                    href={p.commonsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-blue-600 hover:underline text-[11px]"
                  >
                    Wikimedia Commons Museum Photos <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }
    case 'b25-2432':
      return <QuizRunnerPanel title="Historical Weapon Identification Quiz" subtitle="Test recognition of historical lock types, eras, and museum classifications." presetTopic="Firearms History" />;
    case 'b25-2433':
      return (
        <div className="max-w-5xl mx-auto">
          <GenericCrudRegister
            store="toolState"
            kind="b25_arms_artefacts"
            title="Military Artefact Catalogue"
            filenamePrefix="military-artefact-catalogue"
            notice="Store personal museum visits, archival artefact catalog numbers, provenance citations, and dates locally in IndexedDB."
            noticeTone="blue"
            fields={[
              {key: 'artefactName', label: 'Artefact / Exhibit Name', required: true},
              {key: 'era', label: 'Era / Century', placeholder: 'e.g. c. 1805 Napoleonic'},
              {key: 'origin', label: 'Origin Country'},
              {key: 'museum', label: 'Museum / Collection'},
              {key: 'catalogNo', label: 'Catalog / Accession #'},
              {key: 'notes', label: 'Archival Description', type: 'textarea'},
            ]}
          />
        </div>
      );
    case 'b25-2434':
      return (
        <div className="max-w-5xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Military Museum Directory (Verified Global Institutions)</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {MILITARY_MUSEUMS.map((m) => (
                <div key={m.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{m.name}</span>
                    <span className="font-mono text-[11px] text-slate-500">Est. {m.founded}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {m.city}, {m.country} · Focus: {m.focus}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">Highlights: {m.highlightExhibits}</p>
                  <a href={m.officialUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                    Official Institution Site <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2435':
      return (
        <div className="max-w-5xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Arms Terminology Translator (Museum Multi-Language Glossary)</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-2">English</th>
                    <th className="py-2 pr-2">French</th>
                    <th className="py-2 pr-2">German</th>
                    <th className="py-2 pr-2">Spanish</th>
                    <th className="py-2 pr-2">Hindi</th>
                    <th className="py-2 pr-2">Japanese</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {ARMS_MULTILINGUAL_TERMS.map((t) => (
                    <tr key={t.english}>
                      <td className="py-2 pr-2 font-semibold text-slate-900 dark:text-white">{t.english}</td>
                      <td className="py-2 pr-2">{t.french}</td>
                      <td className="py-2 pr-2">{t.german}</td>
                      <td className="py-2 pr-2">{t.spanish}</td>
                      <td className="py-2 pr-2">{t.hindi}</td>
                      <td className="py-2 pr-2">{t.japanese}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      );
    case 'b25-2436':
      return (
        <div className="max-w-5xl mx-auto space-y-4">
          <SuiteNotice
            tone="amber"
            text="DISCLAIMER: Not legal advice. Always verify current statutes, amendments, and local municipal codes directly with official government publications before taking any legal or compliance action."
          />
          <GenericCrudRegister
            store="toolState"
            kind="b25_arms_law_bookmarks"
            title="Arms Law Reference Library (User Jurisdiction Bookmarks)"
            filenamePrefix="arms-law-references"
            fields={[
              {key: 'jurisdiction', label: 'Jurisdiction / Country / State', required: true},
              {key: 'statute', label: 'Primary Statute & Section', required: true},
              {key: 'officialUrl', label: 'Official Source URL'},
              {key: 'verifiedDate', label: 'Verified Date', type: 'date', defaultValue: todayYmd()},
              {key: 'summary', label: 'Statutory Note', type: 'textarea'},
            ]}
          />
        </div>
      );
    case 'b25-2437':
      return (
        <div className="max-w-5xl mx-auto space-y-4 text-xs">
          <SuiteNotice
            tone="amber"
            text="EDUCATIONAL STATUTORY OVERVIEW ONLY — NOT LEGAL ADVICE. Statutes change frequently and often depend on state, provincial, or municipal regulations. Consult official government portals and qualified legal counsel."
          />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Firearm Ownership Law Information Guide (Sourced Statutes)</h2>
            <div className="space-y-2.5">
              {ARMS_LAW_REFERENCES.map((law) => (
                <div key={law.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{law.jurisdiction}</span>
                    <span className="font-mono text-[11px] text-slate-500">Last verified: {law.lastVerified}</span>
                  </div>
                  <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                    {law.primaryStatute} · Authority: {law.keyAuthority}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{law.summary}</p>
                  <a href={law.officialSourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                    Official Legislation Portal <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2438':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <SuiteNotice
            tone="amber"
            text="General educational overview only. Does not substitute for statutory safe-specification mandates or certified instructor/museum-conservator training."
          />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Safe Storage Education Guide</h2>
            {SAFE_STORAGE_PRINCIPLES.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">{s.title}</div>
                <p className="text-slate-600 dark:text-slate-300">{s.principle}</p>
                <div className="text-[11px] text-slate-500">
                  {s.guidanceNote} · Source: {s.sourceAttribution}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    case 'b25-2439':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <SuiteNotice
            tone="amber"
            text="Public-health & accident-prevention literacy only. Never replaces certified firearm safety courses or emergency disposal authorities."
          />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Firearm Accident Prevention Guide</h2>
            {ACCIDENT_PREVENTION_RULES.map((s) => (
              <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">{s.title}</div>
                <p className="text-slate-600 dark:text-slate-300">{s.principle}</p>
                <div className="text-[11px] text-slate-500">
                  {s.guidanceNote} · Source: {s.sourceAttribution}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    case 'b25-2440':
      return <ResearchNotebookTool />;
    case 'b25-2441':
      return (
        <QuizRunnerPanel
          title="Military History Quiz Builder"
          subtitle="Practise curated military history questions or add custom study prompts saved locally."
          allowCustomQuestionBuilder
        />
      );
    case 'b25-2442':
      return <ArmsFlashcardsTool />;
    case 'b25-2443':
      return <HistoricalWeaponsComparisonTool />;
    case 'b25-2444':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Military Conflict Timeline Explorer</h2>
            <div className="space-y-2.5">
              {MILITARY_CONFLICT_TIMELINE.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{c.conflict}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500">
                      {c.years} · {c.region}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    <strong>Technological & Organisational Shift:</strong> {c.technologicalShift}
                  </p>
                  <div className="text-[11px] text-slate-500">Historical Context: {c.historicalOutcome}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2445':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Military Organisation History Guide (Unit Echelons)</h2>
            <p className="text-slate-500">Classical historical army echelon ladder from Section/Squad up to Field Army.</p>
            <div className="space-y-2">
              {MILITARY_ORG_HIERARCHY.map((u) => (
                <div key={u.level} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-blue-600 dark:text-blue-400 mr-2">Tier {u.level}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{u.unitName}</span>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">{u.roleSummary}</p>
                  </div>
                  <div className="text-[11px] text-slate-500 sm:text-right shrink-0">
                    <div className="font-mono tabular-nums">{u.typicalHistoricalSize}</div>
                    <div>Command: {u.traditionalCommandRank}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2446':
      return (
        <div className="max-w-5xl mx-auto">
          <GenericCrudRegister
            store="toolState"
            kind="b25_arms_collection"
            title="Arms Museum Collection Register"
            filenamePrefix="museum-collection-register"
            notice="Track museum visits, replica/historical book holdings, accession numbers, and conservation notes locally."
            noticeTone="blue"
            fields={[
              {key: 'itemTitle', label: 'Exhibit / Collection Item', required: true},
              {key: 'era', label: 'Period / Century'},
              {key: 'status', label: 'Status', type: 'select', options: ['Museum Exhibit Seen', 'Archival Book/Catalogue', 'Inert Historical Replica', 'Research Target']},
              {key: 'institution', label: 'Museum / Source'},
              {key: 'notes', label: 'Provenance Notes', type: 'textarea'},
            ]}
          />
        </div>
      );
    case 'b25-2447':
      return (
        <div className="max-w-4xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Historical Arms Glossary</h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {FIREARM_GLOSSARY.map((g) => (
                <div key={g.term} className="py-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">{g.term}</span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {g.domain} · {g.eraNote}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 mt-0.5">{g.definition}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    case 'b25-2448':
      return (
        <div className="max-w-5xl mx-auto space-y-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Military Technology Research Library (Curated Bibliography)</h2>
            <div className="space-y-2.5">
              {MILITARY_BIBLIOGRAPHY.map((b) => (
                <div key={b.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{b.title}</span>
                    <span className="font-mono text-[11px] text-slate-500">{b.year}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {b.authorOrInstitution} · Topic: {b.topic}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{b.summary}</p>
                  <a href={b.referenceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                    Open Academic / Museum Source <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              ))}
            </div>
          </div>
          <GenericCrudRegister
            store="toolState"
            kind="b25_arms_reading_list"
            title="Personal Research Reading List"
            filenamePrefix="military-tech-reading-list"
            fields={[
              {key: 'title', label: 'Book / Monograph / Paper Title', required: true},
              {key: 'author', label: 'Author / Institution'},
              {key: 'status', label: 'Reading Status', type: 'select', options: ['Planned', 'Reading', 'Completed']},
              {key: 'notes', label: 'Citation & Notes', type: 'textarea'},
            ]}
          />
        </div>
      );
    case 'b25-2449':
      return (
        <div className="max-w-5xl mx-auto">
          <GenericCrudRegister
            store="toolState"
            kind="b25_arms_study_plan"
            title="Arms & Military History Study Planner"
            filenamePrefix="military-history-study-plan"
            notice="Plan historical modules, museum reading goals, and revision dates locally in IndexedDB."
            noticeTone="blue"
            fields={[
              {key: 'moduleTitle', label: 'Study Topic / Module', required: true},
              {key: 'targetDate', label: 'Target Date', type: 'date', defaultValue: todayYmd()},
              {key: 'status', label: 'Progress', type: 'select', options: ['Pending', 'In Study', 'Completed']},
              {key: 'notes', label: 'Reading Goals / Key Takeaways', type: 'textarea'},
            ]}
          />
        </div>
      );
    case 'b25-2450':
      return <ArmsDashboardTool {...props} />;
    default:
      return null;
  }
}
