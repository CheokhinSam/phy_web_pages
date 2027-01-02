/**
 * 🎡 圓周運動與向心力 — 純物理模組（沒有 DOM，Node 可讀）
 *
 * 單位：公尺、公斤、牛頓、m/s、度。
 * 重力加速度：g = 10 N/kg（課堂簡化；LIMITS.G = 10）。
 * 角度：thetaDeg 是度，theta 是弧度。
 *
 * 符號約定
 *   conical : L 繩長、theta 與鉛直線夾角、r = L sinθ 水平圓半徑、
 *             h = L cosθ 鉛直高度、T 繩張力、T_per 週期。
 *   banked  : R 彎道半徑、theta 軌道傾角、v 速率、mUnits 是以 10⁴ kg 為單位
 *             的質量（mass = mUnits × 10⁴ kg）。
 *             F_req = m v² / R（向內）、F_ideal = m g tanθ（重力＋支持力的
 *             水平合力，向內）；sideSigned = F_req − F_ideal。正值代表外軌
 *             向內擠，負值代表內軌向外擠。
 *   bridge  : shape = 'convex'（拱橋，車在最高點）或 'concave'（凹橋，車在
 *             最低點）。凸橋 N = max(0, m(g − v²/R))；v > v_c 時車已離橋，
 *             N = 0。凹橋 N = m(g + v²/R)。
 *   vertical: R 半徑、v_b 最低點速率、v_t 最高點速率、T_b／T_t 最低／最高點
 *             繩張力。完成圓周的條件 v_b ≥ √(5gR)；繩鬆弛時 v_t = 0、T_t = 0。
 *             相位 phi 由最低點量起（phi = 0 在最低點、phi = π 在最高點）。
 *
 * 座標（給畫面讀的純幾何）
 *   conicalGeometry ：原點在懸點，-y 是鉛直向下；bob 在 (r cosφ, −h, r sinφ)。
 *   bankedGeometry  ：列車在原點；inward = (0,0,-1) 指向彎道圓心，up = (0,1,0)。
 *   bridgeGeometry  ：車在原點；normalDir 指向橋面外側（向上），centerDir 指向
 *                     圓心（凸橋向下、凹橋向上）；velocityDir = (1,0,0)。
 *   verticalGeometry：原點在圓心，y 向上；phi = 0 在最低點 (0,−R,0)，
 *                     phi = π 在最高點 (0,+R,0)。
 *
 * 這個模組只回傳物理量與單位方向向量，不碰任何 DOM、three.js 或繪圖。
 */
var CircularMotionKit = (function () {
    'use strict';

    const G = 10;
    const EPS = 1e-9;

    function lim(min, max, step, def) {
        return { min: min, max: max, step: step, def: def };
    }

    const LIMITS = {
        G: G,
        conical: {
            L: lim(0.20, 1.00, 0.05, 0.50),
            theta: lim(10, 70, 5, 30),
            m: lim(0.1, 2.0, 0.1, 0.5),
        },
        banked: {
            R: lim(40, 200, 10, 80),
            theta: lim(0, 45, 5, 15),
            v: lim(0, 50, 0.1, 15),
            m: lim(1, 10, 1, 5),          // ×10⁴ kg
        },
        bridge: {
            shape: { def: 'convex' },
            m: lim(500, 2000, 100, 1000),
            R: lim(20, 100, 5, 40),
            v: lim(0, 35, 1, 10),
        },
        vertical: {
            R: lim(0.2, 1.0, 0.05, 0.5),
            m: lim(0.1, 2.0, 0.1, 0.5),
            vb: lim(0, 10, 0.2, 6),
        },
    };

    function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

    /** 有限數字才接受；否則退回預設值，再夾進範圍。 */
    function readNum(v, spec) {
        const n = Number(v);
        const ok = Number.isFinite(n) ? n : spec.def;
        return clamp(ok, spec.min, spec.max);
    }

    function readShape(v) { return v === 'concave' ? 'concave' : 'convex'; }

    // ======================================================================
    // A. 圓錐擺
    // ======================================================================
    function conicalState(raw) {
        raw = raw || {};
        const L = readNum(raw.L, LIMITS.conical.L);
        const thetaDeg = readNum(raw.theta, LIMITS.conical.theta);
        const m = readNum(raw.m, LIMITS.conical.m);
        const theta = thetaDeg * Math.PI / 180;

        const r = L * Math.sin(theta);
        const h = L * Math.cos(theta);
        const omega = Math.sqrt(G / h);
        const v = omega * r;
        const ac = G * Math.tan(theta);
        const Fc = m * ac;
        const tension = m * G / Math.cos(theta);
        const period = 2 * Math.PI * Math.sqrt(h / G);
        const mg = m * G;

        return {
            L: L, thetaDeg: thetaDeg, theta: theta, m: m,
            r: r, h: h, omega: omega, v: v,
            ac: ac, Fc: Fc, tension: tension, period: period, mg: mg,
        };
    }

    /**
     * 擺錘在相位 phi 的幾何。
     * 回傳的 tensionDir 是「繩對擺錘的拉力方向」（沿繩指向懸點）、
     * netDir 是「合力方向」（水平指向圓心）、weightDir 是重力方向。
     */
    function conicalGeometry(st, phi) {
        const p = Number.isFinite(phi) ? phi : 0;
        const c = Math.cos(p), s = Math.sin(p);
        const bob = { x: st.r * c, y: -st.h, z: st.r * s };
        const r = st.r, L = st.L, h = st.h;
        const tensionDir = r > 0
            ? { x: -r * c / L, y: h / L, z: -r * s / L }
            : { x: 0, y: 1, z: 0 };
        const netDir = { x: -c, y: 0, z: -s };
        const tangent = r > 0
            ? { x: -s, y: 0, z: c }
            : { x: 1, y: 0, z: 0 };
        return {
            bob: bob,
            tensionDir: tensionDir,
            weightDir: { x: 0, y: -1, z: 0 },
            netDir: netDir,
            tangent: tangent,
            period: st.period,
        };
    }

    // ======================================================================
    // B. 火車轉彎（斜面軌道）
    // ======================================================================
    function bankedState(raw) {
        raw = raw || {};
        const R = readNum(raw.R, LIMITS.banked.R);
        const thetaDeg = readNum(raw.theta, LIMITS.banked.theta);
        const v = readNum(raw.v, LIMITS.banked.v);
        const mUnits = readNum(raw.m, LIMITS.banked.m);
        const theta = thetaDeg * Math.PI / 180;
        const mass = mUnits * 1e4;
        const mg = mass * G;
        const tan = Math.tan(theta);

        const v0 = Math.sqrt(G * R * tan);
        const F_req = mass * v * v / R;
        const F_ideal = mass * G * tan;
        const N = mg / Math.cos(theta);
        const sideSigned = F_req - F_ideal;
        const deltaF = Math.abs(sideSigned);
        const tol = EPS * Math.max(1, F_req, F_ideal);
        const side = sideSigned > tol ? 'outer'
            : sideSigned < -tol ? 'inner'
            : 'none';
        const sideText = side === 'outer' ? '外軌向內擠'
            : side === 'inner' ? '內軌向外擠'
            : '無側壓';

        return {
            R: R, thetaDeg: thetaDeg, theta: theta, v: v,
            mUnits: mUnits, mass: mass, mg: mg,
            v0: v0, F_req: F_req, F_ideal: F_ideal, N: N,
            sideSigned: sideSigned, deltaF: deltaF,
            side: side, sideText: sideText,
        };
    }

    /** 列車在原點時的力方向（彎道求心方向 = inward = (0,0,-1)）。 */
    function bankedGeometry(st) {
        const c = Math.cos(st.theta), s = Math.sin(st.theta);
        const inward = { x: 0, y: 0, z: -1 };
        const outward = { x: 0, y: 0, z: 1 };
        const normalDir = { x: 0, y: c, z: -s };       // 支持力：垂直軌道面
        const weightDir = { x: 0, y: -1, z: 0 };
        const idealNetDir = st.theta > 1e-12 ? inward : { x: 0, y: 0, z: 0 };
        let sideDir = { x: 0, y: 0, z: 0 };
        if (st.side === 'outer') sideDir = inward;
        else if (st.side === 'inner') sideDir = outward;
        return {
            inward: inward, outward: outward,
            normalDir: normalDir, weightDir: weightDir,
            idealNetDir: idealNetDir, sideDir: sideDir,
            tangentDir: { x: 1, y: 0, z: 0 },
        };
    }

    // ======================================================================
    // C. 拱橋與凹橋
    // ======================================================================
    function bridgeState(raw) {
        raw = raw || {};
        const shape = readShape(raw.shape);
        const m = readNum(raw.m, LIMITS.bridge.m);
        const R = readNum(raw.R, LIMITS.bridge.R);
        const v = readNum(raw.v, LIMITS.bridge.v);
        const mg = m * G;
        const ac = v * v / R;
        const Fc = m * ac;
        const vc = Math.sqrt(G * R);
        const rawN = shape === 'convex' ? mg - Fc : mg + Fc;
        const tol = EPS * Math.max(1, vc);

        let N, kind, status;
        if (shape === 'convex') {
            if (v > vc + tol) {
                N = 0;
                kind = 'leave';
                status = '飛離橋面';
            } else if (Math.abs(v - vc) <= tol) {
                N = 0;
                kind = 'critical';
                status = '臨界：N = 0';
            } else {
                N = rawN;
                if (Math.abs(N - mg) <= tol) {
                    kind = 'balance';
                    status = 'N = mg（無失重／超重）';
                } else {
                    kind = 'light';
                    status = '失重：N = ' + N.toFixed(0) + ' N';
                }
            }
        } else {
            N = rawN;
            if (Math.abs(N - mg) <= tol) {
                kind = 'balance';
                status = 'N = mg（無失重／超重）';
            } else {
                kind = 'heavy';
                status = '超重：N = ' + N.toFixed(0) + ' N';
            }
        }

        return {
            shape: shape, m: m, R: R, v: v,
            mg: mg, ac: ac, Fc: Fc, vc: vc,
            rawN: rawN, N: N, kind: kind, status: status,
        };
    }

    /** 車在橋頂／橋底時的方向。normalDir 永遠朝上（橋面外側）。 */
    function bridgeGeometry(st) {
        const convex = st.shape === 'convex';
        return {
            normalDir: { x: 0, y: 1, z: 0 },
            weightDir: { x: 0, y: -1, z: 0 },
            centerDir: convex ? { x: 0, y: -1, z: 0 } : { x: 0, y: 1, z: 0 },
            velocityDir: { x: 1, y: 0, z: 0 },
        };
    }

    // ======================================================================
    // D. 豎直圓周（繩模型）
    // ======================================================================
    function verticalCircleState(raw) {
        raw = raw || {};
        const R = readNum(raw.R, LIMITS.vertical.R);
        const m = readNum(raw.m, LIMITS.vertical.m);
        const vb = readNum(raw.vb, LIMITS.vertical.vb);
        const vc = Math.sqrt(G * R);                 // 最高點繩剛好不鬆：√(gR)
        const vOsc = Math.sqrt(2 * G * R);           // 到水平點速度為 0：√(2gR)
        const vComplete = Math.sqrt(5 * G * R);      // 完成圓周：√(5gR)
        const complete = vb >= vComplete - EPS * Math.max(1, vComplete);
        const Tb = m * (vb * vb / R + G);
        const mg = m * G;

        let vt = 0, Tt = 0, kind, status;
        let slackAngle = null, maxAngle = null;
        if (complete) {
            const vt2 = Math.max(0, vb * vb - 4 * G * R);
            vt = Math.sqrt(vt2);
            Tt = m * (vt * vt / R - G);
            if (Math.abs(Tt) < 1e-8) Tt = 0;
            Tt = Math.max(0, Tt);
            kind = 'complete';
            status = '完成圓周';
        } else if (vb < vOsc - EPS * Math.max(1, vOsc)) {
            // 繩全程拉緊，在最低點兩側往復擺動；最高只到 cosφ = 1 − v_b²/(2gR)
            maxAngle = Math.acos(clamp(1 - (vb * vb) / (2 * G * R), -1, 1));
            kind = 'oscillate';
            status = '繩保持拉緊：往復擺動（到不了最高點）';
        } else {
            // 繩在中途張力為 0（cosφ_s = (2gR − v_b²)/(3gR)），之後做斜拋
            slackAngle = Math.acos(clamp((2 * G * R - vb * vb) / (3 * G * R), -1, 1));
            kind = 'slack';
            status = '繩鬆弛：離軌後做斜拋（到不了最高點）';
        }

        return {
            R: R, m: m, vb: vb, vc: vc, vOsc: vOsc, vComplete: vComplete,
            complete: complete, Tb: Tb, vt: vt, Tt: Tt,
            acBottom: vb * vb / R, acTop: complete ? vt * vt / R : 0,
            mg: mg, kind: kind, status: status,
            slackAngle: slackAngle, maxAngle: maxAngle,
        };
    }

    /**
     * 豎直圓周在相位 phi 的幾何與能量。三種 regime：
     *   complete ：全程圓周，v² = v_b² − 2gR(1 − cosφ)。
     *   oscillate：|φ| ≤ maxAngle 的圓弧往復（繩一直拉緊）。
     *   slack    ：0 ≤ φ ≤ slackAngle 沿圓弧；過 slackAngle 後繩張力為 0，
     *              以該點速度做斜拋，直到 phase 參數超過為止。
     * 張力（沿半徑向內）T = m(v²/R + g cosφ)；繩鬆弛後 T = 0。
     */
    function verticalGeometry(st, phi) {
        const rawPhi = Number.isFinite(phi) ? phi : 0;
        let p = rawPhi;
        if (st.kind === 'oscillate') {
            const A = st.maxAngle;
            p = clamp(rawPhi, -A, A);
        }
        const slackStage = st.kind === 'slack' && st.slackAngle != null && rawPhi > st.slackAngle + 1e-12;
        if (slackStage) {
            const ps = st.slackAngle;
            const cS = Math.cos(ps), sS = Math.sin(ps);
            const vs2 = Math.max(0, st.vb * st.vb - 2 * G * st.R * (1 - cS));
            const vs = Math.sqrt(vs2);
            const xS = st.R * sS, yS = -st.R * cS;
            // 以弧長參數化：phase 每增加 1 rad 對應沿圓弧走 R。
            // vs = 0（正好到水平點）時用特徵時間 √(R/g) 讓動畫仍會落下。
            const tRaw = vs > 1e-9
                ? (rawPhi - ps) * st.R / vs
                : (rawPhi - ps) * Math.sqrt(st.R / G);
            // 動畫只取離軌後的一小段（水平 ≤0.5R、下落 ≤0.55R），畫面才留在取景框內
            const vy0 = Math.abs(vs * sS);
            const tHoriz = 0.5 * st.R / Math.max(vs, 1e-9);
            const tDrop = (-vy0 + Math.sqrt(vy0 * vy0 + 2 * G * 0.55 * st.R)) / G;
            const t = Math.min(tRaw, tHoriz, tDrop);
            const vx = vs * cS, vy = vs * sS;
            const pos = { x: xS + vx * t, y: yS + vy * t - 0.5 * G * t * t, z: 0 };
            const vyNow = vy - G * t;
            const speed = Math.hypot(vx, vyNow);
            const tangent = speed > 1e-9
                ? { x: vx / speed, y: vyNow / speed, z: 0 }
                : { x: cS, y: sS, z: 0 };
            return {
                pos: pos,
                speed: speed,
                tension: 0,
                centerDir: { x: -sS, y: cS, z: 0 },
                tensionDir: { x: -sS, y: cS, z: 0 },
                weightDir: { x: 0, y: -1, z: 0 },
                tangent: tangent,
                attached: false,
            };
        }
        const c = Math.cos(p), s = Math.sin(p);
        const pos = { x: st.R * s, y: -st.R * c, z: 0 };
        const speed2 = Math.max(0, st.vb * st.vb - 2 * G * st.R * (1 - c));
        const speed = Math.sqrt(speed2);
        const tension = st.m * (speed2 / st.R + G * c);
        const centerDir = { x: -s, y: c, z: 0 };
        const tangent = { x: c, y: s, z: 0 };
        return {
            pos: pos,
            speed: speed,
            tension: tension,
            centerDir: centerDir,
            tensionDir: centerDir,
            weightDir: { x: 0, y: -1, z: 0 },
            tangent: tangent,
            attached: true,
        };
    }

    const API = {
        G: G,
        LIMITS: LIMITS,
        clamp: clamp,
        conicalState: conicalState,
        conicalGeometry: conicalGeometry,
        bankedState: bankedState,
        bankedGeometry: bankedGeometry,
        bridgeState: bridgeState,
        bridgeGeometry: bridgeGeometry,
        verticalCircleState: verticalCircleState,
        verticalGeometry: verticalGeometry,
    };

    if (typeof window !== 'undefined') window.CircularMotionKit = API;
    return API;
})();
