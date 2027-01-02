/**
 * 🚑 都卜勒效應與音爆 — 純物理模組（無 DOM，Node 可驗證）
 */
var DopplerKit = (function () {
    'use strict';

    const C_SOUND = 343; // m/s (20°C air)

    function machNumber(vs, c) {
        return vs / (c || C_SOUND);
    }

    function wavelengths(c, vs, f0) {
        const lambda0 = c / f0;
        const lambdaFront = vs < c ? (c - vs) / f0 : 0;
        const lambdaBack = (c + vs) / f0;
        return { lambda0, lambdaFront, lambdaBack };
    }

    /**
     * 一般都卜勒頻率公式：
     *   approaching = true  → 觀察者與波源彼此靠近（取 +vo 與 -vs）
     *   approaching = false → 觀察者與波源彼此遠離（取 -vo 與 +vs）
     */
    function observedFreq(c, vs, vo, f0, approaching) {
        if (vs > c) return null; // 超音速進入馬赫錐區域
        if (Math.abs(vs - c) < 1e-9 && approaching) return Infinity;
        if (approaching) {
            return f0 * ((c + vo) / (c - vs));
        }
        return f0 * ((c - vo) / (c + vs));
    }

    function machConeAngle(vs, c) {
        const M = machNumber(vs, c);
        if (M <= 1) return null;
        return Math.asin(1 / M); // radians
    }

    function boomDelay(vs, c, altitude) {
        const M = machNumber(vs, c);
        if (M <= 1) return { active: false, dx: 0, dt: 0, theta: null };
        const theta = Math.asin(1 / M);
        const dx = altitude * Math.sqrt(M * M - 1); // horizontal lag behind jet when cone hits ground
        const dt = dx / vs;                          // time delay after overhead flyover
        return { active: true, M, theta, dx, dt };
    }

    return { C_SOUND, machNumber, wavelengths, observedFreq, machConeAngle, boomDelay };
})();
