/**
 * 💥 兩球碰撞與動量守恆 — 3D 實體實驗室工作台（Three.js PBR · 無 p5 / 無 2D 套版）
 *
 * 純物理全部由 `CollisionKit` 單一真相驅動：
 *   1D：CNC 陽極鋁合金氣墊導軌 ＋ 雙光電門雷射拱門 ＋ 金屬配重滑塊 ＋ 3D 螺旋緩衝彈簧
 *   2D：低摩擦深灰石板碰撞檯 ＋ 拋光鋼球／黃銅球 ＋ 發光軌跡 ＋ 動量向量合成三角形
 *
 * 獨立動態 import() Three.js ESM（無 importmap、無全域污染）。
 */
(function () {
    'use strict';

    const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
    const Ck = window.CollisionKit;
    if (!Ck) return;

    const qs = new URLSearchParams(location.search);
    const STILL = qs.get('still') === '1';

    // ======================================================================
    // 1. 狀態
    // ======================================================================
    const LMT = Ck.LIMITS;
    const state = {
        mode: qs.get('mode') === '2d' ? '2d' : '1d',
        preset: 'elastic',
        chart1d: 'vt',
        slowMo: false,
        running: false,
        simTime: 0,
        m1: LMT.m1.def,
        m2: LMT.m2.def,
        v1: LMT.v1.def,
        v2: LMT.v2.def,
        v1_2d: LMT.v1_2d.def,
        impactB: LMT.impactB.def,
        e: LMT.e.def,
    };

    const FORMULA = {
        '1d': '\\begin{aligned} p &= m_1 v_1 + m_2 v_2 \\\\ e &= -\\frac{v_1\' - v_2\'}{v_1 - v_2} \\end{aligned}',
        '2d': '\\begin{aligned} \\vec{p}_1 + \\vec{p}_2 &= \\vec{p}_1\' + \\vec{p}_2\' \\\\ \\Sigma p_x\' &= \\Sigma p_x,\\ \\Sigma p_y\' = 0 \\end{aligned}',
    };

    function physicsState() {
        return state.mode === '2d' ? Ck.multiState2DAt(state, state.simTime) : Ck.multiState1DAt(state, state.simTime);
    }

    function maxCycleTime() {
        return 10.0;
    }

    // ======================================================================
    // 2. 注入專屬樣式（讓中央舞台成為純粹 3D 深暖黑攝影棚）
    // ======================================================================
    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .cl-seg { display: flex; gap: 3px; padding: 3px; border-radius: 4px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .cl-seg button { flex: 1; appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 7px 6px; border-radius: 3px; font-family: inherit; font-weight: 700; font-size: 0.78rem; transition: .15s; white-space: nowrap; }
      .cl-seg button:hover { color: #0f172a; }
      .cl-seg button.on { background: #1e3a5f; color: #ffffff; }

      .cl-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; width: 100%; border: 1px solid #cbd5e1; background: #ffffff; color: #475569; border-radius: 4px; padding: 7px 11px; font-family: inherit; font-size: 0.8rem; font-weight: 600; transition: .15s; text-align: left; }
      .cl-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .cl-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .cl-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .cl-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }

      .cl-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; transition: .15s; }
      .cl-btn-pri:hover { background: #115e59; }
      .cl-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #ffffff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; transition: .15s; }
      .cl-btn-sec:hover { background: #f8fafc; border-color: #94a3b8; }
      .cl-cam-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
      .cl-cam-row button { appearance: none; cursor: pointer; background: #ffffff; color: #1e3a5f; border: 1px solid #94a3b8; border-radius: 4px; padding: 6px 8px; font-size: 0.76rem; font-weight: 700; font-family: inherit; }
      .cl-cam-row button:hover { background: #f1f5f9; border-color: #1e3a5f; }

      .cl-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 6px; margin-top: 10px; overflow-x: auto; text-align: center; }

      /* 舞台升級為 #0b0907 攝影棚 */
      .ls-stage { background: #0b0907 !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; background: #0b0907 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; }
      #clStage { position: relative; width: 100%; height: 100%; min-height: 360px; overflow: hidden; cursor: grab; touch-action: none; background: #0b0907; }
      #clStage:active { cursor: grabbing; }
      #cl3d { display: block; width: 100% !important; height: 100% !important; outline: none; }

      /* 3D 浮動毛玻璃標籤 */
      .cl-tag {
        position: absolute; z-index: 3; left: 0; top: 0;
        display: flex; align-items: center; gap: 6px;
        padding: 4px 9px 4px 7px; border-radius: 6px;
        background: rgba(14, 12, 10, 0.74);
        border: 1px solid rgba(255, 245, 230, 0.18);
        backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
        box-shadow: 0 8px 20px -10px rgba(0, 0, 0, 0.85);
        font-family: "IBM Plex Mono", ui-monospace, Menlo, monospace;
        font-size: 10.5px; color: #f4efe6; white-space: nowrap;
        pointer-events: none; opacity: 0; transition: opacity .22s;
        will-change: transform;
      }
      .cl-tag.show { opacity: 1; }
      .cl-tag .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--c, #fbbf24); box-shadow: 0 0 8px var(--c, #fbbf24); flex-shrink: 0; }
      .cl-tag b { font-family: "Noto Sans TC", sans-serif; font-weight: 700; font-size: 11px; }

      .cl-hint {
        position: absolute; left: 14px; bottom: 12px; z-index: 3;
        padding: 4px 10px; border-radius: 999px;
        background: rgba(14, 12, 10, 0.62); border: 1px solid rgba(255, 245, 230, 0.14);
        color: rgba(244, 239, 230, 0.78); font-size: 11px; font-family: "Noto Sans TC", sans-serif;
        pointer-events: none;
      }
      .cl-loading {
        position: absolute; inset: 0; z-index: 5; display: flex; align-items: center; justify-content: center;
        background: #0b0907; color: rgba(244, 239, 230, 0.72);
        font-family: "IBM Plex Mono", monospace; font-size: 12px; letter-spacing: .12em;
        transition: opacity .4s;
      }
      .cl-loading.done { opacity: 0; pointer-events: none; }

      /* 右側診斷畫布融入頂部即時數據列 */
      .cl-diag-bar {
        display: flex; align-items: center; gap: 12px; padding: 8px 12px;
        background: #0b1018; border-bottom: 1px solid #1e293b; color: #e2e8f0;
      }
      .cl-diag-wrap { position: relative; flex: 0 0 280px; }
      #diagCanvas { display: block; width: 280px; height: 108px; border-radius: 5px; background: #05070b; border: 1px solid #1e293b; }
      .cl-diag-tabs { position: absolute; right: 6px; top: 5px; display: flex; gap: 3px; z-index: 2; }
      .cl-diag-tabs button { appearance: none; cursor: pointer; border: 1px solid #334155; background: rgba(15, 23, 42, 0.85); color: #94a3b8; font-size: 10px; padding: 1px 6px; border-radius: 3px; font-weight: 700; font-family: "IBM Plex Mono", monospace; }
      .cl-diag-tabs button.on { background: #1e3a5f; color: #fff; border-color: #38bdf8; }
      .cl-status-note { flex: 1; font-size: 0.8rem; line-height: 1.5; color: #cbd5e1; }
      .cl-status-note b { color: #f8fafc; }
      .cl-status-badge { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 0.7rem; font-weight: 700; margin-right: 6px; background: rgba(16, 185, 129, 0.16); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35); }
      .cl-status-badge.loss { background: rgba(245, 158, 11, 0.18); color: #fbbf24; border-color: rgba(245, 158, 11, 0.4); }

      @media (max-width: 900px) {
        .cl-diag-bar { flex-direction: column; align-items: stretch; }
        .cl-diag-wrap { flex: none; width: 100%; }
        #diagCanvas { width: 100%; height: 112px; }
        .ls-stage .canvas-wrapper { height: 390px !important; }
      }
      .hide { display: none !important; }
    `;
    document.head.appendChild(styleEl);

    // ======================================================================
    // 3. 建立 DOM（左控制欄、中央 3D 舞台、右數據列＋診斷示波窗）
    // ======================================================================
    const ctrlPanel = document.getElementById('controlPanel');
    const stageWrapper = document.querySelector('.ls-stage .canvas-wrapper');
    const resultsAside = document.getElementById('lsResults');
    const cardsGrid = document.getElementById('dataCardsGrid');
    if (!ctrlPanel || !stageWrapper || !cardsGrid) return;

    ctrlPanel.innerHTML = `
      <div class="control-box">
        <label><span>實驗裝置</span></label>
        <div class="cl-seg" role="tablist">
          <button type="button" id="btnMode1D" class="on" role="tab">1D 氣墊導軌</button>
          <button type="button" id="btnMode2D" role="tab">2D 碰撞檯</button>
        </div>
      </div>

      <div class="control-box" id="boxPreset">
        <label for="presetSelect"><span>經典情境</span></label>
        <select id="presetSelect">
          ${Ck.PRESET_ORDER.map(k => `<option value="${k}">${Ck.PRESETS[k].label}</option>`).join('')}
        </select>
      </div>

      <div class="control-box">
        <button type="button" id="slowMoBtn" class="cl-chip"><span class="box"></span>0.25× 慢動作</button>
      </div>

      <div class="control-box">
        <label for="m1Slider"><span>滑塊 / 球 1 質量 <i>m</i>₁</span><span class="val"><span id="m1Val">${state.m1.toFixed(1)}</span> kg</span></label>
        <input type="range" id="m1Slider" min="${LMT.m1.min}" max="${LMT.m1.max}" step="${LMT.m1.step}" value="${state.m1}">
      </div>
      <div class="control-box">
        <label for="m2Slider"><span>滑塊 / 球 2 質量 <i>m</i>₂</span><span class="val"><span id="m2Val">${state.m2.toFixed(1)}</span> kg</span></label>
        <input type="range" id="m2Slider" min="${LMT.m2.min}" max="${LMT.m2.max}" step="${LMT.m2.step}" value="${state.m2}">
      </div>

      <div class="control-box" id="boxV1">
        <label for="v1Slider"><span>滑塊 1 初速 <i>v</i>₁</span><span class="val"><span id="v1Val">${state.v1.toFixed(1)}</span> m/s</span></label>
        <input type="range" id="v1Slider" min="${LMT.v1.min}" max="${LMT.v1.max}" step="${LMT.v1.step}" value="${state.v1}">
      </div>
      <div class="control-box" id="boxV2">
        <label for="v2Slider"><span>滑塊 2 初速 <i>v</i>₂</span><span class="val"><span id="v2Val">${state.v2.toFixed(1)}</span> m/s</span></label>
        <input type="range" id="v2Slider" min="${LMT.v2.min}" max="${LMT.v2.max}" step="${LMT.v2.step}" value="${state.v2}">
      </div>

      <div class="control-box hide" id="boxV1_2d">
        <label for="v1_2dSlider"><span>母球初速 <i>v</i>₁</span><span class="val"><span id="v1_2dVal">${state.v1_2d.toFixed(1)}</span> m/s</span></label>
        <input type="range" id="v1_2dSlider" min="${LMT.v1_2d.min}" max="${LMT.v1_2d.max}" step="${LMT.v1_2d.step}" value="${state.v1_2d}">
      </div>
      <div class="control-box hide" id="boxImpactB">
        <label for="impactBSlider"><span>瞄準偏心距 <i>b</i></span><span class="val"><span id="impactBVal">${state.impactB.toFixed(2)}</span> m</span></label>
        <input type="range" id="impactBSlider" min="${LMT.impactB.min}" max="${LMT.impactB.max}" step="${LMT.impactB.step}" value="${state.impactB}">
      </div>

      <div class="control-box">
        <label for="eSlider"><span>恢復係數 <i>e</i></span><span class="val"><span id="eVal">${state.e.toFixed(2)}</span></span></label>
        <input type="range" id="eSlider" min="${LMT.e.min}" max="${LMT.e.max}" step="${LMT.e.step}" value="${state.e}">
      </div>

      <div class="cl-formula" id="clFormula"></div>

      <div class="control-box" style="margin-top:10px;">
        <button type="button" id="startBtn" class="cl-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="cl-btn-sec">重設</button>
        <div class="cl-cam-row">
          <button type="button" id="camHomeBtn">斜視全景</button>
          <button type="button" id="camTopBtn">正上方俯視</button>
        </div>
      </div>
    `;

    stageWrapper.innerHTML = `
      <div id="clStage">
        <canvas id="cl3d"></canvas>
        <div class="cl-tag" id="tag1" style="--c:#38bdf8;"><span class="dot"></span><b id="tag1Name">滑塊 1</b><span id="tag1Txt"></span></div>
        <div class="cl-tag" id="tag2" style="--c:#f59e0b;"><span class="dot"></span><b id="tag2Name">滑塊 2</b><span id="tag2Txt"></span></div>
        <div class="cl-tag" id="tagCM" style="--c:#fbbf24;"><span class="dot"></span><b>質心 CM</b><span id="tagCMTxt"></span></div>
        <div class="cl-tag" id="tagG1" style="--c:#34d399;"><span class="dot"></span><b>光電門 A</b><span id="tagG1Txt">待測</span></div>
        <div class="cl-tag" id="tagG2" style="--c:#34d399;"><span class="dot"></span><b>光電門 B</b><span id="tagG2Txt">待測</span></div>
        <div class="cl-hint">拖曳旋轉 3D 視角 · 滾輪縮放</div>
        <div class="cl-loading" id="clLoading">正在組裝 3D 實驗室…</div>
      </div>
    `;

    cardsGrid.innerHTML = `
      <div class="data-card highlight"><span class="card-label">總動量 <i>p</i><sub>總</sub></span><div class="card-num-wrapper"><span class="card-num" id="cardP">0.00</span><span class="card-unit">kg·m/s</span></div></div>
      <div class="data-card highlight"><span class="card-label">總動能 <i>E</i><sub>k</sub></span><div class="card-num-wrapper"><span class="card-num" id="cardEk">0.00</span><span class="card-unit">J</span></div></div>
      <div class="data-card"><span class="card-label">動能損耗 Δ<i>E</i><sub>k</sub></span><div class="card-num-wrapper"><span class="card-num" id="cardDEk">0.00</span><span class="card-unit">J</span></div></div>
      <div class="data-card"><span class="card-label" id="lblV1">滑塊 1 速度 <i>v</i>₁</span><div class="card-num-wrapper"><span class="card-num" id="cardV1">0.00</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card"><span class="card-label" id="lblV2">滑塊 2 速度 <i>v</i>₂</span><div class="card-num-wrapper"><span class="card-num" id="cardV2">0.00</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card"><span class="card-label" id="lblExtra">質心速度 <i>v</i><sub>cm</sub></span><div class="card-num-wrapper"><span class="card-num" id="cardExtra">0.00</span><span class="card-unit" id="unitExtra">m/s</span></div></div>
    `;

    if (resultsAside) {
        const diagBar = document.createElement('div');
        diagBar.className = 'cl-diag-bar';
        diagBar.innerHTML = `
          <div class="cl-diag-wrap">
            <div class="cl-diag-tabs" id="diagTabs">
              <button type="button" id="tabVT" class="on">v–t</button>
              <button type="button" id="tabPT">p–t</button>
            </div>
            <canvas id="diagCanvas" width="560" height="216"></canvas>
          </div>
          <div class="cl-status-note" id="statusNote"></div>
        `;
        resultsAside.appendChild(diagBar);
    }

    const $ = (id) => document.getElementById(id);

    function renderFormula() {
        const el = $('clFormula');
        if (!el) return;
        const tex = FORMULA[state.mode] || FORMULA['1d'];
        if (window.katex && window.katex.renderToString) {
            el.innerHTML = window.katex.renderToString(tex, { throwOnError: false, displayMode: true });
        } else {
            el.textContent = state.mode === '2d' ? 'p₁ + p₂ = p₁′ + p₂′' : 'p = m₁v₁ + m₂v₂';
        }
    }

    function syncUI() {
        const is2D = state.mode === '2d';
        $('btnMode1D').classList.toggle('on', !is2D);
        $('btnMode2D').classList.toggle('on', is2D);
        $('boxPreset').classList.toggle('hide', is2D);
        $('boxV1').classList.toggle('hide', is2D);
        $('boxV2').classList.toggle('hide', is2D);
        $('boxV1_2d').classList.toggle('hide', !is2D);
        $('boxImpactB').classList.toggle('hide', !is2D);
        $('diagTabs').classList.toggle('hide', is2D);
        $('tabVT').classList.toggle('on', state.chart1d === 'vt');
        $('tabPT').classList.toggle('on', state.chart1d === 'pt');
        $('slowMoBtn').classList.toggle('on', state.slowMo);
        $('startBtn').textContent = state.running ? '暫停' : '開始';

        $('m1Slider').value = state.m1; $('m1Val').textContent = state.m1.toFixed(1);
        $('m2Slider').value = state.m2; $('m2Val').textContent = state.m2.toFixed(1);
        $('v1Slider').value = state.v1; $('v1Val').textContent = state.v1.toFixed(1);
        $('v2Slider').value = state.v2; $('v2Val').textContent = state.v2.toFixed(1);
        $('v1_2dSlider').value = state.v1_2d; $('v1_2dVal').textContent = state.v1_2d.toFixed(1);
        $('impactBSlider').value = state.impactB; $('impactBVal').textContent = state.impactB.toFixed(2);
        $('eSlider').value = state.e; $('eVal').textContent = state.e.toFixed(2);

        $('lblV1').innerHTML = is2D ? '母球速率 |<i>v</i>₁|' : '滑塊 1 速度 <i>v</i>₁';
        $('lblV2').innerHTML = is2D ? '目標球速 |<i>v</i>₂|' : '滑塊 2 速度 <i>v</i>₂';
        $('lblExtra').innerHTML = is2D ? '彈開夾角 <i>θ</i>' : '質心速度 <i>v</i><sub>cm</sub>';
        $('unitExtra').textContent = is2D ? '°' : 'm/s';

        renderFormula();
    }

    function updateCardsAndDiag() {
        const s = physicsState();
        const is2D = state.mode === '2d';
        $('cardP').textContent = s.pTotalCur.toFixed(2);
        $('cardEk').textContent = s.ekTotalCur.toFixed(2);
        $('cardDEk').textContent = s.deltaEk.toFixed(2);
        $('cardV1').textContent = (is2D ? s.speed1Cur : s.v1Cur).toFixed(2);
        $('cardV2').textContent = (is2D ? s.speed2Cur : s.v2Cur).toFixed(2);
        $('cardExtra').textContent = is2D
            ? (s.sepAngleDeg !== null ? s.sepAngleDeg.toFixed(1) : '—')
            : s.vCm.toFixed(2);

        const badge = s.deltaEk <= 1e-6
            ? '<span class="cl-status-badge">動能守恆</span>'
            : `<span class="cl-status-badge loss">內能損耗 ${s.deltaEk.toFixed(2)} J</span>`;

        if (is2D) {
            const wallNote = s.wallHits > 0 ? `（已反彈圍欄 ${s.wallHits} 次）` : '';
            $('statusNote').innerHTML = s.willCollide
                ? `${badge}<b>2D 連續碰撞</b>${wallNote}：球–球碰撞時總動量嚴格守恆；撞擊圍欄時因受外力反彈改變方向。${(Math.abs(state.m1 - state.m2) < 1e-6 && state.e >= 0.999 && Math.abs(state.impactB) > 1e-4) ? '等質量完全彈性首次斜碰夾角恆為 <b>90.0°</b>！' : ''}`
                : `<b>首趟未接觸</b>${wallNote}：偏心距 |b| = ${Math.abs(state.impactB).toFixed(2)} m 超過兩球半徑和 ${(s.r1 + s.r2).toFixed(2)} m。`;
        } else {
            const stats = `互撞 ${s.ballHits} 次 · 撞牆 ${s.wallHits} 次`;
            $('statusNote').innerHTML = `${badge}<b>t = ${s.t.toFixed(2)} s</b>（${stats}）：滑塊互撞時總動量嚴格守恆；碰到左右止擋牆會彈性反彈並繼續二次碰撞。`;
        }

        drawDiagCanvas(s);
    }

    // ======================================================================
    // 4. 右側深色示波診斷畫布（1D: v-t / p-t；2D: 動量向量合成三角形）
    // ======================================================================
    function drawDiagCanvas(s) {
        const c = $('diagCanvas');
        if (!c) return;
        const ctx = c.getContext('2d');
        const W = c.width, H = c.height;
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#05070b';
        ctx.fillRect(0, 0, W, H);

        // 細網格
        ctx.strokeStyle = 'rgba(148,163,184,0.12)';
        ctx.lineWidth = 1;
        for (let x = 40; x < W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 30; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        if (state.mode === '2d') {
            // 動量向量合成三角形
            const ox = 56, oy = H * 0.52;
            const maxP = Math.max(1, Math.abs(s.pxBefore) * 1.15, Math.hypot(s.p1xAfter, s.p1yAfter) + Math.hypot(s.p2xAfter, s.p2yAfter));
            const sc = (W - 140) / maxP;
            const drawVec = (x1, y1, x2, y2, col, w) => {
                const dx = x2 - x1, dy = y2 - y1;
                if (Math.hypot(dx, dy) < 2) return;
                const ang = Math.atan2(dy, dx);
                ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = w;
                ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(x2, y2);
                ctx.lineTo(x2 - 11 * Math.cos(ang - 0.42), y2 - 11 * Math.sin(ang - 0.42));
                ctx.lineTo(x2 - 11 * Math.cos(ang + 0.42), y2 - 11 * Math.sin(ang + 0.42));
                ctx.closePath(); ctx.fill();
            };
            ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(16, oy); ctx.lineTo(W - 16, oy); ctx.stroke();

            drawVec(ox, oy, ox + s.pxBefore * sc, oy, '#fbbf24', 3.5);
            const mx = ox + s.p1xAfter * sc, my = oy - s.p1yAfter * sc;
            const ex = mx + s.p2xAfter * sc, ey = my - s.p2yAfter * sc;
            drawVec(ox, oy, mx, my, '#38bdf8', 3);
            drawVec(mx, my, ex, ey, '#f97316', 3);

            ctx.font = 'bold 20px "IBM Plex Mono", monospace';
            ctx.fillStyle = '#fbbf24';
            ctx.fillText(`p⃗₁′ + p⃗₂′ = p⃗_總 (${s.pxBefore.toFixed(1)})`, 18, 28);
            ctx.font = '18px "IBM Plex Mono", monospace';
            ctx.fillStyle = '#94a3b8';
            ctx.fillText(`Σp_x′=${s.pxAfter.toFixed(1)}  Σp_y′=${s.pyAfter.toFixed(1)}`, 18, H - 14);
            return;
        }

        // 1D v-t / p-t 示波器圖（含撞牆反彈與二次碰撞）
        const padL = 42, padR = 16, padT = 26, padB = 22;
        const pw = W - padL - padR, ph = H - padT - padB;
        const tMax = maxCycleTime();
        const isPT = state.chart1d === 'pt';
        const ser = isPT ? Ck.multiPtSeries(state, tMax) : Ck.multiVtSeries(state, tMax);
        const allY = isPT
            ? ser.p1.concat(ser.p2, ser.pTotal).map(q => Math.abs(q.y))
            : ser.v1.concat(ser.v2).map(q => Math.abs(q.y));
        const yAbs = Math.max(isPT ? 10 : 6, Math.ceil(Math.max.apply(null, allY.concat([1])) * 1.18));

        const X = (t) => padL + (t / tMax) * pw;
        const Y = (v) => padT + ph / 2 - (v / yAbs) * (ph / 2);

        // 零線與碰撞時刻虛線
        ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(padL, Y(0)); ctx.lineTo(W - padR, Y(0)); ctx.stroke();
        if (s.willCollide && s.tCol <= tMax) {
            ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(251,191,36,0.5)';
            ctx.beginPath(); ctx.moveTo(X(s.tCol), padT); ctx.lineTo(X(s.tCol), H - padB); ctx.stroke();
            ctx.restore();
        }
        const plot = (pts, col, lw) => {
            ctx.strokeStyle = col; ctx.lineWidth = lw;
            ctx.beginPath();
            pts.forEach((pt, i) => { if (i === 0) ctx.moveTo(X(pt.x), Y(pt.y)); else ctx.lineTo(X(pt.x), Y(pt.y)); });
            ctx.stroke();
        };
        if (isPT) {
            plot(ser.p1, '#38bdf8', 2.8);
            plot(ser.p2, '#f97316', 2.8);
            plot(ser.pTotal, '#fbbf24', 3.4);
        } else {
            plot(ser.vCm, '#fbbf24', 2.4);
            plot(ser.v1, '#38bdf8', 3.0);
            plot(ser.v2, '#f97316', 3.0);
        }
        // 即時時間游標
        const cx = X(Math.min(tMax, s.t));
        ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, H - padB); ctx.stroke();

        ctx.font = 'bold 18px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(isPT ? 'p–t  藍p₁ 橘p₂ 金p總' : 'v–t  藍v₁ 橘v₂ 金vcm', 14, 21);
        ctx.font = '16px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#64748b';
        ctx.fillText(`+${yAbs}`, 4, padT + 10);
        ctx.fillText(`-${yAbs}`, 4, H - padB - 2);
    }

    // ======================================================================
    // 5. Three.js 3D PBR 場景
    // ======================================================================
    let THREE = null;
    let renderer, scene, camera, stageEl;
    let camYaw = 0.22, camPitch = 0.56, camDist = 17.5;
    let targetYaw = 0.22, targetPitch = 0.56, targetDist = 17.5;
    let isDraggingCam = false, lastPX = 0, lastPY = 0;

    let group1D, group2D;
    // 1D 物件
    let glider1, glider2, plates1 = [], plates2 = [];
    let gate1Led, gate2Led, gate1Beam, gate2Beam;
    let velArrow1, velArrow2, cmMarker1D, cmTrail1D;
    let heatRing1D, impArrow1, impArrow2;
    // 2D 物件
    let ball1_2d, ball2_2d, cmMarker2D;
    let aimLine, ghostBall, bRuler, rightAngleMark;
    let trailLine1, trailLine2, vel2D_1, vel2D_2, heatRing2D;

    function createBreadboardTexture() {
        const cv = document.createElement('canvas');
        cv.width = 512; cv.height = 512;
        const g = cv.getContext('2d');
        g.fillStyle = '#181614';
        g.fillRect(0, 0, 512, 512);
        // 細微拉絲
        g.strokeStyle = 'rgba(255,255,255,0.025)';
        for (let y = 0; y < 512; y += 3) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
        // 光學麵包板螺孔點陣
        g.fillStyle = 'rgba(0,0,0,0.55)';
        for (let x = 32; x < 512; x += 64) {
            for (let y = 32; y < 512; y += 64) {
                g.beginPath(); g.arc(x, y, 4.2, 0, Math.PI * 2); g.fill();
            }
        }
        const tex = new THREE.CanvasTexture(cv);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(4, 3);
        return tex;
    }

    function createSlateTexture() {
        const cv = document.createElement('canvas');
        cv.width = 1024; cv.height = 576;
        const g = cv.getContext('2d');
        g.fillStyle = '#121820';
        g.fillRect(0, 0, 1024, 576);
        g.strokeStyle = 'rgba(148,163,184,0.16)';
        g.lineWidth = 2;
        for (let x = 0; x <= 1024; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 576); g.stroke(); }
        for (let y = 0; y <= 576; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
        // x / y 中心軸
        g.strokeStyle = 'rgba(251,191,36,0.45)'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(0, 288); g.lineTo(1024, 288); g.stroke();
        g.beginPath(); g.moveTo(512, 0); g.lineTo(512, 576); g.stroke();
        return new THREE.CanvasTexture(cv);
    }

    function create3DArrow(color) {
        const g = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.4 });
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 16), mat);
        shaft.rotation.z = -Math.PI / 2;
        shaft.position.x = 0.5;
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 18), mat);
        head.rotation.z = -Math.PI / 2;
        head.position.x = 1.05;
        g.add(shaft, head);
        g.userData = { shaft, head };
        return g;
    }

    function set3DArrow(arrow, x, y, z, vx, vy, vz, scale) {
        const len = Math.hypot(vx, vy, vz) * scale;
        if (len < 0.18) { arrow.visible = false; return; }
        arrow.visible = true;
        arrow.position.set(x, y, z);
        const dir = new THREE.Vector3(vx, vy, vz).normalize();
        arrow.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
        const shaftLen = Math.max(0.1, len - 0.32);
        arrow.userData.shaft.scale.set(1, shaftLen, 1);
        arrow.userData.shaft.position.x = shaftLen / 2;
        arrow.userData.head.position.x = shaftLen + 0.16;
    }

    function buildEnvMap() {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envScene = new THREE.Scene();
        envScene.background = new THREE.Color(0x161412);
        const p1 = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), new THREE.MeshBasicMaterial({ color: 0xfff5e6, side: THREE.DoubleSide }));
        p1.position.set(0, 10, 4); p1.rotation.x = Math.PI / 2;
        const p2 = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), new THREE.MeshBasicMaterial({ color: 0x60a5fa, side: THREE.DoubleSide }));
        p2.position.set(-10, 5, -4); p2.rotation.y = Math.PI / 2;
        const p3 = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide }));
        p3.position.set(10, 4, 2); p3.rotation.y = -Math.PI / 2;
        envScene.add(p1, p2, p3);
        const rt = pmrem.fromScene(envScene, 0.04);
        pmrem.dispose();
        return rt.texture;
    }

    function buildScene() {
        stageEl = $('clStage');
        const canvas = $('cl3d');
        const rect = stageEl.getBoundingClientRect();
        const w = Math.max(1, rect.width), h = Math.max(1, rect.height);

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

        // 三點布光
        scene.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 0.55));
        const key = new THREE.SpotLight(0xfff7ed, 88, 55, Math.PI / 4, 0.45, 1.4);
        key.position.set(6, 13, 10);
        key.castShadow = true;
        key.shadow.mapSize.set(2048, 2048);
        key.shadow.bias = -0.0004;
        scene.add(key);

        const rim = new THREE.DirectionalLight(0x60a5fa, 0.9);
        rim.position.set(-10, 6, -8);
        scene.add(rim);

        // 實驗桌（光學麵包板）
        const table = new THREE.Mesh(
            new THREE.BoxGeometry(28, 0.5, 18),
            new THREE.MeshStandardMaterial({ map: createBreadboardTexture(), roughness: 0.72, metalness: 0.35 })
        );
        table.position.y = -0.25;
        table.receiveShadow = true;
        scene.add(table);

        // ==================== GROUP 1D：CNC 氣墊導軌 ====================
        group1D = new THREE.Group();
        scene.add(group1D);

        const aluMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.28 });
        const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1f242c, metalness: 0.6, roughness: 0.45 });

        // 主導軌樑（x: -8..8，對應世界 xMin=-10..10，比例 0.8）
        const rail = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.56, 1.45), aluMat);
        rail.position.set(0, 0.62, 0);
        rail.castShadow = true; rail.receiveShadow = true;
        group1D.add(rail);

        // 導軌兩側支架腳與止擋
        [-6.8, 0, 6.8].forEach(fx => {
            const foot = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.36, 1.9), darkMetal);
            foot.position.set(fx, 0.18, 0); foot.castShadow = true;
            group1D.add(foot);
        });
        [-8.05, 8.05].forEach(ex => {
            const stop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.95, 1.55), darkMetal);
            stop.position.set(ex, 0.92, 0); stop.castShadow = true;
            group1D.add(stop);
        });

        // 導軌氣孔陣列
        const holeGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.02, 8);
        const holeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
        for (let i = -14; i <= 14; i++) {
            const h1 = new THREE.Mesh(holeGeo, holeMat);
            h1.position.set(i * 0.54, 0.91, -0.32);
            const h2 = h1.clone(); h2.position.z = 0.32;
            group1D.add(h1, h2);
        }

        // 兩座光電門拱門
        const buildGate = (wx) => {
            const g = new THREE.Group();
            const postL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.18), darkMetal);
            postL.position.set(0, 1.1, -0.98);
            const postR = postL.clone(); postR.position.z = 0.98;
            const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 2.18), darkMetal);
            topBar.position.set(0, 2.15, 0);
            const ledMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.4 });
            const led = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 14), ledMat);
            led.position.set(0, 2.34, 0.65);
            const beamMat = new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.65 });
            const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.9, 8), beamMat);
            beam.rotation.x = Math.PI / 2; beam.position.set(0, 1.32, 0);
            g.add(postL, postR, topBar, led, beam);
            g.position.set(wx * 0.8, 0, 0);
            group1D.add(g);
            return { led, beam };
        };
        const g1 = buildGate(Ck.TRACK.gate1X); gate1Led = g1.led; gate1Beam = g1.beam;
        const g2 = buildGate(Ck.TRACK.gate2X); gate2Led = g2.led; gate2Beam = g2.beam;

        // 兩台金屬滑塊（實體寬度精準對齊 2*r*0.8，無彈簧）
        const buildGlider = (color, plateColor) => {
            const g = new THREE.Group();
            const body = new THREE.Mesh(
                new THREE.BoxGeometry(1, 0.62, 1.12),
                new THREE.MeshStandardMaterial({ color, metalness: 0.68, roughness: 0.28 })
            );
            body.position.y = 0.34; body.castShadow = true; body.receiveShadow = true;
            const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.08), darkMetal);
            fin.position.set(0, 0.82, -0.36); fin.castShadow = true;
            g.add(body, fin);
            const plates = [];
            for (let i = 0; i < 6; i++) {
                const pl = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.32, 0.32, 0.085, 22),
                    new THREE.MeshStandardMaterial({ color: plateColor, metalness: 0.88, roughness: 0.24 })
                );
                pl.position.set(0, 0.69 + i * 0.092, 0.1);
                pl.castShadow = true;
                pl.visible = false;
                g.add(pl);
                plates.push(pl);
            }
            g.position.y = 0.9;
            g.userData = { body };
            group1D.add(g);
            return { g, plates };
        };
        const gl1 = buildGlider(0x1d4ed8, 0xe2e8f0); glider1 = gl1.g; plates1 = gl1.plates;
        const gl2 = buildGlider(0xd97706, 0xfde68a); glider2 = gl2.g; plates2 = gl2.plates;

        // 3D 速度箭頭與衝量光矢
        velArrow1 = create3DArrow(0x38bdf8);
        velArrow2 = create3DArrow(0xf59e0b);
        impArrow1 = create3DArrow(0xf87171);
        impArrow2 = create3DArrow(0xf87171);
        group1D.add(velArrow1, velArrow2, impArrow1, impArrow2);

        // 金色質心基準塊＋前方筆直光軌
        const cmRail = new THREE.Mesh(
            new THREE.BoxGeometry(16.0, 0.025, 0.045),
            new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.45 })
        );
        cmRail.position.set(0, 0.02, 1.85);
        group1D.add(cmRail);
        cmMarker1D = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.24, 0),
            new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.8 })
        );
        cmMarker1D.position.set(0, 0.3, 1.85);
        group1D.add(cmMarker1D);

        // 非彈性碰撞琥珀紅熱光環
        heatRing1D = new THREE.Mesh(
            new THREE.TorusGeometry(0.55, 0.06, 14, 36),
            new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0 })
        );
        heatRing1D.rotation.y = Math.PI / 2;
        group1D.add(heatRing1D);

        // ==================== GROUP 2D：精密石板碰撞檯 ====================
        group2D = new THREE.Group();
        group2D.visible = false;
        scene.add(group2D);

        const slate = new THREE.Mesh(
            new THREE.BoxGeometry(15.2, 0.36, 8.6),
            new THREE.MeshStandardMaterial({ map: createSlateTexture(), roughness: 0.42, metalness: 0.22 })
        );
        slate.position.y = 0.2;
        slate.receiveShadow = true;
        group2D.add(slate);

        // 拉絲鋁框圍欄
        const addRail2D = (w, d, x, z) => {
            const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.56, d), aluMat);
            r.position.set(x, 0.46, z); r.castShadow = true;
            group2D.add(r);
        };
        addRail2D(15.7, 0.28, 0, -4.42);
        addRail2D(15.7, 0.28, 0, 4.42);
        addRail2D(0.28, 9.1, -7.72, 0);
        addRail2D(0.28, 9.1, 7.72, 0);

        // 拋光金屬球
        ball1_2d = new THREE.Mesh(
            new THREE.SphereGeometry(1, 36, 28),
            new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.85, roughness: 0.16 })
        );
        ball1_2d.castShadow = true;
        ball2_2d = new THREE.Mesh(
            new THREE.SphereGeometry(1, 36, 28),
            new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.88, roughness: 0.18 })
        );
        ball2_2d.castShadow = true;
        group2D.add(ball1_2d, ball2_2d);

        // 幽靈接觸球與瞄準線
        ghostBall = new THREE.Mesh(
            new THREE.SphereGeometry(1, 20, 14),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.35 })
        );
        aimLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
            new THREE.LineDashedMaterial({ color: 0x38bdf8, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.75 })
        );
        bRuler = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
            new THREE.LineBasicMaterial({ color: 0xf87171 })
        );
        rightAngleMark = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]),
            new THREE.LineBasicMaterial({ color: 0xfbbf24 })
        );
        trailLine1 = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 }));
        trailLine2 = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.75 }));
        group2D.add(ghostBall, aimLine, bRuler, rightAngleMark, trailLine1, trailLine2);

        vel2D_1 = create3DArrow(0x38bdf8);
        vel2D_2 = create3DArrow(0xf59e0b);
        group2D.add(vel2D_1, vel2D_2);

        cmMarker2D = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.18, 0),
            new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.9 })
        );
        group2D.add(cmMarker2D);

        heatRing2D = new THREE.Mesh(
            new THREE.RingGeometry(0.32, 0.44, 32),
            new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide, transparent: true, opacity: 0 })
        );
        heatRing2D.rotation.x = -Math.PI / 2;
        group2D.add(heatRing2D);

        // 相機拖曳與滾輪
        canvas.addEventListener('pointerdown', (e) => {
            isDraggingCam = true; lastPX = e.clientX; lastPY = e.clientY;
            canvas.setPointerCapture(e.pointerId);
        });
        canvas.addEventListener('pointermove', (e) => {
            if (!isDraggingCam) return;
            targetYaw -= (e.clientX - lastPX) * 0.006;
            targetPitch = Math.max(0.18, Math.min(1.48, targetPitch + (e.clientY - lastPY) * 0.006));
            lastPX = e.clientX; lastPY = e.clientY;
        });
        const stopCam = (e) => { isDraggingCam = false; try { canvas.releasePointerCapture(e.pointerId); } catch (_) {} };
        canvas.addEventListener('pointerup', stopCam);
        canvas.addEventListener('pointercancel', stopCam);
        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            targetDist = Math.max(8, Math.min(30, targetDist + e.deltaY * 0.012));
        }, { passive: false });

        window.addEventListener('resize', handleResize);
        $('clLoading').classList.add('done');
    }

    function handleResize() {
        if (!renderer || !stageEl) return;
        const r = stageEl.getBoundingClientRect();
        const w = Math.max(1, r.width), h = Math.max(1, r.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
    }

    function projectTag(el, wx, wy, wz, text, show) {
        if (!el || !camera || !stageEl) return;
        if (!show) { el.classList.remove('show'); return; }
        const v = new THREE.Vector3(wx, wy, wz).project(camera);
        if (v.z > 1 || v.z < -1) { el.classList.remove('show'); return; }
        const r = stageEl.getBoundingClientRect();
        const sx = (v.x * 0.5 + 0.5) * r.width;
        const sy = (-v.y * 0.5 + 0.5) * r.height;
        const clampX = Math.max(54, Math.min(r.width - 54, sx));
        const clampY = Math.max(24, Math.min(r.height - 46, sy));
        el.style.transform = `translate(${clampX}px, ${clampY}px) translate(-50%, -100%)`;
        if (text !== undefined) {
            const sp = el.querySelector('span:last-child');
            if (sp) sp.textContent = text;
        }
        el.classList.add('show');
    }

    function update3DScene() {
        if (!THREE || !scene) return;
        const s = physicsState();
        const is2D = state.mode === '2d';
        group1D.visible = !is2D;
        group2D.visible = is2D;

        if (!is2D) {
            const x1 = s.x1 * 0.8, x2 = s.x2 * 0.8, xcm = s.xCm * 0.8;
            glider1.position.x = x1;
            glider2.position.x = x2;
            glider1.userData.body.scale.x = s.r1 * 2 * 0.8;
            glider2.userData.body.scale.x = s.r2 * 2 * 0.8;
            const nP1 = Math.min(6, Math.round(state.m1 / 1.7));
            const nP2 = Math.min(6, Math.round(state.m2 / 1.7));
            plates1.forEach((p, i) => { p.visible = i < nP1; });
            plates2.forEach((p, i) => { p.visible = i < nP2; });

            // 光電門雷射與 LED 狀態
            const setGate = (led, beam, gt) => {
                const col = gt.triggered ? 0x10b981 : 0xef4444;
                led.material.color.setHex(col); led.material.emissive.setHex(col);
                beam.material.color.setHex(gt.triggered ? 0x34d399 : 0xff3b30);
            };
            setGate(gate1Led, gate1Beam, s.gate1);
            setGate(gate2Led, gate2Beam, s.gate2);

            set3DArrow(velArrow1, x1, 2.38, 0, s.v1Cur, 0, 0, 0.38);
            set3DArrow(velArrow2, x2, 2.38, 0, s.v2Cur, 0, 0, 0.38);
            cmMarker1D.position.x = xcm;
            cmMarker1D.rotation.y += 0.02;

            // 碰撞衝量光矢與非彈性熱光暈（支援二次以上碰撞）
            if (s.flashAlpha > 0 && s.flashHitX !== null) {
                const hx = s.flashHitX * 0.8;
                set3DArrow(impArrow1, hx - 0.1, 1.32, 0.9, -1, 0, 0, 1.45 * s.flashAlpha + 0.5);
                set3DArrow(impArrow2, hx + 0.1, 1.32, 0.9, 1, 0, 0, 1.45 * s.flashAlpha + 0.5);
                if (s.e < 0.999) {
                    const lossFactor = Math.max(0.25, 1 - s.e);
                    heatRing1D.visible = true;
                    heatRing1D.position.set(hx, 1.28, 0);
                    heatRing1D.scale.setScalar(0.8 + (1 - s.flashAlpha) * 1.4);
                    heatRing1D.material.opacity = s.flashAlpha * lossFactor * 0.92;
                } else { heatRing1D.visible = false; }
            } else {
                impArrow1.visible = false; impArrow2.visible = false; heatRing1D.visible = false;
            }

            // 浮動標籤（垂直與前後錯開，避免與光電門標籤重疊）
            $('tag1Name').textContent = `滑塊 1 (${state.m1.toFixed(1)}kg)`;
            $('tag2Name').textContent = `滑塊 2 (${state.m2.toFixed(1)}kg)`;
            projectTag($('tag1'), x1, 2.58, 0.55, `${s.v1Cur.toFixed(2)} m/s`, true);
            projectTag($('tag2'), x2, 2.58, 0.55, `${s.v2Cur.toFixed(2)} m/s`, true);
            projectTag($('tagCM'), xcm, 0.72, 1.85, `${s.vCm.toFixed(2)} m/s`, true);
            projectTag($('tagG1'), Ck.TRACK.gate1X * 0.8, 3.25, -0.95, s.gate1.triggered ? `${Math.abs(s.gate1.speed).toFixed(2)} m/s` : '待測', true);
            projectTag($('tagG2'), Ck.TRACK.gate2X * 0.8, 3.25, -0.95, s.gate2.triggered ? `${Math.abs(s.gate2.speed).toFixed(2)} m/s` : '待測', true);
        } else {
            // 2D 精密碰撞檯
            const yBase = 0.38;
            ball1_2d.scale.setScalar(s.r1);
            ball2_2d.scale.setScalar(s.r2);
            ball1_2d.position.set(s.x1, yBase + s.r1, -s.y1);
            ball2_2d.position.set(s.x2, yBase + s.r2, -s.y2);

            set3DArrow(vel2D_1, s.x1, yBase + s.r1 * 2 + 0.25, -s.y1, s.v1xCur, 0, -s.v1yCur, 0.42);
            set3DArrow(vel2D_2, s.x2, yBase + s.r2 * 2 + 0.25, -s.y2, s.v2xCur, 0, -s.v2yCur, 0.42);
            cmMarker2D.position.set(s.xCm, yBase + 0.24, -s.yCm);

            // 瞄準線與幽靈圓
            if (s.willCollide && s.x1Col !== null) {
                ghostBall.visible = true;
                ghostBall.scale.setScalar(s.r1);
                ghostBall.position.set(s.x1Col, yBase + s.r1, -s.y1Col);
                aimLine.visible = true;
                aimLine.geometry.setFromPoints([
                    new THREE.Vector3(Ck.TABLE.x1Init, yBase + 0.04, -s.b),
                    new THREE.Vector3(s.x1Col, yBase + 0.04, -s.y1Col),
                ]);
                aimLine.computeLineDistances();

                // 90° 直角標記
                if (Math.abs(state.m1 - state.m2) < 1e-6 && state.e >= 0.999 && Math.abs(s.b) > 1e-4) {
                    rightAngleMark.visible = true;
                    const u1 = new THREE.Vector3(s.v1xAfter, 0, -s.v1yAfter).normalize().multiplyScalar(0.55);
                    const u2 = new THREE.Vector3(s.v2xAfter, 0, -s.v2yAfter).normalize().multiplyScalar(0.55);
                    const o = new THREE.Vector3(0, yBase + 0.06, 0);
                    rightAngleMark.geometry.setFromPoints([o.clone().add(u1), o.clone().add(u1).add(u2), o.clone().add(u2)]);
                } else { rightAngleMark.visible = false; }
            } else {
                ghostBall.visible = false; aimLine.visible = false; rightAngleMark.visible = false;
            }

            bRuler.visible = Math.abs(s.b) > 0.03;
            if (bRuler.visible) {
                bRuler.geometry.setFromPoints([
                    new THREE.Vector3(Ck.TABLE.x1Init - 0.85, yBase + 0.05, 0),
                    new THREE.Vector3(Ck.TABLE.x1Init - 0.85, yBase + 0.05, -s.b),
                ]);
            }

            // 發光運動軌跡（含撞牆折返）
            const tr = Ck.multiTrail2D(state, state.simTime);
            const t1 = tr.t1.map(p => new THREE.Vector3(p.x, yBase + 0.05, -p.y));
            const t2 = tr.t2.map(p => new THREE.Vector3(p.x, yBase + 0.05, -p.y));
            trailLine1.geometry.setFromPoints(t1.length >= 2 ? t1 : [new THREE.Vector3(s.x1, yBase + 0.05, -s.y1), new THREE.Vector3(s.x1, yBase + 0.05, -s.y1)]);
            trailLine2.geometry.setFromPoints(t2.length >= 2 ? t2 : [new THREE.Vector3(s.x2, yBase + 0.05, -s.y2), new THREE.Vector3(s.x2, yBase + 0.05, -s.y2)]);

            if (s.flashAlpha > 0 && s.flashHitX !== null && s.e < 0.999) {
                heatRing2D.visible = true;
                heatRing2D.position.set(s.flashHitX, yBase + 0.06, -s.flashHitY);
                heatRing2D.scale.setScalar(0.8 + (1 - s.flashAlpha) * 2.2);
                heatRing2D.material.opacity = s.flashAlpha * Math.max(0.3, 1 - s.e) * 0.9;
            } else { heatRing2D.visible = false; }

            $('tag1Name').textContent = `母球 (${state.m1.toFixed(1)}kg)`;
            $('tag2Name').textContent = `目標球 (${state.m2.toFixed(1)}kg)`;
            projectTag($('tag1'), s.x1, yBase + s.r1 * 2 + 0.65, -s.y1, `${s.speed1Cur.toFixed(2)} m/s`, true);
            projectTag($('tag2'), s.x2, yBase + s.r2 * 2 + 0.65, -s.y2, `${s.speed2Cur.toFixed(2)} m/s`, true);
            projectTag($('tagCM'), s.xCm, yBase + 0.6, -s.yCm, `${s.vCmX.toFixed(2)} m/s`, true);
            projectTag($('tagG1'), 0, 0, 0, '', false);
            projectTag($('tagG2'), 0, 0, 0, '', false);
        }
    }

    function updateCamera() {
        if (!camera) return;
        camYaw += (targetYaw - camYaw) * 0.12;
        camPitch += (targetPitch - camPitch) * 0.12;
        camDist += (targetDist - camDist) * 0.12;
        const cy = Math.sin(camPitch) * camDist;
        const r = Math.cos(camPitch) * camDist;
        camera.position.set(Math.sin(camYaw) * r, cy + 0.8, Math.cos(camYaw) * r);
        camera.lookAt(0, state.mode === '2d' ? 0.4 : 1.0, 0);
    }

    let lastFrameTS = 0;
    function animate(ts) {
        requestAnimationFrame(animate);
        const dtRaw = lastFrameTS ? Math.min(0.05, (ts - lastFrameTS) / 1000) : 0;
        lastFrameTS = ts;

        if (state.running && dtRaw > 0) {
            const s = physicsState();
            const dt = dtRaw * (state.slowMo ? 0.25 : 1.0);
            state.simTime += dt;
            if (state.simTime >= maxCycleTime(s)) state.simTime = 0;
        }
        updateCamera();
        update3DScene();
        updateCardsAndDiag();
        if (renderer && scene && camera) renderer.render(scene, camera);
    }

    // ======================================================================
    // 6. 事件綁定
    // ======================================================================
    function setMode(m) {
        state.mode = m;
        state.simTime = 0;
        if (m === '2d') { targetYaw = 0.0; targetPitch = 1.08; targetDist = 16.5; }
        else { targetYaw = 0.22; targetPitch = 0.56; targetDist = 17.5; }
        syncUI(); updateCardsAndDiag();
    }

    $('btnMode1D').addEventListener('click', () => setMode('1d'));
    $('btnMode2D').addEventListener('click', () => setMode('2d'));

    $('presetSelect').addEventListener('change', (e) => {
        const pr = Ck.PRESETS[e.target.value];
        if (!pr) return;
        state.preset = e.target.value;
        state.m1 = pr.m1; state.m2 = pr.m2;
        state.v1 = pr.v1; state.v2 = pr.v2; state.e = pr.e;
        state.simTime = 0;
        syncUI(); updateCardsAndDiag();
    });

    $('slowMoBtn').addEventListener('click', () => {
        state.slowMo = !state.slowMo;
        syncUI();
    });

    const bindRange = (id, key) => {
        $(id).addEventListener('input', (e) => {
            state[key] = parseFloat(e.target.value);
            state.simTime = 0;
            syncUI(); updateCardsAndDiag();
        });
    };
    bindRange('m1Slider', 'm1');
    bindRange('m2Slider', 'm2');
    bindRange('v1Slider', 'v1');
    bindRange('v2Slider', 'v2');
    bindRange('v1_2dSlider', 'v1_2d');
    bindRange('impactBSlider', 'impactB');
    bindRange('eSlider', 'e');

    $('tabVT').addEventListener('click', () => { state.chart1d = 'vt'; syncUI(); updateCardsAndDiag(); });
    $('tabPT').addEventListener('click', () => { state.chart1d = 'pt'; syncUI(); updateCardsAndDiag(); });

    $('startBtn').addEventListener('click', () => {
        state.running = !state.running;
        syncUI();
    });
    $('resetBtn').addEventListener('click', () => {
        state.running = false;
        state.simTime = 0;
        state.m1 = LMT.m1.def; state.m2 = LMT.m2.def;
        state.v1 = LMT.v1.def; state.v2 = LMT.v2.def;
        state.v1_2d = LMT.v1_2d.def; state.impactB = LMT.impactB.def;
        state.e = LMT.e.def;
        state.preset = 'elastic';
        $('presetSelect').value = 'elastic';
        syncUI(); updateCardsAndDiag();
    });
    $('camHomeBtn').addEventListener('click', () => {
        if (state.mode === '2d') { targetYaw = 0.0; targetPitch = 1.08; targetDist = 16.5; }
        else { targetYaw = 0.22; targetPitch = 0.56; targetDist = 17.5; }
    });
    $('camTopBtn').addEventListener('click', () => {
        targetYaw = 0.0; targetPitch = 1.46; targetDist = 18.0;
    });

    syncUI();
    updateCardsAndDiag();

    // 動態載入 Three.js ESM
    import(THREE_CDN).then((mod) => {
        THREE = mod;
        buildScene();
        if (state.mode === '2d') { camYaw = targetYaw = 0.0; camPitch = targetPitch = 1.08; camDist = targetDist = 16.5; }
        requestAnimationFrame(animate);
    }).catch((err) => {
        const ld = $('clLoading');
        if (ld) ld.textContent = '3D 引擎載入失敗：' + err.message;
    });
})();
