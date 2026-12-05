import React, {createContext, useContext, useState} from 'react';
import {AlertTriangle, ArrowLeft, Check, Copy, Info, RotateCcw, Share2, Star, WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../../hooks/useOnlineStatus';
import {useApp} from '../../storage/settingsContext';
import type {ToolDefinition} from '../../types/tool';
import {AvailabilityLabel} from './AvailabilityLabel';

export const ToolResetContext = createContext<(() => void) | null>(null);

interface ToolShellProps {
  tool: ToolDefinition;
  onBack: () => void;
  onSelectSuite?: (suiteId: string) => void;
  children: React.ReactNode;
  explanation?: string;
  onReset?: () => void;
  copyText?: string;
  shareTitle?: string;
  shareText?: string;
}

export const ToolShell: React.FC<ToolShellProps> = ({
  tool,
  onBack,
  onSelectSuite,
  children,
  explanation,
  onReset,
  copyText,
  shareTitle,
  shareText,
}) => {
  const {isFavorite, toggleFavorite, showToast} = useApp();
  const contextReset = useContext(ToolResetContext);
  const effectiveReset = onReset ?? contextReset ?? undefined;
  const isOnline = useOnlineStatus();
  const [showInfo, setShowInfo] = useState(false);
  const [copied, setCopied] = useState(false);
  const [onlineConsent, setOnlineConsent] = useState(false);
  const fav = isFavorite(tool.id);

  const handleCopy = async () => {
    if (!copyText) return;
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
      showToast('Copied result to clipboard', 'success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Clipboard access was denied by browser', 'error');
    }
  };

  const handleShare = async () => {
    const text = shareText || copyText || tool.description;
    if (navigator.share) {
      try {
        await navigator.share({title: shareTitle || tool.name, text});
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Share text copied to clipboard', 'info');
    } catch {
      showToast('Unable to share from this browser', 'error');
    }
  };

  const needsOnlineGate = tool.availability === 'ONLINE_REQUIRED' && !onlineConsent;

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 -ml-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => onSelectSuite?.(tool.suiteId)}
              className="hover:text-slate-900 dark:hover:text-white truncate"
            >
              {tool.category}
            </button>
            <span aria-hidden="true" className="hidden sm:inline">/</span>
            <span className="hidden sm:inline truncate">{tool.subcategory}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {explanation && (
              <button
                type="button"
                onClick={() => setShowInfo((s) => !s)}
                aria-expanded={showInfo}
                className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Info className="w-4 h-4" />
                <span className="hidden sm:inline">How it works</span>
              </button>
            )}
            {effectiveReset && (
              <button
                type="button"
                onClick={effectiveReset}
                className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}
            {copyText && (
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleShare}
              aria-label="Share tool result"
              className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => toggleFavorite(tool.id)}
              aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
              className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
            >
              <Star className={`w-4 h-4 ${fav ? 'fill-amber-400 text-amber-500' : ''}`} />
            </button>
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {tool.batchNumber && (
              <span className="font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                #{tool.batchNumber}
              </span>
            )}
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {tool.name}
            </h1>
            <AvailabilityLabel availability={tool.availability} />
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            {tool.description}
          </p>
          {(tool.requiredPermissions.length > 0 || tool.dependencies.length > 0) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              {tool.requiredPermissions.length > 0 && (
                <span>Permissions: {tool.requiredPermissions.join(', ')}</span>
              )}
              {tool.dependencies.length > 0 && (
                <span>Engine / Providers: {tool.dependencies.join(', ')}</span>
              )}
            </div>
          )}
        </div>

        {showInfo && explanation && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 p-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {explanation}
          </div>
        )}
      </div>

      {/* Offline warning for online-required tools */}
      {tool.availability === 'ONLINE_REQUIRED' && !isOnline && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
          <WifiOff className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Internet connection required</p>
            <p className="text-xs mt-0.5 opacity-90">
              You appear to be offline. This tool queries external providers ({tool.dependencies.join(', ') || 'network endpoints'}) and cannot fabricate live results offline.
            </p>
          </div>
        </div>
      )}

      {/* Privacy consent gate for Online Required tools */}
      {needsOnlineGate ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                External Network Request Disclosure
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                This tool sends only the query you enter (such as a domain, URL, IP, currency pair, or coordinates) to{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {tool.dependencies.length ? tool.dependencies.join(', ') : 'the requested external host / proxy'}
                </strong>
                . Personal local files and vault data are never uploaded.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setOnlineConsent(true)}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-medium transition-colors"
            >
              Continue to Online Tool
            </button>
          </div>
        </div>
      ) : (
        children
      )}
    </div>
  );
};
