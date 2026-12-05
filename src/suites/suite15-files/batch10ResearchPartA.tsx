import React, {useEffect, useMemo, useState} from 'react';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut} from '../../storage/db';
import {downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyzeGroupings,
  analyzeTimeSeriesTrend,
  buildPivotTable,
  computeCorrelation,
  detectOutliers,
  fitLinearRegression,
  generateSyntheticDataset,
  normaliseNumericColumn,
  parseCsvRfc4180,
  parseDatasetText,
  sampleDataset,
  scoreQuestionnaire,
  serializeCsvRfc4180,
  type NormMethod,
  type PivotAgg,
  type QuestionnaireBand,
  type QuestionnaireRuleItem,
  type SamplingMethod,
  type SyntheticColumnSpec,
} from './batch10ResearchEngines';

export function makeB10Id(prefix: string): string {
  const arr = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(arr);
  return `${prefix}_${Date.now()}_${arr[0].toString(36)}`;
}

export interface StoredResearchDataset {
  id: string;
  kind: 'b10_dataset';
  name: string;
  csvText: string;
  synthetic?: boolean;
  updatedAt: string;
}

export interface SurveyQuestionDef {
  id: string;
  section: string;
  prompt: string;
  type: 'short_text' | 'long_text' | 'single_choice' | 'multiple_choice' | 'rating';
  options: string[];
  required: boolean;
}

export interface SurveyDefRec {
  id: string;
  kind: 'b10_survey';
  title: string;
  description: string;
  questions: SurveyQuestionDef[];
  updatedAt: string;
}

export interface SurveyResponseRec {
  id: string;
  kind: 'b10_survey_response';
  surveyId: string;
  mode: 'anonymous' | 'named';
  respondentName: string;
  respondentIdentifier: string;
  submittedAt: string;
  answers: Record<string, string | string[]>;
}

const SAMPLE_CSV = [
  'Date,Region,Category,Score,Spend,Orders',
  '2026-01-15,North,Alpha,78,1200,12',
  '2026-02-15,North,Beta,82,1350,15',
  '2026-03-15,South,Alpha,71,980,9',
  '2026-04-15,South,Beta,88,1620,18',
  '2026-05-15,East,Alpha,91,1890,21',
  '2026-06-15,West,,65,850,8',
  '2026-07-15,East,Beta,94,2100,24',
  '2026-08-15,North,Alpha,142,4100,40',
].join('\n');

export const DatasetPickerBar: React.FC<{
  csvText: string;
  onChangeCsv: (csv: string, label?: string) => void;
}> = ({csvText, onChangeCsv}) => {
  const [saved, setSaved] = useState<StoredResearchDataset[]>([]);
  const [dsName, setDsName] = useState('Research Dataset');
  const [msg, setMsg] = useState('');

  const refresh = () => {
    dbGetAll<StoredResearchDataset>('files').then((all) => {
      setSaved(all.filter((r) => r.kind === 'b10_dataset'));
    });
  };
  useEffect(refresh, []);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const text = await f.text();
    onChangeCsv(text, f.name);
    setDsName(f.name.replace(/\.[^.]+$/, ''));
    setMsg(`Loaded "${f.name}" (${f.size} bytes).`);
  };

  const handleSave = async () => {
    const parsed = parseDatasetText(csvText);
    if (!parsed.headers.length) {
      setMsg(parsed.error || 'Enter valid CSV or JSON rows before saving.');
      return;
    }
    await dbPut('files', {
      id: makeB10Id('b10ds'),
      kind: 'b10_dataset',
      name: dsName.trim() || 'Dataset',
      csvText,
      updatedAt: new Date().toISOString(),
    });
    setMsg(`Saved "${dsName.trim() || 'Dataset'}" to local Research Workspace.`);
    refresh();
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-800 dark:text-slate-100">Dataset Input (CSV / JSON Array)</span>
        <div className="flex flex-wrap items-center gap-2">
          <label className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 font-medium">
            Import File
            <input type="file" accept=".csv,.txt,.json" onChange={handleFile} className="hidden" />
          </label>
          <button type="button" onClick={() => onChangeCsv(SAMPLE_CSV, 'Sample Research Data')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
            Load Sample
          </button>
          {saved.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                const found = saved.find((s) => s.id === e.target.value);
                if (found) onChangeCsv(found.csvText, found.name);
              }}
              className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">Load Saved Dataset ({saved.length})</option>
              {saved.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}{s.synthetic ? ' [SYNTHETIC]' : ''}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      <textarea
        rows={5}
        value={csvText}
        onChange={(e) => onChangeCsv(e.target.value)}
        placeholder="Paste CSV rows with header row or JSON array of objects..."
        className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs"
      />
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={dsName}
          onChange={(e) => setDsName(e.target.value)}
          placeholder="Dataset title"
          className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
        <button type="button" onClick={handleSave} className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">
          Save to Workspace
        </button>
        {msg && <span className="text-emerald-700 dark:text-emerald-400">{msg}</span>}
      </div>
    </div>
  );
};

// 901. SURVEY BUILDER
const SurveyBuilderTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [surveys, setSurveys] = useState<SurveyDefRec[]>([]);
  const [editId, setEditId] = useState<string | null>(null);
  const [title, setTitle] = useState('Community Feedback Survey');
  const [description, setDescription] = useState('Structured offline survey draft.');
  const [questions, setQuestions] = useState<SurveyQuestionDef[]>([
    {id: 'q1', section: 'General', prompt: 'How satisfied are you overall?', type: 'rating', options: ['1', '2', '3', '4', '5'], required: true},
    {id: 'q2', section: 'General', prompt: 'Primary area of interest?', type: 'single_choice', options: ['Design', 'Research', 'Operations'], required: true},
  ]);
  const [sec, setSec] = useState('General');
  const [prompt, setPrompt] = useState('');
  const [qType, setQType] = useState<SurveyQuestionDef['type']>('short_text');
  const [optsRaw, setOptsRaw] = useState('Option A, Option B, Option C');
  const [req, setReq] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [msg, setMsg] = useState('');

  const refresh = () => {
    dbGetAll<SurveyDefRec>('toolState').then((all) => setSurveys(all.filter((r) => r.kind === 'b10_survey')));
  };
  useEffect(refresh, []);

  const addQuestion = () => {
    if (!prompt.trim()) return;
    const opts = qType === 'single_choice' || qType === 'multiple_choice'
      ? optsRaw.split(',').map((s) => s.trim()).filter(Boolean)
      : qType === 'rating' ? ['1', '2', '3', '4', '5'] : [];
    setQuestions((p) => [...p, {id: makeB10Id('q'), section: sec.trim() || 'General', prompt: prompt.trim(), type: qType, options: opts, required: req}]);
    setPrompt('');
  };

  const saveSurvey = async () => {
    if (!title.trim() || !questions.length) {
      setMsg('Provide a survey title and at least one question.');
      return;
    }
    await dbPut('toolState', {
      id: editId || makeB10Id('b10srv'),
      kind: 'b10_survey',
      title: title.trim(),
      description: description.trim(),
      questions,
      updatedAt: new Date().toISOString(),
    });
    setEditId(null);
    setMsg('Survey saved locally. Ready in Survey Response Collector (#902) and Results Analyser (#903).');
    refresh();
  };

  const groupedSections = useMemo(() => {
    const map = new Map<string, SurveyQuestionDef[]>();
    questions.forEach((q) => {
      const s = q.section || 'General';
      if (!map.has(s)) map.set(s, []);
      map.get(s)!.push(q);
    });
    return Array.from(map.entries());
  }, [questions]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Survey Design & Sections</h2>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPreviewMode((p) => !p)} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
                {previewMode ? 'Back to Editor' : 'Preview Survey'}
              </button>
              <button type="button" onClick={() => downloadText(JSON.stringify({title, description, questions}, null, 2), 'survey-schema.json', 'application/json')} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium">
                Export JSON
              </button>
            </div>
          </div>
          {!previewMode ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Survey title" className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Survey instructions / description" className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <input value={sec} onChange={(e) => setSec(e.target.value)} placeholder="Section" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Question text" className="sm:col-span-2 h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <select value={qType} onChange={(e) => setQType(e.target.value as SurveyQuestionDef['type'])} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="short_text">Short answer</option>
                  <option value="long_text">Long answer</option>
                  <option value="single_choice">Single choice</option>
                  <option value="multiple_choice">Multiple choice</option>
                  <option value="rating">Rating (1–5)</option>
                </select>
                <label className="flex items-center gap-1.5 h-10 px-2">
                  <input type="checkbox" checked={req} onChange={(e) => setReq(e.target.checked)} />
                  <span>Required</span>
                </label>
                <button type="button" onClick={addQuestion} className="h-10 px-3 rounded-lg bg-blue-600 text-white font-semibold">+ Add Question</button>
              </div>
              {(qType === 'single_choice' || qType === 'multiple_choice') && (
                <input value={optsRaw} onChange={(e) => setOptsRaw(e.target.value)} placeholder="Comma-separated choices" className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              )}
              <div className="space-y-2">
                {questions.map((q, idx) => (
                  <div key={q.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] text-slate-500 mr-2">[{q.section}] Q{idx + 1} · {q.type}{q.required ? ' *' : ''}</span>
                      <span className="font-medium text-slate-900 dark:text-white">{q.prompt}</span>
                      {q.options.length > 0 && <span className="text-slate-500 ml-2">({q.options.join(', ')})</span>}
                    </div>
                    <button type="button" onClick={() => setQuestions((p) => p.filter((x) => x.id !== q.id))} className="text-rose-600 hover:underline">Remove</button>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={saveSurvey} className="h-10 px-4 rounded-lg bg-emerald-600 text-white font-semibold">Save Survey Locally</button>
                {msg && <span className="text-emerald-700 dark:text-emerald-400">{msg}</span>}
              </div>
            </>
          ) : (
            <div className="space-y-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
                <p className="text-slate-500">{description}</p>
              </div>
              {groupedSections.map(([sectionName, qs]) => (
                <div key={sectionName} className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div className="font-semibold text-blue-600 dark:text-blue-400">{sectionName}</div>
                  {qs.map((q, i) => (
                    <div key={q.id} className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
                      <div className="font-medium">{i + 1}. {q.prompt} {q.required && <span className="text-rose-600">*</span>}</div>
                      {q.type === 'short_text' && <input disabled placeholder="Short answer input" className="w-full h-8 px-2 rounded border border-slate-200 dark:border-slate-700" />}
                      {q.type === 'long_text' && <textarea disabled rows={2} placeholder="Long answer input" className="w-full p-2 rounded border border-slate-200 dark:border-slate-700" />}
                      {(q.type === 'single_choice' || q.type === 'multiple_choice' || q.type === 'rating') && (
                        <div className="flex flex-wrap gap-3 text-slate-600 dark:text-slate-300">
                          {q.options.map((o) => <span key={o}>{q.type === 'multiple_choice' ? '[ ]' : '( )'} {o}</span>)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        {surveys.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="font-semibold">Saved Local Surveys ({surveys.length})</div>
            {surveys.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 p-2 rounded border border-slate-200 dark:border-slate-800">
                <div><span className="font-medium">{s.title}</span> · {s.questions.length} questions</div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setEditId(s.id); setTitle(s.title); setDescription(s.description); setQuestions(s.questions); setPreviewMode(false); }} className="text-blue-600 hover:underline">Edit</button>
                  <button type="button" onClick={async () => { await dbDelete('toolState', s.id); refresh(); }} className="text-rose-600 hover:underline">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// 902. SURVEY RESPONSE COLLECTOR
const SurveyResponseCollectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [surveys, setSurveys] = useState<SurveyDefRec[]>([]);
  const [selectedSurveyId, setSelectedSurveyId] = useState('');
  const [responses, setResponses] = useState<SurveyResponseRec[]>([]);
  const [mode, setMode] = useState<'anonymous' | 'named'>('named');
  const [respName, setRespName] = useState('');
  const [respIdentifier, setRespIdentifier] = useState('');
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [msg, setMsg] = useState('');
  const [dupWarn, setDupWarn] = useState('');

  const refresh = () => {
    dbGetAll<SurveyDefRec | SurveyResponseRec>('toolState').then((all) => {
      const srvs = all.filter((r): r is SurveyDefRec => r.kind === 'b10_survey');
      const resps = all.filter((r): r is SurveyResponseRec => r.kind === 'b10_survey_response');
      setSurveys(srvs);
      setResponses(resps);
      if (!selectedSurveyId && srvs.length) setSelectedSurveyId(srvs[0].id);
    });
  };
  useEffect(refresh, [selectedSurveyId]);

  const activeSurvey = surveys.find((s) => s.id === selectedSurveyId) || null;
  const surveyResponses = responses.filter((r) => r.surveyId === selectedSurveyId);

  const checkDup = (ident: string) => {
    const clean = ident.trim().toLowerCase();
    if (!clean) { setDupWarn(''); return; }
    const exists = surveyResponses.some((r) => r.respondentIdentifier.trim().toLowerCase() === clean);
    setDupWarn(exists ? `Warning: identifier "${ident}" already has a recorded response for this survey.` : '');
  };

  const submitManual = async () => {
    if (!activeSurvey) { setMsg('Create a survey in Survey Builder (#901) first.'); return; }
    for (const q of activeSurvey.questions) {
      if (q.required) {
        const a = answers[q.id];
        if (!a || (Array.isArray(a) && !a.length) || (typeof a === 'string' && !a.trim())) {
          setMsg(`Required question unanswered: "${q.prompt}"`);
          return;
        }
      }
    }
    await dbPut('toolState', {
      id: makeB10Id('b10resp'),
      kind: 'b10_survey_response',
      surveyId: activeSurvey.id,
      mode,
      respondentName: mode === 'anonymous' ? 'Anonymous' : (respName.trim() || 'Unnamed'),
      respondentIdentifier: respIdentifier.trim(),
      submittedAt: new Date().toISOString(),
      answers,
    });
    setAnswers({});
    setRespName('');
    setRespIdentifier('');
    setDupWarn('');
    setMsg('Response recorded locally.');
    refresh();
  };

  const importCsvResponses = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!activeSurvey || !e.target.files?.[0]) return;
    const text = await e.target.files[0].text();
    const parsed = parseCsvRfc4180(text);
    if (parsed.length < 2) { setMsg('Imported CSV needs header row + at least 1 response row.'); return; }
    const hdrs = parsed[0];
    let added = 0;
    for (const row of parsed.slice(1)) {
      const ans: Record<string, string | string[]> = {};
      activeSurvey.questions.forEach((q, qi) => {
        const colIdx = hdrs.indexOf(q.prompt) >= 0 ? hdrs.indexOf(q.prompt) : qi;
        const val = (row[colIdx] ?? '').trim();
        ans[q.id] = q.type === 'multiple_choice' ? val.split(';').map((x) => x.trim()).filter(Boolean) : val;
      });
      await dbPut('toolState', {
        id: makeB10Id('b10resp'),
        kind: 'b10_survey_response',
        surveyId: activeSurvey.id,
        mode: 'anonymous',
        respondentName: 'Imported',
        respondentIdentifier: '',
        submittedAt: new Date().toISOString(),
        answers: ans,
      });
      added++;
    }
    setMsg(`Imported ${added} responses locally.`);
    refresh();
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
          <strong>Local Collector Notice:</strong> Responses are stored privately on this device. This tool does not host public web surveys unless a backend sharing service is configured.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select value={selectedSurveyId} onChange={(e) => setSelectedSurveyId(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {!surveys.length && <option value="">No surveys yet — create in #901</option>}
              {surveys.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
            <label className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer font-medium">
              Import CSV Dataset
              <input type="file" accept=".csv" onChange={importCsvResponses} className="hidden" />
            </label>
          </div>
          {activeSurvey && (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select value={mode} onChange={(e) => setMode(e.target.value as 'anonymous' | 'named')} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="named">Named Response</option>
                  <option value="anonymous">Anonymous Mode</option>
                </select>
                {mode === 'named' && (
                  <input value={respName} onChange={(e) => setRespName(e.target.value)} placeholder="Respondent Name" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                )}
                <input
                  value={respIdentifier}
                  onChange={(e) => { setRespIdentifier(e.target.value); checkDup(e.target.value); }}
                  placeholder="Optional Identifier (for duplicate check)"
                  className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              {dupWarn && <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">{dupWarn}</div>}
              {activeSurvey.questions.map((q) => (
                <div key={q.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="font-medium">[{q.section}] {q.prompt} {q.required && <span className="text-rose-600">*</span>}</div>
                  {q.type === 'short_text' && (
                    <input value={String(answers[q.id] || '')} onChange={(e) => setAnswers((p) => ({...p, [q.id]: e.target.value}))} className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  )}
                  {q.type === 'long_text' && (
                    <textarea rows={2} value={String(answers[q.id] || '')} onChange={(e) => setAnswers((p) => ({...p, [q.id]: e.target.value}))} className="w-full p-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  )}
                  {(q.type === 'single_choice' || q.type === 'rating') && (
                    <div className="flex flex-wrap gap-3">
                      {q.options.map((opt) => (
                        <label key={opt} className="inline-flex items-center gap-1.5">
                          <input type="radio" name={`r_${q.id}`} checked={answers[q.id] === opt} onChange={() => setAnswers((p) => ({...p, [q.id]: opt}))} />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  {q.type === 'multiple_choice' && (
                    <div className="flex flex-wrap gap-3">
                      {q.options.map((opt) => {
                        const arr = Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : [];
                        return (
                          <label key={opt} className="inline-flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={arr.includes(opt)}
                              onChange={(e) => {
                                const next = e.target.checked ? [...arr, opt] : arr.filter((x) => x !== opt);
                                setAnswers((p) => ({...p, [q.id]: next}));
                              }}
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
              <button type="button" onClick={submitManual} className="h-10 px-4 rounded-lg bg-blue-600 text-white font-semibold">Record Response</button>
              {msg && <span className="ml-3 text-emerald-700 dark:text-emerald-400">{msg}</span>}
            </div>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="font-semibold">Recorded Responses ({surveyResponses.length})</div>
          {surveyResponses.map((r) => (
            <div key={r.id} className="flex items-center justify-between p-2 rounded border border-slate-200 dark:border-slate-800">
              <div><span className="font-medium">{r.respondentName}</span> · {r.mode} · {r.submittedAt.slice(0, 19).replace('T', ' ')}</div>
              <button type="button" onClick={async () => { await dbDelete('toolState', r.id); refresh(); }} className="text-rose-600 hover:underline">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// 903. SURVEY RESULTS ANALYSER
const SurveyResultsAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [surveys, setSurveys] = useState<SurveyDefRec[]>([]);
  const [responses, setResponses] = useState<SurveyResponseRec[]>([]);
  const [surveyId, setSurveyId] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'named' | 'anonymous'>('all');

  useEffect(() => {
    dbGetAll<SurveyDefRec | SurveyResponseRec>('toolState').then((all) => {
      const srvs = all.filter((r): r is SurveyDefRec => r.kind === 'b10_survey');
      const resps = all.filter((r): r is SurveyResponseRec => r.kind === 'b10_survey_response');
      setSurveys(srvs);
      setResponses(resps);
      if (srvs.length && !surveyId) setSurveyId(srvs[0].id);
    });
  }, [surveyId]);

  const activeSurvey = surveys.find((s) => s.id === surveyId) || null;
  const filtered = responses.filter((r) => r.surveyId === surveyId && (modeFilter === 'all' || r.mode === modeFilter));

  const exportCsv = () => {
    if (!activeSurvey) return;
    const hdr = ['Respondent', 'Mode', 'SubmittedAt', ...activeSurvey.questions.map((q) => q.prompt)];
    const rows = filtered.map((r) => [
      r.respondentName,
      r.mode,
      r.submittedAt,
      ...activeSurvey.questions.map((q) => {
        const v = r.answers[q.id];
        return Array.isArray(v) ? v.join('; ') : String(v ?? '');
      }),
    ]);
    downloadText(serializeCsvRfc4180([hdr, ...rows]), `${activeSurvey.title.replace(/\s+/g, '_')}_results.csv`, 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <select value={surveyId} onChange={(e) => setSurveyId(e.target.value)} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {!surveys.length && <option value="">No saved surveys found</option>}
              {surveys.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
            <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value as 'all' | 'named' | 'anonymous')} className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="all">All Modes</option>
              <option value="named">Named Only</option>
              <option value="anonymous">Anonymous Only</option>
            </select>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono font-bold">Total Responses: {filtered.length}</span>
            <button type="button" onClick={exportCsv} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Export CSV</button>
          </div>
        </div>
        {activeSurvey && activeSurvey.questions.map((q, qi) => {
          const counts = new Map<string, number>();
          let missing = 0;
          filtered.forEach((r) => {
            const v = r.answers[q.id];
            if (!v || (Array.isArray(v) && !v.length) || (typeof v === 'string' && !v.trim())) { missing++; return; }
            const vals = Array.isArray(v) ? v : [v];
            vals.forEach((x) => counts.set(x, (counts.get(x) || 0) + 1));
          });
          const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
          const answered = filtered.length - missing;
          return (
            <div key={q.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">Q{qi + 1}. {q.prompt}</span>
                <span className="font-mono text-slate-500">Answered: {answered} · Missing: {missing}</span>
              </div>
              {entries.map(([val, cnt]) => {
                const pct = filtered.length ? (cnt / filtered.length) * 100 : 0;
                return (
                  <div key={val} className="space-y-1">
                    <div className="flex justify-between font-mono text-[11px]">
                      <span>{val}</span><span>{cnt} ({pct.toFixed(1)}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{width: `${Math.min(100, pct)}%`}} />
                    </div>
                  </div>
                );
              })}
              {!entries.length && <div className="text-slate-400">No responses recorded for this question yet.</div>}
            </div>
          );
        })}
      </div>
    </ToolShell>
  );
};

// 904. QUESTIONNAIRE SCORE CALCULATOR
const QuestionnaireScoreTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<QuestionnaireRuleItem[]>([
    {id: 'i1', question: 'Clarity of goals', section: 'Design', weight: 1, reverseScored: false, scaleMin: 1, scaleMax: 5},
    {id: 'i2', question: 'Perceived friction (reverse)', section: 'Usability', weight: 1.5, reverseScored: true, scaleMin: 1, scaleMax: 5},
  ]);
  const [answers, setAnswers] = useState<Record<string, string>>({i1: '4', i2: '2'});
  const [bands] = useState<QuestionnaireBand[]>([
    {id: 'b1', label: 'Low', minScore: 0, maxScore: 5},
    {id: 'b2', label: 'Moderate', minScore: 5.01, maxScore: 9},
    {id: 'b3', label: 'High', minScore: 9.01, maxScore: 25},
  ]);
  const [qName, setQName] = useState('');
  const [qSec, setQSec] = useState('General');
  const [qWeight, setQWeight] = useState('1');
  const [qRev, setQRev] = useState(false);

  const res = useMemo(() => scoreQuestionnaire(items, answers, bands), [items, answers, bands]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
          <strong>Scoring Notice:</strong> Scores reflect only user-defined rules and weights. Do not treat arbitrary custom scores as validated psychological or medical assessments.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input value={qName} onChange={(e) => setQName(e.target.value)} placeholder="Question label" className="sm:col-span-2 h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={qSec} onChange={(e) => setQSec(e.target.value)} placeholder="Section" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="number" step="0.5" value={qWeight} onChange={(e) => setQWeight(e.target.value)} placeholder="Weight" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1"><input type="checkbox" checked={qRev} onChange={(e) => setQRev(e.target.checked)} /> Reverse</label>
              <button
                type="button"
                onClick={() => {
                  if (!qName.trim()) return;
                  const id = makeB10Id('qi');
                  setItems((p) => [...p, {id, question: qName.trim(), section: qSec.trim() || 'General', weight: Number(qWeight) || 1, reverseScored: qRev, scaleMin: 1, scaleMax: 5}]);
                  setAnswers((p) => ({...p, [id]: '3'}));
                  setQName('');
                }}
                className="h-10 px-3 rounded-lg bg-blue-600 text-white font-semibold"
              >Add</button>
            </div>
          </div>
          {items.map((it) => (
            <div key={it.id} className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-center p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <div className="sm:col-span-3">
                <span className="font-medium text-slate-900 dark:text-white">{it.question}</span>
                <span className="text-slate-500 ml-2">[{it.section}] · wt {it.weight}{it.reverseScored ? ' · Reverse (1..5)' : ''}</span>
              </div>
              <input type="number" min={it.scaleMin} max={it.scaleMax} value={answers[it.id] || ''} onChange={(e) => setAnswers((p) => ({...p, [it.id]: e.target.value}))} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <div className="font-mono text-slate-600 dark:text-slate-300">
                Eff: {res.itemScores.find((s) => s.id === it.id)?.weightedVal ?? '—'}
              </div>
              <button type="button" onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))} className="text-rose-600 hover:underline text-right">Remove</button>
            </div>
          ))}
        </div>
        {res.ok ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex flex-wrap justify-between font-mono text-sm font-bold">
              <span>Overall Score: {res.overallScore} / {res.maxPossibleScore}</span>
              <span className="text-blue-600 dark:text-blue-400">Band: {res.matchedBand}</span>
            </div>
            <div className="font-mono text-[11px] text-slate-500">{res.formulaText}</div>
            <div className="flex flex-wrap gap-3 pt-1">
              {Object.entries(res.sectionTotals).map(([sec, tot]) => (
                <span key={sec} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-mono">{sec}: {tot}</span>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">{res.error}</div>
        )}
      </div>
    </ToolShell>
  );
};

// 905. DATA PIVOT TABLE BUILDER
const PivotTableTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [rowField, setRowField] = useState('Region');
  const [colField, setColField] = useState('Category');
  const [valField, setValField] = useState('Spend');
  const [agg, setAgg] = useState<PivotAgg>('sum');
  const [filterCol, setFilterCol] = useState('');
  const [filterVal, setFilterVal] = useState('');

  const effRow = parsed.headers.includes(rowField) ? rowField : (parsed.headers[0] || '');
  const effCol = colField && parsed.headers.includes(colField) ? colField : '';
  const effVal = parsed.headers.includes(valField) ? valField : (parsed.headers[0] || '');

  const pivot = useMemo(
    () => buildPivotTable(parsed.headers, parsed.rows, {rowField: effRow, colField: effCol, valField: effVal, agg, filterCol, filterVal}),
    [parsed, effRow, effCol, effVal, agg, filterCol, filterVal]
  );

  const exportCsv = () => {
    const hdr = [effRow, ...pivot.colKeys, 'Row Total'];
    const rows = pivot.rowKeys.map((rk) => [rk, ...pivot.colKeys.map((ck) => String(pivot.cells[rk][ck] ?? '')), String(pivot.rowTotals[rk])]);
    rows.push(['Column Total', ...pivot.colKeys.map((ck) => String(pivot.colTotals[ck] ?? '')), String(pivot.grandTotal)]);
    downloadText(serializeCsvRfc4180([hdr, ...rows]), 'pivot-table.csv', 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-6 gap-2">
          <select value={effRow} onChange={(e) => setRowField(e.target.value)} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Row: {h}</option>)}
          </select>
          <select value={effCol} onChange={(e) => setColField(e.target.value)} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="">Col: (None)</option>
            {parsed.headers.map((h) => <option key={h} value={h}>Col: {h}</option>)}
          </select>
          <select value={effVal} onChange={(e) => setValField(e.target.value)} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Val: {h}</option>)}
          </select>
          <select value={agg} onChange={(e) => setAgg(e.target.value as PivotAgg)} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="sum">Sum</option><option value="count">Count</option><option value="avg">Average</option><option value="min">Minimum</option><option value="max">Maximum</option>
          </select>
          <input value={filterVal} onChange={(e) => { setFilterCol(effRow); setFilterVal(e.target.value); }} placeholder="Filter row text..." className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={exportCsv} className="h-10 px-3 rounded-lg bg-blue-600 text-white font-semibold">Export CSV</button>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left border-collapse font-mono text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="p-3">{effRow}</th>
                {pivot.colKeys.map((ck) => <th key={ck} className="p-3 text-right">{ck}</th>)}
                <th className="p-3 text-right font-bold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pivot.rowKeys.map((rk) => (
                <tr key={rk}>
                  <td className="p-3 font-semibold">{rk}</td>
                  {pivot.colKeys.map((ck) => <td key={ck} className="p-3 text-right">{pivot.cells[rk][ck] ?? '—'}</td>)}
                  <td className="p-3 text-right font-bold">{pivot.rowTotals[rk]}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 dark:bg-slate-800/40 font-bold">
                <td className="p-3">Overall</td>
                {pivot.colKeys.map((ck) => <td key={ck} className="p-3 text-right">{pivot.colTotals[ck]}</td>)}
                <td className="p-3 text-right">{pivot.grandTotal}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// 906. DATA GROUPING ANALYSER
const DataGroupingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [lvl1, setLvl1] = useState('Region');
  const [lvl2, setLvl2] = useState('Category');
  const [metricCol, setMetricCol] = useState('Spend');

  const gCols = [lvl1, lvl2].filter((c) => c && parsed.headers.includes(c));
  const effMetric = parsed.headers.includes(metricCol) ? metricCol : '';
  const summary = useMemo(() => analyzeGroupings(parsed.headers, parsed.rows, gCols.length ? gCols : parsed.headers.slice(0, 1), effMetric), [parsed, gCols, effMetric]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select value={lvl1} onChange={(e) => setLvl1(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Level 1: {h}</option>)}
          </select>
          <select value={lvl2} onChange={(e) => setLvl2(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="">Level 2: (None)</option>
            {parsed.headers.map((h) => <option key={h} value={h}>Level 2: {h}</option>)}
          </select>
          <select value={effMetric} onChange={(e) => setMetricCol(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Numeric Metric: {h}</option>)}
          </select>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500"><th className="p-3">Group Path</th><th className="p-3 text-right">Count</th><th className="p-3 text-right">Sum</th><th className="p-3 text-right">Mean</th><th className="p-3 text-right">Min</th><th className="p-3 text-right">Max</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {summary.map((s) => (
                <tr key={s.groupPath.join('|')}>
                  <td className="p-3">{s.groupPath.join(' → ')} {s.missingCategoryUsed && <span className="text-amber-600">(Missing Category)</span>}</td>
                  <td className="p-3 text-right">{s.count}</td>
                  <td className="p-3 text-right">{s.sum ?? '—'}</td>
                  <td className="p-3 text-right">{s.mean ?? '—'}</td>
                  <td className="p-3 text-right">{s.min ?? '—'}</td>
                  <td className="p-3 text-right">{s.max ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// 907. DATA SAMPLING TOOL
const DataSamplingTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [method, setMethod] = useState<SamplingMethod>('stratified');
  const [size, setSize] = useState('4');
  const [seed, setSeed] = useState('42');
  const [strataCol, setStrataCol] = useState('Region');

  const res = useMemo(
    () => sampleDataset(parsed.headers, parsed.rows, {method, sampleSize: Number(size) || 1, seed: Number(seed) || 1, strataColumn: strataCol}),
    [parsed, method, size, seed, strataCol]
  );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <select value={method} onChange={(e) => setMethod(e.target.value as SamplingMethod)} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="simple">Simple Random</option><option value="systematic">Systematic</option><option value="stratified">Stratified</option>
          </select>
          <input type="number" min={1} max={parsed.rows.length || 1} value={size} onChange={(e) => setSize(e.target.value)} placeholder="Sample size" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <input type="number" value={seed} onChange={(e) => setSeed(e.target.value)} placeholder="PRNG Seed" className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          {method === 'stratified' && (
            <select value={strataCol} onChange={(e) => setStrataCol(e.target.value)} className="h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
              {parsed.headers.map((h) => <option key={h} value={h}>Strata: {h}</option>)}
            </select>
          )}
          <button type="button" onClick={() => downloadText(serializeCsvRfc4180([parsed.headers, ...res.sampledRows]), 'sample.csv', 'text/csv')} className="h-10 px-3 rounded-lg bg-blue-600 text-white font-semibold">Export Sample CSV</button>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-1">
          <div className="font-semibold text-slate-900 dark:text-white">{res.note}</div>
          <div className="text-slate-600 dark:text-slate-400">Limitations: {res.limitations}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="p-2.5">Row #</th>{parsed.headers.map((h) => <th key={h} className="p-2.5">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {res.sampledRows.map((row, idx) => (
                <tr key={idx}><td className="p-2.5 text-slate-500">{res.sampledIndices[idx] + 1}</td>{row.map((c, ci) => <td key={ci} className="p-2.5">{c || '—'}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// 908. RANDOM DATASET GENERATOR
const RandomDatasetTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [specs, setSpecs] = useState<SyntheticColumnSpec[]>([
    {id: 'c1', name: 'record_id', kind: 'uid', missingRatePct: 0},
    {id: 'c2', name: 'sample_date', kind: 'date', missingRatePct: 0},
    {id: 'c3', name: 'group', kind: 'category', categories: ['Control', 'Group A', 'Group B'], missingRatePct: 5},
    {id: 'c4', name: 'score', kind: 'numeric', min: 10, max: 100, decimals: 2, missingRatePct: 5},
    {id: 'c5', name: 'note_token', kind: 'text', missingRatePct: 10},
  ]);
  const [rowCount, setRowCount] = useState('25');
  const [seed, setSeed] = useState('101');
  const [savedMsg, setSavedMsg] = useState('');

  const generated = useMemo(() => generateSyntheticDataset(specs, Number(rowCount) || 10, Number(seed) || 101), [specs, rowCount, seed]);

  const saveSynthetic = async () => {
    await dbPut('files', {
      id: makeB10Id('b10ds'),
      kind: 'b10_dataset',
      name: `Synthetic (${generated.rows.length} rows)`,
      csvText: generated.csv,
      synthetic: true,
      updatedAt: new Date().toISOString(),
    });
    setSavedMsg('Saved to Research Workspace (marked as SYNTHETIC).');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-semibold">
          SYNTHETIC TEST DATA ONLY — Deterministic seeded generation for testing and learning. Not real empirical data.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5">Rows:<input type="number" min={1} max={1000} value={rowCount} onChange={(e) => setRowCount(e.target.value)} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <label className="flex items-center gap-1.5">Seed:<input type="number" value={seed} onChange={(e) => setSeed(e.target.value)} className="w-24 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
            <button type="button" onClick={() => setSpecs((p) => [...p, {id: makeB10Id('sc'), name: `col_${p.length + 1}`, kind: 'numeric', min: 0, max: 100, decimals: 1, missingRatePct: 0}])} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">+ Add Column</button>
            <button type="button" onClick={() => downloadText(generated.csv, 'synthetic-dataset.csv', 'text/csv')} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">Export CSV</button>
            <button type="button" onClick={() => downloadText(JSON.stringify({syntheticTestData: true, headers: generated.headers, rows: generated.rows}, null, 2), 'synthetic-dataset.json', 'application/json')} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
            <button type="button" onClick={saveSynthetic} className="h-9 px-3 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Save to Workspace</button>
          </div>
          {savedMsg && <div className="text-emerald-700 dark:text-emerald-400">{savedMsg}</div>}
          <div className="space-y-2">
            {specs.map((s) => (
              <div key={s.id} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center p-2 rounded border border-slate-200 dark:border-slate-800">
                <input value={s.name} onChange={(e) => setSpecs((p) => p.map((x) => x.id === s.id ? {...x, name: e.target.value} : x))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                <select value={s.kind} onChange={(e) => setSpecs((p) => p.map((x) => x.id === s.id ? {...x, kind: e.target.value as SyntheticColumnSpec['kind']} : x))} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="uid">Unique ID</option><option value="numeric">Numeric</option><option value="text">Text</option><option value="date">Date</option><option value="category">Category</option>
                </select>
                <label className="flex items-center gap-1">Missing %:<input type="number" min={0} max={90} value={s.missingRatePct} onChange={(e) => setSpecs((p) => p.map((x) => x.id === s.id ? {...x, missingRatePct: Number(e.target.value)} : x))} className="w-16 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
                <div className="text-slate-500">{s.kind === 'numeric' ? `${s.min ?? 0}..${s.max ?? 100}` : s.kind}</div>
                <button type="button" onClick={() => setSpecs((p) => p.filter((x) => x.id !== s.id))} className="text-rose-600 hover:underline text-right">Remove</button>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800">{generated.headers.map((h) => <th key={h} className="p-2.5">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {generated.rows.slice(0, 15).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="p-2.5">{c || <span className="text-slate-400">NULL</span>}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// 909. DATA NORMALISATION TOOL
const DataNormalisationTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [col, setCol] = useState('Score');
  const [method, setMethod] = useState<NormMethod>('minmax');
  const [cMin, setCMin] = useState('0');
  const [cMax, setCMax] = useState('100');

  const effCol = parsed.headers.includes(col) ? col : (parsed.headers[0] || '');
  const cIdx = parsed.headers.indexOf(effCol);
  const colVals = cIdx >= 0 ? parsed.rows.map((r) => r[cIdx] ?? '') : [];
  const res = useMemo(() => normaliseNumericColumn(colVals, method, Number(cMin) || 0, Number(cMax) || 100), [colVals, method, cMin, cMax]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <select value={effCol} onChange={(e) => setCol(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Column: {h}</option>)}
          </select>
          <select value={method} onChange={(e) => setMethod(e.target.value as NormMethod)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="minmax">Min-Max [0, 1]</option><option value="zscore">Z-score Standardisation</option><option value="custom">Custom Range</option>
          </select>
          {method === 'custom' && (
            <>
              <input type="number" value={cMin} onChange={(e) => setCMin(e.target.value)} className="w-20 h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <input type="number" value={cMax} onChange={(e) => setCMax(e.target.value)} className="w-20 h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
            </>
          )}
          <button type="button" onClick={() => downloadText(serializeCsvRfc4180([['Row', effCol, `${effCol}_normalised`], ...res.rows.map((r) => [String(r.rowIndex), r.originalRaw, String(r.transformed ?? '')])]), 'normalised.csv', 'text/csv')} className="h-10 px-3 rounded-lg bg-blue-600 text-white font-semibold">Export CSV</button>
        </div>
        {res.warning && <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">{res.warning}</div>}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="p-2.5">Row</th><th className="p-2.5 text-right">Original</th><th className="p-2.5 text-right">Transformed</th><th className="p-2.5">Note</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {res.rows.map((r) => (
                <tr key={r.rowIndex}><td className="p-2.5">{r.rowIndex}</td><td className="p-2.5 text-right">{r.originalRaw || '—'}</td><td className="p-2.5 text-right font-bold">{r.transformed ?? '—'}</td><td className="p-2.5 text-slate-500">{r.note || ''}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// 910. OUTLIER DETECTOR
const OutlierDetectorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [col, setCol] = useState('Score');
  const [method, setMethod] = useState<'iqr' | 'zscore'>('iqr');
  const [thresh, setThresh] = useState('1.5');

  const effCol = parsed.headers.includes(col) ? col : (parsed.headers[0] || '');
  const cIdx = parsed.headers.indexOf(effCol);
  const res = useMemo(
    () => detectOutliers(cIdx >= 0 ? parsed.rows.map((r) => r[cIdx] ?? '') : [], method, Number(thresh) || (method === 'iqr' ? 1.5 : 3)),
    [parsed, cIdx, method, thresh]
  );
  const flaggedSet = new Set(res.outlierIndices);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <select value={effCol} onChange={(e) => setCol(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Column: {h}</option>)}
          </select>
          <select value={method} onChange={(e) => { const m = e.target.value as 'iqr' | 'zscore'; setMethod(m); setThresh(m === 'iqr' ? '1.5' : '2.0'); }} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="iqr">IQR Fence</option><option value="zscore">Z-score Threshold</option>
          </select>
          <label className="flex items-center gap-1.5">Threshold:<input type="number" step="0.1" value={thresh} onChange={(e) => setThresh(e.target.value)} className="w-24 h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        </div>
        {res.ok ? (
          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
            <div className="font-semibold">Flagged Outliers: {res.outlierIndices.length} (Original records preserved — never auto-deleted)</div>
            <div className="text-slate-600 dark:text-slate-400 mt-0.5">{res.summary}</div>
          </div>
        ) : <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700">{res.error}</div>}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="p-2.5">Row #</th>{parsed.headers.map((h) => <th key={h} className="p-2.5">{h}</th>)}<th className="p-2.5">Flag</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {parsed.rows.map((r, ri) => (
                <tr key={ri} className={flaggedSet.has(ri) ? 'bg-amber-50 dark:bg-amber-950/40' : ''}>
                  <td className="p-2.5">{ri + 1}</td>
                  {r.map((c, ci) => <td key={ci} className="p-2.5">{c || '—'}</td>)}
                  <td className="p-2.5 font-bold">{flaggedSet.has(ri) ? 'POTENTIAL OUTLIER' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolShell>
  );
};

// 911. CORRELATION ANALYSER
const CorrelationAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [colX, setColX] = useState('Spend');
  const [colY, setColY] = useState('Orders');

  const ex = parsed.headers.includes(colX) ? colX : (parsed.headers[0] || '');
  const ey = parsed.headers.includes(colY) ? colY : (parsed.headers[1] || parsed.headers[0] || '');
  const ix = parsed.headers.indexOf(ex);
  const iy = parsed.headers.indexOf(ey);
  const res = useMemo(() => computeCorrelation(ix >= 0 ? parsed.rows.map((r) => r[ix] ?? '') : [], iy >= 0 ? parsed.rows.map((r) => r[iy] ?? '') : []), [parsed, ix, iy]);

  const minX = res.points.length ? Math.min(...res.points.map((p) => p.x)) : 0;
  const maxX = res.points.length ? Math.max(...res.points.map((p) => p.x)) : 1;
  const minY = res.points.length ? Math.min(...res.points.map((p) => p.y)) : 0;
  const maxY = res.points.length ? Math.max(...res.points.map((p) => p.y)) : 1;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
          <strong>Statistical Caution:</strong> Correlation measures linear or monotonic co-movement only. Correlation does NOT establish causation.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center">
          <select value={ex} onChange={(e) => setColX(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>X: {h}</option>)}
          </select>
          <select value={ey} onChange={(e) => setColY(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Y: {h}</option>)}
          </select>
        </div>
        {res.ok ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 font-mono">
              <div>Paired Observations (n): <strong>{res.pairedCount}</strong></div>
              <div>Pearson r: <strong className="text-base text-blue-600 dark:text-blue-400">{res.pearson ?? 'Undefined'}</strong></div>
              <div>Spearman rho: <strong className="text-base text-emerald-600 dark:text-emerald-400">{res.spearman ?? 'Undefined'}</strong></div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="font-semibold mb-2">Scatter Plot ({ex} vs {ey})</div>
              <svg viewBox="0 0 320 180" className="w-full h-44 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
                {res.points.map((p, i) => {
                  const cx = maxX === minX ? 160 : 24 + ((p.x - minX) / (maxX - minX)) * 272;
                  const cy = maxY === minY ? 90 : 156 - ((p.y - minY) / (maxY - minY)) * 132;
                  return <circle key={i} cx={cx} cy={cy} r={4} fill="#2563eb" opacity={0.85} />;
                })}
              </svg>
            </div>
          </div>
        ) : <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

// 912. REGRESSION ANALYSER
const RegressionAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [targetCol, setTargetCol] = useState('Spend');
  const [predictors, setPredictors] = useState<string[]>(['Orders']);

  const effTarget = parsed.headers.includes(targetCol) ? targetCol : (parsed.headers[0] || '');
  const effPreds = predictors.filter((p) => p !== effTarget && parsed.headers.includes(p));
  const activePreds = effPreds.length ? effPreds : parsed.headers.filter((h) => h !== effTarget).slice(0, 1);

  const fit = useMemo(() => {
    const tIdx = parsed.headers.indexOf(effTarget);
    const pIdxs = activePreds.map((p) => parsed.headers.indexOf(p));
    const X: number[][] = [];
    const y: number[] = [];
    parsed.rows.forEach((r) => {
      const yStr = (r[tIdx] ?? '').trim();
      const xStrs = pIdxs.map((idx) => (r[idx] ?? '').trim());
      if (yStr !== '' && Number.isFinite(Number(yStr)) && xStrs.every((s) => s !== '' && Number.isFinite(Number(s)))) {
        y.push(Number(yStr));
        X.push(xStrs.map(Number));
      }
    });
    return {model: fitLinearRegression(activePreds, X, y), y};
  }, [parsed, effTarget, activePreds]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-3 items-center">
            <label className="flex items-center gap-1.5">Target (Y):
              <select value={effTarget} onChange={(e) => setTargetCol(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
              </select>
            </label>
            <span className="font-medium">Predictors (X):</span>
            {parsed.headers.filter((h) => h !== effTarget).map((h) => (
              <label key={h} className="inline-flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={activePreds.includes(h)}
                  onChange={(e) => setPredictors((p) => e.target.checked ? [...p, h] : p.filter((x) => x !== h))}
                />
                <span>{h}</span>
              </label>
            ))}
          </div>
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
            <strong>Assumptions & Limitations:</strong> Ordinary Least Squares assumes linear relationships, independent errors, and non-collinear predictors. Small sample sizes or outliers can skew slopes substantially.
          </div>
          {fit.model.ok ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">R-squared: <strong>{fit.model.rSquared}</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">RMSE: <strong>{fit.model.rmse}</strong></div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">Intercept: <strong>{fit.model.intercept}</strong></div>
                {fit.model.coefficients.map((c) => (
                  <div key={c.name} className="p-2.5 rounded border border-slate-200 dark:border-slate-800">β({c.name}): <strong>{c.value}</strong></div>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-xs">
                  <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="p-2">Obs #</th><th className="p-2 text-right">Actual Y</th><th className="p-2 text-right">Predicted</th><th className="p-2 text-right">Residual</th></tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {fit.y.map((actual, i) => (
                      <tr key={i}><td className="p-2">{i + 1}</td><td className="p-2 text-right">{actual}</td><td className="p-2 text-right">{fit.model.predictions[i]}</td><td className="p-2 text-right">{fit.model.residuals[i]}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : <div className="text-rose-600">{fit.model.error}</div>}
        </div>
      </div>
    </ToolShell>
  );
};

// 913. TREND ANALYSER
const TrendAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const parsed = useMemo(() => parseDatasetText(csv), [csv]);
  const [dateCol, setDateCol] = useState('Date');
  const [valCol, setValCol] = useState('Spend');

  const ed = parsed.headers.includes(dateCol) ? dateCol : (parsed.headers[0] || '');
  const ev = parsed.headers.includes(valCol) ? valCol : (parsed.headers[parsed.headers.length - 1] || '');
  const di = parsed.headers.indexOf(ed);
  const vi = parsed.headers.indexOf(ev);
  const res = useMemo(() => analyzeTimeSeriesTrend(di >= 0 ? parsed.rows.map((r) => r[di] ?? '') : [], vi >= 0 ? parsed.rows.map((r) => r[vi] ?? '') : []), [parsed, di, vi]);

  const minV = res.min ?? 0;
  const maxV = res.max ?? 1;
  const polyPts = res.validPoints.map((p, i) => {
    const x = res.validPoints.length <= 1 ? 160 : 16 + (i / (res.validPoints.length - 1)) * 288;
    const y = maxV === minV ? 75 : 136 - ((p.value - minV) / (maxV - minV)) * 112;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <DatasetPickerBar csvText={csv} onChangeCsv={(t) => setCsv(t)} />
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <select value={ed} onChange={(e) => setDateCol(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Date Column: {h}</option>)}
          </select>
          <select value={ev} onChange={(e) => setValCol(e.target.value)} className="h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            {parsed.headers.map((h) => <option key={h} value={h}>Measurement Column: {h}</option>)}
          </select>
        </div>
        {res.ok ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Direction: <strong>{res.direction}</strong></div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Change: <strong>{res.overallPctChange !== null ? `${res.overallPctChange}%` : '—'}</strong></div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Min: <strong>{res.min}</strong></div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Max: <strong>{res.max}</strong></div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">Skipped Invalid: <strong>{res.skippedRows}</strong></div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <svg viewBox="0 0 320 150" className="w-full h-40 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800">
                <polyline fill="none" stroke="#2563eb" strokeWidth="2.5" points={polyPts} />
              </svg>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="font-semibold mb-2">Period Averages</div>
              <div className="flex flex-wrap gap-2 font-mono">
                {res.periodAverages.map((pa) => <span key={pa.period} className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800">{pa.period}: {pa.avg} (n={pa.count})</span>)}
              </div>
            </div>
          </div>
        ) : <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700">{res.error}</div>}
      </div>
    </ToolShell>
  );
};

export function renderBatch10ResearchPartA(props: ToolComponentProps): React.ReactElement | null {
  switch (props.tool.componentKey) {
    case 'b10-901': return <SurveyBuilderTool {...props} />;
    case 'b10-902': return <SurveyResponseCollectorTool {...props} />;
    case 'b10-903': return <SurveyResultsAnalyserTool {...props} />;
    case 'b10-904': return <QuestionnaireScoreTool {...props} />;
    case 'b10-905': return <PivotTableTool {...props} />;
    case 'b10-906': return <DataGroupingTool {...props} />;
    case 'b10-907': return <DataSamplingTool {...props} />;
    case 'b10-908': return <RandomDatasetTool {...props} />;
    case 'b10-909': return <DataNormalisationTool {...props} />;
    case 'b10-910': return <OutlierDetectorTool {...props} />;
    case 'b10-911': return <CorrelationAnalyserTool {...props} />;
    case 'b10-912': return <RegressionAnalyserTool {...props} />;
    case 'b10-913': return <TrendAnalyserTool {...props} />;
    default: return null;
  }
}
