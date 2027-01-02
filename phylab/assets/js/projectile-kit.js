/**
 * ⚾ 拋體運動（平拋與斜拋）純物理模組
 *
 * 無 DOM、Node 可直接透過 new Function / eval 載入，供畫面與 verify-projectile.js 共用同一份幾何與物理真相。
 */
var ProjectileKit = (function () {
    'use strict';

    const G = 9.8; // 標準重力加速度 (m/s²)
    const GRID_STEPS = [1, 2, 5, 10, 20, 50, 100];
    const MIN_MAJOR_PX = 40;

    function degToRad(deg) {
        return (deg * Math.PI) / 180;
    }

    function flightTime(v0, angleDeg, h0, g) {
        const gg = (g == null) ? G : g;
        const vy0 = v0 * Math.sin(degToRad(angleDeg));
        const h = Math.max(0, h0);
        if (h <= 0 && vy0 <= 0) return 0;
        const disc = vy0 * vy0 + 2 * gg * h;
        return Math.max(0, (vy0 + Math.sqrt(Math.max(0, disc))) / gg);
    }

    function apexTime(v0, angleDeg, g) {
        const gg = (g == null) ? G : g;
        const vy0 = v0 * Math.sin(degToRad(angleDeg));
        return vy0 > 0 ? vy0 / gg : 0;
    }

    function apexHeight(v0, angleDeg, h0, g) {
        const gg = (g == null) ? G : g;
        const h = Math.max(0, h0);
        const vy0 = v0 * Math.sin(degToRad(angleDeg));
        return vy0 > 0 ? h + (vy0 * vy0) / (2 * gg) : h;
    }

    function landingDistance(v0, angleDeg, h0, g) {
        const gg = (g == null) ? G : g;
        const rad = degToRad(angleDeg);
        const vx0 = v0 * Math.cos(rad);
        return vx0 * flightTime(v0, angleDeg, h0, gg);
    }

    function stateAt(v0, angleDeg, h0, t, g) {
        const gg = (g == null) ? G : g;
        const rad = degToRad(angleDeg);
        const h = Math.max(0, h0);
        const vx0 = v0 * Math.cos(rad);
        const vy0 = v0 * Math.sin(rad);
        const T = flightTime(v0, angleDeg, h, gg);
        const tc = t < 0 ? 0 : (t > T ? T : t);
        const x = vx0 * tc;
        const yRaw = h + vy0 * tc - 0.5 * gg * tc * tc;
        const landed = T > 0 && tc >= T - 1e-9;
        const y = landed ? 0 : (yRaw < 0 ? 0 : yRaw);
        const vx = vx0;
        const vy = vy0 - gg * tc;
        const speed = Math.hypot(vx, vy);
        const aT = apexTime(v0, angleDeg, gg);
        const aY = apexHeight(v0, angleDeg, h, gg);
        const range = vx0 * T;
        return {
            t: tc,
            T: T,
            x: x,
            y: y,
            vx: vx,
            vy: vy,
            speed: speed,
            landed: landed,
            apexT: aT,
            apexY: aY,
            range: range,
        };
    }

    /**
     * 精確等時距閃光時刻（不含 t = 0），一律用 k * dt 乘算避免浮點累加漂移。
     */
    function strobeTimes(T, dt) {
        const out = [];
        if (!(T > 0) || !(dt > 0)) return out;
        for (let k = 1; k * dt <= T + 1e-9; k++) {
            out.push(k * dt);
        }
        return out;
    }

    /**
     * 含起點 t = 0 的完整閃光點狀態清單。
     */
    function strobeDots(v0, angleDeg, h0, dt, g) {
        const gg = (g == null) ? G : g;
        const T = flightTime(v0, angleDeg, h0, gg);
        const out = [stateAt(v0, angleDeg, h0, 0, gg)];
        const times = strobeTimes(T, dt);
        for (let i = 0; i < times.length; i++) {
            out.push(stateAt(v0, angleDeg, h0, times[i], gg));
        }
        return out;
    }

    /**
     * 取樣軌跡點：必包含最高點 apexT（若在區間內）與精確終點 tEnd。
     */
    function sampleTrajectory(v0, angleDeg, h0, tEnd, steps, g) {
        const gg = (g == null) ? G : g;
        const n = Math.max(8, steps == null ? 96 : steps);
        const T = flightTime(v0, angleDeg, h0, gg);
        const end = Math.max(0, Math.min(T, tEnd == null ? T : tEnd));
        if (end <= 0) {
            return [stateAt(v0, angleDeg, h0, 0, gg)];
        }
        const aT = apexTime(v0, angleDeg, gg);
        const ts = [];
        for (let i = 0; i <= n; i++) {
            ts.push((end * i) / n);
        }
        if (aT > 1e-6 && aT < end - 1e-6) {
            ts.push(aT);
        }
        ts.sort(function (a, b) { return a - b; });
        const out = [];
        for (let i = 0; i < ts.length; i++) {
            if (i > 0 && ts[i] - ts[i - 1] < 1e-7) continue;
            out.push(stateAt(v0, angleDeg, h0, ts[i], gg));
        }
        return out;
    }

    /**
     * 等比例視野換算：保證發射點、最高點、落地點與留白在任意畫布尺寸皆完全落於視窗內。
     */
    function fitView(width, height, rangeM, apexM, opts) {
        const o = opts || {};
        const padLeft = o.padLeft == null ? Math.max(58, Math.min(92, width * 0.1)) : o.padLeft;
        const padRight = o.padRight == null ? Math.max(46, Math.min(82, width * 0.08)) : o.padRight;
        const padTop = o.padTop == null ? Math.max(54, Math.min(72, height * 0.12)) : o.padTop;
        const padBottom = o.padBottom == null ? Math.max(78, Math.min(102, height * 0.18)) : o.padBottom;
        const maxScale = o.maxScale == null ? 16 : o.maxScale;

        const availW = Math.max(80, width - padLeft - padRight);
        const availH = Math.max(80, height - padTop - padBottom);
        const rM = Math.max(8, rangeM * 1.06);
        const aM = Math.max(6, apexM * 1.08);

        const pxPerM = Math.max(0.5, Math.min(maxScale, availW / rM, availH / aM));
        const originX = padLeft;
        const groundY = height - padBottom;

        return {
            pxPerM: pxPerM,
            originX: originX,
            groundY: groundY,
            padLeft: padLeft,
            padRight: padRight,
            padTop: padTop,
            padBottom: padBottom,
            toPx: function (xM, yM) {
                return {
                    x: originX + xM * pxPerM,
                    y: groundY - yM * pxPerM,
                };
            },
        };
    }

    function gridStepFor(pxPerM) {
        let major = GRID_STEPS[GRID_STEPS.length - 1];
        for (let i = 0; i < GRID_STEPS.length; i++) {
            if (GRID_STEPS[i] * pxPerM >= MIN_MAJOR_PX) {
                major = GRID_STEPS[i];
                break;
            }
        }
        const minor = (major % 5 === 0 && (major / 5) * pxPerM >= 8)
            ? major / 5
            : (major % 2 === 0 && (major / 2) * pxPerM >= 10 ? major / 2 : major);
        return { major: major, minor: minor };
    }

    /**
     * 三組速度向量標籤（v / vx / vy）防碰撞排版：確保最高點（vy ≈ 0）時紅綠標籤絕不重疊。
     */
    function placeVelocityLabels(o) {
        const s = o.arrowScale;
        const endX = o.ballX + o.vx * s;
        const endY = o.ballY - o.vy * s;
        const hxEnd = endX;
        const vyEnd = endY;
        const placed = [{ x: o.ballX - 11, y: o.ballY - 11, w: 22, h: 22 }];

        function fits(b) {
            return b.x >= 6 &&
                b.x + b.w <= o.width - 6 &&
                b.y >= 6 &&
                b.y + b.h <= o.groundY - 3;
        }
        function overlaps(a, b) {
            return a.x < b.x + b.w + 2 &&
                b.x < a.x + a.w + 2 &&
                a.y < b.y + b.h + 2 &&
                b.y < a.y + a.h + 2;
        }
        function free(b) {
            if (!fits(b)) return false;
            for (let i = 0; i < placed.length; i++) {
                if (overlaps(b, placed[i])) return false;
            }
            return true;
        }
        function put(cands, box) {
            for (let i = 0; i < cands.length; i++) {
                const b = { x: cands[i][0], y: cands[i][1], w: box.w, h: box.h };
                if (free(b)) {
                    placed.push(b);
                    return b;
                }
            }
            return null;
        }

        const vW = o.boxes.v.w, vH = o.boxes.v.h;
        const vxW = o.boxes.vx.w, vxH = o.boxes.vx.h;
        const vyW = o.boxes.vy.w, vyH = o.boxes.vy.h;

        const v = put([
            [endX + 6, endY - vH - 4],
            [endX - vW - 10, endY - vH - 4],
            [endX + 6, endY + 4],
            [endX - vW - 10, endY + 4],
        ], o.boxes.v);

        const vxOut = o.vx >= 0 ? hxEnd + 6 : hxEnd - vxW - 6;
        const vxIn = o.vx >= 0 ? hxEnd - vxW - 6 : hxEnd + 6;
        const vx = put([
            [vxOut, o.ballY - vxH - 4],
            [vxOut, o.ballY + 6],
            [vxIn, o.ballY - vxH - 4],
            [vxIn, o.ballY + 6],
            [o.ballX + (o.vx >= 0 ? 12 : -vxW - 12), o.ballY + 12],
            [o.ballX + (o.vx >= 0 ? 12 : -vxW - 12), o.ballY - vxH - 12],
        ], o.boxes.vx);

        const vyTipY = o.vy > 0 ? vyEnd - vyH - 2 : vyEnd + 4;
        const vyAltY = o.vy > 0 ? vyEnd + 4 : vyEnd - vyH - 2;
        const vy = put([
            [o.ballX + 10, vyTipY],
            [o.ballX - vyW - 10, vyTipY],
            [o.ballX + 10, vyAltY],
            [o.ballX - vyW - 10, vyAltY],
        ], o.boxes.vy);

        return { v: v, vx: vx, vy: vy };
    }

    return {
        G: G,
        flightTime: flightTime,
        apexTime: apexTime,
        apexHeight: apexHeight,
        landingDistance: landingDistance,
        stateAt: stateAt,
        strobeTimes: strobeTimes,
        strobeDots: strobeDots,
        sampleTrajectory: sampleTrajectory,
        fitView: fitView,
        gridStepFor: gridStepFor,
        placeVelocityLabels: placeVelocityLabels,
    };
})();

if (typeof window !== 'undefined') {
    window.ProjectileKit = ProjectileKit;
}
