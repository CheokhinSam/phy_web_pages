/**
 * collision-kit.js — 一維對撞與二維斜碰純物理模型（無 DOM，Node 可直接載入）
 *
 * 1D（氣墊導軌）：
 *   動量守恆：m₁v₁ + m₂v₂ = m₁v₁' + m₂v₂'
 *   恢復係數：e = −(v₁' − v₂') / (v₁ − v₂)   （0 ≤ e ≤ 1）
 *
 * 2D（撞球檯斜碰）：
 *   母球初速 (v₁, 0)、位置 (−5.2, b)；目標球靜止於原點 (0, 0)
 *   碰撞法向量 n̂ = (x₂ − x₁, y₂ − y₁) / (r₁ + r₂)
 *   法向衝量 J = (1 + e) · m₁m₂/(m₁+m₂) · (v₁ · n̂)
 *   分軸動量各自守恆：Σp_x' = Σp_x、Σp_y' = Σp_y = 0
 *   等質量完全彈性斜碰（0 < |b| < r₁+r₂）：兩球彈開夾角恆為 90°
 */
var CollisionKit = (function () {
    'use strict';

    const TRACK = {
        xMin: -10,
        xMax: 10,
        x1Init: -4.2,
        x2Init: 3.0,
        tMax: 6.0,
        gate1X: -2.2,
        gate2X: 1.4,
    };

    const TABLE = {
        xMin: -7.5,
        xMax: 7.5,
        yMin: -4.2,
        yMax: 4.2,
        x1Init: -5.2,
        x2Init: 0.0,
        y2Init: 0.0,
        tMax: 5.0,
    };

    const LIMITS = {
        m1:      { min: 0.5,  max: 10.0, step: 0.5,  def: 2.0 },
        m2:      { min: 0.5,  max: 10.0, step: 0.5,  def: 2.0 },
        v1:      { min: -6.0, max: 6.0,  step: 0.5,  def: 4.5 },
        v2:      { min: -6.0, max: 6.0,  step: 0.5,  def: -1.5 },
        v1_2d:   { min: 1.0,  max: 7.0,  step: 0.5,  def: 5.0 },
        impactB: { min: -1.2, max: 1.2,  step: 0.05, def: 0.65 },
        e:       { min: 0.0,  max: 1.0,  step: 0.05, def: 1.0 },
    };

    const PRESETS = {
        elastic:           { label: '對撞完全彈性（e = 1）',        m1: 2.0, m2: 2.0, v1: 4.5, v2: -1.5, e: 1.0 },
        inelastic:         { label: '非彈性碰撞（e = 0.5）',        m1: 3.0, m2: 2.0, v1: 4.0, v2: -1.0, e: 0.5 },
        perfect_inelastic: { label: '完全非彈性黏合（e = 0）',      m1: 3.0, m2: 2.0, v1: 4.0, v2: -1.0, e: 0.0 },
        equal_exchange:    { label: '等質量撞靜止球（交換速度）',    m1: 2.0, m2: 2.0, v1: 5.0, v2: 0.0,  e: 1.0 },
        light_hits_heavy:  { label: '輕球撞重球（反彈）',            m1: 1.0, m2: 9.0, v1: 5.0, v2: 0.0,  e: 1.0 },
    };

    const PRESET_ORDER = ['elastic', 'inelastic', 'perfect_inelastic', 'equal_exchange', 'light_hits_heavy'];

    function ballRadius(m) {
        return 0.48 + 0.16 * Math.cbrt(Math.max(0.1, m));
    }

    // ======================================================================
    // 1D 氣墊導軌解析解
    // ======================================================================
    function solveCollision(params) {
        const m1 = params.m1;
        const m2 = params.m2;
        const v1 = params.v1;
        const v2 = params.v2;
        const e = Math.max(0, Math.min(1, params.e));

        const r1 = ballRadius(m1);
        const r2 = ballRadius(m2);
        const dTouch = r1 + r2;
        const vRel = v1 - v2;
        const initGap = TRACK.x2Init - TRACK.x1Init - dTouch;
        const willCollide = vRel > 1e-9 && initGap > 0;
        const tCol = willCollide ? initGap / vRel : Infinity;

        const mSum = m1 + m2;
        const p1Before = m1 * v1;
        const p2Before = m2 * v2;
        const pTotalBefore = p1Before + p2Before;
        const vCm = pTotalBefore / mSum;

        let v1After = v1;
        let v2After = v2;
        if (willCollide) {
            v1After = (pTotalBefore - m2 * e * vRel) / mSum;
            v2After = (pTotalBefore + m1 * e * vRel) / mSum;
        }

        const p1After = m1 * v1After;
        const p2After = m2 * v2After;
        const pTotalAfter = p1After + p2After;

        const ek1Before = 0.5 * m1 * v1 * v1;
        const ek2Before = 0.5 * m2 * v2 * v2;
        const ekTotalBefore = ek1Before + ek2Before;

        const ek1After = 0.5 * m1 * v1After * v1After;
        const ek2After = 0.5 * m2 * v2After * v2After;
        const ekTotalAfter = ek1After + ek2After;
        const deltaEk = Math.max(0, ekTotalBefore - ekTotalAfter);

        const impulse = willCollide ? m1 * (v1After - v1) : 0;
        const x1Col = willCollide ? TRACK.x1Init + v1 * tCol : null;
        const x2Col = willCollide ? TRACK.x2Init + v2 * tCol : null;

        return {
            m1, m2, v1, v2, e,
            r1, r2, dTouch,
            willCollide, tCol,
            x1Col, x2Col,
            v1After, v2After,
            p1Before, p2Before, pTotalBefore,
            p1After, p2After, pTotalAfter,
            vCm,
            ek1Before, ek2Before, ekTotalBefore,
            ek1After, ek2After, ekTotalAfter,
            deltaEk,
            impulse,
        };
    }

    function gateReading(gateX, s, curT) {
        // 偵測最近一次通過光電門的速度（球 1 或球 2）
        let bestT = -1;
        let bestV = null;
        let bestWho = null;
        const checkSeg = (xStart, v, t0, t1, who) => {
            if (Math.abs(v) < 1e-6) return;
            const tc = t0 + (gateX - xStart) / v;
            if (tc >= t0 && tc <= t1 && tc <= curT && tc > bestT) {
                bestT = tc;
                bestV = v;
                bestWho = who;
            }
        };
        const tSplit = s.willCollide ? s.tCol : 1e9;
        checkSeg(TRACK.x1Init, s.v1, 0, tSplit, 1);
        checkSeg(TRACK.x2Init, s.v2, 0, tSplit, 2);
        if (s.willCollide) {
            checkSeg(s.x1Col, s.v1After, s.tCol, 1e9, 1);
            checkSeg(s.x2Col, s.v2After, s.tCol, 1e9, 2);
        }
        return { triggered: bestT >= 0, speed: bestV, who: bestWho };
    }

    function stateAt(params, t) {
        const s = solveCollision(params);
        const curT = Math.max(0, t || 0);
        const hasCollided = s.willCollide && curT >= s.tCol;

        let x1, x2, v1Cur, v2Cur;
        if (!hasCollided) {
            x1 = TRACK.x1Init + s.v1 * curT;
            x2 = TRACK.x2Init + s.v2 * curT;
            v1Cur = s.v1;
            v2Cur = s.v2;
        } else {
            const dtAfter = curT - s.tCol;
            x1 = s.x1Col + s.v1After * dtAfter;
            x2 = s.x2Col + s.v2After * dtAfter;
            v1Cur = s.v1After;
            v2Cur = s.v2After;
        }

        const p1Cur = s.m1 * v1Cur;
        const p2Cur = s.m2 * v2Cur;
        const pTotalCur = p1Cur + p2Cur;
        const ek1Cur = 0.5 * s.m1 * v1Cur * v1Cur;
        const ek2Cur = 0.5 * s.m2 * v2Cur * v2Cur;
        const ekTotalCur = ek1Cur + ek2Cur;
        const xCm = (s.m1 * x1 + s.m2 * x2) / (s.m1 + s.m2);

        const flashDur = 0.45;
        const flashAlpha = (hasCollided && (curT - s.tCol) <= flashDur)
            ? 1 - (curT - s.tCol) / flashDur
            : 0;

        // 純視覺彈簧緩衝壓縮量（在 |t - tCol| < 0.14 s 內平滑壓縮回彈）
        const springHalf = 0.14;
        const springCompression = (s.willCollide && Math.abs(curT - s.tCol) <= springHalf)
            ? Math.cos(((curT - s.tCol) / springHalf) * (Math.PI / 2)) * 0.6
            : 0;

        return Object.assign({}, s, {
            t: curT,
            hasCollided,
            x1, x2,
            v1Cur, v2Cur,
            p1Cur, p2Cur, pTotalCur,
            ek1Cur, ek2Cur, ekTotalCur,
            xCm,
            flashAlpha,
            springCompression,
            gate1: gateReading(TRACK.gate1X, s, curT),
            gate2: gateReading(TRACK.gate2X, s, curT),
        });
    }

    function strobePoints(params, t, dtStrobe) {
        const dt = dtStrobe || 0.25;
        const out = [];
        if (t <= 0) return out;
        const maxSteps = 24;
        let k = 1;
        while (k * dt < t && k <= maxSteps) {
            const st = stateAt(params, k * dt);
            out.push({ x1: st.x1, x2: st.x2, xCm: st.xCm });
            k++;
        }
        return out;
    }

    function vtSeries(params, tMax) {
        const s = solveCollision(params);
        const T = tMax || TRACK.tMax;
        const eps = 1e-4;
        if (s.willCollide && s.tCol > eps && s.tCol < T - eps) {
            return {
                v1: [
                    { x: 0, y: s.v1 },
                    { x: s.tCol - eps, y: s.v1 },
                    { x: s.tCol + eps, y: s.v1After },
                    { x: T, y: s.v1After },
                ],
                v2: [
                    { x: 0, y: s.v2 },
                    { x: s.tCol - eps, y: s.v2 },
                    { x: s.tCol + eps, y: s.v2After },
                    { x: T, y: s.v2After },
                ],
                vCm: [{ x: 0, y: s.vCm }, { x: T, y: s.vCm }],
            };
        }
        return {
            v1: [{ x: 0, y: s.v1 }, { x: T, y: s.v1 }],
            v2: [{ x: 0, y: s.v2 }, { x: T, y: s.v2 }],
            vCm: [{ x: 0, y: s.vCm }, { x: T, y: s.vCm }],
        };
    }

    function ptSeries(params, tMax) {
        const s = solveCollision(params);
        const T = tMax || TRACK.tMax;
        const eps = 1e-4;
        if (s.willCollide && s.tCol > eps && s.tCol < T - eps) {
            return {
                p1: [
                    { x: 0, y: s.p1Before },
                    { x: s.tCol - eps, y: s.p1Before },
                    { x: s.tCol + eps, y: s.p1After },
                    { x: T, y: s.p1After },
                ],
                p2: [
                    { x: 0, y: s.p2Before },
                    { x: s.tCol - eps, y: s.p2Before },
                    { x: s.tCol + eps, y: s.p2After },
                    { x: T, y: s.p2After },
                ],
                pTotal: [{ x: 0, y: s.pTotalBefore }, { x: T, y: s.pTotalAfter }],
            };
        }
        return {
            p1: [{ x: 0, y: s.p1Before }, { x: T, y: s.p1Before }],
            p2: [{ x: 0, y: s.p2Before }, { x: T, y: s.p2Before }],
            pTotal: [{ x: 0, y: s.pTotalBefore }, { x: T, y: s.pTotalBefore }],
        };
    }

    // ======================================================================
    // 2D 撞球檯斜碰解析解
    // ======================================================================
    function solve2D(params) {
        const m1 = params.m1;
        const m2 = params.m2;
        const v1 = params.v1_2d !== undefined ? params.v1_2d : LIMITS.v1_2d.def;
        const b = params.impactB !== undefined ? params.impactB : LIMITS.impactB.def;
        const e = Math.max(0, Math.min(1, params.e));

        const r1 = ballRadius(m1);
        const r2 = ballRadius(m2);
        const dTouch = r1 + r2;
        const mSum = m1 + m2;

        const willCollide = v1 > 1e-9 && Math.abs(b) < dTouch - 1e-6;
        let tCol = Infinity;
        let x1Col = null, y1Col = null;
        let nx = 1, ny = 0;
        let impulse = 0;
        let v1xAfter = v1, v1yAfter = 0;
        let v2xAfter = 0, v2yAfter = 0;

        if (willCollide) {
            const dx = Math.sqrt(Math.max(0, dTouch * dTouch - b * b));
            x1Col = TABLE.x2Init - dx;
            y1Col = TABLE.y2Init + b;
            tCol = (x1Col - TABLE.x1Init) / v1;
            nx = dx / dTouch;
            ny = -b / dTouch;
            const v1n = v1 * nx;
            impulse = ((1 + e) * m1 * m2 / mSum) * v1n;
            v1xAfter = v1 - (impulse / m1) * nx;
            v1yAfter = -(impulse / m1) * ny;
            v2xAfter = (impulse / m2) * nx;
            v2yAfter = (impulse / m2) * ny;
        }

        const p1xBefore = m1 * v1, p1yBefore = 0;
        const p2xBefore = 0, p2yBefore = 0;
        const pxBefore = p1xBefore + p2xBefore;
        const pyBefore = p1yBefore + p2yBefore;

        const p1xAfter = m1 * v1xAfter, p1yAfter = m1 * v1yAfter;
        const p2xAfter = m2 * v2xAfter, p2yAfter = m2 * v2yAfter;
        const pxAfter = p1xAfter + p2xAfter;
        const pyAfter = p1yAfter + p2yAfter;

        const vCmX = pxBefore / mSum;
        const vCmY = pyBefore / mSum;

        const ek1Before = 0.5 * m1 * v1 * v1;
        const ek2Before = 0;
        const ekTotalBefore = ek1Before;
        const ek1After = 0.5 * m1 * (v1xAfter * v1xAfter + v1yAfter * v1yAfter);
        const ek2After = 0.5 * m2 * (v2xAfter * v2xAfter + v2yAfter * v2yAfter);
        const ekTotalAfter = ek1After + ek2After;
        const deltaEk = Math.max(0, ekTotalBefore - ekTotalAfter);

        const speed1After = Math.hypot(v1xAfter, v1yAfter);
        const speed2After = Math.hypot(v2xAfter, v2yAfter);
        let sepAngleDeg = null;
        if (willCollide && speed1After > 1e-6 && speed2After > 1e-6) {
            const cosA = Math.max(-1, Math.min(1, (v1xAfter * v2xAfter + v1yAfter * v2yAfter) / (speed1After * speed2After)));
            sepAngleDeg = Math.acos(cosA) * (180 / Math.PI);
        }

        return {
            m1, m2, v1, b, e,
            r1, r2, dTouch,
            willCollide, tCol,
            x1Col, y1Col,
            nx, ny,
            impulse,
            v1xAfter, v1yAfter, v2xAfter, v2yAfter,
            speed1After, speed2After,
            p1xBefore, p1yBefore, pxBefore, pyBefore,
            p1xAfter, p1yAfter, p2xAfter, p2yAfter, pxAfter, pyAfter,
            vCmX, vCmY,
            ek1Before, ek2Before, ekTotalBefore,
            ek1After, ek2After, ekTotalAfter,
            deltaEk,
            sepAngleDeg,
        };
    }

    function state2DAt(params, t) {
        const s = solve2D(params);
        const curT = Math.max(0, t || 0);
        const hasCollided = s.willCollide && curT >= s.tCol;

        let x1, y1, x2, y2, v1xCur, v1yCur, v2xCur, v2yCur;
        if (!hasCollided) {
            x1 = TABLE.x1Init + s.v1 * curT;
            y1 = TABLE.y2Init + s.b;
            x2 = TABLE.x2Init;
            y2 = TABLE.y2Init;
            v1xCur = s.v1; v1yCur = 0;
            v2xCur = 0; v2yCur = 0;
        } else {
            const dtAfter = curT - s.tCol;
            x1 = s.x1Col + s.v1xAfter * dtAfter;
            y1 = s.y1Col + s.v1yAfter * dtAfter;
            x2 = TABLE.x2Init + s.v2xAfter * dtAfter;
            y2 = TABLE.y2Init + s.v2yAfter * dtAfter;
            v1xCur = s.v1xAfter; v1yCur = s.v1yAfter;
            v2xCur = s.v2xAfter; v2yCur = s.v2yAfter;
        }

        const xCm = (s.m1 * x1 + s.m2 * x2) / (s.m1 + s.m2);
        const yCm = (s.m1 * y1 + s.m2 * y2) / (s.m1 + s.m2);
        const speed1Cur = Math.hypot(v1xCur, v1yCur);
        const speed2Cur = Math.hypot(v2xCur, v2yCur);
        const pTotalCur = Math.hypot(s.m1 * v1xCur + s.m2 * v2xCur, s.m1 * v1yCur + s.m2 * v2yCur);
        const ekTotalCur = 0.5 * s.m1 * speed1Cur * speed1Cur + 0.5 * s.m2 * speed2Cur * speed2Cur;

        const flashDur = 0.45;
        const flashAlpha = (hasCollided && (curT - s.tCol) <= flashDur)
            ? 1 - (curT - s.tCol) / flashDur
            : 0;

        return Object.assign({}, s, {
            t: curT,
            hasCollided,
            x1, y1, x2, y2,
            v1xCur, v1yCur, v2xCur, v2yCur,
            speed1Cur, speed2Cur,
            xCm, yCm,
            pTotalCur, ekTotalCur,
            flashAlpha,
        });
    }

    function strobe2DPoints(params, t, dtStrobe) {
        const dt = dtStrobe || 0.22;
        const out = [];
        if (t <= 0) return out;
        let k = 1;
        while (k * dt < t && k <= 26) {
            const st = state2DAt(params, k * dt);
            out.push({ x1: st.x1, y1: st.y1, x2: st.x2, y2: st.y2 });
            k++;
        }
        return out;
    }

    // ======================================================================
    // 事件驅動多碰撞引擎（撞牆反彈 ＋ 後續二次碰撞）
    // ======================================================================
    function simulate1D(params, tMax) {
        const T = tMax || 10.0;
        const m1 = params.m1;
        const m2 = params.m2;
        const e = Math.max(0, Math.min(1, params.e));
        const r1 = ballRadius(m1);
        const r2 = ballRadius(m2);
        const dTouch = r1 + r2;
        const x1Min = TRACK.xMin + r1;
        const x2Max = TRACK.xMax - r2;

        let t = 0;
        let x1 = TRACK.x1Init;
        let x2 = TRACK.x2Init;
        let v1 = params.v1;
        let v2 = params.v2;

        const segments = [];
        const events = [];
        let firstBallCol = null;

        for (let iter = 0; iter < 60 && t < T - 1e-9; iter++) {
            let dtMin = T - t;
            let evType = null;

            if (v1 < -1e-9) {
                const dt = (x1Min - x1) / v1;
                if (dt >= 0 && dt < dtMin) { dtMin = dt; evType = 'wall1'; }
            }
            if (v2 > 1e-9) {
                const dt = (x2Max - x2) / v2;
                if (dt >= 0 && dt < dtMin) { dtMin = dt; evType = 'wall2'; }
            }
            const vRel = v1 - v2;
            if (vRel > 1e-9) {
                const gap = x2 - x1 - dTouch;
                if (gap >= -1e-7) {
                    const dt = Math.max(0, gap / vRel);
                    if (dt < dtMin) { dtMin = dt; evType = 'ball'; }
                }
            }

            if (dtMin > 1e-12) {
                segments.push({ t0: t, t1: t + dtMin, x1_0: x1, x2_0: x2, v1, v2 });
            }

            x1 += v1 * dtMin;
            x2 += v2 * dtMin;
            t += dtMin;

            // 數值夾緊避免浮點漂移穿牆
            if (x1 < x1Min) x1 = x1Min;
            if (x2 > x2Max) x2 = x2Max;
            if (x2 - x1 < dTouch) {
                const mid = (x1 + x2) / 2;
                x1 = Math.max(x1Min, mid - dTouch / 2);
                x2 = Math.min(x2Max, x1 + dTouch);
                x1 = x2 - dTouch;
            }

            if (!evType) break;

            if (evType === 'wall1') {
                v1 = -v1;
                events.push({ t, type: 'wall1', x: TRACK.xMin, impulse: 2 * m1 * v1 });
            } else if (evType === 'wall2') {
                v2 = -v2;
                events.push({ t, type: 'wall2', x: TRACK.xMax, impulse: 2 * m2 * v2 });
            } else if (evType === 'ball') {
                const pBefore = m1 * v1 + m2 * v2;
                const mSum = m1 + m2;
                const vr = v1 - v2;
                const v1New = (pBefore - m2 * e * vr) / mSum;
                const v2New = (pBefore + m1 * e * vr) / mSum;
                const J = m1 * (v1New - v1);
                const hitX = x1 + r1;
                const ev = { t, type: 'ball', x: hitX, impulse: J, pBefore, pAfter: m1 * v1New + m2 * v2New, v1Before: v1, v2Before: v2, v1After: v1New, v2After: v2New };
                events.push(ev);
                if (!firstBallCol) firstBallCol = ev;
                v1 = v1New;
                v2 = v2New;
            }
        }

        if (segments.length === 0) {
            segments.push({ t0: 0, t1: T, x1_0: TRACK.x1Init, x2_0: TRACK.x2Init, v1: params.v1, v2: params.v2 });
        }
        return { segments, events, firstBallCol, r1, r2, dTouch, tMax: T };
    }

    function multiState1DAt(params, t) {
        const T = 10.0;
        const sim = simulate1D(params, T);
        const curT = Math.max(0, Math.min(T, t || 0));
        let seg = sim.segments[sim.segments.length - 1];
        for (let i = 0; i < sim.segments.length; i++) {
            const sg = sim.segments[i];
            if (curT >= sg.t0 && curT <= sg.t1 + 1e-12) { seg = sg; break; }
        }
        const dtSeg = curT - seg.t0;
        const x1 = seg.x1_0 + seg.v1 * dtSeg;
        const x2 = seg.x2_0 + seg.v2 * dtSeg;
        const v1Cur = seg.v1;
        const v2Cur = seg.v2;
        const m1 = params.m1, m2 = params.m2;
        const p1Cur = m1 * v1Cur, p2Cur = m2 * v2Cur;
        const pTotalCur = p1Cur + p2Cur;
        const ek1Cur = 0.5 * m1 * v1Cur * v1Cur;
        const ek2Cur = 0.5 * m2 * v2Cur * v2Cur;
        const ekTotalCur = ek1Cur + ek2Cur;
        const vCm = pTotalCur / (m1 + m2);
        const xCm = (m1 * x1 + m2 * x2) / (m1 + m2);

        const base = solveCollision(params);

        // 光電門讀數（掃描所有運動段最近一次通過速度）
        const readGate = (gx) => {
            let bestT = -1, bestV = null, bestWho = null;
            for (const sg of sim.segments) {
                const check = (x0, v, who) => {
                    if (Math.abs(v) < 1e-6) return;
                    const tc = sg.t0 + (gx - x0) / v;
                    if (tc >= sg.t0 && tc <= sg.t1 && tc <= curT && tc > bestT) {
                        bestT = tc; bestV = v; bestWho = who;
                    }
                };
                check(sg.x1_0, sg.v1, 1);
                check(sg.x2_0, sg.v2, 2);
            }
            return { triggered: bestT >= 0, speed: bestV, who: bestWho };
        };

        // 最近一次球-球碰撞閃光
        const flashDur = 0.45;
        let flashAlpha = 0, flashHitX = null, flashImpulse = 0;
        let lastEventType = null;
        for (const ev of sim.events) {
            if (ev.t <= curT) {
                lastEventType = ev.type;
                if (ev.type === 'ball' && (curT - ev.t) <= flashDur) {
                    const a = 1 - (curT - ev.t) / flashDur;
                    if (a > flashAlpha) { flashAlpha = a; flashHitX = ev.x; flashImpulse = ev.impulse; }
                }
            }
        }

        const wallHits = sim.events.filter(ev => ev.t <= curT && (ev.type === 'wall1' || ev.type === 'wall2')).length;
        const ballHits = sim.events.filter(ev => ev.t <= curT && ev.type === 'ball').length;

        return Object.assign({}, base, {
            t: curT,
            x1, x2, v1Cur, v2Cur,
            p1Cur, p2Cur, pTotalCur,
            ek1Cur, ek2Cur, ekTotalCur,
            vCm, xCm,
            hasCollided: ballHits > 0,
            flashAlpha,
            flashHitX,
            impulse: flashAlpha > 0 ? flashImpulse : base.impulse,
            lastEventType,
            wallHits,
            ballHits,
            gate1: readGate(TRACK.gate1X),
            gate2: readGate(TRACK.gate2X),
        });
    }

    function multiVtSeries(params, tMax) {
        const sim = simulate1D(params, tMax || 10.0);
        const v1 = [], v2 = [], vCm = [];
        const m1 = params.m1, m2 = params.m2;
        for (const sg of sim.segments) {
            v1.push({ x: sg.t0, y: sg.v1 }, { x: sg.t1, y: sg.v1 });
            v2.push({ x: sg.t0, y: sg.v2 }, { x: sg.t1, y: sg.v2 });
            const vc = (m1 * sg.v1 + m2 * sg.v2) / (m1 + m2);
            vCm.push({ x: sg.t0, y: vc }, { x: sg.t1, y: vc });
        }
        return { v1, v2, vCm };
    }

    function multiPtSeries(params, tMax) {
        const sim = simulate1D(params, tMax || 10.0);
        const p1 = [], p2 = [], pTotal = [];
        const m1 = params.m1, m2 = params.m2;
        for (const sg of sim.segments) {
            const a = m1 * sg.v1, b = m2 * sg.v2;
            p1.push({ x: sg.t0, y: a }, { x: sg.t1, y: a });
            p2.push({ x: sg.t0, y: b }, { x: sg.t1, y: b });
            pTotal.push({ x: sg.t0, y: a + b }, { x: sg.t1, y: a + b });
        }
        return { p1, p2, pTotal };
    }

    function simulate2D(params, tMax) {
        const T = tMax || 10.0;
        const m1 = params.m1, m2 = params.m2;
        const e = Math.max(0, Math.min(1, params.e));
        const r1 = ballRadius(m1), r2 = ballRadius(m2);
        const dTouch = r1 + r2;
        const b = params.impactB !== undefined ? params.impactB : LIMITS.impactB.def;
        const v1Init = params.v1_2d !== undefined ? params.v1_2d : LIMITS.v1_2d.def;

        let t = 0;
        let x1 = TABLE.x1Init, y1 = TABLE.y2Init + b;
        let x2 = TABLE.x2Init, y2 = TABLE.y2Init;
        let vx1 = v1Init, vy1 = 0, vx2 = 0, vy2 = 0;

        const segments = [];
        const events = [];

        for (let iter = 0; iter < 60 && t < T - 1e-9; iter++) {
            let dtMin = T - t;
            let evType = null;

            const checkWall = (pos, vel, minB, maxB, r, typeLo, typeHi) => {
                if (vel < -1e-9) {
                    const dt = (minB + r - pos) / vel;
                    if (dt >= 0 && dt < dtMin) { dtMin = dt; evType = typeLo; }
                } else if (vel > 1e-9) {
                    const dt = (maxB - r - pos) / vel;
                    if (dt >= 0 && dt < dtMin) { dtMin = dt; evType = typeHi; }
                }
            };
            checkWall(x1, vx1, TABLE.xMin, TABLE.xMax, r1, 'w1L', 'w1R');
            checkWall(y1, vy1, TABLE.yMin, TABLE.yMax, r1, 'w1B', 'w1T');
            checkWall(x2, vx2, TABLE.xMin, TABLE.xMax, r2, 'w2L', 'w2R');
            checkWall(y2, vy2, TABLE.yMin, TABLE.yMax, r2, 'w2B', 'w2T');

            // 兩球互撞二次方程：|r + v*tau|^2 = dTouch^2
            const rx = x2 - x1, ry = y2 - y1;
            const dvx = vx2 - vx1, dvy = vy2 - vy1;
            const dotRV = rx * dvx + ry * dvy;
            if (dotRV < -1e-9) {
                const A = dvx * dvx + dvy * dvy;
                const B = 2 * dotRV;
                const C = rx * rx + ry * ry - dTouch * dTouch;
                const disc = B * B - 4 * A * C;
                if (disc >= 0 && A > 1e-12) {
                    const dt = Math.max(0, (-B - Math.sqrt(disc)) / (2 * A));
                    if (dt < dtMin) { dtMin = dt; evType = 'ball'; }
                }
            }

            if (dtMin > 1e-12) {
                segments.push({ t0: t, t1: t + dtMin, x1_0: x1, y1_0: y1, x2_0: x2, y2_0: y2, vx1, vy1, vx2, vy2 });
            }
            x1 += vx1 * dtMin; y1 += vy1 * dtMin;
            x2 += vx2 * dtMin; y2 += vy2 * dtMin;
            t += dtMin;

            // 夾緊避免穿牆
            x1 = Math.max(TABLE.xMin + r1, Math.min(TABLE.xMax - r1, x1));
            y1 = Math.max(TABLE.yMin + r1, Math.min(TABLE.yMax - r1, y1));
            x2 = Math.max(TABLE.xMin + r2, Math.min(TABLE.xMax - r2, x2));
            y2 = Math.max(TABLE.yMin + r2, Math.min(TABLE.yMax - r2, y2));

            if (!evType) break;

            if (evType === 'w1L' || evType === 'w1R') { vx1 = -vx1; events.push({ t, type: evType }); }
            else if (evType === 'w1B' || evType === 'w1T') { vy1 = -vy1; events.push({ t, type: evType }); }
            else if (evType === 'w2L' || evType === 'w2R') { vx2 = -vx2; events.push({ t, type: evType }); }
            else if (evType === 'w2B' || evType === 'w2T') { vy2 = -vy2; events.push({ t, type: evType }); }
            else if (evType === 'ball') {
                const dx = x2 - x1, dy = y2 - y1;
                const dist = Math.hypot(dx, dy) || dTouch;
                const nx = dx / dist, ny = dy / dist;
                const vn = (vx1 - vx2) * nx + (vy1 - vy2) * ny;
                if (vn > 0) {
                    const pxB = m1 * vx1 + m2 * vx2, pyB = m1 * vy1 + m2 * vy2;
                    const J = ((1 + e) * m1 * m2 / (m1 + m2)) * vn;
                    vx1 -= (J / m1) * nx; vy1 -= (J / m1) * ny;
                    vx2 += (J / m2) * nx; vy2 += (J / m2) * ny;
                    events.push({
                        t, type: 'ball', hitX: x1 + nx * r1, hitY: y1 + ny * r1, impulse: J,
                        pxBefore: pxB, pyBefore: pyB,
                        pxAfter: m1 * vx1 + m2 * vx2, pyAfter: m1 * vy1 + m2 * vy2,
                    });
                }
            }
        }
        if (segments.length === 0) {
            segments.push({ t0: 0, t1: T, x1_0: TABLE.x1Init, y1_0: b, x2_0: 0, y2_0: 0, vx1: v1Init, vy1: 0, vx2: 0, vy2: 0 });
        }
        return { segments, events, r1, r2, dTouch, tMax: T };
    }

    function multiState2DAt(params, t) {
        const T = 10.0;
        const sim = simulate2D(params, T);
        const curT = Math.max(0, Math.min(T, t || 0));
        let seg = sim.segments[sim.segments.length - 1];
        for (let i = 0; i < sim.segments.length; i++) {
            const sg = sim.segments[i];
            if (curT >= sg.t0 && curT <= sg.t1 + 1e-12) { seg = sg; break; }
        }
        const dtSeg = curT - seg.t0;
        const x1 = seg.x1_0 + seg.vx1 * dtSeg;
        const y1 = seg.y1_0 + seg.vy1 * dtSeg;
        const x2 = seg.x2_0 + seg.vx2 * dtSeg;
        const y2 = seg.y2_0 + seg.vy2 * dtSeg;
        const v1xCur = seg.vx1, v1yCur = seg.vy1;
        const v2xCur = seg.vx2, v2yCur = seg.vy2;
        const m1 = params.m1, m2 = params.m2;
        const xCm = (m1 * x1 + m2 * x2) / (m1 + m2);
        const yCm = (m1 * y1 + m2 * y2) / (m1 + m2);
        const speed1Cur = Math.hypot(v1xCur, v1yCur);
        const speed2Cur = Math.hypot(v2xCur, v2yCur);
        const pTotalCur = Math.hypot(m1 * v1xCur + m2 * v2xCur, m1 * v1yCur + m2 * v2yCur);
        const ekTotalCur = 0.5 * m1 * speed1Cur * speed1Cur + 0.5 * m2 * speed2Cur * speed2Cur;

        const base = solve2D(params);
        const flashDur = 0.45;
        let flashAlpha = 0, flashHitX = null, flashHitY = null;
        for (const ev of sim.events) {
            if (ev.type === 'ball' && ev.t <= curT && (curT - ev.t) <= flashDur) {
                const a = 1 - (curT - ev.t) / flashDur;
                if (a > flashAlpha) { flashAlpha = a; flashHitX = ev.hitX; flashHitY = ev.hitY; }
            }
        }
        const wallHits = sim.events.filter(ev => ev.t <= curT && ev.type !== 'ball').length;
        const ballHits = sim.events.filter(ev => ev.t <= curT && ev.type === 'ball').length;

        return Object.assign({}, base, {
            t: curT,
            x1, y1, x2, y2,
            v1xCur, v1yCur, v2xCur, v2yCur,
            speed1Cur, speed2Cur,
            xCm, yCm,
            pTotalCur, ekTotalCur,
            hasCollided: ballHits > 0,
            flashAlpha, flashHitX, flashHitY,
            wallHits, ballHits,
        });
    }

    function multiTrail2D(params, t) {
        const T = 10.0;
        const sim = simulate2D(params, T);
        const curT = Math.max(0, Math.min(T, t || 0));
        const t1 = [], t2 = [];
        for (const sg of sim.segments) {
            if (sg.t0 > curT) break;
            t1.push({ x: sg.x1_0, y: sg.y1_0 });
            t2.push({ x: sg.x2_0, y: sg.y2_0 });
            const endT = Math.min(curT, sg.t1);
            const dt = endT - sg.t0;
            t1.push({ x: sg.x1_0 + sg.vx1 * dt, y: sg.y1_0 + sg.vy1 * dt });
            t2.push({ x: sg.x2_0 + sg.vx2 * dt, y: sg.y2_0 + sg.vy2 * dt });
            if (sg.t1 >= curT) break;
        }
        return { t1, t2 };
    }

    return {
        TRACK,
        TABLE,
        LIMITS,
        PRESETS,
        PRESET_ORDER,
        ballRadius,
        solveCollision,
        stateAt,
        strobePoints,
        vtSeries,
        ptSeries,
        solve2D,
        state2DAt,
        strobe2DPoints,
        simulate1D,
        multiState1DAt,
        multiVtSeries,
        multiPtSeries,
        simulate2D,
        multiState2DAt,
        multiTrail2D,
    };
})();
