/* برج السندويش — screens, input, rendering, sound and statistics around the pure engine. */
(function () {
  'use strict';
  var Kit = window.Kit, ST = window.ST, A = window.STArt, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };
  var W = ST.W, H = ST.H, GROUND = H - 70;
  // Numbers inside Arabic canvas text are wrapped as left-to-right isolates.
  function LTR(v) { return '\u2066' + v + '\u2069'; }

  var canvas = $('game');
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var store = Kit.store('sandwich-tower');
  var save = ST.loadSave(store.get('save', null));
  var saveStatus = Kit.saveStatus({ retry: persist });
  function persist() { var ok = store.set('save', save) !== false; if (ok) saveStatus.saved(); else saveStatus.failed(); return ok; }
  var dda = Kit.dda('sandwich-tower', { id: 'main', start: 0.3, target: 0.75, tiers: 5 });
  var ddaEndless = Kit.dda('sandwich-tower', { id: 'endless', start: 0.3, target: 0.6, tiers: 5 });
  function ctrl(mode) { return mode === 'endless' ? ddaEndless : dda; }
  var shake = Kit.shake({ decay: 3 });
  var particles = Kit.particles();
  Kit.muteButton();

  var screen = 'title';
  var world = null;
  var roundOpen = false;
  var lastLevel = Math.min(ST.unlocked(save), nextLevel());
  var cams = [0, 0];
  var popups = [];
  var flash = 0, windShow = 0, coachOn = false;
  var chompBites = 0, nextBiteT = 0;
  var renderDirty = true;

  function nextLevel() {
    for (var i = 0; i < ST.LEVELS.length; i++) if (!save.stars[i]) return i + 1;
    return ST.LEVELS.length;
  }

  /* ------------------------------------------------------------ screens */
  function setScreen(s) {
    screen = s;
    renderDirty = true;
    $('scrTitle').hidden = s !== 'title';
    $('scrPause').hidden = s !== 'pause';
    $('scrResult').hidden = s !== 'result';
    $('scrLevels').hidden = s !== 'levels';
    $('scrEaters').hidden = s !== 'eaters';
    $('btnPause').hidden = !(s === 'play');
    if (s === 'title') paintTitle();
    if (s === 'levels') paintLevels();
    if (s === 'eaters') paintEaters();
    if (s === 'play') { if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function paintTitle() {
    lastLevel = Math.min(ST.unlocked(save), Math.max(1, lastLevel));
    $('playLabel').textContent = 'المرحلة ' + lastLevel;
    $('titleStars').textContent = ST.totalStars(save) + '⭐';
    $('titleBest').textContent = String(save.best);
    $('eatersNew').hidden = !hasNewEater();
  }
  function hasNewEater() { return ST.eatersOpen(save) > save.seen; }

  function paintLevels() {
    var open = ST.unlocked(save), html = '';
    $('levelsStars').textContent = ST.totalStars(save) + '⭐';
    for (var w = 0; w < ST.WORLDS.length; w++) {
      html += '<div class="world"><h3>' + ['🍳', '🧺', '🌙'][w] + ' ' + ST.WORLDS[w] + '</h3><div class="lv">';
      for (var i = 0; i < ST.LEVELS.length; i++) {
        if (ST.LEVELS[i].world !== w) continue;
        var n = i + 1, st = save.stars[i];
        html += '<button type="button" class="lvl' + (n === lastLevel ? ' cur' : '') + '" data-level="' + n + '"' + (n > open ? ' disabled' : '') + '>' +
          '<span dir="ltr">' + (n > open ? '🔒' : n) + '</span><small dir="ltr">' + (n > open ? '' : '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st)) + '</small></button>';
      }
      html += '</div></div>';
    }
    $('worlds').innerHTML = html;
  }

  var eaterCanvases = [];
  function paintEaters() {
    var t = ST.totalStars(save), box = $('eaters');
    if (save.seen !== ST.eatersOpen(save)) { save.seen = ST.eatersOpen(save); persist(); }
    $('eatersStars').textContent = t + '⭐';
    if (!box.childNodes.length) {
      for (var i = 0; i < ST.EATERS.length; i++) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'eater'; b.dataset.eater = ST.EATERS[i].id;
        var cv = document.createElement('canvas'); cv.width = 160; cv.height = 160;
        var label = document.createElement('span');
        b.appendChild(cv); b.appendChild(label);
        box.appendChild(b);
        eaterCanvases.push(cv);
      }
    }
    var btns = box.querySelectorAll('.eater');
    for (var j = 0; j < btns.length; j++) {
      var e = ST.EATERS[j], open = t >= e.need;
      btns[j].disabled = !open;
      btns[j].classList.toggle('on', save.eater === e.id);
      btns[j].lastChild.textContent = open ? e.name : '🔒 ' + e.need + '⭐';
      var c = eaterCanvases[j].getContext('2d');
      c.clearRect(0, 0, 160, 160);
      A.eater(c, e.id, 70, 92, 0.34, 0.35, -1);
    }
  }

  /* ------------------------------------------------------------ rounds */
  function roundId(mode, level) { return mode === 'level' ? 'L' + level : mode; }
  function start(mode, level) {
    closeRound();
    if (mode === 'level') lastLevel = level = Kit.clamp(level || lastLevel, 1, ST.unlocked(save));
    world = ST.create({ mode: mode, level: level, dda: mode === 'duo' ? 0.35 : ctrl(mode).level, seed: (Date.now() & 0xffff) + 1 });
    cams = [0, 0];
    popups.length = 0;
    particles.clear();
    chompBites = 0;
    Kit.hitstop.reset();
    Kit.keys.reset();
    roundOpen = true;
    Kit.stats.round(roundId(mode, level));
    if (mode !== 'duo') Kit.track.tier(ctrl(mode).tier);
    coachOn = !save.coach && mode === 'level' && level === 1;
    if (coachOn) Kit.stats.tutorial('start');
    setScreen('play');
    if (J) J.select();
  }
  function closeRound() {
    if (roundOpen) { Kit.stats.end('quit'); roundOpen = false; }
  }

  // Called the moment the outcome is decided (the bun lands or the last heart goes): stats,
  // DDA and the save are done then, and the result card shows after the chomp.
  var pendingNews = null, cardT = 0;
  function settle(res) {
    if (!roundOpen) return;
    roundOpen = false;
    if (res.mode === 'level') {
      Kit.stats.end(res.won ? 'win' : 'lose', res.score);
      dda.result(res.won ? 0.6 + res.stars * 0.13 : Kit.clamp(res.height / Math.max(1, world.info.target), 0, 1) * 0.5);
    } else if (res.mode === 'endless') {
      Kit.stats.end('end', res.height);
      ddaEndless.result(Kit.clamp(res.height / 18, 0, 1));
    } else {
      Kit.stats.end('end');
    }
    pendingNews = ST.record(save, res);
    if (pendingNews.eater) save.eater = pendingNews.eater.id; // the new eater does the chomp
    if (coachOn) { coachOn = false; save.coach = true; Kit.stats.tutorial('done'); }
    persist();
  }

  function showResult(res, news) {
    var title, sub;
    if (res.mode === 'duo') {
      title = res.winner === 0 ? 'فاز اللاعب الأول! 🏆' : 'فاز اللاعب الثاني! 🏆';
      sub = 'أول سندويش من ' + ST.DUO_TARGET + ' قطع يفوز!';
    } else if (res.mode === 'endless') {
      title = 'نام نام! 🚀';
      sub = 'وصل سندويشك إلى ' + res.height + ' قطعة' + (news.newBest ? ' — رقم قياسي جديد!' : '');
    } else if (res.won) {
      title = ['نام نام!', 'لذيذ جدًا!', 'سندويش البطل!'][Math.max(0, res.stars - 1)];
      sub = ST.WORLDS[ST.LEVELS[res.level - 1].world] + ' · المرحلة ' + res.level;
    } else {
      title = 'أوبس! 🥪';
      sub = res.height * 2 >= world.info.target ? 'سقط السندويش! جرّب مرة أخرى، أنت قريب.' : 'خذ وقتك: أسقط القطعة حين يصير الظل أخضر.';
    }
    $('resTitle').textContent = title;
    $('resSub').textContent = sub;
    var stars = $('resStars').children, show = res.mode === 'level';
    $('resStars').hidden = !show;
    for (var i = 0; i < 3; i++) stars[i].className = i < res.stars ? 'on' : '';
    $('resScore').textContent = Kit.fmt(res.score);
    $('resHeight').textContent = String(res.height);
    $('resPerf').textContent = String(res.perfects);
    var line = '';
    if (news.eater) line = 'آكل جديد: ' + news.eater.name + ' 😋';
    else if (news.opened && res.mode === 'level') line = 'فُتحت المرحلة ' + news.opened + '!';
    else if (news.newBest) line = 'رقم قياسي جديد! 🎉';
    $('resNews').hidden = !line;
    $('resNews').textContent = line;
    var hasNext = res.mode === 'level' && res.won && res.level < ST.LEVELS.length;
    $('btnNext').hidden = !hasNext;
    $('btnAgain').textContent = res.mode === 'level' && !res.won ? '↻ حاول مجددًا' : '↻ مرة أخرى';
    setScreen('result');
    if (J) {
      if (res.won || res.mode !== 'level') { J.levelUp(); for (var s = 1; s <= res.stars; s++) J.star(s); }
      else J.fail();
    }
    cardT = 0;
  }

  function pause() {
    if (screen !== 'play') return;
    Kit.keys.reset();
    setScreen('pause');
  }
  function resume() { if (screen === 'pause') setScreen('play'); }
  Kit.lifecycle({ pause: pause });

  /* ------------------------------------------------------------ input */
  function dropFor(i) {
    if (screen !== 'play' || !world) return;
    if (ST.drop(world, i)) {
      Kit.stats.act();
      if (J) J.whoosh(0.35);
    }
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || !world || e.button !== 0) return;
    var p = view.toLogical(e.clientX, e.clientY);
    dropFor(world.mode === 'duo' ? (p.x < W / 2 ? 0 : 1) : 0);
  });
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if (e.repeat) return;
      if (screen === 'play') pause(); else if (screen === 'pause') resume();
      else if (screen === 'levels' || screen === 'eaters') setScreen('title');
      return;
    }
    if (e.repeat) return;
    if (screen === 'play' && world) {
      if (world.mode === 'duo') {
        if (c === 'Space' || c === 'KeyS' || c === 'KeyW') dropFor(0);
        else if (c === 'ArrowDown' || c === 'Enter' || c === 'NumpadEnter' || c === 'ArrowUp') dropFor(1);
      } else if (c === 'Space' || c === 'Enter' || c === 'NumpadEnter' || c === 'ArrowDown' || c === 'KeyS' || c === 'ArrowUp' || c === 'KeyW') dropFor(0);
      return;
    }
    if (screen === 'pause' && c === 'Space') { e.preventDefault(); resume(); }
    else if (screen === 'title' && (c === 'Enter' || c === 'Space')) { e.preventDefault(); start('level', lastLevel); }
    else if (screen === 'result' && cardT > 0.6) {
      // Space is left out so a drop key mashed at the end cannot skip the card.
      if (c === 'KeyR') again();
      else if (c === 'Enter' || c === 'NumpadEnter') { e.preventDefault(); if (!$('btnNext').hidden) next(); else again(); }
    }
  });

  function again() { if (world) start(world.mode, world.level); }
  function next() { if (world) start('level', Math.min(ST.LEVELS.length, world.level + 1)); }

  $('btnPlay').addEventListener('click', function () { start('level', lastLevel); });
  $('btnLevels').addEventListener('click', function () { if (J) J.tap(); setScreen('levels'); });
  $('btnEndless').addEventListener('click', function () { start('endless'); });
  $('btnDuo').addEventListener('click', function () { start('duo'); });
  $('btnEaters').addEventListener('click', function () { if (J) J.tap(); setScreen('eaters'); });
  $('btnPause').addEventListener('click', pause);
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', function () { again(); });
  $('btnHome').addEventListener('click', function () { closeRound(); setScreen('title'); });
  $('btnAgain').addEventListener('click', again);
  $('btnNext').addEventListener('click', next);
  $('btnMenu').addEventListener('click', function () { setScreen('title'); });
  $('levelsBack').addEventListener('click', function () { setScreen('title'); });
  $('eatersBack').addEventListener('click', function () { setScreen('title'); });
  $('worlds').addEventListener('click', function (e) {
    var b = e.target.closest('[data-level]');
    if (b && !b.disabled) start('level', Number(b.dataset.level));
  });
  $('eaters').addEventListener('click', function (e) {
    var b = e.target.closest('[data-eater]');
    if (!b || b.disabled) return;
    save.eater = b.dataset.eater;
    persist();
    if (J) J.pop(0.6);
    paintEaters();
  });

  /* ------------------------------------------------------------ events → juice */
  function towerScreenX(ti) { return world.towers[ti].x0; }
  function toScreenY(ti, y) { return GROUND - (y - cams[ti]); }
  function popup(x, y, text, color, size) {
    popups.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 34, life: 1, max: 1 });
    if (popups.length > 10) popups.shift();
  }
  var PERFECT_WORDS = ['مثالي!', 'رائع!', 'بطل!', 'مذهل!', 'خارق!'];
  function handleEvents() {
    var ev = world.ev;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i], ti = e.tower || 0;
      if (e.type === 'perfect') {
        Kit.track.hit();
        if (J) J.streak(e.combo);
        popup(e.x, toScreenY(ti, e.y) - 30, PERFECT_WORDS[Math.min(4, e.combo - 1)] + (e.combo > 1 ? ' ' + LTR('×' + Math.min(5, e.combo)) : ''), '#ffd23f', 38 + Math.min(4, e.combo) * 4);
        particles.burst(e.x, toScreenY(ti, e.y), { count: 18, colors: ['#ffd23f', '#fff', '#5fd35a'], speed: 260, gravity: 500 });
        if (e.silly) popup(e.x, toScreenY(ti, e.y) - 80, LTR('+30') + ' 😂', '#ff9fc4', 30);
        if (coachOn && world.towers[0].perfects >= 1) { coachOn = false; save.coach = true; Kit.stats.tutorial('done'); persist(); }
      } else if (e.type === 'land') {
        Kit.track.hit();
        if (J) J.land(Math.min(1, 0.3 + Math.abs(e.off)));
        if (e.silly) popup(e.x, toScreenY(ti, e.y) - 40, LTR('+40') + ' 😂', '#ff9fc4', 30);
        else if (Math.abs(e.off) > 0.4) popup(e.x, toScreenY(ti, e.y) - 30, 'يتمايل! 😬', '#fff', 28);
      }
      if ((e.type === 'perfect' || e.type === 'land') && world.mode === 'endless') {
        var h = ST.stacked(world.towers[0]);
        if (h > 0 && h % 10 === 0) {
          popup(W / 2, 260, LTR(h) + ' قطعة! 🎉', '#ffd23f', 54);
          if (J) J.levelUp();
        }
      }
      if (e.type === 'miss') {
        Kit.track.miss();
        shake.add(e.why === 'topple' ? 16 : 9);
        flash = 0.35;
        if (J) J.impact(e.why === 'topple' ? 0.9 : 0.5);
        popup(towerScreenX(ti), 200, e.free ? 'أوبس! لا بأس 😅' : e.hearts > 0 ? 'أوبس! ' + '❤'.repeat(e.hearts) : 'أوبس!', '#ff6b6b', 40);
      } else if (e.type === 'straighten') {
        popup(towerScreenX(ti), 150, 'تعديل سحري ✨', '#b6f0ff', 34);
        if (J) J.chime(2);
      } else if (e.type === 'heart') {
        popup(towerScreenX(ti), 110, '+❤', '#ff6b9a', 40);
        if (J) J.coin(2);
      } else if (e.type === 'wind') {
        windShow = 2.2;
        if (J) J.whoosh(0.6);
      } else if (e.type === 'bun') {
        if (J) J.pop(0.9);
        Kit.stats.busy();
      } else if (e.type === 'chomp') {
        chompBites = 0; nextBiteT = 0.55;
      } else if (e.type === 'crumble') {
        if (J) J.fail();
        popup(towerScreenX(ti), 220, 'انهار! ابدأ من جديد', '#fff', 30);
      } else if (e.type === 'lost') {
        if (J) J.fail();
      } else if (e.type === 'decided') {
        settle(world.result);
      } else if (e.type === 'done') {
        showResult(world.result, pendingNews || {});
      }
    }
    ev.length = 0;
  }

  /* ------------------------------------------------------------ loop */
  function update(dt) {
    cardT += dt; // game time on the result card: a held key cannot skip it, however slow the PC
    if (screen !== 'play' || !world) return;
    if (Kit.hitstop.tick(dt)) return;
    ST.step(world, dt);
    if (world.phase === 'bun' || world.phase === 'chomp' || world.phase === 'lost') Kit.stats.busy();
    if (world.phase === 'chomp') {
      nextBiteT -= dt;
      if (nextBiteT <= 0 && chompBites < 3) {
        chompBites++;
        nextBiteT = 0.5;
        shake.add(10);
        if (J) J.impact(0.7);
        var t0 = world.towers[world.winner >= 0 ? world.winner : 0];
        particles.burst(t0.x0 + 120, GROUND - 200, { count: 26, colors: ['#f2b45a', '#5fd35a', '#ff4b4b', '#ffd23f'], speed: 320, gravity: 700 });
        popup(t0.x0, 140, ['نام!', 'نام نام!', 'يمّي! 😋'][chompBites - 1], '#fff', 50);
      }
    }
    handleEvents();
    // Cameras follow each tower's top.
    for (var i = 0; i < world.towers.length; i++) {
      var want = Math.max(0, ST.height(world.towers[i]) - 330);
      cams[i] += (want - cams[i]) * Math.min(1, dt * 4);
    }
    shake.update(dt);
    particles.update(dt);
    for (var p = popups.length - 1; p >= 0; p--) { popups[p].life -= dt; popups[p].y -= 40 * dt; if (popups[p].life <= 0) popups.splice(p, 1); }
    if (flash > 0) flash -= dt;
    if (windShow > 0) windShow -= dt;
    Kit.keys.endFrame();
  }

  function render() {
    if (screen !== 'play' && !renderDirty && screen !== 'title') return;
    renderDirty = false;
    var c = ctx;
    if (!world || screen === 'title' || screen === 'levels' || screen === 'eaters') { drawTitleScene(c); return; }
    c.save();
    c.translate(shake.x, shake.y);
    if (world.mode === 'duo') {
      for (var i = 0; i < 2; i++) {
        c.save();
        c.beginPath(); c.rect(i * W / 2, 0, W / 2, H); c.clip();
        drawWorld(c, i, world.info.world);
        c.restore();
      }
      c.fillStyle = '#3a2216'; c.fillRect(W / 2 - 3, 0, 6, H);
    } else drawWorld(c, 0, world.info.world);
    particles.draw(c);
    drawPopups(c);
    c.restore();
    if (flash > 0) { c.fillStyle = 'rgba(255,80,80,' + (flash * 0.5) + ')'; c.fillRect(0, 0, W, H); }
    drawHud(c);
  }

  function drawWorld(c, ti, wd) {
    var t = world.towers[ti], cam = cams[ti];
    A.sky(c, wd, W, H, cam);
    A.scenery(c, wd, W, H, GROUND, cam, world.t);
    // the tower, swaying from its base
    var n = t.pieces.length;
    var chompCut = world.phase === 'chomp' && (world.winner < 0 || world.winner === ti) ? Math.floor(n * (chompBites / 3)) : 0;
    for (var k = 0; k < n - chompCut; k++) {
      var p = t.pieces[k], sy = toScreenY(ti, p.y);
      if (sy < -80 || sy - p.h > H + 80) continue;
      var lean = t.sway * (p.y / 400);
      A.piece(c, p.id, p.x + lean, toScreenY(ti, p.y), p.w, p.h, world.t);
    }
    // the landing shadow: green when the drop would be perfect
    var top = ST.top(t);
    if (t.hanging && !t.done && world.phase === 'play') {
      var f = ST.FOOD[t.hanging], lx = ST.landingX(world, ti), dx = lx - top.x, perfect = Math.abs(dx) <= world.perfectR;
      var ty = toScreenY(ti, top.y + top.h);
      c.globalAlpha = 0.55;
      c.fillStyle = perfect ? '#5fd35a' : Math.abs(dx) > (top.w + f.w) / 2 * 0.66 ? '#ff6b6b' : '#3a2216';
      A.rr(c, lx - f.w / 2, ty - 8, f.w, 10, 5); c.fill();
      if (perfect) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); }
      c.globalAlpha = 1;
      if (coachOn && ti === 0 && screen === 'play') drawCoach(c, top, ty, perfect);
    }
    // the crane and its piece
    var cy = toScreenY(ti, ST.craneY(t));
    var swing = Math.sin(world.t * 6) * (t.crane.dir || 1) * 0.6;
    if (!t.done) A.crane(c, t.crane.x, cy, W, swing);
    if (t.hanging && !t.done && t.rebuildT <= 0) {
      var hf = ST.FOOD[t.hanging];
      A.piece(c, t.hanging, t.crane.x + swing * 6, cy + 4 + hf.h, hf.w, hf.h, world.t);
    }
    if (t.falling) A.piece(c, t.falling.id, t.falling.x, toScreenY(ti, t.falling.y), t.falling.w, t.falling.h, world.t);
    for (var d = 0; d < t.debris.length; d++) {
      var b = t.debris[d];
      c.save();
      c.translate(b.x, toScreenY(ti, b.y) - b.h / 2);
      c.rotate(b.rot);
      A.piece(c, b.id, 0, b.h / 2, b.w, b.h, world.t);
      c.restore();
    }
    // the eater arrives for the chomp
    var fed = world.phase === 'bun' || world.phase === 'chomp' || (world.phase === 'done' && world.result && world.result.won);
    if (fed && (world.winner < 0 || world.winner === ti)) {
      var enter = Math.min(1, (world.phase === 'bun' ? world.phaseT / 0.6 : 1));
      var open = world.phase === 'chomp' ? Math.abs(Math.sin(world.phaseT * Math.PI * 2)) : 0.6;
      var ex = t.x0 + 210 + (1 - enter) * 400;
      if (world.mode === 'duo') ex = t.x0 + 120 + (1 - enter) * 300;
      A.eater(c, save.eater, ex, GROUND - 230, world.mode === 'duo' ? 0.55 : 0.8, open, -1);
    }
    if (windShow > 0 || (world.info.wind && world.wind)) {
      c.globalAlpha = Math.min(1, 0.5 + windShow);
      c.fillStyle = '#fff';
      c.font = '700 30px Fredoka, sans-serif';
      c.textAlign = 'center';
      c.direction = 'ltr';
      c.fillText(world.wind > 0 ? '💨 ➜➜' : '⬅⬅ 💨', t.x0, 150);
      c.globalAlpha = 1;
    }
  }

  function drawCoach(c, top, ty, perfect) {
    var bob = Math.sin(world.t * 6) * 6;
    c.save();
    c.direction = 'rtl';
    c.font = '700 30px Fredoka, sans-serif';
    c.textAlign = 'center';
    var msg = perfect ? 'الآن! انقر أو اضغط مسافة 👇' : 'انتظر حتى يصير الظل أخضر';
    var w = c.measureText(msg).width + 40;
    c.fillStyle = perfect ? '#5fd35a' : '#fff';
    A.rr(c, top.x - w / 2, ty - 128 + bob, w, 50, 25); c.fill();
    c.lineWidth = 4; c.strokeStyle = '#3a2216'; c.stroke();
    c.fillStyle = '#3a2216';
    c.fillText(msg, top.x, ty - 93 + bob);
    c.restore();
  }

  function drawPopups(c) {
    c.save();
    c.direction = 'rtl';
    c.textAlign = 'center';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i], a = Math.min(1, p.life * 2), s = 1 + (1 - p.life) * 0.2;
      c.globalAlpha = a;
      c.font = '700 ' + Math.round(p.size * s) + 'px Fredoka, sans-serif';
      c.lineWidth = 7; c.strokeStyle = '#3a2216'; c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }

  function drawHud(c) {
    c.save();
    c.direction = 'rtl';
    c.font = '700 30px Fredoka, sans-serif';
    if (world.mode === 'duo') {
      for (var i = 0; i < 2; i++) hudTower(c, i, i === 0 ? 84 : W / 2 + 24, i === 0 ? 'اللاعب 1 (S)' : 'اللاعب 2 (↓)');
    } else {
      hudTower(c, 0, 84, world.mode === 'endless' ? '🚀 إلى القمر' : 'المرحلة ' + world.level);
      var t = world.towers[0];
      c.textAlign = 'right';
      c.lineWidth = 6; c.strokeStyle = '#3a2216'; c.fillStyle = '#fff';
      var sc = '⭐ ' + LTR(Kit.fmt(t.score));
      c.strokeText(sc, W - 90, 50); c.fillText(sc, W - 90, 50);
      // next piece preview
      if (t.queue[0]) {
        c.fillStyle = '#ffffffcc'; A.rr(c, W - 236, 70, 170, 96, 18); c.fill();
        c.font = '700 20px Fredoka, sans-serif'; c.fillStyle = '#3a2216'; c.textAlign = 'center';
        c.fillText('التالي', W - 151, 94);
        c.save(); c.translate(W - 151, 152); c.scale(0.56, 0.56);
        var nf = ST.FOOD[t.queue[0]]; A.piece(c, t.queue[0], 0, 0, nf.w, nf.h, world.t);
        c.restore();
      }
      if (t.combo >= 2) {
        c.font = '700 26px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#ffd23f';
        var combo = 'سلسلة ' + LTR('×' + Math.min(5, t.combo));
        c.strokeText(combo, W / 2, 50); c.fillText(combo, W / 2, 50);
      }
    }
    c.restore();
  }
  function hudTower(c, ti, x, label) {
    var t = world.towers[ti];
    c.textAlign = 'left';
    c.font = '700 24px Fredoka, sans-serif';
    c.lineWidth = 6; c.strokeStyle = '#3a2216'; c.fillStyle = '#fff';
    c.strokeText(label, x, 40); c.fillText(label, x, 40);
    var hearts = '';
    for (var h = 0; h < t.maxHearts; h++) hearts += h < t.hearts ? '❤' : '🤍';
    c.font = '700 28px Fredoka, sans-serif';
    c.fillStyle = '#ff4f6d';
    c.fillText(hearts, x, 78);
    var target = world.info.target;
    if (target) {
      var n = Math.min(target, ST.stacked(t) - (t.bun ? 0 : 0));
      var bw = 220;
      c.fillStyle = '#3a2216aa'; A.rr(c, x, 92, bw, 22, 11); c.fill();
      var fw = Math.max(16, (bw - 6) * n / target); // fills from the right, like Arabic reading
      c.fillStyle = '#5fd35a'; A.rr(c, x + bw - 3 - fw, 95, fw, 16, 8); c.fill();
      c.font = '700 18px Fredoka, sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'center';
      c.fillText('🥪 ' + LTR(n + ' / ' + target), x + bw / 2, 110);
    } else {
      c.font = '700 22px Fredoka, sans-serif'; c.fillStyle = '#fff';
      c.fillText('🥪 ' + LTR(ST.stacked(t)) + '   🏆 ' + LTR(save.best), x, 112);
    }
  }

  var titleT = 0;
  function drawTitleScene(c) {
    titleT += 1 / 60;
    A.sky(c, 0, W, H, 0);
    A.scenery(c, 0, W, H, GROUND, 0, titleT);
    // a demo tower with a sleepy cat
    var stack = ['plate', 'bread', 'lettuce', 'cheese', 'tomato', 'cat', 'ham', 'egg', 'bun'];
    var y = GROUND, sway = Math.sin(titleT * 2) * 6;
    for (var i = 0; i < stack.length; i++) {
      var f = stack[i] === 'plate' ? { w: ST.PLATE_W, h: 26 } : ST.FOOD[stack[i]];
      A.piece(c, stack[i], 1020 + sway * i / 8 + (i % 2 ? 6 : -4), y, f.w * 0.8, f.h * 0.8, titleT);
      y -= f.h * 0.8;
    }
    A.eater(c, save.eater, 230, GROUND - 170, 0.55, 0.3 + Math.abs(Math.sin(titleT * 2)) * 0.3, 1);
  }

  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });

  window.__game = {
    get state() {
      var t = world ? world.towers[0] : null;
      return { screen: screen, t: world ? world.t : 0, x: t ? t.crane.x : 0, drops: t ? t.drops : 0, height: t ? ST.stacked(t) : 0,
        mode: world ? world.mode : null, level: world ? world.level : 0, hearts: t ? t.hearts : 0, score: t ? t.score : 0,
        phase: world ? world.phase : null, perfects: t ? t.perfects : 0, combo: t ? t.combo : 0, coach: coachOn };
    },
    world: function () { return world; },
    point: function (x, y) { return { x: view.left + x * view.scale, y: view.top + y * view.scale }; },
    save: function () { return JSON.parse(JSON.stringify(save)); }
  };
  setScreen('title');
  Kit.ready();
})();
