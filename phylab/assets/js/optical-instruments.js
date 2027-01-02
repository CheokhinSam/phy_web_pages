/**
 * 🔭 光學儀器（顯微鏡、開普勒望遠鏡 · 暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.instruments;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { mode: 'telescope', view: 'realistic', fObj: 24, fEye: 6, running: false };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} M_{\\text{望}} &= \\frac{f_{\\text{物}}}{f_{\\text{目}}} \\\\ M_{\\text{顯}} &= M_{\\text{物}} \\times M_{\\text{目}} \\end{aligned}';

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;
    cp.innerHTML = `
      <div class="control-box"><label><span>光學儀器</span></label><div class="ob-g2 mode"><button type="button" data-m="telescope">開普勒望遠鏡</button><button type="button" data-m="microscope">顯微鏡</button></div></div>
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><label for="oiFo"><span>物鏡焦距 <i>f</i><sub>物</sub></span><span class="val"><span id="oiFoVal">24</span> cm</span></label><input type="range" id="oiFo" min="12" max="36" step="2" value="24"></div>
      <div class="control-box"><label for="oiFe"><span>目鏡焦距 <i>f</i><sub>目</sub></span><span class="val"><span id="oiFeVal">6</span> cm</span></label><input type="range" id="oiFe" min="3" max="12" step="1" value="6"></div>
      <div class="ob-fm" id="oiFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="oiWrap"><canvas class="ob-canvas" id="oiCv"></canvas><div class="ob-badge" id="oiBd"><span class="dot"></span><span id="oiBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">儀器類型</span><div class="card-num-wrapper"><span class="card-num" id="oiC1" style="font-size:1rem;">望遠鏡</span></div></div>
      <div class="data-card"><span class="card-label">物鏡焦距</span><div class="card-num-wrapper"><span class="card-num" id="oiC2">24</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">目鏡焦距</span><div class="card-num-wrapper"><span class="card-num" id="oiC3">6</span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label">總放大率 M</span><div class="card-num-wrapper"><span class="card-num" id="oiC4">4.0</span><span class="card-unit">×</span></div></div>
      <div class="data-card"><span class="card-label">鏡筒參考長</span><div class="card-num-wrapper"><span class="card-num" id="oiC5">30</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">最終像</span><div class="card-num-wrapper"><span class="card-num" id="oiC6" style="font-size:1rem;">倒立虛像</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === state.mode));
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('oiFo').value = state.fObj; $('oiFoVal').textContent = state.fObj;
        $('oiFe').value = state.fEye; $('oiFeVal').textContent = state.fEye;
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('oiFm'), FORMULA, 'M = f物 / f目');
    }

    function draw() {
        const isTele = state.mode === 'telescope';
        const st = isTele ? Kit.telescope({ fObj: state.fObj, fEye: state.fEye }) : Kit.microscope({ fObj: 2.0, fEye: state.fEye, uObj: 2.35 });
        const real = state.view === 'realistic';
        $('oiBd').classList.toggle('sch', !real);
        $('oiBdTxt').textContent = `${isTele ? '開普勒望遠鏡' : '複式顯微鏡'} · ${real ? '暗室光學桌' : '示意圖'}`;
        $('oiC1').textContent = isTele ? '望遠鏡' : '顯微鏡';
        $('oiC2').textContent = isTele ? state.fObj : '2.0';
        $('oiC3').textContent = state.fEye;
        $('oiC4').textContent = st.mag.toFixed(1);
        $('oiC5').textContent = st.tubeL.toFixed(0);

        const { ctx, W, H } = OB.fitCanvas($('oiWrap'), $('oiCv'));
        OB.drawBg(ctx, W, H, real);
        const midY = H * 0.52, xObjL = W * 0.28, xEyeL = W * 0.72, xMid = isTele ? xObjL + (xEyeL - xObjL) * (state.fObj / (state.fObj + state.fEye)) : xEyeL - 70;
        const fg = real ? '#e2e8f0' : '#0f172a';
        ctx.strokeStyle = real ? 'rgba(148,163,184,0.35)' : '#94a3b8'; ctx.beginPath(); ctx.moveTo(30, midY); ctx.lineTo(W - 30, midY); ctx.stroke();

        // Objective & Eyepiece convex lenses
        for (const [lx, hL, lbl] of [[xObjL, 96, '物鏡'], [xEyeL, 76, '目鏡']]) {
            ctx.fillStyle = real ? 'rgba(56,189,248,0.22)' : 'rgba(14,165,233,0.12)';
            ctx.strokeStyle = real ? '#7dd3fc' : '#0284c7'; ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.ellipse(lx, midY, 10, hL, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = fg; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(lbl, lx, midY + hL + 20);
        }

        // Intermediate real inverted image
        OB.drawArrowObj(ctx, xMid, midY, -54, '#f59e0b', false, '中間實像', fg);
        OB.drawRay(ctx, 40, midY - 40, xObjL, midY - 40, real ? '#fbbf24' : '#d97706', real, false);
        OB.drawRay(ctx, xObjL, midY - 40, xMid, midY + 54, real ? '#fbbf24' : '#d97706', real, false);
        OB.drawRay(ctx, xMid, midY + 54, xEyeL, midY + 54, real ? '#38bdf8' : '#0284c7', real, false);
        OB.drawRay(ctx, xEyeL, midY + 54, W - 36, midY + 12, real ? '#38bdf8' : '#0284c7', real, false);
    }

    cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.m; syncUI(); draw(); }));
    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); draw(); }));
    ['oiFo', 'oiFe'].forEach((id, i) => $(id).addEventListener('input', e => { state[['fObj', 'fEye'][i]] = parseFloat(e.target.value); syncUI(); draw(); }));
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); draw(); });
    syncUI(); draw();
})();
