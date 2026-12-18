/*
 * المراحل الماكرة — one recorded run per level that wins without falling for a single trick, and
 * one that also presses the prank button on the way. Each run is "frames keys" steps of 60 Hz
 * input (r right, l left, j jump; no letters: nothing held). verify.js replays them through the
 * rules; the game's own tests use them too.
 */
(function (root) {
  'use strict';
  var SL = root.SL = root.SL || {};
  SL.RUNS = [
    ['108r 6 12rj 18r 6rj 36r 12rj 30r', '6r 12rj 90r 6 12rj 18r 6rj 36r 12rj 30r'],
    ['96r 6rj 66r 6rj 48r', '6r 6lj 6 6lj 12rj 90r 6rj 66r 6rj 48r'],
    ['96r 6rj 66r 6j 54r', '6r 12rj 18r 18rj 18r 18rj 48r 6lj 12rj 30r 6l 6 6j 6rj 54r'],
    ['96r 6l 6r 6rj 114r 6rj 18r', '6r 18rj 24r 12rj 18r 6rj 12j 6lj 6l 6r 18lj 6l 126r 6rj 18r'],
    ['126r 6j 6 6j 6 18rj 30r 6rj 30r', '6r 12rj 18r 18rj 18r 18rj 18r 18rj 18r 18rj 18r 6lj 12rj 18r 6rj 6lj 6rj 18r 24l 24r'],
    ['30r 6rj 6l 6lj 6r 12rj 18r 6j 12rj 18r 6rj 18r 6rj 12r 6rj 6r 6rj 12lj 6 6j 24r 6rj 36r', '6r 18rj 24r 6rj 18r 12rj 6j 6lj 18 12rj 6j 6rj 6r 18lj 12l 18r 6 6lj 6r 12rj 6r 6j 6r 6rj 6j 6r 6rj 12lj 6j 6 18r 6 6rj 12r 12rj 12r'],
    ['30r 250 14rj 12r 150 20rj 60r', '30r 250 14rj 12r 42 14j 16 12r 120 20l 209 25rj 50r'],
    ['6r 18rj 24r 18rj 6 6lj 12r 6rj 6r 6rj 6j 6l 6rj 6r 24rj 18r 18rj 6j 6l 6lj 18rj 12r 6lj 6rj 30r', '6r 12rj 18r 18rj 18r 12rj 6r 6 6rj 6r 12j 6lj 12l 6 18rj 30r 18rj 12r 18rj 12r 12j 36r'],
    ['54r 6l 6rj 54r 6 6j 54r 6 6j 84r', '6r 18rj 24r 6j 6lj 6rj 12r 12rj 18r 6 6lj 18rj 18r 24rj 18r 12rj 60r'],
    ['123r 331 34r 105 20rj 45r', '8r 16rj 6r 30 101r 293 34r 105 20rj 45r'],
    ['216r 6l 6lj 6l 18lj 132l 6lj 30l 6 18r 6rj 6 12r 12rj 6j 6rj 24r', '216r 6l 6lj 6l 18lj 132l 6lj 30l 6 18r 6rj 6 12r 12rj 6j 6rj 24r'],
    ['36r 18rj 12r 6rj 12r 6lj 6rj 36r 6rj 18r 6lj 6 6r 6rj 18r 6 6lj 6rj 18r', '6r 6rj 18r 24rj 12r 6rj 12r 6l 6j 6rj 36r 6rj 18r 6lj 6j 6r 6rj 18r 6 6l 6rj 18r'],
    ['6r 6rj 18r 12rj 54r 6lj 18 6r 6rj 66r 6rj 54r', '6r 12rj 72r 6lj 6l 78r 6rj 60r'],
    ['6r 6rj 78r 6j 6rj 18r 6rj 12r 6 6rj 18r 18rj 24r', '6r 12rj 18r 6rj 6j 12 6rj 6 6j 12lj 6l 6 24r 6 6l 12rj 30r 6j 24r 6 12rj 30r'],
    ['6r 6rj 42r 6rj 18r 12rj 156r', '6r 18rj 24r 18rj 6r 6l 6rj 6j 6l 18rj 156r'],
    ['6r 18rj 24r 6j 18l 66r 18rj 24r 12rj 6r 6 6l 6r 6 6lj 36r', '6l 6lj 6j 12l 6 18rj 90r 24rj 18r 12rj 12r 6lj 6 6r 6lj 36r'],
    ['6r 6rj 12r 6lj 6r 6rj 30r 6rj 30r 6rj 42r 6rj 36r 6rj 42r', '6r 18rj 12r 24rj 18r 12rj 48r 6rj 36r 6rj 42r'],
    ['6r 6rj 30r 6rj 36r 12rj 6r 6 18r 6rj 18r 6j 12rj 36r', '6l 6lj 6j 12l 6r 6rj 60r 6rj 36r 6 12rj 6r 6 6r 6j 6rj 18r 18rj 36r'],
    ['6r 18rj 12r 12 6j 12rj 24r 6rj 6r 6rj 12r 6rj 6r 6rj 12r 12rj 12lj 6 6lj 18rj 78r', '6r 18rj 12r 12 6j 12rj 24r 6rj 6r 6rj 12r 6rj 6r 6rj 12r 12rj 12lj 6 6lj 18rj 78r'],
    ['192r 6rj 36r', '6r 12rj 18r 18rj 6r 12 12rj 6 6rj 12lj 6 108r 6rj 36r'],
    ['42r 6rj 48r 6rj 36r 6rj 48r 6rj 36r 6rj 48r 6rj 36r 6 6j 6r 6rj 6r 6rj 54r', '6r 12rj 18r 12rj 24r 6rj 18r 6rj 18r 12rj 36r 6rj 18r 6rj 18r 12rj 24r 6rj 18r 24rj 18r 12rj 18r 6rj 6r 6lj 6 6lj 6r 6lj 6j 6rj 90r 6 6r'],
    ['66r 6rj 6r 12lj 6r 6rj 6r 6lj 6 6r 6rj 78r 6rj 12r 6lj 6r 6 6r 6rj 6r 6l 6r', '6r 12rj 18r 24rj 102r 6rj 6r 6lj 6l 18r 6j 12r 6 6lj 18r'],
    ['6r 12rj 18r 12rj 6r 6lj 6r 12rj 12r 6j 6r 6rj 6lj 6j 6lj 6 6rj 42r 12rj 18r', '6l 6lj 6j 12l 6 18r 6rj 12r 6 6lj 6r 12rj 18r 12rj 12r 6rj 6r 6rj 6lj 6j 6lj 6 6rj 42r 12rj 12r'],
    ['24r 6j 96r 6rj 24r 6rj 36r 6rj 36r 6 6j 6r 6 6l 6lj 6 6lj 12rj 12r', '6r 18rj 18r 6rj 48r 6l 6 6r 6rj 36r 6rj 36r 6rj 36r 6lj 6r 12l 6j 6l 6lj 12rj 12r']

  ];
  // "30r 12rj 6" -> one { r, l, j } per frame
  SL.unpack = function (run) {
    var out = [];
    String(run).split(' ').forEach(function (part) {
      if (!part) return;
      var m = /^(\d+)([rlj]*)$/.exec(part);
      if (!m) throw new Error('bad run step ' + part);
      var keys = { r: m[2].indexOf('r') >= 0, l: m[2].indexOf('l') >= 0, j: m[2].indexOf('j') >= 0 };
      for (var i = 0; i < +m[1]; i++) out.push(keys);
    });
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = SL.RUNS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
