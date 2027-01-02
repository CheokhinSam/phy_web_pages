/**
 * 📈 波形圖與振動圖（2D 波動機 · y–x 與 y–t 雙圖同步）
 *
 * 波形圖 y–x：橫軸為位置 x，呈現「某一瞬間」整條繩子上每一顆質點的位移
 * 振動圖 y–t：橫軸為時間 t，呈現「某一顆質點 x₀」隨時間的位移軌跡
 *
 * 關鍵物理：
 *   y(x, t) = A sin k(x − vτ(t))
 *   v_y = ∂y/∂t = −dir · v · (∂y/∂x)
 *   切換行進方向時保持 τ 連續：波形位置不動，只有全部質點速度箭頭同時反向。
 */
(function () {
    'use strict';

    const Wk = window.WaveformKit;
    if (!Wk) return;

    const qs = new URLSearchParams(location.search);

    const LMT = Wk.LIMITS;
    const state = {
        dir: qs.get('dir') === '-1' ? -1 : 1,
        slowMo: false,
        showAllArrows: true,
        running: false,
        simTime: 0,
        f: LMT.f.def,
        amp: LMT.amp.def,
        bead: LMT.bead.def,
    };

    let ph = Wk.newPhase(state.dir, 0);

    const FORMULA = '\\begin{aligned} y(x,t) &= A\\sin k(x \\mp vt) \\\\ v_y &= \\frac{\\partial y}{\\partial t} = -v\\frac{\\partial y}{\\partial x} \\end{aligned}';

    function curState() {
        ph = Wk.advancePhase(ph, state.simTime, state.dir, 3 * (1 / state.f) + 2);
        return Wk.stateAt(state, state.simTime, ph);
    }

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .wv-seg { display: flex; gap: 3px; padding: 3px; border-radius: 4px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .wv-seg button { flex: 1; appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 7px 6px; border-radius: 3px; font-family: inherit; font-weight: 700; font-size: 0.78rem; transition: .15s; white-space: nowrap; }
      .wv-seg button.on { background: #1e3a5f; color: #fff; }
      .wv-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; width: 100%; border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 4px; padding: 7px 11px; font-family: inherit; font-size: 0.8rem; font-weight: 600; text-align: left; }
      .wv-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .wv-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .wv-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .wv-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }
      .wv-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; }
      .wv-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #fff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; }
      .wv-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 4px; margin-top: 10px; overflow-x: auto; text-align: center; }

      .ls-stage { background: #0b0e14 !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; background: #0b0e14 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; }

      #wvLayout { display: grid; grid-template-columns: 1.24fr 1fr; width: 100%; height: 100%; min-height: 430px; background: #0b0e14; }
      #wvViewWrap { position: relative; width: 100%; height: 100%; overflow: hidden; background: #fff; border-right: 1px solid #1e293b; }
      #wv2d { display: block; width: 100%; height: 100%; background: #fff; cursor: crosshair; }
      #wvGraphsWrap { position: relative; width: 100%; height: 100%; overflow: hidden; background: #070b12; padding: 10px 12px; box-sizing: border-box; }
      #graphsCanvas { display: block; width: 100%; height: 100%; cursor: crosshair; }

      .wv-badge { position: absolute; top: 12px; left: 12px; z-index: 4; display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px; border-radius: 999px; background: rgba(15, 23, 42, 0.86); border: 1px solid rgba(56, 189, 248, 0.45); backdrop-filter: blur(8px); font-family: "Noto Sans TC", sans-serif; font-size: 11.5px; font-weight: 700; color: #e0f2fe; pointer-events: none; }

      @media (max-width: 900px) {
        #wvLayout { grid-template-columns: 1fr; grid-template-rows: 300px 360px; height: auto; }
        #wvViewWrap { border-right: 0; border-bottom: 1px solid #1e293b; height: 300px; }
        #wvGraphsWrap { height: 360px; padding: 8px; }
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
        <label><span>波的行進方向</span></label>
        <div class="wv-seg" role="tablist">
          <button type="button" id="btnDirR" class="on" role="tab">→ 向右</button>
          <button type="button" id="btnDirL" role="tab">← 向左</button>
        </div>
      </div>
      <div class="control-box" style="display:flex; flex-direction:column; gap:6px;">
        <button type="button" id="allArrowBtn" class="wv-chip on"><span class="box"></span>顯示全部速度箭頭</button>
        <button type="button" id="slowMoBtn" class="wv-chip"><span class="box"></span>0.25× 慢動作</button>
      </div>
      <div class="control-box">
        <label for="fSlider"><span>頻率 <i>f</i></span><span class="val"><span id="fVal">${state.f.toFixed(2)}</span> Hz</span></label>
        <input type="range" id="fSlider" min="${LMT.f.min}" max="${LMT.f.max}" step="${LMT.f.step}" value="${state.f}">
      </div>
      <div class="control-box">
        <label for="ampSlider"><span>振幅 <i>A</i></span><span class="val"><span id="ampVal">${state.amp.toFixed(1)}</span> cm</span></label>
        <input type="range" id="ampSlider" min="${LMT.amp.min}" max="${LMT.amp.max}" step="${LMT.amp.step}" value="${state.amp}">
      </div>
      <div class="control-box">
        <label for="beadSlider"><span>追蹤質點 <i>x</i>₀</span><span class="val"><span id="beadVal">${Wk.beadXOf(state.bead).toFixed(2)}</span> m</span></label>
        <input type="range" id="beadSlider" min="${LMT.bead.min}" max="${LMT.bead.max}" step="${LMT.bead.step}" value="${state.bead}">
      </div>
      <div class="wv-formula" id="wvFormula"></div>
      <div class="control-box" style="margin-top:10px;">
        <button type="button" id="startBtn" class="wv-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="wv-btn-sec">重設</button>
      </div>
    `;

    stageWrapper.innerHTML = `
      <div id="wvLayout">
        <div id="wvViewWrap">
          <canvas id="wv2d"></canvas>
          <div class="wv-badge" id="wvDirBadge">波向右傳播 →</div>
        </div>
        <div id="wvGraphsWrap">
          <canvas id="graphsCanvas"></canvas>
        </div>
      </div>
    `;

    cardsGrid.innerHTML = `
      <div class="data-card highlight"><span class="card-label">質點位移 <i>y</i></span><div class="card-num-wrapper"><span class="card-num" id="cardY">0.0</span><span class="card-unit">cm</span></div></div>
      <div class="data-card highlight"><span class="card-label">質點速度 <i>v</i><sub>y</sub></span><div class="card-num-wrapper"><span class="card-num" id="cardVy">0.0</span><span class="card-unit">cm/s</span></div></div>
      <div class="data-card"><span class="card-label">追蹤位置 <i>x</i>₀</span><div class="card-num-wrapper"><span class="card-num" id="cardX0">3.00</span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">波長 <i>λ</i></span><div class="card-num-wrapper"><span class="card-num" id="cardLam">2.67</span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">週期 <i>T</i></span><div class="card-num-wrapper"><span class="card-num" id="cardT">1.33</span><span class="card-unit">s</span></div></div>
      <div class="data-card"><span class="card-label">質點狀態</span><div class="card-num-wrapper"><span class="card-num" id="cardStatus" style="font-size:1.05rem;">—</span></div></div>
    `;

    const $ = (id) => document.getElementById(id);

    function syncUI() {
        $('btnDirR').classList.toggle('on', state.dir > 0);
        $('btnDirL').classList.toggle('on', state.dir < 0);
        $('wvDirBadge').textContent = state.dir > 0 ? '波向右傳播 →（v = 2.0 m/s）' : '波向左傳播 ←（v = 2.0 m/s）';
        $('allArrowBtn').classList.toggle('on', state.showAllArrows);
        $('slowMoBtn').classList.toggle('on', state.slowMo);
        $('startBtn').textContent = state.running ? '暫停' : '開始';

        $('fSlider').value = state.f; $('fVal').textContent = state.f.toFixed(2);
        $('ampSlider').value = state.amp; $('ampVal').textContent = state.amp.toFixed(1);
        $('beadSlider').value = state.bead; $('beadVal').textContent = Wk.beadXOf(state.bead).toFixed(2);

        const el = $('wvFormula');
        if (el) el.innerHTML = (window.katex && window.katex.renderToString)
            ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true })
            : 'y = A sin k(x ∓ vt),  v_y = ∂y/∂t';
    }

    function updateCards() {
        const s = curState();
        $('cardY').textContent = (s.y >= 0 ? '+' : '') + s.y.toFixed(1);
        $('cardVy').textContent = (s.vy >= 0 ? '+' : '') + s.vy.toFixed(1);
        $('cardX0').textContent = s.x0.toFixed(2);
        $('cardLam').textContent = s.lambda.toFixed(2);
        $('cardT').textContent = s.T.toFixed(2);
        $('cardStatus').textContent = s.status;
        return s;
    }

    // 記錄頂部波形圖框，供點擊選質點使用
    let topGraphBox = null;

    // ======================================================================
    // 右側兩張大尺寸同步圖：上 = 波形圖 y–x，下 = 振動圖 y–t（3T 視窗）
    // ======================================================================
    function drawSplitGraphs(s) {
        const wrap = $('wvGraphsWrap');
        const cv = $('graphsCanvas');
        if (!wrap || !cv) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(120, wrap.clientWidth - 24);
        const H = Math.max(220, wrap.clientHeight - 20);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr);
            cv.height = Math.round(H * dpr);
            cv.style.width = W + 'px';
            cv.style.height = H + 'px';
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#070b12';
        ctx.fillRect(0, 0, W, H);

        const gap = 14;
        const panelH = (H - gap) / 2;
        const padL = 46, padR = 16, padT = 30, padB = 22;
        const plotW = Math.max(40, W - padL - padR);
        const maxY = Math.max(1.0, s.amp) * 1.22;

        const drawFrame = (top, title, badgeTxt, badgeCol) => {
            ctx.fillStyle = '#0c1220';
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(0.5, top + 0.5, W - 1, panelH - 1, 6);
            ctx.fill(); ctx.stroke();

            ctx.font = 'bold 12px "Noto Sans TC", sans-serif';
            ctx.fillStyle = '#e2e8f0';
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillText(title, 12, top + 16);

            ctx.font = 'bold 11px "IBM Plex Mono", monospace';
            ctx.fillStyle = badgeCol;
            ctx.textAlign = 'right';
            ctx.fillText(badgeTxt, W - 12, top + 16);
        };

        // ---------------- 上圖：波形圖 y–x ----------------
        const ph1 = Math.max(40, panelH - padT - padB);
        const midY1 = padT + ph1 / 2;
        const X1 = (xm) => padL + (xm / Wk.ROPE_M) * plotW;
        const Y1 = (val) => midY1 - (val / maxY) * (ph1 * 0.46);
        topGraphBox = { x0: padL, x1: padL + plotW, y0: padT, y1: padT + ph1 };

        drawFrame(0, '波形圖 y–x（某一瞬間 · 全部質點）', s.dir > 0 ? '波 → 右' : '波 ← 左', '#38bdf8');

        ctx.strokeStyle = 'rgba(148,163,184,0.11)'; ctx.lineWidth = 1;
        for (let xm = 0; xm <= Wk.ROPE_M; xm += 1) {
            const gx = X1(xm);
            ctx.beginPath(); ctx.moveTo(gx, padT); ctx.lineTo(gx, padT + ph1); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(148,163,184,0.42)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(padL, midY1); ctx.lineTo(W - padR, midY1); ctx.stroke();

        ctx.font = '10px "IBM Plex Mono", monospace'; ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.fillText(`+${s.amp.toFixed(0)}`, padL - 6, Y1(s.amp));
        ctx.fillText('0', padL - 6, midY1);
        ctx.fillText(`-${s.amp.toFixed(0)}`, padL - 6, Y1(-s.amp));
        ctx.textBaseline = 'top';
        for (let xm = 0; xm <= Wk.ROPE_M; xm += 2) {
            ctx.textAlign = xm === 0 ? 'left' : (xm === Wk.ROPE_M ? 'right' : 'center');
            ctx.fillText(`${xm}m`, X1(xm), padT + ph1 + 4);
        }

        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(239,68,68,0.45)'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(padL, Y1(s.y)); ctx.lineTo(W - padR, Y1(s.y)); ctx.stroke();
        ctx.restore();

        const wf = Wk.waveformSeries(state, s.tau, 180);
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.4;
        ctx.beginPath();
        wf.pts.forEach((p, i) => {
            if (i === 0) ctx.moveTo(X1(p.x), Y1(p.y));
            else ctx.lineTo(X1(p.x), Y1(p.y));
        });
        ctx.stroke();

        const vyScale = (ph1 * 0.28) / Math.max(1e-3, s.vMax);
        s.beads.forEach((b) => {
            const bx = X1(b.x), by = Y1(b.y);
            const isT = b.i === state.bead;
            if (state.showAllArrows && b.i % 2 === 0 && !isT && Math.abs(b.vy) > s.vMax * 0.08) {
                const dy = -b.vy * vyScale * 0.7;
                ctx.strokeStyle = 'rgba(251,146,60,0.45)'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + dy); ctx.stroke();
            }
            ctx.fillStyle = isT ? '#ef4444' : 'rgba(224,242,254,0.75)';
            ctx.beginPath(); ctx.arc(bx, by, isT ? 5.5 : 2.3, 0, Math.PI * 2); ctx.fill();
            if (isT) {
                ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
                const dy = -b.vy * vyScale;
                if (Math.abs(dy) > 6) {
                    ctx.strokeStyle = '#fb923c'; ctx.fillStyle = '#fb923c'; ctx.lineWidth = 2.4;
                    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + dy); ctx.stroke();
                    const sgn = dy > 0 ? 1 : -1;
                    ctx.beginPath();
                    ctx.moveTo(bx, by + dy);
                    ctx.lineTo(bx - 4.5, by + dy - sgn * 8);
                    ctx.lineTo(bx + 4.5, by + dy - sgn * 8);
                    ctx.closePath(); ctx.fill();
                }
            }
        });

        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = 'rgba(251,191,36,0.45)'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(X1(s.x0), padT); ctx.lineTo(X1(s.x0), padT + ph1); ctx.stroke();
        ctx.restore();

        // ---------------- 下圖：振動圖 y–t（3 個週期視窗） ----------------
        const top2 = panelH + gap;
        const ph2 = Math.max(40, panelH - padT - padB);
        const midY2 = top2 + padT + ph2 / 2;
        const tWin = 3 * s.T;
        const nowLead = 0.14 * tWin;
        const tanHalf = 0.085 * tWin;
        const tStart = s.t <= (tWin - nowLead) ? 0 : s.t - (tWin - nowLead);
        const tEnd = tStart + tWin;
        const X2 = (t) => padL + ((t - tStart) / tWin) * plotW;
        const Y2 = (val) => midY2 - (val / maxY) * (ph2 * 0.46);

        drawFrame(top2, `振動圖 y–t（質點 x₀ = ${s.x0.toFixed(2)} m · 隨時間變化）`, `y = ${s.y >= 0 ? '+' : ''}${s.y.toFixed(1)} cm`, '#34d399');

        ctx.strokeStyle = 'rgba(148,163,184,0.11)'; ctx.lineWidth = 1;
        const firstTick = Math.ceil(tStart / (0.5 * s.T)) * (0.5 * s.T);
        for (let tk = firstTick; tk <= tEnd + 1e-6; tk += 0.5 * s.T) {
            const gx = X2(tk);
            ctx.beginPath(); ctx.moveTo(gx, top2 + padT); ctx.lineTo(gx, top2 + padT + ph2); ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(148,163,184,0.42)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(padL, midY2); ctx.lineTo(W - padR, midY2); ctx.stroke();

        ctx.font = '10px "IBM Plex Mono", monospace'; ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.fillText(`+${s.amp.toFixed(0)}`, padL - 6, Y2(s.amp));
        ctx.fillText('0', padL - 6, midY2);
        ctx.fillText(`-${s.amp.toFixed(0)}`, padL - 6, Y2(-s.amp));
        ctx.textBaseline = 'top';
        for (let k = 0; k <= 3; k++) {
            const tk = tStart + k * s.T;
            const lbl = (tStart < 1e-6 && k === 0) ? '0' : `${tk.toFixed(1)}s`;
            ctx.textAlign = k === 0 ? 'left' : (k === 3 ? 'right' : 'center');
            ctx.fillText(lbl, X2(tk), top2 + padT + ph2 + 4);
        }

        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(239,68,68,0.45)'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(padL, Y2(s.y)); ctx.lineTo(W - padR, Y2(s.y)); ctx.stroke();
        ctx.restore();

        const histEnd = Math.min(s.t, tEnd);
        if (s.t < 0.02) {
            const pv = Wk.vibrationSeries(state, ph.segs, tStart, tEnd - nowLead, 160);
            ctx.save();
            ctx.setLineDash([5, 5]);
            ctx.strokeStyle = 'rgba(52,211,153,0.45)'; ctx.lineWidth = 2;
            ctx.beginPath();
            pv.pts.forEach((p, i) => {
                if (i === 0) ctx.moveTo(X2(p.t), Y2(p.y));
                else ctx.lineTo(X2(p.t), Y2(p.y));
            });
            ctx.stroke();
            ctx.restore();
        } else {
            const vb = Wk.vibrationSeries(state, ph.segs, tStart, histEnd, 200);
            ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2.5;
            ctx.beginPath();
            vb.pts.forEach((p, i) => {
                if (i === 0) ctx.moveTo(X2(p.t), Y2(p.y));
                else ctx.lineTo(X2(p.t), Y2(p.y));
            });
            ctx.stroke();
        }

        ctx.save();
        ctx.beginPath();
        ctx.rect(padL, top2 + padT, plotW, ph2);
        ctx.clip();
        const tL = Math.max(tStart, s.t - tanHalf);
        const tR = Math.min(tEnd, s.t + tanHalf);
        ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(X2(tL), Y2(s.y + s.vy * (tL - s.t)));
        ctx.lineTo(X2(tR), Y2(s.y + s.vy * (tR - s.t)));
        ctx.stroke();
        ctx.restore();

        const cx = X2(s.t), cy = Y2(s.y);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();

        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(cx, top2 + padT); ctx.lineTo(cx, top2 + padT + ph2); ctx.stroke();
        ctx.restore();
    }

    $('graphsCanvas').addEventListener('click', (e) => {
        if (!topGraphBox) return;
        const rect = e.target.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        if (my < topGraphBox.y0 || my > topGraphBox.y1) return;
        if (mx < topGraphBox.x0 || mx > topGraphBox.x1) return;
        const frac = (mx - topGraphBox.x0) / (topGraphBox.x1 - topGraphBox.x0);
        state.bead = Wk.beadIndexAt(frac * Wk.ROPE_M);
        syncUI();
    });

    // ======================================================================
    // 左側 2D 平面波動機畫布
    // ======================================================================
    let view2DBox = null;
    function draw2DView(s) {
        const wrap = $('wvViewWrap');
        const cv = $('wv2d');
        if (!wrap || !cv) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(100, wrap.clientWidth);
        const H = Math.max(100, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);

        // 格紙
        ctx.strokeStyle = 'rgba(148,163,184,0.18)'; ctx.lineWidth = 1;
        for (let x = 0; x < W; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        const padX = 48, midY = H * 0.54;
        const spanW = Math.max(120, W - padX * 2);
        const guideHalf = Math.min(138, H * 0.30);
        const pxPerCm = (guideHalf * 0.84) / Wk.LIMITS.amp.max;
        const X = (xm) => padX + (xm / Wk.ROPE_M) * spanW;
        const Y = (yc) => midY - yc * pxPerCm;
        view2DBox = { x0: padX, x1: padX + spanW, y0: 40, y1: H - 20 };

        // 平衡軸與導桿
        ctx.strokeStyle = 'rgba(100,116,139,0.5)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(padX, midY); ctx.lineTo(padX + spanW, midY); ctx.stroke();
        s.beads.forEach((b) => {
            const isT = b.i === state.bead;
            ctx.strokeStyle = isT ? 'rgba(217,119,6,0.78)' : 'rgba(148,163,184,0.24)';
            ctx.lineWidth = isT ? 2.2 : 1;
            ctx.beginPath(); ctx.moveTo(X(b.x), midY - guideHalf); ctx.lineTo(X(b.x), midY + guideHalf); ctx.stroke();
        });

        // 左右端點支柱
        ctx.fillStyle = '#334155';
        ctx.fillRect(padX - 10, midY - guideHalf - 6, 8, guideHalf * 2 + 12);
        ctx.fillRect(padX + spanW + 2, midY - guideHalf - 6, 8, guideHalf * 2 + 12);

        // 繩波曲線
        const wf = Wk.waveformSeries(state, s.tau, 180);
        ctx.strokeStyle = '#0284c7'; ctx.lineWidth = 3.2;
        ctx.beginPath();
        wf.pts.forEach((p, i) => {
            if (i === 0) ctx.moveTo(X(p.x), Y(p.y));
            else ctx.lineTo(X(p.x), Y(p.y));
        });
        ctx.stroke();

        // 質點與速度箭頭
        const vyScale = Math.min(76, guideHalf * 0.56) / Math.max(1e-3, s.vMax);
        s.beads.forEach((b) => {
            const bx = X(b.x), by = Y(b.y);
            const isT = b.i === state.bead;
            if ((state.showAllArrows && b.i % 2 === 0) || isT) {
                const dy = -b.vy * vyScale;
                if (Math.abs(dy) > 7) {
                    const col = isT ? '#ea580c' : 'rgba(234,88,12,0.58)';
                    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = isT ? 3.2 : 1.7;
                    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + dy); ctx.stroke();
                    const sgn = dy > 0 ? 1 : -1;
                    ctx.beginPath();
                    ctx.moveTo(bx, by + dy);
                    ctx.lineTo(bx - (isT ? 5.5 : 3.5), by + dy - sgn * (isT ? 9.5 : 6));
                    ctx.lineTo(bx + (isT ? 5.5 : 3.5), by + dy - sgn * (isT ? 9.5 : 6));
                    ctx.closePath(); ctx.fill();
                }
            }
            ctx.fillStyle = isT ? '#dc2626' : '#0f172a';
            ctx.beginPath(); ctx.arc(bx, by, isT ? 8.5 : 4.2, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#fff'; ctx.lineWidth = isT ? 2.2 : 1; ctx.stroke();
        });

        // 橫軸刻度與說明文字
        ctx.font = 'bold 11px "IBM Plex Mono", monospace'; ctx.fillStyle = '#475569';
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        for (let xm = 0; xm <= Wk.ROPE_M; xm += 1) {
            ctx.fillText(`${xm}m`, X(xm), midY + guideHalf + 8);
        }

        // 右上角追蹤質點狀態膠囊
        const pillTxt = `追蹤質點 x₀ = ${s.x0.toFixed(2)} m · y = ${s.y >= 0 ? '+' : ''}${s.y.toFixed(1)} cm`;
        ctx.font = 'bold 11.5px "IBM Plex Mono", monospace';
        const pw = ctx.measureText(pillTxt).width + 26;
        ctx.fillStyle = 'rgba(254, 242, 242, 0.96)';
        ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.roundRect(W - pw - 12, 12, pw, 26, 999); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath(); ctx.arc(W - pw - 12 + 12, 25, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#7f1d1d'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(pillTxt, W - pw - 12 + 21, 25.5);

        ctx.fillStyle = '#1e3a5f'; ctx.font = 'bold 13px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillText('2D 繩波與質點運動（點擊任意質點追蹤）', 14, 48);
    }

    $('wv2d').addEventListener('click', (e) => {
        if (!view2DBox) return;
        const rect = e.target.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        if (mx < view2DBox.x0 || mx > view2DBox.x1) return;
        const frac = (mx - view2DBox.x0) / (view2DBox.x1 - view2DBox.x0);
        state.bead = Wk.beadIndexAt(frac * Wk.ROPE_M);
        syncUI();
    });

    let lastTS = 0;
    function animate(ts) {
        requestAnimationFrame(animate);
        const dt = lastTS ? Math.min(0.05, (ts - lastTS) / 1000) : 0; lastTS = ts;
        if (state.running && dt > 0) state.simTime += dt * (state.slowMo ? 0.25 : 1.0);
        const s = updateCards();
        draw2DView(s);
        drawSplitGraphs(s);
    }

    // 切換方向不歸零 simTime（波形連續，速度箭頭瞬間全部反向）
    $('btnDirR').addEventListener('click', () => { state.dir = 1; ph = Wk.advancePhase(ph, state.simTime, state.dir, 3 / state.f + 2); syncUI(); });
    $('btnDirL').addEventListener('click', () => { state.dir = -1; ph = Wk.advancePhase(ph, state.simTime, state.dir, 3 / state.f + 2); syncUI(); });
    $('allArrowBtn').addEventListener('click', () => { state.showAllArrows = !state.showAllArrows; syncUI(); });
    $('slowMoBtn').addEventListener('click', () => { state.slowMo = !state.slowMo; syncUI(); });

    $('fSlider').addEventListener('input', (e) => { state.f = parseFloat(e.target.value); state.simTime = 0; ph = Wk.newPhase(state.dir, 0); syncUI(); });
    $('ampSlider').addEventListener('input', (e) => { state.amp = parseFloat(e.target.value); state.simTime = 0; ph = Wk.newPhase(state.dir, 0); syncUI(); });
    $('beadSlider').addEventListener('input', (e) => { state.bead = parseInt(e.target.value, 10); syncUI(); });

    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => {
        state.running = false; state.simTime = 0;
        state.dir = 1; state.f = LMT.f.def; state.amp = LMT.amp.def; state.bead = LMT.bead.def;
        ph = Wk.newPhase(state.dir, 0);
        syncUI();
    });

    syncUI();
    const sInit = updateCards();
    draw2DView(sInit);
    drawSplitGraphs(sInit);
    requestAnimationFrame(animate);
})();
