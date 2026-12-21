# Lindsey's Espresso Bar

Responsive multi-platform Progressive Web App (PWA) for dialing in espresso on a **Ninja Luxe Cafe Essential (ES501)** across **LG G6 (landscape bar kiosk)**, **iPhone 17 (portrait PWA)**, and **Desktop**.

- **Live URL:** `https://ljonestz.github.io/espresso-bar/`
- **Hosting:** GitHub Pages (static CDN, zero sleep, offline-first service worker)
- **Sync:** Optional private (secret) GitHub Gist storing coffee profiles, shot logs, and bar preferences as JSON. No tokens or personal data are stored in this repository.

## Features

- **Time-of-day automatic routing:** Morning (`< 13:00`, Slot 1), Afternoon (`13:00-15:59`, Slot 2), Evening (`16:00+`, Slot 3). Tap the topbar time-of-day pill to preview another slot.
- **L2 Rotary Dial card & Set A duotone icons:** Prominent dial reading with switch indicator, semantic temperature pills (`Low` / `Med` / `High`), ascending 3-bar ES501 strength gauge (`Highest` ~1:2, `Middle` ~1:2.5, `Lowest` lungo), and clear `OUT` / `TIME` split readout.
- **48-tip non-repeating Barista Learning Bank (`tips.js`):** Practical dial-in notes covering stopping early/late, sour vs. bitter, grind and flow, brew temp, ES501 strength ratios, decaf, frozen beans, and puck prep.
- **Tactile shot logger:** Horizontal detent wheels for Yield and First-drop Time with `S1` Watch Crown click sound, Android vibration (`navigator.vibrate`), and iOS 17.4+ switch haptic bridge on tap nudges.
- **Screen Wake Lock:** Keeps dedicated bar displays awake while open.
- **Offline-first & safe cross-device sync:** All changes save immediately to `localStorage` and sync automatically with your private GitHub Gist when configured, merging shot logs safely by ID so no pulls are overwritten.

## Setup (Private GitHub Gist Sync)

1. Create a **Fine-grained** or **Classic Personal Access Token** with **Gist** scope only (no repo, email, or account access).
2. Open **Settings & Sync** on Desktop, enter your **Private Gist ID** and **Gist-only token**, and click **Save & Sync**.
3. Click **Copy pairing link** to copy a `#pair=...` link for your iPhone 17 and LG G6. Opening it once stores the Gist ID and token locally and clears the URL hash immediately.
4. **iPhone 17:** Open in Safari, tap Share -> **Add to Home Screen**.
5. **LG G6 (security best practice):** Sign out of personal Google/email accounts, connect to your router's Guest Wi-Fi (with client isolation if supported), open in Chrome, and tap menu -> **Add to Home screen**.

## Backups

Use **Settings & Sync -> Export JSON / Import JSON** at any time to download or restore a local backup.
