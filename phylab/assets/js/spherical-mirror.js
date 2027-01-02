/**
 * 🪞 球面鏡成像（凹／凸面鏡 · 暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.sphericalMirror;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { type: 'concave', view: 'realistic', u: 22, f: 8, h: 6, running: false, dir: 1 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} \\frac{1}{u} + \\frac{1}{v} &= \\frac{1}{f} \\\\ m &= -\\frac{v}{u} \\end{aligned}';

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;
    cp.innerHTML = `
      <div class="control-box"><label><span>面鏡類型</span></label><div class="ob-g2 mode"><button type="button" data-m="concave">凹面鏡</button><button type="button" data-m="convex">凸面鏡</button></div></div>
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><label for="smU"><span>物距 <i>u</i></span><span class="val"><span id="smUVal">22</span> cm</span></label><input type="range" id="smU" min="4" max="32" step="0.5" value="22"></div>
      <div class="control-box"><label for="smF"><span>焦距 |<i>f</i>|</span><span class="val"><span id="smFVal">8</span> cm</span></label><input type="range" id="smF" min="5" max="14" step="0.5" value="8"></div>
      <div class="control-box"><label for="smH"><span>物高 <i>h</i></span><span class="val"><span id="smHVal">6</span> cm</span></label><input type="range" id="smH" min="3" max="9" step="0.5" value="6"></div>
      <div class="ob-fm" id="smFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="smWrap"><canvas class="ob-canvas" id="smCv"></canvas><div class="ob-badge" id="smBd"><span class="dot"></span><span id="smBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">物距 u</span><div class="card-num-wrapper"><span class="card-num" id="smC1">22.0</span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label">像距 v</span><div class="card-num-wrapper"><span class="card-num" id="smC2">12.6</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">焦距 f</span><div class="card-num-wrapper"><span class="card-num" id="smC3">8.0</span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label">放大率 m</span><div class="card-num-wrapper"><span class="card-num" id="smC4">-0.57</span><span class="card-unit">×</span></div></div>
      <div class="data-card"><span class="card-label">像高 h'</span><div class="card-num-wrapper"><span class="card-num" id="smC5">-3.4</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">像性質</span><div class="card-num-wrapper"><span class="card-num" id="smC6" style="font-size:1rem;">倒立實像</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === state.type));
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('smU').value = state.u; $('smUVal').textContent = state.u.toFixed(1);
        $('smF').value = state.f; $('smFVal').textContent = state.f.toFixed(1);
        $('smH').value = state.h; $('smHVal').textContent = state.h.toFixed(1);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('smFm'), FORMULA, '1/u + 1/v = 1/f');
    }

    function draw() {
        const im = Kit.image({ type: state.type, u: state.u, f: state.f, h: state.h });
        const real = state.view === 'realistic';
        $('smBd').classList.toggle('sch', !real);
        $('smBdTxt').textContent = `${state.type === 'concave' ? '凹面鏡' : '凸面鏡'} · ${real ? '暗室光學桌' : '示意圖'}`;
        $('smC1').textContent = state.u.toFixed(1);
        $('smC2').textContent = im.atFocus ? '∞' : im.v.toFixed(1);
        $('smC3').textContent = im.f.toFixed(1);
        $('smC4').textContent = im.atFocus ? '∞' : im.mag.toFixed(2);
        $('smC5').textContent = im.atFocus ? '∞' : im.hImg.toFixed(1);
        $('smC6').textContent = im.atFocus ? '不成像' : (im.real ? '倒立實像' : '正立虛像');

        const { ctx, W, H } = OB.fitCanvas($('smWrap'), $('smCv'));
        OB.drawBg(ctx, W, H, real);
        const fg = real ? '#e2e8f0' : '#0f172a', midY = H * 0.54, mx = W * 0.62, px = Math.min((W * 0.52) / 34, 15);
        // Principal axis
        ctx.strokeStyle = real ? 'rgba(148,163,184,0.38)' : '#94a3b8'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(28, midY); ctx.lineTo(W - 28, midY); ctx.stroke();
        // Curved mirror arc
        const curve = state.type === 'concave' ? -24 : 24;
        ctx.strokeStyle = real ? '#38bdf8' : '#0f172a'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(mx + curve * 0.6, midY - 120); ctx.quadraticCurveTo(mx - curve * 0.6, midY, mx + curve * 0.6, midY + 120); ctx.stroke();
        // Focus F marker
        const fx = mx - im.f * px;
        ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(fx, midY, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = fg; ctx.font = '700 11.5px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('F', fx, midY + 18);

        const ox = mx - state.u * px, hPx = state.h * px;
        OB.drawArrowObj(ctx, ox, midY, hPx, '#f59e0b', false, '物體', fg);
        if (!im.atFocus) {
            const ix = mx - im.v * px, hiPx = im.hImg * px;
            OB.drawArrowObj(ctx, ix, midY, hiPx, '#38bdf8', !im.real, im.real ? '實像' : '虛像', fg);
            OB.drawRay(ctx, ox, midY - hPx, mx, midY - hPx, real ? '#fbbf24' : '#d97706', real, false);
            OB.drawRay(ctx, mx, midY - hPx, ix, midY - hiPx, real ? '#fbbf24' : '#d97706', real, !im.real);
            OB.drawRay(ctx, ox, midY - hPx, mx, midY, real ? '#fb7185' : '#dc2626', real, false);
            OB.drawRay(ctx, mx, midY, ix, midY - hiPx, real ? '#fb7185' : '#dc2626', real, !im.real);
        }
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) {
            state.u += state.dir * dt * 6;
            if (state.u >= 32) { state.u = 32; state.dir = -1; }
            if (state.u <= 4)  { state.u = 4;  state.dir = 1; }
            $('smU').value = state.u; $('smUVal').textContent = state.u.toFixed(1);
        }
        draw();
    }

    cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.addEventListener('click', () => { state.type = b.dataset.m; state.running = false; syncUI(); }));
    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); }));
    ['smU', 'smF', 'smH'].forEach((id, i) => $(id).addEventListener('input', e => { state[['u', 'f', 'h'][i]] = parseFloat(e.target.value); syncUI(); }));
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
