# Color Sorting Game — Installation & Usage Guide (v1.0.0)

**Color Sorting Game** is a 100% client-side, offline-capable web application and Progressive Web App (PWA). No account, API key, or internet connection is required after initial load.

---

## 1. Playing in a Desktop Browser

1. Open the hosted game URL (or local server URL) in a modern browser such as **Google Chrome**, **Microsoft Edge**, **Mozilla Firefox**, or **Safari**.
2. Click **Play Water Sort**, **Play Ball Sort**, or **Daily Challenge** from the Main Menu.
3. Optional desktop shortcuts:
   - `1–0`: Select containers 1–10
   - `←` / `→`: Move focus between containers
   - `Enter` / `Space`: Lift, move, or pour
   - `Z` / `H` / `R`: Undo / Hint / Restart
   - `M`: Master Mute toggle
   - `P` / `Esc`: Pause menu / close dialog
   - `F`: Toggle Fullscreen mode (in browsers that support the Fullscreen API)

### Running the Production Build Locally

If you are hosting or testing from source:

```bash
npm install
npm run build
npm run preview
```

Then open the local preview URL shown in your terminal. The built `dist/` folder uses relative `./` paths and can also be uploaded directly as a static ZIP (for example, to itch.io HTML5 hosting) or served by any static HTTPS web server.

---

## 2. Installing as a Desktop PWA (Chrome / Edge)

Installing the app lets you launch it in its own standalone window and play offline anytime.

1. Open **Color Sorting Game** over HTTPS (or `localhost`) in **Chrome** or **Edge**.
2. Either:
   - Open **Settings → Local Save, Backup & Offline** and click **Install App** (when prompted by your browser), **or**
   - Click the **Install** icon in your browser's address bar / browser menu (**Install Color Sorting Game…**).
3. Confirm **Install**. The app opens as a standalone desktop application and appears in your OS app launcher or Start Menu.

---

## 3. Playing & Installing on Android (Chrome / Edge)

> **Note on Native Packages:** This release is delivered as a mobile web app and installable PWA. It does not distribute a standalone `.apk` or `.aab` package; installing the PWA adds a full-screen launcher icon and offline cache directly through Android Chrome or Edge.

1. Open the game URL in **Chrome** or **Edge** on Android.
2. To install to your home screen for standalone full-screen play:
   - Open **Settings** inside the game and tap **Install App** when available, **or**
   - Open the browser menu (`⋮`) and tap **Install app** or **Add to Home screen**.
3. Launch **Color Sorting Game** from your Android home screen or app drawer.
4. **Android Back Button Behavior:**
   - If a dialog or pause overlay is open, pressing Back closes the topmost dialog.
   - During an active puzzle, pressing Back pauses the game safely so your current moves are never discarded.
   - From **Settings** opened during a puzzle, pressing Back returns you cleanly to that puzzle.
   - Pressing Back on the idle Main Menu exits the app.

### Note for iPhone / iPad (iOS Safari)

Safari on iOS uses manual home-screen installation:

1. Open the game URL in **Safari**.
2. Tap the **Share** button (`↑`) in the Safari toolbar.
3. Scroll down and tap **Add to Home Screen**, then confirm **Add**.

---

## 4. Playing Offline & Updating Safely

- **Enable Offline Access:** Visit the game once while online so your browser installs the service worker and caches the game assets (levels, icons, styles, and scripts).
- **Playing Offline:** Once cached, launching the game without Wi-Fi or cellular data works seamlessly. **Settings** displays `Offline Mode · Playing Locally`, and all moves, level clears, rewards, and Daily Challenges continue saving locally.
- **PWA Updates:** When a new version is detected online, an update banner appears at the top of the screen:
  - Clicking **Reload** flushes any pending save to disk first, then reloads into the updated version while keeping your active puzzle screen and moves intact.
  - If a storage error or multi-tab conflict is active, the reload is intentionally paused so progress is never overwritten or lost; resolve the issue first, then click **Retry Update**.

---

## 5. Managing Save Data & Backups

All progress is stored locally in your browser. To protect or transfer your progress across browsers or devices:

1. Open **Settings** (from the Main Menu or Pause menu).
2. Under **Local Save, Backup & Offline**:
   - **Export Save File:** Downloads a portable `.json` backup containing your profile, coins, stars, completed levels, achievements, boosters, and Daily Challenge streaks.
   - **Import Save File:** Select a previously exported `.json` file, inspect the preview summary (player name, coins, Water/Ball progress, stars), and confirm to restore it.
   - **Multi-Tab Conflict Resolution:** If two tabs update the save simultaneously, Settings displays an alert letting you choose **Reload Newer Save** or **Keep This Tab’s Progress**.
   - **Reset Local Save Data:** Clears all local saves, active puzzles, and backups on the current browser after confirmation. Export a backup first if you may want your progress back later.

---

## 6. Troubleshooting

| Issue | Likely Cause & Resolution |
| --- | --- |
| **Save warning / "Storage Warning (In-Memory Active)" or PWA update waiting** | Browser storage (`localStorage`) is full or restricted (e.g., private browsing quota). Export a `.json` backup from **Settings**, clear unused site storage for other tabs, then retry or import your backup. |
| **"Another open tab updated your save" banner** | Two browser tabs modified your save concurrently. Open **Settings** and choose either **Reload Newer Save** or **Keep This Tab’s Progress**. |
| **No sound on launch** | Browsers block Web Audio until your first tap or keypress. Interact with any button or bottle/tube, and verify **Settings → Master Mute** is off and **Sound Effects** is enabled. |
| **Install App button does not appear** | The app may already be running in standalone installed mode, your browser may require HTTPS, or you are on iOS Safari (use **Share → Add to Home Screen** instead). |
| **Offline mode shows cached older version or fails to load offline** | Ensure you loaded the site once while online until the page finished loading (without Incognito/Private mode blocking service workers). When online, use the update banner's **Reload** button if a new version is waiting. |
| **Corrupted primary save notice** | If primary storage became corrupted, the game automatically restores from its local backup and notifies you. Exporting a periodic `.json` backup gives an extra off-browser safety copy. |
