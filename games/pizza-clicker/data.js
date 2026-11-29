/* Pizza Empire (إمبراطورية البيتزا) — game data: buildings, upgrades,
   achievements, skins, news lines and number formatting.
   Plain script: defines window.PZ (also works under node for balance sims). */
(function (root) {
  'use strict';

  var PZ = {};

  /* ------------------------------------------------------------ numbers */
  var WORDS = [
    [1e33, 'ديسليون'], [1e30, 'نونليون'], [1e27, 'أوكتليون'], [1e24, 'سبتليون'],
    [1e21, 'سكستليون'], [1e18, 'كوينتليون'], [1e15, 'كوادريليون'], [1e12, 'تريليون'],
    [1e9, 'مليار'], [1e6, 'مليون']
  ];
  function commas(n) {
    var s = String(Math.floor(n));
    var out = '';
    while (s.length > 3) { out = ',' + s.slice(-3) + out; s = s.slice(0, -3); }
    return s + out;
  }
  function trim3(v) {
    // 3 significant digits, no trailing zeros: 1.20 -> 1.2, 12.0 -> 12
    var s = v >= 100 ? String(Math.floor(v)) : v >= 10 ? (Math.floor(v * 10) / 10).toFixed(1) : (Math.floor(v * 100) / 100).toFixed(2);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }
  // Whole numbers (pizza counts, costs).
  PZ.fmt = function (n) {
    if (!isFinite(n)) return '∞';
    if (n < 0) return '-' + PZ.fmt(-n);
    if (n < 1e6) return commas(n);
    for (var i = 0; i < WORDS.length; i++) {
      if (n >= WORDS[i][0]) {
        if (i === 0 && n >= 1e36) return (n / 1e33).toExponential(2).replace('e+', 'e') + ' ' + WORDS[0][1];
        return trim3(n / WORDS[i][0]) + ' ' + WORDS[i][1];
      }
    }
    return commas(n);
  };
  // Rates (can be fractional below 100).
  PZ.fmtRate = function (n) {
    if (n <= 0) return '0';
    if (n < 100) return (Math.round(n * 10) / 10).toString();
    return PZ.fmt(n);
  };

  /* ---------------------------------------------------------- buildings */
  // cost = base * 1.15^owned  (QA pass: upper buildings made cheaper so a
  // 15-20 minute recess session reaches 4-5 building types instead of 3)
  PZ.COST_SCALE = 1.15;
  PZ.BUILDINGS = [
    ['طاهي البيتزا', 15, 0.2, 'يعجن العجين ويغنّي بصوت عالٍ.'],
    ['فرن الحطب', 100, 1.4, 'ساخن جدًا! يخبز البيتزا في لمح البصر.'],
    ['سكوتر التوصيل', 650, 8, 'يوصل البيتزا ساخنة قبل أن تبرد!'],
    ['شاحنة الطعام', 4500, 48, 'مطبخ على عجلات يبيع البيتزا في كل شارع.'],
    ['مطعم البيتزا', 30000, 280, 'طاولات مربّعة وجبنة ممطوطة في كل مكان!'],
    ['مصنع البيتزا', 200000, 1650, 'آلات عملاقة تصنع البيتزا ليلًا ونهارًا.'],
    ['منطاد البيتزا', 1.4e6, 9800, 'يُسقط البيتزا بالمظلات من السماء!'],
    ['قاعدة القمر', 1e7, 60000, 'البيتزا هنا تطفو... أمسكها قبل أن تطير!'],
    ['بوابة البيتزا', 7.5e7, 380000, 'تجلب البيتزا من عالم آخر كله جبنة!'],
    ['مجرة البيتزا', 5.5e8, 2.4e6, 'نجوم من الببروني وكواكب من الجبن!']
  ].map(function (r) { return { name: r[0], cost: r[1], pps: r[2], desc: r[3] }; });
  PZ.buildCost = function (i, owned, n) {
    var b = PZ.BUILDINGS[i].cost, r = PZ.COST_SCALE;
    n = n || 1;
    // geometric series: b*r^owned*(r^n - 1)/(r - 1)
    return Math.ceil(b * Math.pow(r, owned) * (Math.pow(r, n) - 1) / (r - 1));
  };

  /* ----------------------------------------------------------- upgrades */
  var TIER_AT = [1, 10, 25, 50, 100];
  var TIER_COST = [10, 50, 500, 50000, 5e6];
  var TIER_NAMES = [
    ['قبعة الطاهي الطويلة', 'عصا العجين السحرية', 'مريلة الأبطال', 'حذاء الطاهي الصاروخي', 'طهاة بأربع أيادٍ'],
    ['حطب الزيتون', 'فرن بفتحتين', 'النار الزرقاء', 'فرن بحجم بيت', 'فرن التنين اللطيف'],
    ['خوذة لامعة', 'عجلات سريعة', 'صندوق حراري', 'سكوتر نفّاث', 'سكوتر طائر'],
    ['بوق موسيقي', 'مكيّف بارد', 'شاحنة بطابقين', 'محرك توربو', 'شاحنة عملاقة'],
    ['مفارش مربّعة', 'لافتة مضيئة', 'ملعب للأطفال', 'مطعم بحديقة', 'ناطحة سحاب البيتزا'],
    ['سير متحرك', 'ذراع آلية', 'روبوت الصلصة', 'مصنع ذكي', 'مصنع بحجم مدينة'],
    ['مظلات ملوّنة', 'مراوح إضافية', 'منطاد مزدوج', 'أسطول المناطيد', 'منطاد بحجم غيمة'],
    ['جبنة القمر', 'صواريخ التوصيل', 'بدلات فضاء', 'مزرعة طماطم فضائية', 'مدينة على القمر'],
    ['بوابة ملوّنة', 'مفتاح الأبعاد', 'دوّامة الجبن', 'بوابات كثيرة', 'بوابة لا نهائية'],
    ['نجم الببروني', 'كوكب الجبن', 'ثقب الصلصة', 'مجرة ثانية', 'كون البيتزا']
  ];

  var U = [];
  function addU(id, kind, tier, name, desc, cost, cond, extra) {
    var o = { id: id, kind: kind, tier: tier, name: name, desc: desc, cost: cost, cond: cond };
    if (extra) Object.assign(o, extra);
    U.push(o);
  }
  PZ.BUILDINGS.forEach(function (b, i) {
    TIER_AT.forEach(function (at, t) {
      addU('b' + i + '_' + t, 'b', t, TIER_NAMES[i][t], 'ضِعف إنتاج «' + b.name + '»!', b.cost * TIER_COST[t], function (S) { return S.owned[i] >= at; }, { b: i });
    });
  });
  // clicking
  [
    ['click', 2, 'أصابع سريعة', 'ضِعف قوة النقرة!', 100, 'clicks', 15],
    ['click', 2, 'قفازات العجين', 'ضِعف قوة النقرة!', 800, 'handBaked', 300],
    ['click', 2, 'يدان ذهبيتان', 'ضِعف قوة النقرة!', 12000, 'handBaked', 4000],
    ['pct', 0.01, 'لمسة الشيف', 'كل نقرة تعطي أيضًا 1% من إنتاجك في الثانية', 6000, 'handBaked', 2500],
    ['pct', 0.01, 'نقرة الصاروخ', 'كل نقرة تعطي 1% إضافية من إنتاجك في الثانية', 5e6, 'handBaked', 1e6],
    ['pct', 0.01, 'نقرة النيزك', 'كل نقرة تعطي 1% إضافية من إنتاجك في الثانية', 5e8, 'handBaked', 1e8],
    ['pct', 0.01, 'نقرة المجرة', 'كل نقرة تعطي 1% إضافية من إنتاجك في الثانية', 5e10, 'handBaked', 1e10]
  ].forEach(function (r, t) {
    addU('c' + t, r[0], t, r[2], r[3], r[4], function (S) { return S[r[5]] >= r[6]; }, { val: r[1] });
  });
  // flavours: global multipliers
  [
    ['صلصة الطماطم السرية', 0.10, 3000, 1000], ['جبنة ممطوطة', 0.10, 40000, 15000], ['زيت الزيتون الذهبي', 0.15, 5e5, 1.5e5],
    ['ريحان سحري', 0.15, 6e6, 2e6], ['فلفل ناري', 0.20, 8e7, 2.5e7], ['عجينة القمر', 0.20, 1e9, 3e8],
    ['جبنة النجوم', 0.25, 1.5e10, 5e9], ['صلصة المجرة', 0.25, 2e11, 6e10], ['توابل الكون', 0.30, 3e12, 1e12]
  ].forEach(function (f, i) {
    addU('f' + i, 'flav', i, f[0], 'كل الإنتاج <bdi dir="ltr">+' + Math.round(f[1] * 100) + '%</bdi>', f[2], function (S) { return S.runBaked >= f[3]; }, { val: f[1] });
  });
  [
    ['أوريغانو الحظ', 'البيتزا الذهبية تظهر أسرع مرتين', 7777, 2],
    ['بريق طويل', 'مفعول البيتزا الذهبية يدوم ضعف الوقت', 77777, 5],
    ['بيتزا كسولة', 'البيتزا الذهبية تبقى على الشاشة ضعف الوقت', 777777, 10]
  ].forEach(function (g, t) { addU('g' + t, 'gold', t, g[0], g[1], g[2], function (S) { return S.golden >= g[3]; }); });
  [['رف الكؤوس', 50000, 10], ['خزانة الجوائز', 5e7, 25], ['متحف الجوائز', 5e10, 45]].forEach(function (a, t) {
    addU('a' + t, 'ach', t, a[0], 'كل كأس تعطي <bdi dir="ltr">+1%</bdi> إنتاج إضافي', a[1], function (S) { return S.achCount >= a[2]; });
  });
  PZ.UPGRADES = U;
  PZ.UPG = {};
  U.forEach(function (u) { PZ.UPG[u.id] = u; });

  /* ------------------------------------------------------ achievements */
  var A = [];
  function ach(id, name, desc, cond, prog, goal) { A.push({ id: id, name: name, desc: desc, cond: cond, prog: prog || null, goal: !!goal }); }
  var BAKED = [
    [1, 'أول بيتزا'], [100, 'جائع قليلًا'], [1000, 'مطبخ مشغول'], [1e4, 'رائحة لذيذة'], [1e5, 'حيّ البيتزا'],
    [1e6, 'مليونير البيتزا'], [1e7, 'مدينة البيتزا'], [1e8, 'دولة البيتزا'], [1e9, 'قارة البيتزا'],
    [1e10, 'كوكب البيتزا'], [1e11, 'نجم البيتزا'], [1e12, 'أسطورة الكون'], [1e13, 'ما بعد الكون!']
  ];
  BAKED.forEach(function (b) {
    ach('bk' + b[0], b[1], b[0] === 1 ? 'اصنع أول بيتزا لك' : 'اصنع ' + PZ.fmt(b[0]).replace(/^1 /, '') + ' بيتزا', function (S) { return S.lifetime >= b[0]; },
      function (S) { return S.lifetime / b[0]; }, true);
  });
  var PPS = [
    [1, 'بداية الإنتاج'], [10, 'الفرن يعمل'], [100, 'خط الإنتاج'], [1000, 'آلة البيتزا'], [1e4, 'إعصار البيتزا'],
    [1e5, 'طوفان البيتزا'], [1e6, 'بركان الجبن'], [1e7, 'انفجار كوني']
  ];
  PPS.forEach(function (p) {
    ach('ps' + p[0], p[1], p[0] === 1 ? 'اصنع بيتزا واحدة في الثانية' : 'اصنع ' + PZ.fmt(p[0]).replace(/^1 /, '') + ' بيتزا في الثانية', function (S) { return S.ppsBase >= p[0]; },
      function (S) { return S.ppsBase / p[0]; }, true);
  });
  [[100, 'إصبع نشيط'], [1000, 'إصبع حديدي'], [5000, 'إصبع صاروخي'], [15000, 'إصبع أسطوري']].forEach(function (c) {
    ach('cl' + c[0], c[1], 'انقر على البيتزا ' + PZ.fmt(c[0]) + ' مرة', function (S) { return S.clicks >= c[0]; },
      function (S) { return S.clicks / c[0]; }, c[0] <= 1000);
  });
  ach('hand1m', 'يد من ذهب', 'اصنع مليون بيتزا بالنقر وحده', function (S) { return S.handBaked >= 1e6; }, function (S) { return S.handBaked / 1e6; });
  var FIRST = ['مرحبًا يا شيف!', 'النار مشتعلة', 'بيب بيب!', 'على الطريق', 'افتتاح كبير', 'بيتزا بالجملة', 'في السماء', 'خطوة على القمر', 'عبر الأبعاد', 'سيّد المجرات'];
  var FIFTY = ['جيش الطهاة', 'غابة الأفران', 'سرب السكوترات', 'موكب الشاحنات', 'سلسلة مطاعم', 'منطقة صناعية', 'أسطول السماء', 'مستعمرة القمر', 'متاهة البوابات', 'عنقود المجرات'];
  PZ.BUILDINGS.forEach(function (b, i) {
    ach('own1_' + i, FIRST[i], 'اشترِ أول «' + b.name + '»', function (S) { return S.owned[i] >= 1; },
      function (S) { return S.pizzas / PZ.buildCost(i, 0, 1); }, true);
  });
  PZ.BUILDINGS.forEach(function (b, i) {
    ach('own50_' + i, FIFTY[i], 'امتلك 50 من «' + b.name + '»', function (S) { return S.owned[i] >= 50; },
      function (S) { return S.owned[i] / 50; });
  });
  [[10, 'شركة ناشئة'], [50, 'شركة كبيرة'], [100, 'إمبراطورية'], [250, 'إمبراطورية عظمى'], [500, 'ملك البيتزا']].forEach(function (t) {
    ach('tot' + t[0], t[1], 'امتلك ' + t[0] + (t[0] <= 10 ? ' مبانٍ' : ' مبنى'), function (S) { return S.totalOwned >= t[0]; },
      function (S) { return S.totalOwned / t[0]; }, true);
  });
  [[1, 'بريق ذهبي'], [7, 'صيّاد الذهب'], [27, 'مغناطيس الذهب'], [77, 'ملك الحظ']].forEach(function (g) {
    ach('gold' + g[0], g[1], g[0] === 1 ? 'انقر على بيتزا ذهبية' : 'انقر على ' + g[0] + ' بيتزا ذهبية', function (S) { return S.golden >= g[0]; },
      function (S) { return S.golden / g[0]; });
  });
  [[1, 'بداية جديدة'], [3, 'لا يتوقف أبدًا'], [10, 'خالد']].forEach(function (r) {
    ach('reb' + r[0], r[1], r[0] === 1 ? 'قُم بأول انطلاقة ذهبية' : 'قُم بـ ' + r[0] + ' انطلاقات ذهبية', function (S) { return S.rebirths >= r[0]; });
  });
  [[5, 'متطوّر'], [20, 'مخترع'], [50, 'عبقري']].forEach(function (u) {
    ach('up' + u[0], u[1], 'اشترِ ' + u[0] + (u[0] <= 10 ? ' ترقيات' : ' ترقية'), function (S) { return S.upCount >= u[0]; },
      function (S) { return S.upCount / u[0]; }, u[0] <= 20);
  });
  ach('combo50', 'نقر سريع', 'انقر 50 مرة متتالية بسرعة', function (S) { return S.bestCombo >= 50; }, function (S) { return S.bestCombo / 50; });
  ach('combo150', 'إعصار النقر', 'انقر 150 مرة متتالية بسرعة', function (S) { return S.bestCombo >= 150; });
  ach('rain20', 'مطر البيتزا', 'التقط 20 بيتزا من المطر الذهبي', function (S) { return S.rainCaught >= 20; });
  ach('skin', 'ذوق رفيع', 'غيّر شكل البيتزا', function (S) { return S.skinChanged; });
  ach('away', 'نوم عميق', 'اجمع بيتزا صنعها طهاتك أثناء غيابك', function (S) { return S.awayCollected; });
  PZ.ACHIEVEMENTS = A;
  PZ.ACH = {};
  A.forEach(function (a) { PZ.ACH[a.id] = a; });

  /* -------------------------------------------------------------- skins */
  // top: topping style drawn by art.js
  PZ.SKINS = [
    ['classic', 'مارغريتا', 'basil', '#e0402a', '#ffd766', '#e59a3c', ['#e0402a', '#ffd766', '#3aa845', '#fff1b8'], 'متاحة من البداية', function () { return true; }],
    ['pepperoni', 'ببروني', 'pepperoni', '#e0402a', '#ffd25e', '#e0923a', ['#c7302a', '#ffd25e', '#a8231d'], 'اصنع 1,000 بيتزا', function (S) { return S.lifetime >= 1000; }],
    ['veggie', 'خضار', 'veggie', '#e0402a', '#ffe07a', '#e39a45', ['#3aa845', '#ffcf2e', '#e0402a', '#7b3fa0'], 'امتلك 25 مبنى', function (S) { return S.totalOwned >= 25 || S.skins.veggie; }],
    ['pineapple', 'أناناس', 'pineapple', '#e0402a', '#ffe07a', '#e59a3c', ['#ffd43b', '#ff8fa3', '#ffe07a'], 'اصنع 100,000 بيتزا', function (S) { return S.lifetime >= 1e5; }],
    ['cheese', 'جبنة رباعية', 'cheese', '#f2a33a', '#ffe066', '#e0923a', ['#ffe066', '#fff4c2', '#ffc93c'], 'انقر 1,000 مرة', function (S) { return S.clicks >= 1000; }],
    ['choco', 'شوكولاتة', 'sprinkles', '#6b3a1f', '#8a4b25', '#d99a55', ['#ff5fa2', '#4fc3f7', '#ffd43b', '#7ee081', '#6b3a1f'], 'اصنع 10 مليون بيتزا', function (S) { return S.lifetime >= 1e7; }],
    ['rainbow', 'قوس قزح', 'rainbow', '#ff5a5f', '#fff1b8', '#f0a94a', ['#ff5a5f', '#ffb13b', '#ffe14d', '#5fd35f', '#4fa3ff', '#b36bff'], 'انقر على 7 بيتزا ذهبية', function (S) { return S.golden >= 7; }],
    ['gold', 'ذهبية', 'gold', '#ffb300', '#ffe680', '#d9a21b', ['#ffd700', '#fff3a0', '#ffb300'], 'قُم بأول انطلاقة ذهبية', function (S) { return S.rebirths >= 1; }],
    ['galaxy', 'مجرّيّة', 'stars', '#5b2bb5', '#8a55e6', '#3b2a78', ['#ffffff', '#ffe14d', '#b58cff', '#6fd3ff'], 'اشترِ أول مجرة بيتزا', function (S) { return S.owned[9] >= 1 || S.skins.galaxy; }],
    ['melon', 'بطيخ', 'melon', '#ff4d6d', '#ff6b81', '#3cb44b', ['#ff4d6d', '#2b2b2b', '#3cb44b'], 'قُم بـ 3 انطلاقات ذهبية', function (S) { return S.rebirths >= 3; }]
  ].map(function (r) { return { id: r[0], name: r[1], top: r[2], sauce: r[3], cheese: r[4], crust: r[5], parts: r[6], need: r[7], cond: r[8] }; });
  PZ.SKIN = {};
  PZ.SKINS.forEach(function (s) { PZ.SKIN[s.id] = s; });

  /* --------------------------------------------------------------- news */
  // [min building index owned (-1 = always), text]
  PZ.NEWS = [
    [-1, 'عاجل: طفل يصنع بيتزا بنقرة واحدة! الجيران في حيرة.'],
    [-1, 'قطة الحي تجلس أمام الباب وتنتظر قطعة بيتزا بصبر.'],
    [-1, 'نصيحة: انقر على البيتزا الذهبية بسرعة قبل أن تختفي!'],
    [-1, 'نصيحة: الترقيات تضاعف إنتاج مبانيك. لا تنسَها!'],
    [-1, 'إشاعة: البيتزا الذهبية تجلب الحظ... وأحيانًا تمطر بيتزا!'],
    [0, 'الطهاة يطالبون بقبعات أطول... وأطول!'],
    [0, 'طاهٍ يرمي العجين عاليًا جدًا فيعلق في السقف!'],
    [1, 'فرن الحطب يغنّي من شدة الحرارة: "بيتزا بيتزا!"'],
    [1, 'خبراء يؤكدون: البيتزا الساخنة ألذ من الباردة.'],
    [2, 'سكوتر التوصيل يسبق سيارة سباق في الشارع!'],
    [2, 'زبون مندهش: "وصلت البيتزا قبل أن أطلبها!"'],
    [3, 'شاحنة الطعام تسبب زحامًا طويلًا من الجائعين.'],
    [4, 'مطعم بيتزا جديد يفتح أبوابه كل خمس دقائق!'],
    [5, 'المصنع يصنع بيتزا بحجم ملعب كرة قدم.'],
    [6, 'السماء تمطر بيتزا اليوم! لا تنسَ مظلتك.'],
    [6, 'الطيور مندهشة من المناطيد اللذيذة.'],
    [7, 'رواد الفضاء يطلبون بيتزا بجبنة القمر.'],
    [8, 'كائنات لطيفة من عالم آخر تطلب ببروني إضافيًا.'],
    [9, 'علماء: درب التبانة مصنوع من الجبنة الذائبة!'],
    [9, 'كل النجوم في السماء تريد قطعة من بيتزاك.']
  ];

  /* ------------------------------------------------------------- prestige */
  PZ.REBIRTH_MIN = 1e7;         // pizzas baked this run before a rebirth is allowed
  PZ.CRUST_BONUS = 0.10;        // +10% production per golden crust
  PZ.crustsFor = function (lifetime) { return Math.floor(1.5 * Math.cbrt(Math.max(0, lifetime) / 1e6) + 1e-9); };

  root.PZ = PZ;
})(typeof window !== 'undefined' ? window : globalThis);
