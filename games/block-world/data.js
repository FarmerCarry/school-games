/* Block World — Vertical Mine Drop & Blast (عالم المكعبات)
 * Pure constants, 15x40 vertical strata definitions, upgrade tiers, DDA scaling, and save schema.
 * Runs identically in browser and Node unit tests (zero DOM, zero Kit calls). */
(function (root) {
  'use strict';

  var TS = 52; // Big chunky 52px voxel tiles — 15*52 = 780px centered shaft inside 1280x720!
  var W = 15;
  var H = 40;
  var SAVE_VERSION = 3;

  var T = {
    AIR: 0,
    GRASS: 1,
    DIRT: 2,
    SANDSTONE: 3,
    STONE: 4,
    COAL: 5,
    GOLD: 6,
    CRYSTAL_BLK: 7,
    RUBY: 8,
    DIAMOND: 9,
    OBSIDIAN: 10,
    TNT_BARREL: 11,
    BRICK: 12,
    BEDROCK: 13
  };

  // Block properties: hp (base drill seconds at drillPower=1), gems (drop value), solid, palette.
  var BLOCKS = {};
  BLOCKS[T.AIR]         = { id: 0,  name: 'هواء',     solid: false, hp: 0,    gems: 0,  col: null };
  BLOCKS[T.GRASS]       = { id: 1,  name: 'عشب',      solid: true,  hp: 0.14, gems: 2,  col: '#8a5a36', top: '#4fd957', hi: '#82f57a', lo: '#6b4225' };
  BLOCKS[T.DIRT]        = { id: 2,  name: 'تراب',     solid: true,  hp: 0.13, gems: 1,  col: '#8f5d38', hi: '#b0784e', lo: '#693f22' };
  BLOCKS[T.SANDSTONE]   = { id: 3,  name: 'رمل ذهبي', solid: true,  hp: 0.18, gems: 3,  col: '#c4833d', hi: '#e3a75d', lo: '#8f5920' };
  BLOCKS[T.STONE]       = { id: 4,  name: 'صخر',      solid: true,  hp: 0.23, gems: 3,  col: '#586280', hi: '#7884ab', lo: '#3d445c' };
  BLOCKS[T.COAL]        = { id: 5,  name: 'فحم',      solid: true,  hp: 0.19, gems: 6,  col: '#4a526e', hi: '#677294', lo: '#2e3447', ore: '#222738', shine: '#687494' };
  BLOCKS[T.GOLD]        = { id: 6,  name: 'ذهب',      solid: true,  hp: 0.22, gems: 14, col: '#696278', hi: '#88809c', lo: '#484257', ore: '#ffd438', shine: '#fff7ad' };
  BLOCKS[T.CRYSTAL_BLK] = { id: 7,  name: 'كريستال',  solid: true,  hp: 0.22, gems: 18, col: '#24c2d9', hi: '#7df6ff', lo: '#127d94', ore: '#aefaff', shine: '#ffffff' };
  BLOCKS[T.RUBY]        = { id: 8,  name: 'ياقوت',    solid: true,  hp: 0.26, gems: 26, col: '#4e426e', hi: '#6a5b94', lo: '#33294d', ore: '#ff3b73', shine: '#ffc2d4' };
  BLOCKS[T.DIAMOND]     = { id: 9,  name: 'ألماس',    solid: true,  hp: 0.30, gems: 38, col: '#3a4b73', hi: '#546b9e', lo: '#232f4d', ore: '#38f6ee', shine: '#dbffff' };
  BLOCKS[T.OBSIDIAN]    = { id: 10, name: 'حمم صلبة', solid: true,  hp: 0.42, gems: 22, col: '#3b2147', hi: '#5a356b', lo: '#23112b', ore: '#ff7b38', shine: '#ffe099' };
  BLOCKS[T.TNT_BARREL]  = { id: 11, name: 'TNT',      solid: true,  hp: 0.08, gems: 5,  col: '#e63946', hi: '#ff6b78', lo: '#a61c28', tnt: true };
  BLOCKS[T.BRICK]       = { id: 12, name: 'طوب ذهبي', solid: true,  hp: 0.24, gems: 10, col: '#cf8b2c', hi: '#f5b853', lo: '#8c5612' };
  BLOCKS[T.BEDROCK]     = { id: 13, name: 'جدار صلب', solid: true,  hp: 999,  gems: 0,  col: '#1d1c33', hi: '#302e52', lo: '#111021', unbreakable: true };

  // 5 colorful subterranean strata from surface down to the Glowing Treasure Vault!
  var STRATA = [
    { id: 0, name: 'العشب والتراب', y0: 4,  y1: 10, col: '#4fd957', bg: '#2e2024', brick: '#3d2a30', dark: '#211519', speck: 'rgba(255,220,150,0.10)' },
    { id: 1, name: 'طبقة الذهب',    y0: 11, y1: 18, col: '#ffd438', bg: '#30241c', brick: '#423124', dark: '#211811', speck: 'rgba(255,212,56,0.14)' },
    { id: 2, name: 'كهف الكريستال', y0: 19, y1: 26, col: '#38f6ee', bg: '#182447', brick: '#223361', dark: '#101833', speck: 'rgba(96,245,255,0.15)' },
    { id: 3, name: 'أعماق الألماس', y0: 27, y1: 33, col: '#ff5286', bg: '#25173d', brick: '#362157', dark: '#180d2b', speck: 'rgba(255,110,165,0.15)' },
    { id: 4, name: 'خزنة الكنز',    y0: 34, y1: 39, col: '#ff9233', bg: '#331526', brick: '#4a1d35', dark: '#210b17', speck: 'rgba(255,190,80,0.18)' }
  ];

  // 4 tactile upgrades shown directly on the Victory Card after cracking open a chest!
  var UPGRADES = [
    { id: 'tnt',     name: 'قنبلة عملاقة', icon: '💣', desc: 'انفجار أوسع + شحن أسرع', max: 4, costs: [0, 75, 180, 360] },
    { id: 'drill',   name: 'حفّار خارق',   icon: '⛏️', desc: 'حفر أسرع عبر الصخور',    max: 4, costs: [0, 65, 160, 340] },
    { id: 'magnet',  name: 'مغناطيس الكنز', icon: '🧲', desc: 'جذب أوسع + جواهر أكثر',  max: 4, costs: [0, 60, 150, 320] },
    { id: 'jetpack', name: 'نفاثة صاروخية', icon: '🚀', desc: 'حركة وطيران أسرع',       max: 4, costs: [0, 70, 170, 350] }
  ];

  // Creative / Build Sandbox quick-place palette (4 colorful blocks)
  var SANDBOX_PALETTE = [
    { id: T.DIRT, name: 'تراب' },
    { id: T.BRICK, name: 'طوب ذهبي' },
    { id: T.CRYSTAL_BLK, name: 'كريستال' },
    { id: T.TNT_BARREL, name: 'TNT' }
  ];

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function stratumForY(y) {
    for (var i = STRATA.length - 1; i >= 0; i--) {
      if (y >= STRATA[i].y0) return STRATA[i];
    }
    return STRATA[0];
  }

  function freshSave() {
    return {
      v: SAVE_VERSION,
      gems: 0,
      bestScore: 0,
      bestTime: 0,
      wins: 0,
      bestStage: 1,
      totalStars: 0,
      runs: 0,
      freeMode: false,
      ts: 0,
      upgrades: { tnt: 1, drill: 1, magnet: 1, jetpack: 1 }
    };
  }

  function loadSave(raw) {
    var base = freshSave();
    if (!raw || typeof raw !== 'object') return base;
    // Carry over gems, stars, wins, and upgrades cleanly from older v1/v2 saves too!
    if (typeof raw.gems === 'number' && isFinite(raw.gems) && raw.gems > 0) base.gems = Math.min(999999999, Math.max(0, raw.gems | 0));
    if (typeof raw.bestScore === 'number' && isFinite(raw.bestScore) && raw.bestScore > 0) base.bestScore = Math.max(0, raw.bestScore | 0);
    if (typeof raw.bestTime === 'number' && isFinite(raw.bestTime) && raw.bestTime > 0) base.bestTime = raw.bestTime;
    if (typeof raw.wins === 'number' && isFinite(raw.wins) && raw.wins > 0) base.wins = Math.max(0, raw.wins | 0);
    if (typeof raw.totalStars === 'number' && isFinite(raw.totalStars) && raw.totalStars > 0) base.totalStars = Math.min(9999, Math.max(0, raw.totalStars | 0));
    if (typeof raw.runs === 'number' && isFinite(raw.runs) && raw.runs > 0) base.runs = Math.max(0, raw.runs | 0);
    if (typeof raw.bestStage === 'number' && isFinite(raw.bestStage) && raw.bestStage >= 1) base.bestStage = clamp(raw.bestStage | 0, 1, 99);
    if (typeof raw.ts === 'number' && isFinite(raw.ts) && raw.ts > 0) base.ts = raw.ts;
    base.freeMode = false; // Always boot fresh into Vertical Mine Shaft 1 (Creative is 1-click pill on HUD)
    if (raw.upgrades && typeof raw.upgrades === 'object') {
      for (var i = 0; i < UPGRADES.length; i++) {
        var u = UPGRADES[i];
        base.upgrades[u.id] = clamp((raw.upgrades[u.id] | 0) || 1, 1, u.max);
      }
    }
    return base;
  }

  function upgradeCost(save, id) {
    var def = null;
    for (var i = 0; i < UPGRADES.length; i++) if (UPGRADES[i].id === id) { def = UPGRADES[i]; break; }
    if (!def) return Infinity;
    var lv = clamp((save.upgrades[id] | 0) || 1, 1, def.max);
    return lv >= def.max ? Infinity : def.costs[lv];
  }

  function buyUpgrade(save, id) {
    var cost = upgradeCost(save, id);
    if (!isFinite(cost) || save.gems < cost) return false;
    save.gems -= cost;
    save.upgrades[id] = ((save.upgrades[id] | 0) || 1) + 1;
    return true;
  }

  // DDA cleanly scales rock hardness, gem cluster generosity, and TNT blast radius!
  function statsForUpgrades(up, ddaLevel) {
    up = up || { tnt: 1, drill: 1, magnet: 1, jetpack: 1 };
    var d = clamp(typeof ddaLevel === 'number' && isFinite(ddaLevel) ? ddaLevel : 0.35, 0, 1);
    var tLv = clamp(up.tnt || 1, 1, 4);
    var dLv = clamp(up.drill || 1, 1, 4);
    var mLv = clamp(up.magnet || 1, 1, 4);
    var jLv = clamp(up.jetpack || 1, 1, 4);
    var baseTntR = tLv === 1 ? 2.15 : tLv === 2 ? 2.60 : tLv === 3 ? 3.05 : 3.50;
    return {
      tntRadius: baseTntR + (1 - d) * 0.45,
      tntMax: 2 + tLv,
      tntReload: Math.max(0.85, 1.85 - (tLv - 1) * 0.30),
      drillPower: 1.0 + (dLv - 1) * 0.55,
      rockHardness: 0.72 + d * 0.58,
      gemDensity: 1.32 - d * 0.40,
      magnetRadius: 3.1 + (mLv - 1) * 1.25,
      gemBonus: 1 + (mLv - 1) * 0.25,
      moveSpeed: 6.8 + (jLv - 1) * 0.85,
      jetAccel: 28.0 + (jLv - 1) * 4.5,
      jetFuelMax: 2.2 + (jLv - 1) * 0.65
    };
  }

  function parTimes(stage) {
    var s = clamp((stage | 0) || 1, 1, 99);
    var extra = Math.min(s - 1, 8) * 2;
    return { star3: 26 + extra, star2: 42 + extra * 1.5 };
  }

  function computeStars(stage, elapsed, gemsRun) {
    var par = parTimes(stage);
    var t = typeof elapsed === 'number' && isFinite(elapsed) ? elapsed : 999;
    var g = gemsRun | 0;
    if (t <= par.star3 || g >= 280 + (stage | 0) * 35) return 3;
    if (t <= par.star2 || g >= 140) return 2;
    return 1;
  }

  root.BW = {
    TS: TS,
    W: W,
    H: H,
    SAVE_VERSION: SAVE_VERSION,
    T: T,
    BLOCKS: BLOCKS,
    STRATA: STRATA,
    UPGRADES: UPGRADES,
    SANDBOX_PALETTE: SANDBOX_PALETTE,
    clamp: clamp,
    stratumForY: stratumForY,
    freshSave: freshSave,
    loadSave: loadSave,
    upgradeCost: upgradeCost,
    buyUpgrade: buyUpgrade,
    statsForUpgrades: statsForUpgrades,
    parTimes: parTimes,
    computeStars: computeStars
  };
})(typeof window !== 'undefined' ? window : globalThis);
