/*
 * Art kit — commercial-looking drawing helpers for ألعاب الفسحة (Kit.art).
 * Classic script, no modules. Load it AFTER shared/kit.js:
 *   <script src="../../shared/kit.js"></script>
 *   <script src="../../shared/artkit.js"></script>
 *
 * Opt-in: nothing runs at load, and no style applies until Kit.art.init().
 * A page that never calls init looks exactly as it does today.
 * Gameplay, scoring and the game's random stream stay untouched. Visuals use
 * Kit.art.rand() (mulberry32). Hit-stop freezes art timers only; update(dt)
 * from Kit.loop is never changed. Version 1 is additive only.
 *
 *   Kit.art.init({ canvas, ctx, mode:'2d', theme? })
 *   Kit.art.pal / shade(hex,amt) / stops()
 *   Kit.art.round / blob / outlined / gloss / shadow
 *   Kit.art.sprite / blit / bake / glow / vignette / sky / layer
 *   Kit.art.fx / shake / hitstop / spring / blink / pop / flash
 *   Kit.art.quality.tier / quality.on(fn) / quality.frame(ms)
 *   Kit.art.loop(update, render) / Kit.art.rand()
 *   Kit.art.blink() returns 0..1 (shared eyelid). Pass a plain object to keep
 *   a separate timer per character: Kit.art.blink(hero) each frame.
 *   Kit.art.fx(cap) returns { burst, update, draw }.
 *   Kit.art.pop(text, x, y, opts) plus pop.update(dt) and pop.draw(ctx).
 *   Kit.art.flash(color, ms) plus flash.update(dt) and flash.draw(ctx, w, h).
 *   Kit.art.layer(sprite, factor) returns { draw(ctx, camX, camY) }.
 */
(() => {
  'use strict';
  const W = window, Kit = W.Kit, M = Math, TAU = 6.2831853;
  if (!Kit || Kit.art) return;

  const art = {}, NO = {}, COLORS = [], shadeCache = Object.create(null);
  const cache = new Map(), tinted = [], listeners = [];
  const fl = { t: 0, ms: 0, color: '#fff', last: -1e15 }, sh = { x: 0, y: 0, trauma: 0 };
  const THEMES = {
    day: ['#8fd4ff', '#fff3c4'],
    night: ['#14122e', '#3c2d6e'],
    neon: ['#160820', '#3d1466'],
    candy: ['#ffd0ea', '#c9f2ff']
  };
  let ready = false, tier = 2, startTier = 2, themeName = 'day';
  let viewCanvas = null, fitView = null, fitWrapped = false, bucket = 1, cachedLineScale = 1, bakeScale = 0;
  let pixels = 0, measureCtx = null, t0 = 0, ema = null, badSince = 0, goodSince = 0, lastUp = -1e15;
  let layerCount = 0, hitUntil = 0, slots = null, rng = 0x6d2b79f5;

  const CSS = 'html[data-sg-art] .sg-btn{font-family:var(--sg-font);border:3px solid #1b1640;border-radius:18px;padding-block:12px;padding-inline:28px;min-block-size:48px;background-image:linear-gradient(#fff6,#0000 46%);box-shadow:inset 0 3px 0 #fff8,0 4px 0 #1b1640}' +
    'html[data-sg-art] .sg-btn:active{transform:translateY(4px);box-shadow:inset 0 2px 0 #fff6}' +
    'html[data-sg-art] .sg-btn.secondary{background:#fff;color:#1b1640}' +
    'html[data-sg-art] .sg-btn.good{background:var(--sg-good);color:#07351c}' +
    'html[data-sg-art] .sg-panel{border:3px solid #1b1640;border-radius:28px;background-image:linear-gradient(#fff7,#0000 30%);box-shadow:inset 0 4px 0 #fff8,0 8px 0 #1b164055}' +
    'html[data-sg-art] .sg-title{background:linear-gradient(#fff,#ffcc00);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;-webkit-text-stroke:3px #1b1640;paint-order:stroke fill}' +
    'html[data-sg-art] .sg-key{font-family:var(--sg-font);border:3px solid #1b1640;border-radius:10px;box-shadow:inset 0 2px 0 #fff,0 4px 0 #1b1640}' +
    'html[data-sg-art] .sg-overlay{animation:sg-art-in .34s cubic-bezier(.34,1.56,.64,1);backdrop-filter:blur(6px)}' +
    '@keyframes sg-art-in{from{transform:scale(.86)}to{transform:none}}' +
    'html[data-sg-art="0"] :is(.sg-btn,.sg-panel,.sg-key,.sg-overlay){box-shadow:0 4px 0 #1b1640;backdrop-filter:none}' +
    'html[data-sg-art-light] .sg-overlay{backdrop-filter:none}' +
    'html[data-sg-motion="reduce"][data-sg-art] .sg-overlay{animation:none}';

  const perf = () => W.performance?.now ? W.performance.now() : Date.now();
  const reduced = () => !!Kit.motion?.reduced?.();
  const frozen = () => ready && !reduced() && perf() < hitUntil;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const doc = () => W.document;

  art.rand = () => {
    rng = rng + 0x6d2b79f5 | 0;
    let t = M.imul(rng ^ rng >>> 15, 1 | rng);
    t = t + M.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };

  art.pal = Object.freeze({
    ink: '#1b1640',
    sky: '#7ec8ff', skyDeep: '#2f6fe0',
    grass: '#3ecf6e', grassDeep: '#1f9a4a',
    gold: '#ffcc00', good: '#3ddc84', bad: '#ff5470',
    team: Object.freeze(['#0072B2', '#E69F00', '#009E73', '#CC79A7']),
    ui: '#fff7ea', uiInk: '#1b1640', uiSoft: '#ffe3b0'
  });

  const hexToRgb = hex => {
    let h = String(hex || '');
    if (h[0] === '#') h = h.slice(1);
    const n = parseInt(h, 16);
    return h.length === 6 && n === n ? [n >> 16, (n >> 8) & 255, n & 255] : null;
  };
  const rgbToHex = (r, g, b) => '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  art.shade = (hex, amt) => {
    amt = M.round(clamp(+amt || 0, -1, 1) * 50) / 50;
    const key = hex + ':' + amt;
    if (shadeCache[key]) return shadeCache[key];
    const rgb = hexToRgb(hex);
    if (!rgb) return hex;
    for (let i = 0; i < 3; i++) rgb[i] = (amt < 0 ? rgb[i] * (1 + amt) : rgb[i] + (255 - rgb[i]) * amt) | 0;
    return shadeCache[key] = rgbToHex(rgb[0], rgb[1], rgb[2]);
  };
  art.stops = () => THEMES[themeName] || THEMES.day;

  function makeCanvas(w, h) {
    const Ctor = W.OffscreenCanvas;
    let c = null;
    w = M.max(1, w | 0); h = M.max(1, h | 0);
    if (typeof Ctor === 'function') { try { c = new Ctor(w, h); } catch { c = null; } }
    if (!c) c = doc().createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  const calcLineScale = a => {
    const s = (W.devicePixelRatio || 1) / (a || 1);
    return s > 0 && s < 8 ? s : 1;
  };
  const currentBucket = () => M.round((W.devicePixelRatio || 1) * (fitView?.scale || 1) * 4) / 4 || 1;
  const clearCache = () => { cache.clear(); tinted.length = 0; pixels = 0; };
  const clearTextCache = () => {
    cache.forEach((rec, id) => {
      if (id.startsWith('t:')) { cache.delete(id); pixels -= rec.area; }
    });
  };
  const syncBucket = () => {
    const b = currentBucket();
    if (b !== bucket) { bucket = b; clearCache(); }
    cachedLineScale = calcLineScale(fitView ? (fitView.scale || 1) * (fitView.dpr || 1) : 1);
  };
  const capPixels = () => tier === 0 ? 8e6 : 16e6;
  function evict() {
    const cap = capPixels();
    while (pixels > cap && cache.size) {
      const first = cache.keys().next().value;
      const rec = cache.get(first);
      pixels -= rec.area;
      if (rec.ti != null && tinted[rec.ti] === rec) tinted[rec.ti] = null;
      cache.delete(first);
    }
  }
  function getCached(id) {
    const hit = cache.get(id);
    if (hit && pixels > capPixels() * 0.75) { cache.delete(id); cache.set(id, hit); }
    return hit;
  }
  function bakeCanvas(id, bw, bh, pad, sc, draw) {
    const cnv = makeCanvas(M.ceil((bw + pad * 2) * sc), M.ceil((bh + pad * 2) * sc)), c = cnv.getContext('2d');
    if (c) {
      c.setTransform?.(sc, 0, 0, sc, pad * sc, pad * sc);
      c.lineJoin = c.lineCap = 'round';
      const prevScale = bakeScale;
      bakeScale = sc;
      try { draw(c, bw, bh); } finally { bakeScale = prevScale; }
    }
    const rec = { canvas: cnv, w: bw, h: bh, ox: pad, oy: pad, area: cnv.width * cnv.height };
    pixels += rec.area; cache.set(id, rec); evict();
    return rec;
  }
  function sprite(key, w, h, draw, opt = NO) {
    if (!ready) return { canvas: null, w: w | 0, h: h | 0, ox: 0, oy: 0 };
    syncBucket();
    const pad = opt.pad || 0, sc = opt.scale || bucket || 1;
    const bw = M.max(1, M.round(w)), bh = M.max(1, M.round(h));
    const id = key + '@' + bw + 'x' + bh + '@' + sc;
    return getCached(id) || bakeCanvas(id, bw, bh, pad, sc, draw);
  }
  art.sprite = sprite;
  art.textSprite = (text, font, color, stroke, strokeW) => {
    if (!ready) return { canvas: null, w: 0, h: 0, ox: 0, oy: 0 };
    syncBucket();
    const str = String(text ?? ''), f = font || '700 28px Fredoka', fill = color || '#fff';
    const m = /(\d+(?:\.\d+)?)px/i.exec(f), px = m ? +m[1] : 28, b = bucket || 1;
    if (stroke && typeof stroke === 'object') { strokeW = stroke.width; stroke = stroke.color || art.pal.ink; }
    const sc = stroke ? String(stroke) : '', sw = sc ? (strokeW != null ? +strokeW : M.max(2, M.round(px * 0.14))) : 0;
    const id = 't:' + str + '|' + f + '|' + fill + '|' + sc + '|' + sw + '@' + b;
    const hit = getCached(id);
    if (hit) return hit;
    if (!measureCtx) measureCtx = makeCanvas(1, 1).getContext('2d');
    let tw = 0;
    if (measureCtx) { measureCtx.font = f; try { tw = measureCtx.measureText(str).width || 0; } catch {} }
    const pad = M.ceil(sw) + 2, bw = M.max(1, M.ceil((tw || px * M.max(1, str.length) * 0.6) + pad * 2));
    const bh = M.max(1, M.ceil(px * 1.35 + pad * 2));
    return bakeCanvas(id, bw, bh, 0, b, (c, w, h) => {
      c.font = f; c.textAlign = 'center'; c.textBaseline = 'middle';
      if (sc) { c.lineWidth = sw; c.strokeStyle = sc; c.strokeText(str, w / 2, h / 2); }
      c.fillStyle = fill; c.fillText(str, w / 2, h / 2);
    });
  };
  art.bake = (key, w, h, draw) => sprite('bake:' + key, w, h, draw);
  art.blit = (ctx, s, x, y, o = NO) => {
    if (!ctx || !s?.canvas) return;
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    ctx.translate(x, y);
    if (o.rot) ctx.rotate(o.rot);
    if (o.sx != null || o.sy != null) ctx.scale(o.sx ?? 1, o.sy ?? 1);
    ctx.drawImage(s.canvas, -(s.w / 2 + s.ox), -(s.h / 2 + s.oy), s.w + s.ox * 2, s.h + s.oy * 2);
    ctx.restore();
  };

  art.round = (ctx, x, y, w, h, r) => {
    r = M.max(0, M.min(r || 0, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  art.blob = (ctx, x, y, r, wobble = 0, phase = 0) => {
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const a = i / 10 * TAU, rr = r * (1 + wobble * M.sin(a * 3 + phase));
      const px = x + M.cos(a) * rr, py = y + M.sin(a) * rr;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
  };
  function lineScale(ctx) {
    if (bakeScale > 0) return calcLineScale(bakeScale);
    if (fitView && ctx === fitView.ctx) return cachedLineScale;
    let a = 1;
    try { a = ctx.getTransform?.().a || 1; } catch {}
    return calcLineScale(a);
  }
  art.outlined = (ctx, fill, lineW) => {
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = art.pal.ink;
    ctx.lineWidth = (lineW || 3) * lineScale(ctx);
    ctx.lineJoin = 'round';
    ctx.stroke();
  };
  const rad = (key, w, h, c0, c1, a, b) => sprite(key, w, h, (c, sw, sh) => {
    const g = c.createRadialGradient(sw / 2, sh / 2, sw * a, sw / 2, sh / 2, sw * b);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    c.fillStyle = g; c.fillRect(0, 0, sw, sh);
  });
  const lin = (key, w, h, stops) => sprite(key, w, h, (c, sw, sh) => {
    const g = c.createLinearGradient(0, 0, 0, sh), n = stops.length;
    for (let i = 0; i < n; i++) g.addColorStop(n < 2 ? 0 : i / (n - 1), stops[i]);
    c.fillStyle = g; c.fillRect(0, 0, sw, sh);
  });
  art.gloss = (ctx, x, y, w, h) => {
    if (!ready || !ctx) return;
    const s = lin('gloss', 32, 16, ['rgba(255,255,255,.75)', 'rgba(255,255,255,0)']);
    if (s.canvas) ctx.drawImage(s.canvas, x, y, w, h * 0.46);
  };
  art.shadow = (ctx, x, y, w, h, alpha) => {
    if (!ready || !ctx) return;
    const s = rad('shadow', 64, 32, 'rgba(27,22,64,.5)', 'rgba(27,22,64,0)', 0.02, 0.5);
    if (!s.canvas) return;
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * (alpha ?? 0.55);
    ctx.drawImage(s.canvas, x - w * 0.08, y + h * 0.72, w * 1.16, M.max(8, h * 0.28));
    ctx.globalAlpha = prev;
  };
  art.glow = (color, radius) => {
    radius = M.max(4, radius | 0 || 32);
    if (!ready) return { canvas: null, w: 0, h: 0, ox: 0, oy: 0 };
    if (tier === 0) {
      return sprite('flat:' + color, radius, radius, (c, w, h) => {
        c.fillStyle = color; c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, TAU); c.fill();
      });
    }
    return rad('glow:' + color + ':' + radius, radius * 2, radius * 2, color, 'rgba(0,0,0,0)', 0, 0.5);
  };
  art.vignette = (ctx, w, h, strength) => {
    if (!ready || !ctx || tier <= 1) return;
    strength = strength ?? 0.45;
    const s = rad('vig:' + strength, 128, 128, 'rgba(0,0,0,0)', 'rgba(10,8,30,' + strength + ')', 0.28, 0.72);
    if (s.canvas) ctx.drawImage(s.canvas, 0, 0, w, h);
  };
  art.sky = (key, w, h, stops) => lin('sky:' + key, w, h, stops && stops.length >= 2 ? stops : ['#7ec8ff', '#fff3c4']);
  art.layer = (s, factor) => {
    const index = layerCount++;
    let heldX = 0, heldY = 0, has = false;
    return {
      draw(ctx, camX, camY) {
        if (!ctx || !s?.canvas || (tier === 0 && index > 0) || (tier === 1 && index > 1)) return;
        const f = tier === 0 || reduced() ? 0 : factor || 0;
        if (frozen() && has) { camX = heldX; camY = heldY; }
        else { heldX = camX; heldY = camY; has = true; }
        const w = s.w, h = s.h;
        const x0 = ((-camX * f) % w + w) % w - w, y0 = ((-camY * f) % h + h) % h - h;
        for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) ctx.drawImage(s.canvas, x0 + x * w, y0 + y * h, w, h);
      }
    };
  };

  function shapePath(c, kind, w, h) {
    const cx = w / 2, cy = h / 2;
    c.beginPath();
    if (kind === 1) {
      for (let i = 0; i < 10; i++) {
        const a = -1.5708 + i * 0.62832, p = i % 2 ? cx * 0.42 : cx * 0.92;
        if (i) c.lineTo(cx + M.cos(a) * p, cy + M.sin(a) * p);
        else c.moveTo(cx + M.cos(a) * p, cy + M.sin(a) * p);
      }
      c.closePath();
    } else if (kind === 2) c.rect(w * 0.2, h * 0.32, w * 0.6, h * 0.28);
    else if (kind === 3) { c.rect(cx - 1, 1, 2, h - 2); c.rect(1, cy - 1, w - 2, 2); }
    else c.arc(cx, cy, kind === 4 ? cx * 0.78 : cx * 0.62, 0, TAU);
  }
  function tintedShape(kind, ci) {
    const slot = ci * 5 + kind;
    let hit = tinted[slot];
    if (!hit) {
      const color = COLORS[ci] || '#fff';
      hit = sprite('pt:' + slot, 16, 16, (c, w, h) => { c.fillStyle = color; shapePath(c, kind, w, h); c.fill(); });
      hit.ti = slot;
      tinted[slot] = hit;
    }
    return hit;
  }
  const colorIndex = color => { let i = COLORS.indexOf(color); if (i < 0) { i = COLORS.length; COLORS.push(color); } return i; };
  const particleCap = () => reduced() || tier <= 0 ? 60 : tier === 1 ? 250 : 600;
  art.fx = maxCap => {
    const N = M.max(1, M.min(600, maxCap || 600)), S = 9, buf = new Float32Array(N * S);
    let n = 0;
    const limit = () => M.min(N, particleCap());
    return {
      burst(x, y, o = NO) {
        if (!ready) return;
        const lim = limit(), count = o.n || 8, life = o.life || 0.6, speed = o.speed || 180, size = o.size || 6;
        const shape = o.shape === 'star' ? 1 : o.shape === 'confetti' ? 2 : o.shape === 'spark' ? 3 : o.shape === 'smoke' ? 4 : 0;
        const ci = colorIndex(o.color || '#fff'), fade = reduced();
        for (let i = 0; i < count && n < lim; i++) {
          const a = art.rand() * TAU, sp = fade ? 0 : speed * (0.45 + art.rand() * 0.7), k = n * S;
          buf[k] = x; buf[k + 1] = y;
          buf[k + 2] = M.cos(a) * sp; buf[k + 3] = M.sin(a) * sp;
          buf[k + 4] = life * (0.6 + art.rand() * 0.5); buf[k + 5] = life;
          buf[k + 6] = size * (0.6 + art.rand() * 0.7); buf[k + 7] = shape; buf[k + 8] = ci;
          n++;
        }
      },
      update(dt) {
        if (!ready || frozen()) return;
        const lim = limit();
        if (n > lim) n = lim;
        for (let i = 0; i < n; i++) {
          const k = i * S, life = buf[k + 4] - dt;
          if (life <= 0) {
            n--;
            if (i < n) buf.copyWithin(k, n * S, n * S + S);
            i--;
            continue;
          }
          if (reduced()) buf[k + 2] = buf[k + 3] = 0;
          buf[k + 4] = life;
          buf[k] += buf[k + 2] * dt;
          buf[k + 1] += buf[k + 3] * dt;
        }
      },
      draw(ctx) {
        if (!ready || !ctx) return;
        const prev = ctx.globalAlpha;
        for (let i = 0; i < n; i++) {
          const k = i * S, a = buf[k + 5] ? buf[k + 4] / buf[k + 5] : 0;
          if (a <= 0) continue;
          const spr = tintedShape(buf[k + 7] | 0, buf[k + 8] | 0);
          if (!spr.canvas) continue;
          const size = buf[k + 6];
          ctx.globalAlpha = prev * (a > 1 ? 1 : a);
          ctx.drawImage(spr.canvas, buf[k] - size / 2, buf[k + 1] - size / 2, size, size);
        }
        ctx.globalAlpha = prev;
      }
    };
  };

  art.shake = {
    add(v) {
      if (!ready || reduced()) return;
      sh.trauma = M.min(0.6, sh.trauma + clamp(+v || 0, 0, 1));
    },
    update(dt) {
      if (!ready || reduced()) { sh.trauma = sh.x = sh.y = 0; return; }
      if (frozen()) return;
      sh.trauma = M.max(0, sh.trauma - dt / 0.4);
      const mag = sh.trauma * sh.trauma * 14, a = art.rand() * TAU;
      sh.x = M.cos(a) * mag; sh.y = M.sin(a) * mag;
    },
    apply(ctx) { if (ctx && (sh.x || sh.y)) ctx.translate(sh.x, sh.y); }
  };
  art.hitstop = ms => {
    if (!ready || reduced()) return;
    const t = perf() + clamp(+ms || 0, 0, 400);
    if (t > hitUntil) hitUntil = t;
  };
  art.spring = (k = 220, damp = 14) => {
    k = k || 220;
    const o = {
      sx: 1, sy: 1, v: 0,
      kick(v) {
        if (!ready) return;
        if (reduced()) { o.sx = o.sy = 1; o.v = 0; return; }
        o.v += +v || 0;
      },
      update(dt) {
        if (!ready) return;
        if (reduced()) { o.sx = o.sy = 1; o.v = 0; return; }
        if (frozen()) return;
        o.v = (o.v + (1 - o.sy) * k * dt) * M.exp(-damp * dt);
        o.sy = M.max(0.35, o.sy + o.v * dt);
        o.sx = 1 / M.sqrt(o.sy);
      }
    };
    return o;
  };
  const blinkShared = { on: false };
  art.blink = slot => {
    if (!ready || reduced()) return 0;
    const s = slot || blinkShared;
    if (!s.on) { s.on = true; s.t = s.v = s.then = 0; s.next = 2 + art.rand() * 3; }
    const now = perf();
    if (s.then) {
      const dt = (now - s.then) / 1000;
      if (dt > 0 && dt < 0.25 && !frozen()) {
        s.t += dt;
        if (s.t >= s.next) { s.t = 0; s.next = 2 + art.rand() * 3; }
        const left = s.next - s.t;
        s.v = left < 0.14 ? M.sin((1 - left / 0.14) * 3.14159265) : 0;
      }
    }
    s.then = now;
    return s.v || 0;
  };

  function pop(text, x, y, o = NO) {
    if (!ready) return;
    if (!slots) slots = Array.from({ length: 24 }, () => ({ text: '', x: 0, y: 0, life: 0, max: 0.8, color: '#fff', size: 28 }));
    const p = slots.find(s => s.life <= 0) || slots[0];
    p.text = String(text); p.x = x; p.y = y; p.max = p.life = 0.8; p.color = o.color || '#fff'; p.size = o.size || 28;
  }
  pop.update = dt => {
    if (!slots || frozen()) return;
    for (const p of slots) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (!reduced()) p.y -= 46 * dt;
    }
  };
  pop.draw = ctx => {
    if (!slots || !ctx) return;
    const prev = ctx.globalAlpha;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 4; ctx.strokeStyle = art.pal.ink;
    for (const p of slots) {
      if (p.life <= 0) continue;
      const a = p.life / p.max;
      ctx.globalAlpha = prev * (a > 1 ? 1 : a);
      ctx.font = '700 ' + (p.size | 0) + 'px Fredoka';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.restore();
    ctx.globalAlpha = prev;
  };
  art.pop = pop;

  function flash(color, ms) {
    if (!ready || reduced()) return;
    const now = perf();
    if (now - fl.last < 334) return;
    fl.last = now;
    fl.color = color || '#ffffff';
    fl.t = fl.ms = clamp(+ms || 140, 40, 400);
  }
  flash.update = dt => {
    if (frozen() || fl.t <= 0) return;
    fl.t = M.max(0, fl.t - dt * 1000);
  };
  flash.draw = (ctx, w, h) => {
    if (!ctx || fl.t <= 0 || reduced()) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = M.min(0.4, 0.4 * (fl.t / fl.ms));
    ctx.fillStyle = fl.color;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  };
  art.flash = flash;

  const isLight = () => {
    try { const v = Kit.store('site').get('gfx-light', 0); return v === true || v === 1 || v === '1'; } catch { return false; }
  };
  const weak = () => {
    const n = W.navigator;
    return !!n && ((typeof n.hardwareConcurrency === 'number' && n.hardwareConcurrency <= 2) || (typeof n.deviceMemory === 'number' && n.deviceMemory <= 2));
  };
  function paintTier() {
    const el = doc()?.documentElement;
    if (!el?.setAttribute) return;
    el.setAttribute('data-sg-art', String(tier));
    if (weak() || isLight()) el.setAttribute('data-sg-art-light', '1');
    else el.removeAttribute?.('data-sg-art-light');
  }
  function setTier(n) {
    n = clamp(n, 0, 2);
    if (n === tier) return;
    tier = n;
    paintTier();
    clearCache();
    try { Kit.store('art').set('tier', n); } catch {}
    for (const fn of listeners) fn(tier);
  }
  art.quality = {
    get tier() { return tier; },
    on(fn) {
      listeners.push(fn);
      return () => { const i = listeners.indexOf(fn); if (i !== -1) listeners.splice(i, 1); };
    },
    frame(ms) {
      if (!ready) return;
      const now = perf();
      if (now - t0 < 3000 || doc()?.hidden) return;
      if (!(ms > 0) || ms > 250) { badSince = goodSince = 0; ema = null; return; }
      ema = ema == null ? ms : ema * 0.9 + ms * 0.1;
      if (ema > 22) {
        goodSince = 0;
        if (!badSince) badSince = now;
        else if (now - badSince >= 2000 && tier > 0) { setTier(tier - 1); badSince = now; }
      } else if (ema < 14) {
        badSince = 0;
        if (!goodSince) goodSince = now;
        else if (now - goodSince >= 8000 && now - lastUp >= 20000 && tier < startTier) {
          setTier(tier + 1); lastUp = goodSince = now;
        }
      } else badSince = goodSince = 0;
    }
  };

  art.loop = (update, render, opts) => {
    let last = 0, seen = false;
    return Kit.loop(update, alpha => {
      const now = perf();
      if (seen) art.quality.frame(now - last);
      seen = true; last = now;
      render?.(alpha);
    }, opts);
  };

  function inject() {
    const d = doc();
    if (!d?.createElement || d.getElementById?.('sg-art')) return;
    const s = d.createElement('style');
    s.id = 'sg-art';
    s.textContent = CSS;
    (d.head || d.documentElement).appendChild(s);
  }
  art.init = (opt = NO) => {
    viewCanvas = opt.canvas || viewCanvas;
    if (opt.theme && THEMES[opt.theme]) themeName = opt.theme;
    inject();
    if (!ready) {
      ready = true;
      let saved = null;
      try { saved = Kit.store('art').get('tier'); } catch {}
      const capTier = (weak() || isLight()) ? 1 : 2;
      tier = saved === 0 || saved === 1 || saved === 2 ? saved : capTier;
      startTier = M.max(tier, capTier);
      try { Kit.store('art').set('tier', tier); } catch {}
      t0 = perf();
      if (Kit.fit && !fitWrapped) {
        fitWrapped = true;
        const orig = Kit.fit;
        Kit.fit = function (canvas, width, height, opts) {
          const origOnResize = opts?.onResize;
          const wrappedOpts = Object.assign({}, opts, {
            onResize: v => { fitView = v; syncBucket(); origOnResize?.(v); }
          });
          const view = orig.call(this, canvas, width, height, wrappedOpts);
          fitView = view;
          syncBucket();
          return view;
        };
      }
      doc()?.fonts?.ready?.then?.(clearTextCache, () => {});
    }
    paintTier();
    syncBucket();
  };

  Kit.art = art;
})();
