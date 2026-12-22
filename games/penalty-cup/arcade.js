'use strict';
Arcade(
  {
    slug: 'penalty-cup',
    bg: 'stadium',
    hero: 'keeper',
    prop: 'football',
    tag: 'سدّد ثم احرس المرمى',
    keys: '[الأسهم] للتوجيه · [مسافة] أو لمسة للتسديد والتصدّي',
    players: 2,
    duo: 'الأول بالحروف والمسافة، والثاني بالأسهم و Enter'
  },
  (api) => {
    return Kit.football(api, false);
  }
);
