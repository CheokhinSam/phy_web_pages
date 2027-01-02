/**
 * 🧲 MagneticUpgradeKit — 磁場與電磁感應 6 頁升級共用純物理核心（無 DOM，Node 可驗證）
 *
 * 搭配 `magnetic-kit.js`（場源與集總公式）使用，提供高中物理符號與雙視角視覺
 * 所需的純計算函式：零 DOM、零微積分推導、零偏微分。
 */
var MagneticUpgradeKit = (function () {
    'use strict';

    const MU0 = 4 * Math.PI * 1e-7;
    const E_CHARGE = 1.602176634e-19;
    const M_ELECTRON = 9.1093837015e-31;
    const M_PROTON = 1.67262192369e-27;
    const M_ALPHA = 6.6446573357e-27;

    function clamp(v, a, b) {
        return Math.max(a, Math.min(b, v));
    }

    // ----------------------------------------------------------------------
    // ① 磁場與磁力線（08-field-lines）
    // ----------------------------------------------------------------------
    const fieldLines = {
        /** 長直導線磁場大小 B = μ₀I / (2πr) */
        wireField(I, r) {
            if (!(r > 0)) return 0;
            return MU0 * Math.abs(I) / (2 * Math.PI * r);
        },
        /** 螺線管內部均勻磁場 B = μ₀NI / L */
        solenoidField(N, I, L) {
            if (!(L > 0)) return 0;
            return MU0 * Math.abs(N) * Math.abs(I) / L;
        },
        /** 確定性 LCG 鐵粉散佈網格（無 Math.random，結果可重現） */
        ironFilingSeedGrid(x0, y0, x1, y1, cols, rows) {
            const pts = [];
            let seed = 20270102 >>> 0;
            const next = () => {
                seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
                return seed / 4294967296;
            };
            const dx = (x1 - x0) / Math.max(1, cols);
            const dy = (y1 - y0) / Math.max(1, rows);
            for (let r = 0; r < rows; r++) {
                for (let c = 0; c < cols; c++) {
                    const jx = (next() - 0.5) * dx * 0.82;
                    const jy = (next() - 0.5) * dy * 0.82;
                    pts.push({
                        x: x0 + (c + 0.5) * dx + jx,
                        y: y0 + (r + 0.5) * dy + jy,
                        len: 7 + next() * 6,
                    });
                }
            }
            return pts;
        },
        /** 鐵粉短針指向角度 */
        filingAngle(bx, by) {
            return Math.atan2(by, bx);
        },
        /** 場強映射到鐵粉透明度 [0.18, 0.92] */
        filingAlpha(Bmag, Bref) {
            const ref = Math.max(1e-18, Math.abs(Bref || 1));
            const norm = Math.sqrt(clamp(Math.abs(Bmag) / ref, 0, 1));
            return clamp(0.18 + 0.74 * norm, 0.18, 0.92);
        },
    };

    // ----------------------------------------------------------------------
    // ② 帶電粒子在磁場中（07-lorentz-force）
    // ----------------------------------------------------------------------
    const lorentz = {
        /** 圓周運動半徑 r = mv / (|q|B) */
        cyclotronRadius(m, v, q, B) {
            const aq = Math.abs(q), aB = Math.abs(B);
            if (!(aq > 0 && aB > 0)) return 0;
            return m * Math.abs(v) / (aq * aB);
        },
        /** 週期 T = 2πm / (|q|B) */
        cyclotronPeriod(m, q, B) {
            const aq = Math.abs(q), aB = Math.abs(B);
            if (!(aq > 0 && aB > 0)) return 0;
            return (2 * Math.PI * m) / (aq * aB);
        },
        /** 迴旋頻率 f = |q|B / (2πm) */
        cyclotronFreq(m, q, B) {
            const T = this.cyclotronPeriod(m, q, B);
            return T > 0 ? 1 / T : 0;
        },
        /** 動能 K = ½mv²（洛倫茲力不做功，全程守恆） */
        kineticEnergy(m, v) {
            return 0.5 * m * v * v;
        },
        /** 向心加速度 a = v² / r */
        centripetalAccel(v, r) {
            return r > 0 ? (v * v) / r : 0;
        },
    };

    // ----------------------------------------------------------------------
    // ③ 直流電動機（06-motor）
    // ----------------------------------------------------------------------
    const motor = {
        /** 多段換向器電樞平均反電動勢 ε_back = (2/π) N B A ω */
        backEmfAvg(N, B, A, omega) {
            return (2 / Math.PI) * N * B * A * Math.abs(omega);
        },
        /** 啟動（堵轉）電流 I_stall = V / R */
        stallCurrent(V, R) {
            return R > 0 ? V / R : 0;
        },
        /** 功率平衡 V·I = ε·I + I²R */
        powerBalance(V, I, backEmf, R) {
            const pIn = V * I;
            const pMech = backEmf * I;
            const pHeat = I * I * R;
            return {
                pIn,
                pMech,
                pHeat,
                residual: pIn - (pMech + pHeat),
            };
        },
        /** 效率 η = ε_back / V（夾在 0..1） */
        efficiency(backEmf, V) {
            return V > 0 ? clamp(backEmf / V, 0, 1) : 0;
        },
    };

    // ----------------------------------------------------------------------
    // ④ 電磁感應與楞次定律（09-induction）
    // ----------------------------------------------------------------------
    const induction = {
        /** 平面磁通量 Φ = B A cosθ */
        fluxPlane(B, A, thetaRad) {
            return B * A * Math.cos(thetaRad || 0);
        },
        /** 法拉第平均感應電動勢 ε = −N (ΔΦ / Δt) */
        avgEmf(N, dPhi, dt) {
            if (!(Math.abs(dt) > 0)) return 0;
            return -N * (dPhi / dt);
        },
        /** 零點置中類比檢流計指針偏轉角（度），範圍 [-52, +52] */
        galvanometerAngleDeg(I, Imax) {
            const lim = Math.max(1e-9, Math.abs(Imax || 1));
            return clamp(I / lim, -1, 1) * 52;
        },
        /** 楞次定律結論：N 極靠近 → 左端 N 推斥；離開 → 左端 S 吸引 */
        lenzReaction(approaching) {
            return approaching
                ? { pole: 'N', force: '推斥' }
                : { pole: 'S', force: '吸引' };
        },
    };

    // ----------------------------------------------------------------------
    // ⑤ 變壓器（10-transformer）
    // ----------------------------------------------------------------------
    const transformer = {
        /** 理想二次電壓 V₂ = V₁ (N₂ / N₁) */
        idealV2(V1, N1, N2) {
            return N1 > 0 ? V1 * (N2 / N1) : 0;
        },
        /** 理想一次電流 I₁ = I₂ (N₂ / N₁) */
        idealI1(I2, N1, N2) {
            return N1 > 0 ? I2 * (N2 / N1) : 0;
        },
        /** 每匝電壓 V / N */
        voltsPerTurn(V, N) {
            return N > 0 ? V / N : 0;
        },
        /** 高壓輸電線路熱損耗比例（升壓 k 倍 → 電流降為 1/k → 損耗降為 1/k²） */
        transmissionLossRatio(stepUpFactor) {
            if (!(stepUpFactor > 0)) return 1;
            return 1 / (stepUpFactor * stepUpFactor);
        },
    };

    // ----------------------------------------------------------------------
    // ⑥ 帶電粒子螺旋運動（11-helical-motion）
    // ----------------------------------------------------------------------
    const helix = {
        /** 螺距 p = v∥ · T */
        pitch(vpar, T) {
            return Math.abs(vpar) * Math.abs(T);
        },
        /** 速度與磁場夾角／螺線傾角（度） */
        helixAngleDeg(vpar, vperp) {
            return Math.atan2(Math.abs(vpar), Math.abs(vperp)) * 180 / Math.PI;
        },
        /** 總速率 v = √(v⊥² + v∥²) */
        speedTotal(vperp, vpar) {
            return Math.hypot(vperp, vpar);
        },
    };

    /** 檢查文字不含大學微積分符號（給驗證器用） */
    function hasNoUniversityMath(text) {
        const banned = [
            '\\partial',
            '∂',
            '\\nabla',
            '\\oint',
            '\\int ',
            'd\\Phi',
            'd\\vec{l}',
            'd\\vec{A}',
            'dΦ/dt',
        ];
        return banned.every(tok => text.indexOf(tok) === -1);
    }

    return {
        MU0,
        E_CHARGE,
        M_ELECTRON,
        M_PROTON,
        M_ALPHA,
        clamp,
        fieldLines,
        lorentz,
        motor,
        induction,
        transformer,
        helix,
        hasNoUniversityMath,
    };
})();
