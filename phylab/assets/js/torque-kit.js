/**
 * ⚙️ TorqueKit — 力矩與力偶的純物理（沒有任何 DOM、沒有 three.js）
 *
 * 使用者：phylab/torque-lab.html（3D 力矩工作台）
 *         .github/scripts/headless/verify/verify-torque-lab.js
 *
 * ==========================================================================
 * 座標約定（與 3D 場景同一套，單位：公尺、牛頓）
 * ==========================================================================
 * 桌面是 XZ 平面，+Y 向上。俯視（從 +Y 往下看）時 +X 向右、−Z 向上。
 * 支點（螺帽）在原點，扳手柄沿 +X 伸出。
 *
 * 施力作用點： P = (r, 0)
 * 施力方向角 θ（度，0..180）由 +X 往 −Z 量：
 *     û = (cosθ, −sinθ)        （世界平面座標 x, z）
 *     F 向量 = F·û
 *
 * 垂直於柄的分力（產生力矩）  F⊥ = F·sinθ    沿 −Z
 * 沿著柄的分力（不產生力矩）  F∥ = F·cosθ    沿 +X（θ>90 時為 −X，推回支點）
 *
 * 力矩（繞 +Y 的純量，逆時針為正）：
 *     M = r × F = r·F·sinθ
 * 力臂（支點到「力的作用線」的垂直距離）：
 *     l = r·sinθ
 * 所以 M = F·l = F⊥·r。（θ = 0° 或 180°：力的作用線穿過支點，l = 0、M = 0。）
 *
 * 垂足 Q：支點到作用線的垂線與作用線的交點
 *     Q = P − (P·û)·û
 *
 * ⚠️ 力臂不是「支點到作用點的距離 r」。θ 一斜，r 沒變、l 就從 r 掉到 r·sinθ；
 *    頁面上的虛線長度、數字、公式框全部要讀這個回傳值，不要自己再算一次。
 *
 * ==========================================================================
 * 方向盤（力偶）
 * ==========================================================================
 * 雙手握在方向盤直徑的兩端 A、B（相距 d = 2R），兩手各出大小 F、方向相反的
 * 切線力：
 *     力偶矩 M = F·d = 2·F·R
 * 把握點整組轉到角度 α（0..360°）只是把直徑轉方向，**兩條作用線的距離 d
 * 不變**，所以 M 不隨 α 改變——這就是「力偶矩與支點位置無關」。
 * 單手（只有 A 點一個切線力）的力矩是 M = F·R，剛好是力偶的一半。
 *
 * ⚠️ 這個檔要能被 Node 直接讀進來（new Function(src + '\nreturn TorqueKit;')()），
 *    所以 IIFE 指派給 var TorqueKit，裡面不能碰 document / window / THREE。
 */
var TorqueKit = (function () {
  'use strict';

  const DEG = Math.PI / 180;
  const EPS = 1e-12;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  // URL 參數：無效回預設、超出範圍夾回端點（不是回預設），再吸附到格點
  function snapParam(raw, min, max, step, def) {
    const v = parseFloat(raw);
    if (!isFinite(v)) return def;
    return clamp(Math.round((v - min) / step) * step + min, min, max);
  }

  // 小角度殘量歸零：sin(180°) / cos(90°) 在浮點下是 1e-16，不是 0
  const snapZero = v => (Math.abs(v) < EPS ? 0 : v);

  const LIMITS = {
    r:     { min: 0.10, max: 0.40, step: 0.02, def: 0.30 },   // m
    F:     { min: 10,   max: 200,  step: 10,   def: 100 },    // N
    theta: { min: 0,    max: 180,  step: 5,    def: 90 },     // deg
    wF:    { min: 10,   max: 100,  step: 5,    def: 50 },     // N（每手）
    R:     { min: 0.12, max: 0.28, step: 0.01, def: 0.20 },   // m
    alpha: { min: 0,    max: 360,  step: 10,   def: 30 },     // deg
  };

  /**
   * 扳手：一個力的力矩。
   * @param {{r:number, F:number, theta:number}} p
   *   r: 作用點到支點的距離 (m)、F: 力的大小 (N)、theta: 力與柄的夾角 (deg)
   */
  function wrenchGeometry(p) {
    const r = p.r, F = p.F, theta = p.theta;
    const th = theta * DEG;
    const sin = snapZero(Math.max(0, Math.sin(th)));   // 0..180 之間 sin ≥ 0
    const cos = snapZero(Math.cos(th));

    const Fperp = F * sin;          // 垂直於柄（產生力矩）
    const Fpar = F * cos;           // 沿著柄（不產生力矩）
    const arm = r * sin;            // 力臂 l
    const M = F * arm;              // 力矩 M = F·r·sinθ
    const dir = M < EPS ? 'none' : 'ccw';

    // 俯視平面座標（x 向右、z 向 −為「上」）
    // ⚠️ perpVec 是垂直於柄的「單位方向」(0, −1)；分力大小是 Fperp = F·sinθ，
    //    不可以把 sinθ 再乘進 perpVec，否則 F⊥ 箭頭會變成 F·sin²θ（top view 的
    //    箭長是靠 Fperp 乘上去的）。分解重組：F·dirVec = Fpar·(1,0) + Fperp·perpVec。
    const point = { x: r, z: 0 };
    const dirVec = { x: cos, z: -sin };
    const perpVec = { x: 0, z: -1 };
    // 支點到作用線的垂足：Q = P − (P·û)û
    const t = r * cos;
    const foot = { x: r - t * cos, z: 0 - t * (-sin) };

    return {
      r, F, theta, sin, cos,
      Fperp, Fpar, arm, M, dir,
      point, dirVec, perpVec, foot,
      perpRatio: F > 0 ? Fperp / F : 0,
    };
  }

  /**
   * 方向盤：力偶（雙手）或單手。
   * @param {{F:number, R:number, alpha:number, hands:string}} p
   *   F: 每手施力 (N)、R: 方向盤半徑 (m)、
   *   alpha: 握點直徑的轉角 (deg)、hands: 'double'（力偶，預設）或 'single'
   *
   * 回傳的 A、B 是握點在輪面座標（u 向右、v 向上）的位置，
   * dirA、dirB 是切線力方向（逆時針為正）。3D 頁面把 (u, v) 映射到輪面。
   */
  function wheelGeometry(p) {
    const F = p.F, R = p.R, alpha = p.alpha;
    const hands = p.hands === 'single' ? 'single' : 'double';
    const a = alpha * DEG;
    const ca = Math.cos(a), sa = Math.sin(a);

    // 握點（直徑兩端）：A 在 α、B 在 α+180°
    const A = { u: R * ca, v: R * sa };
    const B = { u: -R * ca, v: -R * sa };
    // 逆時針切線方向：把徑向轉 90° → (−v, u)/R
    const dirA = { u: -sa, v: ca };
    const dirB = { u: sa, v: -ca };

    const couple = hands === 'double';
    const d = 2 * R;                         // 兩力作用線的距離（直徑）
    const M = couple ? F * d : F * R;        // 力偶矩 F·d = 2FR；單手 F·R
    const arm = R;                           // 單手的力臂＝半徑（切線力垂直於半徑）

    return {
      F, R, alpha, hands, couple,
      A, B, dirA, dirB,
      d, arm, M,
      dir: M < EPS ? 'none' : 'ccw',
    };
  }

  return { DEG, LIMITS, clamp, snapParam, wrenchGeometry, wheelGeometry };
})();
