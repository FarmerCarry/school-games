# Performance architecture, budgets, and measurement

This document tracks the fast-build packaging architecture, the raw-byte budgets enforced by `npm run perf:assets`, and how to reproduce matched timing measurements on school hardware or local browsers. No classroom FPS or physical hard-disk speedup is claimed without native-hardware measurements.

## Current 45-game build

These are local release sizes from `npm run build` with no telemetry endpoint. The installer includes 42 earlier editions under `classic.html` alongside their new 3D games. The three benchmark titles keep their original game engines.

| Asset | Observed bytes | Limit in bytes | Purpose |
| --- | ---: | ---: | --- |
| `index.html` | 214,906 | 260,000 | Portal shell, storefront, styles and featured art |
| `js/catalog-details.js` | 23,590 | 42,000 | Play instructions, summaries and tips |
| `lib/three/three.min.js` | 471,248 | 540,000 | Three.js r159 |
| `shared/play.js` | 20,284 | 22,500 | Kit and audio for all 45 game pages |
| `shared/play.css` | 10,925 | 12,500 | Shared base and 3D game styles |
| `shared/world.js` | 32,728 | 33,500 | 3D renderer, models, controls and menus |
| `shared/artkit.js` | 12,666 | 13,000 | Classic drawing helpers |
| `shared/gfx.js` | 2,336 | 3,000 | Adaptive graphics |
| `shared/juice.js` | 4,164 | 4,600 | Audio for the portal and standalone consumers |
| `shared/webgl.js` | 8,222 | 8,500 | WebGL utilities |
| `games/<slug>/index.html` | 3,046–58,140 | per game | Game-specific code |
| Offline precache, 142 files | 4,595,654 | 5,200,000 | All files in the service worker manifest |
| Offline ZIP, 147 files | 1,768,577 | — | Distribution with licenses, worker and version information |

The portal preloads the two bold fonts on HTTP and HTTPS. When a downloaded
folder is opened directly, the stylesheet loads them because Edge blocks
cross-origin preload requests for local files.

Exact byte counts can vary with the build configuration and line endings. Budget changes require review.

## Packaging and graphics

- The builder combines adjacent blocking scripts in their source order and versions the shared files by content hash. Other script orders remain intact. The stylesheet bundle resolves font paths relative to `shared/`.
- The first offline installation caches 22 core files including Three.js, the common bundles, fonts and six games. The worker then fills the rest of the cache and reuses unchanged content on updates.
- The portal includes the first shelf's SVG art. An intersection observer starts other grid images 820 pixels before they enter view. Browsers without the observer use native image loading. The grid reserves the size of each square card immediately. Browsers that support it can skip painting offscreen card contents. The observer tracks card bounds so the artwork can load before the card is painted. A failed image still has a readable Arabic fallback.
- The renderer uses a perspective camera and batches instances by geometry. It rejects models fully outside the camera planes, including nested transforms. Small round details keep their lighting and use lighter meshes below projected diameters of 24 and 10 render pixels. Coins share a raised star mesh, and each cloud platform is a single closed surface. The renderer allocates both meshes on first use.
- Static scenery at the start of an instance buffer stays on the GPU. Only the changing part is uploaded each frame. The backdrop is rebuilt when the view, projection, pixel height or scene changes. Animated and nested sets use the normal draw path.
- Local races in Egg Rush and Desk Karts support two views on one WebGL canvas. Light mode starts with a wide view and switches to separate views when the racers overlap or move more than six metres apart. Full graphics starts split. Both sides share the same instance buffers with their own camera transforms. A split frame counts once, and its geometry includes both submissions. The renderer clears once and restores the full viewport after drawing the second view.
- `shared/gfx.js` can switch a struggling device to light graphics. Software WebGL devices default to this setting. `?hq` and `?lq` select a specific quality for a test. `shared/webgl.js` handles context loss and limits queued GPU work.

## Checking the scene workload

Run this from the project root to produce deterministic counts per game. Choose a new output name for each revision.

```sh
mkdir -p .work/performance
SG_SCENE_REPORT=.work/performance/scenes.json node --test tools/tests/arcade-engine.test.mjs
```

The test visits each title screen and two moments in each of the 342 combinations of game, stage and player count. It counts visible mesh instances and submitted triangles in light mode at 960 × 540. Shadows and the 2D interface are excluded. Check the peak as well as the total. Use the same test harness for both revisions. It resets the random sequence for each stage and player count so mesh creation cannot change the level layout. Inspect actual frames when a model or camera changes. For active play and startup, use the browser measurements below.

### First improvement pass · 21 December 2026 UTC

In build `04364598e801573f`, 684 comparable frames contained 12,848,204 triangles,
down from 18,816,180. Peak geometry fell from 89,424 to 59,796 triangles. Egg Rush and Cloud Hop had the highest peaks in this pass.

Five cached starts per version in Chromium 156 with SwiftShader at 1280 × 720
put median time to play at 626 ms for Free Kick and 591 ms for Egg Rush, down
from 942 ms and 965 ms respectively. The tested game files match the release.
The frame-time data did not establish a consistent improvement. Retest on school
hardware before drawing conclusions about FPS. The offline ZIP shrank from
2,683,224 to 1,698,788 bytes.

### Second improvement pass · 21 December 2026 UTC

Build `8b534bd1af234d48` reduced the triangle count from 12,857,600 to
10,357,220 across 684 frames. The peak fell from 59,796 to 44,752. Both
builds used the same per-stage seed and key mapping in this comparison.
The earlier count above predates seed isolation. Visible instances fell
from 170,052 to 161,773. A separate test started player two 16 metres
ahead across all six levels. Counting both cameras, the 12 frames per game
fell from 654,696 to 399,632 triangles in Egg Rush and from 381,328 to
310,380 in Desk Karts.

Scene complexity alone cannot predict FPS. In five paired, 2.4-second
two-player starts at 960 × 540 in software WebGL, the median of the mean
rendered frame intervals went from 43.45 to 48.04 ms in Egg Rush and from
49.33 to 48.33 ms in Desk Karts. Egg Rush remains a target for tuning.

The catalog test below ran in Chromium 156 at 1280 × 720 with SwiftShader.
Median route time fell from 8,898 to 2,737 ms and the median p95 interval
fell from 567 to 233 ms. All 163 visible card checks per run found artwork.
The tested portal and the release differ only in the offline version ID.

### Third improvement pass · 21 December 2026 UTC

Build `c2c8de63a1c71096` drew 9,163,940 triangles across the same 684 frames,
down from 10,357,220 in `8b534bd1af234d48`. Extra details around the goals
increased visible instances from 161,773 to 168,493. The stadium now uses
lower-cost seating and keeps its static geometry on the GPU. The two panel
colours on each football share the players' existing lighting program.
The floodlights reuse the stands' material. In five alternating visits to
Free Kick, the median cached time to the first confirmed input was 797 ms
on the previous release, 923 ms with a separate lighting program and
761 ms with the shared one. Shader error reporting remains enabled.

| Peak triangles in a sampled frame | Previous | Current |
| --- | ---: | ---: |
| Free Kick | 44,752 | 19,352 |
| Penalty Cup | 40,108 | 15,068 |
| Highest across 42 games | 44,752 | 35,660 |

The three benchmark games use opaque drawing surfaces. Their cached artwork
and the 3D games' transparent HUD use the same Canvas 2D backing preference.
On software renderers Chromium can draw these surfaces on the CPU. Driver
detection uses the existing per-tab WebGL probe. The 3D world stays in WebGL
at the same resolution. Compare input response and frame intervals alongside
the cost of the first probe, especially on a fresh browser session.

### Fourth improvement pass · 22 December 2026 UTC

The common shapes now reserve 4,352 instance slots at startup, down from
9,600 in `c2c8de63a1c71096`. This saves 398,848 bytes in the initial matrix
and colour arrays before any game-specific meshes. Full batches allocate the
rest of their original capacity on demand. The engine test draws 300 fixed
cubes plus 425, 20 and 560 moving cubes in successive frames to exercise
both buffers, including their cached prefixes.

The 684 sampled frames in `aec9af30d900d945` submitted 8,698,602 triangles
and 166,135 visible instances, down from 9,163,940 and 168,493. Hidden terrain
faces are omitted in Block World. The runners use new scenery and distant
objects use less detailed meshes. Triangle counts measure geometry work.
Use the browser tests below to measure the effect on frame times.

| Peak triangles in a sampled frame | Previous | Current |
| --- | ---: | ---: |
| Block World | 9,716 | 5,770 |
| Dino 3D | 35,660 | 16,848 |
| Seek & Zoom | 32,784 | 32,520 |
| Zooom +1 | 30,284 | 15,176 |
| Highest across 42 games | 35,660 | 32,596 |

At widths of at least 900 CSS pixels and up to 1.5 dppx, each card can
retain its painted cover as it passes under the sticky header. On the
1280 × 720 scroll route below, five alternating pairs in Chromium 156 with
SwiftShader took a median 3,356 → 1,397 ms. The median p95 frame interval
was 268 → 125 ms. All 163 visible artwork checks passed in every run.
The measured portal and final portal differ only in the build identifier.

### Fifth improvement pass · 22 December 2026 UTC

The same 684 frames in `bd1797fc35c428b3` submitted 8,301,626 triangles
and 167,272 visible instances. Compared with `aec9af30d900d945`, triangle
count fell 4.6% and instance count rose 0.7%. The new fish and station
details account for most of the additional instances.

| Peak triangles in a sampled frame | Previous | Current |
| --- | ---: | ---: |
| Steady Hand | 17,432 | 5,836 |
| Lucky Lake | 28,136 | 21,690 |
| Rail Rush | 20,776 | 13,812 |
| Beat Dash | 7,672 | 4,856 |
| Highest across 42 games | 32,596 | 32,596 |

Steady Hand builds a continuous track from four mesh strips once per stage and renderer.
The camera and motionless scenery reuse the fixed instance buffers.
Lucky Lake draws one upward-facing water panel. Reusing existing lighting
programs removed the extra startup work seen with an unlit surface.

Count the actual draws when interpreting script totals. In a separate
1280 × 720 Chromium 156 software-rendering check, five alternating pairs
counted WebGL colour-buffer clears during three seconds of real input.
Steady Hand went from 50 to 84 draws and from 67.8 to 97.0 ms of total
script time. The median cost per draw fell from 1.36 to 1.18 ms. These
measurements apply to single-view rounds. Split-screen games can draw
multiple views in one frame.

### Sixth improvement pass · 22 December 2026 UTC

Build `e1d8859ef7fb86bf` and the previous `bd1797fc35c428b3` used the
same 684 gameplay frames. Across 42 WebGL games, triangles fell from
8,301,626 to 8,006,574 and visible instances rose from 167,272 to 169,452.
The four changed games account for all of the difference. Their 60 sampled
frames went from 583,892 triangles to 288,840.

| Peak triangles in a sampled frame | Previous | Current |
| --- | ---: | ---: |
| Splat Strike | 17,012 | 8,860 |
| Block Burst | 12,092 | 1,636 |
| Chaos Island | 6,484 | 4,604 |
| Ball Storm | 9,956 | 7,940 |
| Highest across 42 games | 32,596 | 32,596 |

Block Burst uses a single quad per empty cell and adds raised blocks
as the player fills the board. The samples cover the opening moves.
Ball Storm shares the existing matte material for the energy rails.
Chaos Island uses narrow strips of sand and foam around the playing area.
An earlier design shaded several full layers under the grass and took
50 ms at the 95th percentile despite using fewer triangles than the
previous release.

Five alternating pairs at 1280 × 720 in Chromium 156 with SwiftShader
counted WebGL colour-buffer clears over three seconds of input in each
single-view game. Median time per draw went from 63.96 to 51.95 ms in
Splat Strike, 57.98 to 47.13 ms in Block Burst and 53.17 to 41.83 ms in
Chaos Island. Ball Storm remained close at 41.83 and 42.31 ms. Browser
animation callbacks can outnumber game draws, so report these intervals
separately from the browser's 95th-percentile frame interval.

### Seventh improvement pass · 22 December 2026 UTC

Build `44fbad0c4134cfe3` and the preceding `e1d8859ef7fb86bf` used the
same 684 light-mode gameplay frames. Across 42 games, submitted triangles
fell from 8,006,574 to 7,636,622 and visible instances rose from 169,452
to 171,982. The four redesigned games accounted for the entire change
in geometry. Their 84 frames used 526,144 triangles, down from 896,096.
The peak across all games held at 32,596. The 42 title frames still used
534,376 triangles.

The renderer skips the sky in four enclosed scenes. Elsewhere it can
also skip the sky when all four far corners project onto the opaque
ground within its edges. Each view starts with the sky enabled. A fixed
camera reuses the saved visibility decision along with the scenery.
This removed a full-screen pass in 252 samples across 15 games.

| Game | Peak triangles | Median ms per draw | Browser p95 in ms |
| --- | ---: | ---: | ---: |
| Tic Tac Toe | 10,768 → 7,954 | 60.96 → 40.51 | 33.4 → 16.8 |
| Balloon Blast | 10,388 → 6,348 | 57.53 → 41.27 | 50 → 33.3 |
| Critter Mart | 15,416 → 9,540 | 62.85 → 46.94 | 50 → 33.4 |
| Sandwich Tower | 12,464 → 6,268 | 58.62 → 39.27 | 49.9 → 16.8 |

Each row uses five alternating pairs in Chromium 156 with SwiftShader
at 1280 × 720 and three seconds of scripted input. Tic Tac Toe ran
separately after a fix for a shadow that appeared on the first frame.
Its p95 change matched the variation in the measurements. The other
three p95 changes exceeded the observed spread. The draw interval
divides elapsed time by WebGL colour-buffer clears in single-view play.
The browser frame interval measures animation callbacks. The games can
draw less often than the browser calls them. Total script time can rise
as the games draw more frames in the same interval.

The portal preloads its existing bold Arabic and Latin fonts. After
warm-up, all 22 fresh contexts showed a small layout shift on the old
portal and none on the new one. First contentful paint varied with
the device and cache. The second desktop run reversed the starting order.

| Viewport | Pairs | Fresh median in ms | Cached median in ms |
| --- | ---: | ---: | ---: |
| 1280 × 720 | 6 | 436 → 404 | 236 → 264 |
| 1280 × 720, repeat | 10 | 526 → 470 | 296 → 278 |
| 390 × 844, mobile emulation | 6 | 384 → 396 | 180 → 184 |

Four pairs starting a new browser each time still took about 3.2 seconds
to first contentful paint. The five readiness measurements from
`tools/perf.mjs` stayed within the observed spread. Verify on school
hardware before making claims about startup speed.

### Eighth improvement pass · 22 December 2026 UTC

Build `61b19aed51ce7217` was compared with `44fbad0c4134cfe3`. The five
revised games submitted 365,082 triangles across 60 gameplay frames,
down 41.4% from 623,034. Visible instances rose from 13,859 to 15,689.
Across all 684 frames, triangles fell from 7,636,622 to 7,378,670 and
instances rose from 171,982 to 173,812. The peak remained 32,596.
All 42 title scenes retained their geometry.

Block World submits the island surface, its visible south wall and the
water behind the blocks in the same batch. A dig or blast invalidates
the cached terrain even if the camera stays still. The new sets in
Candy Rope, Cannon Buckets, Frog Pinball and Magic Crayon reuse static
geometry. Magic Crayon merges straight sections of a drawn road and
limits all strokes together to 1,000 sampled points. A first version
of the notebook banks increased its median draw interval from 35.96
to 43.18 ms. The final version draws the exposed faces and lays
the printed details over the page using the depth buffer.

Each row uses five alternating pairs of active runs at 1280 × 720 in
Chromium 156 with SwiftShader. The two-second runs avoid completing a
Cannon Buckets round and resetting the WebGL clear counter. Median time
per draw uses color-buffer clears. Browser p95 uses animation callbacks.
Peak triangle counts use the separate 960 × 540 light-mode scene test.

| Game | Seconds | Peak triangles | Median ms per draw | Browser p95 in ms |
| --- | ---: | ---: | ---: | ---: |
| Block World | 3 | 5,770 → 5,752 | 55.01 → 44.00 | 33.4 → 33.4 |
| Candy Rope | 3 | 14,932 → 6,734 | 46.52 → 38.35 | 33.3 → 16.8 |
| Cannon Buckets | 2 | 17,460 → 6,634 | 50.96 → 37.68 | 33.3 → 16.8 |
| Frog Pinball | 3 | 9,996 → 8,722 | 36.58 → 37.38 | 16.8 → 16.8 |
| Magic Crayon | 2 | 3,956 → 2,900 | 37.07 → 36.09 | 16.7 → 16.8 |

Only Candy Rope's p95 improvement exceeded the observed spread in these
runs. In a second, two-second test of Frog Pinball, draw time rose from
35.77 to 37.88 ms. Browser p95 stayed at 16.8 ms in both tests.
A final five-pair, three-second repeat measured 36.20 to 37.59 ms per
draw for Frog Pinball and 35.70 to 34.97 ms for Magic Crayon. The new
pinball set and moving flipper collisions stayed for their visual and
gameplay benefits. Paper Glider, unchanged in this build, recorded
33.4 ms browser p95 in both versions after one 50 ms reading in the
catalog sweep. Retest these timings on classroom graphics hardware.

The portal lets players move between shelves and jump to either end of
a grid. Median time to the first useful screen was 1,006 → 965 ms fresh
and 741 → 717 ms cached. Both differences were within the observed spread.
In four fresh browser pairs first contentful paint took 3.14 → 3.24 s.
The portal used in these checks differs from the final one only in its
embedded offline version. A trial reducing the cover preload distance to
360 px lengthened the median catalog scroll from 1,365 to 1,497 ms.
The shipped distance remains 820 px. Median scroll duration with the
portal changes went from 1,296 to 1,313 ms, with p95 of 131 to 154 ms.
Repeating in the opposite order gave 1,413 to 1,402 ms and p95 of
160 to 149 ms, respectively. Both tests had five pairs and all 163
artwork checks passed on every visit.

### Ninth improvement pass · 22 December 2026 UTC

Compared build `56516e08048072be` with `61b19aed51ce7217`. Seven revised
games submitted 1,070,706 triangles over 132 matched gameplay frames,
down 39.8% from 1,779,624. Their visible instances rose from 31,077 to
33,231. Much of the extra detail in Magnet Mayhem belongs to the fixed
arena, whose instance data is reused. Across 684 frames, triangles fell
from 7,378,670 to 6,669,752 and instances rose from 173,812 to 175,966.
The maximum stayed at 32,596 triangles. The 42 title scenes retained
their geometry.

The glider uses one folded mesh per renderer. Its school corridor and
the Desk Karts room close the view with walls so they can omit the sky.
The kitchen and beach courts, pancake counter and magnet arena keep
their fixed geometry between frames. The jelly arena uses a moving
perspective camera and low-poly candy. Direction lookups now reuse
keyboard layouts across simulation steps.

The scene test uses a 960 × 540 light-mode camera. Each timing row
uses five alternating pairs in headless Chromium 156 with SwiftShader
at 1280 × 720. The active window was three seconds. The interval between
WebGL clears estimates time per draw. Browser p95 measures animation
callbacks, which can occur more often than draws.

| Game | Peak triangles | Median ms per draw | Median browser p95 in ms |
| --- | ---: | ---: | ---: |
| Paper Glider | 7,540 → 2,936 | 55.20 → 36.29 | 33.4 → 16.8 |
| Magnet Mayhem | 11,480 → 4,466 | 49.32 → 43.44 | 33.3 → 16.8 |
| Blob Battle | 12,524 → 5,948 | 41.33 → 41.48 | 33.3 → 33.3 |
| Sky Pancakes | 11,848 → 6,122 | 60.70 → 39.46 | 33.4 → 33.3 |
| Desk Karts | 20,736 → 19,810 | 68.59 → 52.11 | 50.0 → 33.4 |
| Recess Kitchen | 13,928 → 8,750 | 57.25 → 40.18 | 33.4 → 16.8 |
| Crab Volley | 16,948 → 8,660 | 53.31 → 40.56 | 33.4 → 33.3 |

All 70 active windows finished without a restart. Six games had a
shorter draw interval in every pair. Blob Battle was quicker in two
pairs and slower in three. The project comparator found p95 improvements
beyond the observed spread for Paper Glider and Recess Kitchen only.
The changes in fresh and cached startup were within the observed spread
or inconsistent for all seven games.

Five further pairs with the build order reversed put Blob Battle at
44.10 → 40.57 ms per draw and 16.8 → 33.3 ms browser p95. The latter
difference equalled the measured spread. Across all ten runs per build,
the medians were 41.64 → 41.03 ms per draw and 33.3 → 33.3 ms p95.
Magnet Mayhem again drew faster in all five pairs (49.76 → 41.07 ms).
Rail Rush and Egg Rush remained near 50 ms p95 in both builds. Their
draw intervals went from 66.20 to 69.64 and 60.03 to 62.08 ms, with two
faster pairs and three slower in each case. Egg Rush took 540 → 637 ms
to play from cache, slower in all five pairs but within the 113 ms spread.
Prioritize these two games for follow-up.

In the two-second sweep all 45 games and the portal responded. Median
time to play was 633 → 621 ms fresh and 532 → 490 ms cached. Median
browser p95 was 33.3 ms on both builds. Seven games exceeded 42 ms
before and two after. These single visits identify candidates for
repeat testing and cannot establish a catalog-wide speed change.

The five-sample portal comparison reported 899 → 991 ms for fresh
readiness and 756 → 728 ms cached, both within the measured spread.
Six paired visits in an open browser gave median first contentful paint
of 458 → 468 ms for new contexts and 272 → 258 ms for reloads. Neither
build showed a layout shift in those measurements.

In four new-browser pairs, first paint took 3.23 → 3.36 s. Reversing
the starting build for another four yielded 3.49 → 3.41 s. Combined
medians were 3.30 → 3.38 s. Catalog scroll duration over five pairs
was 1,351 → 1,339 ms and p95 went from 144 to 160 ms. A second set
starting with the new build gave 1,448 → 1,395 ms and 150 → 151 ms
respectively. All 163 visible cover checks passed on each visit.
Use these software-rendered results for local comparisons only.

### Tenth improvement pass · 22 December 2026 UTC

Compared release `d4fa88484d0fd0ec` with a byte-identical rebuild of
`56516e08048072be`. Across 684 gameplay frames at 960 × 540 in light
mode, submitted triangles fell 4.1% from 6,669,752 to 6,398,802.
Instances rose from 175,966 to 180,595. The seven focus games used
20.4% fewer triangles in 120 frames (1,329,924 → 1,058,974). Their
instance count grew from 34,771 to 39,400. The maximum across the
catalog stayed at 32,596 triangles. All 42 title scenes retained
their geometry.

Each row uses five paired trials in headless Chromium 156 with
SwiftShader at 1280 × 720. The order alternated by build and the
first game rotated. Each active window lasted three seconds without
a restart. Draw intervals use elapsed active time divided by WebGL
colour clears. Browser p95 measures animation callbacks. The last
column counts pairs in which the new build drew faster. After each
revision, we retested changed games and verified that the other measured
game pages were byte-identical to their final versions.

| Game | Peak triangles | Median ms per draw | Median browser p95 in ms | Faster pairs |
| --- | ---: | ---: | ---: | ---: |
| Rail Rush | 13,812 → 10,906 | 70.93 → 57.54 | 50.0 → 50.0 | 5/5 |
| Egg Rush | 24,028 → 18,146 | 62.98 → 46.88 | 50.0 → 33.4 | 5/5 |
| Bonk Garden | 9,352 → 9,842 | 36.42 → 38.35 | 16.7 → 16.8 | 0/5 |
| Cake Guards | 11,036 → 7,106 | 38.45 → 40.23 | 16.8 → 16.8 | 2/5 |
| Robo Swarm | 6,892 → 6,694 | 44.35 → 39.72 | 33.3 → 16.8 | 5/5 |
| Skybound Golf | 12,220 → 7,406 | 43.61 → 37.10 | 33.3 → 16.8 | 4/5 |
| Crab Volley | 8,660 → 8,660 | 38.65 → 38.60 | 16.8 → 16.8 | 3/5 |

Rail Rush and Egg Rush now draw the visible station and stadium
surfaces and omit the sky behind those backdrops. Both drew faster
in all five pairs. Rail Rush still reached 50 ms p95. The project
comparator found p95 improvements beyond the observed spread for
Robo Swarm and Skybound Golf. In Egg Rush, Robo Swarm and Golf,
total script time rose by 15–19 ms in the three-second window as the
median draw counts increased from 49 to 68, 73 to 81 and 70 to 87.

The first garden and bakery designs took 50.10 and 60.12 ms per draw.
Reordering the geometry and reusing the lit colours on horizontal
surfaces restored browser p95 to within 0.1 ms of baseline. Bonk
Garden still used 1.93 ms more per draw at the median. Cake Guards
used 1.78 ms more. These costs accompany the new
planters, flowers, towers, firing and aiming cues. The separate shadow
pool resets each frame, so the tower and bumper shadows must be submitted
again even when the renderer reuses the scenery buffers.

The comparator flagged longer intervals from a cached Start action to
the first observed input response in Bonk Garden (165 → 251 ms) and
Crab Volley (136 → 227 ms). The corresponding times from navigation
were 554 → 597 ms and 594 → 608 ms, within the measured spread.
Cached time to play in Golf went from 466 to 575 ms, slower in all
five pairs but within the 185 ms spread. Recheck these on classroom
hardware.

Both two-second sweeps reached the portal and all 45 games. Median
time to play went from 641 to 653 ms fresh and 538 to 542 ms cached.
Median browser p95 stayed at 33.3 ms. Four titles exceeded 42 ms in
the final sweep, including Rail Rush, Egg Rush, Block World and Lucky
Lake. The benchmark games were at 16.7 ms. Single visits help select
the next games for repeated checks.

In the five-sample portal comparison, median readiness went from
1,052 to 869 ms fresh and 789 to 729 ms cached. Both changes were
within the measured spread. Across six pairs in an open browser,
median first contentful paint went from 468 to 472 ms in new contexts
and 250 to 282 ms on reloads, with no observed layout shift. In four
pairs that started a new browser per visit it went from 3.50 to 3.28 s.
Across five paired catalog scrolls, median duration went from 1,429
to 1,369 ms and median p95 frame time from 145 to 139 ms. All 163
visible covers loaded in every run.

### Eleventh improvement pass · 22 December 2026 UTC

Compared the previous local release `d4fa88484d0fd0ec` with `2dc08b05d08e01e8`.
Chromium 156 used SwiftShader at 1280 × 720. Each game had five
three-second pairs. The browser order alternated. Multi-game runs
rotated the first title. The draw interval divides active time by WebGL colour clears.
The p95 column measures the browser animation interval separately.
The same 684 seeded light-quality frames sent 6,398,802 → 6,174,498
triangles and 180,595 → 182,484 instances. All 42 title counts matched.

| Game | Peak triangles | Median ms per draw | Browser p95 ms | Faster draws |
| --- | ---: | ---: | ---: | ---: |
| Lucky Lake | 21,690 → 22,124 | 57.90 → 40.44 | 33.4 → 33.3 | 5/5 |
| Word Garden | 11,636 → 7,204 | 54.72 → 38.51 | 33.4 → 16.8 | 5/5 |
| Cloud Hop | 32,596 → 16,704 | 52.48 → 47.07 | 33.4 → 33.3 | 5/5 |
| Merge 2048 | 4,944 → 3,556 | 42.22 → 41.94 | 33.3 → 33.3 | 2/5 |
| Egg Rush | 18,146 → 18,146 | 55.17 → 54.13 | 33.4 → 33.4 | 3/5 |
| Snake Arena | 14,408 → 10,080 | 37.87 → 33.11 | 16.8 → 16.8 | 5/5 |

Lucky Lake draws the water behind the pier without a separate sky pass.
Cloud Hop keeps detailed nearby platforms and uses simpler distant
clouds and stars. Word Garden's p95 improved beyond the measured
spread. The portal now provides a button to return keyboard focus
after reading the controls, leaving a paused round paused.

The standard input burst cleared Merge too quickly, and rapid guesses
could end Word Garden early. Only the paired timing probe changed
the input rate on both builds. It rotated one direction every 375 ms
in Merge and pressed 1 every 1.55 s in Word Garden. The two-second
catalog sweeps kept the standard inputs. After a 1.1 s settle, Merge went
from 56 WebGL draws to zero over 2.5 s without input. Both Merge
and reduced-motion Word Garden redrew on input, resize and resume.
A delayed bee hint also woke the board.

The previous Egg Rush lane gap gave perfect runs for all 24 seeds on
both stages one and six. With obstacle reach of 1.24 m, the same
98 px drag from the centre of a 960 px playfield won none. The three
other offsets kept their previous outcomes. Rail Rush's experimental
sidewalks and wall ordering went from 60.01 to 60.56 ms per draw
with p95 still at 50 ms. We kept the original station.

Snake Arena's first iteration cost 39.69 ms per draw against 37.53 ms.
Using the renderer's clear colour between the 3D grid lines removed
two large surfaces. The revised game drew faster in five fresh pairs.
Median time to play in those isolated launches rose from 1,371 to
1,470 ms fresh and 536 to 618 ms cached, both within the observed
spread. The new rival paths avoid an automatic opening hit. Holding
boost on stage six first hit a rival at 2.38 s instead of 0.35 s in
the initial prototype.

Both full sweeps reached all 45 games and the portal with no errors.
Median time to play was 657 → 690 ms fresh and 569 → 553 ms cached.
Median browser p95 was 33.3 ms in both. The three benchmark games
were at 16.7–16.8 ms. Rail Rush, Dino 3D, Egg Rush, Desk Karts,
Free Kick and Penalty Cup reached 50 ms on the second run. That
sweep preceded the final Snake Arena adjustment, measured separately
above. Other game pages only changed the shared script version.
The final build had a separate browser check across the catalog.

Portal readiness across five samples was 1,148 → 1,072 ms fresh and
878 → 748 ms cached, within the observed variation. After one warm-up
pair in each order, 16 pairs in open browsers gave first paint of
462 → 486 ms fresh and 272 → 290 ms cached. Four browser launches
per build gave 3,418 → 3,284 ms. Across ten pairs, the seven-stop
scroll took 1,396 → 1,442 ms with p95 of 136 → 147 ms. All 163
visible card checks per run had decoded covers. Keep investigating
paint and scroll on classroom hardware. The last Snake Arena change only
updated the release ID in the portal markup.

### Twelfth improvement pass · 22 December 2026 UTC

Compared local builds `2dc08b05d08e01e8` and `0ed6bf8dbdd40d20` with
Chromium 156 and SwiftShader at 1280 × 720. Each row uses five
three-second pairs, alternating build order and rotating the first game.
Active time divided by WebGL colour clears estimates ms per draw.
The browser p95 measures animation callbacks separately. There were no
restarts in these pairs. All 42 title scenes kept their geometry counts.
Across 684 seeded light-quality gameplay frames, triangles changed from
6,174,498 to 6,162,538 and instances from 182,484 to 186,103.

| Game | Peak triangles | Median ms per draw | Browser p95 ms | Faster draws |
| --- | ---: | ---: | ---: | ---: |
| Tunnel Blitz | 5,700 → 3,648 | 51.09 → 36.17 | 33.3 → 16.8 | 5/5 |
| Neon Slope | 5,008 → 5,536 | 53.94 → 41.94 | 33.4 → 16.8 | 5/5 |
| Paint Tanks | 9,536 → 10,366 | 47.66 → 41.30 | 33.3 → 33.3 | 5/5 |
| Sneaky Levels | 9,684 → 9,540 | 40.18 → 36.80 | 33.3 → 16.8 | 5/5 |
| Desk Karts | 19,810 → 15,874 | 59.42 → 54.31 | 50.0 → 33.4 | 5/5 |
| Splat Strike | 8,860 → 9,696 | 58.15 → 43.17 | 33.4 → 33.3 | 5/5 |
| Free Kick | 19,352 → 19,242 | 68.35 → 46.41 | 50.0 → 33.4 | 5/5 |
| Penalty Cup | 15,068 → 14,958 | 62.91 → 46.23 | 50.0 → 33.3 | 5/5 |

Seven draw intervals improved beyond both runs’ p10–p90 spread.
Desk Karts stayed within it. Distant gates and karts use simpler 3D
models. The football pitch uses adjacent strips, and several backgrounds
use the renderer's clear colour. Total active script time increased in
Tunnel Blitz, Splat Strike and Sneaky Levels as they drew more frames.
Median script ms per draw was 1.43 → 1.27, 1.76 → 1.45 and 1.29 → 1.30,
respectively. Splat Strike's fresh time to play fell from 796 to 667 ms.

Paint Tanks initially spent 84 → 245 ms in scripts through the first
cached input. Reusing an existing material for aim dots and island
highlights brought that to 94 → 114 ms in the two-game rerun used above.
Cached time to play was 538 → 536 ms. Fresh time rose from 1,337 to
1,541 ms within a wide spread. Check on classroom devices.

The two-second sweeps reached all 45 games and the portal. One sample
per game gave median time to play of 691 → 682 ms fresh and 595 → 556 ms
cached. Median browser p95 was 33.3 ms on both builds. The three original
games measured 16.7–16.8 ms. Short rounds triggered four automatic restarts
before and three after. Treat this as a screen for slow games. Rail Rush,
Egg Rush and Desk Karts reached 50 ms on the second sweep. Only Paint Tanks
and Sneaky Levels changed after that sweep. Both had separate rechecks.

Portal readiness across five samples was 1,091 → 1,011 ms fresh and
778 → 748 ms cached, within the observed variation. Eight pairs after
one warm-up gave first contentful paint of 506 → 504 ms fresh and
318 → 306 ms cached. Five scroll pairs took 1,505 → 1,409 ms with
174 → 151 ms p95 and no missing covers in 163 checks per run.
The logo settles after one entrance. Three running animations dropped to
zero on idle desktop and mobile pages. The final material change only
updated the release ID in the portal markup.

### Thirteenth improvement pass · 22 December 2026 UTC

Compared local builds `0ed6bf8dbdd40d20` and `d69c0a6e5959d9ea` in
Chromium 156 with SwiftShader at 1280 × 720. Five three-second pairs
per game alternated build order and rotated the first game. The draw
interval divides active elapsed time by WebGL colour clears. Browser
p95 measures callback intervals separately. These are software-renderer
measurements. Classroom hardware still needs a separate check.

| Game | Peak triangles | Median ms per draw | Browser p95 ms | Faster draws |
| --- | ---: | ---: | ---: | ---: |
| Ball Storm | 7,940 → 7,940 | 49.63 → 35.01 | 33.3 → 16.8 | 5/5 |
| Beat Dash | 4,856 → 5,108 | 50.89 → 39.59 | 33.3 → 16.8 | 5/5 |
| Dino 3D | 16,848 → 15,728 | 72.21 → 49.77 | 50.0 → 33.4 | 5/5 |
| Rail Rush | 10,906 → 10,894 | 65.93 → 61.00 | 50.0 → 50.0 | 3/5 |
| Egg Rush | 18,146 → 18,134 | 53.17 → 47.74 | 33.4 → 33.3 | 5/5 |
| Desk Karts | 15,874 → 15,862 | 62.18 → 52.64 | 50.0 → 33.4 | 5/5 |

The solo race views use the clear colour for the surrounding ground.
Split screens keep the ground mesh. Dino uses simpler distant palms,
and Beat Dash and Ball Storm use single-colour skies. The new rhythm
display, planets and piece details increased geometry in two scenes.
Across 684 seeded light-quality gameplay frames, triangles changed
from 6,162,538 to 6,168,954 and instances from 186,103 to 185,891.
All 42 title scenes retained their geometry counts.

On 60 deterministic routes per stage, Dino collected every pickup with
no lost lives in 181 of 360 runs before the change and all 360 after.
At stage six the same timed inputs collected 5,848 → 7,200 of 7,200 pickups. Each set included
one alternating two-lane route. This measures reachability under timed
inputs. Human players still steer, jump and slide.

In separate 960 × 540 reduced-motion tests, Block Burst and Ball Storm
held their still frames for 2.5 seconds. After one second to settle,
WebGL colour clears fell from 71 and 76 respectively to zero. Moving,
resizing, resuming and confirming a move all woke the game. The idle
test counts renderer work only. Simulation time continues to advance.

The two-second screen across 45 games measured median fresh time to
play of 726 → 710 ms and cached time of 583 → 582 ms. Median browser
p95 held at 33.3 ms. Each sweep restarted four short rounds, and all
45 games responded to an input. The final three original benchmarks
were at 16.7–16.8 ms. Single samples guide the next checks.

Dino 3D, Ball Storm and Beat Dash improved beyond the wider p10–p90
spread. The three other draw interval changes stayed within it. None
of the paired runs restarted. Total script time rose from 91 to 117 ms
in Beat Dash and from 86 to 108 ms in Egg Rush. Median draws increased
from 60 to 79 and 57 to 64, respectively. Script time per draw changed
from 1.53 to 1.48 ms and 1.60 to 1.69 ms, within variation.

Rail Rush still reached 50 ms p95. Five more pairs per game put Critter
Mart and Block World at 33.4 ms on both builds after isolated 50 ms
readings. Paint Tanks took 684 → 732 ms to start fresh and 510 → 531 ms
cached, within variation. The repeated tests found no startup regressions
outside the measured spread.

For the portal, five samples gave median readiness of 1,097 → 1,033 ms
fresh and 849 → 861 ms cached. Across eight pairs after one warm-up,
first contentful paint was 508 → 480 ms fresh and 264 → 280 ms cached.
Both changes were within variation, with zero layout shift. Five full
scroll pairs took 1,339 → 1,326 ms with 160 → 157 ms p95 and no missing
covers in 163 checks per run.

All 45 current games and 42 classics passed 348 interaction checks.
All 16 stage saves and one favourite survived the two offline upgrade
tests byte for byte. Managed Chromium blocked the direct folder sound
test before navigation. The other 103 browser tests passed, including
the new input tests. A separate offline HTTP test with isolated audio
preferences covered all 45 games.

Next, profile the Rail Rush station on classroom hardware. Rotate full
runs to Critter Mart, Block World, Magic Crayon and Candy Rope. Recheck
scripting in Egg Rush and Beat Dash alongside the draw intervals.

### Fourteenth improvement pass · 22 December 2026 UTC

Compared gameplay in `d69c0a6e5959d9ea` and `6a5e1d3ea5b6d33d` in
Chromium 156 with SwiftShader at 1280 × 720. Five three-second pairs
per game alternated release order and rotated the first game. Both
builds used the same seed and a fresh browser for each round. Counted
WebGL colour clears during active play and divided the elapsed time by
the draw count. The browser p95 measures animation callback intervals.
The market test served the requested dishes and the truck crossed a
bridge built with 20 right-arrow presses. No timed pair needed a restart.

| Game | Peak triangles | Median ms per draw | Browser p95 ms | Faster draws |
| --- | ---: | ---: | ---: | ---: |
| Rail Rush | 10,894 → 10,020 | 57.08 → 50.16 | 49.9 → 33.4 | 4/5 |
| Critter Mart | 9,540 → 9,518 | 55.03 → 48.89 | 33.4 → 33.4 | 5/5 |
| Block World | 5,752 → 5,802 | 52.42 → 36.68 | 33.4 → 16.8 | 5/5 |
| Magic Crayon | 2,900 → 2,898 | 40.35 → 33.45 | 33.3 → 16.7 | 5/5 |
| Candy Rope | 6,734 → 6,732 | 45.66 → 35.75 | 33.3 → 16.8 | 5/5 |

The five scenes use the clear colour for a flat surface. The station
buildings now follow the track and the mine only draws exposed soil.
The drill gained treads and a trail marks the selected direction.
Across 684 comparable light-mode frames, triangles fell from 6,168,954
to 6,159,044 and instances from 185,891 to 184,701. All 42 title scenes
retained their counts. Four games beat the wider p10–p90 draw interval
spread. Rail Rush improved by 6.92 ms with a 7.71 ms spread.

Block World drew 59 → 87 frames per sample and Magic Crayon 75 → 91.
Total scripting increased by 23.6 and 19.6 ms respectively. Scripting per
draw was 1.76 → 1.50 and 1.12 → 1.14 ms, both within observed variation.
At 960 × 540, idle draws in 2.5 seconds fell from 79 to 0 in Magic Crayon.
With reduced motion, Candy Rope went from 72 to 0, Critter Mart from 71
to 2 and Block World from 69 to 3. The last two repainted when the timer
changed and the mine also removed the opening hint. Input, resize and
resume repainted each scene.

Across 238 release times per stage on levels 2–6, Candy Rope's cue
identified 183 → 280 of 280 successful releases. Neither run gave a
false positive. The new cue uses the actual catch radius and 60 Hz
integration. The collision rules and successful release times stayed
the same.

Build `16d36405f8f43e99` gives the Arabic titles extra clearance above
the instructions. Relative to the timed build, all 42 game pages
changed only the stylesheet version. The only stylesheet change was
the heading transform. All 42 seeded first gameplay screens matched
at 800 × 450 outside the animated mute control. The ZIP increased by
2,376 bytes relative to pass 13 and passed all 60 asset measurements.

With a coarse pointer at 320 × 640, 44 of 45 guides led with a gesture,
up from 21. Keyboard Obby retained keyboard instructions. The portal
and all games completed three sweeps with no page errors. From pass 13
to the timed build to the final ZIP contents, median time to play was
680.2 → 707.0 → 740.5 ms fresh and 556.2 → 554.3 → 594.7 ms cached. The 35
unchanged pages in the timed build moved from 674 to 709 ms fresh.
None of the five paired gameplay tests showed startup changes beyond
the observed spread. Median browser p95 across games held at 33.3 ms.
The three benchmark games each measured 16.8 ms in the final sweep.

Five extra pairs comparing pass 13 to the final title styles alternated
build and game order, using a new browser per build and a 250 ms active
window for startup checks only. Magic Crayon measured 1,578 → 1,319 ms
fresh and 652 → 586 ms cached. Egg Rush measured 822 → 739 ms fresh
and 627 → 576 ms cached. These differences remained within variation.
The slower full sweep needs more testing across devices.

The portal took 1,092 → 1,081 ms to show usable content fresh and
793 → 851 ms cached in five samples per build. The first sample in a
new browser took 4.6–5.5 seconds across builds. In 16 pairs after
warm-up, median first contentful paint went from 480 to 510 ms fresh
and 266 to 290 ms cached, within spreads of 122 and 70 ms. No layout
shifts were recorded. Two scroll runs with opposite starting orders
gave ten pairs. Median duration rose from 1,440 to 1,453 ms and median
p95 from 150 to 169.5 ms. The latter worsened in eight pairs but the
difference stayed below the wider 38.3 ms spread. Every run found all
163 visible covers. Follow up on first visits and scrolling on classroom
hardware.

All 45 games and 42 classics passed 348 browser interactions. The
shared suite passed 739 tests, the offline suite 44. Upgrades retained
16 saves and a favorite byte for byte. The focused browser suites passed
104 of 105 checks. Managed Chromium blocked `file://` navigation before
the sound check. Offline mute and unmute with separate preferences
worked in all 45 games over local HTTP.

### Fifteenth improvement pass · 22 December 2026 UTC

Compared the previous offline build `16d36405f8f43e99` with
`e0e2da80b332365b` in Chromium 156 with SwiftShader at 1280 × 720.
Each game had five three-second pairs with standard motion, rotating
the starting game and alternating build order. Counted WebGL colour
clears during play. Every pair finished without a restart.

| Game | Peak triangles | Median ms per draw | Browser p95 ms | Faster draws |
| --- | ---: | ---: | ---: | ---: |
| Steady Hand | 5,836 → 5,788 | 43.25 → 33.01 | 16.8 → 16.8 | 5/5 |
| Seek & Zoom | 32,520 → 32,084 | 53.33 → 44.54 | 49.9 → 33.3 | 5/5 |
| Chaos Island | 4,604 → 4,524 | 46.12 → 34.35 | 33.3 → 16.8 | 5/5 |

The three scenes now clear to a solid sky, table or sea colour behind
the models. The wire uses fewer segments along gentle curves. The draw
interval gains exceeded the wider p10–p90 spread in each game. Seek &
Zoom used more script time during active play (median 77.2 → 96.7 ms).
Across all five windows it drew 292 → 344 frames and used 1.410 → 1.403
ms of script per draw. The 684 seeded gameplay frames across 42 titles
used 6,159,044 → 6,143,868 triangles and 184,701 → 184,968 instances.
All title scene counts stayed the same.

With reduced motion and no input on stage six, Steady Hand redrew
73 → 2 times and Seek & Zoom 60 → 2 times over 2.5 seconds. Both clocks
updated every second. The wire gained a precision toggle. The search
board now names the target, uses distinct shapes and announces the
hint row and column. Chaos Island keeps a separate drag per player,
including across the midpoint, and accepts a jump during a drag.
Desktop stage one and touch stage six earned and reloaded three stars
in each game. The benchmarks reached eight perfect corners, row 24
and ten correct keys with stage two saved.

Across all 45 games, one matched two-second sweep per build showed
median playable time of 692 → 709 ms fresh and 576 → 585 ms cached,
with median browser p95 of 33.3 ms in both. These are screening numbers.
The timing comparator requires at least five samples per target.
All resources loaded by the three benchmarks matched byte for byte.

In five more two-second pairs, the median p95 for each benchmark
was 16.8 ms on both builds. Snake Arena measured 16.8 → 16.8 ms and
Tic-Tac-Toe 33.4 → 33.3 ms. Cached startup in Road Hopper (209 → 298 ms)
and Tic-Tac-Toe (555 → 679 ms) rose within the observed spreads. The
script counter resets on reload. The comparator rejected Road Hopper’s
incomplete script samples, so these figures use the complete sets of
frame and startup samples only.
Five further one-second pairs on the three benchmarks completed with
no reloads. The project comparator found no timing changes outside
normal variation in those runs.

The portal now lists the three rounds as a minute or less and explains
the new controls. It reuses desktop card layers and paints both sizes
of background dot in one tile. Five visits measured 1,001 → 1,016 ms
to usable content fresh and 782 → 760 ms cached. Across five pairs
of new browser launches, first contentful paint took 3,696 → 3,624 ms.
No layout shifts were recorded. In ten matched scrolls with starting
order reversed halfway, seven finished faster. Median duration was
1,423 → 1,437 ms and p95 frame time 162.5 → 149 ms. All 163 visible
covers loaded on each run. Differences stayed within the observed
spread. First visits on classroom hardware still need attention.

All 60 asset checks passed without warnings. The shared suite passed
741 tests and the offline suite passed 44. All 45 games and 42
classics passed 348 browser interactions. Offline upgrades preserved
17 saves and a favorite byte for byte. The wire speed notice and
search hints appeared as polite, atomic status updates in Chromium’s
accessibility tree. The browser suites passed 106 of 107 tests.
Managed Chromium blocked the direct `file://` sound test before
navigation. All 45 games muted and unmuted offline over local HTTP
with isolated media preferences. Actual screen reader speech, physical
touch devices and classroom GPUs remain untested.

Next, profile Snake Arena and Tic-Tac-Toe startup, rotate touch and
two-player playtests to Balloon Blast and Sandwich Tower, and compare
first paint and scrolling on classroom hardware when available.

### Sixteenth improvement pass · 22 December 2026 UTC

Compared local releases `e0e2da80b332365b` and `7491e54ad9537f62` in
Chromium 156 with SwiftShader at 1280 × 720. For each game, ran five
pairs of three-second input sequences with normal motion, alternating
build order and rotating the first game. No rounds restarted. The
interval per draw is active time divided by WebGL colour clears. The
browser column is the median of each run’s p95 animation frame interval.

| Game | Peak triangles | Median ms per draw | Browser p95 ms | Faster draws |
| --- | ---: | ---: | ---: | ---: |
| Balloon Blast | 6,348 → 6,032 | 47.47 → 40.66 | 33.4 → 33.2 | 5/5 |
| Tic-Tac-Toe | 7,954 → 7,618 | 47.54 → 37.54 | 33.3 → 16.8 | 5/5 |
| Sandwich Tower | 6,268 → 6,100 | 46.17 → 37.86 | 33.3 → 16.8 | 5/5 |
| Snake Arena | 10,080 → 9,980 | 34.78 → 34.90 | 16.8 → 16.7 | 3/5 |

The first three draw intervals improved beyond observed variation.
Snake Arena’s 0.12 ms change was within a 1.56 ms spread. Script cost
per draw stayed flat or fell. The first three games used 9–21 ms more
script time per run while drawing more frames, within the observed
spread. The pier reuses crate geometry. The sea, notebook and tiled
wall use the clear colour between 3D details. Across 684 matched play
frames, triangles fell from 6,143,868 to 6,123,348. Only the four
games above changed visually. All 42 title screenshots matched.

The portal and 45 games passed a two-second sweep per build. Median
game startup went from 675 to 709 ms fresh and 582 to 586 ms cached.
Median p95 stayed at 33.3 ms. Five more startup pairs per changed
page, after loading unchanged Ball Storm first, gave 722 → 712 ms
fresh and 611 → 595 ms cached across the five pages. No individual
change exceeded variation. Early font requests and changing when
rendering starts showed no reliable benefit and were left out.

All three benchmarks stayed near 16.8 ms p95. Five extra pairs of
one-second openings had no resets. Drift King’s short samples showed
33.4 → 16.8 ms p95 despite identical resources. No benchmark speedup
is claimed. Real controls reached eight perfect corners, row 24 and
ten correct keys with stage two saved.

Portal first paint took 3,496 → 3,780 ms in five new-browser pairs
and 472 → 502 ms in eight pairs of fresh contexts after warm-up.
No layout shifts occurred. Ten paired scrolls gave 1,486 → 1,444 ms
and 162 → 159.5 ms p95. All 163 visible card checks passed per run.
Timing differences stayed within the observed spread.

On phones at 320 × 640, 390 × 844 and 568 × 320, loading panels with
clipped art or controls fell from 135 to zero. Both recovery actions
fit after timeout. All 45 Arabic guides fit. With reduced motion and
no input for 2.5 seconds, Tic-Tac-Toe redrew 75 → 0 times and Balloon
Blast 74 → 1. All four focus games finished stages one and six and
reloaded the earned stars and score. Two simultaneous sandwich drops
counted, including a 7–7 draw. Four contacts controlled both ducks.
Snake Arena accepted a second finger for boost during a drag.

All 60 budgets, 744 shared tests, 44 offline checks and 348 browser
interactions across 45 current and 42 classic games passed. Three
offline upgrade tests preserved 21 saves and a favorite byte for byte.
The focused browser suite passed 109 of 110 cases. Managed Chromium
blocked the direct `file://` sound test before navigation. Offline
mute and unmute worked for all 45 games over local HTTP with isolated
preferences. Physical touch devices, screen reader speech and
classroom GPUs remain untested.

Next, rotate two-player control checks to Crab Volley, Free Kick
and Penalty Cup. Repeat startup measurements on Magnet Mayhem and
Cloud Hop before changing their loading code.

### Seventeenth improvement pass · 22 December 2026 UTC

Compared `7491e54ad9537f62` and `5750447dd4867b6e` on Chromium 156 with
SwiftShader at 1280 × 720. Five matched three-second trials per title
alternated build order and rotated the first game. No restarts.
Draw interval is active time divided by WebGL colour clears. Browser
p95 is the median of the five p95 animation frame intervals.

| Game | Peak triangles | Median ms per draw | Browser p95 ms | Faster draws |
| --- | ---: | ---: | ---: | ---: |
| Free Kick | 19,242 → 13,152 | 51.03 → 45.25 | 33.4 → 33.3 | 4/5 |
| Penalty Cup | 14,958 → 8,868 | 48.93 → 45.03 | 33.4 → 33.3 | 5/5 |
| Crab Volley | 8,660 → 8,618 | 43.57 → 35.97 | 33.3 → 16.8 | 5/5 |
| Magnet Mayhem | 4,466 → 4,024 | 46.94 → 37.93 | 33.3 → 16.8 | 5/5 |
| Cloud Hop | 16,704 → 15,744 | 48.70 → 48.42 | 33.3 → 33.3 | 4/5 |
| Recess Kitchen | 8,750 → 8,598 | 43.71 → 40.62 | 33.3 → 16.8 | 4/5 |

Only Crab Volley and Magnet Mayhem beat the timing threshold. Both
avoid drawing a full backing surface behind the arena. The football
games keep only the visible sky banks and use single surfaces for
net strands and pitch markings. Across the same 684 gameplay frames,
triangle counts fell from 6,123,348 to 5,804,244. All 60 asset checks
passed. The ZIP grew by 3,850 bytes.

The portal and 45 games passed the two-second sweep in both builds.
Median fresh and cached game starts were 774 → 718 and 601 → 611 ms
respectively. Median p95 stayed at 33.3 ms. Five further startup pairs
per football game, Cloud Hop and Magnet Mayhem showed no difference
beyond normal variation. The three benchmarks loaded identical assets.
In five matched one-second openings each, p95 held at 16.8 ms with
zero restarts. Both full sweeps needed the same four round restarts.

Fresh-browser first paint was 4.38 → 4.12 s. After warm-up, eight
pairs of new tabs gave 456 → 514 ms. Ten paired catalog scrolls took
1.43 → 1.52 s. Changes were within the observed spread. No layout
shifts or missing covers appeared.

Independent touch steering, jump and pulse inputs now work in Crab
Volley and Magnet Mayhem. Both cooks can flip at once. Free Kick and
Penalty Cup accept a touch shot and a separate keeper choice. All
five completed duels left solo records untouched. All six focus games
passed stages one and six with reload checks. At 320 × 180, Penalty
Cup, Cloud Hop and Crab Volley completed stage six again. With reduced
motion, the two waiting keepers and the first cloud stage dropped
from 30–32 colour clears to zero in about 1.1 seconds. All six exposed
polite, atomic status updates in Chromium’s accessibility tree.

The portal now puts a gesture first in the reading order of all 44
touch guides, up from 24. Keyboard Obby keeps keyboard instructions.
All 180 loading checks passed across four widths. Offline upgrades
preserved 25 saves and a favorite across two test profiles.

Passed 747 shared tests, 44 offline checks and 348 interactions
across 45 current games and 42 classics. The 42 title comparisons
matched. Only the six focus games changed in the gameplay captures.
The browser suite passed 111 of 112 cases. Managed Chromium blocked
the direct `file://` sound test before navigation. All 45 games
muted and unmuted offline over local HTTP with isolated preferences.
Physical devices, classroom GPUs and spoken output remain untested.

Next, measure startup in Blob Battle, Frog Pinball and Cake Guards.
Those had the three slowest average fresh starts across both sweeps.
Check simultaneous flippers, dashing while steering and touch aiming.

### Eighteenth improvement pass · 22 December 2026 UTC

Compared the previous local build `5750447dd4867b6e` with
`6cedc43150ae1b22` in headless Chromium 156 using SwiftShader. Five
alternating pairs per game used three seconds of active play with
rotating start order. Time per draw is active wall time divided by
WebGL draws. The p95 column measures animation frame intervals.

| Game | Peak triangles | Median ms per draw | Median p95 ms | Pairs with shorter draw intervals |
| --- | ---: | ---: | ---: | ---: |
| Blob Battle | 5,948 → 5,946 | 53.51 → 41.47 | 33.4 → 16.8 | 5/5 |
| Frog Pinball | 8,722 → 8,214 | 45.48 → 35.24 | 33.3 → 16.8 | 5/5 |
| Cake Guards | 7,106 → 6,168 | 45.74 → 48.37 | 33.4 → 33.4 | 3/5 |
| Lucky Lake | 22,124 → 21,496 | 49.20 → 43.12 | 33.4 → 33.3 | 5/5 |
| Paper Glider | 2,936 → 2,936 | 45.68 → 41.60 | 33.3 → 33.3 | 5/5 |

Across 684 gameplay frames the triangle count fell from 5,804,244
to 5,771,816. The renderer’s clear colour supplies the flat backgrounds
behind the 3D playfields in four games. Frog Pinball stopped redrawing
while waiting for launch, down from 34 colour clears in 1.1 seconds
with reduced motion.

Frog Pinball and Lucky Lake beat the wider p10–p90 spread. Blob
Battle and Paper Glider won all five pairs within that spread.
Five additional pairs in reverse order put Frog Pinball ahead in
nine of ten pairs. Its median p95 fell from 33.4 to 16.8 ms. It
drew 65 → 86 frames per sample, raising total script time from 104
to 123 ms while script per draw was 1.58 → 1.45 ms. Across ten pairs
Cake Guards was within variation at 47.20 → 48.77 ms per draw,
with unchanged p95 at 33.4 ms.

All 45 games ran in both sweeps. Median fresh starts were
785 → 774 ms and cached starts were 599 → 652 ms. The 40 unchanged
games also had slower cached starts. Median p95 held at 33.3 ms.
Across five repeated opening tests each, Drift King, Road Hopper
and Keyboard Obby all held at 33.3 ms p95. The bytes of every
resource they requested matched.

Five further startup pairs after a warm-up game found no consistent
change in Blob Battle, Frog Pinball, Cake Guards or Lucky Lake. Fresh
browser first paint was 4.45 → 4.41 s. Eight new-tab pairs after
warm-up gave 590 → 572 ms. Ten full catalog scrolls gave median
durations of 1.52 → 1.51 s and p95 frames of 171 → 181 ms.
All were within the observed spread. There were no layout shifts
or missing covers.

Multi-touch tests at 960 × 540 and 320 × 180 reproduced and then
verified fixes for simultaneous flippers, steering during a dash
or boost, upgrading a tower while firing and fishing on both sides.
Both players won a 5–3 fishing duel in separate runs. Solo records
were unchanged. All five games cleared stages one and six and
retained progress after reload. Blob Battle, Paper Glider and Lucky
Lake cleared stage six again at 320 × 180.

All 44 touch guides offer fullscreen and rotation help. Keyboard
Obby retains keyboard instructions. All 180 loading checks passed.
All five games exposed polite, atomic Arabic status updates in the
Chromium accessibility tree. Two upgrade profiles preserved 30 saves
and a favorite byte-for-byte, and all 45 games passed offline sound
checks over local HTTP with isolated preferences.

All 60 budgets, 752 shared tests, 44 offline checks and 348 browser
interactions passed. All 42 WebGL title comparisons matched. Only the
five focus games changed in gameplay captures. The browser suite
passed 113 of 114 tests. Managed Chromium blocked the direct
`file://` sound check before navigation. Physical phones, native GPUs
and spoken screen-reader output remain untested.

If work resumes, verify direct-folder sound on an allowed device.
Repeat the 50 ms p95 samples for Tank Splat and Skybound Golf.

### Measuring a full catalog scroll

Use two local build directories from the same catalog. The command runs in
headless Chromium, with a new context for every visit and service workers
blocked. Keep the computer free of other heavy jobs while measuring.

```sh
node tools/measure-catalog-scroll.mjs .work/performance/baseline _site
```

The test switches from Home to the speed category and back, then scrolls to
seven positions. It samples five animation frames at each stop and checks that
every visible tile has artwork. Both builds must show the same games, layout
and scroll distances. One warm-up per build precedes five pairs of timed runs.
The starting build alternates between pairs. Compare the median route duration
and the median of the per-run 95th percentile frame intervals. These are browser
rendering measurements for a fixed sequence of actions. They do not estimate
the time a child spends finding a game.

## Asset budget guardrails (`npm run perf:assets`)

Run `npm run build`, then `npm run perf:assets`. The budget checker (`tools/asset-budgets.mjs`) measures the built files in `_site` without modifying them:

```sh
npm run perf:assets -- --report artifacts/asset-budgets.json
```

Options: `--root <directory>`, `--config <file>`, `--report <file>`. All limits in `tools/asset-budgets.json` are **uncompressed on-disk bytes**:

- **Portal (`portalBytes`, `catalogDetailsBytes`):** built `index.html` and external `js/catalog-details.js`.
- **Games (`gameHtmlBytes`):** every catalog slug (including hidden entries) must have an explicit limit; missing games or obsolete limits fail.
- **Shared assets** include the game script, styles, scene code and optional libraries. Each has its own budget and must be in `sw.js` `FILES`.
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
| Dec 2026 | 45 games, including 42 new 3D editions and their earlier versions | 206,864 | 4,451,144 (142) | Shared code bundles, smaller offline installation, visibility checks, fixed scenery reuse and phone layout improvements |
