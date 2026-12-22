'use strict';
Arcade(
  {
    slug: 'recess-kitchen',
    bg: 'kitchen',
    hero: 'chef',
    prop: 'burger',
    tag: 'اقلب الوجبة نحو ملعب الخصم',
    keys: '[مسافة] أو [انقر] للقفز بالملعقة',
    players: 2,
    duo: 'الأول بالمسافة والثاني بالسهم الأعلى'
  },
  (api) => {
    return Kit.rally(api, true);
  }
);
