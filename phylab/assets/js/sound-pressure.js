/**
 * 🔉 聲波的傳播：位移波與壓力波（二合一重製版 · 實體視角 ↔ 示意圖雙模式 · lab-shell）
 *
 * 整合：聲音的產生與傳播 (23) + 聲波的位移波與壓力波 (32)
 * 全部物理計算來自 window.SoundPressureKit。
 */
(function () {
    'use strict';

    const Kit = window.SoundPressureKit;
    if (!Kit) return;

    const qs = new URLSearchParams(location.search);
    const VIEWS = ['realistic', 'schematic'];

    const DEFAULTS = {
        medium: qs.get('medium') && Kit.MEDIA[qs.get('medium')] ? qs.get('medium') : 'air20',
        view: VIEWS.includes(qs.get('view')) ? qs.get('view') : 'realistic',
        f: 343,         // Hz (gives λ = 1.00 m in 20°C air!)
        A: 3,           // visual amplitude 1..5
        showPhaseLinks: true,
        showTracer: true,
        slowMo: false,
        running: false,
        t: 0,
    };
    const state = Object.assign({}, DEFAULTS);

    // Fixed deterministic base particle grid (so particles don't jitter across frames)
    const particles = [];
    for (let i = 0; i < 240; i++) {
        particles.push({
            x0: ((i * 37) % 1000) / 1000,
            y0: ((i * 73 + 19) % 100) / 100,
            tracer: i === 120,
        });
    }

    const FORMULA = '\\begin{aligned} v &= f\\lambda \\\\ s &= A\\sin(kx - \\omega t) \\\\ \\Delta p &= -\\Delta p_{\\max}\\cos(kx - \\omega t) \\end{aligned}';

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .sp-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; padding: 3px; border-radius: 5px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .sp-grid-2 button { appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 6px 4px; border-radius: 4px; font-family: inherit; font-weight: 700; font-size: 0.74rem; transition: .15s; white-space: nowrap; }
      .sp-grid-2 button.on { background: #0f766e; color: #fff; }
      .sp-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; width: 100%; border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 4px; padding: 6px 9px; font-family: inherit; font-size: 0.76rem; font-weight: 600; text-align: left; }
      .sp-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .sp-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .sp-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .sp-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }
      .sp-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; }
      .sp-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #fff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; }
      .sp-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 7px 4px 10px; margin-top: 6px; overflow: hidden; text-align: center; }
      .sp-formula .katex { font-size: 0.83em !important; }
      .ls-stage { background: #f1f5f9 !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; background: #f8fafc !important; }
      #spWrap { position: relative; width: 100%; height: 100%; min-height: 480px; overflow: hidden; }
      #spCanvas { display: block; width: 100%; height: 100%; }
      .sp-badge { position: absolute; top: 10px; left: 10px; z-index: 4; display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px; border-radius: 999px; background: rgba(255,255,255,0.92); border: 1px solid rgba(15,23,42,0.14); font-size: 11.5px; font-weight: 700; color: #0f172a; pointer-events: none; }
      .sp-badge .dot { width: 8px; height: 8px; border-radius: 50%; background: #0f766e; }
      .sp-badge.schematic .dot { background: #1e3a5f; }
    `;
    document.head.appendChild(styleEl);

    const ctrlPanel = document.getElementById('controlPanel');
    const stageWrapper = document.querySelector('.ls-stage .canvas-wrapper');
    const cardsGrid = document.getElementById('dataCardsGrid');
    if (!ctrlPanel || !stageWrapper || !cardsGrid) return;

    ctrlPanel.innerHTML = `
      <div class="control-box">
        <label for="spMedSel"><span>傳播介質</span></label>
        <select id="spMedSel">
          <option value="air20">空氣 (20°C) · 343 m/s</option>
          <option value="air0">空氣 (0°C) · 331 m/s</option>
          <option value="water">水 · 1480 m/s</option>
          <option value="steel">鋼鐵 · 5100 m/s</option>
          <option value="vacuum">真空 · 無法傳播</option>
        </select>
      </div>
      <div class="control-box">
        <label><span>顯示風格</span></label>
        <div class="sp-grid-2">
          <button type="button" data-view="realistic">實體視角</button>
          <button type="button" data-view="schematic">示意圖</button>
        </div>
      </div>
      <div class="control-box">
        <label for="spFSlider"><span>頻率 <i>f</i></span><span class="val"><span id="spFVal">343</span> Hz</span></label>
        <input type="range" id="spFSlider" min="150" max="700" step="1" value="343">
      </div>
      <div class="control-box">
        <label for="spASlider"><span>振幅 <i>A</i></span><span class="val"><span id="spAVal">3</span></span></label>
        <input type="range" id="spASlider" min="1" max="5" step="0.5" value="3">
      </div>
      <div class="control-box" style="display:flex; flex-direction:column; gap:5px;">
        <button type="button" id="spLinkBtn" class="sp-chip on"><span class="box"></span>紅虛線對齊（λ/4 相位差）</button>
        <button type="button" id="spTracerBtn" class="sp-chip on"><span class="box"></span>高亮追蹤粒子</button>
        <button type="button" id="spSlowBtn" class="sp-chip"><span class="box"></span>0.25× 慢動作</button>
      </div>
      <div class="sp-formula" id="spFormula"></div>
      <div class="control-box" style="margin-top:8px;">
        <button type="button" id="startBtn" class="sp-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="sp-btn-sec">重設</button>
      </div>
    `;

    stageWrapper.innerHTML = `<div id="spWrap"><canvas id="spCanvas"></canvas><div class="sp-badge" id="spBadge"><span class="dot"></span><span id="spBadgeText">空氣 (20°C) · 實體視角</span></div></div>`;

    cardsGrid.innerHTML = `
      <div class="data-card"><span class="card-label">傳播介質</span><div class="card-num-wrapper"><span class="card-num" id="spC1" style="font-size:1.05rem;">空氣 20°C</span></div></div>
      <div class="data-card highlight"><span class="card-label">聲速 v</span><div class="card-num-wrapper"><span class="card-num" id="spC2">343</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card"><span class="card-label">頻率 f</span><div class="card-num-wrapper"><span class="card-num" id="spC3">343</span><span class="card-unit">Hz</span></div></div>
      <div class="data-card highlight"><span class="card-label">波長 λ</span><div class="card-num-wrapper"><span class="card-num" id="spC4">1.00</span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">相位差</span><div class="card-num-wrapper"><span class="card-num" id="spC5">λ/4</span><span class="card-unit">90°</span></div></div>
      <div class="data-card"><span class="card-label">狀態</span><div class="card-num-wrapper"><span class="card-num" id="spC6" style="font-size:1.05rem;">正常傳播</span></div></div>
    `;

    const $ = (id) => document.getElementById(id);

    function syncUI() {
        $('spMedSel').value = state.medium;
        ctrlPanel.querySelectorAll('.sp-grid-2 button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('spFSlider').value = state.f; $('spFVal').textContent = state.f;
        $('spASlider').value = state.A; $('spAVal').textContent = state.A;
        $('spLinkBtn').classList.toggle('on', state.showPhaseLinks);
        $('spTracerBtn').classList.toggle('on', state.showTracer);
        $('spSlowBtn').classList.toggle('on', state.slowMo);
        $('startBtn').textContent = state.running ? '暫停' : '開始';

        const fEl = $('spFormula');
        if (fEl) {
            fEl.innerHTML = (window.katex && window.katex.renderToString)
                ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true })
                : 'v = fλ,  s = A sin(kx − ωt),  Δp = −Δp_max cos(kx − ωt)';
        }
    }

    function draw() {
        const params = Kit.waveParams(state.medium, state.f);
        const realistic = state.view === 'realistic';

        $('spBadge').classList.toggle('schematic', !realistic);
        $('spBadgeText').textContent = `${params.name} · ${realistic ? '實體視角' : '示意圖'}`;
        $('spC1').textContent = params.name;
        $('spC2').textContent = params.canPropagate ? params.v : '0';
        $('spC3').textContent = state.f;
        $('spC4').textContent = params.canPropagate ? params.lambda.toFixed(2) : '—';
        $('spC5').textContent = params.canPropagate ? 'λ/4' : '—';
        $('spC6').textContent = params.canPropagate ? '正常傳播' : '無法傳播';

        const wrap = $('spWrap');
        const cv = $('spCanvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth);
        const H = Math.max(320, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.fillStyle = realistic ? '#f1f5f9' : '#ffffff';
        ctx.fillRect(0, 0, W, H);

        const xL = 78, xR = W - 28;
        const tubeW = xR - xL;
        const tubeY = 46, tubeH = Math.round(H * 0.28);
        const g1Y = tubeY + tubeH + 26, g1H = Math.round((H - g1Y - 26) * 0.48);
        const g2Y = g1Y + g1H + 18, g2H = g1H;
        const xMaxM = 3.0; // 3 m tube display window
        const xOf = (xm) => xL + (xm / xMaxM) * tubeW;

        // Visual wave speed scales comfortably with real speed (capped so steel is visibly faster without strobing)
        const visK = params.canPropagate ? Math.min(20, (2 * Math.PI * 1.4) * (343 / Math.max(200, params.v)) * (state.f / 343)) : 0;
        const visParams = Object.assign({}, params, { k: visK, omega: 2 * Math.PI * 0.9 });

        // 1. Speaker cone on left
        const coneShift = Math.sin(-visParams.omega * state.t) * (state.A * 2.1);
        ctx.save();
        ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.roundRect(14, tubeY + 6, 38, tubeH - 12, 4); ctx.fill();
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(52, tubeY + 20);
        ctx.lineTo(68 + coneShift, tubeY + 6);
        ctx.lineTo(68 + coneShift, tubeY + tubeH - 6);
        ctx.lineTo(52, tubeY + tubeH - 20);
        ctx.closePath(); ctx.fill();
        ctx.restore();

        // 2. Cutaway acoustic tube
        ctx.save();
        ctx.fillStyle = realistic ? '#0f172a' : '#f8fafc';
        ctx.strokeStyle = realistic ? '#475569' : '#334155'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(xL, tubeY, tubeW, tubeH, 6); ctx.fill(); ctx.stroke();

        if (!params.canPropagate) {
            ctx.fillStyle = '#cbd5e1'; ctx.font = '700 15px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('真空（0 Pa · 沒有介質，聲波無法傳播）', xL + tubeW / 2, tubeY + tubeH / 2 + 5);
        } else {
            // Density bands in realistic mode
            if (realistic) {
                for (let px = 0; px < tubeW; px += 4) {
                    const xm = (px / tubeW) * xMaxM;
                    const pNorm = Kit.evalAt(visParams, state.A, xm, state.t).pNorm;
                    if (pNorm > 0) {
                        ctx.fillStyle = `rgba(14,165,233,${pNorm * 0.24})`;
                        ctx.fillRect(xL + px, tubeY + 2, 4, tubeH - 4);
                    } else {
                        ctx.fillStyle = `rgba(249,115,22,${-pNorm * 0.14})`;
                        ctx.fillRect(xL + px, tubeY + 2, 4, tubeH - 4);
                    }
                }
            }
            // Medium particles
            const maxShiftPx = state.A * 6.0;
            for (const pt of particles) {
                const xm0 = pt.x0 * xMaxM;
                const ev = Kit.evalAt(visParams, state.A, xm0, state.t);
                const px = xOf(xm0) + (ev.s / state.A) * maxShiftPx;
                const py = tubeY + 10 + pt.y0 * (tubeH - 20);
                if (px < xL + 4 || px > xR - 4) continue;
                if (pt.tracer && state.showTracer) {
                    ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6;
                    ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                } else {
                    ctx.fillStyle = realistic ? 'rgba(226,232,240,0.85)' : '#1e3a5f';
                    ctx.beginPath(); ctx.arc(px, py, realistic ? 2.6 : 2.3, 0, Math.PI * 2); ctx.fill();
                }
            }
        }
        ctx.restore();

        // 3. Displacement wave graph & Pressure wave graph
        function drawGraphBox(yTop, h, title, color, evalFn) {
            ctx.save();
            ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.roundRect(xL, yTop, tubeW, h, 5); ctx.fill(); ctx.stroke();
            const mid = yTop + h / 2;
            ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(xL, mid); ctx.lineTo(xR, mid); ctx.stroke();
            ctx.fillStyle = '#334155'; ctx.font = '700 11.5px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left';
            ctx.fillText(title, xL + 10, yTop + 16);

            ctx.strokeStyle = color; ctx.lineWidth = 2.6;
            ctx.beginPath();
            const N = 220;
            for (let i = 0; i <= N; i++) {
                const xm = (i / N) * xMaxM;
                const val = evalFn(xm);
                const gx = xOf(xm), gy = mid - val * (h * 0.34);
                if (i === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
            }
            ctx.stroke();
            ctx.restore();
        }

        drawGraphBox(g1Y, g1H, '位移波 s(x)', '#2563eb', (xm) => params.canPropagate ? Kit.evalAt(visParams, state.A, xm, state.t).s / 5 : 0);
        drawGraphBox(g2Y, g2H, '壓力變化 Δp(x)（正：密部　負：疏部）', '#dc2626', (xm) => params.canPropagate ? Kit.evalAt(visParams, state.A, xm, state.t).pNorm * (state.A / 5) : 0);

        // 4. Crimson dashed phase-alignment lines (s = 0 ↔ Δp extremum)
        if (state.showPhaseLinks && params.canPropagate) {
            const anc = Kit.phaseAnchors(visParams, state.t, xMaxM);
            ctx.save();
            ctx.strokeStyle = 'rgba(220,38,38,0.68)'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 4]);
            for (const xC of anc.compressions) {
                const px = xOf(xC);
                ctx.beginPath(); ctx.moveTo(px, tubeY + tubeH); ctx.lineTo(px, g2Y + g2H); ctx.stroke();
                ctx.fillStyle = '#dc2626'; ctx.font = '700 10px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
                ctx.fillText('密部', px, tubeY - 6);
            }
            ctx.strokeStyle = 'rgba(15,118,110,0.58)';
            for (const xRa of anc.rarefactions) {
                const px = xOf(xRa);
                ctx.beginPath(); ctx.moveTo(px, tubeY + tubeH); ctx.lineTo(px, g2Y + g2H); ctx.stroke();
                ctx.fillStyle = '#0f766e'; ctx.font = '700 10px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
                ctx.fillText('疏部', px, tubeY - 6);
            }
            ctx.restore();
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

    $('spMedSel').addEventListener('change', e => { state.medium = e.target.value; syncUI(); });
    ctrlPanel.querySelectorAll('.sp-grid-2 button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('spFSlider').addEventListener('input', e => { state.f = parseFloat(e.target.value); syncUI(); });
    $('spASlider').addEventListener('input', e => { state.A = parseFloat(e.target.value); syncUI(); });
    $('spLinkBtn').addEventListener('click', () => { state.showPhaseLinks = !state.showPhaseLinks; syncUI(); });
    $('spTracerBtn').addEventListener('click', () => { state.showTracer = !state.showTracer; syncUI(); });
    $('spSlowBtn').addEventListener('click', () => { state.slowMo = !state.slowMo; syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false, t: 0 }); syncUI(); });

    syncUI();
    draw();
    requestAnimationFrame(animate);
})();
