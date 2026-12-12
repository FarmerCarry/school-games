/* هجوم الروبوتات — Pure game data (arenas, upgrades, wind-up bots, King Robot, skins). */
(function () {
  'use strict';

  var RSData = {
    W: 1920, H: 1152, PAD: 56, VIEW_W: 1280, VIEW_H: 720,
    ROUND_SEC: 75, BOSS_AT: 55, MAGNET_BASE: 240,

    difficulties: [
      { id: 'easy', name: 'سهل', hearts: 6, botSpeedMul: 0.80, botHpMul: 0.78, spawnMul: 0.82, magnetBase: 265, shieldCd: 1.35, bossHpMul: 0.76, bossPhases: 1 },
      { id: 'normal', name: 'متوسط', hearts: 5, botSpeedMul: 1.00, botHpMul: 1.00, spawnMul: 1.00, magnetBase: 240, shieldCd: 1.55, bossHpMul: 1.00, bossPhases: 1 },
      { id: 'hero', name: 'بطل', hearts: 3, botSpeedMul: 1.16, botHpMul: 1.18, spawnMul: 1.20, magnetBase: 240, shieldCd: 1.80, bossHpMul: 1.25, bossPhases: 2 }
    ],

    arenas: [
      {
        id: 'spark', index: 0, name: 'مصنع الشرار', desc: 'أحزمة تسريع وملفات صعق كهربائية',
        bg: '#1c2b48', plate: '#25395e', grid: '#314c7a', border: '#28e7ff', accent: '#ffe14a', icon: '⚡',
        boosts: [{ x: 520, y: 350, w: 270, h: 72, vx: 230, vy: 0 }, { x: 1130, y: 730, w: 270, h: 72, vx: -230, vy: 0 }],
        coils: [{ x: 440, y: 790, r: 28 }, { x: 1490, y: 380, r: 28 }, { x: 440, y: 500, r: 28 }, { x: 1490, y: 760, r: 28 }],
        vents: [], warps: [], bumpers: []
      },
      {
        id: 'magma', index: 1, name: 'حفرة الحمم', desc: 'ينابيع لهب تحرق الروبوتات القريبة',
        bg: '#341a24', plate: '#472332', grid: '#5e3042', border: '#ff7b3a', accent: '#ffd23f', icon: '🔥',
        boosts: [], coils: [],
        vents: [{ x: 480, y: 360, r: 64 }, { x: 1440, y: 360, r: 64 }, { x: 480, y: 820, r: 64 }, { x: 1440, y: 820, r: 64 }, { x: 960, y: 270, r: 64 }, { x: 960, y: 890, r: 64 }],
        warps: [], bumpers: []
      },
      {
        id: 'orbit', index: 2, name: 'محطة الفضاء', desc: 'منصات انتقال فوري وحواجز ليزر مرتدة',
        bg: '#201b4a', plate: '#2b2563', grid: '#3e3685', border: '#ff52b8', accent: '#3df5ff', icon: '✦',
        boosts: [], coils: [], vents: [],
        warps: [{ x: 350, y: 576, r: 44, to: 1 }, { x: 1570, y: 576, r: 44, to: 0 }],
        bumpers: [{ x: 640, y: 340, r: 34 }, { x: 1280, y: 340, r: 34 }, { x: 640, y: 830, r: 34 }, { x: 1280, y: 830, r: 34 }]
      }
    ],

    // 0: Auto Foam Blaster, 1: SAW, 2: MISSILES, 3: ZAP, 4: DUCK TORNADO
    upgrades: [
      { kind: 0, id: 'foam', icon: '🫧', name: 'مدفع الفوم', desc: 'طلقات فوم أسرع ومزدوجة!', popup: 'مدفع الفوم!', evoPopup: 'فوم خارق!', color: '#28e7ff', cd: [0.24, 0.20, 0.17, 0.15, 0.13], dmg: [15, 19, 24, 29, 35], shots: [1, 2, 3, 3, 4], pierce: [1, 1, 2, 2, 3] },
      { kind: 1, id: 'saw', icon: '⚙️', name: 'درع المناشير', desc: 'مناشير دوّارة تفرم الآليين!', popup: 'درع المناشير!', evoPopup: 'مناشير عملاقة!', color: '#ffe14a', count: [2, 3, 4, 5, 6], dmg: [20, 26, 33, 40, 48], orbit: 92 },
      { kind: 2, id: 'missiles', icon: '🚀', name: 'صواريخ ذكية', desc: 'صواريخ تتبع الأعداء وتنفجر!', popup: 'صواريخ ذكية!', evoPopup: 'وابل الصواريخ!', color: '#ff6b35', cd: [1.22, 1.02, 0.86, 0.72, 0.60], dmg: [38, 48, 60, 74, 90], count: [1, 2, 2, 3, 4], blast: 102 },
      { kind: 3, id: 'zap', icon: '⚡', name: 'عاصفة البرق', desc: 'صواعق تقفز بين الروبوتات!', popup: 'عاصفة البرق!', evoPopup: 'برق صاعق!', color: '#c266ff', cd: [1.30, 1.10, 0.92, 0.78, 0.66], dmg: [32, 42, 52, 64, 78], chains: [3, 4, 5, 6, 7], range: 460 },
      { kind: 4, id: 'duck', icon: '🦆', name: 'إعصار البط', desc: 'إعصار بطّات يطرد الآليين!', popup: 'إعصار البط!', evoPopup: 'إعصار بط خارق!', color: '#3ddc84', cd: [2.4, 2.05, 1.75, 1.5, 1.25], dmg: [26, 34, 44, 55, 68], count: [2, 3, 4, 5, 6], radius: 135, pullBonus: [45, 95, 150, 210, 280] }
    ],

    enemies: [
      { kind: 0, id: 'windup', name: 'روبوت زنبركي', hp: 16, speed: 122, r: 20, xp: 3, bolts: 2, score: 15, shield: 0 },
      { kind: 1, id: 'sparkbug', name: 'شرارة آلية', hp: 11, speed: 168, r: 15, xp: 2, bolts: 1, score: 12, shield: 0 },
      { kind: 2, id: 'ram', name: 'كبش نفاث', hp: 40, speed: 114, chargeSpeed: 390, r: 24, xp: 5, bolts: 3, score: 30, shield: 0 },
      { kind: 3, id: 'drone', name: 'طائرة ليزر', hp: 32, speed: 116, r: 22, xp: 5, bolts: 3, score: 30, shield: 0 },
      { kind: 4, id: 'crusher', name: 'محطّم مدرع', hp: 78, speed: 94, r: 30, xp: 7, bolts: 4, score: 50, shield: 36 },
      { kind: 5, id: 'king', name: 'الملك الآلي', hp: 1180, speed: 112, r: 58, xp: 30, bolts: 30, score: 500, shield: 0 }
    ],

    waves: [
      { id: 1, start: 0, end: 18, title: 'الروبوتات الزنبركية قادمة!', interval: 0.85, weights: [8, 3, 0, 0, 0] },
      { id: 2, start: 18, end: 38, title: 'الكباش والطائرات!', interval: 0.60, weights: [4, 2, 3, 3, 0] },
      { id: 3, start: 38, end: 55, title: 'المحطّمات المدرعة!', interval: 0.48, weights: [3, 2, 3, 3, 3] }
    ],

    skins: [
      { id: 'blue', index: 0, name: 'المدرع الأزرق', cost: 0, body: '#2596ff', dark: '#1254a1', trim: '#70e4ff', visor: '#ffe14a' },
      { id: 'dragon', index: 1, name: 'التنين الناري', cost: 50, body: '#ff4d2e', dark: '#9e1f11', trim: '#ffb627', visor: '#fff275' },
      { id: 'neon', index: 2, name: 'شبح النيون', cost: 110, body: '#8c3bff', dark: '#4a1896', trim: '#2cf5ff', visor: '#ff47b6' },
      { id: 'gold', index: 3, name: 'العملاق الذهبي', cost: 180, body: '#f5b700', dark: '#996900', trim: '#fff099', visor: '#28f0ff' },
      { id: 'shark', index: 4, name: 'قرش الفضاء', cost: 260, body: '#1ec8a5', dark: '#0d6e5b', trim: '#a8fff0', visor: '#ff526f' }
    ]
  };
  // Backwards-compatible alias for any inspector reading pods
  RSData.pods = RSData.upgrades;

  globalThis.RSData = RSData;
  if (typeof window !== 'undefined') window.RSData = RSData;
  if (typeof module !== 'undefined' && module.exports) module.exports = RSData;
})();
