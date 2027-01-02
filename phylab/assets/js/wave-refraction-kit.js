/**
 * wave-refraction-kit.js — 水波折射純物理與二維光學兩水深高度場模型（無 DOM，Node 可直接載入）
 *
 * 約定：
 *   分界線為鉛直線 x = bX；法線為水平線 y = cY。角度皆從水平法線量起。
 *   全反射只可能發生在「淺 → 深」（慢 → 快，v₂ > v₁）。
 *   非全反射時 reflectance 為 null（不是 0），代表本模型未繪製部分反射。
 *   反射波前是入射波前對分界線 x = bX 的鏡射，保證在分界線上逐一點相接（波的連續性）。
 *
 * 二維複數振幅場（u(P, t) = Re[Ψ(P) e^{−iωt}] = Re·cos(ωt) + Im·sin(ωt)）：
 *   入射：φ_inc  = k₁((x − bX) cosθ₁ − (y − cY) sinθ₁)  → 朝 (+cosθ₁, −sinθ₁)
 *   反射：φ_ref  = k₁(−(x − bX) cosθ₁ − (y − cY) sinθ₁) → 朝 (−cosθ₁, −sinθ₁)（全反射時加入）
 *   折射：φ_refr = k₂((x − bX) cosθ₂ − (y − cY) sinθ₂)  → 朝 (+cosθ₂, −sinθ₂)（非全反射時加入）
 *   由 Snell 定律 k₁ sinθ₁ = k₂ sinθ₂，因此在分界線 x = bX 上 Ψ 處處連續！
 */
var WaveRefractionKit = (function () {
    'use strict';

    const DEFAULTS = {
        direction: 'deepToShallow',
        overlay: 'rays',
        angle: 20,
        vDeep: 2.0,
        vShallow: 0.8,
        f: 1.0,
    };

    const LIMITS = {
        angle:    { min: 10,  max: 80,  step: 1,   def: DEFAULTS.angle    },
        vDeep:    { min: 1.0, max: 3.0, step: 0.1, def: DEFAULTS.vDeep    },
        vShallow: { min: 0.3, max: 1.5, step: 0.1, def: DEFAULTS.vShallow },
        f:        { min: 0.5, max: 2.0, step: 0.1, def: DEFAULTS.f        },
    };

    const WORLD = {
        W: 1280,
        H: 760,
        TITLE_TOP: 696,
        TANK_X: 36,
        TANK_Y: 26,
        TANK_W: 1208,
        TANK_H: 520,
        HEADER_H: 36,
        WAVE_Y: 562,
        WAVE_H: 106,
        SCALE: 78,
        RAY_LEN: 196,
    };

    /** 臨界角（度）；僅在慢 → 快（v2 > v1）時存在，其餘回傳 null。 */
    function criticalAngle(v1, v2) {
        if (!(v2 > v1)) return null;
        return Math.asin(v1 / v2) * (180 / Math.PI);
    }

    /** 折射定律（Snell's Law）與反射定律。 */
    function refract(angle1Deg, v1, v2) {
        const sinT2 = (v2 / v1) * Math.sin((angle1Deg * Math.PI) / 180);
        const total = Math.abs(sinT2) > 1;
        return {
            theta1: angle1Deg,
            theta2: total ? null : Math.asin(sinT2) * (180 / Math.PI),
            thetaR: angle1Deg,
            totalReflection: total,
            reflectance: total ? 1 : null,
        };
    }

    /** 波前線段兩端（世界座標）。 */
    function wavefrontSegment(cx, cy, offset, angleDeg, mirrorX, len) {
        const th = (angleDeg * Math.PI) / 180;
        const d = mirrorX ? -1 : 1;
        const bx = cx + d * offset * Math.cos(th);
        const by = cy - offset * Math.sin(th);
        const wx = d * Math.sin(th);
        const wy = Math.cos(th);
        return {
            x1: bx - wx * len, y1: by - wy * len,
            x2: bx + wx * len, y2: by + wy * len,
        };
    }

    /** 波前打在分界線 x = cx 上相對於 cy 的 y 座標。 */
    function boundaryCrossY(offset, angleDeg) {
        return -offset / Math.sin((angleDeg * Math.PI) / 180);
    }

    /** 將線段裁切到分界線左側（keepLeft=true）或右側（keepLeft=false）。 */
    function clipHalf(x1, y1, x2, y2, bX, keepLeft) {
        const inside = keepLeft ? (x) => x < bX : (x) => x > bX;
        const in1 = inside(x1);
        const in2 = inside(x2);
        if (in1 && in2) return { x1, y1, x2, y2 };
        if (!in1 && !in2) return null;
        const dx = x2 - x1;
        if (Math.abs(dx) < 1e-12) return null;
        if (in1) {
            const t = (bX - x1) / dx;
            return { x1, y1, x2: bX, y2: y1 + t * (y2 - y1) };
        }
        const t = (bX - x2) / (x1 - x2);
        return { x1: bX, y1: y2 + t * (y1 - y2), x2, y2 };
    }

    /** 三條光線端點（世界座標），全部通過 (cx, cy)。 */
    function rays(cx, cy, angle1Deg, v1, v2, len) {
        const r = refract(angle1Deg, v1, v2);
        const th1 = (angle1Deg * Math.PI) / 180;
        const out = {
            incident: {
                x1: cx - len * Math.cos(th1), y1: cy + len * Math.sin(th1),
                x2: cx, y2: cy,
            },
            reflected: null,
            refracted: null,
        };
        if (r.totalReflection) {
            out.reflected = {
                x1: cx, y1: cy,
                x2: cx - len * Math.cos(th1), y2: cy - len * Math.sin(th1),
            };
        } else {
            const th2 = (r.theta2 * Math.PI) / 180;
            out.refracted = {
                x1: cx, y1: cy,
                x2: cx + len * Math.cos(th2), y2: cy - len * Math.sin(th2),
            };
        }
        return out;
    }

    /** 單一點 (wx, wy) 之複數振幅。 */
    function complexAt(st, wx, wy, bXOverride, cYOverride) {
        const bX = bXOverride !== undefined ? bXOverride : (WORLD.TANK_X + WORLD.TANK_W * 0.5);
        const cY = cYOverride !== undefined ? cYOverride : (WORLD.TANK_Y + WORLD.HEADER_H + (WORLD.TANK_H - WORLD.HEADER_H - 2) * 0.5);
        const dx = wx - bX;
        const dy = wy - cY;
        const k1 = (2 * Math.PI) / (st.lambda1 * WORLD.SCALE);
        const th1 = (st.angle * Math.PI) / 180;
        const { theta2, totalReflection } = st.refraction;

        if (dx < 0) {
            const phInc = k1 * (dx * Math.cos(th1) - dy * Math.sin(th1));
            let re = Math.cos(phInc);
            let im = Math.sin(phInc);
            if (totalReflection) {
                const phRef = k1 * (-dx * Math.cos(th1) - dy * Math.sin(th1));
                re += Math.cos(phRef);
                im += Math.sin(phRef);
            }
            return { re, im };
        }
        if (totalReflection) {
            return { re: 0, im: 0 };
        }
        const k2 = (2 * Math.PI) / (st.lambda2 * WORLD.SCALE);
        const th2 = (theta2 * Math.PI) / 180;
        const phRefr = k2 * (dx * Math.cos(th2) - dy * Math.sin(th2));
        return { re: Math.cos(phRefr), im: Math.sin(phRefr) };
    }

    /** 預計算高解析度兩水深水槽之複數振幅表（只在參數變更時重算）。 */
    function buildField(st, opts) {
        opts = opts || {};
        const nx = opts.nx || 320;
        const ny = opts.ny || 140;
        const x0 = WORLD.TANK_X + 2;
        const y0 = WORLD.TANK_Y + WORLD.HEADER_H;
        const w = WORLD.TANK_W - 4;
        const h = WORLD.TANK_H - WORLD.HEADER_H - 2;
        const bX = WORLD.TANK_X + WORLD.TANK_W * 0.5;
        const cY = y0 + h * 0.5;
        const re = new Float32Array(nx * ny);
        const im = new Float32Array(nx * ny);
        const isRight = new Uint8Array(nx);
        let maxAbs = 0;

        for (let ix = 0; ix < nx; ix++) {
            const wx = x0 + (ix / (nx - 1)) * w;
            isRight[ix] = wx >= bX ? 1 : 0;
        }
        for (let iy = 0; iy < ny; iy++) {
            const wy = y0 + (iy / (ny - 1)) * h;
            const row = iy * nx;
            for (let ix = 0; ix < nx; ix++) {
                const wx = x0 + (ix / (nx - 1)) * w;
                const c = complexAt(st, wx, wy, bX, cY);
                re[row + ix] = c.re;
                im[row + ix] = c.im;
                const mag = Math.hypot(c.re, c.im);
                if (mag > maxAbs) maxAbs = mag;
            }
        }
        return { nx, ny, x0, y0, w, h, bX, cY, re, im, isRight, maxAbs, omega: st.omega };
    }

    /** 單一真相：每幀呼叫一次，同時供繪圖、卡片與底部標題列讀取。 */
    function state(params, t) {
        const p = params || {};
        const isDeepToShallow = (p.direction !== undefined ? p.direction : DEFAULTS.direction) !== 'shallowToDeep';
        const overlay = (p.overlay === 'wavefronts' || p.overlay === 'none') ? p.overlay : 'rays';
        const angle = Math.max(LIMITS.angle.min, Math.min(LIMITS.angle.max,
            Number(p.angle !== undefined ? p.angle : DEFAULTS.angle)));
        const vDeep = Math.max(LIMITS.vDeep.min, Math.min(LIMITS.vDeep.max,
            Number(p.vDeep !== undefined ? p.vDeep : DEFAULTS.vDeep)));
        const vShallow = Math.max(LIMITS.vShallow.min, Math.min(LIMITS.vShallow.max,
            Number(p.vShallow !== undefined ? p.vShallow : DEFAULTS.vShallow)));
        const f = Math.max(LIMITS.f.min, Math.min(LIMITS.f.max,
            Number(p.f !== undefined ? p.f : DEFAULTS.f)));

        const v1 = isDeepToShallow ? vDeep : vShallow;
        const v2 = isDeepToShallow ? vShallow : vDeep;
        const lambda1 = v1 / f;
        const lambda2 = v2 / f;
        const refraction = refract(angle, v1, v2);
        const thetaC = criticalAngle(v1, v2);
        const time = Math.max(0, Number(t) || 0);
        const omega = f * 2 * Math.PI;

        return {
            isDeepToShallow,
            direction: isDeepToShallow ? 'deepToShallow' : 'shallowToDeep',
            overlay,
            showWavefrontLines: overlay === 'wavefronts',
            showRayDiagram: overlay !== 'none',
            showNormal: overlay !== 'none',
            angle,
            vDeep,
            vShallow,
            f,
            omega,
            v1,
            v2,
            lambda1,
            lambda2,
            refraction,
            criticalAngle: thetaC,
            t: time,
            phase: time * omega,
        };
    }

    return {
        DEFAULTS,
        LIMITS,
        WORLD,
        criticalAngle,
        refract,
        wavefrontSegment,
        boundaryCrossY,
        clipHalf,
        rays,
        complexAt,
        buildField,
        state,
    };
})();
