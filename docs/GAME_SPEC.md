# Game spec (the rules every game follows)

Players are **children aged 5–11** (kindergarten to 5th grade) on **old Windows school PCs with a mouse
and keyboard**, at school, as a reward. A 5-year-old who has barely used a mouse and an 11-year-old
expert play the same games, so every game scales (see "Kit v2 for game authors"). Every game is
**original and written from scratch** for this site: no copied code or art, no ads, no network
calls from games, no links to other sites. The platform contract is [`ARCHITECTURE.md`](ARCHITECTURE.md);
where the two disagree, it wins.

**Board game:** tic-tac-toe (`tic-tac-toe`) offers two players taking turns on the
same PC and a computer opponent. Both modes must
work offline and from `file://`, without player names, accounts, or a game server.

The aim is **fun**: the kind of game a child picks on Poki or CrazyGames and asks for
"one more round"—arcade, action, hyper-casual, and playful skill games (typing, keyboard
shortcuts, spelling or quick math taught through fast arcade play rather than worksheets).

## 🌐 Language: ARABIC (required)

The whole site is in **Arabic**. This was a late change, so **if a game you're working on
still has English text, converting it to Arabic is part of your job.**

- **Every piece of text the player sees is in Arabic**: the title/logo, buttons, how-to-play,
  HUD labels, popups ("ممتاز!", "رائع!"), level and world names, shop and skin names, mission
  text, achievements, bot/character names (fun, kid-friendly names that work in Arabic),
  pause and game-over screens, and the thumbnail logo text if it has any.
  Use simple, energetic Modern Standard Arabic that a child understands instantly. The youngest
  players barely read: keep words few and short, and show the action with pictures and keycaps.
- **Game title**: use the Arabic `title` from this game's entry in `js/catalog.js`.
- **Numbers** use Western digits 0–9 (scores, timers, levels): "النقاط: 120".
- **Key names** on keycaps: arrows ← → ↑ ↓ and letters (W, A, S, D, P, M, R…) stay as printed
  on the keyboard. Space = "مسافة", Enter = "Enter", Esc = "Esc", Shift = "Shift", Tab = "Tab".
  Mouse = "الفأرة", click = "انقر", drag = "اسحب". Wrap a group of keycaps in `<span dir="ltr">`
  so "← →" keeps its order.
- `<html lang="ar" dir="rtl">`. DOM panels and menus flow right-to-left, and text is right-aligned
  or centered.
- **Font**: CSS uses `var(--sg-font)`, and canvas uses `'700 40px Fredoka'` (or 500). The shared
  `Fredoka` family in `shared/game.css` automatically draws Arabic letters with a rounded Arabic
  font (Baloo Bhaijaan 2). Never draw Arabic with a font that has no Arabic glyphs. For canvas,
  wait for `document.fonts.load('700 40px Fredoka', 'ب')` or simply redraw every frame.
- **Canvas text**: set `ctx.direction = 'rtl'` when drawing Arabic. With `dir="rtl"`, the default
  `textAlign` of `'start'` means right-aligned, so **always set `textAlign` explicitly**
  (`'center'`, `'left'` or `'right'`). Never draw Arabic one letter at a time (it breaks the letter
  joining) and never use letter-spacing on Arabic.
- **Game worlds are NOT mirrored**: → still moves right, and courses, tables and mazes stay as
  designed. Only text and menu layout go right-to-left.
- **Check screenshots**: letters must be joined (not separated or reversed) and mixed Arabic with
  numbers must read correctly.

## Folder layout

```
games/<slug>/
  index.html     the game (required)
  classic.html   preserved earlier edition, when available
  arcade.js      3D game definition and round logic for shared-engine games
  thumb.svg      400×400 tile art for the home page (required)
  *.js / *.css   any other files the game needs (optional, keep them in this folder)
```

A game may only use files from its own folder plus these shared ones:

| Path (from the game folder)          | What it is                                                    |
|-------------------------------------|---------------------------------------------------------------|
| `../../shared/kit.js`               | helpers: sound, saving, keys, mouse, canvas scaling, loop, particles, lifecycle, difficulty (`Kit.dda`) |
| `../../shared/juice.js`             | optional procedural sound effects (`Kit.juice`); load it after `kit.js` |
| `../../shared/artkit.js`            | optional 2D cartoon drawing kit (`Kit.art`); stays one shared external file in the fast build |
| `../../shared/game.css`             | base page styles, the Fredoka font, overlay/panel/button/keycap classes |
| `../../lib/three/three.min.js`      | three.js r159 (classic script, gives `window.THREE`) for 3D games |
| `../../shared/gfx.js` and `webgl.js` | adaptive quality, WebGL setup and context recovery |
| `../../shared/scene.js` and `toys.js` | perspective camera, geometry, models and scenery |
| `../../shared/arcade.js` and `arcade.css` | round lifecycle, input, saving and controls |
| `../../shared/track.js`, `rally.js`, `arena.js` or `football.js` | shared movement and ball physics where needed |
| `../../shared/stadium.js` | spectator stands for the `stadium` background in both football games and Egg Rush |

## Hard rules

1. **Classic scripts only.** No `type="module"`, no `import`, no `fetch()`/XHR of local files.
   The whole site has to work when someone double-clicks `index.html` from a folder (`file://`).
   Put level data in JS files or inline.
2. **Nothing external.** No CDNs, web fonts from the internet, online or third-party analytics,
   iframes or links out. **The one exception is anonymous play statistics**
   ([`TELEMETRY.md`](TELEMETRY.md)): the portal's sender (`js/telemetry.js`) may send what is
   played on a PC, never who plays it, to the school's own statistics server, and only when the
   fast build sets that server's address (`SG_TELEMETRY_URL`). Never names, accounts,
   profiles, ages or age bands, and nothing typed. Nothing else on the site uses the network:
   games report only to the portal, through `Kit.stats` and `Kit.track` (below).
   All art is drawn in code (canvas, SVG, CSS, three.js geometry). Sound is synthesized with
   WebAudio (`Kit.juice`, `Kit.sfx` / `Kit.audio.tone` / `Kit.audio.noise`, or your own synth code).
3. **Kid-safe.** Cartoon only: no blood, gore, realistic guns, scary horror, bad words, romance or chat.
   Shooter games (the teacher asked for one) use chunky, colourful **toy paint/foam/water blasters**:
   hits make paint splats, a defeated character pops into paint/confetti and respawns.
   "Defeat" means splats, poofs, confetti and bonks. Characters are cute or silly.
4. **Fills the frame.** The page is shown in an iframe of about 1100×620, and fullscreen at
   1920×1080. Use a fixed logical resolution (16:9 is best, e.g. 1280×720) scaled to fit with
   letterboxing (`Kit.fit`), or a layout that adapts. No page scrollbars. Handle `resize`.
5. **Mouse and keyboard.** Arrow keys and Space must never scroll the page (`Kit.keys` handles
   this). Clicking anywhere in the game gives it keyboard focus. Two-player games share one
   keyboard: player 1 on **WASD** (plus nearby keys like Q/E/F/G/Space), player 2 on
   **arrow keys** (plus nearby keys like / . , Enter or the numpad), so four hands fit.
6. **Standard flow:**
   - **Title screen**: big logo/title, a big **Play** button (Enter/Space also starts), a short
     "How to play" with keycaps (`.sg-key`), and the best score or progress.
   - **In game**: score/HUD, **P or Esc pauses** (with Resume / Restart buttons), a **mute**
     button (`Kit.muteButton()`, which also binds M, unless your game needs M for something else).
   - **Game over / level complete**: result, "New best!" celebration, **Play again** (Enter/Space
     or R) and back to the menu. Getting back into the action takes one keypress.
   - Pause automatically when the tab is hidden (`Kit.loop` does this).
7. **Save progress** with `Kit.store('<slug>')`: best scores, unlocked levels, coins, upgrades,
   skins. Wrap everything so a missing localStorage never breaks the game (Kit does this).
8. **Fast.** Loads in about a second. Aim for a smooth 60 fps on an ordinary school PC with
   integrated graphics. No huge textures and no unbounded arrays; reuse objects and cap particles.
   With three.js, cap `devicePixelRatio` at 1.5 and keep draw calls low.
   A heavy 3D game also offers light graphics with `Kit.gfx` (see `docs/ARCHITECTURE.md`).
9. **Fast-build friendly.** Load your files with plain `<script src="…"></script>` and
   `<link rel="stylesheet" href="…">` tags (no extra attributes). The builder inlines the
   game-specific code and caches shared scripts and styles across games. Follow the script
   order in `games/free-kick/index.html` for a new 3D edition. Avoid repeated canvas
   readback with `toDataURL` or `getImageData` in loops. Make images once and reuse them.
10. **No console errors** at any point: loading, playing, pausing, dying, restarting,
   resizing or reloading.
11. **Zero background music.** No game, menu, pause screen, result screen or portal page may play
   background music: no music loops, sequencers, step schedulers, melody/arpeggio beds, ambient
   music drones or "menu jingles" that repeat. Allowed:
   - **One-shot SFX** caused by the player or by a game event (a jump, a pop, a goal).
   - **Short one-shot cues** of at most ~2 s: win/lose/level-up/reward fanfares.
   - **Action-tied continuous sounds** whose level follows the player's own input and that fall
     silent when the input stops (an engine while the throttle is held, a rolling ball, wind
     while steering). They must be silent on title, pause and result screens.

   Rhythm-style games keep their beat as a **visual** pulse driven by the game clock, and may
   quantise the pitch of player-triggered SFX to a scale (the player "plays" the notes); they
   never schedule notes on their own. No music toggles, no `music` save keys, no "الموسيقى"
   buttons. Old saves that carry a `music` key are simply ignored. Guard:
   `tools/tests/zero-bgm.test.mjs` (browser suite) counts every `AudioScheduledSourceNode.start()`
   call in every catalog game during idle windows on the title screen and the pause screen; any
   start in those windows fails.

Tic-tac-toe uses a DOM board that boots live against its next cup opponent, with
«الكأس» and «صديق» mode buttons in place of rule 6's arcade title screen. In local two-player mode, players share the same mouse
or keyboard and take turns, so rule 5 does not require separate controls. Show whose
turn it is, stop moves after a win or draw, and alternate the starter on rematches.
Board columns stay physically left-to-right even when surrounding controls are RTL.
The interface updates on moves and mode changes rather than a continuous render loop.
Cancel pending computer moves when leaving or restarting a round.

## What makes it fun (the quality bar)

- **Juice**: screen shake, particles, squash-and-stretch, bouncy UI, satisfying sounds for every
  action, combo popups, a big celebration on a new best.
- **Instant start**: no long tutorial. The first 10 seconds teach by doing: an easy start,
  then ramping difficulty.
- **Hooks**: coins, stars, unlockable skins or levels, a best score to beat, "so close!" moments.
- **Bright, bold, readable** art with strong silhouettes and saturated colors. Big readable
  text (Fredoka font from `shared/game.css`).
- **Fair**: forgiving hitboxes, quick restarts, no unfair deaths.
- **Controls that feel tight and responsive**: coyote time and jump buffering for platformers,
  easing on cameras.

## thumb.svg

400×400 `viewBox`, a bold, colorful scene or character that tells you what the game is at a
glance (like Poki tiles). It must look great at 180 px. It may include the game's name as a
chunky logo. Self-contained: no external refs, no embedded bitmaps, under about 25 KB.

## Testing

Register the existing semantic pause function with `Kit.lifecycle({ pause: pauseGame })`.
It must be safe to call repeatedly, freeze active gameplay and show an explicit Resume
choice. Use the optional `reset` callback for game-specific held mouse or movement
state. Shared lifecycle handling covers blur, hidden tabs, portal escape and portal
pause requests. Do not resume automatically when focus returns.

Call `Kit.ready()` only at the end of successful initialization. The portal waits for
this signal instead of assuming that an iframe load means the game works. Shared
startup error handling reports failures before ready; it must not manufacture a ready
signal. After ready, one stray error warns the portal and leaves the game up. Five
errors within 10 seconds pause the game (so its pause hook can save) and then fail it.

Use `Kit.motion.reduced()` for custom camera shake or decorative motion. The shared
shake, particles, CSS and mute control already honor preferences and accessibility.
The shared CSS cuts every animation to 0.01 ms under reduced motion, so an element
that is visible only during an animation ending at opacity 0 disappears at once.
Give such pop-ups and toasts a reduced-motion style that keeps them readable, and
remove them with a timer rather than `animationend`.
When a game is paused or hidden, keep its last frame instead of redrawing an unchanged
scene every frame; redraw on resize, canvas restoration, late fonts and resume.
Handle `Kit.store(...).set(...) === false`; `Kit.saveStatus({ retry: saveGame })` provides
a consistent Arabic warning and retry button. Clear it only after all pending writes
succeed. Preserve existing saved progress when a write or reset fails.

Add each new game to `tools/game-scenarios.mjs` with real start/input/pause/restart
assertions. A clean console alone is not proof of working gameplay. The input check
must watch something only the player's input causes: if the watched state also
changes without input (a clock, a snake that keeps going, a push from a computer
player), give the scenario an `inputSeen` condition. `node tools/test-scenarios.mjs <slug>`
checks that the input check fails when the input does nothing. Keep pure engine and
saved-state regression tests alongside those browser scenarios.

`node tools/playtest.mjs <slug>` opens the game in headless Chromium, runs a scripted list of
clicks and key presses, saves screenshots and reports console errors (see the header of
`tools/playtest.mjs`). Look at the screenshots to check what the game actually looks like.

## Difficulty and sound for game authors

Everything below is safe standalone, before `Kit.ready()` and with odd arguments. Keep it in
the UI layer (`game.js`, `main.js`, `ui.js`), never in engine, level or simulation files,
which stay pure for their Node tests.

**Difficulty: `Kit.dda(slug, opts)`.** Create one controller per game (or per mode that
needs its own difficulty) once, in the UI layer. Read it at **every round start** and pass
the difficulty into the engine as parameters; engines and level files stay pure (their Node
verifiers load a stub Kit without `dda`).

```js
var dda = Kit.dda('road-hopper', { id: 'main', target: 0.72, tiers: 5 }); // the defaults
function startRound() {
  engine.start({
    speed: dda.value(120, 260),              // lerp(easy, hard, dda.level), level 0..1
    lanes: dda.pick([3, 4, 4, 5, 6])         // one entry per tier, dda.tier 1..tiers
  });
}
function roundOver(won, accuracy) {
  dda.result(won);                           // true/false, or a number 0..1 such as accuracy
}
```

* The difficulty belongs to the PC: children share a PC and there are no profiles. One
  `result()` per try; never report demo or attract modes, replays or two-player rounds.
* A PC with no results starts at 0.35 (`opts.start` overrides). Kit keeps the players near
  `target` success, eases off after two poor tries in a row and speeds up after three great
  ones. Tiers are at most 9.
* Use `pick()` for tiered complexity (which mechanics, obstacle kinds or combos exist) and
  `value()` for continuous knobs (speed, size, spawn rate, aim assist). Kit saves the state
  in `Kit.store(slug)` under `dda`; a game never writes that key.

**Sound effects: `Kit.juice`.** Load `<script src="../../shared/juice.js"></script>` after
`kit.js`. Every call is a one-shot under 1.5 s, silent while muted or before the first key
press or click, so it is safe to call on every event (mashing is
fine: repeats within 25 ms are dropped and at most 14 voices sound at once):
`tap()`, `select()`, `back()`, `toggle(on)`, `error()`, `hover()`, `streak(combo)`,
`impact(power 0..1)`, `chime(1..3)`, `coin(n)`, `pop(size 0..1)`, `whoosh(speed 0..1)`,
`jump(h 0..1)`, `land(power 0..1)`, `star(1..3)`, `levelUp()`, `fail()`, `countdown(3, 2, 1, 0)`.
It has no music API (rule 11).

**Play statistics: `Kit.stats` and `Kit.track`.** Every game reports its rounds, in the UI
layer only (engines, levels and simulations never report; their Node tests load a stub Kit).
Kit keeps the numbers in memory and posts them to the portal only while the portal says its
anonymous statistics sender is on; everything is safe standalone, before `Kit.ready()` and
with odd arguments.

```js
Kit.stats.round('L' + (level + 1));   // every real try starts a round: Play, Again, Restart, Next
Kit.stats.end('win', stars);          // 'win', 'lose', 'draw', 'end' (no winner: endless runs and
                                      // two children on one PC) or 'quit'; the score is optional
Kit.stats.tutorial('start');          // a first-time coach shows; 'done' once the child has done it
Kit.track.hit(); Kit.track.miss();    // what the game naturally counts as a success or a mistake
Kit.track.cue();                      // something to press just appeared: the next key or click is a reaction time
```

* A round id names the try from the game's own list (`L3`, `w2-4`, `endless`, `cpu-easy`,
  `duo`): letters, digits and `_ : . -`, at most 24 characters, never three digits in a row,
  never typed text. A new `round()` while one is open quits the open one, and so does the page
  going away; call `end('quit')` when the child leaves a round for a menu.
* Never report demo, attract or replay modes or bots. `Kit.stats.busy()` keeps the engaged
  time going while the child watches play (a wave, a celebration); games with their own frame
  loop pass each frame time to `Kit.stats.frame(ms)`.
* `tools/tests/telemetry-rules.test.mjs` checks that every catalog game reports its rounds and
  that round ids are never typed text; `tools/tests/telemetry-catalog.test.mjs` plays each game
  in the portal and expects a visit and a round.

**Network.** Games never use the network: no `fetch`, beacons, sockets or remote addresses.
Kit only talks to the portal (ready, warnings, failures, the Shift+Tab hand-off and the play
statistics above). The portal's anonymous statistics sender is the only part of the site that
sends anything, and only when the fast build gives it the school server's address.
