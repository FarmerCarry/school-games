#!/usr/bin/env node
/*
 * Reproducibly builds the custom tree-shaken Three.js IIFE bundle at
 * lib/three/three.min.js using the exact symbol manifest in
 * tools/three-exports.json.
 *
 * Usage:
 *   node tools/build-three.mjs [--out <path>]
 *
 * Resolves esbuild and three@<version> from node_modules when present with the
 * matching version, or installs them into a disposable temp directory that is
 * removed after bundling (zero workspace node_modules churn).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST_PATH = path.join(ROOT, 'tools/three-exports.json');
const DEFAULT_OUT = path.join(ROOT, 'lib/three/three.min.js');

const args = process.argv.slice(2);
let outPath = DEFAULT_OUT;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out' && args[i + 1]) {
    outPath = path.resolve(ROOT, args[++i]);
  } else {
    throw new Error(`Unknown argument: ${args[i]}`);
  }
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
if (manifest.format !== 1 || typeof manifest.threeVersion !== 'string' || !Array.isArray(manifest.exports) || !manifest.exports.length) {
  throw new Error('Invalid tools/three-exports.json manifest');
}
const threeVersion = manifest.threeVersion;
const expectedRevision = threeVersion.split('.')[1];
const exportsList = [...manifest.exports];
const sortedExports = [...new Set(exportsList)].sort();
if (exportsList.length !== sortedExports.length || exportsList.some((s, i) => s !== sortedExports[i])) {
  throw new Error('tools/three-exports.json exports must be unique and sorted');
}

function readLocalPkg(name) {
  const pkgPath = path.join(ROOT, 'node_modules', name, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  try { return JSON.parse(fs.readFileSync(pkgPath, 'utf8')); }
  catch { return null; }
}

function desiredEsbuildVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    return pkg.devDependencies?.esbuild || '0.28.2';
  } catch {
    return '0.28.2';
  }
}

/**
 * Safe GLSL comment/whitespace compaction for Three.js *.glsl.js template literals.
 * Preserves every #preprocessor directive and statement line break while stripping
 * block/line comments, indentation, trailing spaces, and blank lines.
 */
function minifyGlsl(glsl) {
  const noBlock = glsl.replace(/\/\*[\s\S]*?\*\//g, match => (match.includes('\n') ? '\n' : ' '));
  const lines = [];
  for (const rawLine of noBlock.split(/\r?\n/)) {
    const cleaned = rawLine.replace(/\/\/.*$/, '').trim().replace(/[ \t]+/g, ' ');
    if (cleaned) lines.push(cleaned);
  }
  return lines.join('\n');
}

/**
 * Recursively maps exported symbol names in three/src/Three.js to their direct
 * leaf source file inside three/src/* (bypassing barrel side-effects).
 */
function resolveThreeExports(threeRoot) {
  const srcRoot = path.join(threeRoot, 'src');
  const symbolMap = new Map();
  const visited = new Set();

  function parseNamedList(listStr) {
    const out = [];
    for (const part of listStr.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const asMatch = /^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/.exec(trimmed);
      out.push(asMatch ? asMatch[2] : trimmed);
    }
    return out;
  }

  function scanModule(absPath) {
    const norm = path.resolve(absPath);
    if (visited.has(norm)) return;
    visited.add(norm);
    const code = fs.readFileSync(norm, 'utf8');
    const dir = path.dirname(norm);
    const relFromThree = './' + path.relative(threeRoot, norm).replace(/\\/g, '/');

    // 1. Re-exports with explicit specifier list: export { A, B as C } from './x.js';
    for (const m of code.matchAll(/export\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]\s*;?/g)) {
      const target = path.resolve(dir, m[2]);
      const targetRel = './' + path.relative(threeRoot, target).replace(/\\/g, '/');
      for (const name of parseNamedList(m[1])) {
        if (!symbolMap.has(name)) symbolMap.set(name, targetRel);
      }
    }

    // 2. Wildcard re-exports: export * from './x.js';
    for (const m of code.matchAll(/export\s*\*\s*from\s*['"]([^'"]+)['"]\s*;?/g)) {
      scanModule(path.resolve(dir, m[1]));
    }

    // 3. Direct exports in leaf modules (e.g. constants.js, Three.Legacy.js)
    for (const m of code.matchAll(/export\s+(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)\b/g)) {
      if (!symbolMap.has(m[1])) symbolMap.set(m[1], relFromThree);
    }
    for (const m of code.matchAll(/export\s*\{([^}]+)\}\s*(?!from\b)/g)) {
      for (const name of parseNamedList(m[1])) {
        if (!symbolMap.has(name)) symbolMap.set(name, relFromThree);
      }
    }
  }

  scanModule(path.join(srcRoot, 'Three.js'));
  return symbolMap;
}

async function main() {
  const localEsbuild = readLocalPkg('esbuild');
  const localThree = readLocalPkg('three');
  const needEsbuild = !localEsbuild;
  const needThree = !(localThree && localThree.version === threeVersion);

  let tmpDir = null;
  try {
    let esbuildDir = path.join(ROOT, 'node_modules/esbuild');
    let threeDir = path.join(ROOT, 'node_modules/three');

    if (needEsbuild || needThree) {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'school-games-three-'));
      const pkgs = [];
      if (needThree) pkgs.push(`three@${threeVersion}`);
      if (needEsbuild) pkgs.push(`esbuild@${desiredEsbuildVersion()}`);
      const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      execFileSync(npmCmd, ['install', '--no-save', '--no-audit', '--no-fund', ...pkgs], {
        cwd: tmpDir,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      if (needThree) threeDir = path.join(tmpDir, 'node_modules/three');
      if (needEsbuild) esbuildDir = path.join(tmpDir, 'node_modules/esbuild');
    }

    const esbuildPkg = JSON.parse(fs.readFileSync(path.join(esbuildDir, 'package.json'), 'utf8'));
    const esbuildEntry = path.join(esbuildDir, esbuildPkg.main || 'lib/main.js');
    const esbuildMod = await import(pathToFileURL(esbuildEntry).href);
    const esbuild = esbuildMod.default || esbuildMod;

    const symbolMap = resolveThreeExports(threeDir);
    const byModule = new Map();
    const missing = [];
    for (const sym of exportsList) {
      const modPath = symbolMap.get(sym);
      if (!modPath) { missing.push(sym); continue; }
      if (!byModule.has(modPath)) byModule.set(modPath, []);
      byModule.get(modPath).push(sym);
    }
    if (missing.length) {
      throw new Error(`Symbols missing from three@${threeVersion}: ${missing.join(', ')}`);
    }

    const entryLines = [...byModule.keys()].sort().map(modPath => {
      const syms = byModule.get(modPath).sort();
      return `export { ${syms.join(', ')} } from ${JSON.stringify(modPath)};`;
    });
    const entrySource = entryLines.join('\n') + '\n';

    const glslPlugin = {
      name: 'three-glsl-compact',
      setup(build) {
        build.onLoad({ filter: /\.glsl\.js$/ }, async args => {
          const src = await fs.promises.readFile(args.path, 'utf8');
          const transformed = src.replace(/\/\* glsl \*\/`([^`]*)`/g, (_, body) => '`' + minifyGlsl(body) + '`');
          return { contents: transformed, loader: 'js' };
        });
      }
    };

    const result = await esbuild.build({
      stdin: {
        contents: entrySource,
        resolveDir: threeDir,
        sourcefile: 'three-custom-entry.js',
        loader: 'js'
      },
      bundle: true,
      minify: true,
      format: 'iife',
      globalName: 'THREE',
      target: ['chrome100'],
      legalComments: 'none',
      banner: {
        js: `/* Three.js r${expectedRevision} (custom tree-shaken build from tools/three-exports.json) — MIT License: lib/three/LICENSE */`
      },
      plugins: [glslPlugin],
      write: false
    });

    const outputText = result.outputFiles[0].text.replace(/\r\n/g, '\n').replace(/\n*$/, '\n');

    // Verify no network APIs were pulled into the tree-shaken bundle.
    for (const forbidden of [/\bfetch\b/, /\bXMLHttpRequest\b/, /\bWebSocket\b/]) {
      if (forbidden.test(outputText)) {
        throw new Error(`Unexpected network API matched ${forbidden} in generated Three.js bundle`);
      }
    }

    // Load the bundle in a clean VM and verify every exported symbol + REVISION.
    const ctx = vm.createContext({ console, Math, Date, Number, String, Boolean, Array, Object, Symbol, Map, Set, WeakMap, WeakSet, Promise, Float32Array, Float64Array, Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, DataView, ArrayBuffer, Error, TypeError, RangeError });
    ctx.self = ctx;
    ctx.window = ctx;
    ctx.globalThis = ctx;
    vm.runInContext(outputText, ctx, { filename: 'three.min.js' });

    if (!ctx.THREE || typeof ctx.THREE !== 'object') {
      throw new Error('Generated bundle did not define global THREE');
    }
    if (ctx.THREE.REVISION !== expectedRevision) {
      throw new Error(`Expected THREE.REVISION === ${JSON.stringify(expectedRevision)}, got ${JSON.stringify(ctx.THREE.REVISION)}`);
    }
    const missingAtRuntime = exportsList.filter(sym => ctx.THREE[sym] === undefined);
    if (missingAtRuntime.length) {
      throw new Error(`Missing runtime exports on THREE: ${missingAtRuntime.join(', ')}`);
    }

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, outputText, 'utf8');

    const rawBytes = Buffer.byteLength(outputText, 'utf8');
    const gzBytes = zlib.gzipSync(outputText, { level: 9 }).length;
    const brBytes = zlib.brotliCompressSync(Buffer.from(outputText, 'utf8')).length;
    console.log(`built ${path.relative(ROOT, outPath)} (Three.js r${ctx.THREE.REVISION}, ${exportsList.length} exports)`);
    console.log(`  raw: ${rawBytes.toLocaleString('en-US')} B | gzip-9: ${gzBytes.toLocaleString('en-US')} B | brotli: ${brBytes.toLocaleString('en-US')} B`);
  } finally {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await main();
