/**
 * 🌊 橫波與縱波（實體螺旋彈簧 ↔ 示意圖雙模式 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.WavesKit && window.WavesKit.transverseLong;
    if (!Kit) return;

    const DEFAULTS = { med: 'rope', view: 'realistic', f: 0.8, A: 1.0, running: false, t: 0 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} v &= f\\lambda \\\\ \\text{橫波} &: \\text{振動} \\perp \\text{傳播} \\\\ \\text{縱波} &: \\text{振動} \\parallel \\text{傳播} \\end{aligned}';

    const style = document.createElement('style');
    style.textContent = `
      .w1-seg { display:grid; grid-template-columns:1fr 1fr; gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .w1-seg button { appearance:none; cursor:pointer; border:0; background:transparent; color:#475569; padding:6px 4px; border-radius:4px; font-family:inherit; font-weight:700; font-size:.74rem; }
      .w1-seg button.on { background:#0f766e; color:#fff; }
      .w1-pri { width:100%; margin-bottom:6px; appearance:none; cursor:pointer; background:#0f766e; color:#fff; border:0; border-radius:4px; padding:9px 12px; font-family:inherit; font-weight:700; font-size:.86rem; }
      .w1-sec { width:100%; appearance:none; cursor:pointer; background:#fff; color:#1e293b; border:1px solid #cbd5e1; border-radius:4px; padding:8px 12px; font-family:inherit; font-weight:600; font-size:.84rem; }
      .w1-fm { background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:7px 4px 10px; margin-top:6px; overflow:hidden; text-align:center; }
      .w1-fm .katex { font-size:.82em !important; }
      .ls-stage { background:#f1f5f9 !important; padding:0 !important; }
      .ls-stage .canvas-wrapper { position:relative !important; width:100% !important; height:100% !important; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:hidden !important; background:#f8fafc !important; }
      #w1Wrap { position:relative; width:100%; height:100%; min-height:460px; overflow:hidden; }
      #w1Canvas { display:block; width:100%; height:100%; }
      .w1-badge { position:absolute; top:10px; left:10px; z-index:4; display:inline-flex; align-items:center; gap:7px; padding:5px 11px; border-radius:999px; background:rgba(255,255,255,.92); border:1px solid rgba(15,23,42,.14); font-size:11.5px; font-weight:700; color:#0f172a; pointer-events:none; }
      .w1-badge .dot { width:8px; height:8px; border-radius:50%; background:#0f766e; }
      .w1-badge.sch .dot { background:#1e3a5f; }
    `;
    document.head.appendChild(style);

    const cp = document.getElementById('controlPanel');
    const sw = document.querySelector('.ls-stage .canvas-wrapper');
    const cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;

    cp.innerHTML = `
      <div class="control-box"><label for="w1Med"><span>介質</span></label>
        <select id="w1Med">
          <option value="slack">鬆軟彈簧 · 2.4 m/s</option>
          <option value="rope" selected>一般繩子 · 4.0 m/s</option>
          <option value="tight">拉緊繩子 · 6.4 m/s</option>
        </select>
      </div>
      <div class="control-box"><label><span>顯示風格</span></label>
        <div class="w1-seg"><button type="button" data-view="realistic">實體視角</button><button type="button" data-view="schematic">示意圖</button></div>
      </div>
      <div class="control-box"><label for="w1F"><span>頻率 <i>f</i></span><span class="val"><span id="w1FVal">0.80</span> Hz</span></label>
        <input type="range" id="w1F" min="0.4" max="1.6" step="0.05" value="0.8"></div>
      <div class="control-box"><label for="w1A"><span>振幅 <i>A</i></span><span class="val"><span id="w1AVal">1.0</span></span></label>
        <input type="range" id="w1A" min="0.4" max="1.4" step="0.1" value="1.0"></div>
      <div class="w1-fm" id="w1Fm"></div>
      <div class="control-box" style="margin-top:8px;">
        <button type="button" id="startBtn" class="w1-pri">開始</button>
        <button type="button" id="resetBtn" class="w1-sec">重設</button>
      </div>`;
    sw.innerHTML = `<div id="w1Wrap"><canvas id="w1Canvas"></canvas><div class="w1-badge" id="w1Badge"><span class="dot"></span><span id="w1BadgeTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">介質</span><div class="card-num-wrapper"><span class="card-num" id="w1C1" style="font-size:1rem;"></span></div></div>
      <div class="data-card highlight"><span class="card-label">波速 v</span><div class="card-num-wrapper"><span class="card-num" id="w1C2"></span><span class="card-unit">m/s</span></div></div>
      <div class="data-card"><span class="card-label">頻率 f</span><div class="card-num-wrapper"><span class="card-num" id="w1C3"></span><span class="card-unit">Hz</span></div></div>
      <div class="data-card highlight"><span class="card-label">波長 λ</span><div class="card-num-wrapper"><span class="card-num" id="w1C4"></span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">週期 T</span><div class="card-num-wrapper"><span class="card-num" id="w1C5"></span><span class="card-unit">s</span></div></div>
      <div class="data-card"><span class="card-label">時間 t</span><div class="card-num-wrapper"><span class="card-num" id="w1C6"></span><span class="card-unit">s</span></div></div>`;

    const $ = id => document.getElementById(id);

    function syncUI() {
        $('w1Med').value = state.med;
        cp.querySelectorAll('.w1-seg button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('w1F').value = state.f; $('w1FVal').textContent = state.f.toFixed(2);
        $('w1A').value = state.A; $('w1AVal').textContent = state.A.toFixed(1);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        $('w1Fm').innerHTML = (window.katex && window.katex.renderToString)
            ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : 'v = fλ';
    }

    function draw() {
        const med = Kit.MEDIA[state.med];
        const lam = med.v / state.f;
        const real = state.view === 'realistic';
        $('w1Badge').classList.toggle('sch', !real);
        $('w1BadgeTxt').textContent = `${med.name} · ${real ? '實體螺旋彈簧' : '示意圖'}`;
        $('w1C1').textContent = med.name;
        $('w1C2').textContent = med.v.toFixed(1);
        $('w1C3').textContent = state.f.toFixed(2);
        $('w1C4').textContent = lam.toFixed(2);
        $('w1C5').textContent = (1 / state.f).toFixed(2);
        $('w1C6').textContent = state.t.toFixed(2);

        const wrap = $('w1Wrap'), cv = $('w1Canvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth), H = Math.max(300, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.fillStyle = real ? '#f1f5f9' : '#ffffff';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = real ? 'rgba(148,163,184,0.16)' : '#f1f5f9'; ctx.lineWidth = 1;
        for (let x = 0; x < W; x += 36) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        const xL = 56, xR = W - 44, xMax = 10.0;
        const xOf = xm => xL + (xm / xMax) * (xR - xL);
        const yT = H * 0.32, yL = H * 0.72;
        const ampT = Math.min(54, H * 0.12) * state.A;
        const ampL = Math.min(28, (xR - xL) * 0.036) * state.A;

        // Baselines
        ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(xL, yT); ctx.lineTo(xR, yT); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(xL, yL); ctx.lineTo(xR, yL); ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#0f172a'; ctx.font = '700 13px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left';
        ctx.fillText('橫波（質點上下振動 ↕，波向右傳 →）', xL, yT - 78);
        ctx.fillText('縱波（質點左右振動 ↔，波向右傳 →）', xL, yL - 64);

        const N = 46;
        // 1. Transverse Slinky / dots
        if (real) {
            ctx.strokeStyle = '#475569'; ctx.lineWidth = 2.6;
            for (let i = 0; i < N; i++) {
                const xm = (i / (N - 1)) * xMax;
                const ev = Kit.eval(state.med, state.f, 1, xm, state.t, false);
                const cx = xOf(xm), cy = yT - ev.yTrans * ampT;
                const tracer = i === 18;
                ctx.strokeStyle = tracer ? '#eab308' : '#334155';
                ctx.lineWidth = tracer ? 4.2 : 2.2;
                ctx.beginPath(); ctx.ellipse(cx, cy, 6, 22, 0, 0, Math.PI * 2); ctx.stroke();
            }
        } else {
            ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 2.5; ctx.beginPath();
            for (let i = 0; i <= 180; i++) {
                const xm = (i / 180) * xMax;
                const ev = Kit.eval(state.med, state.f, 1, xm, state.t, false);
                const px = xOf(xm), py = yT - ev.yTrans * ampT;
                if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.stroke();
            for (let i = 0; i < N; i += 2) {
                const xm = (i / (N - 1)) * xMax;
                const ev = Kit.eval(state.med, state.f, 1, xm, state.t, false);
                const tracer = i === 18;
                ctx.fillStyle = tracer ? '#eab308' : '#0f766e';
                ctx.beginPath(); ctx.arc(xOf(xm), yT - ev.yTrans * ampT, tracer ? 6.5 : 3.8, 0, Math.PI * 2); ctx.fill();
            }
        }

        // 2. Longitudinal Slinky / density dots
        if (real) {
            // Subtle density highlight strip behind longitudinal spring
            for (let px = 0; px < (xR - xL); px += 5) {
                const xm = (px / (xR - xL)) * xMax;
                const ev = Kit.eval(state.med, state.f, 1, xm, state.t, false);
                if (ev.strain > 0) {
                    ctx.fillStyle = `rgba(14,165,233,${ev.strain * 0.22})`;
                    ctx.fillRect(xL + px, yL - 30, 5, 60);
                }
            }
        }
        for (let i = 0; i < N; i++) {
            const xm = (i / (N - 1)) * xMax;
            const ev = Kit.eval(state.med, state.f, 1, xm, state.t, false);
            const px = xOf(xm) + ev.dxLong * ampL;
            const tracer = i === 18;
            if (real) {
                ctx.strokeStyle = tracer ? '#eab308' : '#1e3a5f';
                ctx.lineWidth = tracer ? 4.4 : 2.3;
                ctx.beginPath(); ctx.ellipse(px, yL, 7, 24, 0, 0, Math.PI * 2); ctx.stroke();
            } else {
                ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(xOf(xm), yL - 22); ctx.lineTo(xOf(xm), yL + 22); ctx.stroke();
                ctx.fillStyle = tracer ? '#eab308' : '#dc2626';
                ctx.beginPath(); ctx.arc(px, yL, tracer ? 6.5 : 3.8, 0, Math.PI * 2); ctx.fill();
            }
        }

        // Tracer equilibrium guides
        const tx = xOf((18 / (N - 1)) * xMax);
        ctx.save(); ctx.strokeStyle = 'rgba(234,179,8,0.65)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(tx, yT - 68); ctx.lineTo(tx, yT + 68); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(tx - ampL - 10, yL + 36); ctx.lineTo(tx + ampL + 10, yL + 36); ctx.stroke();
        ctx.restore();
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) state.t += dt;
        draw();
    }

    $('w1Med').addEventListener('change', e => { state.med = e.target.value; syncUI(); });
    cp.querySelectorAll('.w1-seg button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('w1F').addEventListener('input', e => { state.f = parseFloat(e.target.value); syncUI(); });
    $('w1A').addEventListener('input', e => { state.A = parseFloat(e.target.value); syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false, t: 0 }); syncUI(); });

    syncUI(); draw(); requestAnimationFrame(loop);
})();
