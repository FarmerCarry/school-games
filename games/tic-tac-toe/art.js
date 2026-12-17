/* إكس أو — SVG art: the six cup opponents (with moods), the player badges and the mark skins. */
(function () {
  'use strict';
  var INK = '#26184a';

  function eyes(mood, x1, x2, y, color) {
    color = color || INK;
    if (mood === 'happy') {
      return '<path d="M' + (x1 - 5) + ' ' + y + 'q5 -6 10 0M' + (x2 - 5) + ' ' + y + 'q5 -6 10 0" fill="none" stroke="' + color + '" stroke-width="3.4" stroke-linecap="round"/>';
    }
    if (mood === 'sad') {
      return '<path d="M' + (x1 - 5) + ' ' + (y - 2) + 'q5 5 10 0M' + (x2 - 5) + ' ' + (y - 2) + 'q5 5 10 0" fill="none" stroke="' + color + '" stroke-width="3.4" stroke-linecap="round"/>' +
        '<path d="M' + (x2 + 6) + ' ' + (y + 4) + 'q3 6 0 8q-3 -2 0 -8z" fill="#7fd8ff"/>';
    }
    if (mood === 'shock') {
      return '<circle cx="' + x1 + '" cy="' + y + '" r="6" fill="#fff" stroke="' + color + '" stroke-width="2.5"/><circle cx="' + x1 + '" cy="' + y + '" r="2.4" fill="' + color + '"/>' +
        '<circle cx="' + x2 + '" cy="' + y + '" r="6" fill="#fff" stroke="' + color + '" stroke-width="2.5"/><circle cx="' + x2 + '" cy="' + y + '" r="2.4" fill="' + color + '"/>';
    }
    if (mood === 'think') {
      return '<circle cx="' + (x1 + 2) + '" cy="' + (y - 2) + '" r="3.6" fill="' + color + '"/><circle cx="' + (x2 + 2) + '" cy="' + (y - 2) + '" r="3.6" fill="' + color + '"/>' +
        '<circle cx="' + (x1 + 3.2) + '" cy="' + (y - 3.4) + '" r="1.2" fill="#fff"/><circle cx="' + (x2 + 3.2) + '" cy="' + (y - 3.4) + '" r="1.2" fill="#fff"/>';
    }
    if (mood === 'sly') {
      return '<path d="M' + (x1 - 6) + ' ' + y + 'h12M' + (x2 - 6) + ' ' + y + 'h12" stroke="' + color + '" stroke-width="3.6" stroke-linecap="round"/>' +
        '<circle cx="' + (x1 + 2) + '" cy="' + (y + 2.5) + '" r="2.3" fill="' + color + '"/><circle cx="' + (x2 + 2) + '" cy="' + (y + 2.5) + '" r="2.3" fill="' + color + '"/>';
    }
    return '<circle cx="' + x1 + '" cy="' + y + '" r="4" fill="' + color + '"/><circle cx="' + x2 + '" cy="' + y + '" r="4" fill="' + color + '"/>' +
      '<circle cx="' + (x1 + 1.4) + '" cy="' + (y - 1.5) + '" r="1.4" fill="#fff"/><circle cx="' + (x2 + 1.4) + '" cy="' + (y - 1.5) + '" r="1.4" fill="#fff"/>';
  }
  function mouth(mood, x, y, color) {
    color = color || INK;
    if (mood === 'happy' || mood === 'sly') return '<path d="M' + (x - 9) + ' ' + y + 'q9 10 18 0" fill="#ff7096" stroke="' + color + '" stroke-width="3" stroke-linejoin="round"/>';
    if (mood === 'sad') return '<path d="M' + (x - 7) + ' ' + (y + 4) + 'q7 -7 14 0" fill="none" stroke="' + color + '" stroke-width="3" stroke-linecap="round"/>';
    if (mood === 'shock') return '<ellipse cx="' + x + '" cy="' + (y + 2) + '" rx="4.5" ry="5.5" fill="#ff7096" stroke="' + color + '" stroke-width="2.6"/>';
    if (mood === 'think') return '<path d="M' + (x - 5) + ' ' + (y + 2) + 'h10" stroke="' + color + '" stroke-width="3" stroke-linecap="round"/>';
    return '<path d="M' + (x - 6) + ' ' + y + 'q6 6 12 0" fill="none" stroke="' + color + '" stroke-width="3" stroke-linecap="round"/>';
  }
  function cheeks(x1, x2, y) {
    return '<ellipse cx="' + x1 + '" cy="' + y + '" rx="4.5" ry="3" fill="#ff8fb1" opacity=".7"/><ellipse cx="' + x2 + '" cy="' + y + '" rx="4.5" ry="3" fill="#ff8fb1" opacity=".7"/>';
  }
  function svg(body) { return '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' + body + '</svg>'; }

  var BOTS = {
    chick: function (m) {
      return svg('<ellipse cx="50" cy="94" rx="26" ry="4" fill="#0003"/>' +
        '<path d="M44 14q6 -10 10 2q6 -8 6 4" fill="#ffd23f" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<ellipse cx="50" cy="56" rx="34" ry="36" fill="#ffd23f" stroke="' + INK + '" stroke-width="3.5"/>' +
        '<path d="M20 60q-10 4 -6 14q8 -2 10 -8M80 60q10 4 6 14q-8 -2 -10 -8" fill="#ffc21a" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<ellipse cx="50" cy="66" rx="18" ry="14" fill="#fff3b0" opacity=".7"/>' +
        eyes(m, 38, 62, 46) + cheeks(30, 70, 56) +
        (m === 'shock' ? '<path d="M42 56l8 10 8 -10z" fill="#ff9a1f" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>'
          : '<path d="M42 55q8 -4 16 0q-8 9 -16 0z" fill="#ff9a1f" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>') +
        (m === 'idle' ? '<text x="78" y="24" font-size="14" font-weight="700" fill="#fff" font-family="Fredoka,sans-serif">z</text>' : ''));
    },
    cat: function (m) {
      return svg('<ellipse cx="50" cy="94" rx="28" ry="4" fill="#0003"/>' +
        '<path d="M18 40l4 -28 22 16M82 40l-4 -28 -22 16" fill="#ff9f43" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"/>' +
        '<path d="M23 22l3 12 9 -6M77 22l-3 12 -9 -6" fill="#ffc2d4"/>' +
        '<ellipse cx="50" cy="56" rx="36" ry="33" fill="#ff9f43" stroke="' + INK + '" stroke-width="3.5"/>' +
        '<path d="M40 28q10 6 20 0M44 36q6 3 12 0" stroke="#e07a1f" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        eyes(m, 36, 64, 50) + cheeks(26, 74, 62) +
        '<path d="M46 59l4 4 4 -4z" fill="#ff6f91" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>' + mouth(m, 50, 67) +
        '<path d="M14 58h16M14 66l16 -3M86 58h-16M86 66l-16 -3" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>');
    },
    robot: function (m) {
      return svg('<ellipse cx="50" cy="94" rx="30" ry="4" fill="#0003"/>' +
        '<path d="M50 20v-10" stroke="' + INK + '" stroke-width="3.5"/><circle cx="50" cy="9" r="6" fill="' + (m === 'think' ? '#ffe14f' : '#ff5c8a') + '" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="10" y="44" width="10" height="20" rx="4" fill="#2aa6d8" stroke="' + INK + '" stroke-width="3"/><rect x="80" y="44" width="10" height="20" rx="4" fill="#2aa6d8" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="17" y="20" width="66" height="68" rx="18" fill="#4dd0ff" stroke="' + INK + '" stroke-width="3.5"/>' +
        '<rect x="25" y="32" width="50" height="40" rx="12" fill="#163057" stroke="' + INK + '" stroke-width="3"/>' +
        eyes(m, 39, 61, 48, '#7cf7ff') + mouth(m, 50, 61, '#7cf7ff') +
        '<circle cx="30" cy="80" r="3" fill="#fff8"/><circle cx="40" cy="80" r="3" fill="#ffe14f"/>');
    },
    ghost: function (m) {
      return svg('<ellipse cx="50" cy="95" rx="24" ry="3.5" fill="#0002"/>' +
        '<path d="M16 58q0 -46 34 -46t34 46v28l-8 -6 -9 7 -8 -7 -9 7 -8 -7 -9 7 -8 -7z" fill="#e9dcff" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"/>' +
        '<path d="M26 34q6 -12 18 -14" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".8"/>' +
        eyes(m, 38, 62, 46, '#5b2ea6') + cheeks(29, 71, 57) + mouth(m, 50, 60, '#5b2ea6'));
    },
    dragon: function (m) {
      return svg('<ellipse cx="50" cy="94" rx="30" ry="4" fill="#0003"/>' +
        '<path d="M26 30l-8 -20 18 10M74 30l8 -20 -18 10" fill="#fff4c2" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<path d="M8 50l12 -6 -2 14zM92 50l-12 -6 2 14z" fill="#2fb560" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<ellipse cx="50" cy="54" rx="34" ry="34" fill="#4fd17a" stroke="' + INK + '" stroke-width="3.5"/>' +
        '<path d="M40 22l5 -8 5 8 5 -8 5 8" fill="#ffb347" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round"/>' +
        '<ellipse cx="50" cy="68" rx="20" ry="13" fill="#b7f5a8" stroke="' + INK + '" stroke-width="2.6"/>' +
        '<circle cx="43" cy="65" r="2" fill="' + INK + '"/><circle cx="57" cy="65" r="2" fill="' + INK + '"/>' +
        eyes(m, 37, 63, 44) + mouth(m, 50, 73) +
        (m === 'happy' || m === 'sly' ? '<path d="M70 70q12 -2 16 -10q2 10 -6 14q8 0 10 -6" fill="#ff8a3d" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>' : ''));
    },
    king: function (m) {
      return svg('<ellipse cx="50" cy="94" rx="30" ry="4" fill="#0003"/>' +
        '<ellipse cx="50" cy="58" rx="34" ry="32" fill="#ff8fb1" stroke="' + INK + '" stroke-width="3.5"/>' +
        '<path d="M24 34l-4 -22 14 12 16 -18 16 18 14 -12 -4 22z" fill="#ffd23f" stroke="' + INK + '" stroke-width="3.2" stroke-linejoin="round"/>' +
        '<circle cx="50" cy="20" r="4" fill="#4dd0ff" stroke="' + INK + '" stroke-width="2"/><circle cx="31" cy="27" r="3" fill="#4fd17a"/><circle cx="69" cy="27" r="3" fill="#4fd17a"/>' +
        eyes(m, 38, 62, 54) + cheeks(28, 72, 66) +
        '<path d="M34 70q8 -6 16 -1q8 -5 16 1q-8 3 -16 1q-8 2 -16 -1z" fill="#8a5a2b" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>' +
        mouth(m, 50, 76));
    }
  };

  function hero(seat, mood) {
    var shell = seat === 2 ? '#33c3ff' : '#ff4f8b', shine = seat === 2 ? '#bff0ff' : '#ffd0e0';
    return svg('<ellipse cx="50" cy="94" rx="28" ry="4" fill="#0003"/>' +
      '<circle cx="50" cy="54" r="36" fill="' + shell + '" stroke="' + INK + '" stroke-width="3.5"/>' +
      '<path d="M26 40q6 -14 22 -16" stroke="' + shine + '" stroke-width="6" fill="none" stroke-linecap="round"/>' +
      '<path d="M50 6l5 10 11 1.5 -8 7.5 2 11 -10 -5 -10 5 2 -11 -8 -7.5 11 -1.5z" fill="#ffe14f" stroke="' + INK + '" stroke-width="2.6" stroke-linejoin="round" transform="translate(0 -2) scale(1)"/>' +
      eyes(mood, 38, 62, 52) + cheeks(28, 72, 63) + mouth(mood, 50, 66));
  }

  /* Marks. Each skin gives a pair: seat 1 and seat 2. Stroke marks draw themselves in;
   * filled marks pop. pathLength="1" lets CSS animate the stroke from 0 to 1. */
  function strokeMark(d, color, w) {
    return '<path class="ink" pathLength="1" d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + (w || 14) + '" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  function fillMark(d, color, extra) {
    return '<path class="blob" d="' + d + '" fill="' + color + '" stroke="' + INK + '" stroke-width="5" stroke-linejoin="round"/>' + (extra || '');
  }
  var STAR = 'M50 10l11 24 26 3 -19 18 5 26 -23 -13 -23 13 5 -26 -19 -18 26 -3z';
  var HEART = 'M50 86q-38 -26 -38 -50q0 -18 18 -20q14 0 20 14q6 -14 20 -14q18 2 18 20q0 24 -38 50z';
  var SKINS = {
    xo: [function () { return '<path class="ink shadow" pathLength="1" d="M24 24L76 76M76 24L24 76" fill="none" stroke="#0003" stroke-width="18" stroke-linecap="round" transform="translate(2 4)"/>' + strokeMark('M24 24L76 76M76 24L24 76', '#ff4f8b', 16); },
      function () { return '<circle class="ink shadow" pathLength="1" cx="52" cy="54" r="27" fill="none" stroke="#0003" stroke-width="16"/><circle class="ink" pathLength="1" cx="50" cy="50" r="27" fill="none" stroke="#33c3ff" stroke-width="15" transform="rotate(-90 50 50)"/>'; }],
    star: [function () { return fillMark(STAR, '#ffd23f', '<path d="M38 40q4 -6 10 -6" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>'); },
      function () { return fillMark('M64 14a38 38 0 1 0 22 52a30 30 0 1 1 -22 -52z', '#a98bff', '<circle cx="34" cy="40" r="4" fill="#fff8"/>'); }],
    fruit: [function () { return fillMark('M50 88q-30 -18 -30 -44q0 -16 30 -16t30 16q0 26 -30 44z', '#ff4b5c', '<path d="M38 22q12 -12 24 0q-12 6 -24 0z" fill="#4fd17a" stroke="' + INK + '" stroke-width="4"/><circle cx="40" cy="50" r="2.5" fill="#ffe14f"/><circle cx="58" cy="44" r="2.5" fill="#ffe14f"/><circle cx="52" cy="62" r="2.5" fill="#ffe14f"/><circle cx="40" cy="68" r="2.5" fill="#ffe14f"/><circle cx="62" cy="60" r="2.5" fill="#ffe14f"/>'); },
      function () { return fillMark('M50 86a34 34 0 1 1 0.1 0z', '#ff9f1c', '<path d="M50 20q8 -12 18 -8q-6 10 -18 8z" fill="#4fd17a" stroke="' + INK + '" stroke-width="4"/><path d="M34 40q4 -6 10 -7" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>'); }],
    heart: [function () { return fillMark(HEART, '#ff4f8b', '<path d="M26 34q2 -8 10 -9" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>'); },
      function () { return fillMark('M50 10l34 34 -34 46 -34 -46z', '#4dd0ff', '<path d="M16 44h68M34 44l16 -34 16 34 -16 46z" stroke="' + INK + '" stroke-width="3" fill="#ffffff33" stroke-linejoin="round"/>'); }],
    bolt: [function () { return fillMark('M58 8l-34 48h22l-8 36 36 -52h-22z', '#ffe14f'); },
      function () { return fillMark('M50 10q-30 38 -30 54a30 30 0 0 0 60 0q0 -16 -30 -54z', '#33c3ff', '<path d="M36 62q0 10 8 14" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>'); }],
    crown: [function () { return fillMark('M14 78l-4 -46 22 18 18 -30 18 30 22 -18 -4 46z', '#ffd23f', '<circle cx="50" cy="62" r="6" fill="#ff4f8b" stroke="' + INK + '" stroke-width="3"/>'); },
      function () {
        var p = '';
        for (var i = 0; i < 5; i++) p += '<ellipse cx="50" cy="28" rx="13" ry="20" fill="#ff8fd1" stroke="' + INK + '" stroke-width="4" transform="rotate(' + (i * 72) + ' 50 52)"/>';
        return '<g class="blob">' + p + '<circle cx="50" cy="52" r="11" fill="#ffe14f" stroke="' + INK + '" stroke-width="4"/></g>';
      }]
  };

  function mark(skin, seat) {
    var pair = SKINS[skin] || SKINS.xo;
    return '<svg class="mark" viewBox="0 0 100 100" aria-hidden="true">' + pair[seat === 2 ? 1 : 0]() + '</svg>';
  }

  window.TTTArt = {
    bot: function (id, mood) { return (BOTS[id] || BOTS.chick)(mood || 'idle'); },
    hero: hero,
    mark: mark
  };
})();
