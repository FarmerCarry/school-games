import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MANIFEST_PATH = path.join(REPO, 'tools/three-exports.json');
const BUNDLE_PATH = path.join(REPO, 'lib/three/three.min.js');
const LICENSE_PATH = path.join(REPO, 'lib/three/LICENSE');

function loadManifest() {
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
}

function walkSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSourceFiles(full, out);
    else if (/\.(html|js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function find3DGameDirs() {
  const gamesRoot = path.join(REPO, 'games');
  const dirs = [];
  for (const entry of fs.readdirSync(gamesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const gameDir = path.join(gamesRoot, entry.name);
    const files = walkSourceFiles(gameDir);
    const usesThree = files.some(fp => {
      const src = fs.readFileSync(fp, 'utf8');
      return src.includes('lib/three/three.min.js') || /\bTHREE\b/.test(src);
    });
    if (usesThree) dirs.push(gameDir);
  }
  return dirs.sort();
}

function scanReferencedSymbols(files) {
  const referenced = new Set();
  const dynamicAccess = [];
  for (const fp of files) {
    const src = fs.readFileSync(fp, 'utf8');
    const rel = path.relative(REPO, fp);
    if (/\bTHREE\s*\[/.test(src)) dynamicAccess.push(rel);

    const aliases = new Set(['THREE']);
    for (const m of src.matchAll(/(?:\b(?:const|let|var)\s+|,\s*)([A-Za-z_$][\w$]*)\s*=\s*(?:[A-Za-z_$][\w$]*\.)?THREE\b/g)) {
      aliases.add(m[1]);
    }
    for (const m of src.matchAll(/\b(?:const|let|var)\s*\{([^}]+)\}\s*=\s*(?:[A-Za-z_$][\w$]*\.)?THREE\b/g)) {
      for (const part of m[1].split(',')) {
        const key = part.trim().split(/[\s:=]/)[0];
        if (/^[A-Za-z_$][\w$]*$/.test(key)) referenced.add(key);
      }
    }
    for (const alias of aliases) {
      const re = new RegExp(`\\b${alias}\\.([A-Za-z_$][\\w$]*)`, 'g');
      for (const m of src.matchAll(re)) referenced.add(m[1]);
    }
  }
  return { referenced, dynamicAccess };
}

test('tools/three-exports.json is sorted, unique, and pins Three.js r159', () => {
  const manifest = loadManifest();
  assert.equal(manifest.format, 1);
  assert.equal(manifest.threeVersion, '0.159.0');
  assert.ok(Array.isArray(manifest.exports) && manifest.exports.length > 0);
  assert.deepEqual(manifest.exports, [...new Set(manifest.exports)].sort(), 'exports must be unique and sorted');
  assert.ok(manifest.exports.includes('REVISION'), 'manifest must include REVISION');
});

test('every THREE.* symbol referenced by 3D games and shared/webgl.js is listed in tools/three-exports.json', () => {
  const manifest = loadManifest();
  const manifestSet = new Set(manifest.exports);
  const gameDirs = find3DGameDirs();
  assert.ok(gameDirs.length >= 8, `expected at least 8 3D games, found ${gameDirs.length}`);

  const files = [path.join(REPO, 'shared/webgl.js'), path.join(REPO, 'shared/scene.js')];
  for (const dir of gameDirs) walkSourceFiles(dir, files);

  const { referenced, dynamicAccess } = scanReferencedSymbols(files);
  assert.deepEqual(dynamicAccess, [], `dynamic THREE[...] lookups break tree-shaking: ${dynamicAccess.join(', ')}`);

  const missing = [...referenced].filter(sym => !manifestSet.has(sym)).sort();
  assert.deepEqual(missing, [], `missing from tools/three-exports.json (rebuild via node tools/build-three.mjs): ${missing.join(', ')}`);

  const unused = manifest.exports.filter(sym => sym !== 'REVISION' && !referenced.has(sym));
  assert.deepEqual(unused, [], `unused symbols in tools/three-exports.json: ${unused.join(', ')}`);
});

test('lib/three/three.min.js exports exact manifest on global THREE, REVISION 159, MIT notice, and zero network APIs', () => {
  const manifest = loadManifest();
  const code = fs.readFileSync(BUNDLE_PATH, 'utf8');

  assert.equal(fs.existsSync(LICENSE_PATH), true, 'lib/three/LICENSE must exist');
  assert.match(code.slice(0, 200), /MIT License:\s*lib\/three\/LICENSE/, 'bundle must keep MIT license banner referencing lib/three/LICENSE');

  assert.doesNotMatch(code, /\bfetch\b/, 'tree-shaken Three.js must not include fetch');
  assert.doesNotMatch(code, /\bXMLHttpRequest\b/, 'tree-shaken Three.js must not include XMLHttpRequest');
  assert.doesNotMatch(code, /\bWebSocket\b/, 'tree-shaken Three.js must not include WebSocket');

  const ctx = vm.createContext({
    console, Math, Date, Number, String, Boolean, Array, Object, Symbol,
    Map, Set, WeakMap, WeakSet, Promise,
    Float32Array, Float64Array, Int8Array, Uint8Array, Uint8ClampedArray,
    Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer,
    Error, TypeError, RangeError
  });
  ctx.self = ctx;
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.runInContext(code, ctx, { filename: 'lib/three/three.min.js' });

  assert.equal(typeof ctx.THREE, 'object');
  assert.equal(ctx.THREE.REVISION, '159');
  for (const sym of manifest.exports) {
    assert.notEqual(ctx.THREE[sym], undefined, `THREE.${sym} must be exported by lib/three/three.min.js`);
  }
  assert.deepEqual(Object.keys(ctx.THREE).sort(), manifest.exports, 'THREE global must match manifest exports exactly');
});
