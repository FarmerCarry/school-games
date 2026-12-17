import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { testMass } from '../regressions-mass.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));

test('Snake and Blob simulations preserve mass and score invariants', () => testMass({ root }));
