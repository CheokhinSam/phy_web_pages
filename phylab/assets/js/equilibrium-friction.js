/**
 * ⚖️ 共點力的平衡與摩擦力
 *
 * 對應人教版必修一 3.2 摩擦力、3.5 共點力的平衡。
 * 骨架沿用 `lab-scene.js`，力的純物理在 `force-kit.js`，箭頭出口是
 * `force-scene.js` 的 `arrowFrom()`。
 *
 * 兩個模式：
 *   A. 三力懸掛（共點力平衡）  G、θ₁、θ₂  → T₁、T₂（ForceKit.suspendState）
 *   B. 斜面摩擦力（平衡與臨界） m、θ、μ    → f、μN、a（ForceKit.inclineFrictionState）
 *
 * ⚠️ **物理只有一份來源：`ForceKit.suspendState()`／`inclineFrictionState()`。**
 *    這一頁不重新推導 T₁、T₂、θ_c 或靜摩擦公式，只讀 kit 回傳的
 *    大小、方向角與狀態；卡片、黑條、箭頭、力三角形全部讀同一份 state。
 *
 * ⚠️ **g = 10 N/kg**（課堂簡化，與 `force-kit.js` 既有的 G = 9.8 分開；
 *    `LIMITS.g` 就是 10）。畫面與 md 都要寫清楚。
 *
 * ⚠️ **箭頭一律走 `Fs.arrowFrom()`**（y 軸反轉只住在 scene 模組）。
 *    標籤擺位的純幾何另外放在 `suspendLayout()`／`inclineLayout()`，
 *    兩者都從 kit 的方向角推位置，驗證器會直接餵參數檢查碰撞。
 *
 * ⚠️ **模式可見性**靠 `lab-scene.js` 的 `when(panel)`（`mode` 是下拉、
 *    非 live，切換會重算卡片）。不屬於該模式的滑桿與卡片會真的收起來。
 */
var EquilibriumFriction = (function () {
    'use strict';

    const Sc = LabScene;
    const Fk = ForceKit;
    const Fs = ForceScene;
    const DEG = Math.PI / 180;

    // ======================================================================
    // 邏輯世界與版面常數（世界座標，900 × 900；沿用 LabScene）
    // ======================================================================
    const WORLD = 900;

    // 一牛頓畫幾個世界單位。兩個模式的最大力不同，分開取。
    //   suspend：T 箭頭最多畫到繩長（見 CEIL_GAP），超過時在標籤寫 ×倍率；
    //            力三角形另外用 triScaleFor()，永遠是真實比例。
    //   incline：基本比例 4；質量大時整體降到 320 / mg，讓最大 mg 仍是
    //            320 世界單位（地面 y=480 → 箭尖最高 y=800 < 標題列 812）。
    //            封頂起點在 320/4 = 80 N（m=8），不早於滑桿的八成。
    //            同一組參數下五支箭頭共用同一個比例尺，彼此比例仍是真的。
    const SCALE = {
        suspend: 1.6,
        incline: 4.0,
        inclineMaxForce: 320,
        tri: 2.2,          // 力三角形的基本比例（比懸掛箭頭略大，窄畫布才讀得到）
        triMinG: 90,       // 力三角形的 G 邊可讀性下限（世界單位）
    };

    const SUSP = {
        cx: 270,
        ceilingY: 150,
        span: 160,                         // 兩個懸點的距離
        ceilLeft: 70, ceilRight: 470,
        ceilH: 18,
        ceilGap: 5,                        // 箭尖至少離天花板下緣幾個世界單位
        blockW: 130, blockH: 90,
        link: 45,                          // 結點到重物上緣的短繩
    };

    const TRI = {
        x: 710, y: 330,                    // 力三角形：G 的起點（A）
        titleX: 650, titleY: 240,
    };

    const INC = {
        vx: 100, vy: 480,                  // 斜面底角頂點（左下）
        base: 440,                         // 水平底邊長（θ=45° 時頂點 y=40）
        frac: 0.52,                        // 木塊在斜面上的位置（水平分率）
        blockW: 78, blockH: 46,            // 木塊縮小，讓力箭頭從表面出發就清楚可見
        arcR: 105,
        legendRight: WORLD - 14,           // 圖例靠右對齊（左側留給斜面與力箭頭）
        legendTop: 60,
        legendSample: 17,
        legendGap: 10,
    };

    const COL = {
        T: Fs.C.TENSION,
        G: Fs.C.GRAV,
        N: Fs.C.NORMAL,
        F: Fs.C.FRICTION,
        ALONG: Fs.C.F1,
        PERP: Fs.C.F2,
        INK: Fs.C.INK,
        MUTE: Fs.C.MUTE,
        GRID: Fs.C.GRID,
        CRIT: [100, 116, 139],
        CEIL: [203, 213, 225],
        CEIL_EDGE: [71, 85, 105],
        BLOCK_FILL: [254, 240, 138],
        BLOCK_INK: [180, 83, 9],
        INCLINE_FILL: [241, 245, 249],
        INCLINE_EDGE: [71, 85, 105],
        ROPE: [71, 85, 105],
    };

    const FORMULA = {
        suspend: '\\begin{aligned} T_1 &= \\frac{G\\sin\\theta_2}'
               + '{\\sin(\\theta_1+\\theta_2)} \\\\ T_2 &= \\frac{G\\sin\\theta_1}'
               + '{\\sin(\\theta_1+\\theta_2)} \\end{aligned}',
        incline: '\\begin{aligned} f_{\\text{靜}} &= mg\\sin\\theta \\le \\mu N \\\\ '
               + 'f_{\\text{滑}} &= \\mu N \\\\ '
               + '&= \\mu mg\\cos\\theta \\\\ '
               + '\\tan\\theta_c &= \\mu \\end{aligned}',
    };

    const FORMULA_FALLBACK = {
        suspend: 'T₁ = G sinθ₂ / sin(θ₁+θ₂)　T₂ = G sinθ₁ / sin(θ₁+θ₂)',
        incline: '靜止 f靜 = mg sinθ ≤ μN　下滑 f滑 = μN = μmg cosθ　tanθc = μ',
    };

    const MODE_LABELS = {
        suspend: '三力懸掛（共點力平衡）',
        incline: '斜面摩擦力（平衡與臨界）',
    };

    // ======================================================================
    // 基本小工具
    // ======================================================================
    const isSuspend = pn => pn.mode === 'suspend';
    const isIncline = pn => pn.mode === 'incline';

    function toNum(v, fallback) {
        const n = typeof v === 'number' ? v : parseFloat(v);
        return isFinite(n) ? n : fallback;
    }

    function fmt(v, d) {
        return (typeof v === 'number' && isFinite(v)) ? v.toFixed(d) : (0).toFixed(d);
    }

    function clamp(v, a, b) {
        return v < a ? a : v > b ? b : v;
    }

    /** 數學角度 → 世界方向的單位向量（與 ForceScene.arrowFrom 同一個 y 反轉）。 */
    function wdir(angleDeg) {
        const a = angleDeg * DEG;
        return { x: Math.cos(a), y: -Math.sin(a) };
    }

    // ======================================================================
    // 狀態（純函式，畫面／卡片／黑條共用；物理全部來自 ForceKit）
    // ======================================================================
    function model(t, panel) {
        if (panel.mode === 'incline') {
            const st = Fk.inclineFrictionState({
                m: toNum(panel.m, Fk.LIMITS.m.def),
                g: Fk.LIMITS.g,
                theta: toNum(panel.theta, Fk.LIMITS.theta.def),
                mu: toNum(panel.mu, Fk.LIMITS.mu.def),
            });
            return Object.assign({ mode: 'incline' }, st);
        }
        const st = Fk.suspendState({
            G: toNum(panel.G, Fk.LIMITS.G.def),
            theta1: toNum(panel.theta1, Fk.LIMITS.theta1.def),
            theta2: toNum(panel.theta2, Fk.LIMITS.theta2.def),
        });
        return Object.assign({ mode: 'suspend' }, st);
    }

    function values(t, panel, sol, st) {
        if (st.mode === 'incline') {
            return {
                cardMg: fmt(st.G, 1),
                cardN: fmt(st.N, 1),
                cardF: fmt(st.f, 1),
                cardFmax: fmt(st.fMax, 1),
                cardAlong: fmt(st.along, 1),
                cardState: st.sliding
                    ? `下滑，a = ${fmt(st.a, 1)} m/s²`
                    : '靜止',
            };
        }
        return {
            cardG: fmt(st.G, 1),
            cardT1: fmt(st.T1, 1),
            cardT2: fmt(st.T2, 1),
            cardTh1: fmt(st.theta1, 0),
            cardTh2: fmt(st.theta2, 0),
            cardSumF: fmt(st.sumMag, 1),
        };
    }

    function titleText(t, panel, st) {
        if (st.mode === 'incline') {
            if (st.sliding) {
                return `下滑：mg sinθ = ${fmt(st.along, 1)} N > μN = ${fmt(st.fMax, 1)} N，`
                     + `f = μN，a = ${fmt(st.a, 1)} m/s²`;
            }
            return `靜止：f 自動調整到 mg sinθ = ${fmt(st.f, 1)} N`
                 + ` ≤ μN = ${fmt(st.fMax, 1)} N（θc = ${fmt(st.thetaC, 1)}°）`;
        }
        if (!st.ok) return '這個角度組合沒有唯一解（兩繩平行）';
        const sym = Math.abs(st.T1 - st.T2) < 0.05;
        if (sym) {
            return `對稱懸掛：T₁ = T₂ = ${fmt(st.T1, 1)} N，ΣF = 0；`
                 + `夾角愈大，張力愈大`;
        }
        return `共點力平衡：T₁ = ${fmt(st.T1, 1)} N、T₂ = ${fmt(st.T2, 1)} N，`
             + `水平分量互相抵消（ΣF = 0）`;
    }

    // ======================================================================
    // 自動示範（onFrame）：慢掃一個有教學意義的滑桿
    // ======================================================================
    function triangleWave(t, period) {
        const p = period || 12;
        const u = ((t % p) + p) % p / p;
        return u < 0.5 ? u * 2 : 2 - u * 2;
    }

    /** 懸掛：θ₁ 在 10°–70° 之間來回（每 12 秒一趟），量化到滑桿格點 5°。 */
    function autoSuspendTheta(t) {
        const L = Fk.LIMITS.theta1;
        const raw = L.min + (L.max - L.min) * triangleWave(t, 12);
        return clamp(Math.round(raw / L.step) * L.step, L.min, L.max);
    }

    /** 斜面：θ 在 0°–45° 之間來回（每 12 秒一趟），量化到滑桿格點 1°。 */
    function autoInclineTheta(t) {
        const L = Fk.LIMITS.theta;
        const raw = L.min + (L.max - L.min) * triangleWave(t, 12);
        return clamp(Math.round(raw / L.step) * L.step, L.min, L.max);
    }

    function onFrame(t, panel) {
        if (panel.mode === 'incline') {
            const v = autoInclineTheta(t);
            if (panel.theta !== v) panel.set('theta', v);
        } else {
            const v = autoSuspendTheta(t);
            if (panel.theta1 !== v) panel.set('theta1', v);
        }
    }

    // ======================================================================
    // 文字尺寸估計（只用在標籤擺位；離畫布愈窄、世界字愈大）
    // ======================================================================
    function charW(ch) {
        if (/\s/.test(ch)) return 0.35;
        if (/[\u2E80-\u9FFF\uFF00-\uFFEF]/.test(ch)) return 1.0;
        if (/[₀₁₂₃₄₅₆₇₈₉ₜ]/.test(ch)) return 0.5;
        if (/[°]/.test(ch)) return 0.45;
        if (/[θμΣπΔ]/.test(ch)) return 0.72;
        if (/[A-Z]/.test(ch)) return 0.68;
        if (/[a-z0-9]/.test(ch)) return 0.58;
        return 0.55;
    }

    function textWidthEm(text) {
        let em = 0;
        for (const ch of String(text)) em += charW(ch);
        return em;
    }

    /** ForceScene.textW 的字級是世界 `size`，但有 12 px 下限。 */
    function fontWorld(size, scale) {
        const s = (scale && scale > 0) ? scale : 0.892;
        return Math.max(size, 12 / s);
    }

    function textBox(text, cx, cy, size, scale) {
        const fw = fontWorld(size, scale);
        const w = textWidthEm(text) * fw;
        const h = fw * 1.05;
        return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy };
    }

    function textBoxLeft(text, leftX, cy, size, scale) {
        const fw = fontWorld(size, scale);
        const w = textWidthEm(text) * fw;
        const h = fw * 1.05;
        return { x: leftX, y: cy - h / 2, w, h, cx: leftX + w / 2, cy };
    }

    function boxesOverlap(a, b, margin) {
        const m = margin == null ? 2 : margin;
        return a.x < b.x + b.w + m && a.x + a.w + m > b.x
            && a.y < b.y + b.h + m && a.y + a.h + m > b.y;
    }

    function boxInside(b, bounds) {
        return b.x >= bounds.x0 && b.y >= bounds.y0
            && b.x + b.w <= bounds.x1 && b.y + b.h <= bounds.y1;
    }

    /** 線段是否穿過矩形（Liang–Barsky）；用來避免標籤壓在箭頭／繩／斜面上。 */
    function segmentHitsBox(p, q, b, pad) {
        const pd = pad || 0;
        const xmin = b.x - pd, xmax = b.x + b.w + pd;
        const ymin = b.y - pd, ymax = b.y + b.h + pd;
        let t0 = 0, t1 = 1;
        const dx = q.x - p.x, dy = q.y - p.y;
        const edges = [
            [-dx, p.x - xmin], [dx, xmax - p.x],
            [-dy, p.y - ymin], [dy, ymax - p.y],
        ];
        for (const e of edges) {
            const pk = e[0], qk = e[1];
            if (Math.abs(pk) < 1e-12) {
                if (qk < 0) return false;
            } else {
                const r = qk / pk;
                if (pk < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
                else { if (r < t0) return false; if (r < t1) t1 = r; }
            }
        }
        return true;
    }

    /**
     * 從 anchor 往 preferred direction 找一個不撞到 obstacles／placed／
     * segments 的標籤位置。方向以 22.5° 為一格、依「和偏好方向的夾角」
     * 排序，距離由近到遠；找不到就換下一個方向。
     */
    function pickNear(text, anchor, prefDir, obstacles, placed, scale, size, segments) {
        const sz = size || 17;
        const fw = fontWorld(sz, scale);
        const hw = textWidthEm(text) * fw / 2;
        const hh = fw * 0.54;
        const bounds = { x0: 14, x1: 886, y0: 14, y1: 796 };
        const gap = Math.max(6, 4 / (scale || 0.892));
        const pref = prefDir || { x: 0, y: -1 };
        const prefL = Math.hypot(pref.x, pref.y) || 1;
        const px = pref.x / prefL, py = pref.y / prefL;
        const dirs = [];
        for (let i = 0; i < 16; i++) {
            const a = i * (Math.PI / 8);
            const ux = Math.cos(a), uy = Math.sin(a);
            dirs.push({ x: ux, y: uy, score: ux * px + uy * py });
        }
        dirs.sort((a, b) => b.score - a.score);
        const cands = [];
        for (const d of dirs) {
            const need = Math.abs(d.x) * hw + Math.abs(d.y) * hh + gap;
            for (const extra of [0, 10, 24, 42, 64, 90, 120, 160]) {
                const off = need + extra;
                cands.push({
                    x: anchor.x + d.x * off,
                    y: anchor.y + d.y * off,
                    off, score: d.score,
                });
            }
        }
        // 先挑「離錨點最近」的合法位置，避免跨著一條線跳到更遠的地方
        cands.sort((a, b) => (a.off - b.off) || (b.score - a.score));
        for (const c of cands) {
            const cx = c.x, cy = c.y;
            const b = { x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2, cx, cy };
            if (!boxInside(b, bounds)) continue;
            if ((obstacles || []).some(o => boxesOverlap(b, o))) continue;
            if ((placed || []).some(o => boxesOverlap(b, o))) continue;
            if ((segments || []).some(s => segmentHitsBox(s[0], s[1], b, 1.5))) continue;
            return { x: cx, y: cy, box: b };
        }
        const cx = clamp(anchor.x + px * 30, 50, 850);
        const cy = clamp(anchor.y + py * 30, 40, 760);
        return { x: cx, y: cy, box: { x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2, cx, cy } };
    }

    // ======================================================================
    // 懸掛模式：幾何與標籤（純函式，驗證器直接餵參數）
    // ======================================================================
    function suspGeometry(st) {
        const th1 = (st.theta1 == null ? 30 : st.theta1) * DEG;
        const th2 = (st.theta2 == null ? 30 : st.theta2) * DEG;
        const d = SUSP.span;
        const xL = SUSP.cx - d / 2;
        const xR = SUSP.cx + d / 2;
        const den = Math.sin(th1 + th2);
        const safeDen = Math.abs(den) > 1e-9 ? den : 1;
        // 左懸點到結點的繩長（交點解）
        const sL = d * Math.cos(th2) / safeDen;
        const knot = {
            x: xL + sL * Math.sin(th1),
            y: SUSP.ceilingY + sL * Math.cos(th1),
        };
        const block = {
            x: knot.x - SUSP.blockW / 2,
            y: knot.y + SUSP.link,
            w: SUSP.blockW,
            h: SUSP.blockH,
        };
        return {
            attachL: { x: xL, y: SUSP.ceilingY },
            attachR: { x: xR, y: SUSP.ceilingY },
            knot, block,
        };
    }

    function triScaleFor(st) {
        const G = Math.abs(st.G) || 1e-6;
        return Math.max(SCALE.tri, SCALE.triMinG / G);
    }

    function suspTriGeometry(st, scale) {
        const S = scale == null ? triScaleFor(st) : scale;
        const A = { x: TRI.x, y: TRI.y };
        const dG = wdir(st.angG);
        const B = { x: A.x + dG.x * st.G * S, y: A.y + dG.y * st.G * S };
        const dT1 = wdir(st.angT1);
        const C = { x: B.x + dT1.x * st.T1 * S, y: B.y + dT1.y * st.T1 * S };
        return { A, B, C, scale: S };
    }

    function fmtMult(m) {
        if (m >= 10) return m.toFixed(0);
        if (m >= 2) return m.toFixed(1);
        return m.toFixed(2);
    }

    /**
     * 懸掛張力箭頭的最大長度：沿繩方向最多畫到天花板下緣再退 ceilGap。
     * 若真實長度超過，畫到上限並在標籤寫「×倍率」；方向、比例與力三角形不變。
     */
    function ceilLimited(knot, attach, angDeg, trueLen) {
        const dir = wdir(angDeg);
        const ropeLen = Math.hypot(attach.x - knot.x, attach.y - knot.y);
        const vy = Math.abs(dir.y);
        const maxLen = vy > 1e-9
            ? Math.max(0, ropeLen - SUSP.ceilGap / vy)
            : ropeLen;
        const drawnLen = Math.min(trueLen, maxLen);
        const mult = drawnLen > 1e-9 ? trueLen / drawnLen : 1;
        const tip = {
            x: knot.x + dir.x * drawnLen,
            y: knot.y + dir.y * drawnLen,
        };
        return { dir, trueLen, maxLen, drawnLen, mult, tip };
    }

    function forceArrowText(sym, info) {
        return info.mult > 1 + 1e-9 ? `${sym}×${fmtMult(info.mult)}` : sym;
    }

    function suspendLayout(st, scale) {
        const sc = (scale && scale > 0) ? scale : 0.892;
        const geom = suspGeometry(st);
        const S = SCALE.suspend;
        const knot = geom.knot;

        const arrows = st.ok ? {
            T1: Object.assign(
                { key: 'T1', mag: st.T1, ang: st.angT1, origin: { x: knot.x, y: knot.y } },
                ceilLimited(knot, geom.attachL, st.angT1, st.T1 * S)),
            T2: Object.assign(
                { key: 'T2', mag: st.T2, ang: st.angT2, origin: { x: knot.x, y: knot.y } },
                ceilLimited(knot, geom.attachR, st.angT2, st.T2 * S)),
            G: (() => {
                const d = wdir(st.angG);
                const len = st.G * S;
                return {
                    key: 'G', mag: st.G, ang: st.angG, dir: d,
                    origin: { x: knot.x, y: knot.y },
                    trueLen: len, maxLen: len, drawnLen: len, mult: 1,
                    tip: { x: knot.x + d.x * len, y: knot.y + d.y * len },
                };
            })(),
        } : null;
        if (arrows) {
            arrows.T1.text = forceArrowText('T₁', arrows.T1);
            arrows.T2.text = forceArrowText('T₂', arrows.T2);
            arrows.G.text = 'G';
        }
        const tips = arrows ? {
            T1: arrows.T1.tip, T2: arrows.T2.tip, G: arrows.G.tip,
        } : null;
        const dirs = arrows ? {
            T1: arrows.T1.dir, T2: arrows.T2.dir, G: arrows.G.dir,
        } : null;

        const tri = st.ok ? suspTriGeometry(st) : null;
        const titleTextStr = '力三角形';
        const title = {
            text: titleTextStr,
            x: TRI.titleX, y: TRI.titleY,
            col: COL.INK, size: 18,
            box: textBox(titleTextStr, TRI.titleX, TRI.titleY, 18, sc),
        };

        const labels = [];
        const placed = [];
        const blockBox = { x: geom.block.x, y: geom.block.y, w: geom.block.w, h: geom.block.h };
        // 天花板以上（含天花板帶）不准放標籤
        const ceilKeep = {
            x: -20, y: -20, w: 940, h: SUSP.ceilingY + 26,
        };
        const baseObstacles = [blockBox, title.box, ceilKeep];
        // 標籤不能壓到的線段：兩條繩、三支力箭頭、力三角形的三邊
        const segs = [];
        if (st.ok) {
            segs.push(
                [geom.attachL, knot], [geom.attachR, knot],
                [knot, tips.T1], [knot, tips.T2], [knot, tips.G],
                [tri.A, tri.B], [tri.B, tri.C], [tri.C, tri.A]);
        }

        function add(key, text, col, anchor, prefDir, size) {
            const r = pickNear(text, anchor, prefDir, baseObstacles, placed, sc, size || 17, segs);
            const lab = {
                key, text, col, x: r.x, y: r.y, size: size || 17, box: r.box,
                anchor: { x: anchor.x, y: anchor.y },
            };
            placed.push(lab.box);
            labels.push(lab);
            return lab;
        }

        if (st.ok) {
            // 兩條繩的標籤：沿箭尖往「外側」推（T1 左、T2 右）
            const n1 = { x: dirs.T1.y, y: -dirs.T1.x };
            const n2 = { x: -dirs.T2.y, y: dirs.T2.x };
            add('T1', arrows.T1.text, COL.T, tips.T1, n1, 17);
            add('T2', arrows.T2.text, COL.T, tips.T2, n2, 17);

            // 重力標籤：放在重物右側、箭頭中段附近
            const gy = clamp(knot.y + Math.max(SUSP.link + SUSP.blockH * 0.5,
                                               st.G * S * 0.5), 70, 760);
            add('G', 'G', COL.G, { x: geom.block.x + geom.block.w, y: gy }, { x: 1, y: 0.1 }, 17);

            // 力三角形的三邊標籤
            const centroid = {
                x: (tri.A.x + tri.B.x + tri.C.x) / 3,
                y: (tri.A.y + tri.B.y + tri.C.y) / 3,
            };
            const sides = [
                { key: 'triG', text: 'G', col: COL.G, a: tri.A, b: tri.B },
                { key: 'triT1', text: 'T₁', col: COL.T, a: tri.B, b: tri.C },
                { key: 'triT2', text: 'T₂', col: COL.T, a: tri.C, b: tri.A },
            ];
            for (const sd of sides) {
                const mid = { x: (sd.a.x + sd.b.x) / 2, y: (sd.a.y + sd.b.y) / 2 };
                let dx = mid.x - centroid.x, dy = mid.y - centroid.y;
                const L = Math.hypot(dx, dy) || 1;
                dx /= L; dy /= L;
                add(sd.key, sd.text, sd.col, mid, { x: dx, y: dy }, 17);
            }
        }

        return {
            geom, tips, dirs, arrows, tri, title, labels,
            blockBox,
        };
    }

    // ======================================================================
    // 斜面模式：幾何、圖例與標籤（純函式）
    // ======================================================================
    /**
     * 同一組參數下五支箭頭共用一個比例尺（彼此比例嚴格等於力的比例）。
     * 質量大時整組縮小，讓最大 mg 仍留在世界內（230 世界單位）。
     */
    function inclineScaleFor(st) {
        const G = Math.abs(st.G) || 1e-6;
        return Math.min(SCALE.incline, SCALE.inclineMaxForce / G);
    }

    /** 從木塊中心沿 angDeg 方向走，碰到木塊表面的點（箭頭起點）。 */
    function blockSurfacePoint(geom, angDeg) {
        const d = wdir(angDeg);
        const dx = d.x * geom.upW.x + d.y * geom.upW.y;
        const dy = d.x * geom.outW.x + d.y * geom.outW.y;
        const hw = INC.blockW / 2, hh = INC.blockH / 2;
        let t = Infinity;
        if (Math.abs(dx) > 1e-12) t = Math.min(t, hw / Math.abs(dx));
        if (Math.abs(dy) > 1e-12) t = Math.min(t, hh / Math.abs(dy));
        if (!isFinite(t)) t = 0;
        return { x: geom.center.x + d.x * t, y: geom.center.y + d.y * t };
    }

    /**
     * 箭頭頭部三角形（世界座標）的三條邊。標籤避碰時把頭部也當成線段，
     * 否則標籤貼在箭尖側面會壓到三角形；公式與 ForceScene.arrowW 相同：
     * head = min(len×0.42, view.len(20,11)×k)，k 是 arrowFrom 的 head 選項。
     */
    function arrowHeadSegs(a, scale, k) {
        const sc = (scale && scale > 0) ? scale : 0.892;
        const wl = Math.hypot(a.tip.x - a.origin.x, a.tip.y - a.origin.y);
        const hk = k == null ? 1 : k;
        const head = Math.min(wl * 0.42, Math.max(20, 11 / sc) * hk);
        if (wl < 1e-9 || head < 1e-9) return [];
        const ux = (a.tip.x - a.origin.x) / wl;
        const uy = (a.tip.y - a.origin.y) / wl;
        const c = Math.cos(0.42), sn = Math.sin(0.42);
        const bx = a.tip.x - head * c * ux;
        const by = a.tip.y - head * c * uy;
        const px = -uy, py = ux;
        const p1 = { x: bx + head * sn * px, y: by + head * sn * py };
        const p2 = { x: bx - head * sn * px, y: by - head * sn * py };
        return [[a.tip, p1], [p1, p2], [p2, a.tip]];
    }

    function inclineGeometry(theta) {
        const frame = Fk.inclineFrame(theta);
        const V = { x: INC.vx, y: INC.vy };
        const upW = { x: frame.up.x, y: -frame.up.y };
        const outW = { x: frame.out.x, y: -frame.out.y };
        const slopeTop = {
            x: V.x + INC.base,
            y: V.y - INC.base * (frame.up.y / frame.up.x),
        };
        const sx = V.x + INC.base * INC.frac;
        const sy = V.y - INC.base * INC.frac * (frame.up.y / frame.up.x);
        const slopePoint = { x: sx, y: sy };
        const center = {
            x: sx + outW.x * (INC.blockH / 2),
            y: sy + outW.y * (INC.blockH / 2),
        };
        const c = Math.abs(frame.up.x), s = Math.abs(frame.up.y);
        const halfW = (INC.blockW / 2) * c + (INC.blockH / 2) * s;
        const halfH = (INC.blockW / 2) * s + (INC.blockH / 2) * c;
        const blockBox = {
            x: center.x - halfW, y: center.y - halfH,
            w: halfW * 2, h: halfH * 2,
        };
        return {
            V, slopeTop, slopePoint, center, outW, upW, blockBox,
            frame,
            // 給驗證器用：斜面線的兩個端點
            slopeA: V, slopeB: slopeTop,
        };
    }

    /** 地面線。θ≈0 時木塊坐在地面上，線在木塊底下留一個缺口，避免 mg 穿線。 */
    function groundSegments(geom, theta) {
        const x0 = geom.V.x - 30, x1 = geom.slopeTop.x + 30, y = geom.V.y;
        if (theta < 0.5) {
            const cx = geom.center.x;
            const half = INC.blockW / 2 + 14;
            return [
                [{ x: x0, y }, { x: cx - half, y }],
                [{ x: cx + half, y }, { x: x1, y }],
            ];
        }
        return [[{ x: x0, y }, { x: x1, y }]];
    }

    function legendRows(st, scale) {
        const sc = (scale && scale > 0) ? scale : 0.892;
        const fw = fontWorld(16, sc);
        const step = Math.max(28, 12 / sc * 1.5 + 8);
        const items = [
            { text: 'mg', col: COL.G, alpha: 235, kind: 'full' },
            { text: 'N', col: COL.N, alpha: 235, kind: 'full' },
            { text: 'f', col: COL.F, alpha: 235, kind: 'full' },
            { text: 'mg sinθ', col: COL.ALONG, alpha: 185, kind: 'fade' },
            { text: 'mg cosθ', col: COL.PERP, alpha: 185, kind: 'fade' },
            { text: `θc ${st.thetaC.toFixed(1)}°`, col: COL.CRIT, alpha: 220, kind: 'dash' },
        ];
        const maxTextW = Math.max(...items.map(it => textWidthEm(it.text) * fw));
        const panelW = INC.legendSample + INC.legendGap + maxTextW + 8;
        const panelX = INC.legendRight - panelW;
        const sampleX = panelX + 4;
        const textX = sampleX + INC.legendSample + INC.legendGap;
        return items.map((it, i) => {
            const y = INC.legendTop + i * step;
            const box = textBoxLeft(it.text, textX, y, 16, sc);
            return Object.assign({}, it, {
                y, box, textX, fw, step,
                sample: { x1: sampleX, x2: sampleX + INC.legendSample, y },
            });
        });
    }

    function inclineLayout(st, scale) {
        const sc = (scale && scale > 0) ? scale : 0.892;
        const geom = inclineGeometry(st.theta);
        const S = inclineScaleFor(st);
        const rows = legendRows(st, sc);
        const legendBox = {
            x: rows[0].sample.x1 - 4,
            y: rows[0].y - rowH(sc) / 2,
            w: Math.max(...rows.map(r => r.box.x + r.box.w)) - (rows[0].sample.x1 - 4) + 4,
            h: (rows[rows.length - 1].y - rows[0].y) + rowH(sc),
        };
        const legend = { rows, box: legendBox };

        const thetaText = `θ = ${st.theta.toFixed(0)}°`;
        const thetaPos = { x: geom.V.x + 70, y: geom.V.y + 34 };
        const thetaLabel = {
            text: thetaText, col: COL.INK, size: 17,
            x: thetaPos.x, y: thetaPos.y,
            box: textBox(thetaText, thetaPos.x, thetaPos.y, 17, sc),
        };

        const arrows = [];
        function arrow(key, text, mag, ang, col, alpha, labeled) {
            const d = wdir(ang);
            const origin = blockSurfacePoint(geom, ang);
            const tip = {
                x: origin.x + d.x * mag * S,
                y: origin.y + d.y * mag * S,
            };
            arrows.push({
                key, text, mag, ang, col, alpha, dir: d,
                origin, tip, scale: S, labeled: !!labeled,
            });
            return d;
        }
        const dirG = arrow('G', 'mg', st.G, st.angG, COL.G, 255, true);
        const dirN = arrow('N', 'N', st.N, st.angN, COL.N, 255, true);
        const dirF = arrow('f', 'f', st.f, st.angF, COL.F, 255, true);
        arrow('along', null, st.along, st.angAlong, COL.ALONG, 165, false);
        arrow('perp', null, st.N, st.angPerp, COL.PERP, 165, false);

        const critAng = st.thetaC;
        const critEnd = {
            x: geom.V.x + 200 * Math.cos(critAng * DEG),
            y: geom.V.y - 200 * Math.sin(critAng * DEG),
        };
        const critical = {
            angle: critAng,
            from: { x: geom.V.x, y: geom.V.y },
            to: critEnd,
            length: 200,
        };

        const ground = groundSegments(geom, st.theta);
        const labels = [];
        const placed = [];
        const blockBox = geom.blockBox;
        const obstacles = [blockBox, legendBox, thetaLabel.box];
        // 標籤不能壓到的線段：五支箭頭、斜面線、臨界虛線、地面線
        const segs = arrows.map(a => [a.origin, a.tip]);
        for (const a of arrows) {
            for (const sg of arrowHeadSegs(a, sc, a.labeled ? 1 : 0.85)) segs.push(sg);
        }
        segs.push([geom.slopeA, geom.slopeB], [critical.from, critical.to]);
        for (const gs of ground) segs.push(gs);
        function add(key, text, col, anchor, prefDir, size) {
            const r = pickNear(text, anchor, prefDir, obstacles, placed, sc, size || 17, segs);
            const lab = {
                key, text, col, x: r.x, y: r.y, size: size || 17, box: r.box,
                anchor: { x: anchor.x, y: anchor.y },
            };
            placed.push(lab.box);
            labels.push(lab);
            return lab;
        }
        // 只在箭頭畫得出來（>0）時加標籤
        if (st.G > 0) add('G', 'mg', COL.G, arrows[0].tip, dirG, 17);
        if (st.N > 0) add('N', 'N', COL.N, arrows[1].tip, dirN, 17);
        if (st.f > 0) add('f', 'f', COL.F, arrows[2].tip, dirF, 17);

        return {
            geom, legend, thetaLabel, thetaPos, arrows, critical, labels,
            blockBox, ground,
        };
    }

    function rowH(scale) {
        const sc = (scale && scale > 0) ? scale : 0.892;
        return fontWorld(16, sc) * 1.05;
    }

    // ======================================================================
    // 畫面
    // ======================================================================
    function drawBlock(p, view, cx, cy, w, h, rotRad) {
        const sx = view.toScreenX(cx);
        const sy = view.toScreenY(cy);
        p.push();
        p.translate(sx, sy);
        if (rotRad) p.rotate(rotRad);
        p.noStroke();
        Fs.fillW(p, view, COL.BLOCK_FILL);
        p.rect(-view.len(w) / 2, -view.len(h) / 2, view.len(w), view.len(h));
        p.noFill();
        Fs.strokeW(p, view, COL.BLOCK_INK, view.len(2.2, 1.5));
        p.rect(-view.len(w) / 2, -view.len(h) / 2, view.len(w), view.len(h));
        p.pop();
    }

    function drawLabel(p, view, lab) {
        if (!lab) return;
        Fs.textW(p, view, lab.x, lab.y, lab.text, lab.size || 17, lab.col, p.CENTER);
    }

    function drawSuspend(p, view, st) {
        const lay = suspendLayout(st, view.scale);
        const g = lay.geom;

        // 天花板
        p.noStroke();
        Fs.fillW(p, view, COL.CEIL);
        Fs.rectW(p, view, SUSP.ceilLeft, SUSP.ceilingY - SUSP.ceilH,
                 SUSP.ceilRight, SUSP.ceilingY);
        Fs.lineW(p, view, SUSP.ceilLeft, SUSP.ceilingY,
                 SUSP.ceilRight, SUSP.ceilingY,
                 COL.CEIL_EDGE, view.len(2.2, 1.4));

        // 兩條繩、短繩
        Fs.lineW(p, view, g.attachL.x, g.attachL.y, g.knot.x, g.knot.y,
                 COL.ROPE, view.len(2.6, 1.6));
        Fs.lineW(p, view, g.attachR.x, g.attachR.y, g.knot.x, g.knot.y,
                 COL.ROPE, view.len(2.6, 1.6));
        Fs.lineW(p, view, g.knot.x, g.knot.y,
                 g.knot.x, g.block.y,
                 COL.ROPE, view.len(2.2, 1.4));

        // 重物
        drawBlock(p, view, g.block.x + g.block.w / 2, g.block.y + g.block.h / 2,
                  g.block.w, g.block.h, 0);

        // 結點
        Fs.dotW(p, view, g.knot.x, g.knot.y, 8, COL.INK, 255);

        // 鉛直參考線與 θ₁／θ₂ 角度弧（兩角都從鉛直線量起）
        if (st.ok) {
            Fs.dashW(p, view, g.knot.x, g.knot.y,
                     g.knot.x, Math.max(SUSP.ceilingY + 30, g.knot.y - 92),
                     COL.CRIT, view.len(1.6, 1.1), 210);
            Fs.angleArc(p, view, g.knot.x, g.knot.y, 58, 90, 90 + st.theta1,
                        COL.T, view.len(2.0, 1.3), 235);
            Fs.angleArc(p, view, g.knot.x, g.knot.y, 58, 90 - st.theta2, 90,
                        COL.T, view.len(2.0, 1.3), 235);
            const a1 = (90 + st.theta1 * 0.5) * DEG;
            const a2 = (90 - st.theta2 * 0.5) * DEG;
            const rLab = 78;
            Fs.textW(p, view, g.knot.x + Math.cos(a1) * rLab,
                     g.knot.y - Math.sin(a1) * rLab, 'θ₁', 15, COL.T, p.CENTER);
            Fs.textW(p, view, g.knot.x + Math.cos(a2) * rLab,
                     g.knot.y - Math.sin(a2) * rLab, 'θ₂', 15, COL.T, p.CENTER);
            Fs.textW(p, view, g.knot.x - 8, Math.max(SUSP.ceilingY + 44, g.knot.y - 72),
                     '鉛直線', 13, COL.CRIT, p.RIGHT);
            Fs.textW(p, view, g.block.x + g.block.w / 2,
                     g.block.y + g.block.h + 28, '研究對象：結點＋重物', 14, COL.MUTE, p.CENTER);
        }

        if (st.ok) {
            // 從結點畫 T₁、T₂、G；T 箭頭若被天花板長度限制，畫 lay.arrows 的 drawnLen
            // （實際倍率寫在該箭頭標籤上，力三角形仍用真實比例）
            const arr = lay.arrows;
            Fs.arrowFrom(p, view, g.knot.x, g.knot.y, arr.T1.drawnLen, arr.T1.ang, {
                col: COL.T, w: view.len(4.4, 2.8), scale: 1, head: 0.95,
            });
            Fs.arrowFrom(p, view, g.knot.x, g.knot.y, arr.T2.drawnLen, arr.T2.ang, {
                col: COL.T, w: view.len(4.4, 2.8), scale: 1, head: 0.95,
            });
            Fs.arrowFrom(p, view, g.knot.x, g.knot.y, arr.G.drawnLen, arr.G.ang, {
                col: COL.G, w: view.len(4.6, 2.9), scale: 1, head: 0.95,
            });

            // 封閉力三角形（首尾相接：G → T₁ → T₂ 回到起點）
            const tri = lay.tri;
            const S3 = tri.scale;
            let cur = { x: tri.A.x, y: tri.A.y };
            const segs = [
                { mag: st.G, ang: st.angG, col: COL.G },
                { mag: st.T1, ang: st.angT1, col: COL.T },
                { mag: st.T2, ang: st.angT2, col: COL.T },
            ];
            for (const sg of segs) {
                const tip = Fs.arrowFrom(p, view, cur.x, cur.y, sg.mag, sg.ang, {
                    col: sg.col, w: view.len(3.6, 2.3), scale: S3, head: 0.85,
                });
                cur = { x: tip.x, y: tip.y };
            }
        }

        // 標題與標籤
        Fs.textW(p, view, lay.title.x, lay.title.y, lay.title.text,
                 lay.title.size, lay.title.col, p.CENTER);
        for (const lab of lay.labels) drawLabel(p, view, lab);
    }

    function drawIncline(p, view, st) {
        const lay = inclineLayout(st, view.scale);
        const g = lay.geom;

        // 地面／斜面三角形
        Fs.fillPolyW(p, view, [g.V, { x: g.V.x + INC.base, y: g.V.y }, g.slopeTop],
                     COL.INCLINE_FILL, 255);
        Fs.lineW(p, view, g.V.x, g.V.y, g.slopeTop.x, g.slopeTop.y,
                 COL.INCLINE_EDGE, view.len(2.8, 1.7));
        Fs.lineW(p, view, g.slopeTop.x, g.slopeTop.y,
                 g.slopeTop.x, g.V.y,
                 COL.INCLINE_EDGE, view.len(2.4, 1.5));
        for (const gs of lay.ground) {
            Fs.lineW(p, view, gs[0].x, gs[0].y, gs[1].x, gs[1].y,
                     COL.INCLINE_EDGE, view.len(2.4, 1.5));
        }

        // 角度弧與 θ
        Fs.angleArc(p, view, g.V.x, g.V.y, INC.arcR, 0, st.theta,
                    COL.MUTE, view.len(2.0, 1.3), 230);
        Fs.dashW(p, view, g.V.x, g.V.y, g.V.x + INC.arcR + 18, g.V.y,
                 COL.MUTE, view.len(1.4, 1), 200);

        // 臨界角射線（虛線）——從底角沿 θc 方向
        Fs.dashW(p, view, lay.critical.from.x, lay.critical.from.y,
                 lay.critical.to.x, lay.critical.to.y,
                 COL.CRIT, view.len(1.9, 1.2), 210);
        if (st.theta > 1) {
            Fs.textW(p, view, lay.critical.to.x + 7, lay.critical.to.y - 5,
                     'θc', 15, COL.CRIT, p.LEFT, 235);
        }

        // 木塊（貼在斜面上）
        drawBlock(p, view, g.center.x, g.center.y,
                  INC.blockW, INC.blockH, -st.theta * DEG);
        // 質心示意點（箭頭從木塊表面沿方向出發，才不會埋在木塊裡）
        Fs.dotW(p, view, g.center.x, g.center.y, 6, COL.INK, 255);

        // 最大靜摩擦上限（虛線幽靈箭頭）：靜止時比 f 長，讓學生看見「還有餘裕」
        if (st.fMax > 1e-6 && Math.abs(st.fMax - st.f) > 0.05) {
            const dirF = wdir(st.angF);
            const o = blockSurfacePoint(g, st.angF);
            const S = inclineScaleFor(st);
            Fs.dashW(p, view, o.x, o.y, o.x + dirF.x * st.fMax * S, o.y + dirF.y * st.fMax * S,
                     COL.F, view.len(2.0, 1.3), 135);
        }
        // 兩個分力（先畫、淡化），再畫 mg、N、f；全部從木塊表面起畫
        for (const a of lay.arrows) {
            if (a.labeled) continue;
            if (a.mag * a.scale < 1) continue;
            Fs.arrowFrom(p, view, a.origin.x, a.origin.y, a.mag, a.ang, {
                col: a.col, w: view.len(2.8, 1.8), a: a.alpha, scale: a.scale, head: 0.85,
            });
        }
        for (const a of lay.arrows) {
            if (!a.labeled) continue;
            if (a.mag * a.scale <= 0.5) continue;
            Fs.arrowFrom(p, view, a.origin.x, a.origin.y, a.mag, a.ang, {
                col: a.col, w: view.len(4.4, 2.8), scale: a.scale,
            });
        }

        // 圖例
        const lg = lay.legend;
        for (const r of lg.rows) {
            if (r.kind === 'dash') {
                Fs.dashW(p, view, r.sample.x1, r.sample.y, r.sample.x2, r.sample.y,
                         r.col, view.len(2.2, 1.4), r.alpha);
            } else {
                Fs.lineW(p, view, r.sample.x1, r.sample.y, r.sample.x2, r.sample.y,
                         r.col, view.len(r.kind === 'fade' ? 2.4 : 3.2, 1.8), r.alpha);
            }
            Fs.textW(p, view, r.textX, r.y, r.text, 16, r.col, p.LEFT, r.alpha);
        }

        // θ 標籤與箭頭標籤
        drawLabel(p, view, lay.thetaLabel);
        for (const lab of lay.labels) drawLabel(p, view, lab);
    }

    // ======================================================================
    // 公式框切換（KaTeX）
    // ======================================================================
    function setFormula(mode) {
        if (typeof document === 'undefined') return;
        const holder = document.querySelector('#controlPanel div[style*="overflow-x"]');
        if (!holder) return;
        const key = mode === 'incline' ? 'incline' : 'suspend';
        holder.innerHTML = (typeof katex !== 'undefined')
            ? katex.renderToString(FORMULA[key], { throwOnError: false, displayMode: true })
            : `<div style="font-size:0.95rem;font-weight:700;">${FORMULA_FALLBACK[key]}</div>`;
    }

    let currentPanel = null;

    function onControl(reason, panel, key) {
        currentPanel = panel;
        setFormula(panel.mode);
    }

    /** RESET：只在本頁把滑桿恢復預設（不改共用 lab-scene 的 reset 行為）。 */
    function onReset(reason) {
        if (reason !== 'reset' || !currentPanel) return;
        const p = currentPanel;
        const L = Fk.LIMITS;
        p.set('G', L.G.def);
        p.set('theta1', L.theta1.def);
        p.set('theta2', L.theta2.def);
        p.set('m', L.m.def);
        p.set('theta', L.theta.def);
        p.set('mu', L.mu.def);
        setFormula(p.mode);
    }

    // ======================================================================
    // 組裝
    // ======================================================================
    const L = Fk.LIMITS;

    Sc.run({
        formula: FORMULA.suspend,
        formulaFallback: FORMULA_FALLBACK.suspend,

        controls: {
            selects: [
                {
                    key: 'mode', label: '模式', def: 'suspend',
                    options: [
                        { v: 'suspend', t: MODE_LABELS.suspend },
                        { v: 'incline', t: MODE_LABELS.incline },
                    ],
                },
            ],
            sliders: [
                { key: 'G', label: '重物重力 $G$', unit: 'N',
                  min: L.G.min, max: L.G.max, step: L.G.step, def: L.G.def,
                  when: isSuspend },
                { key: 'theta1', label: '左繩與鉛直線夾角 $\\theta_1$', unit: '°',
                  min: L.theta1.min, max: L.theta1.max, step: L.theta1.step, def: L.theta1.def,
                  when: isSuspend },
                { key: 'theta2', label: '右繩與鉛直線夾角 $\\theta_2$', unit: '°',
                  min: L.theta2.min, max: L.theta2.max, step: L.theta2.step, def: L.theta2.def,
                  when: isSuspend },

                { key: 'm', label: '質量 $m$', unit: 'kg',
                  min: L.m.min, max: L.m.max, step: L.m.step, def: L.m.def,
                  when: isIncline },
                { key: 'theta', label: '斜面傾角 $\\theta$', unit: '°',
                  min: L.theta.min, max: L.theta.max, step: L.theta.step, def: L.theta.def,
                  when: isIncline },
                { key: 'mu', label: '摩擦係數 $\\mu$（靜＝滑）', unit: '',
                  min: L.mu.min, max: L.mu.max, step: L.mu.step, def: L.mu.def,
                  when: isIncline },
            ],
        },

        cards: [
            { label: '左繩張力 $T_1$', id: 'cardT1', unit: 'N', highlight: true, when: isSuspend },
            { label: '右繩張力 $T_2$', id: 'cardT2', unit: 'N', highlight: true, when: isSuspend },
            { label: '重力 $G$', id: 'cardG', unit: 'N', when: isSuspend },
            { label: '$\\theta_1$（與鉛直線夾角）', id: 'cardTh1', unit: '°', when: isSuspend },
            { label: '$\\theta_2$（與鉛直線夾角）', id: 'cardTh2', unit: '°', when: isSuspend },
            { label: '合力 $\\Sigma F$', id: 'cardSumF', unit: 'N', when: isSuspend },

            { label: '摩擦力 $f$', id: 'cardF', unit: 'N', highlight: true, when: isIncline },
            { label: '最大靜摩擦 $\\mu N$', id: 'cardFmax', unit: 'N', highlight: true, when: isIncline },
            { label: '支持力 $N$', id: 'cardN', unit: 'N', when: isIncline },
            { label: '重力 $mg$', id: 'cardMg', unit: 'N', when: isIncline },
            { label: '沿斜面分力 $mg\\sin\\theta$', id: 'cardAlong', unit: 'N', when: isIncline },
            { label: '狀態', id: 'cardState', unit: '', when: isIncline },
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
            if (state.mode === 'incline') drawIncline(p, view, state);
            else drawSuspend(p, view, state);
        },
    });

    // 頁面可能一載入就是斜面模式（例如重新整理時瀏覽器還原），把公式框對齊一次
    if (typeof document !== 'undefined') {
        setTimeout(() => {
            const sel = document.getElementById('modeSelect');
            setFormula(sel ? sel.value : 'suspend');
        }, 0);
    }

    // ======================================================================
    // 給 headless 驗證器的出口
    // ======================================================================
    if (typeof window !== 'undefined') {
        window.__page = {
            WORLD, SCALE, SUSP, TRI, INC, COL, FORMULA, FORMULA_FALLBACK,
            MODE_LABELS,
            isSuspend, isIncline,
            model, values, titleText, onFrame, onControl, onReset,
            autoSuspendTheta, autoInclineTheta, triangleWave,
            suspGeometry, triScaleFor, suspTriGeometry, suspendLayout,
            inclineGeometry, inclineScaleFor, blockSurfacePoint, groundSegments,
            legendRows, inclineLayout,
            ceilLimited, forceArrowText, fmtMult,
            textWidthEm, fontWorld, textBox, textBoxLeft, wdir,
        };
    }

    return {
        WORLD, SCALE, FORMULA, MODE_LABELS,
        model, values, titleText, onFrame,
        autoSuspendTheta, autoInclineTheta,
        suspGeometry, suspTriGeometry, suspendLayout,
        inclineGeometry, legendRows, inclineLayout,
    };
})();
