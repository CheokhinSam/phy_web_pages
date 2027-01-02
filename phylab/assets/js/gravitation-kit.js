/**
 * gravitation-kit.js — 牛頓萬有引力定律純物理模型（無 DOM，Node 可直接載入）
 *
 * 單位縮放（方便直覺讀數）：
 *   質量 m₁, m₂ 以 10²⁴ kg 計（地球約 5.97 × 10²⁴ kg）
 *   距離 r 以 10⁷ m 計（地月距離約 38.4 × 10⁷ m）
 *   引力 F = G · (m₁·10²⁴) · (m₂·10²⁴) / (r·10⁷)²
 */
var GravitationKit = (function () {
    'use strict';

    const G = 6.67430e-11; // N·m²/kg²
    const M_UNIT = 1e24;   // kg
    const R_UNIT = 1e7;    // m

    const LIMITS = {
        m1: { min: 1.0, max: 10.0, step: 0.5, def: 6.0 },
        m2: { min: 1.0, max: 10.0, step: 0.5, def: 2.0 },
        r:  { min: 4.0, max: 16.0, step: 0.5, def: 8.0 },
    };

    function bodyRadius(m) {
        return 0.42 + 0.24 * Math.cbrt(Math.max(0.5, m));
    }

    function solve(params) {
        const m1 = Math.max(0.5, params.m1 !== undefined ? params.m1 : LIMITS.m1.def);
        const m2 = Math.max(0.5, params.m2 !== undefined ? params.m2 : LIMITS.m2.def);
        const r  = Math.max(1.0, params.r  !== undefined ? params.r  : LIMITS.r.def);

        const M1 = m1 * M_UNIT;
        const M2 = m2 * M_UNIT;
        const R  = r * R_UNIT;

        const F = (G * M1 * M2) / (R * R);
        const fScaled = F / 1e20; // × 10²⁰ N
        const fDoubleR = F / 4;
        const a1 = F / M1;
        const a2 = F / M2;
        const U = -(G * M1 * M2) / R;
        const rad1 = bodyRadius(m1);
        const rad2 = bodyRadius(m2);
        // 質心位於 m1, m2 之間（以原點在中心 x1=-r/2, x2=+r/2）
        const x1 = -r / 2, x2 = r / 2;
        const xCm = (m1 * x1 + m2 * x2) / (m1 + m2);

        return {
            m1, m2, r, M1, M2, R,
            F, fScaled, fDoubleR, fDoubleRScaled: fDoubleR / 1e20,
            a1, a2, accelRatio: a2 / a1,
            U, rad1, rad2, x1, x2, xCm,
        };
    }

    // 3D 重力勢阱平滑高度（負值代表凹陷）
    function potentialWellZ(x, z, x1, x2, m1, m2) {
        const soft = 1.45;
        const d1 = Math.sqrt((x - x1) * (x - x1) + z * z + soft * soft);
        const d2 = Math.sqrt((x - x2) * (x - x2) + z * z + soft * soft);
        return -0.58 * (m1 / d1 + m2 / d2);
    }

    function frCurve(params, steps) {
        const s = solve(params);
        const n = steps || 60;
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const rv = LIMITS.r.min + (LIMITS.r.max - LIMITS.r.min) * (i / n);
            const Fv = (G * s.M1 * s.M2) / ((rv * R_UNIT) * (rv * R_UNIT));
            pts.push({ x: rv, y: Fv / 1e20 });
        }
        return pts;
    }

    return {
        G,
        M_UNIT,
        R_UNIT,
        LIMITS,
        bodyRadius,
        solve,
        potentialWellZ,
        frCurve,
    };
})();
