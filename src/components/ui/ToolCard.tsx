import React from 'react';
import {Star} from 'lucide-react';
import {getSuiteById} from '../../registry/toolsRegistry';
import {useApp} from '../../storage/settingsContext';
import type {ToolDefinition} from '../../types/tool';
import {AvailabilityLabel} from './AvailabilityLabel';
import {SuiteIcon} from './SuiteIcon';

interface ToolCardProps {
  tool: ToolDefinition;
  onOpen: (toolId: string) => void;
  compact?: boolean;
}

export const ToolCard: React.FC<ToolCardProps> = ({tool, onOpen, compact = false}) => {
  const {isFavorite, toggleFavorite} = useApp();
  const fav = isFavorite(tool.id);
  const suite = getSuiteById(tool.suiteId);

  return (
    <div className="group relative flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 transition-colors hover:border-slate-300 dark:hover:border-slate-700">
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpen(tool.id)}
          className="flex items-start gap-3 text-left flex-1 min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
        >
          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 mt-0.5">
            <SuiteIcon name={suite?.iconName || 'Calculator'} className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              {tool.batchNumber && (
                <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                  #{tool.batchNumber}
                </span>
              )}
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                {tool.name}
              </h3>
            </div>
            {!compact && (
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                {tool.description}
              </p>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(tool.id);
          }}
          aria-label={fav ? `Remove ${tool.name} from favorites` : `Add ${tool.name} to favorites`}
          className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-lg text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          <Star className={`w-4 h-4 ${fav ? 'fill-amber-400 text-amber-500' : ''}`} />
        </button>
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <AvailabilityLabel availability={tool.availability} />
        <span className="truncate text-[11px]">{tool.subcategory}</span>
      </div>
    </div>
  );
};
