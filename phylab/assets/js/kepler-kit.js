/**
 * kepler-kit.js — 克卜勒行星運動定律純物理模型（無 DOM，Node 可直接載入）
 *
 * 單位制：距離 AU、時間 yr、質量 M_sun → μ = GM = 4π² AU³/yr²
 *   第一定律：橢圓軌道，太陽位於焦點 F₁(0,0)，中心 (-c, 0)，c = ae
 *   第二定律：dA/dt = πab / T = ½ r × v = 常數
 *   第三定律：T² = a³
 */
var KeplerKit = (function () {
    'use strict';

    const MU = 4 * Math.PI * Math.PI; // AU³/yr²
    const AU_YR_TO_KMS = 4.74047;

    const LIMITS = {
        a: { min: 0.4, max: 3.0,  step: 0.1,  def: 1.8 },
        e: { min: 0.0, max: 0.80, step: 0.02, def: 0.56 },
    };

    const PRESETS = {
        comet:   { label: '高離心率彗星（e=0.56）', a: 1.8, e: 0.56 },
        mercury: { label: '水星 Mercury（e=0.21）', a: 0.4, e: 0.21 },
        earth:   { label: '地球 Earth（e=0.02）',   a: 1.0, e: 0.02 },
        mars:    { label: '火星 Mars（e=0.09）',    a: 1.5, e: 0.09 },
    };
    const PRESET_ORDER = ['comet', 'mercury', 'earth', 'mars'];

    const SOLAR_PLANETS = [
        { name: '水星', a: 0.387, T: 0.241 },
        { name: '金星', a: 0.723, T: 0.615 },
        { name: '地球', a: 1.000, T: 1.000 },
        { name: '火星', a: 1.524, T: 1.881 },
        { name: '木星', a: 2.8,   T: Math.pow(2.8, 1.5) },
    ];

    function solveKeplerE(M, e) {
        let m = M % (2 * Math.PI);
        if (m < 0) m += 2 * Math.PI;
        let E = e < 0.8 ? m : Math.PI;
        for (let i = 0; i < 20; i++) {
            const f = E - e * Math.sin(E) - m;
            const fp = 1 - e * Math.cos(E);
            const dE = f / fp;
            E -= dE;
            if (Math.abs(dE) < 1e-12) break;
        }
        return E;
    }

    function orbitSummary(params) {
        const a = Math.max(0.2, params.a !== undefined ? params.a : LIMITS.a.def);
        const e = Math.max(0, Math.min(0.95, params.e !== undefined ? params.e : LIMITS.e.def));
        const b = a * Math.sqrt(1 - e * e);
        const c = a * e;
        const T = Math.pow(a, 1.5);
        const rp = a * (1 - e);
        const ra = a * (1 + e);
        const vp = Math.sqrt(MU * (2 / rp - 1 / a));
        const va = Math.sqrt(MU * (2 / ra - 1 / a));
        const dAdt = (Math.PI * a * b) / T;
        return {
            a, e, b, c, T, rp, ra,
            vp, va,
            vpKms: vp * AU_YR_TO_KMS,
            vaKms: va * AU_YR_TO_KMS,
            dAdt,
            t2: T * T,
            a3: a * a * a,
        };
    }

    function stateAt(params, t) {
        const o = orbitSummary(params);
        const M = (2 * Math.PI * (t || 0)) / o.T;
        const E = solveKeplerE(M, o.e);
        const cosE = Math.cos(E), sinE = Math.sin(E);
        const x = o.a * (cosE - o.e);
        const y = o.b * sinE;
        const r = Math.hypot(x, y);
        const theta = Math.atan2(y, x);
        // 速度（對 t 微分）
        const n = (2 * Math.PI) / o.T;
        const dEdt = n / (1 - o.e * cosE);
        const vx = -o.a * sinE * dEdt;
        const vy = o.b * cosE * dEdt;
        const speed = Math.hypot(vx, vy);
        const hAng = x * vy - y * vx; // r × v = 2 * dA/dt
        const fMag = MU / (r * r);
        return Object.assign({}, o, {
            t: t || 0, M, E, theta, x, y, r,
            vx, vy, speed, speedKms: speed * AU_YR_TO_KMS,
            hAng, fMag,
        });
    }

    function orbitPoints(params, steps) {
        const o = orbitSummary(params);
        const n = steps || 128;
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const E = (2 * Math.PI * i) / n;
            pts.push({ x: o.a * (Math.cos(E) - o.e), y: o.b * Math.sin(E) });
        }
        return pts;
    }

    function equalAreaSector(params, tStart, dt, steps) {
        const o = orbitSummary(params);
        const n = steps || 28;
        const pts = [{ x: 0, y: 0 }];
        for (let i = 0; i <= n; i++) {
            const st = stateAt(params, tStart + (dt * i) / n);
            pts.push({ x: st.x, y: st.y });
        }
        // 多邊形面積（鞋帶公式驗證真實幾何面積）
        let area2 = 0;
        for (let i = 0; i < pts.length - 1; i++) {
            area2 += pts[i].x * pts[i + 1].y - pts[i + 1].x * pts[i].y;
        }
        return { pts, area: Math.abs(area2) * 0.5, expectedArea: o.dAdt * dt };
    }

    function vtCurve(params, steps) {
        const o = orbitSummary(params);
        const n = steps || 80;
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const frac = i / n;
            const st = stateAt(params, frac * o.T);
            pts.push({ x: frac, y: st.speedKms });
        }
        return pts;
    }

    return {
        MU,
        AU_YR_TO_KMS,
        LIMITS,
        PRESETS,
        PRESET_ORDER,
        SOLAR_PLANETS,
        solveKeplerE,
        orbitSummary,
        stateAt,
        orbitPoints,
        equalAreaSector,
        vtCurve,
    };
})();
