/**
 * 🪂 終端速度與流體阻力（寬螢幕 1280×760 明亮教科書舞台 ＋ LabScene 骨架）
 *
 * 純物理全部在 `terminal-velocity-kit.js`，本檔只負責繪圖、動畫與 UI 綁定。
 */
var TerminalVelocitySim = (function () {
    'use strict';

    const Sc = LabScene;
    const K = TerminalVelocityKit;

    const WORLD_W = 1280;
    const WORLD_H = 760;
    const TITLE_TOP = WORLD_H - 64; // 696

    const COL = {
        INK:    [15, 23, 42],
        MUTED:  [71, 85, 105],
        BORDER: [203, 213, 225],
        NAVY:   [30, 58, 95],
        GRAV:   [4, 120, 87],     // 重力：深綠
        DRAG:   [200, 50, 38],    // 阻力：朱紅 #C83226
        VEL:    [37, 99, 235],    // 速度：藍
        ACC:    [124, 58, 237],   // 加速度：紫
        CHUTE:  [234, 88, 12],    // 降落傘：橘
        SKY:    [239, 246, 255],
    };

    const FORMULA = '\\begin{aligned} F_d &= kv^2 \\\\ v_t &= \\sqrt{\\frac{mg}{k}} \\\\ a &= g - \\frac{k}{m}v^2 \\end{aligned}';
    const FORMULA_FALLBACK = 'F_d = k v²　|　v_t = √(mg/k)　|　a = g − (k/m)v²';

    const COLUMN = { x: 48, y: 46, w: 468, h: 628 };

    // 軌跡快取：只在參數變更時重算 RK4
    let cachedSig = '';
    let cachedProfile = null;

    function getProfile(panel) {
        const sig = [
            panel.m, panel.g, panel.k, panel.deployAlt, panel.chuteMult,
        ].join('|');
        if (sig !== cachedSig || !cachedProfile) {
            cachedSig = sig;
            cachedProfile = K.simulate({
                m: panel.m,
                g: panel.g,
                k: panel.k,
                deployAlt: panel.deployAlt,
                chuteMult: panel.chuteMult,
            }, 0.05);
        }
        return cachedProfile;
    }

    function model(t, panel) {
        const prof = getProfile(panel);
        const st = K.sampleAt(prof, t || 0);
        st.profile = prof;
        return st;
    }

    function fmtVt(v) {
        return Number.isFinite(v) ? v.toFixed(1) : '∞';
    }

    function values(t, panel, sol, st) {
        const s = st || model(t, panel);
        return {
            cardH:  Math.round(s.h).toString(),
            cardV:  s.v.toFixed(2),
            cardA:  s.a.toFixed(2),
            cardFg: s.fg.toFixed(0),
            cardFd: s.fd.toFixed(0),
            cardVt: fmtVt(s.vtCurrent),
        };
    }

    function titleText(t, panel, sol) {
        const s = sol || model(t, panel);
        const stage = s.landed ? '已著陸' : (s.chuteOpen ? '已開傘' : '自由落體段');
        return `${stage}｜h = ${Math.round(s.h)} m，v = ${s.v.toFixed(1)} m/s｜v_t = ${fmtVt(s.vtCurrent)} m/s，a = ${s.a.toFixed(2)} m/s²`;
    }

    function onControl(reason, panel) {
        if (reason === 'reset') {
            panel.set('m', K.DEFAULTS.m);
            panel.set('g', K.DEFAULTS.g);
            panel.set('k', K.DEFAULTS.k);
            panel.set('deployAlt', K.DEFAULTS.deployAlt);
            panel.set('chuteMult', K.DEFAULTS.chuteMult);
            cachedSig = '';
        }
    }

    function onFrame(t, panel) {
        const prof = getProfile(panel);
        if (t >= prof.tLand && !panel.paused) {
            panel.paused = true;
            const startBtn = document.getElementById('startBtn');
            if (startBtn) {
                startBtn.textContent = '開始';
                startBtn.setAttribute('aria-pressed', 'false');
                startBtn.classList.remove('is-running');
            }
        }
    }

    function drawForceArrow(p, view, wx, wy, dyWorld, col, label, labelSide) {
        if (Math.abs(dyWorld) < 6) return;
        const x1 = view.toScreenX(wx);
        const y1 = view.toScreenY(wy);
        const y2 = view.toScreenY(wy + dyWorld);
        const dir = dyWorld >= 0 ? 1 : -1;
        const head = Sc.L(view, 9, 5);
        const shaftEnd = y2 - dir * head * 0.85;
        p.push();
        Sc.strokeOn(p, col, Sc.L(view, 3.2, 1.8));
        p.strokeCap(p.SQUARE);
        if (Math.abs(y2 - y1) > head * 0.9) {
            p.line(x1, y1, x1, shaftEnd);
        }
        p.noStroke();
        p.fill(col[0], col[1], col[2]);
        p.triangle(x1, y2, x1 - head * 0.6, y2 - dir * head, x1 + head * 0.6, y2 - dir * head);
        if (label) {
            const left = labelSide === 'left';
            Sc.drawRichText(
                p, label,
                x1 + (left ? -Sc.L(view, 9) : Sc.L(view, 9)),
                (y1 + y2) / 2,
                Sc.L(view, 11.5, 8),
                left ? 'right' : 'left'
            );
        }
        p.pop();
    }

    function drawColumn(p, view, st) {
        const s = view.scale;
        const px = view.toScreenX(COLUMN.x);
        const py = view.toScreenY(COLUMN.y);
        const pw = Sc.L(view, COLUMN.w);
        const ph = Sc.L(view, COLUMN.h);

        p.push();
        p.fill(COL.SKY[0], COL.SKY[1], COL.SKY[2]);
        p.stroke(COL.BORDER[0], COL.BORDER[1], COL.BORDER[2]);
        p.strokeWeight(Sc.L(view, 1.5, 1));
        p.rect(px, py, pw, ph, 8 * s);

        p.noStroke();
        p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.textAlign(p.LEFT, p.TOP);
        p.textSize(Sc.L(view, 16, 10));
        p.textStyle(p.BOLD);
        p.text('高空跳傘與受力分析', px + Sc.L(view, 20), py + Sc.L(view, 14));

        const topY = COLUMN.y + 82;
        const botY = COLUMN.y + COLUMN.h - 46;
        const spanY = botY - topY;
        const mapY = (h) => topY + (1 - Math.max(0, Math.min(K.H0, h)) / K.H0) * spanY;

        // 地面（先畫背景，再疊高度刻度避免遮住 0 m）
        p.noStroke();
        p.fill(187, 247, 208);
        p.rect(view.toScreenX(COLUMN.x + 1), view.toScreenY(botY), Sc.L(view, COLUMN.w - 2), Sc.L(view, 45), 0, 0, 8 * s, 8 * s);
        Sc.strokeOn(p, COL.GRAV, Sc.L(view, 2.5, 1.5));
        p.line(view.toScreenX(COLUMN.x + 1), view.toScreenY(botY), view.toScreenX(COLUMN.x + COLUMN.w - 1), view.toScreenY(botY));

        // 高度尺
        const rulerX = COLUMN.x + 74;
        Sc.strokeOn(p, COL.INK, Sc.L(view, 2, 1.2));
        p.line(view.toScreenX(rulerX), view.toScreenY(topY), view.toScreenX(rulerX), view.toScreenY(botY));
        for (let hVal = 0; hVal <= K.H0; hVal += 1000) {
            const ty = view.toScreenY(mapY(hVal));
            p.stroke(148, 163, 184);
            p.strokeWeight(1.2 * s);
            p.line(view.toScreenX(rulerX - 8), ty, view.toScreenX(rulerX), ty);
            p.noStroke();
            p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
            p.textAlign(p.RIGHT, hVal === 0 ? p.BOTTOM : p.CENTER);
            p.textSize(Sc.L(view, 11.5, 8));
            p.text(`${hVal} m`, view.toScreenX(rulerX - 12), hVal === 0 ? ty - 3 * s : ty);
        }

        // 開傘高度虛線
        if (st.deployAlt > 0 && st.k > 1e-12) {
            const dy = view.toScreenY(mapY(st.deployAlt));
            p.stroke(COL.CHUTE[0], COL.CHUTE[1], COL.CHUTE[2], 180);
            p.strokeWeight(1.6 * s);
            p.drawingContext.setLineDash([6 * s, 5 * s]);
            p.line(view.toScreenX(rulerX + 4), dy, view.toScreenX(COLUMN.x + COLUMN.w - 28), dy);
            p.drawingContext.setLineDash([]);
            Sc.badge(
                p, view,
                view.toScreenX(COLUMN.x + COLUMN.w - 102),
                dy - Sc.L(view, 14),
                `開傘高度 ${st.deployAlt} m`,
                { size: 11, col: COL.CHUTE, min: 7.5 }
            );
        }

        // 跳傘員位置
        const diverX = COLUMN.x + 258;
        const diverY = mapY(st.h);
        const sx = view.toScreenX(diverX);
        const sy = view.toScreenY(diverY);

        // 降落傘（已開傘時）
        if (st.chuteOpen) {
            p.stroke(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
            p.strokeWeight(1.4 * s);
            p.line(sx - 28 * s, sy - 34 * s, sx, sy - 8 * s);
            p.line(sx + 28 * s, sy - 34 * s, sx, sy - 8 * s);
            p.line(sx, sy - 36 * s, sx, sy - 8 * s);

            p.noStroke();
            p.fill(COL.CHUTE[0], COL.CHUTE[1], COL.CHUTE[2]);
            p.arc(sx, sy - 34 * s, 64 * s, 44 * s, p.PI, 0, p.CHORD);
        }

        // 跳傘員圖示
        p.noStroke();
        p.fill(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.ellipse(sx, sy - 10 * s, 11 * s, 11 * s);
        Sc.strokeOn(p, COL.NAVY, 3.2 * s);
        p.line(sx, sy - 4 * s, sx, sy + 10 * s);
        p.line(sx, sy - 1 * s, sx - 12 * s, sy - 5 * s);
        p.line(sx, sy - 1 * s, sx + 12 * s, sy - 5 * s);
        p.line(sx, sy + 10 * s, sx - 8 * s, sy + 20 * s);
        p.line(sx, sy + 10 * s, sx + 8 * s, sy + 20 * s);

        // 受力箭頭（向下 mg、向上 F_d）
        const forceScale = 76 / Math.max(100, st.fg);
        const lenG = Math.min(95, st.fg * forceScale);
        const lenD = Math.min(115, st.fd * forceScale);

        drawForceArrow(p, view, diverX + 36, diverY + 4, lenG, COL.GRAV, `mg=${st.fg.toFixed(0)}N`, 'right');
        drawForceArrow(p, view, diverX - 36, diverY - 4, -lenD, COL.DRAG, `F_d=${st.fd.toFixed(0)}N`, 'left');

        // 力平衡徽章
        const nearEq = st.k > 1e-12 && !st.landed && Math.abs(st.a) < 0.35;
        const eqText = st.k <= 1e-12
            ? '無阻力：自由加速'
            : (nearEq ? '接近力平衡（a ≈ 0）' : (st.a < 0 ? '阻力 > 重力（減速）' : '重力 > 阻力（加速）'));
        Sc.badge(
            p, view,
            view.toScreenX(COLUMN.x + COLUMN.w - 118),
            view.toScreenY(COLUMN.y + 26),
            eqText,
            { size: 11.5, col: nearEq ? COL.GRAV : (st.a < 0 ? COL.DRAG : COL.NAVY), min: 8 }
        );

        p.pop();
    }

    function drawCharts(p, view, st) {
        const s = view.scale;
        const prof = st.profile;
        const tMax = Math.max(10, Math.ceil(prof.tLand / 10) * 10);

        // 降采樣提升繪圖流暢度
        const stride = Math.max(1, Math.floor(prof.pts.length / 180));
        const vPtsAll = [], aPtsAll = [];
        for (let i = 0; i < prof.pts.length; i += stride) {
            const pt = prof.pts[i];
            vPtsAll.push({ x: pt.t, y: pt.v });
            aPtsAll.push({ x: pt.t, y: pt.a });
        }
        const lastPt = prof.pts[prof.pts.length - 1];
        if (vPtsAll[vPtsAll.length - 1].x < lastPt.t) {
            vPtsAll.push({ x: lastPt.t, y: lastPt.v });
            aPtsAll.push({ x: lastPt.t, y: lastPt.a });
        }

        let vMaxData = 10;
        let aMinData = 0, aMaxData = st.g;
        for (const pt of vPtsAll) if (pt.y > vMaxData) vMaxData = pt.y;
        for (const pt of aPtsAll) {
            if (pt.y < aMinData) aMinData = pt.y;
            if (pt.y > aMaxData) aMaxData = pt.y;
        }
        if (Number.isFinite(prof.vt1)) vMaxData = Math.max(vMaxData, prof.vt1 * 1.12);
        const vMaxPlot = Math.ceil(vMaxData / 10) * 10;
        const aMinPlot = Math.floor(Math.min(-2, aMinData - 1) / 5) * 5;
        const aMaxPlot = Math.ceil((aMaxData + 2) / 5) * 5;

        // 圖卡外框
        for (const by of [46, 370]) {
            p.push();
            p.fill(255);
            p.stroke(COL.BORDER[0], COL.BORDER[1], COL.BORDER[2]);
            p.strokeWeight(Sc.L(view, 1.5, 1));
            p.rect(view.toScreenX(544), view.toScreenY(by), Sc.L(view, 688), Sc.L(view, 304), 8 * s);
            p.pop();
        }

        const vLines = [];
        if (Number.isFinite(prof.vt1)) {
            vLines.push({ from: { x: 0, y: prof.vt1 }, to: { x: tMax, y: prof.vt1 }, col: [148, 163, 184], dash: true });
        }
        if (prof.deployAlt > 0 && Number.isFinite(prof.vt2) && prof.vt2 !== prof.vt1) {
            vLines.push({ from: { x: 0, y: prof.vt2 }, to: { x: tMax, y: prof.vt2 }, col: COL.CHUTE, dash: true });
        }

        Sc.drawGraph(p, view, {
            x: 612, y: 110, w: 592, h: 186,
            xMin: 0, xMax: tMax, yMin: 0, yMax: vMaxPlot,
            xTicks: 5, yTicks: 4,
            title: '速度–時間圖（v–t）虛線 = 終端速度 v_t',
            xLabel: 't', xUnit: 's',
            yLabel: 'v', yUnit: 'm/s',
            lines: vLines,
            series: [
                { pts: vPtsAll, col: [186, 208, 245], r: 0, join: true },
                { pts: vPtsAll.filter(q => q.x <= st.t + 1e-6), col: COL.VEL, r: 0, join: true },
            ],
            marker: { x: st.t, y: st.v, col: COL.VEL },
        });

        Sc.drawGraph(p, view, {
            x: 612, y: 434, w: 592, h: 186,
            xMin: 0, xMax: tMax, yMin: aMinPlot, yMax: aMaxPlot,
            xTicks: 5, yTicks: 4,
            title: '加速度–時間圖（a–t）開傘瞬間負加速度尖峰',
            xLabel: 't', xUnit: 's',
            yLabel: 'a', yUnit: 'm/s²',
            lines: [
                { from: { x: 0, y: 0 }, to: { x: tMax, y: 0 }, col: [148, 163, 184], dash: true },
            ],
            series: [
                { pts: aPtsAll, col: [216, 198, 245], r: 0, join: true },
                { pts: aPtsAll.filter(q => q.x <= st.t + 1e-6), col: COL.ACC, r: 0, join: true },
            ],
            marker: { x: st.t, y: st.a, col: COL.ACC },
        });
    }

    function draw(p, view, t, panel, sol) {
        const st = sol || model(t, panel);
        drawColumn(p, view, st);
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
                sliders: [
                    { key: 'm',         label: '質量 $m$',           unit: 'kg',   min: K.LIMITS.m.min,         max: K.LIMITS.m.max,         step: K.LIMITS.m.step,         def: K.DEFAULTS.m,         dec: 0 },
                    { key: 'g',         label: '重力加速度 $g$',     unit: 'm/s²', min: K.LIMITS.g.min,         max: K.LIMITS.g.max,         step: K.LIMITS.g.step,         def: K.DEFAULTS.g,         dec: 1 },
                    { key: 'k',         label: '阻力係數 $k$',       unit: 'kg/m', min: K.LIMITS.k.min,         max: K.LIMITS.k.max,         step: K.LIMITS.k.step,         def: K.DEFAULTS.k,         dec: 2 },
                    { key: 'deployAlt', label: '開傘高度（0=不開）', unit: 'm',    min: K.LIMITS.deployAlt.min, max: K.LIMITS.deployAlt.max, step: K.LIMITS.deployAlt.step, def: K.DEFAULTS.deployAlt, dec: 0 },
                ],
                selects: [
                    {
                        key: 'chuteMult',
                        label: '降落傘阻力倍率',
                        def: K.DEFAULTS.chuteMult,
                        options: Object.keys(K.CHUTE_MULTS).map(k => ({ v: k, t: K.CHUTE_MULTS[k].label })),
                    },
                ],
            },
            cards: [
                { id: 'cardH',  label: '高度 $h$',          unit: 'm' },
                { id: 'cardV',  label: '速度 $v$',          unit: 'm/s', highlight: true },
                { id: 'cardA',  label: '加速度 $a$',        unit: 'm/s²' },
                { id: 'cardFg', label: '重力 $mg$',         unit: 'N' },
                { id: 'cardFd', label: '阻力 $F_d$',        unit: 'N' },
                { id: 'cardVt', label: '終端速度 $v_t$',    unit: 'm/s' },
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
