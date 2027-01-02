/**
 * 🔬 OpticsUpgradeKit — 光學 12 頁升級共用純物理模組（無 DOM，Node 可驗證）
 */
var OpticsUpgradeKit = (function () {
    'use strict';
    const DEG = Math.PI / 180;
    const RAD = 180 / Math.PI;

    const pinhole = {
        image({ u, v, h, d }) {
            const hImg = -(h * v) / u;
            const mag = v / u;
            const blurD = d * (1 + v / u);
            return { u, v, h, d, hImg, mag, blurD };
        },
        shadow({ dObj, dScr, rSrc, rObj }) {
            const ratio = dScr / dObj;
            const rUmbra = Math.max(0, rObj * ratio - rSrc * (ratio - 1));
            const rPenumbra = rObj * ratio + rSrc * (ratio - 1);
            return { rUmbra, rPenumbra, hasUmbra: rUmbra > 0.1 };
        },
    };

    const sphericalMirror = {
        image({ type, u, f, h }) {
            const fS = type === 'concave' ? f : -f;
            if (Math.abs(u - fS) < 1e-6) {
                return { type, u, f: fS, v: Infinity, mag: Infinity, hImg: Infinity, real: false, upright: false, atFocus: true };
            }
            const v = (u * fS) / (u - fS);
            const mag = -v / u;
            return { type, u, f: fS, v, mag, hImg: mag * h, real: v > 0, upright: mag > 0, atFocus: false };
        },
    };

    const refraction = {
        snell(n1, n2, theta1Deg) {
            const t1 = Math.max(0, Math.min(89, theta1Deg));
            const sinT2 = (n1 / n2) * Math.sin(t1 * DEG);
            if (sinT2 >= 1 - 1e-12) return { isTIR: true, theta1Deg: t1, theta2Deg: null, bend: '全反射' };
            const t2 = Math.asin(Math.max(0, Math.min(1, sinT2))) * RAD;
            const bend = n2 > n1 ? '偏向法線' : n2 < n1 ? '偏離法線' : '不偏折';
            return { isTIR: false, theta1Deg: t1, theta2Deg: t2, bend };
        },
    };

    const apparentDepth = {
        layers(list) {
            let realDepth = 0, appDepth = 0;
            for (const l of list) {
                realDepth += l.d;
                appDepth += l.d / l.n;
            }
            return { realDepth, appDepth, shift: realDepth - appDepth };
        },
    };

    const prism = {
        SPECTRUM: [
            { name: '紅', color: '#ef4444', dn: -0.025 },
            { name: '橙', color: '#f97316', dn: -0.014 },
            { name: '黃', color: '#eab308', dn: -0.005 },
            { name: '綠', color: '#22c55e', dn: 0.004 },
            { name: '青', color: '#06b6d4', dn: 0.014 },
            { name: '藍', color: '#3b82f6', dn: 0.024 },
            { name: '紫', color: '#8b5cf6', dn: 0.036 },
        ],
        trace({ apexDeg = 60, n = 1.50, i1Deg = 48 }) {
            const A = apexDeg * DEG;
            const r1 = Math.asin(Math.min(1, Math.sin(i1Deg * DEG) / n));
            const r2 = A - r1;
            const sinI2 = n * Math.sin(r2);
            const minDevDeg = (2 * Math.asin(Math.min(1, n * Math.sin(A / 2))) - A) * RAD;
            if (Math.abs(sinI2) >= 1) {
                return { r1Deg: r1 * RAD, r2Deg: r2 * RAD, isTIR: true, i2Deg: null, devDeg: null, minDevDeg };
            }
            const i2 = Math.asin(sinI2);
            const devDeg = i1Deg + i2 * RAD - apexDeg;
            return { r1Deg: r1 * RAD, r2Deg: r2 * RAD, isTIR: false, i2Deg: i2 * RAD, devDeg, minDevDeg };
        },
    };

    const rainbow = {
        droplet({ b = 0.86, n = 1.333, order = 1 }) {
            const bc = Math.max(0.05, Math.min(0.99, b));
            const i = Math.asin(bc);
            const r = Math.asin(bc / n);
            const devRad = order === 1 ? (Math.PI + 2 * i - 4 * r) : (2 * Math.PI + 2 * i - 6 * r);
            const devDeg = devRad * RAD;
            const exitAngleDeg = order === 1 ? (180 - devDeg) : (devDeg - 180);
            return { iDeg: i * RAD, rDeg: r * RAD, devDeg, exitAngleDeg };
        },
    };

    const colorVision = {
        additive(r, g, b) {
            const R = Math.round(r * 255), G = Math.round(g * 255), B = Math.round(b * 255);
            const key = `${r > 0.5 ? 1 : 0}${g > 0.5 ? 1 : 0}${b > 0.5 ? 1 : 0}`;
            const names = { '000': '黑', '100': '紅', '010': '綠', '001': '藍', '110': '黃', '011': '青', '101': '洋紅', '111': '白' };
            return { rgb: `rgb(${R},${G},${B})`, name: names[key] || '混合色' };
        },
        filter(lightRGB, filterRGB) {
            const out = [lightRGB[0] * filterRGB[0], lightRGB[1] * filterRGB[1], lightRGB[2] * filterRGB[2]];
            return { outRGB: out, css: `rgb(${Math.round(out[0] * 255)},${Math.round(out[1] * 255)},${Math.round(out[2] * 255)})` };
        },
    };

    const thinLens = {
        image({ type, u, f, h }) {
            const fS = type === 'convex' ? f : -f;
            if (Math.abs(u - fS) < 1e-6) {
                return { type, u, f: fS, v: Infinity, mag: Infinity, hImg: Infinity, real: false, upright: false, atFocus: true };
            }
            const v = (u * fS) / (u - fS);
            const mag = -v / u;
            return { type, u, f: fS, v, mag, hImg: mag * h, real: v > 0, upright: mag > 0, atFocus: false };
        },
    };

    const cameraProjector = {
        state({ mode, u, f, screenDist, aperture }) {
            const v = (u * f) / (u - f);
            const mag = -v / u;
            const blur = aperture * Math.abs(screenDist - v) / Math.max(0.1, Math.abs(v));
            return { mode, u, f, v, mag, screenDist, aperture, blur, sharp: blur < 0.25 };
        },
    };

    const eyeVision = {
        state({ defect, corrected }) {
            const retinaMm = 24;
            let focusMm = 24, label = '正視眼（清晰成像）', lensName = '無需矯正';
            if (defect === 'myopia') {
                focusMm = corrected ? 24 : 19.5;
                label = corrected ? '凹透鏡矯正後成像於視網膜' : '近視：焦點落在視網膜前';
                lensName = '凹透鏡（發散）';
            } else if (defect === 'hyperopia') {
                focusMm = corrected ? 24 : 29.0;
                label = corrected ? '凸透鏡矯正後成像於視網膜' : '遠視：焦點落在視網膜後';
                lensName = '凸透鏡（會聚）';
            } else if (defect === 'astigmatism') {
                focusMm = corrected ? 24 : 21.0;
                label = corrected ? '柱面鏡矯正後兩軸焦點重合' : '散光：兩方向焦距不同';
                lensName = '柱面透鏡';
            }
            return { defect, corrected, retinaMm, focusMm, label, lensName };
        },
    };

    const instruments = {
        telescope({ fObj, fEye }) {
            return { fObj, fEye, tubeL: fObj + fEye, mag: fObj / fEye };
        },
        microscope({ fObj, fEye, uObj, tubeL = 16 }) {
            const vObj = (uObj * fObj) / Math.max(0.05, uObj - fObj);
            const mObj = vObj / uObj;
            const mEye = 25 / fEye;
            return { fObj, fEye, uObj, vObj, mObj, mEye, mag: mObj * mEye, tubeL };
        },
    };

    const polarization = {
        malus({ I0 = 100, theta1Deg = 0, theta2Deg = 45, hasThird = false, theta3Deg = 90 }) {
            const I1 = I0 * 0.5;
            const c12 = Math.cos((theta2Deg - theta1Deg) * DEG);
            const I2 = I1 * c12 * c12;
            let I3 = I2;
            if (hasThird) {
                const c23 = Math.cos((theta3Deg - theta2Deg) * DEG);
                I3 = I2 * c23 * c23;
            }
            return { I0, I1, I2, I3, finalI: hasThird ? I3 : I2 };
        },
    };

    return { pinhole, sphericalMirror, refraction, apparentDepth, prism, rainbow, colorVision, thinLens, cameraProjector, eyeVision, instruments, polarization };
})();
