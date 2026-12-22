#!/usr/bin/env node
// Compare two local release directories on an identical, full-height catalog route.
// Each page gets a fresh context. Timings include painting and deferred image work.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { launchChromium } from './browser.mjs';
import { startTestServer } from './test-server.mjs';

const roots = process.argv.slice(2);
if (roots.length !== 2 || !roots.every(root => existsSync(join(root, 'index.html')))) {
  console.error('Usage: node tools/measure-catalog-scroll.mjs <baseline directory> <candidate directory>');
  process.exit(1);
}

const labels = ['baseline', 'candidate'];
const results = [[], []];
let layout;
async function measure(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(origin + '/index.html');
    await page.waitForSelector('.catalog-grid .tile');
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#chips a[href="#/c/speed"]').click();
    await page.waitForSelector('.route-cat');
    await page.locator('#chips a[href="#/"]').click();
    await page.waitForSelector('.catalog-grid .tile');
    // The delayed offline check adds a retry button when workers are blocked.
    // Wait for both releases to have their final footer and scroll range.
    await page.waitForFunction(() => !window.SG_OFFLINE_BUILD ||
      ['ready', 'unavailable'].includes(document.querySelector('#offlineStatus')?.dataset.state));
    const sample = await page.evaluate(async () => {
      const intervals = [], route = [];
      let missing = 0, seen = 0;
      const start = performance.now();
      let previous = start;
      for (const y of [600, 0, 600, 1350, 1970, 1000, 0]) {
        scrollTo(0, y);
        for (let frame = 0; frame < 5; frame++) {
          await new Promise(resolve => requestAnimationFrame(resolve));
          const now = performance.now();
          intervals.push(now - previous);
          previous = now;
        }
        route.push(scrollY);
        for (const tile of document.querySelectorAll('.tile')) {
          const rect = tile.getBoundingClientRect();
          if (rect.top >= innerHeight || rect.bottom <= 0) continue;
          seen++;
          if (!tile.querySelector('img')?.naturalWidth) missing++;
        }
      }
      const durationMs = Math.round(performance.now() - start);
      intervals.sort((a, b) => a - b);
      return {
        durationMs,
        p95FrameMs: Math.round(intervals[Math.ceil(0.95 * intervals.length) - 1]),
        route, seen, missing, height: document.body.scrollHeight,
        games: [...document.querySelectorAll('.catalog-grid .tile')].map(tile => tile.dataset.slug)
      };
    });
    assert.deepEqual(errors, [], 'Uncaught browser errors during the route');
    assert.ok(sample.games.length && sample.seen && Math.max(...sample.route) > 0, 'Expected a scrollable catalog');
    assert.equal(sample.missing, 0, 'All visible cards should have decoded artwork after five frames');
    const { durationMs, p95FrameMs, ...geometry } = sample;
    layout ??= geometry;
    assert.deepEqual(geometry, layout, 'Compare the same cards and scroll positions in both releases');
    return { durationMs, p95FrameMs };
  } finally {
    await page.close();
  }
}

const browser = await launchChromium();
const servers = [];
try {
  for (const root of roots) servers.push(await startTestServer(root));
  const run = index => measure(browser, servers[index].origin);
  console.log('Chromium', browser.version(), '1280 x 720, 7 stops, 5 frames per stop');
  for (const index of [0, 1]) await run(index);
  for (let pair = 0; pair < 5; pair++) {
    for (const index of pair % 2 ? [1, 0] : [0, 1]) {
      const sample = await run(index);
      results[index].push(sample);
      console.log(labels[index], pair + 1, sample);
    }
  }
  for (const [index, samples] of results.entries()) {
    assert.equal(samples.length, 5);
    const median = key => samples.map(row => row[key]).sort((a, b) => a - b)[2];
    console.log(labels[index], 'median', { durationMs: median('durationMs'), p95FrameMs: median('p95FrameMs') });
  }
  console.log('Visible card checks per run', layout.seen, 'missing images', layout.missing);
} finally {
  await browser.close();
  for (const server of servers) await server.close();
}
