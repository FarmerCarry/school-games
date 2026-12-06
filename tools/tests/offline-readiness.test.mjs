import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';

const source = fs.readFileSync(new URL('../build.mjs', import.meta.url), 'utf8');
const generators = vm.createContext({});
vm.runInContext(source.slice(source.indexOf('function SW_SOURCE(')), generators);
const hash = body => crypto.createHash('sha256').update(body).digest('hex').slice(0, 16);

function worker() {
  const scope = 'https://games.test/school-games/';
  const bodies = { 'index.html': 'portal', 'games/demo/index.html': 'game', 'shared/font.woff2': 'font' };
  const files = Object.fromEntries(Object.entries(bodies).map(([p, b]) => [p, hash(b)]));
  const name = 'sg-v2-' + encodeURIComponent(scope) + '|test';
  const entries = new Map(), handlers = {}, requests = [];
  let exists = false, opened = 0, denied = false, updates = 0, activations = 0, fetchOverride;
  let matches = 0, reads = 0, activeMatches = 0, peakMatches = 0, matchHook;
  const cache = {
    async match(url) {
      matches++; activeMatches++; peakMatches = Math.max(peakMatches, activeMatches);
      try {
        await matchHook?.(String(url));
        const hit = entries.get(String(url))?.clone();
        if (hit) {
          const read = hit.arrayBuffer.bind(hit);
          hit.arrayBuffer = () => { reads++; return read(); };
        }
        return hit;
      } finally { activeMatches--; }
    },
    async put(url, response) { entries.set(String(url), response.clone()); }
  };
  const context = vm.createContext({
    URL, Response, Headers, Uint8Array, crypto: crypto.webcrypto,
    location: { origin: 'https://games.test' },
    caches: {
      async has(n) { return exists && n === name; },
      async keys() { return exists ? [name] : []; },
      async open() { opened++; exists = true; return cache; },
      async delete(n) { if (n === name) exists = false; return true; }
    },
    self: { registration: { scope, async update() { updates++; } },
      async skipWaiting() { activations++; }, addEventListener(name, fn) { handlers[name] = fn; } },
    async fetch(url) {
      requests.push(url);
      if (denied) throw new Error('offline');
      const p = new URL(url).pathname.slice('/school-games/'.length);
      if (fetchOverride) return fetchOverride(p, bodies[p]);
      return new Response(bodies[p], { status: 200 });
    }
  });
  vm.runInContext(generators.SW_SOURCE('test', files), context);
  function seed(p, body = bodies[p]) {
    exists = true;
    entries.set(scope + p, new Response(body, { headers: { 'x-sg-hash': files[p] } }));
  }
  async function status(repair = false, from = scope, quick = false, id = 9) {
    let result, task;
    handlers.message({ data: { type: 'sg:offline-status', id, repair, quick }, source: { url: from },
      ports: [{ postMessage(value) { result = JSON.parse(JSON.stringify(value)); } }], waitUntil(value) { task = value; } });
    await task;
    return result;
  }
  async function request(p) {
    let response;
    const tasks = [];
    handlers.fetch({ request: { method: 'GET', url: scope + p }, respondWith(value) { response = value; }, waitUntil(value) { tasks.push(value); } });
    const result = await response;
    await Promise.all(tasks);
    return result;
  }
  function install() {
    let task;
    handlers.install({ waitUntil(value) { task = value; } });
    return task;
  }
  return { status, install, seed, request, requests, bodies, entries, scope,
    setDenied(v) { denied = v; }, setFetch(fn) { fetchOverride = fn; },
    setMatch(fn) { matchHook = fn; },
    get matches() { return matches; }, get reads() { return reads; },
    get peakMatches() { return peakMatches; },
    get exists() { return exists; }, get activations() { return activations; },
    get opened() { return opened; }, get updates() { return updates; } };
}

test('failed same-version installation preserves the active cache and later recovers', async () => {
  const w = worker();
  w.seed('index.html');
  w.setDenied(true);
  await assert.rejects(w.install(), /offline/);
  assert.equal(w.exists, true, 'the surviving worker keeps its cache');
  assert.equal(await w.entries.get(w.scope + 'index.html').clone().text(), 'portal');
  assert.equal((await w.status()).count, 1, 'the verified portal remains available offline');
  assert.equal(w.activations, 0, 'an incomplete install never takes over');
  w.setDenied(false);
  await w.install();
  assert.equal((await w.status()).ready, true);
  assert.equal(w.activations, 1);
});

test('failed new installation settles concurrent writes and removes its partial cache', async () => {
  const w = worker();
  let releaseFont, fontStarted, finished = false;
  const started = new Promise(resolve => { fontStarted = resolve; });
  const heldFont = new Promise(resolve => { releaseFont = resolve; });
  w.setFetch(async (p, body) => {
    if (p === 'games/demo/index.html') throw new Error('offline');
    if (p === 'shared/font.woff2') { fontStarted(); await heldFont; }
    return new Response(body);
  });
  const install = w.install().finally(() => { finished = true; });
  const rejected = assert.rejects(install, /offline/);
  await started;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(finished, false, 'cleanup waits for the in-flight writer');
  assert.equal(w.exists, true);
  releaseFont();
  await rejected;
  assert.equal(w.exists, false, 'a new partial cache is removed');
  assert.equal(w.activations, 0);
});

test('offline readiness refuses missing and partial caches without creating them', async () => {
  const w = worker();
  assert.deepEqual(await w.status(), { ready: false, count: 0, total: 3, version: 'test', type: 'sg:offline-status', id: 9 });
  assert.equal(w.opened, 0);
  w.seed('index.html');
  assert.equal((await w.status()).ready, false);
  assert.equal(w.requests.length, 0, 'inspection never downloads without a repair request');
});

test('offline readiness requires valid bodies as well as saved hash headers', async () => {
  const w = worker();
  Object.keys(w.bodies).forEach(p => w.seed(p));
  assert.equal((await w.status()).ready, true);
  w.seed('games/demo/index.html', 'corrupt bytes with the old hash header');
  assert.equal((await w.status()).count, 2);
  const repaired = await w.status(true);
  assert.equal(repaired.ready, true);
  assert.equal(w.requests.length, 1);
  assert.match(w.requests[0], /games\/demo\/index\.html\?sg=/);
});

test('quick checks trust verified labels, still notice eviction, and repair re-reads bodies', async () => {
  const w = worker();
  Object.keys(w.bodies).forEach(p => w.seed(p));
  w.seed('games/demo/index.html', 'corrupt bytes with the old hash header');
  assert.equal((await w.status(false, w.scope, true)).ready, true, 'a quick check reads labels, not bodies');
  assert.equal((await w.status()).count, 2, 'a full check still hashes every body');
  w.entries.delete(w.scope + 'shared/font.woff2');
  const quick = await w.status(false, w.scope, true);
  assert.equal(quick.ready, false);
  assert.equal(quick.count, 2);
  assert.equal(w.requests.length, 0, 'a quick check never downloads');
  assert.equal((await w.status(true, w.scope, true)).ready, true, 'repair ignores quick and re-reads every body');
  assert.equal(w.requests.length, 2);
});

test('a cached body that can no longer be read is replaced with a verified download', async () => {
  const w = worker();
  Object.keys(w.bodies).forEach(p => w.seed(p));
  assert.equal(await (await w.request('index.html')).text(), 'portal');
  assert.equal(w.requests.length, 0, 'readable entries are served from the cache');
  const url = w.scope + 'games/demo/index.html';
  w.entries.set(url, { status: 200, statusText: 'OK', headers: new Headers({ 'x-sg-hash': hash('game') }),
    clone() { return this; }, arrayBuffer() { return Promise.reject(new TypeError('Failed to fetch')); } });
  assert.equal(await (await w.request('games/demo/index.html')).text(), 'game');
  assert.equal(w.requests.length, 1);
  assert.match(w.requests[0], /games\/demo\/index\.html\?sg=/);
  assert.equal(await w.entries.get(url).clone().text(), 'game', 'the verified copy replaces the damaged entry');
});

test('retry repairs an evicted cache and offline retry never claims success', async () => {
  const w = worker();
  w.setDenied(true);
  assert.equal((await w.status(true)).ready, false);
  assert.equal(w.updates, 1);
  w.setDenied(false);
  assert.equal((await w.status(true)).ready, true);
  assert.equal((await w.status()).count, 3);
});

test('only a portal client in this exact deployment can request offline status', async () => {
  const w = worker();
  assert.equal(await w.status(true, 'https://games.test/another/index.html'), undefined);
  assert.equal(await w.status(true, w.scope + 'games/demo/index.html'), undefined);
  assert.equal(w.requests.length, 0);
});

test('simultaneous tab readiness requests share cache reads and keep separate reply IDs', async () => {
  const w = worker();
  Object.keys(w.bodies).forEach(p => w.seed(p));
  const results = await Promise.all([11, 12, 13].map(id => w.status(false, w.scope, true, id)));
  assert.ok(results.every(result => result.ready && result.count === 3));
  assert.deepEqual(results.map(result => result.id), [11, 12, 13]);
  assert.equal(w.opened, 1);
  assert.equal(w.matches, 3, 'each file is read once for the whole burst');
  assert.equal(w.reads, 0, 'routine checks do not re-read file bodies');
  assert.equal(w.requests.length, 0);
  w.entries.delete(w.scope + 'shared/font.woff2');
  assert.equal((await w.status(false, w.scope, true)).ready, false, 'later checks still detect new eviction');
  assert.equal(w.matches, 6, 'results are shared only while a scan is active');
});

test('a full verification satisfies simultaneous full and quick requests', async () => {
  const w = worker();
  Object.keys(w.bodies).forEach(p => w.seed(p));
  w.seed('games/demo/index.html', 'damaged game');
  const results = await Promise.all([w.status(), w.status(), w.status(false, w.scope, true)]);
  assert.ok(results.every(result => !result.ready && result.count === 2));
  assert.equal(w.matches, 3);
  assert.equal(w.reads, 3);
});

test('queued repairs upgrade a quick check once and preserve full integrity verification', async () => {
  const w = worker();
  Object.keys(w.bodies).forEach(p => w.seed(p));
  w.seed('games/demo/index.html', 'damaged game');
  const results = await Promise.all([
    w.status(false, w.scope, true), w.status(true), w.status(true), w.status(true)
  ]);
  assert.ok(results.every(result => result.ready));
  assert.equal(w.opened, 2, 'one quick scan followed by one shared repair');
  assert.equal(w.matches, 6);
  assert.equal(w.reads, 3);
  assert.equal(w.requests.length, 1, 'the damaged body is downloaded once');
  assert.ok(w.peakMatches <= 4, 'disk-read concurrency stays bounded');
  assert.equal(await w.entries.get(w.scope + 'games/demo/index.html').clone().text(), 'game');
});

test('a failing scan settles outstanding reads before a queued repair recovers', async () => {
  const w = worker();
  Object.keys(w.bodies).forEach(p => w.seed(p));
  let release, fail = true, finished = false;
  const held = new Promise(resolve => { release = resolve; });
  w.setMatch(async url => {
    if (url.endsWith('index.html') && fail) { fail = false; throw new Error('disk read failed'); }
    await held;
  });
  const first = w.status(false, w.scope, true).then(result => { finished = true; return result; });
  const repair = w.status(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(finished, false, 'the failed request waits for sibling disk reads');
  assert.equal(w.opened, 1, 'repair has not overlapped the unfinished scan');
  release();
  assert.equal((await first).ready, false);
  assert.equal((await repair).ready, true);
  assert.equal(w.opened, 2);
  assert.ok(w.peakMatches <= 4);
  assert.equal((await w.status(false, w.scope, true)).ready, true, 'the lock is released after recovery');
});

test('two-phase fresh install verifies CORE only, trickles Tier-2 thumbs first in activate, and broadcasts sg:offline-synced', async () => {
  const scope = 'https://games.test/school-games/';
  const bodies = {
    'index.html': 'portal',
    'shared/font.woff2': 'font',
    'games/core-game/index.html': 'core',
    'games/tier2-a/index.html': 't2a',
    'games/tier2-a/thumb.svg': '<svg/>',
    'games/tier2-b/index.html': 't2b',
    'games/tier2-b/thumb.svg': '<svg/>'
  };
  const files = Object.fromEntries(Object.entries(bodies).map(([p, b]) => [p, hash(b)]));
  const core = ['index.html', 'shared/font.woff2', 'games/core-game/index.html'];
  const name = 'sg-v2-' + encodeURIComponent(scope) + '|v1';
  const cacheMap = new Map();
  const handlers = {}, fetched = [], broadcasts = [];
  let holdThumb, releaseThumb;
  const thumbStarted = new Promise(resolve => { holdThumb = resolve; });
  const thumbGate = new Promise(resolve => { releaseThumb = resolve; });
  const makeCache = () => {
    const entries = new Map();
    return {
      entries,
      async match(url) { return entries.get(String(url))?.clone(); },
      async put(url, res) { entries.set(String(url), res.clone()); },
      async keys() { return [...entries.keys()].map(url => ({ url })); },
      async delete(url) { return entries.delete(String(url)); }
    };
  };
  const context = vm.createContext({
    URL, Response, Headers, Uint8Array, crypto: crypto.webcrypto,
    location: { origin: 'https://games.test' },
    caches: {
      async has(n) { return cacheMap.has(n); },
      async keys() { return [...cacheMap.keys()]; },
      async open(n) { if (!cacheMap.has(n)) cacheMap.set(n, makeCache()); return cacheMap.get(n); },
      async delete(n) { return cacheMap.delete(n); }
    },
    self: {
      registration: { scope, async update() {} },
      clients: {
        async claim() {},
        async matchAll() { return [{ postMessage(msg) { broadcasts.push(JSON.parse(JSON.stringify(msg))); } }]; }
      },
      async skipWaiting() {},
      addEventListener(type, fn) { handlers[type] = fn; }
    },
    async fetch(url) {
      const p = new URL(url).pathname.slice('/school-games/'.length);
      fetched.push(p);
      if (p === 'games/tier2-a/thumb.svg') { holdThumb(); await thumbGate; }
      return new Response(bodies[p], { status: 200 });
    }
  });
  vm.runInContext(generators.SW_SOURCE('v1', files, core), context);
  const status = async () => {
    let result, task;
    handlers.message({ data: { type: 'sg:offline-status', id: 1, repair: false, quick: true }, source: { url: scope },
      ports: [{ postMessage(v) { result = JSON.parse(JSON.stringify(v)); } }], waitUntil(v) { task = v; } });
    await task;
    return result;
  };
  // Fresh install downloads CORE only (3 files), not the 4 Tier-2 files.
  let installTask;
  handlers.install({ waitUntil(v) { installTask = v; } });
  await installTask;
  assert.deepEqual([...fetched].sort(), [...core].sort(), 'fresh install fetches CORE only');
  assert.equal(cacheMap.get(name).entries.size, 3);
  assert.equal((await status()).ready, false, 'never reports ready before all FILES are cached');

  // Activate claims immediately and starts Phase-2 trickle prioritizing thumb.svg before game HTML.
  let activateTask;
  handlers.activate({ waitUntil(v) { activateTask = v; } });
  await activateTask;
  await thumbStarted;
  const mid = await status();
  assert.equal(mid.ready, false);
  assert.equal(mid.syncing, true, 'reports syncing:true while Phase-2 background trickle runs');
  assert.equal(broadcasts.length, 0);
  releaseThumb();
  await context.bgSyncing;
  assert.equal(cacheMap.get(name).entries.size, 7);
  assert.deepEqual(broadcasts, [{ type: 'sg:offline-synced', version: 'v1' }]);
  const done = await status();
  assert.equal(done.ready, true);
  assert.equal(done.count, 7);
  assert.equal(done.syncing, undefined);
  const tier2Order = fetched.slice(3);
  assert.ok(tier2Order.indexOf('games/tier2-a/thumb.svg') < tier2Order.indexOf('games/tier2-b/index.html'), 'Phase-2 prioritizes Tier-2 thumbs first');

  // Upgrades (olds.length > 0) remain strictly atomic across ALL FILES in install.
  const upgraded = vm.createContext({
    ...context,
    self: { ...context.self, addEventListener(type, fn) { handlers['v2_' + type] = fn; } },
    async fetch(url) {
      const p = new URL(url).pathname.slice('/school-games/'.length);
      if (p === 'games/tier2-b/index.html') return new Response('corrupt stale bytes', { status: 200 });
      return new Response(bodies[p], { status: 200 });
    }
  });
  const v2Files = { ...files, 'games/tier2-b/index.html': hash('new-t2b') };
  vm.runInContext(generators.SW_SOURCE('v2', v2Files, core), upgraded);
  let v2Install;
  handlers.v2_install({ waitUntil(v) { v2Install = v; } });
  await assert.rejects(v2Install, /stale copy/, 'upgrade still verifies Tier-2 files atomically in install');
  assert.equal(cacheMap.has('sg-v2-' + encodeURIComponent(scope) + '|v2'), false, 'failed upgrade removes its partial cache');
  assert.equal(cacheMap.get(name).entries.size, 7, 'previous complete cache survives untouched');
});

test('SW_SOURCE deduplicates OWN_FILES and repairCache yields during active foreground misses', async () => {
  const scope = 'https://games.test/school-games/';
  const bodies = {
    'index.html': 'portal',
    'games/a/index.html': 'game-a',
    'games/b/index.html': 'game-b',
    'games/c/index.html': 'game-c'
  };
  const files = Object.fromEntries(Object.entries(bodies).map(([p, b]) => [p, hash(b)]));
  const src = generators.SW_SOURCE('v1', files);
  assert.match(src, /var OWN_FILES = Object\.keys\(FILES\);/, 'normal SW_SOURCE deduplicates OWN_FILES');
  assert.doesNotMatch(src, /var OWN_FILES = \[/, 'does not re-serialize path array');

  const name = 'sg-v2-' + encodeURIComponent(scope) + '|v1';
  const entries = new Map(), handlers = {}, order = [];
  let holdFg, releaseFg, fgStarted;
  const fgGate = new Promise(r => { releaseFg = r; });
  const fgReady = new Promise(r => { fgStarted = r; });
  const cache = {
    async match(url) { return entries.get(String(url))?.clone(); },
    async put(url, res) { entries.set(String(url), res.clone()); }
  };
  const context = vm.createContext({
    URL, Response, Headers, Uint8Array, crypto: crypto.webcrypto,
    location: { origin: 'https://games.test' },
    caches: {
      async has(n) { return n === name; },
      async keys() { return [name]; },
      async open() { return cache; },
      async delete() { return true; }
    },
    self: { registration: { scope, async update() {} }, async skipWaiting() {}, addEventListener(t, fn) { handlers[t] = fn; } },
    async fetch(url) {
      const p = new URL(url).pathname.slice('/school-games/'.length);
      order.push(p);
      if (p === 'games/b/index.html' && !holdFg) { holdFg = true; fgStarted(); await fgGate; }
      return new Response(bodies[p], { status: 200 });
    }
  });
  vm.runInContext(src, context);
  // Seed index.html only; trigger miss on games/a to start repairCache, then hold foreground miss on games/b.
  entries.set(scope + 'index.html', new Response(bodies['index.html'], { headers: { 'x-sg-hash': files['index.html'] } }));
  const tasks = [];
  let fgB;
  handlers.fetch({ request: { method: 'GET', url: scope + 'games/b/index.html' }, respondWith(v) { fgB = v; }, waitUntil(v) { tasks.push(v); } });
  await fgReady;
  // Start repairCache directly while activeMisses > 0: it must wait until games/b finishes before fetching games/a or c.
  const repairP = context.repairCache(cache);
  await new Promise(r => setImmediate(r));
  await new Promise(r => setImmediate(r));
  assert.deepEqual(order, ['games/b/index.html'], 'repairCache yields while foreground miss is active');
  releaseFg();
  await fgB;
  await Promise.all([repairP, ...tasks]);
  assert.equal(entries.size, 4, 'all missing entries repaired once foreground clears');
});

