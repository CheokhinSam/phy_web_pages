/**
 * 💡 串聯與並聯電路的電流、電壓規律（05 電場與電路 order: 2）
 *
 * 嚴格上下分區版面（零重疊）：
 *   上區 STAGE (y: 24..472)：電源置下、電流錶 A／燈泡 L₁·L₂／電壓錶 V 置上（人教版雙視角）
 *   下區 CARD  (y: 492..796)：獨立白底卡片內並排「電流比較」與「電壓比較」柱狀圖
 */
(function () {
    'use strict';

    const STAGE = { x0: 32, y0: 24, x1: 868, y1: 472 };
    const CARD  = { x: 32, y: 492, w: 836, h: 304 };
    const BAR_I = { x: 64, y: 522, w: 368, h: 246 };
    const BAR_U = { x: 468, y: 522, w: 368, h: 246 };

    const V_MAX = 12.0;
    const V_FULL_SCALE = 15.0;
    const DEFAULT_V = 6.0;
    const DEFAULT_R1 = 10;
    const DEFAULT_R2 = 20;

    // 雙視角共用座標：電源置下、電表與燈泡置上
    const PSU  = { cx: 450, cy: 404, w: 236, h: 92 };
    const AMM  = { cx: 215, cy: 238, w: 124, h: 94, r: 27 };
    const VOLT = { cx: 585, cy: 86,  w: 124, h: 92, r: 26 };

    const LEFT_X = 96;
    const RIGHT_X = 804;

    let flowPhase = 0;

    function fmtReq(r) {
        return isFinite(r) ? r.toFixed(1) : '∞';
    }

    function drawFlowLegend(p, view, flowMode, realistic) {
        const ctx = p.drawingContext;
        const isElectron = flowMode === 'electron';
        const label = isElectron ? '● 橘色：電子流（− → +）' : '▶ 藍色：傳統電流（+ → −）';
        const col = isElectron ? '#c2410c' : '#1d4ed8';
        const x = view.toScreenX(STAGE.x1 - 14);
        const y = view.toScreenY(STAGE.y0 + 18);
        ctx.save();
        ctx.font = `700 ${Math.max(8.5, view.len(11.5))}px "Noto Sans TC", Inter, sans-serif`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(label).width;
        const padX = view.len(8, 4);
        const h = view.len(22, 14);
        ctx.fillStyle = realistic ? 'rgba(255,255,255,0.9)' : 'rgba(248,250,252,0.94)';
        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x - tw - padX * 2, y - h / 2, tw + padX * 2, h, h / 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.fillText(label, x - padX, y + view.len(0.5));
        ctx.restore();
    }

    LabScene.run({
        singleToggle: true,
        formula: '\\begin{aligned} \\text{串聯：} I &= I_1 = I_2,\\; U = U_1 + U_2 \\\\[2pt] \\text{並聯：} I &= I_1 + I_2,\\; U = U_1 = U_2 \\end{aligned}',
        formulaFallback: '串聯：I = I₁ = I₂, U = U₁ + U₂　並聯：I = I₁ + I₂, U = U₁ = U₂',

        controls: {
            selects: [
                { key: 'view', label: '視角風格', def: 'realistic', live: true, options: [
                    { v: 'realistic', t: '實體接線' },
                    { v: 'schematic', t: '標準電路圖' },
                ] },
                { key: 'mode', label: '連接方式', def: 'series', options: [
                    { v: 'series',   t: '串聯電路' },
                    { v: 'parallel', t: '並聯電路' },
                ] },
                { key: 'fault', label: '元件狀態', def: 'normal', options: [
                    { v: 'normal', t: '正常通電' },
                    { v: 'open1',  t: 'L₁ 斷路（拔除）' },
                    { v: 'open2',  t: 'L₂ 斷路（拔除）' },
                ] },
                { key: 'flow', label: '電流方向', def: 'conventional', live: true, options: [
                    { v: 'conventional', t: '傳統電流（+ → −）' },
                    { v: 'electron',     t: '電子流（− → +）' },
                ] },
            ],
            sliders: [
                { key: 'V',  label: '電源電壓 $V$',  def: DEFAULT_V,  min: 0, max: V_MAX, step: 0.5, unit: 'V', dec: 1 },
                { key: 'R1', label: 'L₁ 電阻 $R_1$', def: DEFAULT_R1, min: 5, max: 60,    step: 5,   unit: 'Ω', dec: 0 },
                { key: 'R2', label: 'L₂ 電阻 $R_2$', def: DEFAULT_R2, min: 5, max: 60,    step: 5,   unit: 'Ω', dec: 0 },
            ],
        },

        cards: [
            { label: '總電流 I', id: 'cardItot', unit: 'A', highlight: true },
            { label: '支路電流 I₁', id: 'cardI1', unit: 'A' },
            { label: '支路電流 I₂', id: 'cardI2', unit: 'A' },
            { label: 'L₁ 電壓 U₁', id: 'cardU1', unit: 'V', highlight: true },
            { label: 'L₂ 電壓 U₂', id: 'cardU2', unit: 'V' },
            { label: '等效電阻 R總', id: 'cardReq', unit: 'Ω' },
        ],

        model(t, panel) {
            return ElecKit.solveSeriesParallel(panel.mode, panel.V, panel.R1, panel.R2, panel.fault);
        },

        solve(t, panel, state) {
            return state;
        },

        values(t, panel, sol) {
            return {
                cardItot: sol.Itot.toFixed(3),
                cardI1: sol.I1.toFixed(3),
                cardI2: sol.I2.toFixed(3),
                cardU1: sol.U1.toFixed(2),
                cardU2: sol.U2.toFixed(2),
                cardReq: fmtReq(sol.Req),
            };
        },

        titleText(t, panel, sol) {
            const m = sol.mode === 'series' ? '串聯' : '並聯';
            const f = sol.fault === 'normal' ? '正常' : (sol.fault === 'open1' ? 'L₁ 斷路' : 'L₂ 斷路');
            return `${m}電路（${f}）　I總 = ${sol.Itot.toFixed(3)} A　U₁ = ${sol.U1.toFixed(2)} V　U₂ = ${sol.U2.toFixed(2)} V`;
        },

        onFrame(t, panel) {
            const sol = ElecKit.solveSeriesParallel(panel.mode, panel.V, panel.R1, panel.R2, panel.fault);
            flowPhase += ElecKit.electronSpeed(sol.Itot) * (1 / 60);
        },

        onControl(reason, panel) {
            if (reason === 'reset') {
                panel.set('V', DEFAULT_V);
                panel.set('R1', DEFAULT_R1);
                panel.set('R2', DEFAULT_R2);
                flowPhase = 0;
            }
        },

        onReset(reason) {
            if (reason === 'reset') flowPhase = 0;
        },

        draw(p, view, t, panel, sol) {
            const realistic = panel.view !== 'schematic';
            const aFull = sol.Itot > 0.6 ? 3 : 0.6;
            const cPos = realistic ? '#dc2626' : '#1e293b';
            const cNeg = realistic ? '#334155' : '#1e293b';
            const cVolt = realistic ? '#2563eb' : '#1e293b';

            ElecBench.drawStageFrame(p, view, STAGE, realistic);

            const ammPosts = ElecBench.meterPostPositions(AMM.cx, AMM.cy, AMM.w, AMM.h, 'A', aFull);
            const voltPosts = ElecBench.meterPostPositions(VOLT.cx, VOLT.cy, VOLT.w, VOLT.h, 'V', V_FULL_SCALE);
            const psuPos = realistic ? [PSU.cx - PSU.w / 2, PSU.cy] : [PSU.cx - 8, PSU.cy];
            const psuNeg = realistic ? [PSU.cx + PSU.w / 2, PSU.cy] : [PSU.cx + 8, PSU.cy];

            if (sol.mode === 'series') {
                const L1 = { cx: 485, cy: 238, hs: 52 };
                const L2 = { cx: 685, cy: 238, hs: 52 };
                const N1 = [408, 238];
                const N2 = [762, 238];

                let wPos, wAToN1, wN1L1, wL1L2, wL2N2, wNeg, wVL, wVR;
                if (realistic) {
                    wPos   = [psuPos, [LEFT_X, PSU.cy], [LEFT_X, 306], [ammPosts.pos[0], 306], ammPosts.pos];
                    wAToN1 = [ammPosts.neg, [ammPosts.neg[0], 306], [362, 306], [362, 238], N1];
                    wN1L1  = [N1, [L1.cx - L1.hs, L1.cy]];
                    wL1L2  = [[L1.cx + L1.hs, L1.cy], [L2.cx - L2.hs, L2.cy]];
                    wL2N2  = [[L2.cx + L2.hs, L2.cy], N2];
                    wNeg   = [N2, [RIGHT_X, 238], [RIGHT_X, PSU.cy], psuNeg];
                    wVL    = [N1, [N1[0], 152], [voltPosts.pos[0], 152], voltPosts.pos];
                    wVR    = [voltPosts.neg, [voltPosts.neg[0], 152], [N2[0], 152], N2];
                } else {
                    wPos   = [psuPos, [LEFT_X, PSU.cy], [LEFT_X, AMM.cy], [AMM.cx - AMM.r, AMM.cy]];
                    wAToN1 = [[AMM.cx + AMM.r, AMM.cy], N1];
                    wN1L1  = [N1, [L1.cx - L1.hs, L1.cy]];
                    wL1L2  = [[L1.cx + L1.hs, L1.cy], [L2.cx - L2.hs, L2.cy]];
                    wL2N2  = [[L2.cx + L2.hs, L2.cy], N2];
                    wNeg   = [N2, [RIGHT_X, 238], [RIGHT_X, PSU.cy], psuNeg];
                    wVL    = [N1, [N1[0], VOLT.cy], [VOLT.cx - VOLT.r, VOLT.cy]];
                    wVR    = [[VOLT.cx + VOLT.r, VOLT.cy], [N2[0], VOLT.cy], N2];
                }

                ElecBench.drawWirePath(p, view, wPos,   { realistic, color: cPos });
                ElecBench.drawWirePath(p, view, wAToN1, { realistic, color: cPos });
                ElecBench.drawWirePath(p, view, wN1L1,  { realistic, color: cPos });
                ElecBench.drawWirePath(p, view, wL1L2,  { realistic, color: cPos });
                ElecBench.drawWirePath(p, view, wL2N2,  { realistic, color: cNeg });
                ElecBench.drawWirePath(p, view, wNeg,   { realistic, color: cNeg });
                ElecBench.drawWirePath(p, view, wVL,    { realistic, color: cVolt, w: realistic ? 3.6 : 2.0 });
                ElecBench.drawWirePath(p, view, wVR,    { realistic, color: cVolt, w: realistic ? 3.6 : 2.0 });

                const fOpts = { I: sol.Itot, flowMode: panel.flow, phase: flowPhase, spacing: 70 };
                ElecBench.drawCurrentFlow(p, view, wPos, fOpts);
                ElecBench.drawCurrentFlow(p, view, wL1L2, fOpts);
                ElecBench.drawCurrentFlow(p, view, wNeg, fOpts);

                ElecBench.drawJunction(p, view, N1[0], N1[1]);
                ElecBench.drawJunction(p, view, N2[0], N2[1]);

                ElecBench.drawBulbUnit(p, view, realistic, L1.cx, L1.cy, sol, {
                    halfSpan: L1.hs, label: 'L₁',
                    subLabel: `${sol.R1}Ω · ${sol.U1.toFixed(1)}V`,
                    open: sol.fault === 'open1', glow: sol.glow1,
                });
                ElecBench.drawBulbUnit(p, view, realistic, L2.cx, L2.cy, sol, {
                    halfSpan: L2.hs, label: 'L₂',
                    subLabel: `${sol.R2}Ω · ${sol.U2.toFixed(1)}V`,
                    open: sol.fault === 'open2', glow: sol.glow2,
                });
            } else {
                // 並聯電路：L₁ 上支路，L₂ 下支路
                const L1 = { cx: 585, cy: 196, hs: 56 };
                const L2 = { cx: 585, cy: 298, hs: 56 };
                const N1 = [438, 246];
                const N2 = [732, 246];

                let wPos, wAToN1, wB1L, wB1R, wB2L, wB2R, wNeg, wVL, wVR;
                if (realistic) {
                    wPos   = [psuPos, [LEFT_X, PSU.cy], [LEFT_X, 306], [ammPosts.pos[0], 306], ammPosts.pos];
                    wAToN1 = [ammPosts.neg, [ammPosts.neg[0], 306], [380, 306], [380, N1[1]], N1];
                    wB1L   = [N1, [N1[0], L1.cy], [L1.cx - L1.hs, L1.cy]];
                    wB1R   = [[L1.cx + L1.hs, L1.cy], [N2[0], L1.cy], N2];
                    wB2L   = [N1, [N1[0], L2.cy], [L2.cx - L2.hs, L2.cy]];
                    wB2R   = [[L2.cx + L2.hs, L2.cy], [N2[0], L2.cy], N2];
                    wNeg   = [N2, [RIGHT_X, N2[1]], [RIGHT_X, PSU.cy], psuNeg];
                    wVL    = [[N1[0], L1.cy], [N1[0], 150], [voltPosts.pos[0], 150], voltPosts.pos];
                    wVR    = [voltPosts.neg, [voltPosts.neg[0], 150], [N2[0], 150], [N2[0], L1.cy]];
                } else {
                    wPos   = [psuPos, [LEFT_X, PSU.cy], [LEFT_X, AMM.cy], [AMM.cx - AMM.r, AMM.cy]];
                    wAToN1 = [[AMM.cx + AMM.r, AMM.cy], [390, AMM.cy], [390, N1[1]], N1];
                    wB1L   = [N1, [N1[0], L1.cy], [L1.cx - L1.hs, L1.cy]];
                    wB1R   = [[L1.cx + L1.hs, L1.cy], [N2[0], L1.cy], N2];
                    wB2L   = [N1, [N1[0], L2.cy], [L2.cx - L2.hs, L2.cy]];
                    wB2R   = [[L2.cx + L2.hs, L2.cy], [N2[0], L2.cy], N2];
                    wNeg   = [N2, [RIGHT_X, N2[1]], [RIGHT_X, PSU.cy], psuNeg];
                    wVL    = [[N1[0], L1.cy], [N1[0], VOLT.cy], [VOLT.cx - VOLT.r, VOLT.cy]];
                    wVR    = [[VOLT.cx + VOLT.r, VOLT.cy], [N2[0], VOLT.cy], [N2[0], L1.cy]];
                }

                ElecBench.drawWirePath(p, view, wPos,   { realistic, color: cPos });
                ElecBench.drawWirePath(p, view, wAToN1, { realistic, color: cPos });
                ElecBench.drawWirePath(p, view, wB1L,   { realistic, color: cPos });
                ElecBench.drawWirePath(p, view, wB1R,   { realistic, color: cNeg });
                ElecBench.drawWirePath(p, view, wB2L,   { realistic, color: cPos });
                ElecBench.drawWirePath(p, view, wB2R,   { realistic, color: cNeg });
                ElecBench.drawWirePath(p, view, wNeg,   { realistic, color: cNeg });
                ElecBench.drawWirePath(p, view, wVL,    { realistic, color: cVolt, w: realistic ? 3.6 : 2.0 });
                ElecBench.drawWirePath(p, view, wVR,    { realistic, color: cVolt, w: realistic ? 3.6 : 2.0 });

                ElecBench.drawCurrentFlow(p, view, wPos, { I: sol.Itot, flowMode: panel.flow, phase: flowPhase, spacing: 70 });
                ElecBench.drawCurrentFlow(p, view, wNeg, { I: sol.Itot, flowMode: panel.flow, phase: flowPhase, spacing: 70 });
                ElecBench.drawCurrentFlow(p, view, wB1L, { I: sol.I1, flowMode: panel.flow, phase: flowPhase, spacing: 56 });
                ElecBench.drawCurrentFlow(p, view, wB2L, { I: sol.I2, flowMode: panel.flow, phase: flowPhase, spacing: 56 });

                ElecBench.drawJunction(p, view, N1[0], N1[1]);
                ElecBench.drawJunction(p, view, N2[0], N2[1]);
                ElecBench.drawJunction(p, view, N1[0], L1.cy);
                ElecBench.drawJunction(p, view, N2[0], L1.cy);

                ElecBench.drawBulbUnit(p, view, realistic, L1.cx, L1.cy, sol, {
                    halfSpan: L1.hs, label: 'L₁',
                    subLabel: `${sol.R1}Ω · ${sol.I1.toFixed(2)}A`,
                    open: sol.fault === 'open1', glow: sol.glow1,
                });
                ElecBench.drawBulbUnit(p, view, realistic, L2.cx, L2.cy, sol, {
                    halfSpan: L2.hs, label: 'L₂',
                    subLabel: `${sol.R2}Ω · ${sol.I2.toFixed(2)}A`,
                    open: sol.fault === 'open2', glow: sol.glow2,
                });
            }

            // 電源與電表
            if (realistic) {
                ElecBench.drawPowerSupply(p, view, PSU.cx, PSU.cy, PSU.w, PSU.h, sol.V, V_MAX);
                ElecBench.drawAnalogMeter(p, view, AMM.cx, AMM.cy, AMM.w, AMM.h, {
                    symbol: 'A', value: sol.Itot, fullScale: aFull, unit: 'A', decimals: 3,
                });
                ElecBench.drawAnalogMeter(p, view, VOLT.cx, VOLT.cy, VOLT.w, VOLT.h, {
                    symbol: 'V', value: sol.V, fullScale: V_FULL_SCALE, unit: 'V', decimals: 1,
                });
            } else {
                ElecBench.drawSchematicSource(p, view, PSU.cx, PSU.cy, sol.V);
                ElecBench.drawSchematicMeter(p, view, AMM.cx, AMM.cy, AMM.r, 'A', `${sol.Itot.toFixed(3)} A`);
                ElecBench.drawSchematicMeter(p, view, VOLT.cx, VOLT.cy, VOLT.r, 'V', `${sol.V.toFixed(1)} V`);
            }

            drawFlowLegend(p, view, panel.flow, realistic);

            // 下區：獨立白底卡片（左右並排電流與電壓柱狀圖）
            ElecBench.drawGraphCard(p, view, CARD);
            ElecBench.drawBarChart(p, view, BAR_I, [
                { label: 'I總', value: sol.Itot, color: '#1d4ed8', subLabel: '總電流' },
                { label: 'I₁',  value: sol.I1,   color: '#d97706', subLabel: '通過 L₁' },
                { label: 'I₂',  value: sol.I2,   color: '#0d9488', subLabel: '通過 L₂' },
            ], {
                title: sol.mode === 'series' ? '電流規律：I = I₁ = I₂' : '電流規律：I = I₁ + I₂',
                unit: 'A', decimals: 2,
            });
            ElecBench.drawBarChart(p, view, BAR_U, [
                { label: 'U總', value: sol.V,  color: '#1e3a8a', subLabel: '電源電壓' },
                { label: 'U₁',  value: sol.U1, color: '#d97706', subLabel: 'L₁ 兩端' },
                { label: 'U₂',  value: sol.U2, color: '#0d9488', subLabel: 'L₂ 兩端' },
            ], {
                title: sol.mode === 'series' ? '電壓規律：U = U₁ + U₂' : '電壓規律：U = U₁ = U₂',
                unit: 'V', decimals: 1, yMax: V_MAX,
            });
        },
    });

    ElecBench.attachViewToggle({ realistic: '實體接線', schematic: '標準電路圖' });

    if (typeof window !== 'undefined') {
        window.__page = { STAGE, CARD, PSU, AMM, VOLT };
    }
})();
