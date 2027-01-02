/**
 * 🔉 聲波的傳播：位移波與壓力波 — 純物理模組（無 DOM，Node 可驗證）
 *
 * 壓力變化 Δp 正比於 -∂s/∂x，故與位移波 s(x,t) 恆差 λ/4（90°）：
 *   s(x,t) = A sin(kx - ωt)
 *   pNorm  = -cos(kx - ωt)   （+1 = 密部最高壓，-1 = 疏部最低壓）
 */
var SoundPressureKit = (function () {
    'use strict';

    const MEDIA = {
        air20:  { name: '空氣 (20°C)', v: 343,  color: '#0284c7', particleCount: 220 },
        air0:   { name: '空氣 (0°C)',  v: 331,  color: '#0369a1', particleCount: 220 },
        water:  { name: '水',          v: 1480, color: '#0f766e', particleCount: 280 },
        steel:  { name: '鋼鐵',        v: 5100, color: '#475569', particleCount: 320 },
        vacuum: { name: '真空',        v: 0,    color: '#64748b', particleCount: 0 },
    };

    function waveParams(mediumKey, f) {
        const m = MEDIA[mediumKey] || MEDIA.air20;
        const canPropagate = m.v > 0;
        const lambda = canPropagate ? m.v / f : 0;
        const k = canPropagate ? (2 * Math.PI * f) / m.v : 0;
        const omega = 2 * Math.PI * f;
        return { mediumKey, name: m.name, v: m.v, f, lambda, k, omega, canPropagate, color: m.color };
    }

    function evalAt(params, A, x, t) {
        if (!params.canPropagate) return { s: 0, pNorm: 0 };
        const phase = params.k * x - params.omega * t;
        return {
            s: A * Math.sin(phase),
            pNorm: -Math.cos(phase), // proportional to -∂s/∂x
        };
    }

    /**
     * 回傳 [0, xMax] 內所有密部（壓力極大 +1、位移=0）與疏部（壓力極小 -1、位移=0）的位置。
     */
    function phaseAnchors(params, t, xMax) {
        if (!params.canPropagate) return { compressions: [], rarefactions: [] };
        const compressions = [];
        const rarefactions = [];
        // Compression: kx - wt = π + 2πn  ⇒  cos = -1 ⇒ -cos = +1
        // Rarefaction: kx - wt = 2πn      ⇒  cos = +1 ⇒ -cos = -1
        const nMin = Math.floor((params.k * 0 - params.omega * t) / (2 * Math.PI)) - 2;
        const nMax = Math.ceil((params.k * xMax - params.omega * t) / (2 * Math.PI)) + 2;
        for (let n = nMin; n <= nMax; n++) {
            const xC = (params.omega * t + Math.PI + 2 * Math.PI * n) / params.k;
            if (xC >= 0 && xC <= xMax) compressions.push(xC);
            const xR = (params.omega * t + 2 * Math.PI * n) / params.k;
            if (xR >= 0 && xR <= xMax) rarefactions.push(xR);
        }
        return { compressions, rarefactions };
    }

    return { MEDIA, waveParams, evalAt, phaseAnchors };
})();
