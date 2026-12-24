// shared/juice.js (docs/ARCHITECTURE.md "Juice") in a node:vm sandbox with a strict
// stand-in AudioContext that records every node, parameter event, start and stop.
// Node only; the sound itself is checked by ear and by rendering in Chromium.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const clips = readFileSync(new URL('../../shared/foley.js', import.meta.url), 'utf8');
const load = window => {
  window.atob = atob;
  vm.runInNewContext(clips, { window });
};
const source = readFileSync(new URL('../../shared/juice.js', import.meta.url), 'utf8');
const kitSource = readFileSync(new URL('../../shared/kit.js', import.meta.url), 'utf8');
const SOUNDS = ['tap', 'select', 'back', 'toggle', 'error', 'hover', 'streak', 'impact', 'chime', 'coin', 'pop',
  'whoosh', 'jump', 'land', 'star', 'levelUp', 'fail', 'countdown', 'key', 'skid', 'engine', 'bubble', 'snap', 'splash', 'snip',
  'bite', 'power', 'prize', 'gem', 'kick', 'boom', 'splat', 'ink', 'spring', 'cheer', 'crash'];
const LOW = ['tap', 'hover', 'streak', 'impact', 'coin', 'pop', 'whoosh', 'jump', 'land'];
const ODD = [undefined, null, NaN, -1, -Infinity, Infinity, 1e9, 0, 0.5, 1, 2, 3, 13, '2', true, false, {}, [], Symbol('odd'), () => 1, 10n];

// A stand-in for the Web Audio API that throws (and records) wherever a browser would
// throw, and a little more strictly: non-finite values, negative times, an exponential
// ramp to a value <= 0, unknown wave or filter types, a second start() or stop().
function audioApi() {
  const contexts = [], errors = [];
  const fail = (Kind, message) => { errors.push(message); throw new Kind(message); };
  const finite = (...values) => { if (!values.every(Number.isFinite)) fail(TypeError, 'non-finite ' + values.join(', ')); };
  class Param {
    constructor(value) { this.v = value; this.events = []; }
    get value() { return this.v; }
    set value(v) { finite(v); this.v = v; }
    add(kind, v, t, extra) { finite(v, t); if (t < 0) fail(RangeError, 'negative time'); this.events.push([kind, v, t].concat(extra ?? [])); return this; }
    setValueAtTime(v, t) { return this.add('set', v, t); }
    linearRampToValueAtTime(v, t) { return this.add('linear', v, t); }
    exponentialRampToValueAtTime(v, t) { if (!(v > 0)) fail(RangeError, 'exponential ramp to ' + v); return this.add('exp', v, t); }
    setTargetAtTime(v, t, c) { finite(c); return this.add('target', v, t, c); }
  }
  class Context {
    constructor() {
      this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.nodes = []; this.resumed = 0;
      this.destination = { kind: 'destination', outputs: [] };
      contexts.push(this);
    }
    node(kind, params, extra = {}) {
      const n = { kind, context: this, outputs: [], connect(target) { n.outputs.push(target); return target; }, disconnect() { n.disconnected = true; }, ...extra };
      for (const [name, value] of Object.entries(params)) n[name] = new Param(value);
      this.nodes.push(n);
      return n;
    }
    source(kind, params, extra) {
      const n = this.node(kind, params, extra);
      n.start = (when = 0, offset = 0) => { finite(when, offset); if ('started' in n) fail(Error, 'started twice'); n.started = when; };
      n.stop = (when = 0) => { finite(when); if (!('started' in n) || 'stopped' in n) fail(Error, 'bad stop'); n.stopped = when; };
      return n;
    }
    createGain() { return this.node('gain', { gain: 1 }); }
    createDynamicsCompressor() { return this.node('compressor', { threshold: -24, knee: 30, ratio: 12, attack: 0.003, release: 0.25 }); }
    createBiquadFilter() {
      let type = 'lowpass';
      return this.node('filter', { frequency: 350, Q: 1, gain: 0 }, {
        get type() { return type; }, set type(v) { if (!['lowpass', 'highpass', 'bandpass'].includes(v)) fail(TypeError, 'filter ' + v); type = v; }
      });
    }
    createOscillator() {
      let type = 'sine';
      return this.source('oscillator', { frequency: 440, detune: 0 }, {
        get type() { return type; }, set type(v) { if (!['sine', 'triangle', 'square', 'sawtooth'].includes(v)) fail(TypeError, 'wave ' + v); type = v; }
      });
    }
    createBufferSource() { return this.source('buffer', { playbackRate: 1 }, { loop: false, buffer: null }); }
    createBuffer(channels, length, rate) {
      finite(channels, length, rate);
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, sampleRate: rate, numberOfChannels: channels, getChannelData: i => data[i] };
    }
    resume() { this.resumed++; const p = Promise.reject(new Error('not allowed yet')); this.caught = false; const c = p.catch.bind(p); p.catch = fn => { this.caught = true; return c(fn); }; return p; }
  }
  return { Context, contexts, errors };
}

// Portal mode: no Kit; window.Juice with its own context on the first gesture.
function portal({ stored = {}, audio = true, math = Math } = {}) {
  const api = audioApi(), listeners = {}, values = new Map(Object.entries(stored));
  const window = {
    localStorage: { getItem: key => values.get(key) ?? null },
    addEventListener(type, fn, capture) { (listeners[type] ||= []).push({ fn, capture }); }
  };
  if (audio) window.AudioContext = api.Context;
  const emit = (type, event = {}) => (listeners[type] || []).forEach(l => l.fn(event));
  load(window);
  vm.runInNewContext(source, { window, Math: math });
  return { ...api, window, listeners, values, emit, J: window.Juice };
}
// Game mode against a stand-in Kit.audio.
function game({ muted = false, slug = "" } = {}) {
  const api = audioApi(), ctx = new api.Context(), listeners = {};
  const master = ctx.createGain();
  master.gain.value = 0.5;
  const window = { location: { pathname: '/games/' + slug + '/index.html' }, Kit: { audio: { ctx: null, master: null, muted } }, addEventListener(type) { listeners[type] = true; } };
  load(window);
  vm.runInNewContext(source, { window });
  return { ...api, ctx, master, window, listeners, kit: window.Kit.audio, J: window.Kit.juice, attach() { Object.assign(window.Kit.audio, { ctx, master }); } };
}
const sources = ctx => ctx.nodes.filter(n => n.kind === 'oscillator' || n.kind === 'buffer');
// Calls every sound with every odd argument, each 30 ms after the last (past the dedupe).
function playAll(J, ctx, args = ODD) {
  for (const name of SOUNDS) for (const arg of args) { ctx.currentTime += 0.03; J[name](arg); }
}

test('juice: every documented sound exists and survives odd arguments without a single invalid audio call', () => {
  const h = portal();
  assert.deepEqual(Object.keys(h.J).sort(), [...SOUNDS, 'setQuiet'].sort(), 'exactly the documented API: no music, loop or play()');
  h.emit('pointerdown');
  const ctx = h.contexts[0];
  assert.doesNotThrow(() => playAll(h.J, ctx));
  assert.deepEqual(h.errors, [], 'no audio call a browser would reject');
  assert.ok(sources(ctx).length > SOUNDS.length * 10, 'the sounds really played');
  for (const fn of [h.J.setQuiet]) for (const arg of ODD) assert.doesNotThrow(() => fn(arg));
  for (const name of SOUNDS) assert.doesNotThrow(() => h.J[name].call(null, 1, 2, 3));
});

test('juice: each action plays a single bounded recording through the shared limiter', () => {
  const h = portal();
  h.emit('keydown');
  const ctx = h.contexts[0];
  for (const name of SOUNDS) {
    ctx.currentTime += 2;
    const before = sources(ctx).length;
    h.J[name]();
    assert.equal(sources(ctx).length, before + 1, name);
    const src = sources(ctx).at(-1), buf = src.buffer, gain = src.outputs[0];
    assert.equal(src.kind, 'buffer');
    assert.equal(src.loop, false);
    assert.equal(src.started, ctx.currentTime);
    assert.ok(buf.length / buf.sampleRate / src.playbackRate.value < 1.5);
    assert.ok(gain.gain.value > 0 && gain.gain.value <= .6);
    assert.equal(gain.outputs[0].outputs[0].kind, 'compressor');
    for (let i = 0; i < buf.numberOfChannels; i++) {
      const data = buf.getChannelData(i);
      assert.ok(data.every(v => Math.abs(v) < 1));
      assert.ok(data.some(v => Math.abs(v) > .01));
      assert.equal(data[0], 0);
      assert.equal(data.at(-1), 0);
    }
  }
  assert.deepEqual(h.errors, []);
});

test('juice: all game profiles reference real clips and the bank covers the catalog', () => {
  const h = portal(), catalog = { window: {} };
  vm.runInNewContext(readFileSync(new URL('../../js/catalog.js', import.meta.url), 'utf8'), catalog);
  const profiles = h.window.SG_PROFILES;
  assert.deepEqual(Object.keys(profiles).sort(), Array.from(catalog.window.GAMES, g => g.slug).sort());
  for (const profile of Object.values(profiles)) for (const [name, clip] of Object.entries(profile)) {
    assert.ok(SOUNDS.includes(name));
    assert.ok(h.window.SG_FOLEY[clip], clip);
  }
});

test('juice: bus -> limiter -> master, made once per context, with a fast first release', () => {
  const h = portal();
  h.emit('pointerdown'); h.emit('pointerdown'); h.emit('keydown');
  assert.equal(h.contexts.length, 1, 'one context, however many gestures');
  const ctx = h.contexts[0];
  ctx.currentTime = 2;
  h.J.tap(); ctx.currentTime += 0.1; h.J.select();
  const [master, bus] = ctx.nodes.filter(n => n.kind === 'gain');
  const limiters = ctx.nodes.filter(n => n.kind === 'compressor');
  assert.equal(limiters.length, 1);
  const [limit] = limiters;
  assert.deepEqual([master.gain.value, master.outputs], [0.5, [ctx.destination]]);
  assert.deepEqual([bus.outputs, limit.outputs], [[limit], [master]]);
  assert.deepEqual([limit.threshold.value, limit.knee.value, limit.ratio.value], [-6, 4, 12]);
  assert.deepEqual(limit.release.events, [['set', 0.002, 2], ['set', 0.25, 2.05]],
    'a new compressor starts fully turned down: a 2 ms release lets the first sounds through');
});

test('juice: the portal makes no AudioContext before a gesture and follows sg:site:muted and the classroom flag', () => {
  const h = portal();
  assert.deepEqual(Object.keys(h.listeners).sort(), ['keydown', 'pointerdown', 'storage']);
  assert.ok(h.listeners.pointerdown[0].capture && h.listeners.keydown[0].capture, 'gestures are caught in the capture phase');
  playAll(h.J, { currentTime: 0 });
  assert.equal(h.contexts.length, 0, 'nothing before the first gesture');
  h.emit('pointerdown');
  const ctx = h.contexts[0], count = () => ctx.nodes.length;
  const before = count();
  h.values.set('sg:site:muted', 'true');
  playAll(h.J, ctx);
  assert.equal(count(), before, 'muted: no audio nodes at all');
  h.emit('storage', { key: 'sg:site:muted' });
  const master = ctx.nodes[0];
  assert.deepEqual(master.gain.events.at(-1).slice(0, 2), ['target', 0], 'what still sounds is cut');
  h.values.set('sg:site:muted', 'false'); h.emit('storage', { key: null });
  assert.deepEqual(master.gain.events.at(-1).slice(0, 2), ['target', 0.5]);
  h.J.setQuiet(true);
  assert.deepEqual(master.gain.events.at(-1).slice(0, 2), ['target', 0]);
  playAll(h.J, ctx);
  assert.equal(count(), before, 'classroom quiet: no audio nodes');
  h.J.setQuiet(false);
  ctx.currentTime += 1; h.J.tap();
  assert.ok(count() > before, 'sound again');
  for (const raw of ['not json', '1', '"yes"']) {
    const other = portal({ stored: { 'sg:site:muted': raw } });
    other.emit('pointerdown'); other.J.tap();
    if (raw === 'not json') {
      // master, then (when sounding) bus + limiter and one source with its gain
      assert.equal(other.contexts[0].nodes.length, 1 + 2 + 2, `stored ${raw}`);
    } else {
      assert.equal(other.contexts.length, 0, `stored ${raw} skips creating AudioContext while muted`);
    }
  }
  const startsMuted = portal({ stored: { 'sg:site:muted': 'true' } });
  startsMuted.emit('pointerdown');
  assert.equal(startsMuted.contexts.length, 0, 'muted portal creates no AudioContext on gesture');
  const none = portal({ audio: false });
  assert.doesNotThrow(() => { none.emit('pointerdown'); playAll(none.J, { currentTime: 0 }); });
});

test('juice: the portal master comes back up after its own unmute and follows the stored classroom preset', () => {
  // The portal's own mute toggle writes sg:site:muted in this page, which fires no storage event.
  const level = h => { const master = h.contexts[0].nodes[0], last = master.gain.events.at(-1); return last ? last[1] : master.gain.value; };
  const unmuteFirst = portal({ stored: { 'sg:site:muted': 'true' } });
  unmuteFirst.emit('pointerdown');                                  // the click on the unmute button
  assert.equal(unmuteFirst.contexts.length, 0, 'no AudioContext created while muted');
  unmuteFirst.values.set('sg:site:muted', 'false');
  unmuteFirst.J.tap();
  assert.equal(unmuteFirst.contexts.length, 1, 'AudioContext created lazily on first sound after unmuting');
  assert.equal(level(unmuteFirst), 0.5, 'the master sounds after unmuting');
  const h = portal();
  h.emit('pointerdown');
  const ctx = h.contexts[0];
  h.values.set('sg:site:muted', 'true'); h.emit('storage', { key: 'sg:site:muted' });
  assert.equal(level(h), 0);
  h.values.set('sg:site:muted', 'false');
  ctx.currentTime = 1; h.J.tap();
  assert.equal(level(h), 0.5, 'a mute from another tab, then this page unmutes');
  const events = ctx.nodes[0].gain.events.length;
  ctx.currentTime = 2; h.J.pop();
  assert.equal(ctx.nodes[0].gain.events.length, events, 'no master automation while it is already up');
  // A stored classroom switch from an older portal is ignored: only sg:site:muted silences Juice.
  h.values.set('sg:site:classroom', 'true'); h.emit('storage', { key: 'sg:site:classroom' });
  ctx.currentTime += 1; h.J.tap();
  assert.equal(level(h), 0.5, 'an old classroom key does not mute');
});

test('juice: a suspended portal context is resumed by each gesture and its rejection is caught', () => {
  const h = portal();
  h.emit('pointerdown');
  const ctx = h.contexts[0];
  ctx.state = 'suspended';
  h.emit('keydown');
  assert.deepEqual([ctx.resumed, ctx.caught], [1, true]);
  ctx.resume = () => undefined;
  assert.doesNotThrow(() => h.emit('pointerdown'), 'an old resume() without a promise');
  ctx.resume = () => { throw new Error('closed'); };
  assert.doesNotThrow(() => h.emit('pointerdown'));
});

test('juice: games play into Kit.audio.master, only once Kit has a context, and follow Kit mute', () => {
  const h = game();
  assert.equal(h.window.Juice, undefined, 'games get Kit.juice, not window.Juice');
  assert.deepEqual(h.listeners, {}, 'Kit owns the gestures in a game');
  playAll(h.J, h.ctx);
  assert.equal(h.ctx.nodes.length, 1, 'nothing before Kit.audio.unlock() made a context');
  h.attach();
  h.kit.muted = true;
  playAll(h.J, h.ctx);
  assert.equal(h.ctx.nodes.length, 1, 'nothing while Kit is muted');
  h.kit.muted = false;
  h.J.coin(2);
  const limit = h.ctx.nodes.find(n => n.kind === 'compressor');
  assert.deepEqual(limit.outputs, [h.master], 'the limiter feeds Kit.audio.master');
  h.J.setQuiet(true); h.ctx.currentTime += 1; const n = h.ctx.nodes.length; h.J.coin(2);
  assert.equal(h.ctx.nodes.length, n, 'setQuiet also silences a game');
  // Loading twice keeps the first engine.
  const first = h.J;
  vm.runInNewContext(source, { window: h.window });
  assert.equal(h.window.Kit.juice, first);
});

test('juice: works on the real Kit audio graph', () => {
  const api = audioApi(), listeners = {};
  const target = () => ({ addEventListener(type, fn) { (listeners[type] ||= []).push(fn); }, setAttribute() {} });
  const window = target(), document = target();
  Object.assign(window, { AudioContext: api.Context, localStorage: { getItem: () => null, setItem() {} }, focus() {} });
  window.parent = window;
  document.documentElement = target();
  const context = { window, document };
  vm.runInNewContext(kitSource, context);
  load(window);
  vm.runInNewContext(source, context);
  const { Kit } = window;
  Kit.juice.levelUp();
  assert.equal(api.contexts.length, 0);
  for (const fn of listeners.pointerdown) fn({ button: 0 });
  const ctx = api.contexts[0];
  ctx.currentTime = 1;
  Kit.juice.levelUp();
  const limit = ctx.nodes.find(n => n.kind === 'compressor');
  assert.deepEqual(limit.outputs, [Kit.audio.master]);
  assert.deepEqual(Kit.audio.master.outputs, [ctx.destination], 'Kit itself adds no limiter');
  Kit.audio.setMuted(true);
  const n = ctx.nodes.length;
  ctx.currentTime = 3; Kit.juice.levelUp();
  assert.equal(ctx.nodes.length, n);
  assert.deepEqual(api.errors, []);
});

test('juice: at most 14 voices; busy gameplay sounds are skipped when full, UI and reward cues still play', () => {
  const h = portal();
  h.emit('pointerdown');
  const ctx = h.contexts[0];
  const played = [];
  for (let k = 0; k < 40; k++) {
    ctx.currentTime = k * 0.026;
    const n = ctx.nodes.length;
    h.J.whoosh(0);
    played.push(ctx.nodes.length > n);
  }
  const voices = sources(ctx).map(s => [s.started, s.started + s.buffer.length / s.buffer.sampleRate / s.playbackRate.value]);
  const overlap = t => voices.filter(([a, b]) => a <= t && t < b).length;
  assert.equal(Math.max(...voices.map(([a]) => overlap(a))), 14, 'the cap is reached and held');
  assert.ok(played.includes(false) && played.filter(Boolean).length < 40, 'some were skipped');
  assert.deepEqual(played.slice(0, 14), Array(14).fill(true));
  assert.equal(played[14], false);
  // Fill independently. Back and toggle share a recording, as do two rewards.
  for (const name of SOUNDS.slice(0, 18).filter(s => !LOW.includes(s))) {
    ctx.currentTime += 2;
    for (let k = 0; k < 14; k++) { ctx.currentTime += 0.026; h.J.whoosh(0); }
    const n = ctx.nodes.length;
    h.J.pop();
    assert.equal(ctx.nodes.length, n, 'low priority skipped when full');
    h.J[name](1);
    assert.ok(ctx.nodes.length > n, name + ' plays when full');
    assert.equal(sources(ctx).slice(-15).filter(v => !v.disconnected).length, 14);
  }
});

test('juice: the same sound within 25 ms plays once; other sounds are not held back', () => {
  const h = portal();
  h.emit('pointerdown');
  const ctx = h.contexts[0];
  ctx.currentTime = 1;
  const count = () => sources(ctx).length;
  h.J.tap(); const one = count();
  h.J.tap(); ctx.currentTime = 1.024; h.J.tap();
  assert.equal(count(), one, 'mashing within 25 ms adds nothing');
  h.J.pop();
  assert.ok(count() > one, 'a different sound plays at once');
  const two = count();
  ctx.currentTime = 1.0251; h.J.tap();
  assert.equal(count(), two + one, 'the same sound 25 ms later plays');
  ctx.currentTime = 1.03; h.J.streak(1); const s = count(); ctx.currentTime = 1.04; h.J.streak(9);
  assert.equal(count(), s, 'arguments do not make it a different sound');
});

test('juice: subtle speed variation reuses a single decoded buffer without a pitch ladder', () => {
  let draws = 0;
  const math = Object.create(Math);
  math.random = () => { draws++; return Math.random(); };
  const h = portal({ math });
  h.emit('pointerdown');
  const ctx = h.contexts[0];
  for (let i = 0; i < 80; i++) {
    ctx.currentTime += .2;
    h.J.streak(i);
  }
  const list = sources(ctx);
  assert.equal(list.length, 80);
  assert.equal(draws, 0, 'sound effects must leave gameplay randomness untouched');
  assert.equal(new Set(list.map(s => s.buffer)).size, 1);
  const ratios = list.map(s => s.playbackRate.value);
  assert.ok(ratios.every(r => r >= .98 && r <= 1.02));
  assert.ok(Math.max(...ratios) - Math.min(...ratios) > .02);
});

test('juice: the script has no timers, loops or music', () => {
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  for (const banned of [/setInterval/, /setTimeout/, /requestAnimationFrame/, /\.loop\s*=/, /\bmusic\b/i, /\bfetch\b/, /\bconsole\b/, /\.then\s*\(/]) {
    assert.doesNotMatch(code, banned);
  }
});

test('juice: quiet cuts active recordings, and missing audio never blocks controls', () => {
  const h = portal();
  h.emit('pointerdown');
  const ctx = h.contexts[0], bank = h.window.SG_FOLEY;
  delete h.window.SG_FOLEY;
  h.J.select();
  assert.equal(sources(ctx).length, 0);
  h.window.SG_FOLEY = bank;
  h.J.levelUp();
  h.J.setQuiet(true);
  assert.ok(sources(ctx)[0].disconnected);
  h.J.setQuiet(false);
  h.J.levelUp();
  assert.equal(sources(ctx).length, 2);
  assert.equal(sources(ctx)[1].onended, undefined);
  ctx.currentTime += 2;
  h.J.tap();
  assert.ok(sources(ctx)[1].disconnected);
  assert.ok(sources(ctx)[1].outputs[0].disconnected);
  assert.ok(!sources(ctx)[2].disconnected);
});

test('juice: every recording is reachable and game profiles select the right buffers', () => {
  const h = portal();
  h.emit('pointerdown');
  const expected = new Set();
  function verify(J, ctx, name, id) {
    ctx.currentTime += 2;
    J[name]();
    const [channels, data] = h.window.SG_FOLEY[id];
    const buffer = sources(ctx).at(-1).buffer;
    assert.equal(buffer.numberOfChannels, channels, id);
    assert.equal(buffer.length * channels, atob(data).length, id);
    expected.add(id);
  }
  for (const [slug, profile] of Object.entries(h.window.SG_PROFILES)) {
    const g = game({ slug });
    g.attach();
    for (const [name, clip] of Object.entries(profile)) verify(g.J, g.ctx, name, clip);
  }
  for (const id of Object.keys(h.window.SG_FOLEY)) {
    if (!expected.has(id)) verify(h.J, h.contexts[0], id === 'drift' ? 'error' : id, id);
  }
  assert.equal(expected.size, Object.keys(h.window.SG_FOLEY).length);
});
