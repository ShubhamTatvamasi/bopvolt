# Bopvolt research and implementation notes

Research date: December 2, 2026.

## Product direction

The goal was an original, mobile-friendly rhythm-platformer with immediate restarts and a small scope that could feel finished. The resulting design uses one input, constant forward motion, short tracks, and obstacles placed on a musical grid. Bopvolt adds variable jump height, collectible shards, launch pads, midair rings, and automatic practice checkpoints. Its name, lightning-mark character, palettes, track names, level layouts, artwork, and synthesized soundtrack were created for this project.

Three short tracks were preferable to a large procedural mode for the first release. Each has a fixed tempo and layout, which makes collision behavior testable and lets players learn a line. The automated playthrough suite runs every track to catch impossible or needlessly punitive spacing.

## Name screening

Candidates were checked with exact-match web searches and GitHub repository-name searches. **Bopvolt** had no exact matches in those checks and was short, pronounceable, and suitable for a lowercase repository and URL. The checks also covered Prismkip, Pulsekip, and Riffkip.

This was a preliminary collision check, not legal or trademark clearance. A commercial release should also check trademarks, app stores, domains, and social handles.

## Gameplay and mobile decisions

| Decision | Implementation | Primary reference |
| --- | --- | --- |
| Rendering must not determine physics | 60 Hz fixed simulation step, accumulator, capped catch-up, and visual interpolation | [MDN game main loops](https://developer.mozilla.org/en-US/docs/Games/Anatomy), [Glenn Fiedler, Fix Your Timestep](https://gafferongames.com/post/fix_your_timestep/) |
| Refreshed displays need an independent loop | `requestAnimationFrame` drives presentation while simulation time stays fixed | [MDN `requestAnimationFrame`](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) |
| Small timing windows need forgiveness | 90 ms coyote time and 130 ms jump buffering, with tests for buffered state and restarts | Game-feel heuristics, tuned for this engine rather than browser standards |
| Touch should feel immediate | Pointer Events on `pointerdown`, pointer capture, one active pointer, and cancellation handling | [MDN Pointer Events](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_events) |
| Browser gestures must not cancel active play | `touch-action: none` only on the active game surface; menus retain pan and zoom | [MDN `touch-action`](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action) |
| Controls need comfortable targets | Main menu controls are at least 44 CSS pixels; the entire game surface is the jump target | [WCAG 2.2 target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) |
| Rotation must not alter difficulty | Fixed world physics with a responsive camera and portrait/landscape presentation | [MDN canvas optimization](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas) |
| High-density phones need a pixel budget | Canvas backing store follows `ResizeObserver`, with device pixel ratio capped at 2 | [MDN `devicePixelRatio`](https://developer.mozilla.org/en-US/docs/Web/API/Window/devicePixelRatio), [MDN `ResizeObserver`](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver) |
| Notches and browser chrome need room | Dynamic viewport units and safe-area inset padding on menus and the HUD | [MDN environment variables](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Environment_variables/Using), [MDN dynamic viewport units](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/length#dynamic_viewport_units) |
| Backgrounding should not advance a run | Visibility changes pause gameplay and music; a large frame stall also pauses for recovery | [MDN `visibilitychange`](https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event) |
| Motion settings must be meaningful | System preference initializes the setting; reduced motion removes particles, trails, shake, and parallax without changing physics | [MDN accessibility media queries](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Media_queries/Using_for_accessibility) |
| Canvas needs a semantic interface around it | Real DOM buttons, native dialog elements, progress semantics, fallback text, and major-event live announcements | [MDN canvas accessibility](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Basic_usage#accessible_content) |

The game deliberately avoids full-screen flashes. Beat cues use restrained line opacity rather than strobing the scene. [WCAG flash guidance](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html) informed that choice.

## Audio decisions

Audio starts only after a user action. One `AudioContext` uses the `interactive` latency hint, and a short look-ahead scheduler creates synthesized notes and effects. Speed is derived from the same beat grid as the tempo:

```text
world units per second = world units per beat × BPM / 60
```

Retries and checkpoint restores restart the sequencer at the corresponding beat. Music and sound effects have independent switches. A browser that denies audio can still run the game.

References:

- [MDN audio for web games](https://developer.mozilla.org/en-US/docs/Games/Techniques/Audio_for_Web_Games)
- [MDN Web Audio best practices](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices)
- [MDN `AudioContext()` latency hint](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/AudioContext)
- [MDN autoplay guidance](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)
- [MDN `getOutputTimestamp()`](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/getOutputTimestamp)

The soundtrack is procedural, not a recorded song, so sample-accurate decoded-audio seeking is unnecessary. Bluetooth and device-specific output latency can still affect perceived synchronization. Visual rhythm cues keep muted play viable. A future release could add an optional latency calibration control.

## Framework and deployment findings

Astro renders the static shell. The Svelte island owns menus and lifecycle, while plain TypeScript modules own the frame loop and gameplay. This avoids running Svelte updates at render frequency. Browser-only APIs start in `onMount`, and cleanup cancels the frame, listeners, observer, and audio context.

The official deployment configuration is:

```js
site: 'https://shubhamtatvamasi.com',
base: '/bopvolt',
output: 'static',
trailingSlash: 'always',
```

A custom domain configured on a user Pages site is inherited by project sites that do not override it. The resulting project URL is `https://shubhamtatvamasi.com/bopvolt/`. This project must not add its own `CNAME` file for that arrangement. The repository's Pages source must be **GitHub Actions**.

The workflow uses `withastro/action@v6` and `actions/deploy-pages@v5`. A separate verification job uses `npm ci`, Astro and Svelte checks, unit/playthrough tests, Playwright browser tests, and a production build. The browser tests serve the generated `dist/` directory at `http://127.0.0.1:9473/bopvolt/` with a dependency-free static Node server, rather than testing Astro's development or preview server. Only pushes to `main` and manual dispatches with `main` selected run the production build/upload and deployment jobs. Pull requests and manual dispatches on other refs run verification only. Production runs share the `pages` concurrency group without cancellation, while each pull request has a separate group and cannot cancel production or another pull request. The npm lockfile is committed for reproducible installs and dependency caching.

Primary references:

- [Astro GitHub Pages guide](https://docs.astro.build/en/guides/deploy/github/)
- [Official `withastro/action`](https://github.com/withastro/action)
- [Astro Svelte integration](https://docs.astro.build/en/guides/integrations-guide/svelte/)
- [Astro framework component hydration](https://docs.astro.build/en/guides/framework-components/)
- [Astro configuration reference](https://docs.astro.build/en/reference/configuration-reference/)
- [GitHub custom-domain inheritance](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages#using-a-custom-domain-across-multiple-repositories)
- [Svelte lifecycle hooks](https://svelte.dev/docs/svelte/lifecycle-hooks)

## Validation completed

- Astro diagnostics: no errors, warnings, or hints.
- Svelte diagnostics: no errors or warnings.
- 36 unit and playthrough tests passing across five files.
- 10 Playwright tests passing for desktop, phone touch controls, public asset paths, modal focus, resume input, small landscape layouts, cross-tab synchronization, and blocked storage.
- Production build inspected at 1440×900, 390×844, 844×390, 667×375, and 568×320.
- No browser runtime errors or failed asset responses in the production visual pass.
- The full-track heuristic found and helped correct two launch-arc spacing issues before release.

## Recommended next device pass

Browser emulation cannot prove real-device audio latency, thermal behavior, haptics, or Safari interruption handling. Before calling the game fully device-certified, test current iOS Safari and Android Chrome on mid-range hardware, both orientations, app switching, screen locking, muted play, reduced motion, and Bluetooth audio. Profile low-power mode and 90/120 Hz displays if those audiences matter.
