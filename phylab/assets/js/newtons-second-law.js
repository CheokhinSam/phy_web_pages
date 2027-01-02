/**
 * ⚛️ 牛頓第二運動定律 — 3D 實體實驗室工作台（Three.js PBR · 無 p5）
 *
 * 純物理全部由 `Newton2Kit` 單一真相驅動：
 *   pulley：CNC 長軌道 ＋ 金屬實驗小車（配重片＋轉動車輪）＋ 黃銅定滑輪與懸掛鉤碼
 *   push  ：水平推力與摩擦門檻探究（軌道表面隨 μ 改變粗細質感）
 */
(function () {
    'use strict';

    const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
    const N2 = window.Newton2Kit;
    if (!N2) return;

    const qs = new URLSearchParams(location.search);
    const STILL = qs.get('still') === '1';

    const LMT = N2.LIMITS;
    const state = {
        mode: qs.get('mode') === 'push' ? 'push' : 'pulley',
        chart: 'af',
        slowMo: false,
        running: false,
        simTime: 0,
        mCart: LMT.mCart.def,
        mHang: LMT.mHang.def,
        force: LMT.force.def,
        mu: LMT.mu.def,
    };

    const FORMULA = {
        pulley: '\\begin{aligned} a &= \\frac{mg - \\mu Mg}{M + m} \\\\ T &= m(g - a) \\end{aligned}',
        push:   '\\begin{aligned} F_{\\text{合}} &= F - \\mu Mg \\\\ a &= \\frac{F_{\\text{合}}}{M} \\end{aligned}',
    };

    function physicsState() { return N2.stateAt(state, state.simTime); }

    // ======================================================================
    // 專屬樣式
    // ======================================================================
    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .n2-seg { display: flex; gap: 3px; padding: 3px; border-radius: 4px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .n2-seg button { flex: 1; appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 7px 6px; border-radius: 3px; font-family: inherit; font-weight: 700; font-size: 0.78rem; transition: .15s; white-space: nowrap; }
      .n2-seg button:hover { color: #0f172a; }
      .n2-seg button.on { background: #1e3a5f; color: #ffffff; }

      .n2-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; width: 100%; border: 1px solid #cbd5e1; background: #ffffff; color: #475569; border-radius: 4px; padding: 7px 11px; font-family: inherit; font-size: 0.8rem; font-weight: 600; transition: .15s; text-align: left; }
      .n2-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .n2-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .n2-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .n2-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }

      .n2-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; transition: .15s; }
      .n2-btn-pri:hover { background: #115e59; }
      .n2-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #ffffff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; transition: .15s; }
      .n2-btn-sec:hover { background: #f8fafc; border-color: #94a3b8; }
      .n2-cam-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
      .n2-cam-row button { appearance: none; cursor: pointer; background: #ffffff; color: #1e3a5f; border: 1px solid #94a3b8; border-radius: 4px; padding: 6px 8px; font-size: 0.76rem; font-weight: 700; font-family: inherit; }
      .n2-cam-row button:hover { background: #f1f5f9; border-color: #1e3a5f; }
      .n2-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 6px; margin-top: 10px; overflow-x: auto; text-align: center; }

      .ls-stage { background: #0b0907 !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; background: #0b0907 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; }
      #n2Stage { position: relative; width: 100%; height: 100%; min-height: 360px; overflow: hidden; cursor: grab; touch-action: none; background: #0b0907; }
      #n2Stage:active { cursor: grabbing; }
      #n2_3d { display: block; width: 100% !important; height: 100% !important; outline: none; }

      .n2-tag {
        position: absolute; z-index: 3; left: 0; top: 0;
        display: flex; align-items: center; gap: 6px;
        padding: 4px 9px 4px 7px; border-radius: 6px;
        background: rgba(14, 12, 10, 0.76);
        border: 1px solid rgba(255, 245, 230, 0.18);
        backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
        font-family: "IBM Plex Mono", ui-monospace, Menlo, monospace;
        font-size: 10.5px; color: #f4efe6; white-space: nowrap;
        pointer-events: none; opacity: 0; transition: opacity .22s;
        will-change: transform;
      }
      .n2-tag.show { opacity: 1; }
      .n2-tag .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--c, #fbbf24); box-shadow: 0 0 8px var(--c, #fbbf24); flex-shrink: 0; }
      .n2-tag b { font-family: "Noto Sans TC", sans-serif; font-weight: 700; font-size: 11px; }

      .n2-hint { position: absolute; left: 14px; bottom: 12px; z-index: 3; padding: 4px 10px; border-radius: 999px; background: rgba(14, 12, 10, 0.62); border: 1px solid rgba(255, 245, 230, 0.14); color: rgba(244, 239, 230, 0.78); font-size: 11px; pointer-events: none; }
      .n2-loading { position: absolute; inset: 0; z-index: 5; display: flex; align-items: center; justify-content: center; background: #0b0907; color: rgba(244, 239, 230, 0.72); font-family: "IBM Plex Mono", monospace; font-size: 12px; letter-spacing: .12em; transition: opacity .4s; }
      .n2-loading.done { opacity: 0; pointer-events: none; }

      .n2-diag-bar { display: flex; align-items: center; gap: 12px; padding: 8px 12px; background: #0b1018; border-bottom: 1px solid #1e293b; color: #e2e8f0; }
      .n2-diag-wrap { position: relative; flex: 0 0 296px; }
      #diagCanvas { display: block; width: 296px; height: 108px; border-radius: 5px; background: #05070b; border: 1px solid #1e293b; }
      .n2-diag-tabs { position: absolute; right: 6px; top: 5px; display: flex; gap: 3px; z-index: 2; }
      .n2-diag-tabs button { appearance: none; cursor: pointer; border: 1px solid #334155; background: rgba(15, 23, 42, 0.85); color: #94a3b8; font-size: 10px; padding: 1px 6px; border-radius: 3px; font-weight: 700; font-family: "IBM Plex Mono", monospace; }
      .n2-diag-tabs button.on { background: #1e3a5f; color: #fff; border-color: #38bdf8; }
      .n2-status-note { flex: 1; font-size: 0.8rem; line-height: 1.5; color: #cbd5e1; }
      .n2-status-note b { color: #f8fafc; }
      .n2-badge { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 0.7rem; font-weight: 700; margin-right: 6px; background: rgba(56, 189, 248, 0.16); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.35); }
      .n2-badge.stop { background: rgba(245, 158, 11, 0.18); color: #fbbf24; border-color: rgba(245, 158, 11, 0.4); }

      @media (max-width: 900px) {
        .n2-diag-bar { flex-direction: column; align-items: stretch; }
        .n2-diag-wrap { flex: none; width: 100%; }
        #diagCanvas { width: 100%; height: 112px; }
        .ls-stage .canvas-wrapper { height: 390px !important; }
      }
      .hide { display: none !important; }
    `;
    document.head.appendChild(styleEl);

    // ======================================================================
    // DOM 組裝
    // ======================================================================
    const ctrlPanel = document.getElementById('controlPanel');
    const stageWrapper = document.querySelector('.ls-stage .canvas-wrapper');
    const resultsAside = document.getElementById('lsResults');
    const cardsGrid = document.getElementById('dataCardsGrid');
    if (!ctrlPanel || !stageWrapper || !cardsGrid) return;

    ctrlPanel.innerHTML = `
      <div class="control-box">
        <label><span>實驗裝置</span></label>
        <div class="n2-seg" role="tablist">
          <button type="button" id="btnPulley" class="on" role="tab">滑輪鉤碼小車</button>
          <button type="button" id="btnPush" role="tab">水平推力摩擦</button>
        </div>
      </div>

      <div class="control-box">
        <button type="button" id="slowMoBtn" class="n2-chip"><span class="box"></span>0.25× 慢動作</button>
      </div>

      <div class="control-box">
        <label for="mCartSlider"><span>小車質量 <i>M</i></span><span class="val"><span id="mCartVal">${state.mCart.toFixed(1)}</span> kg</span></label>
        <input type="range" id="mCartSlider" min="${LMT.mCart.min}" max="${LMT.mCart.max}" step="${LMT.mCart.step}" value="${state.mCart}">
      </div>

      <div class="control-box" id="boxMHang">
        <label for="mHangSlider"><span>鉤碼質量 <i>m</i></span><span class="val"><span id="mHangVal">${state.mHang.toFixed(1)}</span> kg</span></label>
        <input type="range" id="mHangSlider" min="${LMT.mHang.min}" max="${LMT.mHang.max}" step="${LMT.mHang.step}" value="${state.mHang}">
      </div>

      <div class="control-box hide" id="boxForce">
        <label for="forceSlider"><span>水平推力 <i>F</i></span><span class="val"><span id="forceVal">${state.force.toFixed(0)}</span> N</span></label>
        <input type="range" id="forceSlider" min="${LMT.force.min}" max="${LMT.force.max}" step="${LMT.force.step}" value="${state.force}">
      </div>

      <div class="control-box">
        <label for="muSlider"><span>摩擦係數 <i>μ</i></span><span class="val"><span id="muVal">${state.mu.toFixed(2)}</span></span></label>
        <input type="range" id="muSlider" min="${LMT.mu.min}" max="${LMT.mu.max}" step="${LMT.mu.step}" value="${state.mu}">
      </div>

      <div class="n2-formula" id="n2Formula"></div>

      <div class="control-box" style="margin-top:10px;">
        <button type="button" id="startBtn" class="n2-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="n2-btn-sec">重設</button>
        <div class="n2-cam-row">
          <button type="button" id="camHomeBtn">斜視全景</button>
          <button type="button" id="camSideBtn">正側面視角</button>
        </div>
      </div>
    `;

    stageWrapper.innerHTML = `
      <div id="n2Stage">
        <canvas id="n2_3d"></canvas>
        <div class="n2-tag" id="tagCart" style="--c:#38bdf8;"><span class="dot"></span><b id="tagCartName">小車</b><span id="tagCartTxt"></span></div>
        <div class="n2-tag" id="tagHang" style="--c:#fbbf24;"><span class="dot"></span><b id="tagHangName">鉤碼</b><span id="tagHangTxt"></span></div>
        <div class="n2-tag" id="tagFbd" style="--c:#f87171;"><span class="dot"></span><b>合力</b><span id="tagFbdTxt"></span></div>
        <div class="n2-hint">拖曳旋轉 3D 視角 · 滾輪縮放</div>
        <div class="n2-loading" id="n2Loading">正在組裝 3D 實驗台…</div>
      </div>
    `;

    cardsGrid.innerHTML = `
      <div class="data-card highlight"><span class="card-label">加速度 <i>a</i></span><div class="card-num-wrapper"><span class="card-num" id="cardA">0.00</span><span class="card-unit">m/s²</span></div></div>
      <div class="data-card highlight"><span class="card-label">小車合力 <i>F</i><sub>合</sub></span><div class="card-num-wrapper"><span class="card-num" id="cardFNet">0.00</span><span class="card-unit">N</span></div></div>
      <div class="data-card"><span class="card-label" id="lblDrive">繩張力 <i>T</i></span><div class="card-num-wrapper"><span class="card-num" id="cardDrive">0.00</span><span class="card-unit">N</span></div></div>
      <div class="data-card"><span class="card-label">摩擦力 <i>f</i></span><div class="card-num-wrapper"><span class="card-num" id="cardFric">0.00</span><span class="card-unit">N</span></div></div>
      <div class="data-card"><span class="card-label">瞬時速率 <i>v</i></span><div class="card-num-wrapper"><span class="card-num" id="cardV">0.00</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card"><span class="card-label">位移 <i>x</i></span><div class="card-num-wrapper"><span class="card-num" id="cardX">0.00</span><span class="card-unit">m</span></div></div>
    `;

    if (resultsAside) {
        const bar = document.createElement('div');
        bar.className = 'n2-diag-bar';
        bar.innerHTML = `
          <div class="n2-diag-wrap">
            <div class="n2-diag-tabs">
              <button type="button" id="tabAF" class="on">a–F</button>
              <button type="button" id="tabAIM">a–1/M</button>
              <button type="button" id="tabVT">v–t</button>
            </div>
            <canvas id="diagCanvas" width="592" height="216"></canvas>
          </div>
          <div class="n2-status-note" id="statusNote"></div>
        `;
        resultsAside.appendChild(bar);
    }

    const $ = (id) => document.getElementById(id);

    function renderFormula() {
        const el = $('n2Formula');
        if (!el) return;
        const tex = FORMULA[state.mode] || FORMULA.pulley;
        el.innerHTML = (window.katex && window.katex.renderToString)
            ? window.katex.renderToString(tex, { throwOnError: false, displayMode: true })
            : (state.mode === 'push' ? 'F − μMg = Ma' : 'a = (mg − μMg)/(M + m)');
    }

    function syncUI() {
        const isPush = state.mode === 'push';
        $('btnPulley').classList.toggle('on', !isPush);
        $('btnPush').classList.toggle('on', isPush);
        $('boxMHang').classList.toggle('hide', isPush);
        $('boxForce').classList.toggle('hide', !isPush);
        $('slowMoBtn').classList.toggle('on', state.slowMo);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        $('tabAF').classList.toggle('on', state.chart === 'af');
        $('tabAIM').classList.toggle('on', state.chart === 'aim');
        $('tabVT').classList.toggle('on', state.chart === 'vt');

        $('mCartSlider').value = state.mCart; $('mCartVal').textContent = state.mCart.toFixed(1);
        $('mHangSlider').value = state.mHang; $('mHangVal').textContent = state.mHang.toFixed(1);
        $('forceSlider').value = state.force; $('forceVal').textContent = state.force.toFixed(0);
        $('muSlider').value = state.mu; $('muVal').textContent = state.mu.toFixed(2);
        $('lblDrive').innerHTML = isPush ? '水平推力 <i>F</i>' : '繩張力 <i>T</i>';
        renderFormula();
    }

    function updateCardsAndDiag() {
        const s = physicsState();
        $('cardA').textContent = s.a.toFixed(2);
        $('cardFNet').textContent = s.fNetCart.toFixed(2);
        $('cardDrive').textContent = s.tension.toFixed(2);
        $('cardFric').textContent = s.friction.toFixed(2);
        $('cardV').textContent = s.v.toFixed(2);
        $('cardX').textContent = s.x.toFixed(2);

        if (!s.isMoving) {
            $('statusNote').innerHTML = `<span class="n2-badge stop">靜摩擦鎖定</span>驅動力 <b>${s.driveF.toFixed(1)} N</b> ≤ 最大靜摩擦力 <b>${s.fMax.toFixed(1)} N</b>，小車維持靜止（<i>a</i> = 0）。試著增加驅動力或降低 <i>μ</i>！`;
        } else if (state.mode === 'pulley') {
            $('statusNote').innerHTML = `<span class="n2-badge">等加速中</span><b>t = ${s.effT.toFixed(2)} s</b>｜鉤碼重力 <b>${s.driveF.toFixed(1)} N</b> &gt; 張力 <b>${s.tension.toFixed(1)} N</b>（向下失重）。軌道每隔 0.5 s 留下一顆金色頻閃點，點距呈 <b>1 : 3 : 5</b> 遞增。`;
        } else {
            $('statusNote').innerHTML = `<span class="n2-badge">等加速中</span><b>t = ${s.effT.toFixed(2)} s</b>｜合力 <b>${s.fNetCart.toFixed(1)} N</b> 推動 ${s.mCart.toFixed(1)} kg 物塊，產生 <b>${s.a.toFixed(2)} m/s²</b> 加速度；<i>a–F</i> 圖橫截距即為靜摩擦門檻 <b>${s.fMax.toFixed(1)} N</b>。`;
        }
        drawDiag(s);
    }

    function drawDiag(s) {
        const c = $('diagCanvas');
        if (!c) return;
        const ctx = c.getContext('2d');
        const W = c.width, H = c.height;
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#05070b';
        ctx.fillRect(0, 0, W, H);

        ctx.strokeStyle = 'rgba(148,163,184,0.12)';
        ctx.lineWidth = 1;
        for (let x = 44; x < W; x += 68) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 32; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        const padL = 46, padR = 18, padT = 30, padB = 22;
        const pw = W - padL - padR, ph = H - padT - padB;
        ctx.strokeStyle = 'rgba(148,163,184,0.45)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB); ctx.stroke();

        const plotLine = (pts, X, Y, col, lw, dash) => {
            ctx.save();
            if (dash) ctx.setLineDash([7, 6]);
            ctx.strokeStyle = col; ctx.lineWidth = lw;
            ctx.beginPath();
            pts.forEach((p, i) => { if (i === 0) ctx.moveTo(X(p.x), Y(p.y)); else ctx.lineTo(X(p.x), Y(p.y)); });
            ctx.stroke();
            ctx.restore();
        };

        const dot = (x, y, col) => {
            ctx.fillStyle = col;
            ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        };

        if (state.chart === 'af') {
            const pts = N2.aFCurve(state);
            const yMax = Math.max(10, Math.ceil(Math.max.apply(null, pts.map(p => p.y)) * 1.15));
            const X = (f) => padL + (f / 60) * pw;
            const Y = (a) => H - padB - (a / yMax) * ph;
            plotLine(pts, X, Y, '#38bdf8', 3);
            dot(X(Math.min(60, s.driveF)), Y(s.a), '#f97316');
            ctx.font = 'bold 18px "IBM Plex Mono", monospace'; ctx.fillStyle = '#cbd5e1';
            ctx.fillText(`a–F  門檻=${s.fMax.toFixed(1)}N`, 14, 21);
        } else if (state.chart === 'aim') {
            const data = N2.aInvMCurve(state);
            const yMax = Math.max(10, Math.ceil(Math.max.apply(null, data.ideal.map(p => p.y)) * 1.1));
            const X = (im) => padL + ((im - 0.1) / 0.9) * pw;
            const Y = (a) => H - padB - (a / yMax) * ph;
            plotLine(data.ideal, X, Y, 'rgba(148,163,184,0.55)', 2, true);
            plotLine(data.current, X, Y, '#34d399', 3);
            dot(X(Math.max(0.1, Math.min(1.0, 1 / s.mCart))), Y(s.a), '#f97316');
            ctx.font = 'bold 18px "IBM Plex Mono", monospace'; ctx.fillStyle = '#cbd5e1';
            ctx.fillText('a–1/M  灰:μ=0 綠:當前', 14, 21);
        } else {
            const tMax = Number.isFinite(s.tEnd) ? Math.max(2.0, Math.ceil(s.tEnd)) : 4.0;
            const pts = N2.vtCurve(state, tMax);
            const yMax = Math.max(6, Math.ceil(Math.max(1, s.a * tMax) * 1.15));
            const X = (t) => padL + (t / tMax) * pw;
            const Y = (v) => H - padB - (v / yMax) * ph;
            plotLine(pts, X, Y, '#fbbf24', 3);
            dot(X(Math.min(tMax, s.effT)), Y(s.v), '#38bdf8');
            ctx.font = 'bold 18px "IBM Plex Mono", monospace'; ctx.fillStyle = '#cbd5e1';
            ctx.fillText(`v–t  斜率 a=${s.a.toFixed(2)}`, 14, 21);
        }
    }

    // ======================================================================
    // Three.js 3D 場景
    // ======================================================================
    let THREE = null;
    let renderer, scene, camera, stageEl;
    let camYaw = 0.28, camPitch = 0.44, camDist = 17.5;
    let targetYaw = 0.28, targetPitch = 0.44, targetDist = 17.5;
    let isDraggingCam = false, lastPX = 0, lastPY = 0;

    let trackMat, cartGroup, wheels = [], cartPlates = [];
    let pulleyGroup, pulleyWheel, cableH, cableV, hangGroup, hangPlates = [];
    let arrowDrive, arrowFric, arrowAcc;
    let strobeDots = [];

    const TRACK_X0 = -5.4;
    const WORLD_SCALE = 0.85; // 12m * 0.85 = 10.2 units
    const PULLEY_X = TRACK_X0 + N2.TRACK_LEN * WORLD_SCALE + 1.05;
    const TRACK_TOP_Y = 2.65;

    function createBreadboardTexture() {
        const cv = document.createElement('canvas');
        cv.width = 512; cv.height = 512;
        const g = cv.getContext('2d');
        g.fillStyle = '#181614'; g.fillRect(0, 0, 512, 512);
        g.fillStyle = 'rgba(0,0,0,0.55)';
        for (let x = 32; x < 512; x += 64) {
            for (let y = 32; y < 512; y += 64) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
        }
        const tex = new THREE.CanvasTexture(cv);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 3);
        return tex;
    }

    function create3DArrow(color) {
        const g = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.38, roughness: 0.3, metalness: 0.35 });
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 14), mat);
        shaft.rotation.z = -Math.PI / 2; shaft.position.x = 0.5;
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 16), mat);
        head.rotation.z = -Math.PI / 2; head.position.x = 1.05;
        g.add(shaft, head);
        g.userData = { shaft, head };
        return g;
    }

    function set3DArrow(arrow, x, y, z, dirX, lenRaw) {
        const len = Math.max(0, Math.min(3.2, lenRaw));
        if (len < 0.22) { arrow.visible = false; return; }
        arrow.visible = true;
        arrow.position.set(x, y, z);
        arrow.rotation.y = dirX >= 0 ? 0 : Math.PI;
        const sl = Math.max(0.08, len - 0.3);
        arrow.userData.shaft.scale.set(1, sl, 1);
        arrow.userData.shaft.position.x = sl / 2;
        arrow.userData.head.position.x = sl + 0.15;
    }

    function buildEnvMap() {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const es = new THREE.Scene(); es.background = new THREE.Color(0x161412);
        const p1 = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), new THREE.MeshBasicMaterial({ color: 0xfff5e6, side: THREE.DoubleSide }));
        p1.position.set(0, 10, 4); p1.rotation.x = Math.PI / 2;
        const p2 = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), new THREE.MeshBasicMaterial({ color: 0x60a5fa, side: THREE.DoubleSide }));
        p2.position.set(-10, 5, -4); p2.rotation.y = Math.PI / 2;
        es.add(p1, p2);
        const rt = pmrem.fromScene(es, 0.04); pmrem.dispose();
        return rt.texture;
    }

    function buildScene() {
        stageEl = $('n2Stage');
        const canvas = $('n2_3d');
        const r = stageEl.getBoundingClientRect();
        const w = Math.max(1, r.width), h = Math.max(1, r.height);

        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: STILL });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0b0907);
        scene.fog = new THREE.Fog(0x0b0907, 26, 56);
        scene.environment = buildEnvMap();

        camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 120);

        scene.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 0.58));
        const key = new THREE.SpotLight(0xfff7ed, 92, 55, Math.PI / 4, 0.45, 1.4);
        key.position.set(5, 14, 11); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
        scene.add(key);
        const rim = new THREE.DirectionalLight(0x60a5fa, 0.85);
        rim.position.set(-10, 6, -8); scene.add(rim);

        // 實驗室地板與高架實驗台（留出右側鉤碼垂直下降空間）
        const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(42, 32),
            new THREE.MeshStandardMaterial({ map: createBreadboardTexture(), roughness: 0.78, metalness: 0.25 })
        );
        floor.rotation.x = -Math.PI / 2; floor.position.y = -2.8; floor.receiveShadow = true;
        scene.add(floor);

        // 軌道本體（長度涵蓋 12m + 緩衝）
        const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e242c, metalness: 0.65, roughness: 0.42 });
        const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.88, roughness: 0.22 });
        trackMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.3 });

        const railLen = N2.TRACK_LEN * WORLD_SCALE + 2.2;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.42, 1.9), trackMat);
        rail.position.set(TRACK_X0 + railLen / 2 - 1.1, TRACK_TOP_Y - 0.21, 0);
        rail.castShadow = true; rail.receiveShadow = true;
        scene.add(rail);

        // 軌道支柱
        [TRACK_X0 - 0.6, TRACK_X0 + railLen - 1.6].forEach(px => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 5.2, 1.6), darkMetal);
            leg.position.set(px, TRACK_TOP_Y - 2.82, 0); leg.castShadow = true;
            scene.add(leg);
        });

        // 刻度線
        for (let m = 0; m <= 12; m += 2) {
            const tick = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.32), new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
            tick.position.set(TRACK_X0 + m * WORLD_SCALE, TRACK_TOP_Y + 0.015, 0.85);
            scene.add(tick);
        }

        // 金色頻閃點池（每 0.5s 一顆）
        const dotGeo = new THREE.SphereGeometry(0.09, 12, 10);
        const dotMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
        for (let i = 0; i < 24; i++) {
            const d = new THREE.Mesh(dotGeo, dotMat);
            d.visible = false;
            scene.add(d);
            strobeDots.push(d);
        }

        // 金屬小車＋4 顆轉動車輪＋配重砝碼片
        cartGroup = new THREE.Group();
        const body = new THREE.Mesh(
            new THREE.BoxGeometry(1.55, 0.56, 1.18),
            new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.7, roughness: 0.26 })
        );
        body.position.y = 0.48; body.castShadow = true;
        cartGroup.add(body);

        const wheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 18);
        const spokeGeo = new THREE.BoxGeometry(0.06, 0.38, 0.16);
        const wheelOffsets = [[-0.48, 0.22, 0.62], [0.48, 0.22, 0.62], [-0.48, 0.22, -0.62], [0.48, 0.22, -0.62]];
        wheelOffsets.forEach(([ox, oy, oz]) => {
            const wg = new THREE.Group();
            const wMesh = new THREE.Mesh(wheelGeo, darkMetal); wMesh.rotation.x = Math.PI / 2;
            const spoke = new THREE.Mesh(spokeGeo, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.3 }));
            wg.add(wMesh, spoke); wg.position.set(ox, oy, oz);
            cartGroup.add(wg);
            wheels.push(wg);
        });

        for (let i = 0; i < 6; i++) {
            const pl = new THREE.Mesh(
                new THREE.CylinderGeometry(0.36, 0.36, 0.085, 22),
                new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.22 })
            );
            pl.position.set(0, 0.80 + i * 0.09, 0);
            pl.castShadow = true; pl.visible = false;
            cartGroup.add(pl); cartPlates.push(pl);
        }
        cartGroup.position.set(TRACK_X0, TRACK_TOP_Y, 0);
        scene.add(cartGroup);

        // 右端定滑輪與懸掛鉤碼
        pulleyGroup = new THREE.Group();
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.36), darkMetal);
        bracket.position.set(PULLEY_X - 0.32, TRACK_TOP_Y + 0.14, 0);
        pulleyWheel = new THREE.Group();
        const rimM = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.06, 12, 24), brassMat);
        const spokeM = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.05), darkMetal);
        pulleyWheel.add(rimM, spokeM);
        pulleyWheel.position.set(PULLEY_X, TRACK_TOP_Y + 0.16, 0);

        const cableMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
        cableH = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 8), cableMat);
        cableH.rotation.z = Math.PI / 2;
        cableV = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 8), cableMat);

        hangGroup = new THREE.Group();
        const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 22), darkMetal);
        hangGroup.add(pan);
        for (let i = 0; i < 6; i++) {
            const hp = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.11, 22), brassMat);
            hp.position.y = 0.095 + i * 0.115; hp.castShadow = true; hp.visible = false;
            hangGroup.add(hp); hangPlates.push(hp);
        }
        pulleyGroup.add(bracket, pulleyWheel, cableH, cableV, hangGroup);
        scene.add(pulleyGroup);

        // 3D FBD 受力箭頭
        arrowDrive = create3DArrow(0xef4444);
        arrowFric = create3DArrow(0xf59e0b);
        arrowAcc = create3DArrow(0x38bdf8);
        scene.add(arrowDrive, arrowFric, arrowAcc);

        // 相機互動
        canvas.addEventListener('pointerdown', (e) => { isDraggingCam = true; lastPX = e.clientX; lastPY = e.clientY; canvas.setPointerCapture(e.pointerId); });
        canvas.addEventListener('pointermove', (e) => {
            if (!isDraggingCam) return;
            targetYaw -= (e.clientX - lastPX) * 0.006;
            targetPitch = Math.max(0.12, Math.min(1.42, targetPitch + (e.clientY - lastPY) * 0.006));
            lastPX = e.clientX; lastPY = e.clientY;
        });
        const stopCam = (e) => { isDraggingCam = false; try { canvas.releasePointerCapture(e.pointerId); } catch (_) {} };
        canvas.addEventListener('pointerup', stopCam);
        canvas.addEventListener('pointercancel', stopCam);
        canvas.addEventListener('wheel', (e) => { e.preventDefault(); targetDist = Math.max(9, Math.min(30, targetDist + e.deltaY * 0.012)); }, { passive: false });

        window.addEventListener('resize', () => {
            const rr = stageEl.getBoundingClientRect();
            const ww = Math.max(1, rr.width), hh = Math.max(1, rr.height);
            camera.aspect = ww / hh; camera.updateProjectionMatrix();
            renderer.setSize(ww, hh, false);
        });
        $('n2Loading').classList.add('done');
    }

    function projectTag(el, wx, wy, wz, text, show) {
        if (!el || !camera || !stageEl) return;
        if (!show) { el.classList.remove('show'); return; }
        const v = new THREE.Vector3(wx, wy, wz).project(camera);
        if (v.z > 1 || v.z < -1) { el.classList.remove('show'); return; }
        const r = stageEl.getBoundingClientRect();
        const sx = Math.max(54, Math.min(r.width - 54, (v.x * 0.5 + 0.5) * r.width));
        const sy = Math.max(24, Math.min(r.height - 46, (-v.y * 0.5 + 0.5) * r.height));
        el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
        if (text !== undefined) { const sp = el.querySelector('span:last-child'); if (sp) sp.textContent = text; }
        el.classList.add('show');
    }

    function update3DScene() {
        if (!THREE || !scene) return;
        const s = physicsState();
        const isPulley = state.mode === 'pulley';

        // 軌道粗糙度與色調隨 μ 變化（光滑冰藍鋁 → 暖棕砂面）
        const kMu = Math.min(1, s.mu / 0.5);
        trackMat.color.setRGB(0.62 - kMu * 0.14, 0.68 - kMu * 0.28, 0.76 - kMu * 0.44);
        trackMat.roughness = 0.26 + kMu * 0.62;
        trackMat.metalness = 0.72 - kMu * 0.55;

        const cartX = TRACK_X0 + s.x * WORLD_SCALE;
        cartGroup.position.x = cartX;
        const nCart = Math.min(6, Math.max(1, Math.round(s.mCart / 1.6)));
        cartPlates.forEach((p, i) => { p.visible = i < nCart; });
        const wheelAngle = -(s.x * WORLD_SCALE) / 0.22;
        wheels.forEach(w => { w.rotation.z = wheelAngle; });

        // 頻閃點
        strobeDots.forEach((d, i) => {
            if (i < s.strobeXs.length) {
                d.visible = true;
                d.position.set(TRACK_X0 + s.strobeXs[i] * WORLD_SCALE, TRACK_TOP_Y + 0.08, 0.72);
            } else { d.visible = false; }
        });

        // 滑輪與鉤碼
        pulleyGroup.visible = isPulley;
        const hangY = TRACK_TOP_Y - 1.15 - Math.min(3.5, s.x * 0.28);
        if (isPulley) {
            const hLen = Math.max(0.2, PULLEY_X - (cartX + 0.76));
            cableH.scale.set(1, hLen, 1);
            cableH.position.set(cartX + 0.76 + hLen / 2, TRACK_TOP_Y + 0.5, 0);
            const vTop = TRACK_TOP_Y + 0.16;
            const vLen = Math.max(0.2, vTop - hangY);
            cableV.scale.set(1, vLen, 1);
            cableV.position.set(PULLEY_X + 0.34, hangY + vLen / 2, 0);
            hangGroup.position.set(PULLEY_X + 0.34, hangY, 0);
            const nHang = Math.min(6, Math.max(1, Math.round(s.mHang / 0.85)));
            hangPlates.forEach((p, i) => { p.visible = i < nHang; });
            pulleyWheel.rotation.z = -(s.x * WORLD_SCALE) / 0.34;
        }

        // 3D FBD 受力箭頭
        set3DArrow(arrowDrive, cartX + 0.78, TRACK_TOP_Y + 0.52, 0.65, 1, s.tension * 0.075);
        set3DArrow(arrowFric, cartX - 0.78, TRACK_TOP_Y + 0.34, 0.65, -1, s.friction * 0.075);
        set3DArrow(arrowAcc, cartX, TRACK_TOP_Y + 1.52, 0, 1, s.a * 0.28);

        // 浮動標籤
        $('tagCartName').textContent = `小車 (${s.mCart.toFixed(1)}kg)`;
        $('tagHangName').textContent = `鉤碼 (${s.mHang.toFixed(1)}kg)`;
        projectTag($('tagCart'), cartX, TRACK_TOP_Y + 1.38, -0.5, `v=${s.v.toFixed(2)} m/s`, true);
        projectTag($('tagFbd'), cartX, TRACK_TOP_Y + 2.15, 0, `a=${s.a.toFixed(2)} m/s²`, true);
        projectTag($('tagHang'), PULLEY_X + 0.34, hangY + 0.95, 0, `T=${s.tension.toFixed(1)} N`, isPulley);
    }

    function updateCamera() {
        if (!camera) return;
        camYaw += (targetYaw - camYaw) * 0.12;
        camPitch += (targetPitch - camPitch) * 0.12;
        camDist += (targetDist - camDist) * 0.12;
        const cy = Math.sin(camPitch) * camDist;
        const r = Math.cos(camPitch) * camDist;
        camera.position.set(Math.sin(camYaw) * r + 0.5, cy + 1.2, Math.cos(camYaw) * r);
        camera.lookAt(0.2, 1.3, 0);
    }

    let lastTS = 0;
    function animate(ts) {
        requestAnimationFrame(animate);
        const dtRaw = lastTS ? Math.min(0.05, (ts - lastTS) / 1000) : 0;
        lastTS = ts;
        if (state.running && dtRaw > 0) {
            const s = physicsState();
            if (s.isMoving) {
                state.simTime += dtRaw * (state.slowMo ? 0.25 : 1.0);
                if (state.simTime > s.tEnd + 1.0) state.simTime = 0;
            }
        }
        updateCamera();
        update3DScene();
        updateCardsAndDiag();
        if (renderer && scene && camera) renderer.render(scene, camera);
    }

    // 事件綁定
    function setMode(m) { state.mode = m; state.simTime = 0; syncUI(); updateCardsAndDiag(); }
    $('btnPulley').addEventListener('click', () => setMode('pulley'));
    $('btnPush').addEventListener('click', () => setMode('push'));
    $('slowMoBtn').addEventListener('click', () => { state.slowMo = !state.slowMo; syncUI(); });
    const bindRange = (id, key) => { $(id).addEventListener('input', (e) => { state[key] = parseFloat(e.target.value); state.simTime = 0; syncUI(); updateCardsAndDiag(); }); };
    bindRange('mCartSlider', 'mCart');
    bindRange('mHangSlider', 'mHang');
    bindRange('forceSlider', 'force');
    bindRange('muSlider', 'mu');
    $('tabAF').addEventListener('click', () => { state.chart = 'af'; syncUI(); updateCardsAndDiag(); });
    $('tabAIM').addEventListener('click', () => { state.chart = 'aim'; syncUI(); updateCardsAndDiag(); });
    $('tabVT').addEventListener('click', () => { state.chart = 'vt'; syncUI(); updateCardsAndDiag(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => {
        state.running = false; state.simTime = 0;
        state.mCart = LMT.mCart.def; state.mHang = LMT.mHang.def;
        state.force = LMT.force.def; state.mu = LMT.mu.def;
        syncUI(); updateCardsAndDiag();
    });
    $('camHomeBtn').addEventListener('click', () => { targetYaw = 0.28; targetPitch = 0.44; targetDist = 17.5; });
    $('camSideBtn').addEventListener('click', () => { targetYaw = 0.0; targetPitch = 0.14; targetDist = 18.0; });

    syncUI();
    updateCardsAndDiag();

    import(THREE_CDN).then((mod) => {
        THREE = mod;
        buildScene();
        requestAnimationFrame(animate);
    }).catch((err) => {
        const ld = $('n2Loading');
        if (ld) ld.textContent = '3D 引擎載入失敗：' + err.message;
    });
})();
