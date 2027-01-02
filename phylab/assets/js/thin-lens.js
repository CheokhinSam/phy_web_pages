/**
 * 🔍 薄透鏡成像（凸／凹透鏡 · 暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.thinLens;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { type: 'convex', view: 'realistic', u: 18, f: 7, h: 5, running: false, dir: 1 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} \\frac{1}{u} + \\frac{1}{v} &= \\frac{1}{f} \\\\ m &= -\\frac{v}{u} \\end{aligned}';

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;
    cp.innerHTML = `
      <div class="control-box"><label><span>透鏡類型</span></label><div class="ob-g2 mode"><button type="button" data-m="convex">凸透鏡</button><button type="button" data-m="concave">凹透鏡</button></div></div>
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><label for="tlU"><span>物距 <i>u</i></span><span class="val"><span id="tlUVal">18</span> cm</span></label><input type="range" id="tlU" min="4" max="30" step="0.5" value="18"></div>
      <div class="control-box"><label for="tlF"><span>焦距 |<i>f</i>|</span><span class="val"><span id="tlFVal">7</span> cm</span></label><input type="range" id="tlF" min="4" max="14" step="0.5" value="7"></div>
      <div class="control-box"><label for="tlH"><span>物高 <i>h</i></span><span class="val"><span id="tlHVal">5</span> cm</span></label><input type="range" id="tlH" min="3" max="8" step="0.5" value="5"></div>
      <div class="ob-fm" id="tlFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="tlWrap"><canvas class="ob-canvas" id="tlCv"></canvas><div class="ob-badge" id="tlBd"><span class="dot"></span><span id="tlBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">物距 u</span><div class="card-num-wrapper"><span class="card-num" id="tlC1">18.0</span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label">像距 v</span><div class="card-num-wrapper"><span class="card-num" id="tlC2">11.5</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">焦距 f</span><div class="card-num-wrapper"><span class="card-num" id="tlC3">7.0</span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label">放大率 m</span><div class="card-num-wrapper"><span class="card-num" id="tlC4">-0.64</span><span class="card-unit">×</span></div></div>
      <div class="data-card"><span class="card-label">像高 h'</span><div class="card-num-wrapper"><span class="card-num" id="tlC5">-3.2</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">像性質</span><div class="card-num-wrapper"><span class="card-num" id="tlC6" style="font-size:1rem;">倒立實像</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === state.type));
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('tlU').value = state.u; $('tlUVal').textContent = state.u.toFixed(1);
        $('tlF').value = state.f; $('tlFVal').textContent = state.f.toFixed(1);
        $('tlH').value = state.h; $('tlHVal').textContent = state.h.toFixed(1);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('tlFm'), FORMULA, '1/u + 1/v = 1/f');
    }

    function draw() {
        const im = Kit.image({ type: state.type, u: state.u, f: state.f, h: state.h });
        const real = state.view === 'realistic';
        $('tlBd').classList.toggle('sch', !real);
        $('tlBdTxt').textContent = `${state.type === 'convex' ? '凸透鏡' : '凹透鏡'} · ${real ? '暗室光學桌' : '示意圖'}`;
        $('tlC1').textContent = state.u.toFixed(1);
        $('tlC2').textContent = im.atFocus ? '∞' : im.v.toFixed(1);
        $('tlC3').textContent = im.f.toFixed(1);
        $('tlC4').textContent = im.atFocus ? '∞' : im.mag.toFixed(2);
        $('tlC5').textContent = im.atFocus ? '∞' : im.hImg.toFixed(1);
        $('tlC6').textContent = im.atFocus ? '不成像' : (im.real ? '倒立實像' : '正立虛像');

        const { ctx, W, H } = OB.fitCanvas($('tlWrap'), $('tlCv'));
        OB.drawBg(ctx, W, H, real);
        const fg = real ? '#e2e8f0' : '#0f172a', lx = W * 0.5, midY = H * 0.52, px = Math.min((W * 0.44) / 28, 16);
        ctx.strokeStyle = real ? 'rgba(148,163,184,0.38)' : '#94a3b8'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(24, midY); ctx.lineTo(W - 24, midY); ctx.stroke();

        // Lens shape
        ctx.fillStyle = real ? 'rgba(56,189,248,0.22)' : 'rgba(14,165,233,0.12)';
        ctx.strokeStyle = real ? '#7dd3fc' : '#0284c7'; ctx.lineWidth = 2.2;
        ctx.beginPath();
        if (state.type === 'convex') {
            ctx.moveTo(lx, midY - 120); ctx.quadraticCurveTo(lx + 24, midY, lx, midY + 120); ctx.quadraticCurveTo(lx - 24, midY, lx, midY - 120);
        } else {
            ctx.moveTo(lx - 14, midY - 120); ctx.lineTo(lx + 14, midY - 120); ctx.quadraticCurveTo(lx + 2, midY, lx + 14, midY + 120);
            ctx.lineTo(lx - 14, midY + 120); ctx.quadraticCurveTo(lx - 2, midY, lx - 14, midY - 120);
        }
        ctx.fill(); ctx.stroke();

        // Focal points F
        for (const sgn of [-1, 1]) {
            const fx = lx + sgn * state.f * px;
            ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(fx, midY, 4.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = fg; ctx.font = '700 11px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('F', fx, midY + 18);
        }

        const ox = lx - state.u * px, hPx = state.h * px;
        OB.drawArrowObj(ctx, ox, midY, hPx, '#f59e0b', false, '物體', fg);
        if (!im.atFocus) {
            const ix = lx + im.v * px, hiPx = im.hImg * px;
            OB.drawArrowObj(ctx, ix, midY, hiPx, '#38bdf8', !im.real, im.real ? '實像' : '虛像', fg);
            OB.drawRay(ctx, ox, midY - hPx, lx, midY - hPx, real ? '#fbbf24' : '#d97706', real, false);
            OB.drawRay(ctx, lx, midY - hPx, ix, midY - hiPx, real ? '#fbbf24' : '#d97706', real, !im.real);
            OB.drawRay(ctx, ox, midY - hPx, lx, midY, real ? '#34d399' : '#0f766e', real, false);
            OB.drawRay(ctx, lx, midY, ix, midY - hiPx, real ? '#34d399' : '#0f766e', real, !im.real);
        }
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) {
            state.u += state.dir * dt * 5;
            if (state.u >= 30) { state.u = 30; state.dir = -1; }
            if (state.u <= 4)  { state.u = 4;  state.dir = 1; }
            $('tlU').value = state.u; $('tlUVal').textContent = state.u.toFixed(1);
        }
        draw();
    }

    cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.addEventListener('click', () => { state.type = b.dataset.m; state.running = false; syncUI(); }));
    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); }));
    ['tlU', 'tlF', 'tlH'].forEach((id, i) => $(id).addEventListener('input', e => { state[['u', 'f', 'h'][i]] = parseFloat(e.target.value); syncUI(); }));
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
