/**
 * 🪢 波的疊加與干涉（實體視角 ↔ 示意圖雙模式 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.WavesKit && window.WavesKit.superposition;
    if (!Kit) return;

    const PRESETS = {
        same:  { A1: 2.0, A2: 2.0, label: '同相疊加' },
        anti:  { A1: 2.0, A2: -2.0, label: '反相抵消' },
        asym:  { A1: 2.2, A2: 1.3, label: '不等幅' },
    };
    const V = 2.0, W_PULSE = 0.55, L = 10.0, X10 = 1.6, X20 = 8.4, T_MAX = 3.4;
    const DEFAULTS = { preset: 'same', view: 'realistic', t: 0, running: false };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} y(x,t) &= y_1(x,t) + y_2(x,t) \\\\ A_{\\text{合}} &= A_1 + A_2 \\end{aligned}';

    const style = document.createElement('style');
    style.textContent = `
      .w5-g3 { display:grid; grid-template-columns:repeat(3,1fr); gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .w5-g2 { display:grid; grid-template-columns:1fr 1fr; gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .w5-g3 button,.w5-g2 button { appearance:none; cursor:pointer; border:0; background:transparent; color:#475569; padding:6px 3px; border-radius:4px; font-family:inherit; font-weight:700; font-size:.72rem; }
      .w5-g3 button.on { background:#1e3a5f; color:#fff; }
      .w5-g2 button.on { background:#0f766e; color:#fff; }
      .w5-pri { width:100%; margin-bottom:6px; appearance:none; cursor:pointer; background:#0f766e; color:#fff; border:0; border-radius:4px; padding:9px 12px; font-family:inherit; font-weight:700; font-size:.86rem; }
      .w5-sec { width:100%; appearance:none; cursor:pointer; background:#fff; color:#1e293b; border:1px solid #cbd5e1; border-radius:4px; padding:8px 12px; font-family:inherit; font-weight:600; font-size:.84rem; }
      .w5-fm { background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:7px 4px 10px; margin-top:6px; overflow:hidden; text-align:center; }
      .w5-fm .katex { font-size:.84em !important; }
      .ls-stage { background:#f1f5f9 !important; padding:0 !important; }
      .ls-stage .canvas-wrapper { position:relative !important; width:100% !important; height:100% !important; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:hidden !important; background:#f8fafc !important; }
      #w5Stage { display:flex; flex-direction:column; width:100%; height:100%; min-height:460px; }
      #w5Wrap { position:relative; flex:1; width:100%; overflow:hidden; }
      #w5Canvas { display:block; width:100%; height:100%; }
      #w5TimeBar { padding:8px 14px; background:#fff; border-top:1px solid #cbd5e1; display:flex; align-items:center; gap:10px; font-size:11.5px; font-weight:600; color:#334155; }
      #w5TimeBar input { flex:1; }
      .w5-badge { position:absolute; top:10px; left:10px; z-index:4; display:inline-flex; align-items:center; gap:7px; padding:5px 11px; border-radius:999px; background:rgba(255,255,255,.92); border:1px solid rgba(15,23,42,.14); font-size:11.5px; font-weight:700; color:#0f172a; pointer-events:none; }
      .w5-badge .dot { width:8px; height:8px; border-radius:50%; background:#0f766e; }
      .w5-badge.sch .dot { background:#1e3a5f; }
    `;
    document.head.appendChild(style);

    const cp = document.getElementById('controlPanel');
    const sw = document.querySelector('.ls-stage .canvas-wrapper');
    const cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;

    cp.innerHTML = `
      <div class="control-box"><label><span>脈衝組合</span></label>
        <div class="w5-g3"><button type="button" data-p="same">同相疊加</button><button type="button" data-p="anti">反相抵消</button><button type="button" data-p="asym">不等幅</button></div>
      </div>
      <div class="control-box"><label><span>顯示風格</span></label>
        <div class="w5-g2"><button type="button" data-view="realistic">實體視角</button><button type="button" data-view="schematic">示意圖</button></div>
      </div>
      <div class="control-box"><button type="button" id="w5MeetBtn" class="w5-sec">↺ 跳到相遇瞬間</button></div>
      <div class="w5-fm" id="w5Fm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="w5-pri">開始</button><button type="button" id="resetBtn" class="w5-sec">重設</button></div>`;
    sw.innerHTML = `<div id="w5Stage"><div id="w5Wrap"><canvas id="w5Canvas"></canvas><div class="w5-badge" id="w5Badge"><span class="dot"></span><span id="w5BadgeTxt"></span></div></div><div id="w5TimeBar"><span>時間 t</span><input type="range" id="w5TSlider" min="0" max="3.4" step="0.01" value="0"><span id="w5TLbl" style="width:46px; text-align:right; font-variant-numeric:tabular-nums;">0.00 s</span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">脈衝 1 (藍)</span><div class="card-num-wrapper"><span class="card-num" id="w5C1"></span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">脈衝 2 (紅)</span><div class="card-num-wrapper"><span class="card-num" id="w5C2"></span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label">相遇合成值</span><div class="card-num-wrapper"><span class="card-num" id="w5C3"></span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">中心合成 y</span><div class="card-num-wrapper"><span class="card-num" id="w5C4"></span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">相遇時刻</span><div class="card-num-wrapper"><span class="card-num" id="w5C5">1.70</span><span class="card-unit">s</span></div></div>
      <div class="data-card"><span class="card-label">時間 t</span><div class="card-num-wrapper"><span class="card-num" id="w5C6">0.00</span><span class="card-unit">s</span></div></div>`;

    const $ = id => document.getElementById(id);
    function syncUI() {
        cp.querySelectorAll('.w5-g3 button').forEach(b => b.classList.toggle('on', b.dataset.p === state.preset));
        cp.querySelectorAll('.w5-g2 button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('w5TSlider').value = state.t; $('w5TLbl').textContent = `${state.t.toFixed(2)} s`;
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        $('w5Fm').innerHTML = (window.katex && window.katex.renderToString) ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : 'y = y₁ + y₂';
    }

    function draw() {
        const pr = PRESETS[state.preset];
        const mid = Kit.eval({ A1: pr.A1, A2: pr.A2, w: W_PULSE, v: V, x10: X10, x20: X20, x: L / 2, t: state.t });
        const real = state.view === 'realistic';
        $('w5Badge').classList.toggle('sch', !real);
        $('w5BadgeTxt').textContent = `${pr.label} · ${real ? '實體視角' : '示意圖'}`;
        $('w5C1').textContent = pr.A1.toFixed(1);
        $('w5C2').textContent = pr.A2.toFixed(1);
        $('w5C3').textContent = (pr.A1 + pr.A2).toFixed(1);
        $('w5C4').textContent = mid.total.toFixed(2);
        $('w5C5').textContent = mid.meetTime.toFixed(2);
        $('w5C6').textContent = state.t.toFixed(2);

        const wrap = $('w5Wrap'), cv = $('w5Canvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth), H = Math.max(280, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.fillStyle = real ? '#f1f5f9' : '#ffffff'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = real ? 'rgba(148,163,184,0.16)' : '#f1f5f9'; ctx.lineWidth = 1;
        for (let x = 0; x < W; x += 36) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        const xL = 44, xR = W - 44, xOf = xm => xL + (xm / L) * (xR - xL);
        const yTop = H * 0.34, yBot = H * 0.72, ampPx = Math.min(26, H * 0.055);
        ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(xL, yTop); ctx.lineTo(xR, yTop); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(xL, yBot); ctx.lineTo(xR, yBot); ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#334155'; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left';
        ctx.fillText('實際合成繩波（y = y₁ + y₂）', xL, yTop - 86);
        ctx.fillText('獨立脈衝拆解（藍：右行 y₁　紅：左行 y₂）', xL, yBot - 68);

        const N = 260;
        function strokeLine(arr, col, lw, dash) {
            ctx.save(); if (dash) ctx.setLineDash([5, 4]);
            ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
            ctx.beginPath(); arr.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); ctx.restore();
        }
        const sum = [], p1 = [], p2 = [];
        for (let i = 0; i <= N; i++) {
            const xm = (i / N) * L;
            const e = Kit.eval({ A1: pr.A1, A2: pr.A2, w: W_PULSE, v: V, x10: X10, x20: X20, x: xm, t: state.t });
            sum.push({ x: xOf(xm), y: yTop - e.total * ampPx });
            p1.push({ x: xOf(xm), y: yBot - e.y1 * ampPx * 0.85 });
            p2.push({ x: xOf(xm), y: yBot - e.y2 * ampPx * 0.85 });
        }
        strokeLine(sum, real ? '#0f766e' : '#0f172a', real ? 5.2 : 2.8, false);
        if (real) { strokeLine(sum.map(q => ({ x: q.x, y: q.y - 1 })), 'rgba(255,255,255,0.45)', 1.5, true); }
        strokeLine(p1, '#2563eb', 2.4, false);
        strokeLine(p2, '#dc2626', 2.4, true);

        // Center bead
        const cy = yTop - mid.total * ampPx;
        ctx.fillStyle = '#eab308'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(xOf(L / 2), cy, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) {
            state.t += dt;
            if (state.t >= T_MAX) { state.t = T_MAX; state.running = false; syncUI(); }
            $('w5TSlider').value = state.t; $('w5TLbl').textContent = `${state.t.toFixed(2)} s`;
        }
        draw();
    }

    cp.querySelectorAll('.w5-g3 button').forEach(b => b.addEventListener('click', () => { state.preset = b.dataset.p; state.t = 0; state.running = false; syncUI(); }));
    cp.querySelectorAll('.w5-g2 button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('w5MeetBtn').addEventListener('click', () => { state.t = (X20 - X10) / (2 * V); state.running = false; syncUI(); });
    $('w5TSlider').addEventListener('input', e => { state.running = false; state.t = parseFloat(e.target.value); syncUI(); });
    $('startBtn').addEventListener('click', () => { if (!state.running && state.t >= T_MAX - 0.01) state.t = 0; state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false, t: 0 }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
