/* Balloon Blast — Water-Balloon Toss Arena data (arenas, 6 stages, power-ups, difficulties, skins). */
(function () {
  'use strict';

  var BBData = {
    COLS: 13, ROWS: 9, TILE: 64,
    EMPTY: 0, PILLAR: 1, CRATE: 2, JELLY: 3, PIPE: 4,
    ROUND_TIME: 30, TOSS_DIST: 3,
    SPAWNS: [[1, 1], [11, 1], [1, 7], [11, 7]],

    DIFFICULTIES: {
      easy: { id: 'easy', name: 'سهل', desc: 'حماية كاملة من بالونك ودرع فقاعة مجاني', fuse: 1.25, startShield: 1, selfMercy: true, botTier: 1, crateRate: 0.44 },
      normal: { id: 'normal', name: 'متوسط', desc: 'رمي سريع ومنافسة حماسية لمدة 30 ثانية', fuse: 1.1, startShield: 1, selfMercy: true, botTier: 3, crateRate: 0.50 },
      hero: { id: 'hero', name: 'بطل', desc: 'خصوم محترفون يرمون البالونات بدقة عالية', fuse: 0.95, startShield: 0, selfMercy: false, botTier: 5, crateRate: 0.55 }
    },

    POWERUPS: [
      { id: 'balloon', icon: '🎈', name: 'بالون إضافي', weight: 28, max: 5 },
      { id: 'range', icon: '💦', name: 'رشة عملاقة', weight: 26, max: 5 },
      { id: 'speed', icon: '👟', name: 'حذاء التيربو', weight: 18, max: 4 },
      { id: 'kick', icon: '🥊', name: 'رمية بعيدة', weight: 10, max: 1 },
      { id: 'shield', icon: '🫧', name: 'درع الفقاعة', weight: 11, max: 1 },
      { id: 'turtle', icon: '🐢', name: 'سلحفاة نفاثة', weight: 7, max: 1 }
    ],

    SKINS: [
      { id: 'ninja', name: 'نينجا الماء', desc: 'عصابة المحيط ورشاش أزرق نفاث', cost: 0, suit: '#1d8cf8', suitDk: '#0f5cad', visor: '#d8f3ff', band: '#ff3b5c', splash: '#22b8ff', splashHi: '#e6f9ff' },
      { id: 'shark', name: 'قرش الموج', desc: 'خوذة الزعنفة وتيار فيروزي', cost: 25, suit: '#00a896', suitDk: '#026c61', visor: '#d9fff8', band: '#00f5d4', splash: '#00d2b8', splashHi: '#e3fffb' },
      { id: 'neon', name: 'رائد النيون', desc: 'قناع السايبر ورشاش أرجواني مضيء', cost: 50, suit: '#8b3dff', suitDk: '#5218b5', visor: '#b8fff9', band: '#38f987', splash: '#d946ef', splashHi: '#fdf4ff' },
      { id: 'gold', name: 'بطل الذهب', desc: 'تاج الأبطال ونوافير ذهبية لامعة', cost: 80, suit: '#f59e0b', suitDk: '#b45309', visor: '#fffbeb', band: '#ef4444', splash: '#fbbf24', splashHi: '#fffef0' }
    ],

    ARENAS: {
      sand: { id: 'sand', name: 'قلعة الرمل', sky: ['#1cb5e0', '#0ea5e9'], rim: '#9a5b25', rimDk: '#693b14', floor: ['#fde68a', '#fcd34d'], pillar: '#fb7185', pillarHi: '#ffe4e6', pillarDk: '#be123c', crate: '#d97706', crateDk: '#92400e', crateHi: '#fde68a', pipe: '#06b6d4', pipeDk: '#0e7490' },
      soda: { id: 'soda', name: 'مصنع الصودا', sky: ['#38bdf8', '#6366f1'], rim: '#1e3a8a', rimDk: '#0f172a', floor: ['#e0f2fe', '#bae6fd'], pillar: '#64748b', pillarHi: '#f1f5f9', pillarDk: '#334155', crate: '#f97316', crateDk: '#c2410c', crateHi: '#ffedd5', pipe: '#22c55e', pipeDk: '#15803d' },
      soap: { id: 'soap', name: 'بركان الصابون', sky: ['#9333ea', '#ec4899'], rim: '#4c1d95', rimDk: '#2e1065', floor: ['#f3e8ff', '#e9d5ff'], pillar: '#7e22ce', pillarHi: '#f5d0fe', pillarDk: '#4c1d95', crate: '#ec4899', crateDk: '#9d174d', crateHi: '#fce7f3', pipe: '#eab308', pipeDk: '#a16207' }
    },

    WORLDS: [
      { id: 1, key: 'sand', name: 'قلعة الرمل', bossName: 'السلطعون المدرّع' },
      { id: 2, key: 'soda', name: 'مصنع الصودا', bossName: 'أخطبوط المدافع' },
      { id: 3, key: 'soap', name: 'بركان الصابون', bossName: 'إمبراطور الفقاعات' }
    ],

    // 6 snappy 30s stages: Stages 1-3 grant full self-splash immunity!
    STAGES: [
      { id: 's1', roundKey: 'stage-1', num: 1, world: 1, stage: 1, arena: 'sand', name: 'ساحل البالونات', time: 30, selfSafe: true, boss: null, botTier: 1,
        grid: ['#############', '#1...C.P.C.b#', '#2#.#C.C#.#.#', '#..C.....C..#', '#.#.#C.C#.#.#', '#..C..b..C..#', '#.#.#C.C#.#.#', '#b.C..P..C..#', '#############'] },
      { id: 's2', roundKey: 'stage-2', num: 2, world: 1, stage: 2, arena: 'soda', name: 'ساحة الصودا', time: 30, selfSafe: true, boss: null, botTier: 2,
        grid: ['#############', '#1...C...C.b#', '#2#C#.#C#.#.#', '#..C..b..C..#', '#P.#C...C#.P#', '#..C..b..C..#', '#.#.#C#.#C#.#', '#b..C...C..b#', '#############'] },
      { id: 's3', roundKey: 'stage-3', num: 3, world: 2, stage: 1, arena: 'soap', name: 'بركة الفقاعات', time: 30, selfSafe: true, boss: null, botTier: 2,
        grid: ['#############', '#1...CP..C.b#', '#2#.#C.C#.#.#', '#..C.b.b.C..#', '#.#.#...#.#.#', '#..C..b..C..#', '#.#C#.#.#C#.#', '#b..C.P.C..b#', '#############'] },
      { id: 's4', roundKey: 'stage-4', num: 4, world: 2, stage: 2, arena: 'sand', name: 'تحدي القلعة', time: 30, selfSafe: false, boss: null, botTier: 3,
        grid: ['#############', '#1...C...C.b#', '#2#.#C#C#.#.#', '#C..b...b..C#', '#P#C.....C#P#', '#C...b.b...C#', '#.#.#C#C#.#.#', '#b..C...C..b#', '#############'] },
      { id: 's5', roundKey: 'stage-5', num: 5, world: 3, stage: 1, arena: 'soda', name: 'أنابيب السرعة', time: 30, selfSafe: false, boss: null, botTier: 4,
        grid: ['#############', '#1...CP..C.b#', '#2#C#.#.#C#.#', '#..C.b.b.C..#', '#.#.#C.C#.#.#', '#..C.b.b.C..#', '#.#C#.#.#C#.#', '#b..C.P.C..b#', '#############'] },
      { id: 's6', roundKey: 'stage-6', num: 6, world: 3, stage: 2, arena: 'soap', name: 'زعيم الفقاعات', time: 45, selfSafe: true, botTier: 3,
        boss: { kind: 'king', name: 'إمبراطور الفقاعات', hp: 5, speed: 2.3, atkCd: 2.8 },
        grid: ['#############', '#1...CP..C.b#', '#2#.#...#.#.#', '#..C.....C..#', '#.#...B...#.#', '#..C.....C..#', '#.#.#...#.#.#', '#b..C.P.C...#', '#############'] }
    ],

    skinById: function (id) {
      for (var i = 0; i < BBData.SKINS.length; i++) if (BBData.SKINS[i].id === id) return BBData.SKINS[i];
      return BBData.SKINS[0];
    },
    arenaById: function (id) { return BBData.ARENAS[id] || BBData.ARENAS.sand; },
    diffById: function (id) { return BBData.DIFFICULTIES[id] || BBData.DIFFICULTIES.easy; },
    stageById: function (id) {
      for (var i = 0; i < BBData.STAGES.length; i++) if (BBData.STAGES[i].id === id) return BBData.STAGES[i];
      return BBData.STAGES[0];
    },
    stageByNum: function (n) {
      var idx = Math.max(0, Math.min(BBData.STAGES.length - 1, ((n | 0) || 1) - 1));
      return BBData.STAGES[idx];
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BBData;
  if (typeof window !== 'undefined') window.BBData = BBData;
  globalThis.BBData = BBData;
})();
