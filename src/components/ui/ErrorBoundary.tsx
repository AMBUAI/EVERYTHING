import React from 'react';
import {AlertTriangle, Home, RotateCcw} from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  toolName?: string;
  onBackHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {hasError: false, errorMessage: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected runtime error occurred inside this tool.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-2xl mx-auto rounded-xl border border-rose-300 dark:border-rose-900 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {this.props.toolName ? `${this.props.toolName} encountered an error` : 'Module error'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 font-mono break-words">
                {this.state.errorMessage}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => this.setState({hasError: false, errorMessage: ''})}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>
            {this.props.onBackHome && (
              <button
                type="button"
                onClick={() => {
                  this.setState({hasError: false, errorMessage: ''});
                  this.props.onBackHome?.();
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Back to Workbench</span>
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
