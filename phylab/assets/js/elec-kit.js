/**
 * ⚡ ElecKit — 電場與電路共用純物理核心（無 DOM，Node 可驗證）
 *
 * 供 05 電場與電路各實驗頁共用，提供嚴格高中物理符號的集總元件求解：
 *   - resistor：定值色碼電阻（線性歐姆元件，I = V / R）
 *   - bulb：鎢絲小燈泡（正溫度係數 PTC 非線性，發熱後電阻增大）
 *   - led：發光二極體 LED（單向導通、門檻壓降 Vf ≈ 2.0 V）
 *   - ntc：NTC 熱敏電阻（負溫度係數，自熱後電阻下降）
 *
 * 約定：零 DOM、零 p5 實例、零微積分推導／偏微分。
 */
var ElecKit = (function () {
    'use strict';

    function clamp(v, a, b) {
        return Math.max(a, Math.min(b, v));
    }

    function softplus(u) {
        return (u > 0 ? u : 0) + Math.log(1 + Math.exp(-Math.abs(u)));
    }

    // ----------------------------------------------------------------------
    // 元件中繼資料
    // ----------------------------------------------------------------------
    const COMPONENTS = {
        resistor: {
            kind: 'resistor',
            name: '定值色碼電阻',
            short: '定值電阻',
            col: [37, 99, 235],
            isOhmic: true,
        },
        bulb: {
            kind: 'bulb',
            name: '鎢絲小燈泡',
            short: '鎢絲燈泡',
            col: [217, 119, 6],
            isOhmic: false,
        },
        led: {
            kind: 'led',
            name: '發光二極體 LED',
            short: 'LED',
            col: [220, 38, 38],
            isOhmic: false,
        },
        ntc: {
            kind: 'ntc',
            name: 'NTC 熱敏電阻',
            short: 'NTC 熱敏電阻',
            col: [13, 148, 136],
            isOhmic: false,
        },
    };

    // ----------------------------------------------------------------------
    // 純物理元件求解：solveComponent(kind, V, opts)
    // ----------------------------------------------------------------------
    function solveComponent(kind, V, opts) {
        const v = Number(V) || 0;
        const absV = Math.abs(v);
        const sign = v < 0 ? -1 : 1;

        if (kind === 'bulb') {
            // 閉合式熱平衡 PTC 模型：R = (R0 + sqrt(R0^2 + 4*R0*beta*V^2)) / 2
            // V = 0 → R = 6 Ω, I = 0
            // V = 12 → R ≈ 20.65 Ω, I ≈ 0.581 A
            const R0 = 6.0;
            const beta = 0.35;
            const R = (R0 + Math.sqrt(R0 * R0 + 4 * R0 * beta * v * v)) / 2;
            const I = v / R;
            const P = v * I;
            const T = 25 + (R / R0 - 1) * 900;
            const glow = clamp(P / 7.0, 0, 1);
            return { kind: 'bulb', V: v, I, R, P, T, glow, isOhmic: false };
        }

        if (kind === 'led') {
            // 平滑門檻導通模型，反向截止
            if (v <= 0) {
                return { kind: 'led', V: v, I: 0, R: Infinity, P: 0, T: 25, glow: 0, isOhmic: false };
            }
            const Vf = 2.0;
            const Vt = 0.22;
            const Rs = 18.0;
            const I = Vt * (softplus((v - Vf) / Vt) - softplus(-Vf / Vt)) / Rs;
            const R = I > 1e-9 ? v / I : Infinity;
            const P = v * I;
            const T = 25 + P * 3;
            const glow = clamp(I / 0.35, 0, 1);
            return { kind: 'led', V: v, I, R, P, T, glow, isOhmic: false };
        }

        if (kind === 'ntc') {
            // 負溫度係數自熱模型：電壓升高 → 自熱升溫 → 電阻下降、曲線明顯上彎
            const Rcold = 60.0;
            const Rmin = 14.0;
            const V0 = 5.5;
            const R = Rmin + (Rcold - Rmin) / (1 + (absV / V0) * (absV / V0));
            const I = v === 0 ? 0 : sign * (absV / R);
            const P = v * I;
            const T = 25 + 85 * (Rcold - R) / (Rcold - Rmin);
            const glow = clamp((T - 25) / 70, 0, 1);
            return { kind: 'ntc', V: v, I, R, P, T, glow, isOhmic: false };
        }

        // 預設：定值色碼電阻（線性歐姆元件）
        const R = Math.max(1, Number(opts && opts.R) || 20);
        const I = v / R;
        const P = v * I;
        return { kind: 'resistor', V: v, I, R, P, T: 25, glow: 0, isOhmic: true };
    }

    // ----------------------------------------------------------------------
    // I–V 理論曲線資料點
    // ----------------------------------------------------------------------
    function ivCurve(kind, vMax, opts, nPts) {
        const n = Math.max(2, Math.round(nPts || 61));
        const maxV = Number(vMax) || 12;
        const pts = [];
        for (let i = 0; i < n; i++) {
            const V = maxV * i / (n - 1);
            const s = solveComponent(kind, V, opts);
            pts.push({ x: V, y: s.I });
        }
        return pts;
    }

    // ----------------------------------------------------------------------
    // 4 環色碼表計算：resistorBands(R) → [d1, d2, mult, tol]
    // ----------------------------------------------------------------------
    const DIGIT_COLORS = [
        { name: '黑', hex: '#1e293b' },
        { name: '棕', hex: '#78350f' },
        { name: '紅', hex: '#dc2626' },
        { name: '橙', hex: '#ea580c' },
        { name: '黃', hex: '#eab308' },
        { name: '綠', hex: '#16a34a' },
        { name: '藍', hex: '#2563eb' },
        { name: '紫', hex: '#7c3aed' },
        { name: '灰', hex: '#64748b' },
        { name: '白', hex: '#f8fafc' },
    ];
    const GOLD = { name: '金', hex: '#d4af37' };
    const SILVER = { name: '銀', hex: '#94a3b8' };

    function resistorBands(R) {
        const r = Math.max(0.1, Number(R) || 20);
        let exp = Math.floor(Math.log10(r)) - 1;
        let sig = Math.round(r / Math.pow(10, exp));
        if (sig >= 100) {
            sig = Math.round(sig / 10);
            exp += 1;
        } else if (sig < 10) {
            sig = Math.round(r * 10);
            exp = -1;
        }
        const d1 = clamp(Math.floor(sig / 10), 0, 9);
        const d2 = clamp(sig % 10, 0, 9);
        let mult;
        if (exp === -1) mult = GOLD;
        else if (exp === -2) mult = SILVER;
        else mult = DIGIT_COLORS[clamp(exp, 0, 9)];
        return [
            Object.assign({}, DIGIT_COLORS[d1]),
            Object.assign({}, DIGIT_COLORS[d2]),
            Object.assign({}, mult),
            Object.assign({}, GOLD),
        ];
    }

    // ----------------------------------------------------------------------
    // 電表與動畫輔助
    // ----------------------------------------------------------------------
    function meterNeedleFraction(value, fullScale) {
        const fs = Math.max(1e-9, Number(fullScale) || 1);
        return clamp(Math.abs(Number(value) || 0) / fs, 0, 1);
    }

    function ammeterFullScale(kind, R) {
        if (kind === 'resistor') {
            const r = Number(R) || 20;
            if (r < 20) return 3;
            return 0.6;
        }
        return 0.6;
    }

    function electronSpeed(I) {
        const a = Math.abs(Number(I) || 0);
        if (a < 1e-6) return 0;
        return clamp(0.12 + a * 0.48, 0.12, 1.25);
    }

    function hasNoUniversityMath(text) {
        const s = String(text || '');
        const forbidden = ['\\partial', '\\oint', '\\nabla', '∂', '∮', 'dI/dV', 'dV/dI'];
        return forbidden.every(tok => !s.includes(tok));
    }

    // ----------------------------------------------------------------------
    // 初中核心 ①：串聯與並聯電路（58-series-parallel）
    // ----------------------------------------------------------------------
    function solveSeriesParallel(mode, V, R1, R2, fault) {
        const v = Math.max(0, Number(V) || 0);
        const r1 = Math.max(1, Number(R1) || 10);
        const r2 = Math.max(1, Number(R2) || 20);
        const f = fault || 'normal';

        if (mode === 'parallel') {
            const I1 = f === 'open1' ? 0 : v / r1;
            const I2 = f === 'open2' ? 0 : v / r2;
            const Itot = I1 + I2;
            const U1 = v;
            const U2 = v;
            const Req = Itot > 1e-12 ? v / Itot : Infinity;
            const P1 = U1 * I1;
            const P2 = U2 * I2;
            const Ptot = v * Itot;
            return {
                mode: 'parallel', fault: f, V: v, R1: r1, R2: r2,
                Req, Itot, I1, I2, U1, U2, P1, P2, Ptot,
                glow1: clamp(P1 / 4.5, 0, 1),
                glow2: clamp(P2 / 4.5, 0, 1),
            };
        }

        // 串聯
        if (f !== 'normal') {
            return {
                mode: 'series', fault: f, V: v, R1: r1, R2: r2,
                Req: Infinity, Itot: 0, I1: 0, I2: 0,
                U1: f === 'open1' ? v : 0,
                U2: f === 'open2' ? v : 0,
                P1: 0, P2: 0, Ptot: 0,
                glow1: 0, glow2: 0,
            };
        }
        const Req = r1 + r2;
        const Itot = v / Req;
        const U1 = Itot * r1;
        const U2 = Itot * r2;
        const P1 = U1 * Itot;
        const P2 = U2 * Itot;
        const Ptot = v * Itot;
        return {
            mode: 'series', fault: f, V: v, R1: r1, R2: r2,
            Req, Itot, I1: Itot, I2: Itot, U1, U2, P1, P2, Ptot,
            glow1: clamp(P1 / 4.5, 0, 1),
            glow2: clamp(P2 / 4.5, 0, 1),
        };
    }

    // ----------------------------------------------------------------------
    // 初中核心 ②：影響電阻的因素與滑動變阻器（59-resistance-rheostat）
    // ----------------------------------------------------------------------
    const MATERIALS = {
        copper:     { key: 'copper',     name: '銅',       rho: 0.017, col: '#d97706' },
        iron:       { key: 'iron',       name: '鐵',       rho: 0.10,  col: '#64748b' },
        constantan: { key: 'constantan', name: '康銅合金', rho: 0.50,  col: '#a16207' },
        nichrome:   { key: 'nichrome',   name: '鎳鉻合金', rho: 1.10,  col: '#475569' },
    };

    function solveWireResistance(material, lengthM, areaMm2, V) {
        const mat = MATERIALS[material] || MATERIALS.nichrome;
        const L = Math.max(0.5, Number(lengthM) || 5);
        const S = Math.max(0.1, Number(areaMm2) || 0.5);
        const v = Math.max(0, Number(V) || 0);
        const R_wire = mat.rho * L / S;
        const R_guard = 6.0;
        const R_tot = R_wire + R_guard;
        const I = v / R_tot;
        const U_wire = I * R_wire;
        const U_bulb = I * R_guard;
        const P_bulb = I * I * R_guard;
        const P_wire = I * I * R_wire;
        return {
            material: mat.key, matName: mat.name, rho: mat.rho, col: mat.col,
            L, S, V: v, R_wire, R_guard, R_tot, I, U_wire, U_bulb, P_bulb, P_wire,
            glow: clamp(P_bulb / 4.5, 0, 1),
        };
    }

    function solveRheostat(V, Rmax, sliderPos, wiring, Rload) {
        const v = Math.max(0, Number(V) || 0);
        const rMax = Math.max(1, Number(Rmax) || 30);
        const rLoad = Math.max(1, Number(Rload) || 10);
        const pos = clamp(Number(sliderPos), 0, 1);
        const w = wiring || 'left';
        let R_rh;
        let status = '有效調節';
        if (w === 'right') {
            R_rh = rMax * (1 - pos);
        } else if (w === 'both_up') {
            R_rh = 0;
            status = '短路無效（兩上）';
        } else if (w === 'both_down') {
            R_rh = rMax;
            status = '定值無效（兩下）';
        } else {
            R_rh = rMax * pos;
        }
        const R_tot = rLoad + R_rh;
        const I = v / R_tot;
        const U_load = I * rLoad;
        const U_rh = I * R_rh;
        const P_load = U_load * I;
        const P_rh = U_rh * I;
        return {
            V: v, Rmax: rMax, sliderPos: pos, wiring: w, Rload: rLoad,
            R_rh, R_tot, I, U_load, U_rh, P_load, P_rh, status,
            glow: clamp(P_load / 4.5, 0, 1),
        };
    }

    // ----------------------------------------------------------------------
    // 初中核心 ③：電功率與小燈泡的實際亮度（60-electric-power）
    // ----------------------------------------------------------------------
    function bulbResistance(uRated, pRated) {
        const u = Math.max(0.5, Number(uRated) || 6);
        const p = Math.max(0.1, Number(pRated) || 1.5);
        return (u * u) / p;
    }

    function solveBulbPower(mode, V, p1Rated, p2Rated, uRated) {
        const uR = Math.max(0.5, Number(uRated) || 6);
        const p1R = Math.max(0.1, Number(p1Rated) || 6);
        const p2R = Math.max(0.1, Number(p2Rated) || 1.5);
        const R1 = bulbResistance(uR, p1R);
        const R2 = bulbResistance(uR, p2R);
        const sp = solveSeriesParallel(mode, V, R1, R2, 'normal');
        const diff = sp.P1 - sp.P2;
        const brighter = Math.abs(diff) < 1e-6 ? 'equal' : (diff > 0 ? 'L1' : 'L2');
        return Object.assign({}, sp, {
            uRated: uR, p1Rated: p1R, p2Rated: p2R,
            brighter,
            glow1: clamp(sp.P1 / 6.0, 0, 1),
            glow2: clamp(sp.P2 / 6.0, 0, 1),
            over1: sp.U1 > uR * 1.15,
            over2: sp.U2 > uR * 1.15,
        });
    }

    return {
        COMPONENTS,
        MATERIALS,
        solveComponent,
        ivCurve,
        resistorBands,
        meterNeedleFraction,
        ammeterFullScale,
        electronSpeed,
        hasNoUniversityMath,
        solveSeriesParallel,
        solveWireResistance,
        solveRheostat,
        bulbResistance,
        solveBulbPower,
    };
})();
