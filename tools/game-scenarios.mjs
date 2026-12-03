/* Real UI smoke scenarios. Debug hooks are read-only here: starting, moving,
 * pausing and restarting all go through the same controls as a player. */
import assert from 'node:assert/strict';
import { animationFrames, waitForFrameTime, waitForGameClock } from './page-wait.mjs';
import { clickControl } from './ui-input.mjs';

const g = 'window.__game';
const select = (expr, fields) => `(() => { const s = ${expr}; return [${fields.map(f => `s.${f}`).join(',')}]; })()`;
const pos = expr => `[${expr}.x,${expr}.y]`;
const hold = (key = 'ArrowRight', ms = 220) => async page => {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
};
const holdUntil = (key, expr, label, timeout = 7000, { retry = false } = {}) => async page => {
  const deadline = Date.now() + timeout;
  let last;
  try {
    do {
      // Release and press again so a focus reset that swallowed the first
      // keydown still produces a new edge the game can see.
      await page.keyboard.up(key).catch(() => {});
      if (retry) {
        await page.evaluate(() => {
          const surface = document.getElementById('gl') || document.querySelector('canvas');
          if (surface) { try { surface.focus({ preventScroll: true }); } catch (e) { surface.focus(); } }
          window.Kit?.keys.reset();
        });
      }
      await page.keyboard.down(key);
      // A software-rendered frame can take longer than a short fixed key hold.
      // Keep the real key down until the simulation consumes it; a broken
      // control still fails the same bounded observable-state assertion.
      const slice = Math.max(1, retry ? Math.min(1500, deadline - Date.now()) : deadline - Date.now());
      try {
        await requireState(page, expr, label, slice);
        return;
      } catch (error) {
        last = error;
        if (!retry || Date.now() >= deadline) break;
      }
    } while (retry);
    throw last;
  } finally { await page.keyboard.up(key).catch(() => {}); }
};
const holdUntilChanged = (key, snapshot) => async page => {
  const before = await page.evaluate(`JSON.stringify(${snapshot})`);
  await holdUntil(key, `JSON.stringify(${snapshot}) !== ${JSON.stringify(before)}`,
    `${key}: held input must change gameplay (${before})`)(page);
};
const click = selector => page => clickControl(page, selector);
const sequence = (...steps) => async page => { for (const step of steps) await step(page); };
const move = async page => { await page.mouse.move(400, 220, { steps: 8 }); await page.waitForTimeout(240); };
const defaults = (start, active, snapshot, input, pause, paused, restart, reset, extra = {}) =>
  ({ start: start.map(step => typeof step === 'function' ? step : click(step)), active, snapshot, input, pause, paused, restart, reset, ...extra });

export const scenarios = {
  // Dino 3D sets its hook right after the title's first render. On software
  // WebGL the GPU process can stay busy after that, and until it is done every
  // page call and screenshot waits: 5 to 40 s on the Windows Edge runner in
  // Nov 2026, most often on the first 3D page of a fresh browser, but also on
  // a warm one (PR #90). Same bound as Road Hopper's title.
  'dino-3d': defaults([page => clickControl(page, '#play', { timeout: 20000 })], `window.Dino3DGame.mode === 'playing'`, `[window.Dino3DGame.state.score,window.Dino3DGame.state.distance,window.Dino3DGame.state.player]`, hold('Space', 180), '#pause-button', `window.Dino3DGame.mode === 'paused'`, '#restart', `window.Dino3DGame.state.score < 10`),
  // A first visit starts world 1, level 1. The runner waits at each edge: only the real key
  // its next stone shows (Space here) counts as a hit and hops it on.
  'key-runner': defaults(['#btnPlay'], `${g}.state.screen === 'play' && ${g}.state.id === 'w1L1'`, `[${g}.state.time,${g}.state.x,${g}.state.hits]`, async page => {
    const before = await page.evaluate(() => window.__game.state.hits);
    for (let i = 0; i < 40 && await page.evaluate(hits => window.__game.state.hits <= hits, before); i++) {
      const key = await page.evaluate(() => window.__game.state.target);
      if (key) await page.keyboard.press(key);
      await page.waitForTimeout(120);
    }
  }, '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.hits === 0 && ${g}.state.next === 1`),
  // Keyboard Obby: a first visit starts world 1, level 1, with the hero on the space bar.
  // Only the real key the next glowing key shows hops the hero (a wrong key only wobbles it).
  'keyboard-obby': defaults(['#btnPlay'], `${g}.state.screen === 'play' && ${g}.state.id === 'w1l1'`, `[${g}.state.time,${g}.state.hops,${g}.state.hero,${g}.state.jelly]`, async page => {
    const before = await page.evaluate(() => window.__game.state.hops);
    for (let i = 0; i < 40 && await page.evaluate(hops => window.__game.state.hops <= hops, before); i++) {
      const key = await page.evaluate(() => window.__game.state.target);
      if (key) await page.keyboard.press(key);
      await page.waitForTimeout(150);
    }
  }, '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.hops === 0 && ${g}.state.next === 0 && !${g}.state.started`),
  'rail-rush': defaults(['#playBtn'], `${g}.state.mode === 'play'`, select(`${g}.state`, ['x','y','dist','score','lane']), hold('ArrowRight'), '#pauseBtn', `${g}.state.mode === 'pause' || ${g}.state.mode === 'paused'`, '#restartBtn', `${g}.state.dist < 15`),
  'neon-slope': defaults(['#btnPlay'], `${g}.state.mode === 'play'`, select(`${g}.state`, ['x','y','dist','gemsRun']), holdUntilChanged('ArrowRight', `${g}.state.x`), '#btnPause', `${g}.state.mode === 'paused'`, '#btnRestart', `${g}.state.dist < 15`),
  'tunnel-blitz': defaults(['#playBtn'], `${g}.info().state === 'play'`, select(`${g}.info()`, ['rot','D','score','orbsRun']), hold('ArrowRight'), '#pauseBtn', `${g}.info().state === 'paused'`, '#restartBtn', `${g}.info().D < 15`),
  'beat-dash': defaults(['#b-play','#b-go'], `${g}.scene === 'play' && !${g}.state.paused`, select(`${g}.state`, ['x','y','pct','dead','attempt']), hold('Space', 160), '#b-pause', `${g}.state.paused`, '#b-restart', `${g}.state.pct < 5`),
  // The runner stands on the start pad until ↑ (or Space, W, the mouse) is held; every
  // new keycap row it steps on counts a step. Restart puts it back on the pad.
  'zoom-plus-one': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.z,${g}.state.speed,${g}.state.steps,${g}.state.phase]`, hold('ArrowUp', 900), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.z < 0`),
  // Sandwich Tower: the next piece slides by itself; only a drop (Space, Enter, ↓, S or a click)
  // lands it on the tower. Restart starts the level again with an empty plate.
  'sandwich-tower': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.t,${g}.state.x,${g}.state.drops,${g}.state.height]`, hold('Space', 120), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.drops === 0`),
  // Bonk Garden: critters pop up by themselves; only a swing (a click, or a hole's key) counts.
  'bonk-garden': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.t,${g}.state.score,${g}.state.swings,${g}.state.up]`, hold('KeyS', 120), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.swings === 0 && ${g}.state.score === 0`),
  // Cloud Hop: Marshy bounces up by itself; only steering (← →, A D or the mouse) moves it sideways.
  'cloud-hop': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.t,${g}.state.x,${g}.state.y,${g}.state.height]`, hold('ArrowRight', 300), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.height < 1 && ${g}.state.t < 2`),
  // Ball Storm: the ball waits on the paddle; only the mouse, ← → or A D move the paddle.
  'ball-storm': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.t,${g}.state.paddle,${g}.state.bx,${g}.state.by,${g}.state.bricks]`, hold('ArrowRight', 300), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && !${g}.state.launched && ${g}.state.t < 2`),
  // Frog Pinball: the ball rolls by itself; only ← (or A, Z, Left Shift, a left click) lifts the left flipper.
  'frog-pinball': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.t,${g}.state.bx,${g}.state.by,${g}.state.score,${g}.state.flipL]`, hold('ArrowLeft', 300), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.score === 0 && ${g}.state.t < 2`),
  'swing-hook': defaults(['#btnPlay'], `${g}.mode === 'play'`, select(`${g}.state()`, ['x','y','timer','hooked']), hold('Space', 200), '#pauseBtn', `${g}.mode === 'pause'`, '#psRestart', `${g}.state().timer < 1`),
  'moto-madness': defaults(['#btnPlay','.mm-tile[data-i="0"]'], `${g}.state === 'play'`, `[${g}.world.bike.x,${g}.world.bike.y,${g}.world.time]`, hold('ArrowUp', 280), '#pauseBtn', `${g}.state === 'paused'`, '#btnRestart', `!${g}.world.started`),
  'drift-king': defaults(['#btnPlay'], `${g}.mode === 'play'`, pos(`${g}.car`), hold('Space'), '#btnPause', `${g}.mode === 'pause' || ${g}.mode === 'paused'`, '#btnRestart', `${g}.car.progress < 1`, {
    beforePause: async page => {
      // Nobody steers the car, so it leaves the road at the first corner about
      // three seconds after Start, which a slow runner's pause click can miss.
      // Begin a fresh run with the player's own P and R shortcuts first.
      if (await evaluate(page, `${g}.mode === 'play'`)) await page.keyboard.press('KeyP');
      await requireState(page, `${g}.mode === 'paused' || ${g}.mode === 'over'`, 'drift-king: run must pause or end before retry');
      // A fresh run builds a new car. Checking for it, not for a distance under
      // one, cannot miss the new run when a slow frame carries the car past 1.
      await page.evaluate(() => { window.sgRetryCar = window.__game.car; });
      const fresh = `${g}.mode === 'play' && ${g}.car !== window.sgRetryCar`;
      // The results screen ignores R for its first 0.45s of game time. One
      // slow frame moves that clock by at most 0.13s, so a wall-clock gap can
      // be spent before the game has caught up. Press R until the fresh run
      // starts, giving the clock 0.2s between presses.
      for (let i = 0; i < 12 && !(await evaluate(page, fresh)); i++) {
        await page.keyboard.press('KeyR');
        await waitForGameClock(page, 0.2, 'drift-king: time between retry presses');
      }
      await requireState(page, fresh, 'drift-king: retry must start a fresh run before pause');
    }
  }),
  'fire-and-ice': defaults(['#playBtn'], `${g}.mode === 'play'`, `[${g}.world.fire.x,${g}.world.ice.x,${g}.world.t]`, hold('ArrowRight'), '#pauseBtn', `${g}.mode === 'paused'`, '#restartBtn', `${g}.world.t < 0.4`),
  'tank-splat': defaults(['[data-act="free"]','[data-act="startFree"]'], `${g}.app.screen === 'game'`, `${g}.app.game.tanks.map(t => [t.x,t.y,t.a,t.score,t.alive])`, hold('KeyD', 300), '#pauseBtn', `${g}.app.screen === 'pause'`, '#scr-pause [data-act="restart"]', `${g}.app.game.state === 'ready' && ${g}.app.game.tanks.every(t => t.score === 0)`, { ready: `${g}.app.game.state === 'play'` }),
  'sumo-bonk': defaults(['#b1p','#bFight'], `${g}.state.scr === 'game' && !${g}.state.paused`, select(`${g}.state`, ['players','roundT','score']), hold('ArrowDown'), '#bPause', `${g}.state.paused`, '#bRestart', `${g}.state.phase === 'intro' && ${g}.state.score.every(n => n === 0)`, { ready: `${g}.state.phase === 'fight'` }),
  'air-hockey': defaults(['#btnPlay'], `!${g}.state().demo && !${g}.state().paused`, select(`${g}.state()`, ['pucks','mallets','score']), move, '#pauseBtn', `${g}.state().paused`, '#btnRestart', `${g}.state().score.every(n => n === 0)`),
  'hoop-heads': defaults(['[data-act="cpu"]'], `${g}.state === 'play'`, select(`${g}.info()`, ['time','score','ball','p']), hold('ArrowRight'), '#pauseBtn', `${g}.state === 'pause'`, '#pRestart', `${g}.match.phase === 'intro' && ${g}.match.players.every(p => p.score === 0)`, { ready: `${g}.match.phase === 'play'` }),
  'wacky-soccer': defaults(['#b1p','#bGo'], `${g}.state === 'play'`, `[${g}.match.time,${g}.match.score,${g}.world.players.map(p => [p.x,p.y])]`, hold('Space'), '#bPause', `${g}.state === 'pause'`, '#bRestart', `${g}.match.phase === 'count' && ${g}.match.score.every(n => n === 0)`, { ready: `${g}.match.phase === 'play'` }),
  'pool-party': defaults(['#btnPlay'], `${g}.screen === 'game'`, `[${g}.balls(),${g}.aim,${g}.phase]`, holdUntilChanged('ArrowRight', `${g}.aim`), '#pauseBtn', `${g}.screen === 'pause'`, '#pRestart', `${g}.phase === 'aim' && ${g}.balls().length === 8`, { ready: `${g}.phase === 'aim'` }),
  'skybound-golf': defaults(['#play'], `document.getElementById('title-screen').hidden && document.getElementById('modal').hidden`, `[${g}.phase,${g}.meters]`, async page => { await click('#game')(page); await page.waitForTimeout(160); await click('#game')(page); }, '#pause', `!document.getElementById('pause-content').hidden && !document.getElementById('modal').hidden`, '#restart', `${g}.phase === 'aim' && ${g}.meters === 0`),
  'critter-mart': defaults(['#playBtn'], `${g}.mode === 'play'`, select(`${g}.state()`, ['player','coins','play','served']), hold('ArrowRight'), '#pauseBtn', `${g}.mode === 'pause'`, '#resumeBtn', `${g}.mode === 'play'`, { persistent: true }),
  'pizza-clicker': defaults(['#bPlay'], `${g}.mode === 'play'`, `[${g}.S.pizzas,${g}.S.clicks]`, async page => { await page.mouse.click(840, 405); }, '#bPause', `${g}.mode === 'pause'`, '#bResume', `${g}.mode === 'play'`, { persistent: true }),
  'block-world': defaults(['#playBtn','#modeCrea'], `${g}.G.mode === 'play'`, `[${g}.player.x,${g}.player.y,${g}.G.tod]`, hold('ArrowRight'), '#pausebtn', `${g}.G.mode === 'pause'`, '#resumeBtn', `${g}.G.mode === 'play'`, { persistent: true, startIf: ['true', `${g}.G.mode === 'newworld'`] }),
  // Lucky Lake: a first visit goes straight to the village pond. The fish swim by
  // themselves; only the child's own cast (the mouse in the water, a click or Space)
  // moves the hook, and Restart starts a fresh trip with no cast yet.
  'lucky-lake': defaults(['#btnPlay'], `${g}.state.screen === 'play' && ${g}.state.mode === 'solo'`, `[${g}.state.time,${g}.state.p1,${g}.state.fish]`, async page => {
    const point = await page.evaluate(() => window.__game.point(760, 470));
    await page.mouse.move(point.x, point.y, { steps: 6 });
    await page.mouse.click(point.x, point.y);
  }, '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.p1.casts === 0 && ${g}.state.trip === 0`),
  // Cake Guards: click popcorn in the bottom turret bar like a player (places 2nd turret on best glowing pad).
  'cake-guards': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.coins,${g}.state.towers,${g}.state.time,${g}.state.wave]`, async page => {
    await clickControl(page, '#bar .cg-card[data-type="pop"]');
  }, '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.towers === 1 && ${g}.state.wave === 0`),
  'block-burst': defaults(['#btnClassic'], `${g}.state === 'play'`, `[${g}.run.cells,${g}.run.score]`, async page => {
    // A dealt piece can be grabbed only once it has slid into the tray. After Start or a new
    // deal that takes several frames, and a software-rendered frame can take hundreds of ms.
    await page.waitForFunction(() => __game.trayReady || __game.state !== 'play', null, { timeout: 7000, polling: 40 }).catch(() => {});
    const sh = await page.evaluate(() => {
      const mask = BBCore.maskFromBoard(__game.run.cells);
      for (let slot=0;slot<3;slot++) {
        const piece = __game.run.tray[slot]; if (!piece) continue;
        for (let r=0;r<8;r++) for (let c=0;c<8;c++) if (BBCore.fits(mask,piece.shape,r,c))
          return {slot,r,c,w:piece.shape.w,h:piece.shape.h};
      }
      return null;
    });
    if (!sh) { await page.waitForTimeout(180); return; }
    await page.mouse.move([410,640,870][sh.slot],628); await page.mouse.down();
    await page.mouse.move(392 + sh.c*62 + sh.w*31,34 + sh.r*62 + sh.h*31 + 18,{steps:12});
    await page.waitForTimeout(180); await page.mouse.up();
  }, '#btnPause', `${g}.state === 'pause'`, '#btnRestart', `${g}.run.score === 0`),
  'merge-2048': defaults(['#btnPlay'], `${g}.state().screen === 'play'`, select(`${g}.state()`, ['values','score','hist']), sequence(hold('ArrowLeft',80),hold('ArrowDown',80),hold('ArrowRight',80)), '#btnPause', `${g}.state().screen === 'pause'`, '#btnPauseRestart', `${g}.state().score === 0 && ${g}.state().hist === 0`),
  // World 1 needs no click: moving the real mouse onto the ringed bubble pops it.
  'bubble-bop': defaults(['#btnPlay'], `${g}.state.screen === 'play' && ${g}.state.mode === 'touch'`, `[${g}.state.time,${g}.state.hits,${g}.state.targets.map(t => [t.x, t.y])]`, async page => {
    const hits = await page.evaluate(() => window.__game.state.hits);
    await page.waitForFunction(() => window.__game.state.targets.length > 0, null, { timeout: 7000, polling: 40 });
    for (let i = 0; i < 40 && await page.evaluate(hits => window.__game.state.hits <= hits, hits); i++) {
      const point = await page.evaluate(() => window.__game.targetPoint(0));
      if (point) await page.mouse.move(point.x, point.y, { steps: 6 });
      await page.waitForTimeout(80);
    }
  }, '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.hits === 0`, {
    init: () => localStorage.setItem('sg:bubble-bop:save', JSON.stringify({ v: 1, stars: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], best: [0, 0, 0, 0, 0], grip: true, color: 0, hat: 0, seenStars: 0 }))
  }),
  'candy-rope': defaults(['#tPlay'], `${g}.info().state === 'play'`, `${g}.info().world`, async page => {
    const point = await page.evaluate(() => {
      const r = __game.world().ropes.find(r => r.alive);
      if (!r) return null;
      const p = r.pts[Math.floor(r.pts.length / 2)]; return {x:p.x,y:p.y};
    });
    if (!point) { await page.waitForTimeout(180); return; }
    await page.mouse.move(point.x-60,point.y); await page.mouse.down();
    await page.mouse.move(point.x+60,point.y,{steps:15}); await page.mouse.up();
  }, '#bPause', `${g}.info().state === 'pause'`, '#pRestart', `${g}.info().world.stars === 0`, {
    // The sim does not step during the 0.55s intro, so world.frame stays 0.
    // The first step is the intro ending. A 650ms sleep can arrive before that.
    settle: `${g}.info().world.frame >= 1`,
    beforePause: async page => {
      // The first level is solved by the one cut already asserted above.
      // Retry via the player's R shortcut before checking pause so success
      // cannot race the pause click. No debug hook changes the world.
      await page.keyboard.press('KeyR');
      await requireState(page, `${g}.info().state === 'play' && ${g}.info().world.ropes > 0 && ${g}.info().world.stars === 0`,
        'candy-rope: Retry must restore a fresh round before pause');
    }
  }),
  'maze-dash': defaults(['#btn-play'], `${g}.state.screen === 'play'`, select(`${g}.state`, ['px','py','dots','time','hearts']), hold('ArrowRight'), null, `${g}.state.screen === 'pause'`, '#btn-restart', `${g}.state.dots === 0`),
  // The first WebGL frame (and a blocked store) can stall the title past a 5 s
  // click, and a 220 ms ArrowUp can be released before that frame reads it.
  // Wait until the play loop has actually stepped, then hold Up until the hop
  // lands on a higher row. The eagle's autoRow moves by itself and does not count.
  'road-hopper': defaults([async page => {
    await requireState(page, `!!${g} && !!document.getElementById('btnPlay')`, 'road-hopper: title ready', 20000);
    await clickControl(page, '#btnPlay', { timeout: 20000 });
    await page.evaluate(() => { window.sgRoadFrames = window.__game.frames; });
  }], `${g}.state === 'play'`, `${g}.player()`, hold('ArrowUp'), '#btnPause', `${g}.state === 'paused'`, '#btnRestart', `${g}.score === 0`, {
    // autoRow stays put until the first hop, so a new frame is the ready signal.
    settle: `${g}.state === 'play' && ${g}.frames > window.sgRoadFrames`, settleTimeout: 20000,
    inputSnapshot: `${g}.player().row`,
    inputSeen: `${g}.player().row > sgInput.before`,
    retryHold: true
  }),
  'troll-level': defaults(['#btn-play'], `${g}.mode === 'play'`, `${g}.player`, hold('ArrowRight'), '#btn-pause', `${g}.mode === 'pause'`, '#btn-restart', `${g}.mode === 'play'`),
  // Only the child's own keys add to player.walk (the wind, bonks and platforms never do).
  // Restart begins a new match: its first round's picture card, a fresh clock.
  'chaos-island': defaults(['#btnPlay'], `${g}.mode === 'play'`, `[${g}.world.round, ${g}.world.frames, ${g}.player.x, ${g}.player.y]`, hold('ArrowRight'), '#btnPause', `${g}.mode === 'pause'`, '#btnRestart', `${g}.matches > 1 && ${g}.world.round === 0 && ${g}.world.phase === 'card' && ${g}.world.t < 3`, { inputSnapshot: `${g}.player.walk`, inputSeen: `${g}.player.walk > sgInput.before + 8` }),
  'blob-battle': defaults(['#btnPlay'], `${g}.info().state === 'play'`, select(`${g}.info()`, ['T','mass','playerCells','alive','player']), move, '#pauseBtn', `${g}.info().state === 'pause'`, async page => {
    // Observe after the real button handler, in the same event dispatch. A fresh
    // blob can eat nearby golden pellets before a slow runner's next async poll.
    await page.evaluate(() => {
      window.sgBlobRestart = null;
      document.getElementById('btnRestart').addEventListener('click', () => {
        const s = window.__game.info();
        window.sgBlobRestart = { state: s.state, alive: s.alive, playerCells: s.playerCells, mass: s.mass };
      }, { once: true });
    });
    await click('#btnRestart')(page);
  }, `window.sgBlobRestart?.state === 'play' && window.sgBlobRestart.alive && window.sgBlobRestart.playerCells === 1 && window.sgBlobRestart.mass === 40`),
  'paint-grab': defaults(['#bPlay'], `${g}.state === 'play'`, `[${g}.player.x,${g}.player.y,${g}.time()]`, hold('ArrowRight'), '#bPause', `${g}.state === 'pause'`, '#bRestart', `${g}.time() > PG.MATCH_TIME - 1`),
  'snake-arena': defaults(['#btnPlay'], `${g}.state === 'play'`, select(`${g}.player`, ['x','y','len','alive']), move, '#btnPause', `${g}.state === 'paused'`, '#btnRestart', `${g}.player.alive`),
  'splat-strike': defaults(['#playBtn'], `${g}.state.ui === 'play' && !${g}.state.paused`, `[${g}.state.player,${g}.state.matchT]`, hold('KeyW'), '#pauseBtn', `${g}.state.paused`, '#restartBtn', `${g}.state.player.kills === 0 && ${g}.state.player.deaths === 0`, { ready: `${g}.state.countdown === 0`, init: () => { HTMLCanvasElement.prototype.requestPointerLock = undefined; } }),
  // English, because Playwright types non-US letters without key events. The input is the
  // real next letter of the cloud to type (the hook only reads it); a level's own clock runs
  // by itself, so the input check watches the right keys alone.
  'typing-test': defaults(['[data-lang="en"]', '.pebble.next'], `${g}.state.screen === 'play'`, `[${g}.state.t,${g}.state.keys,${g}.state.errors,${g}.state.clouds]`, async page => {
    await page.waitForFunction(() => !!window.__game.state.next, null, { timeout: 15000, polling: 40 });
    await page.keyboard.type(await page.evaluate(() => window.__game.state.next));
  }, '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.keys === 0 && ${g}.state.done === 0`),
  // Word Garden in English (Playwright types non-US letters without key events): the first
  // level's word waits with its first letter missing. The input is the real key of that
  // letter (the hook only reads it); the hint timer runs by itself, so the input check
  // watches the right letters typed alone. Restart begins the level again with no letter typed.
  'word-garden': defaults(['[data-lang="en"]', '.lvl-btn.next'], `${g}.state.screen === 'play'`, `[${g}.state.t,${g}.state.keys,${g}.state.errors,${g}.state.item,${g}.state.pos,${g}.state.lit]`, async page => {
    await page.waitForFunction(() => !!window.__game.state.need, null, { timeout: 15000, polling: 40 });
    await page.keyboard.press(await page.evaluate(() => window.__game.state.need));
  }, '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.keys === 0 && ${g}.state.done === 0 && ${g}.state.item === 0`),
  // Egg Rush 3D: a first visit opens track 1-1 after a short 3-2-1 countdown.
  // The runner jogs forward by itself; only ArrowRight steers sideways on the track.
  'egg-rush': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.p1.s,${g}.state.p1.x]`, hold('ArrowRight'), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.p1.s === 0`, { ready: `${g}.state.phase === 'race'` }),
  // Seek and Zoom: a first visit opens the park's first round with the whole scene fixed
  // on screen and the magnifying glass always visible. Holding an arrow key (or moving the
  // pointer / turning the wheel) moves and zooms the lens; Restart starts the round again
  // with the lens at zmin.
  'seek-zoom': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.lens,${g}.state.found,${g}.state.movers]`, async page => {
    const t = Date.now() / 400, x = Math.round(660 + Math.cos(t) * 300), y = Math.round(330 + Math.sin(t * 1.3) * 150);
    const p = await page.evaluate(([lx, ly]) => window.__game.point(lx, ly), [x, y]);
    await page.mouse.move(p.x, p.y, { steps: 5 });
    await page.mouse.wheel(0, -80);
  }, '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.found === 0 && ${g}.state.moves === 0 && ${g}.state.lens.on && ${g}.state.lens.z === ${g}.state.zmin`),
  // Steady Hand: a first visit goes straight to the first wire. The spark moves only when
  // the child presses on it and drags it along the track with the real mouse; Restart puts
  // it back on its start with no touch and nothing dragged.
  'steady-hand': defaults(['#btnPlay'], `${g}.state.screen === 'play' && ${g}.state.id === '1-1'`, `[${g}.state.time,${g}.state.spark,${g}.state.touches,${g}.state.dragged]`, async page => {
    const pts = await page.evaluate(() => {
      const game = window.__game, from = game.state.best;
      return [0, 30, 60, 90, 120, 150].map(d => { const p = game.at(from + d); return game.point(p.x, p.y); });
    });
    await page.mouse.move(pts[0].x, pts[0].y);
    await page.mouse.down();
    for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: 4 });
    await page.mouse.up();
  }, '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.atStart`),
  // Toy Claw Rush (shortcut-factory): 1-button factory claw over 3 conveyors. Space drops the claw.
  'shortcut-factory': defaults(['#btnPlay'], `${g}.state.screen === 'play' && ${g}.state.level === 0`, `[${g}.state.time,${g}.state.clawX,${g}.state.clawY,${g}.state.drops,${g}.state.score]`, hold('Space', 140), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.drops === 0 && ${g}.state.score === 0`),
  // Math Gates: a first visit starts level 1-1 in the middle lane. The crowd runs by itself;
  // only the child's keys (or mouse) change its lane. Restart begins the level again.
  'math-gates': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.d,${g}.state.lane,${g}.state.count,${g}.state.t]`, hold('ArrowLeft'), '#btnPause', `${g}.state.screen === 'paused'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.attempt > 1 && ${g}.state.passed === 0 && ${g}.state.lane === 1`),
  // Splat Catapult: a first visit opens level 1-1 at the slingshot. Aim changes only when
  // the player drags or presses the aim keys; Restart returns to a fresh round with 0 shots.
  'splat-catapult': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.aimAngle,${g}.state.shots,${g}.state.activeProjectile]`, hold('ArrowUp'), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.shots === 0 && ${g}.state.time < 0.5`),
  // Recess Kitchen: 1–2P 1-button spatula flip & bump party. Space leaps & spins Chef 1.
  'recess-kitchen': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.timeLeft,${g}.state.goals,${g}.state.jumps]`, hold('Space', 140), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.atStart && ${g}.state.jumps === 0`),
  // Desk Karts: a first visit starts track 1-1. Rival karts race by themselves; Player 1's
  // kart accelerates from the grid only when the child holds gas or steers.
  'desk-karts': defaults(['#btnPlay'], `${g}.state.screen === 'play' && ${g}.state.id === '1-1'`, `[${g}.state.worldTime,${g}.state.p1Dist,${g}.state.karts]`, hold('ArrowUp'), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.p1Dist === 0 && ${g}.state.time === 0`),
  // Toy Castle 3D: a first visit opens Playroom Carpet 1-1 with 35 starting energy. Energy ticks up
  // and rival toys march by themselves; only the child's summon spawns a left-castle unit.
  'toy-castle': defaults(['#btnPlay'], `${g}.state.screen === 'play' && ${g}.state.id === '1-1'`, `[${g}.state.time,${g}.state.energy,${g}.state.p1Spawned,${g}.state.units]`, hold('Digit1'), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.p1Spawned === 0 && ${g}.state.time < 1`),
  // Magic Crayon 3D: a first visit opens Notebook Desk 1-1 with the toy monster truck waiting on its pad.
  // Only the child's drag draws 3D crayon tubes, and Space launches the monster truck.
  'magic-crayon': defaults(['#btnPlay'], `${g}.state.screen === 'play' && ${g}.state.id === '1-1'`, `[${g}.state.time,${g}.state.rolling,${g}.state.inkUsed,${g}.state.truck]`, hold('Space'), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.inkUsed === 0 && !${g}.state.rolling && ${g}.state.strokes === 0`),
  // Juicy Drop 2.5D: a first visit opens the sunny kitchen jar with the cloud holding a fruit.
  // Nothing drops until the child clicks or presses Space; Restart clears the jar.
  'juicy-drop': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.aim,${g}.state.drops,${g}.state.fruits]`, hold('Space'), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.drops === 0 && ${g}.state.score === 0`, { ready: `${g}.state.canDrop` }),
  // Robo Swarm: the foam blaster fires by itself. Only the child's keys move the hero.
  'robo-swarm': defaults(['#btnPlay'], `${g}.state === 'play' && !${g}.paused`, `[${g}.px,${g}.t]`, hold('ArrowRight'), '#btnPause', `${g}.state === 'pause'`, '#btnRestart', `${g}.t < 0.5`),
  // Balloon Blast: critters walk only when the child holds a direction. The splash at the
  // start of a round is a freeze, so the scenario waits until the round is actually moving.
  'balloon-blast': defaults(['#play1'], `${g}.screen === 'play' && !${g}.paused`, `${g}.info().t + ',' + ${g}.info().px + ',' + ${g}.info().py`, hold('ArrowRight'), '#pauseBtn', `${g}.paused`, '#bRestart', `${g}.world.freeze > 0 && ${g}.world.round === 1 && ${g}.scores[0] === 0`, { ready: `${g}.world && ${g}.world.phase === 'play' && ${g}.world.freeze <= 0` }),
  'cannon-buckets': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.score,${g}.state.actions]`, hold('Space', 180), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.actions === 0 && ${g}.state.score === 0`, { inputSnapshot: `${g}.state.actions`, inputSeen: `${g}.state.actions > sgInput.before` }),
  'crab-volley': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.score,${g}.state.actions]`, hold('ArrowRight', 260), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.actions === 0 && ${g}.state.score === 0`, { inputSnapshot: `${g}.state.actions`, inputSeen: `${g}.state.actions > sgInput.before` }),
  'magnet-mayhem': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.score,${g}.state.actions]`, hold('ArrowRight', 260), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.actions === 0 && ${g}.state.score === 0`, { inputSnapshot: `${g}.state.actions`, inputSeen: `${g}.state.actions > sgInput.before` }),
  'pancake-flip': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.score,${g}.state.actions]`, hold('Space', 220), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.actions === 0 && ${g}.state.score === 0`, { inputSnapshot: `${g}.state.actions`, inputSeen: `${g}.state.actions > sgInput.before` }),
  'paper-glider': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.score,${g}.state.actions]`, hold('ArrowUp', 260), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.actions === 0 && ${g}.state.score === 0`, { inputSnapshot: `${g}.state.actions`, inputSeen: `${g}.state.actions > sgInput.before` }),
  'free-kick': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.aimX,${g}.state.shots,${g}.state.charging,${g}.state.actions]`, hold('Space', 220), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.actions === 0 && ${g}.state.shots === 0 && ${g}.state.score === 0`, { inputSnapshot: `[${g}.state.shots,${g}.state.charging]`, inputSeen: `${g}.state.charging === true || ${g}.state.shots > sgInput.before[0]` }),
  'penalty-cup': defaults(['#btnPlay'], `${g}.state.screen === 'play'`, `[${g}.state.time,${g}.state.turnRole,${g}.state.phase,${g}.state.shots,${g}.state.charging,${g}.state.actions]`, hold('Space', 220), '#btnPause', `${g}.state.screen === 'pause'`, '#btnRestart', `${g}.state.screen === 'play' && ${g}.state.actions === 0 && ${g}.state.shots === 0 && ${g}.state.score === 0`, { inputSnapshot: `[${g}.state.shots,${g}.state.charging]`, inputSeen: `${g}.state.charging === true || ${g}.state.shots > sgInput.before[0]` })
};
for (const slug of ['connect-four','tic-tac-toe']) scenarios[slug] = {
  start: [click('#localButton')], active: `document.getElementById('boardApp').dataset.mode === 'local' && document.getElementById('gameBoard').dataset.winner === '0' && document.getElementById('gameBoard').dataset.draw !== 'true'`,
  snapshot: `document.getElementById('gameBoard').dataset.moves`, input: click('[data-move="0"]'),
  pause: '#pauseButton', paused: `!document.getElementById('pauseLayer').hidden`,
  restart: sequence(click('#leaveMatch'),click('#localButton')), reset: `document.getElementById('gameBoard').dataset.moves === '0'`
};

// Compare the part controlled by this input separately from the broader snapshot
// used to catch simulation advancing while paused. A running clock is not proof
// that a movement control works, and neither is a player that moves by itself.
const inputSnapshots = {
  'dino-3d': 'window.Dino3DGame.inputJumps',
  'rail-rush': `${g}.state.lane`, 'neon-slope': `${g}.state.x`, 'tunnel-blitz': `${g}.info().rot`,
  'beat-dash': `${g}.state.y`, 'drift-king': `${g}.car.head`, 'fire-and-ice': `${g}.world.fire.x`,
  'moto-madness': `${g}.world.bike.x`, 'tank-splat': `${g}.app.game.tanks[0].a`,
  'sumo-bonk': `${g}.state.players[0].action`,
  'air-hockey': `${g}.state().mallets[0]`, 'hoop-heads': `${g}.info().p[0].x`,
  'wacky-soccer': `${g}.world.players.filter(p => p.side === 0).map(p => p.kickT)`,
  'pool-party': `${g}.aim`, 'critter-mart': `${g}.state().player`, 'cake-guards': `${g}.state.towers`,
  'lucky-lake': `${g}.state.p1.casts`, 'typing-test': `${g}.state.keys`, 'word-garden': `${g}.state.keys`,
  'bubble-bop': `[${g}.state.hits,${g}.state.travel]`,
  'key-runner': `${g}.state.hits`, 'keyboard-obby': `${g}.state.hops`,
  'zoom-plus-one': `${g}.state.steps`,
  'sandwich-tower': `${g}.state.drops`, 'bonk-garden': `${g}.state.swings`, 'cloud-hop': `${g}.state.x`,
  'ball-storm': `${g}.state.paddle`, 'frog-pinball': `${g}.state.flipL`,
  'shortcut-factory': `${g}.state.drops`,
  'block-world': `${g}.player.x`, 'candy-rope': `${g}.world().ropes.filter(r => r.alive).length`,
  'maze-dash': `[${g}.state.px,${g}.state.py,${g}.state.dots]`,
  // Paint Grab's blob keeps moving; only the arrow keys or pointer set its steering target.
  'paint-grab': `${g}.player.target`, 'snake-arena': `SA.game.kb`, 'egg-rush': `${g}.state.p1.x`,
  'blob-battle': `${g}.info().player`, 'splat-strike': `[${g}.state.player.x,${g}.state.player.z]`,
  // Only the child's lens button, keys, wheel or pointer move Seek and Zoom's magnifying glass.
  'seek-zoom': `${g}.state.lens`,
  'steady-hand': `${g}.state.dragged`,
  'math-gates': `${g}.state.lane`,
  'splat-catapult': `${g}.state.aimAngle`,
  'recess-kitchen': `${g}.state.jumps`,
  'desk-karts': `${g}.state.p1Dist`,
  'toy-castle': `${g}.state.p1Spawned`,
  'magic-crayon': `${g}.state.rolling`,
  'juicy-drop': `${g}.state.drops`,
  'robo-swarm': `${g}.px`,
  'balloon-blast': `${g}.info().px`
};
for (const [slug, expr] of Object.entries(inputSnapshots)) scenarios[slug].inputSnapshot = expr;

// In these games the controlled player also moves or changes by itself, so any
// change of its state is no proof that the input works. Each condition is
// something only the player's input causes; sgInput.before is the input snapshot
// taken just before the input.
const inputSeen = {
  // A stationary pointer steers the snake too. Only ← → switch to key steering,
  // and while → is held the snake steers 1.2 rad clockwise of its heading.
  'snake-arena': `SA.game.kb && Math.sin(SA.world.player.want - SA.world.player.ang) > 0.5`,
  // Unsteered, the car drives straight until it falls off at the first corner and its
  // heading spins as it falls. Only holding Space turns it on the road.
  'drift-king': `${g}.car.state === 'drive' && ${g}.car.turning > 0.5`,
  // Until the first gas, brake or lean starts the run, the bike only settles on its brakes.
  'moto-madness': `${g}.world.started && ${g}.world.bike.x > sgInput.before + 40`,
  // The CPU's bonks stun player 1; only player 1's own attack key starts a wind-up and
  // dash on the ground, or in the air a belly slam that ends in a faceplant.
  'sumo-bonk': `!${g}.P[0].cpu && ['windup','dash','dive','faceplant'].includes(${g}.P[0].action)`,
  // Body pushes and steals move player 1 too; only the held key runs it right.
  'hoop-heads': `${g}.match.players[0].inp.r && ${g}.match.players[0].vx > 150`,
  // Ragdolls wobble, and a fallen one gets up by itself with a kick (both can at once).
  // Only the button kicks the whole team and tells the CPU the team pressed: the CPU's
  // count of seconds since the last press starts at 2 and drops to 0 only then.
  'wacky-soccer': `${g}.match.phase === 'play' && ${g}.match.cpu[1].since < 1 && ${g}.world.players.filter(p => p.side === 0).every(p => p.kickT > 0)`,
  // The blob follows the pointer, which rests on the centred Play button below it:
  // without input it drifts straight down. The input points up and left of it.
  'blob-battle': `${g}.info().player.x < sgInput.before.x - 20 && ${g}.info().player.y < sgInput.before.y - 20`,
  // The fish swim and bite by themselves; only the child's press casts the hook.
  'lucky-lake': `${g}.state.p1.casts > sgInput.before`,
  // A bubble that rises into a resting Bop pops too; only real pointer travel onto one counts.
  'bubble-bop': `${g}.state.hits > sgInput.before[0] && ${g}.state.travel > sgInput.before[1] + 40`,
  // The runner runs to the first edge by itself and waits there; only the key its next
  // stone shows counts as a hit (any other key is a miss, nothing at all is nothing).
  'key-runner': `${g}.state.hits > sgInput.before`,
  // The key glows by itself after a while; only the child's right letter fills the gap.
  'word-garden': `${g}.state.keys > sgInput.before`,
  // The jelly, the sinking keys and the bumper bars move by themselves; only the key the
  // glowing key shows makes the hero hop.
  'keyboard-obby': `${g}.state.hops > sgInput.before`,
  // A spark sent home after a touch moves too; only a real drag adds to how far it was dragged.
  'steady-hand': `${g}.state.dragged > sgInput.before + 20`,
  // The conveyors move by themselves; only Space/click drops the claw.
  'shortcut-factory': `${g}.state.drops > sgInput.before`,
  // Egg Rush runners jog forward by themselves; only steering right moves p1 sideways.
  'egg-rush': `${g}.state.p1.x > sgInput.before + 0.05`,
  // The crowd runs forward by itself; only the child's keys or mouse move it to another lane.
  'math-gates': `${g}.state.lane !== sgInput.before`,
  'splat-catapult': `${g}.state.aimAngle > sgInput.before`,
  'recess-kitchen': `${g}.state.jumps > sgInput.before`,
  'desk-karts': `${g}.state.p1Dist > sgInput.before`,
  'toy-castle': `${g}.state.p1Spawned > sgInput.before`,
  'magic-crayon': `${g}.state.rolling === true`,
  'juicy-drop': `${g}.state.drops > sgInput.before`,
  // Bolts and robots move by themselves. Only holding right walks the hero that way.
  'robo-swarm': `${g}.px > sgInput.before + 8`,
  'balloon-blast': `${g}.info().px > sgInput.before + 4`,
  // Marshy and the paddle never drift by themselves; only the held key moves them right.
  'cloud-hop': `${g}.state.x > sgInput.before + 12`,
  'ball-storm': `${g}.state.paddle > sgInput.before + 8`
};
for (const [slug, expr] of Object.entries(inputSeen)) scenarios[slug].inputSeen = expr;

// These games move only while their key is held, so a fixed-length hold can fall
// between two slow software-rendered frames and never be seen. The first input
// check keeps the key down until the game reacts; repeated performance input keeps
// the fixed hold, because a player stopped by a wall cannot change state. Snake
// Arena's repeated input stays the pointer; its checked input is key steering.
const heldKeys = {
  'dino-3d': 'Space', 'road-hopper': 'ArrowUp',
  'tunnel-blitz': 'ArrowRight', 'beat-dash': 'Space', 'moto-madness': 'ArrowUp', 'drift-king': 'Space',
  'fire-and-ice': 'ArrowRight', 'tank-splat': 'KeyD', 'hoop-heads': 'ArrowRight', 'critter-mart': 'ArrowRight',
  'block-world': 'ArrowRight', 'troll-level': 'ArrowRight', 'chaos-island': 'ArrowRight', 'splat-strike': 'KeyW',
  'paint-grab': 'ArrowRight', 'snake-arena': 'ArrowRight', 'egg-rush': 'ArrowRight',
  'lucky-lake': 'Space', 'seek-zoom': 'ArrowRight', 'math-gates': 'ArrowLeft',
  // Level 1-1 always starts with F: the key goes down once (the hero hops) and stays down
  // until the hop is seen, so a slow software-rendered frame cannot miss it.
  'keyboard-obby': 'KeyF',
  'splat-catapult': 'ArrowUp', 'recess-kitchen': 'Space', 'shortcut-factory': 'Space', 'desk-karts': 'ArrowUp',
  'toy-castle': 'Digit1', 'magic-crayon': 'Space', 'juicy-drop': 'Space',
  'robo-swarm': 'ArrowRight', 'balloon-blast': 'ArrowRight', 'zoom-plus-one': 'ArrowUp',
  'sandwich-tower': 'Space', 'bonk-garden': 'KeyS', 'cloud-hop': 'ArrowRight', 'ball-storm': 'ArrowRight', 'frog-pinball': 'ArrowLeft',
  'cannon-buckets': 'Space', 'crab-volley': 'ArrowRight', 'magnet-mayhem': 'ArrowRight', 'pancake-flip': 'Space', 'paper-glider': 'ArrowUp',
  'free-kick': 'Space', 'penalty-cup': 'Space'
};
for (const [slug, key] of Object.entries(heldKeys)) scenarios[slug].heldKey = key;

async function evaluate(page, expr) { return page.evaluate(expr); }
async function requireState(page, expr, label, timeout = 7000) {
  try { await page.waitForFunction(expr, null, { timeout, polling: 40 }); }
  catch (error) { throw new Error(`${label}: ${expr}`, { cause: error }); }
}
async function focusSurface(page) { await page.evaluate(() => { document.activeElement?.blur(); window.Kit?.keys.reset(); }); }
// From just before the first input, check on every animation frame for the
// scenario's input condition (by default: its input snapshot changed) and latch
// it, so a jump or kick that is over before the next poll still counts.
async function watchInput(page, s) {
  const snapshot = s.inputSnapshot || s.snapshot;
  const seen = s.inputSeen || `JSON.stringify(${snapshot}) !== sgInput.json`;
  const before = await evaluate(page, `(() => {
    const json = JSON.stringify(${snapshot});
    const watch = window.sgInput = { json, before: json === undefined ? undefined : JSON.parse(json), seen: false };
    const check = () => {
      if (window.sgInput !== watch) return;
      try { watch.seen = !!(${seen}); } catch { /* A player who is gone has not reacted. */ }
      if (!watch.seen) requestAnimationFrame(check);
    };
    check();
    return json;
  })()`);
  return { before, seen };
}
export async function prepareScenario(page, slug) {
  const s = scenarios[slug];
  assert.ok(s, `No gameplay scenario for ${slug}`);
  if (s.init) await page.addInitScript(s.init);
}
async function start(page, slug, s, onStage) {
  // The hook is assigned before the first paint, but that paint is one task.
  // On software WebGL it can block the main thread for longer than a gameplay
  // check, so the poll below cannot observe the assignment until the frame
  // yields. Same condition as every other gate; only this wait covers that frame.
  await requireState(page, '!!window.Kit && (!!window.__game || !!document.getElementById("boardApp") || !!window.GolfArt || !!window.Dino3DGame)', `${slug}: initialized`, 20000);
  onStage?.('hook');
  for (let i=0;i<s.start.length;i++) if (!s.startIf || await evaluate(page,s.startIf[i])) await s.start[i](page);
  await focusSurface(page);
  await requireState(page,s.active,`${slug}: Start must reach gameplay`);
  if (s.ready) await requireState(page,s.ready,`${slug}: countdown must reach active play`);
  if (s.settle) await requireState(page, s.settle, `${slug}: the round must be ready for input`, s.settleTimeout || 8000);
  onStage?.('active');
}
export async function performInput(page, slug, {repeat = false} = {}) {
  const s = scenarios[slug];
  await focusSurface(page);
  const watch = repeat ? null : await watchInput(page, s);
  if (repeat && (slug === 'connect-four' || slug === 'tic-tac-toe')) {
    const legal = page.locator('[data-move]:enabled');
    if (await legal.count()) await legal.first().click();
  } else if (repeat && slug === 'skybound-golf') {
    // One button: lock angle & swing on the tee, then rocket boost / super bounce in flight.
    if (['aim', 'power', 'flight'].includes(await evaluate(page, `document.getElementById('ui').dataset.phase`)) &&
      await evaluate(page, `document.getElementById('modal').hidden`)) await click('#game')(page);
    else await page.waitForTimeout(250);
  } else if (repeat && slug === 'pool-party') {
    if (await evaluate(page,`${g}.phase === 'aim'`)) await hold('Space',650)(page);
    else await page.waitForTimeout(250);
  } else if (watch && s.heldKey) await holdUntil(s.heldKey, 'window.sgInput.seen',
    `${s.heldKey}: held input must change gameplay (${watch.before}): ${watch.seen}`, 20000, { retry: !!s.retryHold })(page);
  else await s.input(page);
  // Give the handler a frame before the input assertion reads state. A fixed
  // 120ms can fall between two slow frames and observe the previous one.
  await animationFrames(page, 1, `${slug}: input frame`);
  return watch;
}
export async function ensureActive(page, slug) {
  const s = scenarios[slug];
  if (await evaluate(page,s.active)) return false;
  await page.reload({waitUntil:'load'});
  await start(page,slug,s);
  return true;
}
// onStage(name) is called as the run passes 'hook', 'active' and 'input', so a
// harness can log where a slow start spent its time.
export async function runScenario(page, slug, { mode = 'smoke', onStage } = {}) {
  const s = scenarios[slug];
  assert.ok(s, `No gameplay scenario for ${slug}`);
  const checks = [];
  await start(page,slug,s,onStage); checks.push('Start reaches active gameplay');
  const watch = await performInput(page,slug);
  // Software-rendered CI can deliver the next simulation/HUD update late.
  // Require observable input progress, waiting within the same bounded gate
  // as startup, rather than assuming it must be painted after 120 ms.
  await requireState(page,'window.sgInput.seen',
    `${slug}: primary input must change gameplay (${watch.before}): ${watch.seen}`);
  onStage?.('input');
  checks.push('Primary input changes gameplay');
  if (mode === 'performance') return {slug,checks};
  if (!s.noPause) {
    await focusSurface(page);
    if (s.beforePause) await s.beforePause(page);
    if (typeof s.pause === 'function') await s.pause(page);
    else if (s.pause) await click(s.pause)(page); else await page.keyboard.press('Escape');
    await requireState(page,s.paused,`${slug}: Pause must open`);
    // Let the pause handler's frame land before the snapshot, then keep
    // watching for as long as the old wall-clock window, measured in frames
    // that actually ran.
    await waitForFrameTime(page, 80, `${slug}: pause settled`);
    const paused = await evaluate(page,`JSON.stringify(${s.snapshot})`);
    await waitForFrameTime(page, 350, `${slug}: paused observation`);
    assert.equal(await evaluate(page,`JSON.stringify(${s.snapshot})`),paused,`${slug}: gameplay must freeze while paused`);
    checks.push('Pause freezes gameplay');
  } else checks.push(s.noPause);
  if (typeof s.restart === 'function') await s.restart(page); else await click(s.restart)(page);
  await requireState(page,s.active,`${slug}: Restart/resume must return to play`);
  await requireState(page,s.reset,`${slug}: Restart must reset round state`);
  checks.push(s.persistent ? 'Resume returns to persistent world (no destructive reset)' : 'Restart resets round state');
  return {slug,checks};
}
