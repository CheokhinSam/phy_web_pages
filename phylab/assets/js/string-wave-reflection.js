/**
 * 🪢 繩波的反射與透射（三合一重製版 · 實體視角 ↔ 示意圖雙模式 · lab-shell）
 *
 * 整合：單端反射 (06) / 粗細繩界面透射 (07) / 兩端多重反射事件樹 (30)
 * 全部物理計算皆來自 window.StringWaveKit。
 */
(function () {
    'use strict';

    const Kit = window.StringWaveKit;
    if (!Kit) return;

    const qs = new URLSearchParams(location.search);
    const MODES = ['single', 'interface', 'multiple'];
    const VIEWS = ['realistic', 'schematic'];

    const DEFAULTS = {
        mode: MODES.includes(qs.get('mode')) ? qs.get('mode') : 'interface',
        view: VIEWS.includes(qs.get('view')) ? qs.get('view') : 'realistic',
        endType: 'fixed',      // fixed | free (single mode)
        shape: 'pulse',        // pulse | wave (single/interface)
        ends: 'fixed-fixed',   // fixed-fixed | fixed-free | free-free (multiple)
        mediaType: 'dense',    // same | dense (multiple)
        mu1: 0.20,
        mu2: 0.80,
        A: 2.4,
        width: 0.55,
        f: 0.55,
        showDecomp: true,
        slowMo: false,
        t: 0,
        running: false,
    };
    const state = Object.assign({}, DEFAULTS);

    const TENSION = 4.0;
    const L_ROPE = 8.0;
    const X_END_SINGLE = 6.0;
    const X_JUNCTION = 4.2;
    const X0_PULSE = 0.6;
    const T_MAX_SINGLE = 4.5;
    const T_MAX_MULTI = 20.0;

    let cachedTreeKey = null, cachedTree = null;
    function getTree() {
        const key = `${state.ends}|${state.mediaType}`;
        if (key !== cachedTreeKey) {
            cachedTreeKey = key;
            cachedTree = Kit.buildEventTree({
                ends: state.ends, mediaType: state.mediaType,
                L: L_ROPE, xj: 4.0, x0: 1.2, A0: 2.0, w0: 0.30, T: TENSION, tMax: T_MAX_MULTI,
            });
        }
        return cachedTree;
    }

    function tMaxForMode() {
        return state.mode === 'multiple' ? T_MAX_MULTI : (state.shape === 'wave' ? 12.0 : T_MAX_SINGLE);
    }

    const FORMULA = '\\begin{aligned} r &= \\frac{Z_1 - Z_2}{Z_1 + Z_2},\\; \\tau = 1+r \\\\ v &= \\sqrt{\\frac{T}{\\mu}},\\; \\frac{\\lambda_1}{\\lambda_2} = \\frac{v_1}{v_2} \\\\ R &= r^2,\\; R + T_E = 1 \\end{aligned}';

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .sw-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3px; padding: 3px; border-radius: 5px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .sw-grid-3 button, .sw-grid-2 button { appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 6px 3px; border-radius: 4px; font-family: inherit; font-weight: 700; font-size: 0.72rem; transition: .15s; white-space: nowrap; }
      .sw-grid-3 button.on { background: #1e3a5f; color: #fff; }
      .sw-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; padding: 3px; border-radius: 5px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .sw-grid-2 button.on { background: #0f766e; color: #fff; }
      .sw-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; width: 100%; border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 4px; padding: 6px 9px; font-family: inherit; font-size: 0.76rem; font-weight: 600; text-align: left; }
      .sw-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .sw-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .sw-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .sw-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }
      .sw-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; }
      .sw-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #fff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; }
      .sw-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 7px 4px 10px; margin-top: 6px; overflow: hidden; text-align: center; }
      .sw-formula .katex { font-size: 0.82em !important; }
      .sw-formula .katex-display { margin: 0.12em 0 !important; }
      .sw-hide { display: none !important; }

      .ls-stage { background: #f1f5f9 !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; background: #f8fafc !important; }

      #swStage { display: flex; flex-direction: column; width: 100%; height: 100%; min-height: 460px; position: relative; }
      #swCanvasWrap { position: relative; flex: 1; width: 100%; min-height: 360px; overflow: hidden; }
      #swCanvas { display: block; width: 100%; height: 100%; }
      .sw-badge { position: absolute; top: 10px; left: 10px; z-index: 4; display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px; border-radius: 999px; background: rgba(255,255,255,0.92); border: 1px solid rgba(15,23,42,0.14); box-shadow: 0 2px 8px rgba(15,23,42,0.08); font-size: 11.5px; font-weight: 700; color: #0f172a; pointer-events: none; }
      .sw-badge .dot { width: 8px; height: 8px; border-radius: 50%; background: #0f766e; }
      .sw-badge.schematic .dot { background: #1e3a5f; }

      #swEnergyBar { position: absolute; top: 10px; right: 10px; z-index: 4; background: rgba(255,255,255,0.92); border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; font-size: 10.5px; font-weight: 700; color: #0f172a; width: 184px; box-shadow: 0 2px 6px rgba(15,23,42,0.06); }
      #swEnergyBar .bar { display: flex; height: 9px; border-radius: 4px; overflow: hidden; margin-top: 4px; background: #e2e8f0; }
      #swEnergyBar .r { background: #dc2626; }
      #swEnergyBar .t { background: #0f766e; }

      #swTimeline { padding: 8px 14px 10px; background: #ffffff; border-top: 1px solid #cbd5e1; display: flex; flex-direction: column; gap: 5px; }
      #swTimeline .row { display: flex; align-items: center; gap: 10px; font-size: 11.5px; font-weight: 600; color: #334155; }
      #swTimeline input[type="range"] { flex: 1; }
      #swEvents { position: relative; height: 18px; margin-left: 54px; margin-right: 46px; }
      .sw-ev-dot { position: absolute; top: 1px; transform: translateX(-50%); width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid #fff; cursor: pointer; box-shadow: 0 1px 2px rgba(0,0,0,0.2); padding: 0; }

      @media (max-width: 900px) {
        #swStage { min-height: 440px; }
        #swEnergyBar { top: auto; bottom: 8px; right: 8px; width: 152px; }
      }
    `;
    document.head.appendChild(styleEl);

    const ctrlPanel = document.getElementById('controlPanel');
    const stageWrapper = document.querySelector('.ls-stage .canvas-wrapper');
    const cardsGrid = document.getElementById('dataCardsGrid');
    if (!ctrlPanel || !stageWrapper || !cardsGrid) return;

    ctrlPanel.innerHTML = `
      <div class="control-box">
        <label><span>實驗模式</span></label>
        <div class="sw-grid-3">
          <button type="button" data-mode="single">單端反射</button>
          <button type="button" data-mode="interface">粗細繩界面</button>
          <button type="button" data-mode="multiple">多重反射</button>
        </div>
      </div>
      <div class="control-box">
        <label><span>顯示風格</span></label>
        <div class="sw-grid-2">
          <button type="button" data-view="realistic">實體視角</button>
          <button type="button" data-view="schematic">示意圖</button>
        </div>
      </div>
      <div class="control-box" id="swEndBox">
        <label for="swEndSel"><span>右端點類型</span></label>
        <select id="swEndSel">
          <option value="fixed">固定端（鋼製夾具）</option>
          <option value="free">自由端（黃銅滑環）</option>
        </select>
      </div>
      <div class="control-box" id="swShapeBox">
        <label for="swShapeSel"><span>波形</span></label>
        <select id="swShapeSel">
          <option value="pulse">單一脈衝</option>
          <option value="wave">連續波</option>
        </select>
      </div>
      <div class="control-box" id="swMultiEndsBox">
        <label for="swMultiEndsSel"><span>兩端邊界條件</span></label>
        <select id="swMultiEndsSel">
          <option value="fixed-fixed">兩端都固定</option>
          <option value="fixed-free">左固定、右自由</option>
          <option value="free-free">兩端都自由</option>
        </select>
      </div>
      <div class="control-box" id="swMultiMediaBox">
        <label for="swMultiMediaSel"><span>中間繩子界面</span></label>
        <select id="swMultiMediaSel">
          <option value="dense">右段較重（μ₂ = 4μ₁）</option>
          <option value="same">均勻繩（無界面）</option>
        </select>
      </div>
      <div class="control-box" id="swMu1Box">
        <label for="swMu1Slider"><span>左段線密度 <i>μ</i>₁</span><span class="val"><span id="swMu1Val">0.20</span> kg/m</span></label>
        <input type="range" id="swMu1Slider" min="0.10" max="0.80" step="0.05" value="0.20">
      </div>
      <div class="control-box" id="swMu2Box">
        <label for="swMu2Slider"><span>右段線密度 <i>μ</i>₂</span><span class="val"><span id="swMu2Val">0.80</span> kg/m</span></label>
        <input type="range" id="swMu2Slider" min="0.10" max="1.00" step="0.05" value="0.80">
      </div>
      <div class="control-box" id="swFBox">
        <label for="swFSlider"><span>頻率 <i>f</i></span><span class="val"><span id="swFVal">0.55</span> Hz</span></label>
        <input type="range" id="swFSlider" min="0.25" max="1.20" step="0.05" value="0.55">
      </div>
      <div class="control-box" style="display:flex; flex-direction:column; gap:5px;">
        <button type="button" id="swDecompBtn" class="sw-chip on"><span class="box"></span>顯示分解軌（入/反/透）</button>
        <button type="button" id="swSlowBtn" class="sw-chip"><span class="box"></span>0.25× 慢動作</button>
      </div>
      <div class="sw-formula" id="swFormula"></div>
      <div class="control-box" style="margin-top:8px;">
        <button type="button" id="startBtn" class="sw-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="sw-btn-sec">重設</button>
      </div>
    `;

    stageWrapper.innerHTML = `
      <div id="swStage">
        <div id="swCanvasWrap">
          <canvas id="swCanvas"></canvas>
          <div class="sw-badge" id="swBadge"><span class="dot"></span><span id="swBadgeText">粗細繩界面 · 實體視角</span></div>
          <div id="swEnergyBar">
            <div style="display:flex; justify-content:space-between;"><span id="swRE">反 11%</span><span id="swTE">透 89%</span></div>
            <div class="bar"><div class="r" id="swRBar" style="width:11%"></div><div class="t" id="swTBar" style="width:89%"></div></div>
          </div>
        </div>
        <div id="swTimeline">
          <div class="row">
            <span>時間 t</span>
            <input type="range" id="swTimeSlider" min="0" max="4.5" step="0.01" value="0">
            <span id="swTimeLabel" style="width:46px; text-align:right; font-variant-numeric:tabular-nums;">0.00 s</span>
          </div>
          <div id="swEvents"></div>
        </div>
      </div>
    `;

    cardsGrid.innerHTML = `
      <div class="data-card"><span class="card-label" id="c1L">左段波速 v₁</span><div class="card-num-wrapper"><span class="card-num" id="c1">4.47</span><span class="card-unit" id="c1U">m/s</span></div></div>
      <div class="data-card"><span class="card-label" id="c2L">右段波速 v₂</span><div class="card-num-wrapper"><span class="card-num" id="c2">2.24</span><span class="card-unit" id="c2U">m/s</span></div></div>
      <div class="data-card highlight"><span class="card-label" id="c3L">反射係數 r</span><div class="card-num-wrapper"><span class="card-num" id="c3">−0.33</span><span class="card-unit" id="c3U"></span></div></div>
      <div class="data-card highlight"><span class="card-label" id="c4L">透射係數 τ</span><div class="card-num-wrapper"><span class="card-num" id="c4">0.67</span><span class="card-unit" id="c4U"></span></div></div>
      <div class="data-card"><span class="card-label" id="c5L">反射能量比 R</span><div class="card-num-wrapper"><span class="card-num" id="c5">11.1</span><span class="card-unit" id="c5U">%</span></div></div>
      <div class="data-card"><span class="card-label" id="c6L">透射能量比 T</span><div class="card-num-wrapper"><span class="card-num" id="c6">88.9</span><span class="card-unit" id="c6U">%</span></div></div>
    `;

    const $ = (id) => document.getElementById(id);

    function syncUI() {
        ctrlPanel.querySelectorAll('.sw-grid-3 button').forEach(b => b.classList.toggle('on', b.dataset.mode === state.mode));
        ctrlPanel.querySelectorAll('.sw-grid-2 button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('swDecompBtn').classList.toggle('on', state.showDecomp);
        $('swSlowBtn').classList.toggle('on', state.slowMo);
        $('startBtn').textContent = state.running ? '暫停' : '開始';

        $('swEndBox').classList.toggle('sw-hide', state.mode !== 'single');
        $('swShapeBox').classList.toggle('sw-hide', state.mode === 'multiple');
        $('swMultiEndsBox').classList.toggle('sw-hide', state.mode !== 'multiple');
        $('swMultiMediaBox').classList.toggle('sw-hide', state.mode !== 'multiple');
        $('swMu1Box').classList.toggle('sw-hide', state.mode !== 'interface');
        $('swMu2Box').classList.toggle('sw-hide', state.mode !== 'interface');
        $('swFBox').classList.toggle('sw-hide', state.mode === 'multiple' || state.shape !== 'wave');
        $('swEnergyBar').classList.toggle('sw-hide', state.mode !== 'interface');

        $('swEndSel').value = state.endType;
        $('swShapeSel').value = state.shape;
        $('swMultiEndsSel').value = state.ends;
        $('swMultiMediaSel').value = state.mediaType;
        $('swMu1Slider').value = state.mu1; $('swMu1Val').textContent = state.mu1.toFixed(2);
        $('swMu2Slider').value = state.mu2; $('swMu2Val').textContent = state.mu2.toFixed(2);
        $('swFSlider').value = state.f; $('swFVal').textContent = state.f.toFixed(2);

        const tMax = tMaxForMode();
        if (state.t > tMax) state.t = tMax;
        $('swTimeSlider').max = tMax;
        $('swTimeSlider').value = state.t;
        $('swTimeLabel').textContent = `${state.t.toFixed(2)} s`;

        const fEl = $('swFormula');
        if (fEl) {
            fEl.innerHTML = (window.katex && window.katex.renderToString)
                ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true })
                : 'r = (Z₁−Z₂)/(Z₁+Z₂),  τ = 1 + r';
        }

        // Populate clickable event markers in multiple mode
        const evWrap = $('swEvents');
        evWrap.innerHTML = '';
        if (state.mode === 'multiple') {
            evWrap.style.display = 'block';
            const tree = getTree();
            for (const ev of tree.events) {
                const dot = document.createElement('button');
                dot.type = 'button';
                dot.className = 'sw-ev-dot';
                dot.title = `${ev.t.toFixed(2)} s · ${ev.rule}`;
                dot.style.left = `${(ev.t / T_MAX_MULTI) * 100}%`;
                dot.style.background = ev.type === 'fixed' ? '#dc2626' : ev.type === 'free' ? '#0f766e' : '#2563eb';
                dot.addEventListener('click', () => {
                    state.running = false;
                    state.t = ev.t;
                    syncUI();
                });
                evWrap.appendChild(dot);
            }
        } else {
            evWrap.style.display = 'none';
        }
    }

    function updateCards() {
        const viewLabel = state.view === 'realistic' ? '實體視角' : '示意圖';
        $('swBadge').classList.toggle('schematic', state.view === 'schematic');

        if (state.mode === 'single') {
            const m = Kit.medium(TENSION, 0.25);
            const r = state.endType === 'free' ? 1 : -1;
            const resEnd = Kit.evalSingle({ endType: state.endType, shape: state.shape, A: state.A, w: state.width, f: state.f, v: m.v, xj: X_END_SINGLE, x0: state.shape === 'pulse' ? X0_PULSE : 0, x: X_END_SINGLE, t: state.t });
            $('swBadgeText').textContent = `單端反射（${state.endType === 'free' ? '自由端' : '固定端'}）· ${viewLabel}`;
            $('c1L').textContent = '波速 v'; $('c1').textContent = m.v.toFixed(2); $('c1U').textContent = 'm/s';
            $('c2L').textContent = '端點類型'; $('c2').textContent = state.endType === 'free' ? '自由端' : '固定端'; $('c2U').textContent = '';
            $('c3L').textContent = '反射係數 r'; $('c3').textContent = r > 0 ? '+1' : '−1'; $('c3U').textContent = '';
            $('c4L').textContent = '端點位移'; $('c4').textContent = resEnd.total.toFixed(2); $('c4U').textContent = 'cm';
            $('c5L').textContent = '反射振幅'; $('c5').textContent = state.A.toFixed(1); $('c5U').textContent = 'cm';
            $('c6L').textContent = '時間 t'; $('c6').textContent = state.t.toFixed(2); $('c6U').textContent = 's';
        } else if (state.mode === 'interface') {
            const m1 = Kit.medium(TENSION, state.mu1);
            const m2 = Kit.medium(TENSION, state.mu2);
            const co = Kit.coefficients(m1, m2);
            $('swBadgeText').textContent = `粗細繩界面（${state.mu1 < state.mu2 ? '輕→重 反相' : state.mu1 > state.mu2 ? '重→輕 同相' : '同密度 無反射'}）· ${viewLabel}`;
            $('c1L').textContent = '左段波速 v₁'; $('c1').textContent = m1.v.toFixed(2); $('c1U').textContent = 'm/s';
            $('c2L').textContent = '右段波速 v₂'; $('c2').textContent = m2.v.toFixed(2); $('c2U').textContent = 'm/s';
            $('c3L').textContent = '反射係數 r'; $('c3').textContent = (co.r >= 0 ? '' : '−') + Math.abs(co.r).toFixed(2); $('c3U').textContent = '';
            $('c4L').textContent = '透射係數 τ'; $('c4').textContent = co.tau.toFixed(2); $('c4U').textContent = '';
            $('c5L').textContent = '反射能量 R'; $('c5').textContent = (co.R_pow * 100).toFixed(1); $('c5U').textContent = '%';
            $('c6L').textContent = '透射能量 T'; $('c6').textContent = (co.T_pow * 100).toFixed(1); $('c6U').textContent = '%';

            $('swRE').textContent = `反 ${(co.R_pow * 100).toFixed(0)}%`;
            $('swTE').textContent = `透 ${(co.T_pow * 100).toFixed(0)}%`;
            $('swRBar').style.width = `${co.R_pow * 100}%`;
            $('swTBar').style.width = `${co.T_pow * 100}%`;
        } else {
            const tree = getTree();
            const passed = tree.events.filter(e => e.t <= state.t + 0.02);
            const last = passed[passed.length - 1];
            $('swBadgeText').textContent = `多重反射 · ${state.ends} · ${viewLabel}`;
            $('c1L').textContent = '已發生撞擊'; $('c1').textContent = String(passed.length); $('c1U').textContent = '次';
            $('c2L').textContent = '左端規則'; $('c2').textContent = state.ends.startsWith('free') ? '自由 +1' : '固定 −1'; $('c2U').textContent = '';
            $('c3L').textContent = '右端規則'; $('c3').textContent = state.ends.endsWith('free') ? '自由 +1' : '固定 −1'; $('c3U').textContent = '';
            $('c4L').textContent = '時間 t'; $('c4').textContent = state.t.toFixed(2); $('c4U').textContent = 's';
            $('c5L').textContent = '左段波速'; $('c5').textContent = tree.m1.v.toFixed(2); $('c5U').textContent = 'm/s';
            $('c6L').textContent = '最近事件'; $('c6').textContent = last ? (last.type === 'fixed' ? '反相' : last.type === 'free' ? '同相' : '界面') : '前進中'; $('c6U').textContent = '';
        }
    }

    // Draw end hardware (steel clamp for fixed, brass ring on rod for free)
    function drawEndpoint(ctx, x, yBase, yVal, type, realistic) {
        ctx.save();
        if (type === 'fixed') {
            if (realistic) {
                const wg = ctx.createLinearGradient(x, 0, x + 16, 0);
                wg.addColorStop(0, '#475569'); wg.addColorStop(1, '#1e293b');
                ctx.fillStyle = wg;
                ctx.fillRect(x, yBase - 68, 16, 136);
                // Clamp
                ctx.fillStyle = '#0f172a';
                ctx.beginPath(); ctx.roundRect(x - 6, yBase - 9, 12, 18, 2); ctx.fill();
            } else {
                ctx.fillStyle = '#334155';
                ctx.fillRect(x, yBase - 56, 8, 112);
                ctx.fillStyle = '#0f172a';
                ctx.beginPath(); ctx.arc(x, yBase, 5, 0, Math.PI * 2); ctx.fill();
            }
        } else {
            // Free end: polished vertical rod + sliding brass ring
            if (realistic) {
                const rg = ctx.createLinearGradient(x - 4, 0, x + 4, 0);
                rg.addColorStop(0, '#64748b'); rg.addColorStop(0.5, '#e2e8f0'); rg.addColorStop(1, '#334155');
                ctx.fillStyle = rg;
                ctx.fillRect(x - 3.5, yBase - 78, 7, 156);
                // Brass ring moving with wave!
                ctx.strokeStyle = '#ca8a04';
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.ellipse(x, yVal, 10, 6.5, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.strokeStyle = '#fef08a';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.ellipse(x, yVal, 10, 6.5, 0, -Math.PI, 0);
                ctx.stroke();
            } else {
                ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2.5;
                ctx.beginPath(); ctx.moveTo(x, yBase - 64); ctx.lineTo(x, yBase + 64); ctx.stroke();
                ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 2.5;
                ctx.beginPath(); ctx.arc(x, yVal, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
        }
        ctx.restore();
    }

    function drawRopeCurve(ctx, pts, color, lw, realistic, dashed) {
        if (pts.length < 2) return;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (dashed) ctx.setLineDash([5, 5]);
        if (realistic && !dashed) {
            ctx.strokeStyle = 'rgba(15,23,42,0.14)';
            ctx.lineWidth = lw + 1.5;
            ctx.beginPath();
            pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y + 3) : ctx.moveTo(p.x, p.y + 3));
            ctx.stroke();
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.beginPath();
        pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
        ctx.stroke();
        if (realistic && !dashed) {
            ctx.strokeStyle = 'rgba(255,255,255,0.42)';
            ctx.lineWidth = Math.max(1, lw * 0.3);
            ctx.setLineDash([4, 6]);
            ctx.beginPath();
            pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y - lw * 0.14) : ctx.moveTo(p.x, p.y - lw * 0.14));
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawScene() {
        const wrap = $('swCanvasWrap');
        const cv = $('swCanvas');
        if (!wrap || !cv) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth);
        const H = Math.max(280, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const realistic = state.view === 'realistic';

        // Background
        if (realistic) {
            const bg = ctx.createLinearGradient(0, 0, 0, H);
            bg.addColorStop(0, '#eef2f6'); bg.addColorStop(0.5, '#f8fafc'); bg.addColorStop(1, '#e8edf3');
            ctx.fillStyle = bg;
        } else {
            ctx.fillStyle = '#ffffff';
        }
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = realistic ? 'rgba(148,163,184,0.16)' : '#f1f5f9';
        ctx.lineWidth = 1;
        for (let x = 0; x < W; x += 36) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        const padL = 44, padR = 44;
        const xOf = (xm) => padL + (xm / L_ROPE) * (W - padL - padR);
        const yRope = state.showDecomp ? H * 0.34 : H * 0.52;
        const yDecomp = H * 0.72;
        const ampScale = Math.min(22, H * 0.048);

        // Equilibrium dashed baselines
        ctx.save();
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(xOf(0), yRope); ctx.lineTo(xOf(L_ROPE), yRope); ctx.stroke();
        if (state.showDecomp) {
            ctx.beginPath(); ctx.moveTo(xOf(0), yDecomp); ctx.lineTo(xOf(L_ROPE), yDecomp); ctx.stroke();
        }
        ctx.restore();

        // Lane labels
        ctx.fillStyle = '#334155'; ctx.font = '700 11.5px "Noto Sans TC", sans-serif';
        ctx.fillText('合成波形（實際繩子）', padL, yRope - 78);
        if (state.showDecomp) {
            ctx.fillText('分量拆解（藍：入射　紅：反射　綠：透射）', padL, yDecomp - 68);
        }

        const N = 320;
        const pts1 = [], pts2 = [], incPts = [], refPts = [], trPts = [];

        if (state.mode === 'single') {
            const m = Kit.medium(TENSION, 0.25);
            const x0 = state.shape === 'pulse' ? X0_PULSE : 0;
            for (let i = 0; i <= N; i++) {
                const xm = (i / N) * L_ROPE;
                const val = Kit.evalSingle({ endType: state.endType, shape: state.shape, A: state.A, w: state.width, f: state.f, v: m.v, xj: X_END_SINGLE, x0, x: xm, t: state.t });
                if (xm <= X_END_SINGLE) pts1.push({ x: xOf(xm), y: yRope - val.total * ampScale });
                incPts.push({ x: xOf(xm), y: yDecomp - val.inc * ampScale * 0.85 });
                if (xm <= X_END_SINGLE) refPts.push({ x: xOf(xm), y: yDecomp - val.ref * ampScale * 0.85 });
            }
            const endY = pts1[pts1.length - 1].y;
            drawRopeCurve(ctx, pts1, realistic ? '#1e3a5f' : '#0f172a', realistic ? 5.2 : 2.8, realistic, false);
            drawEndpoint(ctx, xOf(X_END_SINGLE), yRope, endY, state.endType, realistic);

            // Beads
            for (let xm = 0.6; xm < X_END_SINGLE; xm += 0.6) {
                const v0 = Kit.evalSingle({ endType: state.endType, shape: state.shape, A: state.A, w: state.width, f: state.f, v: m.v, xj: X_END_SINGLE, x0, x: xm, t: state.t });
                ctx.fillStyle = '#0f766e'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2;
                ctx.beginPath(); ctx.arc(xOf(xm), yRope - v0.total * ampScale, 3.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
        } else if (state.mode === 'interface') {
            const m1 = Kit.medium(TENSION, state.mu1);
            const m2 = Kit.medium(TENSION, state.mu2);
            const x0 = state.shape === 'pulse' ? X0_PULSE : 0;
            for (let i = 0; i <= N; i++) {
                const xm = (i / N) * L_ROPE;
                const val = Kit.evalInterface({ shape: state.shape, A: state.A, w: state.width, f: state.f, m1, m2, xj: X_JUNCTION, x0, x: xm, t: state.t });
                if (xm <= X_JUNCTION) pts1.push({ x: xOf(xm), y: yRope - val.total * ampScale });
                else pts2.push({ x: xOf(xm), y: yRope - val.total * ampScale });
                incPts.push({ x: xOf(xm), y: yDecomp - val.inc * ampScale * 0.85 });
                if (xm <= X_JUNCTION) refPts.push({ x: xOf(xm), y: yDecomp - val.ref * ampScale * 0.85 });
                else trPts.push({ x: xOf(xm), y: yDecomp - val.tr * ampScale * 0.85 });
            }
            const lw1 = realistic ? Math.max(2.6, Math.min(8.5, Math.sqrt(state.mu1) * 9.5)) : 2.6;
            const lw2 = realistic ? Math.max(2.6, Math.min(8.5, Math.sqrt(state.mu2) * 9.5)) : 2.6;
            drawRopeCurve(ctx, pts1, '#1d4ed8', lw1, realistic, false);
            drawRopeCurve(ctx, pts2, '#0f766e', lw2, realistic, false);

            // Junction line & steel coupler knot
            ctx.save(); ctx.strokeStyle = '#64748b'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(xOf(X_JUNCTION), yRope - 78); ctx.lineTo(xOf(X_JUNCTION), state.showDecomp ? yDecomp + 56 : yRope + 66); ctx.stroke(); ctx.restore();
            const jY = pts1[pts1.length - 1].y;
            ctx.fillStyle = realistic ? '#475569' : '#0f172a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(xOf(X_JUNCTION), jY, realistic ? 6.5 : 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

            // Synchronized tracer beads on left & right of junction (proves frequency is unchanged!)
            const tL = X_JUNCTION - 1.5, tR = X_JUNCTION + 1.5;
            const vL = Kit.evalInterface({ shape: state.shape, A: state.A, w: state.width, f: state.f, m1, m2, xj: X_JUNCTION, x0, x: tL, t: state.t });
            const vR = Kit.evalInterface({ shape: state.shape, A: state.A, w: state.width, f: state.f, m1, m2, xj: X_JUNCTION, x0, x: tR, t: state.t });
            for (const [tx, ty, col] of [[tL, vL.total, '#dc2626'], [tR, vR.total, '#d97706']]) {
                ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8;
                ctx.beginPath(); ctx.arc(xOf(tx), yRope - ty * ampScale, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
        } else {
            const tree = getTree();
            for (let i = 0; i <= N; i++) {
                const xm = (i / N) * L_ROPE;
                const val = Kit.evalEventTree(tree, xm, state.t);
                if (!tree.hasInterface || xm <= tree.xj) pts1.push({ x: xOf(xm), y: yRope - val.total * ampScale });
                else pts2.push({ x: xOf(xm), y: yRope - val.total * ampScale });
                incPts.push({ x: xOf(xm), y: yDecomp - val.inc * ampScale * 0.85 });
                refPts.push({ x: xOf(xm), y: yDecomp - val.ref * ampScale * 0.85 });
                if (tree.hasInterface && xm >= tree.xj) trPts.push({ x: xOf(xm), y: yDecomp - val.tr * ampScale * 0.85 });
            }
            drawRopeCurve(ctx, pts1, '#1d4ed8', realistic ? 3.8 : 2.6, realistic, false);
            if (tree.hasInterface) {
                drawRopeCurve(ctx, pts2, '#0f766e', realistic ? 7.2 : 3.2, realistic, false);
                ctx.save(); ctx.strokeStyle = '#64748b'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2;
                ctx.beginPath(); ctx.moveTo(xOf(tree.xj), yRope - 78); ctx.lineTo(xOf(tree.xj), state.showDecomp ? yDecomp + 56 : yRope + 66); ctx.stroke(); ctx.restore();
            }
            const leftType = state.ends.startsWith('free') ? 'free' : 'fixed';
            const rightType = state.ends.endsWith('free') ? 'free' : 'fixed';
            drawEndpoint(ctx, xOf(0), yRope, pts1[0].y, leftType, realistic);
            drawEndpoint(ctx, xOf(L_ROPE), yRope, (pts2.length ? pts2 : pts1)[(pts2.length ? pts2 : pts1).length - 1].y, rightType, realistic);
        }

        if (state.showDecomp) {
            drawRopeCurve(ctx, incPts, '#2563eb', 2.0, false, true);
            drawRopeCurve(ctx, refPts, '#dc2626', 2.2, false, false);
            if (trPts.length) drawRopeCurve(ctx, trPts, '#0f766e', 2.2, false, false);
        }
    }

    let lastTS = 0;
    function animate(ts) {
        requestAnimationFrame(animate);
        const dt = lastTS ? Math.min(0.05, (ts - lastTS) / 1000) : 0;
        lastTS = ts;
        if (state.running && dt > 0) {
            const tMax = tMaxForMode();
            state.t += dt * (state.slowMo ? 0.25 : 1.0);
            if (state.t >= tMax) { state.t = 0; }
            $('swTimeSlider').value = state.t;
            $('swTimeLabel').textContent = `${state.t.toFixed(2)} s`;
        }
        updateCards();
        drawScene();
    }

    ctrlPanel.querySelectorAll('.sw-grid-3 button').forEach(b => b.addEventListener('click', () => {
        state.mode = b.dataset.mode; state.t = 0; state.running = false; syncUI();
    }));
    ctrlPanel.querySelectorAll('.sw-grid-2 button').forEach(b => b.addEventListener('click', () => {
        state.view = b.dataset.view; syncUI();
    }));
    $('swEndSel').addEventListener('change', e => { state.endType = e.target.value; syncUI(); });
    $('swShapeSel').addEventListener('change', e => { state.shape = e.target.value; state.t = 0; state.running = false; syncUI(); });
    $('swMultiEndsSel').addEventListener('change', e => { state.ends = e.target.value; syncUI(); });
    $('swMultiMediaSel').addEventListener('change', e => { state.mediaType = e.target.value; syncUI(); });
    $('swMu1Slider').addEventListener('input', e => { state.mu1 = parseFloat(e.target.value); syncUI(); });
    $('swMu2Slider').addEventListener('input', e => { state.mu2 = parseFloat(e.target.value); syncUI(); });
    $('swFSlider').addEventListener('input', e => { state.f = parseFloat(e.target.value); syncUI(); });
    $('swDecompBtn').addEventListener('click', () => { state.showDecomp = !state.showDecomp; syncUI(); });
    $('swSlowBtn').addEventListener('click', () => { state.slowMo = !state.slowMo; syncUI(); });
    $('swTimeSlider').addEventListener('input', e => { state.running = false; state.t = parseFloat(e.target.value); syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { mode: 'interface', view: 'realistic', t: 0, running: false }); syncUI(); });

    syncUI();
    updateCards();
    drawScene();
    requestAnimationFrame(animate);
})();
