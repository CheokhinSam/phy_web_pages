/**
 * 終端速度與流體阻力（11-terminal-velocity）純物理模組
 *
 * 零 DOM、Node 可讀（verify-terminal-velocity.js 以 new Function 載入）。
 * 二次流體阻力 F_d = k v^2，RK4 數值積分支援開傘時阻力係數階躍。
 */
var TerminalVelocityKit = (function () {
    'use strict';

    const H0 = 4000;

    const DEFAULTS = {
        m: 70,
        g: 9.8,
        k: 0.25,
        deployAlt: 1400,
        chuteMult: '12',
    };

    const LIMITS = {
        m:         { min: 40,  max: 120,  step: 5 },
        g:         { min: 1.6, max: 15.0, step: 0.2 },
        k:         { min: 0.0, max: 0.80, step: 0.05 },
        deployAlt: { min: 0,   max: 3000, step: 200 },
    };

    const CHUTE_MULTS = {
        '6':  { label: '6×（小傘）', value: 6 },
        '12': { label: '12×（標準）', value: 12 },
        '20': { label: '20×（大傘）', value: 20 },
    };

    function terminalSpeed(m, g, k) {
        if (k <= 1e-12) return Infinity;
        return Math.sqrt((m * g) / k);
    }

    function analyticFreefallV(t, m, g, k) {
        if (k <= 1e-12) return g * t;
        const vt = terminalSpeed(m, g, k);
        return vt * Math.tanh((g * t) / vt);
    }

    function accel(v, m, g, k) {
        return g - (k / m) * v * v;
    }

    /** RK4 積分產生完整跳傘軌跡（從 h = H0, v = 0 到著陸或 300 s） */
    function simulate(params, dt) {
        const p = params || {};
        const m = Number.isFinite(p.m) ? p.m : DEFAULTS.m;
        const g = Number.isFinite(p.g) ? p.g : DEFAULTS.g;
        const k = Number.isFinite(p.k) ? Math.max(0, p.k) : DEFAULTS.k;
        const deployAlt = Number.isFinite(p.deployAlt) ? Math.max(0, p.deployAlt) : DEFAULTS.deployAlt;
        const multKey = String(p.chuteMult !== undefined ? p.chuteMult : DEFAULTS.chuteMult);
        const chuteMult = CHUTE_MULTS[multKey] ? CHUTE_MULTS[multKey].value : (Number(multKey) || 12);

        const step = Number.isFinite(dt) && dt > 0 ? dt : 0.05;
        const maxTime = 300;

        const fg = m * g;
        const kOpen = k * chuteMult;
        const vt1 = terminalSpeed(m, g, k);
        const vt2 = (deployAlt > 0 && k > 1e-12) ? terminalSpeed(m, g, kOpen) : vt1;

        let t = 0;
        let h = H0;
        let v = 0;
        let chuteOpen = false;
        let tDeploy = null;
        let vDeploy = null;

        const pts = [{
            t: 0,
            h: H0,
            v: 0,
            a: g,
            fd: 0,
            fg,
            chuteOpen: false,
        }];

        while (h > 0 && t < maxTime) {
            if (deployAlt > 0 && k > 1e-12 && !chuteOpen && h <= deployAlt) {
                chuteOpen = true;
                tDeploy = t;
                vDeploy = v;
                // 紀錄開傘瞬間加速度跳變點
                const fdJump = kOpen * v * v;
                pts.push({
                    t,
                    h,
                    v,
                    a: g - (kOpen / m) * v * v,
                    fd: fdJump,
                    fg,
                    chuteOpen: true,
                });
            }

            const kCur = chuteOpen ? kOpen : k;

            const dh1 = -v;
            const dv1 = accel(v, m, g, kCur);

            const v2 = Math.max(0, v + 0.5 * step * dv1);
            const dh2 = -v2;
            const dv2 = accel(v2, m, g, kCur);

            const v3 = Math.max(0, v + 0.5 * step * dv2);
            const dh3 = -v3;
            const dv3 = accel(v3, m, g, kCur);

            const v4 = Math.max(0, v + step * dv3);
            const dh4 = -v4;
            const dv4 = accel(v4, m, g, kCur);

            const hNext = h + (step / 6) * (dh1 + 2 * dh2 + 2 * dh3 + dh4);
            const vNext = Math.max(0, v + (step / 6) * (dv1 + 2 * dv2 + 2 * dv3 + dv4));
            const tNext = t + step;

            if (hNext <= 0) {
                const frac = h > 1e-12 ? Math.max(0, Math.min(1, h / (h - hNext))) : 1;
                const tLand = t + frac * step;
                const vLand = v + frac * (vNext - v);
                const fdLand = kCur * vLand * vLand;
                pts.push({
                    t: tLand,
                    h: 0,
                    v: vLand,
                    a: accel(vLand, m, g, kCur),
                    fd: fdLand,
                    fg,
                    chuteOpen,
                });
                t = tLand;
                h = 0;
                v = vLand;
                break;
            }

            t = tNext;
            h = hNext;
            v = vNext;
            const fd = kCur * v * v;
            pts.push({
                t,
                h,
                v,
                a: accel(v, m, g, kCur),
                fd,
                fg,
                chuteOpen,
            });
        }

        return {
            m,
            g,
            k,
            deployAlt,
            chuteMult,
            kOpen,
            fg,
            vt1,
            vt2,
            tDeploy,
            vDeploy,
            tLand: pts[pts.length - 1].t,
            pts,
        };
    }

    /** 以時間 t 線性內插模擬軌跡 */
    function sampleAt(profile, t) {
        const pts = profile.pts;
        const last = pts[pts.length - 1];
        const tc = Math.max(0, Math.min(Number.isFinite(t) ? t : 0, last.t));
        const landed = t >= last.t - 1e-9;

        // 二分搜尋區間
        let lo = 0, hi = pts.length - 1;
        while (hi - lo > 1) {
            const mid = (lo + hi) >> 1;
            if (pts[mid].t <= tc) lo = mid;
            else hi = mid;
        }
        const p0 = pts[lo];
        const p1 = pts[hi];
        const span = p1.t - p0.t;
        const f = span > 1e-12 ? (tc - p0.t) / span : 0;

        // 若跨越開傘跳變點，直接取開傘後那一側，避免內插出假狀態
        let h, v, a, fd, chuteOpen;
        if (p1.chuteOpen && !p0.chuteOpen && span <= 1e-9) {
            h = p1.h; v = p1.v; a = p1.a; fd = p1.fd; chuteOpen = true;
        } else {
            h = p0.h + f * (p1.h - p0.h);
            v = p0.v + f * (p1.v - p0.v);
            a = p0.a + f * (p1.a - p0.a);
            fd = p0.fd + f * (p1.fd - p0.fd);
            chuteOpen = p0.chuteOpen;
        }

        const fg = profile.fg;
        const fNet = fg - fd;
        const vtCurrent = chuteOpen ? profile.vt2 : profile.vt1;

        return {
            t: tc,
            h,
            v,
            a,
            fg,
            fd,
            fNet,
            chuteOpen,
            vtCurrent,
            vt1: profile.vt1,
            vt2: profile.vt2,
            tDeploy: profile.tDeploy,
            tLand: profile.tLand,
            landed,
            deployAlt: profile.deployAlt,
            m: profile.m,
            g: profile.g,
            k: profile.k,
            chuteMult: profile.chuteMult,
        };
    }

    return {
        H0,
        DEFAULTS,
        LIMITS,
        CHUTE_MULTS,
        terminalSpeed,
        analyticFreefallV,
        accel,
        simulate,
        sampleAt,
    };
})();
