/* Tunnel Blitz — content tables (zones, ships, tunnel styles, missions) and ship art. */
(function () {
  'use strict';
  var TB = window.TB = {};
  var M = Math, abs = M.abs, sin = M.sin, cos = M.cos, flr = M.floor, PI = M.PI; function ran() { return M.random(); }


  // One entry per zone. After zone 8 the list loops with higher speed.
  // col = main neon, alt = second neon (bars / spirals), bg = far background, N = tunnel sides.
  TB.ZDEF = [
    ['الاندفاع السماوي', [25, 235, 255], [60, 130, 255], [6, 18, 42], 6],
    ['المتاهة الوردية', [255, 70, 230], [160, 90, 255], [28, 4, 36], 8],
    ['البرق الأخضر', [150, 255, 60], [30, 230, 160], [6, 26, 10], 12],
    ['العاصفة الشمسية', [255, 160, 40], [255, 80, 60], [34, 13, 3], 6],
    ['الدوامة البنفسجية', [175, 125, 255], [255, 100, 215], [15, 7, 40], 10],
    ['اندفاع الياقوت', [255, 70, 120], [255, 180, 50], [36, 5, 18], 7],
    ['آلة النعناع', [60, 255, 195], [70, 175, 255], [3, 28, 24], 16],
    ['قوس قزح الخارق', [255, 255, 255], [255, 225, 60], [10, 6, 24], 8, 1]
  ].map(function (z) { return { name: z[0], col: z[1], alt: z[2], bg: z[3], N: z[4], rainbow: !!z[5] }; });

  // Ship skins. shape picks the drawing function below.
  TB.SHIPS = [
    ['blitz', 'البرق', 0, 'dart', '#fff', '#19e6ff', '#0d3b66', ['#fff', '#19e6ff']],
    ['bubble', 'الفقاعة', 80, 'pod', '#ff7ad9', '#fff', '#6b1457', ['#fff', '#ff5ad0']],
    ['manta', 'جناح البحر', 180, 'manta', '#3a6bff', '#8ff4ff', '#10205e', ['#e8fdff', '#39b8ff']],
    ['bee', 'النحلة الطنانة', 300, 'bee', '#ffd23f', '#2a2230', '#2a2230', ['#fffbe0', '#ffb81a']],
    ['saucer', 'الصحن الفضائي', 450, 'saucer', '#aab6d6', '#7dff3a', '#39425e', ['#f2ffe0', '#7dff3a']],
    ['rocket', 'الصاروخ الأحمر', 650, 'rocket', '#ff4a4a', '#fff', '#6b0f16', ['#fff6c0', '#ff7a1f']],
    ['shark', 'قرش السماء', 900, 'shark', '#5aa9d6', '#fff', '#1d4a66', ['#e8fdff', '#5ad6ff']],
    ['star', 'النجمة السعيدة', 1200, 'star', '#ffdd33', '#ff8a00', '#8a4a00', ['#fff', '#ffdd33']],
    ['prism', 'قوس قزح', 1700, 'dart', '#fff', '#fff', '#224', ['#fff', '#ff5ad0'], 1],
    ['gold', 'الجناح الذهبي', 2500, 'wing', '#ffcf3f', '#fff6c0', '#7a4a00', ['#fff', '#ffcf3f']]
  ].map(function (s) { return { id: s[0], name: s[1], price: s[2], shape: s[3], body: s[4], trim: s[5], dark: s[6], flame: s[7], rainbow: !!s[8] }; });

  TB.TUNNELS = [
    ['grid', 'شبكة النيون', 0], ['stripes', 'خطوط السرعة', 120], ['stars', 'غبار النجوم', 280],
    ['checker', 'المربعات', 500], ['rainbow', 'حلقات قوس قزح', 800], ['pulse', 'نبض الإيقاع', 1200],
    ['lava', 'مصباح الحمم', 1600], ['zebra', 'الحمار الوحشي', 2000], ['candy', 'دوامة الحلوى', 2600],
    ['galaxy', 'المجرة', 3500]
  ].map(function (t) { return { id: t[0], name: t[1], price: t[2] }; });

  // Missions are done in order; the first three unfinished ones are active.
  TB.MISSIONS = [
    ['dist', 200, 15], ['orbsRun', 8, 15], ['closeRun', 2, 20], ['zone', 2, 25], ['runs', 3, 20],
    ['dist', 500, 30], ['combo', 3, 30], ['orbsRun', 20, 30], ['zone', 3, 40], ['shield', 1, 30],
    ['dist', 900, 50], ['closeRun', 8, 50], ['orbsTotal', 300, 60], ['zone', 4, 70], ['runs', 15, 50],
    ['orbsRun', 40, 70], ['dist', 1500, 90], ['combo', 5, 90], ['zone', 5, 110], ['closeTotal', 100, 100],
    ['dist', 2200, 150], ['zone', 6, 150], ['orbsRun', 70, 150], ['closeRun', 20, 150], ['zone', 7, 200],
    ['orbsTotal', 2000, 200], ['dist', 3200, 250], ['zone', 8, 300], ['combo', 10, 300], ['zone', 9, 500]
  ].map(function (m) { return { t: m[0], n: m[1], r: m[2] }; });

  // Mission descriptions (Arabic). Numbers stay as Western digits.
  var NUMFMT = new Intl.NumberFormat('en-US');
  function num(n) { return NUMFMT.format(n); }
  // Arabic counted nouns: 1 -> singular + "واحدة", 2 -> dual (no digit), 3-10 -> plural, 11+ -> singular.
  // forms = [one, two, few, many]
  TB.count = function (n, forms) {
    if (n === 1) return forms[0];
    if (n === 2) return forms[1];
    var r = n % 100;
    return num(n) + ' ' + (r >= 3 && r <= 10 ? forms[2] : forms[3]);
  };
  var ORBS = ['كرة ضوء واحدة', 'كرتَي ضوء', 'كرات ضوء', 'كرة ضوء'];
  var TIMES = ['مرة واحدة', 'مرتين', 'مرات', 'مرة'];
  var RUNS = ['جولة واحدة', 'جولتين', 'جولات', 'جولة'];
  TB.ORB_FORMS = ORBS;
  TB.missionText = function (m) {
    switch (m.t) {
      case 'dist': return 'اقطع ' + num(m.n) + ' م في جولة واحدة';
      case 'zone': return 'صِل إلى المنطقة ' + m.n;
      case 'orbsRun': return 'اجمع ' + TB.count(m.n, ORBS) + ' في جولة واحدة';
      case 'closeRun': return 'مُرّ على الحافة ' + TB.count(m.n, TIMES) + ' في جولة واحدة';
      case 'combo': return 'مُرّ على الحافة ' + TB.count(m.n, TIMES) + ' متتالية';
      case 'shield': return 'التقط فقاعة الدرع';
      case 'runs': return 'العب ' + TB.count(m.n, RUNS);
      case 'orbsTotal': return 'اجمع ' + TB.count(m.n, ORBS) + ' بالمجموع';
      case 'closeTotal': return 'مُرّ على الحافة ' + TB.count(m.n, TIMES) + ' بالمجموع';
    }
    return '';
  };

  /* ------------------------------------------------------------ ship art */
  // Draws a ship centred on (0,0), nose pointing up (-y), about 2 units wide.
  // Caller sets the transform (translate/rotate/scale). t = time in seconds.
  function hsl(h, s, l) { return 'hsl(' + (h % 360) + ',' + s + '%,' + l + '%)'; }

  function bodyFill(g, skin, t) {
    if (!skin.rainbow) return skin.body;
    var gr = g.createLinearGradient(-1, -1, 1, 1);
    var h = t * 120;
    gr.addColorStop(0, hsl(h, 100, 65));
    gr.addColorStop(0.33, hsl(h + 90, 100, 65));
    gr.addColorStop(0.66, hsl(h + 180, 100, 65));
    gr.addColorStop(1, hsl(h + 270, 100, 65));
    return gr;
  }

  function glass(g, x, y, rx, ry) {
    g.fillStyle = '#152044';
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, PI * 2); g.fill();
    g.fillStyle = 'rgba(160, 235, 255, 0.85)';
    g.beginPath(); g.ellipse(x - rx * 0.3, y - ry * 0.35, rx * 0.35, ry * 0.3, -0.4, 0, PI * 2); g.fill();
  }

  function flame(g, x, y, w, len, skin, t) {
    var f = len * (0.85 + 0.3 * abs(sin(t * 37 + x * 9)));
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = skin.rainbow ? hsl(t * 200, 100, 60) : skin.flame[1];
    g.globalAlpha = 0.75;
    g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y + f * 2, x + w, y); g.fill();
    g.fillStyle = skin.flame[0];
    g.globalAlpha = 0.95;
    g.beginPath(); g.moveTo(x - w * 0.5, y); g.quadraticCurveTo(x, y + f * 1.1, x + w * 0.5, y); g.fill();
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  var SHAPES = {
    dart: function (g, s, t, fl) {
      flame(g, -0.32, 0.42, 0.16, fl, s, t); flame(g, 0.32, 0.42, 0.16, fl, s, t);
      g.beginPath();
      g.moveTo(0, -1.08); g.lineTo(0.3, -0.25); g.lineTo(1.02, 0.42); g.lineTo(0.96, 0.62); g.lineTo(0.32, 0.44);
      g.lineTo(0, 0.58); g.lineTo(-0.32, 0.44); g.lineTo(-0.96, 0.62); g.lineTo(-1.02, 0.42); g.lineTo(-0.3, -0.25); g.closePath();
      g.fillStyle = bodyFill(g, s, t); g.fill();
      g.lineWidth = 0.1; g.strokeStyle = s.dark; g.lineJoin = 'round'; g.stroke();
      g.strokeStyle = s.rainbow ? '#ffffff' : s.trim; g.lineWidth = 0.13; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0.38, 0.06); g.lineTo(0.86, 0.46); g.moveTo(-0.38, 0.06); g.lineTo(-0.86, 0.46); g.stroke();
      glass(g, 0, -0.2, 0.19, 0.36);
    },
    pod: function (g, s, t, fl) {
      flame(g, 0, 0.58, 0.26, fl, s, t);
      g.fillStyle = s.trim; g.strokeStyle = s.dark; g.lineWidth = 0.09;
      g.beginPath(); g.ellipse(-0.78, 0.25, 0.28, 0.16, -0.5, 0, 6.29); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(0.78, 0.25, 0.28, 0.16, 0.5, 0, 6.29); g.fill(); g.stroke();
      g.beginPath(); g.arc(0, 0, 0.74, 0, 6.29); g.fillStyle = bodyFill(g, s, t); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.45)';
      g.beginPath(); g.ellipse(-0.3, -0.35, 0.22, 0.12, -0.6, 0, 6.29); g.fill();
      glass(g, 0, -0.08, 0.44, 0.28);
      g.strokeStyle = s.dark; g.lineWidth = 0.07;
      g.beginPath(); g.moveTo(0, -0.72); g.lineTo(0.12, -1.0); g.stroke();
      g.fillStyle = '#ffe14a'; g.beginPath(); g.arc(0.12, -1.02, 0.1, 0, 6.29); g.fill();
    },
    manta: function (g, s, t, fl) {
      flame(g, 0, 0.42, 0.2, fl, s, t);
      var flap = sin(t * 6) * 0.08;
      g.beginPath();
      g.moveTo(0, -0.72);
      g.quadraticCurveTo(0.62, -0.55, 1.18, 0.3 + flap);
      g.quadraticCurveTo(0.62, 0.18, 0.26, 0.5);
      g.lineTo(0, 0.38); g.lineTo(-0.26, 0.5);
      g.quadraticCurveTo(-0.62, 0.18, -1.18, 0.3 + flap);
      g.quadraticCurveTo(-0.62, -0.55, 0, -0.72);
      g.fillStyle = bodyFill(g, s, t); g.fill();
      g.strokeStyle = s.dark; g.lineWidth = 0.09; g.stroke();
      g.strokeStyle = s.trim; g.lineWidth = 0.1; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 0.4); g.quadraticCurveTo(0.08, 0.75, -0.05, 1.0); g.stroke();
      g.fillStyle = s.trim;
      g.beginPath(); g.arc(0.5, -0.05, 0.1, 0, 6.29); g.arc(-0.5, -0.05, 0.1, 0, 6.29); g.fill();
      glass(g, 0, -0.25, 0.16, 0.26);
    },
    bee: function (g, s, t, fl) {
      flame(g, 0, 0.66, 0.18, fl, s, t);
      var fw = 0.55 + 0.45 * abs(sin(t * 38));
      g.fillStyle = 'rgba(220, 245, 255, 0.75)'; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 0.05;
      g.beginPath(); g.ellipse(-0.6, -0.3, 0.5, 0.26 * fw, -0.5, 0, 6.29); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(0.6, -0.3, 0.5, 0.26 * fw, 0.5, 0, 6.29); g.fill(); g.stroke();
      g.save();
      g.beginPath(); g.ellipse(0, 0.05, 0.56, 0.7, 0, 0, 6.29);
      g.fillStyle = s.body; g.fill();
      g.clip();
      g.fillStyle = s.trim;
      g.fillRect(-1, -0.18, 2, 0.18); g.fillRect(-1, 0.2, 2, 0.18);
      g.restore();
      g.strokeStyle = s.dark; g.lineWidth = 0.09;
      g.beginPath(); g.ellipse(0, 0.05, 0.56, 0.7, 0, 0, 6.29); g.stroke();
      g.lineWidth = 0.06;
      g.beginPath(); g.moveTo(-0.15, -0.6); g.quadraticCurveTo(-0.3, -0.9, -0.42, -0.98); g.moveTo(0.15, -0.6); g.quadraticCurveTo(0.3, -0.9, 0.42, -0.98); g.stroke();
      g.fillStyle = s.dark;
      g.beginPath(); g.arc(-0.42, -0.98, 0.08, 0, 6.29); g.arc(0.42, -0.98, 0.08, 0, 6.29); g.fill();
    },
    saucer: function (g, s, t, fl) {
      flame(g, 0, 0.32, 0.3, fl * 0.7, s, t);
      g.fillStyle = 'rgba(150, 230, 255, 0.35)'; g.strokeStyle = 'rgba(200,245,255,0.9)'; g.lineWidth = 0.06;
      g.beginPath(); g.arc(0, -0.12, 0.48, PI, 0); g.fill();
      // alien pal
      g.fillStyle = '#7dff3a';
      g.beginPath(); g.ellipse(0, -0.2, 0.26, 0.24, 0, 0, 6.29); g.fill();
      g.fillStyle = '#10200a';
      var blink = (t % 3) > 2.85 ? 0.2 : 1;
      g.beginPath(); g.ellipse(-0.1, -0.24, 0.06, 0.08 * blink, 0, 0, 6.29); g.ellipse(0.1, -0.24, 0.06, 0.08 * blink, 0, 0, 6.29); g.fill();
      g.strokeStyle = 'rgba(200,245,255,0.9)';
      g.beginPath(); g.arc(0, -0.12, 0.48, PI, 0); g.stroke();
      g.beginPath(); g.ellipse(0, 0.02, 1.02, 0.34, 0, 0, 6.29);
      g.fillStyle = bodyFill(g, s, t); g.fill();
      g.strokeStyle = s.dark; g.lineWidth = 0.09; g.stroke();
      g.fillStyle = s.dark; g.beginPath(); g.ellipse(0, 0.12, 0.8, 0.12, 0, 0, 6.29); g.fill();
      for (var i = 0; i < 5; i++) {
        var on = flr(t * 6 + i) % 2 === 0;
        g.fillStyle = on ? s.trim : '#ffe14a';
        g.beginPath(); g.arc(-0.64 + i * 0.32, 0.12, 0.08, 0, 6.29); g.fill();
      }
    },
    rocket: function (g, s, t, fl) {
      flame(g, 0, 0.5, 0.26, fl * 1.2, s, t);
      g.fillStyle = s.trim; g.strokeStyle = s.dark; g.lineWidth = 0.08;
      g.beginPath(); g.moveTo(-0.35, 0.05); g.lineTo(-0.78, 0.55); g.lineTo(-0.35, 0.42); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0.35, 0.05); g.lineTo(0.78, 0.55); g.lineTo(0.35, 0.42); g.closePath(); g.fill(); g.stroke();
      g.beginPath();
      g.moveTo(0, -1.08); g.quadraticCurveTo(0.56, -0.62, 0.42, 0.5); g.lineTo(-0.42, 0.5); g.quadraticCurveTo(-0.56, -0.62, 0, -1.08);
      g.fillStyle = bodyFill(g, s, t); g.fill(); g.stroke();
      g.fillStyle = s.trim;
      g.beginPath(); g.moveTo(0, -1.08); g.quadraticCurveTo(0.3, -0.85, 0.36, -0.66); g.lineTo(-0.36, -0.66); g.quadraticCurveTo(-0.3, -0.85, 0, -1.08); g.fill();
      g.beginPath(); g.arc(0, -0.18, 0.24, 0, 6.29); g.fillStyle = s.trim; g.fill();
      glass(g, 0, -0.18, 0.17, 0.17);
      g.fillStyle = s.dark; g.fillRect(-0.3, 0.36, 0.6, 0.14);
    },
    shark: function (g, s, t, fl) {
      flame(g, 0, 0.45, 0.22, fl, s, t);
      g.fillStyle = s.body; g.strokeStyle = s.dark; g.lineWidth = 0.08;
      g.beginPath(); g.moveTo(-0.5, 0.15); g.lineTo(-1.05, 0.5); g.lineTo(-0.45, 0.38); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0.5, 0.15); g.lineTo(1.05, 0.5); g.lineTo(0.45, 0.38); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-0.14, -0.2); g.quadraticCurveTo(0.02, -0.7, 0.05, -1.1); g.quadraticCurveTo(0.2, -0.6, 0.2, -0.2); g.closePath();
      g.fill(); g.stroke();
      g.beginPath(); g.ellipse(0, 0.1, 0.66, 0.42, 0, 0, 6.29); g.fill(); g.stroke();
      g.save(); g.beginPath(); g.ellipse(0, 0.1, 0.66, 0.42, 0, 0, 6.29); g.clip();
      g.fillStyle = s.trim; g.beginPath(); g.ellipse(0, 0.42, 0.62, 0.3, 0, 0, 6.29); g.fill(); g.restore();
      g.strokeStyle = s.dark; g.lineWidth = 0.05;
      g.beginPath(); g.moveTo(-0.5, 0.05); g.lineTo(-0.44, 0.2); g.moveTo(-0.42, 0.0); g.lineTo(-0.36, 0.15); g.moveTo(0.5, 0.05); g.lineTo(0.44, 0.2); g.moveTo(0.42, 0.0); g.lineTo(0.36, 0.15); g.stroke();
    },
    star: function (g, s, t, fl) {
      flame(g, 0, 0.5, 0.24, fl, s, t);
      var r1 = 1.0, r2 = 0.48, a0 = -PI / 2 + sin(t * 3) * 0.12;
      g.beginPath();
      for (var i = 0; i < 10; i++) {
        var r = i % 2 ? r2 : r1, a = a0 + i * PI / 5;
        if (i) g.lineTo(cos(a) * r, sin(a) * r); else g.moveTo(cos(a) * r, sin(a) * r);
      }
      g.closePath();
      g.fillStyle = s.body; g.fill();
      g.strokeStyle = s.trim; g.lineWidth = 0.12; g.lineJoin = 'round'; g.stroke();
      var blink = (t % 2.6) > 2.45 ? 0.15 : 1;
      g.fillStyle = '#3a2000';
      g.beginPath(); g.ellipse(-0.17, -0.06, 0.07, 0.12 * blink, 0, 0, 6.29); g.ellipse(0.17, -0.06, 0.07, 0.12 * blink, 0, 0, 6.29); g.fill();
      g.strokeStyle = '#3a2000'; g.lineWidth = 0.06; g.lineCap = 'round';
      g.beginPath(); g.arc(0, 0.08, 0.14, 0.3, PI - 0.3); g.stroke();
      g.fillStyle = 'rgba(255, 110, 110, 0.6)';
      g.beginPath(); g.arc(-0.3, 0.1, 0.07, 0, 6.29); g.arc(0.3, 0.1, 0.07, 0, 6.29); g.fill();
    },
    wing: function (g, s, t, fl) {
      flame(g, -0.2, 0.5, 0.14, fl, s, t); flame(g, 0.2, 0.5, 0.14, fl, s, t);
      g.beginPath();
      g.moveTo(0, -1.12); g.lineTo(0.2, -0.42); g.lineTo(1.12, 0.22); g.lineTo(1.1, 0.42); g.lineTo(0.3, 0.3); g.lineTo(0.42, 0.62);
      g.lineTo(0, 0.52); g.lineTo(-0.42, 0.62); g.lineTo(-0.3, 0.3); g.lineTo(-1.1, 0.42); g.lineTo(-1.12, 0.22); g.lineTo(-0.2, -0.42); g.closePath();
      var gr = g.createLinearGradient(0, -1, 0, 0.6);
      gr.addColorStop(0, '#fff6c0'); gr.addColorStop(0.5, s.body); gr.addColorStop(1, '#e08a00');
      g.fillStyle = gr; g.fill();
      g.strokeStyle = s.dark; g.lineWidth = 0.08; g.lineJoin = 'round'; g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = 0.07;
      g.beginPath(); g.moveTo(0.3, -0.1); g.lineTo(1.0, 0.3); g.moveTo(-0.3, -0.1); g.lineTo(-1.0, 0.3); g.stroke();
      glass(g, 0, -0.3, 0.14, 0.3);
      // sparkle
      var sp = (t * 1.3) % 1;
      if (sp < 0.3) {
        var k = sin(sp / 0.3 * PI) * 0.22;
        g.fillStyle = '#ffffff';
        g.beginPath(); g.moveTo(0.7, 0.05 - k); g.lineTo(0.74, 0.05); g.lineTo(0.7, 0.05 + k); g.lineTo(0.66, 0.05); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(0.7 - k, 0.05); g.lineTo(0.7, 0.09); g.lineTo(0.7 + k, 0.05); g.lineTo(0.7, 0.01); g.closePath(); g.fill();
      }
    }
  };

  TB.drawShip = function (g, skin, t, flameLen) {
    (SHAPES[skin.shape] || SHAPES.dart)(g, skin, t, flameLen == null ? 0.35 : flameLen);
  };
})();
