import React, {useEffect, useMemo, useState} from 'react';
import {Clock, ExternalLink, Trash2} from 'lucide-react';
import {getToolById} from '../registry/toolsRegistry';
import {dbClearStore, dbDelete, dbGetAll} from '../storage/db';
import {useApp} from '../storage/settingsContext';
import type {HistoryEntry} from '../types/tool';
import {ConfirmDialog} from '../components/ui/ConfirmDialog';
import {EmptyState} from '../components/ui/EmptyState';
import {ToolCard} from '../components/ui/ToolCard';

interface HistoryViewProps {
  onOpenTool: (toolId: string) => void;
  onBrowseAll: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({onOpenTool, onBrowseAll}) => {
  const {recentTools, setAllRecent, showToast} = useApp();
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);

  const loadHistory = async () => {
    const items = await dbGetAll<HistoryEntry>('history');
    items.sort((a, b) => b.timestamp - a.timestamp);
    setEntries(items);
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const recentList = useMemo(
    () => recentTools.map((id) => getToolById(id)).filter((t): t is NonNullable<typeof t> => !!t),
    [recentTools]
  );

  const handleClearAll = async () => {
    await dbClearStore('history');
    setAllRecent([]);
    setEntries([]);
    setConfirmClear(false);
    showToast('Local history cleared', 'success');
  };

  const handleRemoveEntry = async (id: string) => {
    await dbDelete('history', id);
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            History & Recent Tools
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Stored strictly on your device in IndexedDB and LocalStorage.
          </p>
        </div>

        {(entries.length > 0 || recentList.length > 0) && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {recentList.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recently Opened Tools</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recentList.slice(0, 8).map((tool) => (
              <ToolCard key={tool.id} tool={tool} onOpen={onOpenTool} compact />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Tool Activity Log ({entries.length})
        </h2>
        {entries.length === 0 ? (
          <EmptyState
            title="No recorded tool activity yet"
            description="When you perform calculations, conversions, or exports inside tools, summaries are logged locally here."
            actionLabel="Explore Tools"
            onAction={onBrowseAll}
          />
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {entries.slice(0, 80).map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span className="tabular-nums">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{entry.category}</span>
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {entry.toolName}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 truncate font-mono">
                    {entry.summary}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenTool(entry.toolId)}
                    aria-label={`Open ${entry.toolName}`}
                    className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveEntry(entry.id)}
                    aria-label="Delete history entry"
                    className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmClear}
        title="Clear all tool history?"
        description="This deletes your recently opened list and local activity log from this browser. Your notes, tasks, and favorites remain intact."
        confirmLabel="Clear History"
        danger
        onConfirm={handleClearAll}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
};
