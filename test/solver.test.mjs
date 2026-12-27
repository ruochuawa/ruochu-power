import test from 'node:test';
import assert from 'node:assert/strict';
import { computeHarmonics, exportWaveCsv, solvePowerTopology } from '../src/solver.js';

test('Buck CCM steady-state voltage, ripple, and efficiency', () => {
  const res = solvePowerTopology('buck', { vin: 24, duty: 0.5, fsw: 50, L: 100, C: 100, R: 10 });
  assert.equal(res.metrics.isDcm, false);
  assert.equal(res.metrics.mode, 'CCM 连续');
  assert.ok(res.metrics.vOutAvg > 11.2 && res.metrics.vOutAvg < 12.1, `Expected ~11.7V, got ${res.metrics.vOutAvg}`);
  assert.ok(res.metrics.vRipple > 0 && res.metrics.vRipple < 0.5, `Unexpected ripple: ${res.metrics.vRipple}`);
  assert.ok(res.metrics.efficiency > 88 && res.metrics.efficiency < 99.5, `Unexpected eff: ${res.metrics.efficiency}`);
  assert.ok(res.wave.modeState.includes('SW_ON'));
  assert.ok(res.wave.modeState.includes('DIODE_ON'));
});

test('Buck DCM auto-detection under light load and small inductance', () => {
  const res = solvePowerTopology('buck', { vin: 24, duty: 0.4, fsw: 40, L: 30, C: 100, R: 45 });
  assert.equal(res.metrics.isDcm, true);
  assert.equal(res.metrics.mode, 'DCM 断续');
  assert.equal(res.metrics.iLMin, 0);
  assert.ok(res.metrics.vOutAvg > 0.4 * 24, `DCM Buck output (${res.metrics.vOutAvg}) should exceed D*Vin`);
  assert.ok(res.wave.modeState.includes('DCM_OFF'));
});

test('Boost CCM steps up voltage accurately', () => {
  const res = solvePowerTopology('boost', { vin: 12, duty: 0.5, fsw: 50, L: 120, C: 100, R: 20 });
  assert.equal(res.metrics.isDcm, false);
  assert.ok(res.metrics.vOutAvg > 21.5 && res.metrics.vOutAvg < 24.2, `Expected ~23V, got ${res.metrics.vOutAvg}`);
  assert.ok(res.metrics.efficiency > 85);
});

test('Boost DCM auto-detection under light load', () => {
  const res = solvePowerTopology('boost', { vin: 12, duty: 0.45, fsw: 40, L: 35, C: 100, R: 90 });
  assert.equal(res.metrics.isDcm, true);
  assert.equal(res.metrics.iLMin, 0);
  assert.ok(res.wave.modeState.includes('DCM_OFF'));
});

test('Buck-Boost inverting output in both step-up and step-down duty ranges', () => {
  const up = solvePowerTopology('buck-boost', { vin: 12, duty: 0.55, fsw: 50, L: 120, C: 150, R: 20 });
  assert.equal(up.metrics.isDcm, false);
  assert.ok(up.metrics.vOutAvg < -12.5 && up.metrics.vOutAvg > -15.5, `Expected ~-14V, got ${up.metrics.vOutAvg}`);

  const down = solvePowerTopology('buck-boost', { vin: 12, duty: 0.34, fsw: 50, L: 120, C: 150, R: 18 });
  assert.ok(down.metrics.vOutAvg < -4.5 && down.metrics.vOutAvg > -6.8, `Expected ~-5.8V, got ${down.metrics.vOutAvg}`);
});

test('Single-phase H-bridge SPWM inverter produces low-THD sinusoidal output', () => {
  const res = solvePowerTopology('inverter', { vin: 48, duty: 0.85, fsw: 5, L: 2000, C: 22, R: 15, f0: 50 });
  const idealRms = (0.85 * 48) / Math.SQRT2;
  assert.ok(Math.abs(res.metrics.vOutAvg - idealRms) < 3.5, `Expected ~${idealRms.toFixed(1)}Vrms, got ${res.metrics.vOutAvg}`);
  assert.ok(res.metrics.thd > 0 && res.metrics.thd < 12, `Expected low THD, got ${res.metrics.thd}%`);
  assert.equal(res.metrics.harmonics.length, 15);
  assert.ok(res.wave.modeState.includes('Q1_Q4'));
  assert.ok(res.wave.modeState.includes('Q2_Q3'));
});

test('computeHarmonics identifies pure sine fundamental with near-zero THD', () => {
  const N = 256;
  const samples = Array.from({ length: N }, (_, n) => 10 * Math.sin((2 * Math.PI * n) / N));
  const spec = computeHarmonics(samples, 10);
  assert.ok(Math.abs(spec.fundamental - 10) < 1e-6);
  assert.ok(spec.thd < 1e-4);
});

test('exportWaveCsv produces valid CSV without NaN', () => {
  const res = solvePowerTopology('buck');
  const csv = exportWaveCsv(res);
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'time_us,v_out_V,i_L_A,v_sw_V,pwm_gate,conduction_state');
  assert.equal(lines.length, res.wave.t.length + 1);
  assert.ok(!csv.includes('NaN'));
});
