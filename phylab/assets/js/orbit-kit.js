/**
 * 🛰️ 衛星變軌與宇宙航行 — 純物理模組（沒有 DOM，Node 可讀）
 *
 * 單位：內部一律 SI（m、m/s、s）；對外顯示在這支模組提供 km／km/s／h 的
 * 轉換函式與欄位（rKm、hKm、vKmS、THours、tTransferHours…）。
 *
 * 物理常數（課綱的「真實 GM」版本，不使用 g = 10）：
 *   GM = 3.986004418×10^14 m³/s²
 *   R_E = 6.371×10^6 m（地球平均半徑）
 *   T_sidereal = 86164 s（同步衛星的恆星日週期；頁面顯示約 24.0 h）
 *   COSMIC.v1 = √(GM/R_E) ≈ 7.91 km/s（第一宇宙速度）
 *   COSMIC.v2 = √(2GM/R_E) ≈ 11.19 km/s（第二宇宙速度）
 *   COSMIC.v3 = 16.7 km/s（第三宇宙速度；僅作常數標示）
 *
 * 符號約定
 *   circular : rE 是以地球半徑為單位的軌道半徑；r = rE·R_E、h = r − R_E。
 *              v = √(GM/r) 沿軌道切線，方向為逆時針／向東；T = 2π√(r³/GM)；
 *              g_r = GM/r²；v_esc = √(2GM/r)。rE 定義域 1.05–7.00。
 *   hohmann  : h1Km、h2Km 是低軌與目標軌道「離地高度」（km），
 *              r1 = R_E + 1000·h1Km、r2 = R_E + 1000·h2Km。
 *              正常定義域 h2 > h1（h1 ≤ 2000 km、h2 ≥ 3000 km）；
 *              函式仍接受 h1 = h2（退化：Δv = 0）；超出定義域的輸入會先被
 *              夾進 [h1, h2] 範圍（因此 h1 > h2 也被夾成 r2 ≥ r1，不產生 NaN）。
 *              轉移橢圓 a_t = (r1+r2)/2；
 *              v_p、v_a 是轉移橢圓近地點（rIn）、遠地點（rOut）的速率；
 *              Δv1 = v_p − v_c1、Δv2 = v_c2 − v_a（正常上升轉移都 > 0）；
 *              t_transfer = π√(a_t³/GM)（半個轉移橢圓週期）。
 *              r1E/r2E/rInE/rOutE/aE/bE/ecc/cE 是給畫面用的同一份幾何，
 *              單位都是地球半徑；轉移橢圓的焦點在地心。
 *   geostationary : 由 T_sidereal 反推 r_geo = (GM·T²/(4π²))^(1/3)，
 *              h_geo = r_geo − R_E、v_geo = √(GM/r_geo)。用 R_E = 6371 km
 *              時 h_geo ≈ 35793 km（常用 35786 km 是以赤道半徑 6378 km 算的）。
 *
 * 這個模組只回傳物理量與換算後欄位，不碰 DOM、three.js 或繪圖。
 */
var OrbitKit = (function () {
    'use strict';

    const GM = 3.986004418e14;      // m³/s²
    const R_E = 6.371e6;            // m
    const T_SIDEREAL = 86164;       // s
    const EPS = 1e-9;

    const EARTH = {
        GM: GM,
        R_E: R_E,
        T_SIDEREAL: T_SIDEREAL,
        R_E_KM: R_E / 1000,
    };

    const COSMIC = (function () {
        const v1 = Math.sqrt(GM / R_E);
        const v2 = Math.sqrt(2 * GM / R_E);
        const v3 = 16.7e3;          // m/s，第三宇宙速度（常數標示）
        return {
            v1: v1, v2: v2, v3: v3,
            v1KmS: v1 / 1000, v2KmS: v2 / 1000, v3KmS: v3 / 1000,
        };
    })();

    function lim(min, max, step, def) {
        return { min: min, max: max, step: step, def: def };
    }

    // ⚠️ h2Km 的預設是精確同步軌道的 35786 km；HTML range 的格點以 min 為
    // 基準，3000 + k·500 永遠到不了 35786（會被瀏覽器吸附成 36000），所以
    // h2Km 用 1 km 為一格，讓預設值真的停在 35786，而不是顯示與狀態分家。
    const LIMITS = {
        circular: {
            rE: lim(1.05, 7.00, 0.01, 1.06),
        },
        hohmann: {
            h1Km: lim(200, 2000, 100, 400),
            h2Km: lim(3000, 36000, 1, 35786),
        },
    };

    // 模式 A 的 preset 格點（同步軌道用滑桿可到的 6.62 R_E，精確值由 geostationary()）
    const PRESETS = {
        nearEarth: { id: 'nearEarth', rE: 1.06 },
        geostationary: { id: 'geostationary', rE: 6.62 },
    };

    function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
    function km(m) { return m / 1000; }
    function secToHours(s) { return s / 3600; }

    /** 有限數字才接受；否則退回預設值，再夾進範圍。 */
    function readNum(v, spec) {
        const n = Number(v);
        const ok = Number.isFinite(n) ? n : spec.def;
        return clamp(ok, spec.min, spec.max);
    }

    // ======================================================================
    // A. 圓軌道與宇宙速度
    // ======================================================================
    function circularState(raw) {
        raw = raw || {};
        const rE = readNum(raw.rE, LIMITS.circular.rE);
        const r = rE * R_E;
        const h = r - R_E;
        const v = Math.sqrt(GM / r);
        const T = 2 * Math.PI * Math.sqrt((r * r * r) / GM);
        const g_r = GM / (r * r);
        const vEsc = Math.sqrt(2 * GM / r);
        return {
            rE: rE,
            r: r,
            h: h,
            rKm: km(r),
            hKm: km(h),
            v: v,
            vKmS: km(v),
            T: T,
            THours: secToHours(T),
            g_r: g_r,
            vEsc: vEsc,
            vEscKmS: km(vEsc),
        };
    }

    function circularSpeedAt(rMeters) {
        const r = Number(rMeters);
        if (!(r > 0) || !Number.isFinite(r)) return 0;
        return Math.sqrt(GM / r);
    }

    // ======================================================================
    // B. 霍曼轉移
    // ======================================================================
    function hohmannState(raw) {
        raw = raw || {};
        let h1Km = readNum(raw.h1Km, LIMITS.hohmann.h1Km);
        let h2Km = readNum(raw.h2Km, LIMITS.hohmann.h2Km);
        // h₁ = h₂ 是合法退化情形（Δv = 0），但兩個滑桿的定義域沒有交集
        // （h₁ ≤ 2000、h₂ ≥ 3000）；若呼叫端直接餵入相等的兩個高度，
        // 保留那個共同值，不要各自夾成 2000／3000。
        const raw1 = Number(raw.h1Km), raw2 = Number(raw.h2Km);
        if (Number.isFinite(raw1) && Number.isFinite(raw2)
            && Math.abs(raw1 - raw2) <= 1e-9) {
            const hEq = clamp(raw1, 0, LIMITS.hohmann.h2Km.max);
            h1Km = hEq;
            h2Km = hEq;
        }
        const r1 = R_E + h1Km * 1000;
        const r2 = R_E + h2Km * 1000;

        // 滑桿定義域（h1 ≤ 2000 km、h2 ≥ 3000 km）與上面的夾限保證 r2 > r1
        // （唯一例外是 h1 = h2 退化特判，兩者相等 → Δv = 0）。因此 kit 只實作
        // 上升霍曼轉移；不保留不可達的反向分支，也不回傳多餘旗標。
        const rIn = r1;
        const rOut = r2;
        const a_t = (r1 + r2) / 2;
        const ecc = (r2 - r1) / (r2 + r1);

        const v_c1 = Math.sqrt(GM / r1);
        const v_c2 = Math.sqrt(GM / r2);
        const v_p = Math.sqrt(GM * (2 / r1 - 1 / a_t));
        const v_a = Math.sqrt(GM * (2 / r2 - 1 / a_t));

        // 第一次加速：低軌圓 r1 → 轉移近地點 v_p；
        // 第二次加速：轉移遠地點 v_a → 目標圓 r2。
        let dv1 = v_p - v_c1;
        let dv2 = v_c2 - v_a;
        // 退化（r1 = r2）與浮點誤差：夾掉負零，確保 Δv ≥ 0。
        if (Math.abs(dv1) < EPS * Math.max(1, v_c1)) dv1 = 0;
        if (Math.abs(dv2) < EPS * Math.max(1, v_c2)) dv2 = 0;
        dv1 = Math.max(0, dv1);
        dv2 = Math.max(0, dv2);

        const tTransfer = Math.PI * Math.sqrt((a_t * a_t * a_t) / GM);

        return {
            h1Km: h1Km,
            h2Km: h2Km,
            r1: r1,
            r2: r2,
            r1Km: km(r1),
            r2Km: km(r2),
            r1E: r1 / R_E,
            r2E: r2 / R_E,
            rIn: rIn,
            rOut: rOut,
            rInE: rIn / R_E,
            rOutE: rOut / R_E,
            a_t: a_t,
            aE: a_t / R_E,
            aKm: km(a_t),
            bE: Math.sqrt(rIn * rOut) / R_E,
            cE: (rOut - rIn) / (2 * R_E),
            ecc: ecc,
            degenerate: Math.abs(r1 - r2) < 1e-6,
            v_c1: v_c1,
            v_c1KmS: km(v_c1),
            v_p: v_p,
            v_pKmS: km(v_p),
            v_a: v_a,
            v_aKmS: km(v_a),
            v_c2: v_c2,
            v_c2KmS: km(v_c2),
            dv1: dv1,
            dv1KmS: km(dv1),
            dv2: dv2,
            dv2KmS: km(dv2),
            dvTotal: dv1 + dv2,
            dvTotalKmS: km(dv1 + dv2),
            tTransfer: tTransfer,
            tTransferHours: secToHours(tTransfer),
        };
    }

    /**
     * 轉移橢圓上、距地心 rE 個地球半徑處的速率（由 vis-viva 的能量式決定）。
     * 給畫面沿橢圓運動時的切線速度箭頭用；低軌／目標圓則直接用 v_c1／v_c2。
     */
    function hohmannSpeedAt(st, rE) {
        if (!st || !(st.a_t > 0)) return 0;
        const r = Number(rE) * R_E;
        if (!(r > 0) || !Number.isFinite(r)) return 0;
        const s2 = GM * (2 / r - 1 / st.a_t);
        return Math.sqrt(Math.max(0, s2));
    }

    // ======================================================================
    // C. 同步衛星（由 T_sidereal 反推；模式 A 的同步 preset 用近似格點）
    // ======================================================================
    function geostationary() {
        const r = Math.cbrt((GM * T_SIDEREAL * T_SIDEREAL) / (4 * Math.PI * Math.PI));
        const h = r - R_E;
        const v = Math.sqrt(GM / r);
        return {
            r: r,
            rKm: km(r),
            rE: r / R_E,
            h: h,
            hKm: km(h),
            v: v,
            vKmS: km(v),
            T: T_SIDEREAL,
            THours: secToHours(T_SIDEREAL),
        };
    }

    const API = {
        EARTH: EARTH,
        COSMIC: COSMIC,
        LIMITS: LIMITS,
        PRESETS: PRESETS,
        clamp: clamp,
        km: km,
        secToHours: secToHours,
        circularState: circularState,
        circularSpeedAt: circularSpeedAt,
        hohmannState: hohmannState,
        hohmannSpeedAt: hohmannSpeedAt,
        geostationary: geostationary,
    };

    if (typeof window !== 'undefined') window.OrbitKit = API;
    return API;
})();
