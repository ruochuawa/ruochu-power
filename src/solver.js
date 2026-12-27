// 若初电力电子与开关电源离散状态空间求解器（零依赖原生 ESM）
// 支持 4 套拓扑：Buck 降压、Boost 升压、Buck-Boost 升降压、单相 H 桥 SPWM 逆变器

export const TOPOLOGIES = [
  {
    id: 'buck',
    name: 'Buck 降压',
    short: 'Buck',
    subtitle: '串联开关管 + 续流二极管 + LC 低通滤波，输出 Vout ≈ D·Vin（自动判别 CCM / DCM）',
    defaults: { vin: 24, duty: 0.5, fsw: 50, L: 100, C: 100, R: 10, f0: 50 },
    presets: [
      { name: '24V→12V CCM', params: { vin: 24, duty: 0.5, fsw: 50, L: 100, C: 100, R: 10 } },
      { name: '轻载 DCM', params: { vin: 24, duty: 0.4, fsw: 40, L: 30, C: 100, R: 45 } },
      { name: '低纹波高频', params: { vin: 24, duty: 0.5, fsw: 150, L: 120, C: 220, R: 8 } },
    ],
  },
  {
    id: 'boost',
    name: 'Boost 升压',
    short: 'Boost',
    subtitle: '输入电感储能 + 升压二极管泵浦，输出 Vout ≈ Vin / (1 − D)（自动判别 CCM / DCM）',
    defaults: { vin: 12, duty: 0.5, fsw: 50, L: 120, C: 100, R: 20, f0: 50 },
    presets: [
      { name: '12V→24V CCM', params: { vin: 12, duty: 0.5, fsw: 50, L: 120, C: 100, R: 20 } },
      { name: '轻载 DCM', params: { vin: 12, duty: 0.45, fsw: 40, L: 35, C: 100, R: 90 } },
      { name: '高升压比 3×', params: { vin: 12, duty: 0.67, fsw: 80, L: 180, C: 220, R: 25 } },
    ],
  },
  {
    id: 'buck-boost',
    name: 'Buck-Boost 升降压',
    short: 'Buck-Boost',
    subtitle: '反极性储能变换器，输出 Vout ≈ −D/(1 − D)·Vin，D<0.5 降压、D>0.5 升压',
    defaults: { vin: 12, duty: 0.55, fsw: 50, L: 120, C: 150, R: 20, f0: 50 },
    presets: [
      { name: '升压 −14.7V', params: { vin: 12, duty: 0.55, fsw: 50, L: 120, C: 150, R: 20 } },
      { name: '降压 −6V', params: { vin: 12, duty: 0.34, fsw: 50, L: 120, C: 150, R: 18 } },
      { name: '轻载 DCM', params: { vin: 12, duty: 0.45, fsw: 40, L: 30, C: 120, R: 85 } },
    ],
  },
  {
    id: 'inverter',
    name: 'H 桥 SPWM 逆变',
    short: 'SPWM',
    subtitle: '单相全桥双极性正弦脉宽调制（SPWM）+ LC 正弦滤波，实时观测 THD 与谐波谱',
    defaults: { vin: 48, duty: 0.85, fsw: 5, L: 2000, C: 22, R: 15, f0: 50 },
    presets: [
      { name: '50Hz 标准逆变', params: { vin: 48, duty: 0.85, fsw: 5, L: 2000, C: 22, R: 15, f0: 50 } },
      { name: '低载波看脉宽', params: { vin: 48, duty: 0.8, fsw: 1.2, L: 3500, C: 33, R: 20, f0: 50 } },
      { name: '60Hz 高频滤波', params: { vin: 100, duty: 0.9, fsw: 10, L: 1500, C: 22, R: 25, f0: 60 } },
    ],
  },
];

export function getTopologyById(id) {
  return TOPOLOGIES.find((t) => t.id === id) || TOPOLOGIES[0];
}

// 非理想器件寄生参数（真实反映导通压降、损耗与阻尼）
export const PARASITICS = {
  rOn: 0.08,   // MOSFET 导通电阻 (Ω)
  rL: 0.06,    // 电感直流等效串联电阻 DCR (Ω)
  rC: 0.04,    // 输出电容 ESR (Ω)
  vF: 0.45,    // 肖特基续流二极管正向压降 (V)
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function triangleWave(phase) {
  // phase in [0, 1) -> triangle in [-1, 1]
  const p = phase - Math.floor(phase);
  return p < 0.5 ? -1 + 4 * p : 3 - 4 * p;
}

/**
 * 单步离散状态空间推进（改进中点法 + 精确二极管过零钳位）
 * 状态向量：[iL, vC]
 */
function stepState(topoId, state, dt, params, phase, tNow) {
  const { vin, duty, L_H, C_F, R, f0 } = params;
  const { rOn, rL, rC, vF } = PARASITICS;
  const kRc = R / (R + rC);

  let { iL, vC } = state;

  if (topoId === 'inverter') {
    const tri = triangleWave(phase);
    const ref = duty * Math.sin(2 * Math.PI * f0 * tNow);
    const q14On = ref >= tri;
    const vBridgeBase = q14On ? vin : -vin;
    const rSeries = 2 * rOn + rL;

    const deriv = (il, vc) => {
      const vo = kRc * (vc + rC * il);
      const diL = (vBridgeBase - il * rSeries - vo) / L_H;
      const dvC = (R * il - vc) / ((R + rC) * C_F);
      return [diL, dvC, vo];
    };

    const [di1, dv1] = deriv(iL, vC);
    const [di2, dv2] = deriv(iL + 0.5 * dt * di1, vC + 0.5 * dt * dv1);
    iL += dt * di2;
    vC += dt * dv2;
    const vo = kRc * (vC + rC * iL);
    const vSw = vBridgeBase - iL * (2 * rOn);
    const iIn = q14On ? iL : -iL;
    const pLoss = iL * iL * rSeries + Math.pow((vo - vC) / rC, 2) * rC;
    return {
      iL,
      vC,
      vo,
      vSw,
      pwm: q14On ? 1 : 0,
      ref,
      tri,
      iIn,
      pLoss,
      modeState: q14On ? 'Q1_Q4' : 'Q2_Q3',
    };
  }

  const swOn = phase < duty;

  if (topoId === 'buck') {
    if (swOn) {
      const deriv = (il, vc) => {
        const vo = kRc * (vc + rC * il);
        const diL = (vin - il * (rOn + rL) - vo) / L_H;
        const dvC = (R * il - vc) / ((R + rC) * C_F);
        return [diL, dvC];
      };
      const [di1, dv1] = deriv(iL, vC);
      const [di2, dv2] = deriv(iL + 0.5 * dt * di1, vC + 0.5 * dt * dv1);
      iL = Math.max(0, iL + dt * di2);
      vC += dt * dv2;
      const vo = kRc * (vC + rC * iL);
      return {
        iL,
        vC,
        vo,
        vSw: vin - iL * rOn,
        pwm: 1,
        iIn: iL,
        pSwLoss: iL * iL * rOn,
        pDiodeLoss: 0,
        pIndLoss: iL * iL * rL,
        modeState: 'SW_ON',
      };
    }

    // Switch OFF: diode conducts while iL > 0, else DCM
    if (iL > 1e-6) {
      const deriv = (il, vc) => {
        const vo = kRc * (vc + rC * il);
        const diL = (-vF - il * rL - vo) / L_H;
        const dvC = (R * il - vc) / ((R + rC) * C_F);
        return [diL, dvC];
      };
      const [di1, dv1] = deriv(iL, vC);
      const midI = Math.max(0, iL + 0.5 * dt * di1);
      const [di2, dv2] = deriv(midI, vC + 0.5 * dt * dv1);
      const nextI = iL + dt * di2;
      if (nextI <= 0) {
        iL = 0;
        vC += dt * (-vC / ((R + rC) * C_F));
        const vo = kRc * vC;
        return {
          iL: 0,
          vC,
          vo,
          vSw: vo,
          pwm: 0,
          iIn: 0,
          pSwLoss: 0,
          pDiodeLoss: 0,
          pIndLoss: 0,
          modeState: 'DCM_OFF',
        };
      }
      iL = nextI;
      vC += dt * dv2;
      const vo = kRc * (vC + rC * iL);
      return {
        iL,
        vC,
        vo,
        vSw: -vF,
        pwm: 0,
        iIn: 0,
        pSwLoss: 0,
        pDiodeLoss: vF * iL,
        pIndLoss: iL * iL * rL,
        modeState: 'DIODE_ON',
      };
    }

    // Already in DCM
    iL = 0;
    vC += dt * (-vC / ((R + rC) * C_F));
    const vo = kRc * vC;
    return {
      iL: 0,
      vC,
      vo,
      vSw: vo,
      pwm: 0,
      iIn: 0,
      pSwLoss: 0,
      pDiodeLoss: 0,
      pIndLoss: 0,
      modeState: 'DCM_OFF',
    };
  }

  if (topoId === 'boost') {
    if (swOn) {
      const deriv = (il, vc) => {
        const diL = (vin - il * (rOn + rL)) / L_H;
        const dvC = -vc / ((R + rC) * C_F);
        return [diL, dvC];
      };
      const [di1, dv1] = deriv(iL, vC);
      const [di2, dv2] = deriv(iL + 0.5 * dt * di1, vC + 0.5 * dt * dv1);
      iL = Math.max(0, iL + dt * di2);
      vC += dt * dv2;
      const vo = kRc * vC;
      return {
        iL,
        vC,
        vo,
        vSw: iL * rOn,
        pwm: 1,
        iIn: iL,
        pSwLoss: iL * iL * rOn,
        pDiodeLoss: 0,
        pIndLoss: iL * iL * rL,
        modeState: 'SW_ON',
      };
    }

    if (iL > 1e-6) {
      const deriv = (il, vc) => {
        const vo = kRc * (vc + rC * il);
        const diL = (vin - vF - il * rL - vo) / L_H;
        const dvC = (R * il - vc) / ((R + rC) * C_F);
        return [diL, dvC];
      };
      const [di1, dv1] = deriv(iL, vC);
      const midI = Math.max(0, iL + 0.5 * dt * di1);
      const [di2, dv2] = deriv(midI, vC + 0.5 * dt * dv1);
      const nextI = iL + dt * di2;
      if (nextI <= 0) {
        iL = 0;
        vC += dt * (-vC / ((R + rC) * C_F));
        const vo = kRc * vC;
        return {
          iL: 0,
          vC,
          vo,
          vSw: vin,
          pwm: 0,
          iIn: 0,
          pSwLoss: 0,
          pDiodeLoss: 0,
          pIndLoss: 0,
          modeState: 'DCM_OFF',
        };
      }
      iL = nextI;
      vC += dt * dv2;
      const vo = kRc * (vC + rC * iL);
      return {
        iL,
        vC,
        vo,
        vSw: vo + vF,
        pwm: 0,
        iIn: iL,
        pSwLoss: 0,
        pDiodeLoss: vF * iL,
        pIndLoss: iL * iL * rL,
        modeState: 'DIODE_ON',
      };
    }

    iL = 0;
    vC += dt * (-vC / ((R + rC) * C_F));
    const vo = kRc * vC;
    return {
      iL: 0,
      vC,
      vo,
      vSw: vin,
      pwm: 0,
      iIn: 0,
      pSwLoss: 0,
      pDiodeLoss: 0,
      pIndLoss: 0,
      modeState: 'DCM_OFF',
    };
  }

  // buck-boost (inverting: vC <= 0 in steady state)
  if (swOn) {
    const deriv = (il, vc) => {
      const diL = (vin - il * (rOn + rL)) / L_H;
      const dvC = -vc / ((R + rC) * C_F);
      return [diL, dvC];
    };
    const [di1, dv1] = deriv(iL, vC);
    const [di2, dv2] = deriv(iL + 0.5 * dt * di1, vC + 0.5 * dt * dv1);
    iL = Math.max(0, iL + dt * di2);
    vC += dt * dv2;
    const vo = kRc * vC;
    return {
      iL,
      vC,
      vo,
      vSw: vin - iL * rOn,
      pwm: 1,
      iIn: iL,
      pSwLoss: iL * iL * rOn,
      pDiodeLoss: 0,
      pIndLoss: iL * iL * rL,
      modeState: 'SW_ON',
    };
  }

  if (iL > 1e-6) {
    const deriv = (il, vc) => {
      const vo = kRc * (vc - rC * il);
      const diL = (vo - vF - il * rL) / L_H;
      const dvC = (-R * il - vc) / ((R + rC) * C_F);
      return [diL, dvC];
    };
    const [di1, dv1] = deriv(iL, vC);
    const midI = Math.max(0, iL + 0.5 * dt * di1);
    const [di2, dv2] = deriv(midI, vC + 0.5 * dt * dv1);
    const nextI = iL + dt * di2;
    if (nextI <= 0) {
      iL = 0;
      vC += dt * (-vC / ((R + rC) * C_F));
      const vo = kRc * vC;
      return {
        iL: 0,
        vC,
        vo,
        vSw: 0,
        pwm: 0,
        iIn: 0,
        pSwLoss: 0,
        pDiodeLoss: 0,
        pIndLoss: 0,
        modeState: 'DCM_OFF',
      };
    }
    iL = nextI;
    vC += dt * dv2;
    const vo = kRc * (vC - rC * iL);
    return {
      iL,
      vC,
      vo,
      vSw: vo - vF,
      pwm: 0,
      iIn: 0,
      pSwLoss: 0,
      pDiodeLoss: vF * iL,
      pIndLoss: iL * iL * rL,
      modeState: 'DIODE_ON',
    };
  }

  iL = 0;
  vC += dt * (-vC / ((R + rC) * C_F));
  const vo = kRc * vC;
  return {
    iL: 0,
    vC,
    vo,
    vSw: 0,
    pwm: 0,
    iIn: 0,
    pSwLoss: 0,
    pDiodeLoss: 0,
    pIndLoss: 0,
    modeState: 'DCM_OFF',
  };
}

/**
 * 计算单相逆变器输出电压前 K 次谐波幅值与 THD%
 */
export function computeHarmonics(samples, maxHarmonic = 15) {
  const N = samples.length;
  if (N < 16) return { thd: 0, fundamental: 0, harmonics: [] };
  const harmonics = [];
  for (let h = 1; h <= maxHarmonic; h++) {
    let re = 0;
    let im = 0;
    const w = (2 * Math.PI * h) / N;
    for (let n = 0; n < N; n++) {
      const ang = w * n;
      re += samples[n] * Math.cos(ang);
      im -= samples[n] * Math.sin(ang);
    }
    const mag = (2 / N) * Math.hypot(re, im);
    harmonics.push({ order: h, mag });
  }
  const f1 = harmonics[0]?.mag || 1e-9;
  let sumSq = 0;
  for (let i = 1; i < harmonics.length; i++) {
    sumSq += harmonics[i].mag * harmonics[i].mag;
  }
  const thd = (Math.sqrt(sumSq) / Math.max(f1, 1e-6)) * 100;
  return { thd, fundamental: f1, harmonics };
}

/**
 * 求解指定拓扑的稳态离散波形与工程指标
 */
export function solvePowerTopology(topoId, rawParams = {}) {
  const topo = getTopologyById(topoId);
  const p = { ...topo.defaults, ...rawParams };

  const vin = clamp(Number(p.vin) || topo.defaults.vin, 1, 500);
  const duty = clamp(Number(p.duty) || topo.defaults.duty, 0.05, 0.98);
  const fswKHz = clamp(Number(p.fsw) || topo.defaults.fsw, 0.5, 500);
  const fswHz = fswKHz * 1000;
  const L_H = clamp(Number(p.L) || topo.defaults.L, 5, 50000) * 1e-6;
  const C_F = clamp(Number(p.C) || topo.defaults.C, 2, 5000) * 1e-6;
  const R = clamp(Number(p.R) || topo.defaults.R, 1, 500);
  const f0 = clamp(Number(p.f0) || topo.defaults.f0 || 50, 10, 400);

  const simParams = { vin, duty, fswHz, L_H, C_F, R, f0 };
  const lcResonantHz = 1 / (2 * Math.PI * Math.sqrt(L_H * C_F));

  if (topo.id === 'inverter') {
    const T0 = 1 / f0;
    const Tsw = 1 / fswHz;
    // 确保每个开关周期至少有 12 个积分步，且基波周期内采样足够精细
    const stepsPerSw = Math.max(12, Math.min(32, Math.round(2400 / Math.max(1, fswHz / f0))));
    const dt = Tsw / stepsPerSw;
    const warmupCycles = 4;
    const totalWarmupSteps = Math.round((warmupCycles * T0) / dt);
    const recordCycles = 1.5;
    const totalRecordSteps = Math.round((recordCycles * T0) / dt);

    let st = { iL: 0, vC: 0 };
    let t = 0;

    for (let k = 0; k < totalWarmupSteps; k++) {
      const phase = (t * fswHz) % 1;
      const res = stepState('inverter', st, dt, simParams, phase, t);
      st.iL = res.iL;
      st.vC = res.vC;
      t += dt;
    }

    const stride = Math.max(1, Math.floor(totalRecordSteps / 420));
    const wave = { t: [], vo: [], iL: [], vSw: [], pwm: [], ref: [], modeState: [] };

    // 用严格 1 个基波周期做功率和 FFT 统计
    const oneCycleSteps = Math.round(T0 / dt);
    const fftSamples = [];
    const fftStride = Math.max(1, Math.floor(oneCycleSteps / 256));

    let sumVoSq = 0;
    let sumIlSq = 0;
    let sumPIn = 0;
    let sumPOut = 0;
    let voMax = -Infinity;
    let voMin = Infinity;

    for (let k = 0; k < totalRecordSteps; k++) {
      const phase = (t * fswHz) % 1;
      const res = stepState('inverter', st, dt, simParams, phase, t);
      st.iL = res.iL;
      st.vC = res.vC;

      if (k < oneCycleSteps) {
        sumVoSq += res.vo * res.vo;
        sumIlSq += res.iL * res.iL;
        sumPIn += vin * res.iIn;
        sumPOut += (res.vo * res.vo) / R;
        if (res.vo > voMax) voMax = res.vo;
        if (res.vo < voMin) voMin = res.vo;
        if (k % fftStride === 0) fftSamples.push(res.vo);
      }

      if (k % stride === 0) {
        wave.t.push(k * dt);
        wave.vo.push(res.vo);
        wave.iL.push(res.iL);
        wave.vSw.push(res.vSw);
        wave.pwm.push(res.pwm);
        wave.ref.push(res.ref);
        wave.modeState.push(res.modeState);
      }
      t += dt;
    }

    const vRms = Math.sqrt(sumVoSq / Math.max(1, oneCycleSteps));
    const iRms = Math.sqrt(sumIlSq / Math.max(1, oneCycleSteps));
    const pIn = sumPIn / Math.max(1, oneCycleSteps);
    const pOut = sumPOut / Math.max(1, oneCycleSteps);
    const efficiency = pIn > 1e-6 ? clamp((pOut / pIn) * 100, 0, 99.9) : 0;
    const spec = computeHarmonics(fftSamples, 15);

    return {
      topoId: 'inverter',
      params: { vin, duty, fsw: fswKHz, L: L_H * 1e6, C: C_F * 1e6, R, f0 },
      wave,
      metrics: {
        vOutAvg: vRms,
        vOutIdeal: (duty * vin) / Math.SQRT2,
        vRipple: voMax - voMin,
        vRipplePct: spec.thd,
        iLAvg: iRms,
        iLRipple: Math.max(...wave.iL) - Math.min(...wave.iL),
        iLMin: Math.min(...wave.iL),
        iLMax: Math.max(...wave.iL),
        mode: 'SPWM 连续',
        isDcm: false,
        dcmRatio: 0,
        pIn,
        pOut,
        efficiency,
        thd: spec.thd,
        lcResonantHz,
        harmonics: spec.harmonics,
        losses: {
          sw: Math.max(0, pIn - pOut) * 0.65,
          diode: 0,
          ind: Math.max(0, pIn - pOut) * 0.35,
        },
      },
    };
  }

  // DC-DC 变换器（Buck / Boost / Buck-Boost）
  const Tsw = 1 / fswHz;
  const stepsPerCycle = 120;
  const dt = Tsw / stepsPerCycle;

  // 解析初值猜测（加速收敛到严格周期稳态）
  let vInit = 0;
  let iInit = 0;
  if (topo.id === 'buck') {
    vInit = duty * vin;
    iInit = vInit / R;
  } else if (topo.id === 'boost') {
    vInit = vin / Math.max(0.12, 1 - duty);
    iInit = (vInit * vInit) / (R * vin);
  } else {
    vInit = -(duty / Math.max(0.12, 1 - duty)) * vin;
    iInit = (Math.abs(vInit) / R) / Math.max(0.12, 1 - duty);
  }

  const st = { iL: Math.max(0, iInit), vC: vInit };
  const tauRC = R * C_F;
  const warmupCycles = clamp(Math.ceil((6 * tauRC) / Tsw), 60, 600);

  let prevCycleVo = vInit;
  for (let cyc = 0; cyc < warmupCycles; cyc++) {
    let sumV = 0;
    for (let s = 0; s < stepsPerCycle; s++) {
      const phase = s / stepsPerCycle;
      const res = stepState(topo.id, st, dt, simParams, phase, 0);
      st.iL = res.iL;
      st.vC = res.vC;
      sumV += res.vo;
    }
    const avgV = sumV / stepsPerCycle;
    if (cyc > 30 && Math.abs(avgV - prevCycleVo) < 1e-4 * Math.max(1, Math.abs(avgV))) {
      break;
    }
    prevCycleVo = avgV;
  }

  // 记录 3 个完整开关周期用于示波器与指标统计
  const recordCycles = 3;
  const wave = { t: [], vo: [], iL: [], vSw: [], pwm: [], modeState: [] };

  let sumVo = 0;
  let sumIl = 0;
  let sumPIn = 0;
  let sumPOut = 0;
  let sumPSw = 0;
  let sumPDiode = 0;
  let sumPInd = 0;
  let dcmCount = 0;
  let voMax = -Infinity;
  let voMin = Infinity;
  let iLMax = -Infinity;
  let iLMin = Infinity;

  const totalSamples = recordCycles * stepsPerCycle;
  for (let cyc = 0; cyc < recordCycles; cyc++) {
    for (let s = 0; s < stepsPerCycle; s++) {
      const phase = s / stepsPerCycle;
      const res = stepState(topo.id, st, dt, simParams, phase, 0);
      st.iL = res.iL;
      st.vC = res.vC;

      const idx = cyc * stepsPerCycle + s;
      wave.t.push(idx * dt);
      wave.vo.push(res.vo);
      wave.iL.push(res.iL);
      wave.vSw.push(res.vSw);
      wave.pwm.push(res.pwm);
      wave.modeState.push(res.modeState);

      sumVo += res.vo;
      sumIl += res.iL;
      sumPIn += vin * res.iIn;
      sumPOut += (res.vo * res.vo) / R;
      sumPSw += res.pSwLoss || 0;
      sumPDiode += res.pDiodeLoss || 0;
      sumPInd += res.pIndLoss || 0;
      if (res.modeState === 'DCM_OFF') dcmCount++;
      if (res.vo > voMax) voMax = res.vo;
      if (res.vo < voMin) voMin = res.vo;
      if (res.iL > iLMax) iLMax = res.iL;
      if (res.iL < iLMin) iLMin = res.iL;
    }
  }

  const vOutAvg = sumVo / totalSamples;
  const iLAvg = sumIl / totalSamples;
  const vRipple = voMax - voMin;
  const vRipplePct = Math.abs(vOutAvg) > 1e-4 ? (vRipple / Math.abs(vOutAvg)) * 100 : 0;
  const iLRipple = iLMax - iLMin;
  const dcmRatio = dcmCount / totalSamples;
  const isDcm = dcmRatio > 0.01 || iLMin <= 1e-5;
  const pIn = sumPIn / totalSamples;
  const pOut = sumPOut / totalSamples;
  const efficiency = pIn > 1e-6 ? clamp((pOut / pIn) * 100, 0, 99.9) : 0;

  let vOutIdeal = 0;
  if (topo.id === 'buck') vOutIdeal = duty * vin;
  else if (topo.id === 'boost') vOutIdeal = vin / (1 - duty);
  else vOutIdeal = -(duty / (1 - duty)) * vin;

  return {
    topoId: topo.id,
    params: { vin, duty, fsw: fswKHz, L: L_H * 1e6, C: C_F * 1e6, R, f0 },
    wave,
    metrics: {
      vOutAvg,
      vOutIdeal,
      vRipple,
      vRipplePct,
      iLAvg,
      iLRipple,
      iLMin,
      iLMax,
      mode: isDcm ? 'DCM 断续' : 'CCM 连续',
      isDcm,
      dcmRatio,
      pIn,
      pOut,
      efficiency,
      thd: 0,
      lcResonantHz,
      harmonics: [],
      losses: {
        sw: sumPSw / totalSamples,
        diode: sumPDiode / totalSamples,
        ind: sumPInd / totalSamples,
      },
    },
  };
}

/**
 * 导出仿真波形为标准 CSV 字符串
 */
export function exportWaveCsv(result) {
  const lines = ['time_us,v_out_V,i_L_A,v_sw_V,pwm_gate,conduction_state'];
  const { t, vo, iL, vSw, pwm, modeState } = result.wave;
  for (let i = 0; i < t.length; i++) {
    lines.push(
      [
        (t[i] * 1e6).toFixed(4),
        vo[i].toFixed(5),
        iL[i].toFixed(5),
        vSw[i].toFixed(5),
        pwm[i],
        modeState[i],
      ].join(','),
    );
  }
  return lines.join('\n') + '\n';
}
