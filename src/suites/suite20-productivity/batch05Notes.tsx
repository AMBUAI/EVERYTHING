import React, {useEffect, useMemo, useRef, useState} from 'react';
import DOMPurify from 'dompurify';
import JSZip from 'jszip';
import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';
import {
  ArrowDown, ArrowUp, BookOpen, Download, ExternalLink, FileText, FolderPlus,
  History, Lock, Mic, Pin, Plus, RotateCcw, Search, Square, Tag, Trash2, Unlock, Upload,
} from 'lucide-react';
import {ConfirmDialog} from '../../components/ui/ConfirmDialog';
import {ToolShell} from '../../components/ui/ToolShell';
import {dbDelete, dbGetAll, dbPut, decryptJsonWithPassphrase, encryptJsonWithPassphrase} from '../../storage/db';
import {useApp} from '../../storage/settingsContext';
import {downloadBlob, downloadText, formatBytes, type ToolComponentProps} from '../../utils/toolHelpers';
import {
  analyzeNoteContent, analyzeWikiGraph, compareNoteVersions, detectDuplicateIds,
  exportMarkdownAsSafeHtml, exportNetscapeBookmarks, exportReferencesToBibtex,
  formatCitationStrict, mergeNotes, parseMarkdownBlocks, parseMarkdownInline,
  parseNetscapeBookmarks, searchNotesAdvanced, secureRandomId, splitHighlightSegments,
  splitNoteContent, validateNotesBackupBundle, validateSafeUrl,
  type BookmarkEntry, type CitationStyle,
} from './notesEngines';

// Shared local note record stored in IDB 'notes'
export interface B5Note {
  id: string;
  kind?: string;
  title: string;
  body: string;
  tags?: string[];
  pinned?: boolean;
  createdAt?: number;
  updatedAt: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

function sanitizePdfText(text: string): string {
  return text.replace(/[^\x20-\x7E\n\r\t]/g, '?');
}

export const MarkdownBlockRenderer: React.FC<{
  markdown: string;
  onWikiClick?: (title: string) => void;
}> = ({markdown, onWikiClick}) => {
  const blocks = useMemo(() => parseMarkdownBlocks(markdown), [markdown]);
  const renderInline = (text: string) =>
    parseMarkdownInline(text).map((tok, idx) => {
      if (tok.type === 'bold') return <strong key={idx}>{tok.value}</strong>;
      if (tok.type === 'italic') return <em key={idx}>{tok.value}</em>;
      if (tok.type === 'code') return <code key={idx} className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[11px]">{tok.value}</code>;
      if (tok.type === 'link') {
        return (
          <a key={idx} href={tok.href} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 underline">
            {tok.label}
          </a>
        );
      }
      if (tok.type === 'wikilink') {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onWikiClick?.(tok.target)}
            className="text-indigo-600 dark:text-indigo-400 underline font-medium"
          >
            [[{tok.target}]]
          </button>
        );
      }
      return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
    });

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
      {blocks.map((b, i) => {
        if (b.type === 'heading') {
          if (b.level === 1) return <h1 key={i} className="text-xl font-bold">{renderInline(b.text)}</h1>;
          if (b.level === 2) return <h2 key={i} className="text-lg font-bold">{renderInline(b.text)}</h2>;
          if (b.level === 3) return <h3 key={i} className="text-base font-semibold">{renderInline(b.text)}</h3>;
          return <h4 key={i} className="text-sm font-semibold">{renderInline(b.text)}</h4>;
        }
        if (b.type === 'blockquote') return <blockquote key={i} className="border-l-4 border-blue-500 pl-3 italic text-slate-600 dark:text-slate-300">{renderInline(b.text)}</blockquote>;
        if (b.type === 'hr') return <hr key={i} className="border-slate-200 dark:border-slate-700" />;
        if (b.type === 'code') return <pre key={i} className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto"><code>{b.code}</code></pre>;
        if (b.type === 'ul') return <ul key={i} className="list-disc pl-5 space-y-1">{b.items.map((it, j) => <li key={j}>{renderInline(it)}</li>)}</ul>;
        if (b.type === 'ol') return <ol key={i} className="list-decimal pl-5 space-y-1">{b.items.map((it, j) => <li key={j}>{renderInline(it)}</li>)}</ol>;
        if (b.type === 'checklist') {
          return (
            <ul key={i} className="space-y-1">
              {b.items.map((it, j) => (
                <li key={j} className="flex items-center gap-2">
                  <input type="checkbox" readOnly checked={it.checked} className="accent-blue-600" />
                  <span className={it.checked ? 'line-through text-slate-400' : ''}>{renderInline(it.text)}</span>
                </li>
              ))}
            </ul>
          );
        }
        if (b.type === 'table') {
          return (
            <div key={i} className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800">{b.headers.map((h, j) => <th key={j} className="border border-slate-300 dark:border-slate-700 px-2 py-1 text-left">{renderInline(h)}</th>)}</tr>
                </thead>
                <tbody>
                  {b.rows.map((r, rIdx) => (
                    <tr key={rIdx}>{r.map((c, cIdx) => <td key={cIdx} className="border border-slate-300 dark:border-slate-700 px-2 py-1">{renderInline(c)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <p key={i}>{renderInline(b.text)}</p>;
      })}
    </div>
  );
};

// =========================================================================
// #401 QUICK NOTES
// =========================================================================
const QuickNotesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast, logToolUsage} = useApp();
  const [notes, setNotes] = useState<B5Note[]>([]);
  const [activeId, setActiveId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'createdAt'>('updatedAt');
  const [undoStack, setUndoStack] = useState<Array<{title: string; body: string}>>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState('Saved locally');

  useEffect(() => {
    dbGetAll<B5Note>('notes').then((all) => {
      const quick = all.filter((n) => !n.kind || n.kind === 'quick_note');
      setNotes(quick);
      if (quick[0]) {
        setActiveId(quick[0].id);
        setTitle(quick[0].title);
        setBody(quick[0].body);
      }
    });
  }, []);

  const persistNote = async (idToSave: string, tVal: string, bVal: string, pinOverride?: boolean) => {
    if (!idToSave) return;
    const prev = notes.find((n) => n.id === idToSave);
    const now = Date.now();
    const rec: B5Note = {
      id: idToSave,
      kind: 'quick_note',
      title: tVal.trim() || 'Untitled Quick Note',
      body: bVal,
      pinned: pinOverride ?? prev?.pinned ?? false,
      createdAt: prev?.createdAt || now,
      updatedAt: now,
    };
    await dbPut('notes', rec);
    setNotes((p) => [rec, ...p.filter((x) => x.id !== idToSave)]);
    setSaveStatus(`Autosaved ${new Date(now).toLocaleTimeString()}`);
  };

  useEffect(() => {
    if (!activeId) return;
    setSaveStatus('Saving...');
    const timer = setTimeout(() => {
      void persistNote(activeId, title, body);
    }, 350);
    return () => clearTimeout(timer);
  }, [title, body, activeId]);

  const createNote = async () => {
    const id = secureRandomId('qn');
    const now = Date.now();
    const rec: B5Note = {id, kind: 'quick_note', title: 'New Quick Note', body: '', pinned: false, createdAt: now, updatedAt: now};
    await dbPut('notes', rec);
    setNotes((p) => [rec, ...p]);
    setActiveId(id);
    setTitle(rec.title);
    setBody('');
    setUndoStack([]);
    logToolUsage(tool.id, tool.name, tool.category, 'Created quick note');
  };

  const handleEdit = (nextTitle: string, nextBody: string) => {
    setUndoStack((s) => [...s.slice(-24), {title, body}]);
    setTitle(nextTitle);
    setBody(nextBody);
  };

  const undoEdit = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setTitle(last.title);
    setBody(last.body);
    showToast('Reverted last edit', 'info');
  };

  const sorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q))
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (b[sortBy] || b.updatedAt) - (a[sortBy] || a.updatedAt);
      });
  }, [notes, search, sortBy]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={body}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5">
          <div className="flex gap-1.5">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search quick notes..." className="flex-1 h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={createNote} aria-label="New quick note" className="h-8 px-2.5 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> New</button>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>{sorted.length} notes</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'updatedAt' | 'createdAt')} className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="updatedAt">Sort: Modified</option>
              <option value="createdAt">Sort: Created</option>
            </select>
          </div>
          <div className="space-y-1.5 max-h-96 overflow-y-auto">
            {sorted.length === 0 && <div className="p-4 text-center text-slate-400">No notes yet. Click New to start.</div>}
            {sorted.map((n) => (
              <div key={n.id} className={`p-2.5 rounded-lg border flex items-start justify-between gap-2 ${activeId === n.id ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30' : 'border-slate-100 dark:border-slate-800'}`}>
                <button type="button" onClick={() => { setActiveId(n.id); setTitle(n.title); setBody(n.body); setUndoStack([]); }} className="text-left flex-1 min-w-0">
                  <div className="font-semibold truncate flex items-center gap-1">{n.pinned && <Pin className="w-3 h-3 text-amber-500 shrink-0" />}{n.title}</div>
                  <div className="text-[10px] text-slate-400">{new Date(n.updatedAt).toLocaleString()}</div>
                </button>
                <button type="button" onClick={() => persistNote(n.id, n.title, n.body, !n.pinned)} title={n.pinned ? 'Unpin' : 'Pin'} className="p-1 text-slate-400 hover:text-amber-500"><Pin className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        </div>

        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {!activeId ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-slate-500">Select a note on the left or create a new note.</p>
              <button type="button" onClick={createNote} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">+ Create First Quick Note</button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input value={title} onChange={(e) => handleEdit(e.target.value, body)} placeholder="Note title" className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold text-sm" />
                <div className="flex items-center gap-2">
                  <button type="button" disabled={undoStack.length === 0} onClick={undoEdit} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40 flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" /> Undo</button>
                  <button type="button" onClick={() => setConfirmDeleteId(activeId)} className="h-9 px-2.5 rounded-lg border border-rose-300 text-rose-600 flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
                </div>
              </div>
              <textarea value={body} onChange={(e) => handleEdit(title, e.target.value)} rows={12} placeholder="Write fast notes here — autosaved locally in IndexedDB..." className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed" />
              <div className="flex justify-between items-center text-[11px] text-slate-500">
                <span>{saveStatus}</span>
                <button type="button" onClick={() => downloadText(`${title}\n\n${body}`, `${(title || 'quick-note').replace(/\s+/g, '-').toLowerCase()}.txt`)} className="text-blue-600 hover:underline flex items-center gap-1"><Download className="w-3 h-3" /> Export TXT</button>
              </div>
            </>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={Boolean(confirmDeleteId)}
        title="Delete Quick Note?"
        description="This permanently removes the selected note from local IndexedDB storage."
        danger
        confirmLabel="Delete Note"
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={async () => {
          if (!confirmDeleteId) return;
          await dbDelete('notes', confirmDeleteId);
          const rest = notes.filter((n) => n.id !== confirmDeleteId);
          setNotes(rest);
          setActiveId(rest[0]?.id || '');
          setTitle(rest[0]?.title || '');
          setBody(rest[0]?.body || '');
          setConfirmDeleteId(null);
          showToast('Note deleted', 'info');
        }}
      />
    </ToolShell>
  );
};

// =========================================================================
// #402 RICH TEXT NOTE EDITOR (DOMPurify + Ref, NO dangerouslySetInnerHTML)
// =========================================================================
interface RichDoc { id: string; kind: 'rich_note'; title: string; html: string; updatedAt: number; }

const RichTextNoteEditorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const editorRef = useRef<HTMLDivElement>(null);
  const [docs, setDocs] = useState<RichDoc[]>([]);
  const [activeId, setActiveId] = useState('');
  const [title, setTitle] = useState('Formatted Note');
  const [linkUrl, setLinkUrl] = useState('');
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);

  useEffect(() => {
    dbGetAll<RichDoc>('toolState').then((all) => {
      const list = all.filter((x) => x.kind === 'rich_note').sort((a, b) => b.updatedAt - a.updatedAt);
      setDocs(list);
      if (list[0]) {
        setActiveId(list[0].id);
        setTitle(list[0].title);
        if (editorRef.current) editorRef.current.innerHTML = DOMPurify.sanitize(list[0].html);
      }
    });
  }, []);

  const exec = (cmd: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val);
  };

  const saveDoc = async () => {
    const cleanHtml = DOMPurify.sanitize(editorRef.current?.innerHTML || '');
    const id = activeId || secureRandomId('rich');
    const rec: RichDoc = {id, kind: 'rich_note', title: title.trim() || 'Untitled Rich Note', html: cleanHtml, updatedAt: Date.now()};
    await dbPut('toolState', rec);
    setActiveId(id);
    setDocs((p) => [rec, ...p.filter((d) => d.id !== id)]);
    showToast('Rich note saved locally', 'success');
  };

  const loadDoc = (doc: RichDoc) => {
    setActiveId(doc.id);
    setTitle(doc.title);
    if (editorRef.current) editorRef.current.innerHTML = DOMPurify.sanitize(doc.html);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
          <div className="flex justify-between items-center">
            <span className="font-bold">Saved Documents</span>
            <button type="button" onClick={() => { setActiveId(''); setTitle('New Rich Note'); if (editorRef.current) editorRef.current.textContent = ''; }} className="px-2 py-1 rounded bg-blue-600 text-white">+ New</button>
          </div>
          <div className="space-y-1 max-h-80 overflow-y-auto">
            {docs.map((d) => (
              <button key={d.id} type="button" onClick={() => loadDoc(d)} className={`w-full text-left p-2 rounded border ${activeId === d.id ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                <div className="font-semibold truncate">{d.title}</div>
                <div className="text-[10px] text-slate-400">{new Date(d.updatedAt).toLocaleDateString()}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
            <button type="button" onClick={saveDoc} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Save</button>
            {activeId && <button type="button" onClick={() => setConfirmDelId(activeId)} className="h-9 px-2.5 rounded-lg border border-rose-300 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>}
          </div>
          <div className="flex flex-wrap gap-1 p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => exec('formatBlock', 'h1')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 font-bold">H1</button>
            <button type="button" onClick={() => exec('formatBlock', 'h2')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 font-bold">H2</button>
            <button type="button" onClick={() => exec('formatBlock', 'h3')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 font-bold">H3</button>
            <button type="button" onClick={() => exec('bold')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 font-bold">B</button>
            <button type="button" onClick={() => exec('italic')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 italic">I</button>
            <button type="button" onClick={() => exec('underline')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 underline">U</button>
            <button type="button" onClick={() => exec('insertUnorderedList')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">• List</button>
            <button type="button" onClick={() => exec('insertOrderedList')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">1. List</button>
            <button type="button" onClick={() => exec('justifyLeft')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Left</button>
            <button type="button" onClick={() => exec('justifyCenter')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Center</button>
            <button type="button" onClick={() => exec('justifyRight')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Right</button>
            <button type="button" onClick={() => exec('justifyFull')} className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700">Justify</button>
            <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://..." className="h-7 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
            <button type="button" onClick={() => { const v = validateSafeUrl(linkUrl); if (v.ok) { exec('createLink', v.url); setLinkUrl(''); } else showToast(v.error, 'error'); }} className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 font-medium">Add Link</button>
          </div>
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            aria-label="Rich text editor surface"
            className="min-h-[240px] p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <div className="flex flex-wrap gap-2 justify-end">
            <button type="button" onClick={() => downloadText(editorRef.current?.innerText || '', `${title || 'note'}.txt`)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export TXT</button>
            <button type="button" onClick={() => downloadText(`<!DOCTYPE html><html><body>${DOMPurify.sanitize(editorRef.current?.innerHTML || '')}</body></html>`, `${title || 'note'}.html`, 'text/html')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export Sanitized HTML</button>
          </div>
        </div>
      </div>
      <ConfirmDialog open={Boolean(confirmDelId)} title="Delete Document?" description="Remove this formatted document from local storage?" danger confirmLabel="Delete" onCancel={() => setConfirmDelId(null)} onConfirm={async () => { if (!confirmDelId) return; await dbDelete('toolState', confirmDelId); setDocs((p) => p.filter((x) => x.id !== confirmDelId)); setActiveId(''); if (editorRef.current) editorRef.current.textContent = ''; setConfirmDelId(null); }} />
    </ToolShell>
  );
};

// =========================================================================
// #403 MARKDOWN NOTE EDITOR
// =========================================================================
const MarkdownNoteEditorTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [notes, setNotes] = useState<B5Note[]>([]);
  const [activeId, setActiveId] = useState('');
  const [title, setTitle] = useState('Markdown Study Guide');
  const [body, setBody] = useState('# Heading 1\n\nWrite **bold**, *italic*, `inline code`, or [links](https://example.org).\n\n- [x] Supports checklists\n- [ ] Exports clean `.md` and `.html`\n\n| Feature | Status |\n| --- | --- |\n| Offline Storage | Active |');

  useEffect(() => {
    dbGetAll<B5Note>('notes').then((all) => {
      const mdNotes = all.filter((n) => n.kind === 'markdown_note');
      setNotes(mdNotes);
      if (mdNotes[0]) {
        setActiveId(mdNotes[0].id);
        setTitle(mdNotes[0].title);
        setBody(mdNotes[0].body);
      }
    });
  }, []);

  const saveMd = async () => {
    const id = activeId || secureRandomId('md');
    const rec: B5Note = {id, kind: 'markdown_note', title: title.trim() || 'Untitled Markdown', body, updatedAt: Date.now()};
    await dbPut('notes', rec);
    setActiveId(id);
    setNotes((p) => [rec, ...p.filter((x) => x.id !== id)]);
    showToast('Markdown note saved', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={body}>
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={activeId} onChange={(e) => { const found = notes.find((n) => n.id === e.target.value); if (found) { setActiveId(found.id); setTitle(found.title); setBody(found.body); } }} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="">-- Current / Unsaved --</option>
            {notes.map((n) => <option key={n.id} value={n.id}>{n.title}</option>)}
          </select>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold" />
          <button type="button" onClick={saveMd} className="h-9 px-3 rounded-lg bg-blue-600 text-white font-semibold">Save</button>
          <button type="button" onClick={() => downloadText(body, `${title.replace(/\s+/g, '-').toLowerCase()}.md`)} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export .md</button>
          <button type="button" onClick={() => downloadText(exportMarkdownAsSafeHtml(body, title), `${title.replace(/\s+/g, '-').toLowerCase()}.html`, 'text/html')} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700">Export .html</button>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={18} className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs leading-relaxed" />
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 max-h-[460px] overflow-y-auto">
            <MarkdownBlockRenderer markdown={body} />
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #404 CHECKLIST MANAGER
// =========================================================================
interface ChecklistDoc {
  id: string;
  kind: 'checklist';
  title: string;
  items: Array<{id: string; text: string; done: boolean}>;
}

const ChecklistManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [lists, setLists] = useState<ChecklistDoc[]>([]);
  const [activeId, setActiveId] = useState('');
  const [newListTitle, setNewListTitle] = useState('');
  const [newItemText, setNewItemText] = useState('');
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);

  useEffect(() => {
    dbGetAll<ChecklistDoc>('tasks').then((all) => {
      const cls = all.filter((x) => x.kind === 'checklist');
      if (cls.length === 0) {
        const seed: ChecklistDoc = {id: 'chk_seed', kind: 'checklist', title: 'Travel Packing Checklist', items: [{id: 'i1', text: 'Passport / ID', done: false}, {id: 'i2', text: 'Chargers & adapters', done: true}]};
        void dbPut('tasks', seed);
        setLists([seed]);
        setActiveId(seed.id);
      } else {
        setLists(cls);
        setActiveId(cls[0].id);
      }
    });
  }, []);

  const active = lists.find((l) => l.id === activeId);
  const saveList = async (next: ChecklistDoc) => {
    await dbPut('tasks', next);
    setLists((p) => p.map((l) => (l.id === next.id ? next : l)));
  };

  const doneCount = active?.items.filter((i) => i.done).length || 0;
  const pct = active && active.items.length > 0 ? Math.round((doneCount / active.items.length) * 100) : 0;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
          <div className="flex gap-1.5">
            <input value={newListTitle} onChange={(e) => setNewListTitle(e.target.value)} placeholder="New checklist..." className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={async () => { if (!newListTitle.trim()) return; const nl: ChecklistDoc = {id: secureRandomId('chk'), kind: 'checklist', title: newListTitle.trim(), items: []}; await dbPut('tasks', nl); setLists((p) => [...p, nl]); setActiveId(nl.id); setNewListTitle(''); }} className="h-8 px-2.5 rounded bg-blue-600 text-white font-semibold">+</button>
          </div>
          {lists.map((l) => (
            <button key={l.id} type="button" onClick={() => setActiveId(l.id)} className={`w-full text-left p-2 rounded-lg border ${activeId === l.id ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
              <div className="font-semibold">{l.title}</div>
              <div className="text-[10px] text-slate-400">{l.items.filter((x) => x.done).length}/{l.items.length} done</div>
            </button>
          ))}
        </div>

        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          {active && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm">{active.title}</h3>
                  <span className="text-slate-500">{doneCount} of {active.items.length} completed ({pct}%)</span>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => saveList({...active, items: active.items.map((i) => ({...i, done: false}))})} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">Reset All</button>
                  <button type="button" onClick={() => setConfirmDelId(active.id)} className="px-2.5 py-1 rounded border border-rose-300 text-rose-600">Delete List</button>
                </div>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"><div className="h-full bg-emerald-500 transition-all" style={{width: `${pct}%`}} /></div>
              <div className="flex gap-2">
                <input value={newItemText} onChange={(e) => setNewItemText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newItemText.trim()) { void saveList({...active, items: [...active.items, {id: secureRandomId('ci'), text: newItemText.trim(), done: false}]}); setNewItemText(''); } }} placeholder="Add checklist item..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                <button type="button" onClick={() => { if (!newItemText.trim()) return; void saveList({...active, items: [...active.items, {id: secureRandomId('ci'), text: newItemText.trim(), done: false}]}); setNewItemText(''); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">Add</button>
              </div>
              <div className="space-y-1.5">
                {active.items.map((it, idx) => (
                  <div key={it.id} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                    <label className="flex items-center gap-2 flex-1 cursor-pointer">
                      <input type="checkbox" checked={it.done} onChange={() => saveList({...active, items: active.items.map((x) => (x.id === it.id ? {...x, done: !x.done} : x))})} />
                      <span className={it.done ? 'line-through text-slate-400' : ''}>{it.text}</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <button type="button" disabled={idx === 0} onClick={() => { const arr = [...active.items]; [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]]; void saveList({...active, items: arr}); }} className="p-1 disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
                      <button type="button" disabled={idx === active.items.length - 1} onClick={() => { const arr = [...active.items]; [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]]; void saveList({...active, items: arr}); }} className="p-1 disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => saveList({...active, items: active.items.filter((x) => x.id !== it.id)})} className="p-1 text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      <ConfirmDialog open={Boolean(confirmDelId)} title="Delete Checklist?" description="Remove this checklist and all its items?" danger confirmLabel="Delete" onCancel={() => setConfirmDelId(null)} onConfirm={async () => { if (!confirmDelId) return; await dbDelete('tasks', confirmDelId); const rest = lists.filter((l) => l.id !== confirmDelId); setLists(rest); setActiveId(rest[0]?.id || ''); setConfirmDelId(null); }} />
    </ToolShell>
  );
};

// =========================================================================
// #405 DAILY JOURNAL
// =========================================================================
interface JournalEntry { id: string; kind: 'daily_journal'; dateYmd: string; mood: string; body: string; updatedAt: number; }

const DailyJournalTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const todayYmd = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayYmd);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [mood, setMood] = useState('Calm');
  const [body, setBody] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    dbGetAll<JournalEntry>('notes').then((all) => {
      const list = all.filter((x) => x.kind === 'daily_journal');
      setEntries(list);
      const cur = list.find((e) => e.dateYmd === selectedDate);
      if (cur) { setMood(cur.mood); setBody(cur.body); }
    });
  }, []);

  const switchDate = (ymd: string) => {
    setSelectedDate(ymd);
    const cur = entries.find((e) => e.dateYmd === ymd);
    setMood(cur?.mood || 'Calm');
    setBody(cur?.body || '');
  };

  const saveEntry = async () => {
    const id = `journal_${selectedDate}`;
    const rec: JournalEntry = {id, kind: 'daily_journal', dateYmd: selectedDate, mood, body, updatedAt: Date.now()};
    await dbPut('notes', rec);
    setEntries((p) => [rec, ...p.filter((x) => x.id !== id)]);
    showToast(`Saved entry for ${selectedDate}`, 'success');
  };

  const entryDates = new Set(entries.filter((e) => e.body.trim()).map((e) => e.dateYmd));
  const year = Number(selectedDate.slice(0, 4));
  const month = Number(selectedDate.slice(5, 7));
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDow = new Date(year, month - 1, 1).getDay();

  const matching = entries.filter((e) => !search.trim() || e.body.toLowerCase().includes(search.toLowerCase()) || e.mood.toLowerCase().includes(search.toLowerCase()));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-3">
          <input type="date" value={selectedDate} onChange={(e) => switchDate(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="grid grid-cols-7 gap-1 text-center text-[10px]">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div key={i} className="font-bold text-slate-400">{d}</div>)}
            {Array.from({length: firstDow}).map((_, i) => <div key={`sp_${i}`} />)}
            {Array.from({length: daysInMonth}, (_, idx) => {
              const dStr = `${selectedDate.slice(0, 8)}${String(idx + 1).padStart(2, '0')}`;
              const hasEntry = entryDates.has(dStr);
              return (
                <button key={dStr} type="button" onClick={() => switchDate(dStr)} className={`py-1 rounded font-mono ${selectedDate === dStr ? 'bg-blue-600 text-white font-bold' : hasEntry ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search past entries..." className="w-full h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {matching.map((e) => (
              <button key={e.id} type="button" onClick={() => switchDate(e.dateYmd)} className="w-full text-left p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
                <div className="font-semibold">{e.dateYmd} · {e.mood}</div>
                <div className="truncate text-slate-500">{e.body}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm">Journal Entry — {selectedDate}</h3>
            <div className="flex items-center gap-2">
              <label className="text-slate-500">Mood:</label>
              <select value={mood} onChange={(e) => setMood(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {['Calm', 'Focused', 'Grateful', 'Energized', 'Tired', 'Stressed', 'Reflective'].map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
          </div>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={12} placeholder="Write today's reflections..." className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm leading-relaxed" />
          <div className="flex justify-between">
            <button type="button" onClick={() => downloadText(JSON.stringify(entries, null, 2), 'daily-journal-export.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export All JSON</button>
            <button type="button" onClick={saveEntry} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Save Entry</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #406 PRIVATE DIARY LOCK (Web Crypto PBKDF2-SHA256 + AES-256-GCM)
// =========================================================================
interface EncryptedDiaryRecord { id: string; kind: 'encrypted_diary'; title: string; dateYmd: string; envelope: string; updatedAt: number; }

const PrivateDiaryLockTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [passphrase, setPassphrase] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [records, setRecords] = useState<EncryptedDiaryRecord[]>([]);
  const [decryptedEntries, setDecryptedEntries] = useState<Array<{id: string; title: string; dateYmd: string; body: string}>>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  useEffect(() => {
    dbGetAll<EncryptedDiaryRecord>('vault').then((all) => {
      setRecords(all.filter((x) => x.kind === 'encrypted_diary').sort((a, b) => b.updatedAt - a.updatedAt));
    });
  }, []);

  const unlock = async () => {
    if (!passphrase) { showToast('Enter your passphrase', 'error'); return; }
    try {
      const dec: Array<{id: string; title: string; dateYmd: string; body: string}> = [];
      for (const r of records) {
        const data = await decryptJsonWithPassphrase<{body: string}>(r.envelope, passphrase);
        dec.push({id: r.id, title: r.title, dateYmd: r.dateYmd, body: data.body});
      }
      setDecryptedEntries(dec);
      setUnlocked(true);
      showToast('Diary unlocked in memory', 'success');
    } catch {
      showToast('Incorrect passphrase or corrupted ciphertext', 'error');
    }
  };

  const lock = () => {
    setUnlocked(false);
    setDecryptedEntries([]);
    setPassphrase('');
    setBody('');
  };

  const addEncryptedEntry = async () => {
    if (!passphrase || !body.trim()) return;
    const id = secureRandomId('diary');
    const dateYmd = new Date().toISOString().slice(0, 10);
    const envelope = await encryptJsonWithPassphrase({body: body.trim()}, passphrase);
    const rec: EncryptedDiaryRecord = {id, kind: 'encrypted_diary', title: title.trim() || `Diary ${dateYmd}`, dateYmd, envelope, updatedAt: Date.now()};
    await dbPut('vault', rec);
    setRecords((p) => [rec, ...p]);
    setDecryptedEntries((p) => [{id, title: rec.title, dateYmd, body: body.trim()}, ...p]);
    setTitle('');
    setBody('');
    showToast('Encrypted & stored locally', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 leading-relaxed">
          <strong>Important Recovery Notice:</strong> Entries are encrypted client-side with PBKDF2-SHA256 (150k iterations) + AES-256-GCM. Your password is NEVER saved — if forgotten, encrypted entries cannot be recovered. This uses standard browser Web Crypto APIs and is not externally security-audited software.
        </div>
        {!unlocked ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 max-w-md">
            <div className="flex items-center gap-2 font-bold text-sm"><Lock className="w-4 h-4 text-blue-600" /> Unlock Private Diary ({records.length} encrypted entries)</div>
            <input type="password" value={passphrase} onChange={(e) => setPassphrase(e.target.value)} placeholder="Enter diary passphrase..." className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={unlock} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Unlock / Create Vault Session</button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="font-bold text-emerald-600 flex items-center gap-1"><Unlock className="w-4 h-4" /> Unlocked in Memory</span>
              <button type="button" onClick={lock} className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold">Lock Diary</button>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Entry title" className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} placeholder="Write encrypted entry..." className="w-full p-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="button" onClick={addEncryptedEntry} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Encrypt &amp; Save Entry</button>
            </div>
            <div className="space-y-2">
              {decryptedEntries.map((e) => (
                <div key={e.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
                  <div className="flex justify-between font-bold"><span>{e.title}</span><span className="text-slate-400">{e.dateYmd}</span></div>
                  <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{e.body}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #407 IDEA COLLECTION BOARD
// =========================================================================
interface IdeaCard { id: string; kind: 'idea_card'; title: string; description: string; category: string; tags: string[]; status: 'Planned' | 'Active' | 'Completed'; }

const IdeaBoardTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [ideas, setIdeas] = useState<IdeaCard[]>([]);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [category, setCategory] = useState('Product');
  const [tagsRaw, setTagsRaw] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [search, setSearch] = useState('');

  useEffect(() => {
    dbGetAll<IdeaCard>('notes').then((all) => setIdeas(all.filter((x) => x.kind === 'idea_card')));
  }, []);

  const addIdea = async () => {
    if (!title.trim()) return;
    const card: IdeaCard = {
      id: secureRandomId('idea'),
      kind: 'idea_card',
      title: title.trim(),
      description: desc.trim(),
      category: category.trim() || 'General',
      tags: tagsRaw.split(',').map((t) => t.trim()).filter(Boolean),
      status: 'Planned',
    };
    await dbPut('notes', card);
    setIdeas((p) => [card, ...p]);
    setTitle(''); setDesc(''); setTagsRaw('');
  };

  const filtered = ideas.filter((i) => {
    if (statusFilter !== 'All' && i.status !== statusFilter) return false;
    const q = search.toLowerCase();
    return !q || i.title.toLowerCase().includes(q) || i.description.toLowerCase().includes(q) || i.tags.some((t) => t.toLowerCase().includes(q));
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Idea title" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="Tags (comma-separated)" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={addIdea} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Idea</button>
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={2} placeholder="Describe the idea..." className="sm:col-span-4 p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="flex flex-wrap gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search ideas & tags..." className="flex-1 h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          {['All', 'Planned', 'Active', 'Completed'].map((s) => (
            <button key={s} type="button" onClick={() => setStatusFilter(s)} className={`px-3 py-1 rounded-lg border ${statusFilter === s ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>{s}</button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((card) => (
            <div key={card.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex justify-between items-start gap-2">
                <span className="font-bold text-sm">{card.title}</span>
                <select value={card.status} onChange={async (e) => { const upd = {...card, status: e.target.value as IdeaCard['status']}; await dbPut('notes', upd); setIdeas((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} className="h-6 px-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]">
                  <option>Planned</option><option>Active</option><option>Completed</option>
                </select>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{card.description || 'No description.'}</p>
              <div className="flex justify-between items-center text-[11px] text-slate-400">
                <span>{card.category} {card.tags.length > 0 ? `· #${card.tags.join(' #')}` : ''}</span>
                <button type="button" onClick={async () => { await dbDelete('notes', card.id); setIdeas((p) => p.filter((x) => x.id !== card.id)); }} className="text-rose-500">Remove</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #408 KNOWLEDGE BASE BUILDER
// =========================================================================
interface KbArticle { id: string; kind: 'kb_article'; collection: string; title: string; body: string; tags: string[]; relatedIds: string[]; updatedAt: number; }

const KnowledgeBaseTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [articles, setArticles] = useState<KbArticle[]>([]);
  const [activeId, setActiveId] = useState('');
  const [collection, setCollection] = useState('Engineering');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [relatedIds, setRelatedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    dbGetAll<KbArticle>('notes').then((all) => {
      const list = all.filter((x) => x.kind === 'kb_article');
      setArticles(list);
      if (list[0]) {
        setActiveId(list[0].id); setCollection(list[0].collection); setTitle(list[0].title);
        setBody(list[0].body); setTagsRaw(list[0].tags.join(', ')); setRelatedIds(list[0].relatedIds || []);
      }
    });
  }, []);

  const saveArticle = async () => {
    const id = activeId || secureRandomId('kb');
    const rec: KbArticle = {
      id, kind: 'kb_article', collection: collection.trim() || 'General',
      title: title.trim() || 'Untitled Article', body,
      tags: tagsRaw.split(',').map((t) => t.trim()).filter(Boolean),
      relatedIds, updatedAt: Date.now(),
    };
    await dbPut('notes', rec);
    setActiveId(id);
    setArticles((p) => [rec, ...p.filter((x) => x.id !== id)]);
    showToast('Knowledge base article saved', 'success');
  };

  const filtered = articles.filter((a) => {
    const q = search.toLowerCase();
    return !q || a.title.toLowerCase().includes(q) || a.collection.toLowerCase().includes(q) || a.body.toLowerCase().includes(q);
  });

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
          <div className="flex gap-1.5">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search KB..." className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => { setActiveId(''); setTitle(''); setBody(''); setTagsRaw(''); setRelatedIds([]); }} className="h-8 px-2.5 rounded bg-blue-600 text-white"><FolderPlus className="w-3.5 h-3.5" /></button>
          </div>
          {filtered.map((a) => (
            <button key={a.id} type="button" onClick={() => { setActiveId(a.id); setCollection(a.collection); setTitle(a.title); setBody(a.body); setTagsRaw(a.tags.join(', ')); setRelatedIds(a.relatedIds || []); }} className={`w-full text-left p-2 rounded border ${activeId === a.id ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
              <div className="font-semibold truncate">{a.title}</div>
              <div className="text-[10px] text-slate-400">{a.collection} · {a.tags.join(', ')}</div>
            </button>
          ))}
        </div>

        <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={collection} onChange={(e) => setCollection(e.target.value)} placeholder="Collection" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Article title" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
          </div>
          <input value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="Tags (comma-separated)" className="w-full h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={8} placeholder="Write article with # Headings..." className="w-full p-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          {articles.filter((a) => a.id !== activeId).length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold text-slate-500">Related Articles:</div>
              <div className="flex flex-wrap gap-1.5">
                {articles.filter((a) => a.id !== activeId).map((a) => {
                  const linked = relatedIds.includes(a.id);
                  return (
                    <button key={a.id} type="button" onClick={() => setRelatedIds((p) => (linked ? p.filter((x) => x !== a.id) : [...p, a.id]))} className={`px-2 py-1 rounded border ${linked ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
                      {a.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="flex justify-between">
            <button type="button" onClick={() => downloadText(JSON.stringify(articles, null, 2), 'knowledge-base.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export KB JSON</button>
            <button type="button" onClick={saveArticle} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">Save Article</button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #409 PERSONAL WIKI BUILDER
// =========================================================================
interface WikiPage { id: string; kind: 'wiki_page'; title: string; content: string; updatedAt: number; }

const PersonalWikiTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [pages, setPages] = useState<WikiPage[]>([]);
  const [activeId, setActiveId] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    dbGetAll<WikiPage>('notes').then((all) => {
      const w = all.filter((x) => x.kind === 'wiki_page');
      if (w.length === 0) {
        const home: WikiPage = {id: 'wiki_home', kind: 'wiki_page', title: 'Home', content: '# Personal Wiki Home\n\nLink pages using double brackets like [[Reading Notes]] or [[Project Ideas]].', updatedAt: Date.now()};
        void dbPut('notes', home);
        setPages([home]); setActiveId(home.id); setTitle(home.title); setContent(home.content);
      } else {
        setPages(w); setActiveId(w[0].id); setTitle(w[0].title); setContent(w[0].content);
      }
    });
  }, []);

  const graph = useMemo(() => analyzeWikiGraph(pages), [pages]);

  const openOrCreateByTitle = async (targetTitle: string) => {
    const found = pages.find((p) => p.title.trim().toLowerCase() === targetTitle.trim().toLowerCase());
    if (found) {
      setActiveId(found.id); setTitle(found.title); setContent(found.content);
      return;
    }
    const created: WikiPage = {id: secureRandomId('wiki'), kind: 'wiki_page', title: targetTitle.trim(), content: `# ${targetTitle.trim()}\n\nLinked from [[${title}]].`, updatedAt: Date.now()};
    await dbPut('notes', created);
    setPages((p) => [...p, created]);
    setActiveId(created.id); setTitle(created.title); setContent(created.content);
    showToast(`Created page "${created.title}"`, 'success');
  };

  const savePage = async () => {
    const id = activeId || secureRandomId('wiki');
    const rec: WikiPage = {id, kind: 'wiki_page', title: title.trim() || 'Untitled Page', content, updatedAt: Date.now()};
    await dbPut('notes', rec);
    setActiveId(id);
    setPages((p) => [rec, ...p.filter((x) => x.id !== id)]);
    showToast('Wiki page saved', 'success');
  };

  const backlinks = graph.backlinksByTitle[title] || [];
  const broken = graph.brokenLinksByPageId[activeId] || [];

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
          <div className="flex gap-1.5">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search wiki..." className="flex-1 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={() => openOrCreateByTitle(`Page ${pages.length + 1}`)} className="h-8 px-2.5 rounded bg-blue-600 text-white">+</button>
          </div>
          {pages.filter((p) => !search || p.title.toLowerCase().includes(search.toLowerCase()) || p.content.toLowerCase().includes(search.toLowerCase())).map((p) => (
            <button key={p.id} type="button" onClick={() => { setActiveId(p.id); setTitle(p.title); setContent(p.content); }} className={`w-full text-left p-2 rounded border ${activeId === p.id ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
              <div className="font-semibold">{p.title}</div>
            </button>
          ))}
        </div>

        <div className="md:col-span-3 space-y-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex gap-2">
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold" />
              <button type="button" onClick={savePage} className="h-9 px-4 rounded bg-blue-600 text-white font-semibold">Save Page</button>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={11} className="w-full p-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-y-auto max-h-72">
                <MarkdownBlockRenderer markdown={content} onWikiClick={openOrCreateByTitle} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <div className="font-semibold text-slate-500 mb-1">Backlinks ({backlinks.length})</div>
                {backlinks.length === 0 ? <span className="text-slate-400">No incoming links yet.</span> : (
                  <div className="flex flex-wrap gap-1">{backlinks.map((b) => <button key={b} type="button" onClick={() => openOrCreateByTitle(b)} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-blue-600">{b}</button>)}</div>
                )}
              </div>
              <div>
                <div className="font-semibold text-amber-600 mb-1">Unresolved / Missing Links ({broken.length})</div>
                {broken.length === 0 ? <span className="text-slate-400">All links resolve cleanly.</span> : (
                  <div className="flex flex-wrap gap-1">{broken.map((b) => <button key={b} type="button" onClick={() => openOrCreateByTitle(b)} className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">+ Create [[{b}]]</button>)}</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #410 BOOKMARK MANAGER
// =========================================================================
interface StoredBookmark extends BookmarkEntry { kind: 'bookmark'; }

const BookmarkManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [bookmarks, setBookmarks] = useState<StoredBookmark[]>([]);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('Reference');
  const [tagsRaw, setTagsRaw] = useState('');
  const [desc, setDesc] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'createdAt' | 'title'>('createdAt');

  useEffect(() => {
    dbGetAll<StoredBookmark>('notes').then((all) => setBookmarks(all.filter((x) => x.kind === 'bookmark')));
  }, []);

  const addBookmark = async () => {
    const val = validateSafeUrl(url);
    if (!val.ok) { showToast(val.error, 'error'); return; }
    const rec: StoredBookmark = {
      id: secureRandomId('bm'), kind: 'bookmark', title: title.trim() || val.url,
      url: val.url, description: desc.trim(), category: category.trim() || 'General',
      tags: tagsRaw.split(',').map((t) => t.trim()).filter(Boolean), createdAt: Date.now(),
    };
    await dbPut('notes', rec);
    setBookmarks((p) => [rec, ...p]);
    setTitle(''); setUrl(''); setDesc(''); setTagsRaw('');
  };

  const importBookmarks = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    let imported: Array<Omit<BookmarkEntry, 'id' | 'createdAt'>> = [];
    if (file.name.endsWith('.json')) {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const check = validateSafeUrl(String(item.url || ''));
          if (check.ok) imported.push({title: String(item.title || check.url), url: check.url, description: String(item.description || ''), category: String(item.category || 'Imported'), tags: Array.isArray(item.tags) ? item.tags.map(String) : []});
        }
      }
    } else {
      imported = parseNetscapeBookmarks(text);
    }
    const created = imported.map((it) => ({...it, id: secureRandomId('bm'), kind: 'bookmark' as const, createdAt: Date.now()}));
    for (const c of created) await dbPut('notes', c);
    setBookmarks((p) => [...created, ...p]);
    showToast(`Imported ${created.length} bookmarks`, 'success');
    e.target.value = '';
  };

  const filtered = bookmarks
    .filter((b) => !search.trim() || b.title.toLowerCase().includes(search.toLowerCase()) || b.url.toLowerCase().includes(search.toLowerCase()) || b.tags.some((t) => t.toLowerCase().includes(search.toLowerCase())))
    .sort((a, b) => (sortBy === 'title' ? a.title.localeCompare(b.title) : b.createdAt - a.createdAt));

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Links open only when clicked explicitly via anchor links; EVERYTHING never crawls or auto-opens URLs.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.org" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <button type="button" onClick={addBookmark} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Save Bookmark</button>
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder="Tags" className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description" className="sm:col-span-2 h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter bookmarks..." className="flex-1 h-8 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900" />
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'createdAt' | 'title')} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="createdAt">Newest First</option><option value="title">A–Z</option>
          </select>
          <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">Import HTML/JSON<input type="file" accept=".html,.htm,.json" onChange={importBookmarks} className="hidden" /></label>
          <button type="button" onClick={() => downloadText(exportNetscapeBookmarks(bookmarks), 'bookmarks.html', 'text/html')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export HTML</button>
          <button type="button" onClick={() => downloadText(JSON.stringify(bookmarks, null, 2), 'bookmarks.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {filtered.length === 0 && <div className="p-6 text-center text-slate-400">No saved bookmarks match your search.</div>}
          {filtered.map((b) => (
            <div key={b.id} className="p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <a href={b.url} target="_blank" rel="noopener noreferrer" className="font-bold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1">
                  {b.title} <ExternalLink className="w-3 h-3" />
                </a>
                <div className="text-[11px] font-mono text-slate-400 truncate">{b.url}</div>
                {b.description && <div className="text-slate-600 dark:text-slate-300">{b.description}</div>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{b.category}</span>
                <button type="button" onClick={async () => { await dbDelete('notes', b.id); setBookmarks((p) => p.filter((x) => x.id !== b.id)); }} className="text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #411 READING LIST MANAGER
// =========================================================================
interface ReadingItem { id: string; kind: 'reading_item'; title: string; author: string; sourceUrl: string; mediaType: 'Article' | 'Book' | 'Paper'; priority: 'Low' | 'Medium' | 'High'; status: 'Queued' | 'Reading' | 'Completed'; progressPct: number; notes: string; }

const ReadingListTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [items, setItems] = useState<ReadingItem[]>([]);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [mediaType, setMediaType] = useState<ReadingItem['mediaType']>('Article');
  const [priority, setPriority] = useState<ReadingItem['priority']>('Medium');

  useEffect(() => {
    dbGetAll<ReadingItem>('notes').then((all) => setItems(all.filter((x) => x.kind === 'reading_item')));
  }, []);

  const addItem = async () => {
    if (!title.trim()) return;
    const rec: ReadingItem = {id: secureRandomId('rl'), kind: 'reading_item', title: title.trim(), author: author.trim(), sourceUrl: sourceUrl.trim(), mediaType, priority, status: 'Queued', progressPct: 0, notes: ''};
    await dbPut('notes', rec);
    setItems((p) => [rec, ...p]);
    setTitle(''); setAuthor(''); setSourceUrl('');
  };

  const completedCount = items.filter((i) => i.status === 'Completed').length;

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Book / Article title" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <select value={mediaType} onChange={(e) => setMediaType(e.target.value as ReadingItem['mediaType'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>Article</option><option>Book</option><option>Paper</option></select>
          <select value={priority} onChange={(e) => setPriority(e.target.value as ReadingItem['priority'])} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"><option>High</option><option>Medium</option><option>Low</option></select>
          <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="Optional source URL" className="sm:col-span-4 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={addItem} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add to List</button>
        </div>
        <div className="text-slate-500 font-medium">Completed: {completedCount} / {items.length}</div>
        <div className="space-y-2">
          {items.map((it) => (
            <div key={it.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div><span className="font-bold text-sm">{it.title}</span> <span className="text-slate-400">({it.mediaType} · {it.author || 'Unknown author'} · {it.priority} priority)</span></div>
                <div className="flex items-center gap-2">
                  <select value={it.status} onChange={async (e) => { const st = e.target.value as ReadingItem['status']; const upd = {...it, status: st, progressPct: st === 'Completed' ? 100 : it.progressPct}; await dbPut('notes', upd); setItems((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} className="h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option>Queued</option><option>Reading</option><option>Completed</option>
                  </select>
                  <input type="number" min={0} max={100} value={it.progressPct} onChange={async (e) => { const pct = Math.max(0, Math.min(100, Number(e.target.value))); const upd = {...it, progressPct: pct, status: pct === 100 ? 'Completed' : it.status}; await dbPut('notes', upd); setItems((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} className="w-16 h-7 px-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />%
                  <button type="button" onClick={async () => { await dbDelete('notes', it.id); setItems((p) => p.filter((x) => x.id !== it.id)); }} className="text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <input value={it.notes} onChange={async (e) => { const upd = {...it, notes: e.target.value}; await dbPut('notes', upd); setItems((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} placeholder="Reading notes..." className="w-full h-8 px-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950" />
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #412 RESEARCH REFERENCE MANAGER
// =========================================================================
interface ResearchRef { id: string; kind: 'research_ref'; title: string; authors: string; publication: string; year: string; url: string; doi: string; category: string; notes: string; }

const ResearchReferenceTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [refs, setRefs] = useState<ResearchRef[]>([]);
  const [form, setForm] = useState({title: '', authors: '', publication: '', year: '', url: '', doi: '', category: 'Literature', notes: ''});
  const [filterCat, setFilterCat] = useState('All');

  useEffect(() => {
    dbGetAll<ResearchRef>('notes').then((all) => setRefs(all.filter((x) => x.kind === 'research_ref')));
  }, []);

  const addRef = async () => {
    if (!form.title.trim()) return;
    const rec: ResearchRef = {id: secureRandomId('ref'), kind: 'research_ref', ...form};
    await dbPut('notes', rec);
    setRefs((p) => [rec, ...p]);
    setForm({title: '', authors: '', publication: '', year: '', url: '', doi: '', category: form.category, notes: ''});
  };

  const categories = ['All', ...Array.from(new Set(refs.map((r) => r.category).filter(Boolean)))];
  const visible = refs.filter((r) => filterCat === 'All' || r.category === filterCat);

  const exportCsv = () => {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const rows = ['Title,Authors,Publication,Year,DOI,URL,Category,Notes', ...visible.map((r) => [r.title, r.authors, r.publication, r.year, r.doi, r.url, r.category, r.notes].map(esc).join(','))];
    downloadText(rows.join('\n'), 'research-references.csv', 'text/csv');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={form.title} onChange={(e) => setForm({...form, title: e.target.value})} placeholder="Reference Title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.authors} onChange={(e) => setForm({...form, authors: e.target.value})} placeholder="Authors" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.publication} onChange={(e) => setForm({...form, publication: e.target.value})} placeholder="Journal / Publisher" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.year} onChange={(e) => setForm({...form, year: e.target.value})} placeholder="Year" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.doi} onChange={(e) => setForm({...form, doi: e.target.value})} placeholder="DOI / Identifier" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.url} onChange={(e) => setForm({...form, url: e.target.value})} placeholder="URL" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.category} onChange={(e) => setForm({...form, category: e.target.value})} placeholder="Category" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})} placeholder="Personal notes" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={addRef} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Reference</button>
        </div>
        <div className="flex flex-wrap justify-between gap-2 items-center">
          <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <div className="flex gap-2">
            <button type="button" onClick={() => downloadText(exportReferencesToBibtex(visible), 'references.bib')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export BibTeX</button>
            <button type="button" onClick={exportCsv} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export CSV</button>
            <button type="button" onClick={() => downloadText(JSON.stringify(visible, null, 2), 'references.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export JSON</button>
          </div>
        </div>
        <div className="space-y-2">
          {visible.map((r) => (
            <div key={r.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between gap-3">
              <div>
                <div className="font-bold">{r.title} ({r.year || 'n.d.'})</div>
                <div className="text-slate-500">{r.authors} · {r.publication} {r.doi ? `· DOI: ${r.doi}` : ''}</div>
                {r.notes && <div className="text-slate-600 dark:text-slate-300 mt-1">{r.notes}</div>}
              </div>
              <button type="button" onClick={async () => { await dbDelete('notes', r.id); setRefs((p) => p.filter((x) => x.id !== r.id)); }} className="text-rose-500 self-start"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #413 CITATION ORGANISER
// =========================================================================
const CitationOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [style, setStyle] = useState<CitationStyle>('APA');
  const [fields, setFields] = useState({authors: '', year: '', title: '', publication: '', volume: '', pages: '', doi: '', url: ''});
  const [saved, setSaved] = useState<Array<{id: string; kind: 'citation_item'; style: CitationStyle; text: string}>>([]);

  useEffect(() => {
    dbGetAll<{id: string; kind: 'citation_item'; style: CitationStyle; text: string}>('notes').then((all) => setSaved(all.filter((x) => x.kind === 'citation_item')));
  }, []);

  const formatted = useMemo(() => formatCitationStrict(fields, style), [fields, style]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={formatted.citation} explanation="Automated formatting applies template rules strictly to user-entered fields — it does NOT verify bibliographic accuracy against external databases.">
      <div className="space-y-4 text-xs">
        <div className="flex gap-2">
          {(['APA', 'MLA', 'Chicago', 'IEEE'] as CitationStyle[]).map((st) => (
            <button key={st} type="button" onClick={() => setStyle(st)} className={`px-3 py-1.5 rounded-lg border font-semibold ${style === st ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>{st}</button>
          ))}
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input value={fields.authors} onChange={(e) => setFields({...fields, authors: e.target.value})} placeholder="Author(s) (e.g. Lovelace, A.) *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={fields.year} onChange={(e) => setFields({...fields, year: e.target.value})} placeholder="Publication Year *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={fields.title} onChange={(e) => setFields({...fields, title: e.target.value})} placeholder="Work / Article Title *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={fields.publication} onChange={(e) => setFields({...fields, publication: e.target.value})} placeholder="Journal / Publisher *" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={fields.volume} onChange={(e) => setFields({...fields, volume: e.target.value})} placeholder="Volume / Issue (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={fields.pages} onChange={(e) => setFields({...fields, pages: e.target.value})} placeholder="Pages (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={fields.doi} onChange={(e) => setFields({...fields, doi: e.target.value})} placeholder="DOI (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={fields.url} onChange={(e) => setFields({...fields, url: e.target.value})} placeholder="URL (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>

        {formatted.missingFields.length > 0 && (
          <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
            Missing required fields (not invented): <strong>{formatted.missingFields.join(', ')}</strong>
          </div>
        )}

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
          <div className="font-semibold text-slate-500">Formatted Citation ({style}):</div>
          <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 font-mono">{formatted.citation}</div>
          <button type="button" disabled={!formatted.valid} onClick={async () => { const rec = {id: secureRandomId('cit'), kind: 'citation_item' as const, style, text: formatted.citation}; await dbPut('notes', rec); setSaved((p) => [rec, ...p]); }} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">Save to Bibliography List</button>
        </div>

        {saved.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
            <div className="flex justify-between font-bold"><span>Saved Citations ({saved.length})</span><button type="button" onClick={() => downloadText(saved.map((s) => s.text).join('\n\n'), 'citations.txt')} className="text-blue-600 hover:underline">Export .txt</button></div>
            {saved.map((s) => (
              <div key={s.id} className="p-2 rounded bg-slate-50 dark:bg-slate-950 flex justify-between gap-2 font-mono">
                <span>{s.text}</span>
                <button type="button" onClick={async () => { await dbDelete('notes', s.id); setSaved((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-500 shrink-0">Del</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #414 SOURCE COLLECTION MANAGER
// =========================================================================
interface SourceRecord { id: string; kind: 'source_collection'; project: string; title: string; url: string; summary: string; credibilityNote: string; tags: string[]; }

const SourceCollectionTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [sources, setSources] = useState<SourceRecord[]>([]);
  const [form, setForm] = useState({project: 'Research Project', title: '', url: '', summary: '', credibilityNote: '', tags: ''});
  const [groupProject, setGroupProject] = useState('All');

  useEffect(() => {
    dbGetAll<SourceRecord>('notes').then((all) => setSources(all.filter((x) => x.kind === 'source_collection')));
  }, []);

  const projects = ['All', ...Array.from(new Set(sources.map((s) => s.project)))];
  const visible = sources.filter((s) => groupProject === 'All' || s.project === groupProject);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={form.project} onChange={(e) => setForm({...form, project: e.target.value})} placeholder="Project / Topic" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.title} onChange={(e) => setForm({...form, title: e.target.value})} placeholder="Source Title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.url} onChange={(e) => setForm({...form, url: e.target.value})} placeholder="Source URL" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.summary} onChange={(e) => setForm({...form, summary: e.target.value})} placeholder="Summary" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.credibilityNote} onChange={(e) => setForm({...form, credibilityNote: e.target.value})} placeholder="Credibility / verification note" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.tags} onChange={(e) => setForm({...form, tags: e.target.value})} placeholder="Tags (comma-separated)" className="sm:col-span-2 h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={async () => { if (!form.title.trim()) return; const rec: SourceRecord = {id: secureRandomId('src'), kind: 'source_collection', project: form.project.trim() || 'General', title: form.title.trim(), url: form.url.trim(), summary: form.summary.trim(), credibilityNote: form.credibilityNote.trim(), tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean)}; await dbPut('notes', rec); setSources((p) => [rec, ...p]); setForm({...form, title: '', url: '', summary: '', credibilityNote: '', tags: ''}); }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Add Source</button>
        </div>

        <div className="flex justify-between items-center">
          <select value={groupProject} onChange={(e) => setGroupProject(e.target.value)} className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            {projects.map((p) => <option key={p}>{p}</option>)}
          </select>
          <button type="button" onClick={() => downloadText(JSON.stringify(visible, null, 2), 'source-collection.json', 'application/json')} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Export Sources JSON</button>
        </div>

        <div className="space-y-2">
          {visible.map((s) => (
            <div key={s.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
              <div className="flex justify-between font-bold"><span>[{s.project}] {s.title}</span><button type="button" onClick={async () => { await dbDelete('notes', s.id); setSources((p) => p.filter((x) => x.id !== s.id)); }} className="text-rose-500">Del</button></div>
              {s.url && <div className="font-mono text-[11px] text-blue-600 truncate">{s.url}</div>}
              {s.summary && <p>{s.summary}</p>}
              {s.credibilityNote && <p className="text-emerald-700 dark:text-emerald-400">Credibility note: {s.credibilityNote}</p>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #415 MEETING NOTES ORGANISER (TXT, Markdown, PDF via pdf-lib)
// =========================================================================
interface MeetingNote { id: string; kind: 'meeting_note'; title: string; dateYmd: string; participants: string; agenda: string; discussion: string; decisions: string; actionItems: string; }

const MeetingNotesTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [saved, setSaved] = useState<MeetingNote[]>([]);
  const [form, setForm] = useState<Omit<MeetingNote, 'id' | 'kind'>>({
    title: 'Weekly Team Sync', dateYmd: new Date().toISOString().slice(0, 10),
    participants: 'Alice, Bob', agenda: '1. Milestone status\n2. Blockers',
    discussion: '', decisions: '', actionItems: '- [ ] Alice: Finalize notes',
  });

  useEffect(() => {
    dbGetAll<MeetingNote>('notes').then((all) => setSaved(all.filter((x) => x.kind === 'meeting_note')));
  }, []);

  const toMarkdown = () => `# ${form.title}\n\n**Date:** ${form.dateYmd}\n**Participants:** ${form.participants}\n\n## Agenda\n${form.agenda}\n\n## Discussion\n${form.discussion}\n\n## Decisions\n${form.decisions}\n\n## Action Items\n${form.actionItems}\n`;

  const exportPdf = async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const page = doc.addPage([612, 792]);
    let y = 750;
    page.drawText(sanitizePdfText(form.title), {x: 48, y, size: 16, font: bold, color: rgb(0.1, 0.1, 0.2)});
    y -= 22;
    page.drawText(sanitizePdfText(`Date: ${form.dateYmd} | Participants: ${form.participants}`), {x: 48, y, size: 10, font});
    y -= 24;
    const sections = [['Agenda', form.agenda], ['Discussion', form.discussion], ['Decisions', form.decisions], ['Action Items', form.actionItems]];
    for (const [heading, content] of sections) {
      if (y < 70) break;
      page.drawText(heading, {x: 48, y, size: 12, font: bold});
      y -= 16;
      for (const line of sanitizePdfText(content || '-').split('\n')) {
        if (y < 50) break;
        page.drawText(line.slice(0, 90), {x: 56, y, size: 10, font});
        y -= 14;
      }
      y -= 10;
    }
    const bytes = await doc.save();
    downloadBlob(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}), `${form.title.replace(/\s+/g, '-').toLowerCase()}.pdf`);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={toMarkdown()}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input value={form.title} onChange={(e) => setForm({...form, title: e.target.value})} placeholder="Meeting Title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
          <input type="date" value={form.dateYmd} onChange={(e) => setForm({...form, dateYmd: e.target.value})} className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={form.participants} onChange={(e) => setForm({...form, participants: e.target.value})} placeholder="Participants" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea value={form.agenda} onChange={(e) => setForm({...form, agenda: e.target.value})} rows={3} placeholder="Agenda" className="p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea value={form.discussion} onChange={(e) => setForm({...form, discussion: e.target.value})} rows={3} placeholder="Discussion Notes" className="p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea value={form.decisions} onChange={(e) => setForm({...form, decisions: e.target.value})} rows={3} placeholder="Decisions Made" className="p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea value={form.actionItems} onChange={(e) => setForm({...form, actionItems: e.target.value})} rows={3} placeholder="Action Items" className="sm:col-span-3 p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={async () => { const rec: MeetingNote = {id: secureRandomId('mtg'), kind: 'meeting_note', ...form}; await dbPut('notes', rec); setSaved((p) => [rec, ...p]); showToast('Meeting note saved', 'success'); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold">Save Locally</button>
          <button type="button" onClick={() => downloadText(toMarkdown(), 'meeting-notes.md')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export .md</button>
          <button type="button" onClick={() => downloadText(toMarkdown(), 'meeting-notes.txt')} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export .txt</button>
          <button type="button" onClick={exportPdf} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Export PDF</button>
        </div>
        {saved.length > 0 && (
          <div className="space-y-1.5">
            {saved.map((m) => (
              <div key={m.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between">
                <button type="button" onClick={() => setForm({title: m.title, dateYmd: m.dateYmd, participants: m.participants, agenda: m.agenda, discussion: m.discussion, decisions: m.decisions, actionItems: m.actionItems})} className="font-semibold hover:underline">{m.dateYmd} — {m.title}</button>
                <button type="button" onClick={async () => { await dbDelete('notes', m.id); setSaved((p) => p.filter((x) => x.id !== m.id)); }} className="text-rose-500">Delete</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #416 VOICE NOTE LIBRARY (MediaRecorder + IndexedDB Blob + Quota)
// =========================================================================
interface VoiceNoteRec { id: string; kind: 'voice_note'; title: string; description: string; mime: string; sizeBytes: number; audioDataUrl: string; createdAt: number; }

const VoiceNoteLibraryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [recordings, setRecordings] = useState<VoiceNoteRec[]>([]);
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [title, setTitle] = useState('Voice Memo');
  const [desc, setDesc] = useState('');
  const [quotaInfo, setQuotaInfo] = useState('');
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const refreshQuota = async () => {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (est.usage !== undefined && est.quota !== undefined) {
        setQuotaInfo(`${formatBytes(est.usage)} used of ${formatBytes(est.quota)} browser quota`);
      }
    }
  };

  useEffect(() => {
    dbGetAll<VoiceNoteRec>('files').then((all) => setRecordings(all.filter((x) => x.kind === 'voice_note').sort((a, b) => b.createdAt - a.createdAt)));
    void refreshQuota();
  }, []);

  const startRec = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('MediaRecorder microphone recording is unavailable in this browser.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => { if (ev.data.size > 0) chunksRef.current.push(ev.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, {type: rec.mimeType || 'audio/webm'});
        const reader = new FileReader();
        reader.onload = async () => {
          const item: VoiceNoteRec = {
            id: secureRandomId('vn'), kind: 'voice_note', title: title.trim() || `Voice Note ${new Date().toLocaleTimeString()}`,
            description: desc.trim(), mime: blob.type, sizeBytes: blob.size, audioDataUrl: String(reader.result || ''), createdAt: Date.now(),
          };
          await dbPut('files', item);
          setRecordings((p) => [item, ...p]);
          void refreshQuota();
          showToast('Voice note saved to IndexedDB', 'success');
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setRecordingState('recording');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Microphone permission denied', 'error');
    }
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} explanation="Audio stays 100% locally in browser IndexedDB. Browser storage limits apply depending on available device storage.">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Recording title" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description (optional)" className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {recordingState === 'idle' && <button type="button" onClick={startRec} className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold flex items-center gap-1.5"><Mic className="w-4 h-4" /> Start Recording</button>}
            {recordingState === 'recording' && <button type="button" onClick={() => { recorderRef.current?.pause(); setRecordingState('paused'); }} className="px-4 py-2 rounded-lg bg-amber-600 text-white font-semibold">Pause</button>}
            {recordingState === 'paused' && <button type="button" onClick={() => { recorderRef.current?.resume(); setRecordingState('recording'); }} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold">Resume</button>}
            {recordingState !== 'idle' && <button type="button" onClick={() => { recorderRef.current?.stop(); setRecordingState('idle'); }} className="px-4 py-2 rounded-lg bg-slate-900 text-white font-semibold flex items-center gap-1.5"><Square className="w-3.5 h-3.5" /> Stop &amp; Save</button>}
            {quotaInfo && <span className="text-slate-500 ml-auto">{quotaInfo}</span>}
          </div>
        </div>

        <div className="space-y-2">
          {recordings.length === 0 && <div className="p-6 text-center text-slate-400">No voice notes recorded yet.</div>}
          {recordings.map((r) => (
            <div key={r.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <input value={r.title} onChange={async (e) => { const upd = {...r, title: e.target.value}; await dbPut('files', upd); setRecordings((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} className="font-bold bg-transparent border-b border-transparent focus:border-blue-500 outline-none" />
                <div className="flex items-center gap-2 text-slate-400">
                  <span>{formatBytes(r.sizeBytes)}</span>
                  <button type="button" onClick={() => setConfirmDelId(r.id)} className="text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <audio controls src={r.audioDataUrl} className="w-full h-8" />
            </div>
          ))}
        </div>
      </div>
      <ConfirmDialog open={Boolean(confirmDelId)} title="Delete Voice Note?" description="Permanently delete this voice recording from IndexedDB?" danger confirmLabel="Delete" onCancel={() => setConfirmDelId(null)} onConfirm={async () => { if (!confirmDelId) return; await dbDelete('files', confirmDelId); setRecordings((p) => p.filter((x) => x.id !== confirmDelId)); setConfirmDelId(null); void refreshQuota(); }} />
    </ToolShell>
  );
};

// =========================================================================
// #417 NOTE VERSION HISTORY
// =========================================================================
interface NoteSnapshot { id: string; kind: 'note_snapshot'; noteId: string; noteTitle: string; content: string; createdAt: number; }

const NoteVersionHistoryTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [notes, setNotes] = useState<B5Note[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState('');
  const [snapshots, setSnapshots] = useState<NoteSnapshot[]>([]);
  const [oldSnapId, setOldSnapId] = useState('');
  const [newSnapId, setNewSnapId] = useState('');
  const [confirmAction, setConfirmAction] = useState<{type: 'restore' | 'delete'; snap: NoteSnapshot} | null>(null);

  useEffect(() => {
    dbGetAll<B5Note>('notes').then((all) => {
      const list = all.filter((n) => !n.kind || n.kind === 'quick_note' || n.kind === 'markdown_note');
      setNotes(list);
      if (list[0]) setSelectedNoteId(list[0].id);
    });
    dbGetAll<NoteSnapshot>('toolState').then((all) => setSnapshots(all.filter((s) => s.kind === 'note_snapshot').sort((a, b) => b.createdAt - a.createdAt)));
  }, []);

  const noteSnaps = snapshots.filter((s) => s.noteId === selectedNoteId);
  const currentNote = notes.find((n) => n.id === selectedNoteId);

  const createSnapshot = async () => {
    if (!currentNote) return;
    const snap: NoteSnapshot = {id: secureRandomId('snap'), kind: 'note_snapshot', noteId: currentNote.id, noteTitle: currentNote.title, content: currentNote.body, createdAt: Date.now()};
    await dbPut('toolState', snap);
    setSnapshots((p) => [snap, ...p]);
    showToast('Version snapshot created', 'success');
  };

  const oldText = snapshots.find((s) => s.id === oldSnapId)?.content ?? '';
  const newText = newSnapId === 'CURRENT' ? (currentNote?.body ?? '') : (snapshots.find((s) => s.id === newSnapId)?.content ?? '');
  const diffResult = useMemo(() => compareNoteVersions(oldText, newText), [oldText, newText]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={selectedNoteId} onChange={(e) => setSelectedNoteId(e.target.value)} className="flex-1 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            {notes.map((n) => <option key={n.id} value={n.id}>{n.title}</option>)}
          </select>
          <button type="button" disabled={!currentNote} onClick={createSnapshot} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40 flex items-center gap-1.5"><History className="w-3.5 h-3.5" /> Save Snapshot</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select value={oldSnapId} onChange={(e) => setOldSnapId(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="">-- Compare From (Older Snapshot) --</option>
            {noteSnaps.map((s) => <option key={s.id} value={s.id}>{new Date(s.createdAt).toLocaleString()}</option>)}
          </select>
          <select value={newSnapId} onChange={(e) => setNewSnapId(e.target.value)} className="h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="">-- Compare To (Newer / Current) --</option>
            {currentNote && <option value="CURRENT">Current Live Version</option>}
            {noteSnaps.map((s) => <option key={s.id} value={s.id}>{new Date(s.createdAt).toLocaleString()}</option>)}
          </select>
        </div>

        {(oldSnapId || newSnapId) && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 font-mono text-xs space-y-1">
            <div className="text-[11px] text-slate-500">+{diffResult.addedLines} added / -{diffResult.removedLines} removed lines</div>
            <div className="max-h-56 overflow-y-auto whitespace-pre-wrap">
              {diffResult.hunks.map((h, i) => (
                <div key={i} className={h.added ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : h.removed ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' : ''}>
                  {h.added ? '+ ' : h.removed ? '- ' : '  '}{h.value}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2">
          {noteSnaps.map((s) => (
            <div key={s.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center">
              <div>
                <div className="font-semibold">{new Date(s.createdAt).toLocaleString()}</div>
                <div className="text-slate-500 truncate max-w-md">{s.content.slice(0, 90)}</div>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setConfirmAction({type: 'restore', snap: s})} className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium">Restore</button>
                <button type="button" onClick={() => setConfirmAction({type: 'delete', snap: s})} className="px-2.5 py-1 rounded border border-rose-300 text-rose-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.type === 'restore' ? 'Restore Version Snapshot?' : 'Delete Snapshot?'}
        description={confirmAction?.type === 'restore' ? 'This replaces the current note body with the selected snapshot.' : 'Permanently delete this version snapshot?'}
        danger={confirmAction?.type === 'delete'}
        confirmLabel={confirmAction?.type === 'restore' ? 'Restore Version' : 'Delete Snapshot'}
        onCancel={() => setConfirmAction(null)}
        onConfirm={async () => {
          if (!confirmAction) return;
          if (confirmAction.type === 'restore' && currentNote) {
            const upd = {...currentNote, body: confirmAction.snap.content, updatedAt: Date.now()};
            await dbPut('notes', upd);
            setNotes((p) => p.map((n) => (n.id === upd.id ? upd : n)));
            showToast('Restored note to snapshot', 'success');
          } else {
            await dbDelete('toolState', confirmAction.snap.id);
            setSnapshots((p) => p.filter((x) => x.id !== confirmAction.snap.id));
          }
          setConfirmAction(null);
        }}
      />
    </ToolShell>
  );
};

// =========================================================================
// #418 NOTE MERGER (Never deletes source notes)
// =========================================================================
const NoteMergerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [notes, setNotes] = useState<B5Note[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mergedTitle, setMergedTitle] = useState('Merged Note');
  const [includeHeadings, setIncludeHeadings] = useState(true);
  const [separator, setSeparator] = useState('---');

  useEffect(() => {
    dbGetAll<B5Note>('notes').then((all) => setNotes(all.filter((n) => typeof n.body === 'string')));
  }, []);

  const orderedSelected = selectedIds.map((id) => notes.find((n) => n.id === id)).filter((x): x is B5Note => Boolean(x));
  const preview = useMemo(() => mergeNotes(orderedSelected, {includeHeadings, separator}), [orderedSelected, includeHeadings, separator]);

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...selectedIds];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setSelectedIds(next);
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite} copyText={preview} explanation="Merging saves a brand-new note and NEVER deletes original source notes.">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-3">
          <div className="font-bold">1. Pick Notes to Merge</div>
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {notes.map((n) => {
              const checked = selectedIds.includes(n.id);
              return (
                <label key={n.id} className="flex items-center gap-2 p-1.5 rounded hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <input type="checkbox" checked={checked} onChange={() => setSelectedIds((p) => (checked ? p.filter((x) => x !== n.id) : [...p, n.id]))} />
                  <span className="truncate">{n.title}</span>
                </label>
              );
            })}
          </div>
          <div className="font-bold">2. Order &amp; Options</div>
          {orderedSelected.map((n, i) => (
            <div key={n.id} className="flex justify-between items-center p-1.5 rounded bg-slate-50 dark:bg-slate-950">
              <span>{i + 1}. {n.title}</span>
              <div className="flex gap-1">
                <button type="button" onClick={() => move(i, -1)} className="px-1.5 py-0.5 border rounded">↑</button>
                <button type="button" onClick={() => move(i, 1)} className="px-1.5 py-0.5 border rounded">↓</button>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-3 items-center">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={includeHeadings} onChange={(e) => setIncludeHeadings(e.target.checked)} /> Include Headings</label>
            <input value={separator} onChange={(e) => setSeparator(e.target.value)} placeholder="Separator" className="w-24 h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <input value={mergedTitle} onChange={(e) => setMergedTitle(e.target.value)} className="w-full h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold" />
          <textarea readOnly value={preview} rows={12} className="w-full p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono" />
          <button type="button" disabled={orderedSelected.length === 0} onClick={async () => { const rec: B5Note = {id: secureRandomId('qn'), kind: 'quick_note', title: mergedTitle.trim() || 'Merged Note', body: preview, createdAt: Date.now(), updatedAt: Date.now()}; await dbPut('notes', rec); showToast('Saved as new note (source notes preserved)', 'success'); }} className="px-4 py-2 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40">Save as New Note</button>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #419 NOTE SPLITTER
// =========================================================================
const NoteSplitterTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [content, setContent] = useState('# Part One\nFirst section notes.\n\n# Part Two\nSecond section details.');
  const [mode, setMode] = useState<'separator' | 'headings' | 'sections'>('headings');
  const [param, setParam] = useState('2');

  const sections = useMemo(() => splitNoteContent(content, mode, mode === 'separator' ? param : Number(param) || 2), [content, mode, param]);

  const saveAll = async () => {
    for (const s of sections) {
      await dbPut('notes', {id: secureRandomId('qn'), kind: 'quick_note', title: s.title, body: s.body, createdAt: Date.now(), updatedAt: Date.now()});
    }
    showToast(`Saved ${sections.length} split notes locally`, 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-2 items-center">
          <select value={mode} onChange={(e) => { const m = e.target.value as 'separator' | 'headings' | 'sections'; setMode(m); setParam(m === 'separator' ? '---' : '2'); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="headings">By Markdown Headings (H1–H{param})</option>
            <option value="separator">By Custom Separator</option>
            <option value="sections">Into N Sections</option>
          </select>
          <input value={param} onChange={(e) => setParam(e.target.value)} className="w-28 h-9 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono" />
          <button type="button" disabled={sections.length === 0} onClick={saveAll} className="h-9 px-4 rounded-lg bg-blue-600 text-white font-semibold ml-auto">Save All ({sections.length})</button>
        </div>
        <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={8} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {sections.map((s, idx) => (
            <div key={idx} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex justify-between font-bold">
                <span>{s.title}</span>
                <button type="button" onClick={async () => { await dbPut('notes', {id: secureRandomId('qn'), kind: 'quick_note', title: s.title, body: s.body, createdAt: Date.now(), updatedAt: Date.now()}); showToast(`Saved "${s.title}"`, 'success'); }} className="text-blue-600 hover:underline">Save Section</button>
              </div>
              <pre className="whitespace-pre-wrap text-slate-600 dark:text-slate-300 font-sans">{s.body}</pre>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #420 NOTE TAG MANAGER
// =========================================================================
const NoteTagManagerTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [notes, setNotes] = useState<B5Note[]>([]);
  const [customTags, setCustomTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState('');
  const [filterTag, setFilterTag] = useState('All');
  const [renameFrom, setRenameFrom] = useState('');
  const [renameTo, setRenameTo] = useState('');

  useEffect(() => {
    dbGetAll<B5Note>('notes').then((all) => setNotes(all.filter((n) => typeof n.body === 'string')));
  }, []);

  const usedTagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of notes) {
      for (const t of n.tags || []) map.set(t, (map.get(t) || 0) + 1);
    }
    return map;
  }, [notes]);

  const allTags = Array.from(new Set([...customTags, ...usedTagCounts.keys()])).sort();
  const unusedTags = allTags.filter((t) => !usedTagCounts.has(t));

  const renameTagGlobally = async () => {
    if (!renameFrom || !renameTo.trim()) return;
    const to = renameTo.trim();
    const updated = notes.map((n) => {
      if (!(n.tags || []).includes(renameFrom)) return n;
      return {...n, tags: Array.from(new Set((n.tags || []).map((t) => (t === renameFrom ? to : t))))};
    });
    for (const u of updated) await dbPut('notes', u);
    setNotes(updated);
    setRenameFrom(''); setRenameTo('');
    showToast(`Renamed #${renameFrom} to #${to}`, 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-2 items-center">
          <input value={newTag} onChange={(e) => setNewTag(e.target.value)} placeholder="Create tag..." className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={() => { if (newTag.trim()) { setCustomTags((p) => Array.from(new Set([...p, newTag.trim()]))); setNewTag(''); } }} className="h-9 px-3 rounded bg-blue-600 text-white font-semibold">+ Create Tag</button>
          <select value={renameFrom} onChange={(e) => setRenameFrom(e.target.value)} className="h-9 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
            <option value="">Rename tag...</option>
            {allTags.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <input value={renameTo} onChange={(e) => setRenameTo(e.target.value)} placeholder="New name" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <button type="button" onClick={renameTagGlobally} className="h-9 px-3 rounded border border-slate-300 dark:border-slate-700">Apply Rename</button>
        </div>

        <div className="flex flex-wrap gap-1.5 items-center">
          <button type="button" onClick={() => setFilterTag('All')} className={`px-2.5 py-1 rounded-lg border ${filterTag === 'All' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>All ({notes.length})</button>
          {allTags.map((t) => (
            <button key={t} type="button" onClick={() => setFilterTag(t)} className={`px-2.5 py-1 rounded-lg border flex items-center gap-1 ${filterTag === t ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-300 dark:border-slate-700'}`}>
              <Tag className="w-3 h-3" /> {t} ({usedTagCounts.get(t) || 0})
            </button>
          ))}
        </div>

        {unusedTags.length > 0 && (
          <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            Unused tags ({unusedTags.length}): {unusedTags.join(', ')}
          </div>
        )}

        <div className="space-y-2">
          {notes.filter((n) => filterTag === 'All' || (n.tags || []).includes(filterTag)).map((n) => (
            <div key={n.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="font-bold">{n.title}</div>
              <div className="flex flex-wrap gap-1.5">
                {allTags.map((t) => {
                  const has = (n.tags || []).includes(t);
                  return (
                    <button key={t} type="button" onClick={async () => { const nextTags = has ? (n.tags || []).filter((x) => x !== t) : [...(n.tags || []), t]; const upd = {...n, tags: nextTags}; await dbPut('notes', upd); setNotes((p) => p.map((x) => (x.id === upd.id ? upd : x))); }} className={`px-2 py-0.5 rounded border text-[11px] ${has ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700 text-slate-500'}`}>
                      #{t}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #421 NOTE SEARCH ENGINE
// =========================================================================
const NoteSearchEngineTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [notes, setNotes] = useState<B5Note[]>([]);
  const [query, setQuery] = useState('');
  const [exactPhrase, setExactPhrase] = useState(false);
  const [titleOnly, setTitleOnly] = useState(false);
  const [tagFilter, setTagFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    dbGetAll<B5Note>('notes').then((all) => setNotes(all.filter((n) => typeof n.body === 'string')));
  }, []);

  const results = useMemo(() => {
    const mapped = notes.map((n) => ({id: n.id, title: n.title || 'Untitled', body: n.body || '', tags: n.tags || [], updatedAt: n.updatedAt || Date.now()}));
    return searchNotesAdvanced(mapped, {
      query, exactPhrase, titleOnly,
      tags: tagFilter.trim() ? [tagFilter.trim()] : [],
      fromDateYmd: fromDate || undefined, toDateYmd: toDate || undefined,
    });
  }, [notes, query, exactPhrase, titleOnly, tagFilter, fromDate, toDate]);

  const highlight = (txt: string) =>
    splitHighlightSegments(txt, query).map((seg, i) =>
      seg.match ? <mark key={i} className="bg-amber-300 dark:bg-amber-600 text-slate-900 dark:text-white px-0.5 rounded">{seg.text}</mark> : <React.Fragment key={i}>{seg.text}</React.Fragment>
    );

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex gap-2 items-center">
            <Search className="w-4 h-4 text-slate-400" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search across all local notes..." className="flex-1 h-9 px-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex flex-wrap gap-3 items-center">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={exactPhrase} onChange={(e) => setExactPhrase(e.target.checked)} /> Exact Phrase</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={titleOnly} onChange={(e) => setTitleOnly(e.target.checked)} /> Title Only</label>
            <input value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} placeholder="Tag filter" className="h-8 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 px-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        </div>

        <div className="text-slate-500">{results.length} matching notes</div>
        <div className="space-y-2">
          {results.map((r) => (
            <div key={r.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
              <div className="font-bold text-sm">{highlight(r.title)}</div>
              {!titleOnly && <div className="text-slate-600 dark:text-slate-300">{highlight(r.body.slice(0, 260))}</div>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #422 NOTE WORD AND CONTENT ANALYSER
// =========================================================================
const NoteContentAnalyserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const [notes, setNotes] = useState<B5Note[]>([]);
  const [text, setText] = useState('Knowledge graphs help connect personal notes over time.\n\nWhen paragraphs stay concise and well-structured, reviewing ideas weeks later becomes much faster and easier.');

  useEffect(() => {
    dbGetAll<B5Note>('notes').then((all) => setNotes(all.filter((n) => typeof n.body === 'string' && n.body.trim().length > 0)));
  }, []);

  const stats = useMemo(() => analyzeNoteContent(text), [text]);

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="flex gap-2 items-center">
          <select onChange={(e) => { const found = notes.find((n) => n.id === e.target.value); if (found) setText(found.body); }} className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
            <option value="">Load saved local note...</option>
            {notes.map((n) => <option key={n.id} value={n.id}>{n.title}</option>)}
          </select>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={7} className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            ['Words', stats.words],
            ['Characters', stats.characters],
            ['No Spaces', stats.charactersNoSpaces],
            ['Paragraphs', stats.paragraphs],
            ['Est. Read (min)', stats.readingTimeMinutes],
          ].map(([lbl, val]) => (
            <div key={String(lbl)} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="text-lg font-bold font-mono">{val}</div>
              <div className="text-slate-500">{lbl}</div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <div className="font-bold">Most Frequent Words (3+ chars)</div>
            {stats.topWords.length === 0 ? <span className="text-slate-400">No frequent terms yet.</span> : (
              <div className="flex flex-wrap gap-1.5">{stats.topWords.map((w) => <span key={w.word} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono">{w.word}: {w.count}</span>)}</div>
            )}
          </div>
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1.5">
            <div className="font-bold">Longest Paragraph ({stats.longestParagraphWords} words)</div>
            <p className="text-slate-600 dark:text-slate-300">{stats.longestParagraph || 'N/A'}</p>
          </div>
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #423 PERSONAL INFORMATION ORGANISER
// =========================================================================
interface PersonalEntry { id: string; kind: 'personal_info'; category: string; label: string; link: string; encrypted: boolean; fieldsOrEnvelope: string; }

const PersonalInfoOrganiserTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [entries, setEntries] = useState<PersonalEntry[]>([]);
  const [category, setCategory] = useState('Memberships');
  const [label, setLabel] = useState('');
  const [link, setLink] = useState('');
  const [fieldsText, setFieldsText] = useState('Member Tier: Standard\nSupport Note: ');
  const [encryptPass, setEncryptPass] = useState('');
  const [revealed, setRevealed] = useState<Record<string, string>>({});

  useEffect(() => {
    dbGetAll<PersonalEntry>('vault').then((all) => setEntries(all.filter((x) => x.kind === 'personal_info')));
  }, []);

  const addEntry = async () => {
    if (!label.trim()) return;
    const useEnc = encryptPass.trim().length > 0;
    const payload = useEnc ? await encryptJsonWithPassphrase({text: fieldsText}, encryptPass) : fieldsText;
    const rec: PersonalEntry = {id: secureRandomId('pi'), kind: 'personal_info', category: category.trim() || 'General', label: label.trim(), link: link.trim(), encrypted: useEnc, fieldsOrEnvelope: payload};
    await dbPut('vault', rec);
    setEntries((p) => [rec, ...p]);
    setLabel(''); setLink('');
    showToast(useEnc ? 'Saved encrypted entry' : 'Saved local entry', 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
          <strong>Privacy Warning:</strong> Do NOT store sensitive government IDs, bank PINs, or primary credentials without enabling AES-256-GCM passphrase encryption below.
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Entry Name / Membership" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Reference URL (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <textarea value={fieldsText} onChange={(e) => setFieldsText(e.target.value)} rows={3} placeholder="Custom structured Key: Value fields" className="sm:col-span-2 p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
          <div className="space-y-2">
            <input type="password" value={encryptPass} onChange={(e) => setEncryptPass(e.target.value)} placeholder="Optional passphrase to encrypt" className="w-full h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button type="button" onClick={addEntry} className="w-full h-9 rounded bg-blue-600 text-white font-semibold">+ Save Entry</button>
          </div>
        </div>

        <div className="space-y-2">
          {entries.map((en) => (
            <div key={en.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex justify-between font-bold">
                <span>[{en.category}] {en.label} {en.encrypted && '🔒 AES-GCM'}</span>
                <button type="button" onClick={async () => { await dbDelete('vault', en.id); setEntries((p) => p.filter((x) => x.id !== en.id)); }} className="text-rose-500">Delete</button>
              </div>
              {en.encrypted ? (
                revealed[en.id] ? (
                  <pre className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono whitespace-pre-wrap">{revealed[en.id]}</pre>
                ) : (
                  <button type="button" onClick={async () => {
                    if (!encryptPass) { showToast('Enter passphrase in the field above to unlock', 'info'); return; }
                    try {
                      const d = await decryptJsonWithPassphrase<{text: string}>(en.fieldsOrEnvelope, encryptPass);
                      setRevealed((p) => ({...p, [en.id]: d.text}));
                    } catch { showToast('Wrong passphrase', 'error'); }
                  }} className="px-2.5 py-1 rounded border border-blue-400 text-blue-600">Decrypt with Current Passphrase</button>
                )
              ) : (
                <pre className="p-2 rounded bg-slate-50 dark:bg-slate-950 font-mono whitespace-pre-wrap">{en.fieldsOrEnvelope}</pre>
              )}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #424 DIGITAL SCRAPBOOK
// =========================================================================
interface ScrapbookPage { id: string; kind: 'scrapbook_page'; order: number; title: string; note: string; imageDataUrl?: string; caption?: string; }

const DigitalScrapbookTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [pages, setPages] = useState<ScrapbookPage[]>([]);
  const [title, setTitle] = useState('Memory Page');
  const [note, setNote] = useState('');
  const [caption, setCaption] = useState('');
  const [imgUrl, setImgUrl] = useState('');

  useEffect(() => {
    dbGetAll<ScrapbookPage>('files').then((all) => setPages(all.filter((x) => x.kind === 'scrapbook_page').sort((a, b) => a.order - b.order)));
  }, []);

  const addPage = async () => {
    const rec: ScrapbookPage = {id: secureRandomId('sb'), kind: 'scrapbook_page', order: pages.length + 1, title: title.trim() || 'Scrapbook Page', note, imageDataUrl: imgUrl || undefined, caption};
    await dbPut('files', rec);
    setPages((p) => [...p, rec]);
    setTitle(`Page ${pages.length + 2}`); setNote(''); setCaption(''); setImgUrl('');
    showToast('Added scrapbook page locally', 'success');
  };

  const reorder = async (idx: number, dir: -1 | 1) => {
    const t = idx + dir;
    if (t < 0 || t >= pages.length) return;
    const next = [...pages];
    [next[idx], next[t]] = [next[t], next[idx]];
    const updated = next.map((pg, i) => ({...pg, order: i + 1}));
    for (const pg of updated) await dbPut('files', pg);
    setPages(updated);
  };

  const exportPackage = async () => {
    const zip = new JSZip();
    const esc = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const isSafeRasterDataUrl = (u?: string) =>
      typeof u === 'string' && /^data:image\/(png|jpeg|jpg|webp|gif|bmp|avif);base64,/i.test(u);
    const html = `<!DOCTYPE html><html><body><h1>Digital Scrapbook</h1>${pages.map((p) => `<section><h2>${esc(p.title)}</h2><p>${esc(p.note)}</p>${isSafeRasterDataUrl(p.imageDataUrl) ? `<figure><img src="${esc(p.imageDataUrl || '')}" style="max-width:480px"><figcaption>${esc(p.caption || '')}</figcaption></figure>` : ''}</section>`).join('')}</body></html>`;
    zip.file('scrapbook.html', html);
    zip.file('scrapbook.json', JSON.stringify(pages, null, 2));
    const blob = await zip.generateAsync({type: 'blob'});
    downloadBlob(blob, 'digital-scrapbook.zip');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Page title" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Photo caption (optional)" className="h-9 px-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Scrapbook story or reflection..." className="w-full p-2.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
          <div className="flex flex-wrap gap-2 items-center">
            <label className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 cursor-pointer">Choose Image<input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setImgUrl(await readFileAsDataUrl(f)); }} className="hidden" /></label>
            <button type="button" onClick={addPage} className="px-4 py-1.5 rounded bg-blue-600 text-white font-semibold">+ Add Page</button>
            <button type="button" disabled={pages.length === 0} onClick={exportPackage} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 ml-auto">Export ZIP Package</button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {pages.map((p, idx) => (
            <div key={p.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex justify-between items-center font-bold">
                <span>#{idx + 1} · {p.title}</span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => reorder(idx, -1)} className="px-1.5 border rounded">↑</button>
                  <button type="button" onClick={() => reorder(idx, 1)} className="px-1.5 border rounded">↓</button>
                  <button type="button" onClick={async () => { await dbDelete('files', p.id); setPages((x) => x.filter((y) => y.id !== p.id)); }} className="text-rose-500 px-1.5">Del</button>
                </div>
              </div>
              {p.imageDataUrl && <img src={p.imageDataUrl} alt={p.caption || p.title} className="w-full max-h-48 object-cover rounded-lg" />}
              {p.caption && <div className="italic text-slate-500">{p.caption}</div>}
              {p.note && <p>{p.note}</p>}
            </div>
          ))}
        </div>
      </div>
    </ToolShell>
  );
};

// =========================================================================
// #425 NOTES BACKUP AND RESTORE
// =========================================================================
const NotesBackupRestoreTool: React.FC<ToolComponentProps> = ({tool, onBack, onSelectSuite}) => {
  const {showToast} = useApp();
  const [existingNotes, setExistingNotes] = useState<Array<{id: string; [k: string]: unknown}>>([]);
  const [previewImport, setPreviewImport] = useState<{notes: Array<{id: string; [k: string]: unknown}>; duplicateIds: string[]; newIds: string[]} | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);

  const loadExisting = () => dbGetAll<{id: string}>('notes').then(setExistingNotes);
  useEffect(() => { void loadExisting(); }, []);

  const exportJson = () => {
    const bundle = {app: 'EVERYTHING-NOTES', schemaVersion: 1, exportedAt: new Date().toISOString(), notes: existingNotes};
    downloadText(JSON.stringify(bundle, null, 2), 'notes-backup.json', 'application/json');
  };

  const exportZip = async () => {
    const zip = new JSZip();
    zip.file('notes-backup.json', JSON.stringify({app: 'EVERYTHING-NOTES', schemaVersion: 1, exportedAt: new Date().toISOString(), notes: existingNotes}, null, 2));
    const files = await dbGetAll<{id: string; kind?: string; title?: string}>('files');
    const attachments = files.filter((f) => f.kind === 'voice_note' || f.kind === 'scrapbook_page');
    zip.file('attachments-manifest.json', JSON.stringify(attachments, null, 2));
    downloadBlob(await zip.generateAsync({type: 'blob'}), 'notes-backup-bundle.zip');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      let rawText = '';
      if (file.name.endsWith('.zip')) {
        const zip = await JSZip.loadAsync(file);
        const f = zip.file('notes-backup.json');
        if (!f) throw new Error('ZIP missing notes-backup.json');
        rawText = await f.async('string');
      } else {
        rawText = await file.text();
      }
      const parsed = JSON.parse(rawText);
      if (!validateNotesBackupBundle(parsed)) {
        showToast('Invalid notes backup file format', 'error');
        return;
      }
      const dup = detectDuplicateIds(existingNotes, parsed.notes);
      setPreviewImport({notes: parsed.notes, ...dup});
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to read backup', 'error');
    }
    e.target.value = '';
  };

  const applyMerge = async () => {
    if (!previewImport) return;
    const existingSet = new Set(existingNotes.map((n) => n.id));
    let added = 0;
    for (const item of previewImport.notes) {
      if (!existingSet.has(item.id)) {
        await dbPut('notes', item);
        added++;
      }
    }
    setPreviewImport(null);
    await loadExisting();
    showToast(`Merged ${added} new note records (${previewImport.duplicateIds.length} duplicates skipped)`, 'success');
  };

  return (
    <ToolShell tool={tool} onBack={onBack} onSelectSuite={onSelectSuite}>
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap gap-3 items-center justify-between">
          <div>
            <div className="font-bold text-sm">Local Notes Store: {existingNotes.length} records</div>
            <div className="text-slate-500">Exports all Quick Notes, Journals, Wiki pages, Bookmarks, References &amp; Citations.</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportJson} className="px-3 py-2 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1"><Download className="w-3.5 h-3.5" /> Export JSON</button>
            <button type="button" onClick={exportZip} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold">Export ZIP (w/ Attachments)</button>
            <label className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer flex items-center gap-1 font-semibold"><Upload className="w-3.5 h-3.5" /> Import JSON/ZIP<input type="file" accept=".json,.zip" onChange={handleImport} className="hidden" /></label>
          </div>
        </div>

        {previewImport && (
          <div className="rounded-xl border border-blue-400 bg-blue-50/50 dark:bg-blue-950/30 p-4 space-y-3">
            <div className="font-bold text-sm">Restore Preview</div>
            <p>Incoming records: <strong>{previewImport.notes.length}</strong> · New: <strong>{previewImport.newIds.length}</strong> · Duplicate IDs: <strong>{previewImport.duplicateIds.length}</strong></p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={applyMerge} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">Merge New Only (Keep Existing)</button>
              <button type="button" onClick={() => setConfirmReplace(true)} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold">Replace Matching &amp; Import All</button>
              <button type="button" onClick={() => setPreviewImport(null)} className="px-3 py-1.5 rounded-lg border border-slate-300">Cancel</button>
            </div>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirmReplace}
        title="Overwrite Duplicate Notes?"
        description="Existing notes with matching IDs will be replaced by the imported backup entries."
        danger
        confirmLabel="Overwrite & Restore"
        onCancel={() => setConfirmReplace(false)}
        onConfirm={async () => {
          if (!previewImport) return;
          for (const item of previewImport.notes) await dbPut('notes', item);
          setPreviewImport(null);
          setConfirmReplace(false);
          await loadExisting();
          showToast('Restored all notes from backup', 'success');
        }}
      />
    </ToolShell>
  );
};

export function renderBatch05NotesTool(props: ToolComponentProps): React.ReactNode {
  switch (props.tool.componentKey) {
    case 'b5-401': return <QuickNotesTool {...props} />;
    case 'b5-402': return <RichTextNoteEditorTool {...props} />;
    case 'b5-403': return <MarkdownNoteEditorTool {...props} />;
    case 'b5-404': return <ChecklistManagerTool {...props} />;
    case 'b5-405': return <DailyJournalTool {...props} />;
    case 'b5-406': return <PrivateDiaryLockTool {...props} />;
    case 'b5-407': return <IdeaBoardTool {...props} />;
    case 'b5-408': return <KnowledgeBaseTool {...props} />;
    case 'b5-409': return <PersonalWikiTool {...props} />;
    case 'b5-410': return <BookmarkManagerTool {...props} />;
    case 'b5-411': return <ReadingListTool {...props} />;
    case 'b5-412': return <ResearchReferenceTool {...props} />;
    case 'b5-413': return <CitationOrganiserTool {...props} />;
    case 'b5-414': return <SourceCollectionTool {...props} />;
    case 'b5-415': return <MeetingNotesTool {...props} />;
    case 'b5-416': return <VoiceNoteLibraryTool {...props} />;
    case 'b5-417': return <NoteVersionHistoryTool {...props} />;
    case 'b5-418': return <NoteMergerTool {...props} />;
    case 'b5-419': return <NoteSplitterTool {...props} />;
    case 'b5-420': return <NoteTagManagerTool {...props} />;
    case 'b5-421': return <NoteSearchEngineTool {...props} />;
    case 'b5-422': return <NoteContentAnalyserTool {...props} />;
    case 'b5-423': return <PersonalInfoOrganiserTool {...props} />;
    case 'b5-424': return <DigitalScrapbookTool {...props} />;
    case 'b5-425': return <NotesBackupRestoreTool {...props} />;
    default: return null;
  }
}
