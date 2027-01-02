/**
 * ⚡ 歐姆定律與元件 I–V 特性（05 電場與電路 第 1 頁標竿樣板）
 *
 * 嚴格上下分區版面（零重疊）：
 *   上區 STAGE (y: 24..472)：電源置下、電表與待測元件置上（實體接線 ↔ 人教版標準電路圖）
 *   下區 CARD  (y: 492..796)：獨立白底圓角卡片內的即時 I–V 特性曲線與量測點記錄
 *
 * 互動約定：
 *   - 預設靜止（t = 0, running = false）
 *   - 「開始」只啟動電流／電子流動動畫，絕不改動 V 或 R 數值
 *   - 手動拖動滑桿改變 V、R 或切換元件，並即時記錄 I–V 量測點
 */
(function () {
    'use strict';

    // ======================================================================
    // 邏輯世界（900×900，TITLE_TOP = 812）
    // ======================================================================
    const STAGE = { x0: 32, y0: 24, x1: 868, y1: 472 };
    const CARD  = { x: 32, y: 492, w: 836, h: 304 };
    const GRAPH = { x: 118, y: 548, w: 716, h: 196 };

    const V_MAX = 12.0;
    const V_FULL_SCALE = 15.0; // 人教版學生電壓錶 0–15 V 量程
    const DEFAULT_V = 6.0;
    const DEFAULT_R = 20;
    const MAX_SAMPLES = 30;
    const DEDUP_DV = 0.15;

    // 雙視角共用電路拓撲座標（下電源、上兩電器／電表，切換零跳動）
    const PSU  = { cx: 450, cy: 402, w: 236, h: 96 };
    const AMM  = { cx: 265, cy: 242, w: 126, h: 96, r: 28 };
    const COMP = { cx: 605, cy: 242, halfSpan: 72 };
    const VOLT = { cx: 605, cy: 90,  w: 126, h: 96, r: 28 };
    const N1 = [495, 242];
    const N2 = [715, 242];

    const LEFT_X = 112;
    const RIGHT_X = 796;

    // ======================================================================
    // 量測點記錄與動畫相位狀態
    // ======================================================================
    let samples = [];
    let lastComp = 'resistor';
    let lastR = DEFAULT_R;
    let flowPhase = 0;

    function recordSample(V, I) {
        for (let i = 0; i < samples.length; i++) {
            if (Math.abs(samples[i].x - V) < DEDUP_DV) {
                samples[i] = { x: V, y: I };
                return;
            }
        }
        samples.push({ x: V, y: I });
        samples.sort((a, b) => a.x - b.x);
        if (samples.length > MAX_SAMPLES) samples.shift();
    }

    function clearAndSeed(panel) {
        samples = [];
        const s = ElecKit.solveComponent(panel.comp, panel.V, { R: panel.R });
        recordSample(s.V, s.I);
    }

    function niceYMax(maxI) {
        const m = Math.max(0.1, Number(maxI) || 0.6);
        const candidates = [0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.6, 2.0, 2.5, 3.0];
        for (const c of candidates) {
            if (c >= m * 1.08) return c;
        }
        return Math.ceil(m * 1.15);
    }

    function fmtR(R) {
        if (!isFinite(R)) return '∞';
        if (R >= 1000) return R.toFixed(0);
        if (R >= 100) return R.toFixed(1);
        return R.toFixed(1);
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
        ctx.fillStyle = realistic ? 'rgba(255,255,255,0.88)' : 'rgba(248,250,252,0.94)';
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

    function drawSlopeHint(p, view, panel) {
        if (panel.comp !== 'resistor') return;
        const ctx = p.drawingContext;
        const slope = 1 / Math.max(1, panel.R);
        const txt = `斜率 I / V = 1 / R = ${slope.toFixed(3)} S`;
        const x = view.toScreenX(GRAPH.x + GRAPH.w - 10);
        const y = view.toScreenY(GRAPH.y + 18);
        ctx.save();
        ctx.font = `700 ${Math.max(8.5, view.len(12))}px "Noto Sans TC", Inter, sans-serif`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(txt).width;
        const padX = view.len(8, 4);
        const h = view.len(22, 14);
        ctx.fillStyle = 'rgba(239, 246, 255, 0.94)';
        ctx.strokeStyle = 'rgba(37, 99, 235, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x - tw - padX * 2, y - h / 2, tw + padX * 2, h, view.len(6, 3));
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1e40af';
        ctx.fillText(txt, x - padX, y + view.len(0.5));
        ctx.restore();
    }

    // ======================================================================
    // LabScene 生命週期
    // ======================================================================
    LabScene.run({
        singleToggle: true,
        formula: '\\begin{aligned} V &= I R \\\\[2pt] P &= V I = I^2 R \\end{aligned}',
        formulaFallback: 'V = I R　　P = V I = I² R',

        controls: {
            selects: [
                { key: 'view', label: '視角風格', def: 'realistic', live: true, options: [
                    { v: 'realistic', t: '實體接線' },
                    { v: 'schematic', t: '標準電路圖' },
                ] },
                { key: 'comp', label: '待測元件', def: 'resistor', options: [
                    { v: 'resistor', t: '定值色碼電阻' },
                    { v: 'bulb',     t: '鎢絲小燈泡（PTC）' },
                    { v: 'led',      t: '發光二極體 LED' },
                    { v: 'ntc',      t: 'NTC 熱敏電阻' },
                ] },
                { key: 'flow', label: '電流方向', def: 'conventional', live: true, options: [
                    { v: 'conventional', t: '傳統電流（+ → −）' },
                    { v: 'electron',     t: '電子流（− → +）' },
                ] },
            ],
            sliders: [
                { key: 'V', label: '電源電壓 $V$', def: DEFAULT_V, min: 0, max: V_MAX, step: 0.5, unit: 'V', dec: 1 },
                { key: 'R', label: '電阻阻值 $R$', def: DEFAULT_R, min: 5, max: 100, step: 5, unit: 'Ω', dec: 0,
                  when: pn => pn.comp === 'resistor' },
            ],
        },

        cards: [
            { label: '電壓 V', id: 'cardV', unit: 'V', highlight: true },
            { label: '電流 I', id: 'cardI', unit: 'A', highlight: true },
            { label: '視在電阻 V / I', id: 'cardR', unit: 'Ω' },
            { label: '消耗功率 P', id: 'cardP', unit: 'W' },
            { label: '元件溫度 T', id: 'cardTemp', unit: '°C' },
            { label: '已記錄點數', id: 'cardPts', unit: '點' },
        ],

        model(t, panel) {
            return ElecKit.solveComponent(panel.comp, panel.V, { R: panel.R });
        },

        solve(t, panel, state) {
            return state;
        },

        values(t, panel, sol) {
            return {
                cardV: sol.V.toFixed(1),
                cardI: sol.I.toFixed(3),
                cardR: fmtR(sol.R),
                cardP: sol.P.toFixed(2),
                cardTemp: sol.T.toFixed(0),
                cardPts: String(samples.length),
            };
        },

        titleText(t, panel, sol) {
            const meta = ElecKit.COMPONENTS[panel.comp] || ElecKit.COMPONENTS.resistor;
            const kindTag = sol.isOhmic ? '歐姆元件' : '非歐姆元件';
            return `${meta.name}（${kindTag}）　V = ${sol.V.toFixed(1)} V　I = ${sol.I.toFixed(3)} A　P = ${sol.P.toFixed(2)} W`;
        },

        onFrame(t, panel) {
            // 「開始」只啟動電流／電子流動畫，不改變電源電壓 V 與電阻 R
            const sol = ElecKit.solveComponent(panel.comp, panel.V, { R: panel.R });
            flowPhase += ElecKit.electronSpeed(sol.I) * (1 / 60);
        },

        onSample(t, panel, sol) {
            if (panel.comp !== lastComp || (panel.comp === 'resistor' && panel.R !== lastR)) {
                lastComp = panel.comp;
                lastR = panel.R;
                samples = [];
            }
            recordSample(sol.V, sol.I);
        },

        onControl(reason, panel, key) {
            if (reason === 'reset') {
                panel.set('V', DEFAULT_V);
                panel.set('R', DEFAULT_R);
                flowPhase = 0;
                lastComp = panel.comp;
                lastR = DEFAULT_R;
                clearAndSeed(panel);
            } else if (reason === 'param' && (key === 'comp' || key === 'R')) {
                lastComp = panel.comp;
                lastR = panel.R;
                clearAndSeed(panel);
            }
        },

        onReset(reason) {
            if (reason === 'reset') {
                flowPhase = 0;
            }
        },

        draw(p, view, t, panel, sol) {
            const realistic = panel.view !== 'schematic';
            const meta = ElecKit.COMPONENTS[panel.comp] || ElecKit.COMPONENTS.resistor;
            const aFull = ElecKit.ammeterFullScale(panel.comp, panel.R);

            // 上區：舞台底框
            ElecBench.drawStageFrame(p, view, STAGE, realistic);

            const cPos = realistic ? '#dc2626' : '#1e293b';
            const cNeg = realistic ? '#334155' : '#1e293b';
            const cVolt = realistic ? '#2563eb' : '#1e293b';

            let wirePosToA, wireAToN1, wireN1ToC, wireCToN2, wireN2ToNeg, wireVLeft, wireVRight;

            if (realistic) {
                const psuPos = [PSU.cx - PSU.w / 2, PSU.cy]; // (332, 402)
                const psuNeg = [PSU.cx + PSU.w / 2, PSU.cy]; // (568, 402)
                const ammPosts = ElecBench.meterPostPositions(AMM.cx, AMM.cy, AMM.w, AMM.h, 'A', aFull);
                const voltPosts = ElecBench.meterPostPositions(VOLT.cx, VOLT.cy, VOLT.w, VOLT.h, 'V', V_FULL_SCALE);
                const compL = [COMP.cx - COMP.halfSpan, COMP.cy];
                const compR = [COMP.cx + COMP.halfSpan, COMP.cy];

                wirePosToA  = [psuPos, [LEFT_X, PSU.cy], [LEFT_X, 312], [ammPosts.pos[0], 312], ammPosts.pos];
                wireAToN1   = [ammPosts.neg, [ammPosts.neg[0], 312], [448, 312], [448, N1[1]], N1];
                wireN1ToC   = [N1, compL];
                wireCToN2   = [compR, N2];
                wireN2ToNeg = [N2, [RIGHT_X, N2[1]], [RIGHT_X, PSU.cy], psuNeg];
                wireVLeft   = [N1, [N1[0], 156], [voltPosts.pos[0], 156], voltPosts.pos];
                wireVRight  = [voltPosts.neg, [voltPosts.neg[0], 156], [N2[0], 156], N2];
            } else {
                const psuPos = [PSU.cx - 8, PSU.cy]; // 左長細正極板
                const psuNeg = [PSU.cx + 8, PSU.cy]; // 右短粗負極板
                const ammL = [AMM.cx - AMM.r, AMM.cy];
                const ammR = [AMM.cx + AMM.r, AMM.cy];
                const voltL = [VOLT.cx - VOLT.r, VOLT.cy];
                const voltR = [VOLT.cx + VOLT.r, VOLT.cy];
                const compL = [COMP.cx - COMP.halfSpan, COMP.cy];
                const compR = [COMP.cx + COMP.halfSpan, COMP.cy];

                wirePosToA  = [psuPos, [LEFT_X, PSU.cy], [LEFT_X, AMM.cy], ammL];
                wireAToN1   = [ammR, N1];
                wireN1ToC   = [N1, compL];
                wireCToN2   = [compR, N2];
                wireN2ToNeg = [N2, [RIGHT_X, N2[1]], [RIGHT_X, PSU.cy], psuNeg];
                wireVLeft   = [N1, [N1[0], VOLT.cy], voltL];
                wireVRight  = [voltR, [N2[0], VOLT.cy], N2];
            }

            // 導線底層（先畫導線，再畫電表與元件外殼，確保接線嚴格對接接線柱與圓周）
            ElecBench.drawWirePath(p, view, wirePosToA,  { realistic, color: cPos });
            ElecBench.drawWirePath(p, view, wireAToN1,   { realistic, color: cPos });
            ElecBench.drawWirePath(p, view, wireN1ToC,   { realistic, color: cPos });
            ElecBench.drawWirePath(p, view, wireCToN2,   { realistic, color: cNeg });
            ElecBench.drawWirePath(p, view, wireN2ToNeg, { realistic, color: cNeg });
            ElecBench.drawWirePath(p, view, wireVLeft,   { realistic, color: cVolt, w: realistic ? 3.8 : 2.1 });
            ElecBench.drawWirePath(p, view, wireVRight,  { realistic, color: cVolt, w: realistic ? 3.8 : 2.1 });

            // 電流／電子流動畫（傳統電流順時針：+ → A → 元件 → −）
            const flowOpts = { I: sol.I, flowMode: panel.flow, phase: flowPhase, spacing: 72 };
            ElecBench.drawCurrentFlow(p, view, wirePosToA,  flowOpts);
            ElecBench.drawCurrentFlow(p, view, wireAToN1,   flowOpts);
            ElecBench.drawCurrentFlow(p, view, wireN2ToNeg, flowOpts);

            // 並聯節點黑點
            ElecBench.drawJunction(p, view, N1[0], N1[1]);
            ElecBench.drawJunction(p, view, N2[0], N2[1]);

            // 電源（下）、電流錶（左上）、待測元件（右上）、電壓錶（元件正上方）
            if (realistic) {
                ElecBench.drawPowerSupply(p, view, PSU.cx, PSU.cy, PSU.w, PSU.h, sol.V, V_MAX);
                ElecBench.drawAnalogMeter(p, view, AMM.cx, AMM.cy, AMM.w, AMM.h, {
                    symbol: 'A', value: sol.I, fullScale: aFull, unit: 'A', decimals: 3,
                });
                ElecBench.drawRealisticComponent(p, view, panel.comp, COMP.cx, COMP.cy, sol, {
                    halfSpan: COMP.halfSpan, R: panel.R,
                });
                ElecBench.drawAnalogMeter(p, view, VOLT.cx, VOLT.cy, VOLT.w, VOLT.h, {
                    symbol: 'V', value: sol.V, fullScale: V_FULL_SCALE, unit: 'V', decimals: 1,
                });
            } else {
                ElecBench.drawSchematicSource(p, view, PSU.cx, PSU.cy, sol.V);
                ElecBench.drawSchematicMeter(p, view, AMM.cx, AMM.cy, AMM.r, 'A', `${sol.I.toFixed(3)} A`);
                ElecBench.drawSchematicComponent(p, view, panel.comp, COMP.cx, COMP.cy, sol, {
                    halfSpan: COMP.halfSpan, R: panel.R,
                });
                ElecBench.drawSchematicMeter(p, view, VOLT.cx, VOLT.cy, VOLT.r, 'V', `${sol.V.toFixed(1)} V`);
            }

            // 右上角流動方向圖例
            drawFlowLegend(p, view, panel.flow, realistic);

            // 下區：獨立白底圓角卡片內的 I–V 特性曲線
            ElecBench.drawGraphCard(p, view, CARD);

            const theoryPts = ElecKit.ivCurve(panel.comp, V_MAX, { R: panel.R }, 61);
            const maxI = Math.max(
                theoryPts.reduce((acc, q) => Math.max(acc, q.y), 0),
                samples.reduce((acc, q) => Math.max(acc, q.y), 0),
                0.3
            );
            const yMax = niceYMax(maxI);

            LabScene.drawGraph(p, view, {
                x: GRAPH.x, y: GRAPH.y, w: GRAPH.w, h: GRAPH.h,
                xMin: 0, xMax: V_MAX, yMin: 0, yMax,
                xTicks: 6, yTicks: 4,
                xLabel: '電壓 V', xUnit: 'V',
                yLabel: '電流 I', yUnit: 'A',
                plate: false,
                title: `${meta.name}：I–V 特性曲線與量測點`,
                series: [
                    { pts: theoryPts, col: meta.col, r: 0.1, join: true },
                    { pts: samples, col: [15, 23, 42], r: 4.0, join: false },
                ],
                marker: { x: sol.V, y: Math.min(sol.I, yMax), col: [220, 38, 38] },
            });

            drawSlopeHint(p, view, panel);
        },
    });

    ElecBench.attachViewToggle({ realistic: '實體接線', schematic: '標準電路圖' });

    if (typeof window !== 'undefined') {
        window.__page = {
            STAGE, CARD, GRAPH, PSU, AMM, COMP, VOLT, V_MAX, DEFAULT_V, DEFAULT_R,
            getSamples: () => samples.slice(),
            clearSamples: () => { samples = []; },
        };
    }
})();
