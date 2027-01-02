/**
 * waveform-kit.js — 波形圖與振動圖（y–x 與 y–t）純物理模型（無 DOM，Node 可直接載入）
 *
 * 行進正弦波（理想無波前）：
 *   y(x, t) = A sin(k(x − v·τ(t)))
 *   v_y(x, t) = ∂y/∂t = −A·k·v·dir·cos(k(x − v·τ(t))) = −dir·v·∂y/∂x
 *   τ(t) 為連續相位時間：切換行進方向時 dτ/dt 由 +1 ↔ −1，
 *   但 τ 本身連續不跳變，因此波形位置不變、只有質點速度箭頭同時反向。
 */
var WaveformKit = (function () {
    'use strict';

    const ROPE_M = 8.0;
    const BEAD_N = 32;
    const V = 2.0;

    const LIMITS = {
        f:    { min: 0.5, max: 1.25, step: 0.05, def: 0.75 },
        amp:  { min: 1.0, max: 8.0,  step: 0.5,  def: 4.0 },
        bead: { min: 0,   max: BEAD_N, step: 1,  def: 12 },
    };

    function waveNumber(f, v) {
        return (2 * Math.PI * f) / (v || V);
    }

    function omega(f) {
        return 2 * Math.PI * f;
    }

    function beadXOf(i) {
        const idx = Math.max(0, Math.min(BEAD_N, Math.round(i)));
        return (ROPE_M * idx) / BEAD_N;
    }

    function beadIndexAt(xm) {
        return Math.max(0, Math.min(BEAD_N, Math.round((xm / ROPE_M) * BEAD_N)));
    }

    function waveY(x, tau, A, k, v) {
        return A * Math.sin(k * (x - v * tau));
    }

    function waveVy(x, tau, A, k, v, dir) {
        const d = dir < 0 ? -1 : 1;
        return -A * k * v * d * Math.cos(k * (x - v * tau));
    }

    function waveSlopeDx(x, tau, A, k, v) {
        return A * k * Math.cos(k * (x - v * tau));
    }

    function speedMax(A, k, v) {
        return A * k * v;
    }

    function newPhase(dir, t0) {
        const d = dir < 0 ? -1 : 1;
        const s = t0 == null ? 0 : t0;
        return { tLast: s, dir: d, segs: [{ t0: s, tau0: 0, dir: d }] };
    }

    function tauAt(segs, tp) {
        let s = segs[0];
        for (let i = 1; i < segs.length; i++) {
            if (tp >= segs[i].t0) s = segs[i];
        }
        return s.tau0 + s.dir * (tp - s.t0);
    }

    function advancePhase(ph, t, dir, keepWindow) {
        const d = dir < 0 ? -1 : 1;
        if (!ph || t < ph.tLast - 1e-9) return newPhase(d, t);
        if (d !== ph.dir) {
            ph.segs.push({ t0: t, tau0: tauAt(ph.segs, t), dir: d });
            ph.dir = d;
            const win = keepWindow || 12;
            while (ph.segs.length > 2 && ph.segs[1].t0 < t - win - 1) ph.segs.shift();
        }
        ph.tLast = t;
        return ph;
    }

    function solve(params) {
        const f = Math.max(0.1, params.f !== undefined ? params.f : LIMITS.f.def);
        const amp = Math.max(0.1, params.amp !== undefined ? params.amp : LIMITS.amp.def);
        const bead = beadIndexAt(params.x0 !== undefined ? params.x0 : beadXOf(params.bead !== undefined ? params.bead : LIMITS.bead.def));
        const x0 = beadXOf(bead);
        const dir = (params.dir !== undefined ? params.dir : 1) < 0 ? -1 : 1;
        const v = V;
        const T = 1 / f;
        const lambda = v / f;
        const k = waveNumber(f, v);
        const w = omega(f);
        const vMax = speedMax(amp, k, v);
        return { f, amp, bead, x0, dir, v, T, lambda, k, w, vMax };
    }

    function stateAt(params, t, ph) {
        const s = solve(params);
        const curT = Math.max(0, t || 0);
        const segs = ph && ph.segs ? ph.segs : [{ t0: 0, tau0: 0, dir: s.dir }];
        const tau = tauAt(segs, curT);
        const y = waveY(s.x0, tau, s.amp, s.k, s.v);
        const vy = waveVy(s.x0, tau, s.amp, s.k, s.v, s.dir);
        const slopeDx = waveSlopeDx(s.x0, tau, s.amp, s.k, s.v);
        const ratio = Math.abs(y) / s.amp;

        let status = '靜止';
        if (ratio > 0.992) status = '振幅端點';
        else if (ratio < 0.04) status = '平衡位置';
        else status = vy >= 0 ? '向上運動' : '向下運動';

        const beads = [];
        for (let i = 0; i <= BEAD_N; i++) {
            const bx = beadXOf(i);
            beads.push({
                i,
                x: bx,
                y: waveY(bx, tau, s.amp, s.k, s.v),
                vy: waveVy(bx, tau, s.amp, s.k, s.v, s.dir),
            });
        }

        return Object.assign({}, s, { t: curT, tau, y, vy, slopeDx, status, beads });
    }

    function waveformSeries(params, tau, steps) {
        const s = solve(params);
        const n = steps || 180;
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const x = (ROPE_M * i) / n;
            pts.push({ x, y: waveY(x, tau, s.amp, s.k, s.v) });
        }
        return { pts };
    }

    function vibrationSeries(params, segs, tStart, tEnd, steps) {
        const s = solve(params);
        const n = steps || 200;
        const span = Math.max(0, tEnd - tStart);
        const pts = [];
        for (let i = 0; i <= n; i++) {
            const ti = tStart + (span * i) / n;
            const tau = tauAt(segs, ti);
            pts.push({ t: ti, y: waveY(s.x0, tau, s.amp, s.k, s.v) });
        }
        return { pts };
    }

    return {
        ROPE_M, BEAD_N, V, LIMITS,
        waveNumber, omega, beadXOf, beadIndexAt,
        waveY, waveVy, waveSlopeDx, speedMax,
        newPhase, tauAt, advancePhase,
        solve, stateAt, waveformSeries, vibrationSeries,
    };
})();
