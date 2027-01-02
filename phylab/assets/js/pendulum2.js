/**
 * 🔮 單擺運動實驗（Lab Shell ＋ LabScene ＋ p5.js instance mode）
 *
 * 純物理與積分全部在 `pendulum-kit.js`（無 DOM，Node 可載入），
 * 本檔只負責狀態生命週期、圖表歷史與明亮教科書視覺繪圖。
 */
var PendulumExperiment = (function () {
    'use strict';

    const Sc = LabScene;
    const Pk = PendulumKit;
    const LMT = Pk.LIMITS;

    const WORLD_W = 1280;
    const WORLD_H = 760;
    const TITLE_TOP = WORLD_H - 64; // 696

    // 幾何版面（世界座標）
    const STAGE = { x: 24, y: 22, w: 668, h: 650 };
    const PIVOT = { x: STAGE.x + STAGE.w / 2, y: 126 }; // (358, 126)
    const MAX_L = LMT.L.max; // 4.0 m
    const ROD_SCALE = 76;    // 世界單位 / m（4 m → 304，358 ± 304 = 54 .. 662）
    const BOB_R = 19;

    const PLOT_X = 762;
    const PLOT_W = 490;
    const TIME_PLOT = { x: PLOT_X, y: 66, w: PLOT_W, h: 152 };
    const PHASE_PLOT = { x: PLOT_X, y: 298, w: PLOT_W, h: 186 };
    const ENERGY_CARD = { x: 706, y: 540, w: 550, h: 132 };

    const COL = {
        INK:      [15, 23, 42],
        MUTED:    [71, 85, 105],
        SUBTLE:   [148, 163, 184],
        BORDER:   [203, 213, 225],
        GRID:     [226, 232, 240],
        PANEL:    [248, 250, 252],
        NAVY:     [30, 58, 95],
        BLUE:     [37, 99, 235],
        AMBER:    [217, 119, 6],
        AMBER_HI: [245, 158, 11],
        RED:      [220, 38, 38],
        PURPLE:   [124, 58, 237],
        GREEN:    [5, 150, 105],
        SLATE:    [100, 116, 139],
    };

    const FORMULA = '\\begin{aligned} \\ddot{\\theta} + \\frac{g}{L}\\sin\\theta &= -b\\dot{\\theta} \\\\ T_0 &= 2\\pi\\sqrt{\\frac{L}{g}} \\end{aligned}';
    const FORMULA_FALLBACK = 'θ̈ + (g/L)sinθ = −bθ̇　|　T₀ = 2π√(L/g)';

    // 模擬與軌跡歷史狀態
    let sim = null;
    let lastSimTime = 0;
    let trail = [];
    let angleHist = [];
    let phaseHist = [];
    let lastOverlay = 'both';
    const MAX_TRAIL = 160;
    const MAX_PHASE = 420;
    const TIME_WINDOW = 10.0;

    function paramsFromPanel(panel) {
        return {
            L: panel ? panel.L : LMT.L.def,
            g: panel ? panel.g : LMT.g.def,
            theta0Deg: panel ? panel.theta0Deg : LMT.theta0Deg.def,
            damping: panel ? panel.damping : LMT.damping.def,
        };
    }

    function resetSim(panel) {
        const params = paramsFromPanel(panel);
        sim = Pk.createState(params);
        lastSimTime = 0;
        const rodPx = params.L * ROD_SCALE;
        const bob = Pk.bobPosition(PIVOT.x, PIVOT.y, rodPx, sim.theta);
        trail = [{ x: bob.x, y: bob.y }];
        angleHist = [{ t: 0, y: sim.theta * Pk.RAD2DEG }];
        phaseHist = [{ x: sim.theta * Pk.RAD2DEG, y: sim.omega }];
    }

    function overlayFlags(overlay) {
        const mode = overlay || 'both';
        return {
            forces: mode === 'both' || mode === 'forces',
            compare: mode === 'both' || mode === 'compare',
        };
    }

    function onFrame(t, panel) {
        if (!sim) resetSim(panel);
        const dt = t - lastSimTime;
        lastSimTime = t;
        if (dt <= 0) return;

        Pk.advance(sim, Math.min(dt, 0.1));

        const rodPx = sim.params.L * ROD_SCALE;
        const bob = Pk.bobPosition(PIVOT.x, PIVOT.y, rodPx, sim.theta);
        trail.push({ x: bob.x, y: bob.y });
        if (trail.length > MAX_TRAIL) trail.shift();

        const deg = sim.theta * Pk.RAD2DEG;
        angleHist.push({ t: sim.t, y: deg });
        const tCut = sim.t - TIME_WINDOW - 0.5;
        while (angleHist.length > 2 && angleHist[0].t < tCut) angleHist.shift();

        phaseHist.push({ x: deg, y: sim.omega });
        if (phaseHist.length > MAX_PHASE) phaseHist.shift();
    }

    function model(t, panel) {
        const params = paramsFromPanel(panel);
        if (!sim) resetSim(panel);
        const st = Pk.snapshot(params, sim);
        st.overlay = panel ? (panel.overlay || lastOverlay) : lastOverlay;
        lastOverlay = st.overlay;
        return st;
    }

    function values(t, panel, sol, st) {
        const s = st || model(t, panel);
        return {
            cardAngle:       s.thetaDeg.toFixed(1),
            cardOmega:       s.omega.toFixed(3),
            cardPeriod:      s.measuredPeriod !== null ? s.measuredPeriod.toFixed(3) : '—',
            cardT0:          s.T0.toFixed(3),
            cardTExact:      s.Texact.toFixed(3),
            cardTime:        s.t.toFixed(2),
            cardEnergy:      s.energy.total.toFixed(2),
        };
    }

    function titleText(t, panel, sol) {
        const st = sol || model(t, panel);
        const pct = ((st.Texact / st.T0 - 1) * 100);
        if (st.measuredPeriod !== null) {
            return `T_量 = ${st.measuredPeriod.toFixed(3)} s　｜　T_0 = ${st.T0.toFixed(3)} s　｜　T_精 = ${st.Texact.toFixed(3)} s（+${pct.toFixed(1)}%）`;
        }
        return `θ_0 = ${st.params.theta0Deg.toFixed(0)}°　｜　T_0 = ${st.T0.toFixed(3)} s　｜　T_精 = ${st.Texact.toFixed(3)} s（+${pct.toFixed(1)}%）`;
    }

    // ----------------------------------------------------------------------
    // 繪圖小工具（世界座標 → 螢幕座標）
    // ----------------------------------------------------------------------
    function Sx(view, wx) { return view.toScreenX(wx); }
    function Sy(view, wy) { return view.toScreenY(wy); }
    function Sl(view, n, min) { return view.len(n, min); }

    function drawCardBox(p, view, box) {
        p.push();
        p.fill(255, 255, 255, 245);
        Sc.strokeOn(p, COL.BORDER, Sl(view, 1.4, 1));
        p.rect(Sx(view, box.x), Sy(view, box.y), Sl(view, box.w), Sl(view, box.h), Sl(view, 10, 4));
        p.pop();
    }

    function drawArrowW(p, view, x1, y1, x2, y2, col, o) {
        o = o || {};
        const sx1 = Sx(view, x1), sy1 = Sy(view, y1);
        const sx2 = Sx(view, x2), sy2 = Sy(view, y2);
        const dx = sx2 - sx1, dy = sy2 - sy1;
        const len = Math.hypot(dx, dy);
        if (len < 5) return;

        const ctx = p.drawingContext;
        const headLen = Sl(view, 11, 6);
        const ang = Math.atan2(dy, dx);

        p.push();
        Sc.strokeOn(p, col, Sl(view, o.weight || 2.8, 1.6));
        if (o.dashed && ctx.setLineDash) ctx.setLineDash([Sl(view, 6, 3), Sl(view, 5, 2.5)]);
        p.line(sx1, sy1, sx2, sy2);
        if (o.dashed && ctx.setLineDash) ctx.setLineDash([]);

        p.noStroke();
        p.fill(col[0], col[1], col[2]);
        p.beginShape();
        p.vertex(sx2, sy2);
        p.vertex(sx2 - headLen * Math.cos(ang - 0.42), sy2 - headLen * Math.sin(ang - 0.42));
        p.vertex(sx2 - headLen * Math.cos(ang + 0.42), sy2 - headLen * Math.sin(ang + 0.42));
        p.endShape(p.CLOSE);
        p.pop();

        if (o.label) {
            const ox = o.lx !== undefined ? o.lx : 0;
            const oy = o.ly !== undefined ? o.ly : 0;
            const lx = Math.max(STAGE.x + 48, Math.min(STAGE.x + STAGE.w - 48, x2 + ox));
            const ly = Math.max(STAGE.y + 42, Math.min(STAGE.y + STAGE.h - 28, y2 + oy));
            Sc.badge(p, view, Sx(view, lx), Sy(view, ly), o.label, {
                size: 13, min: 9, col,
            });
        }
    }

    // ----------------------------------------------------------------------
    // 左側單擺舞台
    // ----------------------------------------------------------------------
    function drawPendulumStage(p, view, st, flags) {
        drawCardBox(p, view, STAGE);

        const ctx = p.drawingContext;
        const rodPx = st.params.L * ROD_SCALE;
        const bob = Pk.bobPosition(PIVOT.x, PIVOT.y, rodPx, st.theta);

        // 標題
        p.push();
        p.noStroke();
        p.fill(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(Sl(view, 15, 10));
        p.textAlign(p.LEFT, p.TOP);
        p.text('單擺裝置與受力分解', Sx(view, STAGE.x + 18), Sy(view, STAGE.y + 14));

        // 阻尼狀態小徽章
        p.textAlign(p.RIGHT, p.TOP);
        p.textStyle(p.NORMAL);
        p.textSize(Sl(view, 12.5, 9));
        const dampTxt = st.params.damping > 0
            ? `阻尼 b = ${st.params.damping.toFixed(2)} s⁻¹`
            : '無阻尼（機械能守恆）';
        p.fill(st.params.damping > 0 ? COL.RED[0] : COL.GREEN[0],
               st.params.damping > 0 ? COL.RED[1] : COL.GREEN[1],
               st.params.damping > 0 ? COL.RED[2] : COL.GREEN[2]);
        p.text(dampTxt, Sx(view, STAGE.x + STAGE.w - 18), Sy(view, STAGE.y + 16));
        p.pop();

        // 淡色格線（每 1 m 刻度感）
        p.push();
        Sc.strokeOn(p, [241, 245, 249], Sl(view, 1, 0.7));
        for (let xm = -4; xm <= 4; xm++) {
            const gx = PIVOT.x + xm * ROD_SCALE;
            if (gx > STAGE.x + 12 && gx < STAGE.x + STAGE.w - 12) {
                p.line(Sx(view, gx), Sy(view, PIVOT.y), Sx(view, gx), Sy(view, STAGE.y + STAGE.h - 86));
            }
        }
        for (let ym = 0; ym <= 5; ym++) {
            const gy = PIVOT.y + ym * ROD_SCALE;
            if (gy < STAGE.y + STAGE.h - 86) {
                p.line(Sx(view, STAGE.x + 16), Sy(view, gy), Sx(view, STAGE.x + STAGE.w - 16), Sy(view, gy));
            }
        }
        p.pop();

        // 鉛直量角器參考弧（半徑 1 m 或擺長較小時縮小）
        const arcR = Math.min(82, Math.max(52, rodPx * 0.62));
        p.push();
        p.noFill();
        Sc.strokeOn(p, COL.BORDER, Sl(view, 1.3, 1));
        if (ctx.setLineDash) ctx.setLineDash([Sl(view, 4, 2), Sl(view, 4, 2)]);
        p.arc(Sx(view, PIVOT.x), Sy(view, PIVOT.y), Sl(view, arcR * 2), Sl(view, arcR * 2), 0, Math.PI);
        if (ctx.setLineDash) ctx.setLineDash([]);

        // 鉛直平衡參考線
        Sc.strokeOn(p, COL.SUBTLE, Sl(view, 1.5, 1));
        if (ctx.setLineDash) ctx.setLineDash([Sl(view, 7, 3.5), Sl(view, 5, 2.5)]);
        p.line(Sx(view, PIVOT.x), Sy(view, PIVOT.y),
               Sx(view, PIVOT.x), Sy(view, Math.min(STAGE.y + STAGE.h - 90, PIVOT.y + rodPx + 38)));
        if (ctx.setLineDash) ctx.setLineDash([]);
        p.pop();

        // 擺動軌跡（淡藍）
        if (trail.length > 1) {
            p.push();
            p.noFill();
            for (let i = 1; i < trail.length; i++) {
                const alpha = (i / trail.length) * 120;
                p.stroke(COL.BLUE[0], COL.BLUE[1], COL.BLUE[2], alpha);
                p.strokeWeight(Sl(view, 2.4, 1.2));
                p.line(Sx(view, trail[i - 1].x), Sy(view, trail[i - 1].y),
                       Sx(view, trail[i].x), Sy(view, trail[i].y));
            }
            p.pop();
        }

        // 當前擺角弧與數值
        if (Math.abs(st.theta) > 0.025) {
            const sAng = Math.PI / 2;
            const eAng = Math.PI / 2 - st.theta;
            p.push();
            p.noFill();
            Sc.strokeOn(p, COL.BLUE, Sl(view, 2.2, 1.3));
            p.arc(Sx(view, PIVOT.x), Sy(view, PIVOT.y),
                  Sl(view, arcR * 1.15), Sl(view, arcR * 1.15),
                  Math.min(sAng, eAng), Math.max(sAng, eAng));
            const mid = (sAng + eAng) / 2;
            const lr = arcR * 0.575 + 22;
            p.noStroke();
            p.fill(COL.BLUE[0], COL.BLUE[1], COL.BLUE[2]);
            p.textFont('IBM Plex Mono');
            p.textStyle(p.BOLD);
            p.textSize(Sl(view, 13, 9));
            p.textAlign(p.CENTER, p.CENTER);
            p.text(`${st.thetaDeg.toFixed(1)}°`,
                   Sx(view, PIVOT.x + lr * Math.cos(mid)),
                   Sy(view, PIVOT.y + lr * Math.sin(mid)));
            p.pop();
        }

        // 固定橫樑與懸點
        p.push();
        const beamW = 190, beamH = 16;
        p.fill(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.noStroke();
        p.rect(Sx(view, PIVOT.x - beamW / 2), Sy(view, PIVOT.y - beamH),
               Sl(view, beamW), Sl(view, beamH), Sl(view, 4, 2));
        // 斜線剖面提示固定牆面
        Sc.strokeOn(p, [148, 163, 184], Sl(view, 1.3, 0.8));
        for (let hx = -beamW / 2 + 10; hx < beamW / 2; hx += 18) {
            p.line(Sx(view, PIVOT.x + hx), Sy(view, PIVOT.y - beamH),
                   Sx(view, PIVOT.x + hx + 10), Sy(view, PIVOT.y - beamH - 12));
        }
        p.pop();

        // 小角度近似虛影單擺（琥珀色虛線）
        if (flags.compare) {
            const linBob = Pk.bobPosition(PIVOT.x, PIVOT.y, rodPx, st.smallAngle.theta);
            p.push();
            p.stroke(COL.AMBER_HI[0], COL.AMBER_HI[1], COL.AMBER_HI[2], 175);
            p.strokeWeight(Sl(view, 2.2, 1.2));
            if (ctx.setLineDash) ctx.setLineDash([Sl(view, 6, 3), Sl(view, 4, 2)]);
            p.line(Sx(view, PIVOT.x), Sy(view, PIVOT.y), Sx(view, linBob.x), Sy(view, linBob.y));
            if (ctx.setLineDash) ctx.setLineDash([]);
            p.fill(COL.AMBER_HI[0], COL.AMBER_HI[1], COL.AMBER_HI[2], 70);
            p.stroke(COL.AMBER[0], COL.AMBER[1], COL.AMBER[2], 190);
            p.strokeWeight(Sl(view, 2, 1.2));
            p.ellipse(Sx(view, linBob.x), Sy(view, linBob.y), Sl(view, BOB_R * 2), Sl(view, BOB_R * 2));
            p.pop();
        }

        // 精確單擺擺線與擺球
        p.push();
        Sc.strokeOn(p, [51, 65, 85], Sl(view, 3.0, 1.8));
        p.line(Sx(view, PIVOT.x), Sy(view, PIVOT.y), Sx(view, bob.x), Sy(view, bob.y));

        // 懸點銷釘
        p.fill(255);
        Sc.strokeOn(p, COL.NAVY, Sl(view, 2.5, 1.4));
        p.ellipse(Sx(view, PIVOT.x), Sy(view, PIVOT.y), Sl(view, 12), Sl(view, 12));

        // 擺球陰影與立體漸層
        const bx = Sx(view, bob.x), by = Sy(view, bob.y), br = Sl(view, BOB_R, 9);
        ctx.save();
        const grad = ctx.createRadialGradient(bx - br * 0.32, by - br * 0.35, br * 0.12, bx, by, br);
        grad.addColorStop(0, '#60a5fa');
        grad.addColorStop(0.6, '#2563eb');
        grad.addColorStop(1, '#1e3a8a');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Sl(view, 1.8, 1);
        ctx.stroke();
        ctx.restore();
        p.pop();

        // 擺長標註（放在擺線靠上方外側，避免與張力 T 標籤重疊）
        const lblX = PIVOT.x + (bob.x - PIVOT.x) * 0.26;
        const lblY = PIVOT.y + (bob.y - PIVOT.y) * 0.26;
        const side = st.theta >= 0 ? 1 : -1;
        p.push();
        p.noStroke();
        p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
        p.textFont('IBM Plex Mono');
        p.textStyle(p.BOLD);
        p.textSize(Sl(view, 12, 8.5));
        p.textAlign(side > 0 ? p.LEFT : p.RIGHT, p.CENTER);
        p.text(`L = ${st.params.L.toFixed(1)} m`,
               Sx(view, lblX + side * 16 * Math.cos(st.theta)),
               Sy(view, lblY - side * 16 * Math.sin(st.theta)));
        p.pop();

        // 力分解向量箭頭（m = 1 kg，單位 N/kg = m/s²）
        if (flags.forces) {
            const f = st.forces;
            // 自動縮放比例使各種 g 與 L 下箭頭皆清楚且不衝出舞台
            const refMax = Math.max(st.params.g * 1.4, Math.abs(f.T), 8);
            const fScale = Math.min(8.2, 112 / refMax);

            const drawVec = (vec, col, opts) => {
                drawArrowW(p, view, bob.x, bob.y, bob.x + vec.x * fScale, bob.y + vec.y * fScale, col, opts);
            };

            // 重力分解虛線輔助（從 mg 分量端點連回 mg 端點，組成矩形）
            const mgEnd = { x: bob.x + f.mgVec.x * fScale, y: bob.y + f.mgVec.y * fScale };
            const ftEnd = { x: bob.x + f.ftVec.x * fScale, y: bob.y + f.ftVec.y * fScale };
            const frEnd = { x: bob.x + f.frVec.x * fScale, y: bob.y + f.frVec.y * fScale };
            if (Math.hypot(f.ftVec.x, f.ftVec.y) * fScale > 8) {
                p.push();
                Sc.strokeOn(p, [148, 163, 184], Sl(view, 1.2, 0.8));
                if (ctx.setLineDash) ctx.setLineDash([Sl(view, 4, 2), Sl(view, 4, 2)]);
                p.line(Sx(view, ftEnd.x), Sy(view, ftEnd.y), Sx(view, mgEnd.x), Sy(view, mgEnd.y));
                p.line(Sx(view, frEnd.x), Sy(view, frEnd.y), Sx(view, mgEnd.x), Sy(view, mgEnd.y));
                if (ctx.setLineDash) ctx.setLineDash([]);
                p.pop();
            }

            // mg（鉛直向下）
            drawVec(f.mgVec, COL.SLATE, {
                dashed: true, weight: 2.4,
                label: 'mg', lx: 0, ly: 20,
            });
            // mg cos θ（沿徑向外側）
            if (Math.hypot(f.frVec.x, f.frVec.y) * fScale > 10) {
                drawVec(f.frVec, COL.PURPLE, {
                    weight: 2.8,
                    label: 'mg cosθ',
                    lx: st.theta >= 0 ? 34 : -34, ly: 16,
                });
            }
            // mg sin θ（沿切向回復）
            if (Math.hypot(f.ftVec.x, f.ftVec.y) * fScale > 10) {
                drawVec(f.ftVec, COL.RED, {
                    weight: 3.1,
                    label: 'mg sinθ',
                    lx: st.theta >= 0 ? -36 : 36, ly: -14,
                });
            }
            // 張力 T（沿擺線指向懸點；標籤擺在外側，避開擺角數字）
            if (Math.hypot(f.tensionVec.x, f.tensionVec.y) * fScale > 10) {
                drawVec(f.tensionVec, COL.GREEN, {
                    weight: 2.8,
                    label: 'T',
                    lx: side * 26, ly: 6,
                });
            }
        }

        // 底部圖例與比例尺條
        const footY = STAGE.y + STAGE.h - 62;
        p.push();
        p.fill(COL.PANEL[0], COL.PANEL[1], COL.PANEL[2]);
        Sc.strokeOn(p, COL.GRID, Sl(view, 1.2, 0.8));
        p.rect(Sx(view, STAGE.x + 16), Sy(view, footY),
               Sl(view, STAGE.w - 32), Sl(view, 48), Sl(view, 8, 3));

        // 比例尺 1 m
        const sbX = STAGE.x + 34, sbY = footY + 24;
        Sc.strokeOn(p, COL.NAVY, Sl(view, 2.2, 1.2));
        p.line(Sx(view, sbX), Sy(view, sbY), Sx(view, sbX + ROD_SCALE), Sy(view, sbY));
        p.line(Sx(view, sbX), Sy(view, sbY - 5), Sx(view, sbX), Sy(view, sbY + 5));
        p.line(Sx(view, sbX + ROD_SCALE), Sy(view, sbY - 5), Sx(view, sbX + ROD_SCALE), Sy(view, sbY + 5));
        p.noStroke();
        p.fill(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.textFont('IBM Plex Mono');
        p.textStyle(p.BOLD);
        p.textSize(Sl(view, 11.5, 8.5));
        p.textAlign(p.CENTER, p.BOTTOM);
        p.text('1.0 m', Sx(view, sbX + ROD_SCALE / 2), Sy(view, sbY - 6));

        // 顏色圖例
        const lgX = STAGE.x + 150;
        const items = [
            { col: COL.BLUE, txt: '數值解（精確）', dashed: false },
            { col: COL.AMBER_HI, txt: '小角度近似', dashed: true },
        ];
        let cx = lgX;
        p.textFont('Noto Sans TC');
        p.textSize(Sl(view, 12, 8.5));
        p.textAlign(p.LEFT, p.CENTER);
        for (const it of items) {
            Sc.strokeOn(p, it.col, Sl(view, 2.6, 1.5));
            if (it.dashed && ctx.setLineDash) ctx.setLineDash([Sl(view, 5, 2.5), Sl(view, 3, 1.5)]);
            p.line(Sx(view, cx), Sy(view, sbY), Sx(view, cx + 24), Sy(view, sbY));
            if (it.dashed && ctx.setLineDash) ctx.setLineDash([]);
            p.noStroke();
            p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
            p.text(it.txt, Sx(view, cx + 30), Sy(view, sbY));
            cx += 136;
        }

        // 右下小提示：力分解單位
        p.textAlign(p.RIGHT, p.CENTER);
        p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
        p.textSize(Sl(view, 11.5, 8));
        p.text(`T = ${st.forces.T.toFixed(1)} N/kg`, Sx(view, STAGE.x + STAGE.w - 30), Sy(view, sbY));
        p.pop();
    }

    // ----------------------------------------------------------------------
    // 右側三張圖表（θ–t、相空間 θ–ω、能量長條圖）
    // ----------------------------------------------------------------------
    function drawPlot(p, view, box, o) {
        const px = Sx(view, box.x), py = Sy(view, box.y);
        const pw = Sl(view, box.w), ph = Sl(view, box.h);
        const X = v => px + ((v - o.xMin) / (o.xMax - o.xMin)) * pw;
        const Y = v => py + ph - ((v - o.yMin) / (o.yMax - o.yMin)) * ph;
        const ctx = p.drawingContext;

        // 外框底
        const padL = Sl(view, 56, 30), padR = Sl(view, 16, 8);
        const padT = Sl(view, 40, 22), padB = Sl(view, 40, 22);
        p.push();
        p.fill(255, 255, 255, 245);
        Sc.strokeOn(p, COL.BORDER, Sl(view, 1.4, 1));
        p.rect(px - padL, py - padT, pw + padL + padR, ph + padT + padB, Sl(view, 10, 4));

        // 標題
        p.noStroke();
        p.fill(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(Sl(view, 14, 9.5));
        p.textAlign(p.LEFT, p.CENTER);
        p.text(o.title, px - padL + Sl(view, 14, 7), py - padT * 0.5);

        if (o.legendRight) {
            p.textFont('IBM Plex Mono');
            p.textStyle(p.NORMAL);
            p.textSize(Sl(view, 11, 8));
            p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
            p.textAlign(p.RIGHT, p.CENTER);
            p.text(o.legendRight, px + pw + padR - Sl(view, 12, 6), py - padT * 0.5);
        }

        // 繪圖區底與格線
        p.fill(252, 253, 255);
        p.noStroke();
        p.rect(px, py, pw, ph);

        const nx = o.xTicks || 4, ny = o.yTicks || 4;
        Sc.strokeOn(p, COL.GRID, Sl(view, 1, 0.7));
        for (let i = 0; i <= nx; i++) {
            const gx = px + (pw * i) / nx;
            p.line(gx, py, gx, py + ph);
        }
        for (let i = 0; i <= ny; i++) {
            const gy = py + (ph * i) / ny;
            p.line(px, gy, px + pw, gy);
        }

        // 零線加粗
        if (o.yMin < 0 && o.yMax > 0) {
            Sc.strokeOn(p, COL.SUBTLE, Sl(view, 1.3, 0.9));
            p.line(px, Y(0), px + pw, Y(0));
        }
        if (o.xMin < 0 && o.xMax > 0) {
            Sc.strokeOn(p, COL.SUBTLE, Sl(view, 1.3, 0.9));
            p.line(X(0), py, X(0), py + ph);
        }

        // 外框
        p.noFill();
        Sc.strokeOn(p, COL.INK, Sl(view, 1.4, 1));
        p.rect(px, py, pw, ph);

        // 刻度數字
        p.noStroke();
        p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
        p.textFont('IBM Plex Mono');
        p.textStyle(p.NORMAL);
        p.textSize(Sl(view, 11, 8));
        for (let i = 0; i <= nx; i++) {
            const v = o.xMin + ((o.xMax - o.xMin) * i) / nx;
            p.textAlign(p.CENTER, p.TOP);
            p.text(Sc.trim(v), px + (pw * i) / nx, py + ph + Sl(view, 4, 2));
        }
        for (let i = 0; i <= ny; i++) {
            const v = o.yMin + ((o.yMax - o.yMin) * i) / ny;
            p.textAlign(p.RIGHT, p.CENTER);
            p.text(Sc.trim(v), px - Sl(view, 6, 3), py + ph - (ph * i) / ny);
        }

        // 軸標題
        p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(Sl(view, 11.5, 8));
        p.textAlign(p.CENTER, p.TOP);
        p.text(o.xLabel, px + pw / 2, py + ph + Sl(view, 19, 11));

        p.push();
        p.translate(px - Sl(view, 42, 24), py + ph / 2);
        p.rotate(-Math.PI / 2);
        p.textAlign(p.CENTER, p.BOTTOM);
        p.text(o.yLabel, 0, 0);
        p.pop();

        // 裁切並畫曲線
        ctx.save();
        ctx.beginPath();
        ctx.rect(px, py, pw, ph);
        ctx.clip();

        for (const curve of (o.curves || [])) {
            if (!curve.pts || curve.pts.length < 2) continue;
            p.noFill();
            Sc.strokeOn(p, curve.col, Sl(view, curve.weight || 2.3, 1.3));
            if (curve.dashed && ctx.setLineDash) ctx.setLineDash([Sl(view, 6, 3), Sl(view, 4, 2)]);
            p.beginShape();
            for (const q of curve.pts) p.vertex(X(q.x), Y(q.y));
            p.endShape();
            if (curve.dashed && ctx.setLineDash) ctx.setLineDash([]);
        }

        for (const m of (o.markers || [])) {
            p.fill(m.col[0], m.col[1], m.col[2]);
            p.stroke(255);
            p.strokeWeight(Sl(view, 2, 1.2));
            p.ellipse(X(m.x), Y(m.y), Sl(view, m.d || 11, 6), Sl(view, m.d || 11, 6));
        }
        ctx.restore();
        p.pop();
    }

    function drawEnergyCard(p, view, st) {
        drawCardBox(p, view, ENERGY_CARD);
        const e = st.energy;
        const eMax = Math.max(0.5, e.e0 * 1.12);

        p.push();
        p.noStroke();
        p.fill(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(Sl(view, 14, 9.5));
        p.textAlign(p.LEFT, p.TOP);
        p.text('能量長條圖（單位質量，J/kg）', Sx(view, ENERGY_CARD.x + 16), Sy(view, ENERGY_CARD.y + 12));

        p.textFont('IBM Plex Mono');
        p.textStyle(p.NORMAL);
        p.textSize(Sl(view, 11, 8));
        p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
        p.textAlign(p.RIGHT, p.TOP);
        p.text(`E₀ = ${e.e0.toFixed(2)} J/kg`, Sx(view, ENERGY_CARD.x + ENERGY_CARD.w - 16), Sy(view, ENERGY_CARD.y + 14));

        const barX = ENERGY_CARD.x + 86;
        const barW = ENERGY_CARD.w - 178;
        const rows = [
            { label: '動能 K',   val: e.ke,    col: COL.GREEN },
            { label: '位能 U',   val: e.pe,    col: COL.BLUE  },
            { label: '總能量 E', val: e.total, col: COL.SLATE },
        ];

        rows.forEach((row, i) => {
            const ry = ENERGY_CARD.y + 42 + i * 27;
            const bh = 18;
            const frac = Math.max(0, Math.min(1, row.val / eMax));

            p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
            p.textFont('Noto Sans TC');
            p.textStyle(p.BOLD);
            p.textSize(Sl(view, 12, 8.5));
            p.textAlign(p.RIGHT, p.CENTER);
            p.text(row.label, Sx(view, barX - 10), Sy(view, ry + bh / 2));

            // 軌道
            p.fill(241, 245, 249);
            p.noStroke();
            p.rect(Sx(view, barX), Sy(view, ry), Sl(view, barW), Sl(view, bh), Sl(view, 4, 2));

            // 填滿條
            if (frac > 0.002) {
                p.fill(row.col[0], row.col[1], row.col[2]);
                p.rect(Sx(view, barX), Sy(view, ry), Sl(view, barW * frac), Sl(view, bh), Sl(view, 4, 2));
            }

            // 數值
            p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
            p.textFont('IBM Plex Mono');
            p.textStyle(p.BOLD);
            p.textSize(Sl(view, 11.5, 8));
            p.textAlign(p.LEFT, p.CENTER);
            p.text(`${row.val.toFixed(2)}`, Sx(view, barX + barW + 10), Sy(view, ry + bh / 2));
        });

        // 初始總能量 E0 參考虛線
        const e0X = barX + (e.e0 / eMax) * barW;
        const ctx = p.drawingContext;
        Sc.strokeOn(p, COL.RED, Sl(view, 1.5, 1));
        if (ctx.setLineDash) ctx.setLineDash([Sl(view, 4, 2), Sl(view, 3, 1.5)]);
        p.line(Sx(view, e0X), Sy(view, ENERGY_CARD.y + 38), Sx(view, e0X), Sy(view, ENERGY_CARD.y + 118));
        if (ctx.setLineDash) ctx.setLineDash([]);
        p.pop();
    }

    function draw(p, view, t, panel, sol) {
        const st = sol || model(t, panel);
        const flags = overlayFlags(st.overlay);

        drawPendulumStage(p, view, st, flags);

        // 1. 角度–時間圖 θ–t（取整潔刻度上限，方便讀數）
        const tStart = st.t > TIME_WINDOW ? st.t - TIME_WINDOW : 0;
        const tEnd = tStart + TIME_WINDOW;
        const angLim = Math.ceil((st.params.theta0Deg * 1.08) / 10) * 10;
        const timeCurves = [];
        if (flags.compare) {
            timeCurves.push({
                pts: Pk.smallAngleWave(st.params, tStart, tEnd, 180),
                col: COL.AMBER_HI,
                dashed: true,
                weight: 2.0,
            });
        }
        timeCurves.push({
            pts: angleHist.map(q => ({ x: q.t, y: q.y })),
            col: COL.BLUE,
            weight: 2.4,
        });
        const timeMarkers = [{ x: st.t, y: st.thetaDeg, col: COL.BLUE }];
        if (flags.compare) {
            timeMarkers.push({ x: st.t, y: st.smallAngle.thetaDeg, col: COL.AMBER_HI, d: 9 });
        }

        drawPlot(p, view, TIME_PLOT, {
            title: '角度–時間圖 θ(t)',
            legendRight: flags.compare ? '藍＝數值 · 橘虛＝近似' : '藍＝數值解',
            xMin: tStart, xMax: tEnd,
            yMin: -angLim, yMax: angLim,
            xTicks: 5, yTicks: 4,
            xLabel: '時間 t / s', yLabel: '角度 θ / °',
            curves: timeCurves,
            markers: timeMarkers,
        });

        // 2. 相空間圖 θ–ω（角速度上限取 0.5 rad/s 的整數倍）
        const wLim = Math.max(0.5, Math.ceil((st.omegaMax * 1.15) / 0.5) * 0.5);
        const phaseCurves = [];
        if (flags.compare) {
            phaseCurves.push({
                pts: Pk.smallAngleEllipse(st.params, 120),
                col: COL.AMBER_HI,
                dashed: true,
                weight: 2.0,
            });
        }
        phaseCurves.push({
            pts: phaseHist,
            col: COL.BLUE,
            weight: 2.3,
        });
        const phaseMarkers = [{ x: st.thetaDeg, y: st.omega, col: COL.BLUE }];
        if (flags.compare) {
            phaseMarkers.push({ x: st.smallAngle.thetaDeg, y: st.smallAngle.omega, col: COL.AMBER_HI, d: 9 });
        }

        drawPlot(p, view, PHASE_PLOT, {
            title: '相空間圖（θ vs ω）',
            legendRight: st.params.damping > 0 ? '阻尼內旋收斂' : '無阻尼封閉軌跡',
            xMin: -angLim, xMax: angLim,
            yMin: -wLim, yMax: wLim,
            xTicks: 4, yTicks: 4,
            xLabel: '角度 θ / °', yLabel: '角速度 ω / rad·s⁻¹',
            curves: phaseCurves,
            markers: phaseMarkers,
        });

        // 3. 能量長條圖
        drawEnergyCard(p, view, st);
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
                        key: 'overlay',
                        label: '顯示疊圖',
                        def: 'both',
                        live: true,
                        options: [
                            { v: 'both',    t: '力分解 ＋ 小角度近似' },
                            { v: 'forces',  t: '僅顯示力分解' },
                            { v: 'compare', t: '僅顯示小角度近似' },
                            { v: 'none',    t: '純單擺運動' },
                        ],
                    },
                ],
                sliders: [
                    { key: 'L',         label: '擺長 $L$',         min: LMT.L.min,         max: LMT.L.max,         step: LMT.L.step,         def: LMT.L.def,         unit: 'm',    dec: 1 },
                    { key: 'g',         label: '重力加速度 $g$',   min: LMT.g.min,         max: LMT.g.max,         step: LMT.g.step,         def: LMT.g.def,         unit: 'm/s²', dec: 1 },
                    { key: 'theta0Deg', label: '初始角度 $\\theta_0$', min: LMT.theta0Deg.min, max: LMT.theta0Deg.max, step: LMT.theta0Deg.step, def: LMT.theta0Deg.def, unit: '°',    dec: 0 },
                    { key: 'damping',   label: '阻尼係數 $b$',     min: LMT.damping.min,   max: LMT.damping.max,   step: LMT.damping.step,   def: LMT.damping.def,   unit: 's⁻¹',  dec: 2 },
                ],
            },
            cards: [
                { label: '擺角 θ',          id: 'cardAngle',   unit: '°',     highlight: true },
                { label: '量測週期 T',      id: 'cardPeriod',  unit: 's',     highlight: true },
                { label: '小角度週期 T₀',   id: 'cardT0',      unit: 's' },
                { label: '精確週期 T精',    id: 'cardTExact',  unit: 's' },
                { label: '角速度 ω',        id: 'cardOmega',   unit: 'rad/s' },
                { label: '模擬時間 t',      id: 'cardTime',    unit: 's' },
                { label: '總能量 E/m',      id: 'cardEnergy',  unit: 'J/kg' },
            ],
            model,
            values,
            titleText,
            onFrame,
            onControl(reason, panel) {
                if (reason === 'reset') {
                    panel.set('overlay', 'both');
                    panel.set('L', LMT.L.def);
                    panel.set('g', LMT.g.def);
                    panel.set('theta0Deg', LMT.theta0Deg.def);
                    panel.set('damping', LMT.damping.def);
                }
                if (reason === 'view') {
                    lastOverlay = panel.overlay;
                }
            },
            onReset(reason) {
                if (reason === 'param' || reason === 'reset' || reason === 'start') {
                    // 注意：onReset 內不碰滑桿，重設滑桿已在 onControl('reset') 處理
                    sim = null;
                    lastSimTime = 0;
                    trail = [];
                    angleHist = [];
                    phaseHist = [];
                }
            },
            draw,
        });
    }

    return { init, WORLD_W, WORLD_H, TITLE_TOP };
})();

if (typeof document !== 'undefined') PendulumExperiment.init();
