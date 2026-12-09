/**
 * 力的**純物理**模組
 *
 * 這個檔案裡沒有任何 DOM，也沒有一個 p5 呼叫。它可以在 Node 裡被整支抓進去
 * 逐位斷言（`verify-forces.js` 就是這樣做的）。
 *
 * 兩頁共用同一套向量語言：
 *
 *   💪 認識力          一個力的三要素（大小、方向、作用點）與常見的力
 *   ⚖️ 力的合成與分解   兩個力 → 一個合力；一個力 → 兩個分力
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

    return {
        DEG, G, EPS, clamp, wrapDeg,
        unit, vec, dot, cross, add, scale, len,
        resultant, decomposeAlong, orthogonalComponents,
        inclineFrame, inclineComponents, weight, torque,
    };
})();
