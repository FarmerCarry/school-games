'use strict';
// Solo drags point at the ground. In shared play, either half is a thumbstick.
Kit.arenaTouch = (api, pad, tap) => {
  const { s, D, oval } = api, solo = s.players === 1;
  const hands = [];
  // Each drag keeps its owner even across the middle of the screen.
  // Action buttons use separate contacts without moving either anchor.
  function touch(type, id, x, y) {
    if (type === 'pointerdown') {
      const i = solo || x < 480 ? 0 : 1;
      if (pad(i, x, y)) return;
      if (!hands[i]) hands[i] = { id, x, y, sx: x, sy: y };
      return;
    }
    const i = hands.findIndex(h => h?.id === id);
    if (i < 0) return;
    const h = hands[i];
    h.x = x;
    h.y = y;
    if (Math.hypot(x - h.sx, y - h.sy) > 12) h.moved = true;
    if (type === 'pointermove') return;
    hands[i] = null;
    if (type === 'pointerup' && !h.moved) tap(i);
  }
  function axis(i, single) {
    const keys = api.axis(i, single), h = hands[i];
    if (!h?.moved || keys.x || keys.y) return keys;
    if (!solo) return { x: (h.x - h.sx) / 54, y: (h.y - h.sy) / 54 };
    const q = D.pick(h.x, h.y);
    return { x: q.x - s.people[i].x, y: q.z - s.people[i].z };
  }
  function draw(i, colour) {
    const h = hands[i];
    if (!h?.moved) return;
    const dx = h.x - h.sx, dy = h.y - h.sy;
    const scale = 33 / Math.max(54, Math.hypot(dx, dy));
    oval(h.sx, h.sy, 48, 48, '#22104266', '#fff');
    oval(h.sx + dx * scale, h.sy + dy * scale, 16, 16, colour, '#221042');
  }
  return {
    touch, axis, draw,
    get target() { return hands[0]?.moved ? hands[0] : null; },
    get active() { return hands.some(h => h?.moved); },
    reset() { hands.length = 0; }
  };
};
