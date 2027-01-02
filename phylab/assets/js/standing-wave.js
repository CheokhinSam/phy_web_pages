/**
 * 🎸 弦的駐波與諧音（二合一重製版 · 實體視角 ↔ 示意圖雙模式 · lab-shell）
 *
 * 整合：駐波與諧音 (08) + 梅爾德實驗：弦的張力與節點數 (29)
 * 全部物理計算來自 window.StandingWaveKit。
 */
(function () {
    'use strict';

    const Kit = window.StandingWaveKit;
    if (!Kit) return;

    const qs = new URLSearchParams(location.search);
    const MODES = ['harmonics', 'melde'];
    const VIEWS = ['realistic', 'schematic'];

    const DEFAULTS = {
        mode: MODES.includes(qs.get('mode')) ? qs.get('mode') : 'harmonics',
        view: VIEWS.includes(qs.get('view')) ? qs.get('view') : 'realistic',
        n: 3,
        L: 2.0,
        T: 16.0,
        mu: 0.04,
        fLock: 15.0,
        A: 1.0,
        showDecomp: true,
        showNodes: true,
        slowMo: false,
        t: 0,
        running: false,
    };
    const state = Object.assign({}, DEFAULTS);

    const FORMULA = '\\begin{aligned} L &= n\\frac{\\lambda}{2},\\; v = \\sqrt{\\frac{T}{\\mu}} \\\\ f_n &= \\frac{n}{2L}\\sqrt{\\frac{T}{\\mu}} \\end{aligned}';

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .st-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; padding: 3px; border-radius: 5px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .st-grid-2 button { appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 6px 4px; border-radius: 4px; font-family: inherit; font-weight: 700; font-size: 0.74rem; transition: .15s; white-space: nowrap; }
      .st-grid-2 button.on { background: #1e3a5f; color: #fff; }
      .st-grid-2.view button.on { background: #0f766e; }
      .st-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; width: 100%; border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 4px; padding: 6px 9px; font-family: inherit; font-size: 0.76rem; font-weight: 600; text-align: left; }
      .st-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .st-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .st-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .st-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }
      .st-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; }
      .st-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #fff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; }
      .st-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 7px 4px 10px; margin-top: 6px; overflow: hidden; text-align: center; }
      .st-formula .katex { font-size: 0.85em !important; }
      .st-hide { display: none !important; }
      .ls-stage { background: #f1f5f9 !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; background: #f8fafc !important; }
      #stWrap { position: relative; width: 100%; height: 100%; min-height: 460px; overflow: hidden; }
      #stCanvas { display: block; width: 100%; height: 100%; }
      .st-badge { position: absolute; top: 10px; left: 10px; z-index: 4; display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px; border-radius: 999px; background: rgba(255,255,255,0.92); border: 1px solid rgba(15,23,42,0.14); font-size: 11.5px; font-weight: 700; color: #0f172a; pointer-events: none; }
      .st-badge .dot { width: 8px; height: 8px; border-radius: 50%; background: #0f766e; }
      .st-badge.schematic .dot { background: #1e3a5f; }
    `;
    document.head.appendChild(styleEl);

    const ctrlPanel = document.getElementById('controlPanel');
    const stageWrapper = document.querySelector('.ls-stage .canvas-wrapper');
    const cardsGrid = document.getElementById('dataCardsGrid');
    if (!ctrlPanel || !stageWrapper || !cardsGrid) return;

    ctrlPanel.innerHTML = `
      <div class="control-box">
        <label><span>實驗模式</span></label>
        <div class="st-grid-2 mode">
          <button type="button" data-mode="harmonics">諧音駐波</button>
          <button type="button" data-mode="melde">梅爾德實驗</button>
        </div>
      </div>
      <div class="control-box">
        <label><span>顯示風格</span></label>
        <div class="st-grid-2 view">
          <button type="button" data-view="realistic">實體視角</button>
          <button type="button" data-view="schematic">示意圖</button>
        </div>
      </div>
      <div class="control-box" id="stNBox">
        <label for="stNSlider"><span>諧音階數 <i>n</i></span><span class="val"><span id="stNVal">3</span></span></label>
        <input type="range" id="stNSlider" min="1" max="6" step="1" value="3">
      </div>
      <div class="control-box" id="stFLockBox">
        <label for="stFLockSlider"><span>鎖定振盪頻率 <i>f</i></span><span class="val"><span id="stFLockVal">15.0</span> Hz</span></label>
        <input type="range" id="stFLockSlider" min="8" max="24" step="0.5" value="15">
      </div>
      <div class="control-box">
        <label for="stTSlider"><span>弦張力 <i>T</i></span><span class="val"><span id="stTVal">16.0</span> N</span></label>
        <input type="range" id="stTSlider" min="2" max="64" step="0.5" value="16">
      </div>
      <div class="control-box" id="stSnapBox">
        <button type="button" id="stSnapBtn" class="st-btn-sec">↺ 吸附最近共振張力</button>
      </div>
      <div class="control-box" style="display:flex; flex-direction:column; gap:5px;">
        <button type="button" id="stDecompBtn" class="st-chip on"><span class="box"></span>拆解雙向行進波</button>
        <button type="button" id="stNodeBtn" class="st-chip on"><span class="box"></span>標註波節與波腹</button>
        <button type="button" id="stSlowBtn" class="st-chip"><span class="box"></span>0.25× 慢動作</button>
      </div>
      <div class="st-formula" id="stFormula"></div>
      <div class="control-box" style="margin-top:8px;">
        <button type="button" id="startBtn" class="st-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="st-btn-sec">重設</button>
      </div>
    `;

    stageWrapper.innerHTML = `<div id="stWrap"><canvas id="stCanvas"></canvas><div class="st-badge" id="stBadge"><span class="dot"></span><span id="stBadgeText">諧音駐波 n=3 · 實體視角</span></div></div>`;

    cardsGrid.innerHTML = `
      <div class="data-card highlight"><span class="card-label">波腹數 n</span><div class="card-num-wrapper"><span class="card-num" id="stC1">3</span><span class="card-unit">個</span></div></div>
      <div class="data-card"><span class="card-label">波節數 N</span><div class="card-num-wrapper"><span class="card-num" id="stC2">4</span><span class="card-unit">個</span></div></div>
      <div class="data-card"><span class="card-label">波速 v</span><div class="card-num-wrapper"><span class="card-num" id="stC3">20.0</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card"><span class="card-label">波長 λ</span><div class="card-num-wrapper"><span class="card-num" id="stC4">1.33</span><span class="card-unit">m</span></div></div>
      <div class="data-card highlight"><span class="card-label">頻率 f</span><div class="card-num-wrapper"><span class="card-num" id="stC5">15.0</span><span class="card-unit">Hz</span></div></div>
      <div class="data-card"><span class="card-label">張力 T</span><div class="card-num-wrapper"><span class="card-num" id="stC6">16.0</span><span class="card-unit">N</span></div></div>
    `;

    const $ = (id) => document.getElementById(id);

    function currentModel() {
        return state.mode === 'harmonics'
            ? Kit.harmonicState({ n: state.n, L: state.L, T: state.T, mu: state.mu, A: state.A })
            : Kit.meldeState({ fLock: state.fLock, L: state.L, T: state.T, mu: state.mu, A: state.A });
    }

    function syncUI() {
        ctrlPanel.querySelectorAll('.st-grid-2.mode button').forEach(b => b.classList.toggle('on', b.dataset.mode === state.mode));
        ctrlPanel.querySelectorAll('.st-grid-2.view button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('stNBox').classList.toggle('st-hide', state.mode !== 'harmonics');
        $('stFLockBox').classList.toggle('st-hide', state.mode !== 'melde');
        $('stSnapBox').classList.toggle('st-hide', state.mode !== 'melde');
        $('stDecompBtn').classList.toggle('on', state.showDecomp);
        $('stNodeBtn').classList.toggle('on', state.showNodes);
        $('stSlowBtn').classList.toggle('on', state.slowMo);
        $('startBtn').textContent = state.running ? '暫停' : '開始';

        $('stNSlider').value = state.n; $('stNVal').textContent = state.n;
        $('stFLockSlider').value = state.fLock; $('stFLockVal').textContent = state.fLock.toFixed(1);
        $('stTSlider').value = state.T; $('stTVal').textContent = state.T.toFixed(1);

        const fEl = $('stFormula');
        if (fEl) {
            fEl.innerHTML = (window.katex && window.katex.renderToString)
                ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true })
                : 'L = nλ/2,  f = (n/2L)√(T/μ)';
        }
    }

    function draw() {
        const m = currentModel();
        const viewLabel = state.view === 'realistic' ? '實體視角' : '示意圖';
        $('stBadge').classList.toggle('schematic', state.view === 'schematic');
        $('stBadgeText').textContent = state.mode === 'harmonics'
            ? `諧音駐波 n = ${m.n} · ${viewLabel}`
            : `梅爾德實驗（${m.isResonant ? '共振！' : '偏離共振'} n≈${m.nFloat.toFixed(2)}）· ${viewLabel}`;

        $('stC1').textContent = m.antinodes;
        $('stC2').textContent = m.nodes;
        $('stC3').textContent = m.v.toFixed(1);
        $('stC4').textContent = m.lambda.toFixed(2);
        $('stC5').textContent = m.f.toFixed(1);
        $('stC6').textContent = m.T.toFixed(1);

        const wrap = $('stWrap');
        const cv = $('stCanvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth);
        const H = Math.max(300, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const realistic = state.view === 'realistic';

        // Background
        if (realistic) {
            const bg = ctx.createLinearGradient(0, 0, 0, H);
            bg.addColorStop(0, '#f1f5f9'); bg.addColorStop(0.55, '#f8fafc'); bg.addColorStop(1, '#e2e8f0');
            ctx.fillStyle = bg;
        } else {
            ctx.fillStyle = '#ffffff';
        }
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = realistic ? 'rgba(148,163,184,0.16)' : '#f1f5f9';
        ctx.lineWidth = 1;
        for (let x = 0; x < W; x += 36) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        const xL = 78, xR = W - 108;
        const spanW = xR - xL;
        const xOf = (xm) => xL + (xm / m.L) * spanW;
        const yMain = state.showDecomp ? H * 0.35 : H * 0.48;
        const yDec = H * 0.75;
        const ampPx = Math.min(62, H * 0.14);

        // Realistic bench hardware: oscillator on left, brass pulley & slotted weights on right
        if (realistic) {
            // Optical bench rail
            const benchY = yMain + 78;
            ctx.fillStyle = '#334155';
            ctx.fillRect(28, benchY, W - 110, 12);
            // Electric vibrator box on left
            ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.roundRect(24, yMain - 24, 52, 102, 6); ctx.fill();
            ctx.fillStyle = '#0f766e'; ctx.fillRect(32, yMain - 14, 36, 12);
            ctx.fillStyle = '#f8fafc'; ctx.font = '700 10px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
            ctx.fillText(`${m.f.toFixed(1)}Hz`, 50, yMain - 5);
            // Right brass pulley
            ctx.strokeStyle = '#475569'; ctx.lineWidth = 8;
            ctx.beginPath(); ctx.moveTo(xR + 8, yMain + 22); ctx.lineTo(xR + 8, benchY + 6); ctx.stroke();
            const pg = ctx.createRadialGradient(xR - 4, yMain + 16, 2, xR, yMain + 20, 20);
            pg.addColorStop(0, '#fef08a'); pg.addColorStop(0.6, '#ca8a04'); pg.addColorStop(1, '#713f12');
            ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(xR, yMain + 20, 20, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(xR, yMain + 20, 5, 0, Math.PI * 2); ctx.fill();
            // Hanging slotted weights proportional to tension T
            const wx = xR + 20;
            const nPlates = Math.max(1, Math.min(8, Math.round(m.T / 8)));
            ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2.4;
            ctx.beginPath(); ctx.moveTo(wx, yMain + 20); ctx.lineTo(wx, yMain + 108); ctx.stroke();
            for (let i = 0; i < nPlates; i++) {
                ctx.fillStyle = i % 2 === 0 ? '#334155' : '#475569';
                ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.roundRect(wx - 22, yMain + 108 + i * 10, 44, 8, 2); ctx.fill(); ctx.stroke();
            }
            ctx.fillStyle = '#0f172a'; ctx.font = '700 11px "IBM Plex Mono", monospace';
            ctx.fillText(`T=${m.T.toFixed(0)}N`, wx, yMain + 124 + nPlates * 10);
        }

        // Baseline
        ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(xL, yMain); ctx.lineTo(xR, yMain); ctx.stroke();
        if (state.showDecomp) {
            ctx.beginPath(); ctx.moveTo(xL, yDec); ctx.lineTo(xR, yDec); ctx.stroke();
        }
        ctx.restore();

        // Standing wave envelope glow
        const N = 260;
        const envTop = [], envBot = [], curPts = [], rPts = [], lPts = [];
        // Keep visual oscillation speed comfortable regardless of real f
        const visOmega = 2 * Math.PI * 1.15;
        for (let i = 0; i <= N; i++) {
            const xm = (i / N) * m.L;
            const env = Math.abs(Math.sin(m.k * xm)) * m.A * ampPx;
            const ev = Kit.evalStanding({ k: m.k, omega: visOmega, A: m.A * 0.5, x: xm, t: state.t });
            envTop.push({ x: xOf(xm), y: yMain - env });
            envBot.push({ x: xOf(xm), y: yMain + env });
            curPts.push({ x: xOf(xm), y: yMain - ev.total * ampPx });
            rPts.push({ x: xOf(xm), y: yDec - ev.right * ampPx * 0.85 });
            lPts.push({ x: xOf(xm), y: yDec - ev.left * ampPx * 0.85 });
        }

        // Envelope fill
        ctx.save();
        ctx.fillStyle = realistic ? 'rgba(15,118,110,0.12)' : 'rgba(30,58,95,0.06)';
        ctx.beginPath();
        envTop.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
        for (let i = envBot.length - 1; i >= 0; i--) ctx.lineTo(envBot[i].x, envBot[i].y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = realistic ? 'rgba(15,118,110,0.38)' : 'rgba(30,58,95,0.35)';
        ctx.lineWidth = 1.4; ctx.setLineDash([4, 4]);
        ctx.beginPath(); envTop.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
        ctx.beginPath(); envBot.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
        ctx.restore();

        // Active string
        ctx.save();
        ctx.strokeStyle = realistic ? '#0f766e' : '#0f172a';
        ctx.lineWidth = realistic ? 3.8 : 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        curPts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
        ctx.stroke();
        ctx.restore();

        // Nodes & antinodes markers
        if (state.showNodes) {
            ctx.font = '700 11px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            for (const nx of m.nodeXs) {
                ctx.fillStyle = '#dc2626'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8;
                ctx.beginPath(); ctx.arc(xOf(nx), yMain, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#b91c1c'; ctx.fillText('N', xOf(nx), yMain + 20);
            }
            for (const ax of m.antinodeXs) {
                ctx.fillStyle = '#0f766e'; ctx.fillText('A', xOf(ax), yMain - m.A * ampPx - 10);
            }
        }

        // Traveling waves decomposition
        if (state.showDecomp) {
            ctx.fillStyle = '#334155'; ctx.font = '700 11.5px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left';
            ctx.fillText('拆解：右行波（藍）＋ 左行波（紅）＝ 合成駐波', xL, yDec - ampPx * 0.85 - 12);
            ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2.2;
            ctx.beginPath(); rPts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
            ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 2.2; ctx.setLineDash([5, 4]);
            ctx.beginPath(); lPts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
            ctx.setLineDash([]);
        }
    }

    let lastTS = 0;
    function animate(ts) {
        requestAnimationFrame(animate);
        const dt = lastTS ? Math.min(0.05, (ts - lastTS) / 1000) : 0;
        lastTS = ts;
        if (state.running && dt > 0) state.t += dt * (state.slowMo ? 0.25 : 1.0);
        draw();
    }

    ctrlPanel.querySelectorAll('.st-grid-2.mode button').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.mode; state.running = false; state.t = 0; syncUI(); }));
    ctrlPanel.querySelectorAll('.st-grid-2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('stNSlider').addEventListener('input', e => { state.n = parseInt(e.target.value, 10); syncUI(); });
    $('stFLockSlider').addEventListener('input', e => { state.fLock = parseFloat(e.target.value); syncUI(); });
    $('stTSlider').addEventListener('input', e => { state.T = parseFloat(e.target.value); syncUI(); });
    $('stSnapBtn').addEventListener('click', () => {
        const m = Kit.meldeState({ fLock: state.fLock, L: state.L, T: state.T, mu: state.mu, A: state.A });
        state.T = Math.max(2, Math.min(64, m.resonantT));
        syncUI();
    });
    $('stDecompBtn').addEventListener('click', () => { state.showDecomp = !state.showDecomp; syncUI(); });
    $('stNodeBtn').addEventListener('click', () => { state.showNodes = !state.showNodes; syncUI(); });
    $('stSlowBtn').addEventListener('click', () => { state.slowMo = !state.slowMo; syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false, t: 0 }); syncUI(); });

    syncUI();
    draw();
    requestAnimationFrame(animate);
})();
