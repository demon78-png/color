import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canRestoreFocusTo,
  clearOpenModalStackForTests,
  hasOpenModal,
  isTopmostModal,
  registerOpenModal,
  resolveTabTrapTarget,
  unregisterOpenModal,
} from './modalFocus';

test('resolveTabTrapTarget wraps Tab and Shift+Tab inside modal focusables', () => {
  const dialog = { id: 'dialog' };
  const closeBtn = { id: 'close' };
  const middleBtn = { id: 'middle' };
  const confirmBtn = { id: 'confirm' };
  const focusables = [closeBtn, middleBtn, confirmBtn];

  // Forward Tab on last focusable wraps to first
  assert.equal(resolveTabTrapTarget(focusables, confirmBtn, dialog, false), closeBtn);
  // Shift+Tab on first focusable wraps to last
  assert.equal(resolveTabTrapTarget(focusables, closeBtn, dialog, true), confirmBtn);
  // Inner focus allows normal native Tab progression
  assert.equal(resolveTabTrapTarget(focusables, middleBtn, dialog, false), null);
  assert.equal(resolveTabTrapTarget(focusables, middleBtn, dialog, true), null);
  // Focus outside focusables (e.g. dialog panel or outside node) snaps inside cleanly
  assert.equal(resolveTabTrapTarget(focusables, dialog, dialog, false), closeBtn);
  assert.equal(resolveTabTrapTarget(focusables, dialog, dialog, true), confirmBtn);
  assert.equal(resolveTabTrapTarget(focusables, null, dialog, false), closeBtn);
  assert.equal(resolveTabTrapTarget(focusables, null, dialog, true), confirmBtn);
});

test('resolveTabTrapTarget keeps focus on dialog itself when no focusables exist', () => {
  const dialog = { id: 'empty-dialog' };
  assert.equal(resolveTabTrapTarget([], dialog, dialog, false), dialog);
  assert.equal(resolveTabTrapTarget([], dialog, dialog, true), dialog);
  assert.equal(resolveTabTrapTarget([], null, dialog, false), dialog);
});

test('canRestoreFocusTo restores only connected, enabled, visible elements', () => {
  const validEl = {
    focus: () => {},
    isConnected: true,
    disabled: false,
    getAttribute: () => null,
    getClientRects: () => ({ length: 1 }),
  };
  assert.equal(canRestoreFocusTo(validEl), true);

  assert.equal(canRestoreFocusTo(null), false);
  assert.equal(canRestoreFocusTo({ ...validEl, isConnected: false }), false);
  assert.equal(canRestoreFocusTo({ ...validEl, disabled: true }), false);
  assert.equal(
    canRestoreFocusTo({
      ...validEl,
      getAttribute: (name: string) => (name === 'aria-disabled' ? 'true' : null),
    }),
    false,
  );
  assert.equal(
    canRestoreFocusTo({ ...validEl, getClientRects: () => ({ length: 0 }) }),
    false,
  );
});

test('active modal stack enforces single topmost Escape ownership', () => {
  clearOpenModalStackForTests();
  assert.equal(hasOpenModal(), false);

  registerOpenModal('pause-modal');
  assert.equal(hasOpenModal(), true);
  assert.equal(isTopmostModal('pause-modal'), true);

  registerOpenModal('confirm-modal');
  assert.equal(isTopmostModal('pause-modal'), false);
  assert.equal(isTopmostModal('confirm-modal'), true);

  unregisterOpenModal('confirm-modal');
  assert.equal(isTopmostModal('pause-modal'), true);

  unregisterOpenModal('pause-modal');
  assert.equal(hasOpenModal(), false);
});
