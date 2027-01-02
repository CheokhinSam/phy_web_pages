/**
 * 🌡️ ThermalUpgradeKit — 熱學 5 頁升級共用純物理核心（無 DOM，Node 可驗證）
 *
 * 搭配 `thermal-kit.js`（SI 求解器）使用，提供高中物理符號與雙視角視覺
 * 所需的純計算函式：零 DOM、零微積分推導、零偏微分。
 */
var ThermalUpgradeKit = (function () {
    'use strict';

    const SIGMA = 5.670374419e-8;
    const R_GAS = 8.314462618;
    const KELVIN = 273.15;

    function clamp(v, a, b) {
        return Math.max(a, Math.min(b, v));
    }

    // ----------------------------------------------------------------------
    // ① 熱傳導（08-conduction）
    // ----------------------------------------------------------------------
    const conduction = {
        MATERIAL_STYLES: {
            copper:    { top: '#e7a477', mid: '#c26b3d', bot: '#7a3c1f', sheen: '#fde6cc', grain: false, label: '紅銅' },
            aluminium: { top: '#eef2f6', mid: '#cbd5e1', bot: '#64748b', sheen: '#ffffff', grain: false, label: '亮鋁' },
            iron:      { top: '#94a3b8', mid: '#475569', bot: '#1e293b', sheen: '#e2e8f0', grain: false, label: '鑄鐵' },
            steel:     { top: '#cbd5e1', mid: '#64748b', bot: '#334155', sheen: '#f8fafc', grain: false, label: '不鏽鋼' },
            glass:     { top: '#e0f2fe', mid: '#bae6fd', bot: '#7dd3fc', sheen: '#ffffff', grain: false, glass: true, label: '玻璃' },
            wood:      { top: '#d6a979', mid: '#a77242', bot: '#6e4724', sheen: '#edd5b4', grain: true, label: '木材' },
        },
        steadyTempAt(T1, T2, x, L) {
            if (!(L > 0)) return T1;
            const f = clamp(x / L, 0, 1);
            return T1 + (T2 - T1) * f;
        },
        heatPower(k, A, T1, T2, L) {
            return k * A * (T1 - T2) / L;
        },
        thermalRes(L, k, A) {
            return L / (k * A);
        },
        heatFlux(k, T1, T2, L) {
            return k * (T1 - T2) / L;
        },
        materialStyle(key) {
            return this.MATERIAL_STYLES[key] || this.MATERIAL_STYLES.copper;
        },
        /** 熱平衡進度 0–1：量測當前剖面離穩態直線多近 */
        steadyProgress(T, T1, T2) {
            if (!T || T.length < 3) return 0;
            const span = Math.max(1e-6, Math.abs(T1 - T2));
            let errSum = 0;
            const n = T.length;
            for (let i = 1; i < n - 1; i++) {
                const want = T1 + (T2 - T1) * (i / (n - 1));
                errSum += Math.abs(T[i] - want);
            }
            const avgErr = errSum / (n - 2);
            return clamp(1 - avgErr / (span * 0.5), 0, 1);
        },
    };

    // ----------------------------------------------------------------------
    // ② 熱對流（09-convection）
    // ----------------------------------------------------------------------
    const convection = {
        densityRatio(beta, dT) {
            return 1 / (1 + beta * dT);
        },
        buoyancyRatio(ra, raC) {
            const rc = raC == null ? 1708 : raC;
            return rc > 0 ? ra / rc : 0;
        },
        regimeLabel(ra, raC) {
            const rc = raC == null ? 1708 : raC;
            if (!(ra > rc)) return { key: 'still', short: '靜止（純傳導）', text: '靜止分層：浮力不足以推動對流' };
            const r = ra / rc;
            if (r < 3) return { key: 'onset', short: '剛起流', text: '剛跨越門檻：緩慢形成對流胞' };
            if (r < 1000) return { key: 'steady', short: '穩定滾動', text: '穩定對流：熱升冷降循環搬熱' };
            return { key: 'strong', short: '旺盛對流', text: '旺盛對流：快速循環搬熱' };
        },
        smokeAlpha(speedNorm) {
            return clamp(0.18 + 0.52 * clamp(speedNorm, 0, 1), 0.18, 0.72);
        },
        heaterGlow(dT, dTMax) {
            return clamp(dT / Math.max(1, dTMax || 40), 0.08, 1);
        },
        /** 依流體類型給予實體色素／煙絲外觀 */
        fluidLook(key) {
            const map = {
                water:     { tint: [186, 230, 253], alpha: 0.34, tracerName: '熱敏色素' },
                air:       { tint: [226, 232, 240], alpha: 0.20, tracerName: '煙絲示蹤' },
                glycerine: { tint: [254, 249, 195], alpha: 0.40, tracerName: '示蹤微珠' },
                honey:     { tint: [251, 191, 36],  alpha: 0.50, tracerName: '示蹤微珠' },
            };
            return map[key] || map.water;
        },
    };

    // ----------------------------------------------------------------------
    // ③ 熱輻射（13-thermal-radiation）
    // ----------------------------------------------------------------------
    const radiation = {
        SURFACE_STYLES: {
            black:    { bodyL: '#09090b', bodyM: '#27272a', bodyR: '#111827', spec: 'rgba(148,163,184,0.16)', matte: true,  desc: '高發射率・粗糙啞面' },
            white:    { bodyL: '#cbd5e1', bodyM: '#f8fafc', bodyR: '#e2e8f0', spec: 'rgba(255,255,255,0.65)', matte: false, desc: '紅外線仍強・非隔熱' },
            grey:     { bodyL: '#64748b', bodyM: '#cbd5e1', bodyR: '#475569', spec: 'rgba(255,255,255,0.38)', matte: false, desc: '中等發射率' },
            polished: { bodyL: '#64748b', bodyM: '#f8fafc', bodyR: '#475569', spec: 'rgba(255,255,255,0.95)', mirror: true, desc: '低發射率・保溫內膽' },
        },
        netPower(eps, A, T_K, Ts_K) {
            return eps * SIGMA * A * (Math.pow(T_K, 4) - Math.pow(Ts_K, 4));
        },
        /** 每秒降溫幅度 |ΔT|/Δt = P/(mc)（K/s） */
        coolRateAbs(P, m, c) {
            return Math.abs(P) / (m * c);
        },
        powerRatio(P1, P2) {
            return P2 > 1e-9 ? P1 / P2 : Infinity;
        },
        waveAmp(fluxNorm) {
            return 1.6 + 4.4 * clamp(fluxNorm, 0, 1);
        },
        surfaceStyle(key) {
            return this.SURFACE_STYLES[key] || this.SURFACE_STYLES.black;
        },
    };

    // ----------------------------------------------------------------------
    // ④ 比熱容量與潛熱（14-heat-capacity）
    // ----------------------------------------------------------------------
    const heatCapacity = {
        sensibleHeat(m, c, dT) {
            return m * c * dT;
        },
        latentHeatQ(m, L) {
            return m * L;
        },
        /** 升溫速率 ΔT/Δt = P/(mc)（K/s） */
        heatingRate(P, m, c) {
            return (m > 0 && c > 0) ? P / (m * c) : 0;
        },
        coilGlow(P, pMax) {
            return clamp(P / Math.max(1, pMax || 2000), 0.08, 1);
        },
        phaseBreakdown(budget) {
            const total = budget && budget.total > 0 ? budget.total : 1;
            const segs = (budget && budget.segs) || [];
            return segs.map(s => ({
                id: s.id,
                label: s.label,
                kind: s.kind,
                kJ: s.span / 1000,
                pct: (s.span / total) * 100,
            }));
        },
        substanceVisual(key) {
            const map = {
                water:   { ice: '#bae6fd', liq: '#38bdf8', gas: '#e2e8f0', iceEdge: '#0284c7' },
                copper:  { ice: '#d97706', liq: '#fb923c', gas: '#fed7aa', iceEdge: '#92400e' },
                lead:    { ice: '#64748b', liq: '#94a3b8', gas: '#cbd5e1', iceEdge: '#334155' },
                alcohol: { ice: '#e9d5ff', liq: '#a78bfa', gas: '#f3e8ff', iceEdge: '#7e22ce' },
            };
            return map[key] || map.water;
        },
    };

    // ----------------------------------------------------------------------
    // ⑤ 氣體定律（15-gas-laws）
    // ----------------------------------------------------------------------
    const gasLaws = {
        boylePV(pPa, Vm3) {
            return pPa * Vm3;
        },
        charlesVT(Vm3, T_K) {
            return T_K > 0 ? Vm3 / T_K : 0;
        },
        pressurePT(pPa, T_K) {
            return T_K > 0 ? pPa / T_K : 0;
        },
        gaugeAngleDeg(p_kPa, pMax_kPa) {
            const f = clamp(p_kPa / Math.max(1, pMax_kPa || 500), 0, 1);
            return -135 + f * 270;
        },
        /** 分子撞擊倍數拆解：頻率 ∝ √(T/T₀)、單次動量 ∝ √(T/T₀)，相乘＝壓力倍數 T/T₀ */
        collisionBreakdown(T_K, T0_K) {
            const ratio = T_K / Math.max(1, T0_K || 300);
            const root = Math.sqrt(Math.max(0, ratio));
            return { tempRatio: ratio, freqRatio: root, impulseRatio: root, pressureRatio: root * root };
        },
        gasStyle(key) {
            const map = {
                air:    { fill: '#3b82f6', hi: '#bfdbfe', tag: '雙原子為主' },
                helium: { fill: '#f59e0b', hi: '#fef3c7', tag: '輕分子・極快' },
                argon:  { fill: '#8b5cf6', hi: '#ede9fe', tag: '單原子・較重' },
                co2:    { fill: '#475569', hi: '#cbd5e1', tag: '較重・較慢' },
            };
            return map[key] || map.air;
        },
    };

    // 檢查文字不含大學微積分符號（給驗證器用）
    function hasNoUniversityMath(text) {
        const banned = ['\\partial', '∂', '\\nabla', 'dT/dx', 'dT/dt', '\\frac{dT}{dx}', '\\frac{dT}{dt}'];
        return banned.every(tok => text.indexOf(tok) === -1);
    }

    return {
        SIGMA, R_GAS, KELVIN, clamp,
        conduction, convection, radiation, heatCapacity, gasLaws,
        hasNoUniversityMath,
    };
})();
