/**
 * 力的**純物理**模組
 *
 * 這個檔案裡沒有任何 DOM，也沒有一個 p5 呼叫。它可以在 Node 裡被整支抓進去
 * 逐位斷言（`verify-forces.js` 就是這樣做的）。
 *
 * 共用同一套向量語言：
 *
 *   💪 認識力          一個力的三要素（大小、方向、作用點）與常見的力
 *   ⚖️ 力的合成與分解   兩個力 → 一個合力；一個力 → 兩個分力
 *   ⚖️ 共點力的平衡與摩擦力（2026-12，order 24）
 *                      三力懸掛與斜面靜摩擦／下滑（只有這一頁用到的
 *                      兩個純函式，向後相容地加在這裡）
 *
 * ⚠️ **新頁（共點力的平衡與摩擦力）的 g 用課堂簡化值 10 N/kg**；
 *    上面的 `G = 9.8` 是既有兩頁沿用的值，維持不動。`inclineFrictionState`
 *    在沒給 `g` 時預設 10，頁面也明確傳入 `LIMITS.g`。
 *
 * ⚠️ **角度用數學習慣：0° 向右、90° 向上、180° 向左、−90° 向下。**
 *    回傳的向量 `{x, y}` 也是數學座標（+y 向上）。畫面是 y 向下的世界
 *    座標，所以 y 的反轉只發生在 `force-scene.js` 的繪圖出口一次——
 *    **不要在頁面裡再反轉一次**，那是「兩個尺度各自算」的溫床。
 *
 * ⚠️ **合成與分解是同一個線性方程式的兩面。**
 *    合成：`F = F1 e1 + F2 e2`（e1 = +x，e2 = 角度 θ）；
 *    分解：同一個式子，已知 F 與兩個方向 e1、e2，反解 F1、F2。
 *    兩支函式都回傳「重組後的和」，驗證器可以直接比對，不必自己再推一次。
 */
var ForceKit = (function () {
    'use strict';

    const DEG = Math.PI / 180;
    const G = 9.8;          // 重力加速度（m/s²）
    const EPS = 1e-9;

    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

    /** 把角度收進 (−180°, 180°]。滑桿與拖曳都用這一個範圍。 */
    function wrapDeg(a) {
        let x = a % 360;
        if (x <= -180) x += 360;
        if (x > 180) x -= 360;
        return x;
    }

    /** 單位向量（數學座標，+y 向上）。 */
    function unit(angleDeg) {
        const a = angleDeg * DEG;
        return { x: Math.cos(a), y: Math.sin(a) };
    }

    /** 極座標 → 向量（數學座標）。 */
    function vec(mag, angleDeg) {
        const u = unit(angleDeg);
        return { x: mag * u.x, y: mag * u.y };
    }

    const dot = (a, b) => a.x * b.x + a.y * b.y;
    const cross = (a, b) => a.x * b.y - a.y * b.x;
    const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
    const scale = (a, k) => ({ x: a.x * k, y: a.y * k });
    const len = a => Math.hypot(a.x, a.y);

    /**
     * 兩個力（作用在同一點）的合力。
     *
     * F1 沿 +x、F2 與 F1 夾 θ；回傳的 α 是合力與 F1 的夾角。
     * θ = 0° 時 F = F1 + F2；θ = 180° 時 F = |F1 − F2|；F1 = F2、
     * θ = 120° 時 F = F1（課本那個漂亮的特例）。
     */
    function resultant(F1, F2, thetaDeg) {
        const th = thetaDeg * DEG;
        const x = F1 + F2 * Math.cos(th);
        const y = F2 * Math.sin(th);
        return {
            F: Math.hypot(x, y),
            alpha: Math.atan2(y, x) / DEG,
            x, y,
        };
    }

    /**
     * 把一個力 F（方向 α）拆成沿兩個指定方向 e1、e2 的分力。
     *
     * 解的是
     *
     *     F1 e1 + F2 e2 = F
     *
     * 的 2×2 線性系統。det = sin(θ2 − θ1)：
     *
     *   · det 接近 0（兩方向平行）→ 沒有唯一解，回傳 ok:false。
     *   · 分力可以是**負的**——那表示它指向 e1／e2 的反方向，畫面照畫，
     *     卡片上的正負號就是「方向」。這不是錯誤，是這頁要教的東西。
     */
    function decomposeAlong(F, alphaDeg, d1Deg, d2Deg) {
        const e1 = unit(d1Deg);
        const e2 = unit(d2Deg);
        const det = cross(e1, e2);          // = sin(θ2 − θ1)
        const Fv = vec(F, alphaDeg);

        if (Math.abs(det) < EPS) {
            return {
                ok: false, F1: null, F2: null, det,
                e1, e2, Fx: Fv.x, Fy: Fv.y, sum: null,
            };
        }

        const F1 = cross(Fv, e2) / det;
        const F2 = cross(e1, Fv) / det;
        return {
            ok: true, F1, F2, det,
            e1, e2, Fx: Fv.x, Fy: Fv.y,
            sum: add(scale(e1, F1), scale(e2, F2)),
        };
    }

    /** 水平／豎直分量。負號保留：第三象限的力，兩個分量都是負的。 */
    function orthogonalComponents(F, alphaDeg) {
        const Fv = vec(F, alphaDeg);
        return { Fx: Fv.x, Fy: Fv.y, F };
    }

    /**
     * 斜面的旋轉座標系（數學座標）。
     *
     *   up       沿斜面向上
     *   out      垂直斜面、離開斜面（外側法線）
     *   alongDown 沿斜面向下
     *   into     垂直斜面、壓進斜面
     *
     * θ 是斜面與水平面的夾角。θ = 0 時 up = +x、out = +y（豎直向上）。
     */
    function inclineFrame(thetaDeg) {
        const up = unit(thetaDeg);
        const out = unit(thetaDeg + 90);
        return {
            up, out,
            alongDown: scale(up, -1),
            into: scale(out, -1),
        };
    }

    /**
     * 斜面上重力的兩個分量。
     *
     * 回傳的是**沿旋轉座標系的帶號純量**：
     *   alongUp   = −mg sinθ（沿斜面向上為正，所以重力是負的）
     *   out       = −mg cosθ（離開斜面為正，所以重力是負的）
     *   alongDown = +mg sinθ（大小，沿斜面向下）
     *   into      = +mg cosθ（大小，壓進斜面）
     *
     * 兩種寫法都在這裡，因為畫面要畫「向下、向內」的正向量，
     * 而驗證器要驗 `alongUp * up + out * out = (0, −W)`。
     */
    function inclineComponents(m, g, thetaDeg) {
        const g0 = g == null ? G : g;
        const t = thetaDeg * DEG;
        const W = m * g0;
        return {
            W,
            alongUp: -W * Math.sin(t),
            out: -W * Math.cos(t),
            alongDown: W * Math.sin(t),
            into: W * Math.cos(t),
        };
    }

    /** 重力大小 W = mg。 */
    function weight(m, g) {
        return m * (g == null ? G : g);
    }

    /**
     * 作用在某一點的力對轉軸（center）的力矩。
     *
     * 回傳的是**帶號**的 z 分量（世界座標 y 向下時的叉積）；卡片若只寫
     * 「力矩大小」就取絕對值。`pxPerM` 是「幾個世界單位等於一公尺」，
     * 預設 100，所以力矩單位是 N·m。
     */
    function torque(point, center, F, alphaDeg, pxPerM) {
        const k = pxPerM == null ? 100 : pxPerM;
        const rx = (point.x - center.x) / k;
        const ry = (point.y - center.y) / k;
        const f = vec(F, alphaDeg);
        // 世界座標 y 向下：力的 y 分量要取負
        return rx * (-f.y) - ry * f.x;
    }

    // ======================================================================
    // 共點力的平衡與摩擦力（order 24 那一頁；g = 10 N/kg 的課堂簡化）
    // ======================================================================

    const G_LAB = 10;       // 這個實驗採用的 g（N/kg；與既有的 9.8 分開）

    /**
     * 頁面控制項的定義域——**唯一來源**。
     * 驗證器拿頁面實際渲染的 `<input type="range">` 與這裡逐項比對。
     */
    const LIMITS = {
        g: G_LAB,
        G:      { min: 10, max: 100, step: 5,    def: 50 },
        theta1: { min: 10, max: 70,  step: 5,    def: 30 },
        theta2: { min: 10, max: 70,  step: 5,    def: 30 },
        m:      { min: 1,  max: 10,  step: 0.5,  def: 2 },
        theta:  { min: 0,  max: 45,  step: 1,    def: 20 },
        mu:     { min: 0,  max: 1.0, step: 0.05, def: 0.5 },
    };

    function finiteOr(v, fallback) {
        return (typeof v === 'number' && isFinite(v)) ? v : fallback;
    }

    /**
     * 三力懸掛（共點力平衡）。
     *
     * 兩條繩從天花板上的懸點往下交於結點，下面掛著重量 G：
     *   θ₁ 是左繩與鉛直線的夾角（繩在結點的左下方 → 張力沿繩向左上）
     *   θ₂ 是右繩與鉛直線的夾角（繩在結點的右下方 → 張力沿繩向右上）
     *
     * 角度一律是**數學角度**：0° 向右、90° 向上。
     *   T₁ 的方向角 = 90° + θ₁；T₂ 的方向角 = 90° − θ₂；G 的方向角 = −90°。
     *
     * 平衡方程（數學座標）：
     *   x：−T₁ sinθ₁ + T₂ sinθ₂ = 0
     *   y： T₁ cosθ₁ + T₂ cosθ₂ − G = 0
     * 解得 T₁ = G sinθ₂ / sin(θ₁+θ₂)、T₂ = G sinθ₁ / sin(θ₁+θ₂)。
     *
     * 退化：θ₁+θ₂ = 0° 或 180°（兩繩平行／反向）沒有唯一解 → `ok:false`、
     * T₁/T₂ 為 null（不是 NaN）。滑桿範圍 20°–140° 內永遠不會遇到。
     * 單邊 θ = 0° 是合法的：公式自然給出那一邊的張力（另一邊為 0）。
     */
    function suspendState(o) {
        o = o || {};
        const Gv = finiteOr(o.G, LIMITS.G.def);
        const th1 = finiteOr(o.theta1, LIMITS.theta1.def);
        const th2 = finiteOr(o.theta2, LIMITS.theta2.def);
        const t1 = th1 * DEG, t2 = th2 * DEG;
        const denom = Math.sin(t1 + t2);
        const angT1 = 90 + th1;
        const angT2 = 90 - th2;
        const angG = -90;

        if (!isFinite(denom) || Math.abs(denom) < EPS) {
            return {
                ok: false, G: Gv, theta1: th1, theta2: th2,
                T1: null, T2: null,
                angT1, angT2, angG,
                vT1: null, vT2: null, vG: null,
                sum: null, sumMag: null, Fx: null, Fy: null,
            };
        }

        const T1 = Gv * Math.sin(t2) / denom;
        const T2 = Gv * Math.sin(t1) / denom;
        const vT1 = vec(T1, angT1);
        const vT2 = vec(T2, angT2);
        const vG = vec(Gv, angG);
        const sum = add(add(vT1, vT2), vG);
        return {
            ok: true, G: Gv, theta1: th1, theta2: th2,
            T1, T2,
            angT1, angT2, angG,
            vT1, vT2, vG,
            sum, sumMag: len(sum),
            Fx: vT1.x + vT2.x,
            Fy: vT1.y + vT2.y - Gv,
        };
    }

    /**
     * 斜面上的摩擦力（平衡與臨界）。
     *
     * θ 是斜面與水平面的夾角（斜面往右上升）；g 預設 10 N/kg（課堂簡化）。
     * 採「最大靜摩擦係數＝滑動摩擦係數」的簡化：f_max = μN。
     *
     *   G = mg；N = mg cosθ；沿斜面重力分量 mg sinθ（沿斜面向下）
     *   靜止（mg sinθ ≤ μN）：f = mg sinθ（沿斜面向上），a = 0，合力 = 0
     *   下滑（mg sinθ > μN）：f = μN（沿斜面向上），
     *                       a = g(sinθ − μ cosθ)，合力 = mg sinθ − μN
     *   臨界角 θ_c = atan(μ)（度）；θ ≤ θ_c 靜止、θ > θ_c 下滑
     *
     * 回傳的方向角也是數學角度：
     *   G：−90°；N：90°+θ（垂直斜面、離開斜面）；
     *   f：θ（沿斜面向上）；沿斜面分力：180°+θ（向下）；
     *   垂直斜面分力：θ−90°（壓進斜面，大小也是 mg cosθ = N）。
     *
     * 邊界：μ = 0 時 θ_c = 0；θ = 0 時 f = 0 且靜止（0 ≤ 0）。
     * μ = 1、θ = 45° 時 mg sinθ = μN，仍算靜止（≤）。
     */
    function inclineFrictionState(o) {
        o = o || {};
        const m = finiteOr(o.m, LIMITS.m.def);
        const g = finiteOr(o.g, G_LAB);
        const theta = finiteOr(o.theta, LIMITS.theta.def);
        const mu = finiteOr(o.mu, LIMITS.mu.def);
        const t = theta * DEG;

        const W = m * g;
        const N = W * Math.cos(t);
        const along = W * Math.sin(t);        // 沿斜面向下的重力分量
        const fMax = mu * N;                  // 最大靜摩擦
        const sliding = along > fMax + EPS;   // 嚴格大於才下滑（相等算靜止）
        const f = sliding ? fMax : along;
        const net = sliding ? along - fMax : 0;
        const a = sliding ? g * (Math.sin(t) - mu * Math.cos(t)) : 0;
        const thetaC = Math.atan(mu) / DEG;

        const frame = inclineFrame(theta);
        const angG = -90;
        const angN = theta + 90;
        const angF = theta;
        const angAlong = theta + 180;
        const angPerp = theta - 90;

        const vG = vec(W, angG);
        const vN = vec(N, angN);
        const vF = vec(f, angF);
        const vAlong = vec(along, angAlong);
        const vPerp = vec(N, angPerp);      // mg cosθ = N（大小相同）
        const sum = add(add(vG, vN), vF);

        return {
            ok: true, m, g, theta, mu,
            G: W, N, along, fMax, f, a, net, sliding, thetaC,
            frame,
            angG, angN, angF, angAlong, angPerp,
            vG, vN, vF, vAlong, vPerp,
            sum, sumMag: len(sum),
        };
    }

    return {
        DEG, G, EPS, clamp, wrapDeg,
        unit, vec, dot, cross, add, scale, len,
        resultant, decomposeAlong, orthogonalComponents,
        inclineFrame, inclineComponents, weight, torque,
        G_LAB, LIMITS, suspendState, inclineFrictionState,
    };
})();
