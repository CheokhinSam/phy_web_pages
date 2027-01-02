/**
 * 🪢 繩波的產生與傳播（實體電動振盪器 ↔ 示意圖雙模式 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.WavesKit && window.WavesKit.stringBasics;
    if (!Kit) return;

    const DEFAULTS = { T: 16, mu: 0.25, f: 1.0, A: 1.0, view: 'realistic', running: false, t: 0 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} v &= \\sqrt{\\frac{T}{\\mu}} \\\\ v &= f\\lambda = \\frac{\\lambda}{T_0} \\end{aligned}';

    const style = document.createElement('style');
    style.textContent = `
      .w4-seg { display:grid; grid-template-columns:1fr 1fr; gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .w4-seg button { appearance:none; cursor:pointer; border:0; background:transparent; color:#475569; padding:6px 4px; border-radius:4px; font-family:inherit; font-weight:700; font-size:.74rem; }
      .w4-seg button.on { background:#0f766e; color:#fff; }
      .w4-pri { width:100%; margin-bottom:6px; appearance:none; cursor:pointer; background:#0f766e; color:#fff; border:0; border-radius:4px; padding:9px 12px; font-family:inherit; font-weight:700; font-size:.86rem; }
      .w4-sec { width:100%; appearance:none; cursor:pointer; background:#fff; color:#1e293b; border:1px solid #cbd5e1; border-radius:4px; padding:8px 12px; font-family:inherit; font-weight:600; font-size:.84rem; }
      .w4-fm { background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:7px 4px 10px; margin-top:6px; overflow:hidden; text-align:center; }
      .w4-fm .katex { font-size:.86em !important; }
      .ls-stage { background:#f1f5f9 !important; padding:0 !important; }
      .ls-stage .canvas-wrapper { position:relative !important; width:100% !important; height:100% !important; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:hidden !important; background:#f8fafc !important; }
      #w4Wrap { position:relative; width:100%; height:100%; min-height:460px; overflow:hidden; }
      #w4Canvas { display:block; width:100%; height:100%; }
      .w4-badge { position:absolute; top:10px; left:10px; z-index:4; display:inline-flex; align-items:center; gap:7px; padding:5px 11px; border-radius:999px; background:rgba(255,255,255,.92); border:1px solid rgba(15,23,42,.14); font-size:11.5px; font-weight:700; color:#0f172a; pointer-events:none; }
      .w4-badge .dot { width:8px; height:8px; border-radius:50%; background:#0f766e; }
      .w4-badge.sch .dot { background:#1e3a5f; }
    `;
    document.head.appendChild(style);

    const cp = document.getElementById('controlPanel');
    const sw = document.querySelector('.ls-stage .canvas-wrapper');
    const cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;

    cp.innerHTML = `
      <div class="control-box"><label><span>顯示風格</span></label>
        <div class="w4-seg"><button type="button" data-view="realistic">實體視角</button><button type="button" data-view="schematic">示意圖</button></div>
      </div>
      <div class="control-box"><label for="w4T"><span>張力 <i>T</i></span><span class="val"><span id="w4TVal">16</span> N</span></label><input type="range" id="w4T" min="4" max="36" step="1" value="16"></div>
      <div class="control-box"><label for="w4Mu"><span>線密度 <i>μ</i></span><span class="val"><span id="w4MuVal">0.25</span> kg/m</span></label><input type="range" id="w4Mu" min="0.10" max="0.80" step="0.05" value="0.25"></div>
      <div class="control-box"><label for="w4F"><span>頻率 <i>f</i></span><span class="val"><span id="w4FVal">1.00</span> Hz</span></label><input type="range" id="w4F" min="0.5" max="2.5" step="0.05" value="1.0"></div>
      <div class="control-box"><label for="w4A"><span>振幅 <i>A</i></span><span class="val"><span id="w4AVal">1.0</span></span></label><input type="range" id="w4A" min="0.4" max="1.4" step="0.1" value="1.0"></div>
      <div class="w4-fm" id="w4Fm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="w4-pri">開始</button><button type="button" id="resetBtn" class="w4-sec">重設</button></div>`;
    sw.innerHTML = `<div id="w4Wrap"><canvas id="w4Canvas"></canvas><div class="w4-badge" id="w4Badge"><span class="dot"></span><span id="w4BadgeTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card highlight"><span class="card-label">波速 v</span><div class="card-num-wrapper"><span class="card-num" id="w4C1"></span><span class="card-unit">m/s</span></div></div>
      <div class="data-card highlight"><span class="card-label">波長 λ</span><div class="card-num-wrapper"><span class="card-num" id="w4C2"></span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">頻率 f</span><div class="card-num-wrapper"><span class="card-num" id="w4C3"></span><span class="card-unit">Hz</span></div></div>
      <div class="data-card"><span class="card-label">週期 T₀</span><div class="card-num-wrapper"><span class="card-num" id="w4C4"></span><span class="card-unit">s</span></div></div>
      <div class="data-card"><span class="card-label">張力 T</span><div class="card-num-wrapper"><span class="card-num" id="w4C5"></span><span class="card-unit">N</span></div></div>
      <div class="data-card"><span class="card-label">線密度 μ</span><div class="card-num-wrapper"><span class="card-num" id="w4C6"></span><span class="card-unit">kg/m</span></div></div>`;

    const $ = id => document.getElementById(id);
    function syncUI() {
        cp.querySelectorAll('.w4-seg button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('w4T').value = state.T; $('w4TVal').textContent = state.T;
        $('w4Mu').value = state.mu; $('w4MuVal').textContent = state.mu.toFixed(2);
        $('w4F').value = state.f; $('w4FVal').textContent = state.f.toFixed(2);
        $('w4A').value = state.A; $('w4AVal').textContent = state.A.toFixed(1);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        $('w4Fm').innerHTML = (window.katex && window.katex.renderToString) ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : 'v = √(T/μ) = fλ';
    }

    function draw() {
        const st = Kit.state(state.T, state.mu, state.f);
        const real = state.view === 'realistic';
        $('w4Badge').classList.toggle('sch', !real);
        $('w4BadgeTxt').textContent = `波速 ${st.v.toFixed(2)} m/s · ${real ? '實體電動振盪器' : '示意圖'}`;
        $('w4C1').textContent = st.v.toFixed(2);
        $('w4C2').textContent = st.lambda.toFixed(2);
        $('w4C3').textContent = st.f.toFixed(2);
        $('w4C4').textContent = st.period.toFixed(2);
        $('w4C5').textContent = state.T;
        $('w4C6').textContent = state.mu.toFixed(2);

        const wrap = $('w4Wrap'), cv = $('w4Canvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth), H = Math.max(300, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.fillStyle = real ? '#f1f5f9' : '#ffffff'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = real ? 'rgba(148,163,184,0.16)' : '#f1f5f9'; ctx.lineWidth = 1;
        for (let x = 0; x < W; x += 36) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        const xL = 84, xR = W - 36, L = 12.0;
        const xOf = xm => xL + (xm / L) * (xR - xL);
        const midY = H * 0.5, ampPx = Math.min(82, H * 0.2) * state.A;

        // Baseline
        ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(xL, midY); ctx.lineTo(xR, midY); ctx.stroke(); ctx.restore();

        // Wave curve
        const lw = real ? Math.max(2.8, Math.min(9.5, Math.sqrt(state.mu) * 10.5)) : 2.8;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = real ? '#1e3a5f' : '#0f172a'; ctx.lineWidth = lw;
        ctx.beginPath();
        for (let i = 0; i <= 260; i++) {
            const xm = (i / 260) * L;
            const y = Kit.eval(state.T, state.mu, state.f, 1, xm, state.t);
            const px = xOf(xm), py = midY - y * ampPx;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        if (real) {
            ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = Math.max(1, lw * 0.3); ctx.setLineDash([4, 6]);
            ctx.stroke(); ctx.setLineDash([]);
        }
        ctx.restore();

        // Electric shaker on left
        const y0 = Kit.eval(state.T, state.mu, state.f, 1, 0, state.t);
        if (real) {
            ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.roundRect(18, midY - 76, 48, 152, 6); ctx.fill();
            ctx.fillStyle = '#0f766e'; ctx.beginPath(); ctx.roundRect(xL - 8, midY - y0 * ampPx - 8, 16, 16, 4); ctx.fill();
        } else {
            ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(xL, midY - y0 * ampPx, 6, 0, Math.PI * 2); ctx.fill();
        }

        // Beads
        for (let xm = 1.5; xm < L; xm += 1.5) {
            const y = Kit.eval(state.T, state.mu, state.f, 1, xm, state.t);
            ctx.fillStyle = '#0f766e'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.arc(xOf(xm), midY - y * ampPx, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }

        // Wavelength caliper bracket
        const lamPx = (st.lambda / L) * (xR - xL);
        if (lamPx > 28 && lamPx < (xR - xL) * 0.9) {
            const bx1 = xL + 40, bx2 = bx1 + lamPx, by = midY + ampPx + 36;
            ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(bx1, by - 7); ctx.lineTo(bx1, by + 7); ctx.moveTo(bx2, by - 7); ctx.lineTo(bx2, by + 7); ctx.moveTo(bx1, by); ctx.lineTo(bx2, by); ctx.stroke();
            ctx.fillStyle = '#b91c1c'; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(`λ = ${st.lambda.toFixed(2)} m`, (bx1 + bx2) / 2, by + 20);
        }
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) state.t += dt;
        draw();
    }

    cp.querySelectorAll('.w4-seg button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('w4T').addEventListener('input', e => { state.T = parseFloat(e.target.value); syncUI(); });
    $('w4Mu').addEventListener('input', e => { state.mu = parseFloat(e.target.value); syncUI(); });
    $('w4F').addEventListener('input', e => { state.f = parseFloat(e.target.value); syncUI(); });
    $('w4A').addEventListener('input', e => { state.A = parseFloat(e.target.value); syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false, t: 0 }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
