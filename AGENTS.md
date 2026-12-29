# AGENTS.md

Project instructions for **Lindsey's Espresso Bar** (applies to both browser/Remote Agent sessions and local sessions).

## Overview & Architecture

- **Type:** Pure static, zero-build Progressive Web App (PWA).
- **Hosting:** GitHub Pages deployed directly from `main` at `https://ljonestz.github.io/espresso-bar/`.
- **Core rule:** Keep everything vanilla HTML, CSS, and JavaScript. Do not introduce bundlers, transpilers, or a Node build step.
- **Files:**
  - `index.html`: Shell, strict CSP meta tag (`script-src 'self'`), fonts, PWA metadata, iOS haptic switch markup, and asset version tags.
  - `styles.css`: Crema & Roast Editorial design tokens, light/dark themes, and responsive layouts.
  - `js/` (native ES modules, loaded via `<script type="module" src="./js/main.js?v=N">`):
    - `js/store.js`: Runtime state, schema sanitization, slot-uniqueness invariants, `localStorage`, and shot/coach persistence.
    - `js/haptics.js`: WebAudio S1 detent click, Android vibration, iOS haptic switch bridge, Screen Wake Lock, and Standby idle/clock timers.
    - `js/sync.js`: Private GitHub Gist sync queue, offline dirty retry, merge logic, and `#pair=` payload helpers.
    - `js/views.js`: Declarative HTML renderers (`data-action` / `data-change` / `data-input`) and detent wheel bindings.
    - `js/modals.js`: Pairing confirmation, tip reader, AI chat, edit bean, and post-log coach modals.
    - `js/main.js`: Entry point, delegated event listeners, action handlers, and service worker registration.
  - `ai.js`: Optional Gemini AI bag scanner and multi-turn dial-in troubleshooter (streaming responses, `x-goog-api-key` header).
  - `data.js`: Default profiles, first-drop-aware `runCoach`, ratio/flow telemetry, storage modes, and schema helpers.
  - `tips.js`: 96-snippet hobbyist learning bank with weighted bean/fault matching.
  - `icons.js`: Set A duotone inline SVG icons.
  - `sw.js`: Network-first service worker with offline cache and navigation fallback.
  - `manifest.webmanifest`, `icon-192.png`, `icon-512.png`: PWA install manifest and icons.

## Target Hardware & Devices

- **Espresso machine:** Ninja Luxe Cafe Essential (ES501).
  - Rotary grind dial with switch indicator.
  - Three-level strength gauge: `Highest` (~1:2), `Middle` (~1:2.5), `Lowest` (lungo).
  - Temperature pills: `Low` / `Med` / `High`.
- **Target devices:**
  - **iPhone 17** (portrait PWA): Preserve the iOS 17.4+ hidden `<input type="checkbox" switch>` haptic bridge (`#iosHapticSwitch` / `#iosHapticLabel`) and iOS form submit handling.
  - **LG G6** (landscape bar kiosk): Keep layouts crisp in short landscape viewports and preserve Screen Wake Lock behavior.
  - **Desktop:** Full multi-column layout.

## Design System

- **Theme:** Crema & Roast Editorial (`Fraunces`, `Inter`, `JetBrains Mono`) with light and dark modes (`data-theme`).
- **Components:** L2 Rotary Dial card, Set A duotone icons (`icons.js`), ascending 3-bar strength gauge, horizontal detent wheels with `S1` click audio and haptic feedback.
- Keep visual changes consistent across Desktop, iPhone portrait, and LG G6 landscape breakpoints.

## Mandatory PWA Cache-Busting & CSP Rules

Whenever you modify **any** JS or CSS file:

1. Increment the `?v=N` query parameter (currently `?v=11`) on all versioned script/stylesheet tags in `index.html` and on all relative ES module `import` paths inside `js/*.js`.
2. Update `CACHE_NAME` (`espresso-bar-vN`) and matching `?v=N` entries in `ASSETS` in `sw.js`.

This ensures installed PWAs on iPhone and LG G6 pick up updates reliably instead of serving stale cached assets.

- **Strict CSP (`script-src 'self'`):** Never introduce inline `<script>` blocks or inline event attributes (`onclick=`, `onchange=`, `oninput=`, `onsubmit=`, `onpointerdown=`). Always wire interactions through delegated `data-action` / `data-change` / `data-input` / `data-submit` handlers in `js/main.js`.
- **Timing convention:** `timeS` and target time ranges are measured from **first drop in the cup** (post-pre-infusion, not total pump time). Keep `runCoach`, post-drip flow rate (`g/s`), and AI prompts aligned to this convention.

## Sync & AI Guardrails (Public Repository)

This repository is **public** to support GitHub Pages hosting.

- **Never** commit GitHub Gist IDs, Personal Access Tokens, Gemini API keys, or personal data.
- Coffee profiles, shot logs, and bar preferences live in the user's private GitHub Gist and `localStorage`.
- Optional Gemini API keys live in `localStorage` only; never hardcode keys or default tokens.

## Preview & QA Checklist

Serve the repo locally over HTTP (service workers require `localhost` or HTTPS):

```sh
python3 -m http.server 8000
```

(On Windows, use `python -m http.server 8000` if `python3` is unavailable.)

Before finalizing a change, verify:

1. Zero console errors or uncaught promise rejections.
2. Layout and tap targets across Desktop, iPhone portrait (~390x844), and LG G6 landscape (~720x360).
3. PWA `?v=N` and `CACHE_NAME` bumped in both `index.html` and `sw.js` if any JS or CSS file changed.
4. If touching `ai.js`: streaming chat replies, non-thinking Flash model defaults, and image/live model exclusions remain intact.

## Git & PR Workflow

- Always branch off `main` using descriptive names (`feat/...`, `fix/...`, `docs/...`, `refactor/...`, `chore/...`).
- Use conventional commit prefixes (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`).
- Do not add AI `Co-Authored-By` trailers or AI attribution in commits.
- **Browser / Remote Agent sessions:** Open a pull request into `main`. Merging to `main` deploys straight to GitHub Pages.
- **Local sessions:** Run `git pull` on `main` before creating a new branch so you include any browser-created PRs.
