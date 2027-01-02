/**
 * 🎸 弦的駐波與諧音 — 純物理模組（無 DOM，Node 可驗證）
 *
 * 支援兩種模式：
 *   1. harmonics — 固定 L, T, μ，直接觀察第 n 諧音 (n = 1..6)
 *   2. melde     — 梅爾德實驗：鎖定振盪器頻率 fLock，調整張力 T 看節點數變化與共振峰值
 */
var StandingWaveKit = (function () {
    'use strict';

    function waveSpeed(T, mu) {
        return Math.sqrt(T / mu);
    }

    function harmonicState(o) {
        const { n, L, T, mu, A } = o;
        const v = waveSpeed(T, mu);
        const lambda = (2 * L) / n;
        const f = (n * v) / (2 * L);
        const k = (n * Math.PI) / L;
        const omega = 2 * Math.PI * f;
        const nodeXs = [];
        for (let i = 0; i <= n; i++) nodeXs.push((i * L) / n);
        const antinodeXs = [];
        for (let i = 0; i < n; i++) antinodeXs.push(((i + 0.5) * L) / n);
        return {
            n, L, T, mu, A, v, lambda, f, k, omega,
            nodes: n + 1, antinodes: n, nodeXs, antinodeXs,
            nFloat: n, resonanceGain: 1.0, resonantT: T,
        };
    }

    function meldeState(o) {
        const { fLock, L, T, mu, A } = o;
        const v = waveSpeed(T, mu);
        const lambda = v / fLock;
        const nFloat = (2 * L * fLock) / v;
        const nNearest = Math.max(1, Math.round(nFloat));
        // Lorentzian resonance gain peaking at integer n (width γ = 0.16)
        const detune = nFloat - nNearest;
        const gamma = 0.16;
        const resonanceGain = 0.20 + 0.80 * (gamma * gamma) / (detune * detune + gamma * gamma);
        const resonantT = mu * Math.pow((2 * L * fLock) / nNearest, 2);

        const k = (2 * Math.PI) / lambda;
        const omega = 2 * Math.PI * fLock;
        const nodeXs = [];
        for (let i = 0; i <= nNearest; i++) nodeXs.push((i * L) / nNearest);
        const antinodeXs = [];
        for (let i = 0; i < nNearest; i++) antinodeXs.push(((i + 0.5) * L) / nNearest);

        return {
            n: nNearest, nNearest, nFloat, resonanceGain, resonantT,
            isResonant: Math.abs(detune) < 0.06,
            L, T, mu, A: A * resonanceGain, v, lambda, f: fLock, k, omega,
            nodes: nNearest + 1, antinodes: nNearest, nodeXs, antinodeXs,
        };
    }

    function evalStanding(o) {
        const { k, omega, A, x, t } = o;
        // Trigonometric identity: sin(kx - wt) + sin(kx + wt) = 2 sin(kx) cos(wt)
        const right = A * Math.sin(k * x - omega * t);
        const left = A * Math.sin(k * x + omega * t);
        return { right, left, total: right + left };
    }

    return { waveSpeed, harmonicState, meldeState, evalStanding };
})();
