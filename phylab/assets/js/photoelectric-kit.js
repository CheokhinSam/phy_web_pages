/**
 * photoelectic-kit.js — 光電效應純物理模型（無 DOM，Node 可直接載入）
 *
 * 物理公式：
 *   E = hf = hc / λ
 *   f₀ = φ / h
 *   K_max = max(hf − φ, 0)
 *   eV_s = K_max   （使用 eV 與 V 時數值上 V_s = K_max）
 *
 * 雙向電壓約定 V = V_A − V_K：
 *   V > 0：陽極正電，加速光電子，趨近飽和電流 I_sat ∝ 光強度
 *   V = 0：無外加電場，部分較快光電子可抵達陽極
 *   V < 0：陽極負電，減速光電子；V ≤ −V_s 時全數折返，I = 0
 */
var PhotoelectricKit = (function () {
    'use strict';

    const H_EV_S = 4.135667696e-15; // eV·s
    const C_M_S = 2.99792458e8;     // m/s
    const THZ = 1e12;               // Hz

    const SAT_CURRENT_PER_UNIT = 10; // μA per relative intensity unit
    const V_SAT = 1.6;               // V（正向接近飽和電流的特徵尺度）
    const IV_EXP = 2.2;              // I-V 曲線平滑上升指數

    const METALS = {
        Cs: { key: 'Cs', symbol: 'Cs', name: '銫 (Cs)', phi: 1.95, plateCol: [148, 163, 184], plateHi: [203, 213, 225] },
        Na: { key: 'Na', symbol: 'Na', name: '鈉 (Na)', phi: 2.28, plateCol: [156, 163, 175], plateHi: [226, 232, 240] },
        K:  { key: 'K',  symbol: 'K',  name: '鉀 (K)',  phi: 2.30, plateCol: [120, 134, 150], plateHi: [190, 200, 214] },
        Zn: { key: 'Zn', symbol: 'Zn', name: '鋅 (Zn)', phi: 3.63, plateCol: [100, 116, 139], plateHi: [164, 178, 196] },
        Pt: { key: 'Pt', symbol: 'Pt', name: '鉑 (Pt)', phi: 5.65, plateCol: [71, 85, 105],   plateHi: [130, 144, 164] },
    };

    const METAL_ORDER = ['Cs', 'Na', 'K', 'Zn', 'Pt'];

    const LIMITS = {
        freq:      { min: 300,  max: 1600, step: 10,  def: 700 },
        intensity: { min: 1,    max: 10,   step: 1,   def: 6 },
        voltage:   { min: -5.0, max: 5.0,  step: 0.1, def: 0.0 },
    };

    function getMetal(metalKey) {
        return METALS[metalKey] || METALS.Na;
    }

    function photonEnergyEv(freqTHz) {
        return H_EV_S * freqTHz * THZ;
    }

    function wavelengthNm(freqTHz) {
        return (C_M_S / (freqTHz * THZ)) * 1e9;
    }

    function cutoffFreqTHz(phiEv) {
        return phiEv / H_EV_S / THZ;
    }

    function cutoffWavelengthNm(phiEv) {
        return wavelengthNm(cutoffFreqTHz(phiEv));
    }

    function photocurrentUa(params) {
        const freq = params.freq;
        const intensity = params.intensity;
        const metal = getMetal(params.metalKey);
        const voltage = params.voltage;

        const ePhoton = photonEnergyEv(freq);
        const kMax = Math.max(0, ePhoton - metal.phi);
        if (kMax <= 0) return 0;

        const vStop = kMax; // in Volts (eV / e)
        if (voltage <= -vStop) return 0;

        const iSat = intensity * SAT_CURRENT_PER_UNIT;
        const u = (voltage + vStop) / (vStop + V_SAT);
        if (u >= 1) return iSat;
        if (u <= 0) return 0;
        return iSat * (1 - Math.pow(1 - u, IV_EXP));
    }

    function lerp(a, b, t) {
        return a + (b - a) * t;
    }

    function lerpRgb(c1, c2, t) {
        const u = Math.max(0, Math.min(1, t));
        return [
            Math.round(lerp(c1[0], c2[0], u)),
            Math.round(lerp(c1[1], c2[1], u)),
            Math.round(lerp(c1[2], c2[2], u)),
        ];
    }

    // 正確電磁光譜色：紅外（暗紅）→ 紅 → 橙 → 黃 → 綠 → 青 → 藍 → 靛紫 → 紫外（深紫）
    const SPECTRUM_STOPS = [
        { f: 400, rgb: [220, 38, 38] },   // 紅
        { f: 480, rgb: [234, 88, 12] },   // 橙
        { f: 510, rgb: [202, 138, 4] },   // 黃
        { f: 545, rgb: [22, 163, 74] },   // 綠
        { f: 600, rgb: [14, 165, 233] },  // 青
        { f: 650, rgb: [37, 99, 235] },   // 藍
        { f: 750, rgb: [124, 58, 237] },  // 紫
    ];

    function freqToSpectrum(freqTHz) {
        if (freqTHz < 400) {
            return { band: '紅外線', shortBand: 'IR', rgb: [153, 27, 27], visible: false };
        }
        if (freqTHz > 750) {
            return { band: '紫外線', shortBand: 'UV', rgb: [109, 40, 217], visible: false };
        }
        let rgb = SPECTRUM_STOPS[SPECTRUM_STOPS.length - 1].rgb;
        for (let i = 0; i < SPECTRUM_STOPS.length - 1; i++) {
            const a = SPECTRUM_STOPS[i];
            const b = SPECTRUM_STOPS[i + 1];
            if (freqTHz >= a.f && freqTHz <= b.f) {
                rgb = lerpRgb(a.rgb, b.rgb, (freqTHz - a.f) / (b.f - a.f));
                break;
            }
        }
        let band = '紫光';
        if (freqTHz < 480) band = '紅光';
        else if (freqTHz < 510) band = '橙光';
        else if (freqTHz < 540) band = '黃光';
        else if (freqTHz < 600) band = '綠光';
        else if (freqTHz < 640) band = '青光';
        else if (freqTHz < 690) band = '藍光';
        return { band: band, shortBand: '', rgb: rgb, visible: true };
    }

    function state(params) {
        const freq = params.freq;
        const intensity = params.intensity;
        const metalKey = METALS[params.metalKey] ? params.metalKey : 'Na';
        const metal = METALS[metalKey];
        const voltage = params.voltage;

        const photonEnergy = photonEnergyEv(freq);
        const wavelength = wavelengthNm(freq);
        const f0 = cutoffFreqTHz(metal.phi);
        const lambda0 = cutoffWavelengthNm(metal.phi);
        const rawDiff = photonEnergy - metal.phi;
        const canEmit = rawDiff > 0;
        const kMax = canEmit ? rawDiff : 0;
        const vStop = kMax;
        const iSat = intensity * SAT_CURRENT_PER_UNIT;
        const current = photocurrentUa({ freq, intensity, metalKey, voltage });
        const spectrum = freqToSpectrum(freq);

        return {
            metal,
            metalKey,
            freq,
            intensity,
            voltage,
            phi: metal.phi,
            photonEnergy,
            wavelength,
            f0,
            lambda0,
            kMax,
            vStop,
            canEmit,
            iSat,
            current,
            spectrum,
        };
    }

    function ivCurve(params) {
        const steps = params.steps || 80;
        const st = state({
            freq: params.freq,
            intensity: params.intensity,
            metalKey: params.metalKey,
            voltage: 0,
        });
        const vMin = LIMITS.voltage.min;
        const vMax = LIMITS.voltage.max;
        const vs = [];
        for (let i = 0; i <= steps; i++) {
            vs.push(vMin + (vMax - vMin) * (i / steps));
        }
        // 確保包含精確的折點 -V_s 與原點 0
        vs.push(0);
        if (st.canEmit && -st.vStop >= vMin && -st.vStop <= vMax) {
            vs.push(-st.vStop);
        }
        vs.sort((a, b) => a - b);

        const pts = [];
        let lastV = -Infinity;
        for (let i = 0; i < vs.length; i++) {
            const v = vs[i];
            if (Math.abs(v - lastV) < 1e-9) continue;
            lastV = v;
            pts.push({
                x: v,
                y: photocurrentUa({
                    freq: params.freq,
                    intensity: params.intensity,
                    metalKey: params.metalKey,
                    voltage: v,
                }),
            });
        }
        return pts;
    }

    function kMaxCurve(params) {
        const steps = params.steps || 65;
        const metal = getMetal(params.metalKey);
        const fMin = LIMITS.freq.min;
        const fMax = LIMITS.freq.max;
        const f0 = cutoffFreqTHz(metal.phi);
        const fs = [];
        for (let i = 0; i <= steps; i++) {
            fs.push(fMin + (fMax - fMin) * (i / steps));
        }
        if (f0 >= fMin && f0 <= fMax) fs.push(f0);
        fs.sort((a, b) => a - b);

        const pts = [];
        let lastF = -Infinity;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (Math.abs(f - lastF) < 1e-9) continue;
            lastF = f;
            pts.push({ x: f, y: Math.max(0, photonEnergyEv(f) - metal.phi) });
        }
        return pts;
    }

    /**
     * 均勻電場中電子從陰極 K 出發（初動能 k0Ev > 0），外加電壓 voltage = V_A − V_K。
     * 若 V ≥ 0 或 k0Ev > |V|（即 k0Ev + V > 0）則到達陽極；
     * 否則減速到距陰極比例 maxFrac = k0Ev / |V| 處折返。
     */
    function electronTurnaroundFrac(k0Ev, voltage) {
        if (voltage >= 0 || k0Ev + voltage > 0) {
            return { reachesAnode: true, maxFrac: 1 };
        }
        const absV = Math.abs(voltage);
        const raw = absV > 0 ? k0Ev / absV : 0;
        const maxFrac = Math.max(0.03, Math.min(0.98, raw));
        return { reachesAnode: false, maxFrac: maxFrac };
    }

    return {
        H_EV_S,
        C_M_S,
        THZ,
        SAT_CURRENT_PER_UNIT,
        V_SAT,
        METALS,
        METAL_ORDER,
        LIMITS,
        getMetal,
        photonEnergyEv,
        wavelengthNm,
        cutoffFreqTHz,
        cutoffWavelengthNm,
        photocurrentUa,
        freqToSpectrum,
        state,
        ivCurve,
        kMaxCurve,
        electronTurnaroundFrac,
    };
})();
