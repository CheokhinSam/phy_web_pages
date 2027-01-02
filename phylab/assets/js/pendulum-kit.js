/**
 * pendulum-kit.js — 單擺運動純物理模型（無 DOM，Node 可直接載入）
 *
 * 座標約定（與螢幕 2D 座標一致）：
 *   原點在懸點 O，+x 向右，+y 向下；θ 由鉛直向下方向逆時針量起（向右擺 θ > 0）。
 *   擺球位置：x = L sin θ，y = L cos θ。
 *   單位質量 m = 1 kg（能量單位 J/kg，力分量單位 N/kg = m/s²）。
 *
 * 精確運動方程：
 *   dθ/dt = ω
 *   dω/dt = −(g / L) sin θ − b ω
 *
 * 小角度近似（無阻尼）：
 *   ω₀ = √(g / L)，θ_lin(t) = θ₀ cos(ω₀ t)，ω_lin(t) = −θ₀ ω₀ sin(ω₀ t)
 */
var PendulumKit = (function () {
    'use strict';

    const DEG2RAD = Math.PI / 180;
    const RAD2DEG = 180 / Math.PI;
    const MAX_SUB_DT = 1 / 240;

    const LIMITS = {
        L:         { min: 0.5,  max: 4.0,  step: 0.1,  def: 2.0 },
        g:         { min: 1.0,  max: 25.0, step: 0.1,  def: 9.8 },
        theta0Deg: { min: 5,    max: 90,   step: 1,    def: 30  },
        damping:   { min: 0.0,  max: 2.0,  step: 0.05, def: 0.0 },
    };

    function normalizeParams(p) {
        p = p || {};
        const L = Math.max(0.1, p.L !== undefined ? Number(p.L) : LIMITS.L.def);
        const g = Math.max(0.1, p.g !== undefined ? Number(p.g) : LIMITS.g.def);
        const theta0Deg = Math.max(0, Math.min(170, p.theta0Deg !== undefined ? Number(p.theta0Deg) : LIMITS.theta0Deg.def));
        const damping = Math.max(0, p.damping !== undefined ? Number(p.damping) : LIMITS.damping.def);
        return { L, g, theta0Deg, theta0Rad: theta0Deg * DEG2RAD, damping };
    }

    function angularFreq(L, g) {
        return Math.sqrt(g / L);
    }

    function smallAnglePeriod(L, g) {
        return 2 * Math.PI * Math.sqrt(L / g);
    }

    function approxPeriod(L, g, theta0Rad) {
        return smallAnglePeriod(L, g) * (1 + (theta0Rad * theta0Rad) / 16);
    }

    /** 算術–幾何平均（用於精確計算第一類完全橢圓積分 K(k)）。 */
    function agm(a, b) {
        let x = a;
        let y = b;
        for (let i = 0; i < 30; i++) {
            const nx = 0.5 * (x + y);
            const ny = Math.sqrt(x * y);
            if (Math.abs(nx - ny) <= 1e-14 * Math.max(1, nx)) return nx;
            x = nx;
            y = ny;
        }
        return 0.5 * (x + y);
    }

    /** 無阻尼單擺精確週期：T = (2π / AGM(1, cos(θ₀/2))) √(L / g)。 */
    function exactPeriod(L, g, theta0Rad) {
        const c = Math.cos(Math.abs(theta0Rad) * 0.5);
        if (c <= 1e-12) return Infinity;
        return (2 * Math.PI / agm(1, c)) * Math.sqrt(L / g);
    }

    function derivatives(theta, omega, L, g, damping) {
        return {
            dTheta: omega,
            dOmega: -(g / L) * Math.sin(theta) - damping * omega,
        };
    }

    function rk4Step(theta, omega, dt, L, g, damping) {
        const k1 = derivatives(theta, omega, L, g, damping);
        const k2 = derivatives(theta + 0.5 * dt * k1.dTheta, omega + 0.5 * dt * k1.dOmega, L, g, damping);
        const k3 = derivatives(theta + 0.5 * dt * k2.dTheta, omega + 0.5 * dt * k2.dOmega, L, g, damping);
        const k4 = derivatives(theta + dt * k3.dTheta, omega + dt * k3.dOmega, L, g, damping);
        return {
            theta: theta + (dt / 6) * (k1.dTheta + 2 * k2.dTheta + 2 * k3.dTheta + k4.dTheta),
            omega: omega + (dt / 6) * (k1.dOmega + 2 * k2.dOmega + 2 * k3.dOmega + k4.dOmega),
        };
    }

    function createState(params) {
        const p = normalizeParams(params);
        return {
            theta: p.theta0Rad,
            omega: 0,
            t: 0,
            prevTheta: p.theta0Rad,
            prevT: 0,
            crossings: [],
            measuredPeriod: null,
            params: p,
        };
    }

    /** 以固定上限小步長 RK4 推進 dt 秒，並以線性內插偵測向上零交叉週期。 */
    function advance(sim, dt) {
        if (!sim || !Number.isFinite(dt) || dt <= 0) return sim;
        const p = sim.params;
        const steps = Math.max(1, Math.ceil(dt / MAX_SUB_DT));
        const h = dt / steps;

        for (let i = 0; i < steps; i++) {
            const prevTheta = sim.theta;
            const prevT = sim.t;
            const next = rk4Step(sim.theta, sim.omega, h, p.L, p.g, p.damping);
            const nextT = prevT + h;

            sim.prevTheta = prevTheta;
            sim.prevT = prevT;
            sim.theta = next.theta;
            sim.omega = next.omega;
            sim.t = nextT;

            // 由負轉正穿越平衡點（θ = 0），每個完整週期只會發生一次
            if (prevTheta < 0 && next.theta >= 0 && Math.abs(next.theta - prevTheta) > 1e-12) {
                const frac = (0 - prevTheta) / (next.theta - prevTheta);
                const tc = prevT + frac * h;
                sim.crossings.push(tc);
                if (sim.crossings.length > 12) sim.crossings.shift();
                if (sim.crossings.length >= 2) {
                    const period = tc - sim.crossings[sim.crossings.length - 2];
                    if (period > 0.1 && period < 30) sim.measuredPeriod = period;
                }
            }
        }
        return sim;
    }

    /**
     * 單位質量（m = 1 kg）擺球受力分解（+x 向右，+y 向下）：
     *   ftVec + frVec === mgVec
     *   tensionVec + frVec === (−Lω² sin θ, −Lω² cos θ)（向心力）
     */
    function forces(theta, omega, L, g) {
        const s = Math.sin(theta);
        const c = Math.cos(theta);
        const T = g * c + L * omega * omega;
        const Ft = -g * s;
        const Fr = g * c;
        return {
            T,
            Ft,
            Fr,
            mg: g,
            mgVec:      { x: 0,      y: g },
            ftVec:      { x: Ft * c, y: -Ft * s },
            frVec:      { x: Fr * s, y: Fr * c },
            tensionVec: { x: -T * s, y: -T * c },
        };
    }

    /** 單位質量能量（J/kg）。 */
    function energies(theta, omega, L, g, theta0Rad) {
        const ke = 0.5 * L * L * omega * omega;
        const pe = g * L * (1 - Math.cos(theta));
        const e0 = g * L * (1 - Math.cos(theta0Rad));
        return { ke, pe, total: ke + pe, e0 };
    }

    /** 擺球幾何位置（單一真相）。 */
    function bobPosition(ox, oy, rodLen, theta) {
        return {
            x: ox + rodLen * Math.sin(theta),
            y: oy + rodLen * Math.cos(theta),
        };
    }

    /** 無阻尼小角度簡諧近似解析解。 */
    function smallAngleAt(params, t) {
        const p = normalizeParams(params);
        const w0 = angularFreq(p.L, p.g);
        const theta = p.theta0Rad * Math.cos(w0 * t);
        const omega = -p.theta0Rad * w0 * Math.sin(w0 * t);
        return { theta, thetaDeg: theta * RAD2DEG, omega, w0 };
    }

    function smallAngleWave(params, tStart, tEnd, steps) {
        const n = steps || 180;
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const t = tStart + ((tEnd - tStart) * i) / n;
            const lin = smallAngleAt(params, t);
            pts.push({ x: t, y: lin.thetaDeg });
        }
        return pts;
    }

    function smallAngleEllipse(params, steps) {
        const p = normalizeParams(params);
        const w0 = angularFreq(p.L, p.g);
        const n = steps || 120;
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const ph = (2 * Math.PI * i) / n;
            pts.push({
                x: p.theta0Deg * Math.cos(ph),
                y: -p.theta0Rad * w0 * Math.sin(ph),
            });
        }
        return pts;
    }

    function snapshot(params, sim) {
        const p = normalizeParams(params);
        const s = sim || createState(p);
        const omega0 = angularFreq(p.L, p.g);
        const T0 = smallAnglePeriod(p.L, p.g);
        const Tapprox = approxPeriod(p.L, p.g, p.theta0Rad);
        const Texact = exactPeriod(p.L, p.g, p.theta0Rad);
        const f = forces(s.theta, s.omega, p.L, p.g);
        const e = energies(s.theta, s.omega, p.L, p.g, p.theta0Rad);
        const lin = smallAngleAt(p, s.t);
        const omegaMax = Math.sqrt(Math.max(1e-6, (2 * p.g / p.L) * (1 - Math.cos(p.theta0Rad))));

        return {
            params: p,
            t: s.t,
            theta: s.theta,
            thetaDeg: s.theta * RAD2DEG,
            omega: s.omega,
            omega0,
            omegaMax: Math.max(omegaMax, p.theta0Rad * omega0),
            T0,
            Tapprox,
            Texact,
            measuredPeriod: s.measuredPeriod,
            forces: f,
            energy: e,
            smallAngle: lin,
        };
    }

    return {
        DEG2RAD, RAD2DEG, MAX_SUB_DT, LIMITS,
        normalizeParams, angularFreq, smallAnglePeriod, approxPeriod, agm, exactPeriod,
        derivatives, rk4Step, createState, advance,
        forces, energies, bobPosition,
        smallAngleAt, smallAngleWave, smallAngleEllipse, snapshot,
    };
})();
