/*
 * Moto Madness — synthesized sound (no audio files).
 * Engine: a sawtooth "firing" note + a triangle sub-octave through two gentle low-pass
 * filters (so it growls instead of buzzing), with a soft sine "putt-putt" pulse at the
 * firing rate. Pitch follows RPM with fake gear shifts; letting off the gas at high revs
 * gives a couple of exhaust pops. The engine sounds only while the bike rolls or the gas
 * is held, and only during play. There is no background music.
 */
(function () {
  'use strict';
  var A = window.MMA = {};
  var au = Kit.audio;
  var eng = null;

  function ensureEngine() {
    var ctx = au.ctx;
    if (!ctx || eng) return eng;
    try {
      var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator();
      var f = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), g = ctx.createGain(), lg = ctx.createGain(), am = ctx.createGain();
      o1.type = 'sawtooth'; o2.type = 'triangle'; lfo.type = 'sine';
      o1.frequency.value = 45; o2.frequency.value = 22.5; lfo.frequency.value = 22.5;
      f.type = 'lowpass'; f.frequency.value = 300; f.Q.value = 1.6;
      f2.type = 'lowpass'; f2.frequency.value = 2300; f2.Q.value = 0.5;
      g.gain.value = 0;
      am.gain.value = 0.78; lg.gain.value = 0.22;           // 0.56..1.0 soft pulse, never silent
      lfo.connect(lg); lg.connect(am.gain);
      var m1 = ctx.createGain(); m1.gain.value = 0.7;
      var m2 = ctx.createGain(); m2.gain.value = 0.45;
      o1.connect(m1); m1.connect(f); o2.connect(m2); m2.connect(f);
      f.connect(f2); f2.connect(am); am.connect(g); g.connect(au.master);
      o1.start(); o2.start(); lfo.start();
      eng = { o1: o1, o2: o2, lfo: lfo, f: f, g: g, rpm: 0, gas: 0, wasGas: false, popCd: 0 };
    } catch (e) { eng = null; }
    return eng;
  }

  // a short low "bup" from the exhaust (lift-off crackle)
  function pop(delay, vol) {
    au.noise({ dur: 0.07, vol: vol, filter: 700, to: 150, delay: delay });
    au.tone({ freq: 95 + Math.random() * 30, to: 55, type: 'triangle', dur: 0.07, vol: vol * 0.9, delay: delay });
  }

  // on: engine audible; speed: rear wheel surface speed (px/s); gas: bool; air: bool
  A.engine = function (on, speed, gas, air, dt) {
    var e = ensureEngine();
    if (!e) return;
    var ctx = au.ctx, now = ctx.currentTime;
    e.gas += ((gas ? 1 : 0) - e.gas) * Math.min(1, dt * 8);
    var sp = Math.abs(speed), target;
    if (air && gas) target = 1;
    else {
      // four gears
      var gears = [0, 240, 480, 720, 1600], gi = 0;
      while (gi < gears.length - 2 && sp > gears[gi + 1]) gi++;
      var frac = (sp - gears[gi]) / (gears[gi + 1] - gears[gi]);
      target = 0.12 + Math.min(1, frac) * 0.72 + e.gas * 0.12;
    }
    e.rpm += (target - e.rpm) * Math.min(1, dt * (target > e.rpm ? 7 : 4));
    // lift off the throttle at high revs: "bup-bup"
    if (e.popCd > 0) e.popCd -= dt;
    if (on && e.wasGas && !gas && e.rpm > 0.62 && e.popCd <= 0 && !au.muted) {
      pop(0.03, 0.11); pop(0.13 + Math.random() * 0.05, 0.08);
      if (Math.random() < 0.5) pop(0.27 + Math.random() * 0.06, 0.06);
      e.popCd = 1.2;
    }
    e.wasGas = gas;
    var freq = 44 + e.rpm * 180;
    e.o1.frequency.setTargetAtTime(freq, now, 0.03);
    e.o2.frequency.setTargetAtTime(freq * 0.5, now, 0.03);
    e.lfo.frequency.setTargetAtTime(freq * 0.5, now, 0.03);
    e.f.frequency.setTargetAtTime(Math.min(2400, 220 + freq * (3 + e.gas * 3.2)), now, 0.05);
    // the idle purr fades out as the bike stops, so a bike parked without gas is silent
    var idle = 0.052 * Math.min(1, sp / 160);
    e.g.gain.setTargetAtTime(on ? (idle + e.gas * 0.048) : 0, now, on ? 0.05 : 0.08);
  };
  A.silence = function () { if (eng && au.ctx) eng.g.gain.setTargetAtTime(0, au.ctx.currentTime, 0.05); };

  var TY = { s: 'sine', t: 'triangle', q: 'square', w: 'sawtooth' };
  function tn(f, to, ty, d, v, dl) {
    var o = { freq: f, type: TY[ty] || ty || 'triangle', dur: d, vol: v };
    if (to) o.to = to;
    if (dl) o.delay = dl;
    au.tone(o);
  }
  function ns(d, v, fl, to, dl) {
    var o = { dur: d, vol: v, filter: fl };
    if (to) o.to = to;
    if (dl) o.delay = dl;
    au.noise(o);
  }
  A.land = function (v) {
    var k = Math.min(1, v / 1400);
    ns(0.12 + k * 0.15, 0.12 + k * 0.3, 900, 120);
    tn(140, 50, 't', 0.14, 0.2 + k * 0.2);
  };
  A.bump = function () { tn(110, 60, 't', 0.08, 0.12); };
  A.flip = function (n) {
    var base = [523, 659, 784, 1047, 1319];
    for (var i = 0; i < 4 + n; i++) tn(base[i % 5] * (i >= 5 ? 2 : 1), 0, 'q', 0.1, 0.12, i * 0.06);
    tn(1568, 0, 't', 0.35, 0.18, (4 + n) * 0.06);
  };
  A.crash = function () {
    tn(700, 90, 't', 0.45, 0.3); ns(0.35, 0.35, 2000, 200); tn(220, 110, 'q', 0.1, 0.12, 0.05);
  };
  A.bonk = function () { tn(380, 180, 's', 0.12, 0.25); };
  A.respawn = function () { tn(400, 900, 's', 0.14, 0.2); };
  A.checkpoint = function () { [784, 988, 1175].forEach(function (f, i) { tn(f, 0, 't', 0.18, 0.25, i * 0.08); }); };
  A.finish = function () { Kit.sfx.win(); ns(0.5, 0.15, 5000, 1500, 0.1); };
  A.bounce = function () { tn(180, 720, 's', 0.28, 0.35); tn(360, 1100, 't', 0.2, 0.12, 0.03); };
  A.boost = function () { ns(0.45, 0.16, 700, 3000); tn(200, 800, 't', 0.4, 0.16); };
  A.turbo = function () {
    ns(0.42, 0.2, 900, 3600);
    [523, 659, 784, 1047, 1319].forEach(function (f, i) { tn(f, f * 1.14, 't', 0.14, 0.17, i * 0.045); });
  };
  A.crate = function () { ns(0.12, 0.3, 2500, 600); tn(240, 140, 'q', 0.06, 0.12); };
  A.crateBreak = function () { ns(0.18, 0.2, 3000, 400); };
  A.creak = function () { tn(160, 120, 'w', 0.12, 0.06); };
  A.plank = function () { tn(300, 80, 't', 0.3, 0.12); };
  A.thunk = function () { tn(120, 60, 'q', 0.1, 0.15); ns(0.1, 0.15, 600); };
  A.boulder = function () { ns(1.2, 0.35, 300, 80); tn(70, 40, 'w', 1.0, 0.15); };
  A.boulderBreak = function () { Kit.sfx.boom(); };
  A.rumble = function () { ns(0.25, 0.18, 250, 60); };
  A.thud = function () { tn(160, 70, 's', 0.12, 0.25); };
  A.loop = function () { tn(400, 1400, 's', 0.4, 0.2); };
  A.wheelie = function () { tn(660, 0, 'q', 0.08, 0.12); tn(880, 0, 'q', 0.12, 0.12, 0.08); };
  A.lift = function () { tn(90, 140, 'w', 0.5, 0.1); };
  A.liftStop = function () { tn(140, 70, 'q', 0.1, 0.12); };
  A.star = function (i) { var f = [880, 1109, 1319][i] || 1319; tn(f, 0, 't', 0.25, 0.3); tn(f * 2, 0, 's', 0.3, 0.12, 0.05); };
  A.click = function () { Kit.sfx.click(); };
  A.go = function () { tn(523, 0, 'q', 0.08, 0.12); tn(1047, 0, 'q', 0.14, 0.12, 0.08); };
  A.unlock = function () { Kit.sfx.power(); };
})();
