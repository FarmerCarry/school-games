// Loaded with the two football games and the Egg Rush title screen.
Kit.stands = (box) => {
  const sides = [-1, 1], white = '#fff9f4', yellow = '#ffbe08', pink = '#ff2877', blue = '#1374fa';
  // Separate the two supporter sections with stairways. Leave a dark
  // entrance behind the goal so the white net and keeper stay legible.
  for (let j = 0; j < 6; j++) {
    const y = 0.78 * j, z = -13 - j;
    box(0, y, z, 58, 1, 1.35, '#29377e');
    for (const side of sides) {
      box(8.6 * side, y + 0.45, z, 1, 0.2, 1.35, '#aaade8');
      for (let i = 0; i < 17; i++) {
        if (i === 8 || (i < 4 && j < 4)) continue;
        const x = side * (i + 0.52 + (j % 2) * 0.1), k = (13 * i + j * 7) % 11;
        const shirt = k < 2 ? white : k === 2 ? yellow : side === 1 ? pink : '#16baff';
        box(x, y + 0.72, z, 0.68, 0.59, 0.54, shirt);
        box(x, y + 1.13, z, 0.47, 0.44, 0.47, k % 3 ? '#ffc295' : '#ae624c');
      }
    }
  }
  box(0, 2.1, -11.88, 7.9, 4.2, 0.5, '#16245a');
  box(0, 4.08, -11.56, 8.1, 0.3, 0.34, '#6d87df');
  for (const i of sides) box(11 * i, 0.57, -11.83, 14, 1.14, 0.43, i > 0 ? pink : blue);
};
