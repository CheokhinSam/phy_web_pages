/**
 * newton2-kit.js — 牛頓第二運動定律純物理模型（無 DOM，Node 可直接載入）
 *
 * 雙模式：
 *   1. pulley（滑輪鉤碼小車）：
 *        driveF = m·g，f_max = μ·M·g
 *        若 m·g ≤ μ·M·g：靜止，a = 0，f = T = m·g
 *        否則：a = (m·g − μ·M·g) / (M + m)，T = m·(g − a) < m·g
 *   2. push（水平推力與摩擦）：
 *        driveF = F，f_max = μ·M·g
 *        若 F ≤ μ·M·g：靜止，a = 0，f = F
 *        否則：a = (F − μ·M·g) / M，f = μ·M·g
 */
var Newton2Kit = (function () {
    'use strict';

    const G = 9.8;
    const TRACK_LEN = 12.0; // m

    const LIMITS = {
        mCart: { min: 1.0, max: 10.0, step: 0.5,  def: 2.0 },
        mHang: { min: 0.5, max: 5.0,  step: 0.5,  def: 1.0 },
        force: { min: 0.0, max: 60.0, step: 1.0,  def: 20.0 },
        mu:    { min: 0.0, max: 0.5,  step: 0.05, def: 0.10 },
    };

    function solve(params) {
        const mode = params.mode === 'push' ? 'push' : 'pulley';
        const mCart = Math.max(0.5, params.mCart !== undefined ? params.mCart : LIMITS.mCart.def);
        const mHang = Math.max(0.1, params.mHang !== undefined ? params.mHang : LIMITS.mHang.def);
        const force = Math.max(0, params.force !== undefined ? params.force : LIMITS.force.def);
        const mu = Math.max(0, Math.min(0.8, params.mu !== undefined ? params.mu : LIMITS.mu.def));

        const normal = mCart * G;
        const fMax = mu * normal;
        const driveF = mode === 'pulley' ? mHang * G : force;

        let isMoving = false;
        let a = 0;
        let friction = 0;
        let tension = 0;
        let fNetCart = 0;

        if (driveF <= fMax + 1e-12) {
            isMoving = false;
            a = 0;
            friction = driveF;
            tension = driveF;
            fNetCart = 0;
        } else {
            isMoving = true;
            friction = fMax;
            if (mode === 'pulley') {
                a = (driveF - fMax) / (mCart + mHang);
                tension = mHang * (G - a);
                fNetCart = tension - friction;
            } else {
                fNetCart = driveF - fMax;
                a = fNetCart / mCart;
                tension = driveF;
            }
        }

        const tEnd = isMoving && a > 1e-9 ? Math.sqrt((2 * TRACK_LEN) / a) : Infinity;

        return {
            mode, mCart, mHang, force, mu,
            normal, fMax, driveF,
            isMoving, a, friction, tension, fNetCart, tEnd,
        };
    }

    function stateAt(params, t) {
        const s = solve(params);
        const curT = Math.max(0, t || 0);
        const effT = s.isMoving ? Math.min(curT, s.tEnd) : 0;
        const x = s.isMoving ? Math.min(TRACK_LEN, 0.5 * s.a * effT * effT) : 0;
        const v = s.isMoving ? s.a * effT : 0;

        const dtStrobe = 0.5;
        const strobeXs = [];
        if (s.isMoving) {
            for (let k = 1; k * dtStrobe < effT && k <= 24; k++) {
                const tk = k * dtStrobe;
                strobeXs.push(0.5 * s.a * tk * tk);
            }
        }
        return Object.assign({}, s, { t: curT, effT, x, v, strobeXs, finished: s.isMoving && curT >= s.tEnd });
    }

    function aFCurve(params) {
        const s = solve(params);
        const pts = [];
        const fMaxPlot = 60.0;
        const fCrit = s.fMax;
        const steps = 60;
        const fs = [];
        for (let i = 0; i <= steps; i++) fs.push((fMaxPlot * i) / steps);
        if (fCrit >= 0 && fCrit <= fMaxPlot) fs.push(fCrit);
        fs.sort((a, b) => a - b);

        let lastF = -1;
        for (const f of fs) {
            if (Math.abs(f - lastF) < 1e-9) continue;
            lastF = f;
            const aVal = f <= fCrit ? 0 : (f - fCrit) / s.mCart;
            pts.push({ x: f, y: aVal });
        }
        return pts;
    }

    function aInvMCurve(params) {
        const s = solve(params);
        const ptsCurrent = [];
        const ptsIdeal = [];
        for (let i = 0; i <= 40; i++) {
            const invM = 0.1 + (0.9 * i) / 40;
            const m = 1 / invM;
            const fDrive = s.driveF;
            const aIdeal = fDrive / m;
            const aCur = Math.max(0, (fDrive - s.mu * m * G) / m);
            ptsIdeal.push({ x: invM, y: aIdeal });
            ptsCurrent.push({ x: invM, y: aCur });
        }
        return { current: ptsCurrent, ideal: ptsIdeal };
    }

    function vtCurve(params, tMax) {
        const s = solve(params);
        const T = Math.max(0.5, tMax || 4.0);
        return [{ x: 0, y: 0 }, { x: T, y: s.a * T }];
    }

    return {
        G,
        TRACK_LEN,
        LIMITS,
        solve,
        stateAt,
        aFCurve,
        aInvMCurve,
        vtCurve,
    };
})();
