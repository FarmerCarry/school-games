/* Critter Mart (سوق الحيوانات) — 30-Second Critter Diner Rush data definitions.
 * Pure plain data: snacks, critters, stages, upgrades, decorations, and chef hats. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.CM = root.CM || {};
    for (var k in api) root.CM[k] = api[k];
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 1280, H = 720;
  var STAGE_TIME = 30;
  var SAVE_VERSION = 2;

  // 5 huge, unmistakable diner snacks (keys 1-5, click/tap, or drag!)
  var SNACKS = [
    { id: 'apple',      name: 'تفاحة',    emoji: '🍎', key: '1', price: 12, color: '#ff5252', bg: '#ffe3e3', stage: 1 },
    { id: 'milk',       name: 'حليب',     emoji: '🥛', key: '2', price: 14, color: '#3b9eff', bg: '#e1f2ff', stage: 1 },
    { id: 'cupcake',    name: 'كب كيك',   emoji: '🧁', key: '3', price: 16, color: '#ff6eb4', bg: '#ffe3f2', stage: 1 },
    { id: 'pizza',      name: 'بيتزا',    emoji: '🍕', key: '4', price: 20, color: '#ff9f1c', bg: '#fff0d6', stage: 2 },
    { id: 'strawberry', name: 'فراولة',   emoji: '🍓', key: '5', price: 24, color: '#ff3b6b', bg: '#ffdce6', stage: 3 }
  ];

  // Adorable cartoon diner guests (all drawn in art.js with thick outlines!)
  var CRITTERS = [
    { sp: 'bunny', name: 'أرنوب',  bow: '#ff5d8f' },
    { sp: 'cat',   name: 'قطقوط',  color: '#ffa94d' },
    { sp: 'panda', name: 'باندا',  color: '#ffffff' },
    { sp: 'fox',   name: 'ثعلوب',  color: '#ff8a3d' },
    { sp: 'bear',  name: 'دبدوب',  color: '#b27a4c' },
    { sp: 'duck',  name: 'بطوط',   color: '#ffe14d' },
    { sp: 'pig',   name: 'وردي',   color: '#ffb6c8' },
    { sp: 'sheep', name: 'صوفي',   color: '#fffdf5' }
  ];

  var STAGES = [
    { stage: 1, time: 30, goal: 6,  seats: 3, snacks: 3, vipEvery: 5, label: 'المرحلة 1: افتتاح المقهى!' },
    { stage: 2, time: 30, goal: 8,  seats: 3, snacks: 4, vipEvery: 4, label: 'المرحلة 2: بيتزا طازجة! 🍕' },
    { stage: 3, time: 30, goal: 10, seats: 4, snacks: 5, vipEvery: 4, label: 'المرحلة 3: حفلة الفراولة! 🍓' },
    { stage: 4, time: 30, goal: 11, seats: 4, snacks: 5, vipEvery: 4, label: 'المرحلة 4: ساعة الذروة! ⚡' },
    { stage: 5, time: 30, goal: 12, seats: 4, snacks: 5, vipEvery: 3, label: 'المرحلة 5: مهرجان الحيوانات! 🎉' },
    { stage: 6, time: 30, goal: 14, seats: 4, snacks: 5, vipEvery: 3, label: 'المرحلة 6: شيف المدينة الذهبي! 🏆' }
  ];

  function stageSpec(n) {
    var s = Math.max(1, n | 0);
    if (s <= STAGES.length) return STAGES[s - 1];
    return {
      stage: s,
      time: STAGE_TIME,
      goal: Math.min(20, 13 + (s - 5)),
      seats: 4,
      snacks: 5,
      vipEvery: 3,
      label: 'المرحلة ' + s + ': تحدّي الشيف الخارق! ⭐'
    };
  }

  // Cozy diner upgrades bought with earned coins
  var UPGRADES = [
    { id: 'patience', name: 'كراسي مريحة',   desc: 'الزبائن ينتظرون وقتًا أطول',    icon: '🛋️', costs: [40, 100, 220, 420] },
    { id: 'tips',     name: 'طبق ذهبي',      desc: 'عملات إضافية +25% لكل طلب',    icon: '🪙', costs: [50, 130, 280, 520] },
    { id: 'fever',    name: 'جرس الحماس',    desc: 'حمّى الكومبو تدوم وقتًا أطول',  icon: '🔥', costs: [60, 160, 320, 600] },
    { id: 'helper',   name: 'كاشير مساعد',   desc: 'يربح عملات تلقائيًا أثناء اللعب والغياب', icon: '🐱', costs: [90, 220, 450, 850] }
  ];

  // Visual diner decorations rendered live inside the sunny cafe!
  var DECORS = [
    { id: 'plants',   name: 'نباتات الزينة',    icon: '🌿', cost: 45,  bonus: 2 },
    { id: 'balloons', name: 'قوس البالونات',    icon: '🎈', cost: 110, bonus: 4 },
    { id: 'lights',   name: 'أضواء الحفلة',     icon: '✨', cost: 200, bonus: 6 },
    { id: 'statue',   name: 'الراكون الذهبي',   icon: '🏆', cost: 360, bonus: 10 }
  ];

  // Wearable Raccoon Chef hats (unlocked by highest reached stage, saved in meta)
  var HATS = [
    { id: 'none',   name: 'بلا قبعة', lvl: 1 },
    { id: 'cap',    name: 'كاب',      lvl: 2 },
    { id: 'flower', name: 'وردة',     lvl: 3 },
    { id: 'chef',   name: 'طاهٍ',     lvl: 4 },
    { id: 'straw',  name: 'قش',       lvl: 5 },
    { id: 'party',  name: 'حفلة',     lvl: 6 },
    { id: 'crown',  name: 'تاج',      lvl: 7 }
  ];

  // Layout geometry shared by engine & renderer (1280x720 fixed single screen!)
  function seatLayout(n) {
    if (n <= 3) {
      return [
        { x: 310, y: 374 },
        { x: 640, y: 374 },
        { x: 970, y: 374 }
      ];
    }
    return [
      { x: 228, y: 374 },
      { x: 502, y: 374 },
      { x: 778, y: 374 },
      { x: 1052, y: 374 }
    ];
  }

  function trayLayout(n) {
    var count = Math.max(3, Math.min(SNACKS.length, n | 0));
    var w = 172, h = 132, gap = 24;
    var total = count * w + (count - 1) * gap;
    var startX = (W - total) * 0.5;
    var y = 556;
    var out = [];
    for (var i = 0; i < count; i++) {
      out.push({
        idx: i,
        snack: SNACKS[i],
        x: startX + i * (w + gap),
        y: y,
        w: w,
        h: h,
        cx: startX + i * (w + gap) + w * 0.5,
        cy: y + h * 0.5
      });
    }
    return out;
  }

  return {
    W: W,
    H: H,
    STAGE_TIME: STAGE_TIME,
    SAVE_VERSION: SAVE_VERSION,
    SNACKS: SNACKS,
    CRITTERS: CRITTERS,
    STAGES: STAGES,
    stageSpec: stageSpec,
    UPGRADES: UPGRADES,
    DECORS: DECORS,
    HATS: HATS,
    seatLayout: seatLayout,
    trayLayout: trayLayout
  };
});
