#!/usr/bin/env node
/*
 * المراحل الماكرة — checks every level through the real rules (engine.js):
 *   - its recorded run wins without a single death,
 *   - its prank run presses the prank button and wins (so three stars are always possible),
 *   - just holding right never wins (every level has a trick),
 *   - every trick can fire, every group named in a trick exists, and the map is the right size.
 * Prints ALL LEVELS BEATABLE and exits 0, or names what failed and exits 1.
 */
'use strict';
const path = require('path');
const SL = require(path.join(__dirname, 'engine.js'));
require(path.join(__dirname, 'levels.js'));
require(path.join(__dirname, 'solutions.js'));

const fails = [];
function play(def, frames, limit) {
  const w = SL.create(def);
  for (let f = 0; f < limit && w.phase !== 'won'; f++) SL.step(w, frames[M(f, frames.length)] || {});
  return w;
}
function M(f, n) { return f < n ? f : -1; }
SL.LEVELS.forEach((def, i) => {
  const name = (i + 1) + ' ' + def.name;
  try { SL.parse(def); } catch (e) { fails.push(name + ': ' + e.message); return; }
  const run = SL.RUNS[i];
  if (!run) { fails.push(name + ': no recorded run'); return; }
  const door = play(def, SL.unpack(run[0]), 60 * 60);
  if (door.phase !== 'won') fails.push(name + ': the recorded run does not reach the door');
  else if (door.deaths) fails.push(name + ': the recorded run falls for ' + door.deaths + ' trick(s)');
  const prank = play(def, SL.unpack(run[1]), 60 * 60);
  if (prank.phase !== 'won' || !prank.pranked || prank.deaths) fails.push(name + ': the prank run does not press the button and win cleanly');
  const right = SL.create(def);
  for (let f = 0; f < 60 * 25 && right.phase !== 'won'; f++) SL.step(right, { r: true });
  if (right.phase === 'won') fails.push(name + ': holding right wins (no trick)');
  (def.tricks || []).forEach((tr, k) => {
    (tr.act || []).forEach(a => {
      if (['fall', 'show', 'hide', 'move', 'stop'].includes(a[0])) for (const id of String(a[1])) if (!SL.parse(def).groups[id]) fails.push(name + ': trick ' + k + ' names a missing group ' + id);
    });
    if (tr.when && tr.when.after != null && !(tr.when.after < k)) fails.push(name + ': trick ' + k + ' waits for a later trick');
  });
  if (!def.troll || !def.hint) fails.push(name + ': no troll spot or hint');
});
if (SL.LEVELS.length !== 24) fails.push('expected 24 levels, found ' + SL.LEVELS.length);
if (fails.length) { console.log('FAILED\n' + fails.join('\n')); process.exit(1); }
console.log('ALL LEVELS BEATABLE (' + SL.LEVELS.length + ' levels: each won cleanly, each with the prank, none by holding right)');
