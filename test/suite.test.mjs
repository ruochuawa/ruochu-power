import test from 'node:test';
import assert from 'node:assert/strict';
import { LAB_SUITE, buildLabUrl, parseHandoffParams } from '../src/suite.js';

test('LAB_SUITE includes all 9 labs with ruochu-cpu (4192) and ruochu-power (4193)', () => {
  assert.equal(LAB_SUITE.length, 9);
  const cpu = LAB_SUITE.find((x) => x.id === 'ruochu-cpu');
  const power = LAB_SUITE.find((x) => x.id === 'ruochu-power');
  assert.equal(cpu?.port, 4192);
  assert.equal(power?.port, 4193);
});

test('buildLabUrl resolves localhost ports and GitHub Pages URLs with query params', () => {
  const localUrl = buildLabUrl('ruochu-ctrl', { from: 'dsp', filterFc: 1590 }, { hostname: '127.0.0.1' });
  assert.equal(localUrl, 'http://127.0.0.1:4189/?from=dsp&filterFc=1590');

  const prodUrl = buildLabUrl('ruochu-spice', { from: 'logic', freq: 50000 }, { hostname: 'ruochuawa.github.io' });
  assert.equal(prodUrl, 'https://ruochuawa.github.io/ruochu-spice/?from=logic&freq=50000');
});

test('parseHandoffParams parses query string safely', () => {
  const params = parseHandoffParams('?topo=boost&label=12V-24V');
  assert.deepEqual(params, { topo: 'boost', label: '12V-24V' });
});
