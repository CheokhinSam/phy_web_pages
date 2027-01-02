/**
 * 🏗️ 滑輪組與機械效率（三合一重製版 · 實體視角 ↔ 示意圖雙模式 · lab-shell）
 *
 * 整合定滑輪 (n=1)、動滑輪 (n=2)、多段滑輪組 (n=2..5) 與機械效率分析。
 * 全部幾何、段數、力與功的帳本皆由 MachineKit 作為唯一真相計算。
 */
(function () {
    'use strict';

    const Kit = window.MachineKit;
    if (!Kit) return;

    const qs = new URLSearchParams(location.search);
    const MODES = ['fixed', 'movable', 'n2', 'n3', 'n4', 'n5'];
    const VIEWS = ['realistic', 'schematic'];

    const DEFAULTS = {
        mode: MODES.includes(qs.get('mode')) ? qs.get('mode') : 'n4',
        view: VIEWS.includes(qs.get('view')) ? qs.get('view') : 'realistic',
        showLabels: true,
        showLever: true,
        pullAngle: 0,    // degrees (fixed pulley only)
        G: 400,          // N
        Gm: 60,          // N (movable pulley + frame)
        f: 0,            // N (friction per meter of rope pulled)
        hCm: 20,         // cm (object rise height, 0..40)
        running: false,
        animDir: 1,
    };

    const state = Object.assign({}, DEFAULTS);

    const MODE_META = {
        fixed:   { label: '定滑輪',       short: '定滑輪 (n=1)',  n: 1, tag: '等臂 · 改方向' },
        movable: { label: '動滑輪',       short: '動滑輪 (n=2)',  n: 2, tag: '省力一半' },
        n2:      { label: '滑輪組 2 段',  short: '滑輪組 (2段)',  n: 2, tag: '偶定 · 下拉' },
        n3:      { label: '滑輪組 3 段',  short: '滑輪組 (3段)',  n: 3, tag: '奇動 · 上拉' },
        n4:      { label: '滑輪組 4 段',  short: '滑輪組 (4段)',  n: 4, tag: '偶定 · 下拉' },
        n5:      { label: '滑輪組 5 段',  short: '滑輪組 (5段)',  n: 5, tag: '奇動 · 上拉' },
    };

    const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥'];
    const FORMULA = '\\begin{aligned} F &= \\frac{G + G_{\\text{動}}}{n} + f \\\\ s &= nh \\\\ \\eta &= \\frac{G}{G + G_{\\text{動}} + nf} \\end{aligned}';

    // Inject scoped styles
    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .ps-grid-mode { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; border-radius: 5px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .ps-grid-mode button { appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 6px 4px; border-radius: 4px; font-family: inherit; font-weight: 700; font-size: 0.74rem; transition: .15s; white-space: nowrap; }
      .ps-grid-mode button.on { background: #1e3a5f; color: #fff; box-shadow: 0 1px 2px rgba(15,23,42,.15); }
      .ps-seg-view { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 3px; border-radius: 5px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .ps-seg-view button { appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 6px 6px; border-radius: 4px; font-family: inherit; font-weight: 700; font-size: 0.78rem; transition: .15s; white-space: nowrap; }
      .ps-seg-view button.on { background: #0f766e; color: #fff; box-shadow: 0 1px 2px rgba(15,118,110,.25); }
      .ps-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; width: 100%; border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 4px; padding: 6px 9px; font-family: inherit; font-size: 0.76rem; font-weight: 600; text-align: left; }
      .ps-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .ps-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .ps-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .ps-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }
      .ps-chip.ps-disabled { opacity: 0.42; pointer-events: none; }
      .ps-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; }
      .ps-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #fff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; }
      .ps-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 7px 4px 11px; margin-top: 6px; overflow: hidden; text-align: center; }
      .ps-formula .katex { font-size: 0.85em !important; }
      .ps-formula .katex-display { margin: 0.15em 0 !important; }
      .ps-disabled { opacity: 0.42; pointer-events: none; }

      .ls-stage { background: #f1f5f9 !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; background: #f1f5f9 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; }

      #psLayout { display: grid; grid-template-columns: 1.42fr 1fr; width: 100%; height: 100%; min-height: 480px; background: #e2e8f0; gap: 1px; }
      #psRigWrap { position: relative; width: 100%; height: 100%; overflow: hidden; background: #f8fafc; display: flex; flex-direction: column; }
      #psRigCanvas { display: block; width: 100%; height: 100%; }
      #psChartsWrap { position: relative; width: 100%; height: 100%; overflow: hidden; background: #f8fafc; padding: 10px; box-sizing: border-box; }
      #psChartsCanvas { display: block; width: 100%; height: 100%; }

      .ps-badge { position: absolute; top: 10px; left: 10px; z-index: 4; display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px; border-radius: 999px; background: rgba(255,255,255,0.92); border: 1px solid rgba(15,23,42,0.14); box-shadow: 0 2px 8px rgba(15,23,42,0.08); backdrop-filter: blur(6px); font-size: 11.5px; font-weight: 700; color: #0f172a; pointer-events: none; }
      .ps-badge .dot { width: 8px; height: 8px; border-radius: 50%; background: #0f766e; }
      .ps-badge.schematic .dot { background: #1e3a5f; }
      .ps-bottom-bar { position: absolute; left: 10px; right: 10px; bottom: 10px; z-index: 4; padding: 6px 12px; border-radius: 5px; background: rgba(15,23,42,0.88); color: #f8fafc; font-size: 12px; font-weight: 600; text-align: center; letter-spacing: 0.01em; pointer-events: none; font-variant-numeric: tabular-nums; }

      @media (max-width: 900px) {
        #psLayout { grid-template-columns: 1fr; grid-template-rows: 420px 360px; height: auto; }
        #psRigWrap { height: 420px; }
        #psChartsWrap { height: 360px; padding: 8px; }
        .ls-stage .canvas-wrapper { height: auto !important; }
        .ps-bottom-bar { font-size: 10.5px; padding: 5px 8px; }
      }
    `;
    document.head.appendChild(styleEl);

    const ctrlPanel = document.getElementById('controlPanel');
    const stageWrapper = document.querySelector('.ls-stage .canvas-wrapper');
    const cardsGrid = document.getElementById('dataCardsGrid');
    if (!ctrlPanel || !stageWrapper || !cardsGrid) return;

    ctrlPanel.innerHTML = `
      <div class="control-box">
        <label><span>滑輪配置</span></label>
        <div class="ps-grid-mode" role="tablist">
          <button type="button" data-mode="fixed" role="tab">定滑輪 (n=1)</button>
          <button type="button" data-mode="movable" role="tab">動滑輪 (n=2)</button>
          <button type="button" data-mode="n2" role="tab">滑輪組 (2段)</button>
          <button type="button" data-mode="n3" role="tab">滑輪組 (3段)</button>
          <button type="button" data-mode="n4" role="tab">滑輪組 (4段)</button>
          <button type="button" data-mode="n5" role="tab">滑輪組 (5段)</button>
        </div>
      </div>
      <div class="control-box">
        <label><span>顯示風格</span></label>
        <div class="ps-seg-view" role="tablist">
          <button type="button" data-view="realistic" role="tab">實體視角</button>
          <button type="button" data-view="schematic" role="tab">示意圖</button>
        </div>
      </div>
      <div class="control-box" style="display:flex; flex-direction:column; gap:5px;">
        <button type="button" id="psLabelBtn" class="ps-chip on"><span class="box"></span>承重編號與力箭頭</button>
        <button type="button" id="psLeverBtn" class="ps-chip on"><span class="box"></span>槓桿本質疊圖</button>
      </div>
      <div class="control-box" id="psAngleBox">
        <label for="psAngleSlider"><span>拉繩方向 θ</span><span class="val"><span id="psAngleVal">0</span> °</span></label>
        <input type="range" id="psAngleSlider" min="0" max="60" step="5" value="0">
      </div>
      <div class="control-box">
        <label for="psGSlider"><span>物重 <i>G</i></span><span class="val"><span id="psGVal">400</span> N</span></label>
        <input type="range" id="psGSlider" min="100" max="800" step="20" value="400">
      </div>
      <div class="control-box" id="psGmBox">
        <label for="psGmSlider"><span>動滑輪＋框重 <i>G</i><sub>動</sub></span><span class="val"><span id="psGmVal">60</span> N</span></label>
        <input type="range" id="psGmSlider" min="0" max="160" step="10" value="60">
      </div>
      <div class="control-box">
        <label for="psFSlider"><span>摩擦阻力 <i>f</i></span><span class="val"><span id="psFVal">0</span> N</span></label>
        <input type="range" id="psFSlider" min="0" max="40" step="2" value="0">
      </div>
      <div class="control-box">
        <label for="psHSlider"><span>物體上升 <i>h</i></span><span class="val"><span id="psHVal">20</span> cm</span></label>
        <input type="range" id="psHSlider" min="0" max="40" step="1" value="20">
      </div>
      <div class="ps-formula" id="psFormula"></div>
      <div class="control-box" style="margin-top:8px;">
        <button type="button" id="startBtn" class="ps-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="ps-btn-sec">重設</button>
      </div>
    `;

    stageWrapper.innerHTML = `
      <div id="psLayout">
        <div id="psRigWrap">
          <canvas id="psRigCanvas"></canvas>
          <div class="ps-badge" id="psModeBadge"><span class="dot"></span><span id="psModeBadgeText">滑輪組 4 段 · 實體視角</span></div>
          <div class="ps-bottom-bar" id="psBottomBar">4 段承重分擔 460 N → F = 115.0 N ｜ s ÷ h = 4 ｜ η = 87.0%</div>
        </div>
        <div id="psChartsWrap">
          <canvas id="psChartsCanvas"></canvas>
        </div>
      </div>
    `;

    cardsGrid.innerHTML = `
      <div class="data-card"><span class="card-label">承重繩段 <i>n</i></span><div class="card-num-wrapper"><span class="card-num" id="cardN">4</span><span class="card-unit">段</span></div></div>
      <div class="data-card highlight"><span class="card-label">手的拉力 <i>F</i></span><div class="card-num-wrapper"><span class="card-num" id="cardF">115.0</span><span class="card-unit">N</span></div></div>
      <div class="data-card"><span class="card-label">物體上升 <i>h</i></span><div class="card-num-wrapper"><span class="card-num" id="cardH">20</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">手拉距離 <i>s</i></span><div class="card-num-wrapper"><span class="card-num" id="cardS">80</span><span class="card-unit">cm</span></div></div>
      <div class="data-card"><span class="card-label">有用功 / 總功</span><div class="card-num-wrapper"><span class="card-num" id="cardW" style="font-size:1.05rem;">80 / 92</span><span class="card-unit">J</span></div></div>
      <div class="data-card highlight"><span class="card-label">機械效率 <i>η</i></span><div class="card-num-wrapper"><span class="card-num" id="cardEta">87.0</span><span class="card-unit">%</span></div></div>
    `;

    const $ = (id) => document.getElementById(id);

    // ======================================================================
    // 唯一物理真相：全由 MachineKit 計算
    // ======================================================================
    const WORLD_W = 640;
    const WORLD_H = 560;
    const CEIL_Y = 74;
    const PX_PER_M = 280; // 0.40 m = 112 px

    function computeModel() {
        const meta = MODE_META[state.mode];
        const hM = state.hCm / 100;
        const sM = meta.n * hM;
        const hPx = hM * PX_PER_M;
        const sPx = sM * PX_PER_M;

        let baseRig, rig, path, phys;
        if (state.mode === 'fixed') {
            const angRad = state.pullAngle * Kit.DEG;
            baseRig = Kit.singleRig('fixed', { r: 34, cx: 292, ceilY: CEIL_Y, gap: 28, loadY: 392 });
            rig = Kit.liftRig(baseRig, hPx);
            path = Kit.threadSingle(rig, { angle: angRad, s: sPx });
            phys = Kit.fixedPulleyState({ G: state.G, f: state.f, s: sM });
        } else if (state.mode === 'movable') {
            baseRig = Kit.singleRig('movable', { r: 34, cx: 292, ceilY: CEIL_Y, my: 372, handY0: 230 });
            rig = Kit.liftRig(baseRig, hPx);
            path = Kit.threadSingle(rig, { s: sPx });
            phys = Kit.movablePulleyState({ G: state.G, Gm: state.Gm, f: state.f, s: sM });
        } else {
            const n = meta.n;
            const r = n >= 5 ? 25 : 28;
            const totalW = 2 * n * r;
            const x0 = Math.round(310 - totalW / 2) + 8;
            const handDownY = 232;
            const handUpY = 248;
            baseRig = Kit.rigFor(n, { r, x0, ceilY: CEIL_Y, my: 368, gap: 24, handDownY, handUpY });
            rig = Kit.liftRig(baseRig, hPx);
            const handY = Kit.handYAt(baseRig, n, Math.min(sPx, 178));
            path = Kit.threadRope(n, rig, handY);
            phys = Kit.pulleyState(path, rig, state.G, state.Gm, state.f, sM);
        }

        const supporting = Kit.supportingSegs(path, rig);
        const freeSeg = path.segs.find(g => g.kind === 'line' && g.free) || null;

        // Baseline n=2 & η(n) series (all via MachineKit.ledger / fixedPulleyState)
        const baseN2 = Kit.ledger(2, state.G, state.Gm, state.f, 2 * hM);
        const series = [
            Object.assign({ n: 1, label: '定', fixed: true }, Kit.fixedPulleyState({ G: state.G, f: state.f, s: hM })),
        ];
        for (let k = 2; k <= 5; k++) {
            series.push(Object.assign({ n: k, label: String(k), fixed: false }, Kit.ledger(k, state.G, state.Gm, state.f, k * hM)));
        }

        return {
            meta, hM, sM, hPx, sPx,
            baseRig, rig, path, supporting, freeSeg,
            phys, baseN2, series,
        };
    }

    // ======================================================================
    // UI 同步
    // ======================================================================
    function syncUI() {
        ctrlPanel.querySelectorAll('.ps-grid-mode button').forEach(b => b.classList.toggle('on', b.dataset.mode === state.mode));
        ctrlPanel.querySelectorAll('.ps-seg-view button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('psLabelBtn').classList.toggle('on', state.showLabels);
        const canLever = state.mode === 'fixed' || state.mode === 'movable';
        $('psLeverBtn').classList.toggle('on', state.showLever && canLever);
        $('psLeverBtn').classList.toggle('ps-disabled', !canLever);

        $('psAngleBox').classList.toggle('ps-disabled', state.mode !== 'fixed');
        $('psGmBox').classList.toggle('ps-disabled', state.mode === 'fixed');

        $('psAngleSlider').value = state.pullAngle; $('psAngleVal').textContent = state.pullAngle;
        $('psGSlider').value = state.G; $('psGVal').textContent = state.G;
        $('psGmSlider').value = state.Gm; $('psGmVal').textContent = state.Gm;
        $('psFSlider').value = state.f; $('psFVal').textContent = state.f;
        $('psHSlider').value = state.hCm; $('psHVal').textContent = Math.round(state.hCm);
        $('startBtn').textContent = state.running ? '暫停' : '開始';

        const fEl = $('psFormula');
        if (fEl) {
            fEl.innerHTML = (window.katex && window.katex.renderToString)
                ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true })
                : 'F = (G + G動)/n + f,  η = G/(G + G動 + nf)';
        }
    }

    function updateCards(m) {
        const p = m.phys;
        $('cardN').textContent = p.n;
        $('cardF').textContent = p.F.toFixed(1);
        $('cardH').textContent = Math.round(m.hM * 100);
        $('cardS').textContent = Math.round(m.sM * 100);
        $('cardW').textContent = `${p.Wu.toFixed(0)} / ${p.Wt.toFixed(0)}`;
        $('cardEta').textContent = (p.eta * 100).toFixed(1);

        const viewLabel = state.view === 'realistic' ? '實體視角' : '示意圖';
        $('psModeBadge').classList.toggle('schematic', state.view === 'schematic');
        $('psModeBadgeText').textContent = `${m.meta.label}（${m.meta.tag}）· ${viewLabel}`;

        const loadSum = state.mode === 'fixed' ? state.G : (state.G + state.Gm);
        const fNote = state.f > 0 ? ` + ${state.f} N 摩擦` : '';
        $('psBottomBar').textContent =
            `${p.n} 段承重分擔 ${loadSum} N${fNote} → F = ${p.F.toFixed(1)} N ｜ s ÷ h = ${p.n} ｜ η = ${(p.eta * 100).toFixed(1)}%`;
    }

    // ======================================================================
    // 共用繪圖工具
    // ======================================================================
    function drawArrow(ctx, x0, y0, x1, y1, color, lw, headLen) {
        const dx = x1 - x0, dy = y1 - y0;
        const len = Math.hypot(dx, dy);
        if (len < 3) return;
        const ux = dx / len, uy = dy / len;
        const hl = headLen || 9;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = lw || 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1 - ux * hl * 0.65, y1 - uy * hl * 0.65);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - ux * hl - uy * hl * 0.48, y1 - uy * hl + ux * hl * 0.48);
        ctx.lineTo(x1 - ux * hl + uy * hl * 0.48, y1 - uy * hl - ux * hl * 0.48);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function drawTag(ctx, text, x, y, bg, fg, border, align) {
        ctx.save();
        ctx.font = '700 11.5px "Noto Sans TC", sans-serif';
        const tw = ctx.measureText(text).width;
        const pw = 6, h = 20;
        const rx = align === 'left' ? x : align === 'right' ? x - (tw + pw * 2) : x - (tw + pw * 2) / 2;
        const ry = y - h / 2;
        ctx.fillStyle = bg;
        ctx.strokeStyle = border || 'transparent';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(rx, ry, tw + pw * 2, h, 4);
        ctx.fill();
        if (border) ctx.stroke();
        ctx.fillStyle = fg;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, rx + pw, ry + h / 2 + 0.5);
        ctx.restore();
    }

    function traceArc(ctx, g) {
        if (g.a0 != null && g.a1 != null) {
            ctx.arc(g.c.x, g.c.y, g.r, g.a0, g.a1, false);
        } else if (g.half === 'top') {
            ctx.arc(g.c.x, g.c.y, g.r, Math.PI, 0, false);
        } else {
            ctx.arc(g.c.x, g.c.y, g.r, Math.PI, 0, true);
        }
    }

    // ======================================================================
    // 實體物件繪製：工字鋼橫樑、金屬滑輪、滑輪框、鉤碼、彈簧測力計
    // ======================================================================
    function drawIBeamCeiling(ctx, xL, xR, y, realistic) {
        if (!realistic) {
            ctx.save();
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(xL, y);
            ctx.lineTo(xR, y);
            ctx.stroke();
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = '#64748b';
            for (let x = xL + 6; x <= xR; x += 14) {
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x + 8, y - 12);
                ctx.stroke();
            }
            ctx.restore();
            return;
        }
        // Steel I-beam
        ctx.save();
        const beamH = 26;
        const yTop = y - beamH;
        const webGrad = ctx.createLinearGradient(0, yTop, 0, y);
        webGrad.addColorStop(0, '#475569');
        webGrad.addColorStop(0.22, '#64748b');
        webGrad.addColorStop(0.55, '#94a3b8');
        webGrad.addColorStop(0.85, '#475569');
        webGrad.addColorStop(1, '#334155');
        ctx.fillStyle = webGrad;
        ctx.fillRect(xL, yTop, xR - xL, beamH);

        // Top & bottom flanges
        ctx.fillStyle = '#334155';
        ctx.fillRect(xL - 6, yTop, xR - xL + 12, 5);
        const botGrad = ctx.createLinearGradient(0, y - 6, 0, y);
        botGrad.addColorStop(0, '#94a3b8');
        botGrad.addColorStop(1, '#1e293b');
        ctx.fillStyle = botGrad;
        ctx.fillRect(xL - 6, y - 6, xR - xL + 12, 6);

        // Subtle shadow below beam
        const sh = ctx.createLinearGradient(0, y, 0, y + 14);
        sh.addColorStop(0, 'rgba(15,23,42,0.16)');
        sh.addColorStop(1, 'rgba(15,23,42,0)');
        ctx.fillStyle = sh;
        ctx.fillRect(xL - 4, y, xR - xL + 8, 14);

        // Bolts
        for (let bx = xL + 22; bx < xR - 14; bx += 54) {
            ctx.fillStyle = '#cbd5e1';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(bx, yTop + beamH * 0.45, 3.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawMetalPulley(ctx, cx, cy, r, rotAngle, realistic) {
        ctx.save();
        ctx.translate(cx, cy);
        if (!realistic) {
            ctx.fillStyle = '#f8fafc';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            // Subtle spoke cross to show rotation
            ctx.save();
            ctx.rotate(rotAngle);
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(-r * 0.65, 0); ctx.lineTo(r * 0.65, 0);
            ctx.moveTo(0, -r * 0.65); ctx.lineTo(0, r * 0.65);
            ctx.stroke();
            ctx.restore();
            // Axle dot
            ctx.fillStyle = '#0f172a';
            ctx.beginPath();
            ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            return;
        }

        // Drop shadow
        ctx.fillStyle = 'rgba(15,23,42,0.16)';
        ctx.beginPath();
        ctx.arc(3, 5, r + 2, 0, Math.PI * 2);
        ctx.fill();

        // Outer steel rim
        const outerR = r + 3;
        const rimGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, outerR);
        rimGrad.addColorStop(0, '#e2e8f0');
        rimGrad.addColorStop(0.55, '#94a3b8');
        rimGrad.addColorStop(0.85, '#475569');
        rimGrad.addColorStop(1, '#1e293b');
        ctx.fillStyle = rimGrad;
        ctx.beginPath();
        ctx.arc(0, 0, outerR, 0, Math.PI * 2);
        ctx.fill();

        // Machined rope groove
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        // Inner rotating disc
        const innerR = r - 4.5;
        const discGrad = ctx.createLinearGradient(-innerR, -innerR, innerR, innerR);
        discGrad.addColorStop(0, '#cbd5e1');
        discGrad.addColorStop(0.5, '#64748b');
        discGrad.addColorStop(1, '#94a3b8');
        ctx.fillStyle = discGrad;
        ctx.beginPath();
        ctx.arc(0, 0, innerR, 0, Math.PI * 2);
        ctx.fill();

        // Rotating lightening holes
        ctx.save();
        ctx.rotate(rotAngle);
        const holeCount = 6;
        const holeDist = innerR * 0.57;
        const holeR = Math.max(2.6, innerR * 0.19);
        for (let i = 0; i < holeCount; i++) {
            const a = (i / holeCount) * Math.PI * 2;
            const hx = Math.cos(a) * holeDist;
            const hy = Math.sin(a) * holeDist;
            ctx.fillStyle = i === 0 ? '#0f766e' : '#334155'; // mark 1 hole so rotation is super obvious
            ctx.beginPath();
            ctx.arc(hx, hy, holeR, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.45)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.arc(hx, hy, holeR, Math.PI * 0.15, Math.PI * 0.85);
            ctx.stroke();
        }
        ctx.restore();

        // Center collar + brass axle pin
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(6, r * 0.24), 0, Math.PI * 2);
        ctx.fill();
        const pinGrad = ctx.createRadialGradient(-1.5, -1.5, 0.5, 0, 0, 5);
        pinGrad.addColorStop(0, '#fef08a');
        pinGrad.addColorStop(0.55, '#ca8a04');
        pinGrad.addColorStop(1, '#713f12');
        ctx.fillStyle = pinGrad;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(3.5, r * 0.14), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function drawFixedHanger(ctx, cx, cy, ceilY, realistic) {
        ctx.save();
        if (!realistic) {
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(cx, ceilY);
            ctx.lineTo(cx, cy);
            ctx.stroke();
            ctx.restore();
            return;
        }
        // Forged steel clevis bracket
        const w = 11;
        const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
        g.addColorStop(0, '#334155');
        g.addColorStop(0.4, '#94a3b8');
        g.addColorStop(1, '#1e293b');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(cx - w / 2, ceilY - 2, w, cy - ceilY + 8, 4);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Top mounting flange
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx - 12, ceilY - 2, 24, 5);
        ctx.restore();
    }

    function drawMovableFrame(ctx, rig, realistic) {
        const yTop = rig.frameTop;
        const yBot = rig.frameBot;
        const xL = rig.frameL - (rig.movable.length === 1 ? 8 : 6);
        const xR = rig.frameR + (rig.movable.length === 1 ? 8 : 6);

        ctx.save();
        if (!realistic) {
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 2;
            ctx.strokeRect(xL, yTop, xR - xL, yBot - yTop);
            // Axle links
            for (const p of rig.movable) {
                ctx.beginPath();
                ctx.moveTo(p.x, yTop);
                ctx.lineTo(p.x, yBot);
                ctx.stroke();
            }
            ctx.restore();
            return;
        }

        // Steel bars linking frame
        const barGrad = ctx.createLinearGradient(0, yTop - 4, 0, yTop + 4);
        barGrad.addColorStop(0, '#64748b');
        barGrad.addColorStop(0.5, '#cbd5e1');
        barGrad.addColorStop(1, '#334155');
        ctx.fillStyle = barGrad;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1;

        // Top & bottom crossbars
        ctx.beginPath(); ctx.roundRect(xL - 3, yTop - 4, xR - xL + 6, 8, 3); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(xL - 3, yBot - 4, xR - xL + 6, 8, 3); ctx.fill(); ctx.stroke();

        // Vertical straps at each pulley center + outer edges
        const straps = rig.movable.map(p => p.x);
        if (rig.movableTie) straps.push(rig.tie.x);
        for (const sx of straps) {
            const sg = ctx.createLinearGradient(sx - 4.5, 0, sx + 4.5, 0);
            sg.addColorStop(0, '#334155');
            sg.addColorStop(0.45, '#94a3b8');
            sg.addColorStop(1, '#1e293b');
            ctx.fillStyle = sg;
            ctx.fillRect(sx - 4.5, yTop, 9, yBot - yTop);
            ctx.strokeRect(sx - 4.5, yTop, 9, yBot - yTop);
        }
        ctx.restore();
    }

    function drawWeightBlock(ctx, x, topY, G, realistic) {
        const w = 68;
        const h = 44 + Math.min(26, (G - 100) * 0.035);
        const hookLen = 18;
        const blockY = topY + hookLen;

        ctx.save();
        // Hook
        ctx.strokeStyle = realistic ? '#475569' : '#0f172a';
        ctx.lineWidth = realistic ? 3.5 : 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, topY);
        ctx.lineTo(x, blockY);
        ctx.stroke();

        if (!realistic) {
            ctx.fillStyle = '#e2e8f0';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.roundRect(x - w / 2, blockY, w, h, 3);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#0f172a';
            ctx.font = '700 13px "IBM Plex Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`G=${G}N`, x, blockY + h / 2);
            ctx.restore();
            return { blockY, h };
        }

        // Cast-iron shadow
        ctx.fillStyle = 'rgba(15,23,42,0.18)';
        ctx.beginPath();
        ctx.roundRect(x - w / 2 + 4, blockY + 5, w, h, 5);
        ctx.fill();

        // Main chamfered block
        const g = ctx.createLinearGradient(x - w / 2, blockY, x + w / 2, blockY + h);
        g.addColorStop(0, '#475569');
        g.addColorStop(0.28, '#334155');
        g.addColorStop(0.75, '#1e293b');
        g.addColorStop(1, '#0f172a');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(x - w / 2, blockY, w, h, 5);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Top machined rim highlight
        ctx.fillStyle = 'rgba(226,232,240,0.22)';
        ctx.fillRect(x - w / 2 + 4, blockY + 2, w - 8, 5);

        // Eye bolt ring
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(x, blockY - 3, 5, 0, Math.PI * 2);
        ctx.stroke();

        // Engraved mass text
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 13px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${G} N`, x, blockY + h * 0.56);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 9.5px "Noto Sans TC", sans-serif';
        ctx.fillText('重物 G', x, blockY + h * 0.27);
        ctx.restore();
        return { blockY, h };
    }

    function drawDynamometer(ctx, x, y, angleRad, F, maxF, realistic, pointUp) {
        ctx.save();
        ctx.translate(x, y);
        const rot = pointUp ? Math.PI : -angleRad;
        ctx.rotate(rot);

        const bodyW = 24;
        const bodyH = 74;
        const stretch = Math.min(1, F / Math.max(200, maxF));
        const yOff = 6;

        if (!realistic) {
            ctx.fillStyle = '#fff';
            ctx.strokeStyle = '#0f766e';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(-bodyW / 2, yOff, bodyW, bodyH * 0.65, 4);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
            return;
        }

        // Top hook connecting to rope
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, yOff);
        ctx.stroke();

        // Body shadow
        ctx.fillStyle = 'rgba(15,23,42,0.16)';
        ctx.beginPath();
        ctx.roundRect(-bodyW / 2 + 2, yOff + 3, bodyW, bodyH, 6);
        ctx.fill();

        // Translucent frosted aluminum casing
        const bg = ctx.createLinearGradient(-bodyW / 2, 0, bodyW / 2, 0);
        bg.addColorStop(0, '#cbd5e1');
        bg.addColorStop(0.22, '#f8fafc');
        bg.addColorStop(0.7, '#e2e8f0');
        bg.addColorStop(1, '#94a3b8');
        ctx.fillStyle = bg;
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(-bodyW / 2, yOff, bodyW, bodyH, 6);
        ctx.fill();
        ctx.stroke();

        // Internal coiled spring
        const springTop = yOff + 6;
        const springLen = 14 + stretch * 36;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        const coils = 7;
        for (let i = 0; i <= coils * 2; i++) {
            const sy = springTop + (springLen * i) / (coils * 2);
            const sx = i === 0 || i === coils * 2 ? 0 : (i % 2 === 1 ? -5.5 : 5.5);
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
        }
        ctx.stroke();

        // Scale ticks
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 0.9;
        for (let i = 0; i <= 5; i++) {
            const ty = yOff + 14 + i * 9;
            ctx.beginPath();
            ctx.moveTo(bodyW / 2 - 5, ty);
            ctx.lineTo(bodyW / 2 - 1, ty);
            ctx.stroke();
        }

        // Red indicator bar
        const indY = springTop + springLen;
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-bodyW / 2 + 2, indY - 2, bodyW - 4, 4);

        // Bottom pull ring
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, yOff + bodyH + 7, 6.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.restore();
    }

    function drawRuler(ctx, x, yBot, maxPx, valPx, color, label, unitStr) {
        const yTop = yBot - maxPx;
        ctx.save();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x, yTop);
        ctx.lineTo(x, yBot);
        ctx.stroke();

        // Ticks
        for (let i = 0; i <= 4; i++) {
            const ty = yBot - (maxPx * i) / 4;
            ctx.beginPath();
            ctx.moveTo(x - 5, ty);
            ctx.lineTo(x + 5, ty);
            ctx.stroke();
        }

        // Active span bar
        const curY = yBot - Math.min(maxPx, valPx);
        ctx.strokeStyle = color;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, yBot);
        ctx.lineTo(x, curY);
        ctx.stroke();

        // End dots
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, curY, 4.5, 0, Math.PI * 2);
        ctx.fill();

        drawTag(ctx, `${label} = ${unitStr}`, x, Math.max(CEIL_Y + 26, curY - 16), '#ffffff', color, color, 'center');
        ctx.restore();
    }

    // ======================================================================
    // 主舞台繪製（左側 Canvas）
    // ======================================================================
    function drawRig(m) {
        const wrap = $('psRigWrap');
        const cv = $('psRigCanvas');
        if (!wrap || !cv) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(200, wrap.clientWidth);
        const H = Math.max(260, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr);
            cv.height = Math.round(H * dpr);
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const realistic = state.view === 'realistic';
        const { rig, path, supporting, freeSeg, phys, hM, sM } = m;

        // 1. Background
        if (realistic) {
            const bg = ctx.createLinearGradient(0, 0, 0, H);
            bg.addColorStop(0, '#eef2f6');
            bg.addColorStop(0.55, '#f8fafc');
            bg.addColorStop(1, '#e8edf3');
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, W, H);
            // Subtle architectural tile grid
            ctx.strokeStyle = 'rgba(148,163,184,0.16)';
            ctx.lineWidth = 1;
            const step = 36;
            for (let x = 0; x < W; x += step) {
                ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
            }
            for (let y = 0; y < H; y += step) {
                ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
            }
        } else {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, W, H);
            ctx.strokeStyle = '#f1f5f9';
            ctx.lineWidth = 1;
            for (let x = 0; x < W; x += 28) {
                ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
            }
            for (let y = 0; y < H; y += 28) {
                ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
            }
        }

        // Fit logical world into canvas with comfortable top/bottom margin
        const scale = Math.min((W - 24) / WORLD_W, (H - 52) / WORLD_H);
        const offX = (W - WORLD_W * scale) / 2;
        const offY = (H - 36 - WORLD_H * scale) / 2 + 4;

        ctx.save();
        ctx.translate(offX, offY);
        ctx.scale(scale, scale);

        // 2. Ceiling I-beam
        drawIBeamCeiling(ctx, 110, 515, CEIL_Y, realistic);

        // 3. Fixed pulley hangers
        for (const p of rig.fixed) {
            drawFixedHanger(ctx, p.x, p.y, CEIL_Y, realistic);
        }

        // 4. Movable frame (behind pulleys)
        if (rig.movable.length > 0) {
            drawMovableFrame(ctx, rig, realistic);
        }

        // 5. Rope path (from MachineKit exact geometry!)
        const supSet = new Set(supporting.map(g => g.at));
        const evenBlock = state.mode.startsWith('n') && (phys.n % 2 === 0);

        for (let k = 0; k < path.segs.length; k++) {
            const g = path.segs[k];
            const isSup = supSet.has(k);
            const isFreeEven = g.free && evenBlock;

            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (g.kind === 'line') {
                if (realistic) {
                    // Rope shadow
                    ctx.strokeStyle = 'rgba(15,23,42,0.14)';
                    ctx.lineWidth = 6;
                    ctx.beginPath();
                    ctx.moveTo(g.a.x + 2, g.a.y + 2);
                    ctx.lineTo(g.b.x + 2, g.b.y + 2);
                    ctx.stroke();

                    // Base braided rope
                    ctx.strokeStyle = (state.showLabels && isSup) ? '#1d4ed8' : (isFreeEven ? '#64748b' : '#b45309');
                    ctx.lineWidth = 4.6;
                    ctx.beginPath();
                    ctx.moveTo(g.a.x, g.a.y);
                    ctx.lineTo(g.b.x, g.b.y);
                    ctx.stroke();

                    // Braid texture highlight
                    ctx.strokeStyle = (state.showLabels && isSup) ? '#93c5fd' : (isFreeEven ? '#cbd5e1' : '#fcd34d');
                    ctx.lineWidth = 1.8;
                    ctx.setLineDash([4, 5]);
                    ctx.lineDashOffset = -(m.sPx * (g.free ? 1 : 0.6));
                    ctx.beginPath();
                    ctx.moveTo(g.a.x, g.a.y);
                    ctx.lineTo(g.b.x, g.b.y);
                    ctx.stroke();
                } else {
                    ctx.strokeStyle = (state.showLabels && isSup) ? '#1d4ed8' : (isFreeEven ? '#94a3b8' : '#1e293b');
                    ctx.lineWidth = isSup ? 2.8 : 2.2;
                    if (isFreeEven) ctx.setLineDash([6, 4]);
                    ctx.beginPath();
                    ctx.moveTo(g.a.x, g.a.y);
                    ctx.lineTo(g.b.x, g.b.y);
                    ctx.stroke();
                }
            } else {
                // Arc around pulley groove
                ctx.strokeStyle = realistic ? '#92400e' : '#1e293b';
                ctx.lineWidth = realistic ? 4.4 : 2.4;
                ctx.beginPath();
                traceArc(ctx, g);
                ctx.stroke();
            }
            ctx.restore();
        }

        // 6. Pulleys (rotating by s / R)
        const rotFixed = m.sPx / rig.r;
        const rotMov = m.sPx / (rig.r * 1.4);
        for (const p of rig.fixed) {
            drawMetalPulley(ctx, p.x, p.y, rig.r, rotFixed, realistic);
        }
        for (const p of rig.movable) {
            drawMetalPulley(ctx, p.x, p.y, rig.r, rotMov, realistic);
        }

        // 7. Fixed tie ring & label
        if (rig.tie) {
            ctx.save();
            ctx.fillStyle = '#0f766e';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(rig.tie.x, rig.tie.y, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            if (state.showLabels) {
                const ty = rig.tie.side === 'fixed' ? rig.tie.y - 16 : rig.tie.y - 14;
                drawTag(ctx, '固定端', rig.tie.x - 16, ty, '#ecfdf5', '#065f46', '#6ee7b7', 'right');
            }
            ctx.restore();
        }

        // 8. Weight block G
        const loadX = rig.loadEnd ? rig.loadEnd.x : (rig.loadX != null ? rig.loadX : (rig.frameL + rig.frameR) / 2);
        const loadTopY = rig.loadEnd ? rig.loadEnd.y : rig.frameBot;
        const wb = drawWeightBlock(ctx, loadX, loadTopY, state.G, realistic);

        // 9. Spring dynamometer attached to free end
        const isPointUp = (state.mode === 'movable') || (state.mode.startsWith('n') && phys.n % 2 === 1);
        const angRad = state.mode === 'fixed' ? state.pullAngle * Kit.DEG : 0;
        drawDynamometer(ctx, path.free.x, path.free.y, angRad, phys.F, state.G + state.Gm, realistic, isPointUp);

        // 10. Labels: numbered supporting strands ①②③④⑤, 不計 hint, and force arrows
        if (state.showLabels) {
            // Supporting strand badges
            if (state.mode !== 'fixed') {
                supporting.forEach((g, idx) => {
                    const mx = (g.seg.a.x + g.seg.b.x) / 2;
                    const my = (g.seg.a.y + g.seg.b.y) / 2 + ((idx % 2 === 0) ? -12 : 12);
                    ctx.save();
                    ctx.fillStyle = '#1d4ed8';
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.arc(mx, my, 10.5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = '#ffffff';
                    ctx.font = '700 12px "Noto Sans TC", sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText(CIRCLED[idx] || String(idx + 1), mx, my + 0.5);
                    ctx.restore();
                });
            }

            // Free end "不計" tag on even n block-and-tackle
            if (evenBlock && freeSeg) {
                const mx = (freeSeg.a.x + freeSeg.b.x) / 2 + 26;
                const my = (freeSeg.a.y + freeSeg.b.y) / 2;
                drawTag(ctx, '自由端(不計)', mx, my, '#f1f5f9', '#475569', '#cbd5e1', 'left');
            }

            // Force arrow F (offset past dynamometer ring in realistic mode)
            const fLen = 40;
            const fdx = isPointUp ? 0 : Math.sin(angRad);
            const fdy = isPointUp ? -1 : Math.cos(angRad);
            const startOff = realistic ? 92 : 48;
            const fx0 = path.free.x + fdx * startOff;
            const fy0 = path.free.y + fdy * startOff;
            const fx1 = fx0 + fdx * fLen;
            const fy1 = fy0 + fdy * fLen;
            drawArrow(ctx, fx0, fy0, fx1, fy1, '#dc2626', 3, 10);
            drawTag(ctx, `F = ${phys.F.toFixed(1)} N`, path.free.x + fdx * (startOff * 0.52) + 18, path.free.y + fdy * (startOff * 0.52),
                '#fef2f2', '#b91c1c', '#fca5a5', 'left');

            // Force arrow G
            drawArrow(ctx, loadX, wb.blockY + wb.h + 2, loadX, wb.blockY + wb.h + 44, '#1e3a5f', 2.8, 9);
            drawTag(ctx, `G = ${state.G} N`, loadX, wb.blockY + wb.h + 56, '#eff6ff', '#1e3a5f', '#93c5fd', 'center');
        }

        // 11. Lever-arm essence overlay (fixed & movable only)
        if (state.showLever && (state.mode === 'fixed' || state.mode === 'movable')) {
            ctx.save();
            ctx.strokeStyle = '#059669';
            ctx.fillStyle = '#059669';
            ctx.lineWidth = 2.2;
            ctx.setLineDash([5, 4]);
            if (state.mode === 'fixed') {
                const p0 = rig.fixed[0];
                const tx = p0.x + rig.r * Math.cos(angRad);
                const ty = p0.y - rig.r * Math.sin(angRad);
                ctx.beginPath();
                ctx.moveTo(p0.x - rig.r, p0.y);
                ctx.lineTo(p0.x, p0.y);
                ctx.lineTo(tx, ty);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.beginPath(); ctx.arc(p0.x, p0.y, 6, 0, Math.PI * 2); ctx.fill();
                drawTag(ctx, '支點 O', p0.x, p0.y - 22, '#ecfdf5', '#065f46', '#6ee7b7', 'center');
                drawTag(ctx, 'l₁ = r', p0.x - rig.r / 2, p0.y + 18, '#ecfdf5', '#065f46', '#6ee7b7', 'center');
                drawTag(ctx, 'l₂ = r', (p0.x + tx) / 2 + 8, (p0.y + ty) / 2 + 16, '#ecfdf5', '#065f46', '#6ee7b7', 'left');
            } else {
                const p0 = rig.movable[0];
                ctx.beginPath();
                ctx.moveTo(p0.x - rig.r, p0.y);
                ctx.lineTo(p0.x + rig.r, p0.y);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.beginPath(); ctx.arc(p0.x - rig.r, p0.y, 6, 0, Math.PI * 2); ctx.fill();
                drawTag(ctx, '支點 O', p0.x - rig.r - 12, p0.y - 20, '#ecfdf5', '#065f46', '#6ee7b7', 'right');
                drawTag(ctx, 'l₁ = r', p0.x - rig.r / 2, p0.y + 22, '#ecfdf5', '#065f46', '#6ee7b7', 'center');
                drawTag(ctx, 'l₂ = 2r', p0.x + rig.r * 0.45, p0.y - 20, '#ecfdf5', '#065f46', '#6ee7b7', 'center');
            }
            ctx.restore();
        }

        // 12. Left & right measurement rulers (h and s)
        const maxHPx = 0.40 * PX_PER_M;
        const maxSPx = Math.min(260, 0.40 * phys.n * PX_PER_M);
        const sScale = maxSPx / Math.max(1, 0.40 * phys.n * PX_PER_M);
        drawRuler(ctx, 56, 488, maxHPx, m.hPx, '#0f766e', 'h', `${Math.round(hM * 100)} cm`);
        drawRuler(ctx, 578, 488, maxSPx, m.sPx * sScale, '#dc2626', 's', `${Math.round(sM * 100)} cm`);

        ctx.restore();
    }

    // ======================================================================
    // 右側圖表（功的分解長條對比 ＋ 機械效率 η–n 曲線）
    // ======================================================================
    function drawCharts(m) {
        const wrap = $('psChartsWrap');
        const cv = $('psChartsCanvas');
        if (!wrap || !cv) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(200, wrap.clientWidth - 20);
        const H = Math.max(260, wrap.clientHeight - 20);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr);
            cv.height = Math.round(H * dpr);
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.clearRect(0, 0, W, H);
        const gap = 12;
        const topH = Math.round((H - gap) * 0.52);
        const botY = topH + gap;
        const botH = H - botY;

        drawWorkCard(ctx, 0, 0, W, topH, m);
        drawEtaCard(ctx, 0, botY, W, botH, m);
    }

    function drawWorkCard(ctx, x, y, w, h, m) {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 6);
        ctx.fill();
        ctx.stroke();

        // Title & legend
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 12.5px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('功的分解對比（省力不省功）', x + 12, y + 20);

        // Legend chips
        const lx = x + 12, ly = y + 37;
        const items = [
            ['#0f766e', '有用功 Gh'],
            ['#d97706', 'G動·h'],
            ['#dc2626', '摩擦 f·s'],
        ];
        let cx = lx;
        ctx.font = '600 10.5px "Noto Sans TC", sans-serif';
        for (const [col, txt] of items) {
            ctx.fillStyle = col;
            ctx.fillRect(cx, ly - 5, 9, 9);
            ctx.fillStyle = '#475569';
            ctx.fillText(txt, cx + 13, ly + 3);
            cx += ctx.measureText(txt).width + 24;
        }

        // Plot area
        const pL = x + 44, pR = x + w - 18, pT = y + 54, pB = y + h - 30;
        const pW = pR - pL, pH = pB - pT;

        const cur = m.phys;
        const ref = m.baseN2;
        const hEff = m.hM;
        const refGmW = state.Gm * hEff;
        const refFW = state.f * ref.s;
        const curGmW = state.mode === 'fixed' ? 0 : state.Gm * hEff;
        const curFW = state.f * cur.s;
        const maxW = Math.max(10, ref.Wt, cur.Wt) * 1.24;

        // Horizontal grid
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.fillStyle = '#64748b';
        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'right';
        for (let i = 0; i <= 2; i++) {
            const val = (maxW * i) / 2;
            const gy = pB - (pH * i) / 2;
            ctx.beginPath(); ctx.moveTo(pL, gy); ctx.lineTo(pR, gy); ctx.stroke();
            ctx.fillText(`${Math.round(val)}`, pL - 6, gy + 3);
        }

        const barW = Math.min(68, pW * 0.28);
        const bx1 = pL + pW * 0.28 - barW / 2;
        const bx2 = pL + pW * 0.72 - barW / 2;

        function stackBar(bx, Wu, Wgm, Wf, total, label) {
            let cy = pB;
            const segs = [
                [Wu, '#0f766e'],
                [Wgm, '#d97706'],
                [Wf, '#dc2626'],
            ];
            for (const [val, col] of segs) {
                if (val <= 0) continue;
                const sh = (val / maxW) * pH;
                ctx.fillStyle = col;
                ctx.fillRect(bx, cy - sh, barW, sh);
                cy -= sh;
            }
            ctx.strokeStyle = 'rgba(15,23,42,0.18)';
            ctx.lineWidth = 1;
            ctx.strokeRect(bx, cy, barW, pB - cy);

            ctx.fillStyle = '#0f172a';
            ctx.font = '700 11px "IBM Plex Mono", monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`${total.toFixed(0)} J`, bx + barW / 2, Math.max(pT - 2, cy - 6));

            ctx.fillStyle = '#334155';
            ctx.font = '600 10.5px "Noto Sans TC", sans-serif';
            ctx.fillText(label, bx + barW / 2, pB + 15);
            return cy;
        }

        const refTopY = stackBar(bx1, ref.Wu, refGmW, refFW, ref.Wt, '對照 n=2');
        stackBar(bx2, cur.Wu, curGmW, curFW, cur.Wt, `目前 ${m.meta.short.replace('滑輪組 ', '')}`);

        // Dashed equality reference line from n=2 bar top
        if (m.hM > 0) {
            ctx.save();
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(bx1, refTopY);
            ctx.lineTo(bx2 + barW, refTopY);
            ctx.stroke();
            ctx.restore();
        } else {
            ctx.fillStyle = '#64748b';
            ctx.font = '600 11px "Noto Sans TC", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('拉高 h 或按「開始」觀察功的累積', pL + pW / 2, pT + pH / 2);
        }

        ctx.restore();
    }

    function drawEtaCard(ctx, x, y, w, h, m) {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.font = '700 12.5px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('機械效率 η 與繩段數 n', x + 12, y + 20);

        const trendTxt = state.f === 0 ? 'f = 0（水平線，與 n 無關）' : `f = ${state.f} N（隨 n 遞減）`;
        ctx.fillStyle = state.f === 0 ? '#0f766e' : '#dc2626';
        ctx.font = '600 10.5px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(trendTxt, x + w - 12, y + 20);

        const pL = x + 44, pR = x + w - 20, pT = y + 36, pB = y + h - 28;
        const pW = pR - pL, pH = pB - pT;

        const xOf = (n) => pL + ((n - 1) / 4) * pW;
        const yOf = (eta) => pB - eta * pH;

        // Grid 0%, 50%, 100%
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.fillStyle = '#64748b';
        ctx.font = '500 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'right';
        for (const pct of [0, 0.25, 0.5, 0.75, 1]) {
            const gy = yOf(pct);
            ctx.beginPath(); ctx.moveTo(pL, gy); ctx.lineTo(pR, gy); ctx.stroke();
            if (pct === 0 || pct === 0.5 || pct === 1) {
                ctx.fillText(`${Math.round(pct * 100)}%`, pL - 6, gy + 3);
            }
        }

        // X axis labels
        ctx.textAlign = 'center';
        for (const pt of m.series) {
            const gx = xOf(pt.n);
            ctx.fillStyle = '#475569';
            ctx.font = '600 10.5px "Noto Sans TC", sans-serif';
            ctx.fillText(pt.fixed ? 'n=1(定)' : `n=${pt.n}`, gx, pB + 16);
        }

        // Connecting line for movable pulley series n = 2..5
        const movPts = m.series.filter(p => !p.fixed);
        ctx.strokeStyle = state.f === 0 ? '#0f766e' : '#dc2626';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        movPts.forEach((pt, idx) => {
            const gx = xOf(pt.n), gy = yOf(pt.eta);
            if (idx === 0) ctx.moveTo(gx, gy);
            else ctx.lineTo(gx, gy);
        });
        ctx.stroke();

        // Points
        for (const pt of m.series) {
            const gx = xOf(pt.n), gy = yOf(pt.eta);
            const isCur = (state.mode === 'fixed' && pt.fixed) || (!pt.fixed && state.mode !== 'fixed' && pt.n === m.phys.n);
            if (isCur) {
                ctx.fillStyle = 'rgba(15,118,110,0.18)';
                ctx.beginPath();
                ctx.arc(gx, gy, 11, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.fillStyle = pt.fixed ? '#ffffff' : (isCur ? '#0f766e' : '#1e3a5f');
            ctx.strokeStyle = isCur ? '#0f766e' : '#1e3a5f';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(gx, gy, isCur ? 5.5 : 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            if (isCur) {
                const label = `${(pt.eta * 100).toFixed(1)}%`;
                const ly = gy > pT + 24 ? gy - 16 : gy + 20;
                drawTag(ctx, label, gx, ly, '#0f172a', '#ffffff', null, 'center');
            }
        }

        ctx.restore();
    }

    // ======================================================================
    // 主迴圈與事件
    // ======================================================================
    let lastTS = 0;
    function render() {
        const m = computeModel();
        updateCards(m);
        drawRig(m);
        drawCharts(m);
    }

    function animate(ts) {
        requestAnimationFrame(animate);
        const dt = lastTS ? Math.min(0.05, (ts - lastTS) / 1000) : 0;
        lastTS = ts;
        if (state.running && dt > 0) {
            state.hCm += state.animDir * dt * 16;
            if (state.hCm >= 40) { state.hCm = 40; state.animDir = -1; }
            if (state.hCm <= 0)  { state.hCm = 0;  state.animDir = 1; }
            $('psHSlider').value = state.hCm;
            $('psHVal').textContent = Math.round(state.hCm);
        }
        render();
    }

    ctrlPanel.querySelectorAll('.ps-grid-mode button').forEach(btn => {
        btn.addEventListener('click', () => {
            state.mode = btn.dataset.mode;
            if (state.mode !== 'fixed') state.pullAngle = 0;
            syncUI();
        });
    });
    ctrlPanel.querySelectorAll('.ps-seg-view button').forEach(btn => {
        btn.addEventListener('click', () => {
            state.view = btn.dataset.view;
            syncUI();
        });
    });
    $('psLabelBtn').addEventListener('click', () => { state.showLabels = !state.showLabels; syncUI(); });
    $('psLeverBtn').addEventListener('click', () => { state.showLever = !state.showLever; syncUI(); });
    $('psAngleSlider').addEventListener('input', e => { state.pullAngle = parseFloat(e.target.value); syncUI(); });
    $('psGSlider').addEventListener('input', e => { state.G = parseFloat(e.target.value); syncUI(); });
    $('psGmSlider').addEventListener('input', e => { state.Gm = parseFloat(e.target.value); syncUI(); });
    $('psFSlider').addEventListener('input', e => { state.f = parseFloat(e.target.value); syncUI(); });
    $('psHSlider').addEventListener('input', e => { state.hCm = parseFloat(e.target.value); state.running = false; syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => {
        Object.assign(state, DEFAULTS, { mode: 'n4', view: 'realistic', running: false });
        syncUI();
    });

    syncUI();
    render();
    requestAnimationFrame(animate);
})();
