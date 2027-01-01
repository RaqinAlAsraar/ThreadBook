import { Component } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-dvh bg-bgMain text-textMain flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-bgCard border border-borderMain rounded-2xl p-6 text-center shadow-lg">
            <div className="size-12 rounded-full bg-red-500/10 border border-red-500/25 text-red-600 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="size-5" aria-hidden="true" />
            </div>
            <h1 className="text-lg font-semibold text-textHeaderTitle mb-1.5">
              Something went wrong
            </h1>
            <p className="text-xs text-textCardSub mb-5 break-words font-mono">
              {this.state.error?.message || 'Unexpected rendering error'}
            </p>
            <div className="flex items-center justify-center gap-2.5">
              <a
                href="/"
                className="h-9 px-4 rounded-xl bg-bgSubtle border border-borderMain text-sm font-medium text-textMain inline-flex items-center"
              >
                Go Home
              </a>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="h-9 px-4 rounded-xl bg-brandAccent text-brandFg text-sm font-medium inline-flex items-center gap-1.5"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>Reload</span>
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
