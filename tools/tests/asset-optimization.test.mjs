import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import vm from 'node:vm';
import { svgDataUri } from '../lib/svg-data-uri.mjs';
import { launchChromium } from '../browser.mjs';
import { withPageDeadline } from '../page-wait.mjs';
import { startTestServer } from '../test-server.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('SVG URI insertion cannot escape an img attribute or inline JSON script', async t => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40"><style><![CDATA[/* </script><!-- <script> " & */]]></style><rect width="40" height="40" fill="#ff00ff"/><text x="0" y="20">ألعاب &amp; " # % ?</text></svg>`;
  const uri = svgDataUri(svg);
  const browser = await launchChromium(); t.after(() => browser.close());
  const page = await browser.newPage();
  const table = JSON.stringify({ sample: uri }).replace(/<\//g, '<\\/');
  await page.setContent('<!doctype html><meta charset="utf-8"><script>window.thumbs=' + table + ';window.prefixReached=true;</script><script>window.afterReached=true;</script><div id="images"></div>');
  // decode() is allowed to stay pending. The element is in the document, but a
  // deferred decode still never rejects, and page.evaluate will not time it out.
  const result = await withPageDeadline(page, async uri => {
    const box = document.getElementById('images'); box.innerHTML = '<img src="' + thumbs.sample + '">';
    await box.firstElementChild.decode();
    return { prefixReached, afterReached, same: thumbs.sample === uri, count: box.childElementCount, tag: box.firstElementChild.tagName, loaded: box.firstElementChild.naturalWidth };
  }, 8000, 'svg attribute image.decode()', uri);
  assert.deepEqual(result, { prefixReached: true, afterReached: true, same: true, count: 1, tag: 'IMG', loaded: 40 });
});

test('every optimized thumbnail renders exactly the same pixels as its editable source', async t => {
  const thumbnails = fs.readdirSync(path.join(repo, 'games')).flatMap(slug => {
    const file = path.join(repo, 'games', slug, 'thumb.svg');
    if (!fs.existsSync(file)) return [];
    const source = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
    const optimized = svgDataUri(source);
    assert.equal(svgDataUri(source.replace(/\n/g, '\r\n')), optimized, slug + ': CRLF encoding differs');
    return [{ slug, original: 'data:image/svg+xml;base64,' + Buffer.from(source).toString('base64'),
      windows: 'data:image/svg+xml;base64,' + Buffer.from(source.replace(/\n/g, '\r\n')).toString('base64'), optimized }];
  });
  const catalog = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(repo, 'js/catalog.js'), 'utf8'), catalog);
  assert.deepEqual(thumbnails.map(thumb => thumb.slug).sort(), Array.from(catalog.window.GAMES, game => game.slug).sort(), 'every catalog thumbnail is covered');
  // A static font fixture avoids the live portal concurrently rasterizing its
  // lazy thumbnails/animations while the exact artwork comparisons run.
  const server = await startTestServer(repo, { pages: { '/artwork-fonts': '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/shared/game.css"><p style="font:700 32px Fredoka">ألعاب A</p>' } });
  t.after(() => server.close());
  const browser = await launchChromium();
  t.after(() => browser.close());
  const page = await browser.newPage();
  // page.evaluate has no Playwright timeout. A font promise or img.decode()
  // that never settles used to sit here until the 10-minute file limit.
  const withDeadline = async (work, ms, message) => {
    let timer;
    // Closing the page makes a stuck decode reject. Otherwise browser.close()
    // waits out the rest of the file limit after this clock has already fired.
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        page.close().catch(() => {});
        reject(new Error(message));
      }, ms);
    });
    try {
      return await Promise.race([work, timeout]);
    } finally { clearTimeout(timer); }
  };
  await page.goto(server.origin + '/artwork-fonts', { timeout: 15000 }).catch(error => {
    throw new Error('Artwork font page did not finish loading within 15s', { cause: error });
  });
  const comparison = await withDeadline(page.evaluate(async thumbnails => {
    const pending = (promise, ms, label) => {
      let timer;
      return Promise.race([
        promise,
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(label + ' timed out after ' + ms + 'ms')), ms); })
      ]).finally(() => clearTimeout(timer));
    };
    // fonts.ready only fulfills. Split unicode-range faces for one family can
    // leave that promise pending, so a stalled load has to fail on its own clock.
    const sample = 'ألعاب A';
    await pending(document.fonts.load('500 32px Fredoka', sample), 8000, 'Fredoka 500 load (fonts.status=' + document.fonts.status + ')');
    await pending(document.fonts.load('700 32px Fredoka', sample), 8000, 'Fredoka 700 load (fonts.status=' + document.fonts.status + ')');
    await pending(document.fonts.ready, 8000, 'document.fonts.ready (fonts.status=' + document.fonts.status + ')');
    // The portal inserts each thumbnail into the live document. A detached
    // img.decode() can stay pending forever: Chromium may defer the decode
    // until the element has a box, and the promise is neither fulfilled nor
    // rejected. A fresh canvas per variant avoids a reused 2D context keeping
    // filtered SVG pixels from the previous thumbnail.
    const host = document.createElement('div');
    document.body.appendChild(host);
    async function pixels(src, label) {
      host.innerHTML = '<img src="' + src + '">';
      const image = host.firstElementChild;
      await pending(image.decode(), 8000, label + ' image.decode()');
      if (!image.naturalWidth) throw new Error(label + ' produced no pixels (naturalWidth=0)');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 400;
      canvas.getContext('2d').drawImage(image, 0, 0, 400, 400);
      return { png: canvas.toDataURL(), rgba: canvas.getContext('2d').getImageData(0, 0, 400, 400).data };
    }
    const differences = [], pngOnlyDifferences = [];
    const unequalPixels = (left, right) => left.rgba.some((channel, index) => channel !== right.rgba[index]);
    for (const { slug, original, windows, optimized } of thumbnails) {
      const expected = await pixels(original, slug + ' original');
      const actual = await pixels(optimized, slug + ' optimized'), crlf = await pixels(windows, slug + ' windows');
      const changed = unequalPixels(expected, actual), windowsChanged = unequalPixels(expected, crlf);
      if (changed || windowsChanged) differences.push({ slug, changed, windowsChanged, original: expected.png, optimized: actual.png, windows: crlf.png });
      else if (expected.png !== actual.png || expected.png !== crlf.png) pngOnlyDifferences.push(slug);
    }
    host.remove();
    return { differences, pngOnlyDifferences, count: thumbnails.length, fonts: document.fonts.status };
  }, thumbnails), 90000, 'Thumbnail pixel comparison did not return within 90s (a font load or image.decode() is still pending in the page)');
  const evidence = path.join(repo, '.work/performance/asset-pixel-differences');
  fs.mkdirSync(evidence, { recursive: true });
  for (const difference of comparison.differences) for (const variant of ['original', 'optimized', 'windows']) {
    fs.writeFileSync(path.join(evidence, difference.slug + '-' + variant + '.png'), Buffer.from(difference[variant].split(',')[1], 'base64'));
  }
  const differences = comparison.differences.map(({ slug, changed, windowsChanged }) => ({ slug, changed, windowsChanged }));
  fs.writeFileSync(path.join(evidence, 'report.json'), JSON.stringify({ ...comparison, differences }, null, 2) + '\n');
  // Compare every RGBA channel exactly. PNG container/compressor differences
  // are recorded separately and must not be mistaken for different pixels.
  assert.deepEqual(differences, []);
});

function buildFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'school-games-artwork-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file, content) => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  };
  for (const file of ['tools/build.mjs', 'tools/check-all.mjs', 'tools/lib/svg-data-uri.mjs', 'tools/lib/zip.mjs', 'tools/lib/network-rules.mjs']) write(file, fs.readFileSync(path.join(repo, file)));
  write('index.html', '<!doctype html><body><script src="js/catalog.js"></script><script src="js/site.js"></script></body>');
  write('js/catalog.js', 'window.GAMES=[{slug:"demo"}];');
  write('js/site.js', 'window.ready=true;');
  write('js/telemetry.js', 'window.SGTelemetry={};'); // check-all reads the one allowed sender
  write('games/demo/index.html', '<!doctype html><body>Demo</body>');
  write('games/demo/thumb.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect fill="#ff00ff" width="400" height="400"/></svg>');
  write('shared/fonts/LICENSE-Test.txt', 'Test font license');
  write('tools/browser.mjs', 'export async function launchChromium() { return { isConnected: () => true, close: async () => {} }; }\n');
  write('tools/test-server.mjs', 'export async function startTestServer() { return { origin: "http://127.0.0.1:0", close: async () => {} }; }\n');
  write('tools/playtest.mjs', 'export const PLAYTEST_BROWSER_ARGS = [];\nexport async function runPlaytest() { return { ok: true, pageErrors: [], consoleErrors: [], externalRequests: [], failedRequests: [], harnessErrors: [], notes: [] }; }\n');
  const built = spawnSync(process.execPath, ['tools/build.mjs', '--no-minify'], { cwd: root, encoding: 'utf8', timeout: 30000 });
  assert.equal(built.status, 0, built.stderr);
  return { root, write, portal: fs.readFileSync(path.join(root, '_site/index.html'), 'utf8') };
}

function checkFixture(f) {
  return spawnSync(process.execPath, ['tools/check-all.mjs'], {
    cwd: f.root, encoding: 'utf8', timeout: 30000, env: { ...process.env, SG_ROOT: '_site' }
  });
}

test('release smoke rejects missing, changed and unknown embedded thumbnails', t => {
  const f = buildFixture(t);
  const good = JSON.parse(f.portal.match(/window\.SG_THUMBS=(\{[^\r\n]*\});/)[1]);
  // The untouched fixture passes, so each failure below is the check's own, not a crash.
  const control = checkFixture(f);
  assert.equal(control.status, 0, control.stderr);
  for (const [table, message] of [
    [{}, /missing embedded thumbnail/],
    [{ demo: good.demo.replace('%23ff00ff', '%23000000') }, /does not match its source/],
    [{ ...good, unknown: good.demo }, /has no catalog entry/]
  ]) {
    f.write('_site/index.html', f.portal.replace(/window\.SG_THUMBS=(\{[^\r\n]*\});/, 'window.SG_THUMBS=' + JSON.stringify(table) + ';'));
    const checked = checkFixture(f);
    assert.equal(checked.status, 1);
    assert.match(checked.stderr, message);
  }
});

test('release smoke verifies two-tier thumbnails: Tier-1 embedded and Tier-2 disk thumb.svg', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'school-games-twotier-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file, content) => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  };
  for (const file of ['tools/build.mjs', 'tools/check-all.mjs', 'tools/lib/svg-data-uri.mjs', 'tools/lib/zip.mjs', 'tools/lib/network-rules.mjs']) {
    write(file, fs.readFileSync(path.join(repo, file)));
  }
  const slugs = Array.from({ length: 12 }, (_, i) => `g${i + 1}`);
  const catalog = slugs.map((slug, i) => ({
    slug, title: 'لعبة ' + (i + 1), color: '#4f7cff', cats: ['arcade'], players: '1', inputStyle: 'one-button',
    ...(i === 0 ? { starter: true } : i <= 9 ? { hot: i } : {})
  }));
  write('index.html', '<!doctype html><html><head><title>t</title></head><body><a id="logo"></a><nav id="chips"></nav><main id="app"></main><script src="js/catalog.js"></script><script src="js/site.js"></script></body></html>');
  write('js/catalog.js', `window.SITE={name:'ألعاب الفسحة',tagline:''};window.CATEGORIES=[{id:'arcade',label:'أركيد',icon:'👾'}];window.GAMES=${JSON.stringify(catalog)};`);
  write('js/site.js', 'window.ready=true;');
  write('js/telemetry.js', 'window.SGTelemetry={};');
  for (const slug of slugs) {
    write(`games/${slug}/index.html`, `<!doctype html><body>${slug}</body>`);
    write(`games/${slug}/thumb.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">\n  <!-- editable comment -->\n  <rect fill="#4f7cff" width="400" height="400"/>\n  <title>${slug}</title>\n</svg>\n`);
  }
  write('shared/fonts/LICENSE-Test.txt', 'Test font license');
  write('tools/browser.mjs', 'export async function launchChromium() { return { isConnected: () => true, close: async () => {} }; }\n');
  write('tools/test-server.mjs', 'export async function startTestServer() { return { origin: "http://127.0.0.1:0", close: async () => {} }; }\n');
  write('tools/playtest.mjs', 'export const PLAYTEST_BROWSER_ARGS = [];\nexport async function runPlaytest() { return { ok: true, pageErrors: [], consoleErrors: [], externalRequests: [], failedRequests: [], harnessErrors: [], notes: [] }; }\n');

  const built = spawnSync(process.execPath, ['tools/build.mjs', '--no-minify'], { cwd: root, encoding: 'utf8', timeout: 30000 });
  assert.equal(built.status, 0, built.stderr);
  // Tier-1 (g1 starter + g2..g10 top 9 hot) are embedded in SSG HTML and NOT copied to disk;
  // Tier-2 (g11, g12) are compacted to _site/games/<slug>/thumb.svg.
  const portal = fs.readFileSync(path.join(root, '_site/index.html'), 'utf8');
  assert.ok(portal.includes('data-ssg="home"'), 'built portal includes SSG home shell');
  assert.equal(fs.existsSync(path.join(root, '_site/games/g2/thumb.svg')), false, 'Tier-1 thumb stays inlined');
  assert.equal(fs.existsSync(path.join(root, '_site/games/g11/thumb.svg')), true, 'Tier-2 thumb ships on disk');
  assert.equal(fs.existsSync(path.join(root, '_site/games/g12/thumb.svg')), true, 'Tier-2 thumb ships on disk');
  assert.equal(fs.readFileSync(path.join(root, '_site/games/g11/thumb.svg'), 'utf8').includes('<!--'), false, 'Tier-2 thumb strips XML comments');
  const control = spawnSync(process.execPath, ['tools/check-all.mjs'], { cwd: root, encoding: 'utf8', timeout: 30000, env: { ...process.env, SG_ROOT: '_site' } });
  assert.equal(control.status, 0, control.stderr);

  // Corrupting a Tier-2 disk thumb must fail release smoke.
  write('_site/games/g11/thumb.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"></svg>');
  const stale = spawnSync(process.execPath, ['tools/check-all.mjs'], { cwd: root, encoding: 'utf8', timeout: 30000, env: { ...process.env, SG_ROOT: '_site' } });
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /g11: built Tier-2 thumb\.svg does not match its source/);

  // Removing a Tier-2 disk thumb must fail release smoke.
  fs.unlinkSync(path.join(root, '_site/games/g11/thumb.svg'));
  const missing = spawnSync(process.execPath, ['tools/check-all.mjs'], { cwd: root, encoding: 'utf8', timeout: 30000, env: { ...process.env, SG_ROOT: '_site' } });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /g11: missing built Tier-2 thumb\.svg/);
});
