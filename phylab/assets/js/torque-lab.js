/**
 * 🔧 力矩與力偶 — 3D 工作台（Three.js PBR · lab-shell）
 *
 * 純物理全部由 `TorqueKit`（/phylab/assets/js/torque-kit.js）單一真相驅動：
 *   wrench：扳手上的單一力，呈現 F、F⊥、F∥、作用線、力臂 l 與直角記號
 *   wheel ：方向盤上的力偶（雙手切線反向力）或單手切線力
 */
(function () {
  'use strict';

  const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
  const ADDONS_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/';
  if (!window.TorqueKit) return;

  const qs = new URLSearchParams(location.search);
  const STILL = qs.get('still') === '1';
  const el = id => document.getElementById(id);

  // 物理全部住在 /phylab/assets/js/torque-kit.js（Node 可讀，verify-torque-lab.js 直接驗）
  const {
    clamp, snapParam, wrenchGeometry, wheelGeometry, LIMITS,
  } = window.TorqueKit;

  const state = {
    mode: qs.get('mode') === 'wheel' ? 'wheel' : 'wrench',
    r: snapParam(qs.get('r'), LIMITS.r.min, LIMITS.r.max, LIMITS.r.step, LIMITS.r.def),
    F: snapParam(qs.get('F'), LIMITS.F.min, LIMITS.F.max, LIMITS.F.step, LIMITS.F.def),
    theta: snapParam(qs.get('theta'), LIMITS.theta.min, LIMITS.theta.max, LIMITS.theta.step, LIMITS.theta.def),
    wF: snapParam(qs.get('wF'), LIMITS.wF.min, LIMITS.wF.max, LIMITS.wF.step, LIMITS.wF.def),
    R: snapParam(qs.get('R'), LIMITS.R.min, LIMITS.R.max, LIMITS.R.step, LIMITS.R.def),
    alpha: snapParam(qs.get('alpha'), LIMITS.alpha.min, LIMITS.alpha.max, LIMITS.alpha.step, LIMITS.alpha.def),
    hands: qs.get('hands') === 'single' ? 'single' : 'double',
  };
  if (state.hands === 'single' && qs.get('hands') == null) state.hands = 'double';

  // 給瀏覽器 console / 驗證器用
  window.__torque = window.TorqueKit;

  // ---------- 3D 常數（公尺） ----------
  const MAT_Y = 0.06;
  const WRENCH_Y = MAT_Y + 0.07;
  const FY = WRENCH_Y + 0.035;          // 力和力臂的繪圖平面（略高於扳手柄）
  const HANDLE_END = 0.56;
  const F_SCALE = 0.0018;               // N → 公尺（3D 箭頭長度）
  const WHEEL_Y = 0.82;
  const WHEEL_Z = -0.14;
  const WHEEL_TILT = -0.34;             // 方向盤面往後仰，軸心朝上與朝前
  const WHEEL_TUBE = 0.022;
  const MIN_ARROW = 0.012;

  // ---------- 專屬樣式（lab-shell 主題 A 亮色側欄 + 深色舞台） ----------
  const styleEl = document.createElement('style');
  styleEl.textContent = `
    .tq-seg { display: flex; gap: 3px; padding: 3px; border-radius: 4px; background: #eef2f6; border: 1px solid #cbd5e1; }
    .tq-seg button { flex: 1; appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 7px 6px; border-radius: 3px; font-family: inherit; font-weight: 700; font-size: 0.78rem; transition: .15s; white-space: nowrap; }
    .tq-seg button:hover { color: #0f172a; }
    .tq-seg button.on { background: #1e3a5f; color: #ffffff; }

    .tq-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; width: 100%; border: 1px solid #cbd5e1; background: #ffffff; color: #475569; border-radius: 4px; padding: 7px 11px; font-family: inherit; font-size: 0.8rem; font-weight: 600; transition: .15s; text-align: left; }
    .tq-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
    .tq-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
    .tq-chip.on .box { background: #0f766e; border-color: #0f766e; }
    .tq-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }

    .tq-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; transition: .15s; }
    .tq-btn-pri:hover { background: #115e59; }
    .tq-btn-pri.is-running { background: #b45309; }
    .tq-btn-pri.is-running:hover { background: #92400e; }
    .tq-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #ffffff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; transition: .15s; }
    .tq-btn-sec:hover { background: #f8fafc; border-color: #94a3b8; }
    .tq-cam-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
    .tq-cam-row button { appearance: none; cursor: pointer; background: #ffffff; color: #1e3a5f; border: 1px solid #94a3b8; border-radius: 4px; padding: 6px 8px; font-size: 0.76rem; font-weight: 700; font-family: inherit; white-space: nowrap; }
    .tq-cam-row button:hover { background: #f1f5f9; border-color: #1e3a5f; }
    .tq-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 6px; margin-top: 4px; overflow-x: auto; text-align: center; color: #0f172a; font-size: 0.92rem; }
    .tq-formula .katex-display { margin: 0.2em 0; }

    .ls-stage { background: #0b0907 !important; padding: 0 !important; }
    .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; min-height: 360px; padding: 0 !important; background: #0b0907 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; cursor: grab; touch-action: none; }
    .ls-stage .canvas-wrapper:active { cursor: grabbing; }
    #physicsCanvas { display: block; width: 100% !important; height: 100% !important; outline: none; }

    .tq-tag {
      position: absolute; z-index: 3; left: 0; top: 0;
      display: flex; align-items: center; gap: 6px;
      padding: 4px 9px 4px 7px; border-radius: 6px;
      background: rgba(14, 12, 10, 0.78);
      border: 1px solid rgba(255, 245, 230, 0.2);
      backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
      font-family: "JetBrains Mono", "IBM Plex Mono", ui-monospace, Menlo, monospace;
      font-size: 10.5px; color: #f4efe6; white-space: nowrap;
      pointer-events: none; opacity: 0; transition: opacity .22s;
      will-change: transform;
    }
    .tq-tag.show { opacity: 1; }
    .tq-tag .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--c, #ffb45c); box-shadow: 0 0 8px var(--c, #ffb45c); flex-shrink: 0; }
    .tq-tag b { font-family: "Noto Sans TC", sans-serif; font-weight: 700; font-size: 11px; }

    .tq-hint { position: absolute; left: 14px; bottom: 12px; z-index: 3; padding: 4px 10px; border-radius: 999px; background: rgba(14, 12, 10, 0.65); border: 1px solid rgba(255, 245, 230, 0.16); color: rgba(244, 239, 230, 0.8); font-size: 11px; pointer-events: none; }
    .tq-loading { position: absolute; inset: 0; z-index: 5; display: flex; align-items: center; justify-content: center; background: #0b0907; color: rgba(244, 239, 230, 0.72); font-family: "JetBrains Mono", "IBM Plex Mono", monospace; font-size: 12px; letter-spacing: .12em; transition: opacity .4s; }
    .tq-loading.done { opacity: 0; pointer-events: none; }

    .tq-diag-bar { display: flex; align-items: center; gap: 12px; padding: 8px 12px; background: #0b1018; border-bottom: 1px solid #1e293b; color: #e2e8f0; }
    .tq-diag-wrap { position: relative; flex: 0 0 252px; }
    #topView { display: block; width: 252px; height: auto; aspect-ratio: 1080 / 600; border-radius: 5px; background: #05070a; border: 1px solid #1e293b; }
    .tq-status-note { flex: 1; min-width: 0; font-size: 0.79rem; line-height: 1.52; color: #cbd5e1; }
    .tq-status-note b { color: #fde68a; font-weight: 700; }
    .tq-diag-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-bottom: 4px; font-size: 0.74rem; color: #94a3b8; }
    .tq-badge { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 0.69rem; font-weight: 700; background: rgba(255, 180, 92, 0.16); color: #fcd34d; border: 1px solid rgba(255, 180, 92, 0.35); white-space: nowrap; }
    .tq-probe { font-family: "JetBrains Mono", "IBM Plex Mono", ui-monospace, monospace; font-size: 0.72rem; color: #cbd5e1; }
    .tq-probe b { color: #f8fafc; font-weight: 700; }

    .hide { display: none !important; }

    @media (max-width: 900px) {
      .tq-diag-bar { flex-direction: column; align-items: stretch; gap: 8px; }
      .tq-diag-wrap { flex: none; width: 100%; }
      #topView { width: 100%; }
      .ls-stage .canvas-wrapper { height: 380px !important; min-height: 320px; }
    }
  `;
  document.head.appendChild(styleEl);

  // ---------- DOM 組裝 ----------
  const ctrlPanel = el('controlPanel');
  const stageEl = document.querySelector('.ls-stage .canvas-wrapper');
  const sceneCanvas = el('physicsCanvas');
  const resultsAside = el('lsResults');
  const cardsGrid = el('dataCardsGrid');
  if (!ctrlPanel || !stageEl || !sceneCanvas || !cardsGrid) return;

  ctrlPanel.innerHTML = `
    <div class="control-box">
      <label><span>實驗裝置</span></label>
      <div class="tq-seg" role="tablist" aria-label="模式">
        <button type="button" id="modeWrench" class="on" role="tab">扳手</button>
        <button type="button" id="modeWheel" role="tab">方向盤</button>
      </div>
    </div>

    <div class="control-box hide" id="singleHandWrap">
      <button type="button" id="singleHand" class="tq-chip"><span class="box"></span>只用單手（不考慮力偶）</button>
    </div>

    <div class="control-box" id="sl_r">
      <label for="r"><span><b>r</b> 作用點距離</span><output id="rOut">${state.r.toFixed(2)} m</output></label>
      <input type="range" id="r" min="${LIMITS.r.min}" max="${LIMITS.r.max}" step="${LIMITS.r.step}" value="${state.r}">
    </div>
    <div class="control-box" id="sl_F">
      <label for="F"><span><b>F</b> 施力大小</span><output id="FOut">${state.F.toFixed(0)} N</output></label>
      <input type="range" id="F" min="${LIMITS.F.min}" max="${LIMITS.F.max}" step="${LIMITS.F.step}" value="${state.F}">
    </div>
    <div class="control-box" id="sl_theta">
      <label for="theta"><span><b>θ</b> 施力角（與柄夾角）</span><output id="thetaOut">${state.theta.toFixed(0)}°</output></label>
      <input type="range" id="theta" min="${LIMITS.theta.min}" max="${LIMITS.theta.max}" step="${LIMITS.theta.step}" value="${state.theta}">
    </div>

    <div class="control-box hide" id="sl_wF">
      <label for="wF"><span><b>F</b> 每手施力</span><output id="wFOut">${state.wF.toFixed(0)} N</output></label>
      <input type="range" id="wF" min="${LIMITS.wF.min}" max="${LIMITS.wF.max}" step="${LIMITS.wF.step}" value="${state.wF}">
    </div>
    <div class="control-box hide" id="sl_R">
      <label for="R"><span><b>R</b> 方向盤半徑</span><output id="ROut">${state.R.toFixed(2)} m</output></label>
      <input type="range" id="R" min="${LIMITS.R.min}" max="${LIMITS.R.max}" step="${LIMITS.R.step}" value="${state.R}">
    </div>
    <div class="control-box hide" id="sl_alpha">
      <label for="alpha"><span><b>α</b> 握點轉角</span><output id="alphaOut">${state.alpha.toFixed(0)}°</output></label>
      <input type="range" id="alpha" min="${LIMITS.alpha.min}" max="${LIMITS.alpha.max}" step="${LIMITS.alpha.step}" value="${state.alpha}">
    </div>

    <div class="tq-formula" id="formula"></div>

    <div class="control-box" style="margin-top:8px;">
      <button type="button" id="startBtn" class="tq-btn-pri">開始示範 <span id="demoTxt">θ</span></button>
      <button type="button" id="resetBtn" class="tq-btn-sec">重設</button>
      <div class="tq-cam-row">
        <button type="button" id="resetCam">重置視角</button>
        <button type="button" id="topBtn">俯視</button>
      </div>
    </div>
  `;

  // 掛進 .canvas-wrapper 的 3D 標籤、提示與載入層（保留原本 #physicsCanvas）
  const overlayFrag = document.createRange().createContextualFragment(`
    <div class="tag tq-tag" id="tagPivot" style="--c:#cfd6dd"><span class="dot"></span><b>支點</b><span>螺帽中心</span></div>
    <div class="tag tq-tag" id="tagForce" style="--c:#ff9a3c"><span class="dot"></span><b>施力 F</b><span id="tagForceTxt">100 N</span></div>
    <div class="tag tq-tag" id="tagArm" style="--c:#5db4ff"><span class="dot"></span><b>力臂 l</b><span id="tagArmTxt">0.300 m</span></div>
    <div class="tag tq-tag" id="tagFA" style="--c:#ff9a3c"><span class="dot"></span><b>施力 F</b><span id="tagFATxt">50 N</span></div>
    <div class="tag tq-tag" id="tagFB" style="--c:#5db4ff"><span class="dot"></span><b>反向 −F</b><span id="tagFBTxt">50 N</span></div>
    <div class="tag tq-tag" id="tagD" style="--c:#ffe0a8"><span class="dot"></span><b id="tagDLabel">兩力間距 d</b><span id="tagDTxt">0.40 m</span></div>
    <div class="tq-hint">拖曳旋轉 3D 視角 · 滾輪縮放</div>
    <div class="tq-loading" id="loading">正在架好力矩工作台…</div>
  `);
  stageEl.appendChild(overlayFrag);

  cardsGrid.innerHTML = `
    <div class="data-card highlight"><span class="card-label" id="heroLabel">力矩 M</span><div class="card-num-wrapper"><span class="card-num" id="heroVal">30.00</span><span class="card-unit" id="heroUnit">N·m</span></div></div>
    <div class="data-card highlight"><span class="card-label" id="c2Label">力臂 l = r sinθ</span><div class="card-num-wrapper"><span class="card-num" id="c2Val">0.300</span><span class="card-unit" id="c2Unit">m</span></div></div>
    <div class="data-card"><span class="card-label" id="c3Label">垂直分力 F⊥</span><div class="card-num-wrapper"><span class="card-num" id="c3Val">100.0</span><span class="card-unit" id="c3Unit">N</span></div></div>
    <div class="data-card"><span class="card-label" id="c4Label">施力 F</span><div class="card-num-wrapper"><span class="card-num" id="c4Val">100</span><span class="card-unit" id="c4Unit">N</span></div></div>
    <div class="data-card"><span class="card-label" id="c5Label">作用點距離 r</span><div class="card-num-wrapper"><span class="card-num" id="c5Val">0.30</span><span class="card-unit" id="c5Unit">m</span></div></div>
    <div class="data-card"><span class="card-label" id="c6Label">轉動方向</span><div class="card-num-wrapper"><span class="card-num" id="c6Val">逆時針</span><span class="card-unit" id="c6Unit"></span></div></div>
  `;

  if (resultsAside) {
    const bar = document.createElement('div');
    bar.className = 'tq-diag-bar';
    bar.innerHTML = `
      <div class="tq-diag-wrap">
        <canvas id="topView" width="1080" height="600"></canvas>
      </div>
      <div class="tq-status-note">
        <div class="tq-diag-meta">
          <span class="tq-badge" id="modePill">扳手 · 單一力</span>
          <span id="vpMode">俯視示意圖 · 扳手</span>
          <span class="tq-probe" id="vpProbe">力臂 l = <b>0.300 m</b></span>
        </div>
        <div id="hudNote"></div>
      </div>
    `;
    resultsAside.appendChild(bar);
  }

  // ---------- 2D 俯視示意圖 ----------
  const viewCanvas = el('topView');
  const vctx = viewCanvas ? viewCanvas.getContext('2d') : null;
  const VW = 1080, VH = 600;

  let W = null, WH = null;
  let demoOn = false;
  let demoPhase = 0;

  function clampPt(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function arrow2D(ctx, x1, y1, x2, y2, color, width, head) {
    const dx = x2 - x1, dy = y2 - y1;
    const L = Math.hypot(dx, dy);
    if (L < 1) return;
    const ux = dx / L, uy = dy / L;
    const hl = Math.min(head, L * 0.5);
    const bx = x2 - ux * hl, by = y2 - uy * hl;
    ctx.strokeStyle = color; ctx.fillStyle = color;
    ctx.lineWidth = width; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(bx, by); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(bx - uy * hl * 0.48, by + ux * hl * 0.48);
    ctx.lineTo(bx + uy * hl * 0.48, by - ux * hl * 0.48);
    ctx.closePath(); ctx.fill();
  }
  function dashed(ctx, x1, y1, x2, y2, color, width, dash) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || [10, 9]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }
  function rightAngle2D(ctx, px, py, ux, uy, vx, vy, s, color) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px + ux * s, py + uy * s);
    ctx.lineTo(px + (ux + vx) * s, py + (uy + vy) * s);
    ctx.lineTo(px + vx * s, py + vy * s);
    ctx.stroke();
    ctx.restore();
  }
  function spinArc2D(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r, -0.15 * Math.PI, -1.55 * Math.PI, true);
    ctx.stroke();
    const a = -1.55 * Math.PI;
    const ex = cx + Math.cos(a) * r, ey = cy + Math.sin(a) * r;
    const tx = Math.sin(a), ty = -Math.cos(a);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex + tx * 18, ey + ty * 18);
    ctx.lineTo(ex - ty * 10 - tx * 4, ey + tx * 10 - ty * 4);
    ctx.lineTo(ex + ty * 10 - tx * 4, ey - tx * 10 - ty * 4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawTopViewWrench(st) {
    if (!vctx) return;
    const ctx = vctx;
    ctx.clearRect(0, 0, VW, VH);
    ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, VW, VH);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,245,230,0.05)'; ctx.lineWidth = 1;
    const S = 820;
    const OX = 220, OY = 360;
    for (let gx = -0.1; gx <= 0.72; gx += 0.1) {
      const x = OX + gx * S;
      ctx.beginPath(); ctx.moveTo(x, 30); ctx.lineTo(x, VH - 30); ctx.stroke();
    }
    for (let gz = -0.3; gz <= 0.35; gz += 0.1) {
      const y = OY + gz * S;
      ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(VW - 40, y); ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#737b85'; ctx.lineWidth = 26; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(OX, OY); ctx.lineTo(OX + HANDLE_END * S, OY); ctx.stroke();
    ctx.strokeStyle = '#9aa3ad'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(OX + 0.10 * S, OY); ctx.lineTo(OX + HANDLE_END * S, OY); ctx.stroke();
    ctx.fillStyle = '#c9954a';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + i * Math.PI / 3;
      const x = OX + Math.cos(a) * 46, y = OY + Math.sin(a) * 46;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f0c070'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();

    const P = { x: OX + st.point.x * S, y: OY + st.point.z * S };
    const dir = { x: st.dirVec.x, y: st.dirVec.z };
    const lenPx = Math.max(46, st.F * 1.05);
    const tip = { x: P.x + dir.x * lenPx, y: P.y + dir.y * lenPx };

    const ext = lenPx + 120;
    dashed(ctx, P.x - dir.x * ext, P.y - dir.y * ext, P.x + dir.x * ext, P.y + dir.y * ext, 'rgba(255,180,92,0.55)', 3.6, [16, 12]);

    const perpY = -st.perpVec.z * st.Fperp * 1.05;
    if (Math.abs(perpY) > 6) {
      arrow2D(ctx, P.x, P.y, P.x, P.y + perpY, 'rgba(255,209,102,0.95)', 6, 22);
    }
    const parX = st.Fpar * 1.05;
    if (Math.abs(parX) > 6) {
      arrow2D(ctx, P.x, P.y, P.x + parX, P.y, 'rgba(160,168,178,0.85)', 6, 20);
    }

    const Q = { x: OX + st.foot.x * S, y: OY + st.foot.z * S };
    if (st.arm > 0.004) {
      dashed(ctx, OX, OY, Q.x, Q.y, 'rgba(93,180,255,0.95)', 5.5, [16, 10]);
      const L1 = Math.hypot(OX - Q.x, OY - Q.y) || 1;
      const ux = (OX - Q.x) / L1, uy = (OY - Q.y) / L1;
      let vx = P.x - Q.x, vy = P.y - Q.y;
      const L2 = Math.hypot(vx, vy);
      if (L2 > 1e-3) { vx /= L2; vy /= L2; } else { vx = st.dirVec.x; vy = st.dirVec.z; }
      rightAngle2D(ctx, Q.x, Q.y, ux, uy, vx, vy, 30, 'rgba(93,180,255,0.9)');
    }

    arrow2D(ctx, P.x, P.y, tip.x, tip.y, '#ff9a3c', 10, 34);
    ctx.fillStyle = '#fff6e8';
    ctx.beginPath(); ctx.arc(P.x, P.y, 6, 0, Math.PI * 2); ctx.fill();

    if (st.theta > 2 && st.theta < 178) {
      const rA = 62;
      ctx.save();
      ctx.strokeStyle = 'rgba(244,239,230,0.75)'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(P.x, P.y, rA, 0, -st.theta * Math.PI / 180, true);
      ctx.stroke();
      ctx.restore();
      const mid = -st.theta * Math.PI / 360;
      ctx.fillStyle = 'rgba(244,239,230,0.85)';
      ctx.font = '700 34px "JetBrains Mono", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('θ', P.x + Math.cos(mid) * (rA + 34), P.y + Math.sin(mid) * (rA + 34));
    }

    if (st.dir !== 'none') spinArc2D(ctx, OX, OY, 62, 'rgba(255,208,138,0.95)');

    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '800 38px "Noto Sans TC", "Inter", sans-serif';
    ctx.fillStyle = '#ff9a3c';
    ctx.fillText('F', clampPt(tip.x + dir.x * 18, 650, VW - 40), clampPt(tip.y + dir.y * 18, 34, VH - 34));
    if (Math.abs(perpY) > 20) {
      ctx.fillStyle = '#ffd166'; ctx.font = '800 34px "Inter", sans-serif';
      ctx.fillText('F⊥', P.x + 14, P.y + perpY);
    }
    if (Math.abs(parX) > 20) {
      ctx.fillStyle = 'rgba(190,197,205,0.9)'; ctx.font = '800 34px "Inter", sans-serif';
      ctx.fillText('F∥', clampPt(P.x + parX * 0.6, 40, VW - 70), P.y - 30);
    }
    if (st.arm > 0.004) {
      const mx = (OX + Q.x) / 2, my = (OY + Q.y) / 2;
      let ax = Q.x - OX, ay = Q.y - OY;
      const al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al;
      let nx = ay, ny = -ax;
      if ((P.x - mx) * nx + (P.y - my) * ny > 1e-6) { nx = -nx; ny = -ny; }
      ctx.fillStyle = '#5db4ff'; ctx.font = '800 38px "Inter", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('l', mx + nx * 36, my + ny * 36);
    }
    ctx.fillStyle = 'rgba(244,239,230,0.78)'; ctx.font = '700 30px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('支點', OX - 30, OY + 96);
    ctx.fillStyle = 'rgba(244,239,230,0.68)'; ctx.font = '600 29px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`r = ${st.r.toFixed(2)} m`, (OX + P.x) / 2, OY + 56);
    ctx.textAlign = 'left';
  }

  function drawTopViewWheel(st) {
    if (!vctx) return;
    const ctx = vctx;
    ctx.clearRect(0, 0, VW, VH);
    ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, VW, VH);
    const S = 960;
    const CX = 540, CY = 312;
    const R = st.R * S;

    ctx.save();
    ctx.strokeStyle = 'rgba(255,245,230,0.045)'; ctx.lineWidth = 1;
    for (let x = CX - 420; x <= CX + 420; x += 70) { ctx.beginPath(); ctx.moveTo(x, 30); ctx.lineTo(x, VH - 30); ctx.stroke(); }
    for (let y = CY - 280; y <= CY + 280; y += 70) { ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(VW - 60, y); ctx.stroke(); }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#2c2f35'; ctx.lineWidth = 24;
    ctx.beginPath(); ctx.arc(CX, CY, R, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#565c65'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(CX, CY, R - 14, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#3a3f46'; ctx.lineWidth = 16; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(CX - R + 16, CY); ctx.lineTo(CX + R - 16, CY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(CX, CY); ctx.lineTo(CX, CY + R - 16); ctx.stroke();
    ctx.fillStyle = '#c9954a';
    ctx.beginPath(); ctx.arc(CX, CY, 26, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    const A = { x: CX + st.A.u * S, y: CY - st.A.v * S };
    const B = { x: CX + st.B.u * S, y: CY - st.B.v * S };
    const dA = { x: st.dirA.u, y: -st.dirA.v };
    const dB = { x: st.dirB.u, y: -st.dirB.v };
    const len = Math.max(34, st.F * 1.05);

    const ext = len + 70;
    dashed(ctx, A.x - dA.x * ext, A.y - dA.y * ext, A.x + dA.x * ext, A.y + dA.y * ext, 'rgba(255,154,60,0.5)', 3.4, [16, 12]);
    if (st.couple) dashed(ctx, B.x - dB.x * ext, B.y - dB.y * ext, B.x + dB.x * ext, B.y + dB.y * ext, 'rgba(93,180,255,0.5)', 3.4, [16, 12]);

    if (st.couple) {
      dashed(ctx, A.x, A.y, B.x, B.y, 'rgba(255,224,168,0.95)', 5.5, [16, 10]);
      const dx = (B.x - A.x) / (2 * R || 1), dy = (B.y - A.y) / (2 * R || 1);
      rightAngle2D(ctx, A.x, A.y, -dx, -dy, dA.x, dA.y, 30, 'rgba(255,224,168,0.9)');
    } else {
      dashed(ctx, CX, CY, A.x, A.y, 'rgba(93,180,255,0.95)', 5.5, [16, 10]);
      const dx = (CX - A.x) / (R || 1), dy = (CY - A.y) / (R || 1);
      rightAngle2D(ctx, A.x, A.y, dx, dy, dA.x, dA.y, 30, 'rgba(93,180,255,0.9)');
    }

    arrow2D(ctx, A.x, A.y, A.x + dA.x * len, A.y + dA.y * len, '#ff9a3c', 10, 34);
    if (st.couple) arrow2D(ctx, B.x, B.y, B.x + dB.x * len, B.y + dB.y * len, '#5db4ff', 10, 34);

    ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.arc(A.x, A.y, 11, 0, Math.PI * 2); ctx.fill();
    if (st.couple) { ctx.fillStyle = '#5db4ff'; ctx.beginPath(); ctx.arc(B.x, B.y, 11, 0, Math.PI * 2); ctx.fill(); }

    spinArc2D(ctx, CX, CY, Math.max(52, R * 0.34), 'rgba(255,208,138,0.95)');

    if (st.couple) {
      const aRad = -st.alpha * Math.PI / 180;
      ctx.save();
      ctx.strokeStyle = 'rgba(244,239,230,0.4)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(CX, CY); ctx.lineTo(CX + 110, CY); ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = 'rgba(244,239,230,0.7)'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(CX, CY, 58, 0, aRad, st.alpha > 0); ctx.stroke();
      ctx.restore();
      const midA = aRad / 2;
      ctx.fillStyle = 'rgba(244,239,230,0.8)'; ctx.font = '700 34px "JetBrains Mono", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('α', CX + Math.cos(midA) * 96, CY + Math.sin(midA) * 96);
    }

    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff9a3c'; ctx.font = '800 38px "Noto Sans TC", "Inter", sans-serif';
    ctx.fillText('F', clampPt(A.x + dA.x * len + dA.x * 16, 40, VW - 50), clampPt(A.y + dA.y * len + dA.y * 16, 36, VH - 36));
    if (st.couple) {
      ctx.fillStyle = '#5db4ff';
      ctx.fillText('−F', clampPt(B.x + dB.x * len + dB.x * 16, 40, VW - 60), clampPt(B.y + dB.y * len + dB.y * 16, 36, VH - 36));
      ctx.fillStyle = '#ffe0a8'; ctx.font = '800 36px "Inter", sans-serif';
      ctx.fillText('d', (A.x + B.x) / 2 + 22, (A.y + B.y) / 2 - 38);
    } else {
      ctx.fillStyle = '#5db4ff'; ctx.font = '800 36px "Inter", sans-serif';
      ctx.fillText('R', (CX + A.x) / 2 + 22, (CY + A.y) / 2 - 34);
    }
  }

  function drawTopView() {
    if (!W || !WH) return;
    if (state.mode === 'wrench') drawTopViewWrench(W);
    else drawTopViewWheel(WH);
  }

  // ---------- UI 更新 ----------
  function updateFormula(tex) {
    if (window.katex && window.katex.render) {
      try { window.katex.render(tex, el('formula'), { throwOnError: false, displayMode: true }); return; } catch (e) {}
    }
    el('formula').textContent = tex;
  }

  function setSlider(id, out, val, min, max, text) {
    const e = el(id);
    if (!e) return;
    e.value = val;
    el(out).textContent = text;
    if (window.LabShell && window.LabShell.syncRange) window.LabShell.syncRange(e);
  }

  function updateControlsUI() {
    const single = state.hands === 'single';
    const wrench = state.mode === 'wrench';
    el('modeWrench').classList.toggle('on', wrench);
    el('modeWheel').classList.toggle('on', !wrench);
    el('modeWrench').setAttribute('aria-selected', String(wrench));
    el('modeWheel').setAttribute('aria-selected', String(!wrench));
    el('singleHandWrap').classList.toggle('hide', wrench);
    el('singleHand').classList.toggle('on', !wrench && single);
    el('singleHand').setAttribute('aria-pressed', String(!wrench && single));
    el('startBtn').classList.toggle('is-running', demoOn);
    el('startBtn').innerHTML = (demoOn ? '暫停示範 ' : '開始示範 ') + '<span id="demoTxt">' + (wrench ? 'θ' : '握點 α') + '</span>';
    el('topBtn').textContent = wrench ? '俯視' : '正對輪面';

    el('sl_r').classList.toggle('hide', !wrench);
    el('sl_F').classList.toggle('hide', !wrench);
    el('sl_theta').classList.toggle('hide', !wrench);
    el('sl_wF').classList.toggle('hide', wrench);
    el('sl_R').classList.toggle('hide', wrench);
    el('sl_alpha').classList.toggle('hide', wrench);

    setSlider('r', 'rOut', state.r, LIMITS.r.min, LIMITS.r.max, state.r.toFixed(2) + ' m');
    setSlider('F', 'FOut', state.F, LIMITS.F.min, LIMITS.F.max, state.F.toFixed(0) + ' N');
    setSlider('theta', 'thetaOut', state.theta, LIMITS.theta.min, LIMITS.theta.max, state.theta.toFixed(0) + '°');
    setSlider('wF', 'wFOut', state.wF, LIMITS.wF.min, LIMITS.wF.max, state.wF.toFixed(0) + ' N');
    setSlider('R', 'ROut', state.R, LIMITS.R.min, LIMITS.R.max, state.R.toFixed(2) + ' m');
    setSlider('alpha', 'alphaOut', state.alpha, LIMITS.alpha.min, LIMITS.alpha.max, state.alpha.toFixed(0) + '°');
  }

  function setCard(prefix, label, val, unit) {
    el(prefix + 'Label').textContent = label;
    el(prefix + 'Val').textContent = val;
    el(prefix + 'Unit').textContent = unit;
  }

  function updateHUD() {
    const wrench = state.mode === 'wrench';
    const single = state.hands === 'single';
    const st = W, wh = WH;
    const dirShort = s => s.dir === 'none' ? '無力矩' : '逆時針';

    if (wrench) {
      el('modePill').textContent = '扳手 · 單一力';
      el('heroLabel').textContent = '力矩 M（繞螺帽）';
      el('heroVal').textContent = st.M.toFixed(2);
      el('heroUnit').textContent = 'N·m';
      setCard('c2', '力臂 l = r sinθ', st.arm.toFixed(3), 'm');
      setCard('c3', '垂直分力 F⊥', st.Fperp.toFixed(1), 'N');
      setCard('c4', '施力 F', st.F.toFixed(0), 'N');
      setCard('c5', '作用點距離 r', st.r.toFixed(2), 'm');
      setCard('c6', '轉動方向', dirShort(st), st.dir === 'none' ? 'l=0' : '');
      updateFormula('\\begin{aligned} M &= F \\cdot l \\\\ &= F \\cdot r \\sin\\theta \\end{aligned}');
      el('hudNote').innerHTML = '只有<b>垂直於柄的分力 F⊥</b>會讓扳手轉。力臂是支點到作用線的垂直距離；θ = 90° 時力臂最大（l = r）；θ = 0° 或 180° 時力的作用線通過支點，力臂是 0，再大的力也轉不動。';
      el('vpMode').textContent = '俯視 · 由上往下看';
      el('vpProbe').innerHTML = '力臂 l = <b>' + st.arm.toFixed(3) + ' m</b> · M = <b>' + st.M.toFixed(2) + ' N·m</b>';
      el('tagForceTxt').textContent = st.F.toFixed(0) + ' N';
      el('tagArmTxt').textContent = st.arm.toFixed(3) + ' m';
    } else {
      el('modePill').textContent = single ? '方向盤 · 單手' : '方向盤 · 力偶';
      el('heroLabel').textContent = single ? '力矩 M（單手）' : '力偶矩 M（兩手）';
      el('heroVal').textContent = wh.M.toFixed(2);
      el('heroUnit').textContent = 'N·m';
      setCard('c2', single ? '力臂 l = R' : '兩力間距 d = 2R', (single ? wh.R : wh.d).toFixed(2), 'm');
      setCard('c3', '每手施力 F', wh.F.toFixed(0), 'N');
      setCard('c4', '方向盤半徑 R', wh.R.toFixed(2), 'm');
      setCard('c5', '握點轉角 α', wh.alpha.toFixed(0), '°');
      setCard('c6', '轉動方向', '逆時針', '');
      updateFormula(single ? 'M = F \\cdot R' : 'M = F \\cdot d = 2 F R');
      el('hudNote').innerHTML = single
        ? '只用一隻手在輪緣沿<b>切線方向</b>施力：力臂就是半徑 R，M = F·R。把握點沿著輪圈轉到任何角度（α），半徑一樣長、M 就不變。'
        : '兩支力<b>大小相等、方向相反、作用線平行且不共線</b>，這就是<b>力偶</b>。把雙手沿著方向盤轉到任何角度（α），兩條作用線的距離 d = 2R 不變，所以 M = F·d 不變——<b>力偶矩與支點位置無關</b>。';
      el('vpMode').textContent = single ? '單手（沿軸看）' : '力偶（沿軸看）';
      el('vpProbe').innerHTML = single
        ? '力臂 R = <b>' + wh.R.toFixed(2) + ' m</b> · M = <b>' + wh.M.toFixed(2) + ' N·m</b>'
        : '兩力間距 d = <b>' + wh.d.toFixed(2) + ' m</b> · M = <b>' + wh.M.toFixed(2) + ' N·m</b>';
      el('tagFATxt').textContent = wh.F.toFixed(0) + ' N';
      el('tagFBTxt').textContent = wh.F.toFixed(0) + ' N';
      el('tagDLabel').textContent = single ? '力臂 l' : '兩力間距 d';
      el('tagDTxt').textContent = (single ? wh.arm : wh.d).toFixed(2) + ' m';
    }
  }

  // ---------- 3D 狀態與函式（在 Three.js 載入後賦值） ----------
  let threeReady = false;
  let updateWrench3D = () => {};
  let updateWheel3D = () => {};
  let homeCamera = () => {};
  let faceView = () => {};
  let updateTags = () => {};
  let wrenchRoot = null, wheelGroup = null, wheelStand = null;

  function updateAll() {
    W = wrenchGeometry({ r: state.r, F: state.F, theta: state.theta });
    WH = wheelGeometry({ F: state.wF, R: state.R, alpha: state.alpha, hands: state.hands });

    const wrench = state.mode === 'wrench';
    if (threeReady) {
      wrenchRoot.visible = wrench;
      wheelGroup.visible = !wrench;
      wheelStand.visible = !wrench;
      if (wrench) updateWrench3D(W);
      else updateWheel3D(WH);
    }

    updateControlsUI();
    updateHUD();
    drawTopView();
  }

  function stopDemo() {
    demoOn = false;
    updateControlsUI();
  }

  function bindSlider(id, key, parse) {
    el(id).addEventListener('input', e => {
      stopDemo();
      state[key] = parse(e.target.value);
      updateAll();
    });
  }
  bindSlider('r', 'r', v => parseFloat(v));
  bindSlider('F', 'F', v => parseFloat(v));
  bindSlider('theta', 'theta', v => parseFloat(v));
  bindSlider('wF', 'wF', v => parseFloat(v));
  bindSlider('R', 'R', v => parseFloat(v));
  bindSlider('alpha', 'alpha', v => parseFloat(v));

  el('modeWrench').addEventListener('click', () => {
    if (state.mode === 'wrench') return;
    stopDemo();
    state.mode = 'wrench';
    homeCamera();
    updateAll();
  });
  el('modeWheel').addEventListener('click', () => {
    if (state.mode === 'wheel') return;
    stopDemo();
    state.mode = 'wheel';
    homeCamera();
    updateAll();
  });
  el('singleHand').addEventListener('click', () => {
    stopDemo();
    state.hands = state.hands === 'single' ? 'double' : 'single';
    updateAll();
  });
  el('resetCam').addEventListener('click', () => { homeCamera(); });
  el('topBtn').addEventListener('click', () => { faceView(); });

  el('startBtn').addEventListener('click', () => {
    demoOn = !demoOn;
    demoPhase = 0;
    updateControlsUI();
  });

  el('resetBtn').addEventListener('click', () => {
    demoOn = false;
    demoPhase = 0;
    state.r = LIMITS.r.def;
    state.F = LIMITS.F.def;
    state.theta = LIMITS.theta.def;
    state.wF = LIMITS.wF.def;
    state.R = LIMITS.R.def;
    state.alpha = LIMITS.alpha.def;
    state.hands = 'double';
    homeCamera();
    updateAll();
  });

  function animateDemo(dt) {
    if (!demoOn) return;
    demoPhase += dt;
    if (state.mode === 'wrench') {
      const v = 90 + 90 * Math.sin(demoPhase * 1.1 - Math.PI / 2);
      state.theta = clamp(Math.round(v / 5) * 5, 0, 180);
    } else {
      demoPhase = demoPhase % 1000;
      state.alpha = Math.round((state.alpha + 90 * dt) / 10) * 10 % 360;
    }
    updateAll();
  }

  // 先畫 2D 俯視圖、公式與卡片（不等 Three.js CDN）
  updateAll();

  // ---------- 動態載入 Three.js（沿用原幾何與 PBR 工作台） ----------
  function ensureImportMap() {
    if (document.querySelector('script[type="importmap"]')) return;
    const im = document.createElement('script');
    im.type = 'importmap';
    im.textContent = JSON.stringify({
      imports: {
        'three': THREE_CDN,
        'three/addons/': ADDONS_CDN,
      },
    });
    document.head.appendChild(im);
  }

  function stageSize() {
    const r = stageEl.getBoundingClientRect();
    return { w: Math.max(1, r.width), h: Math.max(1, r.height) };
  }

  async function bootThree() {
    ensureImportMap();
    const THREE = await import('three');
    const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');

    const renderer = new THREE.WebGLRenderer({ canvas: sceneCanvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: STILL });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const _initSize = stageSize();
    renderer.setSize(_initSize.w, _initSize.h, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0907);
    scene.fog = new THREE.Fog(0x0b0907, 4.6, 11);

    const camera = new THREE.PerspectiveCamera(30, _initSize.w / _initSize.h, 0.05, 60);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 0.75;
    controls.maxDistance = 6;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.rotateSpeed = 0.8;

    let userTouched = false;

    function snapView(pos, target) {
      const was = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.target.copy(target);
      camera.position.copy(pos);
      controls.update();
      controls.enableDamping = was;
    }

    homeCamera = function () {
      userTouched = false;
      const { w, h } = stageSize();
      const aspect = Math.max(0.4, w / h);
      const narrow = aspect < 0.9;
      camera.fov = narrow ? 38 : 30;
      camera.updateProjectionMatrix();
      const fovNow = camera.fov * Math.PI / 180;
      let target, dir, baseDist, halfW;
      if (state.mode === 'wrench') {
        target = new THREE.Vector3(0.22, 0.17, -0.02);
        dir = new THREE.Vector3(1.0, 1.5, 2.3).normalize();
        baseDist = 2.15;
        halfW = narrow ? 0.66 : 0.94;
      } else {
        target = new THREE.Vector3(0.0, 0.80, -0.14);
        dir = new THREE.Vector3(0.78, 0.85, 2.35).normalize();
        baseDist = 2.25;
        halfW = narrow ? 0.56 : 0.92;
      }
      const distFit = halfW / (Math.tan(fovNow / 2) * aspect) * 1.04;
      const d = clamp(Math.max(baseDist, distFit), 1.1, 5.6);
      snapView(target.clone().addScaledVector(dir, d), target);
      controls.maxDistance = Math.max(6, d * 1.4);
    };

    faceView = function () {
      userTouched = true;
      const { w, h } = stageSize();
      const aspect = Math.max(0.4, w / h);
      const narrow = aspect < 0.9;
      camera.fov = narrow ? 38 : 30;
      camera.updateProjectionMatrix();
      const fovNow = camera.fov * Math.PI / 180;
      if (state.mode === 'wrench') {
        const target = new THREE.Vector3(0.24, 0.12, 0.02);
        const halfW = narrow ? 0.78 : 0.82;
        const dist = clamp(halfW / (Math.tan(fovNow / 2) * aspect) * 1.04, 1.0, 4.2);
        snapView(target.clone().add(new THREE.Vector3(0, dist, 0.04)), target);
      } else {
        wheelGroup.updateMatrixWorld(true);
        const target = wheelGroup.position.clone();
        const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(wheelGroup.quaternion).normalize();
        const halfW = narrow ? 0.70 : 0.80;
        const dist = clamp(halfW / (Math.tan(fovNow / 2) * aspect) * 1.04, 1.1, 4.2);
        snapView(target.clone().addScaledVector(axis, dist), target);
      }
    };

    controls.addEventListener('start', () => { userTouched = true; });

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.42;

    // ---------- lights ----------
    scene.add(new THREE.HemisphereLight(0xffe6cc, 0x1a130d, 0.42));
    const key = new THREE.DirectionalLight(0xfff0dc, 2.5);
    key.position.set(-2.6, 4.4, 3.4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -3;
    key.shadow.camera.right = 3;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -3;
    key.shadow.camera.near = 0.2;
    key.shadow.camera.far = 14;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 4;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x9db8ff, 0.5);
    fill.position.set(3.4, 2.0, -2.2);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffb066, 0.3);
    rim.position.set(-1.2, 1.6, -3.6);
    scene.add(rim);

    // ---------- textures ----------
    function woodTexture(baseColors, opts) {
      opts = opts || {};
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 1024;
      const g = c.getContext('2d');
      let seed = opts.seed || 1337;
      const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
      const base = g.createLinearGradient(0, 0, 1024, 1024);
      base.addColorStop(0, baseColors[0]);
      base.addColorStop(0.5, baseColors[1]);
      base.addColorStop(1, baseColors[2]);
      g.fillStyle = base; g.fillRect(0, 0, 1024, 1024);
      if (opts.planks) {
        for (let y = 0; y <= 1024; y += 256) {
          g.strokeStyle = 'rgba(10, 6, 4, 0.55)'; g.lineWidth = 3;
          g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke();
        }
      }
      for (let i = 0; i < (opts.grain || 260); i++) {
        const y0 = rnd() * 1024;
        const amp = 2 + rnd() * (opts.amp || 15);
        const alpha = 0.025 + rnd() * 0.065;
        g.strokeStyle = rnd() > 0.45 ? `rgba(12, 7, 4, ${alpha})` : `rgba(${opts.light || '120, 80, 48'}, ${alpha * 0.7})`;
        g.lineWidth = 0.6 + rnd() * 2.0;
        g.beginPath();
        for (let x = 0; x <= 1024; x += 32) {
          const y = y0 + Math.sin(x * 0.006 + i * 1.7) * amp + Math.sin(x * 0.019 + i) * amp * 0.35;
          if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return tex;
    }
    const tableTex = woodTexture(['#3a281b', '#332317', '#2a1c12'], { seed: 1337, planks: true });
    tableTex.repeat.set(0.6, 0.6);
    const table = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 14),
      new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.68, metalness: 0.03, envMapIntensity: 0.3 })
    );
    table.rotation.x = -Math.PI / 2;
    table.receiveShadow = true;
    scene.add(table);

    const matMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.06, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x1b1f1d, roughness: 0.9, metalness: 0.08, envMapIntensity: 0.3 })
    );
    matMesh.position.set(0.12, 0.03, -0.1);
    matMesh.receiveShadow = true; matMesh.castShadow = true;
    scene.add(matMesh);

    // ---------- materials ----------
    const brass = new THREE.MeshStandardMaterial({ color: 0xc9954a, metalness: 0.95, roughness: 0.28, envMapIntensity: 1.1 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x22252a, metalness: 0.72, roughness: 0.38, envMapIntensity: 0.85 });
    const blackAnod = new THREE.MeshStandardMaterial({ color: 0x141518, metalness: 0.55, roughness: 0.42, envMapIntensity: 0.8 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xb8c0c8, metalness: 0.9, roughness: 0.26, envMapIntensity: 1.15 });
    const chromeDark = new THREE.MeshStandardMaterial({ color: 0x6c737c, metalness: 0.9, roughness: 0.3, envMapIntensity: 1.0 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x1c1d20, metalness: 0.15, roughness: 0.78, envMapIntensity: 0.4 });
    const lineOrange = new THREE.LineDashedMaterial({ color: 0xffb45c, dashSize: 0.03, gapSize: 0.022, transparent: true, opacity: 0.7 });
    const lineBlue = new THREE.LineDashedMaterial({ color: 0x5db4ff, dashSize: 0.03, gapSize: 0.022, transparent: true, opacity: 0.9 });

    // ---------- 尺規貼圖 ----------
    function rulerTexture() {
      const c = document.createElement('canvas');
      c.width = 1024; c.height = 120;
      const g = c.getContext('2d');
      g.fillStyle = '#1a1c1f'; g.fillRect(0, 0, 1024, 120);
      g.fillStyle = '#aeb4bb';
      for (let cm = 0; cm <= 50; cm++) {
        const x = 20 + cm / 50 * 980;
        const len = cm % 10 === 0 ? 46 : cm % 5 === 0 ? 32 : 20;
        g.fillRect(x - 1, 0, 2, len);
        if (cm % 10 === 0) {
          g.font = '600 26px "JetBrains Mono", monospace';
          g.textAlign = 'center';
          g.fillText(String(cm), x, 82);
          if (cm > 0) g.fillText('cm', x, 108);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      return tex;
    }
    const ruler = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.066),
      new THREE.MeshBasicMaterial({ map: rulerTexture() })
    );
    ruler.rotation.x = -Math.PI / 2;
    ruler.position.set(0.25102, MAT_Y + 0.001, 0.17);
    ruler.scale.x = 0.522449 / 0.56;
    scene.add(ruler);

    // ---------- 3D 箭頭 ----------
    function makeArrow(color, opacity) {
      const mat = new THREE.MeshBasicMaterial({
        color, toneMapped: false,
        transparent: opacity != null && opacity < 1, opacity: opacity == null ? 1 : opacity,
      });
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1, 10), mat);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.07, 16), mat);
      shaft.castShadow = true; head.castShadow = true;
      g.add(shaft); g.add(head);
      g.userData = { shaft, head, mat };
      return g;
    }
    const _up = new THREE.Vector3(0, 1, 0);
    function setArrow(g, start, dir, len) {
      if (len < MIN_ARROW) { g.visible = false; return; }
      g.visible = true;
      const d = dir.clone().normalize();
      const headLen = Math.min(0.07, len * 0.42);
      const shaftLen = Math.max(0.001, len - headLen);
      const q = new THREE.Quaternion().setFromUnitVectors(_up, d);
      const { shaft, head } = g.userData;
      shaft.scale.set(1, shaftLen, 1);
      shaft.position.copy(start).addScaledVector(d, shaftLen / 2);
      shaft.quaternion.copy(q);
      head.scale.set(1, headLen / 0.07, 1);
      head.position.copy(start).addScaledVector(d, shaftLen + headLen / 2);
      head.quaternion.copy(q);
    }

    function makeSpinArrow(color, arcR, tube, arcStart, arcSpan) {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.4, metalness: 0.15 });
      const pts = [];
      const N = 48;
      for (let i = 0; i <= N; i++) {
        const a = arcStart + arcSpan * i / N;
        pts.push(new THREE.Vector3(Math.cos(a) * arcR, Math.sin(a) * arcR, 0));
      }
      const tubeMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, tube, 8, false), mat);
      g.add(tubeMesh);
      const endA = arcStart + arcSpan;
      const end = pts[pts.length - 1];
      const tangent = new THREE.Vector3(-Math.sin(endA), Math.cos(endA), 0).normalize();
      const head = new THREE.Mesh(new THREE.ConeGeometry(tube * 2.6, tube * 7, 14), mat);
      head.quaternion.setFromUnitVectors(_up, tangent);
      head.position.copy(end).addScaledVector(tangent, tube * 2.5);
      g.add(head);
      return g;
    }

    // ======================================================================
    // 扳手（模式一）
    // ======================================================================
    wrenchRoot = new THREE.Group();
    scene.add(wrenchRoot);

    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.045, 6), brass);
    nut.position.set(0, MAT_Y + 0.0225, 0);
    nut.castShadow = true; nut.receiveShadow = true;
    wrenchRoot.add(nut);
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.09, 20), steel);
    bolt.position.set(0, MAT_Y + 0.045, 0);
    bolt.castShadow = true;
    wrenchRoot.add(bolt);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.021, 16, 40), chromeDark);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, WRENCH_Y, 0);
    ring.castShadow = true; ring.receiveShadow = true;
    wrenchRoot.add(ring);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(HANDLE_END - 0.06, 0.034, 0.06), chromeDark);
    handle.position.set((HANDLE_END + 0.06) / 2, WRENCH_Y, 0);
    handle.castShadow = true; handle.receiveShadow = true;
    wrenchRoot.add(handle);
    const handleEnd = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.036, 24), chromeDark);
    handleEnd.position.set(HANDLE_END, WRENCH_Y, 0);
    handleEnd.castShadow = true;
    wrenchRoot.add(handleEnd);
    for (let i = 0; i < 4; i++) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.062), blackAnod);
      band.position.set(0.40 + i * 0.038, WRENCH_Y, 0);
      wrenchRoot.add(band);
    }

    const arrowF = makeArrow(0xff9a3c);
    const arrowFperp = makeArrow(0xffd166);
    const arrowFpar = makeArrow(0x8a919b, 0.75);
    wrenchRoot.add(arrowF, arrowFperp, arrowFpar);

    const lineMatAct = lineOrange.clone();
    const actLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), lineMatAct);
    wrenchRoot.add(actLine);
    const armRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 1, 10), new THREE.MeshBasicMaterial({ color: 0x5db4ff, transparent: true, opacity: 0.9, toneMapped: false }));
    wrenchRoot.add(armRod);
    const rightAngle = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x5db4ff, transparent: true, opacity: 0.85 }));
    wrenchRoot.add(rightAngle);

    const spinWrench = makeSpinArrow(0xffd08a, 0.135, 0.0075, -Math.PI * 0.12, Math.PI * 1.38);
    spinWrench.rotation.x = -Math.PI / 2;
    spinWrench.position.set(0, MAT_Y + 0.014, 0);
    wrenchRoot.add(spinWrench);

    // ======================================================================
    // 方向盤（模式二）
    // ======================================================================
    wheelGroup = new THREE.Group();
    wheelGroup.position.set(0, WHEEL_Y, WHEEL_Z);
    wheelGroup.rotation.x = WHEEL_TILT;
    wheelGroup.visible = false;
    scene.add(wheelGroup);

    wheelStand = new THREE.Group();
    scene.add(wheelStand);
    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.3), darkMetal);
    basePlate.position.set(0, MAT_Y + 0.025, WHEEL_Z - 0.42);
    basePlate.castShadow = true; basePlate.receiveShadow = true;
    wheelStand.add(basePlate);
    {
      const hubWorld = new THREE.Vector3(0, WHEEL_Y, WHEEL_Z - 0.02);
      const footWorld = new THREE.Vector3(0, MAT_Y + 0.06, WHEEL_Z - 0.42);
      const v = hubWorld.clone().sub(footWorld);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.046, v.length(), 18), darkMetal);
      post.position.copy(footWorld).addScaledVector(v, 0.5);
      post.quaternion.setFromUnitVectors(_up, v.clone().normalize());
      post.castShadow = true;
      wheelStand.add(post);
    }

    const wheelBody = new THREE.Group();
    wheelGroup.add(wheelBody);
    const gripGroup = new THREE.Group();
    wheelGroup.add(gripGroup);

    let rimMesh = null;
    let spokeMeshes = [];
    const hubMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.055, 28), brass);
    hubMesh.rotation.x = Math.PI / 2;
    hubMesh.position.z = 0.012;
    hubMesh.castShadow = true;
    wheelBody.add(hubMesh);

    let builtR = null;
    function rebuildWheel(R) {
      if (builtR === R && rimMesh) return;
      builtR = R;
      if (rimMesh) { wheelBody.remove(rimMesh); rimMesh.geometry.dispose(); }
      for (const s of spokeMeshes) { wheelBody.remove(s); s.geometry.dispose(); }
      spokeMeshes = [];
      rimMesh = new THREE.Mesh(new THREE.TorusGeometry(R, WHEEL_TUBE, 18, 72), leather);
      rimMesh.castShadow = true; rimMesh.receiveShadow = true;
      wheelBody.add(rimMesh);
      const Ls = Math.max(0.05, R - 0.04);
      const c = 0.04 + Ls / 2;
      const specs = [
        { geo: new THREE.BoxGeometry(Ls, 0.026, 0.014), x: c, y: 0 },
        { geo: new THREE.BoxGeometry(Ls, 0.026, 0.014), x: -c, y: 0 },
        { geo: new THREE.BoxGeometry(0.026, Ls, 0.014), x: 0, y: -c },
      ];
      for (const sp of specs) {
        const m = new THREE.Mesh(sp.geo, blackAnod);
        m.position.set(sp.x, sp.y, 0);
        m.castShadow = true;
        wheelBody.add(m);
        spokeMeshes.push(m);
      }
    }

    const spinWheel = makeSpinArrow(0xffd08a, 0.42, 0.034, -Math.PI * 0.12, Math.PI * 1.38);
    spinWheel.position.z = 0.035;
    wheelBody.add(spinWheel);

    const gripA = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 16), new THREE.MeshStandardMaterial({ color: 0xff9a3c, emissive: 0xff9a3c, emissiveIntensity: 0.5, roughness: 0.35 }));
    const gripB = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 16), new THREE.MeshStandardMaterial({ color: 0x5db4ff, emissive: 0x5db4ff, emissiveIntensity: 0.5, roughness: 0.35 }));
    gripA.castShadow = true; gripB.castShadow = true;
    gripGroup.add(gripA, gripB);

    const arrowA = makeArrow(0xff9a3c);
    const arrowB = makeArrow(0x5db4ff);
    gripGroup.add(arrowA, arrowB);

    const actA = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), lineOrange.clone());
    const actB = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: 0x5db4ff, dashSize: 0.03, gapSize: 0.022, transparent: true, opacity: 0.7 }));
    gripGroup.add(actA, actB);

    const dLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineDashedMaterial({ color: 0xffe0a8, dashSize: 0.03, gapSize: 0.022, transparent: true, opacity: 0.85 }));
    const rLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), lineBlue.clone());
    gripGroup.add(dLine, rLine);

    const _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3();
    function setRod(mesh, a, b) {
      const dv = b.clone().sub(a);
      const len = dv.length();
      if (len < 1e-6) { mesh.visible = false; return; }
      mesh.visible = true;
      mesh.scale.set(1, len, 1);
      mesh.position.copy(a).addScaledVector(dv, 0.5);
      mesh.quaternion.setFromUnitVectors(_up, dv.normalize());
    }

    updateWrench3D = function (st) {
      const P = new THREE.Vector3(st.point.x, FY, st.point.z);
      const dir = new THREE.Vector3(st.dirVec.x, 0, st.dirVec.z);
      const perp = new THREE.Vector3(st.perpVec.x, 0, st.perpVec.z);
      const par = new THREE.Vector3(st.cos, 0, 0);
      const lenF = st.F * F_SCALE;
      const lenP = Math.abs(st.Fperp) * F_SCALE;
      const lenPar = Math.abs(st.Fpar) * F_SCALE;

      setArrow(arrowF, P, dir, lenF);
      const showComp = st.Fperp > 1e-6 && Math.abs(st.Fpar) > 1e-6;
      setArrow(arrowFperp, P.clone().add(new THREE.Vector3(0, 0.002, 0)), perp, lenP);
      const parDir = st.Fpar >= 0 ? par : par.clone().multiplyScalar(-1);
      setArrow(arrowFpar, P.clone().add(new THREE.Vector3(0, -0.002, 0)), parDir, lenPar);
      if (!showComp) { arrowFperp.visible = false; arrowFpar.visible = false; }

      const ext = Math.max(0.34, lenF + 0.12);
      const a = P.clone().addScaledVector(dir, -ext);
      const b = P.clone().addScaledVector(dir, ext);
      actLine.geometry.setFromPoints([a, b]);
      actLine.computeLineDistances();

      const O = new THREE.Vector3(0, FY, 0);
      const Q = new THREE.Vector3(st.foot.x, FY, st.foot.z);
      const showArm = st.arm > 0.004;
      rightAngle.visible = showArm && st.arm > 0.035;
      if (showArm) {
        setRod(armRod, O.clone().add(new THREE.Vector3(0, 0.006, 0)), Q.clone().add(new THREE.Vector3(0, 0.006, 0)));
      } else {
        armRod.visible = false;
      }
      if (rightAngle.visible) {
        _e1.copy(O).sub(Q).normalize();
        _e2.copy(dir);
        const s = 0.032;
        const p1 = Q.clone().addScaledVector(_e1, s);
        const p2 = p1.clone().addScaledVector(_e2, s);
        const p3 = Q.clone().addScaledVector(_e2, s);
        rightAngle.geometry.setFromPoints([p1, p2, p3]);
        rightAngle.computeLineDistances();
      }
      spinWrench.visible = st.dir !== 'none';
    };

    updateWheel3D = function (st) {
      rebuildWheel(st.R);
      gripGroup.rotation.z = 0;
      spinWheel.scale.set(st.R, st.R, st.R);
      spinWheel.visible = st.dir !== 'none';

      const zOff = 0.03;
      const A = new THREE.Vector3(st.A.u, st.A.v, zOff);
      const B = new THREE.Vector3(st.B.u, st.B.v, zOff);
      const dA = new THREE.Vector3(st.dirA.u, st.dirA.v, 0);
      const dB = new THREE.Vector3(st.dirB.u, st.dirB.v, 0);
      const len = st.F * F_SCALE;

      gripA.position.copy(A);
      gripB.position.copy(B);
      gripB.visible = st.couple;
      setArrow(arrowA, A.clone().addScaledVector(dA, 0.035), dA, len);
      arrowB.visible = st.couple;
      if (st.couple) setArrow(arrowB, B.clone().addScaledVector(dB, 0.035), dB, len);

      const ext = Math.max(0.2, len + 0.1);
      actA.geometry.setFromPoints([A.clone().addScaledVector(dA, -ext), A.clone().addScaledVector(dA, ext)]);
      actA.computeLineDistances();
      actB.visible = st.couple;
      if (st.couple) {
        actB.geometry.setFromPoints([B.clone().addScaledVector(dB, -ext), B.clone().addScaledVector(dB, ext)]);
        actB.computeLineDistances();
      }

      dLine.visible = st.couple;
      rLine.visible = !st.couple;
      if (st.couple) {
        dLine.geometry.setFromPoints([A.clone().add(new THREE.Vector3(0, 0, -0.008)), B.clone().add(new THREE.Vector3(0, 0, -0.008))]);
        dLine.computeLineDistances();
      } else {
        rLine.geometry.setFromPoints([new THREE.Vector3(0, 0, zOff - 0.008), A.clone().add(new THREE.Vector3(0, 0, -0.008))]);
        rLine.computeLineDistances();
      }
    };

    // ---------- 3D 標籤 ----------
    wheelGroup.updateMatrixWorld(true);
    const tagAnchors = [
      { key: 'pivot', el: el('tagPivot'), getPos: () => new THREE.Vector3(-0.02, MAT_Y + 0.02, 0.1), show: () => state.mode === 'wrench' },
      { key: 'force', el: el('tagForce'), getPos: () => {
          const dir = new THREE.Vector3(W.dirVec.x, 0, W.dirVec.z);
          const len = Math.max(W.F * F_SCALE, 0.05) * 0.55;
          return new THREE.Vector3(W.point.x, FY, W.point.z).addScaledVector(dir, len).add(new THREE.Vector3(0, 0.07, 0));
        }, show: () => state.mode === 'wrench' },
      { key: 'arm', el: el('tagArm'), getPos: () => {
          const mx = W.foot.x * 0.5, mz = W.foot.z * 0.5;
          let ax = W.foot.x, az = W.foot.z;
          const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
          let nx = az, nz = -ax;
          if ((W.point.x - mx) * nx + (W.point.z - mz) * nz > 1e-6) { nx = -nx; nz = -nz; }
          return new THREE.Vector3(mx + nx * 0.07, FY + 0.02, mz + nz * 0.07);
        }, show: () => state.mode === 'wrench' && W.arm > 0.02 },
      { key: 'fa', el: el('tagFA'), getPos: () => {
          wheelGroup.updateMatrixWorld(true);
          const dirLen = Math.max(WH.F * F_SCALE, 0.05) * 0.55;
          return gripGroup.localToWorld(new THREE.Vector3(WH.A.u + WH.dirA.u * dirLen, WH.A.v + WH.dirA.v * dirLen, 0.07));
        }, show: () => state.mode === 'wheel' },
      { key: 'fb', el: el('tagFB'), getPos: () => {
          wheelGroup.updateMatrixWorld(true);
          const dirLen = Math.max(WH.F * F_SCALE, 0.05) * 0.55;
          return gripGroup.localToWorld(new THREE.Vector3(WH.B.u + WH.dirB.u * dirLen, WH.B.v + WH.dirB.v * dirLen, 0.07));
        }, show: () => state.mode === 'wheel' && WH.couple },
      { key: 'd', el: el('tagD'), getPos: () => {
          wheelGroup.updateMatrixWorld(true);
          return gripGroup.localToWorld(new THREE.Vector3(0, 0, 0.08));
        }, show: () => state.mode === 'wheel' },
    ];

    const _v = new THREE.Vector3();
    updateTags = function () {
      const sR = stageEl.getBoundingClientRect();
      const w = Math.max(1, sR.width), h = Math.max(1, sR.height);
      const placed = [];
      const maxBottom = Math.max(40, h - 42);
      for (const t of tagAnchors) {
        if (!t.show() || !W || !WH) { t.el.classList.remove('show'); continue; }
        _v.copy(t.getPos()).project(camera);
        if (_v.z >= 1 || _v.z <= -1) { t.el.classList.remove('show'); continue; }
        const x = (_v.x * 0.5 + 0.5) * w;
        const y = (-_v.y * 0.5 + 0.5) * h;
        const tw = t.el.offsetWidth || 120, th = t.el.offsetHeight || 26;
        let cx = clamp(x, tw / 2 + 8, w - tw / 2 - 8);
        let bottom = clamp(y - 10, th + 10, maxBottom);
        const cands = [
          [0, 0], [0, -(th + 8)], [0, th + 8], [tw + 10, 0], [-(tw + 10), 0],
          [tw + 10, -(th + 8)], [-(tw + 10), -(th + 8)],
        ];
        let chosen = null;
        for (const [dx, dy] of cands) {
          const l = cx + dx - tw / 2, r = cx + dx + tw / 2;
          const bt = bottom + dy, tp = bt - th;
          if (l < 6 || r > w - 6 || tp < 8 || bt > maxBottom) continue;
          if (placed.some(q => r > q.left - 6 && l < q.right + 6 && bt > q.top - 6 && tp < q.bottom + 6)) continue;
          chosen = { cx: cx + dx, bottom: bt, left: l, right: r, top: tp };
          break;
        }
        if (!chosen) chosen = { cx, bottom, left: cx - tw / 2, right: cx + tw / 2, top: bottom - th };
        placed.push(chosen);
        t.el.style.transform = `translate(-50%, -100%) translate(${chosen.cx.toFixed(1)}px, ${chosen.bottom.toFixed(1)}px)`;
        t.el.classList.add('show');
      }
    };

    threeReady = true;
    homeCamera();
    updateAll();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { updateTags(); });
    if (STILL) { setTimeout(updateTags, 500); setTimeout(updateTags, 1500); setTimeout(updateTags, 3000); }

    let lastT = performance.now();
    let stillFrames = 0;
    function frame(now) {
      const dt = clamp((now - lastT) / 1000, 0, 0.1);
      lastT = now;
      if (demoOn) animateDemo(dt);
      controls.update();
      renderer.render(scene, camera);
      updateTags();
      if (STILL) {
        if (!window.__torqueShot) {
          window.__torqueShot = true;
          const img = new Image();
          img.src = renderer.domElement.toDataURL('image/png');
          img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none';
          stageEl.appendChild(img);
        }
        if (stillFrames++ >= 6) return;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    el('loading').classList.add('done');

    window.addEventListener('resize', () => {
      const { w, h } = stageSize();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      if (!userTouched) homeCamera();
      updateAll();
      updateTags();
    });
  }

  bootThree().catch(err => {
    const ld = el('loading');
    if (ld) ld.textContent = '3D 引擎載入失敗：' + err.message;
  });
})();
