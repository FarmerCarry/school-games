/*
 * Pool Party — Trick Shot puzzles (original designs). Node-compatible.
 * Table play area: x 200..1080, y 176..616. Pockets: 0 TL, 1 TR, 2 BL, 3 BR, 4 top side, 5 bottom side.
 *   targets : balls that must all be potted
 *   avoid   : balls that must NOT be potted (usually the 8)
 *   pockets : if set, targets only count in these pockets
 *   shots   : how many shots you get
 *   eightLast: the 8 is a target but must be the last ball down
 *   cueZone : optional { x, y, r }; after the final target, the stopped cue ball's
 *             center must be inside this circle (including its boundary)
 */
(function (root) {
  'use strict';
  var LEVELS = [
    ['الضربة الأولى', 'وجّه الخط نحو الجيب، ثم اسحب للخلف واترك!', [470, 440], [[1, 788, 534]], [1], 1],
    ['الجيب الأوسط', 'أدخل الكرة 2 في الجيب الأوسط السفلي.', [430, 300], [[2, 590, 540]], [2], 1, { pockets: [5] }],
    ['كرتان وضربتان', 'كرتان وضربتان. أدخل الاثنتين!', [640, 400], [[3, 330, 262], [11, 948, 536]], [3, 11], 2],
    ['وقت الكومبو', 'اضرب الكرة 5 لتدفع الكرة 4 إلى الزاوية.', [640, 450], [[4, 1010, 244], [5, 968, 286]], [4], 1, { pockets: [1] }],
    ['ارتدّ وادخل!', 'ارتدّ بالكرة 6 عن الحافة إلى أي جيب. انظر إلى خط الارتداد!', [560, 250], [[6, 760, 520], [8, 920, 348]], [6], 1, { avoid: [8], bank: true }],
    ['قف مكانك!', 'أدخل الكرة 10 ولا تدع البيضاء تلحق بها. جرّب الدوران الخلفي!', [430, 250], [[10, 850, 494]], [10], 1, { pockets: [3] }],
    ['اثنتان بضربة', 'أدخل الكرتين بضربة واحدة فقط! اضرب واحدة ثم ارتدّ إلى الأخرى.', [640, 396], [[7, 1051, 205], [9, 1051, 587]], [7, 9], 1],
    ['ضربة الحافة', 'لا يوجد طريق مباشر! ارتدّ بالبيضاء عن الحافة لتصل إلى الكرة 15.', [700, 300], [[15, 300, 540], [8, 520, 420], [1, 470, 330], [2, 590, 520], [3, 400, 440]], [15], 1, { avoid: [8] }],
    ['نظّف الطاولة', 'أدخل الكرات الأربع في 5 ضربات. فكّر أين ستقف البيضاء!', [400, 396], [[12, 300, 250], [13, 980, 250], [14, 640, 520], [3, 900, 520]], [12, 13, 14, 3], 5],
    ['الختام الكبير', 'أدخل 1 و2 و3، ثم اختم بالكرة 8. لديك 6 ضربات!', [360, 396], [[1, 560, 300], [2, 760, 470], [3, 980, 300], [8, 880, 396]], [1, 2, 3, 8], 6, { eightLast: true }],
    ['ارجع للدائرة', 'أدخل الكرة 1، ثم أوقف البيضاء ومركزها داخل الدائرة.', [807, 364], [[1, 900, 450]], [1], 1, { tip: 'للسحب للخلف: انقر أسفل كرة الدوران، ثم جرّب قوة متوسطة.', pockets: [3], cueZone: { x: 810, y: 370, r: 60 } }],
    ['تقدّم للدائرة', 'أدخل الكرة 2، ثم أوقف البيضاء ومركزها داخل الدائرة.', [473, 364], [[2, 380, 450]], [2], 1, { tip: 'للتقدّم: انقر أعلى كرة الدوران، ثم جرّب قوة متوسطة.', pockets: [2], cueZone: { x: 290, y: 535, r: 55 } }]
  ].map(function (r) {
    return Object.assign({ name: r[0], hint: r[1], cue: r[2], balls: r[3], targets: r[4], shots: r[5] }, r[6]);
  });
  // Judge one finished shot of a trick level. prog = { shotsUsed } (already counts this shot).
  // Returns { status: 'win' | 'fail' | 'go', reason }
  LEVELS.judge = function (lv, prog, shot, st) {
    var i, remaining = 0;
    for (i = 0; i < shot.pots.length; i++) {
      var p = shot.pots[i];
      if (p.n === 0) return { status: 'fail', reason: 'أوبس! سقطت الكرة البيضاء.' };
      if (lv.avoid && lv.avoid.indexOf(p.n) >= 0) return { status: 'fail', reason: 'أوبس! ليس الكرة ' + p.n + '!' };
      if (lv.targets.indexOf(p.n) >= 0 && lv.pockets && lv.pockets.indexOf(p.pocket) < 0) return { status: 'fail', reason: 'الجيب الخطأ!' };
      if (lv.targets.indexOf(p.n) >= 0 && lv.bank && p.cush < 1) return { status: 'fail', reason: 'يجب أن ترتدّ عن الحافة أولًا!' };
    }
    for (i = 0; i < st.balls.length; i++) if (st.balls[i].on && lv.targets.indexOf(st.balls[i].n) >= 0) remaining++;
    if (lv.eightLast) {
      var eightDown = false, eightPot = null, eightIndex = -1;
      for (i = 0; i < st.balls.length; i++) if (st.balls[i].n === 8 && !st.balls[i].on) eightDown = true;
      if (eightDown && remaining > 0) return { status: 'fail', reason: 'الكرة 8 يجب أن تكون الأخيرة!' };
      for (i = 0; i < shot.pots.length; i++) if (shot.pots[i].n === 8) { eightPot = shot.pots[i]; eightIndex = i; }
      if (eightDown) {
        for (i = 0; i < shot.pots.length; i++) {
          var targetPot = shot.pots[i];
          if (targetPot.n === 8 || lv.targets.indexOf(targetPot.n) < 0) continue;
          // Targets absent from this shot were cleared earlier. Current-shot
          // targets must precede the 8 strictly; simultaneous pots do not count.
          var beforeEight = eightPot && (Number.isFinite(targetPot.t) && Number.isFinite(eightPot.t)
            ? targetPot.t < eightPot.t : i < eightIndex);
          if (!beforeEight) return { status: 'fail', reason: 'الكرة 8 يجب أن تكون الأخيرة!' };
        }
      }
    }
    if (remaining === 0) {
      if (lv.cueZone) {
        var cue = null, z = lv.cueZone;
        for (i = 0; i < st.balls.length; i++) if (st.balls[i].n === 0) cue = st.balls[i];
        if (!cue || !cue.on) return { status: 'fail', reason: 'أوبس! سقطت الكرة البيضاء.' };
        var dx = cue.x - z.x, dy = cue.y - z.y;
        if (dx * dx + dy * dy > z.r * z.r) return { status: 'fail', reason: 'دخلت الكرة! لكن مركز البيضاء خارج الدائرة.' };
      }
      return { status: 'win' };
    }
    if (prog.shotsUsed >= lv.shots) return { status: 'fail', reason: lv.shots === 1 ? 'حاول مرة أخرى، أنت تستطيع!' : 'انتهت الضربات! حاول مجددًا.' };
    return { status: 'go' };
  };

  LEVELS.makeState = function (lv, P) {
    var list = [{ n: 0, x: lv.cue[0], y: lv.cue[1] }];
    for (var i = 0; i < lv.balls.length; i++) list.push({ n: lv.balls[i][0], x: lv.balls[i][1], y: lv.balls[i][2] });
    return P.fromLayout(list);
  };

  root.PoolLevels = LEVELS;
  if (typeof module !== 'undefined' && module.exports) module.exports = LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
