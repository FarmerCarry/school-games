/* إكس أو — the page: it opens straight onto a live board against the next opponent of the journey,
 * with «الرحلة» and «صديق» always at the top. The map is also the menu (the journey, the speed
 * challenge, a friend on any board, mark sets). Short matches (first to two rounds), the computer
 * thinks for a moment, hints for the first two opponents, the speed clock, pause, the result
 * shown under the board, saves, play statistics and window.__game for tests. The board is real
 * buttons: click, or arrows between squares and Enter or Space; digits 1-9 on 3×3.
 * engine.js has the rules and the computer players. */
(function () {
  'use strict';
  var T = window.TTT, A = T.art, J = Kit.juice, M = Math;
  var W = 1280, H = 720;
  function $(id) { return document.getElementById(id); }
  var app = $('boardApp'), boardEl = $('gameBoard'), fxCanvas = $('fx');
  // M works everywhere, even with the sound button or a cell focused (Kit's own M skips buttons)
  Kit.muteButton({ key: false }).id = 'soundButton';
  var view = Kit.fit(fxCanvas, W, H, { maxDpr: 1.5, onResize: function (v) {
    app.style.left = fxCanvas.style.left; app.style.top = fxCanvas.style.top; app.style.transform = 'scale(' + v.scale + ')';
  } });
  var g = view.ctx, fx = Kit.particles();

  /* ------------------------------------------------------------ save and difficulty */
  var store = Kit.store('tic-tac-toe');
  var save = T.loadSave(store.get('cup', null));
  var saveUI = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() { if (store.set('cup', save) === false) { saveUI.failed(); return false; } saveUI.saved(); return true; }
  // A child who keeps losing meets sloppier opponents; one who wins easily, slightly sharper ones.
  var dda = Kit.dda('tic-tac-toe', { id: 'cup', target: 0.6 });
  var rnd = T.rng((M.random() * 2147483647) | 0);

  /* ------------------------------------------------------------ state */
  // mode: computer (the journey), speed, local; screen: play, pause, map
  var mode = 'computer', screen = 'play', bi = T.next(save), localKind = 'classic';
  var match = null, round = null, first = 1, streak = 0, clock = 0, clockMax = 0, done = '';
  var autoT = -1, hintT = -1, hintShown = null, roundOpen = false, lastCell = -1;
  var GOAL_LOCAL = 3;
  var LINES = {
    hello: ['هيا نلعب!', 'أنا جاهز!', 'لن تهزمني!'],
    think: ['همم…', 'دعني أفكر…', 'أين أضع علامتي؟'],
    botWins: ['هههه! جولة لي!', 'يااي!', 'هل رأيت ذلك؟'],
    kidWins: ['أوه لا!', 'كيف فعلتها؟!', 'أنت بارع!'],
    draw: ['تعادل!', 'لا أحد فاز!'],
    bomb: ['بووم!', 'أين ذهبت علاماتي؟!']
  };
  function pick(a) { return a[M.floor(rnd() * a.length)]; }

  /* ------------------------------------------------------------ who plays */
  function bot() {
    if (mode === 'speed') return T.speedBot(streak);
    var b = T.BOTS[bi];
    return { slip: M.min(0.95, M.max(0, b.slip + dda.value(0.2, -0.06))), win: b.win, block: b.block, look: b.look };
  }
  function vsComputer() { return mode !== 'local'; }
  function humanTurn() { return !!round && !T.over(round) && (mode === 'local' || round.turn === 1) && botLeft < 0; }
  function kindNow() { return mode === 'speed' ? 'classic' : mode === 'local' ? localKind : T.boardFor(bi, match.rounds); }
  function roundId() { return mode === 'speed' ? 'speed' : mode === 'local' ? (localKind === 'classic' ? 'local' : 'local:' + localKind) : T.BOTS[bi].id + ':' + round.kind; }
  function botName() { return mode === 'speed' ? 'الكمبيوتر' : T.BOTS[bi].name; }

  /* ------------------------------------------------------------ matches and rounds */
  function startMatch(m, opts) {
    closeRound();
    mode = m; opts = opts || {};
    if (m === 'computer' && opts.bot != null) bi = opts.bot;
    if (m === 'local' && opts.kind) localKind = opts.kind;
    match = { wins: [0, 0, 0], rounds: 0 };
    first = 1; streak = 0; done = '';
    app.dataset.mode = mode;
    app.dataset.land = mode === 'computer' ? T.BOTS[bi].land : mode === 'speed' ? 3 : 4;
    $('pcButton').setAttribute('aria-pressed', String(mode === 'computer'));
    $('localButton').setAttribute('aria-pressed', String(mode === 'local'));
    show('play');
    setSides();
    newRound();
    if (vsComputer()) say(mode === 'speed' ? 'أسرع! الوقت يجري!' : pick(LINES.hello));
  }
  function newRound() {
    closeRound();
    if (done) { startMatch(mode, { bot: bi, kind: localKind }); return; }
    round = T.create(kindNow(), first, (rnd() * 1e9) | 0);
    if (fxT > 0) { fx.clear(); fxT = 0; clean = false; }   // last round's confetti goes with it
    hintT = 1.4; hintShown = null;
    buildBoard();
    face('One', ''); face('Two', '');
    buttons();
    afterMove();
  }
  // a round left before its end counts as a quit; a pending computer move is dropped
  // The computer thinks on a timer, not on animation frames (a hidden or throttled frame loop must
  // not stall it); the timer is held while paused and goes on from where it stopped.
  var botTimer = 0, botLeft = -1, botAt = 0;
  function botStart(sec) { botStop(); botLeft = sec * 1000; if (screen === 'play') botArm(); }
  function botArm() { if (botLeft < 0 || botTimer) return; botAt = Date.now(); botTimer = setTimeout(botFire, botLeft); }
  function botHold() { if (!botTimer) return; clearTimeout(botTimer); botTimer = 0; botLeft = M.max(0, botLeft - (Date.now() - botAt)); }
  function botStop() { if (botTimer) clearTimeout(botTimer); botTimer = 0; botLeft = -1; }
  function botFire() {
    botTimer = 0; botLeft = -1;
    if (screen !== 'play' || !round || T.over(round) || round.turn !== 2 || !vsComputer()) return;
    move(T.botMove(round, bot(), rnd), true);
  }
  function closeRound() { botStop(); autoT = -1; if (roundOpen) { Kit.stats.end('quit'); roundOpen = false; } }
  function humanPlay(i) { if (screen !== 'play' || !humanTurn()) return false; return move(i, false); }
  function move(i, byBot) {
    if (!round) return false;
    var n = T.play(round, i);
    if (!n) { if (!byBot) J.error(); return false; }
    // a round counts from its first mark, so a board left untouched is not a quit
    // (the difficulty is read only against the computer, so a friend's rounds carry no level)
    if (!roundOpen) { roundOpen = true; if (vsComputer()) Kit.track.tier(dda.tier); Kit.stats.round(roundId()); }
    var seat = round.turn, active = document.activeElement, hadFocus = !!(active && active.classList && active.classList.contains('cell'));
    round = n; hintShown = null;
    if (!byBot) { Kit.stats.busy(); lastCell = i; }
    if (seat === 1) J.tap(); else J.select();
    if (n.gone >= 0) J.whoosh(0.4);
    if (n.boom.length) { J.impact(0.6); boom(n.last); if (vsComputer() && seat === 1) say(pick(LINES.bomb)); }
    if (n.extra) { J.star(1); banner('⭐ دور إضافي!', 0.9); }
    paint(n.last);
    // the played square is now disabled: keep the keys on the board
    if (hadFocus && active.disabled) boardEl.focus({ preventScroll: true });
    if (T.over(n)) endRound();
    else afterMove();
    return true;
  }
  function afterMove() {
    if (T.over(round)) return;
    if (vsComputer() && round.turn === 2) { botStart(0.45 + rnd() * 0.35); face('Two', 'think'); if (rnd() < 0.25) say(pick(LINES.think)); }
    else {
      botStop(); face('Two', '');
      if (vsComputer()) Kit.track.cue();
      hintT = 1.4;
      if (mode === 'speed') clockMax = clock = T.speedClock(streak);
    }
    paint(); turnLine();
  }
  function endRound() {
    roundOpen = false;
    var w = round.winner, kidWon = w === 1, botWon = vsComputer() && w === 2;
    if (w) match.wins[w]++;
    match.rounds++;
    if (mode === 'local') Kit.stats.end('end');   // two children: no winner from the PC's view
    else Kit.stats.end(round.draw ? 'draw' : kidWon ? 'win' : 'lose', mode === 'speed' ? streak + (kidWon ? 1 : 0) : match.wins[1]);
    if (kidWon && vsComputer()) Kit.track.hit(); else if (botWon) Kit.track.miss();
    if (w) { winLine(round.win); confetti(); }
    first = 3 - first;
    var line;
    if (mode === 'local') {
      line = w ? (w === 1 ? 'فاز اللاعب الأول! 🎉' : 'فاز اللاعب الثاني! 🎉') : 'تعادل! 🤝';
      if (w) J.levelUp(); else J.back();
      if (M.max(match.wins[1], match.wins[2]) >= GOAL_LOCAL) { done = 'local'; line += ' ' + (match.wins[1] > match.wins[2] ? 'الأول' : 'الثاني') + ' يربح المباراة!'; }
    } else if (kidWon) { line = 'فزت بالجولة! 🎉'; J.levelUp(); face('One', 'happy'); face('Two', 'sad'); say(pick(LINES.kidWins)); save.rounds++; }
    else if (botWon) { line = 'الجولة لـ ' + botName(); J.fail(); face('One', 'sad'); face('Two', 'happy'); say(pick(LINES.botWins)); }
    else { line = 'تعادل! 🤝'; J.back(); say(pick(LINES.draw)); }
    banner(line, 1.6);
    if (mode === 'speed') {
      if (botWon) line = speedOver();
      else { if (kidWon) streak++; autoT = 1.1; }
    } else if (mode === 'computer') {
      var st = T.matchState(match);
      if (st !== 'on') line = matchOver(st);
    }
    $('turnLine').textContent = line;
    setSides(); paint(); buttons();
  }
  function matchOver(st) {
    var b = T.BOTS[bi], news = [];
    done = st;
    if (st === 'won') {
      var stars = T.starsFor(match), r = T.record(save, bi, stars);
      news.push('فزت على ' + b.name + '! ' + '⭐⭐⭐'.slice(0, stars * 2));
      if (r.opened >= 0) news.push('خصم جديد: ' + T.BOTS[r.opened].face + ' ' + T.BOTS[r.opened].name);
      if (r.skins.length) news.push('علامات جديدة 🎨');
      dda.result(1);
      J.levelUp();
      banner('فزت بالمباراة! 🏆', 2.2);
    } else {
      news.push(st === 'tied' ? 'تعادل في المباراة!' : b.name + ' فاز بالمباراة، حاول مرة أخرى!');
      dda.result(st === 'tied' ? 0.5 : 0);
    }
    persist();
    Kit.track.tier(dda.tier);
    refreshStars();
    return news.join(' · ');
  }
  function speedOver() {
    done = 'speed';
    var best = streak > save.streak;
    if (best) save.streak = streak;
    persist();
    dda.result(M.min(1, streak / 4));
    if (best && streak) banner('رقم قياسي جديد! ⚡', 2);
    return 'انتهى التحدي! سلسلة: ' + streak + ' · الأفضل: ' + save.streak;
  }
  function roundDone() { return !!round && T.over(round); }
  // after a round: the next round, a new match, or (next) the next opponent
  function advanceTo(next) {
    if (!roundDone()) return;
    if (next && done === 'won' && bi + 1 < T.BOTS.length) startMatch('computer', { bot: bi + 1 });
    else newRound();
    boardEl.focus({ preventScroll: true });
  }
  function buttons() {
    var over = roundDone() && screen === 'play';
    var next = over && done === 'won' && bi + 1 < T.BOTS.length;
    $('nextBotButton').hidden = !next;
    $('rematchButton').hidden = !over || (mode === 'speed' && !done);
    $('rematchButton').textContent = done ? (mode === 'speed' ? '↻ حاول مرة أخرى' : '↻ مباراة جديدة') : 'الجولة التالية ▶';
    $('rematchButton').classList.toggle('main', over && !next);
  }

  /* ------------------------------------------------------------ screens */
  var LAYERS = { map: 'mapLayer', pause: 'pauseLayer' };
  function show(name) {
    screen = name;
    if (name === 'play') botArm(); else botHold();
    for (var k in LAYERS) $(LAYERS[k]).hidden = k !== name;
    paint(); buttons();
  }
  function pause() { if (screen !== 'play') return; show('pause'); app.focus({ preventScroll: true }); }
  function resume() { if (screen !== 'pause') return; show('play'); boardEl.focus({ preventScroll: true }); }
  function openMap() {
    closeRound(); renderMap(); show('map');
    // on the map no match is running: the page says so, and neither mode button is pressed
    app.dataset.mode = 'menu';
    $('pcButton').setAttribute('aria-pressed', 'false'); $('localButton').setAttribute('aria-pressed', 'false');
    app.focus({ preventScroll: true });
  }
  function closeMap() { if (screen !== 'map') return; startMatch(mode === 'speed' ? 'computer' : mode, { bot: bi, kind: localKind }); boardEl.focus({ preventScroll: true }); }
  function restartRound() { show('play'); if (roundDone() && done) startMatch(mode, { bot: bi, kind: localKind }); else newRound(); boardEl.focus({ preventScroll: true }); }

  /* ------------------------------------------------------------ drawing the page */
  var RULE = {
    classic: 'ثلاث علامات في خط واحد تفوز',
    vanish: '👻 المتلاشية: تبقى لكل لاعب 3 علامات فقط، والأقدم تختفي',
    big: 'لوحة كبيرة 4×4: ثلاث علامات في خط تفوز',
    magic: '✨ السحرية: ⭐ تعطيك دورًا إضافيًا، و💣 تمسح علامات الخصم المجاورة'
  };
  // The squares stay from round to round while the board keeps its size: a new round only clears
  // them (paint), so replaying never piles up thrown-away buttons and focus stays where it was.
  function buildBoard() {
    var n = round.size, html = '';
    if (boardEl.children.length !== n * n || boardEl.dataset.size !== String(n)) {
      boardEl.dataset.size = n;
      for (var i = 0; i < n * n; i++) html += '<button type="button" class="cell" data-move="' + i + '"></button>';
      boardEl.innerHTML = html;
    }
    $('winLine').classList.remove('on');
    $('ruleLine').textContent = RULE[round.kind];
  }
  function cellLabel(i) {
    var c = round.cells[i], r = M.floor(i / round.size) + 1, k = i % round.size + 1;
    return 'صف ' + r + ' عمود ' + k + (c ? (c === 1 ? ' — علامة اللاعب الأول' : ' — علامة اللاعب الثاني') : round.magic[i] === T.STAR ? ' — نجمة' : round.magic[i] === T.BOMB ? ' — قنبلة' : ' — فارغ');
  }
  // Brings the squares in line with the round; fresh: the square that was just played.
  function paint(fresh) {
    if (!round) return;
    var cells = boardEl.children, can = humanTurn() && screen === 'play';
    var fade = round.keep ? T.fading(round, round.turn) : -1;
    for (var i = 0; i < cells.length; i++) {
      var el = cells[i], c = round.cells[i], key = c + ':' + round.magic[i] + ':' + save.skin;
      if (el.dataset.k !== key) {
        el.dataset.k = key;
        el.innerHTML = c ? A.mark(save.skin, c) : round.magic[i] === T.STAR ? '<span class="magic">⭐</span>' : round.magic[i] === T.BOMB ? '<span class="magic">💣</span>' : '';
        el.classList.toggle('fresh', i === fresh);
      }
      el.classList.toggle('one', c === 1);
      el.classList.toggle('two', c === 2);
      el.classList.toggle('fading', i === fade);
      el.classList.toggle('hint', !!hintShown && hintShown.cell === i && can);
      el.classList.toggle('winning', !!round.win && round.win.indexOf(i) >= 0);
      el.disabled = !can || !!c;
      el.setAttribute('aria-label', cellLabel(i));
    }
    boardEl.dataset.moves = round.moves;
    boardEl.dataset.turn = round.turn;
    boardEl.dataset.winner = round.winner;
    boardEl.dataset.draw = String(round.draw);
    boardEl.dataset.over = T.over(round) ? '1' : '0';
    $('clock').hidden = mode !== 'speed';
  }
  function turnLine() {
    var t = $('turnLine');
    if (!round || T.over(round)) return;
    if (hintShown) t.textContent = hintShown.kind === 'win' ? '💡 هنا تفوز!' : '💡 امنع خطه!';
    else if (mode === 'local') t.textContent = round.turn === 1 ? 'دور اللاعب الأول ' + A.sample(save.skin, 1) : 'دور اللاعب الثاني ' + A.sample(save.skin, 2);
    else if (round.turn === 1) t.textContent = round.extra ? '⭐ دور إضافي! العب مرة أخرى' : 'دورك! اختر مربعًا';
    else t.textContent = botName() + ' يفكر…';
  }
  function pips(seat) {
    if (mode === 'speed') return seat === 1 ? '<b class="streak">⚡ ' + streak + '</b>' : '';
    var goal = mode === 'local' ? GOAL_LOCAL : T.WINS, html = '';
    for (var k = 0; k < goal; k++) html += '<i class="' + (k < match.wins[seat] ? 'on' : '') + '"></i>';
    return html;
  }
  function setSides() {
    var b = T.BOTS[bi];
    $('faceOne').textContent = mode === 'local' ? '🙂' : '😀';
    $('nameOne').textContent = mode === 'local' ? 'اللاعب الأول' : 'أنت';
    $('faceTwo').textContent = mode === 'local' ? '😎' : mode === 'speed' ? '⏱️' : b.face;
    $('nameTwo').textContent = mode === 'local' ? 'اللاعب الثاني' : mode === 'speed' ? 'الكمبيوتر السريع' : b.name;
    $('pipsOne').innerHTML = pips(1); $('pipsTwo').innerHTML = pips(2);
    $('tagOne').textContent = A.sample(save.skin, 1); $('tagTwo').textContent = A.sample(save.skin, 2);
    refreshStars();
  }
  function refreshStars() { $('starCount').textContent = T.total(save); }
  function face(side, mood) { $('face' + side).className = 'avatar' + (mood ? ' ' + mood : ''); }
  var bubbleT = 0, bannerT = 0, fxT = 0;
  function say(text) { if (!vsComputer()) return; var b = $('bubble'); b.textContent = text; b.hidden = false; bubbleT = 2; }
  function banner(text, t) { var b = $('banner'); b.textContent = text; b.hidden = false; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); bannerT = t || 1.6; }
  function centre(i) { var n = round.size, k = 100 / n; return [(i % n + 0.5) * k, (M.floor(i / n) + 0.5) * k]; }
  function winLine(l) {
    var a = centre(l[0]), b = centre(l[l.length - 1]), ln = $('winLine').firstElementChild;
    ln.setAttribute('x1', a[0]); ln.setAttribute('y1', a[1]); ln.setAttribute('x2', b[0]); ln.setAttribute('y2', b[1]);
    $('winLine').classList.add('on');
  }
  function confetti() { if (!Kit.motion.reduced()) { A.confetti(fx, 640, 330, 10); fxT = 1.3; } }
  function boom(i) {
    if (Kit.motion.reduced()) return;
    var c = centre(i);
    fx.burst(390 + c[0] * 5, 116 + c[1] * 5, { count: 18, color: '#ff9a3c', speed: 300, size: 6, life: 0.6 });
    fxT = M.max(fxT, 0.7);
  }

  /* ------------------------------------------------------------ the map */
  function renderMap() {
    var html = '';
    T.LANDS.forEach(function (land, li) {
      html += '<div class="land l' + li + '"><h3>' + land.name + '</h3><div class="path">';
      for (var i = li * 4; i < li * 4 + 4; i++) {
        var b = T.BOTS[i], open = T.isOpen(save, i), st = save.stars[i];
        html += '<button type="button" class="foe' + (open ? '' : ' locked') + (i === T.next(save) ? ' next' : '') + '" data-bot="' + i + '"' + (open ? '' : ' disabled') +
          ' aria-label="' + b.name + (open ? '' : ' (مقفل)') + '"><span class="ff">' + (open ? b.face : '🔒') + '</span><small>' + b.name + '</small><span class="st">' + '★★★'.slice(0, st) + '<i>' + '★★★'.slice(st) + '</i></span></button>';
      }
      html += '</div></div>';
    });
    $('lands').innerHTML = html;
    $('bestStreak').textContent = save.streak;
    var skins = '';
    T.SKINS.forEach(function (s) {
      var own = T.owns(save, s.id);
      skins += '<button type="button" class="skin' + (save.skin === s.id ? ' on' : '') + (own ? '' : ' locked') + '" data-skin="' + s.id + '"' + (own ? '' : ' disabled') + ' title="' + s.name + '">' +
        '<span>' + A.sample(s.id, 1) + A.sample(s.id, 2) + '</span>' + (own ? '' : '<em>★' + s.need + '</em>') + '</button>';
    });
    $('skinRow').innerHTML = skins;
    refreshStars();
  }

  /* ------------------------------------------------------------ input */
  boardEl.addEventListener('click', function (e) {
    var c = e.target.closest('.cell');
    if (c && !c.disabled) humanPlay(+c.dataset.move);
  });
  $('pcButton').addEventListener('click', function () { J.select(); startMatch('computer', { bot: mode === 'computer' ? bi : T.next(save) }); boardEl.focus({ preventScroll: true }); });
  $('localButton').addEventListener('click', function () { J.select(); startMatch('local', { kind: 'classic' }); boardEl.focus({ preventScroll: true }); });
  $('mapClose').addEventListener('click', function () { J.back(); closeMap(); });
  $('pauseButton').addEventListener('click', function () { if (screen === 'play') pause(); else if (screen === 'pause') resume(); });
  $('resumeButton').addEventListener('click', resume);
  $('restartRound').addEventListener('click', restartRound);
  $('pauseMap').addEventListener('click', openMap);
  $('leaveMatch').addEventListener('click', function () { J.tap(); openMap(); });
  $('rematchButton').addEventListener('click', function () { advanceTo(false); });
  $('nextBotButton').addEventListener('click', function () { advanceTo(true); });
  $('speedButton').addEventListener('click', function () { J.select(); startMatch('speed'); boardEl.focus({ preventScroll: true }); });
  $('lands').addEventListener('click', function (e) {
    var b = e.target.closest('.foe');
    if (!b || b.disabled) return;
    J.select(); startMatch('computer', { bot: +b.dataset.bot }); boardEl.focus({ preventScroll: true });
  });
  $('mapLayer').addEventListener('click', function (e) {
    var b = e.target.closest('[data-local]');
    if (b) { J.select(); startMatch('local', { kind: b.dataset.local }); boardEl.focus({ preventScroll: true }); return; }
    var s = e.target.closest('.skin');
    if (s && !s.disabled) { save.skin = s.dataset.skin; persist(); J.select(); renderMap(); setSides(); }
  });
  // Moves the focus to the next free square in a direction (the board reads left to right);
  // with no direction, to the last square used or the middle.
  function arrow(code, from) {
    if (!round || !humanTurn() || screen !== 'play') return;
    var n = round.size, cells = boardEl.children, i = from >= 0 ? from : lastCell >= 0 && lastCell < n * n ? lastCell : (n === 3 ? 4 : 5);
    var dc = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0, dr = code === 'ArrowDown' ? 1 : code === 'ArrowUp' ? -1 : 0;
    if (from < 0 && !cells[i].disabled) { cells[i].focus(); return; }
    if (!dc && !dr) dc = 1;
    for (var k = 0; k < n * n; k++) {
      var r = M.floor(i / n), c = i % n;
      c += dc; r += dr;
      if (c >= n) { c = 0; r = (r + 1) % n; } else if (c < 0) { c = n - 1; r = (r - 1 + n) % n; }
      if (r >= n) { r = 0; c = (c + 1) % n; } else if (r < 0) { r = n - 1; c = (c - 1 + n) % n; }
      i = r * n + c;
      if (!cells[i].disabled) { cells[i].focus(); lastCell = i; J.tap(); return; }
    }
  }
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    var code = e.code, onButton = !!(t && t.closest && t.closest('button')), onCell = onButton && t.classList.contains('cell');
    var activate = code === 'Enter' || code === 'Space' || code === 'NumpadEnter';
    if (activate && e.repeat) { e.preventDefault(); return; }   // a held key plays once
    if (code === 'KeyM') { if (!e.repeat) { e.preventDefault(); Kit.audio.unlock(); Kit.audio.toggleMute(); } return; }
    if (code === 'Tab') return;
    if (screen === 'map') { if (code === 'Escape') { e.preventDefault(); closeMap(); } return; }
    if (screen === 'pause') {
      if (code === 'KeyP' || code === 'Escape') { e.preventDefault(); resume(); }
      else if (code === 'KeyR') { e.preventDefault(); restartRound(); }
      return;
    }
    if (code === 'KeyP' || code === 'Escape') { e.preventDefault(); pause(); return; }
    if (code === 'KeyR') { e.preventDefault(); if (roundDone()) advanceTo(false); else restartRound(); return; }
    if (/^Arrow/.test(code)) { e.preventDefault(); arrow(code, onCell ? +t.dataset.move : -1); return; }
    if (activate) {
      if (onButton) return;   // the focused button answers by itself
      e.preventDefault();
      if (roundDone()) advanceTo(!$('nextBotButton').hidden); else arrow('', -1);
      return;
    }
    var d = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (d && round && round.size === 3) { e.preventDefault(); humanPlay(+d[1] - 1); }
  });

  /* ------------------------------------------------------------ the clock: thinking, hints, speed */
  function update(dt) {
    fx.update(dt);
    if (fxT > 0) fxT -= dt;
    if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').hidden = true;
    if (bubbleT > 0 && (bubbleT -= dt) <= 0) $('bubble').hidden = true;
    if (screen !== 'play' || !round) return;
    if (botLeft >= 0) return;   // the computer is thinking (on its own timer)
    if (autoT >= 0) { if ((autoT -= dt) < 0) { autoT = -1; newRound(); } return; }
    if (!humanTurn()) return;
    if (mode === 'computer' && T.BOTS[bi].hints && save.hints && !hintShown && hintT >= 0 && (hintT -= dt) < 0) {
      hintShown = T.hint(round);
      if (hintShown) { paint(); turnLine(); }
    }
    if (mode === 'speed') {
      clock -= dt;
      $('clockBar').style.transform = 'scaleX(' + M.max(0, clock / clockMax).toFixed(3) + ')';
      $('clock').classList.toggle('low', clock < 1);
      if (clock <= 0) { J.error(); banner('⏱️ انتهى الوقت!', 0.9); var free = T.legal(round); move(free[M.floor(rnd() * free.length)], false); }
    }
  }
  var clean = true;
  function render() {
    if (fxT <= 0 && clean) return;   // nothing flying: the page itself is the picture
    g.setTransform(view.scale * view.dpr, 0, 0, view.scale * view.dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    fx.draw(g);
    clean = fxT <= 0;
  }
  // the page is plain buttons: only frames that draw effects on the canvas count as drawn frames
  Kit.loop(update, render, { paused: function () { return screen !== 'play' || fxT <= 0; } });
  Kit.lifecycle({ pause: function () { pause(); }, reset: function () {} });
  // leaving through history (bfcache) pauses too, so a pending computer move waits for Resume
  window.addEventListener('pagehide', pause);

  /* ------------------------------------------------------------ test hooks */
  window.__game = {
    get state() {
      return { mode: mode, screen: screen, bot: bi, board: round ? round.kind : '', size: round ? round.size : 0, turn: round ? round.turn : 0,
        cells: round ? round.cells.slice() : [], magic: round ? round.magic.slice() : [], moves: round ? round.moves : 0,
        winner: round ? round.winner : 0, draw: !!round && round.draw, wins: match ? [match.wins[1], match.wins[2]] : [0, 0], rounds: match ? match.rounds : 0,
        done: done, thinking: botLeft >= 0, streak: streak, best: save.streak, clock: +clock.toFixed(2),
        hint: hintShown ? hintShown.cell : -1, fading: round && round.keep ? T.fading(round, round.turn) : -1, stars: T.total(save), skin: save.skin };
    },
    save: save,
    get round() { return round; },
    // sets up the squares (the rules stay as they are) with `turn` to move next
    setCells: function (cells, turn) { round.cells = cells.slice(); round.order = { 1: [], 2: [] }; cells.forEach(function (c, i) { if (c) round.order[c].push(i); }); round.turn = turn || 1; round.moves = cells.filter(Boolean).length; botStop(); afterMove(); },
    start: startMatch, openMap: openMap
  };
  startMatch('computer', { bot: bi });
  Kit.ready();
})();
