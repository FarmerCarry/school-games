// Short OpenAI Sound recordings, played on demand through one limited bus.
(() => {
  'use strict';
  var W = window, Kit = W.Kit, kit = Kit && Kit.audio;
  if (Kit ? Kit.juice : W.Juice) return;
  var own = null, master = null, up = false, quiet = false, gestured = false, bus = null, mRaw, mVal = false;
  const J = {};
  const set = (p, v, t) => p.setValueAtTime(v, t);
  // The portal's own stored switch: sg:site:muted.
  function siteMuted() {
    try {
      var r = W.localStorage.getItem('sg:site:muted');
      return r === mRaw ? mVal : (mVal = !!JSON.parse(mRaw = r));
    } catch (e) { return mVal = false; }
  }
  var muted = () => quiet || (kit ? kit.muted : siteMuted());

  // Portal only: an own context on the first unmuted gesture, resumed by later ones.
  function unlock(force) {
    gestured = true;
    if (force !== 1 && !own && muted()) return;
    var AC = W.AudioContext || W.webkitAudioContext;
    try {
      if (!own && AC) {
        own = new AC(); master = own.createGain();
        master.gain.value = (up = !muted()) ? 0.5 : 0;
        master.connect(own.destination);
      }
      if (own && own.state === 'suspended') { var p = own.resume(); if (p && p.catch) p.catch(() => { /* a later gesture retries */ }); }
    } catch (e) { own = master = null; }
  }
  // Cut what is still sounding when the portal mutes (another tab, or setQuiet), and
  // turn the master up again at the next sound after the portal's own unmute (which
  // fires no storage event in this page).
  function paint() { if (master) try { master.gain.setTargetAtTime((up = !muted()) ? 0.5 : 0, own.currentTime, 0.015); } catch (e) { /* ignore */ } }
  if (!kit && W.addEventListener) {
    ['pointerdown', 'keydown'].forEach(t => W.addEventListener(t, unlock, true));
    W.addEventListener('storage', e => { if (!e.key || e.key === 'sg:site:muted') { if (muted()) clear(); paint(); } });
  }

  // The context to play in, or null before the first gesture or while muted.
  // The bus and limiter are made once per context.
  function live() {
    if (muted()) return null;
    if (!kit && !own && gestured) unlock(1);
    var c = kit ? kit.ctx : own;
    if (!c) return null;
    if (!up) paint();
    if (!bus || bus.context !== c) {
      var limit = c.createDynamicsCompressor();
      // Ratio 12, attack 3 ms. A new compressor starts fully turned down and recovers
      // at its release speed, which would swallow the first sounds: release starts at
      // 2 ms and becomes 250 ms once it has settled.
      limit.threshold.value = -6; limit.knee.value = 4;
      set(limit.release, 0.002, c.currentTime); set(limit.release, 0.25, c.currentTime + 0.05);
      bus = c.createGain();
      bus.connect(limit).connect(kit ? kit.master : master);
      cache.clear();
      clear();
    }
    return c;
  }
  // Decode only the clips used on this page. Each channel is stored as signed
  // 8-bit log amplitudes (mu = 255), already trimmed and faded at both ends.
  const cache = new Map();
  function sample(c, id) {
    if (cache.has(id)) return cache.get(id);
    const [channels, packed] = W.SG_FOLEY[id];
    const raw = W.atob(packed), n = raw.length / channels;
    const buffer = c.createBuffer(channels, n, 24000);
    for (let ch = 0; ch < channels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < n; i++) data[i] = table[raw.charCodeAt(ch * n + i)];
    }
    cache.set(id, buffer);
    return buffer;
  }
  const table = Float32Array.from({ length: 256 }, (_, byte) => {
    const x = byte > 127 ? byte - 256 : byte;
    return Math.sign(x) * (256 ** (Math.abs(x) / 127) - 1) / 255;
  });

  const slug = W.location?.pathname.match(/\/games\/([^/]+)/)?.[1];
  const voices = new Set(), last = new Map();
  // Audio variation must not advance the game's random course or item sequence.
  let variation = 1;
  const cues = {
    tap: 'tap', hover: 'tap', select: 'snap', back: 'key', toggle: 'key', error: 'drift',
    jump: 'jump', land: 'kick', pop: 'jump', whoosh: 'air', impact: 'smack',
    coin: 'coin', streak: 'prize', chime: 'prize', star: 'gem', levelUp: 'cheer',
    fail: 'fail', countdown: 'tap', key: 'key', skid: 'skid', engine: 'engine',
    bubble: 'bubble', snap: 'snap', splash: 'splash', snip: 'snip', bite: 'bite',
    power: 'power', prize: 'prize', gem: 'gem', kick: 'kick', boom: 'boom',
    splat: 'splat', ink: 'ink', spring: 'spring', cheer: 'cheer', crash: 'crash'
  };
  const priority = new Set(['select','back','toggle','error','levelUp','fail','star','chime','countdown','prize','power','cheer']);
  const volume = { hover: .14, tap: .32, land: .38, key: .4, jump: .48, coin: .46, pop: .43, skid: .41, engine: .48, cheer: .5 };
  function release(voice) {
    voice.node.disconnect();
    voice.gain.disconnect();
    voices.delete(voice);
  }
  function clear() {
    for (const voice of voices) release(voice);
    last.clear();
  }
  if (kit) kit.onMuteChange?.(on => { if (on) clear(); });
  function play(name, value) {
    if (!W.SG_FOLEY || W.document?.hidden) return;
    const c = live();
    if (!c) return;
    const id = name === 'countdown' && value === 0 ? 'snap' : W.SG_PROFILES?.[slug]?.[name] || cues[name];
    const now = c.currentTime, high = priority.has(name);
    if (now - last.get(id) < (id === 'cheer' ? .65 : id === 'skid' ? .28 : .025)) return;
    // One-shot sources stop naturally. Retire them on the next cue or mute
    // using the audio clock, without adding an event listener per sound.
    for (const v of voices) if (v.end <= now) release(v);
    if (voices.size >= 14) {
      if (!high) return;
      const victim = [...voices].find(v => !v.high) || voices.values().next().value;
      release(victim);
    }
    const buffer = sample(c, id), node = c.createBufferSource(), gain = c.createGain();
    const strength = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : .65;
    variation = (variation * 16807) % 2147483647;
    const rate = .98 + variation / 2147483647 * .04;
    const end = now + buffer.length / buffer.sampleRate / rate;
    node.buffer = buffer;
    node.playbackRate.value = rate;
    gain.gain.value = (volume[name] || volume[id] || .6) * (.72 + .28 * strength);
    node.connect(gain).connect(bus);
    node.start(now);
    voices.add({ node, gain, end, high });
    last.set(id, now);
  }
  for (const name of Object.keys(cues)) J[name] = value => {
    try { play(name, value); } catch { /* Audio can be unavailable. Keep playing. */ }
  };
  J.setQuiet = on => { quiet = !!on; if (quiet) clear(); paint(); };
  if (Kit) Kit.juice = J; else W.Juice = J;
})();
