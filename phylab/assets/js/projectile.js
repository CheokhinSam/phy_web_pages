/**
 * ⚾ 拋體運動（平拋與斜拋）— 純 2D 日間實景互動模擬（lab-shell）
 *
 * 共用 window.ProjectileKit 純物理模組，為純 2D Canvas 實作。
 */
(function () {
    'use strict';

    const PK = window.ProjectileKit;
    if (!PK) return;

    const qs = new URLSearchParams(location.search);
    const initMode = qs.get('mode') === 'horizontal' ? 'horizontal' : 'oblique';

    const DEFAULTS = {
        oblique: { v0: 25, angleDeg: 45, h0: 0, dt: 0.40 },
        horizontal: { v0: 15, angleDeg: 0, h0: 20, dt: 0.25 },
    };

    const state = {
        mode: initMode,
        v0: DEFAULTS[initMode].v0,
        angleDeg: DEFAULTS[initMode].angleDeg,
        h0: DEFAULTS[initMode].h0,
        dt: DEFAULTS[initMode].dt,
        showVectors: true,
        showStrobe: true,
        showTwin: true,
        keepTrails: true,
        slowMo: false,
        running: false,
        simTime: 0,
        trails: [], // 最多 3 條 { mode, v0, angleDeg, h0, range, apexY, color }
    };

    const TRAIL_COLORS = ['#64748b', '#0f766e', '#d97706'];
    const BALL_R = 9;
    const TWIN_R = 7.5;

    const FORMULAS = {
        horizontal: '\\begin{aligned} x &= v_0 t, \\quad y = h_0 - \\tfrac{1}{2}gt^2 \\\\ T &= \\sqrt{\\tfrac{2h_0}{g}}, \\quad R = v_0 T \\end{aligned}',
        oblique: '\\begin{aligned} x &= v_0\\cos\\theta \\cdot t \\\\ y &= h_0 + v_0\\sin\\theta\\cdot t - \\tfrac{1}{2}gt^2 \\end{aligned}',
    };

    function curAngle() { return state.mode === 'horizontal' ? 0 : state.angleDeg; }
    function curH0() { return state.mode === 'horizontal' ? Math.max(5, state.h0) : state.h0; }
    function curFlight() { return PK.flightTime(state.v0, curAngle(), curH0()); }
    function curState() { return PK.stateAt(state.v0, curAngle(), curH0(), state.simTime); }

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .pj-mode-row { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; border-radius: 5px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .pj-mode-row button { appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 8px 6px; border-radius: 4px; font-family: inherit; font-weight: 700; font-size: 0.78rem; transition: .15s; white-space: nowrap; }
      .pj-mode-row button.on { background: #1e3a5f; color: #fff; }
      .pj-chips { display: flex; flex-direction: column; gap: 5px; }
      .pj-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; width: 100%; border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 4px; padding: 6px 10px; font-family: inherit; font-size: 0.79rem; font-weight: 600; text-align: left; }
      .pj-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .pj-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .pj-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .pj-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }
      .pj-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; }
      .pj-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #fff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; }
      .pj-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 4px; margin-top: 8px; overflow-x: auto; text-align: center; }
      .pj-disabled { opacity: 0.45; pointer-events: none; }

      .ls-stage { background: #e8f1f8 !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; background: #e8f1f8 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; display: flex !important; flex-direction: column !important; }

      #pjGraphsWrap { position: relative; flex: 0 0 215px; width: 100%; background: #ffffff; border-bottom: 1px solid #cbd5e1; overflow: hidden; box-sizing: border-box; }
      #pjGraphs { display: block; width: 100%; height: 100%; cursor: ew-resize; touch-action: none; }
      #pjCanvasWrap { position: relative; flex: 1 1 auto; width: 100%; min-height: 280px; overflow: hidden; background: #dbeafe; }
      #pjCanvas { display: block; width: 100%; height: 100%; }

      .pj-badge { position: absolute; top: 12px; left: 12px; z-index: 4; display: inline-flex; align-items: center; gap: 8px; padding: 5px 12px; border-radius: 999px; background: rgba(255, 255, 255, 0.9); border: 1px solid rgba(15, 23, 42, 0.14); box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08); backdrop-filter: blur(8px); font-family: "Noto Sans TC", sans-serif; font-size: 11.5px; font-weight: 700; color: #0f172a; pointer-events: none; max-width: calc(100% - 24px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .pj-legend { position: absolute; top: 12px; right: 12px; z-index: 3; display: flex; flex-wrap: wrap; gap: 8px; padding: 5px 10px; border-radius: 999px; background: rgba(255, 255, 255, 0.86); border: 1px solid rgba(15, 23, 42, 0.12); box-shadow: 0 2px 6px rgba(15, 23, 42, 0.05); font-size: 11px; font-weight: 600; color: #334155; pointer-events: none; }
      .pj-legend span { display: inline-flex; align-items: center; gap: 4px; }
      .pj-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }

      .pj-scrub { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; padding: 8px 14px; background: #f8fafc; border-top: 1px solid #cbd5e1; font-size: 12px; color: #334155; box-sizing: border-box; width: 100%; }
      .pj-scrub label { font-weight: 700; white-space: nowrap; color: #1e3a5f; }
      .pj-scrub input[type="range"] { flex: 1 1 auto; min-width: 0; accent-color: #0f766e; cursor: pointer; }
      .pj-scrub .pj-tval { font-family: ui-monospace, SFMono-Regular, monospace; font-weight: 700; color: #0f172a; white-space: nowrap; min-width: 88px; text-align: right; }

      @media (max-width: 720px) {
        #pjGraphsWrap { flex: 0 0 165px; }
        #pjCanvasWrap { flex: 0 0 250px; min-height: 250px; }
        .pj-legend { display: none; }
        .pj-badge { font-size: 10.5px; padding: 4px 10px; }
        .pj-scrub { padding: 8px 10px; gap: 8px; }
        .pj-scrub .pj-tval { min-width: 76px; font-size: 11px; }
      }
    `;
    document.head.appendChild(styleEl);

    const ctrlPanel = document.getElementById('controlPanel');
    const stageWrapper = document.querySelector('.ls-stage .canvas-wrapper');
    const cardsGrid = document.getElementById('dataCardsGrid');
    if (!ctrlPanel || !stageWrapper || !cardsGrid) return;

    ctrlPanel.innerHTML = `
      <div class="control-box">
        <label><span>拋射模式</span></label>
        <div class="pj-mode-row" role="tablist">
          <button type="button" data-mode="horizontal" role="tab">平拋 (θ=0°)</button>
          <button type="button" data-mode="oblique" role="tab">斜拋 (自訂 θ)</button>
        </div>
      </div>
      <div class="control-box">
        <label for="v0Slider"><span>初速度 <i>v</i>₀</span><span class="val"><span id="v0Val"></span> m/s</span></label>
        <input type="range" id="v0Slider" min="5" max="40" step="1" value="${state.v0}">
      </div>
      <div class="control-box" id="angleBox">
        <label for="angleSlider"><span>發射角度 <i>θ</i></span><span class="val"><span id="angleVal"></span>°</span></label>
        <input type="range" id="angleSlider" min="0" max="90" step="1" value="${state.angleDeg}">
      </div>
      <div class="control-box">
        <label for="h0Slider"><span>初始高度 <i>h</i>₀</span><span class="val"><span id="h0Val"></span> m</span></label>
        <input type="range" id="h0Slider" min="0" max="40" step="1" value="${state.h0}">
      </div>
      <div class="control-box">
        <label for="dtSlider"><span>閃光間隔 Δ<i>t</i></span><span class="val"><span id="dtVal"></span> s</span></label>
        <input type="range" id="dtSlider" min="0.1" max="0.8" step="0.05" value="${state.dt}">
      </div>
      <div class="control-box pj-chips">
        <button type="button" id="vecBtn" class="pj-chip on"><span class="box"></span>速度向量 (v / vₓ / vᵧ)</button>
        <button type="button" id="strobeBtn" class="pj-chip on"><span class="box"></span>等時距閃光點</button>
        <button type="button" id="twinBtn" class="pj-chip on"><span class="box"></span>對照球與運動分解</button>
        <button type="button" id="trailBtn" class="pj-chip on"><span class="box"></span>保留前次軌跡</button>
        <button type="button" id="slowMoBtn" class="pj-chip"><span class="box"></span>0.5× 慢動作</button>
      </div>
      <div class="pj-formula" id="pjFormula"></div>
      <div class="control-box" style="margin-top:10px;">
        <button type="button" id="startBtn" class="pj-btn-pri">開始發射</button>
        <button type="button" id="resetBtn" class="pj-btn-sec">重設</button>
      </div>
    `;

    stageWrapper.innerHTML = `
      <div id="pjGraphsWrap">
        <canvas id="pjGraphs"></canvas>
      </div>
      <div id="pjCanvasWrap">
        <canvas id="pjCanvas"></canvas>
        <div class="pj-badge" id="pjBadge">斜拋 · t = 0.00 s</div>
        <div class="pj-legend">
          <span><i class="pj-dot" style="background:#dc2626"></i>合速度 v</span>
          <span><i class="pj-dot" style="background:#059669"></i>vₓ</span>
          <span><i class="pj-dot" style="background:#7c3aed"></i>vᵧ</span>
          <span><i class="pj-dot" style="background:#f97316"></i>閃光點</span>
        </div>
      </div>
      <div class="pj-scrub">
        <label for="timeSlider">時間軸 t</label>
        <input type="range" id="timeSlider" min="0" max="1" step="0.001" value="0">
        <span class="pj-tval" id="timeVal">0.00 / 0.00 s</span>
      </div>
    `;

    cardsGrid.innerHTML = `
      <div class="data-card highlight"><span class="card-label">水平位移 <i>x</i></span><div class="card-num-wrapper"><span class="card-num" id="cardX">0.00</span><span class="card-unit">m</span></div></div>
      <div class="data-card highlight"><span class="card-label">目前高度 <i>y</i></span><div class="card-num-wrapper"><span class="card-num" id="cardY">0.00</span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">水平速度 <i>v</i>ₓ</span><div class="card-num-wrapper"><span class="card-num" id="cardVx">0.00</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card"><span class="card-label">豎直速度 <i>v</i>ᵧ</span><div class="card-num-wrapper"><span class="card-num" id="cardVy">0.00</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card"><span class="card-label">總飛行時間 <i>T</i></span><div class="card-num-wrapper"><span class="card-num" id="cardT">0.00</span><span class="card-unit">s</span></div></div>
      <div class="data-card"><span class="card-label">水平射程 <i>R</i></span><div class="card-num-wrapper"><span class="card-num" id="cardR">0.00</span><span class="card-unit">m</span></div></div>
    `;

    const $ = (id) => document.getElementById(id);
    const canvas = $('pjCanvas');
    const ctx = canvas.getContext('2d');
    const wrap = $('pjCanvasWrap');
    const gCanvas = $('pjGraphs');
    const gCtx = gCanvas.getContext('2d');
    const gWrap = $('pjGraphsWrap');
    let graphRects = [];

    function pushTrailSnapshot() {
        if (!state.keepTrails) return;
        const ang = curAngle();
        const h0 = curH0();
        const T = PK.flightTime(state.v0, ang, h0);
        if (T <= 0.05) return;
        const dup = state.trails.some(function (tr) {
            return tr.mode === state.mode &&
                Math.abs(tr.v0 - state.v0) < 0.01 &&
                Math.abs(tr.angleDeg - ang) < 0.01 &&
                Math.abs(tr.h0 - h0) < 0.01;
        });
        if (dup) return;
        state.trails.push({
            mode: state.mode,
            v0: state.v0,
            angleDeg: ang,
            h0: h0,
            T: T,
            range: PK.landingDistance(state.v0, ang, h0),
            apexY: PK.apexHeight(state.v0, ang, h0),
        });
        if (state.trails.length > 3) {
            state.trails.shift();
        }
    }

    function syncUI() {
        ctrlPanel.querySelectorAll('.pj-mode-row button').forEach(function (btn) {
            btn.classList.toggle('on', btn.dataset.mode === state.mode);
        });
        const isH = state.mode === 'horizontal';
        $('angleBox').classList.toggle('pj-disabled', isH);
        $('h0Slider').min = isH ? '5' : '0';
        if (isH && state.h0 < 5) state.h0 = 5;

        $('v0Slider').value = state.v0;
        $('v0Val').textContent = state.v0.toFixed(0);
        $('angleSlider').value = curAngle();
        $('angleVal').textContent = curAngle().toFixed(0);
        $('h0Slider').value = curH0();
        $('h0Val').textContent = curH0().toFixed(0);
        $('dtSlider').value = state.dt;
        $('dtVal').textContent = state.dt.toFixed(2);

        $('vecBtn').classList.toggle('on', state.showVectors);
        $('strobeBtn').classList.toggle('on', state.showStrobe);
        $('twinBtn').classList.toggle('on', state.showTwin);
        $('trailBtn').classList.toggle('on', state.keepTrails);
        $('slowMoBtn').classList.toggle('on', state.slowMo);

        const T = curFlight();
        const atEnd = T > 0 && state.simTime >= T - 1e-4;
        $('startBtn').textContent = state.running ? '暫停' : (atEnd ? '重新發射' : (state.simTime > 1e-4 ? '繼續飛行' : '開始發射'));

        const fEl = $('pjFormula');
        if (fEl) {
            const tex = FORMULAS[state.mode];
            fEl.innerHTML = (window.katex && window.katex.renderToString)
                ? window.katex.renderToString(tex, { throwOnError: false, displayMode: true })
                : (isH ? 'x = v₀t,  y = h₀ - ½gt²' : 'x = v₀cosθ·t,  y = h₀ + v₀sinθ·t - ½gt²');
        }
    }

    function updateCardsAndBadge() {
        const s = curState();
        $('cardX').textContent = s.x.toFixed(2);
        $('cardY').textContent = s.y.toFixed(2);
        $('cardVx').textContent = s.vx.toFixed(2);
        $('cardVy').textContent = s.vy.toFixed(2);
        $('cardT').textContent = s.T.toFixed(2);
        $('cardR').textContent = s.range.toFixed(2);

        const slider = $('timeSlider');
        const ratio = s.T > 0 ? Math.max(0, Math.min(1, s.t / s.T)) : 0;
        if (document.activeElement !== slider) {
            slider.value = ratio.toFixed(4);
        }
        $('timeVal').textContent = s.t.toFixed(2) + ' / ' + s.T.toFixed(2) + ' s';

        const modeName = state.mode === 'horizontal' ? '平拋' : ('斜拋 ' + curAngle() + '°');
        $('pjBadge').textContent =
            modeName + ' · t = ' + s.t.toFixed(2) + ' s · v = ' + s.speed.toFixed(1) + ' m/s · yₘₐₓ = ' + s.apexY.toFixed(1) + ' m';
    }

    function resizeCanvas() {
        const rect = wrap.getBoundingClientRect();
        const w = Math.max(200, Math.round(rect.width));
        const h = Math.max(220, Math.round(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
            canvas.width = w * dpr;
            canvas.height = h * dpr;
        }
        return { w: w, h: h, dpr: dpr };
    }

    function drawGraphs() {
        const rect = gWrap.getBoundingClientRect();
        const W = Math.max(200, Math.round(rect.width));
        const H = Math.max(120, Math.round(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (gCanvas.width !== W * dpr || gCanvas.height !== H * dpr) {
            gCanvas.width = W * dpr;
            gCanvas.height = H * dpr;
        }
        gCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const ang = curAngle();
        const h0 = curH0();
        const cur = curState();
        const T = Math.max(0.1, cur.T);
        const rad = (ang * Math.PI) / 180;
        const vx0 = state.v0 * Math.cos(rad);
        const vy0 = state.v0 * Math.sin(rad);
        const vyEnd = vy0 - PK.G * T;

        // 白底乾淨實驗室圖表區
        gCtx.fillStyle = '#ffffff';
        gCtx.fillRect(0, 0, W, H);

        const gap = W < 520 ? 12 : 20;
        const outerX = W < 520 ? 10 : 16;
        const boxW = (W - outerX * 2 - gap) / 2;
        const padTop = W < 520 ? 24 : 28;
        const padBot = W < 520 ? 20 : 24;
        const padL = W < 520 ? 30 : 40;
        const padR = W < 520 ? 8 : 14;
        const plotH = Math.max(50, H - padTop - padBot);
        const plotW = Math.max(50, boxW - padL - padR);

        const p1 = { x: outerX + padL, y: padTop, w: plotW, h: plotH };
        const p2 = { x: outerX + boxW + gap + padL, y: padTop, w: plotW, h: plotH };
        graphRects = [p1, p2];

        function niceRange(lo, hi) {
            const span = Math.max(1e-3, hi - lo);
            const pad = span * 0.14;
            return { lo: lo - pad, hi: hi + pad };
        }

        function drawPanelBg(p, title, sub) {
            gCtx.fillStyle = '#f8fafc';
            gCtx.fillRect(p.x, p.y, p.w, p.h);
            gCtx.strokeStyle = '#cbd5e1';
            gCtx.lineWidth = 1;
            gCtx.strokeRect(p.x, p.y, p.w, p.h);

            // 標題
            gCtx.fillStyle = '#1e3a5f';
            gCtx.font = '700 ' + (W < 520 ? '10.5px' : '11.5px') + ' "Noto Sans TC", sans-serif';
            gCtx.textAlign = 'left';
            gCtx.textBaseline = 'bottom';
            gCtx.fillText(title, p.x, p.y - 6);

            if (sub && W >= 520) {
                gCtx.fillStyle = '#64748b';
                gCtx.font = '600 10px "Noto Sans TC", sans-serif';
                gCtx.textAlign = 'right';
                gCtx.fillText(sub, p.x + p.w, p.y - 6);
            }

            // 垂直時間格線（4 等分）
            gCtx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
            gCtx.lineWidth = 1;
            for (let i = 1; i < 4; i++) {
                const gx = p.x + (p.w * i) / 4;
                gCtx.beginPath();
                gCtx.moveTo(gx, p.y);
                gCtx.lineTo(gx, p.y + p.h);
                gCtx.stroke();
            }
            // 時間軸標籤
            gCtx.fillStyle = '#64748b';
            gCtx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
            gCtx.textAlign = 'center';
            gCtx.textBaseline = 'top';
            gCtx.fillText('0', p.x, p.y + p.h + 4);
            gCtx.fillText((T * 0.5).toFixed(1) + 's', p.x + p.w * 0.5, p.y + p.h + 4);
            gCtx.textAlign = 'right';
            gCtx.fillText(T.toFixed(1) + 's', p.x + p.w, p.y + p.h + 4);
        }

        function drawCursor(p) {
            const cx = p.x + (cur.t / T) * p.w;
            gCtx.save();
            gCtx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
            gCtx.lineWidth = 1.2;
            gCtx.setLineDash([3, 3]);
            gCtx.beginPath();
            gCtx.moveTo(cx, p.y);
            gCtx.lineTo(cx, p.y + p.h);
            gCtx.stroke();
            gCtx.restore();
            return cx;
        }

        // --- 左圖：速度–時間 vx(t), vy(t) ---
        const vMin = Math.min(0, vx0, vy0, vyEnd);
        const vMax = Math.max(0, vx0, vy0, vyEnd, 2);
        const vr = niceRange(vMin, vMax);
        const vToY = function (v) { return p1.y + p1.h - ((v - vr.lo) / (vr.hi - vr.lo)) * p1.h; };

        drawPanelBg(p1, '速度–時間圖 v–t (m/s)', '拖曳圖表跳轉 t');

        // 零線
        const vZeroY = vToY(0);
        gCtx.strokeStyle = '#94a3b8';
        gCtx.lineWidth = 1;
        gCtx.beginPath();
        gCtx.moveTo(p1.x, vZeroY);
        gCtx.lineTo(p1.x + p1.w, vZeroY);
        gCtx.stroke();

        // 縱軸上下刻度文字
        gCtx.fillStyle = '#475569';
        gCtx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
        gCtx.textAlign = 'right';
        gCtx.textBaseline = 'middle';
        gCtx.fillText(Math.round(vMax), p1.x - 5, vToY(vMax));
        gCtx.fillText('0', p1.x - 5, vZeroY);
        if (vMin < -1) gCtx.fillText(Math.round(vMin), p1.x - 5, vToY(vMin));

        // vx 水平綠線
        gCtx.strokeStyle = '#059669';
        gCtx.lineWidth = 2.2;
        gCtx.beginPath();
        gCtx.moveTo(p1.x, vToY(vx0));
        gCtx.lineTo(p1.x + p1.w, vToY(vx0));
        gCtx.stroke();

        // vy 斜直紫線
        gCtx.strokeStyle = '#7c3aed';
        gCtx.lineWidth = 2.2;
        gCtx.beginPath();
        gCtx.moveTo(p1.x, vToY(vy0));
        gCtx.lineTo(p1.x + p1.w, vToY(vyEnd));
        gCtx.stroke();

        // 最高點 vy = 0 標記
        if (cur.apexT > 0.02 && cur.apexT < T - 0.02) {
            const ax = p1.x + (cur.apexT / T) * p1.w;
            gCtx.fillStyle = '#7c3aed';
            gCtx.beginPath();
            gCtx.arc(ax, vZeroY, 3.2, 0, Math.PI * 2);
            gCtx.fill();
            gCtx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
            gCtx.textAlign = 'center';
            gCtx.textBaseline = 'bottom';
            gCtx.fillText('vy=0', ax, vZeroY - 4);
        }

        // 圖內短圖例
        gCtx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
        gCtx.textAlign = 'left';
        gCtx.textBaseline = 'top';
        gCtx.fillStyle = '#059669';
        gCtx.fillText('vx', p1.x + 6, p1.y + 5);
        gCtx.fillStyle = '#7c3aed';
        gCtx.fillText('vy', p1.x + 24, p1.y + 5);

        const c1x = drawCursor(p1);
        gCtx.fillStyle = '#059669';
        gCtx.beginPath(); gCtx.arc(c1x, vToY(cur.vx), 3.8, 0, Math.PI * 2); gCtx.fill();
        gCtx.fillStyle = '#7c3aed';
        gCtx.beginPath(); gCtx.arc(c1x, vToY(cur.vy), 3.8, 0, Math.PI * 2); gCtx.fill();

        // --- 右圖：高度–時間 y(t) ---
        const yMax = Math.max(4, cur.apexY);
        const yr = { lo: 0, hi: yMax * 1.16 };
        const yToPx = function (y) { return p2.y + p2.h - ((y - yr.lo) / (yr.hi - yr.lo)) * p2.h; };

        drawPanelBg(p2, '高度–時間圖 y–t (m)', '與下方軌跡同步');

        // 縱軸刻度
        gCtx.fillStyle = '#475569';
        gCtx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
        gCtx.textAlign = 'right';
        gCtx.textBaseline = 'middle';
        gCtx.fillText(yMax.toFixed(0), p2.x - 5, yToPx(yMax));
        gCtx.fillText('0', p2.x - 5, yToPx(0));

        // 虛線水平參考（最高高度）
        gCtx.save();
        gCtx.strokeStyle = 'rgba(15, 118, 110, 0.28)';
        gCtx.setLineDash([3, 3]);
        gCtx.beginPath();
        gCtx.moveTo(p2.x, yToPx(yMax));
        gCtx.lineTo(p2.x + p2.w, yToPx(yMax));
        gCtx.stroke();
        gCtx.restore();

        // 完整拋物線 y(t)
        const pts = PK.sampleTrajectory(state.v0, ang, h0, cur.T, 80);
        gCtx.strokeStyle = 'rgba(2, 132, 199, 0.35)';
        gCtx.lineWidth = 2;
        gCtx.setLineDash([4, 4]);
        gCtx.beginPath();
        for (let i = 0; i < pts.length; i++) {
            const px = p2.x + (pts[i].t / T) * p2.w;
            const py = yToPx(pts[i].y);
            if (i === 0) gCtx.moveTo(px, py);
            else gCtx.lineTo(px, py);
        }
        gCtx.stroke();
        gCtx.setLineDash([]);

        // 已走過實線
        if (cur.t > 1e-4) {
            const flow = PK.sampleTrajectory(state.v0, ang, h0, cur.t, 60);
            gCtx.strokeStyle = '#0284c7';
            gCtx.lineWidth = 2.4;
            gCtx.beginPath();
            for (let i = 0; i < flow.length; i++) {
                const px = p2.x + (flow[i].t / T) * p2.w;
                const py = yToPx(flow[i].y);
                if (i === 0) gCtx.moveTo(px, py);
                else gCtx.lineTo(px, py);
            }
            gCtx.stroke();
        }

        // 同步橙色閃光點
        if (state.showStrobe) {
            const dots = PK.strobeDots(state.v0, ang, h0, state.dt);
            for (let i = 0; i < dots.length; i++) {
                const d = dots[i];
                const dx = p2.x + (d.t / T) * p2.w;
                const dy = yToPx(d.y);
                gCtx.fillStyle = (cur.t <= 1e-4 || d.t <= cur.t + 1e-6) ? '#f97316' : 'rgba(249,115,22,0.35)';
                gCtx.beginPath();
                gCtx.arc(dx, dy, 3, 0, Math.PI * 2);
                gCtx.fill();
            }
        }

        const c2x = drawCursor(p2);
        gCtx.fillStyle = '#dc2626';
        gCtx.strokeStyle = '#fff';
        gCtx.lineWidth = 1.4;
        gCtx.beginPath();
        gCtx.arc(c2x, yToPx(cur.y), 4.5, 0, Math.PI * 2);
        gCtx.fill();
        gCtx.stroke();
    }

    function drawArrow(x1, y1, x2, y2, color, width) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        if (len < 3) return;
        const ux = dx / len;
        const uy = dy / len;
        const head = Math.min(10, Math.max(6, len * 0.3));

        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2 - ux * (head * 0.6), y2 - uy * (head * 0.6));
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - ux * head - uy * (head * 0.48), y2 - uy * head + ux * (head * 0.48));
        ctx.lineTo(x2 - ux * head + uy * (head * 0.48), y2 - uy * head - ux * (head * 0.48));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function drawCloud(cx, cy, sc) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.beginPath();
        ctx.arc(cx, cy, 18 * sc, 0, Math.PI * 2);
        ctx.arc(cx + 18 * sc, cy - 6 * sc, 22 * sc, 0, Math.PI * 2);
        ctx.arc(cx + 40 * sc, cy, 17 * sc, 0, Math.PI * 2);
        ctx.arc(cx + 22 * sc, cy + 6 * sc, 16 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function drawPillLabel(text, x, y, w, h, color, bg) {
        ctx.save();
        ctx.fillStyle = bg || 'rgba(255,255,255,0.92)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.1;
        const r = 4;
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
        ctx.restore();
    }

    function drawScene() {
        drawGraphs();
        const size = resizeCanvas();
        const W = size.w;
        const H = size.h;
        ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);

        const ang = curAngle();
        const h0 = curH0();
        const cur = curState();

        // 若開啟保留歷史軌跡，視野涵蓋目前與所有歷史彈道
        let maxRange = cur.range;
        let maxApex = cur.apexY;
        if (state.keepTrails) {
            for (let i = 0; i < state.trails.length; i++) {
                maxRange = Math.max(maxRange, state.trails[i].range);
                maxApex = Math.max(maxApex, state.trails[i].apexY);
            }
        }
        // 留給 θ = 90° 或極短射程的合理最小範圍
        maxRange = Math.max(maxRange, 10);
        maxApex = Math.max(maxApex, 8);

        const view = PK.fitView(W, H, maxRange, maxApex, {
            padLeft: Math.max(56, Math.min(86, W * 0.11)),
            padRight: Math.max(40, Math.min(72, W * 0.08)),
            padTop: 38,
            padBottom: 56,
        });
        const gY = view.groundY;
        const step = PK.gridStepFor(view.pxPerM);

        // 1. 天空漸層
        const sky = ctx.createLinearGradient(0, 0, 0, gY);
        sky.addColorStop(0, '#c8e1f8');
        sky.addColorStop(0.55, '#e8f3fd');
        sky.addColorStop(1, '#f8fbff');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, gY);

        // 淡白雲
        drawCloud(W * 0.22, Math.max(58, gY * 0.22), Math.min(1, W / 800));
        drawCloud(W * 0.68, Math.max(52, gY * 0.17), Math.min(0.9, W / 850));

        // 遠山輪廓
        ctx.fillStyle = '#d3e4f0';
        ctx.beginPath();
        ctx.moveTo(0, gY);
        ctx.quadraticCurveTo(W * 0.16, gY - 58, W * 0.34, gY - 26);
        ctx.quadraticCurveTo(W * 0.56, gY - 78, W * 0.78, gY - 34);
        ctx.quadraticCurveTo(W * 0.92, gY - 62, W, gY - 20);
        ctx.lineTo(W, gY);
        ctx.closePath();
        ctx.fill();

        // 2. 網格線（淡色測距背景）
        ctx.save();
        ctx.strokeStyle = 'rgba(30, 58, 95, 0.08)';
        ctx.lineWidth = 1;
        const maxGridX = Math.ceil((W - view.originX) / view.pxPerM / step.major) * step.major;
        for (let xm = 0; xm <= maxGridX; xm += step.major) {
            const px = view.toPx(xm, 0).x;
            ctx.beginPath();
            ctx.moveTo(px, 0);
            ctx.lineTo(px, gY);
            ctx.stroke();
        }
        const maxGridY = Math.ceil(gY / view.pxPerM / step.major) * step.major;
        for (let ym = step.major; ym <= maxGridY; ym += step.major) {
            const py = view.toPx(0, ym).y;
            ctx.beginPath();
            ctx.moveTo(view.originX, py);
            ctx.lineTo(W, py);
            ctx.stroke();
        }
        ctx.restore();

        // 3. 地面草坪與土層
        const grass = ctx.createLinearGradient(0, gY, 0, gY + 14);
        grass.addColorStop(0, '#4d9b58');
        grass.addColorStop(1, '#3b7f45');
        ctx.fillStyle = grass;
        ctx.fillRect(0, gY, W, 14);

        const soil = ctx.createLinearGradient(0, gY + 14, 0, H);
        soil.addColorStop(0, '#8d6e53');
        soil.addColorStop(1, '#6d533d');
        ctx.fillStyle = soil;
        ctx.fillRect(0, gY + 14, W, H - gY - 14);

        // 地表白線
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, gY);
        ctx.lineTo(W, gY);
        ctx.stroke();

        // 4. 水平 x 尺與高度 y 尺
        ctx.save();
        ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
        // x 尺
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (let xm = 0; xm <= maxGridX; xm += step.minor) {
            const px = view.toPx(xm, 0).x;
            if (px > W - 8) break;
            const isMajor = (xm % step.major === 0);
            ctx.lineWidth = isMajor ? 1.4 : 0.9;
            ctx.beginPath();
            ctx.moveTo(px, gY);
            ctx.lineTo(px, gY + (isMajor ? 10 : 5));
            ctx.stroke();
            if (isMajor) {
                ctx.fillText(xm + (xm === 0 ? 'm' : ''), px, gY + 14);
            }
        }
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.font = '700 11px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('水平距離 x (m)', W - 12, H - 22);

        // y 尺（原點左側）
        ctx.strokeStyle = '#334155';
        ctx.fillStyle = '#1e293b';
        ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const axisX = view.originX;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(axisX, gY);
        ctx.lineTo(axisX, Math.max(12, gY - maxGridY * view.pxPerM));
        ctx.stroke();

        for (let ym = step.minor; ym <= maxGridY; ym += step.minor) {
            const py = view.toPx(0, ym).y;
            if (py < 24) break;
            const isMajor = (ym % step.major === 0);
            ctx.beginPath();
            ctx.moveTo(axisX - (isMajor ? 7 : 3.5), py);
            ctx.lineTo(axisX, py);
            ctx.stroke();
            if (isMajor) {
                ctx.fillText(ym + 'm', axisX - 10, py);
            }
        }
        ctx.restore();

        // 5. 保留的前次軌跡（淡色虛線對照）
        if (state.keepTrails && state.trails.length > 0) {
            for (let i = 0; i < state.trails.length; i++) {
                const tr = state.trails[i];
                const col = TRAIL_COLORS[i % TRAIL_COLORS.length];
                const pts = PK.sampleTrajectory(tr.v0, tr.angleDeg, tr.h0, tr.T, 72);
                ctx.save();
                ctx.strokeStyle = col;
                ctx.globalAlpha = 0.52;
                ctx.lineWidth = 1.8;
                ctx.setLineDash([5, 5]);
                ctx.beginPath();
                for (let j = 0; j < pts.length; j++) {
                    const p = view.toPx(pts[j].x, pts[j].y);
                    if (j === 0) ctx.moveTo(p.x, p.y);
                    else ctx.lineTo(p.x, p.y);
                }
                ctx.stroke();
                ctx.setLineDash([]);
                const mid = pts[Math.floor(pts.length * 0.5)];
                if (mid) {
                    const mp = view.toPx(mid.x, mid.y);
                    ctx.fillStyle = col;
                    ctx.globalAlpha = 0.85;
                    ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
                    ctx.textAlign = 'center';
                    ctx.fillText(tr.angleDeg + '° · ' + tr.v0 + 'm/s', mp.x, Math.max(18, mp.y - 8));
                }
                ctx.restore();
            }
        }

        // 6. 發射裝置（平拋高台 / 斜拋砲管＋可升支架）
        const launchPx = view.toPx(0, h0);
        if (state.mode === 'horizontal') {
            // 木鋼實驗高台
            const platW = 36;
            const platX = launchPx.x - platW;
            ctx.fillStyle = '#475569';
            ctx.fillRect(platX + 6, launchPx.y + 8, 6, gY - (launchPx.y + 8));
            ctx.fillRect(launchPx.x - 10, launchPx.y + 8, 6, gY - (launchPx.y + 8));
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(platX + 9, launchPx.y + 12);
            ctx.lineTo(launchPx.x - 7, gY - 4);
            ctx.stroke();

            // 桌面
            ctx.fillStyle = '#b45309';
            ctx.fillRect(platX - 4, launchPx.y, platW + 6, 9);
            ctx.strokeStyle = '#78350f';
            ctx.lineWidth = 1;
            ctx.strokeRect(platX - 4, launchPx.y, platW + 6, 9);

            // 水平金屬彈射管
            ctx.fillStyle = '#1e3a5f';
            ctx.fillRect(launchPx.x - 22, launchPx.y - 6, 22, 6);
        } else {
            // 斜拋支架（當 h0 > 0）
            if (h0 > 0.2) {
                ctx.fillStyle = '#475569';
                ctx.fillRect(launchPx.x - 4, launchPx.y, 8, gY - launchPx.y);
                ctx.fillStyle = '#334155';
                ctx.fillRect(launchPx.x - 14, launchPx.y - 3, 28, 6);
            }
            // 量角弧
            ctx.save();
            const rad = (ang * Math.PI) / 180;
            ctx.strokeStyle = 'rgba(15, 118, 110, 0.55)';
            ctx.fillStyle = 'rgba(15, 118, 110, 0.12)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(launchPx.x, launchPx.y);
            ctx.arc(launchPx.x, launchPx.y, 28, 0, -rad, true);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();

            // 旋轉發射管
            ctx.save();
            ctx.translate(launchPx.x, launchPx.y);
            ctx.rotate(-rad);
            ctx.fillStyle = '#1e3a5f';
            ctx.fillRect(-8, -5, 32, 10);
            ctx.fillStyle = '#0f766e';
            ctx.fillRect(18, -6, 6, 12);
            ctx.restore();

            // 底座輪軸
            ctx.fillStyle = '#334155';
            ctx.beginPath();
            ctx.arc(launchPx.x, launchPx.y, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#cbd5e1';
            ctx.beginPath();
            ctx.arc(launchPx.x, launchPx.y, 2.5, 0, Math.PI * 2);
            ctx.fill();
        }

        // 7. 完整預測彈道（淡灰虛線）
        const fullPts = PK.sampleTrajectory(state.v0, ang, h0, cur.T, 96);
        ctx.save();
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        for (let i = 0; i < fullPts.length; i++) {
            const p = view.toPx(fullPts[i].x, fullPts[i].y);
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
        ctx.restore();

        // 已飛過軌跡（亮藍實線）
        if (cur.t > 1e-4) {
            const flowPts = PK.sampleTrajectory(state.v0, ang, h0, cur.t, 80);
            ctx.save();
            ctx.strokeStyle = '#0284c7';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            for (let i = 0; i < flowPts.length; i++) {
                const p = view.toPx(flowPts[i].x, flowPts[i].y);
                if (i === 0) ctx.moveTo(p.x, p.y);
                else ctx.lineTo(p.x, p.y);
            }
            ctx.stroke();
            ctx.restore();
        }

        // 8. 最高點標記
        if (cur.apexY > h0 + 0.3 && cur.apexT > 0.02) {
            const ap = view.toPx(cur.vx * cur.apexT, cur.apexY);
            ctx.save();
            ctx.strokeStyle = 'rgba(15, 118, 110, 0.45)';
            ctx.setLineDash([3, 3]);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(ap.x, ap.y);
            ctx.lineTo(ap.x, gY);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = '#0f766e';
            ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
            ctx.textAlign = 'center';
            ctx.fillText('H=' + cur.apexY.toFixed(1) + 'm', ap.x, Math.max(16, ap.y - 10));
            ctx.restore();
        }

        // 9. 等時距閃光點
        if (state.showStrobe && cur.T > 0) {
            const dots = PK.strobeDots(state.v0, ang, h0, state.dt);
            for (let i = 0; i < dots.length; i++) {
                const d = dots[i];
                if (d.t > cur.t + 1e-6 && cur.t > 1e-4) continue;
                const dp = view.toPx(d.x, d.y);
                const dyPx = Math.min(dp.y, gY - 4);
                if (state.showTwin && i > 0) {
                    // 水平投影小刻度
                    ctx.save();
                    ctx.strokeStyle = 'rgba(249, 115, 22, 0.35)';
                    ctx.lineWidth = 1;
                    ctx.setLineDash([2, 3]);
                    ctx.beginPath();
                    ctx.moveTo(dp.x, dyPx);
                    ctx.lineTo(dp.x, gY);
                    ctx.stroke();
                    ctx.restore();
                }
                ctx.save();
                ctx.fillStyle = cur.t > 1e-4 ? '#f97316' : 'rgba(249, 115, 22, 0.55)';
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.arc(dp.x, dyPx, i === 0 ? 4.2 : 5, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            }
        }

        const ballPxRaw = view.toPx(cur.x, cur.y);
        const ballPx = { x: ballPxRaw.x, y: Math.min(ballPxRaw.y, gY - BALL_R) };

        // 10. 對照球與水平虛線連線（呈現運動獨立性）
        if (state.showTwin) {
            const twinX = Math.max(18, view.originX - 24);
            const twinY = Math.min(ballPxRaw.y, gY - TWIN_R);

            ctx.save();
            ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(twinX, twinY);
            ctx.lineTo(ballPx.x, ballPx.y);
            ctx.stroke();

            // 垂直參考軌線
            ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
            ctx.beginPath();
            ctx.moveTo(twinX, Math.min(launchPx.y, gY - 8));
            ctx.lineTo(twinX, gY);
            ctx.stroke();
            ctx.setLineDash([]);

            // 地面水平投影圓點
            ctx.fillStyle = '#059669';
            ctx.beginPath();
            ctx.arc(ballPx.x, gY, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1.2;
            ctx.stroke();

            // 灰色對照球
            const tg = ctx.createRadialGradient(twinX - 2.5, twinY - 2.5, 1, twinX, twinY, TWIN_R);
            tg.addColorStop(0, '#f1f5f9');
            tg.addColorStop(0.6, '#94a3b8');
            tg.addColorStop(1, '#475569');
            ctx.fillStyle = tg;
            ctx.beginPath();
            ctx.arc(twinX, twinY, TWIN_R, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // 11. 地面球影
        const shadowScale = Math.max(0.35, 1 - cur.y / Math.max(18, cur.apexY * 1.3));
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, ' + (0.28 * shadowScale).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(ballPx.x, gY + 1, BALL_R * 1.2 * shadowScale, 3.2 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 12. 拋體主球
        ctx.save();
        const bg = ctx.createRadialGradient(ballPx.x - 3, ballPx.y - 3, 1.2, ballPx.x, ballPx.y, BALL_R);
        bg.addColorStop(0, '#fef08a');
        bg.addColorStop(0.35, '#ef4444');
        bg.addColorStop(1, '#991b1b');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(ballPx.x, ballPx.y, BALL_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(127, 29, 29, 0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();

        // 13. 速度向量箭頭與防重疊標籤
        if (state.showVectors) {
            const arrowScale = Math.max(1.4, Math.min(2.8, Math.min(W, H) / 240));
            const vxEnd = ballPx.x + cur.vx * arrowScale;
            const vyEnd = ballPx.y - cur.vy * arrowScale;

            // 分量輔助矩形虛線
            if (Math.abs(cur.vx) > 0.2 && Math.abs(cur.vy) > 0.2) {
                ctx.save();
                ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
                ctx.lineWidth = 1;
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                ctx.moveTo(vxEnd, ballPx.y);
                ctx.lineTo(vxEnd, vyEnd);
                ctx.lineTo(ballPx.x, vyEnd);
                ctx.stroke();
                ctx.restore();
            }

            if (Math.abs(cur.vx) > 0.15) drawArrow(ballPx.x, ballPx.y, vxEnd, ballPx.y, '#059669', 2.4);
            if (Math.abs(cur.vy) > 0.15) drawArrow(ballPx.x, ballPx.y, ballPx.x, vyEnd, '#7c3aed', 2.4);
            drawArrow(ballPx.x, ballPx.y, vxEnd, vyEnd, '#dc2626', 2.8);

            const vTxt = 'v=' + cur.speed.toFixed(1);
            const vxTxt = 'vx=' + cur.vx.toFixed(1);
            const vyTxt = 'vy=' + cur.vy.toFixed(1);
            const labels = PK.placeVelocityLabels({
                ballX: ballPx.x,
                ballY: ballPx.y,
                vx: cur.vx,
                vy: cur.vy,
                arrowScale: arrowScale,
                width: W,
                groundY: gY,
                boxes: {
                    v: { w: Math.max(48, vTxt.length * 6.8 + 8), h: 18 },
                    vx: { w: Math.max(52, vxTxt.length * 6.6 + 8), h: 18 },
                    vy: { w: Math.max(52, vyTxt.length * 6.6 + 8), h: 18 },
                },
            });
            if (labels.v) drawPillLabel(vTxt, labels.v.x, labels.v.y, labels.v.w, labels.v.h, '#dc2626');
            if (labels.vx && Math.abs(cur.vx) > 0.15) drawPillLabel(vxTxt, labels.vx.x, labels.vx.y, labels.vx.w, labels.vx.h, '#059669');
            if (labels.vy && Math.abs(cur.vy) > 0.15) drawPillLabel(vyTxt, labels.vy.x, labels.vy.y, labels.vy.w, labels.vy.h, '#7c3aed');
        }

        // 14. 落地點射程標記
        if (cur.range > 0.5) {
            const landPx = view.toPx(cur.range, 0);
            if (landPx.x <= W - 6) {
                ctx.save();
                ctx.fillStyle = '#0284c7';
                ctx.beginPath();
                ctx.moveTo(landPx.x, gY - 12);
                ctx.lineTo(landPx.x - 5, gY - 20);
                ctx.lineTo(landPx.x + 5, gY - 20);
                ctx.closePath();
                ctx.fill();
                ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
                ctx.textAlign = 'center';
                ctx.fillText('R=' + cur.range.toFixed(1) + 'm', landPx.x, gY - 24);
                ctx.restore();
            }
        }
    }

    function onParamChange(keepHistory) {
        if (keepHistory && state.simTime > 0.05) {
            pushTrailSnapshot();
        }
        state.running = false;
        state.simTime = 0;
        syncUI();
        updateCardsAndBadge();
        drawScene();
    }

    // 綁定控制事件
    ctrlPanel.querySelectorAll('.pj-mode-row button').forEach(function (btn) {
        btn.addEventListener('click', function () {
            const m = btn.dataset.mode;
            if (m === state.mode) return;
            state.mode = m;
            state.v0 = DEFAULTS[m].v0;
            state.angleDeg = DEFAULTS[m].angleDeg;
            state.h0 = DEFAULTS[m].h0;
            state.dt = DEFAULTS[m].dt;
            state.trails = [];
            onParamChange(false);
        });
    });

    $('v0Slider').addEventListener('input', function (e) {
        state.v0 = parseFloat(e.target.value);
        onParamChange(true);
    });
    $('angleSlider').addEventListener('input', function (e) {
        state.angleDeg = parseFloat(e.target.value);
        onParamChange(true);
    });
    $('h0Slider').addEventListener('input', function (e) {
        state.h0 = parseFloat(e.target.value);
        onParamChange(true);
    });
    $('dtSlider').addEventListener('input', function (e) {
        state.dt = parseFloat(e.target.value);
        syncUI();
        drawScene();
    });

    $('vecBtn').addEventListener('click', function () { state.showVectors = !state.showVectors; syncUI(); drawScene(); });
    $('strobeBtn').addEventListener('click', function () { state.showStrobe = !state.showStrobe; syncUI(); drawScene(); });
    $('twinBtn').addEventListener('click', function () { state.showTwin = !state.showTwin; syncUI(); drawScene(); });
    $('trailBtn').addEventListener('click', function () {
        state.keepTrails = !state.keepTrails;
        if (!state.keepTrails) state.trails = [];
        syncUI();
        drawScene();
    });
    $('slowMoBtn').addEventListener('click', function () { state.slowMo = !state.slowMo; syncUI(); });

    $('startBtn').addEventListener('click', function () {
        const T = curFlight();
        if (!state.running) {
            if (T > 0 && state.simTime >= T - 1e-4) {
                pushTrailSnapshot();
                state.simTime = 0;
            }
            state.running = true;
            lastTs = performance.now();
        } else {
            state.running = false;
        }
        syncUI();
        updateCardsAndBadge();
        drawScene();
    });

    $('resetBtn').addEventListener('click', function () {
        const d = DEFAULTS[state.mode];
        state.v0 = d.v0;
        state.angleDeg = d.angleDeg;
        state.h0 = d.h0;
        state.dt = d.dt;
        state.trails = [];
        state.running = false;
        state.simTime = 0;
        syncUI();
        updateCardsAndBadge();
        drawScene();
    });

    $('timeSlider').addEventListener('input', function (e) {
        state.running = false;
        const T = curFlight();
        state.simTime = T * parseFloat(e.target.value);
        syncUI();
        updateCardsAndBadge();
        drawScene();
    });

    // 點擊或拖曳上方雙圖直接跳轉時間 t
    let draggingGraph = false;
    function scrubGraph(clientX) {
        const rect = gCanvas.getBoundingClientRect();
        const x = clientX - rect.left;
        const T = curFlight();
        if (T <= 0 || graphRects.length === 0) return;
        let target = graphRects[0];
        if (graphRects.length > 1 && x >= graphRects[1].x - 16) {
            target = graphRects[1];
        }
        const ratio = Math.max(0, Math.min(1, (x - target.x) / Math.max(1, target.w)));
        state.running = false;
        state.simTime = T * ratio;
        syncUI();
        updateCardsAndBadge();
        drawScene();
    }
    gCanvas.addEventListener('pointerdown', function (e) {
        draggingGraph = true;
        if (gCanvas.setPointerCapture) gCanvas.setPointerCapture(e.pointerId);
        scrubGraph(e.clientX);
    });
    gCanvas.addEventListener('pointermove', function (e) {
        if (!draggingGraph) return;
        scrubGraph(e.clientX);
    });
    gCanvas.addEventListener('pointerup', function () { draggingGraph = false; });
    gCanvas.addEventListener('pointercancel', function () { draggingGraph = false; });

    let lastTs = performance.now();
    function tick(now) {
        const rawDt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
        lastTs = now;
        if (state.running) {
            const T = curFlight();
            const scale = state.slowMo ? 0.5 : 1.0;
            state.simTime += rawDt * scale;
            if (state.simTime >= T) {
                state.simTime = T;
                state.running = false;
                pushTrailSnapshot();
                syncUI();
            }
            updateCardsAndBadge();
            drawScene();
        }
        requestAnimationFrame(tick);
    }

    if (window.ResizeObserver) {
        const ro = new ResizeObserver(function () { drawScene(); });
        ro.observe(wrap);
        ro.observe(gWrap);
    } else {
        window.addEventListener('resize', drawScene);
    }

    syncUI();
    updateCardsAndBadge();
    drawScene();
    requestAnimationFrame(tick);
})();
