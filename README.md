# Bopvolt

**One button. Full voltage.**

Bopvolt is an original neon rhythm-platformer built with Astro, Svelte, TypeScript, Canvas 2D, and the Web Audio API. It has three beat-authored tracks, variable-height jumps, launch pads, midair rings, optional energy shards, practice checkpoints, and local progress. The soundtrack and effects are synthesized in the browser, so there are no media downloads or external asset services.

Play at **[shubhamtatvamasi.com/bopvolt/](https://shubhamtatvamasi.com/bopvolt/)**.

## Run locally

Use Node 24 or newer.

```sh
npm ci
npm run dev
```

Open `http://localhost:4321/bopvolt/`. If that port is busy, pass another one:

```sh
npm run dev -- --port 3000
```

Astro 7 manages local servers in the background. Use `npx astro dev stop` to stop the current project's dev server and `npx astro preview stop` for its preview server.

## Controls

| Action | Touch / mouse | Keyboard |
| --- | --- | --- |
| Jump | Tap or click the game surface | Space, W, or Arrow Up |
| Higher jump | Hold | Hold the jump key |
| Use a midair ring | Tap near the ring | Press a jump key near the ring |
| Pause | Pause button | P or Escape |
| Restart | Pause or completion menu | R |
| Save a practice checkpoint | Pause menu, while grounded | C |

Normal runs retry automatically after a miss. Practice runs return to the latest checkpoint and do not change records or unlocks. Progress and settings stay in this browser's local storage, with record merging and settings synchronization across open tabs. If storage is blocked, the interface clearly switches to a session-only warning.

## Commands

```sh
npm run dev        # Start the development server
npm run check      # Astro and Svelte diagnostics
npm test           # Unit and full-track playthrough tests
npm run test:e2e   # Production build plus desktop and phone browser tests
npm run build      # Static production site in dist/
npm run preview    # Serve the production build
```

For a new checkout, run `npx playwright install chromium` before the browser tests. CI installs the browser automatically. The browser tests build the site first, then serve the generated `dist/` directory at `http://127.0.0.1:9473/bopvolt/` with a small static Node server; they do not test Astro's development server.

## Deploy with GitHub Actions

The repository name must be **`bopvolt`** to match the configured base path.

1. Push this project to that repository on GitHub.
2. Open **Settings → Pages** in the repository.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Keep `shubhamtatvamasi.com` configured on the account's user Pages site.
5. Leave this project's **Custom domain** field empty. Do not add a project-level `CNAME` file.
6. Push to `main`, or run **Test, build, and deploy** manually from the Actions tab with `main` selected. Manual runs on other refs only verify the selected revision and do not deploy it.

The workflow checks types, runs 36 unit/playthrough tests, builds the site, and runs 10 desktop, mobile, accessibility, landscape, and storage browser tests against the generated `dist/` build. Pushes to `main` and manual runs on `main` deploy with Astro's official action. Pull requests and manual runs on other refs run verification only; they do not run the production build/upload or deployment jobs.

The important configuration is in `astro.config.mjs`:

```js
site: 'https://shubhamtatvamasi.com',
base: '/bopvolt',
output: 'static',
trailingSlash: 'always',
```

If the repository is renamed, update `base` to the new name. Otherwise, hand-written root-relative asset links would escape the project path. This project uses `import.meta.env.BASE_URL` for public assets and normal bundled imports for code, styles, and fonts.

## Project layout

```text
src/
  components/       Svelte game UI, icons, and setting switches
  game/
    audio.ts        Procedural soundtrack and sound effects
    levels.ts       Beat-grid track definitions and palettes
    renderer.ts     Responsive, culled Canvas 2D rendering
    runtime.ts      Frame loop, state transitions, pause, and retries
    simulation.ts   Fixed-step physics, collisions, input, and checkpoints
    storage.ts      Validated local progress and settings
    types.ts        Shared world constants and types
  pages/index.astro Metadata and hydrated game island
  styles/           Responsive interface and safe-area rules
tests/
  unit/            Physics, storage, level, and full-track tests
  e2e/             Desktop and phone browser smoke tests
public/             Local icons, manifest, and social artwork
.github/workflows/  Verification and GitHub Pages deployment
```

The physics runs independently of rendering and device pixel ratio. Portrait and landscape layouts change the camera presentation, not jump timing or collision geometry. The renderer caps pixel density, culls offscreen objects, and removes nonessential effects in reduced-motion mode.

## Research and implementation notes

See [`docs/RESEARCH.md`](docs/RESEARCH.md) for the name screening, primary sources, design decisions, deployment details, and remaining real-device test recommendations.
