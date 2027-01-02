/**
 * 自由落體運動（05-free-fall）純物理模組
 *
 * 零 DOM、Node 可讀（verify-free-fall.js 以 new Function 載入）。
 * 採用二次阻力 F_d = k v^2 的數值穩定閉式解：
 *   k = 0:  v(t) = g t,         h(t) = (1/2) g t^2
 *   k > 0:  v_t = sqrt(mg/k),   v(t) = v_t tanh(gt/v_t),
 *           h(t) = (v_t^2 / g) ln(cosh(gt/v_t))
 */
var FreeFallKit = (function () {
    'use strict';

    const ENVS = {
        earth:   { name: '地球', g: 9.8 },
        moon:    { name: '月球', g: 1.62 },
        mars:    { name: '火星', g: 3.71 },
        jupiter: { name: '木星', g: 24.79 },
    };

    const DEFAULTS = {
        env: 'earth',
        height: 50,
        m1: 0.2,
        m2: 5.0,
        drag: 0.0,
    };

    const LIMITS = {
        height: { min: 20,   max: 100,  step: 5 },
        m1:     { min: 0.05, max: 5.0,  step: 0.05 },
        m2:     { min: 0.5,  max: 20.0, step: 0.5 },
        drag:   { min: 0.0,  max: 0.5,  step: 0.05 },
    };

    /** 數值穩定的 ln(cosh(u))，避免 u 大時 Math.cosh 溢位 */
    function lnCosh(u) {
        const au = Math.abs(u);
        return au + Math.log(0.5 * (1 + Math.exp(-2 * au)));
    }

    function terminalSpeed(m, g, k) {
        if (k <= 1e-12) return Infinity;
        return Math.sqrt((m * g) / k);
    }

    function landingTime(H, m, g, k) {
        if (k <= 1e-12) {
            return Math.sqrt((2 * H) / g);
        }
        const vt = terminalSpeed(m, g, k);
        const z = (g * H) / (vt * vt);
        if (z > 20) {
            return (vt / g) * (z + Math.LN2);
        }
        return (vt / g) * Math.acosh(Math.exp(z));
    }

    function bodyAt(t, H, m, g, k) {
        const tLand = landingTime(H, m, g, k);
        const tc = Math.max(0, Math.min(t, tLand));
        const landed = t >= tLand - 1e-9;

        if (k <= 1e-12) {
            const drop = Math.min(H, 0.5 * g * tc * tc);
            const v = g * tc;
            return {
                drop,
                y: Math.max(0, H - drop),
                v,
                a: landed ? 0 : g,
                vt: Infinity,
                tLand,
                landed,
            };
        }

        const vt = terminalSpeed(m, g, k);
        const u = (g * tc) / vt;
        const drop = Math.min(H, ((vt * vt) / g) * lnCosh(u));
        const v = vt * Math.tanh(u);
        const a = landed ? 0 : Math.max(0, g - (k / m) * v * v);
        return {
            drop,
            y: Math.max(0, H - drop),
            v,
            a,
            vt,
            tLand,
            landed,
        };
    }

    function resolveG(env) {
        return ENVS[env] ? ENVS[env].g : ENVS.earth.g;
    }

    function state(params) {
        const p = params || {};
        const env = ENVS[p.env] ? p.env : DEFAULTS.env;
        const g = resolveG(env);
        const H = Number.isFinite(p.height) ? p.height : DEFAULTS.height;
        const m1 = Number.isFinite(p.m1) ? p.m1 : DEFAULTS.m1;
        const m2 = Number.isFinite(p.m2) ? p.m2 : DEFAULTS.m2;
        const k = Number.isFinite(p.drag) ? Math.max(0, p.drag) : DEFAULTS.drag;
        const rawT = Number.isFinite(p.t) ? Math.max(0, p.t) : 0;

        const b1 = bodyAt(rawT, H, m1, g, k);
        const b2 = bodyAt(rawT, H, m2, g, k);
        const tMax = Math.max(b1.tLand, b2.tLand);
        const t = Math.min(rawT, tMax);
        const dtLand = Math.abs(b1.tLand - b2.tLand);

        return {
            t,
            env,
            envName: ENVS[env].name,
            g,
            H,
            m1,
            m2,
            k,
            vacuum: k <= 1e-12,
            b1,
            b2,
            tMax,
            dtLand,
            allLanded: b1.landed && b2.landed,
        };
    }

    function sampleCurves(params, tEnd, n) {
        const st = state(Object.assign({}, params, { t: 0 }));
        const end = Number.isFinite(tEnd) ? tEnd : st.tMax;
        const count = Math.max(2, n || 100);
        const v1 = [], v2 = [], h1 = [], h2 = [];
        for (let i = 0; i <= count; i++) {
            const tt = (end * i) / count;
            const b1 = bodyAt(tt, st.H, st.m1, st.g, st.k);
            const b2 = bodyAt(tt, st.H, st.m2, st.g, st.k);
            v1.push({ x: tt, y: b1.v });
            v2.push({ x: tt, y: b2.v });
            h1.push({ x: tt, y: b1.drop });
            h2.push({ x: tt, y: b2.drop });
        }
        return { v1, v2, h1, h2 };
    }

    function strobePoints(params, tEnd, dt) {
        const st = state(Object.assign({}, params, { t: 0 }));
        const end = Math.max(0, Number.isFinite(tEnd) ? tEnd : st.tMax);
        const step = dt || Math.max(0.25, st.tMax / 8);
        const pts1 = [], pts2 = [];
        for (let tt = 0; tt <= end + 1e-9; tt += step) {
            const tc = Math.min(tt, end);
            const b1 = bodyAt(tc, st.H, st.m1, st.g, st.k);
            const b2 = bodyAt(tc, st.H, st.m2, st.g, st.k);
            if (tc <= b1.tLand + 1e-6) pts1.push({ t: tc, drop: b1.drop, y: b1.y });
            if (tc <= b2.tLand + 1e-6) pts2.push({ t: tc, drop: b2.drop, y: b2.y });
            if (tc === end && tt >= end - 1e-9) break;
        }
        return { pts1, pts2 };
    }

    return {
        ENVS,
        DEFAULTS,
        LIMITS,
        lnCosh,
        terminalSpeed,
        landingTime,
        bodyAt,
        state,
        sampleCurves,
        strobePoints,
    };
})();
