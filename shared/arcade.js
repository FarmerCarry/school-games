/* A round owns its own state, input and fixed-step simulation. Only this
 * adapter talks to the portal, stores results or schedules frames. */
window.Arcade = (() => {
  'use strict';

  const { clamp, rand, dist, juice: sound } = Kit;
  const ink = '#221042',
    gold = '#ffdd26';
  const gl = document.createElement('canvas');
  gl.id = 'world';
  gl.setAttribute('aria-hidden', 'true');
  document.body.append(gl);
  const stage = document.createElement('canvas');
  stage.tabIndex = 0;
  stage.setAttribute('aria-label', document.title);
  document.body.append(stage);
  let dirty = true;
  function invalidate() {
    dirty = true;
  }
  const view = Kit.fit(stage, 960, 540, { alpha: true, onResize: invalidate });
  const c = view.ctx;
  const ui = document.createElement('main');
  ui.id = 'arcade';
  document.body.append(ui);
  const icon = (path, style, size = 24) =>
    `<svg aria-hidden="true" viewBox="0 0 ${size} ${size}"><path d="${path}" ${style}/></svg>`;
  const playIcon = icon('M6 5Q6 1 10 3L28 14Q31 16 28 18L10 29Q6 31 6 27Z',
    'fill="white" stroke="#221042" stroke-width="3.4" stroke-linejoin="round"', 32);
  const barPath = ' 1h1a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3h-1a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3Z';
  const pauseIcon = icon('M6' + barPath + 'M17' + barPath,
    'fill="currentColor"');
  const padIcon = icon('M7 6h10q3 0 4 5l1 6q0 5-6-1H8q-6 6-6 1l1-6q1-5 4-5ZM6 11h4M8 9v4M15 12h.1M18 10h.1',
    'stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round"');
  const get = (id) => document.getElementById(id);
  const reduced = () => Kit.motion.reduced();
  const p = { x: 480, y: 270, held: false, active: false };
  const down = (...codes) => Kit.keys.anyDown(codes);
  // Direction checks run for each player on every simulation step.
  const layouts = [
    ['KeyA', 'KeyD', 'KeyW', 'KeyS'],
    ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'],
    ['KeyJ', 'KeyL', 'KeyI', 'KeyK']
  ];
  const axis = (player = 0, solo = true) => {
    const held = Kit.keys.down;
    const active = (i) => +(held(layouts[player][i]) || (solo && !player && held(layouts[1][i])));
    return { x: active(1) - active(0), y: active(3) - active(2) };
  };

  // Paint each small HUD icon once. No network or image decode on the path
  // to the first playable frame, even when the game opens from a local file.
  const badges = {};
  function makeBadge(id) {
    const icon = document.createElement('canvas');
    icon.width = icon.height = 112;
    const g = Kit.canvas2D(icon);
    g.scale(1.12, 1.12);
    g.lineJoin = g.lineCap = 'round';
    const fill = g.createLinearGradient(0, 12, 0, 88);
    const colors =
      id === 'heart'
        ? ['#ff94c1', '#ff2564', '#c40255']
        : id === 'empty'
          ? ['#eeeafa', '#c4bce2', '#a89dcc']
          : ['#fffc95', '#ffda0c', '#ff8b00'];
    colors.forEach((value, i) => fill.addColorStop(i / 2, value));
    const outline = id === 'empty' ? '#776e9a' : ink;
    function shape(path, face = fill, border = outline, width = 6) {
      const curve = new Path2D(path);
      g.fillStyle = face;
      g.fill(curve);
      if (border) {
        g.strokeStyle = border;
        g.lineWidth = width;
        g.stroke(curve);
      }
    }
    if (id === 'cup') {
      shape(
        'M23 20 H9 Q6 52 36 56 L35 45 Q19 44 19 30 H27 M77 20 H91 Q94 52 64 56 L65 45 Q81 44 81 30 H73',
        fill,
        outline,
        5
      );
      shape('M44 55 H56 L59 78 H41Z');
      shape('M24 13 H76 Q76 63 50 63 Q24 63 24 13Z');
      shape('M26 13 H74', fill, '#fff27b', 5);
      shape('M33 76 H67 L73 88 H27Z', '#fc8533');
      shape('M50 23 L54 32 L64 33 L56 40 L58 50 L50 45 L42 50 L44 40 L36 33 L46 32Z', '#fffbd7', '#df7206', 3);
    } else if (id === 'heart') {
      shape('M50 87 C38 76 7 56 7 33 C7 9 35 5 50 24 C65 5 93 9 93 33 C93 56 62 76 50 87Z');
      shape('M19 35 Q20 24 32 24', 'transparent', 'white', 7);
    } else {
      shape(
        'M45 12 Q50 3 55 12 L66 33 L90 37 Q99 39 92 47 L75 64 L79 87 Q81 96 71 92 L50 81 L29 92 Q19 96 21 87 L25 64 L8 47 Q1 39 10 37 L34 33Z'
      );
      shape('M21 46 L41 42 L50 24', 'transparent', '#fffbd6', 6);
      if (id !== 'empty') {
        for (const x of [39, 61]) {
          g.fillStyle = ink;
          g.beginPath();
          g.ellipse(x, 54, 3.6, 6, 0, 0, Math.PI * 2);
          g.fill();
        }
        shape('M45 63 Q50 69 55 63', 'transparent', ink, 3);
      }
    }
    return icon;
  }
  function badge(ctx, id, x, y, size) {
    const icon = (badges[id] ??= makeBadge(id));
    ctx.drawImage(icon, x - size / 2, y - size / 2, size, size);
  }
  function box(x, y, w, h, fill = '#fff', r = 12, stroke = ink, lw = 3) {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r);
    else c.rect(x, y, w, h);
    paint(fill, stroke, lw);
  }
  function oval(x, y, rx, ry, fill, stroke, lw = 3) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    paint(fill, stroke, lw);
  }
  function paint(fill, stroke, lw) {
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.stroke();
    }
  }
  function text(value, x, y, size = 24, color = 'white', stroke = ink, width = 900) {
    c.direction = /[\u0600-\u06ff]/.test(value) ? 'rtl' : 'ltr';
    c.font = '700 ' + size + 'px Fredoka';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (stroke) {
      c.lineWidth = Math.max(2, size * 0.18);
      c.strokeStyle = stroke;
      c.strokeText(value, x, y, width);
    }
    c.fillStyle = color;
    c.fillText(value, x, y, width);
  }
  function label(value, x, y, size = 20, color = '#fff', width = 0) {
    c.font = '700 ' + size + 'px Fredoka';
    const w = width || Math.min(920, c.measureText(value).width + size * 1.6);
    box(x - w / 2, y - size * 0.85, w, size * 1.7, color, size);
    text(value, x, y + 1, size, ink, null, w - 12);
  }
  function bar(x, y, w, ratio, fill = '#85ed25', h = 16) {
    box(x, y, w, h, ink, h, null);
    if (ratio > 0) box(x + 3, y + 3, Math.max(3, (w - 6) * clamp(ratio, 0, 1)), h - 6, fill, h, null);
  }
  const dust = Kit.particles(),
    shake = Kit.shake();
  const fx = [];
  function pop(x, y, message, color = gold) {
    dust.burst(x, y, {
      count: 11,
      size: 9,
      speed: 170,
      gravity: 410,
      life: 0.5,
      colors: ['#fff', color, '#ff86dc', '#7afaff']
    });
    if (message && fx.length < 15) {
      const effect = { x: clamp(x, 80, 880), y: clamp(y, 115, 495), message, color, t: 0.85 };
      fx.push(effect);
      return effect;
    }
  }

  async function game(spec, create) {
    const { slug, bg, tag, keys, players = 1 } = spec;
    const D = Kit.scene(slug, gl, pause, invalidate);
    if (!D) return;
    Kit.toys(D);
    const store = Kit.store(slug),
      dda = Kit.dda(slug, { id: 'arcade' });
    const safe = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
    const saved = store.get('arcade', null);
    const { collection } = spec;
    const records = Array.from({ length: 6 }, (_, i) => {
      const row = saved?.[i];
      return { best: safe(row?.best), stars: Math.min(3, safe(row?.stars)), ...collection?.read(row, safe) };
    });
    const notice = Kit.saveStatus({ retry: save });
    function save() {
      if (store.set('arcade', records)) notice.saved();
      else notice.failed();
    }
    const nextStage = () => records.findIndex((r) => !r.stars) + 1 || records.length;
    let level = nextStage();
    let mode = 'boot',
      clock = 0,
      lastTitle = -1,
      round,
      s,
      count = 1,
      result, status, settled;
    const focus = (target = stage) => target.focus({ preventScroll: true });
    const reset = () => {
      Kit.keys.reset();
      p.held = p.active = false;
      round?.reset?.();
    };
    const btn = (id, title, fn) => {
      const b = get(id);
      if (!b) return;
      b.title = title;
      b.addEventListener('click', fn);
      return b;
    };
    function show(next, html) {
      mode = document.body.dataset.screen = next;
      ui.innerHTML = html;
      dirty = true;
      focus();
    }
    const controls = keys.replace(
      /(?:\[[^\]]+\] *)+/g,
      (group) => '<bdi dir="ltr">' + group.trim().replace(/\[([^\]]+)\]/g, '<kbd>$1</kbd>') + '</bdi> '
    );
    function card(next, html) {
      show(
        next,
        '<section class="modal"><div class="card" role="dialog" aria-modal="true" aria-labelledby="dialogTitle">' +
          html +
          '</div></section>'
      );
      const heading = ui.querySelector('h2');
      heading.id = 'dialogTitle';
      heading.tabIndex = -1;
      focus(heading);
      btn('home', 'القائمة', menu);
    }
    const starLabels = ['بلا نجوم', 'نجمة واحدة', 'نجمتان', '3 نجوم'];
    function rating(canvas, n) {
      const ctx = canvas.getContext('2d');
      for (let i = 0; i < 3; i++) {
        badge(ctx, i < n ? 'star' : 'empty', 48 + i * 96, 52, 96);
      }
    }
    const button = (id, label, style) =>
      `<button id="${id}"${style ? ' class="' + style + '"' : ''}>${label}</button>`;
    const primary = (id, label) => button(id, label + ' ' + playIcon, 'primary');
    const homeButton = button('home', 'القائمة');
    const hint = () => `<p class="hint">${s.help || tag}</p>`;
    function menu() {
      if (mode === 'paused') Kit.stats.end('quit');
      round = null;
      level = nextStage();
      reset();
      dust.clear();
      fx.length = 0;
      const [first, ...rest] = document.title.split(' ');
      const second = rest.join(' ');
      const scale = Math.min(1, 8 / Math.max(first.length, second.length));
      show(
        'title',
        `<section class="menu">` +
        `<h1 style="font-size:${5.35 * scale}em">${first} <span>${second}</span></h1>` +
        `<p class="tag">${tag}</p>` +
        primary('btnPlay', level > 1 && !records[level - 1].stars ? 'تابع المرحلة ' + level : 'العب') +
        `<div class="row">` +
        button('map', 'المراحل') +
        (players > 1 ? button('duo', 'لاعبان', 'gold') : '') +
        (players > 2 ? button('trio', '3 لاعبين') : '') +
        `<span class="record" title="أفضل نتيجة"><canvas width="64" height="64"></canvas>${Math.max(...records.map((r) => r.best))}</span>` +
        `</div>` +
        `</section>` +
        `<p class="keys">${controls}</p>` +
        `<a class="original" href="classic.html" title="الأطوار السابقة والتقدّم المحفوظ">${padIcon} اللعبة الأصلية</a>`
      );
      badge(ui.querySelector('canvas').getContext('2d'), 'cup', 32, 32, 64);
      btn('btnPlay', 'المرحلة ' + level, () => start(level, 1));
      btn('map', 'اختر المرحلة', map);
      btn('duo', 'لاعبان', () => start(level, 2));
      btn('trio', 'ثلاثة لاعبين', () => start(level, 3));
    }
    function map() {
      sound.select();
      card(
        'map',
        `<h2 class="map-title">المراحل</h2><div class="levels" dir="ltr">${records
          .map(
            (r, i) => `
        <button class="level" id="level${i}" aria-label="المرحلة ${i + 1}، ${starLabels[r.stars]}">${i + 1}<canvas aria-hidden="true" width="288" height="96"></canvas></button>`
          )
          .join('')}</div>` + button('back', 'رجوع')
      );
      records.forEach((r, i) => {
        const button = btn('level' + i, 'الأفضل ' + r.best, () => start(i + 1, 1));
        rating(button.querySelector('canvas'), r.stars);
        collection?.display(button, r);
      });
      const current = get('level' + (level - 1));
      current.setAttribute('aria-current', 'step');
      focus(current);
      btn('back', 'رجوع', menu);
    }
    function pause() {
      if (mode !== 'play') return;
      reset();
      card(
        'paused',
        '<h2>استراحة</h2>' + hint() +
        `${count === 1 ? '<p class="key-guide">' + controls + '</p>' : ''}` +
        primary('btnResume', 'تابع') +
        '<div class="row">' + button('btnRestart', 'من جديد') + homeButton + '</div>'
      );
      btn('btnResume', 'تابع', resume);
      btn('btnRestart', 'من جديد', () => start());
    }
    function hud() {
      const output = s.announcement ? '<output id="notice" class="round-status" aria-atomic="true"></output>' : '';
      show('play', '<button id="btnPause" class="round" aria-label="استراحة">' + pauseIcon + '</button>' + output);
      status = get('notice');
      btn('btnPause', 'استراحة (Esc)', pause);
    }
    function resume() {
      reset();
      hud();
      sound.tap();
    }
    function finish(won = true, caption = '') {
      if (mode !== 'play') return;
      const { score, errors } = s,
        r = records[level - 1];
      const stars = won ? Math.max(1, 3 - errors) : 0;
      const best = count === 1 && score > r.best;
      if (count === 1) {
        r.best = Math.max(r.best, score);
        r.stars = Math.max(stars, r.stars);
        if (won) collection?.update(r, s);
        save();
        dda.result(won);
      }
      Kit.stats.end(count > 1 ? 'end' : won ? 'win' : 'lose', score);
      if (won) {
        sound.levelUp();
        for (let x = 70; x < 940; x += 180)
          dust.burst(x, 180, {
            count: 28,
            speed: 350,
            size: 13,
            life: 1.4,
            colors: [gold, '#ff4685', '#fff', '#50fcff', '#71f625']
          });
      } else sound.fail();
      result = { won, at: performance.now() };
      card(
        'result',
        `<canvas class="rating" role="img" width="288" height="96" aria-label="${starLabels[stars]}"></canvas>` +
        `<h2>${caption || (won ? 'أحسنت!' : 'حاول مجددًا!')}</h2>` +
        `<p class="result">النتيجة <b dir="ltr">${score}</b></p>` +
        `${best ? '<p class="news">رقم قياسي جديد!</p>' : ''}` +
        (won ? '' : hint()) +
        '<div class="row">' + primary('again', 'مرة أخرى') +
        (won && level < 6 && count === 1 ? button('next', 'التالي', 'gold') : '') +
        homeButton + '</div>'
      );
      rating(ui.querySelector('canvas'), stars);
      btn('again', 'مرة أخرى', () => start());
      btn('next', 'التالي', () => start(level + 1));
      reset();
    }
    function gain(x, y, n = 1, points = 10, owner = s) {
      if (mode !== 'play') return;
      s.done += n;
      owner.combo = s.elapsed - owner.last < 2.2 ? owner.combo + 1 : 1;
      owner.last = s.elapsed;
      const bonus = points + (owner.combo >= 3 ? Math.min(10, owner.combo) : 0);
      owner.score += bonus;
      const award = pop(x, y, '+' + bonus);
      sound.coin(owner.combo);
      Kit.track.hit();
      if (s.goal && s.done >= s.goal) finish();
      if (award) award.points = bonus;
      return award;
    }
    function hurt(x, y, message = 'انتبه!') {
      if (mode !== 'play' || s.grace > 0) return false;
      s.combo = 0;
      s.errors++;
      s.grace = 0.85;
      shake.add(5);
      pop(x, y, message, '#ff8bb6');
      sound.impact(0.7);
      Kit.track.miss();
      if (s.life > 0 && --s.life === 0) finish(false);
      return true;
    }
    function start(number = level, hands = count) {
      reset();
      level = number;
      count = hands;
      fx.length = 0;
      dust.clear();
      shake.update(1);
      s = {
        elapsed: 0,
        level,
        players: count,
        difficulty: (level - 1) / 5,
        pace: 1 + (level - 1) * 0.08 + dda.value(-0.08, 0.1),
        score: 0,
        goal: 0,
        done: 0,
        life: 0,
        grace: 0,
        errors: 0,
        last: -10,
        combo: 0,
        time: 0,
        help: count > 1 ? spec.duo : tag
      };
      round = create({
        s,
        c,
        p,
        axis,
        down,
        clamp,
        rand,
        dist,
        ink,
        gold,
        D,
        box,
        oval,
        text,
        label,
        bar,
        pop,
        gain,
        hurt,
        finish,
        sound,
        reduced
      });
      s.timed = s.time > 0;
      hud();
      render();
      Kit.stats.round(count > 1 ? 'duo' + count : 'L' + level);
      Kit.track.cue();
      sound.select();
    }
    function scores() {
      const stamp = s.status || (s.goal ? s.done + '/' + s.goal : 'المرحلة ' + level);
      const size = s.tipSize > 22 ? 27 : 20;
      const time = s.timed ? Math.ceil(s.time) : 0;
      if (s.life > 0) {
        box(98, 11, 78, 34, '#fff', 18);
        badge(c, 'heart', 116, 28, 33);
        text(s.life, 151, 30, size + 2, ink, null);
      }
      if (s.timed) {
        const x = s.life ? 225 : 137;
        label(time + ' ث', x, 28, size, time < 8 ? '#ff959e' : '#fff', 78);
      }
      if (s.combo >= 3 && s.elapsed - s.last < 1.5) text('×' + s.combo, 354, 30, 24, gold);
      text(s.score, 480, 30, 42, 'white', ink, 186);
      label(stamp, 780, 28, size, '#fff', 151);
      badge(c, 'star', 703, 27, 47);
      if (s.help && s.elapsed < (count > 1 ? 5 : 2.65) && !s.noHint)
        label(s.help, 480, s.hintY || 79, s.tipSize);
    }
    function update(dt) {
      clock += dt;
      if (mode === 'play') {
        s.elapsed += dt;
        s.grace = Math.max(0, s.grace - dt);
        if (s.timed) s.time = Math.max(0, s.time - dt);
        round.step?.(dt);
        if (s.timed && !s.time && mode === 'play') {
          if (round.timeout) round.timeout();
          else finish(false, 'انتهى الوقت!');
        }
        shake.update(dt);
        for (let i = fx.length - 1; i >= 0; i--) if ((fx[i].t -= dt) <= 0) fx.splice(i, 1);
      }
      if (mode === 'play' || mode === 'result') dust.update(dt);
      Kit.keys.endFrame();
    }
    function render() {
      const home = mode === 'title' || mode === 'map';
      if (mode === 'play') {
        if (status && status.textContent !== s.announcement) {
          status.textContent = s.announcement;
          settled = false;
        }
        // A puzzle can stop drawing once its pieces and the last particle
        // have settled. Resize, resume and context restoration set dirty.
        if (!dirty && settled && !fx.length && round.resting?.()) return;
      }
      if (
        !dirty &&
        (mode === 'paused' || mode === 'map' || (home && reduced()) || (mode === 'result' && !dust.list.length))
      )
        return;
      if (!dirty && home && clock - lastTitle < (D.gfx.light ? 1 / 15 : 1 / 30)) return;
      if (!dirty && !D.ready()) return;
      if (home) lastTitle = clock;
      dirty = false;
      c.save();
      c.lineJoin = c.lineCap = 'round';
      const t = reduced() ? 0 : home ? clock : s.elapsed;
      c.clearRect(-1, -1, 962, 542);
      D.begin(bg);
      if (home) D.title(spec, t);
      else {
        c.save();
        c.translate(shake.x, shake.y);
        s.tipSize = clamp(Math.round(11 / view.scale), 18, 32);
        round.draw();
        c.restore();
        if (mode !== 'result') (round.scores || scores)();
        for (const f of fx) {
          c.globalAlpha = clamp(f.t * 4, 0, 1);
          text(f.message, f.x, f.y - (reduced() ? 0 : 68 * (0.85 - f.t)), 25, f.color);
        }
        c.globalAlpha = 1;
        dust.draw(c);
      }
      D.end();
      c.restore();
      settled = mode === 'play' && round.resting?.() && !fx.length && !dust.list.length;
    }
    function key(e) {
      if (mode === 'map' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        // The numbered grid is left-to-right, even on the Arabic page.
        const index = Number(document.activeElement.id.match(/^level([0-5])$/)?.[1]);
        const move = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -3, ArrowDown: 3 }[e.code];
        if (move && Number.isFinite(index)) {
          e.preventDefault();
          focus(get('level' + clamp(index + move, 0, records.length - 1)));
          return;
        }
        if (!e.repeat && /^Digit[1-6]$/.test(e.code)) {
          start(+e.code[5], 1);
          return;
        }
      }
      if (!Kit.isGameKeyEvent(e) || e.repeat) return;
      const k = e.code,
        go = k === 'Enter' || k === 'Space',
        back = k === 'Escape';
      if (mode === 'title' && go) start(level, 1);
      else if (mode === 'map' && back) menu();
      else if (mode === 'paused') {
        if (go || back || k === 'KeyP') resume();
        else if (k === 'KeyR') start();
      } else if (mode === 'result' && performance.now() - result.at > 300) {
        if (back) menu();
        else if (k === 'Enter' && result.won && get('next')) start(level + 1);
        else if (go || k === 'KeyR') start();
      } else if (mode === 'play') {
        if (back || (k === 'KeyP' && !spec.typing)) pause();
        else if (k === 'KeyR' && !spec.typing) start();
        else round.key?.(k, e.key);
      }
    }
    function pointer(e) {
      if (mode !== 'play') return;
      const { type, pointerId } = e, touch = e.pointerType === 'touch', multi = touch && round.touch;
      if (!e.isPrimary && !multi) return;
      if (type === 'pointerdown') {
        focus();
        stage.setPointerCapture(pointerId);
      }
      // Opt-in games own each contact until release, cancel or loss of
      // capture. A second finger must not overwrite the first pointer.
      if (!multi && type === 'lostpointercapture') {
        if (p.held) reset();
        return;
      }
      const point = view.toLogical(e.clientX, e.clientY);
      if (multi) return multi(type, pointerId, point.x, point.y);
      Object.assign(p, point);
      p.touch = touch;
      p.active = true;
      if (type === 'pointerdown') {
        p.held = true;
        p.sx = p.x;
        p.sy = p.y;
        round.down?.(p.x, p.y, e.button);
      } else if (type === 'pointermove') round.move?.(p.x, p.y);
      else {
        p.held = false;
        if (type === 'pointerup') round.up?.(p.x, p.y);
        else reset();
      }
    }
    await D.prepare();
    addEventListener('keydown', key);
    addEventListener('keyup', (e) => {
      if (mode === 'play') round.release?.(e.code);
    });
    const onStage = stage.addEventListener.bind(stage);
    for (const k of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'lostpointercapture'])
      onStage(k, pointer);
    // A winning touch can replace the board with a replay button before
    // the browser synthesizes its click. Consume only that canvas gesture.
    onStage('touchend', e => {
      if (mode !== 'play' && e.cancelable) e.preventDefault();
    }, { passive: false });
    onStage(
      'wheel',
      (e) => {
        if (mode === 'play' && round.wheel) {
          e.preventDefault();
          round.wheel(e.deltaY);
        }
      },
      { passive: false }
    );
    onStage('contextrestored', () => {
      view.resize();
      dirty = true;
    });
    document.fonts.ready.then(invalidate);
    Kit.lifecycle({ pause, reset });
    Kit.muteButton({ key: !spec.typing });
    menu();
    render();
    Kit.loop(update, render, { paused: () => mode !== 'play' });
    window.__game = {
      get state() {
        return s;
      },
      project: D.project,
      get mode() {
        return mode;
      },
      get level() {
        return level;
      }
    };
    Kit.ready();
  }
  return (spec, create) => {
    // Let the browser finish parsing and start both local font subsets before
    // issuing WebGL work. Kit.ready still follows the first rendered title.
    function start() {
      document.fonts.load('700 24px Fredoka', 'العب 123').catch(() => {});
      Kit.webgl.boot(() => game(spec, create).catch((error) => Kit.fail(error)));
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  };
})();
