/**
 * 💧 實深與視深（多層平行介質 · 暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.apparentDepth;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { count: 2, d1: 12, n1: 1.33, d2: 8, n2: 1.50, view: 'realistic', running: false };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = "h' = \\sum \\frac{d_i}{n_i}";

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;
    cp.innerHTML = `
      <div class="control-box"><label><span>介質層數</span></label><div class="ob-g2 mode"><button type="button" data-m="1">單層</button><button type="button" data-m="2">雙層</button></div></div>
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><label for="adD1"><span>層 1 厚度 <i>d</i>₁</span><span class="val"><span id="adD1Val">12</span> cm</span></label><input type="range" id="adD1" min="4" max="20" step="1" value="12"></div>
      <div class="control-box"><label for="adN1"><span>層 1 折射率 <i>n</i>₁</span><span class="val"><span id="adN1Val">1.33</span></span></label><input type="range" id="adN1" min="1.10" max="1.80" step="0.01" value="1.33"></div>
      <div class="control-box" id="adL2"><label for="adD2"><span>層 2 厚度 <i>d</i>₂</span><span class="val"><span id="adD2Val">8</span> cm</span></label><input type="range" id="adD2" min="4" max="16" step="1" value="8"></div>
      <div class="ob-fm" id="adFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="adWrap"><canvas class="ob-canvas" id="adCv"></canvas><div class="ob-badge" id="adBd"><span class="dot"></span><span id="adBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">介質層數</span><div class="card-num-wrapper"><span class="card-num" id="adC1">2</span><span class="card-unit">層</span></div></div>
      <div class="data-card"><span class="card-label">實深 h</span><div class="card-num-wrapper"><span class="card-num" id="adC2">20.0</span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label">視深 h'</span><div class="card-num-wrapper"><span class="card-num" id="adC3">14.4</span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label">上移量 Δh</span><div class="card-num-wrapper"><span class="card-num" id="adC4">5.6</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">有效折射率</span><div class="card-num-wrapper"><span class="card-num" id="adC5">1.39</span></div></div>
      <div class="data-card"><span class="card-label">像性質</span><div class="card-num-wrapper"><span class="card-num" id="adC6" style="font-size:1rem;">正立虛像</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.classList.toggle('on', Number(b.dataset.m) === state.count));
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('adL2').classList.toggle('ob-hide', state.count < 2);
        $('adD1').value = state.d1; $('adD1Val').textContent = state.d1;
        $('adN1').value = state.n1; $('adN1Val').textContent = state.n1.toFixed(2);
        $('adD2').value = state.d2; $('adD2Val').textContent = state.d2;
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('adFm'), FORMULA, "h' = Σ(dᵢ/nᵢ)");
    }

    function draw() {
        const list = [{ d: state.d1, n: state.n1 }];
        if (state.count === 2) list.push({ d: state.d2, n: state.n2 });
        const res = Kit.layers(list);
        const real = state.view === 'realistic';
        $('adBd').classList.toggle('sch', !real);
        $('adBdTxt').textContent = `實深與視深（${state.count} 層）· ${real ? '暗室光學桌' : '示意圖'}`;
        $('adC1').textContent = state.count;
        $('adC2').textContent = res.realDepth.toFixed(1);
        $('adC3').textContent = res.appDepth.toFixed(1);
        $('adC4').textContent = res.shift.toFixed(1);
        $('adC5').textContent = (res.realDepth / res.appDepth).toFixed(2);

        const { ctx, W, H } = OB.fitCanvas($('adWrap'), $('adCv'));
        OB.drawBg(ctx, W, H, real);
        const topY = H * 0.28, px = Math.min(11, (H * 0.56) / 36);
        const tankL = W * 0.2, tankW = W * 0.6;
        let curY = topY;
        const colors = ['rgba(56,189,248,0.22)', 'rgba(167,139,250,0.24)'];
        list.forEach((l, i) => {
            const lh = l.d * px;
            ctx.fillStyle = colors[i]; ctx.fillRect(tankL, curY, tankW, lh);
            ctx.strokeStyle = real ? '#7dd3fc' : '#0f172a'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(tankL, curY); ctx.lineTo(tankL + tankW, curY); ctx.stroke();
            ctx.fillStyle = real ? '#e2e8f0' : '#0f172a'; ctx.font = '700 11.5px "Noto Sans TC", sans-serif';
            ctx.fillText(`層 ${i + 1}: d=${l.d}cm, n=${l.n.toFixed(2)}`, tankL + 12, curY + 20);
            curY += lh;
        });
        const coinX = W * 0.45, coinY = curY, appY = topY + res.appDepth * px;
        ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(coinX, coinY, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = real ? 'rgba(56,189,248,0.75)' : '#0284c7'; ctx.beginPath(); ctx.arc(coinX, appY, 7, 0, Math.PI * 2); ctx.fill();
        // Ray from coin emerging to air and virtual dashed extension back to apparent coin
        const hitX = coinX + 54;
        OB.drawRay(ctx, coinX, coinY, hitX, topY, real ? '#fbbf24' : '#d97706', real, false);
        OB.drawRay(ctx, hitX, topY, hitX + 74, topY - 82, real ? '#38bdf8' : '#0284c7', real, false);
        OB.drawRay(ctx, hitX, topY, coinX, appY, real ? '#38bdf8' : '#0284c7', real, true);
        ctx.fillStyle = real ? '#e2e8f0' : '#0f172a'; ctx.font = '700 11.5px "Noto Sans TC", sans-serif';
        ctx.fillText(`實深 ${res.realDepth.toFixed(1)} cm`, coinX - 88, coinY + 4);
        ctx.fillText(`視深 ${res.appDepth.toFixed(1)} cm`, coinX - 88, appY + 4);
    }

    cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.addEventListener('click', () => { state.count = Number(b.dataset.m); syncUI(); draw(); }));
    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); draw(); }));
    ['adD1', 'adN1', 'adD2'].forEach((id, i) => $(id).addEventListener('input', e => { state[['d1', 'n1', 'd2'][i]] = parseFloat(e.target.value); syncUI(); draw(); }));
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); draw(); });
    syncUI(); draw();
})();
