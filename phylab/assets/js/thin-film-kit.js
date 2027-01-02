/**
 * 薄膜干涉的純物理（沒有 DOM，Node 可直接讀）。
 *
 * 使用者：phylab/assets/js/thin-film.js（p5 + LabScene）
 *         .github/scripts/headless/verify/verify-thin-film.js
 *
 * 單位約定：
 *   n      ── 薄膜折射率（無因次）
 *   d      ── 膜厚（nm）
 *   lambda ── 真空波長（nm）
 *   theta1 ── 入射角（度，空氣 → 薄膜）
 *   alpha  ── 楔形薄膜的楔角（角分，′）
 *
 * 模型：空氣（n₀ = 1）— 薄膜（n）— 空氣（n₀ = 1）。
 *   上表面（空氣 → 光密）反射有 π 相位差（半波損失 λ/2）；
 *   下表面（薄膜 → 光疏）沒有。兩束反射光的光程差
 *
 *       Δ = 2 n d cosθr,      sinθ1 = n sinθr
 *
 *   等效（含半波損失）相位差 = 2πΔ/λ + π。
 *   反射光強度（兩束等振幅的簡化模型）：
 *
 *       I = sin²(π · 2 n d cosθr / λ)
 *
 *   所以 2 n d cosθr = (m + ½)λ → 亮紋；= mλ → 暗紋。
 *
 * 楔形薄膜（等厚干涉）：
 *   頂點 d = 0 是暗紋（半波損失）；暗紋位置 x_m = m λ / (2 n tanα)，
 *   條紋間距 Δx = λ / (2 n tanα)。
 *
 * 白光：對 380–750 nm 每 5 nm 取樣，各自算 I(λ) 再加權成 RGB。
 *   回傳的色是「反射光」的色；接近全暗表示各色都相消。
 */
var ThinFilmKit = (function () {
  'use strict';

  const DEG = Math.PI / 180;
  const MODES = ['film', 'white', 'wedge'];
  const WEDGE_VIEW_MM = 5;         // 楔形薄膜俯視窗的寬度（mm）
  const SPEC_MIN = 380, SPEC_MAX = 750, SPEC_STEP = 5;

  const LIMITS = {
    n:      { min: 1.20, max: 1.60, step: 0.01, def: 1.33 },
    d:      { min: 100,  max: 1200, step: 5,    def: 320 },
    lambda: { min: 400,  max: 700,  step: 5,    def: 550 },
    theta:  { min: 0,    max: 60,   step: 1,    def: 20 },
    alpha:  { min: 0.5,  max: 10,   step: 0.5,  def: 2 },
  };

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  // URL／面板參數：無效回預設，超出夾回端點，再吸附到格點
  function snapParam(raw, min, max, step, def) {
    const v = typeof raw === 'number' ? raw : parseFloat(raw);
    if (!isFinite(v)) return def;
    const q = Math.round((clamp(v, min, max) - min) / step) * step + min;
    // 避免 0.01 步長累積出 1.3300000000000002
    return Math.round(q * 1e6) / 1e6;
  }

  function snapLimit(key, raw) {
    const L = LIMITS[key];
    return snapParam(raw, L.min, L.max, L.step, L.def);
  }

  /** 由空氣入射到折射率 n 的薄膜：θ₁ → θr。 */
  function refraction(n, theta1Deg) {
    const t1 = clamp(theta1Deg, 0, 89.999) * DEG;
    const s = Math.sin(t1) / Math.max(n, 1e-6);
    const sinR = clamp(s, -1, 1);
    const thetaR = Math.asin(sinR);
    return {
      theta1Deg: t1 / DEG,
      thetaRDeg: thetaR / DEG,
      thetaRRad: thetaR,
      sinR, cosR: Math.cos(thetaR),
    };
  }

  // ======================================================================
  // 單色光薄膜（模式 A）
  // ======================================================================
  function filmState(o) {
    o = o || {};
    const n = snapLimit('n', o.n);
    const d = snapLimit('d', o.d);
    const lambda = snapLimit('lambda', o.lambda);
    const theta = snapLimit('theta', o.theta);
    const ref = refraction(n, theta);
    const opd = 2 * n * d * ref.cosR;            // nm
    const q = opd / lambda;                      // 以 λ 為單位的幾何光程差
    const intensity = Math.sin(Math.PI * q) ** 2;
    const eff = opd + lambda / 2;                // 含半波損失的等效光程
    const phaseDeg = ((360 * q + 180) % 360 + 360) % 360;
    const frac = q - Math.floor(q);
    const distDark = Math.min(frac, 1 - frac);   // 到最近整數（暗紋）
    const distBright = Math.abs(frac - 0.5);     // 到最近半整數（亮紋）

    let kind, status;
    if (distBright <= 0.02) { kind = 'bright'; status = '亮紋（相長）'; }
    else if (distDark <= 0.02) { kind = 'dark'; status = '暗紋（相消）'; }
    else if (intensity >= 0.5) { kind = 'brightish'; status = '偏亮'; }
    else { kind = 'darkish'; status = '偏暗'; }

    const mDark = Math.round(q);
    const mBright = Math.round(q - 0.5) + 0.5;
    return {
      n, d, lambda, theta1Deg: ref.theta1Deg,
      thetaRDeg: ref.thetaRDeg, sinR: ref.sinR, cosR: ref.cosR,
      opd, eff, q, frac, intensity, phaseDeg,
      kind, status,
      mDark, mBright,
      nearBright: distBright,
      nearDark: distDark,
    };
  }

  // ======================================================================
  // 白光反射色（模式 B）
  // ======================================================================
  /** 可見光波長（nm）→ [r, g, b]（0–255）。 */
  function wavelengthRGB(wl) {
    let r = 0, g = 0, b = 0;
    if (wl >= 380 && wl < 440) { r = -(wl - 440) / 60; b = 1; }
    else if (wl < 490) { g = (wl - 440) / 50; b = 1; }
    else if (wl < 510) { g = 1; b = -(wl - 510) / 20; }
    else if (wl < 580) { r = (wl - 510) / 70; g = 1; }
    else if (wl < 645) { r = 1; g = -(wl - 645) / 65; }
    else { r = 1; }
    let f = 1;
    if (wl >= 380 && wl < 420) f = 0.45 + 0.55 * (wl - 380) / 40;
    else if (wl > 645) f = 1 - 0.38 * Math.min(1, (wl - 645) / 55);
    const gamma = 0.78;
    return [
      Math.round(255 * Math.pow(Math.max(0, r) * f, gamma)),
      Math.round(255 * Math.pow(Math.max(0, g) * f, gamma)),
      Math.round(255 * Math.pow(Math.max(0, b) * f, gamma)),
    ];
  }

  function whiteSamples(n, d, theta) {
    const ref = refraction(n, theta);
    const out = [];
    for (let wl = SPEC_MIN; wl <= SPEC_MAX + 1e-9; wl += SPEC_STEP) {
      const q = (2 * n * d * ref.cosR) / wl;
      const I = Math.sin(Math.PI * q) ** 2;
      out.push({ lambda: wl, I, rgb: wavelengthRGB(wl) });
    }
    return out;
  }

  function colorName(rgb) {
    const [r, g, b] = rgb;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 36) return '近乎全暗';
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (mn > 205 && mx - mn < 28) return '近乎白色';
    if (mx - mn < 26) return luma > 150 ? '淡灰白' : '灰';
    const dlt = mx - mn;
    let h;
    if (mx === r) h = 60 * (((g - b) / dlt) % 6);
    else if (mx === g) h = 60 * ((b - r) / dlt + 2);
    else h = 60 * ((r - g) / dlt + 4);
    if (h < 0) h += 360;
    let base;
    if (h < 14 || h >= 345) base = '紅';
    else if (h < 42) base = '橙';
    else if (h < 70) base = '黃';
    else if (h < 95) base = '黃綠';
    else if (h < 155) base = '綠';
    else if (h < 200) base = '青';
    else if (h < 260) base = '藍';
    else if (h < 305) base = '紫';
    else base = '洋紅';
    if (mx < 105) return '暗' + base;
    if (mn > 165 && mx > 220) return '淡' + base;
    return base;
  }

  function whiteState(o) {
    o = o || {};
    const n = snapLimit('n', o.n);
    const d = snapLimit('d', o.d);
    const theta = snapLimit('theta', o.theta);
    const ref = refraction(n, theta);
    const samples = whiteSamples(n, d, theta);

    let sumR = 0, sumG = 0, sumB = 0, refR = 0, refG = 0, refB = 0;
    let sumI = 0, bestI = 0, bestLuma = -1, bestWl = SPEC_MIN;
    for (const s of samples) {
      sumI += s.I;
      refR += s.rgb[0]; refG += s.rgb[1]; refB += s.rgb[2];
      sumR += s.I * s.rgb[0];
      sumG += s.I * s.rgb[1];
      sumB += s.I * s.rgb[2];
      const luma = 0.2126 * s.rgb[0] + 0.7152 * s.rgb[1] + 0.0722 * s.rgb[2];
      const perceived = s.I * luma;
      if (s.I > bestI) bestI = s.I;
      if (perceived > bestLuma) { bestLuma = perceived; bestWl = s.lambda; }
    }
    const rgb = [
      Math.round(255 * clamp(sumR / Math.max(refR, 1e-9), 0, 1)),
      Math.round(255 * clamp(sumG / Math.max(refG, 1e-9), 0, 1)),
      Math.round(255 * clamp(sumB / Math.max(refB, 1e-9), 0, 1)),
    ];
    const meanI = sumI / samples.length;
    const hex = '#' + rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
    return {
      n, d, theta1Deg: ref.theta1Deg, thetaRDeg: ref.thetaRDeg, cosR: ref.cosR,
      opd: 2 * n * d * ref.cosR,
      samples, rgb, hex,
      colorName: colorName(rgb),
      meanI, meanPct: meanI * 100,
      dominantLambda: bestWl,
      peakI: bestI,
      isDark: Math.max(rgb[0], rgb[1], rgb[2]) < 36,
    };
  }

  // ======================================================================
  // 楔形薄膜（模式 C）
  // ======================================================================
  function wedgeState(o) {
    o = o || {};
    const n = snapLimit('n', o.n);
    const lambda = snapLimit('lambda', o.lambda);
    const alphaMin = snapLimit('alpha', o.alpha);
    const alphaRad = (alphaMin / 60) * DEG;
    const tanA = Math.tan(alphaRad);
    // λ(nm) = λ×10⁻⁶ mm；Δx(mm) = λ_mm / (2 n tanα)
    const spacingMm = (lambda * 1e-6) / (2 * n * tanA);
    const spacingWorldFrac = spacingMm / WEDGE_VIEW_MM;
    const darkCount = Math.floor(WEDGE_VIEW_MM / spacingMm + 1e-9) + 1;
    const brightCount = Math.floor((WEDGE_VIEW_MM / spacingMm - 0.5) + 1e-9) + 1;
    const farThicknessNm = WEDGE_VIEW_MM * 1e-3 * tanA * 1e9;
    return {
      n, lambda, alphaMin, alphaRad, alphaDeg: alphaMin / 60,
      tanA, spacingMm, spacingWorldFrac, darkCount, brightCount,
      farThicknessNm, viewMm: WEDGE_VIEW_MM,
    };
  }

  /** 俯視窗內距離頂點 xMm 處的反射光相對強度（0–1）。 */
  function wedgeIntensityAt(xMm, W) {
    const q = xMm / W.spacingMm;
    return Math.sin(Math.PI * q) ** 2;
  }

  /** 楔形薄膜在 xMm 處的膜厚（nm）。 */
  function wedgeThicknessAt(xMm, W) {
    return xMm * 1e-3 * Math.tan(W.alphaRad) * 1e9;
  }

  return {
    DEG, MODES, LIMITS, WEDGE_VIEW_MM,
    SPEC_MIN, SPEC_MAX, SPEC_STEP,
    clamp, snapParam, snapLimit, refraction,
    wavelengthRGB, colorName,
    filmState, whiteState, whiteSamples,
    wedgeState, wedgeIntensityAt, wedgeThicknessAt,
  };
})();
