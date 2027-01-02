/**
 * 🪢 繩波的反射與透射 — 純物理模組（無 DOM，Node 可驗證）
 *
 * 整合三種情境的單一物理真相：
 *   1. single    — 單端反射（固定端 r = -1、自由端 r = +1；脈衝／連續波）
 *   2. interface — 粗細繩界面（輕→重 / 重→輕；位移與斜率連續、能量守恆）
 *   3. multiple  — 兩端多重反射與透射（完整無剪枝事件樹 + 時間軸標記事件）
 */
var StringWaveKit = (function () {
    'use strict';

    function medium(T, mu) {
        const v = Math.sqrt(T / mu);
        const Z = Math.sqrt(T * mu);
        return { T, mu, v, Z };
    }

    function coefficients(m1, m2) {
        const r = (m1.Z - m2.Z) / (m1.Z + m2.Z);
        const tau = 1 + r;
        const R_pow = r * r;
        const T_pow = (m2.Z / m1.Z) * tau * tau;
        return { r, tau, R_pow, T_pow };
    }

    // Gaussian pulse centered at u = 0
    function gauss(u, w) {
        const s = u / w;
        return Math.exp(-s * s);
    }

    // Causal forward-propagating sine wave (starts at x0 at t=0)
    function sineWave(u, f, v) {
        if (u > 0) return 0; // wave front hasn't reached yet
        return Math.sin(-(2 * Math.PI * f / v) * u);
    }

    function evalSingle(o) {
        const { endType, shape, A, w, f, v, xj, x0, x, t } = o;
        const r = endType === 'free' ? 1 : -1;
        const isPulse = shape === 'pulse';
        const phi = (u) => isPulse ? A * gauss(u, w) : A * sineWave(u, f, v);

        const inc = phi(x - x0 - v * t);
        const d = x - xj; // <= 0 on rope
        const ref = r * phi((xj - x0) - d - v * t);
        const total = x <= xj ? (inc + ref) : 0;
        return { inc, ref, total, r };
    }

    function evalInterface(o) {
        const { shape, A, w, f, m1, m2, xj, x0, x, t } = o;
        const co = coefficients(m1, m2);
        const isPulse = shape === 'pulse';
        const v1 = m1.v, v2 = m2.v;
        const phi = (u) => isPulse ? A * gauss(u, w) : A * sineWave(u, f, v1);

        const d = x - xj;
        const inc = phi(x - x0 - v1 * t);
        const ref = co.r * phi((xj - x0) - d - v1 * t);
        // In medium 2, spatial arg is scaled by v1/v2 so value & slope match at x = xj
        const tr = co.tau * phi((xj - x0) + (v1 / v2) * d - v1 * t);
        const total = x <= xj ? (inc + ref) : tr;
        return { inc, ref, tr, total, co };
    }

    /**
     * 完整無剪枝脈波事件樹（雙端反射 + 可選中間界面）。
     * 所有子波不做出生時刻截斷，確保界面處高斯尾巴兩側逐點相等、無階梯 jump。
     */
    function buildEventTree(o) {
        const {
            ends = 'fixed-fixed',
            mediaType = 'dense',
            L = 8.0,
            xj = 4.0,
            x0 = 1.2,
            A0 = 2.0,
            w0 = 0.30,
            T = 4.0,
            tMax = 20.0,
            markThresh = 0.30,
            maxPackets = 4000,
        } = o || {};

        const rLeft = ends === 'free-free' ? 1 : -1;
        const rRight = (ends === 'free-free' || ends === 'fixed-free') ? 1 : -1;
        const m1 = medium(T, 0.25);
        const m2 = medium(T, mediaType === 'dense' ? 1.00 : 0.25);
        const co12 = coefficients(m1, m2); // going right (+1) across xj
        const co21 = coefficients(m2, m1); // going left  (-1) across xj
        const hasInterface = Math.abs(co12.r) > 1e-12;

        // Each packet propagates in segment `seg` (1: [0, xj], 2: [xj, L]) with direction `dir` (+1/-1)
        const packets = [];
        const events = [];
        const queue = [
            { seg: 1, dir: 1, xStart: x0, tStart: 0, A: A0, w: w0, v: m1.v, kind: 'inc' },
        ];

        let head = 0;
        while (head < queue.length && packets.length < maxPackets) {
            const pk = queue[head++];
            packets.push(pk);

            // Find next boundary hit
            let xHit, target, segNext;
            if (pk.seg === 1) {
                if (pk.dir === 1) { xHit = hasInterface ? xj : L; target = hasInterface ? 'interface' : 'right'; }
                else              { xHit = 0; target = 'left'; }
            } else {
                if (pk.dir === 1) { xHit = L; target = 'right'; }
                else              { xHit = xj; target = 'interface'; }
            }

            const tHit = pk.tStart + Math.abs(xHit - pk.xStart) / pk.v;
            if (tHit > tMax + 1.5) continue;

            if (target === 'left') {
                if (tHit <= tMax && Math.abs(pk.A) >= markThresh) {
                    events.push({ t: tHit, x: 0, type: rLeft < 0 ? 'fixed' : 'free', A: pk.A, rule: rLeft < 0 ? '固定端反相' : '自由端同相' });
                }
                queue.push({ seg: 1, dir: 1, xStart: 0, tStart: tHit, A: pk.A * rLeft, w: pk.w, v: pk.v, kind: 'ref' });
            } else if (target === 'right') {
                if (tHit <= tMax && Math.abs(pk.A) >= markThresh) {
                    events.push({ t: tHit, x: L, type: rRight < 0 ? 'fixed' : 'free', A: pk.A, rule: rRight < 0 ? '固定端反相' : '自由端同相' });
                }
                segNext = hasInterface ? 2 : 1;
                queue.push({ seg: segNext, dir: -1, xStart: L, tStart: tHit, A: pk.A * rRight, w: pk.w, v: pk.v, kind: 'ref' });
            } else {
                // Interface at xj
                const co = pk.dir === 1 ? co12 : co21;
                const vOther = pk.dir === 1 ? m2.v : m1.v;
                const segOther = pk.dir === 1 ? 2 : 1;
                if (tHit <= tMax && Math.abs(pk.A) >= markThresh) {
                    events.push({
                        t: tHit, x: xj, type: 'interface', A: pk.A,
                        rule: co.r < 0 ? '界面（反射反相＋透射）' : '界面（反射同相＋透射）',
                    });
                }
                // Reflected packet stays in same segment
                queue.push({ seg: pk.seg, dir: -pk.dir, xStart: xj, tStart: tHit, A: pk.A * co.r, w: pk.w, v: pk.v, kind: 'ref' });
                // Transmitted packet enters other segment with scaled width
                queue.push({ seg: segOther, dir: pk.dir, xStart: xj, tStart: tHit, A: pk.A * co.tau, w: pk.w * (vOther / pk.v), v: vOther, kind: 'tr' });
            }
        }

        events.sort((a, b) => a.t - b.t);
        // Merge nearly simultaneous events for clean timeline dots
        const markedTimes = [];
        for (const ev of events) {
            if (!markedTimes.length || Math.abs(ev.t - markedTimes[markedTimes.length - 1].t) > 0.06) {
                markedTimes.push(ev);
            }
        }

        return { packets, events: markedTimes, rawEvents: events, m1, m2, co12, hasInterface, L, xj, tMax };
    }

    function evalEventTree(tree, x, t) {
        const seg = (tree.hasInterface && x > tree.xj) ? 2 : 1;
        let inc = 0, ref = 0, tr = 0;
        for (let i = 0; i < tree.packets.length; i++) {
            const pk = tree.packets[i];
            if (pk.seg !== seg) continue;
            const center = pk.xStart + pk.dir * pk.v * (t - pk.tStart);
            const u = x - center;
            if (Math.abs(u) > pk.w * 4.5) continue;
            const val = pk.A * gauss(u, pk.w);
            if (pk.kind === 'inc') inc += val;
            else if (pk.kind === 'ref') ref += val;
            else tr += val;
        }
        return { inc, ref, tr, total: inc + ref + tr };
    }

    return { medium, coefficients, evalSingle, evalInterface, buildEventTree, evalEventTree };
})();
