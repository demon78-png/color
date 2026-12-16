import React from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { GameButton } from './GameButton';
import { GlassPanel } from './GlassPanel';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'An unexpected rendering issue interrupted this view.';
    return {
      hasError: true,
      errorMessage: message,
    };
  }

  componentDidCatch(error: unknown): void {
    // Keep console logging minimal in production for diagnostics
    if (typeof console !== 'undefined') {
      console.error('Uncaught UI error:', error);
    }
  }

  handleReturnToTitle = (): void => {
    try {
      window.sessionStorage.removeItem('color_sorting_session_screen_v1');
    } catch {
      // Ignore storage errors
    }
    this.setState({ hasError: false, errorMessage: '' });
    window.location.assign('./');
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="app-backdrop min-h-[100dvh] w-full text-slate-100 flex items-center justify-center p-4 safe-area-shell">
        <GlassPanel className="max-w-md w-full p-6 sm:p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center text-rose-300">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-white">
              Something Went Wrong
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Your local saves and progression remain safely stored on this device.
            </p>
            <p className="text-xs text-slate-400 break-words">
              {this.state.errorMessage}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <GameButton
              variant="primary"
              fullWidth
              className="px-3 text-sm"
              onClick={() => window.location.reload()}
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Reload Game</span>
            </GameButton>
            <GameButton
              variant="secondary"
              fullWidth
              className="px-3 text-sm"
              onClick={this.handleReturnToTitle}
            >
              <Home className="w-4 h-4 shrink-0" />
              <span>Return to Title</span>
            </GameButton>
          </div>
        </GlassPanel>
      </div>
    );
  }
}
