# 若初电力电子与开关电源实时沙盒 · Ruochu Power

零构建原生 ESM + HTML5 Canvas 电力电子实时仿真沙盒，面向自动化/电气/电子信息工程学习与教学演示。

## 核心特性

- **4 套经典拓扑离散状态空间求解器**（`src/solver.js`）：
  - **Buck 降压变换器**：串联开关管 + 肖特基续流二极管 + LC 低通滤波，$V_{\text{out}} \approx D \cdot V_{\text{in}}$
  - **Boost 升压变换器**：输入电感储能 + 升压二极管泵浦，$V_{\text{out}} \approx \frac{V_{\text{in}}}{1 - D}$
  - **Buck-Boost 升降压变换器**：反极性储能变换，$V_{\text{out}} \approx -\frac{D}{1 - D} V_{\text{in}}$
  - **单相 H 桥 SPWM 逆变器**：双极性正弦脉宽调制 + LC 正弦滤波 + 1~15 次谐波频谱与 THD% 实时计算
- **自动 CCM / DCM 判别与真实寄生参数**：内建 MOSFET $R_{\text{on}}$、电感 DCR、电容 ESR、二极管压降 $V_f$，自动计算变换效率 $\eta$、输出纹波 $\Delta V_{pp}$ 与电感电流断续状态。
- **动态导通路径高亮与粒子流动画**：原理图与多通道示波器游标实时同步，一眼看清 MOSFET 导通储能与二极管续流释能的交替回路。
- **工程导出与 9 站跨站联动**：支持导出仿真波形 CSV 与原理图 PNG；接入若初电类工程实验室 9 站统一导航，支持一键带 LC 谐振/开关频率参数联动 `ruochu-ctrl` 与 `ruochu-spice`。

## 本地运行与测试

```bash
npm start
# 打开 http://127.0.0.1:4193/

npm test
```

## 协作署名

本项目由若初（`ruochuawa`）规划验收，与 `Gemini（Antigravity）`、`Grok` 协作构建。
