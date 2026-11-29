#!/usr/bin/env node
// Compare like-for-like reports; timing is evidence, not a universal CI pass gate.
// node tools/perf-compare.mjs baseline.json candidate.json --json comparison.json
// Add --noise baseline-control.json to include drift from a repeated unchanged run.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { summarize } from './perf.mjs';
import { HEADROOM_WARN_RATIO } from './asset-budgets.mjs';

export const PERF_GUARDRAILS = {
  portalColdUsefulMs: 5000,
  gameActiveP95Ms: 120,
  heapGrowMB: 15
};

export function formatStepSummary(report, budgetReport = null) {
  if (!report || report.format !== 2 || !report.config || !Array.isArray(report.samples)) {
    throw new Error('Expected format-2 performance report');
  }
  const targets = Array.isArray(report.config.targets) ? report.config.targets : [];
  const expected = Number(report.config.samples) || 5;
  const rows = summarize(report.samples, targets);
  const fmtMs = d => d && Number.isFinite(d.median) ? `${d.median.toFixed(1)} ms` : 'n/a';
  const fmtMB = d => d && Number.isFinite(d.median) ? `${d.median >= 0 ? '+' : ''}${d.median.toFixed(2)} MB` : 'n/a';
  const zeroSampleTargets = [];
  const partialTargets = [];
  const guardrailWarnings = [];
  const lines = [
    '## Software Runtime Performance Summary',
    '',
    `> Browser: \`${report.environment?.browserVersion || 'unknown'}\` · Renderer: \`${report.environment?.renderer || 'unknown'}\` · CPU: \`${report.environment?.cpu || 'unknown'}\` · ${expected} samples × ${report.config.seconds ?? '?'}s`,
    '',
    '| Target | Samples | Cold Load | Warm Load | Cold Useful | Warm Useful | Cold Playable | Warm Playable | Active p95 | Max Frame | Heap Grow |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|'
  ];
  for (const row of rows) {
    let icon = '✅';
    if (row.samples === 0) { icon = '❌'; zeroSampleTargets.push(row.target); }
    else if (row.samples < expected) { icon = '⚠️'; partialTargets.push({ target: row.target, samples: row.samples, expected }); }
    if (row.samples > 0) {
      if (row.target === 'portal' && Number.isFinite(row.cold.firstUsefulMs?.median) && row.cold.firstUsefulMs.median > PERF_GUARDRAILS.portalColdUsefulMs) {
        const value = row.cold.firstUsefulMs.median;
        guardrailWarnings.push({
          target: row.target, metric: 'cold.firstUsefulMs', value, threshold: PERF_GUARDRAILS.portalColdUsefulMs, unit: 'ms',
          message: `Performance guardrail: portal cold useful ${value.toFixed(1)} ms > ${PERF_GUARDRAILS.portalColdUsefulMs} ms`
        });
      }
      if (row.target !== 'portal' && Number.isFinite(row.activity.p95FrameMs?.median) && row.activity.p95FrameMs.median > PERF_GUARDRAILS.gameActiveP95Ms) {
        const value = row.activity.p95FrameMs.median;
        guardrailWarnings.push({
          target: row.target, metric: 'activity.p95FrameMs', value, threshold: PERF_GUARDRAILS.gameActiveP95Ms, unit: 'ms',
          message: `Performance guardrail: ${row.target} active p95 ${value.toFixed(1)} ms > ${PERF_GUARDRAILS.gameActiveP95Ms} ms`
        });
      }
      if (Number.isFinite(row.activity.heapGrowMB?.median) && row.activity.heapGrowMB.median > PERF_GUARDRAILS.heapGrowMB) {
        const value = row.activity.heapGrowMB.median;
        guardrailWarnings.push({
          target: row.target, metric: 'activity.heapGrowMB', value, threshold: PERF_GUARDRAILS.heapGrowMB, unit: 'MB',
          message: `Performance guardrail: ${row.target} heap grow +${value.toFixed(2)} MB > ${PERF_GUARDRAILS.heapGrowMB} MB`
        });
      }
    }
    lines.push(
      `| \`${row.target}\` | ${icon} ${row.samples}/${expected} | ` +
      `${fmtMs(row.cold.loadMs)} | ${fmtMs(row.warm.loadMs)} | ` +
      `${fmtMs(row.cold.firstUsefulMs)} | ${fmtMs(row.warm.firstUsefulMs)} | ` +
      `${fmtMs(row.cold.playableMs)} | ${fmtMs(row.warm.playableMs)} | ` +
      `${fmtMs(row.activity.p95FrameMs)} | ${fmtMs(row.activity.maxFrameMs)} | ${fmtMB(row.activity.heapGrowMB)} |`
    );
  }
  if (guardrailWarnings.length) {
    lines.push('', '### Performance Guardrail Warnings', '');
    for (const w of guardrailWarnings) lines.push(`- ⚠️ \`${w.target}\` (${w.metric}): ${w.message}`);
  } else {
    lines.push('', `All sampled targets are within performance guardrails (portal cold useful ≤ ${PERF_GUARDRAILS.portalColdUsefulMs} ms, game active p95 ≤ ${PERF_GUARDRAILS.gameActiveP95Ms} ms, heap grow ≤ ${PERF_GUARDRAILS.heapGrowMB} MB).`);
  }
  const headroomWarnings = [];
  if (budgetReport && Array.isArray(budgetReport.metrics)) {
    const portal = budgetReport.metrics.find(m => m.name === 'portal');
    const precache = budgetReport.metrics.find(m => m.name === 'offline-precache');
    lines.push('', '### Asset Budgets & Headroom Warnings (≥98% of cap)', '');
    if (portal && precache) {
      lines.push(`- **Portal (\`index.html\`)**: \`${portal.bytes.toLocaleString('en-US')}\` / \`${portal.limitBytes.toLocaleString('en-US')}\` B (\`${(portal.bytes / portal.limitBytes * 100).toFixed(1)}%\`, \`${(portal.limitBytes - portal.bytes).toLocaleString('en-US')}\` B headroom)`);
      lines.push(`- **Offline precache**: \`${precache.bytes.toLocaleString('en-US')}\` / \`${precache.limitBytes.toLocaleString('en-US')}\` B (\`${(precache.bytes / precache.limitBytes * 100).toFixed(1)}%\`, \`${(precache.limitBytes - precache.bytes).toLocaleString('en-US')}\` B headroom)`);
    }
    const list = Array.isArray(budgetReport.warnings)
      ? budgetReport.warnings
      : budgetReport.metrics
          .filter(m => m.passed && Number.isFinite(m.bytes) && Number.isFinite(m.limitBytes) && m.bytes / m.limitBytes >= HEADROOM_WARN_RATIO)
          .map(m => ({ name: m.name, bytes: m.bytes, limitBytes: m.limitBytes, headroomBytes: m.limitBytes - m.bytes, pct: +(m.bytes / m.limitBytes * 100).toFixed(2) }))
          .sort((a, b) => b.pct - a.pct || a.headroomBytes - b.headroomBytes);
    headroomWarnings.push(...list);
    if (headroomWarnings.length) {
      lines.push('', '| Asset | Bytes | Limit | Usage | Headroom |', '|---|---:|---:|---:|---:|');
      for (const w of headroomWarnings) {
        lines.push(`| \`${w.name}\` | ${w.bytes.toLocaleString('en-US')} | ${w.limitBytes.toLocaleString('en-US')} | **${w.pct.toFixed(2)}%** | ${w.headroomBytes.toLocaleString('en-US')} B |`);
      }
    } else {
      lines.push('', 'All built assets have >2% budget headroom.');
    }
  }
  lines.push('');
  return { markdown: lines.join('\n'), zeroSampleTargets, partialTargets, headroomWarnings, guardrailWarnings };
}

function profile(report) {
  const configKeys = ['samples', 'seconds', 'latency', 'graphics', 'headed', 'viewport', 'deviceScaleFactor', 'serviceWorkers', 'cacheControl', 'storage', 'cpuThrottle', 'networkThrottle', 'order', 'scenarioVersion', 'scenarioSha256', 'browserToolSha256', 'inputToolSha256', 'toolSha256', 'targets'];
  const environmentKeys = ['browserVersion', 'channel', 'renderer', 'node', 'platform', 'release', 'arch', 'cpu', 'logicalCpus'];
  return { config: Object.fromEntries(configKeys.map(key => [key, report.config?.[key]])),
    environment: Object.fromEntries(environmentKeys.map(key => [key, report.environment?.[key]])) };
}
const digest = data => crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');

export function compareReports(baseline, candidate, control = null) {
  for (const report of [baseline, candidate]) {
    if (report.format !== 2 || !report.config || !report.environment || !Array.isArray(report.samples) || !Array.isArray(report.summary)) throw new Error('Expected format-2 performance report');
    if (report.samples.some(sample => sample.error || sample.errors?.length)) throw new Error('A run has failed samples/runtime errors; fix them before comparing');
    for (const target of report.config.targets) {
      const samples = report.samples.filter(sample => sample.target === target);
      if (samples.length < 5) throw new Error(target + ': at least five equivalent samples are required');
      if (samples.length !== report.config.samples) throw new Error(target + ': incomplete sample count');
      if (new Set(samples.map(sample => sample.repetition)).size !== samples.length) throw new Error(target + ': duplicate repetitions');
      if (samples.some(sample => sample.cold.dpr !== report.config.deviceScaleFactor || sample.warm.dpr !== report.config.deviceScaleFactor || sample.cold.controlledByServiceWorker || sample.warm.controlledByServiceWorker || sample.cold.fromServiceWorker || sample.warm.fromServiceWorker)) throw new Error(target + ': DPR or service-worker profile differs');
    }
  }
  const baselineProfile = profile(baseline), candidateProfile = profile(candidate);
  if (JSON.stringify(baselineProfile) !== JSON.stringify(candidateProfile)) throw new Error('Measurements have different browser/environment/scenario profiles; rerun under matched conditions');
  for (const target of baseline.config.targets) {
    const repetitions = new Set(candidate.samples.filter(sample => sample.target === target).map(sample => sample.repetition));
    if (baseline.samples.some(sample => sample.target === target && !repetitions.has(sample.repetition))) {
      throw new Error(target + ': baseline and candidate must use the same repetition IDs for paired timing evidence');
    }
  }
  const profileDigest = digest(baselineProfile);
  if (control && (control.format !== 1 || control.profileDigest !== profileDigest || !Array.isArray(control.timings))) throw new Error('Noise control does not match the measurement profile');
  const timings = [];
  // Recompute from raw samples so stale/edited summaries cannot invent a gain.
  const leftSummary = summarize(baseline.samples, baseline.config.targets);
  const rightSummary = summarize(candidate.samples, candidate.config.targets);
  for (const left of leftSummary) {
    const right = rightSummary.find(row => row.target === left.target);
    if (!right) throw new Error('Candidate lacks target: ' + left.target);
    for (const section of ['cold', 'warm', 'activity']) {
      for (const [metric, before] of Object.entries(left[section])) {
        if (!metric.endsWith('Ms')) continue;
        const after = right[section][metric];
        if (before === null && after === null) continue; // Portal has no playable game.
        if (!before || !after || before.n < 5 || after.n < 5) throw new Error(`${left.target}.${section}.${metric}: insufficient finite samples`);
        const deltaMs = after.median - before.median;
        const measuredSpreadMs = Math.max(before.p90 - before.p10, after.p90 - after.p10, 1);
        const oldControl = control?.timings.find(row => row.target === left.target && row.section === section && row.metric === metric);
        const noiseMs = Math.max(measuredSpreadMs, oldControl?.controlNoiseMs || 0);
        const leftSamples = baseline.samples.filter(sample => sample.target === left.target);
        const rightSamples = candidate.samples.filter(sample => sample.target === left.target);
        const pairs = leftSamples.flatMap(sample => {
          const matched = rightSamples.find(other => other.repetition === sample.repetition);
          return matched ? [matched[section][metric] - sample[section][metric]] : [];
        });
        const needed = Math.ceil(pairs.length * 0.8);
        const consistentlyFaster = pairs.filter(delta => delta < 0).length >= needed;
        const consistentlySlower = pairs.filter(delta => delta > 0).length >= needed;
        timings.push({ target: left.target, section, metric, baseline: before, candidate: after,
          deltaMs: +deltaMs.toFixed(3), noiseMs: +noiseMs.toFixed(3),
          controlNoiseMs: +Math.max(measuredSpreadMs, Math.abs(deltaMs)).toFixed(3), pairs: pairs.length,
          outcome: deltaMs < -noiseMs && consistentlyFaster ? 'improvement beyond observed spread' : deltaMs > noiseMs && consistentlySlower ? 'regression beyond observed spread' : 'within observed noise or inconsistent' });
      }
    }
  }
  const assets = baseline.build.assets.map(before => {
    const after = candidate.build.assets.find(asset => asset.file === before.file);
    if (!after) throw new Error('Candidate lacks asset: ' + before.file);
    return { file: before.file, baselineBytes: before.bytes, candidateBytes: after.bytes, deltaBytes: after.bytes - before.bytes,
      baselineGzipBytes: before.localGzipBytes, candidateGzipBytes: after.localGzipBytes,
      baselineBrotliBytes: before.localBrotliBytes, candidateBrotliBytes: after.localBrotliBytes };
  });
  return { format: 1, profileDigest, profile: baselineProfile,
    baseline: { commit: baseline.build.commit, root: baseline.build.root }, candidate: { commit: candidate.build.commit, root: candidate.build.root },
    criteria: 'At least five samples per target with the same profile. A timing gain/regression must exceed both runs\u2019 p10\u2013p90 spread (and unchanged-control drift when supplied), with the same direction in at least 80% of paired repetitions. A 1 ms resolution floor prevents sub-ms claims. This is an evidence rule, not a confidence interval or classroom FPS claim.',
    timings, assets,
    warnings: baseline.samples.some(sample => sample.activity.restarts) || candidate.samples.some(sample => sample.activity.restarts) ? ['Recovery/reloads occurred; inspect scenarios before making an active-rendering claim.'] : [],
    hasTimingGain: timings.some(metric => metric.outcome.startsWith('improvement')),
    hasTimingRegression: timings.some(metric => metric.outcome.startsWith('regression')),
    hasByteSavings: assets.some(asset => asset.deltaBytes < 0) };
}

function main(argv) {
  if (argv[0] === '--step-summary') {
    const perfPath = argv[1];
    if (!perfPath || perfPath.startsWith('--')) throw new Error('Usage: node tools/perf-compare.mjs --step-summary perf.json [--budgets asset-budgets.json] [--out summary.md]');
    let budgetsPath = null, outPath = process.env.GITHUB_STEP_SUMMARY || null;
    for (let i = 2; i < argv.length; i++) {
      const flag = argv[i], value = argv[++i];
      if (!['--budgets', '--out'].includes(flag) || !value || value.startsWith('--')) throw new Error('Invalid summary option: ' + flag);
      if (flag === '--budgets') budgetsPath = value; else outPath = value;
    }
    const perfReport = JSON.parse(fs.readFileSync(perfPath, 'utf8'));
    const budgetReport = budgetsPath && fs.existsSync(budgetsPath) ? JSON.parse(fs.readFileSync(budgetsPath, 'utf8')) : null;
    const summary = formatStepSummary(perfReport, budgetReport);
    console.log(summary.markdown);
    if (outPath) {
      fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
      fs.appendFileSync(outPath, summary.markdown + '\n');
    }
    for (const item of summary.partialTargets) {
      console.warn(`::warning::Performance target "${item.target}" collected only ${item.samples}/${item.expected} samples`);
    }
    for (const w of summary.guardrailWarnings) {
      console.warn(`::warning::${w.message}`);
    }
    if (summary.zeroSampleTargets.length) {
      const expected = perfReport.config?.samples ?? 5;
      console.error(`::error::Performance target(s) collected 0/${expected} samples: ${summary.zeroSampleTargets.join(', ')}`);
      process.exitCode = 1;
    }
    return;
  }
  const [before, after, ...args] = argv;
  if (!before || !after || before.startsWith('--') || after.startsWith('--')) throw new Error('Usage: node tools/perf-compare.mjs baseline.json candidate.json [--json comparison.json] [--noise baseline-control.json]');
  let output, control;
  for (let i = 0; i < args.length; i++) {
    if (!['--json', '--noise'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Invalid comparison option: ' + args[i]);
    const flag = args[i], value = args[++i];
    if (flag === '--json') output = value; else control = JSON.parse(fs.readFileSync(value));
  }
  const comparison = compareReports(JSON.parse(fs.readFileSync(before)), JSON.parse(fs.readFileSync(after)), control);
  for (const row of comparison.timings.filter(row => ['firstUsefulMs', 'playableMs', 'inputResponsiveMs', 'p95FrameMs'].includes(row.metric))) {
    console.log(`${row.target} ${row.section}.${row.metric}: ${row.baseline.median} -> ${row.candidate.median} ms; delta ${row.deltaMs}, observed noise ${row.noiseMs}; ${row.outcome}`);
  }
  for (const asset of comparison.assets.filter(asset => asset.deltaBytes)) console.log(`${asset.file}: ${asset.baselineBytes} -> ${asset.candidateBytes} bytes (${asset.deltaBytes})`);
  if (output) { const absolute = path.resolve(output); fs.mkdirSync(path.dirname(absolute), { recursive: true }); fs.writeFileSync(absolute, JSON.stringify(comparison, null, 2) + '\n'); }
  console.log('Comparable reports. Keep/revert still requires visual/gameplay/offline checks and no material regression.');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
