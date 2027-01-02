/**
 * 💧 光的折射與折射定律（暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.refraction;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { n1: 1.00, n2: 1.50, theta1: 42, view: 'realistic', running: false, dir: 1 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = 'n_1\\sin\\theta_1 = n_2\\sin\\theta_2';

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;
    cp.innerHTML = `
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><label for="rfT1"><span>入射角 <i>θ</i>₁</span><span class="val"><span id="rfT1Val">42</span>°</span></label><input type="range" id="rfT1" min="0" max="80" step="1" value="42"></div>
      <div class="control-box"><label for="rfN1"><span>上層折射率 <i>n</i>₁</span><span class="val"><span id="rfN1Val">1.00</span></span></label><input type="range" id="rfN1" min="1.00" max="2.20" step="0.05" value="1.00"></div>
      <div class="control-box"><label for="rfN2"><span>下層折射率 <i>n</i>₂</span><span class="val"><span id="rfN2Val">1.50</span></span></label><input type="range" id="rfN2" min="1.00" max="2.20" step="0.05" value="1.50"></div>
      <div class="ob-fm" id="rfFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="rfWrap"><canvas class="ob-canvas" id="rfCv"></canvas><div class="ob-badge" id="rfBd"><span class="dot"></span><span id="rfBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card highlight"><span class="card-label">入射角 θ₁</span><div class="card-num-wrapper"><span class="card-num" id="rfC1">42</span><span class="card-unit">°</span></div></div>
      <div class="data-card highlight"><span class="card-label">折射角 θ₂</span><div class="card-num-wrapper"><span class="card-num" id="rfC2">26.5</span><span class="card-unit">°</span></div></div>
      <div class="data-card"><span class="card-label">上層 n₁</span><div class="card-num-wrapper"><span class="card-num" id="rfC3">1.00</span></div></div>
      <div class="data-card"><span class="card-label">下層 n₂</span><div class="card-num-wrapper"><span class="card-num" id="rfC4">1.50</span></div></div>
      <div class="data-card"><span class="card-label">波速比 v₁/v₂</span><div class="card-num-wrapper"><span class="card-num" id="rfC5">1.50</span></div></div>
      <div class="data-card"><span class="card-label">偏折趨勢</span><div class="card-num-wrapper"><span class="card-num" id="rfC6" style="font-size:1rem;">偏向法線</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('rfT1').value = state.theta1; $('rfT1Val').textContent = Math.round(state.theta1);
        $('rfN1').value = state.n1; $('rfN1Val').textContent = state.n1.toFixed(2);
        $('rfN2').value = state.n2; $('rfN2Val').textContent = state.n2.toFixed(2);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('rfFm'), FORMULA, 'n₁sinθ₁ = n₂sinθ₂');
    }

    function draw() {
        const res = Kit.snell(state.n1, state.n2, state.theta1);
        const real = state.view === 'realistic';
        $('rfBd').classList.toggle('sch', !real);
        $('rfBdTxt').textContent = `折射定律 · ${real ? '暗室光學桌' : '示意圖'}`;
        $('rfC1').textContent = Math.round(res.theta1Deg);
        $('rfC2').textContent = res.isTIR ? '無' : res.theta2Deg.toFixed(1);
        $('rfC3').textContent = state.n1.toFixed(2);
        $('rfC4').textContent = state.n2.toFixed(2);
        $('rfC5').textContent = (state.n2 / state.n1).toFixed(2);
        $('rfC6').textContent = res.bend;

        const { ctx, W, H } = OB.fitCanvas($('rfWrap'), $('rfCv'));
        OB.drawBg(ctx, W, H, real);
        const cx = W * 0.5, cy = H * 0.5, rLen = Math.min(W, H) * 0.42;
        ctx.fillStyle = real ? `rgba(56,189,248,${0.08 + (state.n2 - 1) * 0.22})` : `rgba(14,165,233,${0.06 + (state.n2 - 1) * 0.14})`;
        ctx.fillRect(0, cy, W, H - cy);
        ctx.strokeStyle = real ? '#7dd3fc' : '#0f172a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.stroke();
        ctx.save(); ctx.strokeStyle = real ? 'rgba(226,232,240,0.45)' : '#64748b'; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(cx, 36); ctx.lineTo(cx, H - 36); ctx.stroke(); ctx.restore();

        const t1 = res.theta1Deg * Math.PI / 180;
        OB.drawRay(ctx, cx - Math.sin(t1) * rLen, cy - Math.cos(t1) * rLen, cx, cy, real ? '#fb7185' : '#dc2626', real, false);
        if (res.isTIR) {
            OB.drawRay(ctx, cx, cy, cx + Math.sin(t1) * rLen, cy - Math.cos(t1) * rLen, real ? '#fbbf24' : '#d97706', real, false);
        } else {
            const t2 = res.theta2Deg * Math.PI / 180;
            OB.drawRay(ctx, cx, cy, cx + Math.sin(t2) * rLen, cy + Math.cos(t2) * rLen, real ? '#38bdf8' : '#0284c7', real, false);
        }
        ctx.fillStyle = real ? '#e2e8f0' : '#0f172a'; ctx.font = '700 12px "Noto Sans TC", sans-serif';
        ctx.fillText(`n₁ = ${state.n1.toFixed(2)}`, 26, cy - 16);
        ctx.fillText(`n₂ = ${state.n2.toFixed(2)}`, 26, cy + 28);
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) {
            state.theta1 += state.dir * dt * 22;
            if (state.theta1 >= 78) { state.theta1 = 78; state.dir = -1; }
            if (state.theta1 <= 5)  { state.theta1 = 5;  state.dir = 1; }
            $('rfT1').value = state.theta1; $('rfT1Val').textContent = Math.round(state.theta1);
        }
        draw();
    }

    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); }));
    ['rfT1', 'rfN1', 'rfN2'].forEach((id, i) => $(id).addEventListener('input', e => { state[['theta1', 'n1', 'n2'][i]] = parseFloat(e.target.value); syncUI(); }));
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
