import React, {useMemo} from 'react';
import {getToolById} from '../registry/toolsRegistry';
import {useApp} from '../storage/settingsContext';
import {EmptyState} from '../components/ui/EmptyState';
import {ToolCard} from '../components/ui/ToolCard';

interface FavoritesViewProps {
  onOpenTool: (toolId: string) => void;
  onBrowseAll: () => void;
}

export const FavoritesView: React.FC<FavoritesViewProps> = ({onOpenTool, onBrowseAll}) => {
  const {favorites} = useApp();

  const tools = useMemo(
    () => favorites.map((id) => getToolById(id)).filter((t): t is NonNullable<typeof t> => !!t),
    [favorites]
  );

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Favorite Tools
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums">
          {tools.length} pinned {tools.length === 1 ? 'tool' : 'tools'} stored locally on your device.
        </p>
      </div>

      {tools.length === 0 ? (
        <EmptyState
          title="No favorite tools yet"
          description="Tap the star button on any tool card or tool screen to pin it here for instant offline access."
          actionLabel="Browse All Tools"
          onAction={onBrowseAll}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {tools.map((tool) => (
            <ToolCard key={tool.id} tool={tool} onOpen={onOpenTool} />
          ))}
        </div>
      )}
    </div>
  );
};
