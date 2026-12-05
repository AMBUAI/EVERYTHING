import React from 'react';
import {ChevronRight} from 'lucide-react';
import type {SuiteDefinition} from '../../types/tool';
import {SuiteIcon} from './SuiteIcon';

interface CategoryCardProps {
  suite: SuiteDefinition;
  toolCount: number;
  onSelect: (suiteId: string) => void;
}

export const CategoryCard: React.FC<CategoryCardProps> = ({suite, toolCount, onSelect}) => {
  return (
    <button
      type="button"
      onClick={() => onSelect(suite.id)}
      className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col justify-between gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
            <SuiteIcon name={suite.iconName} className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Suite {String(suite.number).padStart(2, '0')} · {toolCount} tools
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {suite.name}
            </h3>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" aria-hidden="true" />
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
        {suite.description}
      </p>
    </button>
  );
};
