/* زوووم +1 — screens, input, camera, HUD, floats and sounds around the rules (engine.js) and
 * the drawing (art.js). Every try (a run to the ramp and a jump) is a Kit.stats round; Kit.dda
 * sets how many ducks and jelly cubes the next try has. */
(function () {
  'use strict';
  var Kit = window.Kit, ZP = window.ZP, A = ZP.art, J = Kit.juice, M = Math;
  var $ = function (id) { return document.getElementById(id); };
  var W = A.W, H = A.H;
  var canvas = $('game');
  var loop = null;
  try {
    var view = Kit.fit(canvas, W, H, { maxDpr: 1.5 });
    var g = view.ctx;
    var fx = Kit.particles(), shake = Kit.shake({ decay: 5 });
    Kit.muteButton();
    var fmt = function (n) { return Kit.fmt(M.floor(n)); };

    /* ---------------------------------------------------------- saves */
    var store = Kit.store('zoom-plus-one');
    var save = ZP.loadSave(store.get('save', null));
    var saveUI = Kit.saveStatus({ retry: function () { persist(); } });
    function persist() {
      if (store.set('save', save) === false) { saveUI.failed(); return false; }
      saveUI.saved(); return true;
    }
    var dda = Kit.dda('zoom-plus-one', { id: 'main', target: 0.6, start: 0.3 });
    function busy() { return dda.value(0.05, 0.95); }

    /* ---------------------------------------------------------- state */
    var screen = 'title', paused = false, world = null, demo = null, time = 0, roundOpen = false;
    var floats = [], bannerT = 0, flash = 0, lastSpeedShown = -1, popT = 0, stepSound = 0;
    var mouse = { x: W / 2, down: false, moved: false }, spaceHeld = false;
    var SCREENS = { title: 'scrTitle', pause: 'scrPause', shop: 'scrShop', rebirth: 'scrRebirth' };
    var shopFrom = 'title';

    function setScreen(s) {
      screen = s;
      for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
      $('hud').hidden = !(s === 'play' || s === 'pause' || (s === 'shop' && shopFrom === 'pause'));
      document.body.dataset.screen = s;
      if (s === 'title') paintTitle();
      if (s === 'shop') paintShop();
      if (s === 'play' && document.hasFocus()) { try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
    }
    function say(t) { $('live').textContent = t; }
    function canBuy(item) { var p = ZP.price(save, item); return p > 0 && save.wins >= p; }
    function shopBadge() { return canBuy('shoes') || canBuy('winx'); }
    function paintTitle() {
      $('tStage').textContent = String(save.stage);
      $('tSpeed').textContent = fmt(save.speed);
      $('tWins').textContent = fmt(save.wins);
      $('shopDot').hidden = !shopBadge();
      $('btnRebirth').hidden = !ZP.canRebirth(save);
    }

    /* ---------------------------------------------------------- tries */
    function endTry(code, val) {
      if (!roundOpen) return;
      roundOpen = false;
      if (val == null) Kit.stats.end(code); else Kit.stats.end(code, val);
    }
    function openTry() {
      if (roundOpen) return;
      roundOpen = true;
      Kit.stats.round('st' + M.min(99, save.stage));
      Kit.track.tier(dda.tier);
      if (!save.coach) Kit.stats.tutorial('start');
    }
    function play() {
      if (J) J.select();
      world = ZP.create(save, busy());
      floats.length = 0; fx.clear(); bannerT = 0; $('banner').hidden = true;
      paused = false;
      openTry();
      Kit.keys.reset();
      setScreen('play');
      say('المرحلة ' + save.stage + '. اضغط السهم للأعلى مطولًا للجري');
    }
    function restart() {
      if (!world) return play();
      endTry('quit');
      ZP.retry(world, busy());
      floats.length = 0; bannerT = 0; $('banner').hidden = true;
      paused = false;
      openTry();
      Kit.keys.reset(); mouse.down = false; spaceHeld = false;
      setScreen('play');
    }
    function toTitle() {
      if (world) { endTry('quit'); world = null; }
      persist();
      setScreen('title');
    }
    function pause() {
      if (screen !== 'play') return;
      paused = true;
      $('pSpeed').textContent = fmt(save.speed);
      $('pNeed').textContent = fmt(world.spec.need);
      setScreen('pause');
      say('استراحة');
    }
    function resume() {
      if (screen !== 'pause') return;
      paused = false; Kit.keys.reset(); mouse.down = false; spaceHeld = false;
      setScreen('play');
    }
    function openShop(from) { shopFrom = from; setScreen('shop'); }
    function closeShop() { if (shopFrom === 'pause') { setScreen('pause'); $('pSpeed').textContent = fmt(save.speed); } else setScreen('title'); }

    /* ---------------------------------------------------------- shop */
    var shoeColors = ['#ff4f8b', '#3fd3ff', '#7dff6a', '#ffd23f', '#b46bff', '#ff8a3d', '#ffffff'];
    function shoeColor() { return shoeColors[save.shoes % shoeColors.length]; }
    var runnerCanvases = [];
    function paintShop() {
      $('sWins').textContent = fmt(save.wins);
      var s = document.querySelector('.up[data-item="shoes"]'), x = document.querySelector('.up[data-item="winx"]');
      var smax = save.shoes >= ZP.SHOES_MAX, wmax = !ZP.winxCost(save.winx);
      s.querySelector('.ds').textContent = smax ? '+' + fmt(ZP.shoesGain(save.shoes)) + ' لكل خطوة (الأقصى)' : '+' + fmt(ZP.shoesGain(save.shoes)) + ' ← +' + fmt(ZP.shoesGain(save.shoes + 1)) + ' لكل خطوة';
      price(s, ZP.price(save, 'shoes'), smax);
      x.querySelector('.ds').textContent = wmax ? '×' + ZP.winMult(save) + ' كؤوس (الأقصى)' : '×' + ZP.winMult(save) + ' ← ×' + ZP.WINX[save.winx + 1] + ' كؤوس من كل قفزة';
      price(x, ZP.price(save, 'winx'), wmax);
      var box = $('runners');
      if (!box.children.length) {
        ZP.SKINS.forEach(function (sk, i) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'runner'; b.dataset.item = 'skin:' + i;
          var c = document.createElement('canvas'); c.width = 160; c.height = 160;
          b.appendChild(c);
          var n = document.createElement('b'); n.textContent = sk.name; b.appendChild(n);
          b.appendChild(document.createElement('span'));
          box.appendChild(b);
          runnerCanvases[i] = c;
        });
      }
      ZP.SKINS.forEach(function (sk, i) {
        var b = box.children[i], own = save.skins[i];
        b.classList.toggle('on', save.skin === i);
        b.classList.toggle('locked', !own);
        b.querySelector('span').textContent = own ? (save.skin === i ? '✔ تلبسه' : 'البس') : '🏆 ' + fmt(sk.cost);
        b.setAttribute('aria-label', sk.name + (own ? '' : '، السعر ' + sk.cost + ' كأس'));
        b.setAttribute('aria-pressed', String(save.skin === i));
        var c = runnerCanvases[i].getContext('2d');
        c.clearRect(0, 0, 160, 160);
        A.runner(c, sk.id, 80, 150, 130, { t: 0.3, shoe: shoeColor() });
      });
    }
    function price(el, p, max) {
      el.classList.toggle('max', !!max);
      el.classList.toggle('no', !max && save.wins < p);
      el.querySelector('.price').textContent = max ? 'الأقصى ⭐' : '🏆 ' + fmt(p);
    }
    function buy(item) {
      var was = save.skin;
      if (ZP.buy(save, item)) {
        if (J) { if (/^skin/.test(item) && save.skins[save.skin] && was !== save.skin) J.select(); else J.levelUp(); }
        $('shopMsg').textContent = item === 'shoes' ? '👟 أحذية أقوى! كل خطوة الآن +' + fmt(ZP.stepGain(save)) : item === 'winx' ? '🏆 كؤوسك الآن ×' + ZP.winMult(save) : '✔ ' + ZP.SKINS[save.skin].name;
        persist();
      } else {
        if (J) J.error();
        $('shopMsg').textContent = 'تحتاج 🏆 ' + fmt(ZP.price(save, item) - save.wins) + ' أكثر. كل قفزة تربح كؤوسًا!';
      }
      paintShop();
    }

    /* ---------------------------------------------------------- input */
    window.addEventListener('keydown', function (e) {
      if (!Kit.isGameKeyEvent(e)) return;
      var c = e.code;
      if (c === 'Space') spaceHeld = true;
      if (e.repeat) return;
      if (screen === 'title' && (c === 'Enter' || c === 'Space')) { e.preventDefault(); play(); }
      else if (screen === 'pause' && (c === 'KeyP' || c === 'Escape' || c === 'Enter')) { e.preventDefault(); resume(); }
      else if (screen === 'pause' && c === 'KeyR') restart();
      else if ((screen === 'shop' || screen === 'rebirth') && c === 'Escape') { if (screen === 'shop') closeShop(); else setScreen('title'); }
    });
    window.addEventListener('keyup', function (e) { if (e.code === 'Space') spaceHeld = false; });
    window.addEventListener('blur', function () { spaceHeld = false; mouse.down = false; });
    canvas.addEventListener('pointerdown', function (e) {
      if (screen !== 'play' || e.button !== 0) return;
      mouse.down = true; mouse.x = view.toLogical(e.clientX, e.clientY).x; mouse.moved = true;
    });
    window.addEventListener('pointermove', function (e) {
      var x = view.toLogical(e.clientX, e.clientY).x;
      if (M.abs(x - mouse.x) > 4) { mouse.x = x; mouse.moved = true; }
    });
    window.addEventListener('pointerup', function () { mouse.down = false; });
    function readInput() {
      var k = Kit.keys;
      var inp = { run: k.anyDown(['ArrowUp', 'KeyW', 'Space']) || spaceHeld || mouse.down, dir: 0, lane: null };
      if (k.anyPressed(['ArrowLeft', 'KeyA'])) inp.dir -= 1;
      if (k.anyPressed(['ArrowRight', 'KeyD'])) inp.dir += 1;
      if (inp.dir) mouse.moved = false;
      if (mouse.moved && world) {
        // the lane under the pointer, at the runner's depth
        inp.lane = A.cam.x + (mouse.x - W / 2) / A.scale(world.z) + 2;
      }
      return inp;
    }

    /* ---------------------------------------------------------- floats */
    function float(text, x, y, color, size, life, rise) {
      floats.push({ text: text, x: x, y: y, color: color || '#fff', size: size || 30, t: 0, life: life || 0.9, rise: rise || 70 });
      if (floats.length > 40) floats.shift();
    }
    function runnerScreen() { return { x: A.px(world.x - 2, world.z), y: A.py(world.y + 0.22, world.z), s: A.scale(world.z) }; }
    function banner(html, life) { var b = $('banner'); b.innerHTML = html; b.hidden = false; bannerT = life || 1.6; }

    /* ---------------------------------------------------------- events */
    function handle(ev) {
      var r = runnerScreen();
      switch (ev.type) {
        case 'step':
          if (++stepSound % (world.v > 18 ? 3 : world.v > 10 ? 2 : 1) === 0 && Kit.audio) Kit.audio.tone({ freq: 420 + (ev.row % 12) * 40, type: 'triangle', dur: 0.05, vol: 0.05 });
          float('+' + fmt(ev.gain), r.x + (ev.row % 2 ? 1 : -1) * r.s * 0.5, r.y - r.s * 1.2, world.turbo > 0 ? '#ffe14f' : '#ffffff', 24 + M.min(14, ('' + ev.gain).length * 3), 0.7, 90);
          break;
        case 'gate':
          if (ev.kind === 'add') { float('+' + fmt(ev.gain) + '⚡', r.x, r.y - r.s * 1.8, '#3fd3ff', 52, 1.2, 60); if (J) J.chime(2); }
          else if (ev.kind === 'turbo') { float('🌈 ×2!', r.x, r.y - r.s * 1.8, '#ffe14f', 56, 1.2, 60); if (J) J.levelUp(); }
          else { float('+' + fmt(ev.wins) + '🏆', r.x, r.y - r.s * 1.8, '#ffd23f', 52, 1.2, 60); if (J) J.coin(5); paintHud(true); }
          fx.burst(r.x, r.y - r.s, { count: 18, colors: ['#3fd3ff', '#ffe14f', '#ff5fa2', '#7dff6a'], speed: 340, life: 0.6, size: 7 });
          Kit.track.hit();
          break;
        case 'gold':
          float('+' + fmt(ev.gain) + '⚡', r.x, r.y - r.s * 1.6, '#ffe14f', 44, 1, 70);
          if (J) J.coin(4);
          fx.burst(r.x, r.y - r.s * 0.6, { count: 14, color: '#ffd84a', speed: 260, life: 0.5, size: 6 });
          Kit.track.hit();
          break;
        case 'chest':
          float('+' + fmt(ev.wins) + '🏆', r.x, r.y - r.s * 1.6, '#ffd23f', 50, 1.2, 60);
          if (J) J.chime(3);
          break;
        case 'bonk':
          float(ev.lost ? '-' + fmt(ev.lost) : 'بونك!', r.x, r.y - r.s * 1.5, '#ff5f6d', 44, 0.9, 50);
          if (J) J.impact(0.6);
          shake.add(6);
          Kit.track.miss();
          break;
        case 'ramp':
          if (J) J.whoosh(0.5);
          break;
        case 'launch':
          if (J) { J.whoosh(1); J.jump(1); }
          if (ev.perfect) { banner('قفزة مثالية! ⭐<small>+25%</small>', 1.1); if (J) J.levelUp(); fx.burst(r.x, r.y - r.s, { count: 40, colors: ['#7dff6a', '#ffffff', '#ffe14f'], speed: 480, life: 0.8, size: 8 }); }
          else if (ev.ok) banner('زوووووم!', 1);
          Kit.stats.busy();
          break;
        case 'clear':
          if (J) { J.levelUp(); J.chime(3); }
          shake.add(8); flash = 1;
          endTry('win', ev.stage);
          dda.result(ev.perfect ? 1 : 0.85);
          if (!save.coach) { save.coach = true; Kit.stats.tutorial('done'); }
          world.busy = busy();
          banner('وصلت إلى الجزيرة! 🏝️<small>+' + fmt(ev.wins) + ' 🏆 · المرحلة ' + ev.next + '</small>', 2);
          fx.burst(W / 2, 260, { count: 70, colors: ['#ff5fa2', '#ffe14f', '#4fd8ff', '#7dffb0', '#b44dff'], speed: 520, life: 1.2 });
          persist();
          say('وصلت! المرحلة ' + ev.next);
          break;
        case 'fall': {
          if (J) { J.pop(1); J.fail(); }
          if (Kit.audio) Kit.audio.tone({ freq: 620, to: 110, type: 'sine', dur: 0.4, vol: 0.16 });
          endTry('lose', ev.stage);
          dda.result(M.min(0.8, ev.frac * 0.8));
          world.busy = busy();
          var pct = M.round(ev.frac * 100);
          var sub = ev.wins ? '+' + fmt(ev.wins) + ' 🏆' : '';
          sub += (sub ? ' · ' : '') + 'تحتاج ⚡ ' + fmt(ev.short) + ' أكثر';
          if (canBuy('shoes')) sub += ' · 👟 المتجر!';
          banner((ev.record ? 'أفضل قفزة! ' : 'بلوب! ') + '<b dir="ltr">' + pct + '%</b><small>' + sub + '</small>', 2);
          fx.burst(r.x, A.py(0, world.z), { count: 30, colors: [A.THEMES[world.spec.theme].wave, '#ffffff'], speed: 300, life: 0.7, size: 9, gravity: 600 });
          persist();
          say('قفزة ' + pct + ' بالمئة. ' + sub);
          break;
        }
        case 'respawn':
          openTry();
          break;
        case 'next':
          openTry();
          banner('المرحلة ' + ev.stage + '<small>تحتاج ⚡ ' + fmt(world.spec.need) + '</small>', 1.4);
          break;
      }
    }

    /* ---------------------------------------------------------- HUD */
    function paintHud(force) {
      var s = save.speed, need = world.spec.need;
      if (force || M.floor(s) !== lastSpeedShown) {
        $('hSpeed').textContent = fmt(s);
        if (lastSpeedShown >= 0 && popT <= 0) { $('hSpeed').classList.remove('pop'); void $('hSpeed').offsetWidth; $('hSpeed').classList.add('pop'); popT = 0.18; }
        lastSpeedShown = M.floor(s);
        var f = M.min(1, s / need);
        $('hBar').style.width = (f * 100).toFixed(1) + '%';
        $('hBar').classList.toggle('full', f >= 1);
        $('hNeed').textContent = f >= 1 ? 'سرعتك تكفي! اقفز إلى الجزيرة 🏝️' : 'للوصول إلى الجزيرة تحتاج ⚡ ' + fmt(need);
      }
      $('hWins').textContent = fmt(save.wins);
      $('hStage').textContent = String(world.spec.n);
      var gtxt = '+' + fmt(ZP.stepGain(save) * (world.turbo > 0 ? 2 : 1)) + ' لكل خطوة';
      if ($('hGain').textContent !== gtxt) $('hGain').textContent = gtxt;
      $('hTurbo').hidden = !(world.turbo > 0);
    }
    function paintCoach() {
      var el = $('coach'), txt = '', go = false;
      if (world.phase === 'run' && ZP.onTip(world)) { txt = 'اترك الآن! ⭐'; go = true; }
      else if (world.phase === 'run' && world.z > world.spec.rows - 6 && world.z < ZP.rampEnd(world.spec) && save.jumps < 8) txt = 'اترك الزر على الأخضر للقفزة المثالية!';
      else if (!save.coach && world.phase === 'run' && world.z < 1 && world.v < 1) txt = 'اضغط ↑ أو مسافة أو الفأرة مطولًا للجري!';
      else if (save.jumps < 3 && world.phase === 'run') {
        for (var i = 0; i < world.spec.gates.length; i++) { var G = world.spec.gates[i]; if (!world.gated[i] && G.row - world.z < 12 && G.row - world.z > 1) { txt = '← → اختر بوابة!'; break; } }
      }
      if (el.textContent !== txt) el.textContent = txt;
      el.hidden = !txt;
      el.classList.toggle('go', go);
    }

    /* ---------------------------------------------------------- loop */
    function update(dt) {
      time += dt;
      fx.update(dt); shake.update(dt);
      if (popT > 0) popT -= dt;
      if (flash > 0) flash = M.max(0, flash - dt * 2);
      for (var i = floats.length - 1; i >= 0; i--) { floats[i].t += dt; if (floats[i].t >= floats[i].life) floats.splice(i, 1); }
      if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').hidden = true;
      if (screen === 'play' && !paused && world) {
        if (Kit.keys.anyPressed(['KeyP', 'Escape'])) { pause(); Kit.keys.endFrame(); return; }
        if (Kit.keys.pressed('KeyR')) { restart(); Kit.keys.endFrame(); return; }
        var inp = readInput();
        if (inp.run || inp.dir) Kit.stats.act();
        ZP.step(world, dt, inp);
        for (var e = 0; e < world.ev.length; e++) handle(world.ev[e]);
        world.ev.length = 0;
        if (world) { camera(world, dt); paintHud(false); paintCoach(); }
      } else if (screen === 'title' || (screen === 'shop' && shopFrom === 'title') || screen === 'rebirth') {
        if (!demo || demo.save.stage !== 1) demo = ZP.create(ZP.newSave(), 0.3);
        ZP.step(demo, dt, { run: true, lane: 2 + M.round(M.sin(time * 0.7) * 1.4) });
        demo.ev.length = 0;
        if (demo.phase !== 'run' || demo.z > demo.spec.rows - 8) { demo = ZP.create(ZP.newSave(), 0.3); }
        camera(demo, dt);
      }
      Kit.keys.endFrame();
    }
    function camera(w, dt) {
      // in the air the camera pulls back and up to show the sea and the island
      var air = w.phase === 'fly' ? M.sin(M.PI * M.min(1, w.pt / ZP.FLY)) : 0;
      var back = 4 + 3 * air;
      A.cam.z += (w.z - back - A.cam.z) * (w.phase === 'fly' || w.phase === 'land' ? M.min(1, dt * 10) : 1);
      A.cam.x += ((w.x - 2) * 0.45 - A.cam.x) * M.min(1, dt * 6);
      var cy = w.phase === 'fly' ? M.max(0, w.y * 0.8) : w.phase === 'fall' ? -0.6 : 0;
      A.cam.y += (cy - A.cam.y) * M.min(1, dt * 5);
    }
    function render() {
      var w = world && screen !== 'title' && !(screen === 'shop' && shopFrom === 'title') && screen !== 'rebirth' ? world : demo;
      if (!w) { demo = ZP.create(ZP.newSave(), 0.3); w = demo; camera(w, 1); }
      var sv = w === world ? save : w.save;
      g.save();
      if (shake.x || shake.y) g.translate(shake.x, shake.y);
      A.back(g, w.spec.theme, time);
      var objs = A.road(g, w, time, sv);
      var rz = w.z;
      var runner = { z: rz + 0.01, f: function (gg) {
        var x = A.px(w.x - 2, w.z), y = A.py(w.y + (w.phase === 'fall' ? 0 : 0.22) + (w.phase === 'run' && ZP.onRamp(w) ? 1.3 * (w.z - w.spec.rows) / ZP.RAMP : 0), w.z), s = A.scale(w.z) * 1.15;
        var air = w.phase === 'fly', sad = w.phase === 'fall';
        if (sad) { gg.save(); gg.beginPath(); gg.rect(0, 0, W, A.py(0, w.z) - 2); gg.clip(); }
        A.runner(gg, ZP.SKINS[sv.skin].id, x, y, s, { t: time, run: w.phase === 'run' ? M.min(1, w.v / 6) : air ? 0.4 : 0, shoe: shoeColor(), air: air, sad: sad, cheer: w.phase === 'land', lean: air ? -0.15 : w.phase === 'bonk' ? 0.3 * M.sin(time * 30) : 0 });
        if (sad) gg.restore();
      }, a: [] };
      A.drawObjects(g, objs, runner);
      fx.draw(g);
      for (var i = 0; i < floats.length; i++) A.float(g, floats[i]);
      g.restore();
      if (flash > 0) { g.fillStyle = 'rgba(255,255,255,' + (flash * 0.5).toFixed(3) + ')'; g.fillRect(0, 0, W, H); }
    }

    /* ---------------------------------------------------------- buttons */
    function on(id, fn) { $(id).addEventListener('click', function (e) { fn(); if (e.detail > 0 && e.currentTarget.blur) e.currentTarget.blur(); }); }
    on('btnPlay', play);
    on('btnPause', pause);
    on('btnResume', resume);
    on('btnRestart', restart);
    on('btnMenu', toTitle);
    on('btnShop', function () { if (J) J.tap(); openShop('title'); });
    on('btnPShop', function () { if (J) J.tap(); openShop('pause'); });
    on('btnShopDone', function () { if (J) J.back(); closeShop(); });
    on('btnRebirth', function () { $('rbMult').textContent = '×' + (save.rebirths + 2); setScreen('rebirth'); });
    on('btnRebirthNo', function () { setScreen('title'); });
    on('btnRebirthGo', function () {
      if (ZP.rebirth(save)) { if (J) J.levelUp(); persist(); say('ولادة جديدة! كل خطوة الآن ×' + ZP.stepMult(save)); }
      setScreen('title');
    });
    document.querySelector('.ups').addEventListener('click', function (e) { var b = e.target.closest('.up'); if (b) buy(b.dataset.item); });
    $('runners').addEventListener('click', function (e) { var b = e.target.closest('.runner'); if (b) buy(b.dataset.item); });
    Kit.lifecycle({ pause: pause, reset: function () { mouse.down = false; spaceHeld = false; } });
    window.addEventListener('pagehide', function () { persist(); });

    function r3(v) { return M.round(v * 1000) / 1000; }
    function snapshot() {
      var w = world;
      return {
        screen: screen, paused: paused, stage: save.stage, speed: M.floor(save.speed), wins: save.wins, shoes: save.shoes, winx: save.winx,
        rebirths: save.rebirths, skin: save.skin, jumps: save.jumps, perfects: save.perfects, far: save.far,
        phase: w ? w.phase : '', z: w ? r3(w.z) : 0, x: w ? r3(w.x) : 0, lane: w ? w.lane : 2, v: w ? r3(w.v) : 0, y: w ? r3(w.y) : 0,
        steps: w ? w.steps : 0, bonks: w ? w.bonks : 0, falls: w ? w.falls : 0, clears: w ? w.clears : 0, golds: w ? w.golds : 0, gates: w ? w.gates : 0,
        need: w ? w.spec.need : ZP.need(save.stage), rows: w ? w.spec.rows : 0, busy: w ? r3(w.busy) : 0, turbo: w ? r3(w.turbo) : 0,
        frac: w ? r3(w.frac) : 0, perfect: w ? w.perfect : false, floats: floats.length, roundOpen: roundOpen
      };
    }
    setScreen('title');
    window.__game = {
      get state() { return snapshot(); },
      get save() { return JSON.parse(JSON.stringify(save)); },
      get world() { return world; },
      pilot: function (opt) { return world ? ZP.pilot(world, opt) : null; },
      setSpeed: function (v) { save.speed = v; },
      give: function (n) { save.wins += n; paintTitle(); if (screen === 'shop') paintShop(); },
      toRamp: function () { if (world) { world.z = world.spec.rows - 1.5; world.maxRow = world.spec.rows - 2; world.v = 8; } }
    };
    render();
    loop = Kit.loop(update, render);
    Kit.ready();
  } catch (error) {
    if (loop) loop.stop();
    ['scrTitle', 'scrPause', 'scrShop', 'scrRebirth'].forEach(function (id) { var el = document.getElementById(id); if (el) el.hidden = true; });
    document.getElementById('scrError').hidden = false;
    Kit.fail(error);
  }
})();
