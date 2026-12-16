const activeModalStack: string[] = [];

export function registerOpenModal(id: string): void {
  const existingIndex = activeModalStack.indexOf(id);
  if (existingIndex !== -1) {
    activeModalStack.splice(existingIndex, 1);
  }
  activeModalStack.push(id);
}

export function unregisterOpenModal(id: string): void {
  const index = activeModalStack.indexOf(id);
  if (index !== -1) {
    activeModalStack.splice(index, 1);
  }
}

export function isTopmostModal(id: string): boolean {
  return (
    activeModalStack.length > 0 &&
    activeModalStack[activeModalStack.length - 1] === id
  );
}

export function hasOpenModal(): boolean {
  return activeModalStack.length > 0;
}

export function clearOpenModalStackForTests(): void {
  activeModalStack.length = 0;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function isElementVisibleForFocus(el: HTMLElement): boolean {
  if (el.closest('[aria-hidden="true"]')) {
    return false;
  }
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return false;
    }
  }
  return el.getClientRects().length > 0;
}

export function getFocusableModalElements(dialogElement: HTMLElement): HTMLElement[] {
  const candidates = Array.from(
    dialogElement.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  );
  return candidates.filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') {
      return false;
    }
    return isElementVisibleForFocus(el);
  });
}

/**
 * Computes which element should receive focus on Tab / Shift+Tab inside an open modal,
 * or null when native Tab order inside the dialog already remains trapped.
 */
export function resolveTabTrapTarget<T>(
  focusables: readonly T[],
  activeElement: T | null,
  dialogElement: T | null,
  shiftKey: boolean,
): T | null {
  if (focusables.length === 0) {
    return dialogElement;
  }

  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const activeIndex = activeElement ? focusables.indexOf(activeElement) : -1;

  if (activeIndex === -1) {
    return shiftKey ? last : first;
  }

  if (shiftKey && activeIndex === 0) {
    return last;
  }

  if (!shiftKey && activeIndex === focusables.length - 1) {
    return first;
  }

  return null;
}

export interface FocusTargetLike {
  focus?: (options?: { preventScroll?: boolean }) => void;
  isConnected?: boolean;
  disabled?: boolean;
  getAttribute?: (name: string) => string | null;
  getClientRects?: () => { length: number };
}

export function canRestoreFocusTo(
  el: FocusTargetLike | null | undefined,
): el is FocusTargetLike & { focus: (options?: { preventScroll?: boolean }) => void } {
  if (!el || typeof el.focus !== 'function') {
    return false;
  }
  if (el.isConnected === false) {
    return false;
  }
  if (el.disabled === true) {
    return false;
  }
  if (typeof el.getAttribute === 'function' && el.getAttribute('aria-disabled') === 'true') {
    return false;
  }
  if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) {
    return false;
  }
  return true;
}
