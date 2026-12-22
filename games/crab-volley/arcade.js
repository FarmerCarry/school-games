'use strict';
Arcade(
  {
    slug: 'crab-volley',
    bg: 'beach',
    hero: 'crab',
    prop: 'ball',
    tag: 'تابع ظلّ الكرة واقفز عند نزولها',
    keys: '[الأسهم] حركة · [مسافة] قفز · [اسحب] وأفلت للقفز',
    players: 2,
    duo: 'الأول WASD ومسافة · الثاني الأسهم و Enter'
  },
  (api) => {
    return Kit.rally(api, false);
  }
);
