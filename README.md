# Color Sorting Game

A cross-platform dual-mode puzzle game foundation featuring **Water Sort** and **Ball Sort**, built with React, TypeScript, Vite, Tailwind CSS, and inline SVG graphics.

## Local Setup

No API keys, environment variables, or external backend services are required. All player progression, profile statistics, and preferences are stored locally in the browser using a versioned save format.

### Prerequisites

- Node.js 20+ (or Bun 1.2+)
- npm 10+

### Install Dependencies

```bash
npm install
```

### Run Development Server

```bash
npm run dev
```

The app runs on `http://localhost:3000`.

### Automated Tests

Run the unit test suite (level catalog, versioned local save & migration, player profile manager, and disabled rewarded-ad service):

```bash
npm test
```

### TypeScript & Production Build Verification

```bash
npm run lint
npm run build
```

## Project Structure

- `src/progression/` — 500+ level definitions per mode, deterministic seeds, difficulty categories, and independent progression logic
- `src/storage/` — Versioned local save system with validation, migration support, and error handling
- `src/systems/` — Local player profile management (no registration required)
- `src/ads/` — Disabled-by-default rewarded-ad service interface for future milestones
- `src/components/` — Reusable UI shell, HUD/dock/pause components, and independent Water Sort & Ball Sort SVG renderers
- `src/screens/` — Main Menu, Mode Selection, Water Sort, Ball Sort, Level Selection, Daily Challenge, Rewards, Achievements, Profile, and Settings

## Documentation

- [Release Notes (v1.0.0)](./RELEASE_NOTES.md)
- [Installation & Usage Guide](./INSTALLATION.md)

