/*
 * WebGL guardrails for 3D games on school PCs (Kit.webgl).
 * Classic script, zero dependencies. Load AFTER shared/kit.js (and before game art/scripts):
 *   <script src="../../shared/kit.js"></script>
 *   <script src="../../shared/webgl.js"></script>
 *
 * Opt-in: nothing runs at load. Kept as one shared cached file in the fast build (?v=<hash>).
 *
 *   Kit.webgl.probe(force?)               -> { ok, software, renderer } (cached + sessionStorage)
 *   Kit.webgl.isSoftware(glOrRenderer?)   -> boolean (detects SwiftShader/llvmpipe/WARP/Basic Render/Mesa)
 *   Kit.webgl.pixelRatio(opts?)           -> clamped DPR respecting software GPU, Kit.gfx, and low-end caps
 *   Kit.webgl.pacer(rendererOrGl, opts?)  -> { mayDraw(now, playing), markDrawn(), whenDrawn(done, limit), wait(ms), dispose() }
 *   Kit.webgl.whenDrawn(rendererOrGl, done, limit?)  -> polls fenceSync (or finish() fallback) then calls done()
 *   Kit.webgl.watchContext(canvas, opts?) -> { lost, detach() } wiring webglcontextlost/restored
 *   Kit.webgl.showNoGL(opts?)             -> shows #nogl or creates an RTL Arabic fallback panel
 *   Kit.webgl.boot(fn, opts?)             -> deferred 3D init via rAF + setTimeout(0) with fallback timer
 *   Kit.webgl.createRenderer(canvas, opts?) -> { renderer, gl, software, light, ratio } | null
 *   Kit.webgl.uploadRange(attr, count)    -> partial updateRanges GPU upload (skips when count <= 0)
 *   Kit.webgl.shrinkCount(mesh, count)    -> sets mesh.count and uploads only active matrices when count > 0
 *   Kit.webgl.blobShadowPool(scene, count, opts?) -> pooled InstancedMesh soft radial shadow circles
 */
(() => {
  'use strict';
  const W = window, Kit = W.Kit, M = Math;
  if (!Kit || Kit.webgl) return;

  const SOFT_RE = /swiftshader|llvmpipe|softpipe|software|microsoft basic render|basic render|\bwarp\b|mesa/i;
  const PROBE_KEY = 'sg:webgl:probe';
  const NO = {};
  let cachedProbe = null;

  const doc = () => W.document;
  const isFn = v => typeof v === 'function';
  const nowMs = () => W.performance?.now ? W.performance.now() : Date.now();
  const cp = p => ({ ok: p.ok, software: p.software, renderer: p.renderer });
  const isHQ = () => { try { return /[?&]hq\b/.test(W.location?.search || ''); } catch { return false; } };
  const getGl = target => {
    if (!target) return null;
    if (isFn(target.getContext)) { try { return target.getContext(); } catch { return null; } }
    return target;
  };
  const resolveEl = elOrId => !elOrId ? null : typeof elOrId === 'string' ? doc()?.getElementById?.(elOrId) || null : elOrId;

  function inspectContext(gl) {
    let r = '', u = '';
    try { r = String(gl.getParameter(gl.RENDERER) || ''); } catch {}
    try {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      if (info) u = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || '');
    } catch {}
    return { ok: true, software: SOFT_RE.test(r) || SOFT_RE.test(u), renderer: u || r };
  }

  function probe(force) {
    if (!force) {
      if (cachedProbe) return cp(cachedProbe);
      try {
        const raw = W.sessionStorage?.getItem(PROBE_KEY);
        if (raw) {
          const p = JSON.parse(raw);
          if (p && typeof p.ok === 'boolean' && typeof p.software === 'boolean') {
            cachedProbe = { ok: p.ok, software: p.software, renderer: String(p.renderer || '') };
            return cp(cachedProbe);
          }
        }
      } catch {}
    }
    let gl = null, res = { ok: false, software: false, renderer: '' };
    try {
      const d = doc();
      if (d?.createElement) {
        const c = d.createElement('canvas'), opts = { powerPreference: 'high-performance' };
        gl = c.getContext('webgl2', opts) || c.getContext('webgl', opts) || c.getContext('experimental-webgl', opts);
        if (gl) res = inspectContext(gl);
      }
    } catch {
      res = { ok: false, software: false, renderer: '' };
    } finally {
      try { gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
    }
    cachedProbe = res;
    if (res.ok) try { W.sessionStorage?.setItem(PROBE_KEY, JSON.stringify(res)); } catch {}
    return cp(res);
  }

  function isSoftware(target) {
    if (target) {
      const gl = getGl(target);
      return gl ? inspectContext(gl).software : false;
    }
    return probe().software;
  }

  function resolveLight(opts) {
    if (opts.light != null) return !!opts.light;
    if (opts.gfx) return !!opts.gfx.light;
    try {
      const v = W.localStorage?.getItem('sg:site:gfx-light');
      return v === '1' || v === 'true';
    } catch { return false; }
  }

  function pixelRatio(opts) {
    opts = opts || NO;
    let dpr = W.devicePixelRatio || 1;
    if (!(dpr > 0)) dpr = 1;
    const min = opts.min ?? 0.5, max = opts.max ?? 1.5, hq = isHQ();
    if (opts.low) return opts.lowRatio ?? 0.5;
    if (opts.software != null ? !!opts.software : isSoftware()) {
      let sr = opts.softRatio ?? 0.75;
      if (!hq && sr > 0.75) sr = 0.75;
      return M.max(min, M.min(max, sr));
    }
    if (resolveLight(opts)) {
      let scale = opts.lightScale ?? 0.75;
      if (!hq && scale > 0.75) scale = 0.75;
      return M.max(min, M.min(dpr, 1) * scale);
    }
    return M.max(min, M.min(dpr, max));
  }

  function syncSignaled(gl, sync) {
    if (!gl || !sync) return true;
    try {
      if (gl.isContextLost?.()) return true;
      if (isFn(gl.getSyncParameter)) return gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED;
      if (isFn(gl.clientWaitSync)) return gl.clientWaitSync(sync, 0, 0) !== gl.TIMEOUT_EXPIRED;
    } catch {}
    return true;
  }

  const deleteSync = (gl, sync) => { if (gl && sync) try { gl.deleteSync(sync); } catch {} };

  function whenDrawn(rendererOrGl, done, limit) {
    if (!isFn(done)) return;
    const gl = getGl(rendererOrGl), maxMs = limit ?? 5000;
    if (!gl || gl.isContextLost?.()) { done(); return; }
    const t0 = nowMs();
    let sync = null;
    if (isFn(gl.fenceSync)) {
      try {
        sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush?.();
      } catch { sync = null; }
      (function poll() {
        if (sync && nowMs() - t0 <= maxMs && !syncSignaled(gl, sync)) { setTimeout(poll, 16); return; }
        deleteSync(gl, sync);
        done();
      })();
      return;
    }
    try { gl.finish?.(); } catch {}
    done();
  }

  function pacer(rendererOrGl, opts) {
    opts = opts || NO;
    const gl = getGl(rendererOrGl), hasFence = !!(gl && isFn(gl.fenceSync));
    const soft = opts.software != null ? !!opts.software : (gl ? isSoftware(gl) : isSoftware());
    let active = opts.enabled != null ? !!opts.enabled : soft;
    const maxWait = opts.maxWait ?? 1000, maxBusy = opts.maxBusy ?? 500, duty = opts.duty ?? 2, always = !!opts.always;
    let sync = null, t0 = 0, busy = 0;

    return {
      get active() { return active; },
      mayDraw(now, playing) {
        if (!active || !gl || (!always && playing)) return true;
        const t = now ?? nowMs();
        if (sync) {
          if (!syncSignaled(gl, sync) && t - t0 < maxWait) return false;
          deleteSync(gl, sync);
          sync = null;
          busy = M.min(maxBusy, M.max(0, t - t0));
        }
        return t - t0 >= busy * duty;
      },
      markDrawn() {
        if (!active || !gl) return;
        if (hasFence) {
          try {
            deleteSync(gl, sync);
            sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            gl.flush?.();
            t0 = nowMs();
          } catch { sync = null; active = false; }
        } else {
          t0 = nowMs();
          try { gl.finish?.(); } catch {}
          busy = M.min(maxBusy, M.max(0, nowMs() - t0));
        }
      },
      wait(timeoutMs) {
        if (!gl) return true;
        if (sync && isFn(gl.clientWaitSync)) {
          try {
            if (gl.clientWaitSync(sync, gl.SYNC_FLUSH_COMMANDS_BIT || 0, timeoutMs > 0 ? timeoutMs : 0) !== gl.TIMEOUT_EXPIRED) {
              deleteSync(gl, sync); sync = null; return true;
            }
            return false;
          } catch { deleteSync(gl, sync); sync = null; return true; }
        }
        try { gl.finish?.(); } catch {}
        return true;
      },
      whenDrawn(done, limit) { whenDrawn(gl, done, limit); },
      dispose() { deleteSync(gl, sync); sync = null; }
    };
  }

  function watchContext(canvas, opts) {
    opts = opts || NO;
    let lost = false, t = 0, sent = false;
    const ms = opts.failAfterMs ?? 5000;
    const stop = () => { if (t) { clearTimeout(t); t = 0; } };
    const set = (v, cb) => e => {
      if (v) e?.preventDefault?.();
      lost = v;
      stop();
      const n = resolveEl(opts.notice);
      if (n) n.hidden = !v;
      if (v && ms > 0 && !sent) t = setTimeout(() => { t = 0; if (lost && !sent && Kit.fail) { sent = true; Kit.fail('WebGL context lost', 'webgl'); } }, ms);
      cb?.(e);
    };
    const onLost = set(true, opts.onLost), onRestored = set(false, opts.onRestored);
    canvas?.addEventListener?.('webglcontextlost', onLost);
    canvas?.addEventListener?.('webglcontextrestored', onRestored);
    return {
      get lost() { return lost; },
      detach() {
        stop();
        canvas?.removeEventListener?.('webglcontextlost', onLost);
        canvas?.removeEventListener?.('webglcontextrestored', onRestored);
      }
    };
  }

  function showNoGL(opts) {
    opts = opts || NO;
    const hide = opts.hide;
    if (hide) {
      for (const item of Array.isArray(hide) ? hide : [hide]) {
        const h = resolveEl(item);
        if (h) h.hidden = true;
      }
    }
    let el = resolveEl(opts.el || 'nogl');
    if (el) {
      el.hidden = false;
    } else {
      const d = doc();
      if (d?.createElement && d.body) {
        el = resolveEl('sg-nogl');
        if (!el) {
          const mk = (tag, cls, txt) => { const n = d.createElement(tag); n.className = cls; if (txt) n.textContent = txt; return n; };
          el = mk('div', 'sg-overlay');
          el.id = 'sg-nogl';
          el.setAttribute('role', 'alert');
          const panel = mk('div', 'sg-panel');
          panel.appendChild(mk('h1', 'sg-title', opts.title || 'عذرًا!'));
          panel.appendChild(mk('p', 'sg-sub', opts.message || 'هذا الجهاز لا يدعم الرسوم ثلاثية الأبعاد.'));
          el.appendChild(panel);
          d.body.appendChild(el);
        }
        el.hidden = false;
      }
    }
    if (opts.callFail && Kit.fail) Kit.fail(opts.error || 'webgl', 'webgl');
    return el;
  }

  function boot(fn, opts) {
    opts = opts || NO;
    let started = false, cancelled = false, rafId = 0, innerTimer = 0, fallbackTimer = 0;
    const fallbackMs = opts.fallbackMs ?? 80;
    function run() {
      if (started || cancelled || (isFn(opts.guard) && !opts.guard())) return;
      started = true;
      clearTimeout(innerTimer);
      clearTimeout(fallbackTimer);
      try { fn(); }
      catch (err) { isFn(opts.onError) ? opts.onError(err) : Kit.fail?.(err); }
    }
    if (isFn(W.requestAnimationFrame)) {
      rafId = W.requestAnimationFrame(() => { if (!started && !cancelled) innerTimer = setTimeout(run, 0); });
    }
    if (fallbackMs >= 0) fallbackTimer = setTimeout(run, fallbackMs);
    return {
      run,
      cancel() {
        cancelled = true;
        if (rafId) W.cancelAnimationFrame?.(rafId);
        clearTimeout(innerTimer);
        clearTimeout(fallbackTimer);
      }
    };
  }

  function createRenderer(canvas, opts) {
    opts = opts || NO;
    const T = W.THREE;
    if (!T?.WebGLRenderer) {
      if (opts.noGL) { showNoGL(typeof opts.noGL === 'object' ? opts.noGL : NO); return null; }
      throw new Error('three.js is unavailable');
    }
    const software = opts.software != null ? !!opts.software : isSoftware();
    const light = resolveLight(opts);
    const guard = (software || light) && !isHQ();
    const ratio = pixelRatio({
      software, light, low: opts.low,
      min: opts.min, max: opts.max, softRatio: opts.softRatio,
      lightScale: opts.lightScale, lowRatio: opts.lowRatio
    });
    let renderer = null;
    try {
      const params = {
        canvas,
        antialias: guard ? false : (opts.antialias != null ? !!opts.antialias : !opts.low),
        powerPreference: opts.powerPreference || 'high-performance'
      };
      if (opts.alpha != null) params.alpha = !!opts.alpha;
      if (opts.preserveDrawingBuffer != null) params.preserveDrawingBuffer = !!opts.preserveDrawingBuffer;
      renderer = new T.WebGLRenderer(params);
    } catch (err) {
      if (opts.noGL) { showNoGL(typeof opts.noGL === 'object' ? opts.noGL : NO); return null; }
      throw err;
    }
    renderer.setPixelRatio(ratio);
    if (opts.srgb && T.SRGBColorSpace && renderer.outputColorSpace !== undefined) {
      renderer.outputColorSpace = T.SRGBColorSpace;
    }
    return { renderer, gl: renderer.getContext(), software, light, ratio };
  }

  function uploadRange(attr, count, start = 0) {
    if (!attr || !(count > 0)) return;
    const r = attr._sgRng || (attr._sgRng = { start: 0, count: 0 });
    r.start = start | 0;
    r.count = count | 0;
    if (attr.updateRanges) {
      attr.updateRanges.length = 0;
      attr.updateRanges.push(r);
    } else if (attr.updateRange) {
      attr.updateRange.offset = r.start;
      attr.updateRange.count = r.count;
    }
    attr.needsUpdate = true;
  }

  function shrinkCount(mesh, count) {
    if (!mesh) return 0;
    let n = count > 0 ? count | 0 : 0;
    const im = mesh.instanceMatrix;
    if (im?.count != null && n > im.count) n = im.count;
    mesh.count = n;
    if (n > 0 && im) uploadRange(im, n * 16);
    return n;
  }

  function blobShadowPool(scene, count, opts) {
    opts = opts || NO;
    const T = W.THREE;
    if (!T?.InstancedMesh || !T.PlaneGeometry || !T.MeshBasicMaterial) return null;
    const cap = M.max(1, count | 0), sz = opts.size > 0 ? opts.size | 0 : 64;
    const alpha = opts.opacity ?? 0.42, yOff = opts.yOffset || 0;
    let tex = null;
    const d = doc();
    if (d?.createElement && T.CanvasTexture) {
      const cv = d.createElement('canvas');
      cv.width = cv.height = sz;
      const g = cv.getContext?.('2d');
      if (g) {
        const h = sz / 2, gr = g.createRadialGradient(h, h, 0, h, h, h), rgba = 'rgba(0,0,0,';
        gr.addColorStop(0, rgba + alpha + ')');
        gr.addColorStop(0.55, rgba + alpha * 0.6 + ')');
        gr.addColorStop(1, rgba + '0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, sz, sz);
      }
      tex = new T.CanvasTexture(cv);
    }
    const geo = new T.PlaneGeometry(1, 1);
    geo.rotateX?.(-M.PI / 2);
    const mat = new T.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: opts.depthWrite === true,
      polygonOffset: opts.polygonOffset !== false, polygonOffsetFactor: -1, polygonOffsetUnits: -2
    });
    const mesh = new T.InstancedMesh(geo, mat, cap), im = mesh.instanceMatrix;
    if (im?.setUsage && T.DynamicDrawUsage !== undefined) im.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.renderOrder = opts.renderOrder ?? 1;
    scene?.add?.(mesh);
    const a = im?.array;
    let used = 0;
    function put(i, x, y, z, sx, szX, ry) {
      if (i < 0 || i >= cap || !a) return -1;
      const w = sx ?? 1, hZ = szX ?? w, o = i * 16, c = ry ? M.cos(ry) : 1, s = ry ? M.sin(ry) : 0;
      a.fill(0, o, o + 16);
      a[o] = c * w; a[o + 2] = -s * w; a[o + 5] = 1;
      a[o + 8] = s * hZ; a[o + 10] = c * hZ;
      a[o + 12] = x; a[o + 13] = y + yOff; a[o + 14] = z; a[o + 15] = 1;
      if (i >= used) used = i + 1;
      return i;
    }
    return {
      mesh, capacity: cap,
      reset() { used = 0; },
      add: (x, y, z, sx, szX, ry) => put(used, x, y, z, sx, szX, ry),
      set: put,
      commit: n => shrinkCount(mesh, n ?? used),
      clear() { used = 0; return shrinkCount(mesh, 0); },
      dispose() {
        scene?.remove?.(mesh);
        geo.dispose?.();
        mat.dispose?.();
        tex?.dispose?.();
      }
    };
  }

  Kit.webgl = { probe, isSoftware, pixelRatio, pacer, whenDrawn, watchContext, showNoGL, boot, createRenderer, uploadRange, shrinkCount, blobShadowPool };
})();
