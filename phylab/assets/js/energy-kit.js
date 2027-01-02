/**
 * energy-kit.js — 動能定理與機械能守恆的純物理模型（無 DOM，Node 可讀）
 *
 * 對應人教版高中物理必修二第八章：
 *   A. 雙斜面軌道（track）  ：機械能守恆 vs 摩擦損耗（解析分段求解）
 *   B. 斜拉力做功（work）   ：恆力正／零／負功與動能定理 W_合 = ΔE_k
 *   C. 彈簧彈射上坡（spring）：彈性勢能 ↔ 動能 ↔ 重力勢能
 *
 * 符號與常數約定：
 *   - g = 10 N/kg（與實驗 53、54 一致）
 *   - 單位：m、kg、N、m/s、J、°
 *   - 模式 A：左坡底端在 x = 0，水平底面 x ∈ [0, d0]，右坡從 x = d0 向右上升；
 *     轉角假設平滑無損耗。
 *   - 模式 B：固定 m = 2.0 kg、v0 = 5.0 m/s（向右），θ 為拉力 F 與水平向右的夾角；
 *     0° ≤ θ ≤ 180°（0°–90° 正功、90° 零功、90°–180° 負功）。
 *     拉力上限 18 N < mg = 20 N，保證支持力 N > 0 不離地。
 *   - 模式 C：光滑水平軌道接光滑斜面，全程機械能守恆；
 *     x = 0 為彈簧原長位置，壓縮量 x ≥ 0。
 */
var EnergyKit = (function () {
    'use strict';

    var DEG = Math.PI / 180;
    var G = 10;

    var TRACK = {
        alphaL: 45,          // 左坡傾角（°）
        alphaR: 30,          // 右坡傾角（°）
        d0: 4.0,             // 水平底面長（m）
        hMax: 5.0,           // 軌道繪圖參考高度（m）
    };

    var WORK_CONST = {
        m: 2.0,              // 固定質量（kg）
        v0: 5.0,             // 初速率（m/s）
    };

    var SPRING_CONST = {
        dFlat: 0.8,          // 彈簧原長到斜面底端的短平軌長度（m）
    };

    var LIMITS = {
        g: G,
        // Mode A: 雙斜面軌道
        h0:          { min: 1.0, max: 5.0,  step: 0.5,  def: 4.0  },
        mTrack:      { min: 1.0, max: 5.0,  step: 0.5,  def: 2.0  },
        muTrack:     { min: 0.0, max: 0.40, step: 0.05, def: 0.0  },
        // Mode B: 斜拉力與動能定理
        F:           { min: 0,   max: 18,   step: 1,    def: 12   },
        thetaWork:   { min: 0,   max: 180,  step: 5,    def: 30   },
        muWork:      { min: 0.0, max: 0.40, step: 0.05, def: 0.15 },
        s:           { min: 1.0, max: 8.0,  step: 0.5,  def: 5.0  },
        // Mode C: 彈簧彈射上坡
        k:           { min: 100, max: 500,  step: 50,   def: 200  },
        x0:          { min: 0.10, max: 0.50, step: 0.05, def: 0.30 },
        mSpring:     { min: 0.5, max: 4.0,  step: 0.5,  def: 1.0  },
        thetaSpring: { min: 15,  max: 60,   step: 5,    def: 30   },
    };

    function clamp(v, lo, hi) {
        return v < lo ? lo : v > hi ? hi : v;
    }

    /** 軌道任意水平位置 x 對應的高度 h(x) */
    function trackHeight(x) {
        if (x < 0) return -x * Math.tan(TRACK.alphaL * DEG);
        if (x <= TRACK.d0) return 0;
        return (x - TRACK.d0) * Math.tan(TRACK.alphaR * DEG);
    }

    /**
     * 建立雙斜面分段解析表。
     * 每段儲存 { t0, t1, seg, dir, alpha, sStart, sEnd, v0, a, q0, qRate, xFromS, hFromS }。
     */
    function buildTrackSegments(h0, m, mu, maxHalfCycles) {
        var sinL = Math.sin(TRACK.alphaL * DEG);
        var cosL = Math.cos(TRACK.alphaL * DEG);
        var sinR = Math.sin(TRACK.alphaR * DEG);
        var cosR = Math.cos(TRACK.alphaR * DEG);
        var d0 = TRACK.d0;

        var segs = [];
        var tCur = 0;
        var qCur = 0;
        var hCur = h0;
        var vBottom = 0;
        var h1 = 0;
        var firstPass = true;
        var stopped = false;
        var stopX = 0;
        var stopH = 0;
        var maxCycles = mu === 0 ? 1 : (maxHalfCycles || 30);

        for (var cyc = 0; cyc < maxCycles; cyc++) {
            // ── 1. 左坡下滑 ──
            var aDownL = G * (sinL - mu * cosL);
            if (hCur <= 1e-12 || aDownL <= 0) {
                stopped = true;
                stopX = -hCur / Math.tan(TRACK.alphaL * DEG);
                stopH = hCur;
                break;
            }
            var distL = hCur / sinL;
            var dtL = Math.sqrt(2 * distL / aDownL);
            var v1 = aDownL * dtL;
            var qRateL = mu * m * G * cosL;
            segs.push({
                t0: tCur, t1: tCur + dtL, seg: 'left-down', dir: 1,
                v0: 0, a: aDownL, q0: qCur, qRate: qRateL,
                xStart: -distL * cosL, hStart: hCur,
                ux: cosL, uh: -sinL,
            });
            tCur += dtL;
            qCur += qRateL * distL;
            if (firstPass) vBottom = v1;

            // ── 2. 水平底面向右 ──
            if (mu > 0 && v1 * v1 <= 2 * mu * G * d0) {
                var distStopR = (v1 * v1) / (2 * mu * G);
                var dtStopR = v1 / (mu * G);
                segs.push({
                    t0: tCur, t1: tCur + dtStopR, seg: 'flat-right', dir: 1,
                    v0: v1, a: -mu * G, q0: qCur, qRate: mu * m * G,
                    xStart: 0, hStart: 0, ux: 1, uh: 0,
                });
                tCur += dtStopR;
                qCur += mu * m * G * distStopR;
                stopped = true;
                stopX = distStopR;
                stopH = 0;
                if (firstPass) h1 = 0;
                break;
            }
            var v2 = Math.sqrt(Math.max(0, v1 * v1 - 2 * mu * G * d0));
            var dtFR = mu > 0 ? (v1 - v2) / (mu * G) : d0 / v1;
            segs.push({
                t0: tCur, t1: tCur + dtFR, seg: 'flat-right', dir: 1,
                v0: v1, a: -mu * G, q0: qCur, qRate: mu * m * G,
                xStart: 0, hStart: 0, ux: 1, uh: 0,
            });
            tCur += dtFR;
            qCur += mu * m * G * d0;

            // ── 3. 右坡上滑 ──
            var aUpR = -G * (sinR + mu * cosR);
            var distUpR = (v2 * v2) / (2 * (-aUpR));
            var dtUpR = v2 / (-aUpR);
            var qRateR = mu * m * G * cosR;
            var hRight = distUpR * sinR;
            segs.push({
                t0: tCur, t1: tCur + dtUpR, seg: 'right-up', dir: 1,
                v0: v2, a: aUpR, q0: qCur, qRate: qRateR,
                xStart: d0, hStart: 0, ux: cosR, uh: sinR,
            });
            tCur += dtUpR;
            qCur += qRateR * distUpR;
            if (firstPass) {
                h1 = hRight;
                firstPass = false;
            }

            // ── 4. 右坡下滑 ──
            var aDownR = G * (sinR - mu * cosR);
            if (hRight <= 1e-12 || aDownR <= 0) {
                stopped = true;
                stopX = d0 + distUpR * cosR;
                stopH = hRight;
                break;
            }
            var dtDownR = Math.sqrt(2 * distUpR / aDownR);
            var v3 = aDownR * dtDownR;
            segs.push({
                t0: tCur, t1: tCur + dtDownR, seg: 'right-down', dir: -1,
                v0: 0, a: aDownR, q0: qCur, qRate: qRateR,
                xStart: d0 + distUpR * cosR, hStart: hRight,
                ux: -cosR, uh: -sinR,
            });
            tCur += dtDownR;
            qCur += qRateR * distUpR;

            // ── 5. 水平底面向左 ──
            if (mu > 0 && v3 * v3 <= 2 * mu * G * d0) {
                var distStopL = (v3 * v3) / (2 * mu * G);
                var dtStopL = v3 / (mu * G);
                segs.push({
                    t0: tCur, t1: tCur + dtStopL, seg: 'flat-left', dir: -1,
                    v0: v3, a: -mu * G, q0: qCur, qRate: mu * m * G,
                    xStart: d0, hStart: 0, ux: -1, uh: 0,
                });
                tCur += dtStopL;
                qCur += mu * m * G * distStopL;
                stopped = true;
                stopX = d0 - distStopL;
                stopH = 0;
                break;
            }
            var v4 = Math.sqrt(Math.max(0, v3 * v3 - 2 * mu * G * d0));
            var dtFL = mu > 0 ? (v3 - v4) / (mu * G) : d0 / v3;
            segs.push({
                t0: tCur, t1: tCur + dtFL, seg: 'flat-left', dir: -1,
                v0: v3, a: -mu * G, q0: qCur, qRate: mu * m * G,
                xStart: d0, hStart: 0, ux: -1, uh: 0,
            });
            tCur += dtFL;
            qCur += mu * m * G * d0;

            // ── 6. 左坡上滑 ──
            var aUpL = -G * (sinL + mu * cosL);
            var distUpL = (v4 * v4) / (2 * (-aUpL));
            var dtUpL = v4 / (-aUpL);
            hCur = distUpL * sinL;
            segs.push({
                t0: tCur, t1: tCur + dtUpL, seg: 'left-up', dir: -1,
                v0: v4, a: aUpL, q0: qCur, qRate: qRateL,
                xStart: 0, hStart: 0, ux: -cosL, uh: sinL,
            });
            tCur += dtUpL;
            qCur += qRateL * distUpL;
            if (hCur < 1e-4) {
                stopped = true;
                stopX = 0;
                stopH = 0;
                break;
            }
        }

        return {
            segs: segs,
            totalT: tCur,
            finalQ: qCur,
            vBottom: vBottom,
            h1: h1,
            stopped: stopped,
            stopX: stopX,
            stopH: stopH,
        };
    }

    /**
     * 模式 A：雙斜面軌道（機械能守恆 vs 摩擦損耗）
     * @param {{ h0:number, m:number, mu:number, t?:number }} o
     */
    function trackState(o) {
        var h0 = o.h0 !== undefined ? o.h0 : LIMITS.h0.def;
        var m = o.m !== undefined ? o.m : LIMITS.mTrack.def;
        var mu = o.mu !== undefined ? o.mu : LIMITS.muTrack.def;
        var tIn = o.t !== undefined && o.t > 0 ? o.t : 0;

        var Etotal = m * G * h0;
        var table = buildTrackSegments(h0, m, mu, 30);
        var cycleT = table.totalT;

        var x, h, v, dir, seg, Q, stopped;
        if (mu === 0 && cycleT > 0) {
            var tMod = tIn % cycleT;
            var sObj = findSegment(table.segs, tMod);
            var tau = tMod - sObj.t0;
            var d = Math.max(0, sObj.v0 * tau + 0.5 * sObj.a * tau * tau);
            x = sObj.xStart + sObj.ux * d;
            h = Math.max(0, sObj.hStart + sObj.uh * d);
            v = Math.max(0, sObj.v0 + sObj.a * tau);
            dir = sObj.dir;
            seg = sObj.seg;
            Q = 0;
            stopped = false;
        } else if (tIn >= cycleT && table.stopped) {
            x = table.stopX;
            h = table.stopH;
            v = 0;
            dir = 0;
            seg = 'stopped';
            Q = table.finalQ;
            stopped = true;
        } else {
            var tUse = Math.min(tIn, cycleT);
            var sObj2 = findSegment(table.segs, tUse);
            var tau2 = tUse - sObj2.t0;
            var d2 = Math.max(0, sObj2.v0 * tau2 + 0.5 * sObj2.a * tau2 * tau2);
            x = sObj2.xStart + sObj2.ux * d2;
            h = Math.max(0, sObj2.hStart + sObj2.uh * d2);
            v = Math.max(0, sObj2.v0 + sObj2.a * tau2);
            dir = sObj2.dir;
            seg = sObj2.seg;
            Q = sObj2.q0 + sObj2.qRate * d2;
            stopped = false;
        }

        var Ep = m * G * h;
        var Ek = 0.5 * m * v * v;
        var Emech = Ep + Ek;

        return {
            h0: h0,
            m: m,
            mu: mu,
            t: tIn,
            x: x,
            h: h,
            v: v,
            dir: dir,
            seg: seg,
            Ep: Ep,
            Ek: Ek,
            Q: Q,
            Emech: Emech,
            Etotal: Etotal,
            h1: table.h1,
            stopped: stopped,
            vBottom: table.vBottom,
            cycleT: cycleT,
            tableTotalT: cycleT,
            stopsOnFlat: table.h1 <= 1e-12,
        };
    }

    function findSegment(segs, t) {
        if (!segs.length) {
            return { t0: 0, t1: 0, seg: 'stopped', dir: 0, v0: 0, a: 0, q0: 0, qRate: 0, xStart: 0, hStart: 0, ux: 1, uh: 0 };
        }
        for (var i = 0; i < segs.length; i++) {
            if (t <= segs[i].t1 || i === segs.length - 1) return segs[i];
        }
        return segs[segs.length - 1];
    }

    /**
     * 模式 B：斜拉力與動能定理
     * @param {{ F:number, theta:number, mu:number, s:number, frac?:number }} o
     */
    function workState(o) {
        var F = o.F !== undefined ? o.F : LIMITS.F.def;
        var theta = o.theta !== undefined ? o.theta : LIMITS.thetaWork.def;
        var mu = o.mu !== undefined ? o.mu : LIMITS.muWork.def;
        var s = o.s !== undefined ? o.s : LIMITS.s.def;
        var frac = o.frac !== undefined ? clamp(o.frac, 0, 1) : 1;

        var m = WORK_CONST.m;
        var v0 = WORK_CONST.v0;
        var Ek0 = 0.5 * m * v0 * v0;
        var rad = theta * DEG;
        var N = Math.max(0, m * G - F * Math.sin(rad));
        var f = mu * N;
        var Fx = F * Math.cos(rad);
        var Fy = F * Math.sin(rad);
        var Fnet = Fx - f;
        var a = Fnet / m;

        var sStop = Fnet < -1e-12 ? Ek0 / (-Fnet) : Infinity;
        var sEff = Math.min(s, sStop);
        var stoppedEarly = sStop < s - 1e-12;

        var sCur = sEff * frac;
        var WF = Fx * sCur;
        var Wf = -f * sCur;
        var Wnet = WF + Wf;
        var rawEk1 = Ek0 + Wnet;
        var Ek1 = (stoppedEarly && frac >= 1 - 1e-12) || rawEk1 <= 1e-12 ? 0 : rawEk1;
        var dEk = Ek1 - Ek0;
        var v1 = Math.sqrt(2 * Ek1 / m);

        return {
            F: F,
            theta: theta,
            mu: mu,
            s: s,
            frac: frac,
            m: m,
            v0: v0,
            Ek0: Ek0,
            N: N,
            f: f,
            Fx: Fx,
            Fy: Fy,
            Fnet: Fnet,
            a: a,
            sStop: sStop,
            sEff: sEff,
            sCur: sCur,
            stoppedEarly: stoppedEarly,
            WF: WF,
            Wf: Wf,
            Wnet: Wnet,
            Ek1: Ek1,
            dEk: dEk,
            v1: v1,
        };
    }

    /**
     * 模式 C：彈簧彈射上坡（三種能量轉換）
     * @param {{ k:number, x0:number, m:number, theta:number, t?:number }} o
     */
    function springState(o) {
        var k = o.k !== undefined ? o.k : LIMITS.k.def;
        var x0 = o.x0 !== undefined ? o.x0 : LIMITS.x0.def;
        var m = o.m !== undefined ? o.m : LIMITS.mSpring.def;
        var theta = o.theta !== undefined ? o.theta : LIMITS.thetaSpring.def;
        var tIn = o.t !== undefined && o.t > 0 ? o.t : 0;

        var Etotal = 0.5 * k * x0 * x0;
        var omega = Math.sqrt(k / m);
        var v0 = x0 * omega;
        var sinT = Math.sin(theta * DEG);
        var cosT = Math.cos(theta * DEG);
        var hMax = Etotal / (m * G);
        var LMax = hMax / sinT;
        var dFlat = SPRING_CONST.dFlat;

        var t1 = (Math.PI / 2) / omega;   // 彈簧釋放（四分之一簡諧週期）
        var t2 = dFlat / v0;              // 光滑平軌
        var t3 = v0 / (G * sinT);         // 斜面上滑至最高點
        var halfT = t1 + t2 + t3;
        var cycleT = 2 * halfT;

        var tMod = cycleT > 0 ? (tIn % cycleT) : 0;
        var goingUp = tMod <= halfT;
        var tau = goingUp ? tMod : (cycleT - tMod);

        var x = 0;        // 彈簧壓縮量（m）
        var px = 0;       // 滑塊相對彈簧原長點的水平位置（m）
        var h = 0;        // 滑塊高度（m）
        var L = 0;        // 沿斜面距離（m）
        var v = 0;
        var phase = 'spring';

        if (tau <= t1) {
            x = x0 * Math.cos(omega * tau);
            px = -x;
            h = 0;
            v = v0 * Math.sin(omega * tau);
            phase = goingUp ? 'launch' : 'compress';
        } else if (tau <= t1 + t2) {
            var u2 = tau - t1;
            x = 0;
            px = v0 * u2;
            h = 0;
            v = v0;
            phase = goingUp ? 'flat-up' : 'flat-down';
        } else {
            var u3 = Math.min(t3, tau - t1 - t2);
            var aRamp = G * sinT;
            L = Math.max(0, v0 * u3 - 0.5 * aRamp * u3 * u3);
            v = Math.max(0, v0 - aRamp * u3);
            x = 0;
            px = dFlat + L * cosT;
            h = L * sinT;
            phase = goingUp ? 'ramp-up' : 'ramp-down';
        }

        var EpEl = 0.5 * k * x * x;
        var EpG = m * G * h;
        var Ek = 0.5 * m * v * v;

        return {
            k: k,
            x0: x0,
            m: m,
            theta: theta,
            t: tIn,
            x: x,
            px: px,
            h: h,
            L: L,
            v: v,
            dir: goingUp ? 1 : -1,
            phase: phase,
            EpEl: EpEl,
            Ek: Ek,
            EpG: EpG,
            Etotal: Etotal,
            v0: v0,
            hMax: hMax,
            LMax: LMax,
            dFlat: dFlat,
            t1: t1,
            t2: t2,
            t3: t3,
            cycleT: cycleT,
        };
    }

    return {
        G: G,
        TRACK: TRACK,
        WORK_CONST: WORK_CONST,
        SPRING_CONST: SPRING_CONST,
        LIMITS: LIMITS,
        trackHeight: trackHeight,
        buildTrackSegments: buildTrackSegments,
        trackState: trackState,
        workState: workState,
        springState: springState,
    };
})();
