/* إكس أو — the cup controller. Boots straight into a live board against the next cup
 * opponent; a round counts for the play statistics from the child's first move. */
(function () {
  'use strict';
  var Kit = window.Kit, T = window.TTT, Art = window.TTTArt, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };
  var app = $('boardApp'), boardEl = $('gameBoard');

  var store = Kit.store('tic-tac-toe');
  var save = T.loadSave(store.get('cup', null));
  var saveStatus = Kit.saveStatus({ retry: persist });
  function persist() {
    var ok = store.set('cup', save);
    if (ok) saveStatus.saved(); else saveStatus.failed();
    return ok;
  }
  var dda = Kit.dda('tic-tac-toe', { id: 'cup', start: 0.4, target: 0.6, tiers: 5 });

  var mute = Kit.muteButton({ key: false });
  mute.id = 'soundButton';
  mute.classList.add('tool');
  document.querySelector('.hud-tools').appendChild(mute);

  /* ------------------------------------------------------------ state */
  var mode = 'computer';            // 'computer' | 'local' | 'menu'
  var botIndex = T.nextBot(save);
  var localBoard = 'classic';
  var st = null;                    // engine state of the round on the board
  var match = { one: 0, two: 0, round: 0, over: false };
  var nextStarter = 1;
  var paused = false;
  var counted = false;              // a statistics round is open
  var aiTimer = 0, bubbleTimer = 0, flashTimer = 0;
  var focusIdx = -1, keyboardUsed = false;
  var cells = [];

  function bot() { return T.BOTS[botIndex]; }
  function finished() { return !st || T.finished(st); }
  function humanTurn() { return mode === 'local' || (st && st.turn === 1); }
  function canMove() { return (mode === 'computer' || mode === 'local') && !paused && !finished() && humanTurn(); }
  function ease() { return Kit.clamp((0.6 - dda.level) / 0.6, 0, 1); }
  function roundId() {
    if (mode === 'local') return st.kind === 'classic' ? 'local' : 'local-' + st.kind;
    var b = bot();
    return 'cpu-' + b.id + (b.board === 'mix' ? '-' + st.kind : '');
  }

  /* ------------------------------------------------------------ board DOM */
  function buildBoard(size) {
    if (cells.length === size * size && boardEl.dataset.size === String(size)) return;
    boardEl.textContent = '';
    cells = [];
    boardEl.dataset.size = String(size);
    boardEl.style.setProperty('--n', size);
    for (var i = 0; i < size * size; i++) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cell';
      b.dataset.move = String(i);
      b.setAttribute('role', 'gridcell');
      b.addEventListener('click', onCellClick);
      b.addEventListener('pointerenter', onCellHover);
      boardEl.appendChild(b);
      cells.push(b);
    }
  }

  function markFor(seat) {
    return Art.mark(save.skin, seat);
  }

  function paintBoard(fresh) {
    if (!st) return;
    buildBoard(st.size);
    var playable = canMove();
    var fade1 = T.nextToVanish(st, st.turn);
    var hints = tutorHints();
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i], v = st.cells[i];
      var want = v === 1 ? 'one' : v === 2 ? 'two' : '';
      if (c.dataset.v !== String(v)) {
        c.dataset.v = String(v);
        c.innerHTML = v ? markFor(v) : '';
        c.classList.toggle('one', v === 1);
        c.classList.toggle('two', v === 2);
        if (v && i === st.last && !fresh) Kit.retrigger(c, 'placed');
      }
      c.classList.toggle('winning', !!(st.win && st.win.indexOf(i) >= 0));
      c.classList.toggle('fading', i === fade1);
      c.classList.toggle('hint', hints.block === i);
      c.classList.toggle('hint-win', hints.win === i);
      c.disabled = !(playable && v === 0);
      c.setAttribute('aria-label', 'مربع ' + (i + 1) + (want === 'one' ? '، علامة اللاعب الأول' : want === 'two' ? '، علامة اللاعب الثاني' : '، فارغ'));
    }
    boardEl.dataset.moves = String(st.moves);
    boardEl.dataset.turn = String(st.turn);
    boardEl.dataset.winner = String(st.winner);
    boardEl.dataset.draw = String(st.draw);
    app.dataset.board = st.kind;
    app.classList.toggle('my-turn', playable);
    app.classList.toggle('their-turn', !finished() && !humanTurn());
    paintSides();
  }

  // The first two cup opponents show a learner where the danger (and the win) is.
  function tutorHints() {
    var out = { block: -1, win: -1 };
    if (mode !== 'computer' || botIndex > 1 || !st || finished() || st.turn !== 1 || paused) return out;
    out.block = T.immediate(st, 2);
    if (botIndex === 0) out.win = T.immediate(st, 1);
    if (out.win >= 0) out.block = -1;
    return out;
  }

  /* ------------------------------------------------------------ sides */
  var moodOne = 'idle', moodTwo = 'idle', sideKey = '';
  function paintSides() {
    var local = mode === 'local';
    var key = mode + '|' + botIndex + '|' + moodOne + '|' + moodTwo + '|' + save.skin;
    if (key !== sideKey) {
      sideKey = key;
      $('avatarOne').innerHTML = Art.hero(1, moodOne) + '<span class="badge">' + markFor(1) + '</span>';
      $('avatarTwo').innerHTML = (local ? Art.hero(2, moodTwo) : Art.bot(bot().id, moodTwo)) + '<span class="badge">' + markFor(2) + '</span>';
      $('nameOne').textContent = local ? 'اللاعب الأول' : 'أنت';
      $('nameTwo').textContent = local ? 'اللاعب الثاني' : bot().name;
      app.style.setProperty('--bot', local ? '#33c3ff' : bot().color);
    }
    pips($('pipsOne'), match.one);
    pips($('pipsTwo'), match.two);
    var turn = st && !finished() ? st.turn : 0;
    document.querySelector('.side-one').classList.toggle('active', turn === 1);
    document.querySelector('.side-two').classList.toggle('active', turn === 2);
    $('starCount').textContent = String(T.totalStars(save));
  }
  function pips(el, n) {
    var key = String(n);
    if (el.dataset.n === key) return;
    var grew = Number(el.dataset.n || 0) < n;
    el.dataset.n = key;
    var html = '';
    for (var i = 0; i < T.WINS_TO_TAKE; i++) html += '<i class="' + (i < n ? 'on' + (grew && i === n - 1 ? ' new' : '') : '') + '"></i>';
    el.innerHTML = html;
  }
  function setMoods(one, two) {
    moodOne = one; moodTwo = two;
    paintSides();
  }

  function say(text, ms) {
    var b = $('bubble');
    clearTimeout(bubbleTimer);
    if (!text) { b.hidden = true; return; }
    b.textContent = text;
    b.hidden = false;
    Kit.retrigger(b, 'pop');
    bubbleTimer = setTimeout(function () { b.hidden = true; }, ms || 2200);
  }

  function line(text) { $('turnLine').textContent = text; }
  function turnText() {
    if (!st) return;
    if (mode === 'local') {
      line(st.turn === 1 ? 'دور اللاعب الأول' : 'دور اللاعب الثاني');
      return;
    }
    if (st.turn === 2) { line(bot().name + ' يفكّر…'); return; }
    var h = tutorHints();
    if (h.win >= 0) line('تستطيع الفوز! ابحث عن المربع اللامع ✨');
    else if (h.block >= 0) line('انتبه! سُدّ طريق ' + bot().name + ' 🛑');
    else if (T.nextToVanish(st, 1) >= 0) line('دورك! أقدم علامة لك ستختفي 👻');
    else line('دورك! اختر مربعًا');
  }

  /* ------------------------------------------------------------ flow */
  function clearAi() { clearTimeout(aiTimer); aiTimer = 0; }
  function quitOpen() {
    if (counted) { Kit.stats.end('quit'); counted = false; }
  }

  function newRound(starter) {
    clearAi();
    hideBanner();
    clearWinLine();
    match.round++;
    var kind = mode === 'local' ? localBoard : T.boardFor(bot(), match.round);
    st = T.create(kind, starter);
    nextStarter = 3 - starter;
    counted = false;
    $('rematchButton').hidden = true;
    $('nextBotButton').hidden = true;
    for (var i = 0; i < cells.length; i++) { cells[i].dataset.v = ''; cells[i].innerHTML = ''; }
    paintBoard(true);
    setMoods('idle', mode === 'computer' && starter === 2 ? 'think' : 'idle');
    turnText();
    if (mode === 'computer' && match.round === 1) {
      var b = bot();
      say(kindIntro(kind) || (botIndex === 0 ? 'أنا نعسان… هيا نلعب! 😴' : 'هيا نلعب يا بطل!'), 2600);
      if (b.board === 'mix') say('ملك الكأس! كل جولة لوحة مختلفة 👑', 2800);
    } else if (mode === 'computer' && bot().board === 'mix') {
      say(kindIntro(kind), 2200);
    }
    if (mode === 'computer' && st.turn === 2) scheduleAi();
    else if (mode === 'computer') Kit.track.cue();
    restoreFocus();
  }
  function kindIntro(kind) {
    if (kind === 'vanish') return 'لوحة المتلاشية: 3 علامات فقط لكل واحد! 👻';
    if (kind === 'big') return 'لوحة كبيرة 4×4: ثلاثة في صف تكفي!';
    return '';
  }

  function startMatch(newMode, opts) {
    opts = opts || {};
    clearAi();
    quitOpen();
    paused = false;
    $('pauseLayer').hidden = true;
    mode = newMode;
    if (newMode === 'computer' && opts.bot != null) botIndex = Kit.clamp(opts.bot | 0, 0, T.unlockedBots(save) - 1);
    if (newMode === 'local' && opts.board) localBoard = T.BOARDS[opts.board] ? opts.board : 'classic';
    match = { one: 0, two: 0, round: 0, over: false };
    app.dataset.mode = newMode;
    $('cupLayer').hidden = true;
    $('pcButton').setAttribute('aria-pressed', String(newMode === 'computer'));
    $('localButton').setAttribute('aria-pressed', String(newMode === 'local'));
    sideKey = '';
    say('');
    newRound(1);
  }

  function openMenu() {
    clearAi();
    quitOpen();
    paused = false;
    $('pauseLayer').hidden = true;
    mode = 'menu';
    app.dataset.mode = 'menu';
    $('pcButton').setAttribute('aria-pressed', 'false');
    $('localButton').setAttribute('aria-pressed', 'false');
    hideBanner();
    say('');
    renderCup();
    $('cupLayer').hidden = false;
    if (st) paintBoard();
  }

  function play(idx, seat) {
    var n = T.play(st, idx);
    if (!n) { if (J) J.error(); return false; }
    var mover = st.turn;
    if (mover !== seat) return false;
    if (!counted && (mode === 'local' || mover === 1)) {
      counted = true;
      Kit.stats.round(roundId());
    }
    var vanished = n.gone;
    st = n;
    paintBoard();
    if (vanished >= 0) poof(vanished);
    if (J) {
      if (mover === 1) J.tap(); else J.pop(0.45);
    }
    if (T.finished(st)) roundOver();
    else {
      turnText();
      if (mode === 'computer') {
        if (st.turn === 2) {
          setMoods('idle', T.immediate(st, 1) >= 0 ? 'shock' : 'think');
          scheduleAi();
        } else {
          setMoods('idle', T.immediate(st, 2) >= 0 ? 'sly' : 'idle');
          Kit.track.cue();
          restoreFocus();
        }
      } else restoreFocus();
    }
    return true;
  }

  function scheduleAi() {
    clearAi();
    if (paused || mode !== 'computer' || finished() || st.turn !== 2) return;
    var think = 420 + Math.random() * 360 + (st.moves === 0 ? 150 : 0);
    aiTimer = setTimeout(function () {
      aiTimer = 0;
      if (paused || mode !== 'computer' || finished() || st.turn !== 2) return;
      var idx = T.botMove(st, bot(), Math.random, ease());
      if (idx >= 0) play(idx, 2);
    }, think);
  }

  function roundOver() {
    clearAi();
    var w = st.winner;
    var b = bot();
    if (w) drawWinLine(st.win);
    if (mode === 'computer') {
      Kit.stats.end(st.draw ? 'draw' : w === 1 ? 'win' : 'lose');
      counted = false;
      dda.result(st.draw ? 0.5 : w === 1 ? 1 : 0);
      if (w === 1) { Kit.track.hit(); save.rounds++; }
      else if (w === 2) Kit.track.miss();
    } else if (counted) {
      Kit.stats.end(st.draw ? 'draw' : 'end');
      counted = false;
    }
    if (w === 1) match.one++;
    if (w === 2) match.two++;
    var won = match.one >= T.WINS_TO_TAKE || match.two >= T.WINS_TO_TAKE;
    paintBoard();
    if (st.draw) {
      line('تعادل! 🤝 لا أحد فاز');
      setMoods('think', 'think');
      if (mode === 'computer') say('تعادل! مرة أخرى؟');
      if (J) J.chime(1);
    } else if (mode === 'local') {
      line(w === 1 ? 'فاز اللاعب الأول! 🎉' : 'فاز اللاعب الثاني! 🎉');
      setMoods(w === 1 ? 'happy' : 'sad', w === 2 ? 'happy' : 'sad');
      celebrate(w === 1 ? '#ff4f8b' : '#33c3ff', won);
    } else if (w === 1) {
      line('رائع! ربحت الجولة 🎉');
      setMoods('happy', 'sad');
      say(Kit.pick(['واو! أحسنت!', 'كيف فعلتها؟!', 'أنت سريع جدًا!']));
      celebrate('#ffd23f', won);
    } else {
      line('ربح ' + b.name + ' الجولة');
      setMoods('sad', 'happy');
      say(Kit.pick(['نقطة لي! 😄', 'هاها! جولة لي', 'جرّب مرة أخرى!']));
      if (J) J.fail();
    }
    if (won) matchOver();
    var rb = $('rematchButton');
    rb.textContent = won ? 'مباراة جديدة ↻' : 'جولة جديدة ▶';
    rb.hidden = false;
    persistIfComputer();
    setTimeout(function () { if (!rb.hidden && keyboardUsed) focusQuiet(rb); }, 0);
  }

  function matchOver() {
    match.over = true;
    var won = match.one > match.two;
    var html;
    if (mode === 'local') {
      html = '<b>🏆</b><span>' + (won ? 'بطل المباراة: اللاعب الأول!' : 'بطل المباراة: اللاعب الثاني!') + '</span>';
      line(won ? 'اللاعب الأول بطل المباراة! 🏆' : 'اللاعب الثاني بطل المباراة! 🏆');
    } else if (won) {
      var stars = T.starsFor(match.two);
      var before = save.stars[botIndex] || 0;
      var unlockedBefore = T.unlockedBots(save), starsBefore = T.totalStars(save);
      save.stars[botIndex] = Math.max(before, stars);
      var opened = T.unlockedBots(save) > unlockedBefore;
      var newSkin = skinJustUnlocked(starsBefore, T.totalStars(save));
      html = '<b>🏆</b><span>هزمت ' + bot().name + '!</span><em dir="ltr">' + starsText(stars) + '</em>' +
        (newSkin ? '<small>شكل جديد: ' + newSkin + ' 🎨</small>' : opened ? '<small>خصم جديد ينتظرك!</small>' : '');
      line('🏆 فزت بالمباراة! ' + (botIndex === T.BOTS.length - 1 ? 'أنت ملك إكس أو!' : ''));
      say('أنت البطل! 🏆', 2600);
      if (J) { J.levelUp(); for (var s = 1; s <= stars; s++) J.star(s); }
      var nb = $('nextBotButton');
      nb.hidden = !(botIndex < T.BOTS.length - 1 && T.unlockedBots(save) > botIndex + 1);
      if (!nb.hidden) nb.textContent = 'التالي: ' + T.BOTS[botIndex + 1].name + ' ▶';
    } else {
      html = '<b>💪</b><span>' + bot().name + ' ربح هذه المرة</span><small>حاول مجددًا، أنت قريب!</small>';
      line('ربح ' + bot().name + ' المباراة. حاول مرة أخرى!');
      say('فزتُ هذه المرة! 😄', 2600);
    }
    showBanner(html, won ? 'win' : 'lose');
    paintSides();
  }
  function skinJustUnlocked(before, after) {
    for (var i = 0; i < T.SKINS.length; i++) if (T.SKINS[i].need > before && T.SKINS[i].need <= after) return T.SKINS[i].name;
    return '';
  }
  function starsText(n) { var s = ''; for (var i = 0; i < 3; i++) s += i < n ? '★' : '☆'; return s; }
  function persistIfComputer() { if (mode === 'computer') persist(); }

  function rematch() {
    if (!(mode === 'computer' || mode === 'local') || !finished()) return;
    if (match.over) {
      match = { one: 0, two: 0, round: 0, over: false };
      newRound(1);
      return;
    }
    newRound(nextStarter);
    if (J) J.select();
  }

  /* ------------------------------------------------------------ fx */
  var fx = $('fx'), fctx = fx.getContext('2d'), parts = [], fxRaf = 0, fxLast = 0;
  function sizeFx() {
    var r = fx.getBoundingClientRect();
    var dpr = Math.min(1.5, window.devicePixelRatio || 1);
    fx.width = Math.max(1, Math.round(r.width * dpr));
    fx.height = Math.max(1, Math.round(r.height * dpr));
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function celebrate(color, big) {
    if (J) J.chime(big ? 3 : 2);
    if (Kit.motion.reduced()) return;
    sizeFx();
    var r = fx.getBoundingClientRect(), cols = [color, '#ffd23f', '#4fd17a', '#ff8fd1', '#4dd0ff', '#fff'];
    var n = big ? 110 : 60;
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, sp = 260 + Math.random() * (big ? 420 : 300);
      parts.push({ x: r.width / 2, y: r.height * 0.55, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.4 + Math.random() * 0.6,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, w: 6 + Math.random() * 7, h: 4 + Math.random() * 5, c: cols[i % cols.length] });
    }
    if (parts.length > 260) parts.splice(0, parts.length - 260);
    if (!fxRaf) { fxLast = 0; fxRaf = requestAnimationFrame(fxFrame); }
  }
  function fxFrame(t) {
    var dt = fxLast ? Math.min(0.05, (t - fxLast) / 1000) : 0.016;
    fxLast = t;
    var r = fx.getBoundingClientRect();
    fctx.clearRect(0, 0, r.width, r.height);
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy += 700 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      fctx.save();
      fctx.globalAlpha = Math.min(1, p.life * 1.5);
      fctx.translate(p.x, p.y); fctx.rotate(p.rot);
      fctx.fillStyle = p.c;
      fctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      fctx.restore();
    }
    if (parts.length) fxRaf = requestAnimationFrame(fxFrame);
    else { fxRaf = 0; fctx.clearRect(0, 0, r.width, r.height); }
  }
  function poof(idx) {
    var c = cells[idx];
    if (!c) return;
    Kit.retrigger(c, 'poofed');
    if (J) J.whoosh(0.3);
  }

  var winLine = $('winLine').firstElementChild;
  function drawWinLine(list) {
    if (!list || !st) return;
    var n = st.size, a = list[0], b = list[list.length - 1];
    var cx = function (i) { return ((i % n) + 0.5) * 100 / n; }, cy = function (i) { return (Math.floor(i / n) + 0.5) * 100 / n; };
    var dx = cx(b) - cx(a), dy = cy(b) - cy(a), len = Math.hypot(dx, dy) || 1, ext = 34 / n;
    winLine.setAttribute('x1', cx(a) - dx / len * ext); winLine.setAttribute('y1', cy(a) - dy / len * ext);
    winLine.setAttribute('x2', cx(b) + dx / len * ext); winLine.setAttribute('y2', cy(b) + dy / len * ext);
    $('winLine').classList.remove('show');
    Kit.retrigger($('winLine'), 'show');
    if (J) J.whoosh(0.8);
  }
  function clearWinLine() { $('winLine').classList.remove('show'); }

  function showBanner(html, kind) {
    var el = $('banner');
    el.innerHTML = html;
    el.className = 'banner ' + kind;
    el.hidden = false;
    Kit.retrigger(el, 'pop');
  }
  function hideBanner() { var el = $('banner'); el.hidden = true; el.textContent = ''; }

  /* ------------------------------------------------------------ cup map */
  var BOARD_NAMES = { classic: 'كلاسيك 3×3', vanish: 'المتلاشية 👻', big: 'كبيرة 4×4', mix: 'كل اللوحات 👑' };
  function renderCup() {
    var road = $('cupRoad'), open = T.unlockedBots(save), html = '';
    for (var i = 0; i < T.BOTS.length; i++) {
      var b = T.BOTS[i], locked = i >= open, stars = save.stars[i] || 0;
      html += '<button type="button" class="bot-card' + (locked ? ' locked' : '') + (i === botIndex ? ' current' : '') + '" data-bot="' + i + '"' +
        (locked ? ' disabled' : '') + ' style="--c:' + b.color + '">' +
        '<span class="num" dir="ltr">' + (i + 1) + '</span>' +
        '<span class="pic">' + Art.bot(b.id, locked ? 'sly' : stars ? 'happy' : 'idle') + '</span>' +
        '<span class="nm">' + b.name + '</span>' +
        '<span class="bd">' + BOARD_NAMES[b.board] + '</span>' +
        '<span class="st" dir="ltr">' + (locked ? '🔒' : starsText(stars)) + '</span></button>';
    }
    road.innerHTML = html;
    var skins = '', total = T.totalStars(save);
    for (var k = 0; k < T.SKINS.length; k++) {
      var s = T.SKINS[k], ok = total >= s.need;
      skins += '<button type="button" class="skin' + (save.skin === s.id ? ' on' : '') + (ok ? '' : ' locked') + '" data-skin="' + s.id + '"' + (ok ? '' : ' disabled') +
        ' title="' + s.name + '"><span class="pair">' + Art.mark(s.id, 1) + Art.mark(s.id, 2) + '</span><span class="sn">' +
        (ok ? s.name : '🔒 ⭐' + s.need) + '</span></button>';
    }
    $('skinRow').innerHTML = skins;
    var lbs = document.querySelectorAll('[data-local-board]');
    for (var j = 0; j < lbs.length; j++) lbs[j].classList.toggle('on', lbs[j].dataset.localBoard === localBoard);
  }
  $('cupLayer').addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('button') : null;
    if (!t || t.disabled) return;
    if (t.dataset.bot != null) { if (J) J.select(); startMatch('computer', { bot: Number(t.dataset.bot) }); }
    else if (t.dataset.localBoard) { if (J) J.select(); startMatch('local', { board: t.dataset.localBoard }); }
    else if (t.dataset.skin) {
      save.skin = t.dataset.skin;
      persist();
      if (J) J.toggle(true);
      sideKey = '';
      for (var i = 0; i < cells.length; i++) cells[i].dataset.v = '';
      renderCup();
      paintBoard(true);
    }
  });

  /* ------------------------------------------------------------ pause */
  function pause() {
    if (paused || (mode !== 'computer' && mode !== 'local')) return;
    paused = true;
    clearAi();
    $('pauseLayer').hidden = false;
    paintBoard();
    setTimeout(function () { if (paused) focusQuiet($('resumeButton')); }, 0);
  }
  function resume() {
    if (!paused) return;
    paused = false;
    $('pauseLayer').hidden = true;
    paintBoard();
    turnText();
    if (mode === 'computer' && !finished() && st.turn === 2) scheduleAi();
    restoreFocus();
  }
  Kit.lifecycle({ pause: pause });
  window.addEventListener('pagehide', pause);

  /* ------------------------------------------------------------ input */
  function onCellClick(e) {
    var i = Number(e.currentTarget.dataset.move);
    if (!canMove()) return;
    if (e.detail > 0) keyboardUsed = false;
    focusIdx = i;
    play(i, mode === 'local' ? st.turn : 1);
  }
  function onCellHover(e) {
    if (canMove() && J && e.currentTarget.dataset.v === '0') J.hover();
  }
  // Never pulls focus into the game while the player is busy outside it (the portal's help,
  // another window): a pause on blur must leave the focus where the player put it.
  function focusQuiet(el) { if (!document.hasFocus()) return; try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); } }
  function enabledCell(i) { return cells[i] && !cells[i].disabled; }
  function restoreFocus() {
    if (!keyboardUsed || !canMove()) return;
    var act = document.activeElement;
    if (act && act.dataset && act.dataset.move != null && !act.disabled) return;
    var i = enabledCell(focusIdx) ? focusIdx : nearestEnabled(focusIdx < 0 ? 0 : focusIdx);
    if (i >= 0) focusQuiet(cells[i]);
  }
  function nearestEnabled(from) {
    for (var d = 0; d < cells.length; d++) {
      var a = (from + d) % cells.length;
      if (enabledCell(a)) return a;
    }
    return -1;
  }
  function moveFocus(dx, dy) {
    if (!st) return;
    var n = st.size, act = document.activeElement;
    var cur = act && act.dataset && act.dataset.move != null ? Number(act.dataset.move) : focusIdx;
    if (cur < 0 || cur >= cells.length) cur = Math.floor(cells.length / 2);
    var r = Math.floor(cur / n), c = cur % n;
    for (var step = 1; step <= n * n; step++) {
      c += dx; r += dy;
      if (c < 0) { c = n - 1; r--; } else if (c >= n) { c = 0; r++; }
      if (r < 0) r = n - 1; else if (r >= n) r = 0;
      var idx = r * n + c;
      if (enabledCell(idx)) { focusIdx = idx; focusQuiet(cells[idx]); return; }
    }
  }

  var FIELDS = 'input,textarea,select,[role=textbox],[role=combobox],[role=slider],[role=spinbutton]';
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    var code = e.code, t = e.target, onCell = !!(t && t.dataset && t.dataset.move != null);
    // letters and arrows typed into a text field or a slider belong to it, not to the game
    if (t && (t.isContentEditable || (t.closest && t.closest(FIELDS)))) return;
    if (code === 'Escape' || code === 'KeyP') {
      if (e.repeat) return;
      e.preventDefault();
      if (paused) resume(); else pause();
      return;
    }
    if (code === 'KeyM') {
      if (!e.repeat) { Kit.audio.unlock(); Kit.audio.toggleMute(); }
      return;
    }
    if (paused || mode === 'menu') return;
    if (code === 'KeyR') {
      if (!e.repeat) { e.preventDefault(); rematch(); }
      return;
    }
    var dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[code];
    if (dir) {
      e.preventDefault();
      keyboardUsed = true;
      moveFocus(dir[0], dir[1]);
      return;
    }
    if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') {
      if (onCell) {
        e.preventDefault();
        keyboardUsed = true;
        if (e.repeat) return;
        var i = Number(t.dataset.move);
        if (canMove() && st.cells[i] === 0) { focusIdx = i; play(i, mode === 'local' ? st.turn : 1); }
        return;
      }
      var native = t && t.closest && t.closest('button');
      if (!native && finished() && !e.repeat) { e.preventDefault(); rematch(); }
      else if (!native && canMove() && !e.repeat && code !== 'Space') { e.preventDefault(); keyboardUsed = true; restoreFocusForce(); }
    }
  });
  document.addEventListener('keyup', function (e) {
    var t = e.target;
    if (e.code === 'Space' && t && t.dataset && t.dataset.move != null) e.preventDefault();
  });
  function restoreFocusForce() {
    var i = nearestEnabled(focusIdx < 0 ? Math.floor(cells.length / 2) : focusIdx);
    if (i >= 0) { focusIdx = i; focusQuiet(cells[i]); }
  }

  $('pcButton').addEventListener('click', function () { if (J) J.select(); startMatch('computer', { bot: mode === 'menu' ? botIndex : botIndex }); });
  $('localButton').addEventListener('click', function () { if (J) J.select(); startMatch('local'); });
  $('leaveMatch').addEventListener('click', function () { if (J) J.back(); openMenu(); });
  $('rematchButton').addEventListener('click', function () { rematch(); });
  $('nextBotButton').addEventListener('click', function () {
    if (J) J.select();
    startMatch('computer', { bot: Math.min(botIndex + 1, T.unlockedBots(save) - 1) });
  });
  $('pauseButton').addEventListener('click', function () { if (paused) resume(); else pause(); });
  $('resumeButton').addEventListener('click', resume);
  $('restartRound').addEventListener('click', function () {
    if (!paused) return;
    paused = false;
    $('pauseLayer').hidden = true;
    quitOpen();
    match.round = Math.max(0, match.round - 1);
    newRound(st ? st.starter : 1);
  });
  $('pauseMap').addEventListener('click', function () { openMenu(); });
  window.addEventListener('resize', function () { if (parts.length) sizeFx(); });

  window.__game = {
    get state() {
      return { mode: mode, paused: paused, bot: botIndex, board: st ? st.kind : null, moves: st ? st.moves : 0, turn: st ? st.turn : 0,
        winner: st ? st.winner : 0, draw: st ? st.draw : false, match: { one: match.one, two: match.two, over: match.over, round: match.round },
        cells: st ? st.cells.slice() : [], stars: save.stars.slice(), skin: save.skin, ease: ease(), counted: counted };
    },
    save: function () { return JSON.parse(JSON.stringify(save)); }
  };

  startMatch('computer', { bot: botIndex });
  Kit.ready();
})();
