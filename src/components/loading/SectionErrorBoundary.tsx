import React from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import {
  formatLoadingErrorMessage,
  SCREEN_LOADING_META,
} from '../../loading/loadingCoordinator';
import type { AppScreen } from '../../types/game';
import { GameButton } from '../shared/GameButton';
import { GlassPanel } from '../shared/GlassPanel';

interface SectionErrorBoundaryProps {
  screen: AppScreen;
  retryKey: number;
  onRetry: () => void;
  onReturnMainMenu: () => void;
  children: React.ReactNode;
}

interface SectionErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Isolates lazy chunk or section initialization errors so saved progress and
 * active runs remain safe, loading stops immediately, and the player can retry
 * cleanly without reloading the entire application.
 */
export class SectionErrorBoundary extends React.Component<
  SectionErrorBoundaryProps,
  SectionErrorBoundaryState
> {
  constructor(props: SectionErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: unknown): SectionErrorBoundaryState {
    const message =
      error instanceof Error && error.message.trim().length > 0
        ? error.message.trim()
        : 'This section could not finish loading.';
    return {
      hasError: true,
      errorMessage: message,
    };
  }

  componentDidUpdate(prevProps: SectionErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      (prevProps.screen !== this.props.screen ||
        prevProps.retryKey !== this.props.retryKey)
    ) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const meta = SCREEN_LOADING_META[this.props.screen];

    return (
      <div
        className="flex-1 min-h-[60vh] w-full flex items-center justify-center px-5 py-8"
        role="alert"
        data-testid="section-error-view"
      >
        <GlassPanel className="max-w-md w-full p-6 sm:p-7 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/15 border border-rose-400/35 flex items-center justify-center text-rose-300">
            <AlertTriangle className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-bold text-white">
              Could not load {meta.title}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Your local save and active run remain safely stored on this device.
            </p>
            <p className="text-xs text-slate-400 break-words">
              {formatLoadingErrorMessage(this.state.errorMessage, meta.title)}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <GameButton
              variant="primary"
              fullWidth
              onClick={this.props.onRetry}
              data-testid="section-retry-btn"
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Retry</span>
            </GameButton>
            {this.props.screen !== 'main_menu' && (
              <GameButton
                variant="secondary"
                fullWidth
                onClick={this.props.onReturnMainMenu}
                data-testid="section-back-menu-btn"
              >
                <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Main Menu</span>
              </GameButton>
            )}
          </div>
        </GlassPanel>
      </div>
    );
  }
}
