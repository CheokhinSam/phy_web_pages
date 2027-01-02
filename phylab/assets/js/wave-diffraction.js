/**
 * 🌊 水波的繞射（光學水波槽 ↔ 示意圖雙模式 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.WavesKit && window.WavesKit.diffraction;
    if (!Kit) return;

    const DEFAULTS = { obstacle: 'slit', view: 'realistic', a: 36, lambda: 28, running: false, t: 0 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} \\sin\\theta &\\approx \\frac{\\lambda}{a} \\\\ a \\lesssim \\lambda &: \\text{顯著繞射} \\end{aligned}';

    const style = document.createElement('style');
    style.textContent = `
      .wd-g2 { display:grid; grid-template-columns:1fr 1fr; gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .wd-g2 button { appearance:none; cursor:pointer; border:0; background:transparent; color:#475569; padding:6px 4px; border-radius:4px; font-family:inherit; font-weight:700; font-size:.73rem; }
      .wd-g2.mode button.on { background:#1e3a5f; color:#fff; }
      .wd-g2.view button.on { background:#0f766e; color:#fff; }
      .wd-pri { width:100%; margin-bottom:6px; appearance:none; cursor:pointer; background:#0f766e; color:#fff; border:0; border-radius:4px; padding:9px 12px; font-family:inherit; font-weight:700; font-size:.86rem; }
      .wd-sec { width:100%; appearance:none; cursor:pointer; background:#fff; color:#1e293b; border:1px solid #cbd5e1; border-radius:4px; padding:8px 12px; font-family:inherit; font-weight:600; font-size:.84rem; }
      .wd-fm { background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:7px 4px 10px; margin-top:6px; overflow:hidden; text-align:center; }
      .wd-fm .katex { font-size:.83em !important; }
      .ls-stage { background:#0b1320 !important; padding:0 !important; }
      .ls-stage .canvas-wrapper { position:relative !important; width:100% !important; height:100% !important; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:hidden !important; }
      #wdWrap { position:relative; width:100%; height:100%; min-height:460px; overflow:hidden; }
      #wdCanvas { display:block; width:100%; height:100%; }
      .wd-badge { position:absolute; top:10px; left:10px; z-index:4; display:inline-flex; align-items:center; gap:7px; padding:5px 11px; border-radius:999px; background:rgba(255,255,255,.92); border:1px solid rgba(15,23,42,.14); font-size:11.5px; font-weight:700; color:#0f172a; pointer-events:none; }
      .wd-badge .dot { width:8px; height:8px; border-radius:50%; background:#0f766e; }
      .wd-badge.sch .dot { background:#1e3a5f; }
    `;
    document.head.appendChild(style);

    const cp = document.getElementById('controlPanel');
    const sw = document.querySelector('.ls-stage .canvas-wrapper');
    const cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;

    cp.innerHTML = `
      <div class="control-box"><label><span>障礙物類型</span></label>
        <div class="wd-g2 mode"><button type="button" data-m="slit">單縫繞射</button><button type="button" data-m="edge">障礙物邊緣</button></div>
      </div>
      <div class="control-box"><label><span>顯示風格</span></label>
        <div class="wd-g2 view"><button type="button" data-view="realistic">光學水波槽</button><button type="button" data-view="schematic">示意圖</button></div>
      </div>
      <div class="control-box" id="wdABox"><label for="wdA"><span>狹縫寬度 <i>a</i></span><span class="val"><span id="wdAVal">36</span> mm</span></label><input type="range" id="wdA" min="16" max="120" step="2" value="36"></div>
      <div class="control-box"><label for="wdLam"><span>波長 <i>λ</i></span><span class="val"><span id="wdLamVal">28</span> mm</span></label><input type="range" id="wdLam" min="14" max="54" step="2" value="28"></div>
      <div class="wd-fm" id="wdFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="wd-pri">開始</button><button type="button" id="resetBtn" class="wd-sec">重設</button></div>`;
    sw.innerHTML = `<div id="wdWrap"><canvas id="wdCanvas"></canvas><div class="wd-badge" id="wdBadge"><span class="dot"></span><span id="wdBadgeTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">狹縫寬度 a</span><div class="card-num-wrapper"><span class="card-num" id="wdC1">36</span><span class="card-unit">mm</span></div></div>
      <div class="data-card"><span class="card-label">波長 λ</span><div class="card-num-wrapper"><span class="card-num" id="wdC2">28</span><span class="card-unit">mm</span></div></div>
      <div class="data-card highlight"><span class="card-label">比值 a / λ</span><div class="card-num-wrapper"><span class="card-num" id="wdC3">1.29</span></div></div>
      <div class="data-card highlight"><span class="card-label">繞射程度</span><div class="card-num-wrapper"><span class="card-num" id="wdC4" style="font-size:1.05rem;">顯著</span></div></div>
      <div class="data-card"><span class="card-label">發散半角 θ</span><div class="card-num-wrapper"><span class="card-num" id="wdC5">51.1</span><span class="card-unit">°</span></div></div>
      <div class="data-card"><span class="card-label">時間 t</span><div class="card-num-wrapper"><span class="card-num" id="wdC6">0.00</span><span class="card-unit">s</span></div></div>`;

    const $ = id => document.getElementById(id);
    const off = document.createElement('canvas');
    off.width = 220; off.height = 136;
    const octx = off.getContext('2d');
    const imgData = octx.createImageData(off.width, off.height);

    function syncUI() {
        cp.querySelectorAll('.wd-g2.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === state.obstacle));
        cp.querySelectorAll('.wd-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('wdABox').style.opacity = state.obstacle === 'edge' ? '0.42' : '1';
        $('wdA').value = state.a; $('wdAVal').textContent = state.a;
        $('wdLam').value = state.lambda; $('wdLamVal').textContent = state.lambda;
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        $('wdFm').innerHTML = (window.katex && window.katex.renderToString) ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : 'sinθ ≈ λ / a';
    }

    function draw() {
        const p = Kit.params({ a: state.a, lambda: state.lambda, v: 60 });
        const real = state.view === 'realistic';
        $('wdBadge').classList.toggle('sch', !real);
        $('wdBadgeTxt').textContent = `${state.obstacle === 'slit' ? '單縫繞射' : '邊緣繞射'} · ${real ? '光學水波槽' : '示意圖'}`;
        $('wdC1').textContent = state.obstacle === 'edge' ? '—' : state.a;
        $('wdC2').textContent = state.lambda;
        $('wdC3').textContent = state.obstacle === 'edge' ? '—' : p.ratio.toFixed(2);
        $('wdC4').textContent = state.obstacle === 'edge' ? '邊緣彎折' : (p.strongDiffraction ? '顯著繞射' : '較弱');
        $('wdC5').textContent = state.obstacle === 'edge' ? '—' : p.spreadDeg.toFixed(1);
        $('wdC6').textContent = state.t.toFixed(2);

        const wrap = $('wdWrap'), cv = $('wdCanvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth), H = Math.max(300, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const ow = off.width, oh = off.height;
        const bx = ow * 0.34;
        const slitPx = (state.a / 220) * oh * 1.45;
        const s1 = state.obstacle === 'edge' ? oh * 0.48 : (oh * 0.5 - slitPx / 2);
        const s2 = state.obstacle === 'edge' ? oh : (oh * 0.5 + slitPx / 2);
        const k = (2 * Math.PI) / ((state.lambda / 220) * ow * 0.85);
        const omega = 2 * Math.PI * 1.25;
        const data = imgData.data;

        for (let py = 0; py < oh; py++) {
            for (let px = 0; px < ow; px++) {
                const idx = (py * ow + px) * 4;
                const val = Kit.evalField(s1, s2, k, omega, px, py, state.t, bx, state.obstacle);
                const c = Math.max(-1, Math.min(1, val));
                const crest = Math.pow(Math.max(0, c), 1.45);
                if (real) {
                    data[idx]     = Math.round(10 + crest * 155 + (c + 1) * 10);
                    data[idx + 1] = Math.round(34 + crest * 208 + (c + 1) * 26);
                    data[idx + 2] = Math.round(58 + crest * 195 + (c + 1) * 32);
                    data[idx + 3] = 255;
                } else {
                    const shade = 255 - Math.round(crest * 165);
                    data[idx] = shade; data[idx + 1] = Math.min(255, shade + 24); data[idx + 2] = 255; data[idx + 3] = 255;
                }
            }
        }
        octx.putImageData(imgData, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(off, 0, 0, W, H);

        // Draw steel barrier with opening
        const BX = (bx / ow) * W, S1 = (s1 / oh) * H, S2 = (s2 / oh) * H;
        ctx.fillStyle = real ? '#475569' : '#0f172a';
        ctx.strokeStyle = real ? '#cbd5e1' : '#0f172a'; ctx.lineWidth = 1.5;
        ctx.fillRect(BX - 6, 0, 12, S1); ctx.strokeRect(BX - 6, 0, 12, S1);
        if (state.obstacle === 'slit') {
            ctx.fillRect(BX - 6, S2, 12, H - S2); ctx.strokeRect(BX - 6, S2, 12, H - S2);
        }
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) state.t += dt;
        draw();
    }

    cp.querySelectorAll('.wd-g2.mode button').forEach(b => b.addEventListener('click', () => { state.obstacle = b.dataset.m; syncUI(); }));
    cp.querySelectorAll('.wd-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('wdA').addEventListener('input', e => { state.a = parseFloat(e.target.value); syncUI(); });
    $('wdLam').addEventListener('input', e => { state.lambda = parseFloat(e.target.value); syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false, t: 0 }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
