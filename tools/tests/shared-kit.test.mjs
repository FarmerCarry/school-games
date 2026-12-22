import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../shared/kit.js', import.meta.url), 'utf8');
const gfxSource = readFileSync(new URL('../../shared/gfx.js', import.meta.url), 'utf8');
// shared/gfx.js on top of a harness's Kit, as a game that loads it after kit.js.
function withGfx(h) { new Function('window', 'document', 'setTimeout', gfxSource)(h.window, h.document, () => 0); return h; }
// clock: injected window.performance; raf: collects requestAnimationFrame callbacks;
// embedded false: a standalone page (window.parent === window).
function harness({ reduce = false, stored = {}, clock, raf, embedded = true } = {}) {
  function target(tagName = '') {
    const listeners = {}, attributes = {}, children = [];
    return {
      tagName, children, hidden: false,
      addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
      emit(type, details = {}) {
        const event = { code: '', target: this, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, stopImmediatePropagation() { this.stopped = true; }, ...details };
        for (const fn of listeners[type] || []) { fn(event); if (event.stopped) break; }
        return event;
      },
      setAttribute(name, value) { attributes[name] = value; },
      getAttribute(name) { return attributes[name]; },
      appendChild(child) { children.push(child); }, blur() {}, closest() { return null; }
    };
  }
  const window = target(), document = target(), query = target(), sent = [], clones = [], timers = [], delays = [];
  document.documentElement = target('HTML'); document.body = target('BODY'); document.createElement = target;
  document.hidden = false;
  const values = new Map(Object.entries(stored));
  window.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  // structuredClone throws for anything postMessage could not send.
  const postMessage = message => { clones.push(structuredClone(message)); sent.push(JSON.parse(JSON.stringify(message))); };
  window.parent = embedded ? { postMessage } : window;
  if (!embedded) window.postMessage = postMessage;
  if (clock) window.performance = { now: () => clock.now };
  window.focus = () => {}; query.matches = reduce; window.matchMedia = () => query;
  const context = { window, document, console, Intl, WeakSet,
    setTimeout: (fn, ms) => { delays.push(ms); timers.push(fn); return timers.length; }, clearTimeout: id => { timers[id - 1] = null; }
  };
  if (raf) Object.assign(context, { requestAnimationFrame: fn => raf.push(fn), cancelAnimationFrame() {} });
  vm.runInNewContext(source, context);
  return { window, document, query, sent, clones, timers, delays, Kit: window.Kit, values };
}

test('loading Kit alone never signals game readiness; failure prevents a later false ready', () => {
  const h = harness();
  assert.deepEqual(h.sent, []);
  h.window.emit('message', {source: h.window.parent, data: {type: 'sg:request-ready'}});
  assert.deepEqual(h.sent, []);
  h.Kit.ready();
  assert.deepEqual(h.sent, [{type: 'sg:ready', version: 1}]);
  h.sent.length = 0;
  h.window.emit('message', {source: h.window.parent, data: {type: 'sg:request-ready'}});
  assert.equal(h.sent[0].type, 'sg:ready');
  const failed = harness();
  failed.window.emit('error', {target: {tagName: 'SCRIPT'}});
  failed.window.emit('unhandledrejection', {reason: 'also'});
  failed.Kit.ready();
  failed.window.emit('message', {source: failed.window.parent, data: {type: 'sg:request-ready'}});
  assert.deepEqual(failed.sent, [{type: 'sg:error', version: 1, message: 'Game script failed to load', sub: 'script'}]);
});

test('Kit.fail classifies normalized error subcategories (webgl, script, reject, boot, other) safely', () => {
  const cases = [
    ['window error', h => h.window.emit('error', {message: 'ReferenceError: x'}), 'script'],
    ['unhandledrejection', h => h.window.emit('unhandledrejection', {reason: new Error('secret reject')}), 'reject'],
    ['explicit Kit.fail("webgl")', h => h.Kit.fail('webgl'), 'webgl'],
    ['explicit Kit.fail(msg, "webgl")', h => h.Kit.fail('WebGL context lost', 'webgl'), 'webgl'],
    ['WebGL/three.js Error inference', h => h.Kit.fail(new Error('three.js is unavailable')), 'webgl'],
    ['explicit Kit.fail() default', h => h.Kit.fail(), 'boot'],
    ['explicit Kit.fail(secret Error)', h => h.Kit.fail(new Error('secret raw text')), 'boot'],
    ['explicit Kit.fail("other")', h => h.Kit.fail('other'), 'other'],
    ['explicit Kit.fail(msg, "other")', h => h.Kit.fail('misc', 'other'), 'other'],
    ['invalid/prototype sub falls back to boot', h => h.Kit.fail('secret', 'constructor'), 'boot'],
    ['symbol sub never throws', h => h.Kit.fail('secret', Symbol('bad')), 'boot']
  ];
  for (const [label, trigger, expectedSub] of cases) {
    const h = harness();
    assert.doesNotThrow(() => trigger(h), label);
    const err = h.sent.find(m => m && m.type === 'sg:error');
    assert.ok(err, label + ': emitted sg:error');
    assert.equal(err.sub, expectedSub, label);
    assert.equal(typeof err.message, 'string', label + ': preserves local diagnostic message');
  }
});

test('after ready a stray error warns at most once per 10 s and a burst pauses before it fails', () => {
  const clock = {now: 0}, h = harness({clock}), order = [];
  h.Kit.lifecycle({
    reset() { order.push('reset'); },
    pause(reason) { order.push(reason); if (reason === 'error' && order.length === 2) throw new Error('save hook'); }
  });
  h.Kit.ready();
  h.sent.length = 0;
  h.window.emit('error', {message: 'stray', error: {message: 'x'.repeat(300)}});
  h.window.emit('unhandledrejection', {reason: 'again'});
  h.window.emit('error', {target: {tagName: 'IMG'}});
  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].type, 'sg:warn');
  assert.equal(h.sent[0].message.length, 240);
  assert.deepEqual(order, [], 'one warning does not pause or fail the game');
  h.Kit.ready();
  h.window.emit('message', {source: h.window.parent, data: {type: 'sg:request-ready'}});
  assert.ok(h.sent.filter(m => m.type === 'sg:ready').length >= 1, 'the game stays ready');
  clock.now = 10000;
  h.window.emit('error', {message: 'later'});
  assert.deepEqual(h.sent.filter(m => m.type === 'sg:warn').map(m => m.message), ['x'.repeat(240), 'later']);
  for (let i = 0; i < 3; i++) h.window.emit('error', {message: 'burst ' + i});
  assert.equal(h.sent.filter(m => m.type === 'sg:error').length, 0, 'four errors in the window are still warnings');
  h.window.emit('error', {message: 'burst fatal'});
  assert.deepEqual(order, ['reset', 'error']);
  assert.equal(h.sent.at(-1).type, 'sg:error');
  assert.equal(h.sent.at(-1).message, 'burst fatal');
  assert.deepEqual(h.sent.map(m => m.type).filter(type => type === 'sg:stats' || type === 'sg:telemetry'), [], 'handlers post no statistics');
  const after = h.sent.length;
  h.window.emit('error', {message: 'too late'});
  h.window.emit('unhandledrejection', {reason: 'too late'});
  h.Kit.fail('again');
  h.Kit.ready();
  assert.equal(h.sent.length, after, 'a failed game reports nothing further');
});

test('focus, visibility and portal escape clear held inputs before semantic pause without auto resume', () => {
  const h = harness(), calls = [];
  const pointer = h.Kit.pointer({width: 100, height: 100, toLogical: (x, y) => ({x, y})});
  h.Kit.lifecycle({ reset() { calls.push('reset'); }, pause(reason) {
    assert.equal(h.Kit.keys.down('ArrowRight'), false);
    assert.equal(pointer.down || pointer.right || pointer.pressed || pointer.released, false);
    calls.push(reason);
  }});
  for (const reason of ['blur', 'hidden', 'portal-escape', 'session-ended']) {
    h.window.emit('keydown', {code: 'ArrowRight'});
    h.window.emit('pointerdown', {button: 0, clientX: 3, clientY: 4});
    assert.equal(pointer.down, true);
    if (reason === 'blur') h.window.emit('blur');
    if (reason === 'hidden') { h.document.hidden = true; h.document.emit('visibilitychange'); }
    if (reason === 'portal-escape') h.window.emit('keydown', {code: 'Tab', shiftKey: true});
    if (reason === 'session-ended') h.window.emit('message', {source: h.window.parent, data: {type: 'sg:pause', reason}});
    assert.deepEqual(calls.slice(-2), ['reset', reason]);
    const count = calls.length;
    h.document.hidden = false; h.document.emit('visibilitychange'); h.window.emit('focus');
    assert.equal(calls.length, count, 'returning focus does not invoke a resume');
  }
  assert.ok(h.sent.includes('sg:focus-portal'));
});

test('a throwing reset or pause hook in suspend never skips later lifecycle hooks', () => {
  const h = harness(), seen = [];
  h.Kit.lifecycle({
    reset() { seen.push('first-reset'); throw new Error('broken reset'); },
    pause(reason) { seen.push('first-pause:' + reason); throw new Error('broken pause'); }
  });
  h.Kit.lifecycle({
    reset() { seen.push('second-reset'); },
    pause(reason) { seen.push('second-pause:' + reason); }
  });
  assert.doesNotThrow(() => h.window.emit('blur'));
  assert.deepEqual(seen, ['first-reset', 'first-pause:blur', 'second-reset', 'second-pause:blur']);
});

test('foreign windows cannot pause a game or change its preferences', () => {
  const h = harness(); let pauses = 0;
  h.Kit.lifecycle({pause() { pauses++; }});
  for (const data of [{type: 'sg:pause'}, {type: 'sg:preferences', quiet: true, reducedMotion: true}, {type: 'sg:preferences', classroom: true}]) h.window.emit('message', {source: {}, data});
  assert.equal(pauses, 0); assert.equal(h.Kit.audio.muted, false); assert.equal(h.Kit.motion.reduced(), false);
});

test('reduced motion follows system defaults and persists explicit overrides', () => {
  const h = harness({reduce: true});
  const shake = h.Kit.shake(); shake.add(9); shake.update(.01);
  assert.equal(shake.power + Math.abs(shake.x) + Math.abs(shake.y), 0);
  h.Kit.motion.setPreference('full'); shake.add(9); shake.update(.01);
  assert.ok(shake.power > 8.4 && shake.power < 8.6, 'trauma² decay drops nonlinearly from peak');
  assert.equal(h.values.get('sg:site:motion'), '"full"');
  h.Kit.motion.setPreference('system');
  h.query.matches = false; h.query.emit('change');
  assert.equal(h.Kit.motion.reduced(), false);
  h.query.matches = true; h.query.emit('change'); shake.update(.01);
  assert.equal(shake.power + Math.abs(shake.x) + Math.abs(shake.y), 0);
  assert.equal(h.document.documentElement.getAttribute('data-sg-motion'), 'reduce');
  const particles = h.Kit.particles(); particles.burst(10, 10);
  assert.equal(particles.list.length, 0, 'decorative bursts respect reduced motion');
  h.Kit.motion.setPreference('full'); particles.burst(10, 10);
  assert.ok(particles.list.length > 0);
  h.Kit.motion.setPreference('reduce'); particles.update(.01);
  assert.equal(particles.list.length, 0, 'existing decorative particles clear on preference change');
});

test('mute toggle exposes persisted state and follows mouse, shortcut and storage updates', () => {
  const h = harness({stored: {'sg:site:muted': 'true'}}), button = h.Kit.muteButton();
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  button.emit('click'); assert.equal(button.getAttribute('aria-pressed'), 'false');
  h.window.emit('keydown', {code: 'KeyM'}); assert.equal(button.getAttribute('aria-pressed'), 'true');
  h.values.set('sg:site:muted', 'false'); h.window.emit('storage', {key: 'sg:site:muted'});
  assert.equal(button.getAttribute('aria-pressed'), 'false');
});

test('save failure stays visible across failed retries and clears only after confirmed success', () => {
  const h = harness(); let attempts = 0;
  const status = h.Kit.saveStatus({retry() { attempts++; status.failed(); }});
  const panel = h.document.body.children[0], retry = panel.children[1];
  assert.equal(panel.hidden, true);
  status.failed(); retry.emit('click');
  assert.equal(attempts, 1); assert.equal(panel.hidden, false); assert.equal(retry.hidden, false);
  assert.equal(panel.getAttribute('data-state'), 'failed');
  status.saved(); assert.equal(panel.children[0].textContent, 'تم الحفظ'); assert.equal(retry.hidden, true);
  status.failed();
  h.timers.filter(Boolean).forEach(fn => fn());
  assert.equal(panel.hidden, false, 'an old success timer cannot hide a new failure');
  status.saved(); h.timers.filter(Boolean).forEach(fn => fn());
  assert.equal(panel.hidden, true);
});

test('a failure folds into a badge; repeated autosave failures stay folded, Retry unfolds', () => {
  const h = harness(); let attempts = 0;
  const status = h.Kit.saveStatus({retry() { attempts++; status.failed(); }});
  const panel = h.document.body.children[0], retry = panel.children[1];
  status.failed();
  assert.equal(panel.getAttribute('data-compact'), 'false', 'a new failure shows the full message');
  h.timers.filter(Boolean).forEach(fn => fn());
  assert.equal(panel.getAttribute('data-compact'), 'true', 'the message folds into a corner badge');
  assert.equal(panel.hidden, false); assert.equal(retry.hidden, false);
  status.failed();
  assert.equal(panel.getAttribute('data-compact'), 'true', 'a repeated autosave failure does not unfold it');
  retry.emit('click');
  assert.equal(attempts, 1);
  assert.equal(panel.getAttribute('data-compact'), 'false', 'a failed Retry shows the message again');
  status.saved();
  assert.equal(panel.getAttribute('data-compact'), 'false');
});

/* --------------------------------------------------------------- Kit.dda */
const results = (dda, outcomes) => outcomes.map(outcome => { dda.result(outcome); return dda.level; });

test('Kit.dda starts a PC with no results in the middle, or at opts.start, without side effects', () => {
  const h = harness();
  assert.equal(h.Kit.dda('g').level, 0.35);
  assert.equal(h.Kit.dda('g', {start: 0.9}).level, 0.9);
  assert.equal(h.Kit.dda('g', {start: 0}).level, 0);
  for (const start of [-0.1, 1.1, NaN, '0.5', null]) assert.equal(h.Kit.dda('g', {start}).level, 0.35);
  assert.deepEqual([[...h.values], h.delays, h.sent], [[], [], []], 'reading a controller stores, schedules and posts nothing');
});

test('Kit.dda follows the update rule with mercy and hot streaks, clamps, and maps levels to tiers', () => {
  const h = harness(), dda = h.Kit.dda('g');
  assert.deepEqual(results(dda, [true, true, true, true, 0.5, false, false, false, 1, 0.95, 0.9, 0.2]),
    [0.4, 0.441, 0.54, 0.629, 0.606, 0.537, 0.382, 0.236, 0.259, 0.277, 0.327, 0.29],
    'step 0.18 / sqrt(1 + n / 2); the 3rd and 4th great tries add half a step; the 2nd and 3rd poor ones drop a step');
  assert.equal(dda.tier, 2);
  for (const odd of ['x', NaN, undefined, null, {}, Infinity, -Infinity, '1', Symbol('s')]) dda.result(odd);
  assert.equal(dda.level, 0.29, 'odd outcomes are ignored');
  assert.deepEqual(JSON.parse(h.values.get('sg:g:dda')), {main: [0.29, 12]}, 'n counts only real results');
  const high = h.Kit.dda('g', {id: 'hi', start: 0.98});
  assert.deepEqual(results(high, [7, 1, 1]), [1, 1, 1], 'clamped at 1; numbers above 1 count as 1');
  assert.equal(high.tier, 5);
  const low = h.Kit.dda('g', {id: 'lo', start: 0.05});
  assert.deepEqual(results(low, [-3, 0]), [0, 0], 'clamped at 0');
  assert.equal(low.tier, 1);
  // The step never falls below 0.03 (from about 70 results on).
  h.values.set('sg:g:dda', JSON.stringify({late: [0.5, 100]}));
  assert.deepEqual(results(h.Kit.dda('g', {id: 'late'}), [1]), [0.508]);
  const custom = h.Kit.dda('g', {id: 'c', start: 0.5, target: 0.5, tiers: 3});
  assert.deepEqual(results(custom, [0.5, 0.75]), [0.5, 0.537]);
  const tiers = (opts, levels) => levels.map(start => h.Kit.dda('t', {...opts, start}).tier);
  assert.deepEqual(tiers({}, [0, 0.199, 0.21, 0.5, 0.8, 0.81, 0.999, 1]), [1, 1, 2, 3, 4, 5, 5, 5], 'tier = 1 + floor(level * tiers * 0.9999)');
  assert.deepEqual(tiers({tiers: 3}, [0, 0.33, 0.34, 0.67, 1]), [1, 1, 2, 3, 3]);
  assert.deepEqual(tiers({tiers: 12}, [1]), [9], 'at most 9 tiers');
  for (const n of [0, undefined, NaN, -2]) assert.deepEqual(tiers({tiers: n}, [1]), [5], 'default 5 tiers');
  const picker = h.Kit.dda('t', {start: 0.5});
  assert.deepEqual([picker.pick(['a', 'b', 'c', 'd', 'e']), picker.pick(['a', 'b']), picker.value(10, 20)], ['c', 'b', 15]);
});

test('Kit.dda keeps one state per PC and id, shared by every controller of that id, and resets', () => {
  const h = harness(), dda = h.Kit.dda('g'), boss = h.Kit.dda('g', {id: 'boss'});
  dda.result(true); boss.result(false);
  assert.deepEqual(JSON.parse(h.values.get('sg:g:dda')), {main: [0.4, 1], boss: [0.22, 1]});
  // The next page load (a new controller) carries on from the saved level.
  assert.equal(harness({stored: Object.fromEntries(h.values)}).Kit.dda('g').level, 0.4);
  boss.reset();
  assert.deepEqual(JSON.parse(h.values.get('sg:g:dda')), {main: [0.4, 1]});
  assert.equal(boss.level, 0.35);
});

test('Kit.dda carries over the newest player\'s level from saves made when the site had player profiles', () => {
  // Old shape: { <player or '_' + band>: { <id>: [level, n] } }, the newest player last.
  const old = {_: {main: [0.2, 3]}, 'p1': {main: [0.5, 9], boss: [0.7, 2]}, '_8-9': {main: [0.6, 4]}};
  const h = harness({stored: {'sg:g:dda': JSON.stringify(old)}});
  assert.equal(h.Kit.dda('g').level, 0.6, 'the newest entry with that id wins');
  assert.equal(h.Kit.dda('g', {id: 'boss'}).level, 0.7);
  h.Kit.dda('g').result(true);
  assert.deepEqual(JSON.parse(h.values.get('sg:g:dda')), {main: [0.629, 5], boss: [0.7, 2]}, 'the first save writes the new shape');
  for (const junk of ['"x"', '[1,2]', '{"main":[2,1],"p1":{"main":"x"}}', 'not json']) {
    assert.equal(harness({stored: {'sg:g:dda': junk}}).Kit.dda('g').level, 0.35, junk);
  }
});

/* ----------------------------------------------------- play statistics */
// docs/TELEMETRY.md "Kit": Kit.stats, Kit.track and sg:telemetry version 2, posted only
// while the portal says its anonymous statistics sender is on.
const telemetryOf = h => h.sent.filter(m => m && m.type === 'sg:telemetry');
const eventsOf = h => telemetryOf(h).flatMap(m => m.ev);
const preferences = (h, data, source = h.window.parent) => h.window.emit('message', {source, data: {type: 'sg:preferences', ...data}});
const zeros = [0, 0, 0, 0, 0, 0];
// Runs each timer scheduled so far once; timers they schedule wait for the next call.
function runTimers(h) {
  h.timers.forEach((fn, i) => { if (fn) { h.timers[i] = null; fn(); } });
}
const pending = h => h.timers.filter(Boolean).length;
// A ready game whose portal says the sender is on.
function on(options = {}) {
  const clock = options.clock || {now: 0}, h = harness({clock, ...options});
  h.Kit.ready(); preferences(h, {telemetry: true});
  return {h, clock};
}
const pauses = {
  blur: h => h.window.emit('blur'),
  hidden: h => { h.document.hidden = true; h.document.emit('visibilitychange'); h.document.hidden = false; h.document.emit('visibilitychange'); },
  'portal-escape': h => h.window.emit('keydown', {code: 'Tab', shiftKey: true}),
  portal: h => h.window.emit('message', {source: h.window.parent, data: {type: 'sg:pause', reason: 'portal'}}),
  'fullscreen-exit': h => { h.document.fullscreenElement = {}; h.document.emit('fullscreenchange'); h.document.fullscreenElement = null; h.document.emit('fullscreenchange'); },
  pagehide: h => h.window.emit('pagehide', {persisted: true})
};

// One session with every input: presses and clicks with event times, hits, misses, a
// cue, explicit reaction times, a tier, rounds, a quit, an end, a tutorial and pauses.
function session(h, clock) {
  clock.now = 1000; h.window.emit('keydown', {code: 'KeyA', timeStamp: 990});
  h.Kit.stats.round('L1');
  h.Kit.track.hit(); h.Kit.track.miss(); h.Kit.track.cue(); h.Kit.track.tier(2);
  clock.now = 1400; h.window.emit('pointerdown', {button: 0, timeStamp: 1395});
  h.Kit.track.react(250); h.Kit.stats.frame(16);
  clock.now = 2000; h.Kit.stats.round('L2');
  clock.now = 3000; h.Kit.stats.end('win', 5);
  h.Kit.stats.tutorial('start'); h.Kit.audio.toggleMute();
  clock.now = 3500; h.window.emit('keydown', {code: 'KeyB', timeStamp: 3499});
  clock.now = 5000; runTimers(h); h.window.emit('blur'); h.window.emit('pagehide');
}

test('without the portal\'s telemetry: true Kit sends nothing but readiness, warnings, round news and the portal hand-off, and starts no timer', () => {
  const run = (setup, options = {}) => {
    const clock = {now: 0}, raf = [], h = harness({clock, raf, ...options});
    setup(h);
    h.Kit.loop(() => {}, () => {});
    for (let i = 0; i < 5; i++) { clock.now += 16; raf.shift()?.(clock.now); }
    session(h, clock);
    h.window.emit('keydown', {code: 'Tab', shiftKey: true});
    return h;
  };
  for (const [name, setup, options] of [
    ['the portal never says', h => h.Kit.ready()],
    ['an older portal sends preferences without it', h => { h.Kit.ready(); preferences(h, {quiet: false}); }],
    ['told false', h => { h.Kit.ready(); preferences(h, {telemetry: false}); }],
    ['told true by another window', h => { h.Kit.ready(); preferences(h, {telemetry: true}, {}); }],
    ['told something that is not true', h => { h.Kit.ready(); for (const telemetry of ['true', 1, null, {}]) preferences(h, {telemetry}); }],
    ['told true before readiness, never ready', h => preferences(h, {telemetry: true})],
    ['told true, then the game failed', h => { h.Kit.ready(); preferences(h, {telemetry: true}); h.Kit.fail('boom'); }],
    ['standalone', h => { h.Kit.ready(); preferences(h, {telemetry: true}); }, {embedded: false}]
  ]) {
    const h = run(setup, options);
    assert.deepEqual(telemetryOf(h), [], name + ': no statistics');
    assert.deepEqual([...new Set(h.sent.map(m => m.type || m))].filter(t => !['sg:ready', 'sg:focus-portal', 'sg:error', 'sg:round'].includes(t)), [], name);
    // Round news (for the portal's play-next card) carries the phase and the result's letter only.
    for (const m of h.sent.filter(m => m && m.type === 'sg:round')) assert.deepEqual(Object.keys(m).sort(), ['phase', 'result', 'type', 'version'], name);
    if (!/never ready|failed|standalone/.test(name)) assert.ok(h.sent.some(m => m && m.type === 'sg:round' && m.phase === 'end'), name + ': round news without statistics');
    else assert.ok(!h.sent.some(m => m && m.type === 'sg:round'), name + ': no round news');
    // A game that failed after its timer started stops the chain at the next tick.
    if (name.includes('failed')) assert.equal(pending(h), 0, name + ': no timer left');
    else assert.deepEqual(h.delays, [], name + ': no timers of its own');
  }
  // Told off, Kit drops what waited and counts nothing more: telling it on later sends
  // nothing from before.
  const clock = {now: 0}, h = harness({clock});
  h.Kit.ready();
  h.Kit.stats.round('L1'); h.Kit.track.hit();
  h.window.emit('keydown', {code: 'KeyA', timeStamp: -1}); clock.now = 10; h.window.emit('keydown', {code: 'KeyA', timeStamp: 5});
  preferences(h, {telemetry: false}); h.Kit.track.hit(); h.Kit.stats.end('win'); h.Kit.stats.round('L2');
  preferences(h, {telemetry: true}); runTimers(h);
  assert.deepEqual(eventsOf(h).filter(ev => ev[0] !== 'rs'), [], 'nothing from while it was off');
  assert.ok(telemetryOf(h).every(m => m.il.every(n => n === 0)));
});

test('telemetry: round starts and ends, hits, misses, reaction times, input latency and the counters', () => {
  const {h, clock} = on();
  h.Kit.track.tier(3);
  clock.now = 1000; h.window.emit('keydown', {code: 'KeyA', timeStamp: 995});      // latency 5 ms
  clock.now = 2000; h.Kit.stats.round('L1');
  h.Kit.track.hit(); h.Kit.track.hit(); h.Kit.track.miss();
  h.Kit.track.cue();
  clock.now = 2450; h.window.emit('keydown', {code: 'Space', timeStamp: 2440});    // reaction 450 ms, latency 10 ms
  h.Kit.track.cue();
  clock.now = 2600; h.window.emit('keydown', {code: 'Space', timeStamp: 2600, repeat: true}); // repeats count neither
  clock.now = 3900; h.window.emit('pointerdown', {button: 0, timeStamp: 3860});     // reaction 1450 ms, latency 40 ms
  h.window.emit('pointerdown', {button: 0, timeStamp: 3899});                       // no cue left; latency 1 ms
  for (const ms of [120, 2000, -1, NaN, Infinity, '300', null, undefined, {}]) h.Kit.track.react(ms);
  h.Kit.track.tier(4);
  clock.now = 5000; h.Kit.stats.round('L2');                                         // L1 becomes a quit
  h.Kit.stats.frame(16); h.Kit.stats.frame(40); h.Kit.track.miss();
  clock.now = 6000; h.Kit.stats.end('lose');
  h.Kit.stats.round('L3');
  clock.now = 7000; h.Kit.stats.end('win', 120); h.Kit.stats.end('draw', 3);
  h.Kit.stats.round('L4');
  clock.now = 8000; h.Kit.stats.end('draw', -5);
  runTimers(h);                                                                      // nothing new
  h.window.emit('keydown', {code: 'KeyA', timeStamp: 7900});                         // only the latency changes
  runTimers(h);
  const v2 = (e, il, ev, f = [0, 0, 0, 0]) => ({type: 'sg:telemetry', version: 2, e, f, il, ev});
  // The portal hears each round start and end (the second end of L3 has no open round).
  assert.deepEqual(h.sent.filter(m => m.type === 'sg:round').map(m => m.phase + ':' + m.result),
    ['start:', 'start:', 'end:l', 'start:', 'end:w', 'start:', 'end:d']);
  assert.deepEqual(h.sent.slice(1).filter(m => m.type !== 'sg:round'), [
    v2(1000, [1, 0, 0, 0, 0, 0], [['rs', 'L1', 3]]),
    // rx before each end: wall ms, inputs (the key repeat aside), idle lapses, pauses,
    // the reaction-time sum and count (450 + 1450 + 120 + 2000 ms) and the DDA level (none).
    v2(3000, [1, 1, 0, 1, 0, 0], [['rx', 3000, 3, 0, 0, 4020, 4, -1], ['re', 'q', 'L1', 3000, -1, 4, 2, 1, [1, 1, 0, 0, 1, 1]], ['rs', 'L2', 4]]),
    v2(1000, zeros, [['rx', 1000, 0, 0, 0, 0, 0, -1], ['re', 'l', 'L2', 1000, -1, 4, 0, 1, zeros]], [1, 0, 1, 0]),
    v2(0, zeros, [['rs', 'L3', 4]]),
    v2(1000, zeros, [['rx', 1000, 0, 0, 0, 0, 0, -1], ['re', 'w', 'L3', 1000, 120, 4, 0, 0, zeros]]),
    v2(0, zeros, [['rs', 'L4', 4]]),
    v2(1000, zeros, [['rx', 1000, 0, 0, 0, 0, 0, -1], ['re', 'd', 'L4', 1000, -1, 4, 0, 0, zeros]]),
    v2(0, [0, 0, 0, 0, 0, 1], [])
  ]);
  assert.deepEqual(h.clones, h.sent, 'every message survives structured cloning');
  assert.deepEqual(h.delays, [10000, 10000, 10000], 'one timer chain');
});

test('telemetry: key presses and clicks open 20 s engaged windows that merge; moves, the wheel and busy() only extend them', () => {
  const {h, clock} = on({clock: {now: 1000}});
  const key = () => h.window.emit('keydown', {code: 'KeyA'}), e = () => telemetryOf(h).reduce((sum, m) => sum + m.e, 0);
  h.window.emit('pointermove'); h.window.emit('wheel'); h.Kit.stats.busy();
  clock.now = 9000; h.Kit.stats.round('L1');
  assert.equal(e(), 0, 'moves, the wheel and busy() never open a window');
  key();                                                          // open until 29 000
  clock.now = 19000; h.window.emit('pointermove');                // until 39 000
  clock.now = 30000; h.window.emit('wheel');                      // until 50 000
  clock.now = 45000; h.Kit.stats.busy();                          // until 65 000
  clock.now = 90000; h.window.emit('pointermove'); h.Kit.stats.busy(); // closed: no effect
  clock.now = 100000; h.window.emit('pointerdown', {button: 0});  // a new window until 120 000
  clock.now = 104000; key();                                      // overlapping windows merge: until 124 000
  clock.now = 110000; h.Kit.stats.end('win');
  assert.equal(e(), 56000 + 10000);
  assert.equal(eventsOf(h).at(-1)[3], 66000, 'the round\'s engaged ms');
  // A key press or click in the round after its window lapsed is an idle lapse.
  assert.equal(eventsOf(h).find(ev => ev[0] === 'rx')[3], 1, 'one idle lapse (the click at 100 s)');
  clock.now = 200000; key();
  clock.now = 260000; h.Kit.stats.round('L2');
  assert.equal(e(), 66000 + 14000 + 20000, 'each window ends 20 s after its last input');
});

test('telemetry: every pause and pagehide cuts the window at once, posts, and disarms until a key press or click', () => {
  for (const [reason, pause] of Object.entries(pauses)) {
    const {h, clock} = on({clock: {now: 5000}});
    h.Kit.stats.round('main'); h.sent.length = 0;
    h.window.emit('pointerdown', {button: 0});
    clock.now = 8000; pause(h);
    assert.deepEqual(telemetryOf(h).map(m => m.e), [3000], reason);
    clock.now = 9000; h.window.emit('pointermove'); h.window.emit('wheel'); h.Kit.stats.busy(); h.Kit.stats.frame(16);
    clock.now = 20000; runTimers(h);
    assert.equal(telemetryOf(h).length, 1, `${reason}: a disarmed game counts nothing for mouse moves, the wheel or busy()`);
    h.window.emit('keydown', {code: 'Space'});                    // armed again: open until 40 000
    clock.now = 21000; h.window.emit('pointermove');              // until 41 000
    clock.now = 30000; h.Kit.stats.end('lose');
    assert.deepEqual(eventsOf(h).at(-1).slice(0, 4), ['re', 'l', 'main', 13000], reason);
    assert.equal(telemetryOf(h).at(-1).e, 10000, reason);
  }
});

test('telemetry: Kit.stats.act() opens/extends engagement during active unpaused rounds, but respects suspend, hidden, pause and no-round guards', () => {
  const {h, clock} = on({clock: {now: 1000}});
  const pauseEl = { id: 'scrPause', tagName: 'SECTION', hidden: true };
  h.document.getElementById = id => id === 'scrPause' ? pauseEl : null;
  const e = () => telemetryOf(h).reduce((sum, m) => sum + m.e, 0);

  // 1. Outside a round: ignored
  h.Kit.stats.act();
  clock.now = 6000; runTimers(h);
  assert.equal(e(), 0, 'act() outside a round opens no window');

  // 2. Inside a round without prior click/key: opens 20 s window and counts engaged time + frames
  h.Kit.stats.round('touch1');
  h.Kit.stats.act();
  clock.now = 11000; h.Kit.stats.frame(16);
  h.Kit.stats.act(); // extends window to 31 000
  clock.now = 26000; runTimers(h);
  assert.equal(e(), 20000, 'act() opens and extends engaged window during active round');

  // 3. Hidden document: ignored after window lapses
  clock.now = 60000;
  h.document.hidden = true;
  h.Kit.stats.act();
  clock.now = 65000; runTimers(h);
  assert.equal(e(), 25000, 'only the tail of the prior window (26k..31k) counted; act() while hidden was ignored');
  h.document.hidden = false;

  // 4. Visible pause overlay: ignored
  pauseEl.hidden = false;
  h.Kit.stats.act();
  clock.now = 70000; runTimers(h);
  assert.equal(e(), 25000, 'act() while pause overlay is visible is ignored');
  pauseEl.hidden = true;

  // 5. After any suspend (blur/hidden/portal/etc.) or persisted pagehide: disarmed until input() or round()
  for (const [reason, pause] of Object.entries(pauses)) {
    const {h: h2, clock: c2} = on({clock: {now: 5000}});
    h2.Kit.stats.round('main'); h2.sent.length = 0;
    h2.Kit.stats.act();
    c2.now = 8000; pause(h2);
    assert.deepEqual(telemetryOf(h2).map(m => m.e), [3000], reason);
    c2.now = 9000; h2.Kit.stats.act(); h2.Kit.stats.frame(16);
    c2.now = 20000; runTimers(h2);
    assert.equal(telemetryOf(h2).length, 1, `${reason}: disarmed game ignores act()`);
    // Re-armed by input (keydown/pointerdown)
    h2.window.emit('pointerdown', {button: 0});
    c2.now = 45000; // let 20s window lapse (20k..40k)
    h2.Kit.stats.act(); // re-armed -> opens new window 45k..65k
    c2.now = 50000; h2.Kit.stats.end('win');
    assert.deepEqual(eventsOf(h2).at(-1).slice(0, 4), ['re', 'w', 'main', 28000], `${reason}: act() works again after input re-arms`);
  }

  // 6. A new round() also re-arms after suspend
  const {h: h3, clock: c3} = on({clock: {now: 1000}});
  h3.Kit.stats.round('r1');
  h3.window.emit('blur');
  c3.now = 2000; h3.Kit.stats.act();
  c3.now = 5000; h3.Kit.stats.round('r2'); // re-arms
  h3.Kit.stats.act();
  c3.now = 9000; h3.Kit.stats.end('win');
  assert.deepEqual(eventsOf(h3).at(-1).slice(0, 4), ['re', 'w', 'r2', 4000], 'round() re-arms act() after suspend');
});

test('telemetry: frames count only while engaged and in a round, never the first frame after start or show', () => {
  const clock = {now: 1000}, raf = [], {h} = on({clock, raf});
  let updates = 0;
  h.Kit.loop(() => updates++, () => {});
  const frame = ms => { clock.now += ms; raf.splice(0).forEach(fn => fn(clock.now)); };
  const counted = () => { runTimers(h); return telemetryOf(h).reduce((sum, m) => sum.map((n, i) => n + m.f[i]), [0, 0, 0, 0]); };
  frame(16); frame(16);                                   // first frame, then not engaged
  h.window.emit('keydown', {code: 'KeyA'}); frame(16);    // engaged, but no round open
  assert.deepEqual(counted(), [0, 0, 0, 0]);
  h.Kit.stats.round('main');
  for (const ms of [16, 20, 30, 34, 100, 250, 300]) frame(ms);
  assert.deepEqual(counted(), [2, 2, 2, 1], 'smooth <= 20 ms, ok <= 34 ms, choppy <= 250 ms, stall');
  h.document.hidden = true; h.document.emit('visibilitychange'); frame(16);
  h.document.hidden = false; h.document.emit('visibilitychange');
  h.window.emit('keydown', {code: 'KeyA'}); frame(16); frame(16);
  assert.deepEqual(counted(), [3, 2, 2, 1], 'hidden frames and the first frame after showing are skipped');
  h.window.emit('blur'); frame(16); h.window.emit('pointermove'); frame(16); h.Kit.stats.frame(16);
  assert.deepEqual(counted(), [3, 2, 2, 1], 'a paused game counts no frames');
  h.window.emit('pointerdown', {button: 0});
  for (const ms of [16, 0, -5, NaN, undefined, 400]) h.Kit.stats.frame(ms);
  assert.deepEqual(counted(), [4, 2, 2, 2], 'Kit.stats.frame() uses the same gate and buckets');
  h.Kit.stats.end('end'); frame(16); h.Kit.stats.frame(16);
  assert.deepEqual(counted(), [4, 2, 2, 2], 'no frames once the round has ended');
  assert.ok(updates > 0, 'the loop still runs its updates');
});

test('2D software backing is opt-in, preserves transparency and leaves hardware renderers alone', () => {
  const { Kit } = harness();
  const calls = [];
  const canvas = {
    style: {},
    getContext(type, opts) {
      assert.equal(type, '2d');
      calls.push(opts && { ...opts });
      return { setTransform() {} };
    }
  };
  Kit.canvas2D(canvas);
  assert.deepEqual(calls.pop(), { alpha: true }, 'also works without the WebGL utility');
  let probes = 0;
  let driver = { software: true, renderer: 'Google SwiftShader' };
  Kit.webgl = { probe() { probes++; return driver; } };
  Kit.fit(canvas, 960, 540);
  assert.equal(calls.pop(), undefined);
  Kit.fit(canvas, 960, 540, { webgl: true });
  assert.equal(probes, 0, 'no probing for classic games or WebGL drawing buffers');
  Kit.fit(canvas, 960, 540, { alpha: false });
  Kit.canvas2D(canvas);
  assert.deepEqual(calls.splice(0), [
    { alpha: false, willReadFrequently: true },
    { alpha: true, willReadFrequently: true }
  ]);
  for (const renderer of ['Mesa Intel UHD', 'ANGLE (NVIDIA)', 'Mesa llvmpipe']) {
    driver = { software: renderer.includes('Mesa'), renderer };
    Kit.fit(canvas, 960, 540, { alpha: true });
    assert.equal(!!calls.pop().willReadFrequently, renderer.includes('llvmpipe'));
  }
});

test('Kit.fit defaults maxDpr to 1.5, enforces Math.min(maxDpr, lightCap()), and clamps gfx-light to 0.85', () => {
  const makeCanvas = () => ({ style: {}, width: 0, height: 0, getContext: () => ({ setTransform() {} }), getBoundingClientRect: () => ({ left: 0, top: 0 }) });
  const fitWith = ({ dpr = 2, stored = {}, nav, opts } = {}) => {
    const h = harness({ stored });
    h.window.innerWidth = 1280; h.window.innerHeight = 720; h.window.devicePixelRatio = dpr;
    if (nav) h.window.navigator = nav;
    return h.Kit.fit(makeCanvas(), 1280, 720, opts);
  };
  assert.equal(fitWith({ dpr: 2, nav: { hardwareConcurrency: 8, deviceMemory: 8 } }).dpr, 1.5);
  assert.equal(fitWith({ dpr: 2, stored: { 'sg:site:gfx-light': '1' }, nav: { hardwareConcurrency: 8, deviceMemory: 8 } }).dpr, 0.85);
  assert.equal(fitWith({ dpr: 2, stored: { 'sg:site:gfx-light': 'true' }, nav: { hardwareConcurrency: 8, deviceMemory: 8 } }).dpr, 0.85);
  assert.equal(fitWith({ dpr: 1, stored: { 'sg:site:gfx-light': 'true' }, nav: { hardwareConcurrency: 8, deviceMemory: 8 }, opts: { maxDpr: 1.5 } }).dpr, 0.85, 'gfx-light caps 1x displays even when opts.maxDpr is 1.5');
  assert.equal(fitWith({ dpr: 2, nav: { hardwareConcurrency: 4 } }).dpr, 1, '4c/0G clamps to 1.0');
  assert.equal(fitWith({ dpr: 2, nav: { hardwareConcurrency: 2, deviceMemory: 2 } }).dpr, 1, '2c/2G clamps to 1.0');
  assert.equal(fitWith({ dpr: 2, nav: { hardwareConcurrency: 4, deviceMemory: 8 } }).dpr, 1.5, '4c/8G stays 1.5');
  assert.equal(fitWith({ dpr: 2, nav: { hardwareConcurrency: 2, deviceMemory: 2 }, opts: { maxDpr: 2 } }).dpr, 1, 'lightCap cannot be bypassed by higher opts.maxDpr');
  assert.equal(fitWith({ dpr: 2, nav: { hardwareConcurrency: 8, deviceMemory: 8 }, opts: { maxDpr: 1 } }).dpr, 1, 'lower explicit maxDpr still applies');
});

test('telemetry: blur/focus reset Kit.loop delta and visible pause overlays or opts.paused stop counting frames', () => {
  const clock = { now: 1000 }, raf = [], { h } = on({ clock, raf });
  const els = new Map();
  const pauseEl = { id: 'scrPause', tagName: 'SECTION', hidden: true };
  els.set('scrPause', pauseEl);
  h.document.getElementById = id => els.get(id) || null;
  let customPaused = false;
  h.Kit.loop(() => {}, () => {}, { paused: () => customPaused });
  const frame = ms => { clock.now += ms; raf.splice(0).forEach(fn => fn(clock.now)); };
  const counted = () => { runTimers(h); return telemetryOf(h).reduce((sum, m) => sum.map((n, i) => n + m.f[i]), [0, 0, 0, 0]); };
  frame(16);
  h.window.emit('keydown', { code: 'KeyA' });
  h.Kit.stats.round('main');
  frame(16);
  assert.deepEqual(counted(), [1, 0, 0, 0]);
  // Alt-tab blur followed by 600ms gap and returning pointerdown must NOT record a fake f3 stall.
  h.window.emit('blur');
  clock.now += 600;
  h.window.emit('focus');
  h.window.emit('pointerdown', { button: 0 });
  frame(16);
  frame(16);
  assert.deepEqual(counted(), [2, 0, 0, 0], 'blur/focus skips post-return frame instead of logging fake f3 stall');
  // In-game P/Esc pause shows #scrPause (hidden=false): frames must NOT inflate f0 even with mouse moves.
  h.window.emit('keydown', { code: 'KeyP' });
  pauseEl.hidden = false;
  frame(16); h.window.emit('pointermove'); frame(16); h.Kit.stats.frame(16);
  assert.deepEqual(counted(), [2, 0, 0, 0], 'visible pause overlay stops counting zero-work smooth frames');
  pauseEl.hidden = true;
  frame(16);
  assert.deepEqual(counted(), [3, 0, 0, 0], 'resumes counting once pause overlay is hidden');
  customPaused = true;
  frame(16);
  assert.deepEqual(counted(), [3, 0, 0, 0], 'opts.paused gates Kit.loop frame counting');
  customPaused = false;
  frame(16);
  assert.deepEqual(counted(), [4, 0, 0, 0]);
  // A <button id="pause"> (HUD pause button, e.g. skybound-golf) must NOT be treated as a pause overlay.
  const clock2 = { now: 1000 }, raf2 = [], h2 = on({ clock: clock2, raf: raf2 }).h;
  const els2 = new Map([['pause', { id: 'pause', tagName: 'BUTTON', hidden: false }], ['pause-content', { id: 'pause-content', tagName: 'DIV', hidden: true }]]);
  h2.document.getElementById = id => els2.get(id) || null;
  h2.Kit.stats.round('main');
  h2.window.emit('keydown', { code: 'KeyA' });
  h2.Kit.stats.frame(16);
  els2.get('pause-content').hidden = false;
  h2.Kit.stats.frame(16);
  runTimers(h2);
  assert.deepEqual(telemetryOf(h2).reduce((sum, m) => sum.map((n, i) => n + m.f[i]), [0, 0, 0, 0]), [1, 0, 0, 0]);
});

test('Kit.particles removes expired particles in O(1) swap-remove without splice and updates every survivor once', () => {
  const h = harness();
  const ps = h.Kit.particles();
  ps.list.push(
    { x: 0, y: 0, vx: 10, vy: 0, life: 0.05, max: 1, size: 4, color: '#fff', g: 0 },
    { x: 0, y: 0, vx: 20, vy: 0, life: 0.5, max: 1, size: 4, color: '#fff', g: 0 },
    { x: 0, y: 0, vx: 30, vy: 0, life: 0.05, max: 1, size: 4, color: '#fff', g: 0 },
    { x: 0, y: 0, vx: 40, vy: 0, life: 0.5, max: 1, size: 4, color: '#fff', g: 0 },
    { x: 0, y: 0, vx: 50, vy: 0, life: 0.05, max: 1, size: 4, color: '#fff', g: 0 }
  );
  let splices = 0;
  ps.list.splice = () => { splices++; };
  ps.update(0.1);
  assert.equal(splices, 0, 'update() never calls Array.prototype.splice');
  assert.equal(ps.list.length, 2);
  assert.deepEqual(Array.from(ps.list, p => [p.vx, p.x]).sort((a, b) => a[0] - b[0]), [[20, 2], [40, 4]], 'every surviving particle updated exactly once');
  ps.update(0.5);
  assert.equal(ps.list.length, 0);
});

test('Kit.shake trauma², Kit.hitstop, and Kit.retrigger respect reduced motion and avoid layout reflow', () => {
  const clock = { now: 100 }, raf = [], h = harness({ clock, raf });
  const s = h.Kit.shake();
  s.add(10);
  s.update(0.05); const p1 = s.power;
  s.update(0.15); const p2 = s.power;
  assert.ok(p1 > p2 && p2 > 0 && (10 - p1) / 0.05 > (p1 - p2) / 0.15, 'quadratic trauma² decays punchier at impact');
  s.update(1);
  assert.deepEqual([s.power, s.x, s.y, s.rot], [0, 0, 0, 0]);

  assert.equal(h.Kit.hitstop.active(), false);
  h.Kit.hitstop(0.06);
  assert.equal(h.Kit.hitstop.active(), true);
  assert.equal(h.Kit.hitstop.tick(0.04), true);
  assert.equal(h.Kit.hitstop.active(), true);
  assert.equal(h.Kit.hitstop.tick(0.04), true);
  assert.equal(h.Kit.hitstop.active(), false);
  assert.equal(h.Kit.hitstop.tick(0.02), false);
  h.Kit.hitstop(0.05);
  clock.now = 160;
  assert.equal(h.Kit.hitstop.active(), false, 'wall-clock expiry prevents stuck freeze without tick()');
  h.Kit.motion.setPreference('reduce');
  assert.equal(h.Kit.hitstop(0.06), 0);
  assert.equal(h.Kit.hitstop.active(), false);

  const classes = new Set(['pop']);
  let reflowReads = 0;
  const el = {
    get offsetWidth() { reflowReads++; return 100; },
    classList: { remove: c => classes.delete(c), add: c => classes.add(c), contains: c => classes.has(c) }
  };
  h.Kit.retrigger(el, 'pop');
  assert.equal(reflowReads, 0, 'never reads offsetWidth');
  assert.equal(classes.has('pop'), false);
  h.Kit.retrigger(el, 'pop');
  assert.equal(raf.length, 1, 'coalesces rapid calls while swap is pending');
  raf.shift()();
  assert.equal(classes.has('pop'), false);
  raf.shift()();
  assert.equal(classes.has('pop'), true);
});

test('Kit.gfx turns light graphics on after two 120-frame windows of unsmooth round play, pre-trips on software GPU, and offers the way back', () => {
  const clock = {now: 1000}, h = withGfx(harness({clock, embedded: false}));
  const changes = [], g = h.Kit.gfx('rail-rush', {apply: (light, why) => changes.push([light, why])});
  assert.equal(g.light, false, 'a PC with no history starts with full graphics');
  const play = (n, ms) => { for (let i = 0; i < n; i++) { clock.now += ms; h.Kit.stats.frame(ms); } };
  play(300, 30);
  assert.deepEqual(changes, [], 'frames outside a round say nothing');
  h.Kit.stats.round('main'); h.window.emit('keydown', {code: 'KeyA'});
  play(108, 16); play(12, 30); play(120, 16);
  assert.deepEqual(changes, [], 'exactly 10 percent of slow frames is still smooth enough');
  // A single slow 120-frame hiccup (>10%) followed by a smooth window does not downgrade.
  h.window.emit('keydown', {code: 'KeyA'});
  play(107, 16); play(13, 30); play(120, 16);
  assert.deepEqual(changes, [], 'one isolated slow window does not trigger permanent downgrade');
  play(60, 400);
  assert.deepEqual(changes, [], 'stalls are left out');
  h.window.emit('keydown', {code: 'KeyA'});
  play(107, 16); play(13, 30);
  assert.deepEqual(changes, [], 'still waits for a second consecutive slow window');
  h.window.emit('keydown', {code: 'KeyA'});
  play(107, 16); play(13, 30);
  assert.deepEqual(changes, [[true, 'auto']], 'two consecutive >10% slow 120-frame windows switch');
  assert.equal(g.light, true);
  assert.equal(h.values.get('sg:rail-rush:gfx'), '"light"');
  assert.equal(h.values.get('sg:site:gfx-light'), 'true');
  const notice = h.document.body.children.find(c => c.className === 'sg-gfx-notice');
  assert.ok(notice && !notice.hidden, 'a notice says so');
  play(300, 30);
  assert.equal(changes.length, 1, 'it switches once');
  notice.children[1].emit('click', {detail: 1});
  assert.deepEqual(changes, [[true, 'auto'], [false, 'child']], 'the notice\'s button brings full graphics back');
  assert.equal(h.values.get('sg:rail-rush:gfx'), '"full"');
  assert.ok(notice.hidden);

  const again = withGfx(harness({clock, embedded: false, stored: Object.fromEntries(h.values)}));
  const kept = again.Kit.gfx('rail-rush', {apply: (light, why) => changes.push([light, why])});
  assert.equal(kept.light, false, 'the child\'s choice of full graphics stays');
  again.Kit.stats.round('main'); again.window.emit('keydown', {code: 'KeyA'});
  for (let i = 0; i < 300; i++) { clock.now += 30; again.Kit.stats.frame(30); }
  assert.equal(changes.length, 2, 'and is never overruled by the automatic switch');
  const other = again.Kit.gfx('neon-slope');
  assert.equal(other.light, true, 'other heavy games on this PC start light');
  other.set(false);
  assert.equal(other.light, false);
  assert.equal(again.values.get('sg:neon-slope:gfx'), '"full"');

  const soft = withGfx(harness({clock, embedded: false}));
  soft.Kit.webgl = { isSoftware: () => true };
  assert.equal(soft.Kit.gfx('road-hopper').light, true, 'software WebGL pre-trips immediately');
  soft.window.location = { search: '?hq' };
  assert.equal(soft.Kit.gfx('road-hopper').light, false, '?hq overrides software pre-trip');
});

test('Kit.gfx: ?lq and ?hq force a mode, and automated browsers never switch unless ?gfxauto', () => {
  const clock = {now: 1000};
  const run = (search, webdriver) => {
    const h = harness({clock, embedded: false});
    h.window.location = {search}; h.window.navigator = {webdriver}; withGfx(h);
    const changes = [], g = h.Kit.gfx('road-hopper', {apply: light => changes.push(light)});
    const start = g.light;
    h.Kit.stats.round('main'); h.window.emit('keydown', {code: 'KeyA'});
    for (let i = 0; i < 360; i++) { clock.now += 30; h.Kit.stats.frame(30); }
    return [start, changes];
  };
  assert.deepEqual(run('?lq', false), [true, []]);
  assert.deepEqual(run('?hq', false), [false, []]);
  assert.deepEqual(run('', true), [false, []]);
  assert.deepEqual(run('?gfxauto', true), [false, [true]]);
  assert.deepEqual(run('', false), [false, [true]]);
});

test('telemetry: one 10 s timer chain, only while ready and on, that stops after a failure or when told off', () => {
  const clock = {now: 0}, h = harness({clock});
  h.Kit.stats.round('L1');
  preferences(h, {telemetry: true});
  assert.equal(h.timers.length, 0, 'no timer at load or before Kit.ready()');
  h.Kit.ready(); h.Kit.ready();
  for (let i = 0; i < 3; i++) { h.window.emit('message', {source: h.window.parent, data: {type: 'sg:request-ready'}}); preferences(h, {telemetry: true}); }
  assert.deepEqual([pending(h), h.delays], [1, [10000]]);
  assert.deepEqual(telemetryOf(h), [], 'Kit.ready() itself never posts statistics');
  runTimers(h);
  assert.deepEqual(eventsOf(h), [['rs', 'L1', 0]], 'the timer posts what waited for readiness');
  runTimers(h);
  assert.equal(telemetryOf(h).length, 1, 'no post without unsent data');
  assert.deepEqual([pending(h), h.delays], [1, [10000, 10000, 10000]], 'each tick schedules exactly one more');
  h.window.emit('keydown', {code: 'KeyA'}); clock.now = 5000;
  const before = h.sent.length;
  h.window.emit('error', {message: 'boom'});
  assert.deepEqual(h.sent.slice(before).map(m => m.type), ['sg:warn'], 'a runtime warning posts no statistics');
  assert.equal(pending(h), 1, 'one warning does not stop the timer');
  h.Kit.fail('boom');
  assert.equal(h.sent.at(-1).type, 'sg:error', 'Kit.fail posts no statistics');
  runTimers(h);
  assert.equal(pending(h), 0, 'the chain stops after a failure');
  assert.equal(h.sent.at(-1).type, 'sg:error');
  // Told off: the timer is cleared at once.
  const off = on().h;
  assert.equal(pending(off), 1);
  preferences(off, {telemetry: false});
  assert.equal(pending(off), 0);
});

test('telemetry: a round still open when the page goes away ends as a quit, unless the page is kept in the back-forward cache', () => {
  const {h, clock} = on();
  h.Kit.track.tier(2);
  clock.now = 1000; h.Kit.stats.round('L1');
  h.Kit.track.hit();
  clock.now = 4000; h.window.emit('pagehide', {persisted: true});                  // kept: no quit yet
  clock.now = 5000; h.window.emit('keydown', {code: 'KeyA'});
  h.Kit.track.miss();
  clock.now = 9000; h.window.emit('pagehide', {persisted: false});                 // gone: a quit
  assert.deepEqual(eventsOf(h), [['rs', 'L1', 2], ['rx', 8000, 1, 0, 0, 0, 0, -1], ['re', 'q', 'L1', 4000, -1, 2, 1, 1, zeros]]);
  h.window.emit('pagehide', {persisted: false}); h.Kit.stats.end('win');
  assert.equal(eventsOf(h).length, 3, 'nothing more for that round');
});

test('telemetry: Kit._flush drains unacknowledged posts and fresh deltas synchronously without duplicate posts or pause skew', () => {
  const flush = (x, q) => JSON.parse(JSON.stringify(x.Kit._flush(q)));
  const {h, clock} = on({clock: {now: 1000}});
  h.Kit.stats.round('L1');
  h.window.emit('pointerdown', {button: 0, timeStamp: 990});
  clock.now = 2000; runTimers(h); telemetryOf(h).forEach(() => h.Kit._ack());          // delivered postMessages are acknowledged
  clock.now = 3500; h.Kit.stats.frame(16);
  const before = telemetryOf(h).length;
  const [inFlight0, hidden] = flush(h, false);
  assert.equal(telemetryOf(h).length, before, 'synchronous drain does not also postMessage');
  assert.deepEqual([inFlight0.length, hidden.length, hidden[0].e, hidden[0].f], [0, 1, 1500, [1, 0, 0, 0]]);
  // The child's own visibilitychange still sees the open window and counts the pause once.
  h.document.hidden = true; h.document.emit('visibilitychange'); h.document.hidden = false;
  h.Kit._ack();
  // A child blur right before parent unload posts asynchronously; _flush(true) captures that unacked post + the quit.
  clock.now = 5000; h.window.emit('keydown', {code: 'Space'});
  clock.now = 7000; h.Kit.stats.frame(16); h.window.emit('blur');
  const [inFlight1, unloaded] = flush(h, true);
  const postedAfterBlur = telemetryOf(h).length;
  h.window.emit('pagehide', {persisted: false});
  assert.equal(telemetryOf(h).length, postedAfterBlur, 'child pagehide after synchronous drain sends no duplicate');
  assert.deepEqual([inFlight1.length, inFlight1[0].e, inFlight1[0].f], [1, 2000, [1, 0, 0, 0]]);
  assert.deepEqual(unloaded.flatMap(m => m.ev), [['rx', 6000, 2, 0, 2, 0, 0, -1], ['re', 'q', 'L1', 4500, -1, 0, 0, 0, zeros]]);
  const off = harness({clock});
  off.Kit.ready(); preferences(off, {telemetry: false}); off.Kit.stats.round('L1');
  assert.deepEqual(flush(off, true), [[], []], 'telemetry: false returns empty');
});

test('telemetry: input latency is performance.now() minus the event time, clamping >1s freezes into il5', () => {
  const {h} = on({clock: {now: 5000}});
  const press = timeStamp => h.window.emit('keydown', {code: 'KeyA', timeStamp});
  for (const ms of [0, 7.9, 8, 15.9, 16, 32.9, 33, 49.9, 50, 99.9, 100, 1000, 1000.5, 2500]) press(5000 - ms);
  for (const t of [5000.5, 0, -5, NaN, Infinity, -Infinity, undefined, null, '4990', {valueOf() { return 4990; }}]) press(t);
  h.window.emit('keydown', {code: 'KeyA', timeStamp: 4990, repeat: true});
  h.window.emit('pointerdown', {button: 0, timeStamp: 4980});
  runTimers(h);
  assert.deepEqual(telemetryOf(h).map(m => m.il), [[2, 2, 3, 2, 2, 4]], 'buckets < 8, < 16, < 33, < 50, < 100 and >= 100 incl. >1s freezes');
  // Without window.performance there is no latency.
  const plain = harness();
  plain.Kit.ready(); preferences(plain, {telemetry: true});
  plain.window.emit('keydown', {code: 'KeyA', timeStamp: 1}); plain.Kit.stats.round('L1');
  assert.deepEqual(telemetryOf(plain).map(m => m.il), [zeros]);
});

test('telemetry: Kit.track keeps the latest valid tier, a pause clears a cue, and a cue is answered only by a click or a key the game accepts', () => {
  const {h, clock} = on();
  h.Kit.track.tier(2);
  h.Kit.stats.round('L1');
  for (const n of [-1, 10, NaN, Infinity, '3', null, {}, Symbol('t')]) h.Kit.track.tier(n);
  h.Kit.track.cue(); h.window.emit('blur');
  clock.now = 900; h.window.emit('keydown', {code: 'KeyA'});
  h.Kit.track.cue();
  clock.now = 1000; h.window.emit('keydown', {code: 'KeyB', ctrlKey: true});      // not a game key
  clock.now = 1100; h.window.emit('keydown', {code: 'KeyC', isComposing: true});  // not a game key
  clock.now = 1200; h.window.emit('keydown', {code: 'KeyD'});                     // 300 ms
  clock.now = 1500; h.Kit.track.tier(7.8);
  h.Kit.stats.end('win');
  const rx = eventsOf(h).find(ev => ev[0] === 'rx'), re = eventsOf(h).at(-1);
  assert.deepEqual([rx[5], rx[6], re[5], re[8]], [300, 1, 7, [0, 1, 0, 0, 0, 0]]);
  for (const call of ['hit', 'miss', 'cue', 'react', 'tier']) assert.doesNotThrow(() => h.Kit.track[call](Symbol('odd')));
});

test('telemetry: rx counts one pause per stop of play: a blur with the hidden page after it, or both fullscreen exits, are one', () => {
  const {pagehide, ...each} = pauses;
  const stops = {
    ...each,
    'a tab switch (blur, then hidden)': h => { h.window.emit('blur'); h.document.hidden = true; h.document.emit('visibilitychange'); h.document.hidden = false; },
    'Shift+Tab, then the blur as the portal takes the focus': h => { each['portal-escape'](h); h.window.emit('blur'); },
    'leaving fullscreen (Kit\'s own, then the portal\'s sg:pause)': h => {
      each['fullscreen-exit'](h);
      h.window.emit('message', {source: h.window.parent, data: {type: 'sg:pause', reason: 'fullscreen-exit'}});
    }
  };
  for (const [name, pause] of Object.entries(stops)) {
    const {h, clock} = on({clock: {now: 1000}});
    h.Kit.stats.round('L1');
    pause(h);                                                     // before any input: play was running
    clock.now = 2000; h.window.emit('keydown', {code: 'Space'});
    clock.now = 3000; pause(h);
    h.window.emit('blur');                                        // already paused: no input since
    clock.now = 4000; h.window.emit('pointerdown', {button: 0});
    clock.now = 5000; pause(h);
    h.Kit.stats.end('win');
    const rx = eventsOf(h).find(ev => ev[0] === 'rx');
    assert.equal(rx[4], 3, `${name}: ${JSON.stringify(rx)}`);
  }
});

test('telemetry: a round\'s wall time always covers its engaged time, wherever a millisecond turns between two clock reads', () => {
  for (let step = 0.05; step < 1; step += 0.05) for (let start = 0; start < 1; start += 0.1) {
    let t = 1000 + start;
    const h = harness({clock: {get now() { return t += step; }}});
    preferences(h, {telemetry: true});
    h.Kit.ready();
    h.window.emit('pointerdown', {button: 0});
    h.Kit.stats.round('local');
    for (let i = 0; i < 4; i++) h.window.emit('pointerdown', {button: 0});
    h.Kit.stats.end('e');
    const ev = eventsOf(h), rx = ev.find(e => e[0] === 'rx'), re = ev.find(e => e[0] === 're');
    assert.ok(rx[1] >= re[3], `step ${step.toFixed(2)}, start ${start.toFixed(1)}: wall ${rx[1]} ms, engaged ${re[3]} ms`);
  }
});

test('telemetry: round events made before readiness or before the portal says wait, at most 400, and go out at most 64 to a message', () => {
  const clock = {now: 0}, h = harness({clock});
  h.Kit.track.tier(1);
  for (let i = 0; i < 50; i++) h.Kit.stats.round('L1');
  h.Kit.stats.end('win', 9);
  h.Kit.ready();
  assert.deepEqual(h.sent.filter(m => m.type !== 'sg:round'), [{type: 'sg:ready', version: 1}], 'nothing until the portal says');
  preferences(h, {telemetry: true});
  runTimers(h);
  const expected = [['rs', 'L1', 1]], rx = ['rx', 0, 0, 0, 0, 0, 0, -1];
  for (let i = 1; i < 50; i++) expected.push(rx, ['re', 'q', 'L1', 0, -1, 1, 0, 0, zeros], ['rs', 'L1', 1]);
  expected.push(rx, ['re', 'w', 'L1', 0, 9, 1, 0, 0, zeros]);
  assert.deepEqual(telemetryOf(h).map(m => m.ev.length), [64, 64, 22]);
  assert.deepEqual(eventsOf(h), expected);
  // A page whose portal never says keeps at most 400 events.
  const quiet = harness({clock});
  quiet.Kit.ready();
  for (let i = 0; i < 300; i++) quiet.Kit.stats.round('L1');
  preferences(quiet, {telemetry: true}); runTimers(quiet);
  const kept = eventsOf(quiet);
  assert.equal(kept.length, 400);
  assert.ok(kept.every((ev, i) => ev[0] !== 'rx' || kept[i + 1][0] === 're'), 'an rx and its re go in together');
});

test('telemetry: every read of a Kit.dda controller reports its tier and level for the round events', () => {
  const {h} = on();
  const dda = h.Kit.dda('g', {start: 0.6, tiers: 4});
  h.Kit.stats.round('a');
  h.Kit.stats.end('end');
  assert.deepEqual(eventsOf(h).slice(-2)[0].at(-1), -1, 'no DDA level before the first read');
  dda.tier;
  h.Kit.stats.round('b'); h.Kit.stats.end('win');
  dda.result(true);
  const low = h.Kit.dda('g', {id: 'low', start: 0.1});
  low.value(1, 2);
  h.Kit.stats.round('c'); h.Kit.stats.end('win');
  const ev = eventsOf(h), starts = ev.filter(e => e[0] === 'rs'), extras = ev.filter(e => e[0] === 'rx');
  assert.deepEqual(starts.map(e => e[2]), [0, 3, 1], 'the tier of the last read');
  assert.deepEqual(extras.map(e => e[7]), [-1, 600, 100], 'the level in thousandths of the last read, sticky until the next');
});

test('telemetry: tutorial start and done go once per page; any other step is ignored', () => {
  const {h} = on();
  for (const step of ['start', 'start', 'done', 'middle', 'Start', '', null, {}, 'done']) h.Kit.stats.tutorial(step);
  runTimers(h);
  assert.deepEqual(eventsOf(h), [['tu', 's'], ['tu', 'd']]);
});

test('telemetry: every call is safe with any argument, and every payload survives JSON and structured cloning', () => {
  const {h, clock} = on();
  const odd = [undefined, null, true, 0, -1, NaN, Infinity, '', 'L1', 'win', {}, [], [1, 2], Object.create(null), Symbol('s'), () => 1, 10n, {toString() { throw new Error('odd'); }}];
  const calls = () => {
    for (const a of odd) for (const b of odd) { h.Kit.stats.round(a); h.Kit.stats.end(a, b); h.Kit.stats.tutorial(a); h.Kit.stats.busy(a); h.Kit.stats.act(a); h.Kit.stats.frame(a); }
  };
  assert.doesNotThrow(calls);
  h.window.emit('keydown', {code: 'KeyA'}); clock.now = 500;
  assert.doesNotThrow(() => { calls(); runTimers(h); h.window.emit('blur'); });
  assert.ok(telemetryOf(h).length > 1);
  assert.deepEqual(h.clones, h.sent, 'structured clones match the JSON copies');
  for (const m of telemetryOf(h)) {
    assert.deepEqual(Object.keys(m), ['type', 'version', 'e', 'f', 'il', 'ev']);
    assert.ok(m.ev.length <= 64);
    assert.ok(m.ev.every(e => ['rs', 'rx', 're', 'tu'].includes(e[0]) && e.slice(1).every(v => typeof v === 'string' ? v.length <= 24 : Array.isArray(v) || Number.isFinite(v))));
  }
});

test('the portal hears when a round starts and ends, whatever the statistics setting', () => {
  for (const telemetry of [true, false, undefined]) {
    const h = harness();
    h.Kit.ready();
    if (telemetry !== undefined) preferences(h, {telemetry});
    const said = () => h.sent.filter(m => m.type === 'sg:round').map(m => m.phase + ':' + m.result);
    h.Kit.stats.end('win');
    assert.deepEqual(said(), [], 'no round, nothing to end');
    h.Kit.stats.round('L1'); h.Kit.stats.round('L2');
    h.Kit.stats.end('lose'); h.Kit.stats.end('lose');
    h.Kit.stats.round('L2'); h.Kit.stats.end('quit');
    assert.deepEqual(said(), ['start:', 'start:', 'end:l', 'start:', 'end:q']);
  }
  const alone = harness({embedded: false});
  alone.Kit.stats.round('L1');
  assert.deepEqual(alone.sent, [], 'a game opened on its own tells nobody');
});

test('Kit.fit caches canvas bounds on resize and Kit.loop.stop cleans up all listeners', () => {
  const h = harness();
  let rectCalls = 0;
  h.window.innerWidth = 1280; h.window.innerHeight = 720; h.window.devicePixelRatio = 1;
  const canvas = {
    style: {}, width: 0, height: 0,
    getContext: () => ({ setTransform() {} }),
    getBoundingClientRect: () => { rectCalls++; return { left: 40, top: 20, width: 1200, height: 675 }; }
  };
  const view = h.Kit.fit(canvas, 1280, 720);
  assert.equal(rectCalls, 1, 'resize measures bounding rect once');
  const p = view.toLogical(140, 120);
  assert.deepEqual({ ...p }, { x: 100, y: 100 });
  for (let i = 0; i < 20; i++) view.toLogical(200 + i, 100 + i);
  assert.equal(rectCalls, 1, 'toLogical uses cached left/top without calling getBoundingClientRect');
  view.resize();
  assert.equal(rectCalls, 2, 'resize refreshes cached bounds');

  // Kit.loop.stop removes its document/window listeners.
  const removed = [];
  const raf = [];
  const h2 = harness({ raf });
  h2.document.removeEventListener = (type, fn) => removed.push(['doc', type, fn]);
  h2.window.removeEventListener = (type, fn) => removed.push(['win', type, fn]);
  const handle = h2.Kit.loop(() => {}, () => {});
  handle.stop();
  handle.stop();
  assert.equal(removed.length, 2, 'stop cleans up visibilitychange and focus once');
  assert.deepEqual(removed.map(([w, t]) => [w, t]), [['doc', 'visibilitychange'], ['win', 'focus']]);
});

test('Kit.audio defers AudioContext while muted and lazily creates it when unmuted after a gesture', () => {
  let created = 0;
  class FakeAC {
    constructor() { created++; this.currentTime = 0; this.state = 'running'; this.destination = {}; }
    createGain() { return { gain: { value: 0, setTargetAtTime() {} }, connect() {} }; }
    resume() { return Promise.resolve(); }
  }
  const h = harness({ stored: { 'sg:site:muted': 'true' } });
  h.window.AudioContext = FakeAC;
  h.window.emit('pointerdown', { button: 0 });
  assert.equal(created, 0, 'no AudioContext created on gesture while muted');
  assert.equal(h.Kit.audio.ctx, null);
  h.Kit.audio.setMuted(false);
  assert.equal(created, 1, 'unmuting after a gesture lazily creates AudioContext');
  assert.ok(h.Kit.audio.ctx);
});

test('telemetry fixes: idle pause is not counted, telemetry:false clears engaged/frames, and pauseEl null is not reset on round()', () => {
  // 1. Pause after 20 s idle window expired does not increment rx pause count (rp).
  const { h, clock } = on({ clock: { now: 1000 } });
  h.Kit.stats.round('L1');
  h.window.emit('keydown', { code: 'KeyA' }); // until = 21000
  clock.now = 25000;                          // idle past 20 s window
  h.window.emit('blur');                      // should NOT count as active-play pause
  clock.now = 26000;
  h.Kit.stats.end('win');
  const rx = eventsOf(h).find(ev => ev[0] === 'rx');
  assert.equal(rx[4], 0, 'blur after idle lapse does not increment rx pauses');

  // 2. Flipping telemetry:false clears buffered engaged time and frames.
  const c2 = { now: 1000 }, h2 = harness({ clock: c2 });
  h2.Kit.ready();
  h2.Kit.stats.round('L1');
  h2.window.emit('keydown', { code: 'KeyA' });
  c2.now = 4000;
  h2.Kit.stats.frame(16);
  preferences(h2, { telemetry: false });
  preferences(h2, { telemetry: true });
  runTimers(h2);
  assert.equal(telemetryOf(h2).reduce((s, m) => s + m.e, 0), 0, 'stale engaged ms cleared on opt-out');
  assert.deepEqual(telemetryOf(h2).reduce((s, m) => s.map((v, i) => v + m.f[i]), [0, 0, 0, 0]), [0, 0, 0, 0], 'stale frames cleared on opt-out');

  // 3. Round starts after ready do not repeatedly re-probe missing pause overlays.
  let lookups = 0;
  const c3 = { now: 1000 }, h3 = on({ clock: c3 }).h;
  h3.document.getElementById = () => { lookups++; return null; };
  h3.window.emit('keydown', { code: 'KeyA' });
  h3.Kit.stats.round('R1');
  h3.Kit.stats.frame(16);
  const firstLookups = lookups;
  assert.equal(firstLookups, 7, 'probes pause IDs once after ready');
  h3.Kit.stats.round('R2');
  h3.Kit.stats.frame(16);
  h3.Kit.stats.round('R3');
  h3.Kit.stats.frame(16);
  assert.equal(lookups, firstLookups, 'subsequent rounds preserve pauseEl === null without re-querying DOM');
});

test('Kit.period soft-decays Kit.dda 70% toward opts.start across school periods and dda.result() refreshes tier_end', () => {
  // Prior student finished 20 rounds at level 0.85 before the new period started.
  const ps = 1760005000000;
  const h = harness({
    stored: {
      'sg:g:dda': JSON.stringify({ main: [0.85, 20] }),
      'sg:g:dda-ts': JSON.stringify({ main: ps - 1800000 }),
      'sg:site:periodStart': String(ps)
    }
  });
  assert.equal(h.Kit.period.start, ps);
  assert.equal(h.Kit.period.isFresh(ps - 1000), true);
  assert.equal(h.Kit.period.isFresh(ps + 1000), false);
  const dda = h.Kit.dda('g', { start: 0.35 });
  // Soft-decay: 0.35 + (0.85 - 0.35) * 0.3 = 0.50, without writing to storage on read.
  assert.equal(dda.level, 0.5);
  assert.deepEqual(JSON.parse(h.values.get('sg:g:dda')), { main: [0.85, 20] }, 'read does not mutate storage');
  // Recording a result uses capped n = min(20, 2) = 2 for fast adaptation and updates dda-ts >= periodStart.
  dda.result(false);
  const saved = JSON.parse(h.values.get('sg:g:dda'));
  assert.equal(saved.main[1], 3, 'n was capped at 2 before incrementing to 3');
  assert.ok(saved.main[0] < 0.45, 'fast step drops level sharply after loss: ' + saved.main[0]);
  const ts = JSON.parse(h.values.get('sg:g:dda-ts')).main;
  assert.ok(ts >= ps, 'dda-ts updated into current period');
  // Reloading in the SAME period carries on without decaying again.
  const samePeriod = harness({ stored: Object.fromEntries(h.values) });
  assert.equal(samePeriod.Kit.dda('g', { start: 0.35 }).level, saved.main[0], 'no double decay inside the same period');

  // Calling dda.result() before Kit.stats.end() refreshes tier_end and rx[7] (dda_level).
  const { h: h2 } = on({ clock: { now: 1000 } });
  const d2 = h2.Kit.dda('g', { start: 0.39, tiers: 5 });
  assert.equal(d2.tier, 2);
  h2.Kit.stats.round('R1');
  d2.result(true); // 0.39 + 0.18*(1-0.72)/sqrt(1) = 0.44 -> tier 3!
  assert.equal(d2.tier, 3);
  h2.Kit.stats.end('win', 10);
  const ev = eventsOf(h2);
  const rs = ev.find(e => e[0] === 'rs');
  const rx = ev.find(e => e[0] === 'rx');
  const re = ev.find(e => e[0] === 're');
  assert.equal(rs[2], 2, 'tier_start was 2');
  assert.equal(re[5], 3, 'tier_end refreshed to 3 after dda.result()');
  assert.equal(rx[7], Math.round(d2.level * 1000), 'rx dda_level refreshed after dda.result()');
});

test('telemetry: throttled pointermove ticks (1 per 500ms if moved >= 8px) increment round input counter ri', () => {
  const { h, clock } = on({ clock: { now: 1000 } });
  const pauseEl = { id: 'scrPause', tagName: 'SECTION', hidden: true };
  h.document.getElementById = id => id === 'scrPause' ? pauseEl : null;

  // Click starts engagement, then round opens at t = 1000.
  h.window.emit('pointerdown', { button: 0, clientX: 100, clientY: 100 });
  h.Kit.stats.round('steer');
  // First move establishes anchor, rapid moves < 500ms and < 8px jitter do not increment ri.
  clock.now = 1100; h.window.emit('pointermove', { clientX: 100, clientY: 100 });
  clock.now = 1300; h.window.emit('pointermove', { clientX: 180, clientY: 100 }); // < 500ms -> throttled
  clock.now = 1500; h.window.emit('pointermove', { clientX: 104, clientY: 103 }); // dist 5 < 8 -> ignored
  clock.now = 1500; h.window.emit('pointermove', { clientX: 120, clientY: 100 }); // >= 500ms & >= 8px -> ri = 1
  clock.now = 1750; h.window.emit('pointermove', { clientX: 200, clientY: 100 }); // < 500ms -> throttled
  clock.now = 2000; h.window.emit('pointermove', { clientX: 200, clientY: 100 }); // >= 500ms & >= 8px -> ri = 2
  // Paused overlay and hidden document ignore pointermove ticks.
  pauseEl.hidden = false;
  clock.now = 2600; h.window.emit('pointermove', { clientX: 300, clientY: 100 });
  pauseEl.hidden = true;
  h.document.hidden = true;
  clock.now = 3200; h.window.emit('pointermove', { clientX: 400, clientY: 100 });
  h.document.hidden = false;
  // After 20s idle lapse, pointermove cannot reopen engagement or increment ri.
  clock.now = 30000; h.window.emit('pointermove', { clientX: 500, clientY: 100 });
  h.Kit.stats.end('win', 5);
  const rx = eventsOf(h).find(e => e[0] === 'rx');
  assert.equal(rx[2], 2, 'exactly 2 throttled pointermove ticks counted in ri');
});


