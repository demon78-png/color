# Color Sorting Game — Release Notes (v1.0.0)

**Version:** `1.0.0`  
**Architecture:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (100% client-side, offline-capable Progressive Web App)

---

## Highlights & Key Features

### Dual Puzzle Modes & 1,000 Deterministic Levels
- **Water Sort Mode (Levels 1–500):** Tap-to-select and pour matching colored liquid layers across glass bottles with layered SVG graphics and smooth pour feedback.
- **Ball Sort Mode (Levels 1–500):** Lift and drop solid spheres across crystal tubes with distinct visual geometry and rules.
- **Validated Deterministic Generation:** Every level from 1 to 500 in both modes (1,000 levels total) uses deterministic seeded layouts validated end-to-end before release, paired with par move targets and 1–3 star efficiency ratings.
- **Dead-End Detection:** Live move detection alerts you when no valid pours or ball moves remain, offering immediate recovery options (Undo, Extra Bottle/Tube, or Restart).

### Daily Challenges & Streak Progression
- **Fresh Daily Puzzle:** A deterministic daily puzzle generated per local calendar date, alternating between Water Sort and Ball Sort.
- **Daily Challenge Reward & Streak Tracking:** Earn **+50 coins** for your first clear each day, view a 7-day completion calendar strip, and track your current and best streaks.
- **Safe Midnight Rollover:** Detects local date rollovers seamlessly when returning to or playing at midnight.

### Economy, Boosters, Rewards & Achievements
- **Starter Balance & Fair Progression:** Start with 250 coins and starter boosters, earning +25 coins on first level clears plus cumulative star bonuses (+5 coins for 2★, +10 coins for 3★).
- **In-Game Boosters:**
  - **Undo Move** (`20` coins) — Rewind your previous pour or ball move.
  - **Smart Hint** (`30` coins) — Highlights a helpful valid move on the current board.
  - **Extra Bottle / Extra Tube** (`100` coins) — Adds an empty container mid-puzzle for extra maneuvering room.
- **Rewards & Star Chests:** 7-day Daily Reward cycle and milestone Star Chests unlocked by earning stars across both modes.
- **6 Unlockable Achievements:** Earned automatically with one-time, idempotent coin payouts (`First Ripple`, `Crystal Alchemist`, `Perfect Alignment`, `Sphere Tactician`, `Dual Specialist`, and `Weekly Ritual`).

### Local Save System, Recovery & Multi-Tab Safety
- **Active Puzzle Persistence:** Mid-game moves, container states, extra bottles/tubes, and undo history are preserved across Settings visits, pauses, navigation, and browser refreshes.
- **Automatic Backups & Migration:** Versioned `v1` save format with automatic migration from legacy `v0` saves and secondary backup recovery if primary storage is damaged.
- **JSON Export & Import:** Download portable `.json` save backups from Settings, preview summary stats before restoring, and preserve duplicate-reward protection.
- **Multi-Tab Conflict & Safe PWA Update Protection:** Detects newer writes from another browser tab and blocks unsafe PWA update reloads until pending progress saves cleanly or tab conflicts are resolved.

### Progressive Web App (PWA), Accessibility & Platform Polish
- **Offline Play:** Precached Workbox service worker allows full gameplay, level progression, and local saving without an internet connection.
- **Hardware / Gesture Back Support:** Navigating or pressing Back on Android/mobile browsers closes topmost modals, pauses active puzzles instead of losing progress, returns cleanly from Settings or secondary screens, and exits only when idle on the Main Menu.
- **Desktop Keyboard & Fullscreen Controls:** Full keyboard play (`1–0` container select, `←/→` focus navigation, `Enter`/`Space` confirm, `Z` Undo, `H` Hint, `R` Restart, `M` Mute, `P` Pause, `F` Fullscreen toggle, `Esc` pause/dismiss).
- **Audio & Accessibility Options:** Independent Master Mute, Sound Effects, Ambient Music, Haptics, Colorblind Symbols (high-contrast letter markers on liquids and balls), and Reduced Motion mode, with automatic audio suspend/resume when backgrounding tabs.

---

## Platform Compatibility

| Platform | Support Status | Notes |
| --- | --- | --- |
| **Desktop Browsers** (Chrome, Edge, Firefox, Safari) | Supported | Full mouse, keyboard, responsive layout, and Fullscreen support (`F` or HUD button where supported by the browser). |
| **Desktop PWA** (Chrome / Edge) | Supported | Installable standalone window with offline caching and local storage persistence. |
| **Android Browser & PWA** (Chrome / Edge on Android) | Supported | Responsive mobile layout, safe-area notch padding, overscroll containment, touch targets, installable home-screen PWA, and Back navigation integration. |
| **iOS / iPadOS Safari** | Supported via Web / Home Screen | Playable in Safari and installable via **Share → Add to Home Screen** (note Safari limitations below). |
| **itch.io HTML5 Web Hosting** | Ready (`dist/`) | Production build uses relative `./` asset and manifest paths so subpath hosting works cleanly. |
| **Native Mobile / Desktop Binaries** (`.apk`, `.aab`, `.exe`, `.dmg`) | Not included | This repository delivers a web and PWA build only; no native Capacitor, Cordova, Electron, or Tauri wrappers are bundled. |

---

## Known Limitations

- **Local-Only Storage:** All progress, coins, streaks, and settings are stored locally per browser origin via `localStorage` and `sessionStorage`. There is no cloud account or automatic cross-device sync (use **Export Save File** / **Import Save File** in Settings to transfer progress manually).
- **Browser Data Clearing:** Clearing browser site data or uninstalling a browser profile without exporting a `.json` backup permanently removes local progress on that device.
- **iOS Safari Differences:** WebKit on iOS does not expose `beforeinstallprompt` (so installation uses Safari's **Share → Add to Home Screen** flow) and may restrict the browser Fullscreen API on iPhone.
- **No Native Store Packages:** Standalone Android APK/AAB or desktop `.exe`/`.dmg` installers are not generated by this web repository.
- **Physical Device Verification:** Automated checks cover logic, all 1,000 levels, production bundles, and headless Chromium desktop/mobile viewports; hardware Back gestures, haptics, and battery/OS lifecycle behavior on physical Android/iOS devices should be spot-checked on target hardware before public release.
