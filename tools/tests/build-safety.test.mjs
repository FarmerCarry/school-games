import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const builder = fs.readFileSync(path.join(repo, 'tools/build.mjs'));
const marker = '.school-games-build.json';
const download = 'school-games-offline.zip';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'school-games-build-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file, content) => {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
    return target;
  };
  write('tools/build.mjs', builder);
  for (const helper of ['svg-data-uri.mjs', 'zip.mjs']) write('tools/lib/' + helper, fs.readFileSync(path.join(repo, 'tools/lib', helper)));
  write('index.html', '<!doctype html><html><body><script src="js/catalog.js"></script><script src="js/site.js"></script><script src="js/offline.js"></script></body></html>');
  write('js/catalog.js', 'window.GAMES = [{ slug: "demo" }];');
  write('js/site.js', 'window.portalReady = true;');
  write('js/offline.js', fs.readFileSync(path.join(repo, 'js/offline.js'), 'utf8'));
  write('games/demo/index.html', '<!doctype html><html><head><link rel="stylesheet" href="../../shared/game.css"></head><body><script src="game.js"></script></body></html>');
  write('games/demo/game.js', 'window.gameReady = true;');
  write('games/demo/thumb.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"></svg>');
  write('shared/game.css', 'body { color: blue; }');
  write('shared/fonts/LICENSE-Test.txt', 'Test font license');
  write('lib/three/three.min.js', 'window.THREE = {};');
  write('lib/three/LICENSE', 'Test library license');
  write('favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  write('manifest.webmanifest', '{"name":"Build safety fixture","start_url":"./"}');
  return { root, write };
}

function run(f, args = [], nodeArgs = []) {
  return spawnSync(process.execPath, [...nodeArgs, path.join(f.root, 'tools/build.mjs'), '--no-minify', ...args], {
    cwd: f.root, encoding: 'utf8', timeout: 30000
  });
}

function success(result) {
  assert.equal(result.status, 0, result.stderr || result.error?.message);
}

function refused(result, message = /refusing/) {
  assert.notEqual(result.status, 0, 'build must fail');
  assert.match(result.stderr, message);
}

function snapshot(root, rel = '', result = {}) {
  for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const file = rel ? rel + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      result[file + '/'] = 'directory';
      snapshot(root, file, result);
    } else if (entry.isSymbolicLink()) result[file] = 'link:' + fs.readlinkSync(path.join(root, file));
    else result[file] = fs.readFileSync(path.join(root, file)).toString('base64');
  }
  return result;
}

function noTemporaryOutput(f) {
  assert.deepEqual(fs.readdirSync(f.root).filter(name => /^\.school-games-(?:build|backup)-/.test(name)), []);
}

test('default and nested custom outputs rebuild safely without caching the ownership marker', t => {
  const f = fixture(t);
  for (const args of [[], [], ['--out', '.work/preview'], ['--out', '.work/preview']]) success(run(f, args));
  for (const directory of ['_site', '.work/preview']) {
    const root = path.join(f.root, directory);
    const inventory = JSON.parse(fs.readFileSync(path.join(root, marker), 'utf8'));
    assert.equal(inventory.producer, 'school-games/tools/build.mjs');
    assert.ok(inventory.files.includes('games/demo/index.html'));
    const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
    const precache = JSON.parse(worker.match(/^var FILES = (.+);$/m)[1]);
    // The portal is one cached file with its catalog and scripts inlined.
    assert.ok(Object.hasOwn(precache, 'index.html'));
    assert.equal(/<script[^>]+src=|<link[^>]+stylesheet/.test(fs.readFileSync(path.join(root, 'index.html'), 'utf8')), false);
    assert.equal(Object.hasOwn(precache, marker), false);
    assert.equal(worker.includes(marker), false);
    // The offline download is replaced by the next build but never cached by children's PCs.
    assert.ok(inventory.files.includes(download));
    assert.equal(Object.hasOwn(precache, download), false);
  }
  noTemporaryOutput(f);
});

test('kill-switch portals stay unregistered after worker-driven navigation', t => {
  const f = fixture(t);
  const portal = () => fs.readFileSync(path.join(f.root, '_site/index.html'), 'utf8');
  success(run(f));
  assert.ok(portal().includes('navigator.serviceWorker.register'));
  success(run(f, ['--kill-sw']));
  assert.equal(portal().includes('navigator.serviceWorker.register'), false);
  assert.ok(fs.readFileSync(path.join(f.root, '_site/sw.js'), 'utf8').includes('"games/demo/index.html"'), 'the kill switch knows the cached game pages');
  assert.ok(fs.readFileSync(path.join(f.root, '_site/sw.js'), 'utf8').includes('self.registration.unregister()'));
  success(run(f));
  assert.ok(portal().includes('navigator.serviceWorker.register'));
});

test('worker-only changes get an independent cache while unchanged builds stay deterministic', t => {
  const f = fixture(t);
  const worker = () => fs.readFileSync(path.join(f.root, '_site/sw.js'), 'utf8');
  const portal = () => fs.readFileSync(path.join(f.root, '_site/index.html'), 'utf8');
  const zipped = () => fs.readFileSync(path.join(f.root, '_site', download));
  const version = source => source.match(/^var VERSION = (.+);$/m)[1];
  const files = source => source.match(/^var FILES = (.+);$/m)[1];
  success(run(f));
  const before = worker(), beforeZip = zipped(), beforePortal = portal();
  success(run(f));
  assert.equal(worker(), before, 'an unchanged build must keep the same worker bytes');
  assert.deepEqual(zipped(), beforeZip, 'an unchanged build must keep the same offline download bytes');
  const changedBuilder = builder.toString().replace('var checkingStatus = null;', 'var checkingStatus = null; // worker-only revision');
  assert.notEqual(changedBuilder, builder.toString());
  f.write('tools/build.mjs', changedBuilder);
  success(run(f));
  const after = worker(), afterPortal = portal();
  const beforeFiles = JSON.parse(files(before)), afterFiles = JSON.parse(files(after));
  assert.deepEqual(Object.keys(afterFiles).sort(), Object.keys(beforeFiles).sort(), 'worker-only updates preserve the complete file inventory');
  const withoutPortal = entries => Object.fromEntries(Object.entries(entries).filter(([name]) => name !== 'index.html'));
  assert.deepEqual(withoutPortal(afterFiles), withoutPortal(beforeFiles), 'every non-portal asset hash remains identical');
  assert.notEqual(afterFiles['index.html'], beforeFiles['index.html'], 'the portal carries the new build identity');
  const identity = /window\.SG_OFFLINE_VERSION="([0-9a-f]{16})";/g;
  for (const [page, source, manifest] of [[beforePortal, before, beforeFiles], [afterPortal, after, afterFiles]]) {
    assert.equal((page.match(/window\.SG_OFFLINE_VERSION=/g) || []).length, 1, 'exactly one page identity assignment');
    const values = [...page.matchAll(identity)];
    assert.equal(values.length, 1, 'page identity is one deterministic 16-hex value');
    assert.equal(values[0][1], JSON.parse(version(source)), 'each portal identifies its own worker version');
    assert.equal(crypto.createHash('sha256').update(page).digest('hex').slice(0, 16), manifest['index.html'], 'the manifest verifies the final served portal bytes');
  }
  assert.equal(afterPortal.replace(identity, ''), beforePortal.replace(identity, ''), 'only the identity assignment changes in a worker-only portal update');
  assert.notEqual(version(worker()), version(before), 'worker implementation changes must use a different cache');
});

test('legacy normal and kill-switch builds without markers are recognized', t => {
  const f = fixture(t);
  // Builds without markers also predate the offline download and version.json.
  const makeLegacy = () => { for (const file of [marker, download, 'version.json']) fs.rmSync(path.join(f.root, '_site', file), { force: true }); };
  for (const args of [[], ['--kill-sw']]) {
    success(run(f, args));
    makeLegacy();
    success(run(f, args));
    assert.ok(fs.existsSync(path.join(f.root, '_site', marker)));
  }
  makeLegacy();
  f.write('_site/sw.js', `/* Emergency switch generated by tools/build.mjs --kill-sw: removes the offline cache. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    var names = await caches.keys();
    await Promise.all(names.filter(function (k) { return k.indexOf('sg-') === 0; }).map(function (k) { return caches.delete(k); }));
    await self.registration.unregister();
    var list = await self.clients.matchAll({ type: 'window' });
    list.forEach(function (c) { try { c.navigate(c.url); } catch (e) {} });
  })());
});
`);
  success(run(f));
  noTemporaryOutput(f);
});

test('invalid command lines fail before touching existing output', t => {
  const f = fixture(t);
  success(run(f));
  const before = snapshot(f.root);
  for (const args of [['--out'], ['--out', '--kill-sw'], ['--out', ''], ['--out', '_site', '--out', 'other'], ['--typo'], ['unexpected']]) {
    refused(run(f, args), /requires a directory|only be specified once|unknown build argument/);
    assert.deepEqual(snapshot(f.root), before);
  }
});

test('source, Git metadata, repository-root and outside destinations preserve every sentinel', t => {
  const f = fixture(t);
  f.write('.git/canary', 'keep Git metadata');
  f.write('docs/canary.md', 'keep documentation');
  const before = snapshot(f.root);
  for (const out of ['games', 'games/demo', 'games/new-build', 'js', 'shared', 'tools', 'docs', 'multiplayer-server', '.git', '.git/objects', '.', '..']) {
    refused(run(f, ['--out', out]));
    assert.deepEqual(snapshot(f.root), before, out);
  }
});

test('tracked files prevent replacing even an otherwise generated output directory', t => {
  const f = fixture(t);
  success(run(f));
  f.write('reports/notes.txt', 'tracked notes');
  execFileSync('git', ['init', '-q', f.root]);
  execFileSync('git', ['-C', f.root, 'add', 'reports/notes.txt', '_site/index.html']);
  const before = snapshot(f.root);
  for (const out of ['reports', '_site']) {
    refused(run(f, ['--out', out]), /tracked repository files/);
    assert.deepEqual(snapshot(f.root), before);
  }
});

test('unrelated nonempty directories and added output files are never cleared', t => {
  const f = fixture(t);
  f.write('scratch/keep.txt', 'unrelated work');
  const before = snapshot(f.root);
  refused(run(f, ['--out', 'scratch']), /non-generated output/);
  assert.deepEqual(snapshot(f.root), before);
  success(run(f));
  f.write('_site/keep.txt', 'new user file inside generated output');
  const added = snapshot(f.root);
  refused(run(f), /unrecognized file/);
  assert.deepEqual(snapshot(f.root), added);
});

test('symlink ancestors, destinations, and links inside output cannot redirect deletion', t => {
  const f = fixture(t);
  const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'school-games-build-canary-'));
  t.after(() => fs.rmSync(elsewhere, { recursive: true, force: true }));
  fs.writeFileSync(path.join(elsewhere, 'keep.txt'), 'outside repository');
  const linkType = process.platform === 'win32' ? 'junction' : 'dir';
  fs.symlinkSync(elsewhere, path.join(f.root, 'linked'), linkType);
  fs.symlinkSync(path.join(f.root, 'games'), path.join(f.root, 'source-alias'), linkType);
  const before = snapshot(f.root), external = snapshot(elsewhere);
  for (const out of ['linked', 'linked/preview', 'source-alias', 'source-alias/preview']) {
    refused(run(f, ['--out', out]), /symlink/);
    assert.deepEqual(snapshot(f.root), before);
    assert.deepEqual(snapshot(elsewhere), external);
  }
  success(run(f));
  fs.symlinkSync(elsewhere, path.join(f.root, '_site', 'linked'), linkType);
  const inside = snapshot(f.root);
  refused(run(f), /symlink/);
  assert.deepEqual(snapshot(f.root), inside);
  assert.deepEqual(snapshot(elsewhere), external);
});

test('a build failure preserves the last successful output and removes staging files', t => {
  const f = fixture(t);
  success(run(f));
  const before = snapshot(path.join(f.root, '_site'));
  fs.unlinkSync(path.join(f.root, 'js/site.js'));
  refused(run(f), /ENOENT/);
  assert.deepEqual(snapshot(path.join(f.root, '_site')), before);
  noTemporaryOutput(f);
});

test('failed publication rolls the previous output back into place', t => {
  const f = fixture(t);
  success(run(f));
  const before = snapshot(path.join(f.root, '_site'));
  f.write('js/site.js', 'window.portalReady = "new version";');
  const injection = f.write('fail-publish.cjs', `
    const fs = require('node:fs'), path = require('node:path');
    const rename = fs.renameSync;
    fs.renameSync = function (from, to) {
      if (path.basename(from).startsWith('.school-games-build-') && path.basename(to) === '_site') {
        throw new Error('injected publication failure');
      }
      return rename.call(this, from, to);
    };
  `);
  refused(run(f, [], ['--require', injection]), /injected publication failure/);
  assert.deepEqual(snapshot(path.join(f.root, '_site')), before);
  noTemporaryOutput(f);
});

test('if rollback itself fails, the previous output remains in the reported backup', t => {
  const f = fixture(t);
  success(run(f));
  const before = snapshot(path.join(f.root, '_site'));
  const injection = f.write('fail-restore.cjs', `
    const fs = require('node:fs'), path = require('node:path');
    const rename = fs.renameSync;
    fs.renameSync = function (from, to) {
      if (/^\\.school-games-(build|backup)-/.test(path.basename(from)) && path.basename(to) === '_site') {
        throw new Error('injected replacement/restore failure');
      }
      return rename.call(this, from, to);
    };
  `);
  const result = run(f, [], ['--require', injection]);
  refused(result, /previous build is preserved at/);
  const backup = fs.readdirSync(f.root).find(name => name.startsWith('.school-games-backup-'));
  assert.ok(backup);
  assert.deepEqual(snapshot(path.join(f.root, backup)), before);
  assert.ok(result.stderr.includes(path.join(f.root, backup)));
  assert.equal(fs.readdirSync(f.root).some(name => name.startsWith('.school-games-build-')), false);
});


test('SG_TELEMETRY_URL reaches the portal only, is checked first, and changes nothing when unset or empty', t => {
  const f = fixture(t);
  f.write('index.html', '<!doctype html><html><body><script src="js/catalog.js"></script><script src="js/telemetry.js"></script>' +
    '<script src="js/site.js"></script><script src="js/offline.js"></script></body></html>');
  f.write('js/telemetry.js', 'window.sinkLoaded = true;');
  const unset = { ...process.env };
  delete unset.SG_TELEMETRY_URL;
  const build = (value, args = []) => spawnSync(process.execPath, [path.join(f.root, 'tools/build.mjs'), '--no-minify', ...args], {
    cwd: f.root, encoding: 'utf8', timeout: 30000, env: value === undefined ? unset : { ...unset, SG_TELEMETRY_URL: value }
  });
  const site = () => snapshot(path.join(f.root, '_site'));
  const text = (files, name) => Buffer.from(files[name], 'base64').toString('utf8');

  success(build(undefined));
  const plain = site();
  assert.ok(Object.values(plain).every(data => !Buffer.from(data, 'base64').includes('SG_TELEMETRY')), 'unset: nothing added');
  // GitHub passes an unset repository variable as an empty string.
  success(build(''));
  assert.deepEqual(site(), plain, 'empty is the same as unset, byte for byte');

  const url = 'https://ingest.example.org/v1/batch?school=north-2';
  const result = build(url);
  success(result);
  assert.match(result.stdout, /telemetry: the portal sends anonymous play statistics to ingest\.example\.org/);
  const on = site();
  const portal = text(on, 'index.html');
  assert.equal(portal.split('window.SG_TELEMETRY=').length, 2, 'injected once');
  assert.ok(portal.includes('<script>window.SG_TELEMETRY={url:' + JSON.stringify(url) + '};\nwindow.sinkLoaded = true;</script>'),
    'right before the sender, in its own inline script');
  assert.ok(!portal.includes('allowLocal'), 'never allowLocal');
  for (const name of ['games/demo/index.html', 'sw.js']) {
    assert.ok(!text(on, name).includes('SG_TELEMETRY') && !text(on, name).includes('ingest.example.org'), name + ' gets nothing');
  }
  // Only the portal, the worker's version and the download that holds them change.
  assert.deepEqual(Object.keys(on).filter(name => on[name] !== plain[name]).sort(), ['index.html', 'school-games-offline.zip', 'sw.js', 'version.json']);
  assert.deepEqual(Object.keys(on).sort(), Object.keys(plain).sort());

  // The emergency switch never sends: no address in a --kill-sw build.
  success(build(url, ['--kill-sw', '--out', '.work/kill']));
  assert.ok(!fs.readFileSync(path.join(f.root, '.work/kill/index.html'), 'utf8').includes('SG_TELEMETRY'));

  // Anything but a plain https:// address is refused before any output is touched.
  for (const bad of ['http://ingest.example.org/v1', 'ingest.example.org', '//ingest.example.org', 'https://', ' https://ingest.example.org',
    'https://ingest.example.org/"', "https://ingest.example.org/'", 'https://ingest.example.org/a b', 'https://ingest.example.org/\n',
    'https://ingest.example.org/</script>', 'https://ingest.example.org/<!--', 'https://ingest.example.org\\x', 'https://ingest.example.org/`',
    'https://user:secret@ingest.example.org/', 'https://ingést.example.org/', 'javascript:alert(1)', 'https://' + 'a'.repeat(190) + '.example.org']) {
    refused(build(bad), /SG_TELEMETRY_URL must be an https:\/\/ address/);
    assert.deepEqual(site(), on, 'refused: ' + JSON.stringify(bad));
    noTemporaryOutput(f);
  }
  // A portal without the sender cannot be given an address.
  f.write('index.html', '<!doctype html><html><body><script src="js/catalog.js"></script><script src="js/site.js"></script><script src="js/offline.js"></script></body></html>');
  refused(build(url), /SG_TELEMETRY_URL is set, but index\.html does not load js\/telemetry\.js/);
  assert.deepEqual(site(), on);
  noTemporaryOutput(f);
});

test('artkit, gfx, juice and webgl stay external and versioned, while other shared scripts inline and remote scripts fail', t => {
  const f = fixture(t);
  const artSrc = 'window.Kit=window.Kit||{};window.Kit.art={marker:"ARTKIT_MARKER_9f3"};\n';
  const gfxSrc = 'window.Kit=window.Kit||{};window.Kit.gfx={marker:"GFX_MARKER_2b8"};\n';
  const juiceSrc = 'window.Juice={marker:"JUICE_MARKER_7a2"};\n';
  const webglSrc = 'window.Kit=window.Kit||{};window.Kit.webgl={marker:"WEBGL_MARKER_4c1"};\n';
  f.write('shared/artkit.js', artSrc);
  f.write('shared/gfx.js', gfxSrc);
  f.write('shared/juice.js', juiceSrc);
  f.write('shared/webgl.js', webglSrc);
  f.write('shared/nope.js', 'window.nope = true;\n');
  f.write('tools/artkit-demo.html', '<!doctype html><title>art demo</title>');
  f.write('index.html', '<!doctype html><html><body>' +
    '<script src="js/catalog.js"></script><script src="shared/juice.js"></script>' +
    '<script src="js/site.js"></script><script src="js/offline.js"></script></body></html>');
  f.write('games/demo/index.html', '<!doctype html><html><body>' +
    '<script src="../../shared/artkit.js"></script>' +
    '<script src="../../shared/gfx.js"></script>' +
    '<script src="../../shared/juice.js"></script>' +
    '<script src="../../shared/webgl.js"></script>' +
    '<script src="../../lib/three/three.min.js"></script>' +
    '<script src="game.js"></script></body></html>');
  success(run(f));
  const portal = fs.readFileSync(path.join(f.root, '_site/index.html'), 'utf8');
  const html = fs.readFileSync(path.join(f.root, '_site/games/demo/index.html'), 'utf8');
  const worker = fs.readFileSync(path.join(f.root, '_site/sw.js'), 'utf8');
  for (const [rel, src, marker] of [
    ['shared/artkit.js', artSrc, 'ARTKIT_MARKER_9f3'],
    ['shared/gfx.js', gfxSrc, 'GFX_MARKER_2b8'],
    ['shared/juice.js', juiceSrc, 'JUICE_MARKER_7a2'],
    ['shared/webgl.js', webglSrc, 'WEBGL_MARKER_4c1']
  ]) {
    const built = fs.readFileSync(path.join(f.root, '_site', rel), 'utf8');
    const version = crypto.createHash('sha256').update(built).digest('hex').slice(0, 8);
    assert.equal(built, src);
    assert.match(html, new RegExp('src="../../' + rel.replace('.', '\\.') + '\\?v=' + version + '"'));
    assert.equal(html.includes(marker), false, rel + ' is not inlined into the game page');
    assert.ok(worker.includes('"' + rel + '"'), rel + ' is precached');
    if (rel === 'shared/juice.js') {
      assert.match(portal, new RegExp('src="shared/juice\\.js\\?v=' + version + '"'));
      assert.equal(portal.includes(marker), false, 'juice.js is not inlined into the portal');
    }
  }
  assert.match(html, /src="\.\.\/\.\.\/lib\/three\/three\.min\.js"/);
  assert.ok(html.includes('window.gameReady = true'));
  assert.equal(fs.existsSync(path.join(f.root, '_site/tools/artkit-demo.html')), false);
  assert.equal(fs.existsSync(path.join(f.root, '_site/artkit-demo.html')), false);
  success(run(f, ['--kill-sw', '--out', '.work/kill']));
  const killSw = fs.readFileSync(path.join(f.root, '.work/kill/sw.js'), 'utf8');
  for (const rel of ['shared/artkit.js', 'shared/gfx.js', 'shared/juice.js', 'shared/webgl.js']) {
    assert.ok(killSw.includes('"' + rel + '"'), rel + ' is in kill-sw OWN_FILES');
  }
  f.write('games/demo/index.html', '<!doctype html><html><body><script src="../../shared/nope.js"></script><script src="game.js"></script></body></html>');
  success(run(f));
  const inlined = fs.readFileSync(path.join(f.root, '_site/games/demo/index.html'), 'utf8');
  assert.equal(inlined.includes('shared/nope.js'), false);
  assert.ok(inlined.includes('window.nope = true'));
  f.write('games/demo/index.html', '<!doctype html><html><body><script src="https://example.com/extra.js"></script><script src="game.js"></script></body></html>');
  refused(run(f), /scripts left un-inlined/);
});

test('portal build splits catalog details, removes SSG dead fallback DOM/handlers, puts details & flagship webp in CORE, and deduplicates SW OWN_FILES', t => {
  const f = fixture(t);
  f.write('index.html', '<!doctype html><html><head><title>t</title></head><body><a id="logo"></a><nav id="chips"></nav><main id="app"></main><script src="js/catalog.js"></script><script src="js/site.js"></script><script src="js/offline.js"></script></body></html>');
  f.write('js/catalog.js', "window.SITE={name:'ألعاب الفسحة',tagline:''};window.CATEGORIES=[{id:'arcade',label:'أركيد',icon:'👾'}];window.GAMES=[{slug:'demo',title:'تجربة',en:'Demo Game',blurb:'وصف اللعبة',tip:'نصيحة',controls:[{keys:['مسافة'],action:'قفز'}],cats:['arcade'],players:'1',color:'#4f7cff',starter:true,inputStyle:'one-button'}];");
  f.write('games/demo/grip.webp', Buffer.from('RIFFdemoWEBP'));
  success(run(f));
  const portal = fs.readFileSync(path.join(f.root, '_site/index.html'), 'utf8');
  assert.ok(portal.includes('sg-has-recent'), 'SSG head guard prevents returning-visit starter CLS');
  assert.equal(portal.includes('Demo Game'), false, 'unused English dashboard name (en) is stripped from built portal');
  assert.equal(portal.includes('وصف اللعبة'), false, 'play-page blurb is split out of built portal HTML');
  assert.equal(portal.includes('نصيحة'), false, 'play-page tip is split out of built portal HTML');
  assert.equal(portal.includes('class="fb"'), false, 'SSG bento tiles omit dead fallback .fb DOM');
  assert.equal(/\bon(?:load|error)=/i.test(portal), false, 'SSG portal omits inline onload/onerror attributes');
  assert.ok(portal.includes('تجربة'), 'Arabic title stays intact');
  const detailsPath = path.join(f.root, '_site/js/catalog-details.js');
  assert.equal(fs.existsSync(detailsPath), true, 'js/catalog-details.js is emitted alongside the portal');
  const details = fs.readFileSync(detailsPath, 'utf8');
  const detailsVer = crypto.createHash('sha256').update(details).digest('hex').slice(0, 8);
  assert.ok(portal.includes('window.SG_CATALOG_DETAILS_URL="js/catalog-details.js?v=' + detailsVer + '";'), 'portal receives versioned catalog details URL');
  assert.ok(details.includes('وصف اللعبة') && details.includes('نصيحة') && details.includes('قفز'), 'catalog details carries blurb, tip, and controls');
  assert.equal(details.includes('Demo Game'), false, 'unused en stays out of catalog details too');
  const sw = fs.readFileSync(path.join(f.root, '_site/sw.js'), 'utf8');
  const files = JSON.parse(sw.match(/^var FILES = (.+);$/m)[1]);
  const core = JSON.parse(sw.match(/^var CORE = (.+);$/m)[1]);
  assert.ok(Object.hasOwn(files, 'js/catalog-details.js'), 'catalog details is precached in FILES');
  assert.ok(core.includes('js/catalog-details.js'), 'catalog details is included in Phase-1 CORE');
  assert.ok(core.includes('games/demo/grip.webp'), 'flagship starter .webp asset is included in Phase-1 CORE');
  assert.match(sw, /^var OWN_FILES = Object\.keys\(FILES\);$/m, 'normal sw.js deduplicates OWN_FILES');
  success(run(f, ['--kill-sw', '--out', '.work/kill']));
  const killSw = fs.readFileSync(path.join(f.root, '.work/kill/sw.js'), 'utf8');
  assert.match(killSw, /^var OWN_FILES = \[/m, 'kill-switch sw.js retains explicit OWN_FILES array');
  assert.ok(killSw.includes('"js/catalog-details.js"'), 'kill-switch OWN_FILES includes js/catalog-details.js');
});


test('game bundles preserve blocking order, relative font URLs and independent cache versions', t => {
  const f = fixture(t);
  const link = name => '<link rel="stylesheet" href="../../shared/' + name + '.css">';
  const script = name => '<script src="../../shared/' + name + '.js"></script>';
  const chain = (...names) => names.map(script).join('\n');
  f.write('shared/game.css', '@font-face { font-family: Test; src: url("fonts/test.woff2"); }');
  f.write('shared/arcade.css', '.menu { font-family: Test; }');
  f.write('shared/fonts/test.woff2', 'fixture');
  for (const name of ['kit', 'juice', 'scene', 'toys', 'arcade']) {
    f.write('shared/' + name + '.js', 'window.trace.push("' + name + '")');
  }
  f.write('games/demo/index.html', '<head>' + link('game') + '\n' + link('arcade') +
    '</head><body>' + chain('kit', 'juice', 'scene', 'toys', 'arcade') + '</body>');
  f.write('games/demo/classic.html', script('kit') + '<script src="game.js"></script>' + script('juice'));
  const built = name => fs.readFileSync(path.join(f.root, '_site', name), 'utf8');
  const page = () => built('games/demo/index.html');
  success(run(f));
  const first = page();
  for (const name of ['play.js', 'play.css', 'world.js']) {
    const rel = 'shared/' + name;
    const hash = crypto.createHash('sha256').update(built(rel)).digest('hex').slice(0, 8);
    assert.ok(first.includes(rel + '?v=' + hash));
  }
  assert.ok(built('shared/play.css').includes('url("fonts/test.woff2")'));
  const trace = [];
  for (const name of ['play', 'world']) vm.runInNewContext(built('shared/' + name + '.js'), { window: { trace } });
  assert.deepEqual(trace, ['kit', 'juice', 'scene', 'toys', 'arcade']);
  const classic = built('games/demo/classic.html');
  assert.doesNotMatch(classic, /shared\/play\.js/);
  assert.match(classic, /push\("kit"\).*gameReady.*shared\/juice\.js/s);
  f.write('shared/toys.js', 'window.trace.push("new toys")');
  success(run(f));
  assert.notEqual(first, page());
  const normalize = text => text.replace(/world\.js\?v=[a-f0-9]{8}/, 'world.js');
  assert.equal(normalize(first), normalize(page()));
});
