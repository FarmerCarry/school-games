'use strict';
Arcade(
  {
    slug: 'free-kick',
    bg: 'stadium',
    hero: 'striker',
    prop: 'football',
    tag: 'سدّد فوق الحائط أو حوله',
    keys: '[الأسهم] أو اسحب للتصويب · [مسافة] أو لمس مطوّل للشحن',
    players: 2,
    duo: 'الأول بالحروف والمسافة، والثاني بالأسهم و Enter'
  },
  (api) => {
    return Kit.football(api, true);
  }
);
