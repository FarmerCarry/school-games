import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distribution, installObservers, summarize } from '../perf.mjs';
import { compareReports, formatStepSummary, PERF_GUARDRAILS } from '../perf-compare.mjs';
import { launchChromium } from '../browser.mjs';
import { startTestServer } from '../test-server.mjs';

test('measurement summaries retain unrounded median/spread and exclude absent values', () => {
  assert.deepEqual(distribution([4, 1, 9, 2, 3, null, undefined, NaN]), { n: 5, median: 3, min: 1, max: 9, p10: 1.4, p90: 7, mad: 1 });
  assert.equal(distribution([null, undefined]), null);
  assert.equal(distribution([1, 2, 3, 4]).median, 2.5);
  assert.equal(distribution([1, 2, 3, 4]).mad, 1);
});

function report(values = [100, 102, 104, 106, 108]) {
  const samples = values.map((value, index) => {
    const navigation = { loadMs: value, dclMs: value - 10, firstUsefulMs: value + 10, readyForStartMs: value + 10,
      startRequestedMs: value + 20, playableMs: value + 1000, startToPlayableMs: 980,
      inputResponsiveMs: value + 1100, startToInputMs: 1080, scriptToInputMs: value,
      httpRequests: 6, encodedBytes: 1000, dpr: 1, controlledByServiceWorker: false, fromServiceWorker: 0 };
    return { target: 'steady-hand', repetition: index + 1, errors: [], cold: navigation, warm: { ...navigation },
      activity: { seconds: 8, frameCount: 200, medianFrameMs: 16, p95FrameMs: value / 5, maxFrameMs: value / 2,
        longTasks: 0, scriptMs: value, heapMB: 2, heapGrowMB: 0, peakHeapMB: 3, savesPerMin: 0, restarts: 0 } };
  });
  return { format: 2, config: { samples: values.length, targets: ['steady-hand'], seconds: 8, graphics: 'software', deviceScaleFactor: 1, serviceWorkers: 'block', scenarioVersion: 'readiness-v1', toolSha256: 'same-tool' },
    environment: { browserVersion: 'test-edge', renderer: 'software', platform: 'win32' },
    build: { commit: 'commit', root: 'root', assets: [{ file: 'index.html', bytes: 1000, localGzipBytes: 500, localBrotliBytes: 400 }] },
    samples, summary: summarize(samples, ['steady-hand']) };
}

test('comparison refuses mismatched profiles, missing samples, failed input and SW/DPR contamination', () => {
  const baseline = report();
  assert.throws(() => compareReports(baseline, report([100, 101, 102, 103])), /at least five/);
  for (const mutate of [
    candidate => { candidate.environment.browserVersion = 'different-edge'; },
    candidate => { candidate.config.seconds = 60; },
    candidate => { candidate.config.toolSha256 = 'different-tool'; },
    candidate => { candidate.config.browserToolSha256 = 'different-launcher'; },
    candidate => { candidate.config.inputToolSha256 = 'different-input'; },
    candidate => { candidate.config.scenarioVersion = 'different-scenario'; }
  ]) {
    const candidate = report(); mutate(candidate);
    assert.throws(() => compareReports(baseline, candidate), /different.*profiles/);
  }
  const failed = report(); failed.samples[0].errors = ['Movement did not react'];
  assert.throws(() => compareReports(baseline, failed), /failed samples/);
  const sw = report(); sw.samples[0].warm.controlledByServiceWorker = true;
  assert.throws(() => compareReports(baseline, sw), /service-worker/);
  const dpr = report(); dpr.samples[0].warm.dpr = 2;
  assert.throws(() => compareReports(baseline, dpr), /DPR/);
});

test('comparison requires the same repetition IDs before claiming paired timing evidence', () => {
  const baseline = report();
  for (const offset of [1, 5]) {
    const candidate = report([50, 52, 54, 56, 58]);
    for (const sample of candidate.samples) sample.repetition += offset;
    assert.throws(() => compareReports(baseline, candidate), /same repetition IDs/,
      'partially overlapping or disjoint repetitions cannot establish paired evidence');
  }
  const reordered = report([50, 52, 54, 56, 58]);
  reordered.samples.reverse();
  const comparison = compareReports(baseline, reordered);
  assert.ok(comparison.timings.every(metric => metric.pairs === 5));
  assert.equal(comparison.hasTimingGain, true, 'matching repetitions need not have the same array order');
});

test('load improvement cannot conceal a playable regression and noisy medians are not claimed', () => {
  const baseline = report(), candidate = report([50, 52, 54, 56, 58]);
  for (const sample of candidate.samples) {
    sample.cold.playableMs += 300; sample.cold.startToPlayableMs += 350;
    sample.warm.playableMs += 300; sample.warm.startToPlayableMs += 350;
  }
  // Deliberately stale summary: comparison must use the underlying samples.
  candidate.summary = baseline.summary;
  const comparison = compareReports(baseline, candidate);
  assert.match(comparison.timings.find(metric => metric.section === 'cold' && metric.metric === 'loadMs').outcome, /^improvement/);
  assert.match(comparison.timings.find(metric => metric.section === 'cold' && metric.metric === 'playableMs').outcome, /^regression/);
  assert.equal(comparison.hasTimingRegression, true);
  const noisy = compareReports(baseline, report([100, 150, 20, 99, 98]));
  assert.match(noisy.timings.find(metric => metric.section === 'cold' && metric.metric === 'loadMs').outcome, /^within observed/);
  assert.equal(compareReports(baseline, baseline).hasTimingGain, false);
  const controlled = compareReports(baseline, candidate, compareReports(baseline, candidate));
  assert.equal(controlled.hasTimingGain, false);
});

test('delayed initialization/countdown/input remain visible after load; idle gaps are excluded from active frames', async t => {
  const fixture = `<!doctype html><html><head><title>Delayed readiness fixture</title><link rel="icon" href="data:,"></head><body>
    <section id="scrTitle"><button id="btnPlay" disabled>Start</button></section><canvas></canvas>
    <script>
      window.__game = { state: 'title', match: { phase: 'intro' } };
      window.sgInput = { seen: false };
      const button = document.querySelector('button');
      window.addEventListener('load', () => {
        window.loadedAt = performance.now();
      });
      window.initialize = () => {
        window.initRequestedAt = performance.now();
        setTimeout(() => { button.disabled = false; window.initAt = performance.now(); }, 250);
      };
      button.onclick = () => {
        document.getElementById('scrTitle').hidden = true;
        __game.state = 'play';
        setTimeout(() => { __game.match.phase = 'play'; window.activeAt = performance.now(); }, 250);
      };
      window.addEventListener('keydown', () => { if (__game.match.phase === 'play') sgInput.seen = true; });
    </script></body></html>`;
  const server = await startTestServer(process.cwd(), { pages: { '/fixture': fixture } });
  t.after(() => server.close());
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await context.addInitScript(installObservers, { target: 'steady-hand', active: "window.__game?.state === 'play'", ready: "window.__game?.match?.phase === 'play'" });
  const page = await context.newPage();
  await page.goto(server.origin + '/fixture');
  await page.waitForFunction(() => window.__perf.firstUsefulMs !== null);
  assert.equal(await page.evaluate(() => __perf.readyForStartMs), null, 'a visible disabled Start control is not ready');
  await page.evaluate(() => initialize());
  await page.waitForFunction(() => window.__perf.readyForStartMs !== null);
  const early = await page.evaluate(() => ({ ...__perf, load: performance.getEntriesByType('navigation')[0].loadEventEnd, initAt, initRequestedAt }));
  assert.ok(early.firstUsefulMs < early.readyForStartMs, 'Visible screen and ready control must remain separate');
  assert.ok(early.readyForStartMs >= early.initAt && early.readyForStartMs > early.load + 200, 'Deferred initialization cannot disappear after load');
  assert.ok(early.readyForStartMs - early.initRequestedAt >= 250, 'the actual initialization delay must remain in readiness');
  assert.equal(early.playableMs, null, 'A visible enabled title is not playable');
  await page.evaluate(() => { __perf.startRequestedMs = performance.now(); });
  await page.locator('button').click();
  await page.waitForFunction(() => __perf.playableMs !== null);
  const active = await page.evaluate(() => ({ ...__perf, activeAt }));
  assert.ok(active.playableMs >= active.activeAt);
  assert.ok(active.playableMs - active.startRequestedMs >= 250, 'Natural countdown must be counted');
  assert.equal(active.inputResponsiveMs, null, 'Active rendering alone is not proof that input works');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => __perf.inputResponsiveMs !== null);
  await page.evaluate(() => { __perf.measuring = true; __perf.activityStart = performance.now(); });
  await page.waitForFunction(() => __perf.frames.length >= 5);
  await page.evaluate(() => { __game.state = 'pause'; });
  await page.waitForTimeout(80);
  const pausedCount = await page.evaluate(() => __perf.frames.length);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => __perf.frames.length), pausedCount, 'Paused frames must be excluded');
  await page.evaluate(() => { __perf.frames = []; __game.state = 'play'; });
  await page.waitForFunction(() => __perf.frames.length >= 5);
  assert.ok(await page.evaluate(() => Math.max(...__perf.frames) < 300), 'Resume must not include the idle gap');
});

async function observeFixture(t, target, html, active = 'true') {
  const server = await startTestServer(process.cwd(), { pages: { '/fixture': html } });
  t.after(() => server.close());
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await context.addInitScript(installObservers, { target, active, ready: 'true' });
  const page = await context.newPage();
  await page.goto(server.origin + '/fixture');
  return page;
}

test('portal useful screen waits for decoded fully opaque artwork, not gradient placeholders', async t => {
  const picture = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="red"/></svg>');
  const page = await observeFixture(t, 'portal', `<!doctype html><style>
    img { width:100px;height:100px;opacity:0;transition:opacity .35s linear }
    .offscreen { position:absolute;top:2000px }
    </style><nav id="chips"><a class="chip" href="#/c/speed">Speed</a></nav><div class="bento-grid"><a class="tile hero-tile"><img src="${picture}"></a>
    <a class="tile offscreen"><img src="data:,"></a></div><script>
    const img=document.querySelector('img'), decode=img.decode.bind(img);
    img.decode=()=>decode().then(()=>new Promise(resolve=>setTimeout(()=>{ window.decodedAt=performance.now();resolve(); },150)));
    img.addEventListener('transitionend',()=>{window.opaqueAt=performance.now()});
    addEventListener('load',()=>{window.loadAt=performance.now()});
    window.startFade=()=>setTimeout(()=>{img.style.opacity='1'},100);
    </script>`);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
  assert.equal(await page.evaluate(() => __perf.firstUsefulMs), null);
  await page.evaluate(() => startFade());
  await page.waitForFunction(() => __perf.firstUsefulMs !== null);
  const result = await page.evaluate(() => ({ useful: __perf.firstUsefulMs, decodedAt, opaqueAt, loadAt, opacity: getComputedStyle(document.querySelector('img')).opacity }));
  assert.equal(result.opacity, '1');
  assert.ok(result.useful >= result.decodedAt && result.useful >= result.opaqueAt);
  assert.ok(result.useful - result.loadAt > 450, 'deferred decode and fade must remain in visible readiness');
});

test('step summary formats metrics, flags zero-sample targets, and surfaces >=98% budget headroom warnings', () => {
  const rep = report();
  rep.config.targets = ['steady-hand', 'portal'];
  rep.samples.push({ target: 'portal', repetition: 1, error: 'Timeout', errors: [] });
  rep.summary = summarize(rep.samples, rep.config.targets);
  const budgets = {
    metrics: [
      { name: 'portal', bytes: 480000, limitBytes: 514000, passed: true },
      { name: 'offline-precache', bytes: 7880000, limitBytes: 8120000, passed: true },
      { name: 'shared:webgl', bytes: 8471, limitBytes: 8500, passed: true },
      { name: 'game:ok', bytes: 50000, limitBytes: 100000, passed: true }
    ]
  };
  const out = formatStepSummary(rep, budgets);
  assert.deepEqual(out.zeroSampleTargets, ['portal']);
  assert.equal(out.headroomWarnings.length, 1);
  assert.equal(out.headroomWarnings[0].name, 'shared:webgl');
  assert.deepEqual(out.guardrailWarnings, []);
  assert.match(out.markdown, /Software Runtime Performance Summary/);
  assert.match(out.markdown, /\| `steady-hand` \| ✅ 5\/5 \|/);
  assert.match(out.markdown, /\| `portal` \| ❌ 0\/5 \|/);
  assert.match(out.markdown, /`shared:webgl`.*99\.66%/);
  assert.match(out.markdown, /within performance guardrails/);
});

test('step summary emits guardrail warnings when portal useful, game p95, or heap growth exceed thresholds', () => {
  const rep = report();
  rep.config.targets = ['portal', 'steady-hand', 'rail-rush'];
  const nav = { loadMs: 200, dclMs: 180, firstUsefulMs: PERF_GUARDRAILS.portalColdUsefulMs + 420, readyForStartMs: 5500,
    startRequestedMs: 5520, playableMs: null, startToPlayableMs: null, inputResponsiveMs: 5600, startToInputMs: 80,
    scriptToInputMs: 120, httpRequests: 5, encodedBytes: 50000, dpr: 1, controlledByServiceWorker: false, fromServiceWorker: 0 };
  rep.samples.push(
    { target: 'portal', repetition: 1, errors: [], cold: nav, warm: { ...nav, firstUsefulMs: 300 },
      activity: { seconds: 5, frameCount: 150, medianFrameMs: 16, p95FrameMs: 140, maxFrameMs: 180,
        longTasks: 0, scriptMs: 40, heapMB: 10, heapGrowMB: 1.5, peakHeapMB: 12, savesPerMin: 0, restarts: 0 } },
    { target: 'rail-rush', repetition: 1, errors: [], cold: { ...nav, firstUsefulMs: 600, playableMs: 900 }, warm: { ...nav, firstUsefulMs: 400, playableMs: 700 },
      activity: { seconds: 5, frameCount: 100, medianFrameMs: 50, p95FrameMs: PERF_GUARDRAILS.gameActiveP95Ms + 15.5, maxFrameMs: 220,
        longTasks: 3, scriptMs: 90, heapMB: 20, heapGrowMB: PERF_GUARDRAILS.heapGrowMB + 3.25, peakHeapMB: 40, savesPerMin: 0, restarts: 0 } }
  );
  rep.summary = summarize(rep.samples, rep.config.targets);
  const out = formatStepSummary(rep);
  assert.deepEqual(out.zeroSampleTargets, []);
  assert.equal(out.guardrailWarnings.length, 3, 'portal useful, rail-rush p95, and rail-rush heap grow warn (portal p95 is excluded)');
  assert.deepEqual(out.guardrailWarnings.map(w => `${w.target}:${w.metric}`), [
    'portal:cold.firstUsefulMs',
    'rail-rush:activity.p95FrameMs',
    'rail-rush:activity.heapGrowMB'
  ]);
  assert.match(out.markdown, /### Performance Guardrail Warnings/);
  assert.match(out.markdown, /portal cold useful/);
  assert.match(out.markdown, /rail-rush active p95/);
  assert.match(out.markdown, /rail-rush heap grow/);
});
