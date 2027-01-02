/**
 * 參考系（01-reference-frame）純物理模組
 *
 * 零 DOM、Node 可讀（verify-reference-frame.js 以 new Function 載入）。
 * 單一真相：畫面、卡片、標題列與驗證器全部讀這個模組的輸出。
 */
var ReferenceFrameKit = (function () {
    'use strict';

    const FRAME_ORDER = ['ground', 'bike', 'car', 'person'];
    const TRACK_SPAN = 120; // m，視窗道路循環寬度

    const DEFAULTS = {
        frame: 'ground',
        vBike: 4,
        vCar: 12,
        vPerson: -2,
    };

    const LIMITS = {
        vBike:   { min: -10, max: 15, step: 1 },
        vCar:    { min: -10, max: 20, step: 1 },
        vPerson: { min: -10, max: 10, step: 1 },
    };

    const FRAME_NAMES = {
        ground: '地面',
        bike: '自行車',
        car: '汽車',
        person: '行人',
    };

    function relativeVelocity(vObj, vRef) {
        return vObj - vRef;
    }

    function motionLabel(v) {
        if (Math.abs(v) < 1e-9) return '靜止';
        return v > 0 ? '向右' : '向左';
    }

    /** 把位置循環折回 [-span/2, span/2)，負數也穩定處理 */
    function wrapPos(x, span) {
        const s = span || TRACK_SPAN;
        const half = s / 2;
        let r = ((x + half) % s + s) % s;
        return r - half;
    }

    function state(params) {
        const p = params || {};
        const t = Number.isFinite(p.t) ? Math.max(0, p.t) : 0;
        const frame = FRAME_NAMES[p.frame] ? p.frame : DEFAULTS.frame;
        const vBike = Number.isFinite(p.vBike) ? p.vBike : DEFAULTS.vBike;
        const vCar = Number.isFinite(p.vCar) ? p.vCar : DEFAULTS.vCar;
        const vPerson = Number.isFinite(p.vPerson) ? p.vPerson : DEFAULTS.vPerson;

        const vGround = {
            ground: 0,
            bike: vBike,
            car: vCar,
            person: vPerson,
        };

        const vRef = vGround[frame];

        const vRel = {
            ground: relativeVelocity(vGround.ground, vRef),
            bike: relativeVelocity(vGround.bike, vRef),
            car: relativeVelocity(vGround.car, vRef),
            person: relativeVelocity(vGround.person, vRef),
        };

        // 地面參考系下的未折返真實位置（初始錯開，方便一眼區分）
        const x0 = { ground: 0, bike: -16, car: -28, person: 22 };
        const xGround = {
            ground: x0.ground + vGround.ground * t,
            bike: x0.bike + vGround.bike * t,
            car: x0.car + vGround.car * t,
            person: x0.person + vGround.person * t,
        };

        const xRef = xGround[frame];
        const xRel = {
            ground: xGround.ground - xRef,
            bike: xGround.bike - xRef,
            car: xGround.car - xRef,
            person: xGround.person - xRef,
        };

        const xView = {
            ground: wrapPos(xRel.ground, TRACK_SPAN),
            bike: wrapPos(xRel.bike, TRACK_SPAN),
            car: wrapPos(xRel.car, TRACK_SPAN),
            person: wrapPos(xRel.person, TRACK_SPAN),
        };

        // 伽利略變換不變量：任意兩物體之間的距離與相對速度
        const separations = {
            carMinusBike: xRel.car - xRel.bike,
            carMinusPerson: xRel.car - xRel.person,
            bikeMinusPerson: xRel.bike - xRel.person,
        };

        return {
            t,
            frame,
            frameName: FRAME_NAMES[frame],
            vRef,
            vGround,
            vRel,
            xGround,
            xRel,
            xView,
            separations,
            labels: {
                ground: motionLabel(vRel.ground),
                bike: motionLabel(vRel.bike),
                car: motionLabel(vRel.car),
                person: motionLabel(vRel.person),
            },
        };
    }

    return {
        FRAME_ORDER,
        FRAME_NAMES,
        TRACK_SPAN,
        DEFAULTS,
        LIMITS,
        relativeVelocity,
        motionLabel,
        wrapPos,
        state,
    };
})();
