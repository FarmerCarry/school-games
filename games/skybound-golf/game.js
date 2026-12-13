/* Skybound Golf (ضربة إلى الفضاء) — 9-hole 3D sky-island golf controller,
 * instant Hole 1 play, 1-button power swing, dual forward/slingshot drag & Kit integration. */
(() => {
  'use strict';

  const W = window, D = document, P = W.GolfPhysics, A = W.SkyboundArt, J = Kit.juice, M = Math, TAU = M.PI * 2;
  const $ = id => D.getElementById(id), txt = (id, v) => ($(id).textContent = v), hid = (id, v) => ($(id).hidden = v);
  const on = (id, fn) => $(id).addEventListener('click', fn), onW = (ev, fn) => W.addEventListener(ev, fn);
  const clamp = P.clamp, clamp01 = v => clamp(v, 0, 1);
  const wrapA = a => ((a = (a + M.PI) % TAU) < 0 ? a + TAU - M.PI : a - M.PI);

  const canvas = $('game'), ui = $('ui'), pFill = $('power-fill'), pSweet = $('power-sweet'), pPct = $('power-pct');
  const shotBar = $('shot-bar'), shotHint = $('shot-hint'), coachEl = $('coach-hint');
  const swingBtn = $('swing-btn'), swingLbl = $('swing-lbl');
  const calloutEl = $('callout'), bannerEl = $('hole-banner'), gfxBtn = $('gfx-toggle'), camBtn = $('cam-toggle');

  $('stars-hud').innerHTML = '<svg class="pip"><use href="#ss"/></svg>'.repeat(3);
  const pipEls = Array.from(D.querySelectorAll('#stars-hud .pip'));
  const HOLES = P.HOLES, SKINS = P.SKINS, ZONES = P.ZONES, COURSE_PAR = P.TOTAL_PAR;

  /* Save, DDA & Light Graphics */
  const SAVE_KEY = P.SAVE_KEY, store = Kit.store('skybound-golf');
  let save = P.sanitizeSave(store.get(SAVE_KEY, null)), saveDirty = false, view = null, dirty = true;
  const saveStatus = Kit.saveStatus({ retry: persist });
  function persist() {
    if (store.set(SAVE_KEY, save) === false) { saveDirty = true; saveStatus.failed(); return false; }
    saveDirty = false; saveStatus.saved(); return true;
  }

  const dda = Kit.dda('skybound-golf', { id: 'main', target: 0.72, tiers: 5 });
  const ddaParams = () => ({ cupScale: dda.value(1.14, 0.94), previewScale: dda.value(1.25, 0.80), gateScale: dda.value(0.78, 1.15) });

  const syncGfxUI = onL => { gfxBtn.setAttribute('aria-pressed', String(onL)); gfxBtn.title = onL ? 'الرسوم الخفيفة مفعّلة' : 'الرسوم الخفيفة'; };
  const gfx = typeof Kit.gfx === 'function'
    ? Kit.gfx('skybound-golf', { apply: onL => { syncGfxUI(onL); view?.setLightMode(onL); dirty = true; } })
    : { light: false, set() {} };
  syncGfxUI(!!gfx.light);

  /* Bespoke Golf Foley (Zero-BGM: strictly silent while aiming, paused & on modals) */
  const au = Kit.audio;
  const tn = (freq, to, type, dur, vol, delay = 0) => au?.tone?.({ freq, to, type, dur, vol, delay });
  const nz = (dur, vol, filter, to, delay = 0) => au?.noise?.({ dur, vol, filter, to, delay });
  const sfxStrike = p => {
    p = clamp01(p);
    if (p < 0.38) { tn(390 + p * 160, 155, 'sine', 0.065, 0.22); nz(0.014, 0.11, 2100, 750); }
    else if (p < 0.72) { J.impact(p * 0.68); tn(940, 420, 'triangle', 0.075, 0.16); }
    else { J.impact(p); J.whoosh(p * 0.72); tn(1680, 1120, 'triangle', 0.09, 0.17); tn(2480, 1760, 'sine', 0.055, 0.08); }
  };
  const sfxCup = (res, maxed) => {
    if (maxed) return J.fail();
    tn(980, 760, 'triangle', 0.045, 0.22); tn(1260, 880, 'triangle', 0.045, 0.2, 0.055);
    tn(820, 520, 'triangle', 0.05, 0.18, 0.11); tn(215, 92, 'sine', 0.12, 0.28, 0.16);
    res && (res.medal === 'hio' || res.medal === 'eagle' || res.medal === 'birdie') ? J.levelUp() : J.star(clamp(res?.stars || 1, 1, 3));
  };

  /* Skin Swatches */
  const SKIN_SVGS = {
    fireball: '<circle cx="32" cy="34" r="21" fill="#ff4d1a" stroke="#fff3a8" stroke-width="3"/><circle cx="28" cy="30" r="11" fill="#fa2"/><circle cx="26" cy="28" r="5" fill="#fff599"/>',
    disco: '<circle cx="32" cy="32" r="22" fill="#3ef2ff" stroke="#fff" stroke-width="3"/><path d="M16 18h12v12H16z" fill="#ff52d9"/><path d="M34 18h12v12H34z" fill="#ffe44d"/><path d="M22 34h14v12H22z" fill="#9c6bff"/>',
    planet: '<circle cx="32" cy="32" r="18" fill="#249eff" stroke="#fff" stroke-width="2.5"/><circle cx="25" cy="27" r="6" fill="#4ce875"/><circle cx="39" cy="36" r="5" fill="#4ce875"/><ellipse cx="32" cy="33" rx="28" ry="8" fill="none" stroke="#ffd426" stroke-width="4" transform="rotate(-18 32 33)"/>',
    star: '<polygon points="32,7 39,23 57,25 43,37 47,55 32,45 17,55 21,37 7,25 25,23" fill="#ffd524" stroke="#fff9c4" stroke-width="3"/>',
    classic: '<circle cx="32" cy="32" r="22" fill="#fff" stroke="#ffd426" stroke-width="3.5"/><path d="M24 25h.1M36 23h.1M30 35h.1M41 36h.1" stroke="#c8d6ec" stroke-width="5" stroke-linecap="round"/>'
  };

  /* State */
  let phase = 'aim', modalKind = '', modalReturn = '';
  let paused = false, overview = false, live = false, failed = false, ctxLost = false, loop = null;
  let holeIndex = 0, sim = null;
  const tourStrokes = HOLES.map(() => null), tourStars = HOLES.map(() => 0);

  let t = 0, renderDt = 0, introT = 0, holedT = 0, hitStop = 0, snap = true;
  let aimYaw = 0, camYaw = 0, aimCueMs = 0, trajDirty = true, calloutTimer = 0;
  let aimPreview = { points: [], landing: null };
  let holeCommitted = false, newRecord = false, roundOpen = false, tutStart = false, tutDone = false;

  const drag = { active: false, id: -1, sx: 0, sy: 0, dist: 0, power: 0, baseYaw: 0, mode: '' };
  const orbit = { active: false, id: -1, lx: 0 };
  const kbCharge = { active: false, code: '', t: 0, power: 0, tapMode: false, ptrId: -1, ptrAt: 0 };

  const pops = Array.from(D.querySelectorAll('#world-pops .world-pop'), el => ({ el, active: false, x: 0, y: 0, dy: 0, lastY: 0, life: 0, max: 0.95 }));
  let hudHoleId = -1, hudStrokes = -1, hudStars = -1, hudScore = '', lastPow = -1, lastChg = false, lastTap = false;

  const focusCanvas = () => { try { canvas.focus({ preventScroll: true }); } catch {} };
  const activePower = () => (drag.active && drag.dist >= 14 ? drag.power : kbCharge.active ? kbCharge.power : 0);
  const starSvg = (n, cls) => [1, 2, 3].map(i => `<svg class="${cls}${i <= n ? ' on' : ''}"><use href="#ss"/></svg>`).join('');

  function tourTotals() {
    let st = 0, rel = 0, done = 0;
    for (let i = 0; i < HOLES.length; i++) if (tourStrokes[i] != null) { st += tourStrokes[i]; rel += tourStrokes[i] - HOLES[i].par; done++; }
    const cur = sim && sim.phase !== 'holed' && tourStrokes[holeIndex] == null ? sim.strokes : 0;
    return { strokes: st + cur, par: COURSE_PAR, rel, done };
  }

  /* Pooled World Pops & Callout */
  function spawnPop(text, ev, dy, cls) {
    const p = view?.project(ev.x, ev.y + dy, ev.z);
    if (!p?.visible) return;
    let slot = pops[0];
    for (const s of pops) { if (!s.active) { slot = s; break; } if (s.life < slot.life) slot = s; }
    const px = M.round(clamp(p.x, 60, (W.innerWidth || 1280) - 60)), py = M.round(clamp(p.y, 76, (W.innerHeight || 720) - 96));
    Object.assign(slot, { active: true, x: px, y: py, dy: 0, lastY: py, life: slot.max });
    slot.el.className = 'world-pop' + (cls ? ' ' + cls : '');
    slot.el.textContent = text; slot.el.style.opacity = '1';
    slot.el.style.transform = `translate3d(${px}px,${py}px,0) translate(-50%,-50%)`;
    slot.el.hidden = false;
  }
  const clearPops = () => { for (const p of pops) { p.active = false; p.el.hidden = true; } };
  function updatePops(dt) {
    const red = Kit.motion.reduced();
    for (const p of pops) {
      if (!p.active) continue;
      if ((p.life -= dt) <= 0) { p.active = false; p.el.hidden = true; continue; }
      if (!red) {
        p.dy -= 48 * dt;
        const ny = M.round(p.y + p.dy);
        if (ny !== p.lastY) { p.lastY = ny; p.el.style.transform = `translate3d(${p.x}px,${ny}px,0) translate(-50%,-50%)`; }
      }
      p.el.style.opacity = String(clamp01(p.life / (p.max * 0.45)));
    }
  }
  const showCallout = (text, cls, dur = 1.85) => {
    calloutEl.className = cls || ''; calloutEl.textContent = text; calloutEl.hidden = false;
    calloutTimer = dur; txt('announce', text);
  };

  /* UI & Modals */
  const refreshHudCoins = () => { txt('hud-coins', Kit.fmt(save.coins)); };
  function updateSweetSpot() {
    if (!sim) return;
    const d = M.hypot(sim.hole.cup.x - sim.ball.x, sim.hole.cup.z - sim.ball.z);
    const ideal = clamp(M.pow(d / 25, 0.72), 0.18, 0.86);
    pSweet.style.left = M.round(clamp(ideal - 0.08, 0.04, 0.80) * 100) + '%';
  }
  function updatePowerUI(pwr, chg) {
    const pct = M.round(clamp01(pwr) * 100);
    if (pct !== lastPow) { lastPow = pct; pFill.style.transform = `scaleX(${clamp01(pwr).toFixed(3)})`; pPct.textContent = pct + '%'; }
    const tap = !!(kbCharge.active && kbCharge.tapMode);
    if (chg !== lastChg || tap !== lastTap) {
      lastChg = chg; lastTap = tap; shotBar.classList.toggle('charging', chg);
      swingLbl.textContent = tap ? 'اضرب الآن!' : chg ? 'أفلت!' : 'اضرب!';
      shotHint.innerHTML = tap
        ? 'اضغط <span class="sg-key">مسافة</span> أو اضرب الآن للإطلاق · <span class="sg-key">Esc</span> إلغاء'
        : chg
          ? 'أفلت للضرب · <span class="sg-key">Esc</span> للإلغاء'
          : 'اسحب للضرب · أو <span class="sg-key">مسافة</span> / اضرب! · <span class="sg-key">Esc</span> إلغاء';
    }
  }
  function updateHUD(force) {
    if (!sim) return;
    const h = sim.hole, got = sim.collectedStars.length, tt = tourTotals();
    if (force || h.id !== hudHoleId) { hudHoleId = h.id; txt('hole-label', `الحفرة ${h.id}/${HOLES.length} · بار ${h.par}`); }
    if (force || sim.strokes !== hudStrokes) { hudStrokes = sim.strokes; txt('strokes-val', String(sim.strokes)); }
    if (force || got !== hudStars) { hudStars = got; pipEls.forEach((el, i) => el.classList.toggle('got', i < got)); }
    const sTxt = tt.done === 0 || tt.rel === 0 ? 'E' : (tt.rel > 0 ? '+' + tt.rel : String(tt.rel));
    if (force || sTxt !== hudScore) {
      hudScore = sTxt; const sb = $('score-badge'); sb.textContent = sTxt;
      sb.classList.toggle('under', tt.done > 0 && tt.rel < 0); sb.classList.toggle('over', tt.done > 0 && tt.rel > 0);
    }
    if (force) refreshHudCoins();
    // Always show visual coach hint on Hole 1 shot 1 of every fresh page load (ignore shared-PC save)
    const showCoach = !paused && !modalKind && phase === 'aim' && holeIndex === 0 && sim.strokes === 0 && !tutDone;
    coachEl.hidden = !showCoach;
    if (showCoach && !tutStart) { tutStart = true; Kit.stats.tutorial('start'); }
  }
  function syncChrome() {
    ui.dataset.phase = phase;
    hid('hud', false);
    bannerEl.hidden = phase !== 'intro' || paused || !!modalKind;
    shotBar.hidden = phase !== 'aim' || paused || !!modalKind;
    if (phase !== 'aim' || paused || modalKind) coachEl.hidden = true;
    camBtn.setAttribute('aria-pressed', String(overview));
    dirty = true;
  }
  function setModal(kind) {
    modalKind = kind || '';
    if (modalKind) { calloutEl.hidden = true; calloutTimer = 0; }
    hid('modal', !modalKind);
    ['pause', 'result', 'scorecard', 'holes', 'skins'].forEach(k => hid(k + '-content', modalKind !== k));
    hid('close-modal', modalKind === 'result' || modalKind === 'scorecard');
    if (modalKind === 'pause') txt('modal-heading', 'إيقاف مؤقت');
    else if (modalKind === 'holes') { txt('modal-heading', 'اختر الحفرة'); renderHolesGrid(); }
    else if (modalKind === 'skins') { txt('modal-heading', 'كرات الغولف'); renderSkinsGrid(); }
    else if (modalKind === 'scorecard') { txt('modal-heading', 'بطاقة الجولة'); renderScorecard(); }
    syncChrome();
  }
  const closeSubModal = () => (modalReturn === 'pause' || modalReturn === 'result') ? setModal(modalReturn) : (setModal(''), updateHUD(true), focusCanvas());

  function renderHolesGrid() {
    $('holes-grid').innerHTML = ['meadow', 'clouds', 'space'].map(zid =>
      `<div class="zg"><div class="zt ${zid}">${ZONES[zid].nameAr}</div><div class="zc">${HOLES.map((h, i) => {
        if (h.zone !== zid) return '';
        const k = String(h.id), best = save.bestStrokes[k], st = clamp(save.bestStars[k] | 0, 0, 3);
        return `<button type="button" class="hc${i === holeIndex ? ' cur' : ''}" data-hole="${i}"><div class="hct"><span>#${h.id}</span><span>بار ${h.par}</span></div><div class="hcn">${h.nameAr}</div><div class="hcm">${best ? 'الأفضل: ' + best : 'جديدة'}</div><div class="ms">${starSvg(st, 'i')}</div></button>`;
      }).join('')}</div></div>`
    ).join('');
  }
  function renderSkinsGrid() {
    txt('skins-coins', Kit.fmt(save.coins));
    $('skins-grid').innerHTML = SKINS.map(sk => {
      const own = save.skins.includes(sk.id), eq = save.skin === sk.id, afford = save.coins >= sk.cost;
      const tag = eq ? 'مفعّلة' : own ? 'اختر' : `<svg class="i"><use href="#sc"/></svg><span dir="ltr">${Kit.fmt(sk.cost)}</span>`;
      return `<button type="button" class="sc${eq ? ' eq' : own ? ' own' : ''}${!own && !afford ? ' poor' : ''}" data-skin="${sk.id}"><svg class="sw" viewBox="0 0 64 64">${SKIN_SVGS[sk.id]}</svg><span class="sn2">${sk.nameAr}</span><span class="st2">${tag}</span></button>`;
    }).join('');
  }
  function onSelectSkin(id) {
    const res = save.skins.includes(id) ? P.selectSkin(save, id) : P.buySkin(save, id);
    if (!res.ok) return J.error();
    const bought = res.save.skins.length > save.skins.length;
    save = res.save; bought ? J.levelUp() : J.select();
    view?.setBallSkin(save.skin); persist(); refreshHudCoins(); renderSkinsGrid(); dirty = true;
  }
  function renderScorecard() {
    let sumSt = 0, sumStars = 0, played = 0;
    $('scorecard-body').innerHTML = HOLES.map((h, i) => {
      const k = String(h.id), st = tourStrokes[i] ?? (save.bestStrokes[k] || null);
      const stars = tourStrokes[i] != null ? tourStars[i] : (save.bestStars[k] | 0);
      if (st != null) { sumSt += st; played++; }
      sumStars += clamp(stars, 0, 3);
      return `<tr><td>${h.id}. ${h.nameAr}</td><td dir="ltr">${h.par}</td><td dir="ltr">${st ?? '—'}</td><td><span class="ms">${starSvg(stars, 'i')}</span></td></tr>`;
    }).join('');
    const rel = sumSt - COURSE_PAR, relTxt = played < HOLES.length ? '' : (rel === 0 ? ' (E)' : rel < 0 ? ` (${rel})` : ` (+${rel})`);
    txt('sc-summary', `المجموع: ${sumSt} ضربة · بار ${COURSE_PAR}${relTxt} · نجوم: ${sumStars}/${HOLES.length * 3}`);
  }

  /* Trajectory & Input Reset */
  function refreshTrajectory() {
    trajDirty = false;
    if (!sim || phase !== 'aim') { aimPreview = { points: [], landing: null }; return; }
    const pwr = activePower();
    aimPreview = P.predictTrajectory(sim, aimYaw, pwr > 0.01 ? pwr : 0.40, pwr > 0.01 ? 26 : 14);
  }
  function cancelDrag(snd) {
    if (!drag.active) return;
    Object.assign(drag, { active: false, id: -1, dist: 0, power: 0, mode: '' });
    canvas.classList.remove('dragging'); updatePowerUI(0, false); trajDirty = dirty = true;
    if (snd) J.back();
  }
  function cancelKbCharge(snd) {
    if (!kbCharge.active) return;
    Object.assign(kbCharge, { active: false, code: '', t: 0, power: 0, tapMode: false, ptrId: -1, ptrAt: 0 });
    updatePowerUI(0, false); trajDirty = dirty = true;
    if (snd) J.back();
  }
  const resetHeld = () => { cancelDrag(false); cancelKbCharge(false); orbit.active = false; orbit.id = -1; };

  /* Hole & Round Flow */
  const ensureRound = () => { if (!roundOpen && sim) { Kit.stats.round('H' + sim.hole.id); roundOpen = true; } };
  const closeRound = (out, score) => { if (roundOpen) { Kit.stats.end(out || 'quit', score); roundOpen = false; } };
  const loadHoleVisuals = idx => { if (view) { view.loadHole(HOLES[idx]); view.setBallSkin(save.skin); view.clearFX(); } };
  function enterAim(keepYaw) {
    if (!sim) return;
    phase = 'aim';
    if (!keepYaw) aimYaw = sim.strokes === 0 ? sim.hole.defaultYaw : M.atan2(sim.hole.cup.z - sim.ball.z, sim.hole.cup.x - sim.ball.x);
    camYaw = aimYaw; aimCueMs = performance.now(); Kit.track.cue();
    updateSweetSpot(); trajDirty = true; updatePowerUI(0, false); syncChrome(); updateHUD(true);
  }
  function startHole(idx, playIntro, deferRound) {
    idx = clamp(idx | 0, 0, HOLES.length - 1);
    // Hole 1 skips the 0.9s intro flyover lockout so immediate clicks/drags/Space work on frame 1.
    const doIntro = !!playIntro && idx > 0;
    resetHeld(); clearPops(); closeRound('quit');
    holeIndex = idx; paused = overview = holeCommitted = newRecord = false;
    holedT = hitStop = introT = calloutTimer = 0; calloutEl.hidden = true;
    sim = P.createHoleState(idx, { dda: ddaParams() });
    aimYaw = camYaw = sim.hole.defaultYaw;
    hudHoleId = hudStrokes = hudStars = lastPow = -1; hudScore = ''; lastChg = lastTap = false;
    loadHoleVisuals(idx); snap = true; setModal('');

    const h = sim.hole;
    txt('banner-zone', ZONES[h.zone].nameAr);
    txt('banner-title', `الحفرة ${h.id} · ${h.nameAr}`);
    txt('banner-sub', `بار ${h.par}${h.hintAr ? ' · ' + h.hintAr : ' · انقر للتخطي'}`);
    if (!deferRound) ensureRound();
    doIntro ? (phase = 'intro', syncChrome(), updateHUD(true)) : enterAim(false);
    focusCanvas();
  }
  const selectHole = idx => startHole(idx, idx > 0, false), resetHole = () => startHole(holeIndex, false, false);
  const startNewTour = () => { tourStrokes.fill(null); tourStars.fill(0); startHole(0, false, false); };

  function pauseGame(manual) {
    if (phase === 'holed' || phase === 'scorecard' || modalKind === 'result' || modalKind === 'scorecard') return;
    if (paused && modalKind === 'pause') return;
    resetHeld(); paused = true; setModal('pause'); if (manual) J.tap();
  }
  const resumeGame = () => { if (paused || modalKind === 'pause') { paused = false; setModal(''); updateHUD(true); J.select(); focusCanvas(); } };
  function toggleOverview() {
    if (phase !== 'aim' && phase !== 'rolling') return;
    overview = !overview; if (overview) { cancelDrag(false); cancelKbCharge(false); }
    camBtn.setAttribute('aria-pressed', String(overview)); J.toggle(overview); dirty = true;
  }

  function startCharge(code, tapMode, ptrId) {
    if (phase !== 'aim' || paused || modalKind || drag.active) return;
    ensureRound();
    Object.assign(kbCharge, { active: true, code, t: 0, power: 0.16, tapMode: !!tapMode, ptrId: ptrId ?? -1, ptrAt: performance.now() });
    updatePowerUI(0.16, true); trajDirty = dirty = true;
  }
  function releaseCharge() {
    if (!kbCharge.active) return;
    const pwr = clamp01(M.max(0.16, kbCharge.power));
    cancelKbCharge(false);
    if (phase === 'aim' && !paused && !modalKind) fireShot(aimYaw, pwr);
  }

  function fireShot(yaw, power) {
    if (!sim || phase !== 'aim' || paused || modalKind) return [];
    power = clamp01(power);
    if (power < 0.02) return [];
    ensureRound();
    if (overview) { overview = false; camBtn.setAttribute('aria-pressed', 'false'); }
    if (aimCueMs > 0) { Kit.track.react(M.max(0, M.round(performance.now() - aimCueMs))); aimCueMs = 0; }
    if (!tutDone && tutStart) { tutDone = true; Kit.stats.tutorial('done'); }
    aimYaw = camYaw = wrapA(yaw);
    const evs = P.shoot(sim, aimYaw, power);
    phase = sim.phase; updatePowerUI(0, false); trajDirty = true; syncChrome(); updateHUD(true);
    handleEvents(evs); return evs;
  }

  function commitHole() {
    if (holeCommitted || !sim) return;
    holeCommitted = true;
    const h = sim.hole, key = String(h.id), col = sim.collectedStars;
    const res = sim.result || (sim.result = P.scoreHole(sim.strokes, h.par, col.length, sim.maxedOut));
    tourStrokes[holeIndex] = res.strokes; tourStars[holeIndex] = res.stars;
    save.coins += res.coins;
    const prev = save.bestStrokes[key];
    if (!sim.maxedOut && (!prev || res.strokes < prev)) { newRecord = !!prev; save.bestStrokes[key] = res.strokes; }
    else if (!prev) save.bestStrokes[key] = res.strokes;
    if ((save.bestStars[key] | 0) < res.stars) save.bestStars[key] = res.stars;
    if (col.length) {
      const list = Array.isArray(save.collectedStars[key]) ? save.collectedStars[key].slice() : [];
      for (const id of col) if (!list.includes(id)) list.push(id);
      save.collectedStars[key] = list;
    }
    save = P.sanitizeSave(save); persist(); refreshHudCoins();
    const d = res.strokes - h.par;
    dda.result(sim.maxedOut ? 0.12 : d <= -2 ? 1 : d === -1 ? 0.92 : d === 0 ? 0.78 : d === 1 ? 0.52 : 0.28);
    closeRound(sim.maxedOut ? 'lose' : 'win', res.scorePoints | 0);
  }
  const onHoleDone = () => { if (phase !== 'holed') { resetHeld(); phase = 'holed'; holedT = 0; commitHole(); syncChrome(); updateHUD(true); } };
  function openResultModal() {
    if (!sim || modalKind === 'result') return;
    commitHole();
    const h = sim.hole, res = sim.result, badge = $('res-badge');
    txt('modal-heading', `الحفرة ${h.id} · ${h.nameAr}`);
    badge.textContent = sim.maxedOut ? 'انتهت الضربات!' : res.labelAr;
    badge.className = res.diff <= -1 && !sim.maxedOut ? 'good' : sim.maxedOut ? 'soft' : '';
    $('res-stars').innerHTML = starSvg(res.stars, 'rstar');
    txt('res-strokes', String(res.strokes)); txt('res-par', String(h.par)); txt('res-coins', '+' + Kit.fmt(res.coins));
    txt('res-sub', newRecord ? 'رقم قياسي جديد في هذه الحفرة!' : `النجوم: ${sim.collectedStars.length}/3 · رصيدك: ${Kit.fmt(save.coins)}`);
    txt('next-hole', holeIndex < HOLES.length - 1 ? 'الحفرة التالية' : 'بطاقة الجولة');
    setModal('result');
  }
  const advanceFromResult = () => holeIndex < HOLES.length - 1 ? startHole(holeIndex + 1, true, false) : (phase = 'scorecard', setModal('scorecard'));

  /* Physics Events */
  function handleEvents(events) {
    if (!events.length) return;
    let hadOob = false;
    for (const ev of events) {
      const k = ev.type;
      view?.emit(ev);
      if (k === 'strike') { sfxStrike(ev.power); if (ev.power > 0.85 && !Kit.motion.reduced()) hitStop = 0.035; }
      else if (k === 'wall') {
        const v = clamp((ev.impact || ev.speed || 6) / 18, 0.25, 0.95);
        if (ev.mat === 'gold' || ev.mat === 'neon') { tn(640 + v * 120, 470, 'triangle', 0.085, 0.2 * v); tn(1280, 960, 'sine', 0.06, 0.1 * v); }
        else { tn(310 + v * 110, 165, 'triangle', 0.055, 0.22 * v); nz(0.015, 0.12 * v, 1750, 520); }
      } else if (k === 'bumper') { J.jump(0.75); tn(245, 590, 'sine', 0.14, 0.22); tn(490, 330, 'triangle', 0.1, 0.12, 0.055); Kit.track.hit(); spawnPop('ارتداد!', ev, 1.1, 'cyan'); }
      else if (k === 'boost') { J.whoosh(0.88); tn(340, 1080, 'triangle', 0.18, 0.18); Kit.track.hit(); spawnPop('اندفاع!', ev, 1.1, 'big'); }
      else if (k === 'gate') { tn(430, 205, 'triangle', 0.08, 0.22); nz(0.024, 0.13, 1400, 420); }
      else if (k === 'sand') { nz(0.16, 0.22, 660, 185); tn(118, 62, 'sine', 0.075, 0.14); Kit.track.miss(); spawnPop('رمال!', ev, 0.9, 'coral'); }
      else if (k === 'star') { const n = sim.collectedStars.length || 1; J.coin(clamp(n + 1, 1, 5)); J.chime(clamp(n, 1, 3)); Kit.track.hit(); updateHUD(true); spawnPop('نجمة ذهبية!', ev, 1.2, 'big'); }
      else if (k === 'lipout') { tn(1180, 910, 'triangle', 0.055, 0.2); tn(1520, 1080, 'sine', 0.068, 0.15, 0.045); showCallout('قريب جدًا من الحفرة!', 'cyan', 1.6); spawnPop('على الحافة!', ev, 1.1, 'cyan'); }
      else if (k === 'oob') {
        hadOob = true; const w = ev.reason === 'water' || ev.surface === 'water';
        if (w) { tn(520, 185, 'sine', 0.09, 0.22); tn(260, 740, 'sine', 0.11, 0.17, 0.06); nz(0.22, 0.19, 1600, 340, 0.02); }
        else tn(620, 175, 'sine', 0.25, 0.18);
        Kit.track.miss(); showCallout(w ? 'في الماء! +1 ضربة' : 'خارج الملعب! +1 ضربة', 'coral', 1.7); updateHUD(true);
      } else if (k === 'cup') {
        commitHole(); sfxCup(sim.result, false); Kit.track.hit();
        view?.emit({ type: 'celebrate', x: ev.x, y: ev.y, z: ev.z });
        if (!Kit.motion.reduced()) hitStop = 0.05;
        showCallout(sim.result.labelAr, 'good', 1.8); onHoleDone();
      } else if (k === 'stop' && sim.phase === 'aim') enterAim(hadOob);
    }
    if (sim.phase === 'holed' && phase !== 'holed') {
      if (sim.maxedOut) { commitHole(); sfxCup(sim.result, true); showCallout('انتهت الضربات!', 'coral', 1.6); }
      onHoleDone();
    } else if (sim.phase === 'aim' && phase === 'rolling') enterAim(true);
  }

  /* Main Loop */
  const isLoopPaused = () => paused || phase === 'scorecard' || !!modalKind;
  const axis = (p1, p2, n1, n2) => (Kit.keys.down(p1) || (p2 && Kit.keys.down(p2)) ? 1 : 0) - (Kit.keys.down(n1) || (n2 && Kit.keys.down(n2)) ? 1 : 0);

  function update(dt) {
    if (failed || ctxLost || paused) return;
    t += dt; renderDt = M.min(0.2, renderDt + dt); dirty = true;
    if (calloutTimer > 0 && (calloutTimer -= dt) <= 0) calloutEl.hidden = true;
    updatePops(dt);

    if (phase === 'scorecard') { sim && P.step(sim, dt); return; }
    if (phase === 'intro') {
      P.step(sim, dt);
      if ((introT = clamp01(introT + dt / (Kit.motion.reduced() ? 0.35 : 0.7))) >= 1) enterAim(false);
      return;
    }
    if (phase === 'aim' && sim) {
      P.step(sim, dt);
      if (!modalKind) {
        const ad = drag.active ? 0 : axis('ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA');
        if (ad) {
          ensureRound();
          aimYaw = camYaw = wrapA(aimYaw + ad * (Kit.keys.down('ShiftLeft') || Kit.keys.down('ShiftRight') ? 0.55 : 1.75) * dt);
          trajDirty = true;
        }
        const od = axis('KeyE', 0, 'KeyQ', 0);
        if (od) camYaw = wrapA(camYaw + od * 1.85 * dt);
        if (kbCharge.active) {
          const cyc = ((kbCharge.t += dt) / 1.1) % 2;
          kbCharge.power = 0.16 + 0.84 * (cyc <= 1 ? cyc : 2 - cyc);
          updatePowerUI(kbCharge.power, true); trajDirty = true;
        }
      }
      if (trajDirty) refreshTrajectory();
      return;
    }
    if (phase === 'rolling' && sim) {
      Kit.stats.busy();
      if (hitStop > 0) { hitStop -= dt; return; }
      const od = axis('KeyE', 0, 'KeyQ', 0);
      if (od) camYaw = wrapA(camYaw + od * 1.85 * dt);
      handleEvents(P.step(sim, dt));
      return;
    }
    if (phase === 'holed') {
      P.step(sim, dt);
      if (hitStop > 0) { hitStop -= dt; return; }
      if ((holedT += dt) >= (Kit.motion.reduced() ? 0.45 : 1.25) && modalKind !== 'result') openResultModal();
    }
  }

  function render() {
    if (!view || failed || ctxLost || (paused && !dirty)) return;
    const playing = phase === 'intro' || phase === 'aim' || phase === 'rolling' || phase === 'holed';
    if ((!dirty && !playing) || !view.mayDraw(performance.now(), playing)) return;

    const stepDt = paused ? 0 : (renderDt > 0 ? renderDt : 1 / 60);
    renderDt = 0;
    if (phase === 'aim' && trajDirty) refreshTrajectory();
    const camMode = overview ? 'overview' : phase === 'intro' ? 'intro'
      : phase === 'rolling' ? 'follow' : (phase === 'holed' || phase === 'scorecard') ? 'holed' : 'aim';

    view.sync({
      phase, t, dt: stepDt, holeTime: sim ? sim.holeTime : t, gateScale: sim?.dda?.gateScale || 1,
      ball: sim ? sim.ball : null,
      aim: { active: phase === 'aim' && !overview && !modalKind, yaw: aimYaw, power: activePower(), points: aimPreview.points, landing: aimPreview.landing },
      camera: { mode: camMode, yaw: camYaw, introT, zoom: 1, snap },
      hole: sim ? sim.hole : HOLES[0], collectedStars: sim ? sim.collectedStars : []
    });
    snap = false; view.render();
    if (paused) dirty = false;
  }
  const layout = () => { if (view) { view.resize(W.innerWidth || 1280, W.innerHeight || 720); dirty = true; if (paused) render(); } };

  /* Pointer & Keyboard Controls */
  canvas.addEventListener('pointerdown', e => {
    if (!live || paused || modalKind || phase === 'scorecard') return;
    if (e.button === 2) {
      if (drag.active) return cancelDrag(true);
      if (kbCharge.active) return cancelKbCharge(true);
      if (phase === 'aim' || phase === 'rolling') {
        Object.assign(orbit, { active: true, id: e.pointerId, lx: e.clientX });
        try { canvas.setPointerCapture(e.pointerId); } catch {}
      }
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    focusCanvas();
    if (phase === 'intro') return enterAim(false);
    if (phase === 'holed') return holedT >= 0.35 && openResultModal();
    if (phase !== 'aim') return;
    if (kbCharge.active && kbCharge.tapMode) return releaseCharge();
    cancelKbCharge(false);
    Object.assign(drag, { active: true, id: e.pointerId, sx: e.clientX, sy: e.clientY, dist: 0, power: 0, baseYaw: camYaw, mode: '' });
    canvas.classList.add('dragging');
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  });

  // W3C Pointer Events don't fire a 2nd pointerdown for right-click while left is held
  onW('mousedown', e => { if (e.button === 2 && drag.active) cancelDrag(true); });

  onW('pointermove', e => {
    if (orbit.active && e.pointerId === orbit.id) { camYaw = wrapA(camYaw - (e.clientX - orbit.lx) * 0.0068); orbit.lx = e.clientX; dirty = true; return; }
    if (!drag.active || e.pointerId !== drag.id) return;
    if (e.buttons & 2) return cancelDrag(true);
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy, dist = M.hypot(dx, dy);
    drag.dist = dist;
    if (dist >= 14) {
      if (!drag.mode) drag.mode = dy < -4 ? 'forward' : 'pull';
      ensureRound();
      drag.power = clamp01((dist - 14) / 145);
      // Supports BOTH forward drag toward the flag (dy < 0) AND classic pull-back slingshot (dy >= 0)
      aimYaw = wrapA(drag.baseYaw + (drag.mode === 'forward' ? M.atan2(dx, -dy) : M.atan2(-dx, dy)));
      updatePowerUI(drag.power, true);
    } else {
      drag.power = 0; drag.mode = ''; updatePowerUI(0, false);
    }
    trajDirty = dirty = true;
  });

  const finishPtr = (e, cancel) => {
    if (orbit.active && (cancel || e.pointerId === orbit.id)) { orbit.active = false; orbit.id = -1; }
    if (kbCharge.active && kbCharge.code === 'btn' && (cancel || e.pointerId === kbCharge.ptrId)) {
      if (cancel) { cancelKbCharge(false); return; }
      const heldMs = performance.now() - kbCharge.ptrAt;
      kbCharge.ptrId = -1;
      if (heldMs >= 180) releaseCharge();
      else { kbCharge.tapMode = true; updatePowerUI(kbCharge.power, true); }
      return;
    }
    if (!drag.active || (!cancel && e.pointerId !== drag.id)) return;
    const ok = !cancel && drag.dist >= 14 && drag.power >= 0.01 && phase === 'aim' && !paused && !modalKind;
    const sy = aimYaw, sp = drag.power;
    cancelDrag(false);
    if (ok) fireShot(sy, sp);
  };
  onW('pointerup', e => finishPtr(e, false));
  onW('pointercancel', e => finishPtr(e, true));

  // 1-button Swing Button: hold-and-release OR tap-to-charge then tap-to-shoot
  swingBtn.addEventListener('pointerdown', e => {
    if (!live || paused || modalKind || phase !== 'aim' || (e.button !== 0 && e.pointerType === 'mouse')) return;
    e.stopPropagation();
    if (kbCharge.active && kbCharge.tapMode) { releaseCharge(); return; }
    if (drag.active) cancelDrag(false);
    startCharge('btn', false, e.pointerId);
    try { swingBtn.setPointerCapture(e.pointerId); } catch {}
  });
  swingBtn.addEventListener('click', e => {
    if (e.detail > 0) { swingBtn.blur(); focusCanvas(); return; }
    if (!live || paused || modalKind || phase !== 'aim') return;
    if (kbCharge.active) releaseCharge(); else startCharge('btn', true, -1);
  });

  const isForm = el => !!(el && (el.isContentEditable || el.closest?.('input,textarea,select,option,[role=textbox],[role=combobox],[role=slider],[role=spinbutton]')));

  onW('keydown', e => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const c = e.code, activePlay = phase === 'intro' || phase === 'aim' || phase === 'rolling';
    if (c === 'Escape' || c === 'KeyP' || c === 'KeyR') {
      if (isForm(e.target)) return;
      if (c === 'Escape') {
        if (drag.active) return (e.preventDefault(), cancelDrag(true));
        if (kbCharge.active) return (e.preventDefault(), cancelKbCharge(true));
        if (modalKind === 'holes' || modalKind === 'skins') return (e.preventDefault(), J.back(), closeSubModal());
        if (modalKind === 'pause') return (e.preventDefault(), resumeGame());
        if (!modalKind && activePlay) return (e.preventDefault(), pauseGame(true));
      } else if (c === 'KeyP') {
        if (modalKind === 'pause') return (e.preventDefault(), resumeGame());
        if (!modalKind && Kit.isGameKeyEvent(e) && activePlay) return (e.preventDefault(), pauseGame(true));
      } else if (modalKind === 'result' || (!modalKind && Kit.isGameKeyEvent(e) && (activePlay || phase === 'holed'))) {
        return (e.preventDefault(), J.select(), resetHole());
      }
    }
    if (!Kit.isGameKeyEvent(e)) return;
    if (c === 'KeyV' && !modalKind && (phase === 'aim' || phase === 'rolling')) return (e.preventDefault(), toggleOverview());
    if (c === 'Space' || c === 'Enter') {
      e.preventDefault();
      if (modalKind === 'result') return (J.select(), advanceFromResult());
      if (modalKind === 'scorecard') return (J.select(), startNewTour());
      if (phase === 'intro' && !modalKind) return enterAim(false);
      if (phase === 'holed' && !modalKind && holedT >= 0.35) return openResultModal();
      if (phase === 'aim' && !modalKind && !paused && !drag.active) {
        if (kbCharge.active && kbCharge.tapMode) return releaseCharge();
        startCharge(c, false, -1);
      }
    }
  });

  onW('keyup', e => {
    if (!kbCharge.active || kbCharge.tapMode) return;
    if (e.code === kbCharge.code || e.code === 'Space' || e.code === 'Enter') releaseCharge();
  });

  /* Buttons & Delegated Grids */
  const openM = (kind, ret) => () => { resetHeld(); J.tap(); modalReturn = ret; setModal(kind); };
  const hudOn = (id, fn) => on(id, e => { fn(); if (e.detail > 0) e.currentTarget.blur(); });
  const selReset = () => { J.select(); resetHole(); };
  [
    ['resume', resumeGame], ['pause-restart', selReset], ['pause-holes', openM('holes', 'pause')], ['pause-skins', openM('skins', 'pause')],
    ['next-hole', () => { J.select(); advanceFromResult(); }], ['retry-hole', selReset],
    ['result-holes', openM('holes', 'result')], ['result-skins', openM('skins', 'result')],
    ['play-again', () => { J.select(); startNewTour(); }], ['scorecard-holes', openM('holes', 'scorecard')],
    ['close-modal', () => { J.back(); modalKind === 'pause' ? resumeGame() : closeSubModal(); }],
    ['holes-grid', e => { const b = e.target?.closest?.('[data-hole]'); if (b) { J.select(); selectHole(Number(b.dataset.hole)); } }],
    ['skins-grid', e => { const b = e.target?.closest?.('[data-skin]'); if (b) onSelectSkin(b.dataset.skin); }]
  ].forEach(([id, fn]) => on(id, fn));
  hudOn('open-holes', openM('holes', ''));
  hudOn('open-skins', openM('skins', ''));
  hudOn('pause', () => pauseGame(true));
  hudOn('gfx-toggle', () => { gfx.set(!gfx.light); syncGfxUI(gfx.light); J.toggle(gfx.light); });
  hudOn('cam-toggle', toggleOverview);
  hudOn('restart', selReset);

  /* Boot & window.__game Contract */
  function fail(err) {
    if (failed) return;
    failed = true; live = false; loop?.stop();
    hid('hud', true); hid('modal', true); hid('webgl-error', false);
    Kit.fail(err);
  }
  const onCtxLost = () => { ctxLost = true; pauseGame(false); };
  const onCtxRestored = () => { ctxLost = false; snap = dirty = true; layout(); };

  function goLive() {
    if (failed) return;
    W.__game = {
      get phase() { return phase; }, get holeIndex() { return holeIndex; },
      get holeId() { return sim ? sim.holeId : HOLES[holeIndex].id; },
      get strokes() { return sim ? sim.strokes : 0; }, get par() { return sim ? sim.hole.par : HOLES[holeIndex].par; },
      get totalStrokes() { return tourTotals().strokes; }, get totalPar() { return COURSE_PAR; },
      get ball() { return sim ? sim.ball : null; }, get aimYaw() { return aimYaw; }, get power() { return activePower(); },
      get dragMode() { return drag.mode; }, get roundOpen() { return roundOpen; },
      get coachVisible() { return !coachEl.hidden; },
      get save() { return JSON.parse(JSON.stringify(save)); },
      get state() { return { phase, paused, modal: modalKind, holeIndex, holeId: sim ? sim.holeId : holeIndex + 1, strokes: sim ? sim.strokes : 0, overview }; },
      get paused() { return paused; }, get overview() { return overview; },
      setAim: yaw => { if (Number.isFinite(yaw)) { aimYaw = camYaw = wrapA(yaw); trajDirty = dirty = true; } },
      shoot: (yaw, power) => { if (phase === 'intro') enterAim(false); return fireShot(Number.isFinite(yaw) ? yaw : aimYaw, Number.isFinite(power) ? power : 0.6); },
      selectHole, toggleOverview, resetHole
    };
    loop = Kit.loop(update, render, { paused: isLoopPaused });
    live = true; Kit.ready();
  }

  Kit.muteButton();
  Kit.lifecycle({ pause: () => pauseGame(false), reset: resetHeld });
  Kit.motion.onChange(r => { view?.setReducedMotion(r); dirty = true; if (paused) render(); });
  onW('resize', layout); onW('pageshow', () => { dirty = true; }); onW('pagehide', () => { if (saveDirty) persist(); });

  try {
    // Boot directly onto live Hole 1 aiming (phase = 'aim', zero title gate, zero intro lockout)
    startHole(0, false, true);
    Kit.webgl.boot(() => {
      view = A.createView(canvas, { gfx, reducedMotion: Kit.motion.reduced(), notice: 'ctx-notice', onContextLost: onCtxLost, onContextRestored: onCtxRestored });
      loadHoleVisuals(0); layout();
      const firstPaint = () => {
        if (failed) return;
        try { dirty = snap = true; render(); view.whenDrawn(goLive, 5000); } catch (e) { fail(e); }
      };
      view.prepare(firstPaint);
    }, { guard: () => !failed, onError: fail });
  } catch (err) { fail(err); }
})();
