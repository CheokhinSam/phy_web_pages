/**
 * 🌊 WavesKit — 振動與波動 7 頁升級共用純物理模組（無 DOM，Node 可驗證）
 *
 * 子模組：
 *   1. transverseLong — 01 橫波與縱波
 *   2. stringBasics   — 04 繩波的產生與傳播
 *   3. superposition  — 05 波的疊加與干涉
 *   4. airColumn      — 31 開管與閉管的空氣柱駐波
 *   5. diffraction    — 27 水波的繞射
 *   6. interference   — 34 水波的干涉
 *   7. echoRanging    — 35 回聲測距
 */
var WavesKit = (function () {
    'use strict';

    // ------------------------------------------------------------------
    // 1. 橫波與縱波 (01-waves)
    // ------------------------------------------------------------------
    const transverseLong = {
        MEDIA: {
            slack: { name: '鬆軟彈簧', v: 2.4 },
            rope:  { name: '一般繩子', v: 4.0 },
            tight: { name: '拉緊繩子', v: 6.4 },
        },
        eval(medKey, f, A, x, t, causal) {
            const m = this.MEDIA[medKey] || this.MEDIA.rope;
            const v = m.v;
            const lambda = v / f;
            const k = (2 * Math.PI) / lambda;
            const omega = 2 * Math.PI * f;
            if (causal && x > v * t) {
                return { v, lambda, k, omega, yTrans: 0, dxLong: 0, strain: 0, name: m.name };
            }
            const phase = k * (x - v * t);
            return {
                v, lambda, k, omega, name: m.name,
                yTrans: A * Math.sin(phase),
                dxLong: A * Math.sin(phase),
                // Compression indicator: positive when coils bunch together (high pressure)
                strain: -Math.cos(phase),
            };
        },
    };

    // ------------------------------------------------------------------
    // 2. 繩波的產生與傳播 (04-string-wave-basics)
    // ------------------------------------------------------------------
    const stringBasics = {
        state(T, mu, f) {
            const v = Math.sqrt(T / mu);
            const lambda = v / f;
            const period = 1 / f;
            return { T, mu, f, v, lambda, period, k: (2 * Math.PI) / lambda, omega: 2 * Math.PI * f };
        },
        eval(T, mu, f, A, x, t) {
            const st = this.state(T, mu, f);
            if (x > st.v * t) return 0;
            return A * Math.sin(st.k * x - st.omega * t);
        },
    };

    // ------------------------------------------------------------------
    // 3. 波的疊加與干涉 (05-wave-superposition)
    // ------------------------------------------------------------------
    const superposition = {
        gauss(u, w) {
            const s = u / w;
            return Math.exp(-s * s);
        },
        eval(o) {
            const { A1, A2, w, v, x10, x20, x, t } = o;
            const y1 = A1 * this.gauss(x - (x10 + v * t), w);
            const y2 = A2 * this.gauss(x - (x20 - v * t), w);
            const meetTime = (x20 - x10) / (2 * v);
            return { y1, y2, total: y1 + y2, meetTime };
        },
    };

    // ------------------------------------------------------------------
    // 4. 開管與閉管的空氣柱駐波 (31-air-column)
    // ------------------------------------------------------------------
    const airColumn = {
        state(o) {
            const { pipeType, modeIdx, L, c = 340 } = o;
            const isOpen = pipeType === 'open';
            const m = isOpen ? modeIdx : (2 * modeIdx - 1); // open: 1,2,3,4,5; closed: 1,3,5,7,9
            const lambda = isOpen ? (2 * L) / m : (4 * L) / m;
            const f = c / lambda;
            const k = (2 * Math.PI) / lambda;
            const omega = 2 * Math.PI * f;
            // Open: displacement antinodes at both ends -> nodes = m, antinodes = m + 1
            // Closed: displacement node at right end, antinode at left end -> nodes = modeIdx, antinodes = modeIdx
            const nodes = isOpen ? m : modeIdx;
            const antinodes = isOpen ? (m + 1) : modeIdx;
            return { pipeType, isOpen, modeIdx, m, L, c, lambda, f, k, omega, nodes, antinodes };
        },
        evalDisplacement(st, x, t) {
            // Left end x = 0 is always open (displacement antinode = cos(0) = 1)
            return Math.cos(st.k * x) * Math.cos(st.omega * t);
        },
        evalPressure(st, x, t) {
            // Pressure variation is shifted by λ/4: zero at open end, max at closed end
            return Math.sin(st.k * x) * Math.cos(st.omega * t);
        },
    };

    // ------------------------------------------------------------------
    // 5. 水波的繞射 (27-wave-diffraction)
    // ------------------------------------------------------------------
    const diffraction = {
        params(o) {
            const { a, lambda, v = 1.0 } = o;
            const ratio = a / lambda;
            const spreadAngle = Math.asin(Math.min(1, lambda / a));
            return {
                a, lambda, v, f: v / lambda,
                ratio,
                spreadAngle,
                spreadDeg: (spreadAngle * 180) / Math.PI,
                strongDiffraction: ratio <= 1.5,
            };
        },
        evalField(slitY1, slitY2, k, omega, x, y, t, barrierX, mode) {
            if (x < barrierX) {
                return Math.sin(k * x - omega * t);
            }
            const samples = 11;
            let sum = 0;
            if (mode === 'edge') {
                // Top half blocked (y < slitY1), bottom open
                const yStart = slitY1;
                const yEnd = slitY2;
                for (let i = 0; i < samples; i++) {
                    const sy = yStart + ((i + 0.5) / samples) * (yEnd - yStart);
                    const r = Math.hypot(x - barrierX, y - sy);
                    sum += Math.sin(k * r - omega * t) / Math.sqrt(1 + r * 0.03);
                }
                return sum / (samples * 0.55);
            }
            // Single slit [slitY1, slitY2]
            for (let i = 0; i < samples; i++) {
                const sy = slitY1 + ((i + 0.5) / samples) * (slitY2 - slitY1);
                const r = Math.hypot(x - barrierX, y - sy);
                sum += Math.sin(k * r - omega * t) / Math.sqrt(1 + r * 0.03);
            }
            return sum / (samples * 0.6);
        },
    };

    // ------------------------------------------------------------------
    // 6. 水波的干涉 (34-water-interference)
    // ------------------------------------------------------------------
    const interference = {
        params(o) {
            const { d, lambda, v = 1.0, phaseDiff = 0 } = o;
            return {
                d, lambda, v, f: v / lambda, phaseDiff,
                dOverLambda: d / lambda,
                maxOrder: Math.floor(d / lambda),
                k: (2 * Math.PI) / lambda,
                omega: (2 * Math.PI * v) / lambda,
            };
        },
        pathDiff(x, y, s1, s2) {
            return Math.hypot(x - s1.x, y - s1.y) - Math.hypot(x - s2.x, y - s2.y);
        },
        evalField(x, y, s1, s2, k, omega, phaseDiff, t) {
            const r1 = Math.hypot(x - s1.x, y - s1.y);
            const r2 = Math.hypot(x - s2.x, y - s2.y);
            const w1 = Math.sin(k * r1 - omega * t) / Math.sqrt(1 + r1 * 0.015);
            const w2 = Math.sin(k * r2 - omega * t + phaseDiff) / Math.sqrt(1 + r2 * 0.015);
            return (w1 + w2) * 0.5;
        },
    };

    // ------------------------------------------------------------------
    // 7. 回聲測距 (35-echo-ranging)
    // ------------------------------------------------------------------
    const echoRanging = {
        state(o) {
            const { dir = 'approach', d0 = 340, vCar = 20, cSound = 340 } = o;
            const vSigned = dir === 'approach' ? vCar : dir === 'recede' ? -vCar : 0;
            const tEcho = (2 * d0) / (cSound + vSigned);
            const tHit = d0 / cSound;
            return { dir, d0, vCar: dir === 'still' ? 0 : vCar, vSigned, cSound, tHit, tEcho };
        },
        at(st, t) {
            const tc = Math.max(0, Math.min(t, st.tEcho));
            const carX = st.vSigned * tc;
            const sSound = st.cSound * tc;
            const sCar = Math.abs(carX);
            const reflected = tc >= st.tHit;
            const soundX = reflected ? (st.d0 - (sSound - st.d0)) : sSound;
            const heard = t >= st.tEcho - 1e-9;
            return { tc, carX, soundX, sSound, sCar, reflected, heard };
        },
    };

    return { transverseLong, stringBasics, superposition, airColumn, diffraction, interference, echoRanging };
})();
