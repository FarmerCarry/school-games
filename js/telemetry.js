/*
 * Anonymous play statistics sender (docs/TELEMETRY.md, docs/ARCHITECTURE.md "Play
 * statistics"). The ONLY file of the site that may use the network. Plain script, loaded
 * before js/site.js, which calls the window.SGTelemetry hooks: open(slug, firstRender),
 * tag(slug, source), mount(win), ready(slug, loadMs), fail(kind, sub), gone(), close(),
 * msg(win, data), fav(slug, hearted) and active().
 *
 * Active only when the fast build set window.SG_TELEMETRY.url to an https:// address,
 * the page is neither a downloaded folder (file:) nor served from this computer
 * (localhost, 127.0.0.1, [::1]; tests opt in with allowLocal), the browser sends no
 * Global Privacy Control, and no teacher stopped statistics or sharing on this PC with
 * an earlier version of the site (sg:site:statsmeta off, or tm false). Otherwise it does
 * nothing at all: no timers, no requests, nothing written, and games are told
 * telemetry: false.
 *
 * Sent (wire version 3, without any field about a child): the events of the contract,
 * timed in whole seconds since the session started, each game visit and round numbered in
 * its session; a random session id per page load; a random code for this PC
 * (localStorage sg:site:rid, made and written only while active); the build, the device's
 * rough size (cores, memory, screen width), the PC's time zone name and, with each request,
 * the whole seconds since its session started. There are no players: every session is
 * anonymous, and several children share a PC. Never names, accounts, profiles, ages or
 * age bands, levels or XP, anything typed, error text, the user agent, or a date or time
 * of day. Round events come only from sg:telemetry v2 of the current game frame (or one
 * removed under 2 s ago), checked field by field.
 *
 * Delivery: events wait in memory; batches of at most 200 events and 32 KB go when a game
 * closes, 60 s after the first waiting event (or what the server last asked for in
 * X-Batch-Every, 20 to 600 s), and when the page is hidden, each by fetch without cookies,
 * with keepalive while the bodies in flight fit in 60 KB. A batch leaves the queue only on
 * the server's answer, never because it was handed to fetch. Unsent batches wait in
 * localStorage sg:site:tm:anon:<hash of the address>, so another copy of the site on this
 * origin that sends elsewhere never sends them (oldest first, at most 128 KB and 7 days).
 * The queues of builds that had player profiles (sg:site:tm:q:, sg:site:tm:q3:) hold
 * children's codes and ages: this build never sends them and removes them, with their
 * sharing note, once active. Only the server's 204, or a 4xx other than 429, is final;
 * any other answer, a redirect (a school filter or captive portal), 429, 5xx and network
 * errors back off 20, 40, 80, 160, 300 s; a request with no answer after a minute is sent
 * again. Every storage call is guarded, nothing is logged, every promise is caught and no
 * call into this file throws.
 */
(function () {
  'use strict';

  var TM = 'sg:site:tm:', Q = TM + 'anon:', NAV_TAG = TM + 'nav', RID = 'sg:site:rid', PLAYS = 'sg:site:plays', MAX_PLAYS = 1e6;
  var cfg = window.SG_TELEMETRY, url = cfg && cfg.url, doc = document, nav = navigator, perf = performance;
  var isArr = Array.isArray, min = Math.min, floor = Math.floor, str = JSON.stringify;
  var ID = /^(?!.*\d{3})[A-Za-z][\w:.-]{0,23}$/, SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/, BACK = [20, 40, 80, 160, 300];
  var ERR_SUB = /^(?:webgl|script|reject|boot|timeout|load|other)$/;
  var TM_SRC = { featured: 1, catalog: 1, recent: 1, favorites: 1, category: 1, quick: 1, related: 1, starter: 1 };
  // The caps of a round's counters (rx): wall ms, inputs, idle lapses, pauses, the sum and
  // number of reaction times, and the DDA level in thousandths (-1: none).
  var RX = [108e5, 1e5, 1e4, 1e4, 1e9, 1e5, 1000];
  var ready = false;
  function local(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  try {
    var meta = null;
    try { meta = JSON.parse(local('sg:site:statsmeta')); } catch (e) { /* no earlier choice */ }
    var optOut = nav.globalPrivacyControl === true || !!(meta && (meta.off || meta.tm === false));
    if (optOut && local(PLAYS) !== null) {
      try { localStorage.removeItem(PLAYS); } catch (e) { /* blocked storage */ }
    }
    ready = typeof url == 'string' && url.length <= 200 && /^https:\/\/[\w\-.~:/?#[\]@!$&()*+,;=%]+$/.test(url) &&
      location.protocol != 'file:' && !optOut &&
      (cfg.allowLocal === true || !/^(?:(?:.+\.)?localhost|127(?:\.\d+){3}|\[::1\])$/i.test(location.hostname));
    if (ready) {
      // The queue belongs to this address: a copy of the site elsewhere on this origin,
      // built with another address, never sends (or drops) these batches.
      for (var h = 0, i = 0; i < url.length; i++) h = h * 31 + url.charCodeAt(i) | 0;
      Q += (h >>> 0).toString(36);
    }
  } catch (e) { ready = false; }

  var sess, game = 0, cur = 0, gone = [], closing = [], pend = [], mine = Object.create(null);
  var hand = Object.create(null), tag = 0, timer = 0, timerAt = 0, busy = 0, busyAt = 0, fly = 0, fails = 0, retryAt = 0, mq = [], temp = false, every = 60, qRaw = null, qCache = null;
  var pw = {
    lcp: -1, lcpDone: 0, inp: -1, cls: 0, cw: 0, cw0: -1, cw1: -1, clsOk: 0, fcp: -1,
    hid: doc.visibilityState === 'hidden' ? 0 : 1 / 0,
    hAt: doc.visibilityState === 'hidden' ? 0 : -1, hSpan: [],
    top: [], ic: 0, imap: Object.create(null), rids: [],
    n: 0, last: '', obs: []
  };

  function now() { return Date.now(); }
  function safe(fn) {
    return function (a, b) { try { return fn(a, b); } catch (e) { /* statistics never break the portal */ } };
  }
  // A whole number 0..top, or undefined for anything that is not a finite number >= 0.
  function count(v, top) { return typeof v == 'number' && v >= 0 && v < 1 / 0 ? min(Math.round(v), top) : undefined; }
  // Exactly n counts, or undefined.
  function hist(a, n, top) {
    if (!isArr(a) || a.length !== n) return;
    for (var out = [], i = 0, v; i < n; i++) { if ((v = count(a[i], top)) === undefined) return; out.push(v); }
    return out;
  }
  function add(t, a) { if (a) for (var i = 0; i < t.length; i++) t[i] += a[i]; }
  function sum(a) { for (var s = 0, i = 0; i < a.length; i++) s += a[i]; return s; }
  function capped(a, top) { return a.map(function (v) { return min(v, top); }); }
  function zeros(n) { for (var a = []; n--;) a.push(0); return a; }
  function okId(v) { return typeof v == 'string' && ID.test(v) && !(v in Object.prototype); }
  function tier(v) { return typeof v == 'number' && v >= 0 && v <= 9 && v % 1 === 0; }
  // The largest bucket at or below v (the smallest one when v is unknown).
  function bucket(v, list) { for (var i = list.length - 1; i > 0 && !(v >= list[i]); i--); return list[i]; }
  function hex(n) {
    var a = new Uint8Array(n / 2), s = '', i;
    try { crypto.getRandomValues(a); } catch (e) { for (i = 0; i < a.length; i++) a[i] = Math.random() * 256; }
    for (i = 0; i < a.length; i++) s += (a[i] + 256).toString(16).slice(1);
    return s;
  }
  function sec(s) { return min(floor((perf.now() - s.t0) / 1000), 604800); }
  function faved(slug) { try { var a = JSON.parse(local('sg:site:favs')); return isArr(a) && a.indexOf(slug) >= 0 ? 1 : 0; } catch (e) { return 0; } }
  function gfxLight() { var v = local('sg:site:gfx-light'); return v === '1' || v === 'true' || v === '"1"' ? 1 : 0; }
  function pwInHidden(e) {
    var st = e.startTime, dur = e.duration;
    if (typeof st !== 'number' || !(st >= 0)) return doc.visibilityState === 'hidden' || pw.hAt >= 0;
    var end = st + (typeof dur === 'number' && dur > 0 ? dur : 0);
    if (pw.hAt >= 0) { if (end >= pw.hAt) return true; }
    else if (doc.visibilityState === 'hidden') return true;
    for (var i = 0; i < pw.hSpan.length; i++) {
      var sp = pw.hSpan[i];
      if (st < sp[1] && end >= sp[0]) return true;
    }
    return false;
  }
  function pwRecordInp(id, v) {
    var rec = pw.imap[id];
    if (rec) {
      if (v > rec.d) rec.d = v;
    } else {
      pw.ic++;
      rec = { id: id, d: v };
      pw.imap[id] = rec;
      pw.rids.push(id);
      if (pw.rids.length > 64) {
        var old = pw.rids.shift();
        if (pw.top.indexOf(pw.imap[old]) < 0) delete pw.imap[old];
      }
    }
    var top = pw.top;
    if (top.indexOf(rec) < 0 && (top.length < 10 || v > top[top.length - 1].d)) top.push(rec);
    top.sort(function (a, b) { return b.d - a.d; });
    if (top.length > 10) {
      var drop = top.pop();
      if (pw.rids.indexOf(drop.id) < 0) delete pw.imap[drop.id];
    }
    if (top.length) pw.inp = top[min(top.length - 1, floor(pw.ic / 50))].d;
  }
  function pwTake(type, list) {
    for (var i = 0; i < list.length; i++) {
      var e = list[i], v;
      if (type === 'largest-contentful-paint') {
        if (!pw.lcpDone && pw.hid > 0 && e.startTime < pw.hid && (v = count(e.startTime, 6e4)) !== undefined) pw.lcp = v;
      } else if (type === 'paint') {
        if (e.name === 'first-contentful-paint' && pw.hid > 0 && e.startTime < pw.hid && (v = count(e.startTime, 6e4)) !== undefined) pw.fcp = v;
      } else if (type === 'layout-shift') {
        if (!e.hadRecentInput && typeof e.value == 'number' && e.value >= 0 && e.value < 1 / 0) {
          var st = typeof e.startTime == 'number' && e.startTime >= 0 ? e.startTime : 0;
          if (pw.cw0 < 0 || st - pw.cw1 > 1000 || st - pw.cw0 > 5000) { pw.cw0 = st; pw.cw = 0; }
          pw.cw1 = st;
          pw.cw += e.value;
          if (pw.cw > pw.cls) pw.cls = pw.cw;
        }
      } else if ((type === 'first-input' || e.interactionId > 0) && (v = count(e.duration, 6e4)) !== undefined) {
        if (!pwInHidden(e)) pwRecordInp(e.interactionId > 0 ? e.interactionId : -1, v);
      }
    }
  }
  function pwObserve() {
    if (typeof PerformanceObserver != 'function') return;
    var sup = PerformanceObserver.supportedEntryTypes;
    function addObs(opts) {
      var t = opts.type;
      if (sup && sup.indexOf(t) < 0) return false;
      try {
        var po = new PerformanceObserver(safe(function (list) { pwTake(t, list.getEntries()); }));
        po.observe(opts);
        pw.obs.push([t, po]);
        return true;
      } catch (e) { return false; }
    }
    addObs({ type: 'largest-contentful-paint', buffered: true });
    if (addObs({ type: 'layout-shift', buffered: true })) pw.clsOk = 1;
    addObs({ type: 'paint', buffered: true });
    addObs({ type: 'event', buffered: true, durationThreshold: 40 });
    addObs({ type: 'first-input', buffered: true });
  }
  function pwStopLcp() {
    if (pw.lcpDone) return;
    var keep = [];
    for (var i = 0; i < pw.obs.length; i++) {
      var item = pw.obs[i];
      if (item[0] === 'largest-contentful-paint') {
        try { pwTake(item[0], item[1].takeRecords()); } catch (e) { /* ignore */ }
        try { item[1].disconnect(); } catch (e) { /* ignore */ }
      } else keep.push(item);
    }
    pw.obs = keep;
    pw.lcpDone = 1;
  }
  function pwStop() {
    pw.lcpDone = 1;
    for (var i = 0; i < pw.obs.length; i++) {
      try { pw.obs[i][1].disconnect(); } catch (e) { /* ignore */ }
    }
    pw.obs = [];
  }
  // Portal Core Web Vitals + light-mode flag: up to twice during the session plus one
  // final flush on pagehide if metrics grew or light mode changed, riding in normal batches.
  function pwFlush(force, final) {
    if (!sess || sess.x >= 2 || pw.n >= (final ? 3 : 2)) { if (final) pwStop(); return; }
    if (!force && !sess.ev.length) return;
    for (var i = 0; i < pw.obs.length; i++) {
      try { pwTake(pw.obs[i][0], pw.obs[i][1].takeRecords()); } catch (e) { /* ignore */ }
    }
    if (final) pwStop();
    if (pw.fcp < 0) {
      try { pwTake('paint', perf.getEntriesByType('paint')); } catch (e) { /* ignore */ }
    }
    var light = gfxLight();
    var cls = pw.clsOk ? min(Math.round(pw.cls * 1000), 1e4) : -1;
    if (pw.lcp < 0 && pw.inp < 0 && pw.fcp < 0 && !(cls > 0) && !light) return;
    var key = pw.lcp + ',' + pw.inp + ',' + cls + ',' + pw.fcp + ',' + light;
    if (key === pw.last) return;
    pw.last = key;
    pw.n++;
    if (!sess.at) { sess.at = now(); pend.push(sess); }
    sess.ev.push(['pw', sec(sess), pw.lcp, pw.inp, cls, pw.fcp, light]);
  }
  var KNOWN = Object.create(null), hasCatalog = false;
  if (isArr(window.GAMES)) {
    window.GAMES.forEach(function (g) {
      if (g && typeof g.slug == 'string' && g.slug.length <= 40 && SLUG.test(g.slug) && !(g.slug in Object.prototype)) {
        KNOWN[g.slug] = 1;
        hasCatalog = true;
      }
    });
  }
  function knownSlug(s) {
    return hasCatalog ? !!KNOWN[s] : (typeof s == 'string' && s.length <= 40 && SLUG.test(s) && !(s in Object.prototype));
  }
  // Per-PC anonymous visit counter (sg:site:plays): returns prior opens of slug on this PC
  // (0 when unseen or storage is blocked) and increments it, bounded to known catalog slugs.
  function playsBefore(slug) {
    var map = Object.create(null), raw = local(PLAYS), parsed = null, n = 0;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    if (parsed && typeof parsed == 'object' && !isArr(parsed)) {
      Object.keys(parsed).forEach(function (k) {
        if (knownSlug(k) && typeof parsed[k] == 'number' && parsed[k] >= 0 && parsed[k] < 1 / 0) {
          map[k] = min(floor(parsed[k]), MAX_PLAYS);
        }
      });
    }
    n = map[slug] || 0;
    if (knownSlug(slug)) {
      map[slug] = min(n + 1, MAX_PLAYS);
      try { localStorage.setItem(PLAYS, str(map)); } catch (e) { /* blocked storage falls back silently */ }
    }
    return n;
  }

  /* --------------------------------------------------------------- PC code */
  // sg:site:rid = { v: 1, pc: this PC's code, 12 random hex }. Builds with player profiles
  // kept a code per profile beside it (k, l, g): those go, the PC's code stays. Written only
  // while active, and read again before the write. '' when storage fails: the session then
  // has no PC code, never one that lives only in this page.
  function pc() {
    var raw = local(RID), r, code = '';
    try { r = JSON.parse(raw); } catch (e) { r = 0; }
    if (r && r.v === 1 && typeof r.pc == 'string' && /^[0-9a-f]{12}$/.test(r.pc)) code = r.pc;
    r = str({ v: 1, pc: code || hex(12) });
    try { if (r !== raw) localStorage.setItem(RID, r); } catch (e) { return code; }
    return JSON.parse(r).pc;
  }
  // The queues and the sharing note of builds that had player profiles: their batches name
  // children and their ages, so they are never sent.
  function forget() {
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (k === TM + 'on' || k.indexOf(TM + 'q:') === 0 || k.indexOf(TM + 'q3:') === 0) localStorage.removeItem(k);
      });
    } catch (e) { /* nothing to forget */ }
  }

  /* ------------------------------------------------------------ events */
  // An event timed from its session's start. The first waiting one sets the timed send.
  function rec(s, ev) {
    ev.splice(1, 0, sec(s));
    s.ev.push(ev);
    if (!s.at) { s.at = now(); pend.push(s); }
    arm(every * 1000);
  }
  // The one session of this page: it starts at load and ends when the page is unloaded.
  function begin() {
    var s = sess = { s: hex(12), t0: perf.now(), w0: now(), e: 0, o: 0, x: 0, vn: 0, n: {}, ev: [], at: 0, p: '' };
    mine[s.s] = s.t0;
    forget();
    s.p = pc();
    rec(s, ['ss']);
  }
  // A session ends once its games have closed: 'se' is always its last event.
  function end(s) { s.x = 1; if (!s.o) finish(s); }
  function finish(s) { s.x = 2; rec(s, ['se', min(s.e, 864e5), 'u']); }

  /* ------------------------------------------------------------- games */
  function pull(quit) {
    try {
      var f = cur, r = f && f.w && f.w.Kit && f.w.Kit._flush && f.w.Kit._flush(quit);
      if (isArr(r)) {
        f.sk = (f.sk || 0) + r[0].length;
        r[0].concat(r[1]).forEach(function (d) { ingest(f, d); });
        return true;
      }
    } catch (e) { /* gone */ }
    return false;
  }
  // The frame of the open game was removed: drain any pending round/frame data
  // synchronously before moving it to gone (where an unsynced window may still send for 2 s).
  function remove(noGoneOnSync) {
    var f = cur;
    if (!f) return false;
    var synced = pull(1);
    cur = 0;
    if (synced && noGoneOnSync) return true;
    gone.push(f);
    setTimeout(function () { gone = gone.filter(function (x) { return x !== f; }); }, 2000);
    return synced;
  }
  // The child left the game: settle immediately if Kit._flush drained synchronously;
  // otherwise wait up to 1 s for the removed frame's final postMessage.
  function close(leaving) {
    var v = game, hadFrame = !!cur, synced = remove(true);
    if (!v) return;
    game = 0;
    closing.push(v);
    if (!hadFrame || synced) settle(v, leaving);
    else setTimeout(safe(function () { settle(v); }), 1000);
  }
  function settle(v, leaving) {
    var s = v.s, i = closing.indexOf(v);
    if (i < 0) return;
    closing.splice(i, 1);
    rec(s, ['gx', v.n, v.g, min(v.e, 216e5), capped(v.il, 1e5), capped(v.f, 1e7)]);
    if (!--s.o && s.x == 1) finish(s);
    if (!leaving) send();
  }
  // sg:telemetry v2 round events, checked field by field; anything else is dropped. A
  // round is numbered in its visit: its end takes the number of the open round with
  // the same id, else a new one. rx (the counters of the round that ends next, possibly
  // a message before its 're') becomes that end's x; null when the game sent none.
  function round(v, x) {
    var s = v.s, k = isArr(x) && x[0], key, n, ms, score, hits, misses, rt, r;
    if (k === 'rs' && x.length === 3 && okId(x[1]) && tier(x[2])) {
      key = v.g + ' ' + x[1];
      n = s.n[key] || 0;
      s.n[key] = n + 1;
      v.open = { k: v.k = min(v.k + 1, 99999), id: x[1] };
      rec(s, ['rs', v.n, v.k, v.g, x[1], x[2], min(n, 9999)]);
    } else if (k === 'rx') {
      r = x.length === 8 && RX.map(function (top, i) { return i > 5 && x[7] === -1 ? -1 : count(x[i + 1], top); });
      v.rx = r && r.indexOf(undefined) < 0 ? r : null;
    } else if (k === 're') {
      r = v.rx;
      v.rx = null;
      if (x.length === 9 && typeof x[1] == 'string' && /^[wldeq]$/.test(x[1]) && okId(x[2]) && tier(x[5]) &&
        (ms = count(x[3], 108e5)) !== undefined && (score = x[4] === -1 ? -1 : count(x[4], 1e9)) !== undefined &&
        (hits = count(x[6], 1e5)) !== undefined && (misses = count(x[7], 1e5)) !== undefined && (rt = hist(x[8], 6, 1e5))) {
        n = v.open && v.open.id === x[2] ? v.open.k : (v.k = min(v.k + 1, 99999));
        v.open = null;
        rec(s, ['re', v.n, n, v.g, x[1], x[2], ms, score, x[5], hits, misses, rt, r || null]);
      }
    } else if (k === 'tu' && x.length === 2) {
      // A first-time tutorial's start or end, at most once per visit and step.
      var b = x[1] === 's' ? 1 : x[1] === 'd' ? 2 : 0;
      if (b & ~v.tu) { v.tu |= b; rec(s, ['tu', v.n, v.g, x[1]]); }
    }
  }

  /* ---------------------------------------------------------- delivery */
  // The unsent batches, oldest first: whole entries only, at most 7 days old, at most
  // 128 KB together. Memory holds them when storage fails; raw-string cache avoids
  // repeated JSON.parse/stringify passes across flush/send/ack cycles.
  function okEntry(x, cutoff) {
    var e = x && x.e;
    return !!e && x.t > cutoff && e.v === 3 && typeof e.b == 'string' && /^[0-9a-f]{16}$/.test(e.b) && isArr(e.ev);
  }
  function load() {
    var cutoff = now() - 6048e5, q;
    if (temp) {
      q = mq.filter(function (x) { return okEntry(x, cutoff); });
      return str(q).length > 131072 ? fit(q) : q;
    }
    var raw = null;
    try { raw = localStorage.getItem(Q); } catch (e) {
      q = mq.filter(function (x) { return okEntry(x, cutoff); });
      return str(q).length > 131072 ? fit(q) : q;
    }
    if (!raw) { qRaw = null; qCache = []; return []; }
    if (raw === qRaw && qCache) {
      var fresh = qCache.filter(function (x) { return x.t > cutoff; });
      if (fresh.length !== qCache.length) qCache = fresh;
      return fresh.slice();
    }
    try { q = JSON.parse(raw); } catch (e) { q = mq; }
    q = (isArr(q) ? q : []).filter(function (x) { return okEntry(x, cutoff); });
    if (raw.length > 131072) q = fit(q);
    qRaw = raw;
    qCache = q;
    return q.slice();
  }
  // The oldest batches go first when the queue passes 128 KB.
  function fit(q) {
    var sizes = q.map(function (x) { return str(x).length + 1; }), total = 1;
    sizes.forEach(function (n) { total += n; });
    while (total > 131072) { total -= sizes.shift(); q.shift(); }
    return q;
  }
  function save(q) {
    var s = q.length ? str(q) : '';
    if (s.length > 131072) { q = fit(q); s = q.length ? str(q) : ''; }
    mq = q;
    try {
      if (q.length) localStorage.setItem(Q, s); else localStorage.removeItem(Q);
      qRaw = q.length ? s : null;
      qCache = q.slice();
      temp = false;
    } catch (e) { qRaw = null; qCache = null; temp = true; }
  }
  function without(b) { save(load().filter(function (x) { return x.e.b !== b; })); }
  function envelope(s) {
    var k = window.SG_OFFLINE_VERSION, m = 'web', z = '';
    try { if (matchMedia('(display-mode: standalone)').matches) m = 'app'; } catch (e) { /* web */ }
    try { z = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* no zone */ }
    return { v: 3, b: hex(16), s: s.s, k: typeof k == 'string' && /^[0-9a-f]{16}$/.test(k) ? k : 'src', m: m,
      d: [bucket(nav.hardwareConcurrency, [1, 2, 4, 8, 16]), bucket(nav.deviceMemory, [0, 1, 2, 4, 8]), bucket(screen.width, [1366, 1600, 1920, 2560])],
      p: s.p, z: typeof z == 'string' && z.length <= 40 ? z : '', ev: [] };
  }
  // Waiting events become batches of at most 200 events and 32 KB (with room for w),
  // queued with their session's start until sent. First, the engaged time and
  // cumulative latency/frame histograms so far of each game still open (optional
  // trailing [il, f] when non-zero, matching gx field order).
  function seal(force) {
    var out = [], tNow = now();
    [game].concat(closing).forEach(function (v) {
      if (!v) return;
      var sf = sum(v.f), sil = sum(v.il);
      var dirty = v.e !== v.pe || sf !== v.pf || sil !== v.pil;
      var due = v.gpAt && tNow - v.gpAt >= every * 1000 - 50;
      if (!dirty || (!force && !v.s.ev.length && !due)) return;
      v.pe = v.e; v.pf = sf; v.pil = sil; v.gpAt = 0;
      var ev = ['gp', sec(v.s), v.n, v.g, min(v.e, 216e5)];
      if (sf || sil) ev.push(capped(v.il, 1e5), capped(v.f, 1e7));
      if (!v.s.at) { v.s.at = tNow; pend.push(v.s); }
      v.s.ev.push(ev);
    });
    pwFlush(force);
    pend.forEach(function (s) {
      var b, size = 0;
      s.ev.forEach(function (x) {
        var n = str(x).length + 1;
        if (!b || b.ev.length >= 200 || size + n > 32768) { b = envelope(s); out.push({ t: s.at, w0: s.w0, e: b }); size = str(b).length + 11; }
        b.ev.push(x);
        size += n;
      });
      s.ev = [];
      s.at = 0;
    });
    pend = [];
    if (out.length) save(load().concat(out));
  }
  // One timer, only while something waits; an earlier deadline wins.
  function arm(ms) {
    var at = now() + ms;
    if (timer && timerAt <= at) return;
    clearTimeout(timer);
    timerAt = at;
    timer = setTimeout(safe(send), ms);
  }
  // The request body, with w: its session's age in whole seconds at this send, by this
  // page's performance.now() (which a corrected PC clock does not move) when the session
  // began on this page, else from the queued start; never less than its last event's
  // time. A retry therefore carries a larger w.
  function body(x) {
    var e = x.e, t = mine[e.s], m = 0, w;
    e.ev.forEach(function (ev) { if (ev && ev[1] > m) m = ev[1]; });
    w = floor((t === undefined ? now() - x.w0 : perf.now() - t) / 1000);
    return str(e).slice(0, -1) + ',"w":' + min(w > m ? w : m, 691200) + '}';
  }
  // One POST, never with cookies or redirects: a filter or captive portal that redirects
  // the request makes it a network failure. keepalive lets it outlive the page, but the
  // browser refuses keepalive bodies beyond 64 KB in flight together: ours stay within 60 KB.
  function room(json) { return fly + json.length <= 6e4; }
  function post(json) {
    var n = room(json) ? json.length : 0, p = fetch(url, { method: 'POST', body: json, headers: { 'Content-Type': 'text/plain' },
      credentials: 'omit', mode: 'cors', redirect: 'error', keepalive: n > 0 });
    fly += n;
    p.then(free, free);
    function free() { fly -= n; }
    return p;
  }
  // A batch a hidden page handed to fetch in the last minute, still waiting for its answer.
  function handed(b) { return hand[b] > now() - 6e4; }
  // Sends the oldest batch not already on its way; the next one follows its answer.
  function send() {
    clearTimeout(timer);
    timer = 0;
    seal();
    var x, b, wait = 0;
    load().some(function (y) {
      if (!handed(y.e.b)) return x = y;
      wait = wait || hand[y.e.b] + 6e4 - now();
    });
    if (!x) {
      if (!wait && game && game.gpAt) wait = Math.max(0, game.gpAt + every * 1000 - now());
      return wait && arm(wait);
    }
    // A request with no answer after a minute no longer holds the queue back: its batch
    // goes again (the server keeps it once), with no new event needed to wake the sender.
    if (busy && now() - busyAt < 6e4) return arm(busyAt + 6e4 - now());
    if (retryAt > now()) return arm(retryAt - now());
    b = x.e.b;
    post(body(x)).then(safe(function (r) { done(b, r.status, r.headers.get('X-Batch-Every')); }), safe(function () { done(b, 0); }));
    busy = b;
    busyAt = now();
    arm(6e4);
  }
  // The server's 204 is delivered and a 4xx other than 429 is malformed: both are final.
  // Any other answer (a filter's or portal's page), 429, 5xx and network errors keep the
  // batch and back off. A 204 may ask for timed sends less often (X-Batch-Every, whole
  // seconds 20..600); without it they go after 60 s.
  function done(b, status, asked) {
    if (busy === b) busy = 0;
    delete hand[b];
    if (status === 204 || status > 399 && status < 500 && status !== 429) {
      if (status === 204) {
        fails = 0;
        every = asked == null ? 60 : /^\d+$/.test(asked) && asked >= 20 && asked <= 600 ? +asked : every;
      }
      without(b);
      send();
    } else {
      retryAt = now() + 1e3 * BACK[min(fails++, 4)];
      arm(retryAt - now());
    }
  }
  // The page is hidden or going away: what waits goes at once with keepalive, unless the
  // server has been failing or the PC is offline. Oldest first while the bodies fit in
  // 60 KB, skipping batches already on their way. Every batch stays in the queue until
  // its answer: a page that lives to see it removes the batch, and a page that is gone
  // leaves it for the next page to send again (the server keeps each batch once).
  function beacon() {
    seal(1);
    if (fails || nav.onLine === false) return;
    load().every(function (x) {
      var json, b = x.e.b;
      if (b === busy || handed(b)) return true;
      if (!room(json = body(x))) return false;
      hand[b] = now();
      post(json).then(safe(function (r) { done(b, r.status, r.headers.get('X-Batch-Every')); }), safe(function () { done(b, 0); }));
      return true;
    });
  }

  function loadNavTags(t) {
    var raw = local(NAV_TAG), list = [];
    if (!raw) return list;
    try { list = JSON.parse(raw); } catch (e) { list = []; }
    if (!isArr(list)) return [];
    return list.filter(function (x) {
      return x && typeof x.g == 'string' && TM_SRC[x.s] && typeof x.t == 'number' && t - x.t >= -1000 && t - x.t < 5000;
    });
  }
  function saveNavTags(list) {
    try {
      if (list.length) localStorage.setItem(NAV_TAG, str(list.slice(-8)));
      else localStorage.removeItem(NAV_TAG);
    } catch (e) { /* blocked storage */ }
  }
  function writeNavTag(info) {
    var list = loadNavTags(info.t).filter(function (x) { return x.g !== info.g; });
    list.push(info);
    saveNavTags(list);
  }
  function readNavTag(slug, t) {
    var raw = local(NAV_TAG);
    if (!raw) return '';
    var list = loadNavTags(t), src = '', out = [];
    for (var i = 0; i < list.length; i++) {
      if (!src && list[i].g === slug) src = list[i].s;
      else out.push(list[i]);
    }
    saveNavTags(out);
    return src;
  }
  function tileTag(e) {
    var trg = e.target;
    if (!trg || !trg.closest || trg.closest('.tile-fav')) return null;
    var next = trg.closest('.next-go[data-next]');
    if (next) return { g: next.getAttribute('data-next'), t: now(), s: 'related' };
    var a = trg.closest('.tile[data-slug], .starter[data-slug]');
    if (!a) return null;
    var slug = a.getAttribute('data-slug');
    if (!slug) return null;
    if (a.classList && a.classList.contains('starter')) return { g: slug, t: now(), s: 'starter' };
    var box = a.closest('[data-tm-src]');
    var forced = box && box.getAttribute('data-tm-src');
    var grid = a.closest('.grid, .bento-grid') || a.parentNode;
    var m = /(recent|favorites)-grid|(recommendations)|#\/(quick|search)\/|(#\/c\/)/.exec((grid && grid.className || '') + location.hash) || [];
    return { g: slug, t: now(),
      s: (forced && TM_SRC[forced]) ? forced : (m[1] || m[3] || (m[2] ? 'related' : m[4] ? 'category' : a.querySelector('.hot') ? 'featured' : 'catalog')) };
  }

  /* --------------------------------------------------------------- API */
  function hook(fn) { return safe(function (a, b) { if (ready) fn(a, b); }); }
  window.SGTelemetry = {
    active: function () { return ready; },
    // A launch source site.js knows (surprise, search, starter).
    tag: hook(function (slug, src) { tag = { g: slug, t: now(), s: src }; }),
    // The portal opened a game's play page; a re-render keeps the visit. fav says whether
    // the game was hearted (sg:site:favs) when it opened.
    open: hook(function (slug, firstRender) {
      if (game || typeof slug != 'string' || slug.length > 40 || !SLUG.test(slug) || slug in Object.prototype) return;
      pwStopLcp();
      var t = now(), src = 'history';
      // Five seconds: a slow school PC can take more than one to render the play page.
      if (tag && tag.g == slug && t - tag.t < 5000) src = tag.s;
      else if (firstRender) {
        var navType = '';
        try { navType = perf.getEntriesByType('navigation')[0].type; } catch (e) { /* direct */ }
        src = navType == 'reload' ? 'reload' : (readNavTag(slug, t) || 'direct');
      }
      tag = 0;
      // A game still waiting for its last message closes first: 'gx' never follows the next 'go'.
      closing.slice().forEach(function (v) { settle(v); });
      game = { g: slug, s: sess, n: sess.vn = min(sess.vn + 1, 9999), k: 0, e: 0, pe: 0, pf: 0, pil: 0, gpAt: 0, tu: 0, il: zeros(6), f: zeros(4) };
      sess.o++;
      // Prior opens of this game on this PC (sg:site:plays, anonymous per-PC counter,
      // 0 when unseen or storage is blocked). Keeps the wire version 3 shape.
      rec(sess, ['go', game.n, slug, src, playsBefore(slug), faved(slug)]);
    }),
    mount: hook(function (win) {
      if (!game) return;
      remove();
      cur = game.last = { w: win, v: game, l: !game.m, vis: !doc.hidden };
      game.m = 1;
    }),
    // The current frame's first sg:ready. Only a visit's first frame is timed, and only
    // if the page stayed visible while it loaded.
    ready: hook(function (slug, ms) {
      var f = cur;
      if (!f || f.r || f.v.g !== slug) return;
      f.r = 1;
      if (f.l && f.vis && (ms = count(ms, 12e4)) !== undefined) rec(f.v.s, ['ld', f.v.n, slug, ms]);
    }),
    // t: load timeout, x: script/runtime/webgl error, anything else: the page failed to load.
    fail: hook(function (kind, sub) {
      if (!cur) return;
      var k = kind === 't' || kind === 'x' ? kind : 'l';
      var s = typeof sub == 'string' && ERR_SUB.test(sub) ? sub : (k === 't' ? 'timeout' : k === 'l' ? 'load' : 'other');
      rec(cur.v.s, ['er', cur.v.n, cur.v.g, k, s]);
    }),
    gone: hook(remove),
    close: hook(function () { close(0); }),
    // A message that passed site.js's origin check: only sg:telemetry v2 counts.
    msg: hook(function (win, d) {
      var f = cur && cur.w === win ? cur : 0;
      if (!d || d.type !== 'sg:telemetry' || d.version !== 2) return;
      if (!f) gone.forEach(function (x) { if (x.w === win) f = x; });
      // Nothing more counts for a game once its 'gx' is written.
      if (!f || (f.v !== game && closing.indexOf(f.v) < 0)) return;
      if (f.sk) { f.sk--; return; }
      try { if (win.Kit && win.Kit._ack) win.Kit._ack(); } catch (e) { /* cross-frame guard */ }
      ingest(f, d);
    }),
    // The heart button of the open game, pressed (on: now hearted, or not).
    fav: hook(function (slug, hearted) { if (game && game.g === slug) rec(game.s, ['fv', game.n, slug, hearted ? 1 : 0]); })
  };
  function ingest(f, d) {
    var v = f.v, e = count(d.e, 12e4) || 0;
    v.e += e;
    v.s.e += e;
    add(v.il, hist(d.il, 6, 1e5));
    add(v.f, hist(d.f, 4, 2e4));
    if (isArr(d.ev)) d.ev.slice(0, 64).forEach(function (x) { round(v, x); });
    if (f === cur && v === game && (v.e !== v.pe || sum(v.f) !== v.pf || sum(v.il) !== v.pil)) {
      if (!v.gpAt) v.gpAt = now();
      arm(every * 1000);
    }
    // The last frame of a closed game has said its last word.
    if (f !== cur && v.last === f) settle(v);
  }

  /* --------------------------------------------------------- listeners */
  if (!ready) return;
  // Launch source of a tile click: the shelf or page it was clicked on.
  // Middle-clicks and Ctrl/Cmd/Shift-clicks bridge source to the new tab via NAV_TAG.
  doc.addEventListener('click', safe(function (e) {
    var info = tileTag(e);
    if (!info) return;
    if (!e.button && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) tag = info;
    else if (!e.altKey && (e.ctrlKey || e.metaKey || e.shiftKey)) writeNavTag(info);
  }), true);
  doc.addEventListener('auxclick', safe(function (e) {
    if (e.button !== 1) return;
    var info = tileTag(e);
    if (info) writeNavTag(info);
  }), true);
  doc.addEventListener('pointerdown', safe(function (e) {
    if (e.button !== 1 && !(e.button === 0 && (e.ctrlKey || e.metaKey || e.shiftKey) && !e.altKey)) return;
    var info = tileTag(e);
    if (info) writeNavTag(info);
  }), true);
  doc.addEventListener('visibilitychange', safe(function () {
    var pt = perf.now();
    if (!doc.hidden) {
      if (pw.hAt >= 0) {
        pw.hSpan.push([pw.hAt, pt]);
        if (pw.hSpan.length > 64) pw.hSpan.shift();
        pw.hAt = -1;
      }
      return;
    }
    if (pw.hid === 1 / 0) pw.hid = pt;
    if (pw.hAt < 0) pw.hAt = pt;
    if (cur && !cur.r) cur.vis = 0;
    pull(0);
    beacon();
  }));
  // Unloading ends the open game and the session at once; a page kept in the
  // back-forward cache only sends what waits, and its session goes on if it returns.
  addEventListener('pagehide', safe(function (e) {
    if (!e.persisted) {
      pull(1);
      pwFlush(1, 1);
      close(1);
      closing.slice().forEach(function (v) { settle(v, 1); });
      end(sess);
    } else pull(0);
    beacon();
  }));
  safe(pwObserve)();
  safe(begin)();
})();
