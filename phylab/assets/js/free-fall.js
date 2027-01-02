/**
 * 🍎 自由落體運動（寬螢幕 1280×760 明亮教科書舞台 ＋ LabScene 骨架）
 *
 * 純物理全部在 `free-fall-kit.js`，本檔只負責繪圖、動畫與 UI 綁定。
 */
var FreeFallSim = (function () {
    'use strict';

    const Sc = LabScene;
    const K = FreeFallKit;

    const WORLD_W = 1280;
    const WORLD_H = 760;
    const TITLE_TOP = WORLD_H - 64; // 696

    const COL = {
        INK:    [15, 23, 42],
        MUTED:  [71, 85, 105],
        BORDER: [203, 213, 225],
        NAVY:   [30, 58, 95],
        OBJ1:   [200, 50, 38],   // 物體 1（輕）：朱紅 #C83226
        OBJ2:   [30, 58, 95],    // 物體 2（重）：深海軍藍 #1E3A5F
        AIR:    [224, 242, 254],
        VAC:    [248, 250, 252],
        TEAL:   [15, 118, 110],
    };

    const FORMULA = '\\begin{aligned} v &= gt \\\\ h &= \\tfrac{1}{2}gt^2 \\\\ F_d &= kv^2 \\end{aligned}';
    const FORMULA_FALLBACK = 'v = gt　|　h = 0.5 g t²　|　F_d = k v²';

    const TOWER = { x: 48, y: 46, w: 500, h: 628 };

    function model(t, panel) {
        return K.state({
            t: t || 0,
            env: panel.env || K.DEFAULTS.env,
            height: panel.height,
            m1: panel.m1,
            m2: panel.m2,
            drag: panel.drag,
        });
    }

    function values(t, panel, sol, st) {
        const s = st || model(t, panel);
        return {
            cardTime: s.t.toFixed(2),
            cardV1:   s.b1.v.toFixed(2),
            cardV2:   s.b2.v.toFixed(2),
            cardT1:   s.b1.tLand.toFixed(2),
            cardT2:   s.b2.tLand.toFixed(2),
            cardDt:   s.dtLand.toFixed(2),
        };
    }

    function titleText(t, panel, sol) {
        const s = sol || model(t, panel);
        const mode = s.vacuum ? '真空（無阻力）' : `空氣阻力 k = ${s.k.toFixed(2)} kg/m`;
        if (s.vacuum) {
            return `${s.envName} g = ${s.g.toFixed(2)} m/s²｜${mode}｜兩物同時落地 t = ${s.b1.tLand.toFixed(2)} s`;
        }
        return `${s.envName} g = ${s.g.toFixed(2)} m/s²｜${mode}｜落地時間差 Δt = ${s.dtLand.toFixed(2)} s`;
    }

    function onControl(reason, panel) {
        if (reason === 'reset') {
            panel.set('env', K.DEFAULTS.env);
            panel.set('height', K.DEFAULTS.height);
            panel.set('m1', K.DEFAULTS.m1);
            panel.set('m2', K.DEFAULTS.m2);
            panel.set('drag', K.DEFAULTS.drag);
        }
    }

    function onFrame(t, panel) {
        const st = model(t, panel);
        if (st.allLanded && t >= st.tMax && !panel.paused) {
            panel.paused = true;
            const startBtn = document.getElementById('startBtn');
            if (startBtn) {
                startBtn.textContent = '開始';
                startBtn.setAttribute('aria-pressed', 'false');
                startBtn.classList.remove('is-running');
            }
        }
    }

    function drawDownArrow(p, view, wx, wy, lenWorld, col, label) {
        if (lenWorld < 8) return;
        const x1 = view.toScreenX(wx);
        const y1 = view.toScreenY(wy);
        const y2 = view.toScreenY(wy + lenWorld);
        const head = Sc.L(view, 8, 4.5);
        const shaftEnd = y2 - head * 0.85;
        p.push();
        Sc.strokeOn(p, col, Sc.L(view, 2.8, 1.6));
        p.strokeCap(p.SQUARE);
        if (Math.abs(y2 - y1) > head * 0.9) {
            p.line(x1, y1, x1, shaftEnd);
        }
        p.noStroke();
        p.fill(col[0], col[1], col[2]);
        p.triangle(x1, y2, x1 - head * 0.6, y2 - head, x1 + head * 0.6, y2 - head);
        if (label) {
            p.textAlign(p.LEFT, p.CENTER);
            p.textSize(Sc.L(view, 11, 7.5));
            p.textStyle(p.BOLD);
            p.text(label, x1 + Sc.L(view, 8), (y1 + y2) / 2);
        }
        p.pop();
    }

    function drawTower(p, view, st) {
        const s = view.scale;
        const px = view.toScreenX(TOWER.x);
        const py = view.toScreenY(TOWER.y);
        const pw = Sc.L(view, TOWER.w);
        const ph = Sc.L(view, TOWER.h);

        p.push();
        p.fill(st.vacuum ? COL.VAC[0] : COL.AIR[0], st.vacuum ? COL.VAC[1] : COL.AIR[1], st.vacuum ? COL.VAC[2] : COL.AIR[2]);
        p.stroke(COL.BORDER[0], COL.BORDER[1], COL.BORDER[2]);
        p.strokeWeight(Sc.L(view, 1.5, 1));
        p.rect(px, py, pw, ph, 8 * s);

        // 頂部標題與環境徽章
        p.noStroke();
        p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.textAlign(p.LEFT, p.TOP);
        p.textSize(Sc.L(view, 16, 10));
        p.textStyle(p.BOLD);
        p.text(`落體實驗塔（${st.envName}）`, px + Sc.L(view, 20), py + Sc.L(view, 14));

        Sc.badge(
            p, view,
            view.toScreenX(TOWER.x + TOWER.w - 92),
            view.toScreenY(TOWER.y + 26),
            st.vacuum ? '真空環境' : `k = ${st.k.toFixed(2)}`,
            { size: 12, col: st.vacuum ? COL.TEAL : COL.NAVY, min: 8 }
        );

        const topY = TOWER.y + 84;
        const botY = TOWER.y + TOWER.h - 46;
        const spanY = botY - topY;
        const mapY = (drop) => topY + (Math.min(st.H, Math.max(0, drop)) / st.H) * spanY;

        // 高度刻度尺
        const rulerX = TOWER.x + 68;
        Sc.strokeOn(p, COL.INK, Sc.L(view, 2, 1.2));
        p.line(view.toScreenX(rulerX), view.toScreenY(topY), view.toScreenX(rulerX), view.toScreenY(botY));
        for (let i = 0; i <= 5; i++) {
            const hVal = (st.H * i) / 5;
            const ty = view.toScreenY(topY + (i / 5) * spanY);
            p.stroke(148, 163, 184);
            p.strokeWeight(1.2 * s);
            p.line(view.toScreenX(rulerX - 8), ty, view.toScreenX(rulerX), ty);
            p.noStroke();
            p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
            p.textAlign(p.RIGHT, p.CENTER);
            p.textSize(Sc.L(view, 11.5, 8));
            p.text(`${Math.round(hVal)} m`, view.toScreenX(rulerX - 12), ty);
        }

        // 地面
        Sc.strokeOn(p, COL.INK, Sc.L(view, 3.5, 2));
        p.line(view.toScreenX(TOWER.x + 30), view.toScreenY(botY + 12), view.toScreenX(TOWER.x + TOWER.w - 30), view.toScreenY(botY + 12));

        // 兩條通道
        const lane1X = TOWER.x + 205;
        const lane2X = TOWER.x + 375;

        // 虛線導軌
        p.stroke(203, 213, 225);
        p.strokeWeight(1.2 * s);
        p.drawingContext.setLineDash([5 * s, 5 * s]);
        p.line(view.toScreenX(lane1X), view.toScreenY(topY), view.toScreenX(lane1X), view.toScreenY(botY));
        p.line(view.toScreenX(lane2X), view.toScreenY(topY), view.toScreenX(lane2X), view.toScreenY(botY));
        p.drawingContext.setLineDash([]);

        // 等時閃頻殘影
        const dtStrobe = Math.max(0.3, st.tMax / 8);
        const strobes = K.strobePoints({ env: st.env, height: st.H, m1: st.m1, m2: st.m2, drag: st.k }, st.t, dtStrobe);
        p.noStroke();
        for (const pt of strobes.pts1) {
            if (Math.abs(pt.t - st.t) < 0.05) continue;
            p.fill(COL.OBJ1[0], COL.OBJ1[1], COL.OBJ1[2], 50);
            p.ellipse(view.toScreenX(lane1X), view.toScreenY(mapY(pt.drop)), 20 * s, 20 * s);
        }
        for (const pt of strobes.pts2) {
            if (Math.abs(pt.t - st.t) < 0.05) continue;
            p.fill(COL.OBJ2[0], COL.OBJ2[1], COL.OBJ2[2], 45);
            p.ellipse(view.toScreenX(lane2X), view.toScreenY(mapY(pt.drop)), 26 * s, 26 * s);
        }

        // 通道頂部標籤
        Sc.badge(p, view, view.toScreenX(lane1X), view.toScreenY(topY - 26), `物體 1 · ${st.m1.toFixed(2)} kg`, { size: 12, col: COL.OBJ1, min: 8 });
        Sc.badge(p, view, view.toScreenX(lane2X), view.toScreenY(topY - 26), `物體 2 · ${st.m2.toFixed(1)} kg`, { size: 12, col: COL.OBJ2, min: 8 });

        // 物體球體半徑（略微區分質量）
        const r1 = (11 + Math.min(8, Math.sqrt(st.m1) * 3.5)) * s;
        const r2 = (11 + Math.min(12, Math.sqrt(st.m2) * 3.0)) * s;
        const y1W = mapY(st.b1.drop);
        const y2W = mapY(st.b2.drop);

        // 速度箭頭
        const vMaxRef = Math.max(10, Math.sqrt(2 * st.g * st.H));
        if (!st.b1.landed && st.b1.v > 0.2) {
            drawDownArrow(p, view, lane1X, y1W + 14, Math.min(68, (st.b1.v / vMaxRef) * 60), COL.OBJ1, `${st.b1.v.toFixed(1)}`);
        }
        if (!st.b2.landed && st.b2.v > 0.2) {
            drawDownArrow(p, view, lane2X, y2W + 16, Math.min(68, (st.b2.v / vMaxRef) * 60), COL.OBJ2, `${st.b2.v.toFixed(1)}`);
        }

        // 畫物體 1
        p.stroke(255);
        p.strokeWeight(2 * s);
        p.fill(COL.OBJ1[0], COL.OBJ1[1], COL.OBJ1[2]);
        p.ellipse(view.toScreenX(lane1X), view.toScreenY(y1W), r1 * 2, r1 * 2);
        // 畫物體 2
        p.fill(COL.OBJ2[0], COL.OBJ2[1], COL.OBJ2[2]);
        p.ellipse(view.toScreenX(lane2X), view.toScreenY(y2W), r2 * 2, r2 * 2);

        // 落地時間徽章
        if (st.b1.landed) {
            Sc.badge(p, view, view.toScreenX(lane1X), view.toScreenY(botY + 30), `落地 ${st.b1.tLand.toFixed(2)}s`, { size: 11, col: COL.OBJ1, min: 7.5 });
        }
        if (st.b2.landed) {
            Sc.badge(p, view, view.toScreenX(lane2X), view.toScreenY(botY + 30), `落地 ${st.b2.tLand.toFixed(2)}s`, { size: 11, col: COL.OBJ2, min: 7.5 });
        }

        p.pop();
    }

    function drawCharts(p, view, st) {
        const s = view.scale;
        const tMaxPlot = Math.max(1, Math.ceil(st.tMax * 2) / 2);
        const curves = K.sampleCurves({ env: st.env, height: st.H, m1: st.m1, m2: st.m2, drag: st.k }, st.tMax, 100);
        const vMaxPlot = Math.max(10, Math.ceil(Math.max(st.b1.v, st.b2.v, Math.sqrt(2 * st.g * st.H)) / 5) * 5);

        // 圖卡外框
        for (const by of [46, 370]) {
            p.push();
            p.fill(255);
            p.stroke(COL.BORDER[0], COL.BORDER[1], COL.BORDER[2]);
            p.strokeWeight(Sc.L(view, 1.5, 1));
            p.rect(view.toScreenX(576), view.toScreenY(by), Sc.L(view, 656), Sc.L(view, 304), 8 * s);
            p.pop();
        }

        Sc.drawGraph(p, view, {
            x: 642, y: 110, w: 562, h: 186,
            xMin: 0, xMax: tMaxPlot, yMin: 0, yMax: vMaxPlot,
            xTicks: 5, yTicks: 4,
            title: '速度–時間圖（v–t）紅=物體1 · 藍=物體2',
            xLabel: 't', xUnit: 's',
            yLabel: 'v', yUnit: 'm/s',
            series: [
                { pts: curves.v1, col: [241, 180, 175], r: 0, join: true },
                { pts: curves.v2, col: [173, 192, 219], r: 0, join: true },
                { pts: curves.v1.filter(q => q.x <= st.t + 1e-6), col: COL.OBJ1, r: 0, join: true },
                { pts: curves.v2.filter(q => q.x <= st.t + 1e-6), col: COL.OBJ2, r: 0, join: true },
            ],
            marker: { x: Math.min(st.t, st.b2.tLand), y: st.b2.v, col: COL.OBJ2 },
        });

        Sc.drawGraph(p, view, {
            x: 642, y: 434, w: 562, h: 186,
            xMin: 0, xMax: tMaxPlot, yMin: 0, yMax: st.H,
            xTicks: 5, yTicks: 4,
            title: '下落距離–時間圖（h–t）紅=物體1 · 藍=物體2',
            xLabel: 't', xUnit: 's',
            yLabel: 'h', yUnit: 'm',
            series: [
                { pts: curves.h1, col: [241, 180, 175], r: 0, join: true },
                { pts: curves.h2, col: [173, 192, 219], r: 0, join: true },
                { pts: curves.h1.filter(q => q.x <= st.t + 1e-6), col: COL.OBJ1, r: 0, join: true },
                { pts: curves.h2.filter(q => q.x <= st.t + 1e-6), col: COL.OBJ2, r: 0, join: true },
            ],
            marker: { x: Math.min(st.t, st.b1.tLand), y: st.b1.drop, col: COL.OBJ1 },
        });
    }

    function draw(p, view, t, panel, sol) {
        const st = sol || model(t, panel);
        drawTower(p, view, st);
        drawCharts(p, view, st);
    }

    function init() {
        Sc.run({
            worldW: WORLD_W,
            worldH: WORLD_H,
            titleTop: TITLE_TOP,
            singleToggle: true,
            formula: FORMULA,
            formulaFallback: FORMULA_FALLBACK,
            controls: {
                selects: [
                    {
                        key: 'env',
                        label: '重力環境',
                        def: K.DEFAULTS.env,
                        options: Object.keys(K.ENVS).map(k => ({
                            v: k,
                            t: `${K.ENVS[k].name} (g=${K.ENVS[k].g})`,
                        })),
                    },
                ],
                sliders: [
                    { key: 'height', label: '釋放高度 $H$',       unit: 'm',    min: K.LIMITS.height.min, max: K.LIMITS.height.max, step: K.LIMITS.height.step, def: K.DEFAULTS.height, dec: 0 },
                    { key: 'm1',     label: '物體 1 質量 $m_1$',  unit: 'kg',   min: K.LIMITS.m1.min,     max: K.LIMITS.m1.max,     step: K.LIMITS.m1.step,     def: K.DEFAULTS.m1,     dec: 2 },
                    { key: 'm2',     label: '物體 2 質量 $m_2$',  unit: 'kg',   min: K.LIMITS.m2.min,     max: K.LIMITS.m2.max,     step: K.LIMITS.m2.step,     def: K.DEFAULTS.m2,     dec: 1 },
                    { key: 'drag',   label: '空氣阻力係數 $k$',   unit: 'kg/m', min: K.LIMITS.drag.min,   max: K.LIMITS.drag.max,   step: K.LIMITS.drag.step,   def: K.DEFAULTS.drag,   dec: 2 },
                ],
            },
            cards: [
                { id: 'cardTime', label: '時間 $t$',           unit: 's' },
                { id: 'cardV1',   label: '物體 1 速度 $v_1$',  unit: 'm/s' },
                { id: 'cardV2',   label: '物體 2 速度 $v_2$',  unit: 'm/s' },
                { id: 'cardT1',   label: '物體 1 落地 $t_1$',  unit: 's', highlight: true },
                { id: 'cardT2',   label: '物體 2 落地 $t_2$',  unit: 's' },
                { id: 'cardDt',   label: '落地時間差 $\\Delta t$', unit: 's' },
            ],
            model,
            solve: (t, panel, st) => st,
            values,
            titleText,
            draw,
            onControl,
            onFrame,
        });
    }

    init();

    return { model, values, titleText };
})();
