#!/usr/bin/env node
/*
 * Builds the FAST version of the site into _site/ (published as a GitHub Pages artifact by
 * .github/workflows/build.yml on every push to main). The source files are unchanged and
 * still run as-is (locally, from a ZIP, or from main).
 *
 *   node tools/build.mjs [--out _site] [--no-minify] [--kill-sw]
 *
 * Why: the school PCs have slow hard disks. Every file is a separate disk read (and, after
 * GitHub's 10-minute cache expires, a separate check with the server), so the build cuts
 * the number of files a page needs:
 *   - inline each game’s own CSS/JS. Cache common game startup code, 3D scene code,
 *     arcade styles, fonts, three.js and optional libraries once across games.
 *   - the portal becomes one html file with its CSS, JS, storefront catalog and Tier-1 thumbnails inlined,
 *     plus a versioned external js/catalog-details.js for play-page controls/blurbs/tips.
 *   - sw.js: an offline cache. After the first visit the whole site is stored on the PC, pages
 *     open without asking the server, and it still works if the internet drops. Each build
 *     changes sw.js, so PCs download only the files that changed.
 *   - version.json: the build's version. Open portals check it every few minutes and offer
 *     children a «new version» button (js/offline.js) once the update is on the PC.
 *   - school-games-offline.zip: this whole build in one school-games/ folder, for PCs that
 *     run it from a folder without internet (unzip, double-click index.html). It is not
 *     precached, so children's PCs never download it.
 *   - --kill-sw writes a sw.js that removes itself and its cache (emergency switch).
 *     The sw.js committed at the repo root is this same off switch, so switching GitHub Pages
 *     back to the plain source site also cleans the offline cache off every PC.
 *     (Regenerate it with: node tools/build.mjs --kill-sw --out .work/kill-switch && cp .work/kill-switch/sw.js sw.js)
 *   - SG_TELEMETRY_URL (environment, optional): the https:// address of the school's own play
 *     statistics server (docs/TELEMETRY.md; anonymous, nothing about any child). Only the portal
 *     gets it, as window.SG_TELEMETRY, and only in a normal build; unset or empty, nothing is
 *     added and the portal never sends anything.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { svgDataUri, compactMarkup } from './lib/svg-data-uri.mjs';
import { zip } from './lib/zip.mjs';

const require = createRequire(import.meta.url);
const ROOT = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const options = parseArgs(process.argv.slice(2));
const DEST = path.resolve(ROOT, options.out);
const MINIFY = options.minify;
const KILL_SW = options.killSW;
const TELEMETRY_URL = telemetryUrl(process.env.SG_TELEMETRY_URL);
const esbuild = MINIFY ? require('esbuild') : null;

const posix = p => p.split(path.sep).join('/');
const read = p => fs.readFileSync(p, 'utf8');
const hash = buf => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
const isLocal = u => !/^(?:[a-z]+:|\/\/|#|\/)/i.test(u);

const OUTPUT_MARKER = '.school-games-build.json';
const OUTPUT_PRODUCER = 'school-games/tools/build.mjs';
// The README links to this file on the published site; keep the names stable.
const OFFLINE_ZIP = 'school-games-offline.zip';
const OFFLINE_FOLDER = 'school-games';
const SOURCE_DIRS = new Set(['.git', '.github', '.agents', '.aws', '.codex', 'games', 'js', 'css', 'shared', 'lib', 'icons', 'tools', 'docs', 'node_modules', 'multiplayer-server', 'server']);
const filesystemName = name => process.platform === 'win32' ? name.toLowerCase() : name;

function parseArgs(args) {
  const result = { out: '_site', minify: true, killSW: false };
  let hasOut = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out') {
      if (hasOut) throw new Error('--out may only be specified once');
      const value = args[++i];
      if (!value || !value.trim() || value.startsWith('--')) throw new Error('--out requires a directory path');
      result.out = value;
      hasOut = true;
    } else if (args[i] === '--no-minify') result.minify = false;
    else if (args[i] === '--kill-sw') result.killSW = true;
    else throw new Error('unknown build argument: ' + args[i]);
  }
  return result;
}

// The statistics address goes into an inline script, so it must be a plain https:// URL:
// URL characters only (no quotes, spaces, backslashes, < or >), no user name or password.
function telemetryUrl(value) {
  if (value === undefined || value === '') return '';
  let url = null;
  try { url = new URL(value); } catch { /* refused below */ }
  if (value.length > 200 || !/^https:\/\/[\w\-.~:/?#[\]@!$&()*+,;=%]+$/.test(value) || !url || url.protocol !== 'https:' ||
    !url.hostname || url.username || url.password) {
    throw new Error('SG_TELEMETRY_URL must be an https:// address of at most 200 characters with only URL characters ' +
      '(no quotes, spaces, backslashes, < or >) and no user name or password; got ' + JSON.stringify(value.slice(0, 60)));
  }
  return value;
}

function isWithin(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}

function validOutputFile(file) {
  return typeof file === 'string' && file.length > 0 && !file.includes('\\') &&
    file.split('/').every(part => part && part !== '.' && part !== '..' && filesystemName(part) !== '.git') &&
    !path.isAbsolute(file);
}

// Record files and empty directories without following links. A generated folder
// must never become a way to remove somebody else's linked or newly added files.
function outputTree(dir, rel = '', result = { files: [], dirs: [] }) {
  for (const entry of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const file = rel ? rel + '/' + entry.name : entry.name;
    if (filesystemName(entry.name) === '.git' || entry.isSymbolicLink()) throw new Error('refusing output containing a Git repository or symlink: ' + file);
    if (entry.isDirectory()) { result.dirs.push(file); outputTree(dir, file, result); }
    else if (entry.isFile()) result.files.push(file);
    else throw new Error('refusing output containing a special file: ' + file);
  }
  return result;
}

function legacyOutputFiles(dir, actualFiles) {
  const worker = read(path.join(dir, 'sw.js'));
  const emergency = worker.startsWith('/* Emergency switch generated by tools/build.mjs --kill-sw: removes the offline cache. */');
  if (!worker.startsWith('/* Offline cache for ألعاب الفسحة. Generated by tools/build.mjs — do not edit. */') && !emergency) return null;
  const match = worker.match(/^var (?:FILES|OWN_FILES) = (.+);$/m);
  if (!match) {
    // The original emergency switch had no file manifest. Its generated artifact
    // still has a narrowly defined layout; unrelated files must continue to block replacement.
    if (!emergency || !worker.includes('self.registration.unregister()')) return null;
    const originalAsset = /^(?:index\.html|sw\.js|\.nojekyll|favicon\.svg|manifest\.webmanifest|games\/[^/]+\/(?:index\.html|thumb\.svg)|lib\/three\/(?:three\.min\.js|LICENSE)|shared\/fonts\/[^/]+|icons\/[^/]+)$/;
    return new Set(actualFiles.filter(file => originalAsset.test(file)));
  }
  const manifest = JSON.parse(match[1]);
  const files = Array.isArray(manifest) ? manifest : Object.keys(manifest);
  if (!files.includes('index.html') || !files.every(validOutputFile)) return null;
  const allowed = new Set([...files, 'sw.js', '.nojekyll']);
  for (const file of files) {
    if (/^games\/[^/]+\/index\.html$/.test(file)) allowed.add(file.replace(/index\.html$/, 'thumb.svg'));
  }
  return allowed;
}

function verifyGeneratedOutput(dir, tree) {
  let allowed;
  if (tree.files.includes(OUTPUT_MARKER)) {
    const marker = JSON.parse(read(path.join(dir, OUTPUT_MARKER)));
    if (marker.producer !== OUTPUT_PRODUCER || marker.format !== 1 || !Array.isArray(marker.files) ||
        !marker.files.includes('index.html') || !marker.files.includes('sw.js') || !marker.files.every(validOutputFile)) {
      throw new Error('invalid generated-output marker');
    }
    allowed = new Set([...marker.files, OUTPUT_MARKER]);
  } else {
    if (!['index.html', 'sw.js', '.nojekyll'].every(file => tree.files.includes(file))) throw new Error('no generated-output marker');
    allowed = legacyOutputFiles(dir, tree.files);
    if (!allowed) throw new Error('unrecognized legacy output');
    // The original builder copied these licenses but deliberately did not precache them.
    for (const file of tree.files) if (/^(?:lib\/three\/LICENSE|shared\/fonts\/LICENSE[^/]*)$/.test(file)) allowed.add(file);
  }
  for (const file of tree.files) if (!allowed.has(file)) throw new Error('output contains an unrecognized file: ' + file);
  for (const dir of tree.dirs) if (![...allowed].some(file => file.startsWith(dir + '/'))) throw new Error('output contains an unrecognized directory: ' + dir);
}

function validateOutput() {
  if (DEST === ROOT || !isWithin(ROOT, DEST)) throw new Error('refusing to write at or outside the repo root: ' + DEST);
  const parts = path.relative(ROOT, DEST).split(path.sep);
  if (SOURCE_DIRS.has(filesystemName(parts[0])) || parts.some(part => filesystemName(part) === '.git')) throw new Error('refusing a source or protected output directory: ' + DEST);
  let current = ROOT;
  for (const part of parts) {
    current = path.join(current, part);
    let stat;
    try { stat = fs.lstatSync(current); } catch (error) { if (error.code === 'ENOENT') break; throw error; }
    if (stat.isSymbolicLink()) throw new Error('refusing a symlink in the output path: ' + current);
    if (!stat.isDirectory()) throw new Error('output path is not a directory: ' + current);
  }
  if (fs.existsSync(path.join(ROOT, '.git'))) {
    let tracked;
    try { tracked = execFileSync('git', ['-C', ROOT, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).split('\0').filter(Boolean); }
    catch (error) { throw new Error('cannot verify tracked files before replacing output', { cause: error }); }
    if (tracked.some(file => isWithin(DEST, path.resolve(ROOT, file)))) throw new Error('refusing output containing tracked repository files: ' + DEST);
  }
  if (fs.existsSync(DEST)) {
    const tree = outputTree(DEST);
    if (tree.files.length || tree.dirs.length) {
      try { verifyGeneratedOutput(DEST, tree); }
      catch (error) { throw new Error('refusing to replace non-generated output ' + DEST + ': ' + error.message + '. Choose a new or empty output directory.'); }
    }
  }
}

function publishOutput() {
  // Recheck after building: the destination may have changed while files were generated.
  validateOutput();
  let backup;
  if (fs.existsSync(DEST)) {
    backup = fs.mkdtempSync(path.join(path.dirname(DEST), '.school-games-backup-'));
    fs.rmdirSync(backup);
    fs.renameSync(DEST, backup);
  }
  try { fs.renameSync(OUT, DEST); }
  catch (error) {
    if (backup) {
      try {
        if (fs.existsSync(DEST)) throw new Error('the output destination was recreated during publication');
        fs.renameSync(backup, DEST);
      } catch (restoreError) {
        throw new AggregateError([error, restoreError], 'could not publish output; the previous build is preserved at ' + backup);
      }
    }
    throw error;
  }
  if (backup) fs.rmSync(backup, { recursive: true, force: true });
}

validateOutput();
fs.mkdirSync(path.dirname(DEST), { recursive: true });
const OUT = fs.mkdtempSync(path.join(path.dirname(DEST), '.school-games-build-'));

function write(rel, data) {
  const p = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, data);
}
function copy(rel) { write(rel, fs.readFileSync(path.join(ROOT, rel))); }

/* ------------------------------------------------------------- minify */
const jsCache = new Map();
function jsFor(file) {
  if (jsCache.has(file)) return jsCache.get(file);
  let code = read(file);
  if (MINIFY) {
    // Plain scripts: esbuild keeps top-level names (games share globals between files)
    // and only shortens local names.
    code = esbuild.transformSync(code, { loader: 'js', minify: true, target: 'chrome100', legalComments: 'none', charset: 'utf8' }).code;
  }
  // Keep the inline <script> from being closed or confused by the HTML parser.
  code = code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  jsCache.set(file, code);
  return code;
}
function cssFor(file, htmlDir) {
  let css = read(file);
  css = css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => {
    if (!isLocal(u)) return m;
    const abs = path.resolve(path.dirname(file), u);
    return 'url(' + q + posix(path.relative(htmlDir, abs)) + q + ')';
  });
  if (MINIFY) css = esbuild.transformSync(css, { loader: 'css', minify: true, target: 'chrome100', charset: 'utf8' }).code.trim();
  return css.replace(/<\/(style)/gi, '<\\/$1');
}

// Combine only adjacent blocking tags. The portal still loads juice alone and
// games with a different script order retain their original execution order.
const sharedBuilt = new Map();
const sharedVersion = new Map();
function sharedAsset(rel, code) {
  sharedBuilt.set(rel, code);
  sharedVersion.set(rel, crypto.createHash('sha256').update(code).digest('hex').slice(0, 8));
}
function loadExternalShared() {
  for (const rel of ['shared/foley.js', 'shared/artkit.js', 'shared/gfx.js', 'shared/juice.js', 'shared/webgl.js']) {
    const file = path.join(ROOT, rel);
    if (fs.existsSync(file)) sharedAsset(rel, jsFor(file));
  }
}
const bundles = [
  ['shared/play.js', ['kit.js', 'juice.js']],
  ['shared/world.js', ['scene.js', 'toys.js', 'arcade.js']],
  ['shared/play.css', ['game.css', 'arcade.css']]
];
function gameBundles(html) {
  for (const [rel, files] of bundles) {
    const css = rel.endsWith('.css');
    const tag = file => css ? '<link rel="stylesheet" href="../../' + file + '">' : '<script src="../../' + file + '"></script>';
    const pattern = files.map(f => tag('shared/' + f).replaceAll('.', '\\.')).join('\\s*');
    html = html.replace(new RegExp(pattern, 'g'), () => {
      if (!sharedBuilt.has(rel)) {
        const dir = path.join(ROOT, 'shared');
        const code = files.map(f => css ? cssFor(path.join(dir, f), dir) : jsFor(path.join(dir, f)));
        sharedAsset(rel, code.join(css ? '\n' : '\n;\n'));
      }
      return tag(rel);
    });
  }
  return html;
}
function inlinePage(htmlFile, extra) {
  const dir = path.dirname(htmlFile);
  let html = gameBundles(read(htmlFile));
  function versioned(tag, url) {
    const rel = posix(path.relative(ROOT, path.resolve(dir, url.split('?')[0])));
    if (!sharedBuilt.has(rel)) return null;
    return tag.replace(url, url.split('?')[0] + '?v=' + sharedVersion.get(rel));
  }
  html = html.replace(/<link\b[^>]*>/gi, tag => {
    if (!/\brel="stylesheet"/i.test(tag)) return tag;
    const href = (tag.match(/\bhref="([^"]+)"/i) || [])[1];
    if (!href || !isLocal(href)) return tag;
    return versioned(tag, href) || '<style>' + cssFor(path.resolve(dir, href), dir) + '</style>';
  });
  html = html.replace(/<script\b([^>]*)>\s*<\/script>/gi, (tag, attrs) => {
    const src = (attrs.match(/\bsrc="([^"]+)"/i) || [])[1];
    if (!src || !isLocal(src) || /^(?:\.\.\/)*lib\/three\//.test(src)) return tag;
    const cached = versioned(tag, src);
    if (cached) return cached;
    if (extra && extra.skip && extra.skip.includes(src)) return '';
    if (attrs.replace(/\bsrc="[^"]+"/i, '').replace(/\bdefer\b/i, '').trim()) throw new Error(`${htmlFile}: unsupported script attributes: ${tag}`);
    let code = jsFor(path.resolve(dir, src));
    if (extra && extra.transform && extra.transform[src]) code = extra.transform[src](code);
    if (extra && extra.before && extra.before[src]) code = extra.before[src] + '\n' + code;
    return '<script>' + code + '</script>';
  });
  for (const [tag, src] of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)) {
    if (/^(?:\.\.\/)*lib\/three\//.test(src)) continue;
    const rel = posix(path.relative(ROOT, path.resolve(dir, src.split('?')[0])));
    if (!isLocal(src) || !sharedBuilt.has(rel) || !rel.endsWith('.js')) {
      throw new Error(htmlFile + ': scripts left un-inlined: ' + tag);
    }
  }
  return html;
}

/* --------------------------------------------------------- portal SSG */
const SSG_LOGO_RE = /<a\b([^>]*\bid="logo"[^>]*)><\/a>/i;
const SSG_CHIPS_RE = /<nav\b([^>]*\bid="chips"[^>]*)><\/nav>/i;
const SSG_APP_RE = /<main\b([^>]*\bid="app"[^>]*)><\/main>/i;
const SSG_NONHOME_GUARD = '<script>(function(){var d=document.documentElement.classList;if(location.hash&&location.hash!==\'#\'&&location.hash!==\'#/\')d.add(\'sg-nonhome\');try{var r=JSON.parse(localStorage.getItem(\'sg:site:recent\')||\'[]\');if(Array.isArray(r)&&r.length)d.add(\'sg-has-recent\');}catch(e){}})();</script>';
const SSG_NAV_GROUPS = [
  { id: 'speed', label: 'سرعة وسباق', icon: '🏎️', color: '#a74200' },
  { id: 'action', label: 'أكشن وتصويب', icon: '🎯', color: '#b71c4a' },
  { id: 'brain', label: 'ألغاز وتفكير', icon: '🧩', color: '#0e7540' },
  { id: 'skills', label: 'مهارات وتحدي', icon: '⌨️', color: '#0064a8' }
];
const SSG_INPUT_LABELS = { 'one-button': 'زر واحد', pointer: 'الفأرة', keyboard: 'لوحة المفاتيح', mixed: 'الفأرة ولوحة المفاتيح' };
const SSG_STARTER_ART = '<svg class="starter-bubbles" viewBox="0 0 184 42" width="184" height="42" aria-hidden="true">' +
  '<circle cx="24" cy="23" r="14" fill="#63d8ff" fill-opacity=".42" stroke="#1c88c9" stroke-width="2.2"/>' +
  '<path d="M16 18 A9 9 0 0 1 22 13" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>' +
  '<circle cx="70" cy="16" r="11" fill="#ff7dc0" fill-opacity=".38" stroke="#d93b88" stroke-width="2"/>' +
  '<path d="M64 12 A6 6 0 0 1 68 9" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>' +
  '<circle cx="114" cy="25" r="12" fill="#90eb54" fill-opacity=".42" stroke="#2c9e38" stroke-width="2"/>' +
  '<path d="M107 20 A7 7 0 0 1 112 16" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>' +
  '<circle cx="152" cy="18" r="8.5" fill="#c794ff" fill-opacity=".42" stroke="#7c45d4" stroke-width="1.9"/>' +
  '<circle cx="149" cy="15" r="2" fill="#fff"/>' +
  '<path d="M172 19 l2.4 5.2 5.2 2.4 -5.2 2.4 -2.4 5.2 -2.4 -5.2 -5.2 -2.4 5.2 -2.4 z" fill="#ffbe0b" stroke="#9e6d00" stroke-width="1.2" stroke-linejoin="round"/>' +
  '<path d="M46 30 l1.8 3.8 3.8 1.8 -3.8 1.8 -1.8 3.8 -1.8 -3.8 -3.8 -1.8 3.8 -1.8 z" fill="#ffbe0b"/>' +
  '<path d="M92 7 l1.6 3.5 3.5 1.6 -3.5 1.6 -1.6 3.5 -1.6 -3.5 -3.5 -1.6 3.5 -1.6 z" fill="#ff9f1c"/>' +
  '</svg>';

function ssgEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function ssgDeepen(hex, t) {
  let h = hex.replace('#', '');
  if (h.length === 3 || h.length === 4) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255], navy = [28, 22, 80];
  return 'rgb(' + c.map((v, i) => Math.round(v + (navy[i] - v) * t)).join(',') + ')';
}
function ssgLogoSVG(name) {
  const tw = name === 'ألعاب الفسحة' ? 204 : Math.round(name.length * 36 * 0.5);
  const pad = 8, W = Math.ceil(pad + tw + pad + 6 + 64), cx = pad + tw / 2, base = 44, txt = ssgEsc(name);
  const icon = '<g class="logo-icon">' +
    '<path d="M32 3l6.5 7.2 9.6-1.5 1.6 9.6 8.7 4.4-4 8.8 4 8.8-8.7 4.4-1.6 9.6-9.6-1.5L32 60l-6.5-7.2-9.6 1.5-1.6-9.6-8.7-4.4 4-8.8-4-8.8 8.7-4.4 1.6-9.6 9.6 1.5z" fill="#ffcf1f" stroke="#1c2250" stroke-width="3.5" stroke-linejoin="round"/>' +
    '<ellipse cx="32" cy="45" rx="15" ry="6.5" fill="#1c2250"/>' +
    '<rect x="17" y="38" width="30" height="8" rx="4" fill="#22b8ff" stroke="#1c2250" stroke-width="3"/>' +
    '<rect x="29.5" y="23" width="5" height="17" rx="2.5" fill="#1c2250"/>' +
    '<circle cx="32" cy="20" r="9" fill="#ff4f6d" stroke="#1c2250" stroke-width="3.5"/>' +
    '<circle cx="29" cy="17" r="2.8" fill="#fff" opacity=".85"/>' +
    '<circle cx="42" cy="42" r="2.2" fill="#ffcf1f"/>' +
    '</g>';
  return '<svg class="logo-svg" viewBox="0 -4 ' + W + ' 70" role="img" aria-label="' + txt + '" xmlns="http://www.w3.org/2000/svg">' +
    '<defs>' +
      '<linearGradient id="logoRainbow" x1="1" y1="0" x2="0" y2="0">' +
        '<stop offset="0" stop-color="#ff4f6d"/><stop offset=".22" stop-color="#ff9f1c"/>' +
        '<stop offset=".42" stop-color="#ffd21f"/><stop offset=".6" stop-color="#3ddc84"/>' +
        '<stop offset=".8" stop-color="#22b8ff"/><stop offset="1" stop-color="#a66bff"/>' +
      '</linearGradient>' +
      '<linearGradient id="logoShine" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/>' +
      '</linearGradient>' +
    '</defs>' +
    '<g transform="translate(' + (W - 64) + ' 0)">' + icon + '</g>' +
    '<g class="logo-word">' +
      '<text class="lw lw-shadow" x="' + cx + '" y="' + (base + 4) + '" fill="#1c2250" stroke="#1c2250" stroke-width="8" stroke-linejoin="round">' + txt + '</text>' +
      '<text class="lw lw-main" x="' + cx + '" y="' + base + '" fill="url(#logoRainbow)" stroke="#1c2250" stroke-width="7" stroke-linejoin="round" paint-order="stroke">' + txt + '</text>' +
      '<text class="lw lw-shine" x="' + cx + '" y="' + base + '" fill="url(#logoShine)">' + txt + '</text>' +
    '</g>' +
    '<g class="logo-spark" fill="#fff" stroke="#1c2250" stroke-width="1.6" stroke-linejoin="round">' +
      '<path class="sp1" d="M' + (pad + 2) + ' 6l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2z"/>' +
      '<path class="sp2" d="M' + (W - 70) + ' 2l1.5 3.3 3.3 1.5-3.3 1.5-1.5 3.3-1.5-3.3-3.3-1.5 3.3-1.5z"/>' +
    '</g>' +
    '</svg>';
}
function ssgHomeChipsHTML() {
  const items = [
    { href: '#/', on: true, cc: '#1c2250', ico: '🏠', lbl: 'الرئيسية' },
    { href: '#/quick/hot', on: false, cc: '#c42718', ico: '🔥', lbl: 'الأكثر حماسًا' },
    { href: '#/quick/friends', on: false, cc: '#5936b8', ico: '👥', lbl: 'لاعبان' },
    ...SSG_NAV_GROUPS.map(grp => ({ href: '#/c/' + encodeURIComponent(grp.id), on: false, cc: grp.color, ico: grp.icon, lbl: grp.label })),
    { href: '#/favorites', on: false, cc: '#c2185b', ico: '❤️', lbl: 'مفضّلتي' },
    { href: '#/quick/simple', on: false, cc: '#384d91', ico: '👆', lbl: 'زر واحد', cls: 'chip-toggle', sep: true }
  ];
  return items.map(it => (it.sep ? '<span class="chip-sep" aria-hidden="true"></span>' : '') +
    '<a class="chip' + (it.cls ? ' ' + it.cls : '') + (it.on ? ' on' : '') + '" href="' + it.href + '" style="--cc:' + it.cc + '"' + (it.on ? ' aria-current="page"' : '') + '>' +
    '<span class="chip-ico" aria-hidden="true">' + it.ico + '</span><span>' + ssgEsc(it.lbl) + '</span></a>').join('');
}
function canRenderPortalSsg(html, visibleGames) {
  return visibleGames.length > 0 && SSG_LOGO_RE.test(html) && SSG_CHIPS_RE.test(html) && SSG_APP_RE.test(html);
}
function applyPortalSsg(portal, catWindow, tier1Thumbs, bentoGames, starterGame) {
  const siteName = String((catWindow.SITE && catWindow.SITE.name) || 'ألعاب الفسحة');
  const isMulti = g => /[2-9]/.test(String(g.players || ''));
  const durationLabel = g => {
    if (!Array.isArray(g.roundMinutes)) return 'لعب مفتوح';
    const [min, max] = g.roundMinutes;
    if (max === 1) return 'دقيقة أو أقل للجولة';
    return 'حوالي \u2066' + min + '–' + max + '\u2069 ' + (max >= 3 && max <= 10 ? 'دقائق' : 'دقيقة') + ' للجولة';
  };
  const norm = g => ({
    ...g,
    title: String(g.title || g.slug),
    color: /^#[0-9a-f]{3,8}$/i.test(g.color || '') ? g.color : '#4f7cff',
    cats: Array.isArray(g.cats) ? g.cats : []
  });
  const thumbFor = slug => tier1Thumbs[slug] || ('games/' + ssgEsc(slug) + '/thumb.svg');
  const starterHTML = g => {
    if (!g) return '';
    const x = norm(g);
    const thumbAttr = tier1Thumbs[x.slug] ? ' data-ssg-thumb="' + ssgEsc(x.slug) + '"' : '';
    return '<a class="starter" href="#/play/' + encodeURIComponent(x.slug) + '" data-slug="' + ssgEsc(x.slug) + '">' +
      '<span class="starter-ico" aria-hidden="true"><img src="' + thumbFor(x.slug) + '"' + thumbAttr + ' alt="" loading="eager" decoding="async" draggable="false"></span>' +
      '<span class="starter-copy"><b>أول مرة مع الفأرة؟</b> <span class="starter-age">🖱️ \u20665–7\u2069 سنوات</span> <span class="starter-sep" aria-hidden="true">·</span> <span class="starter-game">' + ssgEsc(x.title) + '</span> <span class="starter-hint">✨ بلا خسارة وبلا وقت · 11 عالمًا</span></span>' +
      SSG_STARTER_ART +
      '<span class="starter-go">ابدأ الآن ▶</span></a>';
  };
  const bentoTileHTML = (raw, hero) => {
    const g = norm(raw);
    let badges = '', tip = g.title + ' · ' + durationLabel(g) + ' · ' + (SSG_INPUT_LABELS[g.inputStyle] || '');
    if (hero) { badges += '<b class="badge badge-crown" aria-hidden="true">👑 #1</b>'; tip += ' · رائج'; }
    else {
      if (g.isNew) { badges += '<b class="badge badge-new" aria-hidden="true">جديد</b>'; tip += ' · جديد'; }
      if (g.hot) { badges += '<b class="badge hot" aria-hidden="true">🔥</b>'; tip += ' · رائج'; }
    }
    if (g.starter) { badges += '<b class="badge start" aria-hidden="true">🖱️</b>'; tip += ' · نقطة البداية'; }
    if (isMulti(g)) { badges += '<b class="badge p2" aria-hidden="true">👥</b>'; tip += ' · لاعبان'; }
    const tileCls = 'tile' + (hero ? ' hero-tile' : '');
    const imgAttrs = hero ? ' loading="eager" fetchpriority="high" decoding="sync"' : ' loading="eager" decoding="async"';
    const thumbAttr = tier1Thumbs[g.slug] ? ' data-ssg-thumb="' + ssgEsc(g.slug) + '"' : '';
    const anchor = '<a class="' + tileCls + '" href="#/play/' + encodeURIComponent(g.slug) + '" data-slug="' + ssgEsc(g.slug) + '" title="' + ssgEsc(tip) + '"' +
      ' style="--c:' + g.color + ';--c2:' + ssgDeepen(g.color, 0.45) + '" aria-label="' + ssgEsc(g.title) + '">' +
      '<span class="art">' +
        '<img src="' + thumbFor(g.slug) + '"' + thumbAttr + ' alt=""' + imgAttrs + ' draggable="false">' +
      '</span>' +
      (badges ? '<span class="badges">' + badges + '</span>' : '') +
      '<span class="label" aria-hidden="true">' + ssgEsc(g.title) + '</span>' +
      '</a>';
    return '<div class="tile-wrap' + (hero ? ' hero-wrap' : '') + '">' + anchor +
      '<button type="button" class="tile-fav" data-fav-slug="' + ssgEsc(g.slug) + '" aria-pressed="false" aria-label="' + ssgEsc('أضف للمفضلة: ' + g.title) + '" title="أضف للمفضلة"><span aria-hidden="true">🤍</span></button>' +
      '</div>';
  };
  const bentoSec = '<section class="sec bento-sec">' +
    '<div class="sec-head"><h2><span class="sec-icon" aria-hidden="true">🔥</span><span>اختيارات الفسحة الذهبية</span></h2><a class="sec-more" href="#/quick/hot">عرض الكل ‹</a></div>' +
    '<div class="bento-grid" data-tm-src="featured">' + bentoGames.map((g, idx) => bentoTileHTML(g, idx === 0)).join('') + '</div></section>';
  const appInner = starterHTML(starterGame) + bentoSec;
  let out = portal;
  if (/<\/head>/i.test(out)) out = out.replace(/<\/head>/i, () => SSG_NONHOME_GUARD + '\n</head>');
  out = out.replace(SSG_LOGO_RE, (_, attrs) => '<a' + attrs + '>' + ssgLogoSVG(siteName) + '</a>');
  out = out.replace(SSG_CHIPS_RE, (_, attrs) => '<nav' + attrs + ' data-ssg="home">' + ssgHomeChipsHTML() + '</nav>');
  out = out.replace(SSG_APP_RE, (_, attrs) => '<main' + attrs + ' data-ssg="home">' + appInner + '</main>');
  return out;
}

/* --------------------------------------------------------------- games */
try {
  loadExternalShared();
  const cat = { window: {} };
  vm.runInNewContext(read(path.join(ROOT, 'js/catalog.js')), cat);
  const allGames = (Array.isArray(cat.window.GAMES) ? cat.window.GAMES : []).filter(g => g && typeof g.slug === 'string' && g.slug);
  const catalogSlugs = allGames.map(g => g.slug);
  const hiddenSlugs = new Set(allGames.filter(g => g.hidden).map(g => g.slug));
  const visibleGames = allGames.filter(g => !g.hidden);
  const hotRank = g => (typeof g.hot === 'number' && g.hot > 0 ? g.hot : 99);
  const byHotRank = list => list.map((g, i) => [g, i]).sort((a, b) => hotRank(a[0]) - hotRank(b[0]) || a[1] - b[1]).map(x => x[0]);
  const hotGames = visibleGames.filter(g => g.hot);
  const bentoGames = (hotGames.length ? byHotRank(hotGames) : visibleGames).slice(0, 9);
  const starterGame = visibleGames.find(g => g.starter) || null;
  const tier1Slugs = new Set([...(starterGame ? [starterGame.slug] : []), ...bentoGames.map(g => g.slug)]);
  const gameDirs = fs.readdirSync(path.join(ROOT, 'games')).filter(d => fs.existsSync(path.join(ROOT, 'games', d, 'index.html')));
  const report = [];
  for (const slug of gameDirs) {
    const html = inlinePage(path.join(ROOT, 'games', slug, 'index.html'));
    write(`games/${slug}/index.html`, html);
    report.push([`games/${slug}/index.html`, Buffer.byteLength(html)]);
    const classic = path.join(ROOT, 'games', slug, 'classic.html');
    if (fs.existsSync(classic)) write(`games/${slug}/classic.html`, inlinePage(classic));
    for (const name of fs.readdirSync(path.join(ROOT, 'games', slug))) {
      if (/\.(?:webp|avif)$/i.test(name)) copy(`games/${slug}/${name}`);
    }
  }
  const missing = catalogSlugs.filter(s => !gameDirs.includes(s));
  if (missing.length) console.warn('warning: catalog games without a folder:', missing.join(', '));

  /* -------------------------------------------------------------- portal */
  // Two-tier thumbnail delivery: inline only Tier-1 above-the-fold SVGs (starter +
  // top 9 bento hero tiles) into the portal; ship remaining visible games' thumb.svg
  // files alongside each game so they precache cleanly and work over file:// too.
  const tier1Thumbs = {};
  for (const slug of gameDirs) {
    if (hiddenSlugs.has(slug)) continue;
    const f = path.join(ROOT, 'games', slug, 'thumb.svg');
    if (!fs.existsSync(f)) continue;
    if (tier1Slugs.has(slug)) tier1Thumbs[slug] = svgDataUri(read(f));
    else write(`games/${slug}/thumb.svg`, compactMarkup(read(f)));
  }
  const rawPortalHtml = read(path.join(ROOT, 'index.html'));
  const canSsgPortal = canRenderPortalSsg(rawPortalHtml, visibleGames);
  const ssgEmbeddedSlugs = new Set();
  if (canSsgPortal) {
    if (starterGame && tier1Thumbs[starterGame.slug]) ssgEmbeddedSlugs.add(starterGame.slug);
    for (const g of bentoGames) if (tier1Thumbs[g.slug]) ssgEmbeddedSlugs.add(g.slug);
  }
  // Avoid duplicating Tier-1 data URIs when they are already embedded in SSG <img>
  // markup (site.js hydrates them into window.SG_THUMBS before the first render).
  const scriptThumbs = {};
  for (const [slug, uri] of Object.entries(tier1Thumbs)) {
    if (!ssgEmbeddedSlugs.has(slug)) scriptThumbs[slug] = uri;
  }
  // Split play-page-only fields (`controls`, `blurb`, `tip`) out of the built portal
  // into a compact external `js/catalog-details.js?v=<hash>` (precached in SW CORE and
  // zipped for file://) and drop unused dashboard titles (`en`); source js/catalog.js
  // stays intact for source mode, tests, and telemetry-dashboard sync.
  const coreGames = [];
  const catalogDetails = Object.create(null);
  for (const g of allGames) {
    const core = {};
    let blurb = '', tip = '', controls = null;
    for (const [k, v] of Object.entries(g)) {
      if (k === 'en') continue;
      if (k === 'controls') controls = Array.isArray(v) ? v : [];
      else if (k === 'blurb') blurb = String(v || '');
      else if (k === 'tip') tip = String(v || '');
      else core[k] = v;
    }
    coreGames.push(core);
    if ((controls && controls.length) || blurb || tip) {
      const rows = controls ? controls.map(r => [r.keys, r.action]) : [];
      catalogDetails[g.slug] = tip ? [rows, blurb, tip] : [rows, blurb];
    }
  }
  let coreCatalogCode = '';
  if (cat.window.SITE !== undefined) coreCatalogCode += 'window.SITE=' + JSON.stringify(cat.window.SITE) + ';';
  if (cat.window.CATEGORIES !== undefined) coreCatalogCode += 'window.CATEGORIES=' + JSON.stringify(cat.window.CATEGORIES) + ';';
  coreCatalogCode += 'window.GAMES=' + JSON.stringify(coreGames) + ';';
  if (MINIFY) {
    coreCatalogCode = esbuild.transformSync(coreCatalogCode, { loader: 'js', minify: true, target: 'chrome100', legalComments: 'none', charset: 'utf8' }).code;
  }
  coreCatalogCode = coreCatalogCode.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  let detailsUrl = '';
  if (Object.keys(catalogDetails).length > 0) {
    const detailsCode = 'window.SG_CATALOG_DETAILS=' + JSON.stringify(catalogDetails) + ';';
    const detailsVer = crypto.createHash('sha256').update(detailsCode).digest('hex').slice(0, 8);
    write('js/catalog-details.js', detailsCode);
    detailsUrl = 'js/catalog-details.js?v=' + detailsVer;
  }
  const before = {
    'js/site.js': 'window.SG_THUMBS=' + JSON.stringify(scriptThumbs).replace(/<\//g, '<\\/') + ';' +
      (detailsUrl ? '\nwindow.SG_CATALOG_DETAILS_URL=' + JSON.stringify(detailsUrl) + ';' : ''),
    'js/offline.js': 'window.SG_OFFLINE_BUILD=true;'
  };
  // The statistics sender's address: the portal only, never a kill-switch build.
  const telemetry = TELEMETRY_URL && !KILL_SW ? 'window.SG_TELEMETRY={url:' + JSON.stringify(TELEMETRY_URL) + '};' : '';
  if (telemetry) before['js/telemetry.js'] = telemetry;
  const transform = {
    'js/catalog.js': () => coreCatalogCode
  };
  let portal = inlinePage(path.join(ROOT, 'index.html'), { before, transform, skip: KILL_SW ? ['js/offline.js'] : [] });
  if (telemetry && !portal.includes(telemetry)) throw new Error('SG_TELEMETRY_URL is set, but index.html does not load js/telemetry.js');
  if (canSsgPortal) portal = applyPortalSsg(portal, cat.window, tier1Thumbs, bentoGames, starterGame);
  // A kill-switch deployment omits the registering controller completely.
  write('index.html', portal);
  report.unshift(['index.html', Buffer.byteLength(portal)]);

  /* --------------------------------------------------------- static files */
  const statics = ['favicon.svg', 'manifest.webmanifest', 'lib/three/three.min.js', 'lib/three/LICENSE'];
  for (const f of fs.readdirSync(path.join(ROOT, 'shared/fonts'))) statics.push('shared/fonts/' + f);
  if (fs.existsSync(path.join(ROOT, 'icons'))) for (const f of fs.readdirSync(path.join(ROOT, 'icons'))) statics.push('icons/' + f);
  for (const f of statics) if (fs.existsSync(path.join(ROOT, f))) copy(f);
  for (const [rel, code] of sharedBuilt) write(rel, code);
  write('.nojekyll', '');

  /* ------------------------------------------------------ service worker */
  // Everything a visit can need, with content hashes in deterministic sorted order.
  // Tier-1 thumbnails live inside the portal; Tier-2 thumbnails are precached as files.
  const rawPrecache = {};
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(OUT, dir), { withFileTypes: true })) {
      const rel = dir ? dir + '/' + e.name : e.name;
      if (e.isDirectory()) { walk(rel); continue; }
      if (/(^|\/)(LICENSE[^/]*|\.nojekyll)$/.test(rel)) continue;
      rawPrecache[rel] = hash(fs.readFileSync(path.join(OUT, rel)));
    }
  })('');
  const precache = {};
  for (const rel of Object.keys(rawPrecache).sort()) precache[rel] = rawPrecache[rel];
  // Phase-1 CORE precache for fresh installs: portal, catalog details, shared libraries/fonts,
  // and the top 6 flagship games (starter + top 5 hot games) so the worker activates fast.
  // All flagship games now require the 3D renderer at boot.
  const coreSet = new Set();
  const addCore = rel => { if (Object.hasOwn(precache, rel)) coreSet.add(rel); };
  addCore('index.html');
  addCore('favicon.svg');
  addCore('manifest.webmanifest');
  addCore('js/catalog-details.js');
  addCore('lib/three/three.min.js');
  for (const rel of Object.keys(precache)) {
    if (rel.startsWith('shared/')) addCore(rel);
  }
  const flagshipSlugs = [];
  if (starterGame) flagshipSlugs.push(starterGame.slug);
  for (const g of bentoGames) {
    if (flagshipSlugs.length >= 6) break;
    if (!flagshipSlugs.includes(g.slug)) flagshipSlugs.push(g.slug);
  }
  for (const slug of flagshipSlugs) {
    addCore(`games/${slug}/index.html`);
    addCore(`games/${slug}/thumb.svg`);
    for (const rel of Object.keys(precache)) {
      if (rel.startsWith(`games/${slug}/`) && /\.(?:webp|avif)$/i.test(rel)) addCore(rel);
    }
  }
  const coreFiles = [...coreSet];
  // Worker-only fixes need an independent cache too. Hash a deterministic worker
  // with an empty version to include its implementation without a self-reference.
  const version = hash(SW_SOURCE('', precache, coreFiles));
  // Derive identity before embedding it, then hash the final served bytes. This
  // lets an old open portal recognize a newer worker without a recursive hash.
  if (!KILL_SW) {
    portal = portal.replace('window.SG_OFFLINE_BUILD=true;', 'window.SG_OFFLINE_BUILD=true;window.SG_OFFLINE_VERSION=' + JSON.stringify(version) + ';');
    write('index.html', portal);
    precache['index.html'] = hash(portal);
    report[0][1] = Buffer.byteLength(portal);
  }
  const sw = KILL_SW ? KILL_SW_SOURCE(Object.keys(precache)) : SW_SOURCE(version, precache, coreFiles);
  write('sw.js', sw);
  // The published version, for open portals to compare with their own (js/offline.js).
  // It is fetched past every cache, so a PC learns of a new deploy even when a cache on
  // the way still hands out an old sw.js. Not precached: it must always come from the site.
  if (!KILL_SW) write('version.json', JSON.stringify({ v: version }) + '\n');

  /* ---------------------------------------------------- offline download */
  // The same fast site as one ZIP for PCs without internet (README, "Running it
  // without the internet"): unzip, then double-click index.html. Everything sits in
  // one folder, so unzipping spills no files; its name is ASCII because Windows'
  // built-in extractor may ignore the ZIP's UTF-8 name flag. It holds every file the
  // site serves, licenses included. sw.js stays (the off switch in a --kill-sw build):
  // a folder opened from disk never registers it (js/offline.js stops on file:), and
  // a copy on a local web server then caches itself like the website. .nojekyll (for
  // GitHub Pages) and the ownership marker (written below) stay out. It is zipped
  // after FILES was listed, so the offline cache never downloads the ZIP itself.
  const zipped = outputTree(OUT).files.filter(f => f !== '.nojekyll').sort();
  const download = zip(zipped.map(f => ({ name: OFFLINE_FOLDER + '/' + f, data: fs.readFileSync(path.join(OUT, f)) })));
  write(OFFLINE_ZIP, download);
  // This inventory proves ownership on the next build. Write it after precaching so
  // development bookkeeping never becomes part of the offline site's file list.
  write(OUTPUT_MARKER, JSON.stringify({ producer: OUTPUT_PRODUCER, format: 1, files: outputTree(OUT).files.sort() }, null, 2) + '\n');

  /* -------------------------------------------------------------- report */
  const total = Object.keys(precache).reduce((a, f) => a + fs.statSync(path.join(OUT, f)).size, 0);
  publishOutput();
  console.log(`built ${gameDirs.length} games + portal into ${posix(path.relative(ROOT, DEST))}/ (minify ${MINIFY ? 'on' : 'off'})`);
  console.log(`offline cache: ${Object.keys(precache).length} files, ${(total / 1048576).toFixed(2)} MB, version ${version}${KILL_SW ? ' (KILL SWITCH sw.js)' : ''}`);
  console.log(`offline download: ${OFFLINE_ZIP}, ${zipped.length} files in ${OFFLINE_FOLDER}/, ${(download.length / 1048576).toFixed(2)} MB`);
  for (const [f, b] of report.slice(0, 1)) console.log(`  ${f}: ${(b / 1024).toFixed(0)} KB`);
  if (telemetry) console.log(`  telemetry: the portal sends anonymous play statistics to ${new URL(TELEMETRY_URL).host}`);
  const gb = report.slice(1).map(r => r[1]);
  console.log(`  games: ${(Math.min(...gb) / 1024).toFixed(0)}–${(Math.max(...gb) / 1024).toFixed(0)} KB of HTML each, plus cached shared files`);
} finally {
  fs.rmSync(OUT, { recursive: true, force: true });
}

function SW_SOURCE(VERSION, FILES, CORE) {
  const core = Array.isArray(CORE) ? CORE : Object.keys(FILES);
  return `/* Offline cache for ألعاب الفسحة. Generated by tools/build.mjs — do not edit. */
'use strict';
var VERSION = ${JSON.stringify(VERSION)};
var FILES = ${JSON.stringify(FILES)};
var CORE = ${JSON.stringify(core)};
${CACHE_SCOPE_SOURCE(null)}
var CACHE = CACHE_PREFIX + 'store';
var SCOPE_PATH = new URL(SCOPE).pathname;

function cacheKey(p, h) {
  return new URL(p, SCOPE).href + '?sg=' + (h || FILES[p]);
}
function toRel(url) {
  var u = new URL(url);
  if (u.origin !== location.origin || u.pathname.indexOf(SCOPE_PATH) !== 0) return null;
  var p = decodeURIComponent(u.pathname.slice(SCOPE_PATH.length));
  if (p === '' || p.charAt(p.length - 1) === '/') p += 'index.html';
  return Object.prototype.hasOwnProperty.call(FILES, p) ? p : null;
}
function hex(buf) {
  return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
}
async function fetchVerified(p) {
  var res = await fetch(cacheKey(p), { cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + p);
  var body = await res.arrayBuffer();
  var got = hex(await crypto.subtle.digest('SHA-256', body)).slice(0, 16);
  if (got !== FILES[p]) throw new Error('stale copy of ' + p);
  var headers = new Headers(res.headers);
  headers.set('x-sg-hash', FILES[p]);
  return new Response(body, { status: 200, headers: headers });
}

// Track in-flight foreground cache misses so Phase-2 background precache yields
// network/disk bandwidth whenever the portal or an active game is fetching a file.
var activeMisses = 0, missWaiters = [];
function waitForForegroundIdle() {
  return activeMisses > 0 ? new Promise(function (r) { missWaiters.push(r); }) : Promise.resolve();
}

// Phase-2 background trickle after a fresh Phase-1 CORE install: cache Tier-2
// thumbnails first (concurrency 2), then lib/three/three.min.js and remaining
// games sequentially (concurrency 1), yielding whenever a foreground cache miss
// is in flight, verifying SHA-256 on every entry, and notifying open portal clients.
var bgSyncing = null;
function syncRemaining() {
  if (bgSyncing) return bgSyncing;
  var all = Object.keys(FILES), thumbs = [], three = [], rest = [];
  for (var i = 0; i < all.length; i++) {
    if (/\\/thumb\\.svg$/.test(all[i])) thumbs.push(all[i]);
    else if (all[i] === 'lib/three/three.min.js') three.push(all[i]);
    else rest.push(all[i]);
  }
  rest = three.concat(rest);
  bgSyncing = (async function () {
    try {
      var cache = await caches.open(CACHE);
      var hadRejection = false;
      async function runBatch(list, concurrency) {
        var next = 0;
        async function worker() {
          while (next < list.length) {
            var p = list[next++], key = cacheKey(p);
            var hit = await cache.match(key);
            if (hit && hit.headers.get('x-sg-hash') === FILES[p]) continue;
            while (activeMisses > 0) await waitForForegroundIdle();
            hit = await cache.match(key);
            if (hit && hit.headers.get('x-sg-hash') === FILES[p]) continue;
            await cache.put(key, await fetchVerified(p));
          }
        }
        var workers = [];
        for (var j = 0; j < concurrency; j++) workers.push(worker());
        var results = await Promise.allSettled(workers);
        if (results.some(function (result) { return result.status === 'rejected'; })) hadRejection = true;
      }
      await runBatch(thumbs, 2);
      await runBatch(rest, 1);
      if (hadRejection) {
        await self.registration.update().catch(function () {});
      }
    } catch (e) { /* keep verified entries cached so far */ }
    finally {
      bgSyncing = null;
      try {
        if (self.clients && self.clients.matchAll) {
          var list = await self.clients.matchAll({ type: 'window' });
          list.forEach(function (c) { c.postMessage({ type: 'sg:offline-synced', version: VERSION }); });
        }
      } catch (e) { /* ignore */ }
    }
  })();
  return bgSyncing;
}

// Report only a complete copy of this worker's version. Cache eviction must never
// leave the portal claiming that all games are ready. Every writer hashes the
// bytes before caching them, so the portal's frequent quick checks trust that
// label instead of re-reading the whole cache from a slow disk; a full check
// (and Retry's repair) re-hashes every body.
var checkingStatus = null;
async function offlineStatus(repair, quick) {
  // Tabs can ask together. Share a scan that already provides at least the
  // requested verification; a repair must still follow a weaker quick check.
  var strength = repair ? 2 : quick ? 0 : 1;
  if (checkingStatus) {
    var active = checkingStatus;
    if (active.strength >= strength) return active.task;
    try { await active.task; } catch (e) { /* A stronger check can recover. */ }
    return offlineStatus(repair, quick);
  }
  var check = { strength: strength, task: null };
  checkingStatus = check;
  var task = (async function () {
    var paths = Object.keys(FILES), count = 0, trustLabel = quick && !repair;
    var startedSyncing = !!bgSyncing;
    if (!(await caches.has(CACHE)) && !repair) {
      var missing = { ready: false, count: 0, total: paths.length, version: VERSION };
      if (startedSyncing || bgSyncing) missing.syncing = true;
      return missing;
    }
    var cache = await caches.open(CACHE), next = 0;
    async function inspect() {
      while (next < paths.length) {
        var p = paths[next++], key = cacheKey(p);
        var hit = await cache.match(key), valid = false;
        if (hit && hit.headers.get('x-sg-hash') === FILES[p]) {
          if (trustLabel) {
            valid = true;
          } else {
            try { valid = hex(await crypto.subtle.digest('SHA-256', await hit.arrayBuffer())).slice(0, 16) === FILES[p]; }
            catch (e) { valid = false; }
          }
        }
        if (!valid && repair) {
          try { await cache.put(key, await fetchVerified(p)); valid = true; }
          catch (e) { /* Keep the old verified version; a new worker may be needed. */ }
        }
        if (valid) count++;
      }
    }
    // A failing read must settle its sibling reads before another scan starts.
    var inspected = await Promise.allSettled([inspect(), inspect(), inspect(), inspect()]);
    var failed = inspected.find(function (result) { return result.status === 'rejected'; });
    if (failed) throw failed.reason;
    if (repair && count !== paths.length) self.registration.update().catch(function () {});
    // A handle can survive deletion from CacheStorage while hashing its bodies.
    var present = await caches.has(CACHE);
    var ready = present && count === paths.length;
    var result = { ready: ready, count: present ? count : 0, total: paths.length, version: VERSION };
    if (!ready && (startedSyncing || bgSyncing)) result.syncing = true;
    return result;
  })();
  check.task = task;
  try { return await task; } finally { if (checkingStatus === check) checkingStatus = null; }
}
// The version the site publishes now (version.json, written by the build), fetched past
// every cache. The portal compares it with this worker's to find a newer deploy even when
// a cache on the way still hands out an old sw.js. null when the site cannot be reached.
async function latestVersion() {
  var url = new URL('version.json', SCOPE).href + '?r=' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  var res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) return null;
  var v = (await res.json()).v;
  return typeof v === 'string' && /^[0-9a-f]{16}$/.test(v) ? v : null;
}
self.addEventListener('message', function (event) {
  var data = event.data, port = event.ports && event.ports[0];
  if (!data || !port || !event.source || toRel(event.source.url) !== 'index.html') return;
  if (data.type === 'sg:offline-latest') {
    event.waitUntil(latestVersion().catch(function () { return null; }).then(function (v) {
      port.postMessage({ type: 'sg:offline-latest', id: data.id, v: v, version: VERSION });
    }));
    return;
  }
  if (data.type !== 'sg:offline-status') return;
  event.waitUntil(offlineStatus(data.repair === true, data.quick === true).then(function (result) {
    port.postMessage(Object.assign({}, result, { type: 'sg:offline-status', id: data.id }));
  }).catch(function () {
    port.postMessage({ type: 'sg:offline-status', id: data.id, ready: false, count: 0, total: Object.keys(FILES).length, version: VERSION });
  }));
});

// CacheStorage can be cleared while this worker stays registered. An unchanged
// worker will not install again, so a miss also repairs the other missing files.
// Keep verified entries if repair is interrupted; a later miss can retry it.
var repairing = null;
function repairCache(cache) {
  if (bgSyncing) return bgSyncing;
  if (repairing) return repairing;
  var paths = Object.keys(FILES), next = 0;
  async function worker() {
    while (next < paths.length) {
      var p = paths[next++], key = cacheKey(p);
      var hit = await cache.match(key);
      if (hit && hit.headers.get('x-sg-hash') === FILES[p]) continue;
      while (activeMisses > 0) await waitForForegroundIdle();
      hit = await cache.match(key);
      if (hit && hit.headers.get('x-sg-hash') === FILES[p]) continue;
      await cache.put(key, await fetchVerified(p));
    }
  }
  // Wait for every worker before ending the event, even if one fetch fails.
  repairing = Promise.allSettled([worker(), worker()]).then(function (results) {
    // The server may have moved on and no longer have this version's bytes.
    // Ask for its new worker instead of mixing those bytes into this cache.
    if (results.some(function (result) { return result.status === 'rejected'; })) {
      return self.registration.update().catch(function () {});
    }
  }).then(function () {
    repairing = null;
  });
  return repairing;
}

// Install: fresh installs verify Phase-1 CORE only and activate fast (Phase-2
// trickles in activate); upgrades, legacy migrations, and reinstalls strictly
// verify ALL FILES atomically before taking over. Unchanged entries already in
// the persistent content-addressed store are reused in place (0 fetches, 0 reads,
// 0 writes); failed upgrades roll back only newly written keys.
self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    var cacheExisted = await caches.has(CACHE);
    var cache = await caches.open(CACHE);
    var oldNames = (await caches.keys()).filter(function (k) { return (k.indexOf(CACHE_PREFIX) === 0 || isLegacyCache(k)) && k !== CACHE; });
    var olds = await Promise.all(oldNames.map(function (k) { return caches.open(k); }));
    var paths = (olds.length === 0 && !cacheExisted) ? CORE.slice() : Object.keys(FILES);
    var written = [], next = 0;
    async function one(p) {
      var key = cacheKey(p), plainUrl = new URL(p, SCOPE).href;
      var existing = await cache.match(key);
      if (existing && existing.headers.get('x-sg-hash') === FILES[p]) return;
      for (var i = 0; i < olds.length; i++) {
        var hit = await olds[i].match(plainUrl);
        if (hit && hit.headers.get('x-sg-hash') === FILES[p]) {
          try {
            var oldHash = hex(await crypto.subtle.digest('SHA-256', await hit.clone().arrayBuffer())).slice(0, 16);
            if (oldHash === FILES[p]) { written.push(key); await cache.put(key, hit); return; }
          } catch (e) { /* unreadable legacy entry: fetch verified copy below */ }
        }
      }
      var res = await fetchVerified(p);
      written.push(key);
      await cache.put(key, res);
    }
    async function worker() { while (next < paths.length) await one(paths[next++]); }
    try {
      // Finish every writer before cleaning up a failed installation.
      var results = await Promise.allSettled([worker(), worker()]);
      var failed = results.find(function (result) { return result.status === 'rejected'; });
      if (failed) throw failed.reason;
    } catch (e) {
      // Remove brand-new partial caches outright; on upgrades/reinstalls into an
      // existing store, roll back only the keys newly written by this failed attempt.
      if (!cacheExisted) {
        await caches.delete(CACHE);
      } else if (written.length) {
        await Promise.all(written.map(function (u) { return cache.delete(u); }));
      }
      throw e;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    var names = await caches.keys();
    await Promise.all(names.filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
    await cleanLegacyCaches(names);
    if (await caches.has(CACHE)) {
      var cache = await caches.open(CACHE);
      var keep = new Set(Object.keys(FILES).map(function (p) { return cacheKey(p); }));
      var entries = await cache.keys();
      await Promise.all(entries.filter(function (req) { return !keep.has(req.url); })
        .map(function (req) { return cache.delete(req.url); }));
    }
    await self.clients.claim();
    if (CORE.length < Object.keys(FILES).length) syncRemaining();
  })());
});

// Files of this version come from the offline cache; anything else goes to the network.
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var rel = toRel(req.url);
  if (!rel) return;
  var repairTarget;
  var response = (async function () {
    var key = cacheKey(rel);
    // Hold the cache handle before fetching so recovery writes target the store directly.
    var cache = await caches.open(CACHE);
    var hit = await cache.match(key);
    if (hit && hit.headers.get('x-sg-hash') === FILES[rel]) {
      // Stream directly from CacheStorage without buffering into a JS ArrayBuffer,
      // preserving Chromium's V8 script bytecode cache and response.url semantics.
      return hit;
    }
    // Never put newer or stale network bytes into the active version's cache.
    activeMisses++;
    var res;
    try {
      res = await fetchVerified(rel);
    } finally {
      activeMisses--;
      if (activeMisses === 0 && missWaiters.length) {
        var waiters = missWaiters;
        missWaiters = [];
        for (var w = 0; w < waiters.length; w++) waiters[w]();
      }
    }
    repairTarget = cache;
    try { await repairTarget.put(key, res.clone()); } catch (e) { /* storage may be full */ }
    return res;
  })();
  event.respondWith(response);
  // Respond as soon as the requested file is verified; keep repairing the rest
  // in the background so the next offline visit includes unvisited games too.
  event.waitUntil(response.then(function () {
    if (repairTarget) return repairCache(repairTarget);
  }).catch(function () {
    // A rejected old-version navigation may never reach the portal's register
    // call. Check for a replacement here so the next reload can recover too.
    return self.registration.update().catch(function () {});
  }));
});
`;
}

// Legacy caches were shared by every mount on an origin. Only remove exact file URLs
// belonging to this build; prefix matching would also remove nested deployments.
// Obsolete, unknown legacy files are deliberately left alone rather than risking
// another deployment's data. New caches have an unambiguous scope namespace.
function CACHE_SCOPE_SOURCE(files) {
  return `// Cache storage is shared by all deployments on this origin, including nested mounts.
var SCOPE = self.registration.scope;
// The separator must be escaped inside encoded scopes, including hyphenated child paths.
var CACHE_PREFIX = 'sg-v2-' + encodeURIComponent(SCOPE) + '|';
var OWN_FILES = ${files ? JSON.stringify(files) : 'Object.keys(FILES)'};
function isLegacyCache(name) { return /^sg-[a-f0-9]{16}$/.test(name); }
async function cleanLegacyCaches(names) {
  // Unknown obsolete legacy URLs remain untouched because their owner is ambiguous.
  var urls = new Set(OWN_FILES.map(function (p) { return new URL(p, SCOPE).href; }));
  await Promise.all(names.filter(isLegacyCache).map(async function (name) {
    var cache = await caches.open(name);
    var requests = await cache.keys();
    await Promise.all(requests.filter(function (req) { return urls.has(req.url); })
      .map(function (req) { return cache.delete(req); }));
    if (!(await cache.keys()).length) await caches.delete(name);
  }));
}`;
}

function KILL_SW_SOURCE(files) {
  return `/* Emergency switch generated by tools/build.mjs --kill-sw: removes the offline cache. */
${CACHE_SCOPE_SOURCE(files)}
function removeCaches() {
  return caches.keys().then(function (names) {
    return Promise.all(names.filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0; }).map(function (k) { return caches.delete(k); }))
      .then(function () { return cleanLegacyCaches(names); });
  });
}
// This deployment's own portal page; a nested deployment's pages belong to their own worker.
function isPortalPage(url) {
  var page = url.split('#')[0].split('?')[0];
  return page === SCOPE || page === SCOPE + 'index.html';
}
// Open portal pages reload when asked (js/offline.js). The registration is already gone,
// so the reloaded page is not controlled and gets the server's copy.
function reloadPortals() {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    var asked = [];
    list.forEach(function (c) {
      if (c.frameType === 'nested' || !isPortalPage(c.url)) return;
      try { c.postMessage({ type: 'sg:offline-kill' }); asked.push(c.id); } catch (e) {}
    });
    return asked;
  });
}
function gone(ids) {
  var end = Date.now() + 5000;
  return (function wait() {
    return Promise.all(ids.map(function (id) { return self.clients.get(id); })).then(function (found) {
      if (!found.some(Boolean) || Date.now() > end) return;
      return new Promise(function (resolve) { setTimeout(resolve, 100); }).then(wait);
    });
  })();
}
// The old worker refills a missing cache while it still serves an open page, so the
// registration goes first, then those pages reload, and only then the cache goes.
var killing = null;
function kill() {
  if (!killing) {
    killing = self.registration.unregister().catch(function () {}).then(reloadPortals).then(function (asked) {
      return removeCaches().then(function () { return gone(asked); }).then(removeCaches);
    });
  }
  return killing;
}
self.addEventListener('install', function (event) {
  self.skipWaiting();
  // Activation can wait for minutes while the old worker serves an open page, so the
  // switch starts now. It is not awaited: unregistering waits for this install to end.
  kill();
});
self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim().catch(function () {}).then(kill));
});
`;
}
