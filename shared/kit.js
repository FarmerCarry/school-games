/*
 * Kit — tiny shared helper library for every game on the site.
 * Plain script (no modules) so games also work when opened from file://.
 *
 *   Load ../../shared/kit.js with a plain script tag before the game's own scripts.
 *   (Keep literal script tags out of inlined files: the build rejects leftover ones.)
 *
 * Everything lives on window.Kit. Nothing here is required, but using it keeps
 * sound, saving, keyboard and screen scaling consistent across games.
 */
(() => {
  'use strict';

  const NO = {}, assign = Object.assign;
  const Kit = {}, win = window, doc = document, M = Math;
  const ct = id => clearTimeout(id);
  const max = M.max, min = M.min, flr = M.floor, rndI = M.round;
  const PD = 'pointerdown', PM = 'pointermove', KD = 'keydown', VC = 'visibilitychange', TR = 'triangle', RD = 'reduce', SY = 'system', FL = 'full', TB = 'Tab', PX = 'px', BTN = 'button', BO = 'boolean', NU = 'number', ST = 'string', FN = 'function', OB = 'object', ER = 'error';
  const isArr = Array.isArray;
  const rnd = () => M.random();
  const bi = () => rnd() * 2 - 1;
  const is = (v, t) => typeof v === t;
  const on = (t, e, f, c) => t.addEventListener(e, f, c);
  const onW = (e, f, c) => on(win, e, f, c);
  const listen = (e, f) => onW(e, f, true);
  const emb = () => win.parent !== win;
  const sa = (el, k, v) => el.setAttribute(k, v);
  const ap = (p, c) => p.appendChild(c);
  const stop = e => e.stopPropagation();
  const pd = e => e.preventDefault();
  const each = (list, fn) => list.forEach(fn);
  const z = n => Array(n).fill(0);

  /* ---------------------------------------------------------------- math */
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  assign(Kit, {
    clamp,
    lerp: (a, b, t) => a + (b - a) * t,
    rand: (a, b) => a + rnd() * (b - a),
    randInt: (a, b) => flr(a + rnd() * (b - a + 1)),
    pick: arr => arr[flr(rnd() * arr.length)],
    shuffle: arr => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = flr(rnd() * (i + 1)), t = arr[i];
        arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    },
    dist: (x1, y1, x2, y2) => M.hypot(x2 - x1, y2 - y1)
  });

  /* ------------------------------------------------------------- storage */
  const ls = () => win.localStorage;
  Kit.store = slug => {
    const prefix = 'sg:' + slug + ':';
    return {
      get: (key, fallback) => {
        try {
          const raw = ls().getItem(prefix + key);
          return raw == null ? fallback : JSON.parse(raw);
        } catch { return fallback; }
      },
      set: (key, value) => {
        try { ls().setItem(prefix + key, JSON.stringify(value)); return true; } catch { return false; }
      },
      remove: key => {
        try { ls().removeItem(prefix + key); } catch { /* ignore */ }
      }
    };
  };
  const siteStore = Kit.store('site');

  /* --------------------------------------------------------- preferences */
  const motionQuery = win.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
  const motionListeners = [];
  const validMotion = value => value === RD || value === FL ? value : SY;
  const getMotion = () => validMotion(siteStore.get('motion', SY));
  const subscribe = (list, fn) => { list.push(fn); return () => { const i = list.indexOf(fn); if (i !== -1) list.splice(i, 1); }; };
  const motion = Kit.motion = {
    preference: getMotion(),
    reduced() { const p = this.preference; return p === RD || (p === SY && !!motionQuery?.matches); },
    setPreference(value) { siteStore.set('motion', this.preference = validMotion(value)); paintMotion(); },
    onChange: fn => subscribe(motionListeners, fn)
  };
  const isRed = () => motion.reduced();
  const paintMotion = () => {
    const reduced = isRed();
    sa(doc.documentElement, 'data-sg-motion', reduced ? RD : FL);
    each(motionListeners, fn => fn(reduced));
  };
  motionQuery && (motionQuery.addEventListener ? on(motionQuery, 'change', paintMotion) : motionQuery.addListener?.(paintMotion));
  paintMotion();

  /* ----------------------------------------------------------- lifecycle */
  const lifecycleHandlers = [], pointerResets = [], perf = win.performance;
  let ready = false, failed = false;
  const clock = () => perf ? perf.now() | 0 : Date.now();
  const tellPortal = message => {
    const l = win.location;
    if (emb()) win.parent.postMessage(message, l && l.protocol !== 'file:' ? l.origin : '*');
  };
  const tellV1 = (type, data) => tellPortal(assign(data || {}, { type: 'sg:' + type, version: 1 }));
  const runHooks = reason => each(lifecycleHandlers.slice(), hooks => {
    try { hooks.reset?.(); } catch { /* keep going */ }
    try { hooks.pause(reason); } catch { /* one faulty hook must not skip later save hooks */ }
  });
  const suspend = reason => {
    if (roundId && !disarmed && (until === undefined || (until > 0 && clock() < until))) rp++;
    send(true);
    cueAt = -1;
    Kit.keys?.reset();
    each(pointerResets, reset => reset());
    runHooks(reason);
  };
  Kit.lifecycle = hooks => {
    if (!hooks || !is(hooks.pause, FN)) throw new TypeError('Kit.lifecycle requires pause');
    return subscribe(lifecycleHandlers, hooks);
  };
  Kit.ready = () => {
    if (failed) return;
    ready = true;
    tellV1('ready');
    tick();
  };
  const ERR_SUB = /^(?:webgl|script|reject|boot|other)$/;
  const errSub = (e, s) => ERR_SUB.test(is(s, ST) ? s : '') ? s
    : (s = is(e, ST) ? e : is(e?.message, ST) ? e.message : '', ERR_SUB.test(s) ? s : /webgl|three\.?js/i.test(s) ? 'webgl' : 'boot');
  const errorText = error => String(error?.message || error || 'Game failed to initialize').slice(0, 240);
  Kit.fail = (error, sub) => {
    if (failed) return;
    failed = true;
    tellV1(ER, { message: errorText(error), sub: errSub(error, sub) });
  };
  let warnAt = -1e9, recent = [], reporting = false;
  const runtimeError = (error, sub) => {
    if (failed || reporting) return;
    if (!ready) return Kit.fail(error, sub);
    const t = clock();
    (recent = recent.filter(x => t - x < 10000)).push(t);
    if (recent.length >= 5) {
      reporting = true;
      runHooks(ER);
      return Kit.fail(error, sub);
    }
    if (t - warnAt < 10000) return;
    warnAt = t;
    tellV1('warn', { message: errorText(error) });
  };
  listen(ER, e => {
    if (e.message || e.target?.tagName === 'SCRIPT') runtimeError(e.error || e.message || 'Game script failed to load', 'script');
  });
  onW('unhandledrejection', e => runtimeError(e.reason, 'reject'));
  onW('blur', () => suspend('blur'));
  on(doc, VC, () => { if (doc.hidden) suspend('hidden'); });
  let wasFs = !!doc.fullscreenElement;
  on(doc, 'fullscreenchange', () => {
    const f = !!doc.fullscreenElement;
    if (wasFs && !f) suspend('fullscreen-exit');
    wasFs = f;
  });
  onW('message', e => {
    const p = win.parent, m = e.data;
    if (!emb() || e.source !== p || !m || !is(m, OB)) return;
    const { type: t, quiet, motionPreference: mp, reducedMotion: rm, telemetry: tm } = m;
    if (t === 'sg:pause') suspend(m.reason || 'portal');
    else if (t === 'sg:request-ready' && ready && !failed) Kit.ready();
    else if (t === 'sg:preferences') {
      if (is(quiet, BO)) audio.setMuted(quiet);
      if (is(mp, ST)) motion.setPreference(mp);
      else if (is(rm, BO)) motion.setPreference(rm ? RD : FL);
      if (is(tm, BO) && !(telemetry = tm)) { tev = []; unacked = []; engaged = 0; roundMs = 0; until = 0; frames = z(4); il = z(6); cueAt = -1; ct(timer); timer = 0; }
      tick();
    }
  });

  /* ----------------------------------------------------- play statistics */
  let telemetry = emb() ? null : false, timer = 0, from, until, disarmed = 0, tn = 0, engaged = 0, roundMs = 0, roundId = '';
  let frames = z(4), il = z(6), rt, tev = [], unacked = [], tutorials = {};
  let tier = 0, hits, misses, cueAt, r0, ri, rd, rp, rsum, rn, dl = -1, pmAt = 0, pmX = NaN, pmY = NaN;
  const clrRound = () => { hits = misses = ri = rd = rp = rsum = rn = 0; rt = z(6); cueAt = -1; r0 = pmAt = tn; pmX = pmY = NaN; };
  clrRound();
  const active = () => telemetry && ready && !failed;
  const live = () => telemetry !== false && !failed;
  const push = (...a) => { if (live() && tev.length < 400) tev.push(...a); };
  const tally = () => {
    const t = tn = clock(), x = t < until ? t : until, d = x - from;
    if (d > 0) { engaged += d; if (roundId) roundMs += d; from = x; }
    return t;
  };
  const engage = extendOnly => {
    const t = tally();
    if (!extendOnly && roundId && until && t >= until) rd++;
    if (!extendOnly || t < until) { from = t; until = t + 20000; }
  };
  const PAUSE_IDS = 'scrPause,scr-pause,pause,sPause,pause-screen,pauseScreen,pause-content'.split(',');
  let pauseEl = 0;
  const isPaused = () => {
    if (pauseEl === 0 && doc.getElementById) {
      for (const id of PAUSE_IDS) {
        const el = doc.getElementById(id);
        if (el && el.tagName !== 'BUTTON') { pauseEl = el; break; }
      }
      if (pauseEl === 0 && ready) pauseEl = null;
    }
    return !!(pauseEl && !pauseEl.hidden);
  };
  const countFrame = ms => {
    try {
      if (ms > 0 && roundId && clock() < until && !doc.hidden && !isPaused()) {
        frames[ms > 20 ? ms > 34 ? ms > 250 ? 3 : 2 : 1 : 0]++;
        Kit._frame?.(ms);
      }
    } catch { /* ignore */ }
  };
  const send = (cut, out) => {
    tally();
    if (cut) { until = 0; disarmed = 1; }
    while (active() && (engaged || frames.some(Number) || il.some(Number) || tev.length)) {
      const m = { type: 'sg:telemetry', version: 2, e: engaged, f: frames, il, ev: tev.splice(0, 64) };
      if (out) out.push(m); else { if (unacked.length < 16) unacked.push(m); tellPortal(m); }
      engaged = 0; frames = z(4); il = z(6);
    }
    return out;
  };
  const tick = () => {
    if (!timer && active()) timer = setTimeout(() => { timer = 0; send(); tick(); }, 10000);
  };
  const put = (list, ms, bounds) => { let i = 0; for (; i < 5 && ms >= bounds[i]; i++); list[i]++; };
  const timed = ms => { put(rt, ms, [300, 500, 800, 1200, 2000]); rsum += ms; rn++; };
  const mark = (code, score) => {
    if (code == null) push(['rs', roundId, tier]);
    else push(['rx', tn - r0, ri, rd, rp, rsum, rn, dl], ['re', code, roundId, roundMs, fin(score) ? score : -1, tier, hits, misses, rt]);
    clrRound();
  };
  const input = (e, key) => {
    disarmed = 0;
    engage();
    if (!e.repeat) {
      pmAt = tn;
      if (!key && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) { pmX = e.clientX; pmY = e.clientY; }
      if (roundId) ri++;
      if (live()) {
        let t = e.timeStamp;
        if (perf && is(t, NU) && t > 0 && (t = perf.now() - t) >= 0) put(il, t, [8, 16, 33, 50, 100]);
        if (cueAt >= 0 && (!key || acceptsKeyEvent(e))) { timed(clock() - cueAt); cueAt = -1; }
      }
    }
  };
  const text = value => { try { return String(value).slice(0, 24); } catch { return ''; } };
  const quitOpen = quit => { if (quit && roundId) { tally(); mark('q'); roundId = ''; } };
  Kit._ack = () => { unacked.shift(); };
  Kit._flush = quit => { quitOpen(quit); return [unacked.splice(0), send(quit, [])]; };
  listen('pagehide', e => { quitOpen(!e?.persisted); send(e); });
  const extendMove = () => { if (live() || Kit._frame) engage(1); };
  listen(PM, e => {
    extendMove();
    const cx = e?.clientX, cy = e?.clientY, t = clock();
    if (!roundId || disarmed || doc.hidden || isPaused() || !(t < until) || !Number.isFinite(cx) || !Number.isFinite(cy)) return;
    if (pmX !== pmX) { pmX = cx; pmY = cy; }
    else if (t - pmAt >= 500 && M.hypot(cx - pmX, cy - pmY) >= 8) { ri++; pmAt = t; pmX = cx; pmY = cy; }
  });
  listen('wheel', extendMove);
  const roundNews = (phase, code) => {
    if (ready && !failed) tellV1('round', { phase, result: code || '' });
  };
  Kit.stats = {
    round: id => {
      disarmed = 0;
      tally();
      if (roundId) mark('q');
      roundId = text(id);
      mark();
      roundMs = 0;
      send();
      roundNews('start');
    },
    end: (result, score) => {
      if (!roundId) return;
      tally();
      const code = text(result).charAt(0);
      mark(code, score);
      roundId = '';
      send();
      roundNews('end', code);
    },
    tutorial: step => {
      if ((step === 'start' || step === 'done') && !tutorials[step]) { tutorials[step] = 1; push(['tu', step[0]]); }
    },
    busy: () => engage(1),
    act: () => { if (roundId && !disarmed && !doc.hidden && !isPaused()) engage(); },
    frame: countFrame
  };
  Kit.track = {
    hit: () => { if (live()) hits++; },
    miss: () => { if (live()) misses++; },
    cue: () => { if (live()) cueAt = clock(); },
    react: ms => { if (live() && fin(ms)) timed(ms); },
    tier: n => { if (fin(n) && n < 10) tier = n | 0; }
  };

  /* ------------------------------------------------------------- DDA */
  const fin = v => is(v, NU) && v >= 0 && v < 1 / 0;
  const obj = v => v && is(v, OB) && !isArr(v) ? v : {};
  const unit = (v, fallback) => fin(v) && v <= 1 ? v : fallback;
  const pair = v => isArr(v) && v[1] >= 1 && unit(v[0], -1) >= 0 ? v : null;
  const PKEY = 'periodStart';
  const periodStart = () => { const v = siteStore.get(PKEY, 0); return fin(v) ? v : 0; };
  Kit.period = {
    get start() { return periodStart(); },
    gapMs: 15e5,
    isFresh: ts => { const ps = periodStart(); return ps > 0 && !(fin(ts) && ts >= ps); },
    mark: nowMs => { const t = fin(nowMs) ? nowMs : Date.now(); siteStore.set(PKEY, t); return t; }
  };
  const ddaSaved = store => {
    const raw = obj(store.get('dda')), out = {}, flat = {};
    for (const k in raw) {
      const v = raw[k];
      if (pair(v)) flat[k] = v;
      else for (const id in obj(v)) if (pair(v[id])) out[id] = v[id];
    }
    return assign(out, flat);
  };
  Kit.dda = (slug, opts) => {
    opts ||= NO;
    const store = Kit.store(slug), id = opts.id || 'main', st = unit(opts.start, 0.35);
    let level = 0, n = 0, low = 0, high = 0, loaded = false;
    const target = unit(opts.target, 0.72), tiers = clamp(opts.tiers | 0, 0, 9) || 5;
    const now = () => {
      if (!loaded) {
        loaded = true;
        const mine = ddaSaved(store)[id];
        if (mine) {
          level = mine[0]; n = mine[1] >>> 0;
          if (Kit.period.isFresh(obj(store.get('dda-ts'))[id])) {
            level = rndI(clamp(st + (level - st) * 0.3, 0, 1) * 1000) / 1000;
            n = min(n, 2);
          }
        }
      }
      return n ? level : st;
    };
    const read = () => { const l = now(); tier = 1 + flr(l * tiers * 0.9999); dl = rndI(l * 1000); return l; };
    const save = () => {
      const all = ddaSaved(store), tsMap = obj(store.get('dda-ts'));
      if (n) { all[id] = [level, n]; tsMap[id] = max(Date.now(), periodStart()); }
      else { delete all[id]; delete tsMap[id]; }
      store.set('dda', all);
      Object.keys(tsMap).length ? store.set('dda-ts', tsMap) : store.remove('dda-ts');
    };
    const dda = {
      get level() { return read(); },
      get tier() { read(); return tier; },
      value: (easy, hard) => Kit.lerp(easy, hard, read()),
      pick: list => list[min(dda.tier, list.length) - 1],
      result: outcome => {
        let x = outcome === true ? 1 : outcome === false ? 0 : outcome, l = now();
        if (!Number.isFinite(x)) return;
        x = clamp(x, 0, 1);
        const step = clamp(0.18 / M.sqrt(1 + n / 2), 0.03, 0.18);
        low = x < 0.3 ? low + 1 : 0; high = x >= 0.9 ? high + 1 : 0;
        l += step * (x - target) - (low > 1 ? step : 0) + (high > 2 ? step / 2 : 0);
        level = rndI(clamp(l, 0, 1) * 1000) / 1000;
        n++;
        save();
        read();
      },
      reset: () => { now(); n = low = high = 0; save(); }
    };
    return dda;
  };

  /* --------------------------------------------------------------- audio */
  const getMuted = () => !!siteStore.get('muted', false);
  let personalMuted = getMuted(), audioGestured = false;
  const audio = Kit.audio = { ctx: null, master: null, muted: personalMuted };
  const muteListeners = [];

  audio.unlock = () => {
    audioGestured = true;
    if (personalMuted && !audio.ctx) return null;
    let c = audio.ctx;
    if (!c) {
      const AC = win.AudioContext || win.webkitAudioContext;
      if (!AC) return null;
      try {
        c = audio.ctx = new AC();
        const m = audio.master = c.createGain();
        m.gain.value = personalMuted ? 0 : 0.5;
        m.connect(c.destination);
      } catch { return audio.ctx = null; }
    }
    if (c.state === 'suspended') { try { c.resume()?.catch?.(() => {}); } catch { /* ignore */ } }
    return c;
  };

  const paintAudio = () => {
    audio.muted = personalMuted;
    if (!personalMuted && audioGestured && !audio.ctx) audio.unlock();
    audio.master?.gain.setTargetAtTime(personalMuted ? 0 : 0.5, audio.ctx.currentTime, 0.015);
    each(muteListeners, fn => fn(personalMuted));
  };
  audio.setMuted = m => { siteStore.set('muted', personalMuted = !!m); paintAudio(); };
  audio.toggleMute = () => (audio.setMuted(!personalMuted), personalMuted);
  audio.onMuteChange = fn => subscribe(muteListeners, fn);
  onW('storage', e => {
    const k = e.key;
    if (k == null || k === 'sg:site:motion') { motion.preference = getMotion(); paintMotion(); }
    if (k == null || k === 'sg:site:muted') { personalMuted = getMuted(); paintAudio(); }
  });

  const at = (p, v, t) => p.setValueAtTime(v, t);
  const expRamp = (p, v, t) => p.exponentialRampToValueAtTime(v, t);
  const voice = (opts, defDur, build) => {
    const ctx = audio.ctx;
    if (!ctx || personalMuted) return;
    opts ||= NO;
    const t0 = ctx.currentTime + (opts.delay || 0), end = t0 + (opts.dur || defDur);
    const g = ctx.createGain(), gg = g.gain;
    gg.value = 0;
    at(gg, 0.0001, t0);
    const [src, node] = build(ctx, opts, t0, end, gg);
    expRamp(gg, 0.0001, end);
    node.connect(g); g.connect(audio.master);
    src.start(t0); src.stop(end + 0.02);
  };
  audio.tone = opts => voice(opts, 0.12, (ctx, o, t0, end, gg) => {
    const osc = ctx.createOscillator(), fr = osc.frequency;
    osc.type = o.type || 'square';
    at(fr, o.freq || 440, t0);
    if (o.to) expRamp(fr, max(1, o.to), end);
    expRamp(gg, o.vol ?? 0.3, t0 + (o.attack || 0.005));
    return [osc, osc];
  });

  let noiseBuf = null;
  audio.noise = opts => voice(opts, 0.25, (ctx, o, t0, end, gg) => {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = bi();
    }
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    gg.linearRampToValueAtTime(o.vol ?? 0.3, t0 + 0.003);
    let node = src;
    if (o.filter) {
      const f = ctx.createBiquadFilter(), fr = f.frequency;
      f.type = 'lowpass';
      at(fr, o.filter, t0);
      if (o.to) expRamp(fr, max(20, o.to), end);
      src.connect(f); node = f;
    }
    return [src, node];
  });

  const sfxTone = (freq, to, type, dur, vol) => () => audio.tone({ freq, to, type, dur, vol });
  const sfxSeq = (a, dur, vol, step) => () => each(a, (freq, i) => audio.tone({ freq, type: TR, dur, vol, delay: i * step }));
  const arp = [523, 659, 784, 1047];
  Kit.sfx = {
    click: sfxTone(660, 0, TR, 0.05, 0.15),
    land: sfxTone(160, 80, TR, 0.08, 0.25),
    pop: sfxTone(500, 1200, 'sine', 0.08, 0.3),
    boom: () => audio.noise({ dur: 0.6, vol: 0.5, filter: 1200, to: 60 }),
    power: sfxSeq(arp, 0.09, 0.15, 0.06),
    win: sfxSeq([...arp, 784, 1047], 0.16, 0.3, 0.1),
    lose: sfxSeq([392, 330, 262, 196], 0.22, 0.3, 0.15)
  };

  /* ------------------------------------------------------------ keyboard */
  let held = {}, hit = {}, tabCapture = null;
  const scrollBlocked = new WeakSet();
  const rs = s => s.replace(/\w+/g, '[role=$&]');
  const FORM_SEL = 'input,textarea,select,option,' + rs('textbox,combobox,slider,spinbutton');
  const NATIVE_SEL = BTN + ',a[href],summary,' + rs('button,link,checkbox,radio,switch,tab,menuitem') + ',' + FORM_SEL;
  const nativeKeyTarget = t => !!(t && (t.isContentEditable || t.closest?.(NATIVE_SEL)));
  const hasMod = e => e.isComposing || e.ctrlKey || e.metaKey || e.altKey;
  const acceptsKeyEvent = e => {
    if (hasMod(e) || (e.defaultPrevented && !scrollBlocked.has(e))) return false;
    const t = e.target;
    if (nativeKeyTarget(t)) {
      return e.code === 'Escape' && !t.isContentEditable && !!t.closest?.(BTN + ',' + rs(BTN)) && !t.closest(FORM_SEL);
    }
    return e.code !== TB || !!(!e.shiftKey && tabCapture?.());
  };
  Kit.isGameKeyEvent = acceptsKeyEvent;
  const BLOCK = /^(Arrow(Up|Down|Left|Right)|Page(Up|Down)|Space|Home|End|Tab)$/;
  const anyKey = (map, codes) => codes.some(c => map[c]);
  const keys = Kit.keys = {
    isNativeTarget: nativeKeyTarget,
    captureTab: active => { tabCapture = active; },
    down: code => !!held[code],
    pressed: code => !!hit[code],
    anyDown: codes => anyKey(held, codes),
    anyPressed: codes => anyKey(hit, codes),
    endFrame: () => { hit = {}; },
    reset: () => { held = {}; hit = {}; }
  };
  listen(KD, e => {
    input(e, 1);
    if (e.code === TB && e.shiftKey && !hasMod(e) && !e.defaultPrevented && !nativeKeyTarget(e.target) && emb()) {
      pd(e);
      e.stopImmediatePropagation();
      suspend('portal-escape');
      try { if (doc.pointerLockElement) doc.exitPointerLock(); } catch { /* ignore */ }
      tellPortal('sg:focus-portal');
    }
  });
  onW(KD, e => {
    const c = e.code;
    audio.unlock();
    if (!acceptsKeyEvent(e)) { if (c === TB) keys.reset(); return; }
    if (BLOCK.test(c)) { scrollBlocked.add(e); pd(e); }
    if (!held[c]) held[c] = hit[c] = true;
  });
  listen('keyup', e => { held[e.code] = false; });
  onW('focusin', e => { if (nativeKeyTarget(e.target)) keys.reset(); });

  listen(PD, e => { input(e); audio.unlock(); try { win.focus(); } catch { /* ignore */ } });
  onW('contextmenu', pd);

  /* ------------------------------------------------------ canvas scaling */
  const lightCap = () => {
    const nav = win.navigator, hc = nav?.hardwareConcurrency;
    return siteStore.get('gfx-light', 0) == 1 ? 0.85 : is(hc, NU) && hc > 0 && hc <= 4 && (nav.deviceMemory || 4) <= 4 ? 1 : 1.5;
  };
  // Use the same backing for the display and the sprites it draws. Chromium's
  // willReadFrequently hint keeps paths and image copies off an emulated GPU.
  // Only opt in on software renderers. Mesa also ships accelerated drivers.
  Kit.canvas2D = (canvas, alpha = true) => {
    const driver = Kit.webgl?.probe?.(), attributes = { alpha };
    if (driver?.software && (!/mesa/i.test(driver.renderer) || /llvmpipe|softpipe|offscreen/i.test(driver.renderer)))
      attributes.willReadFrequently = true;
    return canvas.getContext('2d', attributes);
  };
  Kit.fit = (canvas, width, height, opts) => {
    opts ||= NO;
    const ctx = opts.webgl ? null : opts.alpha == null ? canvas.getContext('2d') : Kit.canvas2D(canvas, opts.alpha);
    const view = { canvas, width, height, ctx, left: 0, top: 0 }, stStyle = canvas.style;
    stStyle.position = 'absolute';
    const resize = () => {
      const ww = win.innerWidth, wh = win.innerHeight, s = min(ww / width, wh / height);
      const dpr = min(win.devicePixelRatio || 1, opts.maxDpr ?? 1.5, lightCap());
      view.scale = s; view.dpr = dpr;
      const cw = rndI(width * s), ch = rndI(height * s);
      const left = rndI((ww - cw) / 2), top = rndI((wh - ch) / 2);
      stStyle.width = cw + PX; stStyle.height = ch + PX; stStyle.left = left + PX; stStyle.top = top + PX;
      if (ctx) {
        canvas.width = rndI(cw * dpr);
        canvas.height = rndI(ch * dpr);
        ctx.setTransform(s * dpr, 0, 0, s * dpr, 0, 0);
        ctx.imageSmoothingEnabled = opts.smooth !== false;
      }
      const r = canvas.getBoundingClientRect?.(), ok = r && (r.width || r.height);
      view.left = ok ? r.left : left;
      view.top = ok ? r.top : top;
      opts.onResize?.(view);
    };
    view.toLogical = (clientX, clientY) => ({ x: (clientX - view.left) / view.scale, y: (clientY - view.top) / view.scale });
    view.resize = resize;
    onW('resize', resize);
    resize();
    return view;
  };

  Kit.pointer = view => {
    const p = { x: view.width / 2, y: view.height / 2 };
    p.reset = () => { p.down = p.right = p.pressed = p.released = false; };
    p.reset();
    const move = e => assign(p, view.toLogical(e.clientX, e.clientY));
    const btn = (e, down) => { move(e); if (e.button === 2) p.right = down; else { if (down) p.pressed = true; else if (p.down) p.released = true; p.down = down; } };
    onW(PM, move);
    onW(PD, e => btn(e, true));
    onW('pointerup', e => btn(e, false));
    pointerResets.push(p.reset);
    p.endFrame = () => { p.pressed = p.released = false; };
    return p;
  };

  /* ---------------------------------------------------------- game loop */
  Kit.loop = (update, render, opts) => {
    opts ||= NO;
    const step = 1 / (opts.hz || 60);
    let acc = 0, last = 0, rafId = 0;
    const resetLast = () => { last = 0; }, unreset = subscribe(pointerResets, resetLast);
    on(doc, VC, resetLast);
    onW('focus', resetLast);
    const handle = {
      running: true,
      stop: () => {
        if (!handle.running) return;
        handle.running = false;
        cancelAnimationFrame(rafId);
        unreset();
        doc.removeEventListener?.(VC, resetLast);
        win.removeEventListener?.('focus', resetLast);
      }
    };
    const frame = t => {
      if (!handle.running) return;
      rafId = requestAnimationFrame(frame);
      const ms = last ? t - last : 0;
      last = t;
      if (doc.hidden) return;
      if (!opts.paused?.()) countFrame(ms);
      acc += min(0.25, ms / 1000);
      let n = 0;
      while (acc >= step && n < 8) { update(step); acc -= step; n++; }
      if (n === 8) acc = 0;
      render?.(acc / step);
    };
    rafId = requestAnimationFrame(frame);
    return handle;
  };

  /* ------------------------------------------------------------- effects */
  Kit.particles = () => {
    const list = [], clear = () => { list.length = 0; };
    return {
      list,
      burst: (x, y, o) => {
        if (isRed()) return;
        o ||= NO;
        const n = o.count || 12, life = o.life || 0.6, tau = M.PI * 2;
        for (let i = 0; i < n; i++) {
          const a = o.angle != null ? o.angle + (rnd() - 0.5) * (o.spread || tau) : rnd() * tau;
          const sp = (o.speed || 200) * (0.4 + rnd() * 0.6);
          list.push({
            x, y, vx: M.cos(a) * sp, vy: M.sin(a) * sp,
            life: life * (0.6 + rnd() * 0.4), max: life,
            size: (o.size || 5) * (0.6 + rnd() * 0.6),
            color: o.colors ? Kit.pick(o.colors) : (o.color || '#fff'),
            g: o.gravity ?? 400
          });
        }
        if (list.length > 800) list.splice(0, list.length - 800);
      },
      update: dt => {
        if (isRed()) return clear();
        for (let i = list.length - 1; i >= 0; i--) {
          const p = list[i];
          if ((p.life -= dt) <= 0) { const q = list.pop(); if (i < list.length) list[i] = q; continue; }
          p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        }
      },
      draw: ctx => {
        for (const p of list) {
          const h = p.size / 2;
          ctx.globalAlpha = max(0, p.life / p.max);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - h, p.y - h, p.size, p.size);
        }
        ctx.globalAlpha = 1;
      },
      clear
    };
  };

  Kit.shake = opts => {
    let peak = 0, tr = 0;
    const decay = opts?.decay || 2.8, s = {};
    const zero = () => { peak = tr = s.trauma = s.power = s.x = s.y = s.rot = 0; };
    zero();
    s.add = p => {
      if (isRed() || !(p > 0)) return;
      peak = max(peak, p);
      tr = min(1, max(tr, M.sqrt(p / peak)));
      s.trauma = tr; s.power = peak * tr * tr;
    };
    s.update = dt => {
      if (isRed() || tr <= 0) return zero();
      tr = max(0, tr - dt * decay);
      if (!tr) return zero();
      const t2 = tr * tr, p = s.power = peak * t2;
      s.trauma = tr;
      s.x = bi() * p; s.y = bi() * p; s.rot = bi() * t2 * 0.035;
    };
    return s;
  };

  let hitLeft = 0, hitUntil = 0;
  const clrHit = () => { hitLeft = hitUntil = 0; return false; };
  const hitstop = sec => {
    if (isRed()) { clrHit(); return 0; }
    if (sec > 0) {
      const s = clamp(sec, 0, 0.4), u = clock() + s * 1000;
      hitLeft = max(hitLeft, s);
      hitUntil = max(hitUntil, u);
    }
    return hitstop.active() ? hitLeft : 0;
  };
  hitstop.active = () => isRed() || hitLeft <= 0 || (hitUntil && clock() >= hitUntil) ? clrHit() : true;
  hitstop.tick = dt => {
    if (isRed() || hitLeft <= 0) return clrHit();
    hitLeft = max(0, hitLeft - (dt > 0 ? dt : 0));
    hitUntil = hitLeft ? clock() + hitLeft * 1000 : 0;
    return true;
  };
  hitstop.reset = clrHit;
  Kit.hitstop = hitstop;

  const rtMap = new WeakMap();
  Kit.retrigger = (el, cls) => {
    const cl = cls && el?.classList;
    let p = cl && rtMap.get(el);
    if (!cl || p?.[cls]) return;
    cl.remove(cls);
    const raf = win.requestAnimationFrame || (typeof requestAnimationFrame === FN && requestAnimationFrame);
    if (!raf) { cl.add(cls); return; }
    if (!p) rtMap.set(el, p = {});
    p[cls] = 1;
    raf(() => raf(() => { delete p[cls]; cl.add(cls); }));
  };

  /* ------------------------------------------------------------------ UI */
  const mkEl = t => doc.createElement(t);
  Kit.muteButton = opts => {
    opts ||= NO;
    const b = mkEl(BTN);
    b.className = 'sg-mute'; b.type = BTN;
    sa(b, 'aria-label', 'كتم الصوت');
    b.title = 'الصوت' + (opts.key === false ? '' : ' (M)');
    const paint = () => { b.textContent = personalMuted ? '🔇' : '🔊'; sa(b, 'aria-pressed', '' + personalMuted); };
    paint();
    audio.onMuteChange(paint);
    on(b, 'click', e => { stop(e); audio.unlock(); audio.toggleMute(); if (e.detail > 0) b.blur(); });
    on(b, PD, stop);
    ap(doc.body, b);
    if (opts.key !== false) {
      onW(KD, e => { if (acceptsKeyEvent(e) && e.code === 'KeyM' && !e.repeat) audio.toggleMute(); });
    }
    return b;
  };

  Kit.saveStatus = opts => {
    opts ||= NO;
    const FAIL_MSG = 'تعذّر الحفظ — ', RETRY_TXT = 'أعد المحاولة';
    const panel = mkEl('div'), message = mkEl('span'), retry = mkEl(BTN);
    let timer = 0, foldTimer = 0, hasFailed = false, retrying = false;
    panel.className = 'sg-save-status'; panel.hidden = true;
    sa(panel, 'role', 'status'); sa(panel, 'aria-live', 'polite');
    retry.type = BTN; retry.textContent = RETRY_TXT; retry.title = FAIL_MSG + RETRY_TXT;
    on(retry, PD, stop);
    on(retry, 'click', e => {
      stop(e);
      retrying = true;
      try { opts.retry?.(); } finally { retrying = false; }
      if (e.detail > 0) retry.blur();
    });
    ap(panel, message); ap(panel, retry); ap(doc.body, panel);
    const dc = v => sa(panel, 'data-compact', '' + v);
    const fold = onF => { ct(foldTimer); dc(onF); if (!onF) foldTimer = setTimeout(() => fold(true), 6000); };
    const set = (msg, state) => { message.textContent = msg; sa(panel, 'data-state', state); };
    return {
      failed: () => {
        const fresh = !hasFailed || retrying;
        ct(timer); hasFailed = true; panel.hidden = retry.hidden = false;
        set(FAIL_MSG, 'failed');
        if (fresh) fold(false);
      },
      saved: () => {
        if (!hasFailed) return;
        ct(timer); ct(foldTimer); hasFailed = false; retry.hidden = true;
        dc(false);
        set('تم الحفظ', 'saved');
        timer = setTimeout(() => { panel.hidden = true; }, 2500);
      }
    };
  };

  const numFmt = (typeof Intl !== 'undefined' && Intl.NumberFormat) ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }) : null;
  Kit.fmt = n => { n = flr(n); return numFmt ? numFmt.format(n) : n.toLocaleString('en-US'); };

  win.Kit = Kit;
})();
