/**
 * 🎚️ 影響電阻的因素與滑動變阻器（05 電場與電路 order: 3）
 *
 * 嚴格上下分區版面（零重疊）：
 *   上區 STAGE (y: 24..472)：電源置下、電流錶 A／指示燈泡／導體樣本或滑動變阻器置上
 *   下區 CARD  (y: 492..796)：材質電阻比較柱狀圖（因素模式）或 I–P 調節曲線（變阻器模式）
 */
(function () {
    'use strict';

    const STAGE = { x0: 32, y0: 24, x1: 868, y1: 472 };
    const CARD  = { x: 32, y: 492, w: 836, h: 304 };
    const BAR_BOX = { x: 84, y: 522, w: 732, h: 246 };
    const GRAPH = { x: 118, y: 548, w: 716, h: 196 };

    const V_MAX = 12.0;
    const DEFAULT_V = 6.0;
    const DEFAULT_L = 5;
    const DEFAULT_S = 0.5;
    const DEFAULT_P = 50; // 0..100 %
    const R_MAX = 30;
    const R_LOAD = 10;

    // 雙視角共用拓撲（電源在下、電表與元件在上）
    const PSU  = { cx: 450, cy: 404, w: 236, h: 92 };
    const AMM  = { cx: 205, cy: 232, w: 124, h: 94, r: 27 };
    const BULB = { cx: 410, cy: 232, hs: 48 };
    const OBJ  = { cx: 645, cy: 232, w: 168, h: 108, hs: 84 };

    const LEFT_X = 96;
    const RIGHT_X = 804;

    let flowPhase = 0;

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

    function drawWiringHint(p, view, status, wiring) {
        const isErr = wiring === 'both_up' || wiring === 'both_down';
        const ctx = p.drawingContext;
        const x = view.toScreenX(OBJ.cx);
        const y = view.toScreenY(STAGE.y0 + 44);
        ctx.save();
        ctx.font = `700 ${Math.max(9, view.len(12.5))}px "Noto Sans TC", Inter, sans-serif`;
        const tw = ctx.measureText(status).width;
        const padX = view.len(10, 5);
        const h = view.len(24, 15);
        ctx.fillStyle = isErr ? 'rgba(254,226,226,0.95)' : 'rgba(220,252,231,0.95)';
        ctx.strokeStyle = isErr ? 'rgba(220,38,38,0.45)' : 'rgba(22,163,74,0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(x - tw / 2 - padX, y - h / 2, tw + padX * 2, h, h / 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isErr ? '#991b1b' : '#166534';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(status, x, y + view.len(0.5));
        ctx.restore();
    }

    LabScene.run({
        singleToggle: true,
        formula: '\\begin{aligned} R &= \\rho \\frac{L}{S} \\\\[2pt] I &= \\frac{V}{R_{\\text{燈}} + R} \\end{aligned}',
        formulaFallback: 'R = ρL / S　　I = V / (R燈 + R)',

        controls: {
            selects: [
                { key: 'view', label: '視角風格', def: 'realistic', live: true, options: [
                    { v: 'realistic', t: '實體接線' },
                    { v: 'schematic', t: '標準電路圖' },
                ] },
                { key: 'expMode', label: '實驗內容', def: 'rheostat', options: [
                    { v: 'rheostat', t: '滑動變阻器接法' },
                    { v: 'wire',     t: '影響電阻的因素' },
                ] },
                { key: 'material', label: '導體材質', def: 'nichrome',
                  when: pn => pn.expMode === 'wire', options: [
                    { v: 'copper',     t: '銅（低電阻率）' },
                    { v: 'iron',       t: '鐵' },
                    { v: 'constantan', t: '康銅合金' },
                    { v: 'nichrome',   t: '鎳鉻合金（高電阻率）' },
                ] },
                { key: 'wiring', label: '接線柱接法', def: 'left',
                  when: pn => pn.expMode === 'rheostat', options: [
                    { v: 'left',      t: '一上一下：接左下 A＋C' },
                    { v: 'right',     t: '一上一下：接右下 B＋C' },
                    { v: 'both_up',   t: '誤接兩上：C＋D' },
                    { v: 'both_down', t: '誤接兩下：A＋B' },
                ] },
                { key: 'flow', label: '電流方向', def: 'conventional', live: true, options: [
                    { v: 'conventional', t: '傳統電流（+ → −）' },
                    { v: 'electron',     t: '電子流（− → +）' },
                ] },
            ],
            sliders: [
                { key: 'V', label: '電源電壓 $V$', def: DEFAULT_V, min: 0, max: V_MAX, step: 0.5, unit: 'V', dec: 1 },
                { key: 'L', label: '導體長度 $L$', def: DEFAULT_L, min: 1, max: 10, step: 1, unit: 'm', dec: 0,
                  when: pn => pn.expMode === 'wire' },
                { key: 'S', label: '截面積 $S$', def: DEFAULT_S, min: 0.2, max: 2.0, step: 0.2, unit: 'mm²', dec: 1,
                  when: pn => pn.expMode === 'wire' },
                { key: 'sliderP', label: '滑片位置 $P$', def: DEFAULT_P, min: 0, max: 100, step: 5, unit: '%', dec: 0,
                  when: pn => pn.expMode === 'rheostat' },
            ],
        },

        cards: [
            { label: '電流 I', id: 'cardI', unit: 'A', highlight: true },
            { label: '接入電阻 R', id: 'cardR', unit: 'Ω', highlight: true },
            { label: '總電阻 R總', id: 'cardRtot', unit: 'Ω' },
            { label: '燈泡電壓 U燈', id: 'cardUbulb', unit: 'V' },
            { label: '元件消耗功率', id: 'cardP', unit: 'W' },
            { label: '調節狀態', id: 'cardStatus', unit: '' },
        ],

        model(t, panel) {
            if (panel.expMode === 'wire') {
                return Object.assign({ expMode: 'wire' },
                    ElecKit.solveWireResistance(panel.material, panel.L, panel.S, panel.V));
            }
            return Object.assign({ expMode: 'rheostat' },
                ElecKit.solveRheostat(panel.V, R_MAX, panel.sliderP / 100, panel.wiring, R_LOAD));
        },

        solve(t, panel, state) {
            return state;
        },

        values(t, panel, sol) {
            if (sol.expMode === 'wire') {
                return {
                    cardI: sol.I.toFixed(3),
                    cardR: sol.R_wire.toFixed(2),
                    cardRtot: sol.R_tot.toFixed(2),
                    cardUbulb: sol.U_bulb.toFixed(2),
                    cardP: sol.P_wire.toFixed(2),
                    cardStatus: sol.matName,
                };
            }
            return {
                cardI: sol.I.toFixed(3),
                cardR: sol.R_rh.toFixed(1),
                cardRtot: sol.R_tot.toFixed(1),
                cardUbulb: sol.U_load.toFixed(2),
                cardP: sol.P_rh.toFixed(2),
                cardStatus: sol.status,
            };
        },

        titleText(t, panel, sol) {
            if (sol.expMode === 'wire') {
                return `影響電阻的因素：${sol.matName}（L = ${sol.L} m, S = ${sol.S.toFixed(1)} mm²）　R = ${sol.R_wire.toFixed(2)} Ω　I = ${sol.I.toFixed(3)} A`;
            }
            return `滑動變阻器（${sol.status}）　滑片 P = ${(sol.sliderPos * 100).toFixed(0)}%　接入 R = ${sol.R_rh.toFixed(1)} Ω　I = ${sol.I.toFixed(3)} A`;
        },

        onFrame(t, panel) {
            const sol = panel.expMode === 'wire'
                ? ElecKit.solveWireResistance(panel.material, panel.L, panel.S, panel.V)
                : ElecKit.solveRheostat(panel.V, R_MAX, panel.sliderP / 100, panel.wiring, R_LOAD);
            flowPhase += ElecKit.electronSpeed(sol.I) * (1 / 60);
        },

        onControl(reason, panel) {
            if (reason === 'reset') {
                panel.set('V', DEFAULT_V);
                panel.set('L', DEFAULT_L);
                panel.set('S', DEFAULT_S);
                panel.set('sliderP', DEFAULT_P);
                flowPhase = 0;
            }
        },

        onReset(reason) {
            if (reason === 'reset') flowPhase = 0;
        },

        draw(p, view, t, panel, sol) {
            const realistic = panel.view !== 'schematic';
            const aFull = sol.I > 0.6 ? 3 : 0.6;
            const cPos = realistic ? '#dc2626' : '#1e293b';
            const cNeg = realistic ? '#334155' : '#1e293b';

            ElecBench.drawStageFrame(p, view, STAGE, realistic);

            const ammPosts = ElecBench.meterPostPositions(AMM.cx, AMM.cy, AMM.w, AMM.h, 'A', aFull);
            const psuPos = realistic ? [PSU.cx - PSU.w / 2, PSU.cy] : [PSU.cx - 8, PSU.cy];
            const psuNeg = realistic ? [PSU.cx + PSU.w / 2, PSU.cy] : [PSU.cx + 8, PSU.cy];

            let wPos, wAToB, wBToObj, wNeg;
            if (realistic) {
                wPos  = [psuPos, [LEFT_X, PSU.cy], [LEFT_X, 304], [ammPosts.pos[0], 304], ammPosts.pos];
                wAToB = [ammPosts.neg, [ammPosts.neg[0], 304], [326, 304], [326, BULB.cy], [BULB.cx - BULB.hs, BULB.cy]];
                if (sol.expMode === 'rheostat') {
                    const rp = ElecBench.rheostatPostPositions(OBJ.cx, OBJ.cy, OBJ.w, OBJ.h);
                    const inPost  = sol.wiring === 'both_down' ? rp.A : rp.C;
                    const outPost = sol.wiring === 'left' ? rp.A : (sol.wiring === 'both_up' ? rp.D : rp.B);
                    wBToObj = [[BULB.cx + BULB.hs, BULB.cy], [516, BULB.cy], [516, inPost[1]], inPost];
                    wNeg    = [outPost, [RIGHT_X, outPost[1]], [RIGHT_X, PSU.cy], psuNeg];
                } else {
                    wBToObj = [[BULB.cx + BULB.hs, BULB.cy], [OBJ.cx - OBJ.hs, OBJ.cy]];
                    wNeg    = [[OBJ.cx + OBJ.hs, OBJ.cy], [RIGHT_X, OBJ.cy], [RIGHT_X, PSU.cy], psuNeg];
                }
            } else {
                wPos    = [psuPos, [LEFT_X, PSU.cy], [LEFT_X, AMM.cy], [AMM.cx - AMM.r, AMM.cy]];
                wAToB   = [[AMM.cx + AMM.r, AMM.cy], [BULB.cx - BULB.hs, BULB.cy]];
                wBToObj = [[BULB.cx + BULB.hs, BULB.cy], [OBJ.cx - OBJ.hs, OBJ.cy]];
                wNeg    = [[OBJ.cx + OBJ.hs, OBJ.cy], [RIGHT_X, OBJ.cy], [RIGHT_X, PSU.cy], psuNeg];
            }

            ElecBench.drawWirePath(p, view, wPos,    { realistic, color: cPos });
            ElecBench.drawWirePath(p, view, wAToB,   { realistic, color: cPos });
            ElecBench.drawWirePath(p, view, wBToObj, { realistic, color: cPos });
            ElecBench.drawWirePath(p, view, wNeg,    { realistic, color: cNeg });

            const fOpts = { I: sol.I, flowMode: panel.flow, phase: flowPhase, spacing: 70 };
            ElecBench.drawCurrentFlow(p, view, wPos, fOpts);
            ElecBench.drawCurrentFlow(p, view, wNeg, fOpts);

            // 電源與電流錶
            if (realistic) {
                ElecBench.drawPowerSupply(p, view, PSU.cx, PSU.cy, PSU.w, PSU.h, sol.V, V_MAX);
                ElecBench.drawAnalogMeter(p, view, AMM.cx, AMM.cy, AMM.w, AMM.h, {
                    symbol: 'A', value: sol.I, fullScale: aFull, unit: 'A', decimals: 3,
                });
            } else {
                ElecBench.drawSchematicSource(p, view, PSU.cx, PSU.cy, sol.V);
                ElecBench.drawSchematicMeter(p, view, AMM.cx, AMM.cy, AMM.r, 'A', `${sol.I.toFixed(3)} A`);
            }

            // 中間指示燈泡
            ElecBench.drawBulbUnit(p, view, realistic, BULB.cx, BULB.cy, sol, {
                halfSpan: BULB.hs, label: '指示燈泡',
                subLabel: sol.expMode === 'wire' ? `${sol.R_guard} Ω` : `${sol.Rload} Ω`,
                glow: sol.glow,
            });

            // 右上：滑動變阻器或導體樣本
            if (sol.expMode === 'rheostat') {
                if (realistic) {
                    ElecBench.drawRheostatRealistic(p, view, OBJ.cx, OBJ.cy, OBJ.w, OBJ.h, sol.sliderPos, sol.wiring, sol.R_rh);
                } else {
                    ElecBench.drawRheostatSchematic(p, view, OBJ.cx, OBJ.cy, OBJ.hs, sol.sliderPos, sol.wiring, sol.R_rh);
                }
                drawWiringHint(p, view, sol.status, sol.wiring);
            } else {
                ElecBench.drawWireSample(p, view, realistic, OBJ.cx, OBJ.cy, OBJ.hs, sol);
            }

            drawFlowLegend(p, view, panel.flow, realistic);

            // 下區：獨立白底卡片
            ElecBench.drawGraphCard(p, view, CARD);
            if (sol.expMode === 'wire') {
                const mats = ['copper', 'iron', 'constantan', 'nichrome'];
                const items = mats.map(k => {
                    const m = ElecKit.solveWireResistance(k, panel.L, panel.S, panel.V);
                    return {
                        label: m.matName,
                        value: m.R_wire,
                        color: k === panel.material ? '#dc2626' : m.col,
                        subLabel: `ρ=${m.rho}`,
                    };
                });
                ElecBench.drawBarChart(p, view, BAR_BOX, items, {
                    title: `相同長度（${panel.L} m）與截面積（${panel.S.toFixed(1)} mm²）下，不同材質電阻比較`,
                    unit: 'Ω', decimals: 2,
                });
            } else {
                const pts = [];
                let maxI = 0.2;
                for (let i = 0; i <= 40; i++) {
                    const pos = i / 40;
                    const s = ElecKit.solveRheostat(panel.V, R_MAX, pos, panel.wiring, R_LOAD);
                    pts.push({ x: pos * 100, y: s.I });
                    maxI = Math.max(maxI, s.I);
                }
                const yMax = maxI <= 0.5 ? 0.6 : maxI <= 1.0 ? 1.2 : Math.ceil(maxI * 1.2 * 2) / 2;
                LabScene.drawGraph(p, view, {
                    x: GRAPH.x, y: GRAPH.y, w: GRAPH.w, h: GRAPH.h,
                    xMin: 0, xMax: 100, yMin: 0, yMax,
                    xTicks: 5, yTicks: 4,
                    xLabel: '滑片位置 P', xUnit: '%',
                    yLabel: '電流 I', yUnit: 'A',
                    plate: false,
                    title: `滑動變阻器 I–P 調節曲線（${sol.status}）`,
                    series: [{ pts, col: (sol.wiring === 'both_up' || sol.wiring === 'both_down') ? [220, 38, 38] : [37, 99, 235], r: 0.1, join: true }],
                    marker: { x: sol.sliderPos * 100, y: Math.min(sol.I, yMax), col: [220, 38, 38] },
                });
            }
        },
    });

    ElecBench.attachViewToggle({ realistic: '實體接線', schematic: '標準電路圖' });

    if (typeof window !== 'undefined') {
        window.__page = { STAGE, CARD, PSU, AMM, BULB, OBJ };
    }
})();
