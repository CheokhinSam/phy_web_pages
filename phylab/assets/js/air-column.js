/**
 * 🎺 開管與閉管的空氣柱駐波（實體黃銅共鳴管 ↔ 示意圖雙模式 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.WavesKit && window.WavesKit.airColumn;
    if (!Kit) return;

    const DEFAULTS = { pipeType: 'open', modeIdx: 1, L: 1.0, view: 'realistic', running: false, t: 0 };
    const state = Object.assign({}, DEFAULTS);

    // Deterministic air particles inside the resonance pipe
    const airParticles = [];
    for (let i = 0; i < 180; i++) {
        airParticles.push({
            x0: 0.02 + ((i * 53 + 11) % 960) / 1000,
            y0: 0.12 + ((i * 71 + 7) % 76) / 100,
        });
    }
    const FORMULA = '\\begin{aligned} \\text{開管} &: f_n = \\frac{nv}{2L}\\;(n=1,2,3\\dots) \\\\ \\text{閉管} &: f_m = \\frac{mv}{4L}\\;(m=1,3,5\\dots) \\end{aligned}';

    const style = document.createElement('style');
    style.textContent = `
      .ac-g2 { display:grid; grid-template-columns:1fr 1fr; gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .ac-g2 button { appearance:none; cursor:pointer; border:0; background:transparent; color:#475569; padding:6px 4px; border-radius:4px; font-family:inherit; font-weight:700; font-size:.74rem; }
      .ac-g2.mode button.on { background:#1e3a5f; color:#fff; }
      .ac-g2.view button.on { background:#0f766e; color:#fff; }
      .ac-pri { width:100%; margin-bottom:6px; appearance:none; cursor:pointer; background:#0f766e; color:#fff; border:0; border-radius:4px; padding:9px 12px; font-family:inherit; font-weight:700; font-size:.86rem; }
      .ac-sec { width:100%; appearance:none; cursor:pointer; background:#fff; color:#1e293b; border:1px solid #cbd5e1; border-radius:4px; padding:8px 12px; font-family:inherit; font-weight:600; font-size:.84rem; }
      .ac-fm { background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:7px 4px 10px; margin-top:6px; overflow:hidden; text-align:center; }
      .ac-fm .katex { font-size:.78em !important; }
      .ls-stage { background:#f1f5f9 !important; padding:0 !important; }
      .ls-stage .canvas-wrapper { position:relative !important; width:100% !important; height:100% !important; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:hidden !important; background:#f8fafc !important; }
      #acWrap { position:relative; width:100%; height:100%; min-height:460px; overflow:hidden; }
      #acCanvas { display:block; width:100%; height:100%; }
      .ac-badge { position:absolute; top:10px; left:10px; z-index:4; display:inline-flex; align-items:center; gap:7px; padding:5px 11px; border-radius:999px; background:rgba(255,255,255,.92); border:1px solid rgba(15,23,42,.14); font-size:11.5px; font-weight:700; color:#0f172a; pointer-events:none; }
      .ac-badge .dot { width:8px; height:8px; border-radius:50%; background:#0f766e; }
      .ac-badge.sch .dot { background:#1e3a5f; }
    `;
    document.head.appendChild(style);

    const cp = document.getElementById('controlPanel');
    const sw = document.querySelector('.ls-stage .canvas-wrapper');
    const cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;

    cp.innerHTML = `
      <div class="control-box"><label><span>管子類型</span></label>
        <div class="ac-g2 mode"><button type="button" data-m="open">開管（兩端開）</button><button type="button" data-m="closed">閉管（右端閉）</button></div>
      </div>
      <div class="control-box"><label><span>顯示風格</span></label>
        <div class="ac-g2 view"><button type="button" data-view="realistic">實體視角</button><button type="button" data-view="schematic">示意圖</button></div>
      </div>
      <div class="control-box"><label for="acMode"><span>諧音選擇</span><span class="val" id="acModeVal">n = 1</span></label><input type="range" id="acMode" min="1" max="5" step="1" value="1"></div>
      <div class="control-box"><label for="acL"><span>管長 <i>L</i></span><span class="val"><span id="acLVal">1.0</span> m</span></label><input type="range" id="acL" min="0.5" max="2.0" step="0.1" value="1.0"></div>
      <div class="ac-fm" id="acFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ac-pri">開始</button><button type="button" id="resetBtn" class="ac-sec">重設</button></div>`;
    sw.innerHTML = `<div id="acWrap"><canvas id="acCanvas"></canvas><div class="ac-badge" id="acBadge"><span class="dot"></span><span id="acBadgeTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card highlight"><span class="card-label">諧音次數</span><div class="card-num-wrapper"><span class="card-num" id="acC1">1</span><span class="card-unit">倍頻</span></div></div>
      <div class="data-card highlight"><span class="card-label">共振頻率 f</span><div class="card-num-wrapper"><span class="card-num" id="acC2">170</span><span class="card-unit">Hz</span></div></div>
      <div class="data-card"><span class="card-label">波長 λ</span><div class="card-num-wrapper"><span class="card-num" id="acC3">2.00</span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">位移波節 N</span><div class="card-num-wrapper"><span class="card-num" id="acC4">1</span><span class="card-unit">個</span></div></div>
      <div class="data-card"><span class="card-label">位移波腹 A</span><div class="card-num-wrapper"><span class="card-num" id="acC5">2</span><span class="card-unit">個</span></div></div>
      <div class="data-card"><span class="card-label">管長 L</span><div class="card-num-wrapper"><span class="card-num" id="acC6">1.0</span><span class="card-unit">m</span></div></div>`;

    const $ = id => document.getElementById(id);
    function syncUI() {
        cp.querySelectorAll('.ac-g2.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === state.pipeType));
        cp.querySelectorAll('.ac-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        const m = state.pipeType === 'open' ? state.modeIdx : (2 * state.modeIdx - 1);
        $('acMode').value = state.modeIdx;
        $('acModeVal').textContent = state.pipeType === 'open' ? `n = ${m}` : `m = ${m} (奇數)`;
        $('acL').value = state.L; $('acLVal').textContent = state.L.toFixed(1);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        $('acFm').innerHTML = (window.katex && window.katex.renderToString) ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : '開管 f=nv/2L, 閉管 f=mv/4L';
    }

    function draw() {
        const st = Kit.state({ pipeType: state.pipeType, modeIdx: state.modeIdx, L: state.L, c: 340 });
        const real = state.view === 'realistic';
        $('acBadge').classList.toggle('sch', !real);
        $('acBadgeTxt').textContent = `${st.isOpen ? '開管' : '閉管'} · ${st.isOpen ? 'n' : 'm'} = ${st.m} · ${real ? '黃銅共鳴管' : '示意圖'}`;
        $('acC1').textContent = st.m;
        $('acC2').textContent = Math.round(st.f);
        $('acC3').textContent = st.lambda.toFixed(2);
        $('acC4').textContent = st.nodes;
        $('acC5').textContent = st.antinodes;
        $('acC6').textContent = st.L.toFixed(1);

        const wrap = $('acWrap'), cv = $('acCanvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth), H = Math.max(300, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.fillStyle = real ? '#f1f5f9' : '#ffffff'; ctx.fillRect(0, 0, W, H);

        const xL = 72, xR = W - 72, pipeW = xR - xL;
        const pipeY = H * 0.24, pipeH = Math.min(96, H * 0.22);
        const envY = H * 0.68, ampPx = Math.min(62, H * 0.14);
        const visOmega = 2 * Math.PI * 1.1;
        const cosT = Math.cos(visOmega * state.t);

        // Pipe interior pressure bands
        if (real) {
            ctx.fillStyle = '#0f172a'; ctx.fillRect(xL, pipeY, pipeW, pipeH);
            for (let px = 0; px < pipeW; px += 4) {
                const xm = (px / pipeW) * st.L;
                const pVal = Math.sin(st.k * xm) * cosT;
                ctx.fillStyle = pVal >= 0 ? `rgba(14,165,233,${pVal * 0.42})` : `rgba(249,115,22,${-pVal * 0.28})`;
                ctx.fillRect(xL + px, pipeY + 2, 4, pipeH - 4);
            }
            // Brushed brass walls
            const bg = ctx.createLinearGradient(0, pipeY - 12, 0, pipeY);
            bg.addColorStop(0, '#713f12'); bg.addColorStop(0.5, '#fef08a'); bg.addColorStop(1, '#ca8a04');
            ctx.fillStyle = bg; ctx.fillRect(xL - 6, pipeY - 12, pipeW + 12, 12); ctx.fillRect(xL - 6, pipeY + pipeH, pipeW + 12, 12);
            if (!st.isOpen) {
                ctx.fillStyle = '#a16207'; ctx.fillRect(xR, pipeY - 12, 18, pipeH + 24);
            }
        } else {
            ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.moveTo(xL, pipeY); ctx.lineTo(xR, pipeY); ctx.moveTo(xL, pipeY + pipeH); ctx.lineTo(xR, pipeY + pipeH);
            if (!st.isOpen) { ctx.moveTo(xR, pipeY); ctx.lineTo(xR, pipeY + pipeH); }
            ctx.stroke();
        }

        // Oscillating air particles inside pipe (displacement follows cos(kx) * cos(ωt))
        const maxShiftPx = Math.min(22, pipeW / Math.max(3, st.m * 3.2));
        for (const pt of airParticles) {
            const xm0 = pt.x0 * st.L;
            const dx = Math.cos(st.k * xm0) * cosT * maxShiftPx;
            const px = xL + pt.x0 * pipeW + dx;
            const py = pipeY + pt.y0 * pipeH;
            if (px < xL - 4 || px > (st.isOpen ? xR + 4 : xR - 3)) continue;
            ctx.fillStyle = real ? 'rgba(226,232,240,0.88)' : 'rgba(30,58,95,0.72)';
            ctx.beginPath();
            ctx.arc(px, py, real ? 2.5 : 2.2, 0, Math.PI * 2);
            ctx.fill();
        }

        // Highlighted tracer particles: one at a node N (stationary), one at an antinode A (max swing)
        const xNode = st.lambda / 4;
        const xAnti = st.lambda / 2 <= st.L ? st.lambda / 2 : 0.06 * st.L;
        for (const [xm, col, lbl] of [[xNode, '#ef4444', 'N 靜止'], [xAnti, '#facc15', 'A 最大振動']]) {
            if (xm > st.L + 1e-6) continue;
            const px = xL + (xm / st.L) * pipeW + Math.cos(st.k * xm) * cosT * maxShiftPx;
            const py = pipeY + pipeH * 0.5;
            ctx.fillStyle = col;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(px, py, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = col === '#ef4444' ? '#b91c1c' : '#854d0e';
            ctx.font = '700 10.5px "Noto Sans TC", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(lbl, xL + (xm / st.L) * pipeW, pipeY - 18);
        }

        // Displacement standing wave envelope below
        ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(xL, envY); ctx.lineTo(xR, envY); ctx.stroke(); ctx.restore();
        ctx.fillStyle = '#334155'; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left';
        ctx.fillText('位移駐波包絡（N：波節　A：波腹）', xL, envY - ampPx - 14);

        const N = 220;
        const envT = [], envB = [], cur = [];
        for (let i = 0; i <= N; i++) {
            const xm = (i / N) * st.L;
            const px = xL + (xm / st.L) * pipeW;
            const sEnv = Math.abs(Math.cos(st.k * xm)) * ampPx;
            envT.push({ x: px, y: envY - sEnv });
            envB.push({ x: px, y: envY + sEnv });
            cur.push({ x: px, y: envY - Math.cos(st.k * xm) * cosT * ampPx });
        }
        ctx.fillStyle = 'rgba(15,118,110,0.12)';
        ctx.beginPath(); envT.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
        for (let i = envB.length - 1; i >= 0; i--) ctx.lineTo(envB[i].x, envB[i].y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 2.8;
        ctx.beginPath(); cur.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();

        // Mark N and A
        ctx.font = '700 11px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
        for (let i = 0; i <= 20; i++) {
            const xm = (i * st.lambda) / 4;
            if (xm > st.L + 1e-6) break;
            const px = xL + (xm / st.L) * pipeW;
            if (i % 2 === 1) {
                ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(px, envY, 5, 0, Math.PI * 2); ctx.fill();
                ctx.fillText('N', px, envY + 20);
            } else {
                ctx.fillStyle = '#0f766e'; ctx.fillText('A', px, envY + ampPx + 18);
            }
        }
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) state.t += dt;
        draw();
    }

    cp.querySelectorAll('.ac-g2.mode button').forEach(b => b.addEventListener('click', () => { state.pipeType = b.dataset.m; state.running = false; state.t = 0; syncUI(); }));
    cp.querySelectorAll('.ac-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('acMode').addEventListener('input', e => { state.modeIdx = parseInt(e.target.value, 10); syncUI(); });
    $('acL').addEventListener('input', e => { state.L = parseFloat(e.target.value); syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false, t: 0 }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
