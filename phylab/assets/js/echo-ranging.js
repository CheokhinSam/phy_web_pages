/**
 * 📣 回聲測距（實體日間公路 ↔ 示意圖雙模式 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.WavesKit && window.WavesKit.echoRanging;
    if (!Kit) return;

    const DEFAULTS = { dir: 'approach', view: 'realistic', d0: 340, vCar: 20, running: false, t: 0 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} s_{\\text{聲}} \\pm s_{\\text{車}} &= 2d_0 \\\\ d_0 &= \\frac{(c \\pm v_{\\text{車}})t}{2} \\end{aligned}';

    const style = document.createElement('style');
    style.textContent = `
      .er-g3 { display:grid; grid-template-columns:repeat(3,1fr); gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .er-g2 { display:grid; grid-template-columns:1fr 1fr; gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .er-g3 button,.er-g2 button { appearance:none; cursor:pointer; border:0; background:transparent; color:#475569; padding:6px 3px; border-radius:4px; font-family:inherit; font-weight:700; font-size:.72rem; }
      .er-g3 button.on { background:#1e3a5f; color:#fff; }
      .er-g2 button.on { background:#0f766e; color:#fff; }
      .er-pri { width:100%; margin-bottom:6px; appearance:none; cursor:pointer; background:#0f766e; color:#fff; border:0; border-radius:4px; padding:9px 12px; font-family:inherit; font-weight:700; font-size:.86rem; }
      .er-sec { width:100%; appearance:none; cursor:pointer; background:#fff; color:#1e293b; border:1px solid #cbd5e1; border-radius:4px; padding:8px 12px; font-family:inherit; font-weight:600; font-size:.84rem; }
      .er-fm { background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:7px 4px 10px; margin-top:6px; overflow:hidden; text-align:center; }
      .er-fm .katex { font-size:.8em !important; }
      .ls-stage { background:#f1f5f9 !important; padding:0 !important; }
      .ls-stage .canvas-wrapper { position:relative !important; width:100% !important; height:100% !important; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:hidden !important; }
      #erWrap { position:relative; width:100%; height:100%; min-height:460px; overflow:hidden; }
      #erCanvas { display:block; width:100%; height:100%; }
      .er-badge { position:absolute; top:10px; left:10px; z-index:4; display:inline-flex; align-items:center; gap:7px; padding:5px 11px; border-radius:999px; background:rgba(255,255,255,.92); border:1px solid rgba(15,23,42,.14); font-size:11.5px; font-weight:700; color:#0f172a; pointer-events:none; }
      .er-badge .dot { width:8px; height:8px; border-radius:50%; background:#0f766e; }
      .er-badge.sch .dot { background:#1e3a5f; }
    `;
    document.head.appendChild(style);

    const cp = document.getElementById('controlPanel');
    const sw = document.querySelector('.ls-stage .canvas-wrapper');
    const cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;

    cp.innerHTML = `
      <div class="control-box"><label><span>汽車運動方向</span></label>
        <div class="er-g3"><button type="button" data-d="approach">駛向山壁</button><button type="button" data-d="recede">駛離山壁</button><button type="button" data-d="still">靜止</button></div>
      </div>
      <div class="control-box"><label><span>顯示風格</span></label>
        <div class="er-g2"><button type="button" data-view="realistic">實體視角</button><button type="button" data-view="schematic">示意圖</button></div>
      </div>
      <div class="control-box"><label for="erD0"><span>初始距離 <i>d</i>₀</span><span class="val"><span id="erD0Val">340</span> m</span></label><input type="range" id="erD0" min="170" max="680" step="10" value="340"></div>
      <div class="control-box" id="erVBox"><label for="erV"><span>車速 <i>v</i><sub>車</sub></span><span class="val"><span id="erVVal">20</span> m/s</span></label><input type="range" id="erV" min="10" max="60" step="5" value="20"></div>
      <div class="er-fm" id="erFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="er-pri">開始</button><button type="button" id="resetBtn" class="er-sec">重設</button></div>`;
    sw.innerHTML = `<div id="erWrap"><canvas id="erCanvas"></canvas><div class="er-badge" id="erBadge"><span class="dot"></span><span id="erBadgeTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">初始距離 d₀</span><div class="card-num-wrapper"><span class="card-num" id="erC1">340</span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">車速 v車</span><div class="card-num-wrapper"><span class="card-num" id="erC2">20</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card highlight"><span class="card-label">回聲時間 t</span><div class="card-num-wrapper"><span class="card-num" id="erC3">1.89</span><span class="card-unit">s</span></div></div>
      <div class="data-card"><span class="card-label">聲程 s聲</span><div class="card-num-wrapper"><span class="card-num" id="erC4">0</span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">車程 s車</span><div class="card-num-wrapper"><span class="card-num" id="erC5">0</span><span class="card-unit">m</span></div></div>
      <div class="data-card highlight"><span class="card-label">狀態</span><div class="card-num-wrapper"><span class="card-num" id="erC6" style="font-size:1.05rem;">待鳴笛</span></div></div>`;

    const $ = id => document.getElementById(id);
    function syncUI() {
        cp.querySelectorAll('.er-g3 button').forEach(b => b.classList.toggle('on', b.dataset.d === state.dir));
        cp.querySelectorAll('.er-g2 button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('erVBox').style.opacity = state.dir === 'still' ? '0.42' : '1';
        $('erD0').value = state.d0; $('erD0Val').textContent = state.d0;
        $('erV').value = state.vCar; $('erVVal').textContent = state.vCar;
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        $('erFm').innerHTML = (window.katex && window.katex.renderToString) ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : 's聲 ± s車 = 2d₀';
    }

    function draw() {
        const st = Kit.state({ dir: state.dir, d0: state.d0, vCar: state.vCar, cSound: 340 });
        const cur = Kit.at(st, state.t);
        const real = state.view === 'realistic';
        $('erBadge').classList.toggle('sch', !real);
        $('erBadgeTxt').textContent = `${state.dir === 'approach' ? '駛向山壁' : state.dir === 'recede' ? '駛離山壁' : '靜止鳴笛'} · ${real ? '實體視角' : '示意圖'}`;
        $('erC1').textContent = st.d0;
        $('erC2').textContent = st.vCar;
        $('erC3').textContent = st.tEcho.toFixed(2);
        $('erC4').textContent = Math.round(cur.sSound);
        $('erC5').textContent = Math.round(cur.sCar);
        $('erC6').textContent = state.t === 0 ? '待鳴笛' : (cur.heard ? '聽到回聲！' : (cur.reflected ? '回聲返程' : '聲波前進'));

        const wrap = $('erWrap'), cv = $('erCanvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth), H = Math.max(300, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const roadY = H * 0.56;
        if (real) {
            const sky = ctx.createLinearGradient(0, 0, 0, roadY);
            sky.addColorStop(0, '#7dd3fc'); sky.addColorStop(1, '#e0f2fe');
            ctx.fillStyle = sky; ctx.fillRect(0, 0, W, roadY);
            ctx.fillStyle = '#334155'; ctx.fillRect(0, roadY, W, 38);
            ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, roadY + 38, W, H - roadY - 38);
        } else {
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
            ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(20, roadY); ctx.lineTo(W - 20, roadY); ctx.stroke();
        }

        const x0 = Math.max(120, W * 0.26);
        const xCliff = W - 82;
        const pxPerM = (xCliff - x0) / st.d0;
        const carPx = x0 + cur.carX * pxPerM;
        const sndPx = x0 + cur.soundX * pxPerM;

        // Cliff on right
        ctx.fillStyle = real ? '#64748b' : '#cbd5e1';
        ctx.fillRect(xCliff, real ? 48 : roadY - 110, 68, (real ? roadY - 48 : 110) + 38);
        ctx.fillStyle = '#0f172a'; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('山壁', xCliff + 34, roadY - 56);

        // Start line marker
        ctx.save(); ctx.strokeStyle = '#64748b'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x0, roadY - 88); ctx.lineTo(x0, roadY + 128); ctx.stroke(); ctx.restore();

        // Car
        ctx.fillStyle = real ? '#dc2626' : '#1e3a5f';
        ctx.beginPath(); ctx.roundRect(carPx - 24, roadY - 22, 48, 20, 5); ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath(); ctx.arc(carPx - 14, roadY - 2, 6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(carPx + 14, roadY - 2, 6, 0, Math.PI * 2); ctx.fill();

        // Sound wavefront dot & pulse arc
        if (state.t > 0) {
            ctx.strokeStyle = cur.reflected ? '#dc2626' : '#0284c7'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(sndPx, roadY - 18, 16, cur.reflected ? Math.PI * 0.65 : -Math.PI * 0.35, cur.reflected ? Math.PI * 1.35 : Math.PI * 0.35); ctx.stroke();
        }

        // Synchronized distance rulers below road
        const r1Y = roadY + 72, r2Y = roadY + 112;
        const maxBarW = xCliff - x0;
        const sSoundBar = (cur.sSound / (2 * st.d0)) * maxBarW;
        const sCarBar = (cur.sCar / (2 * st.d0)) * maxBarW;
        ctx.fillStyle = '#0284c7'; ctx.fillRect(x0, r1Y, sSoundBar, 14);
        ctx.fillStyle = '#0f172a'; ctx.font = '700 11.5px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left';
        ctx.fillText(`聲程 s聲 = ${Math.round(cur.sSound)} m`, x0, r1Y - 6);
        ctx.fillStyle = '#d97706'; ctx.fillRect(x0, r2Y, sCarBar, 14);
        ctx.fillStyle = '#0f172a';
        ctx.fillText(`車程 s車 = ${Math.round(cur.sCar)} m　｜　2d₀ = ${2 * st.d0} m`, x0, r2Y - 6);
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) {
            const st = Kit.state({ dir: state.dir, d0: state.d0, vCar: state.vCar, cSound: 340 });
            state.t += dt * 0.65;
            if (state.t >= st.tEcho) { state.t = st.tEcho; state.running = false; syncUI(); }
        }
        draw();
    }

    cp.querySelectorAll('.er-g3 button').forEach(b => b.addEventListener('click', () => { state.dir = b.dataset.d; state.running = false; state.t = 0; syncUI(); }));
    cp.querySelectorAll('.er-g2 button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('erD0').addEventListener('input', e => { state.d0 = parseFloat(e.target.value); state.running = false; state.t = 0; syncUI(); });
    $('erV').addEventListener('input', e => { state.vCar = parseFloat(e.target.value); state.running = false; state.t = 0; syncUI(); });
    $('startBtn').addEventListener('click', () => {
        const st = Kit.state({ dir: state.dir, d0: state.d0, vCar: state.vCar, cSound: 340 });
        if (!state.running && state.t >= st.tEcho - 0.01) state.t = 0;
        state.running = !state.running; syncUI();
    });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false, t: 0 }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
