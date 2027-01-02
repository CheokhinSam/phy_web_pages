/**
 * 🔦 光的直線傳播：影與針孔成像（暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.pinhole;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { mode: 'pinhole', view: 'realistic', u: 24, v: 20, h: 9, d: 2, running: false, dir: 1 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} \\frac{h\'}{h} &= -\\frac{v}{u} \\\\ b &= d\\left(1 + \\frac{v}{u}\\right) \\end{aligned}';

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;

    cp.innerHTML = `
      <div class="control-box"><label><span>實驗模式</span></label><div class="ob-g2 mode"><button type="button" data-m="pinhole">針孔成像</button><button type="button" data-m="shadow">本影與半影</button></div></div>
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><label for="phU"><span>物距 <i>u</i></span><span class="val"><span id="phUVal">24</span> cm</span></label><input type="range" id="phU" min="10" max="40" step="1" value="24"></div>
      <div class="control-box"><label for="phV"><span>屏距 <i>v</i></span><span class="val"><span id="phVVal">20</span> cm</span></label><input type="range" id="phV" min="10" max="40" step="1" value="20"></div>
      <div class="control-box"><label for="phH"><span>物體高度 / 障礙物半徑</span><span class="val"><span id="phHVal">9</span> cm</span></label><input type="range" id="phH" min="4" max="14" step="1" value="9"></div>
      <div class="control-box"><label for="phD"><span>孔徑 / 光源半徑 <i>d</i></span><span class="val"><span id="phDVal">2</span> cm</span></label><input type="range" id="phD" min="0.5" max="6" step="0.5" value="2"></div>
      <div class="ob-fm" id="phFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="phWrap"><canvas class="ob-canvas" id="phCv"></canvas><div class="ob-badge" id="phBd"><span class="dot"></span><span id="phBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">物距 u</span><div class="card-num-wrapper"><span class="card-num" id="phC1">24</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">屏距 v</span><div class="card-num-wrapper"><span class="card-num" id="phC2">20</span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label" id="phC3L">放大率 |m|</span><div class="card-num-wrapper"><span class="card-num" id="phC3">0.83</span><span class="card-unit" id="phC3U">×</span></div></div>
      <div class="data-card highlight"><span class="card-label" id="phC4L">像高 h'</span><div class="card-num-wrapper"><span class="card-num" id="phC4">-7.5</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label" id="phC5L">模糊圈直徑</span><div class="card-num-wrapper"><span class="card-num" id="phC5">3.7</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">像性質</span><div class="card-num-wrapper"><span class="card-num" id="phC6" style="font-size:1rem;">倒立實像</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === state.mode));
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('phU').value = state.u; $('phUVal').textContent = Math.round(state.u);
        $('phV').value = state.v; $('phVVal').textContent = Math.round(state.v);
        $('phH').value = state.h; $('phHVal').textContent = state.h;
        $('phD').value = state.d; $('phDVal').textContent = state.d.toFixed(1);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('phFm'), FORMULA, "h'/h = -v/u");
    }

    function draw() {
        const real = state.view === 'realistic';
        $('phBd').classList.toggle('sch', !real);
        $('phBdTxt').textContent = `${state.mode === 'pinhole' ? '針孔成像' : '本影與半影'} · ${real ? '暗室光學桌' : '示意圖'}`;
        const { ctx, W, H } = OB.fitCanvas($('phWrap'), $('phCv'));
        OB.drawBg(ctx, W, H, real);
        const fg = real ? '#e2e8f0' : '#0f172a', midY = H * 0.52;
        const pxPerCm = Math.min((W - 140) / 80, (H * 0.36) / 14);
        const xHole = W * 0.5, xObj = xHole - state.u * pxPerCm, xScr = xHole + state.v * pxPerCm;

        if (state.mode === 'pinhole') {
            const im = Kit.image({ u: state.u, v: state.v, h: state.h, d: state.d });
            $('phC1').textContent = Math.round(state.u); $('phC2').textContent = Math.round(state.v);
            $('phC3L').textContent = '放大率 |m|'; $('phC3').textContent = im.mag.toFixed(2); $('phC3U').textContent = '×';
            $('phC4L').textContent = "像高 h'"; $('phC4').textContent = im.hImg.toFixed(1);
            $('phC5L').textContent = '模糊圈直徑'; $('phC5').textContent = im.blurD.toFixed(1);
            $('phC6').textContent = '倒立實像';

            // Axis & baffle
            ctx.strokeStyle = real ? 'rgba(148,163,184,0.35)' : '#94a3b8'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(40, midY); ctx.lineTo(W - 40, midY); ctx.stroke();
            const holeHalf = Math.max(3, state.d * pxPerCm * 0.7);
            ctx.fillStyle = real ? '#475569' : '#0f172a';
            ctx.fillRect(xHole - 5, midY - 150, 10, 150 - holeHalf);
            ctx.fillRect(xHole - 5, midY + holeHalf, 10, 150 - holeHalf);
            // Screen
            ctx.fillStyle = real ? '#e2e8f0' : '#334155'; ctx.fillRect(xScr, midY - 140, 8, 280);
            // Object & image arrows
            const hPx = state.h * pxPerCm, hiPx = im.hImg * pxPerCm;
            OB.drawArrowObj(ctx, xObj, midY, hPx, '#f59e0b', false, '物體', fg);
            OB.drawArrowObj(ctx, xScr - 6, midY, hiPx, '#38bdf8', false, '倒立實像', fg);
            // Rays with arrows
            OB.drawRay(ctx, xObj, midY - hPx, xHole, midY, real ? '#fbbf24' : '#d97706', real, false);
            OB.drawRay(ctx, xHole, midY, xScr - 6, midY - hiPx, real ? '#fbbf24' : '#d97706', real, false);
            OB.drawRay(ctx, xObj, midY, xHole, midY, real ? '#38bdf8' : '#0284c7', real, false);
            OB.drawRay(ctx, xHole, midY, xScr - 6, midY, real ? '#38bdf8' : '#0284c7', real, false);
        } else {
            const sh = Kit.shadow({ dObj: state.u, dScr: state.u + state.v, rSrc: state.d, rObj: state.h * 0.6 });
            $('phC1').textContent = Math.round(state.u); $('phC2').textContent = Math.round(state.v);
            $('phC3L').textContent = '本影半徑'; $('phC3').textContent = sh.rUmbra.toFixed(1); $('phC3U').textContent = 'cm';
            $('phC4L').textContent = '半影半徑'; $('phC4').textContent = sh.rPenumbra.toFixed(1);
            $('phC5L').textContent = '光源半徑'; $('phC5').textContent = state.d.toFixed(1);
            $('phC6').textContent = sh.hasUmbra ? '本影+半影' : '僅剩半影';

            const rSrc = state.d * pxPerCm, rObj = state.h * 0.6 * pxPerCm;
            ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(xObj, midY, Math.max(4, rSrc), 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#475569'; ctx.fillRect(xHole - 6, midY - rObj, 12, rObj * 2);
            // Umbra & penumbra on screen
            const rU = Math.min(140, sh.rUmbra * pxPerCm), rP = Math.min(165, sh.rPenumbra * pxPerCm);
            ctx.fillStyle = 'rgba(100,116,139,0.5)'; ctx.fillRect(xScr, midY - rP, 12, rP * 2);
            if (rU > 1) { ctx.fillStyle = '#020617'; ctx.fillRect(xScr, midY - rU, 12, rU * 2); }
            OB.drawRay(ctx, xObj, midY - rSrc, xHole, midY - rObj, real ? '#fde047' : '#ca8a04', real, false);
            OB.drawRay(ctx, xHole, midY - rObj, xScr, midY - rU, real ? '#fde047' : '#ca8a04', real, false);
            OB.drawRay(ctx, xObj, midY + rSrc, xHole, midY + rObj, real ? '#fde047' : '#ca8a04', real, false);
            OB.drawRay(ctx, xHole, midY + rObj, xScr, midY + rU, real ? '#fde047' : '#ca8a04', real, false);
            ctx.fillStyle = fg; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left';
            ctx.fillText('本影', xScr + 18, midY + 4); ctx.fillText('半影', xScr + 18, midY - (rU + rP) / 2);
        }
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) {
            state.v += state.dir * dt * 10;
            if (state.v >= 40) { state.v = 40; state.dir = -1; }
            if (state.v <= 10) { state.v = 10; state.dir = 1; }
            $('phV').value = state.v; $('phVVal').textContent = Math.round(state.v);
        }
        draw();
    }

    cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.m; state.running = false; syncUI(); }));
    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); }));
    ['phU', 'phV', 'phH', 'phD'].forEach((id, i) => $(id).addEventListener('input', e => { state[['u', 'v', 'h', 'd'][i]] = parseFloat(e.target.value); syncUI(); }));
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
