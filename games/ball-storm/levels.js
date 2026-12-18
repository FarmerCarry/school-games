/* عاصفة الكرات — the 18 levels: little pictures made of jelly bricks, in three worlds of six.
 * Pure data. One character per brick cell (60 x 40 px); every row of a picture has the same
 * length and the picture is centred on the 20-column field.
 *   .  empty
 *   r o y g c b v p w k n   jelly in red orange yellow green cyan blue violet pink white ink brown (1 hit)
 *   UPPERCASE letter        tough jelly (2 hits)
 *   #  steel (never breaks)  t  TNT (pops the bricks around it)
 *   *  gem with a surprise   3  gem that makes every ball three   +  gem that sends 8 more balls
 * gates: rings that copy every ball flying through them: [x, y, copies (2 or 3), sway px, sway speed].
 * speed: the level's ball speed factor. */
(function (root) {
  'use strict';
  var BS = root.BS || (root.BS = {});
  BS.WORLDS = [
    { name: 'أرض الحلوى', sky: ['#3b1060', '#7a2a8c'], deco: 'candy' },
    { name: 'الفضاء', sky: ['#060a24', '#1b1f5c'], deco: 'space' },
    { name: 'أعماق البحر', sky: ['#04304f', '#0a6a8a'], deco: 'sea' }
  ];
  BS.LEVELS = [
    // ------------------------------------------------------------ candy land
    { name: 'كب كيك', speed: 0.8, gates: [], rows: [
      '....rr....',
      '..pppppp..',
      '.pwpppwppp',
      'pppppppppp',
      '.3yyyyyy3.',
      '.nononono.',
      '..nonono..'] },
    { name: 'مصاصة', speed: 0.83, gates: [[640, 520, 2, 170, 0.8]], rows: [
      '...vvvvvv...',
      '..vwwvvwwv..',
      '.vvwvvvvwvv.',
      '.vvvv++vvvv.',
      '..vvwvvwvv..',
      '...vvvvvv...',
      '.....kk.....',
      '.....kk.....'] },
    { name: 'دونات', speed: 0.85, gates: [[640, 520, 2, 260, 0.6]], rows: [
      '....pppppp....',
      '..ppPPppPPpp..',
      '.pPpp....ppPp.',
      '.pp..tttt..pp.',
      '.pPpp....ppPp.',
      '..ppPPppPPpp..',
      '....pp33pp....'] },
    { name: 'آيس كريم', speed: 0.87, gates: [[420, 530, 2, 120, 0.9], [860, 530, 2, 120, 0.9]], rows: [
      '...cccccc...',
      '..cwccccwcc.',
      '.cccc++cccc.',
      '.pppppppppp.',
      '..oNoNoNoN..',
      '...oNoNoN...',
      '....oNoN....',
      '.....oo.....'] },
    { name: 'دبدوب حلوى', speed: 0.89, gates: [[640, 530, 3, 200, 0.7]], rows: [
      '..oo....oo..',
      '.oooooooooo.',
      '.oowoooowoo.',
      '.oooo**oooo.',
      '..oookkooo..',
      '.oOOOOOOOOo.',
      '.oooo33oooo.',
      '..ooo..ooo..'] },
    { name: 'قلعة الحلوى', speed: 0.91, gates: [[640, 540, 2, 300, 0.55]], rows: [
      'p.p.p..p.p.p',
      'pppp....pppp',
      'pPPp.yy.pPPp',
      'pPPpyyyypPPp',
      'pppp#tt#pppp',
      'pp++pppp++pp',
      'pp..pppp..pp'] },
    // ------------------------------------------------------------ space
    { name: 'صاروخ', speed: 0.92, gates: [[380, 500, 2, 90, 1], [900, 500, 2, 90, 1]], rows: [
      '.....rr.....',
      '....rwwr....',
      '....wbbw....',
      '....wbbw....',
      '....wwww....',
      '...rwttwr...',
      '..rrw33wrr..',
      '....oyyo....',
      '.....oo.....'] },
    { name: 'زحل', speed: 0.94, gates: [[640, 540, 3, 280, 0.6]], rows: [
      '......oyyo......',
      '....oyyyyyyo....',
      'ww.oyyoyyoyyo.ww',
      '.wwwwwwwwwwwwww.',
      '...oyyoyyoyyo...',
      '....oyy++yyo....',
      '......oyyo......'] },
    { name: 'كائن فضائي', speed: 0.96, gates: [[640, 530, 2, 320, 0.8]], rows: [
      '..g........g..',
      '...g......g...',
      '..gggggggggg..',
      '.ggkkggggkkgg.',
      'gggkwggggkwggg',
      'gggggggggggggg',
      '.gg.gRRRRg.gg.',
      '.g..g3..3g..g.'] },
    { name: 'صحن طائر', speed: 0.97, gates: [[400, 480, 2, 120, 1.1], [880, 480, 2, 120, 1.1]], rows: [
      '......cccc......',
      '....cwwccwwc....',
      '..bbbbbbbbbbbb..',
      '.bBbyBbyBbyBbBb.',
      '..bbbbbbbbbbbb..',
      '....t..++..t....'] },
    { name: 'نجمة', speed: 0.99, gates: [[640, 560, 3, 340, 0.5]], rows: [
      '.......yy.......',
      '......yyyy......',
      'yyyyyyyYYyyyyyyy',
      '..yyyyyyyyyyyy..',
      '....yyy33yyy....',
      '...yyyy..yyyy...',
      '..yyy......yyy..',
      '.yy..........yy.'] },
    { name: 'القمر', speed: 1, gates: [[930, 300, 3, 60, 1.2]], rows: [
      '.....wwwww......',
      '...www#wwwww....',
      '..wwwwwwww......',
      '.ww#ww+ww.......',
      '.wwwwwww........',
      '.wwwww#ww.......',
      '..wwwwwwww......',
      '...wwwww#www....',
      '.....wwwww......'] },
    // ------------------------------------------------------------ the deep sea
    { name: 'سمكة', speed: 1, gates: [[640, 520, 2, 260, 0.9]], rows: [
      '.....ooooo.....',
      '...ooooOoooo..o',
      '.oookwoooOooooo',
      'oooooooooOoooo.',
      '.ooo33oooOooooo',
      '...ooooOoooo..o',
      '.....ooooo.....'] },
    { name: 'أخطبوط', speed: 1.02, gates: [[420, 540, 2, 100, 1], [860, 540, 3, 100, 1]], rows: [
      '....vvvvvv....',
      '..vvvvvvvvvv..',
      '.vvkwvvvvkwvv.',
      '.vvvvv++vvvvv.',
      '..vVvvVVvvVv..',
      '.vv.vv..vv.vv.',
      'v..v.t..t.v..v'] },
    { name: 'سلطعون', speed: 1.03, gates: [[640, 540, 3, 300, 0.7]], rows: [
      '.rr..........rr.',
      'r..r........r..r',
      '.rr..........rr.',
      '..r...k..k...r..',
      '...rrrrrrrrrr...',
      '..rrRrrrrrrRrr..',
      '..rrrrt33trrrr..',
      '...r.r.rr.r.r...'] },
    { name: 'حوت', speed: 1.04, gates: [[640, 520, 2, 330, 0.8]], rows: [
      '.........b..b...',
      '..........bb....',
      '...bbbbbbbbb....',
      '.bbbbbbbbbbbbb..',
      'bbkwbbbbbbbbbbbb',
      'bbbbbbbbbbbbbb.b',
      '.cccccc++cccccbb',
      '..cccccccccc....'] },
    { name: 'سلحفاة', speed: 1.05, gates: [[400, 500, 3, 120, 0.9], [880, 500, 2, 120, 0.9]], rows: [
      '.....gggggg.....',
      '...gGGgGGgGGg...',
      '..gGg#GGG#gGGg..',
      'kgggGGG33GGGggg.',
      'gwg.gGgGGgGg.gg.',
      '...gg......gg...'] },
    { name: 'صندوق الكنز', speed: 1.06, gates: [[400, 520, 3, 140, 0.8], [880, 520, 3, 140, 0.8]], rows: [
      '..nnnnnnnnnnnn..',
      '.nNyNNNNNNNNyNn.',
      '.nnnnnnnnnnnnnn.',
      '.yyyyyy##yyyyyy.',
      '.nnNnnnttnnnNnn.',
      '.nNn3nnnnnn3nNn.',
      '.nnnnnnnnnnnnnn.'] }
  ];
})(this);
