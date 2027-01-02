/**
 * 🌈 薄膜干涉（肥皂膜、白光下的薄膜顏色、楔形薄膜等厚干涉）
 *
 * 純物理在 `thin-film-kit.js`（沒有 DOM，Node 可讀）。這一頁只做三件事：
 *   1. 把面板參數交給 ThinFilmKit，拿到同一份 state；
 *   2. 卡片、底部黑條、公式框全部讀這一份 state；
 *   3. 畫圖（骨架沿用 `lab-scene.js` 的 LabScene.run，標籤走
 *      OpticsScene.worldBadge 的世界座標）。
 *
 * 三個模式：
 *   A. 肥皂膜（單色光）    n、d、λ、θ₁  → 光程差、相位差、亮／暗
 *   B. 白光下的薄膜顏色    n、d、θ₁     → 反射光譜、合成顏色
 *   C. 楔形薄膜（等厚）    n、λ、α      → 暗紋間距 Δx、視窗內條紋數
 *
 * ⚠️ 幾何只有一份：filmGeometry(state) 與 wedgeGeometry(state) 是畫面和
 *    驗證器共用的座標來源；頁面不在 draw() 裡另外湊一份座標。
 *
 * ⚠️ 這裡的空氣—薄膜—空氣模型：上表面反射有半波損失（λ/2），下表面沒有。
 *    因此 2 n d cosθr = mλ 是暗紋、= (m + ½)λ 是亮紋；楔形薄膜頂點
 *    d = 0 也因此是暗紋。公式框與 md 都照這個約定。
 */
var ThinFilm = (function () {
    'use strict';

    const K = ThinFilmKit;
    const OS = OpticsScene;
    const DEG = Math.PI / 180;

    // ======================================================================
    // 版面常數（世界座標 900 × 900；標題列在 812 以下）
    // ======================================================================
    const WORLD = 900;

    const FILM_DRAW = {
        x0: 180, x1: 790,
        top: 390, bot: 490,
        P: { x: 400, y: 390 },
        rayLen: 195, incLen: 225,
        dimX: 95,
        infoX: 800,
    };

    const WHITE_DRAW = {
        slab: { x0: 90, x1: 430, top: 170, bot: 230 },
        P: { x: 250, y: 170 },
        incAng: 35 * DEG,
        incLen: 115, refLen: 125,
        swatch: { cx: 650, cy: 155, r: 85 },
        graph: { x0: 110, x1: 820, base: 680, top: 495, lam0: 380, lam1: 750 },
        rainbow: { y0: 696, y1: 716 },
        tickY: 740,
    };

    const WEDGE_DRAW = {
        ax: 120, ay: 180, x1: 800,
        drop: 60,               // 右端楔形的「畫圖用」厚度（世界單位，已放大）
        topPlateH: 26, botPlateH: 22,
        rayXs: [350, 620],
        view: { x0: 120, x1: 800, y0: 480, y1: 700 },
        dimY: 445,
        titleY: 375,
        tickY: 725,
    };

    // 舞台美術：暗房光學工作臺 / 發光玻璃標本。
    // 紙白極簡換成深青黑底＋煙玻璃標籤，讓薄膜、光線與光譜像被真正點亮；
    // 幾何、角度、箭頭長度全部沿用原本的 filmGeometry／whiteGeometry／wedgeGeometry。
    const COL = {
        INK: [232, 240, 235],           // 象牙白文字
        MUTE: [143, 165, 160],          // 灰青註記
        NORMAL: [105, 136, 136],        // 法線
        FILM: [30, 88, 94],             // 薄膜本體
        FILM_DEEP: [20, 65, 76],        // 楔形薄膜
        FILM_EDGE: [127, 218, 207],     // 玻璃邊光：青綠
        RAY_IN: [107, 191, 255],        // 入射光：冷藍
        RAY_TOP: [255, 118, 105],       // 上表面反射：珊瑚紅
        RAY_BOT: [82, 224, 150],        // 下表面反射：薄荷綠
        GLASS: [36, 58, 62],            // 玻璃板
        GLASS_EDGE: [170, 205, 202],    // 玻璃邊
        DIM: [178, 200, 196],           // 尺標
        BRIGHT: [255, 198, 92],         // 黃銅／暖光
        DARK: [16, 27, 30],
        RIBBON: [50, 72, 74],
        BG0: [10, 22, 23],
        BG1: [7, 14, 15],
        BG2: [4, 9, 10],
        WARM: [250, 244, 226],
    };

    const FORMULA = {
        film: '\\begin{aligned}'
            + '\\sin\\theta_1 &= n\\sin\\theta_r \\\\'
            + '\\Delta &= 2nd\\cos\\theta_r \\\\'
            + '\\Delta &= (m+\\tfrac12)\\lambda\\quad\\text{亮} \\\\'
            + '\\Delta &= m\\lambda\\quad\\text{暗}'
            + '\\end{aligned}',
        white: '\\begin{aligned}'
            + '\\Delta &= 2nd\\cos\\theta_r \\\\'
            + 'I &= \\sin^2(\\pi\\Delta/\\lambda)'
            + '\\end{aligned}',
        wedge: '\\begin{aligned}'
            + '2nd &= m\\lambda \\quad (\\text{暗紋}) \\\\'
            + '\\Delta x &= \\frac{\\lambda}{2n\\tan\\alpha}'
            + '\\end{aligned}',
    };

    const FORMULA_FALLBACK = {
        film: 'sinθ₁ = n sinθr　2nd cosθr = (m + ½)λ（亮）　= mλ（暗）',
        white: 'Δ = 2nd cosθr　I(λ) = sin²(πΔ/λ)',
        wedge: '2nd = mλ（暗紋）　Δx = λ / (2n tanα)',
    };

    const MODE_LABELS = {
        film: '肥皂膜（單色光）',
        white: '白光下的薄膜顏色',
        wedge: '楔形薄膜（等厚干涉）',
    };

    const isFilm = pn => pn.mode === 'film';
    const isWhite = pn => pn.mode === 'white';
    const isWedge = pn => pn.mode === 'wedge';
    const isDarkFilm = pn => pn.mode === 'film' || pn.mode === 'white';
    const isWedgeMode = pn => pn.mode === 'wedge';
    const isFilmOrWedge = pn => pn.mode === 'film' || pn.mode === 'wedge';

    // ======================================================================
    // 小工具
    // ======================================================================
    function toNum(v, fallback) {
        const n = typeof v === 'number' ? v : parseFloat(v);
        return isFinite(n) ? n : fallback;
    }
    function fmt(v, d) {
        return (typeof v === 'number' && isFinite(v)) ? v.toFixed(d) : (0).toFixed(d);
    }
    function mix(a, b, t) {
        return [
            Math.round(a[0] + (b[0] - a[0]) * t),
            Math.round(a[1] + (b[1] - a[1]) * t),
            Math.round(a[2] + (b[2] - a[2]) * t),
        ];
    }
    /** 單色光畫在深底上的顏色：只和暖白混合一點，保留光譜色相又足夠明亮。 */
    function lightCol(lambda) {
        return mix(K.wavelengthRGB(lambda), COL.WARM, 0.2);
    }

    // ======================================================================
    // 狀態（純函式；畫面／卡片／黑條共用）
    // ======================================================================
    function model(t, panel) {
        const mode = K.MODES.indexOf(panel.mode) >= 0 ? panel.mode : 'film';
        const L = K.LIMITS;
        if (mode === 'white') {
            const st = K.whiteState({
                n: toNum(panel.n, L.n.def),
                d: toNum(panel.d, L.d.def),
                theta: toNum(panel.theta, L.theta.def),
            });
            return Object.assign({ mode }, st);
        }
        if (mode === 'wedge') {
            const st = K.wedgeState({
                n: toNum(panel.n, L.n.def),
                lambda: toNum(panel.lambda, L.lambda.def),
                alpha: toNum(panel.alpha, L.alpha.def),
            });
            return Object.assign({ mode }, st);
        }
        const st = K.filmState({
            n: toNum(panel.n, L.n.def),
            d: toNum(panel.d, L.d.def),
            lambda: toNum(panel.lambda, L.lambda.def),
            theta: toNum(panel.theta, L.theta.def),
        });
        return Object.assign({ mode }, st);
    }

    function values(t, panel, sol, st) {
        const s = sol || st;
        if (s.mode === 'white') {
            return {
                cardWColor: s.colorName,
                cardWMean: fmt(s.meanPct, 1),
                cardWDom: fmt(s.dominantLambda, 0),
                cardWOpd: fmt(s.opd, 1),
                cardWThetaR: fmt(s.thetaRDeg, 1),
                cardWD: fmt(s.d, 0),
            };
        }
        if (s.mode === 'wedge') {
            return {
                cardSpacing: fmt(s.spacingMm, 3),
                cardDarkCount: String(s.darkCount),
                cardFarD: fmt(s.farThicknessNm, 0),
                cardAlpha: fmt(s.alphaMin, 1),
                cardWL: fmt(s.lambda, 0),
                cardN: fmt(s.n, 2),
            };
        }
        return {
            cardOpd: fmt(s.opd, 1),
            cardIntensity: fmt(s.intensity * 100, 1),
            cardStatus: s.status,
            cardQ: fmt(s.q, 3),
            cardPhase: fmt(s.phaseDeg, 1),
            cardThetaR: fmt(s.thetaRDeg, 1),
        };
    }

    function titleText(t, panel, sol, state) {
        const s = sol || state;
        if (s.mode === 'white') {
            if (s.isDark) {
                return `白光反射：各色幾乎都相消，薄膜看起來近乎全暗`
                     + `（平均反射率 ${fmt(s.meanPct, 1)}%）`;
            }
            return `白光反射：看到偏「${s.colorName}」的光`
                 + `（平均反射率 ${fmt(s.meanPct, 1)}%，最強波長 ${fmt(s.dominantLambda, 0)} nm）`;
        }
        if (s.mode === 'wedge') {
            return `等厚條紋：相鄰暗紋間距 Δx = ${fmt(s.spacingMm, 3)} mm，`
                 + `視窗內約有 ${s.darkCount} 條暗紋（頂點 d = 0 是暗紋）`;
        }
        const pct = fmt(s.intensity * 100, 1);
        if (s.kind === 'bright') {
            return `亮紋（相長）：光程差 ${fmt(s.opd, 1)} nm ≈ (${fmt(s.mBright, 1)})λ，`
                 + `反射光同相疊加，強度 ${pct}%`;
        }
        if (s.kind === 'dark') {
            return `暗紋（相消）：光程差 ${fmt(s.opd, 1)} nm ≈ ${s.mDark}λ，`
                 + `反射光反相抵消，強度 ${pct}%`;
        }
        return `${s.kind === 'brightish' ? '偏亮' : '偏暗'}：光程差 ${fmt(s.opd, 1)} nm`
             + `（q = ${fmt(s.q, 3)}），反射光強度 ${pct}%`;
    }

    // ======================================================================
    // 自動示範（onFrame）：慢掃一個有教學意義的滑桿
    // ======================================================================
    function triangleWave(t, period) {
        const p = period || 14;
        const u = ((t % p) + p) % p / p;
        return u < 0.5 ? u * 2 : 2 - u * 2;
    }

    function quantized(key, frac) {
        const L = K.LIMITS[key];
        const raw = L.min + (L.max - L.min) * frac;
        const v = Math.round((raw - L.min) / L.step) * L.step + L.min;
        return K.snapLimit(key, v);
    }

    /** 薄膜／白光：膜厚 d 在 100–1200 nm 來回（每 14 秒一趟）。 */
    function autoFilmD(t) { return quantized('d', triangleWave(t, 14)); }
    /** 楔形：楔角 α 在 0.5′–10′ 來回（每 14 秒一趟）。 */
    function autoWedgeAlpha(t) { return quantized('alpha', triangleWave(t, 14)); }

    function onFrame(t, panel) {
        if (panel.mode === 'wedge') {
            const v = autoWedgeAlpha(t);
            if (panel.alpha !== v) panel.set('alpha', v);
        } else {
            const v = autoFilmD(t);
            if (panel.d !== v) panel.set('d', v);
        }
    }

    // ======================================================================
    // 純幾何（畫面與驗證器共用）
    // ======================================================================
    function filmGeometry(st) {
        const th1 = (st.theta1Deg || 0) * DEG;
        const thR = (st.thetaRDeg || 0) * DEG;
        const s1 = Math.sin(th1), c1 = Math.cos(th1);
        const sr = Math.sin(thR), cr = Math.cos(thR);
        const thick = FILM_DRAW.bot - FILM_DRAW.top;
        const P = { x: FILM_DRAW.P.x, y: FILM_DRAW.top };
        const dx = thick * Math.tan(thR);
        const Q = { x: P.x + dx, y: FILM_DRAW.bot };
        const R = { x: P.x + 2 * dx, y: FILM_DRAW.top };
        const incidentFrom = {
            x: P.x - s1 * FILM_DRAW.incLen,
            y: P.y - c1 * FILM_DRAW.incLen,
        };
        const out1 = {
            x: P.x + s1 * FILM_DRAW.rayLen,
            y: P.y - c1 * FILM_DRAW.rayLen,
        };
        const out2 = {
            x: R.x + s1 * FILM_DRAW.rayLen,
            y: R.y - c1 * FILM_DRAW.rayLen,
        };
        return {
            P, Q, R, incidentFrom, out1, out2,
            thick, dx,
            insideDir: { x: sr, y: cr },
            normalTop: { x: P.x, y: P.y - 140 },
            normalBot: { x: P.x, y: FILM_DRAW.bot + 60 },
            slab: {
                x0: FILM_DRAW.x0, x1: FILM_DRAW.x1,
                top: FILM_DRAW.top, bot: FILM_DRAW.bot,
            },
            // 給驗證器的角度弧資料（p5 的螢幕角度，y 向下）
            arcTheta1: { a0: -Math.PI / 2 - th1, a1: -Math.PI / 2, r: 62 },
            arcThetaR: { a0: Math.PI / 2 - thR, a1: Math.PI / 2, r: 58 },
        };
    }

    function whiteGeometry(st) {
        const d = WHITE_DRAW;
        const P = d.P;
        const s = Math.sin(d.incAng), c = Math.cos(d.incAng);
        const incidentFrom = { x: P.x - s * d.incLen, y: P.y - c * d.incLen };
        const reflectedTo = { x: P.x + s * d.refLen, y: P.y - c * d.refLen };
        const g = d.graph;
        const xAt = lam => g.x0 + (lam - g.lam0) / (g.lam1 - g.lam0) * (g.x1 - g.x0);
        const yAt = I => g.base - I * (g.base - g.top);
        const pts = (st.samples || []).map(smp => ({
            lambda: smp.lambda, I: smp.I,
            x: xAt(smp.lambda), y: yAt(smp.I),
            col: K.wavelengthRGB(smp.lambda),
        }));
        const ticks = [400, 500, 600, 700].map(lam => ({ lam, x: xAt(lam) }));
        return {
            P, incidentFrom, reflectedTo, swatch: d.swatch,
            graph: g, rainbow: d.rainbow, tickY: d.tickY,
            xAt, yAt, pts, ticks,
        };
    }

    function wedgeGeometry(st) {
        const d = WEDGE_DRAW;
        const span = d.x1 - d.ax;
        const slope = d.drop / span;                // 每 1 世界 x 往下幾個世界 y
        const bottomYAt = x => d.ay + (x - d.ax) * slope;
        const slopeAngle = Math.atan(slope);        // p5 螢幕角（0 = +x，正值向下）
        const v = d.view;
        const spacingWorld = st.spacingWorldFrac * (v.x1 - v.x0);
        return {
            ax: d.ax, ay: d.ay, x1: d.x1, bottomYAt, slope, slopeAngle,
            topPlateH: d.topPlateH, botPlateH: d.botPlateH,
            bottomRight: { x: d.x1, y: bottomYAt(d.x1) },
            apex: { x: d.ax, y: d.ay },
            view: v,
            spacingWorld,
            viewWidthWorld: v.x1 - v.x0,
            rayXs: d.rayXs.slice(),
            dimY: d.dimY,
            titleY: d.titleY,
            tickY: d.tickY,
        };
    }

    // ======================================================================
    // 繪圖基本圖元（p5，世界座標 → 螢幕座標）
    // ======================================================================
    function fillPolyW(p, view, pts, col, alpha) {
        p.push();
        p.noStroke();
        if (alpha != null) p.fill(col[0], col[1], col[2], alpha);
        else p.fill(col[0], col[1], col[2]);
        p.beginShape();
        for (const pt of pts) p.vertex(view.toScreenX(pt.x), view.toScreenY(pt.y));
        p.endShape(p.CLOSE);
        p.pop();
    }

    function arcW(p, view, cx, cy, r, a0, a1, col, wgt) {
        p.push();
        const ctx = p.drawingContext;
        ctx.shadowColor = `rgba(${col[0]},${col[1]},${col[2]},0.72)`;
        ctx.shadowBlur = view.len(6, 2.5);
        p.noFill();
        p.stroke(col[0], col[1], col[2]);
        p.strokeWeight(view.len(wgt || 2.2, 1.5));
        const R = view.scale * r;
        p.arc(view.toScreenX(cx), view.toScreenY(cy), R * 2, R * 2, a0, a1);
        p.pop();
    }

    function dotW(p, view, x, y, col, r) {
        p.push();
        const ctx = p.drawingContext;
        ctx.shadowColor = `rgba(${col[0]},${col[1]},${col[2]},0.9)`;
        ctx.shadowBlur = view.len(9, 3.5);
        p.noStroke();
        p.fill(col[0], col[1], col[2]);
        p.ellipse(view.toScreenX(x), view.toScreenY(y),
                  view.len(r || 8, 4), view.len(r || 8, 4));
        ctx.shadowColor = 'rgba(0,0,0,0)';
        ctx.shadowBlur = 0;
        p.noFill();
        p.stroke(COL.BG2[0], COL.BG2[1], COL.BG2[2]);
        p.strokeWeight(view.len(1.3, 0.9));
        p.ellipse(view.toScreenX(x), view.toScreenY(y),
                  view.len(r || 8, 4), view.len(r || 8, 4));
        p.pop();
    }

    /** 發光光線：先鋪一層和背景混色的柔光，再讓主線帶著陰影光暈。 */
    function rayW(p, view, a, b, col, o) {
        const opt = Object.assign({
            w: 4.2, arrowEnd: true, head: 12,
        }, o || {});
        const w = opt.w || 4.2;
        OS.line(p, view, a, b, mix(col, COL.BG1, 0.68),
                { w: w + 5.4, arrowEnd: false, head: opt.head });
        p.push();
        const ctx = p.drawingContext;
        ctx.shadowColor = `rgba(${col[0]},${col[1]},${col[2]},0.92)`;
        ctx.shadowBlur = view.len(opt.glow == null ? 9 : opt.glow, 4);
        OS.line(p, view, a, b, col, opt);
        p.pop();
    }

    function luminance(rgb) {
        return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    }

    /** 有色光線：深底上先鋪一層比較亮的中性柔光，黑色光束仍然看得出路徑。 */
    function colorRayW(p, view, a, b, rgb, o) {
        const opt = o || {};
        const baseW = opt.w || 4.2;
        const halo = mix(rgb, [132, 154, 154], 0.38);
        OS.line(p, view, a, b, halo, Object.assign({
            w: baseW + 5.4, arrowEnd: false, head: opt.head || 12,
        }, opt.dash ? { dash: opt.dash } : {}));
        p.push();
        const ctx = p.drawingContext;
        ctx.shadowColor = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.92)`;
        ctx.shadowBlur = view.len(9, 4);
        OS.line(p, view, a, b, rgb, Object.assign({}, opt));
        p.pop();
        if (luminance(rgb) < 46) {
            // 反射光接近黑色時（破壞性干涉），用細虛線中心軸標出光束仍存在
            OS.line(p, view, a, b, [172, 198, 195], {
                w: 1.15, arrowEnd: false, dash: [7, 6],
            });
        }
    }

    // ---- 暗房舞台：背景、玻璃板、光暈與題簽 --------------------------------

    function roundedStagePath(ctx, x, y, w, h, r) {
        const rr = Math.max(0, Math.min(r, w / 2, h / 2));
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
    }

    /** 深青黑底：徑向聚光、細光學格線、塵點、暗角、四角註冊線。 */
    function drawDarkStage(p, view, focus, tint) {
        const r = view.rect;
        const ctx = p.drawingContext;
        const fx = view.toScreenX(focus.x), fy = view.toScreenY(focus.y);
        p.push();
        const bg = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
        bg.addColorStop(0, '#0b191a');
        bg.addColorStop(0.55, '#071213');
        bg.addColorStop(1, '#040a0b');
        ctx.fillStyle = bg;
        ctx.fillRect(r.x, r.y, r.w, r.h);

        const ball = ctx.createRadialGradient(fx, fy, 0, fx, fy, r.w * 0.68);
        ball.addColorStop(0, `rgba(${tint[0]},${tint[1]},${tint[2]},0.40)`);
        ball.addColorStop(0.4, `rgba(${tint[0]},${tint[1]},${tint[2]},0.12)`);
        ball.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ball;
        ctx.fillRect(r.x, r.y, r.w, r.h);

        // 光學格線（每 45 世界單位；150 的倍數稍亮），只到標題列上緣
        ctx.lineWidth = Math.max(1, view.len(0.65, 0.7));
        for (let x = 45; x < WORLD; x += 45) {
            const major = x % 225 === 0;
            ctx.strokeStyle = major ? 'rgba(150,205,198,0.075)' : 'rgba(150,205,198,0.032)';
            ctx.beginPath();
            ctx.moveTo(view.toScreenX(x), view.toScreenY(0));
            ctx.lineTo(view.toScreenX(x), view.toScreenY(812));
            ctx.stroke();
        }
        for (let y = 45; y < 812; y += 45) {
            const major = y % 225 === 0;
            ctx.strokeStyle = major ? 'rgba(150,205,198,0.075)' : 'rgba(150,205,198,0.032)';
            ctx.beginPath();
            ctx.moveTo(view.toScreenX(0), view.toScreenY(y));
            ctx.lineTo(view.toScreenX(WORLD), view.toScreenY(y));
            ctx.stroke();
        }

        // 空氣中的塵埃（確定性，不閃動）
        for (let i = 0; i < 88; i++) {
            const x = ((i * 173 + 29) % 888) + 6;
            const y = ((i * 107 + 71) % 795) + 6;
            const rad = 0.45 + ((i * 13) % 7) * 0.12;
            ctx.fillStyle = `rgba(214,238,231,${0.05 + (i % 5) * 0.018})`;
            ctx.beginPath();
            ctx.arc(view.toScreenX(x), view.toScreenY(y), Math.max(0.5, rad * view.scale), 0, Math.PI * 2);
            ctx.fill();
        }

        // 暗角
        const vig = ctx.createRadialGradient(fx, fy, r.w * 0.36, fx, fy, r.w * 0.82);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(0,0,0,0.46)');
        ctx.fillStyle = vig;
        ctx.fillRect(r.x, r.y, r.w, r.h);

        // 四角註冊線
        ctx.strokeStyle = 'rgba(160,205,198,0.32)';
        ctx.lineWidth = Math.max(1, view.len(1.0, 0.9));
        const marks = [[18, 18, 1, 1], [882, 18, -1, 1], [18, 794, 1, -1], [882, 794, -1, -1]];
        for (const m of marks) {
            const sx = view.toScreenX(m[0]), sy = view.toScreenY(m[1]);
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx + m[2] * view.len(22), sy);
            ctx.moveTo(sx, sy);
            ctx.lineTo(sx, sy + m[3] * view.len(22));
            ctx.stroke();
        }
        p.pop();
    }

    function drawPlateFinish(p, view) {
        const ctx = p.drawingContext;
        p.push();
        ctx.strokeStyle = 'rgba(160,205,198,0.18)';
        ctx.lineWidth = Math.max(1, view.len(0.9, 0.8));
        ctx.beginPath();
        ctx.moveTo(view.toScreenX(22), view.toScreenY(800));
        ctx.lineTo(view.toScreenX(878), view.toScreenY(800));
        ctx.stroke();
        ctx.fillStyle = 'rgba(184,149,86,0.85)';
        ctx.beginPath();
        ctx.arc(view.toScreenX(450), view.toScreenY(800), Math.max(1.4, view.len(2.4, 1.4)), 0, Math.PI * 2);
        ctx.fill();
        p.noStroke();
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(view.len(9.5, 6.5));
        p.textAlign(p.LEFT, p.CENTER);
        p.fill(COL.MUTE[0], COL.MUTE[1], COL.MUTE[2], 188);
        p.text('光學圖版 56　·　薄膜干涉', view.toScreenX(24), view.toScreenY(784));
        p.textAlign(p.RIGHT, p.CENTER);
        p.text('THIN-FILM INTERFERENCE', view.toScreenX(876), view.toScreenY(784));
        p.pop();
    }

    function drawGlowDot(p, view, x, y, col, r) {
        const ctx = p.drawingContext;
        const sx = view.toScreenX(x), sy = view.toScreenY(y);
        p.push();
        ctx.shadowColor = `rgba(${col[0]},${col[1]},${col[2]},0.9)`;
        ctx.shadowBlur = view.len(10, 4);
        const rr = Math.max(1.8, view.len(r || 4, 2.2));
        const g = ctx.createRadialGradient(sx - rr * 0.3, sy - rr * 0.3, rr * 0.1, sx, sy, rr);
        g.addColorStop(0, '#f6fffb');
        g.addColorStop(0.55, `rgb(${col[0]},${col[1]},${col[2]})`);
        g.addColorStop(1, `rgb(${Math.round(col[0] * 0.35)},${Math.round(col[1] * 0.35)},${Math.round(col[2] * 0.35)})`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, rr, 0, Math.PI * 2);
        ctx.fill();
        p.pop();
    }

    /**
     * 發光玻璃板：底層漸層 → 斜向反光帶 → 上下緣高光 → 邊框光暈。
     * 幾何框用呼叫端傳入的 x0..x1 / y0..y1，不改變任何物理座標。
     */
    function glassPlate(p, view, x0, y0, x1, y1, o) {
        o = o || {};
        const sx = view.toScreenX(x0), sy = view.toScreenY(y0);
        const pw = view.toScreenX(x1) - sx, ph = view.toScreenY(y1) - sy;
        const edge = o.edge || COL.FILM_EDGE;
        const ctx = p.drawingContext;
        p.push();
        if (o.shadow !== false) {
            ctx.shadowColor = 'rgba(0,0,0,0.5)';
            ctx.shadowBlur = view.len(14, 6);
            ctx.shadowOffsetY = view.len(8, 3);
        }
        const g = ctx.createLinearGradient(0, sy, 0, sy + ph);
        g.addColorStop(0, o.top || 'rgba(128,208,200,0.32)');
        g.addColorStop(0.16, o.upper || 'rgba(39,105,109,0.88)');
        g.addColorStop(0.58, o.mid || 'rgba(23,68,74,0.9)');
        g.addColorStop(0.9, o.lower || 'rgba(13,43,48,0.94)');
        g.addColorStop(1, o.bottom || 'rgba(56,128,125,0.72)');
        ctx.fillStyle = g;
        ctx.fillRect(sx, sy, pw, ph);
        ctx.shadowColor = 'rgba(0,0,0,0)';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;

        // 反光帶：裁在玻璃框內，不露出邊界
        p.push();
        ctx.beginPath();
        ctx.rect(sx, sy, pw, ph);
        ctx.clip();
        ctx.fillStyle = 'rgba(225,255,249,0.075)';
        ctx.beginPath();
        ctx.moveTo(sx + pw * 0.06, sy);
        ctx.lineTo(sx + pw * 0.17, sy);
        ctx.lineTo(sx + pw * 0.05, sy + ph);
        ctx.lineTo(sx - pw * 0.06, sy + ph);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(225,255,249,0.045)';
        ctx.beginPath();
        ctx.moveTo(sx + pw * 0.2, sy);
        ctx.lineTo(sx + pw * 0.235, sy);
        ctx.lineTo(sx + pw * 0.115, sy + ph);
        ctx.lineTo(sx + pw * 0.08, sy + ph);
        ctx.closePath();
        ctx.fill();
        const topGlint = ctx.createLinearGradient(0, sy, 0, sy + Math.min(ph * 0.4, view.len(16, 5)));
        topGlint.addColorStop(0, 'rgba(231,255,250,0.32)');
        topGlint.addColorStop(1, 'rgba(231,255,250,0)');
        ctx.fillStyle = topGlint;
        ctx.fillRect(sx, sy, pw, Math.min(ph * 0.4, view.len(16, 5)));
        const low = ctx.createLinearGradient(0, sy + ph - Math.min(ph * 0.35, view.len(14, 5)), 0, sy + ph);
        low.addColorStop(0, 'rgba(2,10,12,0)');
        low.addColorStop(1, 'rgba(2,10,12,0.4)');
        ctx.fillStyle = low;
        ctx.fillRect(sx, sy + ph - Math.min(ph * 0.35, view.len(14, 5)), pw,
                     Math.min(ph * 0.35, view.len(14, 5)));
        if (o.tint) {
            const tg = ctx.createLinearGradient(sx, sy, sx + pw, sy + ph);
            tg.addColorStop(0, `rgba(${o.tint[0]},${o.tint[1]},${o.tint[2]},${o.tintA == null ? 0.09 : o.tintA})`);
            tg.addColorStop(0.6, `rgba(${o.tint[0]},${o.tint[1]},${o.tint[2]},0)`);
            ctx.fillStyle = tg;
            ctx.fillRect(sx, sy, pw, ph);
        }
        // 內側邊線亮光
        ctx.strokeStyle = `rgba(${edge[0]},${edge[1]},${edge[2]},0.28)`;
        ctx.lineWidth = Math.max(1, view.len(1.0, 0.8));
        ctx.strokeRect(sx + view.len(2.5, 1), sy + view.len(2.5, 1),
                       Math.max(0, pw - view.len(5, 2)), Math.max(0, ph - view.len(5, 2)));
        p.pop();

        // 外框：帶光暈
        p.push();
        ctx.shadowColor = `rgba(${edge[0]},${edge[1]},${edge[2]},0.78)`;
        ctx.shadowBlur = view.len(o.glow == null ? 8 : o.glow, 3.5);
        ctx.strokeStyle = `rgb(${edge[0]},${edge[1]},${edge[2]})`;
        ctx.lineWidth = Math.max(1.2, view.len(o.edgeW == null ? 2.2 : o.edgeW, 1.4));
        ctx.strokeRect(sx, sy, pw, ph);
        p.pop();
        p.pop();
    }

    function drawGlassLabel(p, view, x, y, text, o) {
        OS.worldBadge(p, view, x, y, text, Object.assign({ glass: true }, o || {}));
    }

    /** 玻璃／薄膜邊線：柔光底＋帶光暈的細亮線。 */
    function glowEdge(p, view, a, b, col, w, glow) {
        OS.line(p, view, a, b, mix(col, COL.BG1, 0.68),
                { w: w + 4.4, arrowEnd: false });
        p.push();
        const ctx = p.drawingContext;
        ctx.shadowColor = `rgba(${col[0]},${col[1]},${col[2]},0.9)`;
        ctx.shadowBlur = view.len(glow == null ? 7 : glow, 3);
        OS.line(p, view, a, b, col, { w: w, arrowEnd: false });
        p.pop();
    }

    // ======================================================================
    // 模式 A：肥皂膜（單色光）
    // ======================================================================
    function drawFilm(p, view, st) {
        const g = filmGeometry(st);
        const x0 = g.slab.x0, x1 = g.slab.x1, top = g.slab.top, bot = g.slab.bot;
        const light = lightCol(st.lambda);
        const ctx = p.drawingContext;

        drawDarkStage(p, view, { x: 485, y: 430 }, [26, 96, 102]);

        // 薄膜本體：發光玻璃板＋波長色的薄薄染色
        glassPlate(p, view, x0, top, x1, bot, {
            edge: mix(COL.FILM_EDGE, light, 0.32),
            tint: light, tintA: 0.14, glow: 10,
        });

        // 法線（P 點的鉛直虛線）
        OS.dashed(p, view, g.normalTop, g.normalBot, mix(COL.NORMAL, COL.BG1, 0.55), { w: 3.6 });
        OS.dashed(p, view, g.normalTop, g.normalBot, COL.NORMAL, { w: 1.6 });

        // 膜厚尺標
        const midY = (top + bot) / 2;
        OS.dashed(p, view, { x: x0, y: top }, { x: FILM_DRAW.dimX, y: top }, COL.MUTE, { w: 1.4 });
        OS.dashed(p, view, { x: x0, y: bot }, { x: FILM_DRAW.dimX, y: bot }, COL.MUTE, { w: 1.4 });
        OS.line(p, view, { x: FILM_DRAW.dimX, y: top + 6 }, { x: FILM_DRAW.dimX, y: bot - 6 },
                COL.DIM, { w: 2 });
        OS.arrowHead(p, view,
            view.toScreenX(FILM_DRAW.dimX), view.toScreenY(top + 2),
            0, -1, 9, COL.DIM);
        OS.arrowHead(p, view,
            view.toScreenX(FILM_DRAW.dimX), view.toScreenY(bot - 2),
            0, 1, 9, COL.DIM);
        drawGlassLabel(p, view, FILM_DRAW.dimX, midY, `d = ${fmt(st.d, 0)} nm`,
            { size: 11, col: COL.INK, align: 'center' });

        // 光線：入射 → 上表面反射 → 折射進膜內 → 下表面反射 → 回上表面 → 兩束出射
        rayW(p, view, g.incidentFrom, g.P, COL.RAY_IN, { w: 4.6, glow: 10 });
        rayW(p, view, g.P, g.Q, light, { w: 3.6, head: 10, glow: 10 });
        rayW(p, view, g.Q, g.R, light, { w: 3.6, head: 10, glow: 10 });
        rayW(p, view, g.P, g.out1, COL.RAY_TOP, { w: 4.4, glow: 9 });
        rayW(p, view, g.R, g.out2, COL.RAY_TOP, { w: 4.4, glow: 9 });

        drawGlowDot(p, view, g.P.x, g.P.y, COL.RAY_TOP, 4.2);
        drawGlowDot(p, view, g.Q.x, g.Q.y, COL.RAY_BOT, 4.2);
        drawGlowDot(p, view, g.R.x, g.R.y, COL.RAY_TOP, 4.2);

        // 角度弧
        arcW(p, view, g.P.x, g.P.y, g.arcTheta1.r, g.arcTheta1.a0, g.arcTheta1.a1,
             COL.RAY_IN, 2.2);
        arcW(p, view, g.P.x, g.P.y, g.arcThetaR.r, g.arcThetaR.a0, g.arcThetaR.a1,
             COL.RAY_BOT, 2.2);

        const a1 = g.arcTheta1.a0 + (g.arcTheta1.a1 - g.arcTheta1.a0) / 2;
        const r1 = g.arcTheta1.r + 26;
        drawGlassLabel(p, view,
            g.P.x + r1 * Math.cos(a1), g.P.y + r1 * Math.sin(a1),
            'θ₁', { size: 11, col: COL.RAY_IN });
        const aR = g.arcThetaR.a0 + (g.arcThetaR.a1 - g.arcThetaR.a0) / 2;
        const rR = g.arcThetaR.r;
        const labR = { x: g.P.x - 48, y: g.P.y + 56 };
        OS.line(p, view,
            { x: labR.x + 24, y: labR.y - 5 },
            { x: g.P.x + rR * Math.cos(aR), y: g.P.y + rR * Math.sin(aR) },
            COL.RAY_BOT, { w: 1.4 });
        drawGlassLabel(p, view, labR.x, labR.y, 'θr',
            { size: 11, col: COL.RAY_BOT });

        // 反射光強度條（左上）：深色凹槽＋發光填充＋百分比刻度
        const bar = { x0: 170, x1: 470, y: 72, h: 22 };
        const bx = view.toScreenX(bar.x0), by = view.toScreenY(bar.y);
        const bw = view.toScreenX(bar.x1) - bx, bh = view.toScreenY(bar.y + bar.h) - by;
        p.push();
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = view.len(10, 4);
        ctx.shadowOffsetY = view.len(4, 2);
        roundedStagePath(ctx, bx, by, bw, bh, view.len(6, 3));
        ctx.fillStyle = 'rgba(5,14,16,0.92)';
        ctx.fill();
        ctx.shadowColor = 'rgba(0,0,0,0)';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        const fillW = Math.max(0, Math.min(1, st.intensity)) * (bar.x1 - bar.x0);
        if (fillW > 0.5) {
            const fpx = view.len(fillW);
            p.push();
            roundedStagePath(ctx, bx + view.len(2, 1), by + view.len(2, 1),
                              Math.max(0, bw - view.len(4, 2)), Math.max(0, bh - view.len(4, 2)),
                              view.len(5, 2));
            ctx.clip();
            const fg = ctx.createLinearGradient(bx, 0, bx + fpx, 0);
            fg.addColorStop(0, `rgba(${light[0]},${light[1]},${light[2]},0.64)`);
            fg.addColorStop(0.72, `rgba(${light[0]},${light[1]},${light[2]},0.92)`);
            fg.addColorStop(1, 'rgba(255,255,246,0.98)');
            ctx.shadowColor = `rgba(${light[0]},${light[1]},${light[2]},0.9)`;
            ctx.shadowBlur = view.len(12, 5);
            ctx.fillStyle = fg;
            ctx.fillRect(bx, by, fpx, bh);
            ctx.shadowColor = 'rgba(0,0,0,0)';
            ctx.shadowBlur = 0;
            ctx.fillStyle = 'rgba(255,255,246,0.78)';
            ctx.fillRect(bx + Math.max(0, fpx - view.len(2.2, 1.2)), by + view.len(2, 1),
                         view.len(2.2, 1.2), Math.max(0, bh - view.len(4, 2)));
            p.pop();
        }
        // 10% 刻度
        ctx.strokeStyle = 'rgba(178,205,200,0.34)';
        ctx.lineWidth = Math.max(0.8, view.len(1.0, 0.8));
        for (let i = 1; i < 10; i++) {
            const tx = bx + bw * i / 10;
            ctx.beginPath();
            ctx.moveTo(tx, by + bh - view.len(5, 2));
            ctx.lineTo(tx, by + bh - view.len(1.5, 0.8));
            ctx.stroke();
        }
        roundedStagePath(ctx, bx, by, bw, bh, view.len(6, 3));
        ctx.strokeStyle = 'rgba(170,205,202,0.72)';
        ctx.lineWidth = Math.max(1, view.len(1.6, 1));
        ctx.stroke();
        p.pop();
        drawGlassLabel(p, view, (bar.x0 + bar.x1) / 2, 42,
            `反射光強度 ${fmt(st.intensity * 100, 1)}%`,
            { size: 11, col: COL.INK });

        // 右欄介質與半波損失說明
        const ix = FILM_DRAW.infoX;
        drawGlassLabel(p, view, ix, 105, '空氣 n₀ = 1', { size: 11, col: COL.INK });
        drawGlassLabel(p, view, ix, 250, '上：半波損失', { size: 11, col: COL.RAY_TOP });
        drawGlassLabel(p, view, ix, midY, `薄膜 n = ${fmt(st.n, 2)}`,
            { size: 11, col: COL.FILM_EDGE });
        drawGlassLabel(p, view, ix, 660, '下：無半波損失', { size: 11, col: COL.RAY_BOT });
        drawGlassLabel(p, view, ix, 750, '空氣 n₀ = 1', { size: 11, col: COL.INK });

        // 垂直入射時兩束反射光重合
        if (st.theta1Deg < 0.5) {
            drawGlassLabel(p, view, 600, 250, '兩束反射光重合',
                { size: 11, col: COL.MUTE });
        }
        drawPlateFinish(p, view);
    }

    // ======================================================================
    // 模式 B：白光下的薄膜顏色
    // ======================================================================
    function drawWhite(p, view, st) {
        const g = whiteGeometry(st);
        const s = WHITE_DRAW.slab;
        const rgb = st.rgb;
        const ctx = p.drawingContext;
        const lum = luminance(rgb);

        drawDarkStage(p, view, { x: 450, y: 350 }, [44, 58, 82]);

        // 薄膜示意
        glassPlate(p, view, s.x0, s.top, s.x1, s.bot, {
            edge: COL.FILM_EDGE, tint: rgb, tintA: 0.2, glow: 8,
        });

        // 白光入射、彩色反射光
        rayW(p, view, g.incidentFrom, g.P, [243, 247, 239], { w: 4.6, glow: 10 });
        colorRayW(p, view, g.P, g.reflectedTo, rgb, { w: 4.6, arrowEnd: true, head: 12 });
        drawGlowDot(p, view, g.P.x, g.P.y, [242, 248, 242], 4.4);
        drawGlassLabel(p, view, (s.x0 + s.x1) / 2, (s.top + s.bot) / 2,
            `d = ${fmt(st.d, 0)} nm`, { size: 10, col: COL.INK });

        drawGlassLabel(p, view, 128, 122, '白光', { size: 11, col: COL.INK });
        drawGlassLabel(p, view, 405, 92, '反射光', { size: 11, col: COL.INK });

        // 看到的顏色：有反光與高光的「玻璃色球」，半徑與位置不變
        const sw = g.swatch;
        const sx = view.toScreenX(sw.cx), sy = view.toScreenY(sw.cy);
        const rr = view.len(sw.r);
        const lightRgb = [
            Math.round(rgb[0] + (255 - rgb[0]) * 0.32),
            Math.round(rgb[1] + (255 - rgb[1]) * 0.32),
            Math.round(rgb[2] + (255 - rgb[2]) * 0.32),
        ];
        const darkRgb = [
            Math.round(rgb[0] * 0.4), Math.round(rgb[1] * 0.4), Math.round(rgb[2] * 0.4),
        ];
        p.push();
        // 顏色在暗底上的環境光暈
        const halo = ctx.createRadialGradient(sx, sy, rr * 0.85, sx, sy, rr * 1.55);
        halo.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.32)`);
        halo.addColorStop(0.55, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.10)`);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(sx, sy, rr * 1.55, 0, Math.PI * 2);
        ctx.fill();

        // 玻璃球主體
        const colg = ctx.createRadialGradient(
            sx - rr * 0.32, sy - rr * 0.38, rr * 0.04, sx, sy, rr);
        colg.addColorStop(0, `rgb(${lightRgb[0]},${lightRgb[1]},${lightRgb[2]})`);
        colg.addColorStop(0.5, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`);
        colg.addColorStop(1, `rgb(${darkRgb[0]},${darkRgb[1]},${darkRgb[2]})`);
        ctx.fillStyle = colg;
        ctx.beginPath();
        ctx.arc(sx, sy, rr, 0, Math.PI * 2);
        ctx.fill();

        // 高光與底緣反光（裁在圓內）
        p.push();
        ctx.beginPath();
        ctx.arc(sx, sy, rr, 0, Math.PI * 2);
        ctx.clip();
        const spec = ctx.createRadialGradient(
            sx - rr * 0.36, sy - rr * 0.42, 0,
            sx - rr * 0.36, sy - rr * 0.42, rr * 0.62);
        spec.addColorStop(0, `rgba(255,255,255,${lum > 150 ? 0.26 : 0.34})`);
        spec.addColorStop(0.45, 'rgba(255,255,255,0.08)');
        spec.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = spec;
        ctx.fillRect(sx - rr * 1.2, sy - rr * 1.2, rr * 2.4, rr * 2.4);
        const low = ctx.createLinearGradient(0, sy + rr * 0.15, 0, sy + rr);
        low.addColorStop(0, 'rgba(220,250,242,0)');
        low.addColorStop(1, 'rgba(220,250,242,0.16)');
        ctx.fillStyle = low;
        ctx.fillRect(sx - rr, sy + rr * 0.15, rr * 2, rr * 0.85);
        // 左上月牙高光
        ctx.strokeStyle = 'rgba(255,255,255,0.42)';
        ctx.lineWidth = Math.max(1.4, rr * 0.055);
        ctx.beginPath();
        ctx.arc(sx, sy, rr * 0.8, Math.PI * 1.08, Math.PI * 1.48);
        ctx.stroke();
        p.pop();

        // 金屬感外框
        ctx.strokeStyle = 'rgba(4,10,11,0.95)';
        ctx.lineWidth = Math.max(2, rr * 0.075);
        ctx.beginPath();
        ctx.arc(sx, sy, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(190,225,220,0.5)';
        ctx.lineWidth = Math.max(0.9, rr * 0.02);
        ctx.beginPath();
        ctx.arc(sx, sy, rr - Math.max(1.4, rr * 0.045), Math.PI * 1.05, Math.PI * 1.7);
        ctx.stroke();
        p.pop();

        drawGlassLabel(p, view, sw.cx, 42, '反射光的顏色', { size: 11, col: COL.INK });
        drawGlassLabel(p, view, sw.cx, 288, `顏色：${st.colorName}`,
            { size: 13, col: COL.INK });

        // 光譜圖：先畫一塊深色儀器面板
        const gr = g.graph;
        const px0 = view.toScreenX(72), py0 = view.toScreenY(468);
        const pw = view.toScreenX(852) - px0, ph = view.toScreenY(722) - py0;
        p.push();
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = view.len(14, 6);
        ctx.shadowOffsetY = view.len(7, 3);
        roundedStagePath(ctx, px0, py0, pw, ph, view.len(8, 3));
        ctx.fillStyle = 'rgba(5,13,15,0.78)';
        ctx.fill();
        ctx.shadowColor = 'rgba(0,0,0,0)';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        roundedStagePath(ctx, px0, py0, pw, ph, view.len(8, 3));
        ctx.strokeStyle = 'rgba(160,205,198,0.28)';
        ctx.lineWidth = Math.max(1, view.len(1.2, 0.9));
        ctx.stroke();
        p.pop();
        drawGlassLabel(p, view, gr.x0, 452, '反射光譜（強度對波長）',
            { size: 11, col: COL.INK, align: 'left' });

        // 繪圖區背景與格線
        p.push();
        ctx.fillStyle = 'rgba(3,9,10,0.7)';
        ctx.fillRect(view.toScreenX(gr.x0), view.toScreenY(gr.top),
                     view.toScreenX(gr.x1) - view.toScreenX(gr.x0),
                     view.toScreenY(gr.base) - view.toScreenY(gr.top));
        ctx.strokeStyle = 'rgba(160,205,198,0.14)';
        ctx.lineWidth = Math.max(0.8, view.len(0.9, 0.8));
        for (const f of [0.25, 0.5, 0.75]) {
            const gy = gr.base - (gr.base - gr.top) * f;
            ctx.beginPath();
            ctx.moveTo(view.toScreenX(gr.x0), view.toScreenY(gy));
            ctx.lineTo(view.toScreenX(gr.x1), view.toScreenY(gy));
            ctx.stroke();
        }
        for (const tk of g.ticks) {
            ctx.strokeStyle = 'rgba(160,205,198,0.12)';
            ctx.beginPath();
            ctx.moveTo(view.toScreenX(tk.x), view.toScreenY(gr.top));
            ctx.lineTo(view.toScreenX(tk.x), view.toScreenY(gr.base));
            ctx.stroke();
        }
        p.pop();

        // 座標軸
        OS.line(p, view, { x: gr.x0, y: gr.top }, { x: gr.x0, y: gr.base }, COL.MUTE, { w: 2 });
        OS.line(p, view, { x: gr.x0, y: gr.base }, { x: gr.x1, y: gr.base }, COL.MUTE, { w: 2 });
        OS.dashed(p, view, { x: gr.x0, y: gr.top }, { x: gr.x1, y: gr.top },
            COL.NORMAL, { w: 1.2 });
        drawGlassLabel(p, view, gr.x0 - 20, gr.top, '1', { size: 9, col: COL.MUTE });
        drawGlassLabel(p, view, gr.x0 - 20, gr.base, '0', { size: 9, col: COL.MUTE });

        // 逐波長的光譜柱（同時是曲線的填色）
        const nPts = g.pts.length;
        const barW = (gr.x1 - gr.x0) / nPts;
        p.push();
        p.noStroke();
        for (let i = 0; i < nPts; i++) {
            const pt = g.pts[i];
            const hWorld = pt.y - gr.base;              // 負值
            if (Math.abs(hWorld) < 0.3) continue;
            const xLeft = gr.x0 + i * barW - barW / 2;
            p.fill(pt.col[0], pt.col[1], pt.col[2], 238);
            p.rect(view.toScreenX(xLeft), view.toScreenY(gr.base),
                   view.toScreenX(xLeft + barW) - view.toScreenX(xLeft),
                   view.toScreenY(pt.y) - view.toScreenY(gr.base));
        }
        p.pop();

        // 曲線（發光的象牙白，讓包絡線浮在光譜柱上方）
        p.push();
        ctx.shadowColor = 'rgba(232,242,235,0.7)';
        ctx.shadowBlur = view.len(7, 3);
        p.noFill();
        p.stroke(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.strokeWeight(view.len(2.3, 1.5));
        p.beginShape();
        for (const pt of g.pts) p.vertex(view.toScreenX(pt.x), view.toScreenY(pt.y));
        p.endShape();
        p.pop();

        // 彩虹參考帶（發光邊框）
        const rb = g.rainbow;
        p.push();
        p.noStroke();
        for (let lam = 380; lam < 750; lam += 2) {
            const xA = g.xAt(lam), xB = g.xAt(lam + 2);
            const c = K.wavelengthRGB(lam + 1);
            p.fill(c[0], c[1], c[2]);
            p.rect(view.toScreenX(xA), view.toScreenY(rb.y0),
                   Math.max(1, view.toScreenX(xB) - view.toScreenX(xA)),
                   view.toScreenY(rb.y1) - view.toScreenY(rb.y0));
        }
        p.pop();
        p.push();
        ctx.shadowColor = 'rgba(232,242,235,0.4)';
        ctx.shadowBlur = view.len(6, 2.5);
        ctx.strokeStyle = 'rgba(232,242,235,0.72)';
        ctx.lineWidth = Math.max(1, view.len(1.2, 0.9));
        ctx.strokeRect(view.toScreenX(gr.x0), view.toScreenY(rb.y0),
                       view.toScreenX(gr.x1) - view.toScreenX(gr.x0),
                       view.toScreenY(rb.y1) - view.toScreenY(rb.y0));
        p.pop();

        for (const tk of g.ticks) {
            OS.line(p, view, { x: tk.x, y: gr.base }, { x: tk.x, y: gr.base + 8 },
                COL.MUTE, { w: 1.6 });
            drawGlassLabel(p, view, tk.x, g.tickY, String(tk.lam),
                { size: 9, col: COL.MUTE });
        }
        drawGlassLabel(p, view, 835, g.tickY, 'λ / nm', { size: 10, col: COL.MUTE });
        drawPlateFinish(p, view);
    }

    // ======================================================================
    // 模式 C：楔形薄膜（等厚干涉）
    // ======================================================================
    function drawWedge(p, view, st) {
        const g = wedgeGeometry(st);
        const light = lightCol(st.lambda);
        const rawLight = K.wavelengthRGB(st.lambda);
        const w = g.x1 - g.ax;
        const ctx = p.drawingContext;

        drawDarkStage(p, view, { x: 460, y: 500 }, [24, 72, 86]);

        // 上玻璃板（矩形，幾何與 wedgeGeometry 一致）
        const topY = g.ay - g.topPlateH;
        glassPlate(p, view, g.ax, topY, g.x1, g.ay, {
            edge: COL.GLASS_EDGE, shadow: true, glow: 7, edgeW: 2.0,
            top: 'rgba(196,228,224,0.34)',
            upper: 'rgba(64,94,99,0.92)',
            mid: 'rgba(45,74,79,0.94)',
            lower: 'rgba(31,55,60,0.96)',
            bottom: 'rgba(116,154,154,0.72)',
        });

        // 楔形薄膜：由左尖端的深色逐漸到右端的青綠（厚端）
        const sxA = view.toScreenX(g.ax), syA = view.toScreenY(g.ay);
        const sxR = view.toScreenX(g.x1), syR = view.toScreenY(g.ay);
        const syBR = view.toScreenY(g.bottomRight.y);
        p.push();
        ctx.beginPath();
        ctx.moveTo(sxA, syA);
        ctx.lineTo(sxR, syR);
        ctx.lineTo(sxR, syBR);
        ctx.closePath();
        const fg = ctx.createLinearGradient(sxA, syA, sxR, syBR);
        fg.addColorStop(0, 'rgba(8,28,36,0.97)');
        fg.addColorStop(0.5, 'rgba(20,64,75,0.95)');
        fg.addColorStop(1, `rgba(${COL.FILM_EDGE[0]},${COL.FILM_EDGE[1]},${COL.FILM_EDGE[2]},0.86)`);
        ctx.fillStyle = fg;
        ctx.fill();
        p.push();
        ctx.beginPath();
        ctx.moveTo(sxA, syA);
        ctx.lineTo(sxR, syR);
        ctx.lineTo(sxR, syBR);
        ctx.closePath();
        ctx.clip();
        // 楔形內部的斜向反光與波長色暈
        ctx.fillStyle = 'rgba(228,255,249,0.07)';
        ctx.beginPath();
        ctx.moveTo(sxA + (sxR - sxA) * 0.55, syA);
        ctx.lineTo(sxA + (sxR - sxA) * 0.68, syA);
        ctx.lineTo(sxA + (sxR - sxA) * 0.31, syBR);
        ctx.lineTo(sxA + (sxR - sxA) * 0.18, syBR);
        ctx.closePath();
        ctx.fill();
        const tg = ctx.createLinearGradient(sxA, 0, sxR, 0);
        tg.addColorStop(0, `rgba(${rawLight[0]},${rawLight[1]},${rawLight[2]},0)`);
        tg.addColorStop(1, `rgba(${rawLight[0]},${rawLight[1]},${rawLight[2]},0.16)`);
        ctx.fillStyle = tg;
        ctx.fillRect(sxA, syA - 2, sxR - sxA, syBR - syA + 4);
        p.pop();
        p.pop();

        // 下玻璃板（斜四邊形）
        const bR = g.bottomRight;
        p.push();
        ctx.beginPath();
        ctx.moveTo(view.toScreenX(g.ax), view.toScreenY(g.ay));
        ctx.lineTo(view.toScreenX(g.x1), view.toScreenY(bR.y));
        ctx.lineTo(view.toScreenX(g.x1), view.toScreenY(bR.y + g.botPlateH));
        ctx.lineTo(view.toScreenX(g.ax), view.toScreenY(g.ay + g.botPlateH));
        ctx.closePath();
        const bg = ctx.createLinearGradient(0, view.toScreenY(bR.y), 0, view.toScreenY(bR.y + g.botPlateH));
        bg.addColorStop(0, 'rgba(70,102,107,0.9)');
        bg.addColorStop(0.5, 'rgba(42,70,75,0.94)');
        bg.addColorStop(1, 'rgba(23,44,48,0.96)');
        ctx.fillStyle = bg;
        ctx.fill();
        p.push();
        ctx.beginPath();
        ctx.moveTo(view.toScreenX(g.ax), view.toScreenY(g.ay));
        ctx.lineTo(view.toScreenX(g.x1), view.toScreenY(bR.y));
        ctx.lineTo(view.toScreenX(g.x1), view.toScreenY(bR.y + g.botPlateH));
        ctx.lineTo(view.toScreenX(g.ax), view.toScreenY(g.ay + g.botPlateH));
        ctx.closePath();
        ctx.clip();
        ctx.fillStyle = 'rgba(225,255,248,0.055)';
        ctx.beginPath();
        ctx.moveTo(view.toScreenX(g.ax + w * 0.18), view.toScreenY(g.ay));
        ctx.lineTo(view.toScreenX(g.ax + w * 0.23), view.toScreenY(g.ay));
        ctx.lineTo(view.toScreenX(g.ax + w * 0.1), view.toScreenY(g.ay + g.botPlateH + w * 0.05));
        ctx.lineTo(view.toScreenX(g.ax + w * 0.05), view.toScreenY(g.ay + g.botPlateH + w * 0.05));
        ctx.closePath();
        ctx.fill();
        p.pop();
        p.pop();

        // 邊界線（帶光暈）
        glowEdge(p, view, { x: g.ax, y: g.ay }, { x: g.x1, y: g.ay },
                 COL.FILM_EDGE, 2.6, 8);
        glowEdge(p, view, { x: g.ax, y: g.ay }, { x: g.x1, y: bR.y },
                 COL.GLASS_EDGE, 2.6, 7);
        glowEdge(p, view, { x: g.ax, y: g.ay + g.botPlateH },
                 { x: g.x1, y: bR.y + g.botPlateH }, COL.GLASS_EDGE, 1.8, 4);

        // 單色光入射與反射（示意，畫在玻璃板上方）
        for (const rx of g.rayXs) {
            rayW(p, view, { x: rx - 12, y: 92 }, { x: rx - 4, y: topY - 6 },
                 light, { w: 4.2, glow: 9, head: 11 });
            rayW(p, view, { x: rx + 4, y: topY - 6 }, { x: rx + 12, y: 92 },
                 light, { w: 4.2, glow: 9, head: 11 });
        }
        drawGlassLabel(p, view, 205, 54, `λ = ${fmt(st.lambda, 0)} nm`,
            { size: 11, col: COL.INK });
        drawGlassLabel(p, view, 690, 54, '膜厚已放大', { size: 11, col: COL.MUTE });
        drawGlassLabel(p, view, 485, topY - 18, '玻璃板', { size: 10, col: COL.GLASS_EDGE });

        // 楔角弧與 α 標籤（淡金色小扇形，讓很小的 α 看得見）
        fillPolyW(p, view, [
            { x: g.ax, y: g.ay },
            { x: g.ax + 78, y: g.ay },
            { x: g.ax + 78 * Math.cos(g.slopeAngle), y: g.ay + 78 * Math.sin(g.slopeAngle) },
        ], COL.BRIGHT, 38);
        arcW(p, view, g.ax, g.ay, 78, 0, g.slopeAngle, COL.DIM, 2.0);
        OS.dashed(p, view, { x: 178, y: 224 }, { x: g.ax + 16, y: g.ay + 3 },
            COL.NORMAL, { w: 1.4 });
        drawGlassLabel(p, view, 232, 232, `α = ${fmt(st.alphaMin, 1)}′`,
            { size: 11, col: COL.INK });

        // 俯視：等厚干涉條紋（玻璃觀察窗）
        const v = g.view;
        drawGlassLabel(p, view, v.x0, g.titleY, '俯視：等厚干涉條紋（左端 d = 0）',
            { size: 11, col: COL.INK, align: 'left' });

        const wx0 = view.toScreenX(v.x0), wy0 = view.toScreenY(v.y0);
        const wx1 = view.toScreenX(v.x1), wy1 = view.toScreenY(v.y1);
        p.push();
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = view.len(14, 6);
        ctx.shadowOffsetY = view.len(6, 3);
        ctx.fillStyle = 'rgb(4,10,13)';
        ctx.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
        ctx.shadowColor = 'rgba(0,0,0,0)';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        p.pop();

        const step = 1;
        p.push();
        p.noStroke();
        for (let x = v.x0; x < v.x1; x += step) {
            const xMm = (x - v.x0) / (v.x1 - v.x0) * st.viewMm;
            const I = K.wedgeIntensityAt(xMm, st);
            p.fill(Math.round(rawLight[0] * I), Math.round(rawLight[1] * I),
                   Math.round(rawLight[2] * I));
            const sxA2 = view.toScreenX(x);
            const sxB2 = view.toScreenX(Math.min(x + step, v.x1));
            p.rect(sxA2, view.toScreenY(v.y0),
                   Math.max(1, sxB2 - sxA2),
                   view.toScreenY(v.y1) - view.toScreenY(v.y0));
        }
        p.pop();

        // 玻璃反光（很淡，不改變條紋位置與強度）
        p.push();
        ctx.beginPath();
        ctx.rect(wx0, wy0, wx1 - wx0, wy1 - wy0);
        ctx.clip();
        ctx.fillStyle = 'rgba(230,255,250,0.035)';
        ctx.beginPath();
        ctx.moveTo(wx0 + (wx1 - wx0) * 0.55, wy0);
        ctx.lineTo(wx0 + (wx1 - wx0) * 0.68, wy0);
        ctx.lineTo(wx0 + (wx1 - wx0) * 0.42, wy1);
        ctx.lineTo(wx0 + (wx1 - wx0) * 0.29, wy1);
        ctx.closePath();
        ctx.fill();
        const topGlint = ctx.createLinearGradient(0, wy0, 0, wy0 + view.len(12, 4));
        topGlint.addColorStop(0, 'rgba(230,255,250,0.14)');
        topGlint.addColorStop(1, 'rgba(230,255,250,0)');
        ctx.fillStyle = topGlint;
        ctx.fillRect(wx0, wy0, wx1 - wx0, view.len(12, 4));
        p.pop();

        // 觀察窗框（發光）與細內框
        p.push();
        ctx.shadowColor = `rgba(${COL.FILM_EDGE[0]},${COL.FILM_EDGE[1]},${COL.FILM_EDGE[2]},0.55)`;
        ctx.shadowBlur = view.len(8, 3.5);
        ctx.strokeStyle = 'rgba(196,226,221,0.88)';
        ctx.lineWidth = Math.max(1.2, view.len(2.0, 1.4));
        ctx.strokeRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
        ctx.shadowColor = 'rgba(0,0,0,0)';
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(190,220,215,0.2)';
        ctx.lineWidth = Math.max(0.8, view.len(1.0, 0.8));
        ctx.strokeRect(wx0 + view.len(4, 2), wy0 + view.len(4, 2),
                       Math.max(0, wx1 - wx0 - view.len(8, 4)),
                       Math.max(0, wy1 - wy0 - view.len(8, 4)));
        p.pop();

        // 1 mm 刻度（只畫刻度線，兩端文字仍由原本的 0／5 mm 標籤負責）
        for (let i = 0; i <= 5; i++) {
            const tx = v.x0 + (v.x1 - v.x0) * i / 5;
            const major = i === 0 || i === 5;
            OS.line(p, view, { x: tx, y: v.y1 }, { x: tx, y: v.y1 + (major ? 10 : 5) },
                major ? COL.DIM : mix(COL.DIM, COL.BG1, 0.35), { w: major ? 1.4 : 1.0 });
        }

        // 暗紋間距尺標（太密時只放文字）
        if (g.spacingWorld >= 34) {
            OS.drawDimensionH(p, view, v.x0, v.x0 + g.spacingWorld, g.dimY,
                `Δx = ${fmt(st.spacingMm, 3)} mm`, COL.DIM,
                { labelDy: -27, extY: v.y0, glass: true });
        } else {
            drawGlassLabel(p, view, v.x1, g.dimY,
                `Δx = ${fmt(st.spacingMm, 3)} mm（條紋很密）`,
                { size: 11, col: COL.DIM, align: 'right' });
        }

        // 俯視窗兩端刻度
        drawGlassLabel(p, view, v.x0, g.tickY, '0', { size: 9, col: COL.MUTE });
        drawGlassLabel(p, view, v.x1, g.tickY, `${fmt(st.viewMm, 0)} mm`,
            { size: 9, col: COL.MUTE });
        drawPlateFinish(p, view);
    }

    // ======================================================================
    // 公式框切換（KaTeX）
    // ======================================================================
    function setFormula(mode) {
        if (typeof document === 'undefined') return;
        const holder = document.querySelector('#controlPanel div[style*="overflow-x"]');
        if (!holder) return;
        const key = K.MODES.indexOf(mode) >= 0 ? mode : 'film';
        holder.innerHTML = (typeof katex !== 'undefined')
            ? katex.renderToString(FORMULA[key], { throwOnError: false, displayMode: true })
            : `<div style="font-size:0.95rem;font-weight:700;">${FORMULA_FALLBACK[key]}</div>`;
    }

    let currentPanel = null;

    function onControl(reason, panel, key) {
        currentPanel = panel;
        setFormula(panel.mode);
    }

    function onReset(reason) {
        if (reason !== 'reset' || !currentPanel) return;
        const p = currentPanel;
        const L = K.LIMITS;
        p.set('n', L.n.def);
        p.set('d', L.d.def);
        p.set('lambda', L.lambda.def);
        p.set('theta', L.theta.def);
        p.set('alpha', L.alpha.def);
        setFormula(p.mode);
    }

    // ======================================================================
    // 組裝
    // ======================================================================
    const L = K.LIMITS;

    OS.run({
        formula: FORMULA.film,
        formulaFallback: FORMULA_FALLBACK.film,

        controls: {
            selects: [
                {
                    key: 'mode', label: '模式', def: 'film',
                    options: [
                        { v: 'film', t: MODE_LABELS.film },
                        { v: 'white', t: MODE_LABELS.white },
                        { v: 'wedge', t: MODE_LABELS.wedge },
                    ],
                },
            ],
            sliders: [
                { key: 'n', label: '薄膜折射率 $n$', unit: '',
                  min: L.n.min, max: L.n.max, step: L.n.step, def: L.n.def,
                  when: pn => true },
                { key: 'd', label: '膜厚 $d$', unit: 'nm',
                  min: L.d.min, max: L.d.max, step: L.d.step, def: L.d.def,
                  when: isDarkFilm },
                { key: 'lambda', label: '波長 $\\lambda$', unit: 'nm',
                  min: L.lambda.min, max: L.lambda.max, step: L.lambda.step, def: L.lambda.def,
                  when: isFilmOrWedge },
                { key: 'theta', label: '入射角 $\\theta_1$', unit: '°',
                  min: L.theta.min, max: L.theta.max, step: L.theta.step, def: L.theta.def,
                  when: isDarkFilm },
                { key: 'alpha', label: '楔角 $\\alpha$', unit: '′',
                  min: L.alpha.min, max: L.alpha.max, step: L.alpha.step, def: L.alpha.def,
                  when: isWedgeMode },
            ],
        },

        cards: [
            { label: '光程差 $2nd\\cos\\theta_r$', id: 'cardOpd', unit: 'nm',
              highlight: true, when: isFilm },
            { label: '反射光強度 $I/I_0$', id: 'cardIntensity', unit: '%',
              highlight: true, when: isFilm },
            { label: '狀態', id: 'cardStatus', unit: '', highlight: true, when: isFilm },
            { label: '以 $\\lambda$ 計的光程差 $q$', id: 'cardQ', unit: '', when: isFilm },
            { label: '相位差', id: 'cardPhase', unit: '°', when: isFilm },
            { label: '折射角 $\\theta_r$', id: 'cardThetaR', unit: '°', when: isFilm },

            { label: '看到的顏色', id: 'cardWColor', unit: '', highlight: true, when: isWhite },
            { label: '平均反射率', id: 'cardWMean', unit: '%', highlight: true, when: isWhite },
            { label: '最強波長', id: 'cardWDom', unit: 'nm', when: isWhite },
            { label: '光程差 $2nd\\cos\\theta_r$', id: 'cardWOpd', unit: 'nm', when: isWhite },
            { label: '折射角 $\\theta_r$', id: 'cardWThetaR', unit: '°', when: isWhite },
            { label: '膜厚 $d$', id: 'cardWD', unit: 'nm', when: isWhite },

            { label: '條紋間距 $\\Delta x$', id: 'cardSpacing', unit: 'mm',
              highlight: true, when: isWedgeMode },
            { label: '暗紋數（視窗內）', id: 'cardDarkCount', unit: '條',
              highlight: true, when: isWedgeMode },
            { label: '視窗右端膜厚', id: 'cardFarD', unit: 'nm', when: isWedgeMode },
            { label: '楔角 $\\alpha$', id: 'cardAlpha', unit: '′', when: isWedgeMode },
            { label: '波長 $\\lambda$', id: 'cardWL', unit: 'nm', when: isWedgeMode },
            { label: '折射率 $n$', id: 'cardN', unit: '', when: isWedgeMode },
        ],

        model,
        values,
        titleText,
        singleToggle: true,
        titleScale: 1.0,
        onControl,
        onReset,
        onFrame,

        draw(p, view, t, panel, sol, state) {
            const st = sol || state;
            if (st.mode === 'white') drawWhite(p, view, st);
            else if (st.mode === 'wedge') drawWedge(p, view, st);
            else drawFilm(p, view, st);
        },
    });

    // 頁面可能一載入就是別的模式的 URL／還原狀態，把公式框對齊一次
    if (typeof document !== 'undefined') {
        setTimeout(() => {
            const sel = document.getElementById('modeSelect');
            setFormula(sel ? sel.value : 'film');
        }, 0);
    }

    // ======================================================================
    // 給 headless 驗證器的出口
    // ======================================================================
    if (typeof window !== 'undefined') {
        window.__page = {
            WORLD, FILM_DRAW, WHITE_DRAW, WEDGE_DRAW, COL,
            FORMULA, FORMULA_FALLBACK, MODE_LABELS,
            isFilm, isWhite, isWedge, isDarkFilm, isWedgeMode, isFilmOrWedge,
            model, values, titleText, onFrame, onControl, onReset,
            autoFilmD, autoWedgeAlpha, triangleWave, quantized,
            filmGeometry, whiteGeometry, wedgeGeometry,
            lightCol,
        };
    }

    return {
        WORLD, FORMULA, MODE_LABELS,
        model, values, titleText, onFrame,
        autoFilmD, autoWedgeAlpha, filmGeometry, wedgeGeometry, lightCol,
    };
})();
