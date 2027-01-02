/**
 * 單縫繞射與雙縫干涉的純物理（沒有 DOM，Node 可直接讀）。
 *
 * 使用者：phylab/young-slits-lab.html（3D 光學桌）
 *         .github/scripts/headless/verify/verify-young-slits.js
 *
 * 單位約定：
 *   mm ── 屏幕上的位置（mm，原點在中央）
 *   P  ── { mode, wl, a, d, L, useWidth }
 *          wl: nm、a/d: mm、L: m
 *
 * 強度一律是相對值（中央 = 1）。
 *
 * 單縫：  I = sinc²(π a sinθ / λ)，暗紋 a sinθ = mλ（m = ±1, ±2, …）
 * 雙縫：  I = sinc²(π a sinθ / λ) · cos²(π d sinθ / λ)
 *         未開縫寬時 sinc² 視為 1；亮紋 d sinθ = mλ。
 *         θ 由屏幕上的位置直接量：tanθ = y / L（不是用小角度近似）。
 *         讀數卡片上的 Δy = λL/d 才是小角度近似（這是教材的那條式子）。
 */
var YoungSlitsKit = (function () {
  const NM = 1e-9, MM = 1e-3;
  const SCREEN_HALF_MM = 110;      // 屏幕正視圖與 3D 屏幕的半寬（mm）
  const A_W_FRAC = 0.8;            // 雙縫時 a 最大為 d 的 0.8（a < d）

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  // URL 參數：無效回預設、超出範圍夾回端點（不是回預設），再吸附到格點
  function snapParam(raw, min, max, step, def) {
    const v = parseFloat(raw);
    if (!isFinite(v)) return def;
    return clamp(Math.round((v - min) / step) * step + min, min, max);
  }

  function maxAForD(d) {
    return Math.min(0.20, Math.round((A_W_FRAC * d) / 0.005) * 0.005);
  }

  function sinc2(x) {
    if (Math.abs(x) < 1e-9) return 1;
    const s = Math.sin(x) / x;
    return s * s;
  }

  // θ 是屏幕上位置 mm 對應的實際角度
  function thetaAt(mm, P) {
    return Math.atan(mm * MM / P.L);
  }

  function singleIntensity(mm, P) {
    const theta = thetaAt(mm, P);
    const u = Math.PI * (P.a * MM) * Math.sin(theta) / (P.wl * NM);
    return sinc2(u);
  }

  function doubleIntensity(mm, P) {
    const s = Math.sin(thetaAt(mm, P));
    const env = P.useWidth ? sinc2(Math.PI * (P.a * MM) * s / (P.wl * NM)) : 1;
    const inter = Math.cos(Math.PI * (P.d * MM) * s / (P.wl * NM));
    return env * inter * inter;
  }

  function intensityAt(mm, P) {
    return P.mode === 'single' ? singleIntensity(mm, P) : doubleIntensity(mm, P);
  }

  // 讀數：第一暗紋角度 θ₁、第一暗紋位置 y₁（mm）、條紋間距 Δy（mm）、中央亮帶寬度（cm）
  function readouts(P) {
    const ratio = P.wl * NM / (P.a * MM);
    const th1 = ratio <= 1 ? Math.asin(ratio) : Math.PI / 2;
    const y1mm = P.L * Math.tan(th1) * 1000;
    const dyMm = (P.wl * NM * P.L) / (P.d * MM) * 1000;
    return { th1Deg: th1 * 180 / Math.PI, y1mm, dyMm, centralCm: 2 * y1mm / 10 };
  }

  // 一個「特徵寬度」（mm）：單縫用第一暗紋、雙縫用條紋間距。用來看條紋是否密到畫不出來。
  function featureMm(P, R) {
    return P.mode === 'single' ? Math.max(R.y1mm, 0.05) : Math.max(R.dyMm, 0.01);
  }

  // 條紋比一個像素（2·halfw）密得多時，回傳像素內平均亮度；否則回傳該點真正強度。
  // 屏幕條紋帶、強度曲線、探針三者共用這一支，數值才會一致。
  function averagedIntensity(mm, halfw, P, R) {
    const feature = featureMm(P, R);
    if (feature >= halfw * 6) return intensityAt(mm, P);
    const n = Math.min(16, Math.max(3, Math.ceil(6 * (2 * halfw) / feature)));
    let sum = 0;
    for (let i = 0; i < n; i++) sum += intensityAt(mm - halfw + (i + 0.5) * 2 * halfw / n, P);
    return sum / n;
  }

  // 波長 → RGB（可見光近似）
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
    // 讓紅/藍在暗桌上仍然夠亮
    const gamma = 0.78;
    return [
      Math.round(255 * Math.pow(Math.max(0, r) * f, gamma)),
      Math.round(255 * Math.pow(Math.max(0, g) * f, gamma)),
      Math.round(255 * Math.pow(Math.max(0, b) * f, gamma)),
    ];
  }

  // 文字 / UI 用：把光色提亮一點，深色背景上才讀得清楚
  function displayRgb(c) {
    return c.map(v => Math.round(v + (255 - v) * 0.28));
  }

  return {
    NM, MM, SCREEN_HALF_MM, A_W_FRAC,
    clamp, snapParam, maxAForD, sinc2, thetaAt,
    singleIntensity, doubleIntensity, intensityAt,
    readouts, featureMm, averagedIntensity,
    wavelengthRGB, displayRgb,
  };
})();
