// A game in real Chromium with its frame loop stepped by hand: Math.random seeded so a
// run repeats, every Kit.stats round and outcome logged, every Kit.dda result recorded, a save
// key that can be told to fail, saves seeded before the first load, and checks that the page
// logs no errors and asks for nothing from the network.
//
//   const page = await openClassicGame(t, ctx, 'tunnel-blitz', { storage: {...} });
//   await page.evaluate(() => h.step(60));          // one second of game time
//   await page.evaluate(() => h.log);               // ['round:endless', 'end', ...]
import assert from 'node:assert/strict';

// Tests for the original saves, shops and per-game debug hooks exercise
// the retained classic edition explicitly. The default stays on the live route.
export function openClassicGame(t, env, slug, opts) {
  return openGame(t, env, slug, { ...opts, classic: true });
}

export async function openGame(t, { browser, server }, slug, opts = {}) {
  const { seed = 7, dda, storage = {}, failKey = `sg:${slug}:save`, viewport = { width: 1280, height: 720 },
    reducedMotion = 'reduce', query = '' } = opts;
  const ctx = await browser.newContext({ viewport, reducedMotion });
  const errors = [], requests = [];
  ctx.on('page', page => {
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  });
  ctx.on('request', r => { if (!r.url().startsWith(server.origin + '/')) requests.push(r.url()); });
  t.after(async () => {
    await ctx.close();
    assert.deepEqual(errors, [], 'no errors');
    assert.deepEqual(requests, [], 'no network requests');
  });
  await ctx.addInitScript(({ seed, dda, storage, failKey }) => {
    if (location.protocol !== 'http:') return;
    if (!sessionStorage.getItem('h-seeded')) {
      sessionStorage.setItem('h-seeded', '1');
      for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
    let s = seed;
    Math.random = () => ((s = s * 16807 % 2147483647) - 1) / 2147483646;
    let kit, update = () => {}, render = () => {};
    const h = window.h = { log: [], results: [], tutorial: [], failSave: false, frames: 0 };
    h.step = (n = 1, paint = true) => { for (let i = 0; i < n; i++) { update(1 / 60); if (paint) render(0); h.frames++; } };
    h.render = () => render(0);
    Object.defineProperty(window, 'Kit', { configurable: true, get: () => kit, set(value) {
      kit = value;
      kit.loop = (u, r) => { update = u; render = r || (() => {}); return { running: true, stop() {} }; };
      if (dda != null) {
        const make = kit.dda;
        kit.dda = (slug, o) => {
          const c = make.call(kit, slug, Object.assign({}, o, { start: dda }));
          const result = c.result;
          c.result = v => { h.results.push(v); return result.call(c, v); };
          return c;
        };
      } else {
        const make = kit.dda;
        kit.dda = (slug, o) => {
          const c = make.call(kit, slug, o), result = c.result;
          c.result = v => { h.results.push(v); return result.call(c, v); };
          return c;
        };
      }
      const { round, end, tutorial } = kit.stats;
      let open = false;
      kit.stats.round = function (id) { if (open) h.log.push('quit'); open = true; h.log.push('round:' + id); return round.apply(this, arguments); };
      kit.stats.end = function (r) { if (open) h.log.push(r); open = false; return end.apply(this, arguments); };
      kit.stats.tutorial = function (step) { h.tutorial.push(step); return tutorial.apply(this, arguments); };
    } });
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key) {
      if (key === failKey && window.h && window.h.failSave) throw new DOMException('Full storage fixture', 'QuotaExceededError');
      return write.apply(this, arguments);
    };
  }, { seed, dda, storage, failKey });
  const page = await ctx.newPage();
  const entry = opts.classic ? 'classic.html' : '';
  await page.goto(`${server.origin}/games/${slug}/${entry}${query}`);
  await page.waitForFunction(() => window.__game && window.h);
  return page;
}

// Steps the game until fn (a page function) is true, failing after max frames.
export async function stepUntil(page, fn, max = 1200, chunk = 5) {
  for (let i = 0; i < max; i += chunk) {
    if (await page.evaluate(fn)) return;
    await page.evaluate(n => h.step(n), chunk);
  }
  assert.fail('timed out waiting for ' + fn);
}
export const step = (page, n = 1) => page.evaluate(n => h.step(n), n);
export const state = page => page.evaluate(() => window.__game.state);
export const log = page => page.evaluate(() => h.log);
export const stored = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
// a key press the game sees on its next step
export async function tap(page, code, frames = 2) {
  await page.keyboard.down(code);
  await step(page, frames);
  await page.keyboard.up(code);
  await step(page, 1);
}
