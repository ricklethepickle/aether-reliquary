# Aether Reliquary — Tactical Creature RPG

**Play Live:** https://ricklethepickle.github.io/aether-reliquary/

A zero-build, offline-ready 6v6 tactical creature-collection RPG crafted for widescreen desktop (`1280×720`) and iPhone landscape PWA (`852×393`) play. Collect 30 elemental Guardians across 6 elements, forge 8 Relic sets, unlock 12 Guardian Duo Pacts, shatter Colossal World Bosses, climb the Aether Spire, and battle in the Aether Arena.

---

## Install on iPhone (Landscape PWA)

1. Open `https://ricklethepickle.github.io/aether-reliquary/` in **Safari** on iOS.
2. Tap the **Share** button → **Add to Home Screen**.
3. Launch **Aether Reliquary** from your Home Screen and rotate to landscape for full-screen offline play.

---

## Architecture

- **Zero-Build / `file://` Compatible:** 10 ordered `<script defer>` IIFE modules sharing `window.AetherReliquary` (`data.js` → `modesData.js` → `battleEngine.js` → `economy.js` → `balanceLab.js` → `soundFx.js` → `modesUi.js` → `campaignMap.js` → `battleVfx.js` → `app.js`).
- **Offline PWA:** Static precompiled `css/tailwind.min.css`, custom `css/style.css`, relative `./` asset paths, and `sw.js` precaching with an in-app **New Version Ready** reload banner.
- **Persistence:** Saves automatically to `localStorage` (`aether_reliquary_save_v2`) with JSON export/import in **Settings**.

---

## Release Checklist (Future Updates)

Whenever static HTML, CSS, JS, or assets change:

1. Bump `CACHE_NAME` in `sw.js` (e.g., `aether-reliquary-shell-v45` → `v46`) and add any new files to `CORE_ASSETS` using `./` relative paths.
2. Sync `#settings-build-stamp` in `index.html` to match the new cache version.
3. Verify at `1280×720` and `852×393` with zero console errors, then commit and push to `main` (GitHub Actions automatically deploys the runtime game bundle to GitHub Pages).
