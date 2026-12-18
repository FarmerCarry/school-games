/* إكس أو — how marks look: the classic X and O are drawn as chalk strokes that draw themselves
 * in; the other sets are pairs of pictures. Also the confetti for a won round. */
(function () {
  'use strict';
  var T = window.TTT;
  var PAIRS = {
    star: ['⭐', '🌙'], fruit: ['🍓', '🍊'], heart: ['❤️', '💙'], bolt: ['⚡', '💧'],
    paw: ['🐾', '🦴'], crown: ['👑', '💍'], gem: ['💎', '🔮']
  };
  var X = '<svg viewBox="0 0 100 100" aria-hidden="true"><path class="s1" pathLength="1" d="M24 24 L76 76"/><path class="s2" pathLength="1" d="M76 24 L24 76"/></svg>';
  var O = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="s1" pathLength="1" cx="50" cy="50" r="27"/></svg>';
  T.art = {
    // the inside of a square holding seat's mark
    mark: function (skin, seat) {
      if (skin === 'xo' || !PAIRS[skin]) return '<span class="mk xo s' + seat + '">' + (seat === 1 ? X : O) + '</span>';
      return '<span class="mk pic s' + seat + '">' + PAIRS[skin][seat - 1] + '</span>';
    },
    // a small sample of a set, for the skin buttons and the name tags
    sample: function (skin, seat) { return skin === 'xo' || !PAIRS[skin] ? (seat === 1 ? '✕' : '◯') : PAIRS[skin][seat - 1]; },
    // a burst of paper bits over the board
    confetti: function (fx, x, y, n) {
      var colors = ['#ff5c8a', '#4dc3ff', '#ffd23f', '#56d17c', '#b69cff'];
      for (var i = 0; i < 5; i++) fx.burst(x, y, { count: n, color: colors[i], speed: 420, size: 7, life: 1.1, gravity: 520 });
    }
  };
})();
