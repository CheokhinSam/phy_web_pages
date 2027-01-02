/**
 * wave-reflection-kit.js — 水波反射純物理與二維光學水波槽模型（無 DOM，Node 可直接載入）
 *
 * 反射定律：θᵢ = θᵣ（皆從法線量起）
 * 波速關係：v = f λ（反射不改變頻率與波長）
 *
 * 二維水槽複數振幅場（u(P, t) = Re[Ψ(P) e^{−iωt}] = Re·cos(ωt) + Im·sin(ωt)）：
 *   平面波：
 *     φ_inc = k((x − incX) sinθ + (y − surfaceY) cosθ)  → 朝 (+sinθ, +cosθ) 撞牆
 *     φ_ref = k((x − incX) sinθ − (y − surfaceY) cosθ)  → 朝 (+sinθ, −cosθ) 離開
 *     搭配平滑波束包絡 beamEnvelope(dPerp)，在反射界面 y = surfaceY 上 dPerpInc = dPerpRef
 *     且 φ_inc = φ_ref，嚴格滿足剛性壁面同相疊加（Neumann 條件）。
 *   圓形波（鏡像法）：
 *     以波源 S 與鏡像虛像源 S' 疊加圓形波，在界面上 r₁ = r₂ 故同樣滿足同相疊加。
 */
var WaveReflectionKit = (function () {
    'use strict';

    const DEFAULTS = {
        waveType: 'plane',
        fieldMode: 'superposed',
        overlay: 'rays',
        angle: 30,
        lambda: 30,
        v: 80,
    };

    const LIMITS = {
        angle:  { min: 0,  max: 75,  step: 1, def: DEFAULTS.angle  },
        lambda: { min: 20, max: 60,  step: 1, def: DEFAULTS.lambda },
        v:      { min: 40, max: 150, step: 5, def: DEFAULTS.v      },
    };

    const WORLD = {
        W: 1280,
        H: 760,
        TITLE_TOP: 696,
        STAGE_X: 40,
        STAGE_Y: 26,
        STAGE_W: 1200,
        STAGE_H: 642,
        WATER_TOP: 62,
        SURFACE_Y: 540,
        INC_X: 640,
        SCALE: 2.0,
    };

    function smoothstep(edge0, edge1, x) {
        const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
        return t * t * (3 - 2 * t);
    }

    /** 準直波束橫向平滑包絡：讓平面波呈現清楚的入射波束與反射波束。 */
    function beamEnvelope(distPerp, coreHalfW, fadeW) {
        const c = coreHalfW !== undefined ? coreHalfW : 240;
        const f = fadeW !== undefined ? fadeW : 130;
        const ad = Math.abs(distPerp);
        if (ad <= c) return 1;
        return 1 - 0.92 * smoothstep(c, c + f, ad);
    }

    function reflectAngle(thetaIDeg) {
        return thetaIDeg;
    }

    function frequency(v, lambda) {
        return lambda > 0 ? v / lambda : 0;
    }

    function rayGeometry(incX, surfaceY, angleDeg, maxUp, maxHalfW) {
        const rad = (angleDeg * Math.PI) / 180;
        const sinA = Math.sin(rad);
        const cosA = Math.cos(rad);
        const up = maxUp !== undefined ? maxUp : (WORLD.SURFACE_Y - WORLD.STAGE_Y - 76);
        const halfW = maxHalfW !== undefined ? maxHalfW : (WORLD.STAGE_W / 2 - 90);
        const rayLen = Math.min(up, halfW / Math.max(sinA, 0.12));

        const start = { x: incX - rayLen * sinA, y: surfaceY - rayLen * cosA };
        const inc = { x: incX, y: surfaceY };
        const end = { x: incX + rayLen * sinA, y: surfaceY - rayLen * cosA };
        const imageSource = { x: start.x, y: 2 * surfaceY - start.y };
        const distToWall = surfaceY - start.y;

        return { rad, angleDeg, rayLen, start, inc, end, imageSource, distToWall };
    }

    /** 平面波前線段（世界座標），入射與反射在 y = surfaceY 上逐一點重合。 */
    function planeWavefronts(geom, lambdaW, travelW, halfWidth) {
        const sinA = Math.sin(geom.rad);
        const cosA = Math.cos(geom.rad);
        const hw = halfWidth !== undefined ? halfWidth : 780;
        const incident = [];
        const reflected = [];

        if (!(lambdaW > 0)) return { incident, reflected };

        const phi = ((travelW - geom.rayLen) % lambdaW + lambdaW) % lambdaW;
        const maxS = geom.rayLen + hw;
        const kMin = Math.floor(-(hw + lambdaW) / lambdaW);
        const kMax = Math.ceil((maxS + lambdaW) / lambdaW);

        for (let k = kMin; k <= kMax; k++) {
            const sr = phi + k * lambdaW;
            const prx = geom.inc.x + sr * sinA;
            const pry = geom.inc.y - sr * cosA;
            reflected.push({
                x1: prx - hw * cosA, y1: pry - hw * sinA,
                x2: prx + hw * cosA, y2: pry + hw * sinA,
            });

            const si = -sr;
            const pix = geom.inc.x - si * sinA;
            const piy = geom.inc.y - si * cosA;
            incident.push({
                x1: pix - hw * cosA, y1: piy + hw * sinA,
                x2: pix + hw * cosA, y2: piy - hw * sinA,
            });
        }

        return { incident, reflected };
    }

    function circularWavefronts(geom, lambdaW, travelW, maxR) {
        const incident = [];
        const reflected = [];
        if (!(lambdaW > 0)) {
            return { incident, reflected, source: geom.start, imageSource: geom.imageSource, distToWall: geom.distToWall };
        }
        const limit = maxR !== undefined ? maxR : 1450;
        const base = ((travelW % lambdaW) + lambdaW) % lambdaW;
        for (let r = base; r < limit; r += lambdaW) {
            if (r > 0.5) {
                incident.push(r);
                if (r > geom.distToWall) reflected.push(r);
            }
        }
        return {
            incident,
            reflected,
            source: geom.start,
            imageSource: geom.imageSource,
            distToWall: geom.distToWall,
        };
    }

    /** 單一點 (wx, wy) 之複數振幅（含平滑波束包絡，維持壁面同相條件）。 */
    function complexAt(st, wx, wy) {
        const g = st.geom;
        const k = (2 * Math.PI) / st.lambdaW;
        let incRe, incIm, refRe, refIm;

        if (st.waveType === 'circular') {
            const r1 = Math.hypot(wx - g.start.x, wy - g.start.y);
            const r2 = Math.hypot(wx - g.imageSource.x, wy - g.imageSource.y);
            const rRef = 140;
            const a1 = 1 / Math.sqrt(r1 / rRef + 0.35);
            const a2 = 1 / Math.sqrt(r2 / rRef + 0.35);
            incRe = a1 * Math.cos(k * r1);
            incIm = a1 * Math.sin(k * r1);
            refRe = a2 * Math.cos(k * r2);
            refIm = a2 * Math.sin(k * r2);
        } else {
            const sinA = Math.sin(g.rad);
            const cosA = Math.cos(g.rad);
            const dx = wx - g.inc.x;
            const dy = wy - g.inc.y;
            const dAlongInc = dx * sinA + dy * cosA;
            const dAlongRef = dx * sinA - dy * cosA;
            const dPerpInc = dx * cosA - dy * sinA;
            const dPerpRef = dx * cosA + dy * sinA;

            // 在 y = surfaceY (dy = 0) 時 dPerpInc === dPerpRef，壁面嚴格滿足 inc === ref
            const envInc = beamEnvelope(dPerpInc, 240, 130) * smoothstep(-g.rayLen - 28, -g.rayLen + 8, dAlongInc);
            const envRef = beamEnvelope(dPerpRef, 240, 130);
            const phInc = k * dAlongInc;
            const phRef = k * dAlongRef;
            incRe = envInc * Math.cos(phInc);
            incIm = envInc * Math.sin(phInc);
            refRe = envRef * Math.cos(phRef);
            refIm = envRef * Math.sin(phRef);
        }

        let re, im;
        if (st.fieldMode === 'incident') {
            re = incRe; im = incIm;
        } else if (st.fieldMode === 'reflected') {
            re = refRe; im = refIm;
        } else {
            re = incRe + refRe; im = incIm + refIm;
        }

        return { incRe, incIm, refRe, refIm, re, im };
    }

    /** 預計算整個高解析度水槽之複數振幅表（只在參數變更時重算）。 */
    function buildField(st, opts) {
        opts = opts || {};
        const nx = opts.nx || 320;
        const ny = opts.ny || 140;
        const x0 = WORLD.STAGE_X + 2;
        const y0 = WORLD.WATER_TOP;
        const w = WORLD.STAGE_W - 4;
        const h = WORLD.SURFACE_Y - y0;
        const re = new Float32Array(nx * ny);
        const im = new Float32Array(nx * ny);
        let maxAbs = 0;

        for (let iy = 0; iy < ny; iy++) {
            const wy = y0 + (iy / (ny - 1)) * h;
            const row = iy * nx;
            for (let ix = 0; ix < nx; ix++) {
                const wx = x0 + (ix / (nx - 1)) * w;
                const c = complexAt(st, wx, wy);
                re[row + ix] = c.re;
                im[row + ix] = c.im;
                const mag = Math.hypot(c.re, c.im);
                if (mag > maxAbs) maxAbs = mag;
            }
        }

        return { nx, ny, x0, y0, w, h, re, im, maxAbs, omega: st.omega };
    }

    function state(params, t) {
        const p = params || {};
        const waveType = p.waveType === 'circular' ? 'circular' : 'plane';
        const fieldMode = (p.fieldMode === 'incident' || p.fieldMode === 'reflected') ? p.fieldMode : 'superposed';
        const overlay = (p.overlay === 'wavefronts' || p.overlay === 'none') ? p.overlay : 'rays';
        const thetaI = Math.max(LIMITS.angle.min, Math.min(LIMITS.angle.max,
            Number(p.angle !== undefined ? p.angle : DEFAULTS.angle)));
        const lambda = Math.max(LIMITS.lambda.min, Math.min(LIMITS.lambda.max,
            Number(p.lambda !== undefined ? p.lambda : DEFAULTS.lambda)));
        const v = Math.max(LIMITS.v.min, Math.min(LIMITS.v.max,
            Number(p.v !== undefined ? p.v : DEFAULTS.v)));
        const thetaR = reflectAngle(thetaI);
        const f = frequency(v, lambda);
        const omega = 2 * Math.PI * f;
        const time = Math.max(0, Number(t) || 0);
        const travelDistCm = time * v;
        const geom = rayGeometry(WORLD.INC_X, WORLD.SURFACE_Y, thetaI);
        const rayLenCm = geom.rayLen / WORLD.SCALE;
        const refDistCm = Math.max(0, travelDistCm - rayLenCm);

        return {
            waveType,
            fieldMode,
            overlay,
            showWavefrontLines: overlay === 'wavefronts',
            showRayDiagram: waveType === 'plane' && overlay !== 'none',
            showCircularSources: waveType === 'circular' && overlay !== 'none',
            thetaI,
            thetaR,
            lambda,
            v,
            f,
            omega,
            t: time,
            travelDistCm,
            refDistCm,
            lambdaW: lambda * WORLD.SCALE,
            travelW: travelDistCm * WORLD.SCALE,
            geom,
        };
    }

    return {
        DEFAULTS,
        LIMITS,
        WORLD,
        beamEnvelope,
        reflectAngle,
        frequency,
        rayGeometry,
        planeWavefronts,
        circularWavefronts,
        complexAt,
        buildField,
        state,
    };
})();
