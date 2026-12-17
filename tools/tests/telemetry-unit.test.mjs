// Pure-Node unit tests for js/telemetry.js (Web Vitals CLS session windows, INP
// interactionId grouping + p98 + post-hide recovery, final pagehide pw flush,
// periodic gp heartbeats, synchronous close() settlement, and queue caching).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { test } from 'node:test';

const source = fs.readFileSync(new URL('../../js/telemetry.js', import.meta.url), 'utf8');
const INGEST = 'https://ingest.test/v1/batch';

function createHarness({ stored = {}, startHidden = false } = {}) {
  let wallMs = 1760000000000, perfMs = 100;
  const docListeners = {}, winListeners = {};
  const storageMap = new Map(Object.entries(stored));
  let parseCalls = 0, stringifyCalls = 0, getItemCalls = 0;
  const poList = Object.create(null);
  const queuedRecords = Object.create(null);
  let disconnected = 0;

  class FakePO {
    constructor(cb) { this.cb = cb; this.type = ''; }
    observe(opts) { this.type = opts.type; (poList[opts.type] ||= []).push(this); }
    takeRecords() { const q = queuedRecords[this.type]; queuedRecords[this.type] = []; return q || []; }
    disconnect() { disconnected++; }
  }
  FakePO.supportedEntryTypes = ['largest-contentful-paint', 'layout-shift', 'paint', 'event', 'first-input'];

  const timers = new Map();
  let nextTimer = 0;
  const posts = [];
  let fetchStatus = 204;

  const doc = {
    hidden: startHidden,
    visibilityState: startHidden ? 'hidden' : 'visible',
    addEventListener(type, fn) { (docListeners[type] ||= []).push(fn); }
  };
  const localStorage = {
    get length() { return storageMap.size; },
    key: i => [...storageMap.keys()][i] ?? null,
    getItem: k => { getItemCalls++; return storageMap.has(k) ? storageMap.get(k) : null; },
    setItem: (k, v) => { storageMap.set(k, String(v)); },
    removeItem: k => { storageMap.delete(k); }
  };
  const window = {
    SG_TELEMETRY: { url: INGEST, allowLocal: true },
    GAMES: [{ slug: 'snake-arena' }, { slug: 'steady-hand' }],
    SG_OFFLINE_VERSION: '0123456789abcdef',
    document: doc,
    localStorage,
    navigator: { hardwareConcurrency: 4, deviceMemory: 4, onLine: true },
    screen: { width: 1366 },
    location: { protocol: 'https:', hostname: 'school.example', hash: '#/' },
    performance: { now: () => perfMs, getEntriesByType: () => [] },
    PerformanceObserver: FakePO,
    matchMedia: () => ({ matches: false }),
    crypto: { getRandomValues: a => crypto.randomFillSync(a) },
    addEventListener(type, fn) { (winListeners[type] ||= []).push(fn); }
  };
  const JSONProxy = {
    parse(s) { parseCalls++; return JSON.parse(s); },
    stringify(v) { stringifyCalls++; return JSON.stringify(v); }
  };
  const sandbox = {
    window,
    document: doc,
    localStorage,
    navigator: window.navigator,
    screen: window.screen,
    location: window.location,
    performance: window.performance,
    PerformanceObserver: FakePO,
    matchMedia: window.matchMedia,
    crypto: window.crypto,
    Intl,
    Uint8Array,
    Math,
    JSON: JSONProxy,
    Date: { now: () => wallMs },
    addEventListener: window.addEventListener,
    setTimeout(fn, ms) {
      const id = ++nextTimer;
      timers.set(id, { fn, at: wallMs + Math.max(0, ms || 0) });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    fetch(u, opts) {
      posts.push({ url: u, body: JSON.parse(opts.body), keepalive: !!opts.keepalive });
      return Promise.resolve({ status: fetchStatus, headers: { get: () => null } });
    }
  };
  vm.runInNewContext(source, sandbox, { filename: 'js/telemetry.js' });

  const emitPo = (type, entries) => {
    for (const po of poList[type] || []) po.cb({ getEntries: () => entries });
  };
  const queuePo = (type, entries) => {
    (queuedRecords[type] ||= []).push(...entries);
  };
  const setHidden = hidden => {
    doc.hidden = hidden;
    doc.visibilityState = hidden ? 'hidden' : 'visible';
    for (const fn of docListeners.visibilitychange || []) fn();
  };
  const pagehide = (persisted = false) => {
    for (const fn of winListeners.pagehide || []) fn({ persisted });
  };
  const advance = async ms => {
    const target = wallMs + ms;
    while (true) {
      let soonest = null;
      for (const [id, t] of timers.entries()) {
        if (t.at <= target && (!soonest || t.at < soonest.at)) soonest = { id, ...t };
      }
      if (!soonest) break;
      const dt = Math.max(0, soonest.at - wallMs);
      wallMs = soonest.at;
      perfMs += dt;
      timers.delete(soonest.id);
      soonest.fn();
      await new Promise(r => setImmediate(r));
    }
    const rem = target - wallMs;
    if (rem > 0) { wallMs = target; perfMs += rem; }
    await new Promise(r => setImmediate(r));
  };
  const allEvents = () => posts.flatMap(p => p.body.ev);

  return {
    window, doc, storageMap, posts, timers,
    TM: window.SGTelemetry,
    emitPo, queuePo, setHidden, pagehide, advance, allEvents,
    setFetchStatus: s => { fetchStatus = s; },
    stepPerf: ms => { wallMs += ms; perfMs += ms; },
    get disconnected() { return disconnected; },
    get stats() { return { parseCalls, stringifyCalls, getItemCalls }; },
    resetStats() { parseCalls = stringifyCalls = getItemCalls = 0; }
  };
}

test('Web Vitals: CLS uses max 5s/1s-gap session window, INP groups by interactionId + computes p98 + survives tab return, and pagehide flushes final pw + disconnects observers', async () => {
  const h = createHarness();
  // Window 1: two shifts 200ms apart -> 0.04 + 0.03 = 0.07
  // Window 2 (>1s gap at 2000ms): 0.05 + 0.06 = 0.11 (wins as max window!)
  // Window 3 (>5s span from 2000ms at 7200ms): 0.02 (smaller than 0.11 -> ignored)
  h.emitPo('layout-shift', [
    { hadRecentInput: false, startTime: 100, value: 0.04 },
    { hadRecentInput: false, startTime: 300, value: 0.03 },
    { hadRecentInput: false, startTime: 2000, value: 0.05 },
    { hadRecentInput: false, startTime: 2400, value: 0.06 },
    { hadRecentInput: false, startTime: 7200, value: 0.02 }
  ]);
  // Interaction 1 emits 3 events (pointerdown/pointerup/click) -> grouped into 1 interaction of max 90ms.
  h.emitPo('event', [
    { interactionId: 1, startTime: 200, duration: 40 },
    { interactionId: 1, startTime: 210, duration: 90 },
    { interactionId: 1, startTime: 220, duration: 60 }
  ]);
  h.stepPerf(500); // perfMs = 600
  h.setHidden(true);
  await h.advance(0);
  let pws = h.allEvents().filter(e => e[0] === 'pw');
  assert.equal(pws.length, 1);
  assert.equal(pws[0][3], 90, 'initial INP');
  assert.equal(pws[0][4], 110, 'CLS reports max 5s/1s session window (0.11 -> 110), not unbounded sum 200');

  // Return to visible at perfMs = 1600 (hidden interval [600, 1600]).
  h.stepPerf(1000);
  h.setHidden(false);
  // Interaction spanning hidden interval [600, 1600] must be ignored.
  h.emitPo('event', [{ interactionId: 2, startTime: 580, duration: 15000 }]);
  // Now emit 55 clean foreground interactions AFTER returning to visible (no permanent pw.hid freeze!):
  // 1 outlier at 400ms, 1 at 180ms, and 53 fast ones at 48ms -> total ic = 56, floor(56/50) = 1 -> p98 picks 2nd worst (180ms)!
  h.emitPo('event', [{ interactionId: 100, startTime: 1700, duration: 400 }]);
  h.emitPo('event', [{ interactionId: 101, startTime: 1800, duration: 180 }]);
  for (let i = 0; i < 53; i++) {
    h.emitPo('event', [{ interactionId: 200 + i, startTime: 1900 + i * 10, duration: 48 }]);
  }
  h.setHidden(true);
  await h.advance(0);
  pws = h.allEvents().filter(e => e[0] === 'pw');
  assert.equal(pws.length, 2);
  assert.equal(pws[1][3], 180, 'post-return INP works and computes Web Vitals p98 (2nd worst of 56 interactions)');

  // 3rd normal hide stays suppressed, then pagehide flushes final late change (gfx-light=1) and disconnects observers.
  h.setHidden(false);
  h.storageMap.set('sg:site:gfx-light', 'true');
  h.setHidden(true);
  await h.advance(0);
  assert.equal(h.allEvents().filter(e => e[0] === 'pw').length, 2, 'mid-session cap stays at 2');
  h.pagehide(false);
  await h.advance(0);
  pws = h.allEvents().filter(e => e[0] === 'pw');
  assert.equal(pws.length, 3, 'final pagehide flushes late gfx-light change');
  assert.equal(pws[2][6], 1);
  assert.equal(h.disconnected, 5, 'all 5 PerformanceObservers disconnected on final pagehide');
});

test('periodic gp heartbeat fires during long single-round play with zero extra round/fav events', async () => {
  const h = createHarness();
  await h.advance(60000); // flush initial ss
  assert.equal(h.posts.length, 1);
  const frameWin = { Kit: { _ack() {}, _flush: () => [[], []] } };
  h.TM.open('steady-hand', false);
  h.TM.mount(frameWin);
  await h.advance(60000); // flush go
  assert.equal(h.posts.length, 2);

  // Now simulate 60 s of continuous single-round play sending only engaged time & frames (no rs/re/fv).
  h.TM.msg(frameWin, { type: 'sg:telemetry', version: 2, e: 10000, f: [600, 0, 0, 0], il: [2, 0, 0, 0, 0, 0], ev: [] });
  await h.advance(59000);
  assert.equal(h.posts.length, 2, 'waits full 60s cadence');
  await h.advance(1000);
  assert.equal(h.posts.length, 3, 'emits periodic gp heartbeat after 60s without requiring ev entries');
  const gp = h.posts[2].body.ev.find(e => e[0] === 'gp');
  assert.ok(gp, 'batch contains gp event');
  assert.equal(gp[4], 10000);
  assert.deepEqual(gp[6], [600, 0, 0, 0]);
});

test('close() settles synchronously without +1s delay when Kit._flush succeeds, and falls back to 1s timer when unavailable', async () => {
  const h = createHarness();
  let flushed = 0;
  const syncFrame = {
    Kit: {
      _ack() {},
      _flush: quit => {
        flushed++;
        return [[], quit ? [{ type: 'sg:telemetry', version: 2, e: 2500, f: [150, 0, 0, 0], il: [1, 0, 0, 0, 0, 0], ev: [] }] : []];
      }
    }
  };
  h.TM.open('snake-arena', false);
  h.TM.mount(syncFrame);
  h.TM.close();
  await h.advance(0);
  assert.equal(flushed, 1);
  const gx1 = h.allEvents().find(e => e[0] === 'gx' && e[2] === 1);
  assert.ok(gx1, 'gx emitted synchronously on close() without waiting 1000ms');
  assert.equal(gx1[4], 2500);

  // Without Kit._flush (e.g. opaque/file:// frame), falls back to 1000ms wait.
  const asyncFrame = {};
  h.TM.open('steady-hand', false);
  h.TM.mount(asyncFrame);
  h.TM.close();
  await h.advance(500);
  assert.equal(h.allEvents().some(e => e[0] === 'gx' && e[2] === 2), false, 'waits up to 1s when sync flush unavailable');
  await h.advance(600);
  assert.equal(h.allEvents().some(e => e[0] === 'gx' && e[2] === 2), true, 'settles after 1s fallback');
});

test('queue cache avoids redundant JSON.parse on repeated load() calls while observing external localStorage writes', async () => {
  const h = createHarness();
  h.setFetchStatus(503); // force queued retention
  await h.advance(60000); // seals ss and saves 1 batch
  assert.equal(h.posts.length, 1);
  h.resetStats();

  // Trigger a retry: load() hits the raw-string cache -> zero JSON.parse calls!
  await h.advance(20000);
  assert.equal(h.posts.length, 2);
  assert.equal(h.stats.parseCalls, 0, 'cached queue load skips JSON.parse when storage raw string unchanged');

  // Simulate another tab appending a batch to localStorage -> raw string changes -> re-parses cleanly.
  const qKey = [...h.storageMap.keys()].find(k => k.startsWith('sg:site:tm:anon:'));
  const existing = JSON.parse(h.storageMap.get(qKey));
  existing.push({
    t: Date.now(),
    w0: Date.now(),
    e: { v: 3, b: 'fedcba9876543210', s: 'abcdef012345', k: 'src', m: 'web', d: [4, 4, 1366], p: '', z: '', ev: [['ss', 0]] }
  });
  h.storageMap.set(qKey, JSON.stringify(existing));
  h.setFetchStatus(204);
  h.resetStats();
  await h.advance(40000);
  assert.ok(h.stats.parseCalls >= 1, 're-parses when another tab modifies localStorage');
  assert.ok(h.posts.some(p => p.body.b === 'fedcba9876543210'), 'delivers batch written by another tab');
});

test('pwInHidden: takeRecords() during visibilitychange(hidden) and pagehide captures pre-hide foreground INP while rejecting hidden-spanning entries', async () => {
  const h = createHarness();
  h.stepPerf(500); // perfMs = 600 at hide time
  // Queue entries that PerformanceObserver hasn't delivered before visibilitychange(hidden) calls takeRecords():
  // 1) legitimate foreground click finished strictly before hide (150..390 < 600) -> MUST be kept (240ms)
  // 2) hidden-spanning stall (580..12580 >= 600) -> MUST be rejected
  // 3) undated entry while hidden (no startTime) -> MUST be rejected
  h.queuePo('event', [
    { interactionId: 1, startTime: 150, duration: 240 },
    { interactionId: 2, startTime: 580, duration: 12000 },
    { interactionId: 3, duration: 9999 }
  ]);
  h.setHidden(true);
  await h.advance(0);
  let pws = h.allEvents().filter(e => e[0] === 'pw');
  assert.equal(pws.length, 1);
  assert.equal(pws[0][3], 240, 'pre-hide foreground INP drained via takeRecords() is recorded; hidden-spanning & undated entries rejected');

  // Return to visible at perfMs = 1600, then hide again at perfMs = 2600 -> pagehide drains another pre-hide foreground entry (1700..2050 < 2600).
  h.stepPerf(1000);
  h.setHidden(false);
  h.stepPerf(1000); // perfMs = 2600
  h.setHidden(true);
  await h.advance(0);
  h.queuePo('event', [
    { interactionId: 4, startTime: 1700, duration: 350 },
    { interactionId: 5, startTime: 2550, duration: 8000 }
  ]);
  h.pagehide(false);
  await h.advance(0);
  pws = h.allEvents().filter(e => e[0] === 'pw');
  assert.equal(pws.length, 2);
  assert.equal(pws[1][3], 350, 'pagehide takeRecords() captures pre-hide post-return INP while rejecting hidden-spanning entry');
});

test('SGTelemetry.open() drains buffered LCP and disconnects LCP observer while preserving INP/CLS and multi-tab NAV_TAG source', async () => {
  const h = createHarness();
  h.emitPo('largest-contentful-paint', [{ startTime: 420 }]);
  h.queuePo('largest-contentful-paint', [{ startTime: 510 }]);
  // Seed a fresh NAV_TAG entry (using the harness virtual wall clock 1760000000000) + an expired entry.
  h.storageMap.set('sg:site:tm:nav', JSON.stringify([
    { g: 'steady-hand', t: 1760000000000 - 9000, s: 'catalog' },
    { g: 'snake-arena', t: 1760000000000 - 200, s: 'featured' }
  ]));
  h.TM.open('snake-arena', true);
  assert.equal(h.disconnected, 1, 'open() disconnects only the LCP observer');
  assert.equal(h.storageMap.has('sg:site:tm:nav'), false, 'open() consumes matched entry and prunes expired NAV_TAG');

  // Late idle-tab LCP entries emitted after game launch must be ignored, while INP still records.
  h.emitPo('largest-contentful-paint', [{ startTime: 58000 }]);
  h.emitPo('event', [{ interactionId: 10, startTime: 600, duration: 95 }]);
  h.pagehide(false);
  await h.advance(0);

  const evs = h.allEvents();
  const go = evs.find(e => e[0] === 'go' && e[3] === 'snake-arena');
  assert.ok(go, 'go event recorded');
  assert.equal(go[4], 'featured', 'firstRender open inherits bridged featured source instead of direct');
  const pw = evs.find(e => e[0] === 'pw');
  assert.ok(pw, 'pw event emitted');
  assert.equal(pw[2], 510, 'LCP finalized from takeRecords() at open() and ignores late 58s candidate');
  assert.equal(pw[3], 95, 'INP observer remains active after open()');
  assert.equal(h.disconnected, 5, 'remaining 4 observers disconnect on pagehide (1 + 4 = 5 total)');
});


