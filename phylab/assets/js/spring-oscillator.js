/**
 * 🌀 彈簧振子（水平與豎直 · 3D/2D 切換 · 三圖獨立同步）
 *
 * 課本標準簡諧振動方程：
 *   x(t) = A sin(ωt + φ)，v(t) = Aω cos(ωt + φ)，a(t) = −ω²x
 *   ω = √(k / m)，T = 2π √(m / k)
 *   豎直平衡位置下移 Δx₀ = mg / k，週期 T 完全不變
 */
(function () {
    'use strict';

    const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
    const Sk = window.SpringKit;
    if (!Sk) return;

    const qs = new URLSearchParams(location.search);
    const STILL = qs.get('still') === '1';

    const LMT = Sk.LIMITS;
    const state = {
        mode: qs.get('mode') === 'vertical' ? 'vertical' : 'horizontal',
        viewMode: qs.get('view') === '2d' ? '2d' : '3d',
        slowMo: false,
        running: false,
        simTime: 0,
        m: LMT.m.def,
        k: LMT.k.def,
        g: LMT.g.def,
        amp: LMT.amp.def,
        phiDeg: LMT.phiDeg.def,
        zeta: LMT.zeta.def,
    };

    const FORMULA = '\\begin{aligned} x &= A\\sin(\\omega t + \\varphi) \\\\ \\omega &= \\sqrt{\\frac{k}{m}},\\ T = 2\\pi\\sqrt{\\frac{m}{k}} \\\\ \\Delta x_0 &= \\frac{mg}{k} \\end{aligned}';

    function curState() { return Sk.stateAt(state, state.simTime); }

    function fmtPhi(deg) {
        if (deg === 0) return '0° (0)';
        if (deg === 90) return '90° (π/2)';
        if (deg === 180) return '180° (π)';
        if (deg === 270) return '270° (3π/2)';
        if (deg === 360) return '360° (2π)';
        return `${deg}°`;
    }

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .sp-seg { display: flex; gap: 3px; padding: 3px; border-radius: 4px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .sp-seg button { flex: 1; appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 7px 6px; border-radius: 3px; font-family: inherit; font-weight: 700; font-size: 0.78rem; transition: .15s; white-space: nowrap; }
      .sp-seg button.on { background: #1e3a5f; color: #fff; }
      .sp-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; width: 100%; border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 4px; padding: 7px 11px; font-family: inherit; font-size: 0.8rem; font-weight: 600; text-align: left; }
      .sp-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .sp-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .sp-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .sp-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }
      .sp-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; }
      .sp-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #fff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; }
      .sp-cam-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
      .sp-cam-row button { appearance: none; cursor: pointer; background: #fff; color: #1e3a5f; border: 1px solid #94a3b8; border-radius: 4px; padding: 6px 8px; font-size: 0.76rem; font-weight: 700; font-family: inherit; }
      .sp-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 4px; margin-top: 10px; overflow-x: auto; text-align: center; }
      .sp-presets { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin-top: 6px; }
      .sp-presets button { appearance: none; cursor: pointer; background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; border-radius: 3px; padding: 5px 4px; font-family: inherit; font-size: 0.72rem; font-weight: 700; transition: .15s; white-space: nowrap; }
      .sp-presets button.on { background: #0f766e; color: #fff; border-color: #0f766e; }
      .sp-force-hud { position: absolute; right: 12px; top: 12px; z-index: 4; display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border-radius: 6px; background: rgba(14, 12, 10, 0.78); border: 1px solid rgba(255, 245, 230, 0.16); backdrop-filter: blur(8px); font-family: "IBM Plex Mono", monospace; font-size: 10.5px; color: #f4efe6; pointer-events: none; line-height: 1.35; }
      .sp-force-hud .row { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
      .sp-force-hud .dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }

      .ls-stage { background: #0b0e14 !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; background: #0b0e14 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; }

      #spLayout { display: grid; grid-template-columns: 1.24fr 1fr; width: 100%; height: 100%; min-height: 420px; background: #0b0e14; }
      #spViewWrap { position: relative; width: 100%; height: 100%; overflow: hidden; background: #0b0907; border-right: 1px solid #1e293b; }
      #sp3d { display: block; width: 100% !important; height: 100% !important; outline: none; cursor: grab; touch-action: none; }
      #sp3d:active { cursor: grabbing; }
      #sp2d { display: block; width: 100%; height: 100%; background: #f8fafc; }
      #spGraphsWrap { position: relative; width: 100%; height: 100%; overflow: hidden; background: #070b12; padding: 10px 12px; box-sizing: border-box; }
      #graphsCanvas { display: block; width: 100%; height: 100%; }

      .sp-tag { position: absolute; z-index: 3; left: 0; top: 0; display: flex; align-items: center; gap: 6px; padding: 4px 8px 4px 7px; border-radius: 6px; background: rgba(14, 12, 10, 0.78); border: 1px solid rgba(255, 245, 230, 0.18); backdrop-filter: blur(8px); font-family: "IBM Plex Mono", monospace; font-size: 10.5px; color: #f4efe6; white-space: nowrap; pointer-events: none; opacity: 0; transition: opacity .22s; will-change: transform; }
      .sp-tag.show { opacity: 1; }
      .sp-tag .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--c, #fbbf24); box-shadow: 0 0 8px var(--c, #fbbf24); flex-shrink: 0; }
      .sp-tag b { font-family: "Noto Sans TC", sans-serif; font-weight: 700; font-size: 11px; }
      .sp-hint { position: absolute; left: 12px; bottom: 10px; z-index: 3; padding: 4px 10px; border-radius: 999px; background: rgba(14,12,10,0.62); border: 1px solid rgba(255,245,230,0.14); color: rgba(244,239,230,0.8); font-size: 11px; pointer-events: none; }
      .sp-loading { position: absolute; inset: 0; z-index: 5; display: flex; align-items: center; justify-content: center; background: #0b0907; color: rgba(244,239,230,0.72); font-family: "IBM Plex Mono", monospace; font-size: 12px; transition: opacity .4s; }
      .sp-loading.done { opacity: 0; pointer-events: none; }
      .hide { display: none !important; }

      @media (max-width: 900px) {
        #spLayout { grid-template-columns: 1fr; grid-template-rows: 320px 360px; height: auto; }
        #spViewWrap { border-right: 0; border-bottom: 1px solid #1e293b; height: 320px; }
        #spGraphsWrap { height: 360px; padding: 8px; }
        .ls-stage .canvas-wrapper { height: auto !important; }
      }
    `;
    document.head.appendChild(styleEl);

    const ctrlPanel = document.getElementById('controlPanel');
    const stageWrapper = document.querySelector('.ls-stage .canvas-wrapper');
    const cardsGrid = document.getElementById('dataCardsGrid');
    if (!ctrlPanel || !stageWrapper || !cardsGrid) return;

    ctrlPanel.innerHTML = `
      <div class="control-box">
        <label><span>彈簧方向</span></label>
        <div class="sp-seg" role="tablist">
          <button type="button" id="btnHoriz" class="on" role="tab">水平彈簧</button>
          <button type="button" id="btnVert" role="tab">豎直彈簧</button>
        </div>
      </div>
      <div class="control-box">
        <label><span>顯示視角</span></label>
        <div class="sp-seg" role="tablist">
          <button type="button" id="btn3D" class="on" role="tab">3D 立體</button>
          <button type="button" id="btn2D" role="tab">2D 平面</button>
        </div>
      </div>
      <div class="control-box">
        <button type="button" id="slowMoBtn" class="sp-chip"><span class="box"></span>0.25× 慢動作</button>
      </div>
      <div class="control-box">
        <label for="mSlider"><span>物塊質量 <i>m</i></span><span class="val"><span id="mVal">${state.m.toFixed(1)}</span> kg</span></label>
        <input type="range" id="mSlider" min="${LMT.m.min}" max="${LMT.m.max}" step="${LMT.m.step}" value="${state.m}">
      </div>
      <div class="control-box">
        <label for="kSlider"><span>勁度係數 <i>k</i></span><span class="val"><span id="kVal">${state.k.toFixed(1)}</span> N/m</span></label>
        <input type="range" id="kSlider" min="${LMT.k.min}" max="${LMT.k.max}" step="${LMT.k.step}" value="${state.k}">
      </div>
      <div class="control-box hide" id="gCtrlBox">
        <label for="gSlider"><span>重力加速度 <i>g</i></span><span class="val"><span id="gVal">${state.g.toFixed(1)}</span> m/s²</span></label>
        <input type="range" id="gSlider" min="${LMT.g.min}" max="${LMT.g.max}" step="${LMT.g.step}" value="${state.g}">
        <div class="sp-presets">
          <button type="button" id="gEarth" class="on">地球 9.8</button>
          <button type="button" id="gMoon">月球 1.6</button>
          <button type="button" id="gZero">失重 0</button>
        </div>
      </div>
      <div class="control-box">
        <label for="ampSlider"><span>振幅 <i>A</i></span><span class="val"><span id="ampVal">${state.amp.toFixed(2)}</span> m</span></label>
        <input type="range" id="ampSlider" min="${LMT.amp.min}" max="${LMT.amp.max}" step="${LMT.amp.step}" value="${state.amp}">
      </div>
      <div class="control-box">
        <label for="phiSlider"><span>初相位 <i>φ</i></span><span class="val"><span id="phiVal">${fmtPhi(state.phiDeg)}</span></span></label>
        <input type="range" id="phiSlider" min="${LMT.phiDeg.min}" max="${LMT.phiDeg.max}" step="${LMT.phiDeg.step}" value="${state.phiDeg}">
      </div>
      <div class="control-box">
        <label for="zetaSlider"><span>阻尼比 <i>ζ</i></span><span class="val"><span id="zetaVal">${state.zeta.toFixed(2)}</span></span></label>
        <input type="range" id="zetaSlider" min="${LMT.zeta.min}" max="${LMT.zeta.max}" step="${LMT.zeta.step}" value="${state.zeta}">
      </div>
      <div class="sp-formula" id="spFormula"></div>
      <div class="control-box" style="margin-top:10px;">
        <button type="button" id="startBtn" class="sp-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="sp-btn-sec">重設</button>
        <div class="sp-cam-row" id="camRow">
          <button type="button" id="camHomeBtn">斜視全景</button>
          <button type="button" id="camFrontBtn">正視視角</button>
        </div>
      </div>
    `;

    stageWrapper.innerHTML = `
      <div id="spLayout">
        <div id="spViewWrap">
          <canvas id="sp3d"></canvas>
          <canvas id="sp2d" class="hide"></canvas>
          <div class="sp-tag" id="tagMass" style="--c:#38bdf8;"><span class="dot"></span><b id="tagMassName">振子</b><span id="tagMassTxt"></span></div>
          <div class="sp-tag" id="tagEq" style="--c:#fbbf24;"><span class="dot"></span><b>平衡 O</b><span id="tagEqTxt"></span></div>
          <div class="sp-tag" id="tagL0" style="--c:#94a3b8;"><span class="dot"></span><b>原長 L₀</b><span></span></div>
          <div class="sp-force-hud hide" id="spForceHud">
            <div class="row"><span class="dot" style="background:#a855f7;"></span><span id="hudMg">重力 mg = 0.0 N ↓</span></div>
            <div class="row"><span class="dot" style="background:#10b981;"></span><span id="hudFk">彈力 F彈 = 0.0 N ↑</span></div>
            <div class="row"><span class="dot" style="background:#ef4444;"></span><span id="hudFnet">合力 F合 = +0.0 N</span></div>
            <div class="row"><span class="dot" style="background:#38bdf8;"></span><span id="hudV">速度 v = +0.00 m/s</span></div>
          </div>
          <div class="sp-hint" id="spHint">拖曳旋轉 3D 視角 · 滾輪縮放</div>
          <div class="sp-loading" id="spLoading">正在組裝 3D 彈簧振子…</div>
        </div>
        <div id="spGraphsWrap">
          <canvas id="graphsCanvas"></canvas>
        </div>
      </div>
    `;

    cardsGrid.innerHTML = `
      <div class="data-card highlight"><span class="card-label">週期 <i>T</i></span><div class="card-num-wrapper"><span class="card-num" id="cardT">0.00</span><span class="card-unit">s</span></div></div>
      <div class="data-card highlight"><span class="card-label">位移 <i>x</i></span><div class="card-num-wrapper"><span class="card-num" id="cardX">0.00</span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">速度 <i>v</i></span><div class="card-num-wrapper"><span class="card-num" id="cardV">0.00</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card"><span class="card-label">加速度 <i>a</i></span><div class="card-num-wrapper"><span class="card-num" id="cardA">0.00</span><span class="card-unit">m/s²</span></div></div>
      <div class="data-card"><span class="card-label">角頻率 <i>ω</i></span><div class="card-num-wrapper"><span class="card-num" id="cardW">0.00</span><span class="card-unit">rad/s</span></div></div>
      <div class="data-card"><span class="card-label">平衡伸長 Δ<i>x</i>₀</span><div class="card-num-wrapper"><span class="card-num" id="cardEq">0.00</span><span class="card-unit">m</span></div></div>
    `;

    const $ = (id) => document.getElementById(id);

    function syncUI() {
        const isV = state.mode === 'vertical';
        const is2D = state.viewMode === '2d';
        $('btnHoriz').classList.toggle('on', !isV);
        $('btnVert').classList.toggle('on', isV);
        $('btn3D').classList.toggle('on', !is2D);
        $('btn2D').classList.toggle('on', is2D);
        $('sp3d').classList.toggle('hide', is2D);
        $('sp2d').classList.toggle('hide', !is2D);
        $('spHint').classList.toggle('hide', is2D);
        $('camRow').classList.toggle('hide', is2D);
        if (is2D) {
            $('tagMass').classList.remove('show');
            $('tagEq').classList.remove('show');
            $('tagL0').classList.remove('show');
            $('spLoading').classList.add('done');
        }
        $('slowMoBtn').classList.toggle('on', state.slowMo);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        $('gCtrlBox').classList.toggle('hide', !isV);
        $('spForceHud').classList.toggle('hide', !isV);
        $('gEarth').classList.toggle('on', Math.abs(state.g - 9.8) < 0.05);
        $('gMoon').classList.toggle('on', Math.abs(state.g - 1.6) < 0.05);
        $('gZero').classList.toggle('on', Math.abs(state.g - 0) < 0.05);

        $('mSlider').value = state.m; $('mVal').textContent = state.m.toFixed(1);
        $('kSlider').value = state.k; $('kVal').textContent = state.k.toFixed(1);
        $('gSlider').value = state.g; $('gVal').textContent = state.g.toFixed(1);
        $('ampSlider').value = state.amp; $('ampVal').textContent = state.amp.toFixed(2);
        $('phiSlider').value = state.phiDeg; $('phiVal').textContent = fmtPhi(state.phiDeg);
        $('zetaSlider').value = state.zeta; $('zetaVal').textContent = state.zeta.toFixed(2);

        const el = $('spFormula');
        if (el) el.innerHTML = (window.katex && window.katex.renderToString) ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : 'x = A sin(ωt + φ)';
    }

    function updateCards() {
        const s = curState();
        $('cardT').textContent = s.T.toFixed(2);
        $('cardX').textContent = s.x.toFixed(2);
        $('cardV').textContent = s.v.toFixed(2);
        $('cardA').textContent = s.a.toFixed(2);
        $('cardW').textContent = s.omega0.toFixed(2);
        $('cardEq').textContent = s.eqExt.toFixed(2);
        if (state.mode === 'vertical') {
            $('hudMg').textContent = `重力 mg = ${s.fGravV.toFixed(1)} N ↓`;
            const fkDir = s.fSpringV <= 0 ? '↑' : '↓';
            $('hudFk').textContent = `彈力 F彈 = ${Math.abs(s.fSpringV).toFixed(1)} N ${fkDir}`;
            $('hudFnet').textContent = `合力 F合 = ${s.fNet >= 0 ? '+' : ''}${s.fNet.toFixed(1)} N`;
            $('hudV').textContent = `速度 v = ${s.v >= 0 ? '+' : ''}${s.v.toFixed(2)} m/s`;
        }
        return s;
    }

    // ======================================================================
    // 右側三張獨立同步大圖（x–t / v–t / a–t）
    // ======================================================================
    function drawSplitGraphs(s) {
        const wrap = $('spGraphsWrap');
        const cv = $('graphsCanvas');
        if (!wrap || !cv) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(100, wrap.clientWidth - 24);
        const H = Math.max(180, wrap.clientHeight - 20);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr);
            cv.height = Math.round(H * dpr);
            cv.style.width = W + 'px';
            cv.style.height = H + 'px';
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#070b12';
        ctx.fillRect(0, 0, W, H);

        const gap = 12;
        const panelH = (H - gap * 2) / 3;
        const padL = 48, padR = 14, padT = 26, padB = 18;
        const tMax = 3 * s.T;
        const tStart = Math.floor(s.t / tMax) * tMax;
        const ws = Sk.waveSeries(state, tMax, 180, tStart);
        const plotW = Math.max(40, W - padL - padR);
        const X = (t) => padL + ((t - tStart) / tMax) * plotW;

        const configs = [
            { title: '位移 – 時間圖  x(t) = A sin(ωt + φ)', unit: 'm',    pts: ws.xPts, cur: s.x, col: '#38bdf8', maxVal: Math.max(0.2, s.amp) * 1.18 },
            { title: '速度 – 時間圖  v(t) = Aω cos(ωt + φ)', unit: 'm/s',  pts: ws.vPts, cur: s.v, col: '#34d399', maxVal: Math.max(0.5, s.amp * s.omega0) * 1.18 },
            { title: '加速度 – 時間圖  a(t) = −ω²x',          unit: 'm/s²', pts: ws.aPts, cur: s.a, col: '#fb923c', maxVal: Math.max(1.0, s.amp * s.omega0 * s.omega0) * 1.18 },
        ];

        configs.forEach((cfg, idx) => {
            const top = idx * (panelH + gap);
            const ph = Math.max(24, panelH - padT - padB);
            const midY = top + padT + ph / 2;
            const Y = (val) => midY - (val / cfg.maxVal) * (ph * 0.45);

            // 卡片外框
            ctx.fillStyle = '#0c1220';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(0.5, top + 0.5, W - 1, panelH - 1, 6);
            ctx.fill(); ctx.stroke();

            // 細格線（對齊半週期）
            ctx.strokeStyle = 'rgba(148,163,184,0.10)';
            ctx.lineWidth = 1;
            for (let k = 0; k <= 6; k++) {
                const gx = X(tStart + k * 0.5 * s.T);
                ctx.beginPath(); ctx.moveTo(gx, top + padT); ctx.lineTo(gx, top + padT + ph); ctx.stroke();
            }
            // 零軸
            ctx.strokeStyle = 'rgba(148,163,184,0.42)';
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(padL, midY); ctx.lineTo(W - padR, midY); ctx.stroke();

            // 縱軸刻度
            ctx.font = '10px "IBM Plex Mono", monospace';
            ctx.fillStyle = '#94a3b8';
            ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
            const lim = cfg.maxVal / 1.18;
            ctx.fillText(`+${lim.toFixed(1)}`, padL - 6, Y(lim));
            ctx.fillText('0', padL - 6, midY);
            ctx.fillText(`-${lim.toFixed(1)}`, padL - 6, Y(-lim));

            // 時間軸刻度（只在最下面一張顯示完整週期刻度）
            if (idx === 2) {
                ctx.textBaseline = 'top';
                for (let k = 0; k <= 3; k++) {
                    const tk = tStart + k * s.T;
                    let label;
                    if (tStart < 1e-6) {
                        label = k === 0 ? '0' : `${tk.toFixed(1)}s (${k === 1 ? 'T' : `${k}T`})`;
                    } else {
                        label = `${tk.toFixed(1)}s`;
                    }
                    ctx.textAlign = k === 0 ? 'left' : (k === 3 ? 'right' : 'center');
                    ctx.fillText(label, X(tk), top + padT + ph + 3);
                }
            }

            // 波形
            ctx.strokeStyle = cfg.col;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            cfg.pts.forEach((p, i) => {
                if (i === 0) ctx.moveTo(X(p.x), Y(p.y));
                else ctx.lineTo(X(p.x), Y(p.y));
            });
            ctx.stroke();

            // 標題與即時讀數
            ctx.font = 'bold 11.5px "Noto Sans TC", sans-serif';
            ctx.fillStyle = '#e2e8f0';
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillText(cfg.title, 12, top + 14);
            ctx.font = 'bold 11px "IBM Plex Mono", monospace';
            ctx.fillStyle = cfg.col;
            ctx.textAlign = 'right';
            ctx.fillText(`${cfg.cur >= 0 ? '+' : ''}${cfg.cur.toFixed(2)} ${cfg.unit}`, W - 12, top + 14);

            // 當下圓點
            const cx = X(s.t), cy = Y(cfg.cur);
            ctx.fillStyle = cfg.col;
            ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
        });

        // 貫穿三張圖的垂直白色時間同步游標
        const syncX = X(s.t);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(255,255,255,0.58)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(syncX, padT);
        ctx.lineTo(syncX, H - padB);
        ctx.stroke();
        ctx.restore();
    }

    // ======================================================================
    // 2D 平面高清畫布（水平／豎直）
    // ======================================================================
    function draw2DView(s) {
        const wrap = $('spViewWrap');
        const cv = $('sp2d');
        if (!wrap || !cv || state.viewMode !== '2d') return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(100, wrap.clientWidth);
        const H = Math.max(100, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);

        // 淡格紙背景
        ctx.strokeStyle = 'rgba(148,163,184,0.16)'; ctx.lineWidth = 1;
        for (let x = 0; x < W; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        const drawSpring2D = (x1, y1, x2, y2, coils, amp) => {
            const dx = x2 - x1, dy = y2 - y1;
            const len = Math.hypot(dx, dy);
            const ux = dx / len, uy = dy / len;
            const nx = -uy, ny = ux;
            ctx.strokeStyle = '#334155'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
            ctx.beginPath(); ctx.moveTo(x1, y1);
            const n = coils * 2;
            const lead = Math.min(20, len * 0.1);
            ctx.lineTo(x1 + ux * lead, y1 + uy * lead);
            for (let i = 1; i < n; i++) {
                const f = lead + (len - lead * 2) * (i / n);
                const side = i % 2 === 1 ? amp : -amp;
                ctx.lineTo(x1 + ux * f + nx * side, y1 + uy * f + ny * side);
            }
            ctx.lineTo(x2 - ux * lead, y2 - uy * lead);
            ctx.lineTo(x2, y2);
            ctx.stroke();
        };

        const drawArrow2D = (x1, y1, x2, y2, col, label, labelSide) => {
            const dx = x2 - x1, dy = y2 - y1;
            if (Math.hypot(dx, dy) < 8) return;
            const ang = Math.atan2(dy, dx);
            ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3.2;
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x2, y2);
            ctx.lineTo(x2 - 11 * Math.cos(ang - 0.42), y2 - 11 * Math.sin(ang - 0.42));
            ctx.lineTo(x2 - 11 * Math.cos(ang + 0.42), y2 - 11 * Math.sin(ang + 0.42));
            ctx.closePath(); ctx.fill();
            ctx.font = 'bold 12px "Noto Sans TC", sans-serif';
            if (labelSide === 'left') {
                ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
                ctx.fillText(label, x1 - 10, (y1 + y2) / 2);
            } else if (labelSide === 'right') {
                ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
                ctx.fillText(label, x1 + 10, (y1 + y2) / 2);
            } else {
                ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
                ctx.fillText(label, (x1 + x2) / 2, Math.min(y1, y2) - 8);
            }
        };

        if (state.mode === 'horizontal') {
            const railY = H * 0.56;
            const wallX = W * 0.12;
            const eqX = W * 0.56;
            const pxPerM = Math.min(130, W * 0.18);
            const bx = eqX + s.x * pxPerM;
            const bw = 64 + Math.cbrt(s.m) * 14, bh = 54 + Math.cbrt(s.m) * 10;

            // 軌道與牆
            ctx.fillStyle = '#e2e8f0'; ctx.fillRect(wallX, railY, W * 0.8, 12);
            ctx.fillStyle = '#1e3a5f'; ctx.fillRect(wallX - 18, railY - 90, 18, 102);

            // ±A 界線與平衡位置 O
            ctx.save(); ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5;
            ctx.strokeStyle = '#94a3b8';
            ctx.beginPath(); ctx.moveTo(eqX - s.amp * pxPerM, railY - 120); ctx.lineTo(eqX - s.amp * pxPerM, railY + 26); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(eqX + s.amp * pxPerM, railY - 120); ctx.lineTo(eqX + s.amp * pxPerM, railY + 26); ctx.stroke();
            ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(eqX, railY - 130); ctx.lineTo(eqX, railY + 30); ctx.stroke();
            ctx.restore();

            ctx.font = 'bold 12px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
            ctx.fillStyle = '#64748b'; ctx.fillText(`−A`, eqX - s.amp * pxPerM, railY + 42);
            ctx.fillText(`+A`, eqX + s.amp * pxPerM, railY + 42);
            ctx.fillStyle = '#b45309'; ctx.fillText(`平衡 O (x=0)`, eqX, railY + 42);

            drawSpring2D(wallX, railY - bh / 2, bx - bw / 2, railY - bh / 2, 10, 14);
            ctx.fillStyle = '#1d4ed8'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.roundRect(bx - bw / 2, railY - bh, bw, bh, 6); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fff'; ctx.font = 'bold 13px "IBM Plex Mono", monospace'; ctx.textBaseline = 'middle';
            ctx.fillText(`${s.m.toFixed(1)}kg`, bx, railY - bh / 2);

            drawArrow2D(bx, railY - bh - 18, bx + Math.max(-110, Math.min(110, s.v * 20)), railY - bh - 18, '#0f766e', `v=${s.v.toFixed(2)}`);
            drawArrow2D(bx, railY - bh / 2, bx + Math.max(-110, Math.min(110, s.fNet * 4.5)), railY - bh / 2, '#dc2626', `F=${s.fNet.toFixed(1)}N`);

            ctx.fillStyle = '#1e3a5f'; ctx.font = 'bold 14px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
            ctx.fillText('2D 水平彈簧振子（正視圖）', 18, 16);
        } else {
            const cx = W * 0.48;
            const topY = H * 0.14;
            const l0Len = H * 0.28;
            const eqDrop = Math.min(H * 0.20, s.eqExtV * 58);
            const eqY = topY + l0Len + eqDrop;
            const pxPerM = Math.min(82, H * 0.13);
            const by = eqY + s.x * pxPerM;
            const bw = 64 + Math.cbrt(s.m) * 12, bh = 52 + Math.cbrt(s.m) * 10;

            // 頂部固定橫樑
            ctx.fillStyle = '#1e3a5f'; ctx.fillRect(cx - 75, topY - 14, 150, 14);
            // 原長 L0 與平衡 O 基準線
            ctx.save(); ctx.setLineDash([5, 5]); ctx.lineWidth = 1.6;
            ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(cx - 115, topY + l0Len); ctx.lineTo(cx + 125, topY + l0Len); ctx.stroke();
            ctx.strokeStyle = '#d97706'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(cx - 115, eqY); ctx.lineTo(cx + 125, eqY); ctx.stroke();
            ctx.restore();
            ctx.font = 'bold 11.5px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillStyle = '#64748b'; ctx.fillText('原長 L₀', cx + 132, topY + l0Len);
            ctx.fillStyle = '#b45309'; ctx.fillText(`平衡 O (Δx₀=${s.eqExtV.toFixed(2)}m)`, cx + 132, eqY);

            drawSpring2D(cx, topY, cx, by - bh / 2, 10, 14);
            ctx.fillStyle = '#d97706'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.roundRect(cx - bw / 2, by - bh / 2, bw, bh, 6); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fff'; ctx.font = 'bold 13px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
            ctx.fillText(`${s.m.toFixed(1)}kg`, cx, by);

            const fScale2D = 3.2;
            const mgLen = Math.min(95, s.fGravV * fScale2D);
            const fkLen = Math.min(95, Math.abs(s.fSpringV) * fScale2D);
            const fkDir = s.fSpringV <= 0 ? -1 : 1;
            drawArrow2D(cx, by + bh / 2, cx, by + bh / 2 + mgLen, '#9333ea', `mg=${s.fGravV.toFixed(1)}N`, 'left');
            drawArrow2D(cx + 16, by - bh / 2, cx + 16, by - bh / 2 + fkDir * fkLen, '#059669', `F彈=${Math.abs(s.fSpringV).toFixed(1)}N`, 'right');
            drawArrow2D(cx + bw / 2 + 26, by, cx + bw / 2 + 26, by + Math.max(-90, Math.min(90, s.fNet * 4.2)), '#dc2626', `F合=${s.fNet.toFixed(1)}N`, 'right');
            drawArrow2D(cx - bw / 2 - 26, by, cx - bw / 2 - 26, by + Math.max(-90, Math.min(90, s.v * 20)), '#0f766e', `v=${s.v.toFixed(2)}`, 'left');

            ctx.fillStyle = '#1e3a5f'; ctx.font = 'bold 14px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
            ctx.fillText(`2D 豎直彈簧振子（g = ${s.g.toFixed(1)} m/s²）`, 18, 16);
        }
    }

    // ======================================================================
    // Three.js 3D 場景
    // ======================================================================
    let THREE = null, renderer, scene, camera, viewWrap;
    let camYaw = 0.0, camPitch = 0.08, camDist = state.mode === 'vertical' ? 11.4 : 15.6;
    let targetYaw = camYaw, targetPitch = camPitch, targetDist = camDist;
    let isDragging = false, lastPX = 0, lastPY = 0;

    let groupH, groupV;
    let springH, blockH, eqLineH, fArrowH, vArrowH;
    let springV, blockV, eqLineV, l0LineV, fArrowV, vArrowV, mgArrowV, kArrowV;

    function createBreadboardTexture() {
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
        const g = cv.getContext('2d'); g.fillStyle = '#181614'; g.fillRect(0, 0, 512, 512);
        g.fillStyle = 'rgba(0,0,0,0.52)';
        for (let x = 32; x < 512; x += 64) for (let y = 32; y < 512; y += 64) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
        const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 3);
        return tex;
    }

    function createHelixMesh(color) {
        return new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color, metalness: 0.88, roughness: 0.22 }));
    }

    function updateHelix(mesh, length, turns, radius, vertical) {
        const L = Math.max(0.45, length);
        const pts = []; const segs = 90;
        for (let i = 0; i <= segs; i++) {
            const t = i / segs; const ang = t * turns * Math.PI * 2;
            const r = (i < 3 || i > segs - 3) ? 0 : radius;
            if (vertical) pts.push(new THREE.Vector3(Math.cos(ang) * r, -t * L, Math.sin(ang) * r));
            else pts.push(new THREE.Vector3(t * L, Math.cos(ang) * r, Math.sin(ang) * r));
        }
        mesh.geometry.dispose();
        mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 72, 0.044, 8, false);
    }

    function create3DArrow(color) {
        const g = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.42 });
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 1, 14), mat);
        shaft.rotation.z = -Math.PI / 2; shaft.position.x = 0.5;
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 16), mat);
        head.rotation.z = -Math.PI / 2; head.position.x = 1.05;
        g.add(shaft, head); g.userData = { shaft, head }; return g;
    }

    function setArrow(arr, x, y, z, dx, dy, len) {
        if (len < 0.16) { arr.visible = false; return; }
        arr.visible = true; arr.position.set(x, y, z);
        arr.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(dx, dy, 0).normalize());
        const sl = Math.max(0.06, len - 0.28);
        arr.userData.shaft.scale.set(1, sl, 1); arr.userData.shaft.position.x = sl / 2;
        arr.userData.head.position.x = sl + 0.14;
    }

    function buildEnvMap() {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const es = new THREE.Scene(); es.background = new THREE.Color(0x161412);
        const p1 = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), new THREE.MeshBasicMaterial({ color: 0xfff5e6, side: THREE.DoubleSide }));
        p1.position.set(0, 10, 4); p1.rotation.x = Math.PI / 2; es.add(p1);
        const rt = pmrem.fromScene(es, 0.04); pmrem.dispose(); return rt.texture;
    }

    function buildScene() {
        viewWrap = $('spViewWrap');
        const canvas = $('sp3d');
        const r = viewWrap.getBoundingClientRect();
        const w = Math.max(1, r.width), h = Math.max(1, r.height);

        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: STILL });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        renderer.shadowMap.enabled = true;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0b0907);
        scene.fog = new THREE.Fog(0x0b0907, 24, 52);
        scene.environment = buildEnvMap();
        camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 120);

        scene.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 0.7));
        const key = new THREE.SpotLight(0xfff7ed, 90, 52, Math.PI / 4, 0.45, 1.4);
        key.position.set(5, 13, 12); key.castShadow = true; scene.add(key);

        const floor = new THREE.Mesh(
            new THREE.BoxGeometry(28, 0.5, 16),
            new THREE.MeshStandardMaterial({ map: createBreadboardTexture(), roughness: 0.72, metalness: 0.35 })
        );
        floor.position.y = -2.85; floor.receiveShadow = true; scene.add(floor);

        const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1f242c, metalness: 0.65, roughness: 0.42 });
        const aluMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.28 });

        groupH = new THREE.Group();
        const rail = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.34, 1.7), aluMat);
        rail.position.set(0, -2.43, 0); rail.receiveShadow = true;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.0, 1.8), darkMetal);
        wall.position.set(-4.2, -1.25, 0); wall.castShadow = true;
        springH = createHelixMesh(0xe2e8f0); springH.position.set(-3.98, -1.66, 0);
        blockH = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 1.1), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.68, roughness: 0.26 }));
        blockH.castShadow = true;
        eqLineH = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 2.1), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
        eqLineH.position.set(0.35, -2.24, 0);
        fArrowH = create3DArrow(0xef4444); vArrowH = create3DArrow(0x38bdf8);
        groupH.add(rail, wall, springH, blockH, eqLineH, fArrowH, vArrowH);
        scene.add(groupH);

        groupV = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.28, 2.3), darkMetal); base.position.set(0, -2.46, 0);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 6.2, 0.28), aluMat); post.position.set(-1.3, 0.72, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.26, 0.34), aluMat); arm.position.set(-0.4, 3.72, 0);
        springV = createHelixMesh(0xfde68a); springV.position.set(0.22, 3.58, 0);
        blockV = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.7, 28), new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.24 }));
        blockV.castShadow = true;
        l0LineV = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.03, 0.04), new THREE.MeshBasicMaterial({ color: 0x94a3b8 }));
        eqLineV = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.045, 0.05), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
        fArrowV = create3DArrow(0xef4444); vArrowV = create3DArrow(0x38bdf8);
        mgArrowV = create3DArrow(0xa855f7); kArrowV = create3DArrow(0x10b981);
        groupV.add(base, post, arm, springV, blockV, l0LineV, eqLineV, fArrowV, vArrowV, mgArrowV, kArrowV);
        scene.add(groupV);

        canvas.addEventListener('pointerdown', (e) => { isDragging = true; lastPX = e.clientX; lastPY = e.clientY; canvas.setPointerCapture(e.pointerId); });
        canvas.addEventListener('pointermove', (e) => {
            if (!isDragging) return;
            targetYaw -= (e.clientX - lastPX) * 0.006;
            targetPitch = Math.max(0.06, Math.min(1.32, targetPitch + (e.clientY - lastPY) * 0.006));
            lastPX = e.clientX; lastPY = e.clientY;
        });
        const stop = (e) => { isDragging = false; try { canvas.releasePointerCapture(e.pointerId); } catch (_) {} };
        canvas.addEventListener('pointerup', stop); canvas.addEventListener('pointercancel', stop);
        canvas.addEventListener('wheel', (e) => { e.preventDefault(); targetDist = Math.max(6, Math.min(22, targetDist + e.deltaY * 0.012)); }, { passive: false });

        window.addEventListener('resize', () => {
            if (!renderer || !viewWrap) return;
            const rr = viewWrap.getBoundingClientRect();
            const ww = Math.max(1, rr.width), hh = Math.max(1, rr.height);
            camera.aspect = ww / hh; camera.updateProjectionMatrix(); renderer.setSize(ww, hh, false);
        });
        $('spLoading').classList.add('done');
    }

    function projectTag(el, wx, wy, wz, text, show) {
        if (!el || !camera || !viewWrap || state.viewMode === '2d') { if (el) el.classList.remove('show'); return; }
        if (!show) { el.classList.remove('show'); return; }
        const v = new THREE.Vector3(wx, wy, wz).project(camera);
        if (v.z > 1 || v.z < -1) { el.classList.remove('show'); return; }
        const r = viewWrap.getBoundingClientRect();
        const sx = Math.max(54, Math.min(r.width - 54, (v.x * 0.5 + 0.5) * r.width));
        const sy = Math.max(24, Math.min(r.height - 46, (-v.y * 0.5 + 0.5) * r.height));
        el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
        if (text !== undefined) { const sp = el.querySelector('span:last-child'); if (sp) sp.textContent = text; }
        el.classList.add('show');
    }

    function update3D(s) {
        if (!THREE || !scene || state.viewMode !== '3d') return;
        const isV = state.mode === 'vertical';
        groupH.visible = !isV; groupV.visible = isV;

        if (!isV) {
            const bx = 0.35 + s.x * 1.9;
            const springLen = Math.max(0.55, bx - 0.55 - (-3.98));
            updateHelix(springH, springLen, 10, 0.27, false);
            blockH.position.set(bx, -1.72, 0);
            blockH.scale.setScalar(0.82 + Math.cbrt(s.m) * 0.14);
            setArrow(fArrowH, bx, -1.68, 0.78, s.fNet >= 0 ? 1 : -1, 0, Math.min(2.3, Math.abs(s.fNet) * 0.095));
            setArrow(vArrowH, bx, -0.78, 0, s.v >= 0 ? 1 : -1, 0, Math.min(2.2, Math.abs(s.v) * 0.4));
            $('tagMassName').textContent = '水平振子';
            projectTag($('tagMass'), bx, -0.2, 0, `x=${s.x.toFixed(2)}m`, true);
            projectTag($('tagEq'), 0.35, -2.0, 1.1, 'x=0', true);
            projectTag($('tagL0'), 0, 0, 0, '', false);
        } else {
            const topY = 3.58;
            const l0Len = 1.65;
            const eqDrop = Math.min(1.9, s.eqExtV * 0.72);
            const springLen = Math.max(0.55, l0Len + eqDrop + s.x * 0.9);
            const by = topY - springLen - 0.35;
            updateHelix(springV, springLen, 10, 0.26, true);
            blockV.position.set(0.22, by, 0);
            blockV.scale.setScalar(0.82 + Math.cbrt(s.m) * 0.14);
            l0LineV.position.set(0.22, topY - l0Len, 0);
            eqLineV.position.set(0.22, topY - l0Len - eqDrop, 0);
            const fScale = 0.065;
            setArrow(mgArrowV, 0.22, by - 0.36, 0.32, 0, -1, Math.min(2.2, s.fGravV * fScale));
            setArrow(kArrowV, 0.22, by + 0.36, 0.32, 0, s.fSpringV <= 0 ? 1 : -1, Math.min(2.2, Math.abs(s.fSpringV) * fScale));
            setArrow(fArrowV, 1.05, by, 0, 0, s.fNet >= 0 ? -1 : 1, Math.min(2.1, Math.abs(s.fNet) * 0.095));
            setArrow(vArrowV, -0.62, by, 0, 0, s.v >= 0 ? -1 : 1, Math.min(2.1, Math.abs(s.v) * 0.4));
            $('tagMassName').textContent = '豎直振子';
            projectTag($('tagMass'), 0.22, by - 0.6, 0, `x=${s.x.toFixed(2)}m`, true);
            projectTag($('tagL0'), 1.38, topY - l0Len + 0.12, 0, '', true);
            projectTag($('tagEq'), 1.48, topY - l0Len - eqDrop + 0.12, 0, `Δx₀=${s.eqExtV.toFixed(2)}m`, true);
        }
    }

    function applyCamFront() {
        targetYaw = 0.0;
        targetPitch = 0.08;
        targetDist = state.mode === 'vertical' ? 11.4 : 15.6;
    }

    function applyCamOblique() {
        if (state.mode === 'vertical') { targetYaw = 0.20; targetPitch = 0.16; targetDist = 11.8; }
        else { targetYaw = 0.20; targetPitch = 0.30; targetDist = 16.2; }
    }

    let lastTS = 0;
    function animate(ts) {
        requestAnimationFrame(animate);
        const dt = lastTS ? Math.min(0.05, (ts - lastTS) / 1000) : 0; lastTS = ts;
        if (state.running && dt > 0) state.simTime += dt * (state.slowMo ? 0.25 : 1.0);
        const s = updateCards();
        drawSplitGraphs(s);
        if (state.viewMode === '2d') {
            draw2DView(s);
        } else if (renderer && scene && camera) {
            camYaw += (targetYaw - camYaw) * 0.12;
            camPitch += (targetPitch - camPitch) * 0.12;
            camDist += (targetDist - camDist) * 0.12;
            const r = Math.cos(camPitch) * camDist;
            const lookX = state.mode === 'vertical' ? 0.0 : -0.6;
            const lookY = state.mode === 'vertical' ? 0.45 : -1.45;
            camera.position.set(Math.sin(camYaw) * r + lookX, Math.sin(camPitch) * camDist + lookY, Math.cos(camYaw) * r);
            camera.lookAt(lookX, lookY, 0);
            update3D(s);
            renderer.render(scene, camera);
        }
    }

    $('btnHoriz').addEventListener('click', () => { state.mode = 'horizontal'; applyCamFront(); syncUI(); });
    $('btnVert').addEventListener('click', () => { state.mode = 'vertical'; applyCamFront(); syncUI(); });
    $('btn3D').addEventListener('click', () => { state.viewMode = '3d'; syncUI(); });
    $('btn2D').addEventListener('click', () => { state.viewMode = '2d'; syncUI(); });
    $('slowMoBtn').addEventListener('click', () => { state.slowMo = !state.slowMo; syncUI(); });
    const bind = (id, key) => { $(id).addEventListener('input', (e) => { state[key] = parseFloat(e.target.value); state.simTime = 0; syncUI(); }); };
    bind('mSlider', 'm'); bind('kSlider', 'k'); bind('gSlider', 'g'); bind('ampSlider', 'amp'); bind('phiSlider', 'phiDeg'); bind('zetaSlider', 'zeta');
    $('gEarth').addEventListener('click', () => { state.g = 9.8; state.simTime = 0; syncUI(); });
    $('gMoon').addEventListener('click', () => { state.g = 1.6; state.simTime = 0; syncUI(); });
    $('gZero').addEventListener('click', () => { state.g = 0.0; state.simTime = 0; syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => {
        state.running = false; state.simTime = 0;
        state.m = LMT.m.def; state.k = LMT.k.def; state.g = LMT.g.def; state.amp = LMT.amp.def;
        state.phiDeg = LMT.phiDeg.def; state.zeta = LMT.zeta.def;
        syncUI();
    });
    $('camHomeBtn').addEventListener('click', applyCamOblique);
    $('camFrontBtn').addEventListener('click', applyCamFront);

    applyCamFront();
    camYaw = targetYaw; camPitch = targetPitch; camDist = targetDist;

    syncUI();
    const sInit = updateCards();
    drawSplitGraphs(sInit);
    if (state.viewMode === '2d') draw2DView(sInit);

    import(THREE_CDN).then((mod) => { THREE = mod; buildScene(); requestAnimationFrame(animate); }).catch((err) => {
        const ld = $('spLoading'); if (ld) ld.textContent = '3D 引擎載入失敗：' + err.message;
        requestAnimationFrame(animate);
    });
})();
