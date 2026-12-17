import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP_NAME, APP_VERSION } from '../config/appInfo';
import {
  clearOpenModalStackForTests,
  dismissTopmostModal,
  getOpenModalCount,
  hasOpenModal,
  registerOpenModal,
  subscribeModalStack,
  unregisterOpenModal,
} from '../components/shared/modalFocus';

const ROOT = path.resolve(import.meta.dirname, '../..');

test('release metadata matches between appInfo, package.json, package-lock.json, and index.html', () => {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'),
  ) as { name?: string; version?: string };
  const lock = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'),
  ) as {
    name?: string;
    version?: string;
    packages?: Record<string, { name?: string; version?: string }>;
  };
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.name, 'color-sorting-game');
  assert.equal(pkg.version, APP_VERSION);
  assert.equal(lock.name, pkg.name);
  assert.equal(lock.version, APP_VERSION);
  assert.equal(lock.packages?.['']?.name, pkg.name);
  assert.equal(lock.packages?.['']?.version, APP_VERSION);

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, new RegExp(`<title>${APP_NAME}</title>`));
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /<meta name="color-scheme" content="dark" \/>/);
  assert.match(html, /href="\.\/apple-touch-icon\.png"/);
  assert.match(html, /href="\.\/icon\.svg"/);
});

test('vite and PWA manifest configuration preserves relative itch.io paths and required icons', () => {
  const viteConfig = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
  assert.match(viteConfig, /base:\s*'\.\/'/);
  assert.match(viteConfig, /id:\s*'\.\/'/);
  assert.match(viteConfig, /start_url:\s*'\.\/'/);
  assert.match(viteConfig, /scope:\s*'\.\/'/);
  assert.match(viteConfig, /display:\s*'standalone'/);
  assert.match(viteConfig, /navigateFallback:\s*'index\.html'/);

  const requiredPublicAssets = [
    'icon.svg',
    'apple-touch-icon.png',
    'pwa-192x192.png',
    'pwa-512x512.png',
    'pwa-maskable-512x512.png',
  ];
  for (const asset of requiredPublicAssets) {
    assert.equal(
      fs.existsSync(path.join(ROOT, 'public', asset)),
      true,
      `Expected public/${asset} to exist for PWA and platform packaging`,
    );
  }
});

test('modalFocus stack dismisses topmost open modal and notifies subscribers', () => {
  clearOpenModalStackForTests();
  const dismissed: string[] = [];
  let notifications = 0;

  const unsubscribe = subscribeModalStack(() => {
    notifications += 1;
  });

  assert.equal(hasOpenModal(), false);
  assert.equal(getOpenModalCount(), 0);
  assert.equal(dismissTopmostModal(), false);

  registerOpenModal('modal-a', () => dismissed.push('a'));
  assert.equal(getOpenModalCount(), 1);
  registerOpenModal('modal-b', () => dismissed.push('b'));
  assert.equal(hasOpenModal(), true);
  assert.equal(getOpenModalCount(), 2);
  assert.equal(notifications, 2);

  assert.equal(dismissTopmostModal(), true);
  assert.deepEqual(dismissed, ['b']);

  unregisterOpenModal('modal-b');
  assert.equal(getOpenModalCount(), 1);
  assert.equal(dismissTopmostModal(), true);
  assert.deepEqual(dismissed, ['b', 'a']);

  unregisterOpenModal('modal-a');
  assert.equal(getOpenModalCount(), 0);
  assert.equal(hasOpenModal(), false);
  unsubscribe();
});

test('global styles and viewport preserve native document scrolling and pinch-to-zoom', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /user-scalable\s*=\s*(?:no|0)/i);
  assert.doesNotMatch(html, /maximum-scale\s*=\s*1(?:\.0+)?(?:\D|$)/i);

  const themeCss = fs.readFileSync(path.join(ROOT, 'src/styles/theme.css'), 'utf8');
  assert.doesNotMatch(themeCss, /html\s*,\s*body\s*\{[^}]*overflow-x\s*:\s*hidden/s);
  assert.doesNotMatch(themeCss, /\bbody\s*\{[^}]*overflow-x\s*:\s*hidden/s);
  assert.doesNotMatch(themeCss, /\bbody\s*\{[^}]*overscroll-behavior-y\s*:\s*contain/s);
  assert.doesNotMatch(themeCss, /touch-action\s*:\s*none/i);
  assert.match(themeCss, /\bhtml\s*\{[^}]*overflow-x\s*:\s*clip/s);
  assert.match(themeCss, /\bbody\s*\{[^}]*overflow-x\s*:\s*clip/s);
});

