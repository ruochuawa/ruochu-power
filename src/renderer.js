// 若初电力电子与开关电源 Canvas 可视化渲染器（原理图导通发光路径 + 示波器 + 纹波/谐波谱）

const COLORS = {
  bg: '#07111e',
  grid: 'rgba(120, 165, 220, 0.09)',
  wireIdle: 'rgba(148, 163, 184, 0.34)',
  cyan: '#38bdf8',
  amber: '#fbbf24',
  emerald: '#34d399',
  rose: '#fb7185',
  text: '#e6eef8',
  muted: '#8ca3bf',
};

function drawGrid(ctx, w, h, step = 28) {
  ctx.save();
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = step; x < w; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = step; y < h; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawWire(ctx, pts, { active = false, color = COLORS.cyan, width = 2.4 } = {}) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (active) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width + 1.2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
  } else {
    ctx.strokeStyle = COLORS.wireIdle;
    ctx.lineWidth = width;
  }
  ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, pts, phase, color = '#fde047', count = 5, reverse = false) {
  let totalLen = 0;
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dy = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dy);
    segs.push({ x0: pts[i][0], y0: pts[i][1], dx, dy, len });
    totalLen += len;
  }
  if (totalLen < 1) return;

  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  for (let k = 0; k < count; k++) {
    let u = (phase + k / count) % 1;
    if (reverse) u = 1 - u;
    let dist = u * totalLen;
    for (const s of segs) {
      if (dist <= s.len) {
        const f = dist / Math.max(s.len, 1e-6);
        const x = s.x0 + s.dx * f;
        const y = s.y0 + s.dy * f;
        ctx.beginPath();
        ctx.arc(x, y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      dist -= s.len;
    }
  }
  ctx.restore();
}

function drawDcSource(ctx, x, y, label, valueText) {
  ctx.save();
  ctx.fillStyle = '#0c1a2e';
  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(x, y, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = COLORS.amber;
  ctx.font = 'bold 14px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('+', x, y - 6);
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('−', x, y + 16);

  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(label, x - 32, y - 4);
  ctx.fillStyle = COLORS.cyan;
  ctx.font = '12px ui-monospace, monospace';
  ctx.fillText(valueText, x - 32, y + 14);
  ctx.restore();
}

function drawSwitchBox(ctx, x, y, label, on, color = COLORS.emerald) {
  ctx.save();
  ctx.fillStyle = on ? 'rgba(52, 211, 153, 0.16)' : '#0b1626';
  ctx.strokeStyle = on ? color : 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = on ? 2.4 : 1.6;
  if (on) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
  }
  ctx.beginPath();
  ctx.roundRect(x - 24, y - 16, 48, 32, 7);
  ctx.fill();
  ctx.stroke();

  // Switch contact bar
  ctx.strokeStyle = on ? color : COLORS.muted;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x - 14, y);
  if (on) ctx.lineTo(x + 14, y);
  else ctx.lineTo(x + 10, y - 10);
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = on ? color : COLORS.muted;
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${label} ${on ? 'ON' : 'OFF'}`, x, y - 22);
  ctx.restore();
}

function drawDiode(ctx, x, y, dir, label, on, color = COLORS.amber) {
  // dir: 'up' | 'right' | 'left'
  ctx.save();
  ctx.translate(x, y);
  if (dir === 'up') ctx.rotate(-Math.PI / 2);
  else if (dir === 'left') ctx.rotate(Math.PI);

  ctx.fillStyle = on ? color : 'rgba(148, 163, 184, 0.35)';
  ctx.strokeStyle = on ? color : 'rgba(148, 163, 184, 0.6)';
  ctx.lineWidth = 2;
  if (on) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
  }
  ctx.beginPath();
  ctx.moveTo(-11, -11);
  ctx.lineTo(-11, 11);
  ctx.lineTo(11, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(12, -12);
  ctx.lineTo(12, 12);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = on ? color : COLORS.muted;
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.textAlign = 'center';
  const dy = dir === 'up' ? 4 : -20;
  const dx = dir === 'up' ? 30 : 0;
  ctx.fillText(`${label}${on ? ' ●' : ''}`, x + dx, y + dy);
  ctx.restore();
}

function drawInductor(ctx, x, y, vertical, label, valueText, active, color = COLORS.amber) {
  ctx.save();
  ctx.strokeStyle = active ? color : COLORS.wireIdle;
  ctx.lineWidth = active ? 2.8 : 2;
  if (active) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
  }
  ctx.beginPath();
  const coils = 4;
  if (!vertical) {
    const r = 9;
    const startX = x - coils * r;
    for (let i = 0; i < coils; i++) {
      ctx.arc(startX + r + i * 2 * r, y, r, Math.PI, 0, false);
    }
  } else {
    const r = 9;
    const startY = y - coils * r;
    for (let i = 0; i < coils; i++) {
      ctx.arc(x, startY + r + i * 2 * r, r, -Math.PI / 2, Math.PI / 2, false);
    }
  }
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 11.5px ui-monospace, monospace';
  ctx.textAlign = 'center';
  if (!vertical) {
    ctx.fillText(`${label} ${valueText}`, x, y - 18);
  } else {
    ctx.textAlign = 'left';
    ctx.fillText(`${label} ${valueText}`, x + 16, y + 4);
  }
  ctx.restore();
}

function drawCapacitor(ctx, x, y, label, valueText) {
  ctx.save();
  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 5);
  ctx.lineTo(x + 16, y - 5);
  ctx.moveTo(x - 16, y + 5);
  ctx.lineTo(x + 16, y + 5);
  ctx.stroke();

  ctx.fillStyle = COLORS.text;
  ctx.font = '11px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${label} ${valueText}`, x + 22, y + 4);
  ctx.restore();
}

function drawResistor(ctx, x, y, label, valueText) {
  ctx.save();
  ctx.fillStyle = '#0c1b2f';
  ctx.strokeStyle = COLORS.rose;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 12, y - 24, 24, 48, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = COLORS.text;
  ctx.font = '11.5px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${label} ${valueText}`, x + 18, y + 4);
  ctx.restore();
}

function drawBadge(ctx, x, y, text, color) {
  ctx.save();
  ctx.font = 'bold 12px ui-monospace, monospace';
  const w = ctx.measureText(text).width + 18;
  ctx.fillStyle = 'rgba(12, 23, 38, 0.92)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 24, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.fillText(text, x + 9, y + 16);
  ctx.restore();
}

/**
 * 渲染电力电子拓扑原理图与实时导通发光路径
 */
export function renderTopology(canvas, result, sampleIdx, particlePhase) {
  if (!canvas || !result) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  drawGrid(ctx, w, h, 28);

  const { topoId, params, wave, metrics } = result;
  const idx = sampleIdx % Math.max(1, wave.t.length);
  const modeState = wave.modeState[idx] || 'SW_ON';
  const iLNow = wave.iL[idx] ?? 0;
  const voNow = wave.vo[idx] ?? 0;

  const LStr = params.L >= 1000 ? `${(params.L / 1000).toFixed(1)}mH` : `${params.L.toFixed(0)}µH`;
  const CStr = `${params.C.toFixed(0)}µF`;
  const RStr = `${params.R.toFixed(0)}Ω`;

  const topY = 115;
  const botY = 325;

  if (topoId === 'buck') {
    const swOn = modeState === 'SW_ON';
    const dOn = modeState === 'DIODE_ON';
    const hasCur = iLNow > 1e-4;

    // Static skeleton wires
    drawWire(ctx, [[135, botY], [135, topY], [246, topY]], { active: swOn, color: COLORS.emerald });
    drawWire(ctx, [[294, topY], [444, topY]], { active: swOn || dOn, color: swOn ? COLORS.emerald : COLORS.amber });
    drawWire(ctx, [[516, topY], [770, topY], [770, 196]], { active: hasCur, color: COLORS.cyan });
    drawWire(ctx, [[770, 244], [770, botY], [135, botY]], { active: true, color: swOn ? COLORS.emerald : (dOn ? COLORS.amber : COLORS.cyan) });
    // Diode branch
    drawWire(ctx, [[360, botY], [360, 232]], { active: dOn, color: COLORS.amber });
    drawWire(ctx, [[360, 208], [360, topY]], { active: dOn, color: COLORS.amber });
    // Cap branch
    drawWire(ctx, [[630, topY], [630, 215]], { active: true, color: COLORS.cyan, width: 2 });
    drawWire(ctx, [[630, 225], [630, botY]], { active: true, color: COLORS.cyan, width: 2 });

    // Particles along active loop
    if (swOn && hasCur) {
      drawParticles(ctx, [[135, botY], [135, topY], [770, topY], [770, botY], [135, botY]], particlePhase, '#34d399', 8);
    } else if (dOn && hasCur) {
      drawParticles(ctx, [[360, botY], [360, topY], [770, topY], [770, botY], [360, botY]], particlePhase, '#fbbf24', 7);
    } else {
      // DCM: capacitor discharges to load
      drawParticles(ctx, [[630, topY], [770, topY], [770, botY], [630, botY]], particlePhase * 0.6, '#38bdf8', 4);
    }

    drawDcSource(ctx, 135, 220, 'Vin', `${params.vin.toFixed(1)} V`);
    drawSwitchBox(ctx, 270, topY, 'Q1', swOn, COLORS.emerald);
    drawDiode(ctx, 360, 220, 'up', 'D1', dOn, COLORS.amber);
    drawInductor(ctx, 480, topY, false, 'L', LStr, hasCur, swOn ? COLORS.emerald : COLORS.amber);
    drawCapacitor(ctx, 630, 220, 'C', CStr);
    drawResistor(ctx, 770, 220, 'R', RStr);
  } else if (topoId === 'boost') {
    const swOn = modeState === 'SW_ON';
    const dOn = modeState === 'DIODE_ON';
    const hasCur = iLNow > 1e-4;

    drawWire(ctx, [[135, botY], [135, topY], [254, topY]], { active: swOn || dOn, color: swOn ? COLORS.emerald : COLORS.amber });
    drawWire(ctx, [[326, topY], [420, topY]], { active: swOn || dOn, color: swOn ? COLORS.emerald : COLORS.amber });
    // Switch Q1 vertical
    drawWire(ctx, [[420, topY], [420, 204]], { active: swOn, color: COLORS.emerald });
    drawWire(ctx, [[420, 236], [420, botY]], { active: swOn, color: COLORS.emerald });
    // Diode horizontal
    drawWire(ctx, [[420, topY], [508, topY]], { active: dOn, color: COLORS.amber });
    drawWire(ctx, [[532, topY], [770, topY], [770, 196]], { active: dOn, color: COLORS.amber });
    drawWire(ctx, [[770, 244], [770, botY], [135, botY]], { active: true, color: swOn ? COLORS.emerald : (dOn ? COLORS.amber : COLORS.cyan) });
    // Cap
    drawWire(ctx, [[640, topY], [640, 215]], { active: true, color: COLORS.cyan, width: 2 });
    drawWire(ctx, [[640, 225], [640, botY]], { active: true, color: COLORS.cyan, width: 2 });

    if (swOn && hasCur) {
      drawParticles(ctx, [[135, botY], [135, topY], [420, topY], [420, botY], [135, botY]], particlePhase, '#34d399', 6);
      drawParticles(ctx, [[640, topY], [770, topY], [770, botY], [640, botY]], particlePhase * 0.6, '#38bdf8', 4);
    } else if (dOn && hasCur) {
      drawParticles(ctx, [[135, botY], [135, topY], [770, topY], [770, botY], [135, botY]], particlePhase, '#fbbf24', 8);
    } else {
      drawParticles(ctx, [[640, topY], [770, topY], [770, botY], [640, botY]], particlePhase * 0.6, '#38bdf8', 4);
    }

    drawDcSource(ctx, 135, 220, 'Vin', `${params.vin.toFixed(1)} V`);
    drawInductor(ctx, 290, topY, false, 'L', LStr, hasCur, swOn ? COLORS.emerald : COLORS.amber);
    drawSwitchBox(ctx, 420, 220, 'Q1', swOn, COLORS.emerald);
    drawDiode(ctx, 520, topY, 'right', 'D1', dOn, COLORS.amber);
    drawCapacitor(ctx, 640, 220, 'C', CStr);
    drawResistor(ctx, 770, 220, 'R', RStr);
  } else if (topoId === 'buck-boost') {
    const swOn = modeState === 'SW_ON';
    const dOn = modeState === 'DIODE_ON';
    const hasCur = iLNow > 1e-4;

    drawWire(ctx, [[135, botY], [135, topY], [246, topY]], { active: swOn, color: COLORS.emerald });
    drawWire(ctx, [[294, topY], [385, topY]], { active: swOn, color: COLORS.emerald });
    // Vertical inductor
    drawWire(ctx, [[385, topY], [385, 184]], { active: swOn || dOn, color: swOn ? COLORS.emerald : COLORS.amber });
    drawWire(ctx, [[385, 256], [385, botY]], { active: swOn || dOn, color: swOn ? COLORS.emerald : COLORS.amber });
    // Diode pointing left (inverting)
    drawWire(ctx, [[385, topY], [488, topY]], { active: dOn, color: COLORS.amber });
    drawWire(ctx, [[512, topY], [770, topY], [770, 196]], { active: dOn, color: COLORS.amber });
    drawWire(ctx, [[770, 244], [770, botY], [135, botY]], { active: true, color: swOn ? COLORS.emerald : (dOn ? COLORS.amber : COLORS.cyan) });
    // Cap
    drawWire(ctx, [[640, topY], [640, 215]], { active: true, color: COLORS.cyan, width: 2 });
    drawWire(ctx, [[640, 225], [640, botY]], { active: true, color: COLORS.cyan, width: 2 });

    if (swOn && hasCur) {
      drawParticles(ctx, [[135, botY], [135, topY], [385, topY], [385, botY], [135, botY]], particlePhase, '#34d399', 6);
      drawParticles(ctx, [[640, botY], [770, botY], [770, topY], [640, topY]], particlePhase * 0.6, '#38bdf8', 4);
    } else if (dOn && hasCur) {
      drawParticles(ctx, [[385, topY], [385, botY], [770, botY], [770, topY], [385, topY]], particlePhase, '#fbbf24', 7);
    } else {
      drawParticles(ctx, [[640, botY], [770, botY], [770, topY], [640, topY]], particlePhase * 0.6, '#38bdf8', 4);
    }

    drawDcSource(ctx, 135, 220, 'Vin', `${params.vin.toFixed(1)} V`);
    drawSwitchBox(ctx, 270, topY, 'Q1', swOn, COLORS.emerald);
    drawInductor(ctx, 385, 220, true, 'L', LStr, hasCur, swOn ? COLORS.emerald : COLORS.amber);
    drawDiode(ctx, 500, topY, 'left', 'D1', dOn, COLORS.amber);
    drawCapacitor(ctx, 640, 220, 'C', CStr);
    drawResistor(ctx, 770, 220, 'R', RStr);
  } else {
    // Single-phase H-Bridge SPWM Inverter
    const q14 = modeState === 'Q1_Q4';
    const q23 = !q14;
    const bridgeColor = q14 ? COLORS.emerald : COLORS.rose;

    // DC bus rails
    drawWire(ctx, [[120, botY], [120, topY], [430, topY]], { active: true, color: COLORS.cyan });
    drawWire(ctx, [[120, botY], [430, botY]], { active: true, color: COLORS.cyan });

    // Left leg (x=250): Q1 top, Q3 bottom
    drawWire(ctx, [[250, topY], [250, 149]], { active: q14, color: COLORS.emerald });
    drawWire(ctx, [[250, 181], [250, 220]], { active: q14, color: COLORS.emerald });
    drawWire(ctx, [[250, 220], [250, 259]], { active: q23, color: COLORS.rose });
    drawWire(ctx, [[250, 291], [250, botY]], { active: q23, color: COLORS.rose });

    // Right leg (x=430): Q2 top, Q4 bottom
    drawWire(ctx, [[430, topY], [430, 149]], { active: q23, color: COLORS.rose });
    drawWire(ctx, [[430, 181], [430, 220]], { active: q23, color: COLORS.rose });
    drawWire(ctx, [[430, 220], [430, 259]], { active: q14, color: COLORS.emerald });
    drawWire(ctx, [[430, 291], [430, botY]], { active: q14, color: COLORS.emerald });

    // Output LC filter & load from bridge midpoints (250,220) and (430,220)
    drawWire(ctx, [[250, 220], [504, 220]], { active: true, color: bridgeColor });
    drawWire(ctx, [[576, 220], [790, 220], [790, 251]], { active: true, color: bridgeColor });
    drawWire(ctx, [[790, 299], [790, 355], [430, 355], [430, 220]], { active: true, color: bridgeColor });
    // Filter cap between output rail (y=220) and return (y=355)
    drawWire(ctx, [[665, 220], [665, 282]], { active: true, color: COLORS.cyan, width: 2 });
    drawWire(ctx, [[665, 292], [665, 355]], { active: true, color: COLORS.cyan, width: 2 });

    if (q14) {
      drawParticles(
        ctx,
        [[120, topY], [250, topY], [250, 220], [790, 220], [790, 355], [430, 355], [430, botY], [120, botY]],
        particlePhase,
        '#34d399',
        10,
      );
    } else {
      drawParticles(
        ctx,
        [[120, topY], [430, topY], [430, 355], [790, 355], [790, 220], [250, 220], [250, botY], [120, botY]],
        particlePhase,
        '#fb7185',
        10,
      );
    }

    drawDcSource(ctx, 120, 220, 'Vdc', `${params.vin.toFixed(0)} V`);
    drawSwitchBox(ctx, 250, 165, 'Q1', q14, COLORS.emerald);
    drawSwitchBox(ctx, 250, 275, 'Q3', q23, COLORS.rose);
    drawSwitchBox(ctx, 430, 165, 'Q2', q23, COLORS.rose);
    drawSwitchBox(ctx, 430, 275, 'Q4', q14, COLORS.emerald);
    drawInductor(ctx, 540, 220, false, 'Lf', LStr, true, bridgeColor);
    drawCapacitor(ctx, 665, 287, 'Cf', CStr);
    drawResistor(ctx, 790, 275, 'R', RStr);
  }

  // Live telemetry badges on schematic
  const stateLabel =
    modeState === 'SW_ON'
      ? '导通路径：MOSFET Q1 导通（电感储能）'
      : modeState === 'DIODE_ON'
        ? '导通路径：续流二极管 D1 导通（电感释能）'
        : modeState === 'DCM_OFF'
          ? '导通路径：DCM 断续（电感电流归零，电容供电）'
          : modeState === 'Q1_Q4'
            ? '导通路径：正向对角 Q1 + Q4 导通 (+Vdc)'
            : '导通路径：反向对角 Q2 + Q3 导通 (−Vdc)';

  const stateColor =
    modeState === 'SW_ON' || modeState === 'Q1_Q4'
      ? COLORS.emerald
      : modeState === 'DIODE_ON'
        ? COLORS.amber
        : modeState === 'Q2_Q3'
          ? COLORS.rose
          : COLORS.cyan;

  drawBadge(ctx, 18, 16, stateLabel, stateColor);
  drawBadge(
    ctx,
    w - 238,
    16,
    `${metrics.mode} · iL=${iLNow.toFixed(2)}A`,
    metrics.isDcm ? COLORS.rose : COLORS.cyan,
  );
  drawBadge(
    ctx,
    w - 238,
    h - 38,
    `瞬时 Vo = ${voNow.toFixed(2)} V`,
    COLORS.amber,
  );
}

/**
 * 渲染多通道开关示波器（电感电流 iL、输出电压 Vo、PWM 门极、开关节点 Vsw）
 */
export function renderScope(canvas, result, channels, cursorIdx) {
  if (!canvas || !result) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  drawGrid(ctx, w, h, 26);

  const { wave, topoId } = result;
  const N = wave.t.length;
  if (N < 2) return;

  const padL = 44;
  const padR = 14;
  const padT = 18;
  const padB = 24;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const drawTrace = (arr, color, minV, maxV, lineWidth = 2) => {
    const span = Math.max(1e-6, maxV - minV);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = padL + (i / (N - 1)) * plotW;
      const y = padT + plotH * (1 - (arr[i] - minV) / span);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  };

  // Axis frame
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.strokeRect(padL, padT, plotW, plotH);

  // Vsw (optional background trace)
  if (channels.vsw) {
    const vswMin = Math.min(...wave.vSw);
    const vswMax = Math.max(...wave.vSw);
    const m = Math.max(1, (vswMax - vswMin) * 0.15);
    drawTrace(wave.vSw, 'rgba(251, 113, 133, 0.55)', vswMin - m, vswMax + m, 1.3);
  }

  // PWM gate drive (bottom 22% strip)
  if (channels.pwm) {
    ctx.save();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = padL + (i / (N - 1)) * plotW;
      const y = padT + plotH - 6 - wave.pwm[i] * 26;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Output voltage Vo
  const voMin = Math.min(...wave.vo);
  const voMax = Math.max(...wave.vo);
  const voSpan = Math.max(Math.abs(voMax - voMin), Math.max(2, Math.abs(voMax) * 0.25));
  const voMid = 0.5 * (voMin + voMax);
  drawTrace(wave.vo, COLORS.cyan, voMid - voSpan * 0.7, voMid + voSpan * 0.7, 2.2);

  // Inductor current iL (always include 0 so DCM zero-clamp is unmistakable!)
  const iMin = Math.min(0, ...wave.iL);
  const iMax = Math.max(0.2, ...wave.iL);
  const iSpan = Math.max(0.2, iMax - iMin);
  const iLo = iMin - iSpan * 0.12;
  const iHi = iMax + iSpan * 0.15;

  // Zero-current dashed line
  const zeroY = padT + plotH * (1 - (0 - iLo) / (iHi - iLo));
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
  ctx.beginPath();
  ctx.moveTo(padL, zeroY);
  ctx.lineTo(padL + plotW, zeroY);
  ctx.stroke();
  ctx.restore();

  drawTrace(wave.iL, COLORS.amber, iLo, iHi, 2.2);

  // Live cursor line synced to schematic
  const cx = padL + ((cursorIdx % N) / (N - 1)) * plotW;
  ctx.save();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx, padT);
  ctx.lineTo(cx, padT + plotH);
  ctx.stroke();
  ctx.restore();

  // Labels
  ctx.fillStyle = COLORS.muted;
  ctx.font = '10.5px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${iHi.toFixed(1)}A`, padL - 5, padT + 10);
  ctx.fillText('0A', padL - 5, clampY(zeroY + 3, padT + 12, padT + plotH));
  const totalT = wave.t[N - 1] - wave.t[0];
  const tLabel = topoId === 'inverter' ? `${(totalT * 1e3).toFixed(1)} ms` : `${(totalT * 1e6).toFixed(1)} µs`;
  ctx.textAlign = 'right';
  ctx.fillText(`窗口: ${tLabel}`, w - padR, h - 7);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.amber;
  ctx.fillText('— iL(t)', padL, h - 7);
  ctx.fillStyle = COLORS.cyan;
  ctx.fillText('— Vo(t)', padL + 58, h - 7);
  if (channels.pwm) {
    ctx.fillStyle = COLORS.emerald;
    ctx.fillText('— PWM', padL + 116, h - 7);
  }
  if (channels.vsw) {
    ctx.fillStyle = COLORS.rose;
    ctx.fillText('— Vsw', padL + 168, h - 7);
  }
}

function clampY(y, lo, hi) {
  return Math.max(lo, Math.min(hi, y));
}

/**
 * 渲染细节图：DC-DC 显示 AC 耦合输出纹波放大 + 损耗构成；SPWM 逆变显示谐波频谱
 */
export function renderDetail(canvas, result) {
  if (!canvas || !result) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  drawGrid(ctx, w, h, 26);

  const { topoId, wave, metrics } = result;
  const padL = 42;
  const padR = 14;
  const padT = 18;
  const padB = 28;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  if (topoId === 'inverter') {
    const hs = metrics.harmonics || [];
    const maxMag = Math.max(1, ...hs.map((x) => x.mag));
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.strokeRect(padL, padT, plotW, plotH);

    const barStep = plotW / Math.max(1, hs.length);
    for (let i = 0; i < hs.length; i++) {
      const item = hs[i];
      const bh = (item.mag / maxMag) * (plotH - 12);
      const bx = padL + i * barStep + 3;
      const bw = Math.max(4, barStep - 6);
      ctx.fillStyle = item.order === 1 ? COLORS.cyan : COLORS.amber;
      ctx.fillRect(bx, padT + plotH - bh, bw, bh);
      if (item.order === 1 || item.order % 2 === 1) {
        ctx.fillStyle = COLORS.muted;
        ctx.font = '10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${item.order}f`, bx + bw / 2, h - 10);
      }
    }

    ctx.fillStyle = COLORS.emerald;
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`THD = ${metrics.thd.toFixed(2)}%`, w - padR - 4, padT + 14);
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = 'right';
    ctx.fillText(`${maxMag.toFixed(0)}V`, padL - 5, padT + 10);
    return;
  }

  // DC-DC: AC-coupled output voltage ripple zoom
  const N = wave.vo.length;
  const avg = metrics.vOutAvg;
  const ac = wave.vo.map((v) => (v - avg) * 1000); // mV
  const halfSpan = Math.max(5, Math.max(...ac.map((v) => Math.abs(v))) * 1.25);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.strokeRect(padL, padT, plotW, plotH);

  // Zero line
  const midY = padT + plotH / 2;
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.beginPath();
  ctx.moveTo(padL, midY);
  ctx.lineTo(padL + plotW, midY);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const x = padL + (i / Math.max(1, N - 1)) * plotW;
    const y = midY - (ac[i] / halfSpan) * (plotH * 0.45);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = COLORS.muted;
  ctx.font = '10px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`+${halfSpan.toFixed(0)}mV`, padL - 4, padT + 10);
  ctx.fillText(`-${halfSpan.toFixed(0)}mV`, padL - 4, padT + plotH - 2);

  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.emerald;
  ctx.fillText(`Pin=${metrics.pIn.toFixed(1)}W  Pout=${metrics.pOut.toFixed(1)}W  η=${metrics.efficiency.toFixed(1)}%`, padL, h - 8);
}
