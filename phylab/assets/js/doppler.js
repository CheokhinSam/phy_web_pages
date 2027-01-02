/**
 * 🚑 都卜勒效應與音爆（二合一重製版 · 實體視角 ↔ 示意圖雙模式 · lab-shell）
 *
 * 整合：都卜勒效應 (26) + 音爆與馬赫錐 (33)
 * 全部物理計算來自 window.DopplerKit。
 */
(function () {
    'use strict';

    const Kit = window.DopplerKit;
    if (!Kit) return;

    const qs = new URLSearchParams(location.search);
    const MODES = ['subsonic', 'supersonic'];
    const VIEWS = ['realistic', 'schematic'];

    const DEFAULTS = {
        mode: MODES.includes(qs.get('mode')) ? qs.get('mode') : 'subsonic',
        view: VIEWS.includes(qs.get('view')) ? qs.get('view') : 'realistic',
        mach: 0.45,        // subsonic 0..0.85, supersonic 0.5..2.5
        vo: 0,             // m/s observer speed (subsonic)
        f0: 440,           // Hz
        altitude: 1500,    // m (supersonic)
        showAnnot: true,
        slowMo: false,
        running: false,
        t: 0,
    };
    const state = Object.assign({}, DEFAULTS);

    const FORMULA = '\\begin{aligned} f\' &= f_0\\frac{c \\pm v_o}{c \\mp v_s} \\\\ \\sin\\theta &= \\frac{c}{v_s} = \\frac{1}{M} \\end{aligned}';

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .dp-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; padding: 3px; border-radius: 5px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .dp-grid-2 button { appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 6px 4px; border-radius: 4px; font-family: inherit; font-weight: 700; font-size: 0.72rem; transition: .15s; white-space: nowrap; }
      .dp-grid-2 button.on { background: #1e3a5f; color: #fff; }
      .dp-grid-2.view button.on { background: #0f766e; }
      .dp-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; width: 100%; border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 4px; padding: 6px 9px; font-family: inherit; font-size: 0.76rem; font-weight: 600; text-align: left; }
      .dp-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .dp-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .dp-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .dp-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }
      .dp-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; }
      .dp-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #fff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; }
      .dp-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 7px 4px 10px; margin-top: 6px; overflow: hidden; text-align: center; }
      .dp-formula .katex { font-size: 0.84em !important; }
      .dp-hide { display: none !important; }
      .ls-stage { background: #f1f5f9 !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; background: #f8fafc !important; }
      #dpWrap { position: relative; width: 100%; height: 100%; min-height: 460px; overflow: hidden; }
      #dpCanvas { display: block; width: 100%; height: 100%; }
      .dp-badge { position: absolute; top: 10px; left: 10px; z-index: 4; display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px; border-radius: 999px; background: rgba(255,255,255,0.92); border: 1px solid rgba(15,23,42,0.14); font-size: 11.5px; font-weight: 700; color: #0f172a; pointer-events: none; }
      .dp-badge .dot { width: 8px; height: 8px; border-radius: 50%; background: #0f766e; }
      .dp-badge.schematic .dot { background: #1e3a5f; }
    `;
    document.head.appendChild(styleEl);

    const ctrlPanel = document.getElementById('controlPanel');
    const stageWrapper = document.querySelector('.ls-stage .canvas-wrapper');
    const cardsGrid = document.getElementById('dataCardsGrid');
    if (!ctrlPanel || !stageWrapper || !cardsGrid) return;

    ctrlPanel.innerHTML = `
      <div class="control-box">
        <label><span>實驗模式</span></label>
        <div class="dp-grid-2 mode">
          <button type="button" data-mode="subsonic">都卜勒效應</button>
          <button type="button" data-mode="supersonic">跨音速與音爆</button>
        </div>
      </div>
      <div class="control-box">
        <label><span>顯示風格</span></label>
        <div class="dp-grid-2 view">
          <button type="button" data-view="realistic">實體視角</button>
          <button type="button" data-view="schematic">示意圖</button>
        </div>
      </div>
      <div class="control-box">
        <label for="dpMachSlider"><span>馬赫數 <i>M</i> = <i>v</i><sub>s</sub>/<i>c</i></span><span class="val"><span id="dpMachVal">0.45</span> M</span></label>
        <input type="range" id="dpMachSlider" min="0" max="0.85" step="0.05" value="0.45">
      </div>
      <div class="control-box" id="dpVoBox">
        <label for="dpVoSlider"><span>觀察者速度 <i>v</i><sub>o</sub></span><span class="val"><span id="dpVoVal">0</span> m/s</span></label>
        <input type="range" id="dpVoSlider" min="0" max="60" step="5" value="0">
      </div>
      <div class="control-box" id="dpF0Box">
        <label for="dpF0Slider"><span>波源頻率 <i>f</i>₀</span><span class="val"><span id="dpF0Val">440</span> Hz</span></label>
        <input type="range" id="dpF0Slider" min="200" max="800" step="20" value="440">
      </div>
      <div class="control-box" id="dpAltBox">
        <label for="dpAltSlider"><span>飛行高度 <i>H</i></span><span class="val"><span id="dpAltVal">1500</span> m</span></label>
        <input type="range" id="dpAltSlider" min="500" max="3000" step="100" value="1500">
      </div>
      <div class="control-box" style="display:flex; flex-direction:column; gap:5px;">
        <button type="button" id="dpAnnotBtn" class="dp-chip on"><span class="box"></span>標示波長與馬赫角</button>
        <button type="button" id="dpSlowBtn" class="dp-chip"><span class="box"></span>0.25× 慢動作</button>
      </div>
      <div class="dp-formula" id="dpFormula"></div>
      <div class="control-box" style="margin-top:8px;">
        <button type="button" id="startBtn" class="dp-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="dp-btn-sec">重設</button>
      </div>
    `;

    stageWrapper.innerHTML = `<div id="dpWrap"><canvas id="dpCanvas"></canvas><div class="dp-badge" id="dpBadge"><span class="dot"></span><span id="dpBadgeText">都卜勒效應 · 實體視角</span></div></div>`;

    cardsGrid.innerHTML = `
      <div class="data-card highlight"><span class="card-label">馬赫數 M</span><div class="card-num-wrapper"><span class="card-num" id="dpC1">0.45</span><span class="card-unit">M</span></div></div>
      <div class="data-card"><span class="card-label">波源速率 vₛ</span><div class="card-num-wrapper"><span class="card-num" id="dpC2">154</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card highlight"><span class="card-label" id="dpC3L">前方接收 f前</span><div class="card-num-wrapper"><span class="card-num" id="dpC3">800</span><span class="card-unit" id="dpC3U">Hz</span></div></div>
      <div class="data-card"><span class="card-label" id="dpC4L">後方接收 f後</span><div class="card-num-wrapper"><span class="card-num" id="dpC4">303</span><span class="card-unit" id="dpC4U">Hz</span></div></div>
      <div class="data-card"><span class="card-label">前方波長 λ前</span><div class="card-num-wrapper"><span class="card-num" id="dpC5">0.43</span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">後方波長 λ後</span><div class="card-num-wrapper"><span class="card-num" id="dpC6">1.13</span><span class="card-unit">m</span></div></div>
    `;

    const $ = (id) => document.getElementById(id);

    function syncUI() {
        ctrlPanel.querySelectorAll('.dp-grid-2.mode button').forEach(b => b.classList.toggle('on', b.dataset.mode === state.mode));
        ctrlPanel.querySelectorAll('.dp-grid-2.view button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        const isSup = state.mode === 'supersonic';
        $('dpVoBox').classList.toggle('dp-hide', isSup);
        $('dpF0Box').classList.toggle('dp-hide', isSup);
        $('dpAltBox').classList.toggle('dp-hide', !isSup);

        const sl = $('dpMachSlider');
        if (isSup) { sl.min = 0.5; sl.max = 2.5; if (state.mach < 0.5) state.mach = 1.6; }
        else       { sl.min = 0;   sl.max = 0.85; if (state.mach > 0.85) state.mach = 0.45; }
        sl.value = state.mach; $('dpMachVal').textContent = state.mach.toFixed(2);
        $('dpVoSlider').value = state.vo; $('dpVoVal').textContent = state.vo;
        $('dpF0Slider').value = state.f0; $('dpF0Val').textContent = state.f0;
        $('dpAltSlider').value = state.altitude; $('dpAltVal').textContent = state.altitude;
        $('dpAnnotBtn').classList.toggle('on', state.showAnnot);
        $('dpSlowBtn').classList.toggle('on', state.slowMo);
        $('startBtn').textContent = state.running ? '暫停' : '開始';

        const fEl = $('dpFormula');
        if (fEl) {
            fEl.innerHTML = (window.katex && window.katex.renderToString)
                ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true })
                : 'f′ = f₀(c±v₀)/(c∓vₛ),  sinθ = 1/M';
        }
    }

    function drawAmbulance(ctx, x, y) {
        ctx.save(); ctx.translate(x, y);
        ctx.fillStyle = 'rgba(15,23,42,0.22)';
        ctx.beginPath(); ctx.roundRect(-24, -10, 50, 24, 5); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(-24, -12, 48, 22, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#dc2626'; ctx.fillRect(-16, -3, 18, 4); ctx.fillRect(-9, -8, 4, 14);
        ctx.fillStyle = '#0ea5e9'; ctx.beginPath(); ctx.roundRect(10, -9, 10, 16, 2); ctx.fill();
        // Flashing lightbar
        const flash = Math.sin(state.t * 14) > 0;
        ctx.fillStyle = flash ? '#ef4444' : '#3b82f6';
        ctx.beginPath(); ctx.arc(4, -5, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = flash ? '#3b82f6' : '#ef4444';
        ctx.beginPath(); ctx.arc(4, 3, 3, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    function drawJet(ctx, x, y) {
        ctx.save(); ctx.translate(x, y);
        // Afterburner glow
        const flame = 12 + Math.sin(state.t * 36) * 4;
        const fg = ctx.createLinearGradient(-26, 0, -26 - flame * 1.8, 0);
        fg.addColorStop(0, '#fef08a'); fg.addColorStop(0.5, '#f97316'); fg.addColorStop(1, 'rgba(249,115,22,0)');
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.moveTo(-22, -4); ctx.lineTo(-26 - flame * 1.8, 0); ctx.lineTo(-22, 4); ctx.closePath(); ctx.fill();
        // Sleek delta fuselage
        ctx.fillStyle = '#334155'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(28, 0); ctx.lineTo(-8, -5); ctx.lineTo(-24, -18); ctx.lineTo(-18, -3); ctx.lineTo(-24, 0); ctx.lineTo(-18, 3); ctx.lineTo(-24, 18); ctx.lineTo(-8, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
        // Canopy
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.ellipse(8, 0, 7, 2.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    function draw() {
        const c = Kit.C_SOUND;
        const vs = state.mach * c;
        const isSup = state.mode === 'supersonic';
        const realistic = state.view === 'realistic';
        const wl = Kit.wavelengths(c, vs, state.f0);
        const cone = Kit.boomDelay(vs, c, state.altitude);

        $('dpBadge').classList.toggle('schematic', !realistic);
        $('dpBadgeText').textContent = isSup
            ? `${state.mach > 1 ? '超音速馬赫錐' : '次音速／跨音速'} M = ${state.mach.toFixed(2)} · ${realistic ? '實體視角' : '示意圖'}`
            : `都卜勒效應 M = ${state.mach.toFixed(2)} · ${realistic ? '實體視角' : '示意圖'}`;

        $('dpC1').textContent = state.mach.toFixed(2);
        $('dpC2').textContent = Math.round(vs);
        $('dpC5').textContent = vs < c ? wl.lambdaFront.toFixed(2) : '0.00';
        $('dpC6').textContent = wl.lambdaBack.toFixed(2);

        if (isSup) {
            $('dpC3L').textContent = '馬赫半角 θ';
            $('dpC3').textContent = cone.active ? (cone.theta * 180 / Math.PI).toFixed(1) : '—';
            $('dpC3U').textContent = cone.active ? '°' : '';
            $('dpC4L').textContent = '音爆延遲 Δt';
            $('dpC4').textContent = cone.active ? cone.dt.toFixed(2) : '—';
            $('dpC4U').textContent = cone.active ? 's' : '';
        } else {
            const fF = Kit.observedFreq(c, vs, state.vo, state.f0, true);
            const fB = Kit.observedFreq(c, vs, state.vo, state.f0, false);
            $('dpC3L').textContent = '前方接收 f前'; $('dpC3').textContent = Number.isFinite(fF) ? Math.round(fF) : '∞'; $('dpC3U').textContent = 'Hz';
            $('dpC4L').textContent = '後方接收 f後'; $('dpC4').textContent = Math.round(fB); $('dpC4U').textContent = 'Hz';
        }

        const wrap = $('dpWrap');
        const cv = $('dpCanvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth);
        const H = Math.max(300, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // Background
        if (realistic) {
            if (isSup) {
                const sky = ctx.createLinearGradient(0, 0, 0, H);
                sky.addColorStop(0, '#60a5fa'); sky.addColorStop(0.75, '#dbeafe'); sky.addColorStop(1, '#dcfce7');
                ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
                // Ground strip
                ctx.fillStyle = '#4ade80'; ctx.fillRect(0, H - 56, W, 56);
                ctx.fillStyle = '#15803d'; ctx.fillRect(0, H - 56, W, 4);
            } else {
                ctx.fillStyle = '#e2e8f0'; ctx.fillRect(0, 0, W, H);
                // Top-down highway strip
                const roadH = 74, roadY = H * 0.5 - roadH / 2;
                ctx.fillStyle = '#334155'; ctx.fillRect(0, roadY, W, roadH);
                ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3; ctx.setLineDash([18, 16]);
                ctx.beginPath(); ctx.moveTo(0, H * 0.5); ctx.lineTo(W, H * 0.5); ctx.stroke(); ctx.setLineDash([]);
            }
        } else {
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
            ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = 1;
            for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
            for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
        }

        // Source motion mapped to pixels (starts cleanly at W * 0.16 at t = 0)
        const cPx = 88; // px/s visual sound speed
        const vsPx = state.mach * cPx;
        const periodEmit = 0.42;
        const srcY = isSup ? Math.max(85, H - 56 - Math.min(H * 0.62, (state.altitude / 3000) * H * 0.62)) : H * 0.5;
        const cycleDur = (W + 220) / Math.max(36, vsPx);
        const tLoc = state.t % Math.max(5.5, cycleDur);
        const srcX = state.mach === 0 ? W * 0.5 : (W * 0.16 + vsPx * tLoc) % (W + 120);

        // Faint initial reference rings at t = 0 so paused frame is clear
        if (tLoc < 0.05) {
            for (const r0 of [26, 52]) {
                ctx.save();
                ctx.strokeStyle = realistic
                    ? (isSup ? 'rgba(255,255,255,0.45)' : 'rgba(14,165,233,0.38)')
                    : 'rgba(30,58,95,0.28)';
                ctx.lineWidth = 1.6;
                ctx.setLineDash([4, 4]);
                ctx.beginPath(); ctx.arc(srcX, srcY, r0, 0, Math.PI * 2); ctx.stroke();
                ctx.restore();
            }
        }

        // Expanding wave circles emitted at fixed intervals
        for (let k = 0; k < 22; k++) {
            const age = tLoc - k * periodEmit;
            if (age <= 0 || age > 7.5) continue;
            const tEmit = k * periodEmit;
            const ex = state.mach === 0 ? W * 0.5 : (W * 0.16 + vsPx * tEmit) % (W + 120);
            const radius = cPx * age;
            const alpha = Math.max(0.08, 0.72 - age * 0.09);
            ctx.strokeStyle = realistic
                ? (isSup ? `rgba(255,255,255,${alpha})` : `rgba(14,165,233,${alpha})`)
                : `rgba(30,58,95,${alpha})`;
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(ex, srcY, radius, 0, Math.PI * 2); ctx.stroke();
        }

        // Mach cone tangent lines when supersonic
        const obsX = W * 0.64;
        if (cone.active) {
            const th = cone.theta;
            const len = Math.hypot(W, H);
            ctx.save();
            if (realistic) {
                // Vapor cone translucent fill
                ctx.fillStyle = 'rgba(255,255,255,0.18)';
                ctx.beginPath();
                ctx.moveTo(srcX, srcY);
                ctx.lineTo(srcX - len * Math.cos(th), srcY - len * Math.sin(th));
                ctx.lineTo(srcX - len * Math.cos(th), srcY + len * Math.sin(th));
                ctx.closePath(); ctx.fill();
            }
            ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(srcX, srcY); ctx.lineTo(srcX - len * Math.cos(th), srcY - len * Math.sin(th));
            ctx.moveTo(srcX, srcY); ctx.lineTo(srcX - len * Math.cos(th), srcY + len * Math.sin(th));
            ctx.stroke();

            if (state.showAnnot) {
                ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1.6;
                ctx.beginPath(); ctx.arc(srcX, srcY, 44, Math.PI - th, Math.PI); ctx.stroke();
                ctx.fillStyle = '#b91c1c'; ctx.font = '700 12px "Noto Sans TC", sans-serif';
                ctx.fillText(`θ = ${(th * 180 / Math.PI).toFixed(1)}°`, srcX - 96, srcY - 12);
            }
            ctx.restore();
        }

        // Observer icon & status badge (shown in BOTH subsonic & supersonic modes!)
        function drawObserverFigure(x, y, accent) {
            ctx.save();
            ctx.fillStyle = accent;
            ctx.beginPath(); ctx.arc(x, y - 16, 6.5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();
            ctx.fillStyle = accent;
            ctx.beginPath(); ctx.roundRect(x - 6.5, y - 8, 13, 14, 4); ctx.fill();
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.stroke();
            ctx.restore();
        }

        if (isSup) {
            const groundY = H - 56;
            const lagPx = cone.active ? (groundY - srcY) / Math.tan(cone.theta) : 0;
            const boomHit = cone.active && Math.abs((srcX - lagPx) - obsX) < 28;
            const flewOver = srcX > obsX + 10 && !boomHit;
            drawObserverFigure(obsX, groundY - 4, boomHit ? '#dc2626' : '#0f766e');
            ctx.fillStyle = boomHit ? '#fef2f2' : 'rgba(255,255,255,0.94)';
            ctx.strokeStyle = boomHit ? '#dc2626' : '#94a3b8'; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.roundRect(obsX - 58, groundY + 8, 116, 22, 4); ctx.fill(); ctx.stroke();
            ctx.fillStyle = boomHit ? '#b91c1c' : '#334155'; ctx.font = '700 11px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(boomHit ? '💥 音爆抵達！' : (flewOver ? '已飛越（等待音爆）' : '地面觀察者'), obsX, groundY + 23);
        } else {
            const voPx = (state.vo / c) * cPx;
            const subObsX = ((W * 0.72 - voPx * tLoc) % W + W) % W;
            const obsY = H * 0.5 + 58;
            const approaching = srcX <= subObsX;
            const fObs = Kit.observedFreq(c, vs, state.vo, state.f0, approaching);
            const accent = approaching ? '#0f766e' : '#d97706';
            drawObserverFigure(subObsX, obsY, accent);
            if (state.vo > 0) {
                ctx.save();
                ctx.strokeStyle = accent; ctx.lineWidth = 2.2;
                ctx.beginPath(); ctx.moveTo(subObsX - 12, obsY - 6); ctx.lineTo(subObsX - 34, obsY - 6); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(subObsX - 34, obsY - 6); ctx.lineTo(subObsX - 27, obsY - 10); ctx.lineTo(subObsX - 27, obsY - 2); ctx.closePath(); ctx.fillStyle = accent; ctx.fill();
                ctx.restore();
            }
            const label = `觀察者（${approaching ? '靠近' : '遠離'}）f' = ${Number.isFinite(fObs) ? Math.round(fObs) : '∞'} Hz`;
            ctx.fillStyle = approaching ? '#f0fdfa' : '#fffbeb';
            ctx.strokeStyle = accent; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.roundRect(subObsX - 78, obsY + 12, 156, 22, 4); ctx.fill(); ctx.stroke();
            ctx.fillStyle = approaching ? '#0f766e' : '#b45309';
            ctx.font = '700 11px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(label, subObsX, obsY + 27);
        }

        // Draw source vehicle
        if (realistic) {
            if (isSup) drawJet(ctx, srcX, srcY);
            else drawAmbulance(ctx, srcX, srcY);
        } else {
            ctx.fillStyle = '#dc2626'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(srcX, srcY, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }

        // Wavelength annotation in subsonic mode
        if (!isSup && state.showAnnot) {
            const lF = Math.max(10, (c - vs) / c * cPx * periodEmit);
            const lB = (c + vs) / c * cPx * periodEmit;
            ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.moveTo(srcX + 12, srcY + 48); ctx.lineTo(srcX + 12 + lF, srcY + 48); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(srcX - 12, srcY + 48); ctx.lineTo(srcX - 12 - lB, srcY + 48); ctx.stroke();
            ctx.fillStyle = '#0f766e'; ctx.font = '700 11px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('λ前 (壓縮)', srcX + 12 + lF / 2, srcY + 64);
            ctx.fillText('λ後 (拉長)', srcX - 12 - lB / 2, srcY + 64);
        }
    }

    let lastTS = 0;
    function animate(ts) {
        requestAnimationFrame(animate);
        const dt = lastTS ? Math.min(0.05, (ts - lastTS) / 1000) : 0;
        lastTS = ts;
        if (state.running && dt > 0) state.t += dt * (state.slowMo ? 0.25 : 1.0);
        draw();
    }

    ctrlPanel.querySelectorAll('.dp-grid-2.mode button').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.mode; state.running = false; state.t = 0; syncUI(); }));
    ctrlPanel.querySelectorAll('.dp-grid-2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('dpMachSlider').addEventListener('input', e => { state.mach = parseFloat(e.target.value); syncUI(); });
    $('dpVoSlider').addEventListener('input', e => { state.vo = parseFloat(e.target.value); syncUI(); });
    $('dpF0Slider').addEventListener('input', e => { state.f0 = parseFloat(e.target.value); syncUI(); });
    $('dpAltSlider').addEventListener('input', e => { state.altitude = parseFloat(e.target.value); syncUI(); });
    $('dpAnnotBtn').addEventListener('click', () => { state.showAnnot = !state.showAnnot; syncUI(); });
    $('dpSlowBtn').addEventListener('click', () => { state.slowMo = !state.slowMo; syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false, t: 0 }); syncUI(); });

    syncUI();
    draw();
    requestAnimationFrame(animate);
})();
