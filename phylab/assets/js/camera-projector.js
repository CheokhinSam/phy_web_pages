/**
 * 📷 相機與投影機（對焦與模糊圈 · 暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.cameraProjector;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { mode: 'camera', view: 'realistic', u: 24, f: 7, screenDist: 10, aperture: 4, running: false, dir: 1 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\frac{1}{u} + \\frac{1}{v} = \\frac{1}{f}';

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;
    cp.innerHTML = `
      <div class="control-box"><label><span>光學裝置</span></label><div class="ob-g2 mode"><button type="button" data-m="camera">相機</button><button type="button" data-m="projector">投影機</button></div></div>
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><label for="cpS"><span>底片／布幕距離</span><span class="val"><span id="cpSVal">10.0</span> cm</span></label><input type="range" id="cpS" min="5" max="28" step="0.5" value="10"></div>
      <div class="control-box"><label for="cpA"><span>光圈孔徑</span><span class="val"><span id="cpAVal">4.0</span> cm</span></label><input type="range" id="cpA" min="1" max="8" step="0.5" value="4"></div>
      <div class="ob-fm" id="cpFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="cpWrap"><canvas class="ob-canvas" id="cpCv"></canvas><div class="ob-badge" id="cpBd"><span class="dot"></span><span id="cpBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">物距 u</span><div class="card-num-wrapper"><span class="card-num" id="cpC1">24</span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label">清晰像距 v</span><div class="card-num-wrapper"><span class="card-num" id="cpC2">9.9</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">螢幕距離</span><div class="card-num-wrapper"><span class="card-num" id="cpC3">10.0</span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label">模糊圈</span><div class="card-num-wrapper"><span class="card-num" id="cpC4">0.0</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">對焦狀態</span><div class="card-num-wrapper"><span class="card-num" id="cpC5" style="font-size:1rem;">清晰對焦</span></div></div>
      <div class="data-card"><span class="card-label">放大率 |m|</span><div class="card-num-wrapper"><span class="card-num" id="cpC6">0.41</span><span class="card-unit">×</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === state.mode));
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('cpS').value = state.screenDist; $('cpSVal').textContent = state.screenDist.toFixed(1);
        $('cpA').value = state.aperture; $('cpAVal').textContent = state.aperture.toFixed(1);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('cpFm'), FORMULA, '1/u + 1/v = 1/f');
    }

    function draw() {
        const uUse = state.mode === 'camera' ? 24 : 10;
        const fUse = 7;
        const st = Kit.state({ mode: state.mode, u: uUse, f: fUse, screenDist: state.screenDist, aperture: state.aperture });
        const real = state.view === 'realistic';
        $('cpBd').classList.toggle('sch', !real);
        $('cpBdTxt').textContent = `${state.mode === 'camera' ? '相機（縮小實像）' : '投影機（放大實像）'} · ${real ? '暗室光學桌' : '示意圖'}`;
        $('cpC1').textContent = uUse; $('cpC2').textContent = st.v.toFixed(1); $('cpC3').textContent = state.screenDist.toFixed(1);
        $('cpC4').textContent = st.blur.toFixed(2); $('cpC5').textContent = st.sharp ? '清晰對焦' : '離焦模糊'; $('cpC6').textContent = Math.abs(st.mag).toFixed(2);

        const { ctx, W, H } = OB.fitCanvas($('cpWrap'), $('cpCv'));
        OB.drawBg(ctx, W, H, real);
        const midY = H * 0.5, lx = W * 0.44, px = Math.min(13, (W * 0.44) / 28);
        const apHalf = state.aperture * 9;
        // Lens
        ctx.fillStyle = real ? 'rgba(56,189,248,0.22)' : 'rgba(14,165,233,0.14)';
        ctx.strokeStyle = real ? '#7dd3fc' : '#0284c7'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(lx, midY, 10, Math.max(24, apHalf + 14), 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        const ox = lx - uUse * px, vx = lx + st.v * px, sx = lx + state.screenDist * px;
        OB.drawRay(ctx, ox, midY, lx, midY - apHalf, real ? '#fbbf24' : '#d97706', real, false);
        OB.drawRay(ctx, ox, midY, lx, midY + apHalf, real ? '#fbbf24' : '#d97706', real, false);
        const endX = Math.max(vx, sx) + 28;
        const slope = apHalf / (vx - lx);
        OB.drawRay(ctx, lx, midY - apHalf, endX, midY - apHalf + slope * (endX - lx), real ? '#38bdf8' : '#0284c7', real, false);
        OB.drawRay(ctx, lx, midY + apHalf, endX, midY + apHalf - slope * (endX - lx), real ? '#38bdf8' : '#0284c7', real, false);

        // Screen plane
        ctx.fillStyle = st.sharp ? '#22c55e' : '#ef4444'; ctx.fillRect(sx - 3, midY - 120, 6, 240);
        ctx.fillStyle = real ? '#e2e8f0' : '#0f172a'; ctx.font = '700 11.5px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(st.sharp ? '對焦清晰' : `模糊圈 ${st.blur.toFixed(1)}cm`, sx, midY - 130);
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) {
            state.screenDist += state.dir * dt * 6;
            if (state.screenDist >= 26) { state.screenDist = 26; state.dir = -1; }
            if (state.screenDist <= 6)  { state.screenDist = 6;  state.dir = 1; }
            $('cpS').value = state.screenDist; $('cpSVal').textContent = state.screenDist.toFixed(1);
        }
        draw();
    }

    cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.m; state.screenDist = b.dataset.m === 'camera' ? 10 : 23; state.running = false; syncUI(); }));
    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); }));
    $('cpS').addEventListener('input', e => { state.screenDist = parseFloat(e.target.value); syncUI(); });
    $('cpA').addEventListener('input', e => { state.aperture = parseFloat(e.target.value); syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
