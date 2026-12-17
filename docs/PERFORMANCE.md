# Performance architecture, budgets, and measurement

This document tracks the fast-build packaging architecture, the raw-byte budgets enforced by `npm run perf:assets`, and how to reproduce matched timing measurements on school hardware or local browsers. No classroom FPS or physical hard-disk speedup is claimed without native-hardware measurements.

## Current 65-game baseline (December 2026)

Measured from `npm run build` with the production statistics endpoint (`SG_TELEMETRY_URL`):

| Measurement | Observed bytes | Limit bytes | Notes |
| --- | ---: | ---: | --- |
| Portal (`index.html`) | 201,503 | 260,000 | Single file with SSG home shell (lazy `.fb` / delegated image handlers), inlined CSS/JS/storefront catalog (65 games), and Two-Tier thumbnails (10 Tier-1 SVGs inlined, 54 Tier-2 `thumb.svg` cached externally); `js/catalog-details.js` and `shared/juice.js` kept external |
| `js/catalog-details.js` | 34,761 | 42,000 | External `?v=<hash>` compact play-page catalog metadata (`controls`, `blurb`, `tip`), loaded lazily on `#/play/*`, Surprise, or tile hover/focus (precached in SW `CORE` & packed in offline ZIP for `file://`) |
| `lib/three/three.min.js` | 506,020 | 540,000 | Custom tree-shaken r159 IIFE bundle (64 exports via `tools/build-three.mjs` + `tools/three-exports.json`), cached once for all 17 3D games |
| `shared/artkit.js` | 12,666 | 13,000 | External `?v=<hash>` 2D art kit, cached once (7 games) |
| `shared/gfx.js` | 2,337 | 3,000 | External `?v=<hash>` adaptive light graphics helper, cached once |
| `shared/juice.js` | 4,164 | 4,600 | External `?v=<hash>` procedural SFX engine, cached once (portal + 42 games) |
| `shared/webgl.js` | 8,200 | 8,500 | External `?v=<hash>` school-PC WebGL guardrails, cached once (17 3D games) |
| Baloo Bhaijaan 2 Arabic 500 | 22,324 | 25,000 | Local WOFF2 subset |
| Baloo Bhaijaan 2 Arabic 700 | 22,276 | 25,000 | Local WOFF2 subset |
| Fredoka Latin 500 | 16,248 | 18,500 | Local WOFF2 subset |
| Fredoka Latin 700 | 15,900 | 18,000 | Local WOFF2 subset |
| 65 built games (`games/<slug>/index.html`) | 72,157 – 236,299 | per-game | One file per game (game CSS/JS + `kit.js` + `game.css` minified & inlined) |
| Offline precache (`sw.js` `FILES`, 137 files) | 8,411,648 | 9,000,000 | Full offline install footprint (uncompressed on-disk bytes); Phase-1 `CORE` fresh install is 20 files (1,100,915 B) |
| Offline ZIP (`school-games-offline.zip`, 142 files) | 3,165,238 | — | Outside `FILES` (never precached); packs precached files + `sw.js` + `version.json` + 3 licenses |

Exact byte counts can vary by a few hundred bytes between Windows (CRLF) and Linux (LF) checkouts. Budgets carry deliberate review headroom and are never updated automatically.

## Packaging and retained optimizations

- **Single-file portal and games:** `tools/build.mjs` minifies and inlines each game's own CSS/JS along with `shared/kit.js` and `shared/game.css` so slow school hard disks issue one HTML read per game.
- **Split portal catalog metadata & Home DOM diet:** `tools/build.mjs` keeps storefront fields inline in `index.html` and splits play-page-only `controls`, `blurb`, and `tip` into a compact external `js/catalog-details.js?v=<hash>` (34,761 B, precached in SW `CORE` and packed in `school-games-offline.zip` so `file://` loads it identically via classic `<script async>`). Home tiles omit always-mounted hidden `.fb` fallback DOM (~273–309 dead nodes) and inline `onload`/`onerror` closures (~183–207 closures), replacing them with capture-phase delegated `load`/`error` listeners on `#app` (and `#surpriseModal`) that create `.fb` lazily only on image error.
- **Custom tree-shaken Three.js r159 and external shared libraries:** `tools/build-three.mjs` builds `lib/three/three.min.js` reproducibly from `three@0.159.0` deep `src/*` imports for the exact 64 exports listed in `tools/three-exports.json` (plus safe GLSL comment/whitespace compaction preserving `#preprocessor` line breaks), shrinking the bundle from 667,796 B to 506,020 B (-24.2% raw, zero network loaders), guarded by `tools/tests/three-exports.test.mjs`. `lib/three/three.min.js`, `shared/artkit.js`, `shared/gfx.js`, `shared/juice.js`, and `shared/webgl.js` stay external (with `?v=<8-hex>` content hashes on the four `shared/` libraries) so they are downloaded and cached once instead of duplicated across dozens of HTML files.
- **SVG thumbnail compaction:** `tools/lib/svg-data-uri.mjs` compacts markup whitespace and uses minimal UTF-8 percent-encoding while preserving exact RGBA pixels (`tools/tests/asset-optimization.test.mjs`). Source thumbnails remain editable SVGs and are omitted as separate files in `_site`.
- **Clean catalog and dead-code pruning:** `js/catalog.js` keeps clean English titles in `en` (used by the play-statistics dashboard) without search-era `tags` or SEO suffixes (-6.2 KB off the portal). Unused portal helpers/CSS, dead `Kit.sfx` presets, unused `Kit.art` exports (`three`, `texture`, `ease`, `tween`, `ramp`), and dev/verifier-only `troll-level` solution strings (consolidated in `games/troll-level/solutions.js`, excluded from production HTML) were removed while keeping all privacy/DDA migration guards intact.
- **Adaptive light graphics (`shared/gfx.js`):** Heavy 3D/2D games automatically switch to light graphics (0.75× DPR, no antialiasing on next start, reduced scene extras) after two consecutive 2-second windows where >15% of engaged round frames exceed 20 ms, remembering the setting in `sg:site:gfx-light` with an inline button to restore full graphics.
- **School-PC WebGL guardrails (`shared/webgl.js`):** Shared software-renderer detection (`SwiftShader`, `llvmpipe`, `Microsoft Basic Render Driver`, `WARP`, `Mesa`), DPR clamping, WebGL2 `fenceSync` menu pacing (with `gl.finish()` fallback), `webglcontextlost`/`webglcontextrestored` handling, `#nogl` Arabic fallback, and deferred 3D boot (`rAF` + `setTimeout(0)` with fallback timer).
- **Lazy Phase-1 `CORE`, content-addressed SW store, and direct CacheStorage streaming:** Fresh service-worker installs precache only Phase-1 `CORE` (20 files, ~1.10 MB — deferring `lib/three/three.min.js` out of `CORE` so the worker activates fast, then prioritizing `lib/three/three.min.js` immediately after Tier-2 thumbnails in Phase-2 `syncRemaining()` or serving it on demand). All versions share a single persistent scope-isolated cache (`sg-v2-<scope>|store`) keyed by content hash (`?sg=<hash>`): upgrades skip unchanged entries in place (0 fetches, 0 body reads, 0 writes), roll back only newly written keys on failure, migrate legacy caches once with SHA-256 verification, and prune obsolete keys in `activate`. Cache hits stream directly from CacheStorage (`return hit;`) without buffering through an `ArrayBuffer` in worker JS, preserving Chromium's V8 script bytecode cache while full SHA-256 verification remains in `offlineStatus` / Retry. Paused heavy games stop redrawing once effects settle, stale school proxies are bypassed via `version.json` + `sw.js?v=<hash>`, and active games are never reloaded mid-round (offering an explicit «نسخة جديدة» button between rounds).
- **Reverted experiments:** Deferred startup for Splat Strike was reverted after counterbalanced measurements showed no timing gain beyond noise. Externalizing thumbnails and `shared/kit.js` remains rejected for the default single-file build because it multiplies cold file reads on slow HDDs.

## Asset budget guardrails (`npm run perf:assets`)

Run `npm run build`, then `npm run perf:assets`. The budget checker (`tools/asset-budgets.mjs`) measures the built files in `_site` without modifying them:

```sh
npm run perf:assets -- --report artifacts/asset-budgets.json
```

Options: `--root <directory>`, `--config <file>`, `--report <file>`. All limits in `tools/asset-budgets.json` are **uncompressed on-disk bytes**:

- **Portal (`portalBytes`, `catalogDetailsBytes`):** built `index.html` and external `js/catalog-details.js`.
- **Games (`gameHtmlBytes`):** every catalog slug (including hidden entries) must have an explicit limit; missing games or obsolete limits fail.
- **Shared libraries (`threeBytes`, `artBytes`, `gfxBytes`, `juiceBytes`, `webglBytes`):** counted once each and required in `sw.js` `FILES`.
- **Fonts (`fontBytes`):** every shipped WOFF/WOFF2/TTF/OTF/EOT file has an explicit limit (license files are excluded).
- **Offline precache (`precacheBytes`):** sum of every unique file listed in `sw.js`'s `FILES` JSON declaration (parsed statically as JSON without executing the service worker; symlinks and path traversals fail). This is the total offline cache footprint, **not** an initial page load.

## Reproducing matched timing measurements

Install locked dev dependencies (`npm ci`) and Chromium (`npm run browsers:install`), or set `PLAYWRIGHT_CHANNEL=msedge`. Freeze a baseline build and measure both baseline and candidate with the **same current harness**:

```powershell
$env:PLAYWRIGHT_CHANNEL='msedge'
node tools/build.mjs --out .work/performance/final-site
node tools/asset-budgets.mjs --root .work/performance/final-site --report .work/performance/final-assets.json
$env:SG_ROOT='.work/performance/baseline-site'
node tools/perf.mjs --samples 5 --seconds 8 --json .work/performance/final-baseline.json portal steady-hand splat-strike
$env:SG_ROOT='.work/performance/final-site'
node tools/perf.mjs --samples 5 --seconds 8 --json .work/performance/final-candidate.json portal steady-hand splat-strike
node tools/perf-compare.mjs .work/performance/final-baseline.json .work/performance/final-candidate.json --json .work/performance/final-comparison.json
```

For real hardware measurements on the school's weakest Windows PC, drop software-renderer overrides and run headed (keeping window focus, since games pause on blur):

```sh
npm run perf -- --native-gpu --headed --seconds 30 rail-rush splat-strike --json report.json
```

Never compare reports across different OS/browser/renderer profiles (for example, Linux CI SwiftShader vs local Windows Edge).

### Meaning of each timing metric

- `loadMs` / `dclMs`: navigation and parser milestones; neither proves readiness.
- `firstUsefulMs`: local fonts loaded and visible title/catalog content painted over two animation frames (including decoded viewport thumbnails at opacity 1 on the portal).
- `readyForStartMs`: useful screen plus initialized game state and enabled primary start control.
- `playableMs`: normal Start click, natural intro/countdown, and two consecutive active-state frames.
- `inputResponsiveMs`: real scenario input observed changing game state.
- `scriptToInputMs`: cumulative CDP script duration sampled after input assertion.
- Active intervals: frame intervals during repeated real input after responsiveness (idle/countdown/recovery gaps excluded).

### Interpretation and CI

`tools/perf-compare.mjs` requires at least 5 equivalent samples, matching profiles, zero failed rows, and no SW/DPR contamination. A timing claim must exceed both runs' p10–p90 spread and a 1 ms floor with the same direction in ≥80% of repetition pairs.

CI enforces deterministic asset budgets (`npm run perf:assets`) as a required gate and runs `npm run perf` in a separate **informational** parallel job (`continue-on-error: true`, not gating deployment) uploading `runtime-performance.json`.

## Condensed milestone history

| Date | Milestone | Portal (raw B) | Precache (raw B / files) | Key change |
| --- | --- | ---: | ---: | --- |
| Oct 2026 | Initial 31-game baseline & portal cleanup | 329,101 | 4,446,236 (42) | Fixed grid, SVG URI compaction, paused-scene idle, offline ZIP |
| Nov 2026 | 52-game expansion & 13-game Three.js rebuild | 480,969 | 7,511,668 (66) | Merged vertex-colored 3D geometry, `InstancedMesh` pooling, `artkit.js` externalized |
| 26 Nov 2026 | Zooom +1 (53 games) & `Kit.gfx` light graphics | 485,836 | 7,611,859 (67) | Adaptive 0.75× light mode for 4 heavy runners/racers |
| 27 Nov 2026 | 5 new 2D arcade games (58 games) | 519,163 | 8,207,856 (72) | Added `sandwich-tower`, `bonk-garden`, `cloud-hop`, `ball-storm`, `frog-pinball` |
| 27 Nov 2026 | Portal/shared/3D cleanup & `juice.js`/`webgl.js` externalized | 508,607 | 8,003,514 (74) | Removed `catalog.js` `tags`/SEO `en`, pruned dead portal/Kit/artkit code, externalized `juice.js` & new `webgl.js`, refactored 18 3D games onto `Kit.webgl` (-10.6 KB portal, -204.3 KB precache) |
| Dec 2026 | 5 new 2D arcade games (63 games) | 236,034 | 8,248,891 (131) | Added `cannon-buckets`, `crab-volley`, `magnet-mayhem`, `pancake-flip`, `paper-glider` on Two-Tier Thumbnails + SSG portal shell |
| Dec 2026 | Free Kick Stars 3D & Penalty Cup (65 games) | 238,486 | 8,603,211 (135) | Added `free-kick` (3D WebGL) and `penalty-cup` (2D); 17 WebGL 3D games, 7 `artkit.js` games, 0 asset-budget warnings |
| Dec 2026 | Custom tree-shaken Three.js r159 + lazy `CORE` + streaming SW store | 239,929 | 8,423,445 (135) | Tree-shook `three.min.js` to 64 exports (667,796 B -> 506,020 B, -24.2%; budget 540,000 B), deferred `three.min.js` out of Phase-1 `CORE` (18 files, 1,103,203 B), moved SW to content-addressed `|store` with direct CacheStorage streaming |
| Dec 2026 | Portal catalog split, Home DOM diet, `juice.js` trim, `gfx.js` externalized | 201,503 | 8,411,648 (137) | Split play-page metadata into external `js/catalog-details.js` (34,761 B, in `CORE` & ZIP), removed ~273–309 dead `.fb` nodes & inline `onload`/`onerror` closures (-38.4 KB portal), compacted `shared/juice.js` (4,529 -> 4,164 B, 0 warning), externalized `shared/gfx.js` (2,337 B), excluded dev-only `troll-level` solutions (-3.8 KB) |
