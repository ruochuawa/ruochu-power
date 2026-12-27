import { TOPOLOGIES, exportWaveCsv, getTopologyById, solvePowerTopology } from './solver.js';
import { renderDetail, renderScope, renderTopology } from './renderer.js';
import { buildLabUrl, mountSuiteSwitcher, parseHandoffParams, showHandoffBanner } from './suite.js';

const $ = (id) => document.getElementById(id);

const topoCanvas = $('topo-canvas');
const scopeCanvas = $('scope-canvas');
const detailCanvas = $('detail-canvas');

const state = {
  topoId: TOPOLOGIES[0].id,
  params: { ...TOPOLOGIES[0].defaults },
  running: true,
  channels: { pwm: true, vsw: false },
  result: null,
  cursorFloat: 0,
  particlePhase: 0,
};

function getSliderDefs(topoId) {
  if (topoId === 'inverter') {
    return [
      { key: 'vin', label: '直流母线 Vdc', min: 24, max: 220, step: 2, unit: 'V' },
      { key: 'duty', label: '调制度 ma', min: 0.15, max: 1.0, step: 0.01, unit: '' },
      { key: 'f0', label: '基波频率 f0', min: 20, max: 100, step: 5, unit: 'Hz' },
      { key: 'fsw', label: '载波频率 fsw', min: 1, max: 15, step: 0.2, unit: 'kHz' },
      { key: 'L', label: '滤波电感 Lf', min: 500, max: 6000, step: 100, unit: 'µH' },
      { key: 'C', label: '滤波电容 Cf', min: 5, max: 100, step: 1, unit: 'µF' },
      { key: 'R', label: '负载电阻 R', min: 5, max: 80, step: 1, unit: 'Ω' },
    ];
  }
  return [
    { key: 'vin', label: '输入电压 Vin', min: 5, max: 48, step: 1, unit: 'V' },
    { key: 'duty', label: '占空比 D', min: 0.1, max: 0.85, step: 0.01, unit: '' },
    { key: 'fsw', label: '开关频率 fsw', min: 10, max: 200, step: 5, unit: 'kHz' },
    { key: 'L', label: '电感 L', min: 15, max: 400, step: 5, unit: 'µH' },
    { key: 'C', label: '输出电容 C', min: 10, max: 470, step: 10, unit: 'µF' },
    { key: 'R', label: '负载电阻 R', min: 4, max: 120, step: 1, unit: 'Ω' },
  ];
}

function formatSliderValue(def, val) {
  if (def.key === 'duty') return `${(val * 100).toFixed(0)}%`;
  if (def.key === 'L' && val >= 1000) return `${(val / 1000).toFixed(1)} mH`;
  if (def.step < 1) return `${Number(val).toFixed(1)} ${def.unit}`.trim();
  return `${Number(val).toFixed(0)} ${def.unit}`.trim();
}

function renderTopoButtons() {
  const box = $('topo-list');
  box.innerHTML = '';
  for (const t of TOPOLOGIES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip' + (t.id === state.topoId ? ' active' : '');
    btn.textContent = t.name;
    btn.dataset.topo = t.id;
    btn.addEventListener('click', () => loadTopology(t.id));
    box.appendChild(btn);
  }
}

function renderPresetButtons() {
  const topo = getTopologyById(state.topoId);
  const box = $('preset-list');
  box.innerHTML = '';
  for (const preset of topo.presets) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = preset.name;
    btn.addEventListener('click', () => {
      state.params = { ...topo.defaults, ...preset.params };
      renderSliders();
      recompute();
    });
    box.appendChild(btn);
  }
}

function renderSliders() {
  const box = $('param-sliders');
  box.innerHTML = '';
  const defs = getSliderDefs(state.topoId);
  for (const def of defs) {
    const curVal = state.params[def.key];
    const label = document.createElement('label');
    label.className = 'field';

    const head = document.createElement('span');
    const title = document.createTextNode(`${def.label} `);
    const strong = document.createElement('strong');
    strong.textContent = formatSliderValue(def, curVal);
    head.append(title, strong);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(def.min);
    input.max = String(def.max);
    input.step = String(def.step);
    input.value = String(curVal);
    input.dataset.param = def.key;
    input.addEventListener('input', () => {
      const next = Number(input.value);
      state.params[def.key] = next;
      strong.textContent = formatSliderValue(def, next);
      recompute();
    });

    label.append(head, input);
    box.appendChild(label);
  }
}

function updateMetricsUi() {
  const res = state.result;
  if (!res) return;
  const topo = getTopologyById(state.topoId);
  const m = res.metrics;

  $('scene-title').textContent = topo.name;
  $('scene-sub').textContent = ` · ${topo.subtitle}`;

  if (state.topoId === 'inverter') {
    $('sim-meta').textContent = `f0 = ${res.params.f0} Hz · fsw = ${res.params.fsw.toFixed(1)} kHz · ma = ${(res.params.duty * 100).toFixed(0)}%`;
    $('lbl-vout').textContent = '输出有效值 Vrms';
    $('m-vout').textContent = `${m.vOutAvg.toFixed(2)} V`;
    $('m-vout-sub').textContent = `理论基波 ${m.vOutIdeal.toFixed(2)} Vrms`;

    $('lbl-ripple').textContent = '总谐波失真 THD';
    $('m-ripple').textContent = `${m.thd.toFixed(2)}%`;
    $('m-ripple-sub').textContent = `峰峰值 Vpp = ${m.vRipple.toFixed(1)} V`;

    $('scope-meta').textContent = '1.5 个基波周期';
    $('detail-title').textContent = '输出电压谐波频谱 (1~15 次)';
    $('detail-meta').textContent = `THD ${m.thd.toFixed(2)}%`;
  } else {
    $('sim-meta').textContent = `fsw = ${res.params.fsw.toFixed(0)} kHz · D = ${(res.params.duty * 100).toFixed(0)}%`;
    $('lbl-vout').textContent = '输出电压均值 Vout';
    $('m-vout').textContent = `${m.vOutAvg.toFixed(2)} V`;
    $('m-vout-sub').textContent = `理想值 ${m.vOutIdeal.toFixed(2)} V`;

    $('lbl-ripple').textContent = '输出电压纹波 ΔVpp';
    const rippleText = m.vRipple >= 1 ? `${m.vRipple.toFixed(2)} V` : `${(m.vRipple * 1000).toFixed(1)} mV`;
    $('m-ripple').textContent = rippleText;
    $('m-ripple-sub').textContent = `纹波率 ${m.vRipplePct.toFixed(2)}%`;

    $('scope-meta').textContent = '3 个开关周期';
    $('detail-title').textContent = 'AC 耦合输出纹波放大';
    $('detail-meta').textContent = `ΔVpp = ${rippleText}`;
  }

  const modeEl = $('m-mode');
  modeEl.textContent = m.mode;
  modeEl.className = m.isDcm ? 'mode-dcm' : 'mode-ccm';
  $('m-il-sub').textContent = `ILavg = ${m.iLAvg.toFixed(2)} A · ΔIL = ${m.iLRipple.toFixed(2)} A`;

  $('m-eff').textContent = `${m.efficiency.toFixed(1)}%`;
  const fcStr = m.lcResonantHz >= 1000 ? `${(m.lcResonantHz / 1000).toFixed(2)} kHz` : `${m.lcResonantHz.toFixed(0)} Hz`;
  $('m-eff-sub').textContent = `Pout = ${m.pOut.toFixed(1)} W · fLC = ${fcStr}`;
}

function recompute() {
  state.result = solvePowerTopology(state.topoId, state.params);
  updateMetricsUi();
  drawAll();
}

function loadTopology(topoId) {
  const topo = getTopologyById(topoId);
  state.topoId = topo.id;
  state.params = { ...topo.defaults };
  state.cursorFloat = 0;
  renderTopoButtons();
  renderPresetButtons();
  renderSliders();
  recompute();
}

function drawAll() {
  if (!state.result) return;
  const idx = Math.floor(state.cursorFloat) % Math.max(1, state.result.wave.t.length);
  renderTopology(topoCanvas, state.result, idx, state.particlePhase);
  renderScope(scopeCanvas, state.result, state.channels, idx);
  renderDetail(detailCanvas, state.result);
}

// Topbar & channel bindings
$('btn-toggle').addEventListener('click', () => {
  state.running = !state.running;
  $('btn-toggle').textContent = state.running ? '暂停' : '继续';
});

$('btn-reset').addEventListener('click', () => {
  loadTopology(state.topoId);
});

$('btn-csv').addEventListener('click', () => {
  if (!state.result) return;
  const csv = exportWaveCsv(state.result);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.download = `ruochu-power-${state.topoId}.csv`;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('btn-png').addEventListener('click', () => {
  const a = document.createElement('a');
  a.download = `ruochu-power-${state.topoId}.png`;
  a.href = topoCanvas.toDataURL('image/png');
  a.click();
});

$('btn-ch-pwm').addEventListener('click', (e) => {
  state.channels.pwm = !state.channels.pwm;
  e.currentTarget.classList.toggle('active', state.channels.pwm);
  drawAll();
});

$('btn-ch-vsw').addEventListener('click', (e) => {
  state.channels.vsw = !state.channels.vsw;
  e.currentTarget.classList.toggle('active', state.channels.vsw);
  drawAll();
});

// 跨站联动：送入 PID 与控制系统 / 模拟电路 SPICE
$('btn-to-ctrl').addEventListener('click', () => {
  if (!state.result) return;
  const topo = getTopologyById(state.topoId);
  const lcHz = Math.round(state.result.metrics.lcResonantHz);
  const url = buildLabUrl('ruochu-ctrl', {
    from: 'power',
    filterFc: lcHz,
    filterOrder: 2,
    filterType: 'lowpass',
    label: `${topo.name} LC滤波 (fLC=${lcHz}Hz)`,
  });
  window.location.href = url;
});

$('btn-to-spice').addEventListener('click', () => {
  if (!state.result) return;
  const topo = getTopologyById(state.topoId);
  const freqHz = Math.round(state.result.params.fsw * 1000);
  const url = buildLabUrl('ruochu-spice', {
    from: 'power',
    circuit: 'rc-lowpass',
    freq: freqHz,
    label: `${topo.name} 开关激励 (${state.result.params.fsw} kHz)`,
  });
  window.location.href = url;
});

// 挂载 9 站统一导航
mountSuiteSwitcher(document.querySelector('.top-actions'), 'ruochu-power');

// 处理外部 URL 传入参数
const inbound = parseHandoffParams();
if (inbound.topo && TOPOLOGIES.some((t) => t.id === inbound.topo)) {
  loadTopology(inbound.topo);
  if (inbound.label) {
    showHandoffBanner(`已导入电力电子参数：${inbound.label}`);
  }
} else {
  loadTopology(TOPOLOGIES[0].id);
}

function tick() {
  if (state.running && state.result) {
    const N = state.result.wave.t.length;
    state.cursorFloat = (state.cursorFloat + 0.55) % Math.max(1, N);
    state.particlePhase = (state.particlePhase + 0.016) % 1;
  }
  drawAll();
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
