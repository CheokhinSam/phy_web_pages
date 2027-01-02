/**
 * 💧 水波的干涉（光學水波槽 ↔ 示意圖雙模式 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.WavesKit && window.WavesKit.interference;
    if (!Kit) return;

    const DEFAULTS = { phase: 'in', view: 'realistic', d: 68, lambda: 22, showLines: true, running: false, t: 0 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} \\text{腹線} &: |r_1 - r_2| = m\\lambda \\\\ \\text{節線} &: |r_1 - r_2| = (m+\\tfrac{1}{2})\\lambda \\end{aligned}';

    const style = document.createElement('style');
    style.textContent = `
      .wi-g2 { display:grid; grid-template-columns:1fr 1fr; gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .wi-g2 button { appearance:none; cursor:pointer; border:0; background:transparent; color:#475569; padding:6px 4px; border-radius:4px; font-family:inherit; font-weight:700; font-size:.73rem; }
      .wi-g2.mode button.on { background:#1e3a5f; color:#fff; }
      .wi-g2.view button.on { background:#0f766e; color:#fff; }
      .wi-chip { appearance:none; cursor:pointer; display:inline-flex; align-items:center; gap:7px; width:100%; border:1px solid #cbd5e1; background:#fff; color:#475569; border-radius:4px; padding:6px 9px; font-family:inherit; font-size:.76rem; font-weight:600; text-align:left; }
      .wi-chip .box { width:13px; height:13px; border-radius:3px; border:1.5px solid #94a3b8; display:grid; place-items:center; flex-shrink:0; }
      .wi-chip.on { color:#0f172a; border-color:#0f766e; background:#f0fdfa; }
      .wi-chip.on .box { background:#0f766e; border-color:#0f766e; }
      .wi-chip.on .box::after { content:""; width:7px; height:4px; border-left:2px solid #fff; border-bottom:2px solid #fff; transform:rotate(-45deg) translate(0.5px,-1px); }
      .wi-pri { width:100%; margin-bottom:6px; appearance:none; cursor:pointer; background:#0f766e; color:#fff; border:0; border-radius:4px; padding:9px 12px; font-family:inherit; font-weight:700; font-size:.86rem; }
      .wi-sec { width:100%; appearance:none; cursor:pointer; background:#fff; color:#1e293b; border:1px solid #cbd5e1; border-radius:4px; padding:8px 12px; font-family:inherit; font-weight:600; font-size:.84rem; }
      .wi-fm { background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:7px 4px 10px; margin-top:6px; overflow:hidden; text-align:center; }
      .wi-fm .katex { font-size:.77em !important; }
      .ls-stage { background:#0b1320 !important; padding:0 !important; }
      .ls-stage .canvas-wrapper { position:relative !important; width:100% !important; height:100% !important; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:hidden !important; }
      #wiWrap { position:relative; width:100%; height:100%; min-height:460px; overflow:hidden; }
      #wiCanvas { display:block; width:100%; height:100%; }
      .wi-badge { position:absolute; top:10px; left:10px; z-index:4; display:inline-flex; align-items:center; gap:7px; padding:5px 11px; border-radius:999px; background:rgba(255,255,255,.92); border:1px solid rgba(15,23,42,.14); font-size:11.5px; font-weight:700; color:#0f172a; pointer-events:none; }
      .wi-badge .dot { width:8px; height:8px; border-radius:50%; background:#0f766e; }
      .wi-badge.sch .dot { background:#1e3a5f; }
    `;
    document.head.appendChild(style);

    const cp = document.getElementById('controlPanel');
    const sw = document.querySelector('.ls-stage .canvas-wrapper');
    const cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;

    cp.innerHTML = `
      <div class="control-box"><label><span>波源相位</span></label>
        <div class="wi-g2 mode"><button type="button" data-m="in">同相波源</button><button type="button" data-m="anti">反相波源</button></div>
      </div>
      <div class="control-box"><label><span>顯示風格</span></label>
        <div class="wi-g2 view"><button type="button" data-view="realistic">光學水波槽</button><button type="button" data-view="schematic">示意圖</button></div>
      </div>
      <div class="control-box"><label for="wiD"><span>波源間距 <i>d</i></span><span class="val"><span id="wiDVal">68</span> mm</span></label><input type="range" id="wiD" min="28" max="120" step="2" value="68"></div>
      <div class="control-box"><label for="wiLam"><span>波長 <i>λ</i></span><span class="val"><span id="wiLamVal">22</span> mm</span></label><input type="range" id="wiLam" min="12" max="42" step="2" value="22"></div>
      <div class="control-box"><button type="button" id="wiLineBtn" class="wi-chip on"><span class="box"></span>顯示中垂線（腹/節參考）</button></div>
      <div class="wi-fm" id="wiFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="wi-pri">開始</button><button type="button" id="resetBtn" class="wi-sec">重設</button></div>`;
    sw.innerHTML = `<div id="wiWrap"><canvas id="wiCanvas"></canvas><div class="wi-badge" id="wiBadge"><span class="dot"></span><span id="wiBadgeTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">波源間距 d</span><div class="card-num-wrapper"><span class="card-num" id="wiC1">68</span><span class="card-unit">mm</span></div></div>
      <div class="data-card"><span class="card-label">波長 λ</span><div class="card-num-wrapper"><span class="card-num" id="wiC2">22</span><span class="card-unit">mm</span></div></div>
      <div class="data-card highlight"><span class="card-label">比值 d / λ</span><div class="card-num-wrapper"><span class="card-num" id="wiC3">3.09</span></div></div>
      <div class="data-card highlight"><span class="card-label">中垂線性質</span><div class="card-num-wrapper"><span class="card-num" id="wiC4" style="font-size:1.05rem;">亮腹線</span></div></div>
      <div class="data-card"><span class="card-label">單側最高階</span><div class="card-num-wrapper"><span class="card-num" id="wiC5">3</span><span class="card-unit">階</span></div></div>
      <div class="data-card"><span class="card-label">時間 t</span><div class="card-num-wrapper"><span class="card-num" id="wiC6">0.00</span><span class="card-unit">s</span></div></div>`;

    const $ = id => document.getElementById(id);
    const off = document.createElement('canvas'); off.width = 216; off.height = 136;
    const octx = off.getContext('2d');
    const imgData = octx.createImageData(off.width, off.height);

    function syncUI() {
        cp.querySelectorAll('.wi-g2.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === state.phase));
        cp.querySelectorAll('.wi-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('wiD').value = state.d; $('wiDVal').textContent = state.d;
        $('wiLam').value = state.lambda; $('wiLamVal').textContent = state.lambda;
        $('wiLineBtn').classList.toggle('on', state.showLines);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        $('wiFm').innerHTML = (window.katex && window.katex.renderToString) ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : '|r₁ − r₂| = mλ';
    }

    function draw() {
        const pd = state.phase === 'anti' ? Math.PI : 0;
        const p = Kit.params({ d: state.d, lambda: state.lambda, v: 45, phaseDiff: pd });
        const real = state.view === 'realistic';
        $('wiBadge').classList.toggle('sch', !real);
        $('wiBadgeTxt').textContent = `${state.phase === 'in' ? '同相波源' : '反相波源'} · ${real ? '光學水波槽' : '示意圖'}`;
        $('wiC1').textContent = state.d;
        $('wiC2').textContent = state.lambda;
        $('wiC3').textContent = p.dOverLambda.toFixed(2);
        $('wiC4').textContent = state.phase === 'in' ? '亮腹線' : '暗節線';
        $('wiC5').textContent = p.maxOrder;
        $('wiC6').textContent = state.t.toFixed(2);

        const wrap = $('wiWrap'), cv = $('wiCanvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth), H = Math.max(300, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const ow = off.width, oh = off.height;
        const dPx = (state.d / 200) * oh * 1.15;
        const s1 = { x: ow * 0.24, y: oh * 0.5 - dPx / 2 };
        const s2 = { x: ow * 0.24, y: oh * 0.5 + dPx / 2 };
        const k = (2 * Math.PI) / ((state.lambda / 200) * ow * 0.65);
        const omega = 2 * Math.PI * 1.25;
        const data = imgData.data;

        for (let py = 0; py < oh; py++) {
            for (let px = 0; px < ow; px++) {
                const idx = (py * ow + px) * 4;
                const val = Kit.evalField(px, py, s1, s2, k, omega, pd, state.t);
                const c = Math.max(-1, Math.min(1, val));
                const crest = Math.pow(Math.max(0, c), 1.4);
                if (real) {
                    data[idx]     = Math.round(8 + crest * 165 + (c + 1) * 10);
                    data[idx + 1] = Math.round(32 + crest * 212 + (c + 1) * 26);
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

        // Center perpendicular bisector reference line
        if (state.showLines) {
            ctx.save();
            ctx.strokeStyle = state.phase === 'in' ? '#facc15' : '#f87171';
            ctx.lineWidth = 2; ctx.setLineDash([7, 5]);
            ctx.beginPath(); ctx.moveTo((s1.x / ow) * W, H * 0.5); ctx.lineTo(W, H * 0.5); ctx.stroke();
            ctx.restore();
            ctx.fillStyle = state.phase === 'in' ? '#fef08a' : '#fecaca';
            ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'right';
            ctx.fillText(state.phase === 'in' ? '中垂線（腹線 Δr = 0）' : '中垂線（節線 Δr = 0，反相抵消）', W - 18, H * 0.5 - 10);
        }

        // Brass dippers
        for (const [s, lbl] of [[s1, 'S₁'], [s2, 'S₂']]) {
            const sx = (s.x / ow) * W, sy = (s.y / oh) * H;
            ctx.fillStyle = real ? '#ca8a04' : '#dc2626';
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fff'; ctx.font = '700 11px "Noto Sans TC", sans-serif'; ctx.textAlign = 'right';
            ctx.fillText(lbl, sx - 13, sy + 4);
        }
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) state.t += dt;
        draw();
    }

    cp.querySelectorAll('.wi-g2.mode button').forEach(b => b.addEventListener('click', () => { state.phase = b.dataset.m; syncUI(); }));
    cp.querySelectorAll('.wi-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('wiD').addEventListener('input', e => { state.d = parseFloat(e.target.value); syncUI(); });
    $('wiLam').addEventListener('input', e => { state.lambda = parseFloat(e.target.value); syncUI(); });
    $('wiLineBtn').addEventListener('click', () => { state.showLines = !state.showLines; syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false, t: 0 }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
