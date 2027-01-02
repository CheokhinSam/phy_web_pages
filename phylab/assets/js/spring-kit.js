/**
 * spring-kit.js — 彈簧振子（水平＋豎直同台對比）純物理模型（無 DOM，Node 可直接載入）
 *
 * 課本標準簡諧振動方程（無阻尼 ζ = 0 時）：
 *   x(t) = A sin(ωt + φ)
 *   v(t) = Aω cos(ωt + φ)
 *   a(t) = −Aω² sin(ωt + φ) = −ω²x
 *   ω = √(k / m)，T = 2π √(m / k)
 *   豎直靜平衡伸長量 Δx₀ = mg / k（重力只移動平衡位置，不改週期）
 */
var SpringKit = (function () {
    'use strict';

    const G = 9.8;
    const L0 = 2.0;

    const LIMITS = {
        m:      { min: 0.5, max: 5.0,  step: 0.5,  def: 1.0 },
        k:      { min: 5.0, max: 50.0, step: 2.5,  def: 20.0 },
        g:      { min: 0.0, max: 20.0, step: 0.2,  def: 9.8 },
        amp:    { min: 0.2, max: 1.2,  step: 0.05, def: 0.8 },
        phiDeg: { min: 0,   max: 360,  step: 15,   def: 0 },
        zeta:   { min: 0.0, max: 0.25, step: 0.01, def: 0.0 },
    };

    function solve(params) {
        const mode = params.mode === 'vertical' ? 'vertical' : 'horizontal';
        const m = Math.max(0.1, params.m !== undefined ? params.m : LIMITS.m.def);
        const k = Math.max(1.0, params.k !== undefined ? params.k : LIMITS.k.def);
        const g = Math.max(0, params.g !== undefined ? params.g : G);
        const amp = Math.max(0.05, params.amp !== undefined ? params.amp : LIMITS.amp.def);
        const phiDeg = params.phiDeg !== undefined ? params.phiDeg : LIMITS.phiDeg.def;
        const phi = (phiDeg * Math.PI) / 180;
        const zeta = Math.max(0, Math.min(0.95, params.zeta !== undefined ? params.zeta : LIMITS.zeta.def));

        const omega0 = Math.sqrt(k / m);
        const T = (2 * Math.PI) / omega0;
        const f = 1 / T;
        const eqExtV = (m * g) / k; // 豎直靜平衡伸長量
        const eqExt = mode === 'horizontal' ? 0 : eqExtV;
        const fGravV = m * g;
        const fGrav = mode === 'vertical' ? fGravV : 0;
        const gamma = zeta * omega0;
        const omegaD = omega0 * Math.sqrt(Math.max(1e-6, 1 - zeta * zeta));

        return { mode, m, k, g, amp, phiDeg, phi, zeta, omega0, T, f, eqExt, eqExtV, fGrav, fGravV, gamma, omegaD };
    }

    function stateAt(params, t) {
        const s = solve(params);
        const curT = Math.max(0, t || 0);
        const env = Math.exp(-s.gamma * curT);
        const theta = s.omegaD * curT + s.phi;
        const sinT = Math.sin(theta), cosT = Math.cos(theta);

        // 課本標準方程 x(t) = A e^(−γt) sin(ω_d t + φ)
        const x = s.amp * env * sinT;
        const v = s.amp * env * (s.omegaD * cosT - s.gamma * sinT);
        const a = s.amp * env * ((s.gamma * s.gamma - s.omegaD * s.omegaD) * sinT - 2 * s.gamma * s.omegaD * cosT);
        const fNet = s.m * a;

        const ek = 0.5 * s.m * v * v;
        const epEff = 0.5 * s.k * x * x;
        const eTotalH = ek + epEff;

        // 豎直總能量（以平衡位置 O 為重力勢能零點，無阻尼時嚴格守恆）
        const totalExtV = s.eqExtV + x;
        const fGravV = s.fGravV;         // 向下為正
        const fSpringV = -s.k * totalExtV; // 伸長時向上（負值）
        const epSpringV = 0.5 * s.k * totalExtV * totalExtV;
        const epGravV = -s.m * s.g * x;
        const eTotalV = ek + epSpringV + epGravV;
        const eMech0 = 0.5 * s.k * s.amp * s.amp;

        return Object.assign({}, s, {
            t: curT, theta, x, v, a, fNet,
            fGravV, fSpringV,
            ek, epEff, eTotalH,
            totalExtV, epSpringV, epGravV, eTotalV,
            eTotal: s.mode === 'vertical' ? eTotalV : eTotalH,
            eMech0,
        });
    }

    function waveSeries(params, tMax, steps, tStart) {
        const T = tMax || 6.0;
        const n = steps || 120;
        const t0 = tStart || 0;
        const xPts = [], vPts = [], aPts = [];
        for (let i = 0; i <= n; i++) {
            const ti = t0 + (T * i) / n;
            const st = stateAt(params, ti);
            xPts.push({ x: ti, y: st.x });
            vPts.push({ x: ti, y: st.v });
            aPts.push({ x: ti, y: st.a });
        }
        return { xPts, vPts, aPts };
    }

    return { G, L0, LIMITS, solve, stateAt, waveSeries };
})();
