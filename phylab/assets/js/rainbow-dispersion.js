/**
 * 🌈 彩虹與水滴中的色散（主虹／副虹 · 暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.rainbow;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { order: 1, b: 0.86, view: 'realistic', running: false, dir: 1 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} \\text{主虹} &: \\approx 42^\\circ\\text{ (反射1次)} \\\\ \\text{副虹} &: \\approx 51^\\circ\\text{ (反射2次)} \\end{aligned}';

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;
    cp.innerHTML = `
      <div class="control-box"><label><span>虹類型</span></label><div class="ob-g2 mode"><button type="button" data-m="1">主虹 (虹)</button><button type="button" data-m="2">副虹 (霓)</button></div></div>
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><label for="rbB"><span>撞擊參數 <i>b</i></span><span class="val"><span id="rbBVal">0.86</span></span></label><input type="range" id="rbB" min="0.20" max="0.96" step="0.02" value="0.86"></div>
      <div class="ob-fm" id="rbFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="rbWrap"><canvas class="ob-canvas" id="rbCv"></canvas><div class="ob-badge" id="rbBd"><span class="dot"></span><span id="rbBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">內反射次數</span><div class="card-num-wrapper"><span class="card-num" id="rbC1">1</span><span class="card-unit">次</span></div></div>
      <div class="data-card"><span class="card-label">入射角 i</span><div class="card-num-wrapper"><span class="card-num" id="rbC2">59.3</span><span class="card-unit">°</span></div></div>
      <div class="data-card highlight"><span class="card-label">紅光出射角</span><div class="card-num-wrapper"><span class="card-num" id="rbC3">42.3</span><span class="card-unit">°</span></div></div>
      <div class="data-card highlight"><span class="card-label">紫光出射角</span><div class="card-num-wrapper"><span class="card-num" id="rbC4">40.5</span><span class="card-unit">°</span></div></div>
      <div class="data-card"><span class="card-label">色散順序</span><div class="card-num-wrapper"><span class="card-num" id="rbC5" style="font-size:1rem;">外紅內紫</span></div></div>
      <div class="data-card"><span class="card-label">撞擊參數 b</span><div class="card-num-wrapper"><span class="card-num" id="rbC6">0.86</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.classList.toggle('on', Number(b.dataset.m) === state.order));
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('rbB').value = state.b; $('rbBVal').textContent = state.b.toFixed(2);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('rbFm'), FORMULA, '主虹 42° / 副虹 51°');
    }

    function draw() {
        const dR = Kit.droplet({ b: state.b, n: 1.331, order: state.order });
        const dV = Kit.droplet({ b: state.b, n: 1.344, order: state.order });
        const real = state.view === 'realistic';
        $('rbBd').classList.toggle('sch', !real);
        $('rbBdTxt').textContent = `${state.order === 1 ? '主虹（外紅內紫）' : '副虹（外紫內紅）'} · ${real ? '暗室光學桌' : '示意圖'}`;
        $('rbC1').textContent = state.order;
        $('rbC2').textContent = dR.iDeg.toFixed(1);
        $('rbC3').textContent = Math.abs(dR.exitAngleDeg).toFixed(1);
        $('rbC4').textContent = Math.abs(dV.exitAngleDeg).toFixed(1);
        $('rbC5').textContent = state.order === 1 ? '外紅內紫' : '外紫內紅';
        $('rbC6').textContent = state.b.toFixed(2);

        const { ctx, W, H } = OB.fitCanvas($('rbWrap'), $('rbCv'));
        OB.drawBg(ctx, W, H, real);
        const cx = W * 0.52, cy = H * 0.52, R = Math.min(W, H) * 0.30;
        ctx.fillStyle = real ? 'rgba(56,189,248,0.20)' : 'rgba(14,165,233,0.12)';
        ctx.strokeStyle = real ? '#7dd3fc' : '#0284c7'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        const yOff = state.order === 1 ? -state.b * R * 0.72 : state.b * R * 0.72;
        const hx = cx - Math.sqrt(Math.max(10, R * R - yOff * yOff)), hy = cy + yOff;
        OB.drawRay(ctx, 48, hy, hx, hy, real ? '#ffffff' : '#334155', real, false);

        for (const [d, col, dy] of [[dR, '#ef4444', 0], [dV, '#8b5cf6', 6]]) {
            const pBack = { x: cx + R * 0.96, y: cy + dy - (state.order === 1 ? 14 : -14) };
            const pOut = { x: cx - R * 0.62, y: cy - yOff * 0.85 + dy };
            OB.drawRay(ctx, hx, hy, pBack.x, pBack.y, col, real, false);
            OB.drawRay(ctx, pBack.x, pBack.y, pOut.x, pOut.y, col, real, false);
            const ang = (state.order === 1 ? 1 : -1) * Math.abs(d.exitAngleDeg) * Math.PI / 180;
            OB.drawRay(ctx, pOut.x, pOut.y, pOut.x - Math.cos(ang) * 190, pOut.y + Math.sin(ang) * 190, col, real, false);
        }
    }

    cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.addEventListener('click', () => { state.order = Number(b.dataset.m); syncUI(); draw(); }));
    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); draw(); }));
    $('rbB').addEventListener('input', e => { state.b = parseFloat(e.target.value); syncUI(); draw(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); draw(); });
    syncUI(); draw();
})();
