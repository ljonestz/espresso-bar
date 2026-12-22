# Lindsey's Espresso Bar

Responsive multi-platform Progressive Web App (PWA) for dialing in espresso on a **Ninja Luxe Cafe Essential (ES501)** across **LG G6 (landscape bar kiosk)**, **iPhone 17 (portrait PWA)**, and **Desktop**.

- **Live URL:** `https://ljonestz.github.io/espresso-bar/`
- **Hosting:** GitHub Pages (static CDN, zero sleep, offline-first service worker)
- **Sync:** Optional private (secret) GitHub Gist storing coffee profiles, shot logs, and bar preferences as JSON. No tokens or personal data are stored in this repository.

## Features

- **Time-of-day automatic routing:** Morning (`< 13:00`, Slot 1), Afternoon (`13:00-15:59`, Slot 2), Evening (`16:00+`, Slot 3). Tap the topbar time-of-day pill to preview another slot.
- **L2 Rotary Dial card & Set A duotone icons:** Prominent dial reading with switch indicator, semantic temperature pills (`Low` / `Med` / `High`), ascending 3-bar ES501 strength gauge (`Highest` ~1:2, `Middle` ~1:2.5, `Lowest` lungo), and clear `OUT` / `TIME` split readout.
- **96-snippet hobbyist Learning Bank (`tips.js`):** Non-repeating insights covering dial-in technique plus coffee origins, terroir, varietals, processing/fermentation, and decaf chemistry (matched to your active bean ~50% of the time with broader discoveries mixed in).
- **Optional Gemini AI Barista (`ai.js`):** Bring your own free Google AI Studio API key (stored locally in `localStorage`, no credit card) to scan 1-2 coffee bag photos on **New bag** (auto-filling attributes + ES501 starting targets calibrated to your dialed-in beans) and run multi-turn dial-in troubleshooting with one-tap **Apply to [Bean]** recipe updates.
- **Tactile shot logger:** Horizontal detent wheels for Yield and First-drop Time with `S1` Watch Crown click sound, Android vibration (`navigator.vibrate`), and iOS 17.4+ switch haptic bridge on tap nudges.
- **Screen Wake Lock:** Keeps dedicated bar displays awake while open.
- **Offline-first & safe cross-device sync:** All changes save immediately to `localStorage` and sync automatically with your private GitHub Gist when configured, merging shot logs safely by ID so no pulls are overwritten.

## Setup (Private GitHub Gist Sync)

1. Create a **Fine-grained** or **Classic Personal Access Token** with **Gist** scope only (no repo, email, or account access).
2. Open **Settings & Sync** on Desktop, enter your **Private Gist ID** and **Gist-only token**, and click **Save & Sync**.
3. Click **Copy pairing link** to copy a `#pair=...` link for your iPhone 17 and LG G6. Opening it once stores the Gist ID and token locally and clears the URL hash immediately.
4. **iPhone 17:** Open in Safari, tap Share -> **Add to Home Screen**.
5. **LG G6 (security best practice):** Sign out of personal Google/email accounts, connect to your router's Guest Wi-Fi (with client isolation if supported), open in Chrome, and tap menu -> **Add to Home screen**.

## Optional AI Setup (Free Gemini API Key)

1. Get a free API key at `https://aistudio.google.com/apikey` (no credit card required for the free tier).
2. Open **Settings & Sync -> AI Barista (Gemini Free API)**, paste your key, and click **Save & Test key** to auto-select the latest available Flash model (with Flash-Lite fallback on rate limits).
3. When copying a **pairing link**, leave **Include Gemini key** checked for your iPhone 17 or uncheck it to omit the key on the LG G6 kiosk.

## Backups

Use **Settings & Sync -> Export JSON / Import JSON** at any time to download or restore a local backup.
