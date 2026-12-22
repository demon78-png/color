import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './IconButton';
import {
  canRestoreFocusTo,
  getFocusableModalElements,
  isTopmostModal,
  registerOpenModal,
  resolveTabTrapTarget,
  unregisterOpenModal,
} from './modalFocus';

interface ModalDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  backdropOverlay?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}

export const ModalDialog: React.FC<ModalDialogProps> = ({
  open,
  title,
  subtitle,
  maxWidthClass = 'max-w-md',
  backdropOverlay,
  onClose,
  children,
}) => {
  const titleId = useId();
  const modalInstanceId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    registerOpenModal(modalInstanceId, () => onCloseRef.current());

    const focusIntoDialog = () => {
      const dialogEl = panelRef.current;
      if (!dialogEl) return;
      const focusables = getFocusableModalElements(dialogEl);
      const initialTarget = focusables[0] ?? dialogEl;
      initialTarget.focus({ preventScroll: true });
    };

    focusIntoDialog();

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopmostModal(modalInstanceId)) return;

      if (event.key === 'Escape') {
        if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const dialogEl = panelRef.current;
        if (!dialogEl) return;
        const focusables = getFocusableModalElements(dialogEl);
        const activeEl = document.activeElement as HTMLElement | null;
        const activeInside = activeEl ? dialogEl.contains(activeEl) : false;
        const nextTarget = resolveTabTrapTarget(
          focusables,
          activeInside ? activeEl : null,
          dialogEl,
          event.shiftKey,
        );
        if (nextTarget) {
          event.preventDefault();
          nextTarget.focus({ preventScroll: true });
        }
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      if (!isTopmostModal(modalInstanceId)) return;
      const dialogEl = panelRef.current;
      if (!dialogEl) return;
      const target = event.target as Node | null;
      if (target && dialogEl.contains(target)) {
        return;
      }
      const focusables = getFocusableModalElements(dialogEl);
      const fallbackTarget = focusables[0] ?? dialogEl;
      fallbackTarget.focus({ preventScroll: true });
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
      unregisterOpenModal(modalInstanceId);

      const previousEl = previousFocusRef.current;
      previousFocusRef.current = null;
      if (canRestoreFocusTo(previousEl)) {
        previousEl.focus({ preventScroll: true });
      }
    };
  }, [open, modalInstanceId]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#040714]/80 backdrop-blur-sm overflow-y-auto overscroll-y-contain"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCloseRef.current();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative w-full ${maxWidthClass} glass-panel rounded-3xl p-5 sm:p-7 shadow-2xl animate-modal-enter my-auto focus:outline-none`}
      >
        {backdropOverlay}
        <div className="relative z-10">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div className="min-w-0">
              <h2 id={titleId} className="font-display text-2xl font-bold text-white leading-tight">
                {title}
              </h2>
              {subtitle && (
                <p className="text-sm text-slate-300/80 mt-1 leading-relaxed">{subtitle}</p>
              )}
            </div>
            <IconButton
              variant="subtle"
              size="sm"
              onClick={() => onCloseRef.current()}
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </IconButton>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
};
