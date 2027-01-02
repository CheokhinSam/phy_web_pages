/**
 * 🪞💎 OpticsMergesKit — 光學 2 組整併共用純物理模組（無 DOM，Node 可驗證）
 *
 *   1. reflection — 37 光的反射與平面鏡成像（反射定律 / 單鏡成像 / 雙鏡夾角多次成像）
 *   2. tir        — 40 全反射、臨界角與光纖（半圓玻璃磚 / 光纖導光 / 45° 全反射稜鏡）
 */
var OpticsMergesKit = (function () {
    'use strict';

    const DEG = Math.PI / 180;
    const RAD = 180 / Math.PI;

    function normDeg(a) {
        let x = a % 360;
        if (x < 0) x += 360;
        return x;
    }

    // ------------------------------------------------------------------
    // 1. 反射與平面鏡成像
    // ------------------------------------------------------------------
    const reflection = {
        law(thetaIncDeg) {
            const ti = Math.max(0, Math.min(89, thetaIncDeg));
            return { thetaIncDeg: ti, thetaRefDeg: ti };
        },
        planeImage(doCm, hCm) {
            return {
                doCm, diCm: doCm,
                hObj: hCm, hImg: hCm,
                magnification: 1,
                virtual: true,
            };
        },
        /**
         * 雙鏡夾角 θ（鏡 1 在 0°、鏡 2 在 θ°）的多次反射成像。
         * 以極座標 (objR, objPhiDeg) 反覆對兩面鏡子鏡射，直到進入兩鏡背側盲區或重複。
         */
        multiMirrorImages(thetaDeg, objR, objPhiDeg) {
            const th = Math.max(20, Math.min(180, thetaDeg));
            const phi = Math.max(1, Math.min(th - 1, objPhiDeg != null ? objPhiDeg : th / 2));
            const images = [];
            const seen = new Set();
            const keyOf = (ang) => Math.round(normDeg(ang) * 1000);
            seen.add(keyOf(phi));

            // Chain A: start by reflecting across Mirror 1 (0°), then alternate M2 (th) and M1 (0°)
            // Chain B: start by reflecting across Mirror 2 (th), then alternate M1 (0°) and M2 (th)
            function traceChain(firstMirror) {
                let ang = phi;
                let mirror = firstMirror;
                for (let step = 1; step <= 24; step++) {
                    // Check if current ray/image sits in front of the mirror (or stop once behind both)
                    const mAng = mirror === 1 ? 0 : th;
                    const nextAng = normDeg(2 * mAng - ang);
                    // Stop if previous angle is in the dead zone behind both mirrors: [th, 360] when reflecting across M1 (Wait: M1 sees [0,180], M2 sees [th, th+180])
                    const prev = normDeg(ang);
                    const inFrontM1 = prev > 0.01 && prev < 179.99;
                    const relM2 = normDeg(th - prev);
                    const inFrontM2 = relM2 > 0.01 && relM2 < 179.99;
                    if (mirror === 1 && !inFrontM1) break;
                    if (mirror === 2 && !inFrontM2) break;

                    const k = keyOf(nextAng);
                    if (!seen.has(k)) {
                        seen.add(k);
                        images.push({
                            angleDeg: nextAng,
                            x: objR * Math.cos(nextAng * DEG),
                            y: objR * Math.sin(nextAng * DEG),
                            order: step,
                            chain: firstMirror === 1 ? 'A' : 'B',
                        });
                    }
                    ang = nextAng;
                    mirror = mirror === 1 ? 2 : 1;
                }
            }
            traceChain(1);
            traceChain(2);

            const ratio = 360 / th;
            const exactDiv = Math.abs(ratio - Math.round(ratio)) < 1e-6;
            const formulaCount = exactDiv ? Math.round(ratio) - 1 : images.length;
            return {
                thetaDeg: th,
                objAngleDeg: phi,
                objX: objR * Math.cos(phi * DEG),
                objY: objR * Math.sin(phi * DEG),
                images,
                count: images.length,
                formulaCount,
                exactDiv,
            };
        },
    };

    // ------------------------------------------------------------------
    // 2. 全反射、臨界角與光纖
    // ------------------------------------------------------------------
    const tir = {
        criticalAngleDeg(n1, n2) {
            if (!(n1 > n2)) return null;
            return Math.asin(n2 / n1) * RAD;
        },
        interfaceRay(n1, n2, theta1Deg) {
            const t1 = Math.max(0, Math.min(89, theta1Deg));
            const s1 = Math.sin(t1 * DEG);
            const c1 = Math.cos(t1 * DEG);
            const sinT2 = (n1 / n2) * s1;
            const thetaCDeg = this.criticalAngleDeg(n1, n2);

            if (sinT2 >= 1 - 1e-12) {
                return { isTIR: true, theta1Deg: t1, theta2Deg: null, thetaCDeg, R: 1.0, T: 0.0 };
            }
            const t2Rad = Math.asin(Math.max(0, Math.min(1, sinT2)));
            const c2 = Math.cos(t2Rad);
            // Unpolarized Fresnel reflectance average (Rs + Rp)/2
            const rs = (n1 * c1 - n2 * c2) / (n1 * c1 + n2 * c2);
            const rp = (n1 * c2 - n2 * c1) / (n1 * c2 + n2 * c1);
            const R = 0.5 * (rs * rs + rp * rp);
            return {
                isTIR: false,
                theta1Deg: t1,
                theta2Deg: t2Rad * RAD,
                thetaCDeg,
                R,
                T: 1 - R,
            };
        },
        fiberTrace(o) {
            const { nCore = 1.50, nClad = 1.38, launchDeg = 18, coreHalfH = 26, length = 460 } = o || {};
            const na = Math.sqrt(Math.max(0, nCore * nCore - nClad * nClad));
            const thetaMaxDeg = Math.asin(Math.min(1, na)) * RAD;
            const thetaCritDeg = this.criticalAngleDeg(nCore, nClad);

            // Air (n=1) -> Core (nCore) refraction at left entrance facet
            const sinInternal = Math.sin(launchDeg * DEG) / nCore;
            const alphaRad = Math.asin(Math.min(1, sinInternal)); // angle relative to fiber axis
            const wallIncDeg = 90 - alphaRad * RAD;               // angle relative to wall normal
            const guided = thetaCritDeg != null && wallIncDeg >= thetaCritDeg - 1e-6;

            const pts = [{ x: 0, y: 0 }];
            let x = 0, y = 0, dirY = -1; // starts heading upward toward top core wall
            const tanA = Math.tan(alphaRad);
            let bounces = 0;

            if (tanA < 1e-5) {
                pts.push({ x: length, y: 0 });
            } else {
                for (let step = 0; step < 30 && x < length; step++) {
                    const targetY = dirY < 0 ? -coreHalfH : coreHalfH;
                    const dx = Math.abs(targetY - y) / tanA;
                    if (x + dx >= length) {
                        pts.push({ x: length, y: y + dirY * (length - x) * tanA });
                        break;
                    }
                    x += dx;
                    y = targetY;
                    pts.push({ x, y });
                    bounces++;
                    if (!guided) {
                        // Refract into cladding & leak out!
                        const sinClad = (nCore / nClad) * Math.sin(wallIncDeg * DEG);
                        const cladDeg = Math.asin(Math.min(0.999, sinClad)) * RAD;
                        const leakSlope = 1 / Math.max(0.05, Math.tan(cladDeg * DEG));
                        const leakDx = Math.min(length - x, 90);
                        pts.push({ x: x + leakDx, y: y + dirY * leakDx * leakSlope });
                        break;
                    }
                    dirY = -dirY;
                }
            }

            return {
                nCore, nClad, launchDeg, na,
                thetaMaxDeg, thetaCritDeg, wallIncDeg,
                guided, bounces, pts,
            };
        },
        prism45(nGlass) {
            const thetaC = this.criticalAngleDeg(nGlass, 1.0);
            return { nGlass, thetaC, isTIR: thetaC != null && 45 >= thetaC };
        },
    };

    return { reflection, tir };
})();
