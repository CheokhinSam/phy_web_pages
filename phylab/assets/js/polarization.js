/**
 * 🕶️ 偏振：偏振片與透光軸（馬呂斯定律 · 暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.polarization;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { t1: 0, t2: 90, hasThird: false, t3: 45, view: 'realistic', running: false, dir: 1 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = 'I = I_1\\cos^2\\theta';

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;
    cp.innerHTML = `
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><label for="pzT2"><span>檢偏片角度 <i>θ</i>₂</span><span class="val"><span id="pzT2Val">90</span>°</span></label><input type="range" id="pzT2" min="0" max="180" step="1" value="90"></div>
      <div class="control-box"><button type="button" id="pz3Btn" class="ob-chip"><span class="box"></span>插入中間 45° 偏振片</button></div>
      <div class="ob-fm" id="pzFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="pzWrap"><canvas class="ob-canvas" id="pzCv"></canvas><div class="ob-badge" id="pzBd"><span class="dot"></span><span id="pzBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">入射自然光 I₀</span><div class="card-num-wrapper"><span class="card-num" id="pzC1">100</span><span class="card-unit">%</span></div></div>
      <div class="data-card"><span class="card-label">起偏後 I₁</span><div class="card-num-wrapper"><span class="card-num" id="pzC2">50.0</span><span class="card-unit">%</span></div></div>
      <div class="data-card highlight"><span class="card-label">最終透射 I</span><div class="card-num-wrapper"><span class="card-num" id="pzC3">0.0</span><span class="card-unit">%</span></div></div>
      <div class="data-card"><span class="card-label">夾角 Δθ</span><div class="card-num-wrapper"><span class="card-num" id="pzC4">90</span><span class="card-unit">°</span></div></div>
      <div class="data-card"><span class="card-label">中間片</span><div class="card-num-wrapper"><span class="card-num" id="pzC5" style="font-size:1rem;">無</span></div></div>
      <div class="data-card"><span class="card-label">波的性質</span><div class="card-num-wrapper"><span class="card-num" id="pzC6" style="font-size:1rem;">橫波</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('pzT2').value = state.t2; $('pzT2Val').textContent = Math.round(state.t2);
        $('pz3Btn').classList.toggle('on', state.hasThird);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('pzFm'), FORMULA, 'I = I₁ cos²θ');
    }

    function drawPolarizer(ctx, x, cy, angleDeg, lbl, real) {
        const ang = angleDeg * Math.PI / 180;
        ctx.save(); ctx.translate(x, cy);
        ctx.fillStyle = real ? 'rgba(56,189,248,0.16)' : 'rgba(14,165,233,0.12)';
        ctx.strokeStyle = real ? '#7dd3fc' : '#0f172a'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.ellipse(0, 0, 28, 76, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Transmission axis line
        const dx = Math.sin(ang) * 20, dy = Math.cos(ang) * 62;
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-dx, -dy); ctx.lineTo(dx, dy); ctx.stroke();
        ctx.fillStyle = real ? '#e2e8f0' : '#0f172a'; ctx.font = '700 11.5px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`${lbl} (${Math.round(angleDeg)}°)`, 0, 96);
        ctx.restore();
    }

    function draw() {
        const m = Kit.malus({ I0: 100, theta1Deg: state.t1, theta2Deg: state.hasThird ? 45 : state.t2, hasThird: state.hasThird, theta3Deg: state.t2 });
        const real = state.view === 'realistic';
        $('pzBd').classList.toggle('sch', !real);
        $('pzBdTxt').textContent = `馬呂斯定律 · 透射光強 ${m.finalI.toFixed(1)}% · ${real ? '暗室光學桌' : '示意圖'}`;
        $('pzC2').textContent = m.I1.toFixed(1);
        $('pzC3').textContent = m.finalI.toFixed(1);
        $('pzC4').textContent = Math.round(state.t2 - state.t1);
        $('pzC5').textContent = state.hasThird ? '45°' : '無';

        const { ctx, W, H } = OB.fitCanvas($('pzWrap'), $('pzCv'));
        OB.drawBg(ctx, W, H, real);
        const cy = H * 0.48;
        const p1x = W * 0.28, pmidX = W * 0.50, p2x = W * 0.72, scrX = W * 0.88;
        OB.drawRay(ctx, 48, cy, p1x, cy, '#ffffff', real, false);
        if (state.hasThird) {
            OB.drawRay(ctx, p1x, cy, pmidX, cy, '#38bdf8', real, false);
            OB.drawRay(ctx, pmidX, cy, p2x, cy, '#a78bfa', real, false);
        } else {
            OB.drawRay(ctx, p1x, cy, p2x, cy, '#38bdf8', real, false);
        }
        const outCol = `rgba(251,191,36,${Math.max(0.08, m.finalI / 50)})`;
        OB.drawRay(ctx, p2x, cy, scrX, cy, outCol, real, false);
        drawPolarizer(ctx, p1x, cy, state.t1, '起偏片', real);
        if (state.hasThird) drawPolarizer(ctx, pmidX, cy, 45, '中間片', real);
        drawPolarizer(ctx, p2x, cy, state.t2, '檢偏片', real);

        // Brightness readout spot on screen
        const bAlpha = Math.max(0.04, m.finalI / 50);
        ctx.fillStyle = `rgba(251,191,36,${bAlpha})`;
        ctx.strokeStyle = real ? '#475569' : '#0f172a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(scrX, cy, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = real ? '#e2e8f0' : '#0f172a'; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(`I=${m.finalI.toFixed(1)}%`, scrX, cy + 54);
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) {
            state.t2 += state.dir * dt * 32;
            if (state.t2 >= 180) { state.t2 = 180; state.dir = -1; }
            if (state.t2 <= 0)   { state.t2 = 0;   state.dir = 1; }
            $('pzT2').value = state.t2; $('pzT2Val').textContent = Math.round(state.t2);
        }
        draw();
    }

    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); draw(); }));
    $('pzT2').addEventListener('input', e => { state.t2 = parseFloat(e.target.value); syncUI(); draw(); });
    $('pz3Btn').addEventListener('click', () => { state.hasThird = !state.hasThird; syncUI(); draw(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); draw(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
