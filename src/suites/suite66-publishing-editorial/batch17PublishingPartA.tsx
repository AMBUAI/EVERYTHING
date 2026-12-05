import React, {useMemo, useState} from 'react';
import {ArrowDown, ArrowUp, Copy, Download, Plus, Trash2} from 'lucide-react';
import {ToolShell} from '../../components/ui/ToolShell';
import {useApp} from '../../storage/settingsContext';
import {buildCsv, makeB14Id, todayYmd} from '../../utils/batch14Shared';
import {B15PrivacyPinGate} from '../../utils/batch15Shared';
import {downloadBlob, downloadText, type ToolComponentProps} from '../../utils/toolHelpers';
import {GenericCrudRegister, SuiteNotice, useLocalKindStore} from '../../utils/batch16Shared';
import {generateStructuredPdf} from '../suite27-business/batch09BizEngines';
import {
  auditPublicationPageAllocation,
  computeEditorialRevisionDiff,
  formatSourceCitations,
  type PageSlotItem,
  type SourceReferenceItem,
} from './batch17PublishingEngines';

const WordLengthPlannerTool: React.FC = () => {
  const [targetWords, setTargetWords] = useState(1800);
  const [draftText, setDraftText] = useState('Paste manuscript draft here to count words, estimate reading duration, and measure progress toward the editorial word target.');
  const [wpm, setWpm] = useState(210);
  const words = useMemo(() => draftText.trim().split(/\s+/).filter(Boolean).length, [draftText]);
  const pct = targetWords > 0 ? Math.min(100, Number(((words / targetWords) * 100).toFixed(1))) : 0;
  const readMins = wpm > 0 ? Number((words / wpm).toFixed(1)) : 0;
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
        <label className="space-y-1"><span className="text-slate-500">Target Word Count</span><input type="number" value={targetWords} onChange={(e) => setTargetWords(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Reading Speed (WPM)</span><input type="number" value={wpm} onChange={(e) => setWpm(Number(e.target.value))} className="w-full h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 font-mono"><div className="text-base font-bold">{words} / {targetWords}</div><div className="font-sans text-slate-500">{pct}% of target</div></div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 font-mono"><div className="text-base font-bold">{readMins} min</div><div className="font-sans text-slate-500">Est. Reading Time</div></div>
      </div>
      <textarea rows={8} value={draftText} onChange={(e) => setDraftText(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-serif text-sm" />
    </div>
  );
};

const EditorialRevisionDiffTool: React.FC = () => {
  const {showToast} = useApp();
  const [originalText, setOriginalText] = useState('The rapid shift toward distributed newsrooms changed how editors review long-form features.\nProofreading remained crucial.');
  const [revisedText, setRevisedText] = useState('The steady shift toward distributed newsrooms transformed how senior editors review and annotate long-form features.\nLine-by-line proofreading remained essential before print.');
  const [granularity, setGranularity] = useState<'word' | 'char'>('word');
  const [viewMode, setViewMode] = useState<'side-by-side' | 'unified'>('side-by-side');

  const diff = useMemo(() => computeEditorialRevisionDiff(originalText, revisedText, granularity), [originalText, revisedText, granularity]);

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1"><span className="font-semibold text-slate-600 dark:text-slate-300">Original Draft</span><textarea rows={5} value={originalText} onChange={(e) => setOriginalText(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" /></label>
        <label className="block space-y-1"><span className="font-semibold text-slate-600 dark:text-slate-300">Revised Draft</span><textarea rows={5} value={revisedText} onChange={(e) => setRevisedText(e.target.value)} className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" /></label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <select value={granularity} onChange={(e) => setGranularity(e.target.value as 'word' | 'char')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="word">Word Diff</option><option value="char">Character Diff</option>
          </select>
          <select value={viewMode} onChange={(e) => setViewMode(e.target.value as 'side-by-side' | 'unified')} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="side-by-side">Side-by-Side Inline View</option><option value="unified">Unified Line Patch</option>
          </select>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(diff.unifiedPatch); showToast('Unified diff copied.', 'success'); }} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Copy className="w-3 h-3" /> Copy Patch</button>
          <button type="button" onClick={() => downloadText(`Similarity: ${diff.similarityPct}%\nAdded: ${diff.addedCount} | Deleted: ${diff.deletedCount}\n\n${diff.unifiedPatch}`, 'editorial-revision-diff.txt')} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"><Download className="w-3 h-3" /> Export Report</button>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold text-emerald-600">+{diff.addedCount}</div><div className="font-sans text-slate-500">Added ({granularity})</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold text-rose-600">-{diff.deletedCount}</div><div className="font-sans text-slate-500">Removed ({granularity})</div></div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3"><div className="text-lg font-bold">{diff.unchangedCount}</div><div className="font-sans text-slate-500">Unchanged</div></div>
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-3"><div className="text-lg font-bold">{diff.similarityPct}%</div><div className="font-sans text-slate-600">Similarity</div></div>
      </div>
      {viewMode === 'side-by-side' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 leading-relaxed whitespace-pre-wrap">
            <div className="font-semibold text-slate-500 mb-2">Original Highlighted</div>
            {diff.segments.filter((s) => s.type !== 'insert').map((s, idx) => (
              <span key={idx} className={s.type === 'delete' ? 'bg-rose-200/70 dark:bg-rose-900/60 line-through px-0.5 rounded' : ''}>{s.text}</span>
            ))}
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 leading-relaxed whitespace-pre-wrap">
            <div className="font-semibold text-slate-500 mb-2">Revised Highlighted</div>
            {diff.segments.filter((s) => s.type !== 'delete').map((s, idx) => (
              <span key={idx} className={s.type === 'insert' ? 'bg-emerald-200/70 dark:bg-emerald-900/60 px-0.5 rounded font-medium' : ''}>{s.text}</span>
            ))}
          </div>
        </div>
      ) : (
        <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-4 overflow-x-auto font-mono text-xs">{diff.unifiedPatch}</pre>
      )}
    </div>
  );
};

const PageAllocationTool: React.FC = () => {
  const [totalPages, setTotalPages] = useState(16);
  const [slots, setSlots] = useState<PageSlotItem[]>([
    {id: 'p1', title: 'Cover & Masthead', kind: 'Cover / Back', startPage: 1, pageSpan: 2},
    {id: 'p2', title: 'Lead Feature: Urban Grids', kind: 'Article', startPage: 3, pageSpan: 4},
    {id: 'p3', title: 'Full-Page Sponsor Ad', kind: 'Ad', startPage: 7, pageSpan: 1},
  ]);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<PageSlotItem['kind']>('Article');
  const [startPage, setStartPage] = useState(8);
  const [pageSpan, setPageSpan] = useState(2);

  const audit = useMemo(() => auditPublicationPageAllocation(totalPages, slots), [totalPages, slots]);
  const move = (idx: number, dir: -1 | 1) => {
    const nxt = idx + dir;
    if (nxt < 0 || nxt >= slots.length) return;
    const cp = [...slots];
    const tmp = cp[idx];
    cp[idx] = cp[nxt];
    cp[nxt] = tmp;
    setSlots(cp);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-end">
        <label className="space-y-1"><span className="text-slate-500">Issue Total Pages</span><input type="number" min={2} max={256} value={totalPages} onChange={(e) => setTotalPages(Number(e.target.value))} className="block w-28 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Section / Article Title" className="flex-1 min-w-[160px] h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <select value={kind} onChange={(e) => setKind(e.target.value as PageSlotItem['kind'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Article</option><option>Ad</option><option>Contents / Frontmatter</option><option>Cover / Back</option></select>
        <label className="space-y-1"><span className="text-slate-500">Start Pg</span><input type="number" min={1} value={startPage} onChange={(e) => setStartPage(Number(e.target.value))} className="block w-20 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <label className="space-y-1"><span className="text-slate-500">Span</span><input type="number" min={1} value={pageSpan} onChange={(e) => setPageSpan(Number(e.target.value))} className="block w-16 h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" /></label>
        <button type="button" onClick={() => { if (!title.trim()) return; setSlots([...slots, {id: makeB14Id('pg'), title: title.trim(), kind, startPage, pageSpan}]); setTitle(''); }} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold"><Plus className="w-3.5 h-3.5 inline" /> Assign Pages</button>
      </div>
      {(audit.overlappingPages.length > 0 || audit.unallocatedPages.length > 0) && (
        <SuiteNotice text={`Allocated ${audit.allocatedCount}/${totalPages} pages · Overlaps on pages: ${audit.overlappingPages.join(', ') || 'None'} · Unallocated pages: ${audit.unallocatedPages.join(', ') || 'None'}`} />
      )}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <div className="flex justify-between items-center"><span className="font-semibold">Flatplan Running Order</span><button type="button" onClick={() => downloadText(buildCsv(['Start', 'End', 'Title', 'Kind'], slots.map((s) => [s.startPage, s.startPage + s.pageSpan - 1, s.title, s.kind])), 'page-flatplan.csv', 'text/csv')} className="h-8 px-3 rounded border border-slate-300 dark:border-slate-700">Export CSV</button></div>
        {slots.map((s, idx) => (
          <div key={s.id} className="flex justify-between items-center py-1.5 border-b border-slate-100 dark:border-slate-800">
            <span><strong className="font-mono">pp. {s.startPage}–{s.startPage + s.pageSpan - 1}</strong> · {s.title} <span className="text-slate-400">({s.kind})</span></span>
            <span className="flex gap-1.5">
              <button type="button" onClick={() => move(idx, -1)} className="p-1 rounded border border-slate-300 dark:border-slate-700"><ArrowUp className="w-3 h-3" /></button>
              <button type="button" onClick={() => move(idx, 1)} className="p-1 rounded border border-slate-300 dark:border-slate-700"><ArrowDown className="w-3 h-3" /></button>
              <button type="button" onClick={() => setSlots(slots.filter((x) => x.id !== s.id))} className="text-rose-600 p-1"><Trash2 className="w-3.5 h-3.5" /></button>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

const SourceCitationRegisterTool: React.FC = () => {
  const {showToast} = useApp();
  const {items, saveItem, removeItem} = useLocalKindStore<{id: string; kind: string; title: string; author: string; year: string; publication: string; url: string}>('notes', 'b17_pub_source');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [year, setYear] = useState('2026');
  const [pub, setPub] = useState('');
  const [url, setUrl] = useState('');

  const formatted = useMemo(() => formatSourceCitations(items as SourceReferenceItem[]), [items]);

  return (
    <div className="space-y-4 text-xs">
      <SuiteNotice tone="blue" text="Strict bibliography builder: formats BibTeX, RIS, and APA-style entries purely from fields you enter — never fabricates missing authors, years, or DOIs." />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Source Title *" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input value={year} onChange={(e) => setYear(e.target.value)} placeholder="Year" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author(s)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input value={pub} onChange={(e) => setPub(e.target.value)} placeholder="Journal / Publisher" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="URL / Archive Ref" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        <div className="sm:col-span-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => {
            if (!title.trim()) { showToast('Title required.', 'error'); return; }
            const dup = items.some((i) => i.title.trim().toLowerCase() === title.trim().toLowerCase() || (url.trim() && i.url.trim().toLowerCase() === url.trim().toLowerCase()));
            if (dup) { showToast('Duplicate source detected by title or URL.', 'error'); return; }
            void saveItem({title: title.trim(), author, year, publication: pub, url});
            setTitle(''); setAuthor(''); setPub(''); setUrl('');
          }} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold">Add Source</button>
          <button type="button" onClick={() => downloadText(formatted.bibtex, 'sources.bib')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export BibTeX</button>
          <button type="button" onClick={() => downloadText(formatted.ris, 'sources.ris')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export RIS</button>
          <button type="button" onClick={() => downloadText(formatted.apaList.join('\n'), 'sources-apa.txt')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export Text Citations</button>
        </div>
      </div>
      {items.map((s, idx) => (
        <div key={s.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex justify-between items-center gap-2">
          <span>{formatted.apaList[idx]}</span>
          <button type="button" onClick={() => void removeItem(s.id)} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      ))}
    </div>
  );
};

export function renderBatch17PublishingPartA(props: ToolComponentProps): React.ReactElement | null {
  const k = props.tool.componentKey;
  if (!['b17-1651', 'b17-1652', 'b17-1653', 'b17-1654', 'b17-1655', 'b17-1656', 'b17-1657', 'b17-1658', 'b17-1659', 'b17-1660', 'b17-1661', 'b17-1662', 'b17-1663'].includes(k)) return null;
  return (
    <ToolShell tool={props.tool} onBack={props.onBack} onSelectSuite={props.onSelectSuite}>
      {k === 'b17-1651' && (
        <GenericCrudRegister store="notes" kind="b17_pub_calendar" title="Editorial Calendar Manager" filenamePrefix="editorial-calendar" fields={[
          {key: 'publishDate', label: 'Publish Date', type: 'date', required: true, defaultValue: todayYmd()},
          {key: 'headline', label: 'Working Headline / Issue', required: true},
          {key: 'channel', label: 'Channel', type: 'select', options: ['Magazine Print', 'Web Feature', 'Newsletter', 'Video / Podcast', 'Social Series']},
          {key: 'assignee', label: 'Lead Editor / Writer'},
          {key: 'status', label: 'Stage', type: 'select', options: ['Planned', 'Assigned', 'In Editing', 'Scheduled', 'Published']},
        ]} />
      )}
      {k === 'b17-1652' && (
        <GenericCrudRegister store="notes" kind="b17_pub_assignment" title="Article Assignment Register" filenamePrefix="article-assignments" fields={[
          {key: 'slug', label: 'Article Slug / Ref', required: true},
          {key: 'title', label: 'Commissioned Title', required: true},
          {key: 'authorName', label: 'Author / Writer', required: true},
          {key: 'wordTarget', label: 'Word Target', type: 'number', defaultValue: 1200},
          {key: 'dueDate', label: 'Draft Due Date', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Status', type: 'select', options: ['Assigned', 'Draft Submitted', 'Revisions', 'Accepted']},
        ]} />
      )}
      {k === 'b17-1653' && (
        <GenericCrudRegister store="notes" kind="b17_pub_workflow" title="Editorial Workflow Board" filenamePrefix="editorial-workflow" fields={[
          {key: 'pieceTitle', label: 'Piece / Feature', required: true},
          {key: 'columnStage', label: 'Workflow Column', type: 'select', options: ['Pitching', 'Drafting', 'Desk Edit', 'Copyedit & Proof', 'Ready for Press', 'Published'], required: true},
          {key: 'owner', label: 'Current Owner', required: true},
          {key: 'priority', label: 'Priority', type: 'select', options: ['Lead', 'Standard', 'Evergreen']},
          {key: 'notes', label: 'Transition History / Notes', type: 'textarea', hideInTable: true},
        ]} />
      )}
      {k === 'b17-1654' && (
        <GenericCrudRegister store="notes" kind="b17_pub_brief" title="Article Brief Builder" filenamePrefix="article-briefs" fields={[
          {key: 'title', label: 'Headline / Angle', required: true},
          {key: 'targetAudience', label: 'Target Reader', required: true},
          {key: 'primaryKeyword', label: 'SEO / Topic Keyword'},
          {key: 'wordCount', label: 'Target Length (Words)', type: 'number', defaultValue: 1500},
          {key: 'outline', label: 'Structured Outline & Talking Points', type: 'textarea', required: true},
        ]} />
      )}
      {k === 'b17-1655' && <WordLengthPlannerTool />}
      {k === 'b17-1656' && (
        <GenericCrudRegister store="notes" kind="b17_pub_manuscript" title="Manuscript Submission Register" filenamePrefix="manuscript-submissions" fields={[
          {key: 'msId', label: 'Submission ID', required: true},
          {key: 'title', label: 'Manuscript Title', required: true},
          {key: 'authorName', label: 'Author', required: true},
          {key: 'wordCount', label: 'Word Count', type: 'number', defaultValue: 25000},
          {key: 'receivedDate', label: 'Received Date', type: 'date', defaultValue: todayYmd()},
          {key: 'status', label: 'Status', type: 'select', options: ['Logged', 'Acknowledged', 'Under Review', 'Accepted', 'Declined']},
        ]} />
      )}
      {k === 'b17-1657' && (
        <B15PrivacyPinGate configKey="pin_b17_pub_review" label="Manuscript Review Tracker" notice="Confidential peer-reviewer feedback and editorial notes guarded by optional local PIN.">
          <GenericCrudRegister store="notes" kind="b17_pub_review" title="Manuscript Review Tracker" filenamePrefix="manuscript-reviews" fields={[
            {key: 'msId', label: 'Manuscript ID / Title', required: true},
            {key: 'reviewerCode', label: 'Reviewer Name / Code', required: true},
            {key: 'reviewDate', label: 'Review Date', type: 'date', defaultValue: todayYmd()},
            {key: 'recommendation', label: 'Recommendation', type: 'select', options: ['Accept as Is', 'Minor Revisions', 'Major Revisions', 'Reject']},
            {key: 'comments', label: 'Confidential Reviewer Comments', type: 'textarea', required: true},
          ]} />
        </B15PrivacyPinGate>
      )}
      {k === 'b17-1658' && <EditorialRevisionDiffTool />}
      {k === 'b17-1659' && (
        <GenericCrudRegister store="notes" kind="b17_pub_style" title="Editorial Style Guide Builder" filenamePrefix="editorial-style-guide" fields={[
          {key: 'guideName', label: 'House Guide Name', required: true, defaultValue: 'House Style v1'},
          {key: 'category', label: 'Category', type: 'select', options: ['Punctuation', 'Capitalisation', 'Numbers & Units', 'Citations', 'Voice & Tone', 'Formatting']},
          {key: 'ruleTitle', label: 'Rule Title', required: true},
          {key: 'correctExample', label: 'Preferred / Correct Example', required: true},
          {key: 'avoidExample', label: 'Incorrect / Avoid Example'},
        ]} />
      )}
      {k === 'b17-1660' && (
        <GenericCrudRegister store="notes" kind="b17_pub_issue" title="Publication Issue Planner" filenamePrefix="publication-issues" fields={[
          {key: 'publication', label: 'Publication / Title', required: true},
          {key: 'volumeIssue', label: 'Vol / Issue #', required: true, placeholder: 'Vol. 12 No. 4'},
          {key: 'coverDate', label: 'Cover / Release Date', type: 'date', defaultValue: todayYmd()},
          {key: 'articlesTotal', label: 'Planned Articles', type: 'number', defaultValue: 10},
          {key: 'articlesReady', label: 'Ready Articles', type: 'number', defaultValue: 6},
          {key: 'status', label: 'Issue Status', type: 'select', options: ['Planning', 'In Production', 'Proofing', 'At Printer / Published']},
        ]} extraBadges={(it) => {
          const tot = Math.max(1, Number(it.articlesTotal || 1));
          const pct = Math.min(100, Math.round((Number(it.articlesReady || 0) / tot) * 100));
          return <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-mono">{pct}% ready</span>;
        }} />
      )}
      {k === 'b17-1661' && <PageAllocationTool />}
      {k === 'b17-1662' && (
        <GenericCrudRegister store="notes" kind="b17_pub_rights" title="Editorial Image Rights Register" filenamePrefix="image-rights" notice="Tracks licence metadata and attribution text ONLY — does NOT guarantee legal copyright clearance." fields={[
          {key: 'assetRef', label: 'Image File / Ref', required: true},
          {key: 'creatorSource', label: 'Photographer / Agency', required: true},
          {key: 'rightsStatus', label: 'Rights Status', type: 'select', options: ['Licensed', 'Creative Commons', 'Public Domain', 'Pending Approval', 'Restricted / Do Not Reuse']},
          {key: 'attributionLine', label: 'Required Credit Line', required: true},
          {key: 'expiryDate', label: 'Licence Expiry (if any)', type: 'date'},
        ]} />
      )}
      {k === 'b17-1663' && <SourceCitationRegisterTool />}
    </ToolShell>
  );
}
