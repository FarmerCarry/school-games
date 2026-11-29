/* Wacky Soccer — static data: teams, wacky modifiers, shop items, cups. */
(function () {
  'use strict';
  var WS = window.WS = window.WS || {};

  // pattern: 'solid' | 'vstripes' | 'hband' | 'halves' | 'sash' | 'hoops'
  // emblem: drawn in code (see art.js drawEmblem)
  // players: two looks per team {skin, hair, hairColor}
  function pl(s, h, hc, n) { return { skin: s, hair: h, hc: hc, num: n }; }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return list[0]; }
  function item(r) { return { id: r[0], name: r[1], price: r[2] }; }
  WS.TEAMS = [
    ['pancake', 'نادي الفطائر', '#ffb627', '#8b4a1c', '#8b4a1c', '#ffb627', '#3b2413', 'hband', 'stack', ['#ffb627', '#8b4a1c', '#ffe7a8'], 0,
      [pl('#f2c08f', 'spiky', '#6b3b1f', 7), pl('#8d5a3b', 'afro', '#241611', 10)]],
    ['melon', 'صواريخ البطيخ', '#2fbf4a', '#ff4d6d', '#16692a', '#ff4d6d', '#222222', 'vstripes', 'melon', ['#2fbf4a', '#ff4d6d', '#ffffff'], 0,
      [pl('#c98b5e', 'bowl', '#1d1d1d', 9), pl('#f6d3b0', 'pony', '#e0a526', 4)]],
    ['penguin', 'بطاريق الثلج', '#eaf6ff', '#1f6fe0', '#1f6fe0', '#eaf6ff', '#1a2a55', 'sash', 'flake', ['#1f6fe0', '#eaf6ff', '#8fd3ff'], 0,
      [pl('#e8b88f', 'curly', '#3a2a20', 1), pl('#6e4630', 'band', '#1f6fe0', 5)]],
    ['banana', 'نمور الموز', '#ffe14d', '#262626', '#262626', '#ffe14d', '#262626', 'hoops', 'bolt', ['#ffe14d', '#262626', '#ff9f1c'], 80,
      [pl('#f0c7a0', 'mohawk', '#ff7b00', 11), pl('#a8714c', 'spiky', '#1d1d1d', 3)]],
    ['dino', 'ديناصورات الجيلي', '#9b5de5', '#b8f25a', '#5a2d9c', '#b8f25a', '#2d1650', 'halves', 'spikes', ['#9b5de5', '#b8f25a', '#ffffff'], 120,
      [pl('#d9a47a', 'afro', '#5a2d9c', 8), pl('#f7d7bd', 'bowl', '#b85c1e', 6)]],
    ['pizza', 'إعصار البيتزا', '#ff4b2b', '#fff3d6', '#fff3d6', '#ff4b2b', '#5a1a10', 'vstripes', 'slice', ['#ff4b2b', '#fff3d6', '#2fbf4a'], 160,
      [pl('#b87a52', 'curly', '#1d1d1d', 2), pl('#f3c9a6', 'spiky', '#d93a1c', 99)]],
    ['spacecat', 'قطط الفضاء', '#24338f', '#ff5fc8', '#15204f', '#ff5fc8', '#0e1433', 'sash', 'moon', ['#15204f', '#ff5fc8', '#ffe14d'], 220,
      [pl('#e2ae83', 'ears', '#ff5fc8', 12), pl('#7a4c33', 'ears', '#ffe14d', 21)]],
    ['ninja', 'سناجب النينجا', '#3a3f4a', '#ff8a1f', '#23262d', '#ff8a1f', '#111111', 'hband', 'acorn', ['#3a3f4a', '#ff8a1f', '#ffd9a8'], 300,
      [pl('#c2865c', 'band', '#ff8a1f', 17), pl('#f0cfae', 'band', '#ff8a1f', 23)]],
    ['golden', 'النجوم الذهبية', '#ffd23f', '#fff6c9', '#e0a800', '#fff6c9', '#8a6400', 'solid', 'star', ['#ffd23f', '#e0a800', '#fff6c9'], -1,
      [pl('#e9b98c', 'crown', '#ffd23f', 1), pl('#91603f', 'crown', '#ffd23f', 1)], true]
  ].map(function (r) {
    var t = { id: r[0], name: r[1], shirt: r[2], shirt2: r[3], shorts: r[4], socks: r[5], boots: r[6], pattern: r[7], emblem: r[8], flag: r[9], cost: r[10], players: r[11] };
    if (r[12]) t.secret = true;
    return t;
  });
  WS.teamById = function (id) { return byId(WS.TEAMS, id); };

  // Wacky modifiers. apply(P) mutates the physics params.
  WS.MODS = [
    ['normal', 'مباراة عادية', 'كرة عادية... حتى الآن!', '#3ddc84', 'ball', function () {}],
    ['giant', 'كرة عملاقة!', 'الكرة صارت ضخمة جدًا', '#ff7a1a', 'bigball', function (P) { P.ballR *= 2.2; P.ballMass *= 1.6; }],
    ['tiny', 'كرة صغيرة!', 'كرة صغيرة وسريعة... ركّز!', '#4fc3f7', 'tinyball', function (P) { P.ballR *= 0.55; P.ballMass *= 0.7; }],
    ['beach', 'كرة الشاطئ!', 'خفيفة وتطير ببطء في الهواء', '#ff5fc8', 'beach', function (P) { P.ballR *= 1.6; P.ballMass *= 0.35; P.ballGrav = 0.35; P.ballDrag = 0.6; P.ballRest = 0.85; P.ballSkin = 'beach'; }],
    ['moon', 'جاذبية القمر!', 'قفزات عالية جدًا... كأننا على القمر', '#b39ddb', 'moon', function (P) { P.grav *= 0.42; P.jumpMul = 0.74; P.sky = 'space'; }],
    ['ice', 'ملعب جليدي!', 'انتبه... كل شيء ينزلق!', '#8fe3ff', 'ice', function (P) { P.groundFric = 0.03; P.ballRoll = 0.02; P.ice = true; }],
    ['wind', 'رياح قوية!', 'الريح تدفع الكرة يمينًا ويسارًا', '#9be15d', 'wind', function (P) { P.wind = true; }],
    ['bouncy', 'مرمى نطّاط!', 'العارضة صارت مثل الترامبولين', '#ff4d6d', 'spring', function (P) { P.goalRest = 1.35; P.ballRest = Math.max(P.ballRest, 0.9); P.bouncy = true; }],
    ['tinyp', 'لاعبون صغار!', 'الفرق كلها صارت بحجم الفأر', '#ffd23f', 'tinyp', function (P) { P.pScale = 0.66; }],
    ['giantp', 'لاعبون عمالقة!', 'عمالقة يلعبون الكرة!', '#ff9f1c', 'giantp', function (P) { P.pScale = 1.32; }],
    ['two', 'كرتان!', 'ضعف الكرات... ضعف الفوضى', '#3ddc84', 'two', function (P) { P.ballCount = 2; }],
    ['bowling', 'كرة البولينغ!', 'ثقيلة جدًا... اركلها بقوة!', '#7e57c2', 'bowling', function (P) { P.ballMass *= 4; P.ballRest = 0.25; P.ballR *= 1.05; P.ballSkin = 'bowling'; P.kickMul = 0.7; }],
    ['heads', 'رؤوس كبيرة!', 'رؤوس ضخمة للضربات الرأسية', '#ff7eb3', 'head', function (P) { P.headMul = 1.85; }],
    ['legs', 'أرجل طويلة!', 'أرجل مثل المعكرونة!', '#00c2a8', 'legs', function (P) { P.legMul = 1.5; }]
  ].map(function (r) { return { id: r[0], name: r[1], desc: r[2], color: r[3], icon: r[4], apply: r[5] }; });
  WS.modById = function (id) { return byId(WS.MODS, id); };

  // Shop: balls and hats. price 0 = owned from the start.
  WS.BALLS = [
    ['classic', 'الكلاسيكية', 0], ['stripes', 'المخططة', 40], ['melon', 'البطيخة', 70], ['smiley', 'المبتسمة', 90],
    ['donut', 'الدونات', 120], ['planet', 'الكوكب', 150], ['fire', 'النارية', 220], ['rainbow', 'قوس قزح', 300]
  ].map(item);
  WS.HATS = [
    ['none', 'بدون', 0], ['cap', 'قبعة رياضية', 40], ['party', 'قبعة الحفلة', 60], ['chef', 'قبعة الطاهي', 80],
    ['propeller', 'قبعة المروحة', 100], ['viking', 'خوذة الفايكنج', 130], ['tophat', 'القبعة الطويلة', 160], ['crown', 'التاج', 250]
  ].map(item);

  // CPU kick power (1 = a human's kick) for a CPU of this skill. Used by kickoff() in game.js and balance-sim.js.
  WS.cpuPower = function (skill) { return 0.6 + 0.4 * skill; };

  // AI skill 0..1 for quick matches and cup rounds. The CPU also adapts to how you play (ai.js):
  // it stops going easy on a team that just stands there and, from skill 0.4 up, plays sharper
  // against button-mashing. Measured with balance-sim.js (120 seeded matches per cell, see
  // BALANCE.md): never pressing wins 15% on Easy; mashing wins 76% / 44% / 19% and pressing when
  // the ball reaches your foot 77-81% / 43% / 11-13% on Easy / Normal / Hard.
  WS.DIFFS = [
    ['easy', 'سهل', 0.2, 10, '#3ddc84'], ['normal', 'عادي', 0.55, 20, '#ffd23f'], ['hard', 'صعب', 0.85, 35, '#ff5a5f']
  ].map(function (r) { return { id: r[0], name: r[1], skill: r[2], reward: r[3], color: r[4] }; });

  // No cup round is above Hard (0.85). The mash rule tops out at 0.95, so above Hard it barely
  // sharpens the CPU: in a 0.9 gold final mashing beat pressing when the ball arrives (the kid
  // bot) by 15 points, and by 12 on holdout seeds (BALANCE.md). The gold final is as strong as Hard.
  WS.CUPS = [
    ['bronze', 'الكأس البرونزية', '#d98a4a', '#8a4f22', [0.1, 0.25, 0.42, 0.58], 100],
    ['silver', 'الكأس الفضية', '#cfd8e6', '#6f7d93', [0.45, 0.58, 0.7, 0.78], 200],
    ['gold', 'الكأس الذهبية', '#ffd23f', '#b8860b', [0.7, 0.78, 0.85, 0.85], 400]
  ].map(function (r) { return { id: r[0], name: r[1], color: r[2], dark: r[3], skills: r[4], reward: r[5] }; });
  WS.CUP_ROUNDS = ['المباراة الأولى', 'ربع النهائي', 'نصف النهائي', 'النهائي'];

  WS.WIN_GOALS = 5;       // quick match / 2 players
  WS.CUP_GOALS = 3;       // each cup match (keeps a cup run short)
})();
