/**
 * 📈 運動學三圖（x–t / v–t / a–t 同步 · 純 2D lab-shell）
 *
 * 共用 MotionScene 的純物理模型（stateAt / segments / velocityAreaAt / accelAreaAt），
 * 左側展示 2D 小車軌道、打點計時點與瞬時 v / a 向量箭頭，
 * 右側以三張獨立同步暗色示波器圖表呈現 x–t、v–t、a–t，支援斜率三角形、面積著色與時間軸拖曳。
 */
(function () {
    'use strict';

    const MS = window.MotionScene;
    if (!MS) return;

    const qs = new URLSearchParams(location.search);
    const MODES = ['constant', 'uniform', 'decelerate', 'staged'];
    const initMode = MODES.includes(qs.get('mode')) ? qs.get('mode') : 'uniform';

    const state = {
        mode: initMode,
        v0: 4,
        a: 3,
        showAnnot: true,
        slowMo: false,
        running: false,
        simTime: 0,
    };

    const FORMULA = '\\begin{aligned} x &= v_0 t + \\tfrac{1}{2}at^2, \\quad v = v_0 + at \\\\ \\text{面積}_{v\\text{–}t} &= x, \\quad \\text{面積}_{a\\text{–}t} = \\Delta v \\end{aligned}';

    function curV0() { return state.mode === 'staged' ? 4 : state.v0; }
    function curA() { return state.mode === 'staged' ? 3 : (state.mode === 'constant' ? 0 : state.a); }

    function windowEnd(tNow) {
        const end = MS.motionEnd(state.mode, curV0(), curA());
        const base = state.mode === 'staged' ? 20 : (Number.isFinite(end) ? Math.max(8, Math.ceil(end + 2)) : 12);
        return Math.max(base, Math.ceil(tNow / 4) * 4);
    }

    function curState() {
        return MS.stateAt(state.mode, curV0(), curA(), state.simTime);
    }

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .km-grid-mode { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; border-radius: 5px; background: #eef2f6; border: 1px solid #cbd5e1; }
      .km-grid-mode button { appearance: none; cursor: pointer; border: 0; background: transparent; color: #475569; padding: 7px 6px; border-radius: 4px; font-family: inherit; font-weight: 700; font-size: 0.78rem; transition: .15s; white-space: nowrap; }
      .km-grid-mode button.on { background: #1e3a5f; color: #fff; }
      .km-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; width: 100%; border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 4px; padding: 7px 11px; font-family: inherit; font-size: 0.8rem; font-weight: 600; text-align: left; }
      .km-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .km-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .km-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .km-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }
      .km-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; }
      .km-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #fff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; }
      .km-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 4px; margin-top: 10px; overflow-x: auto; text-align: center; }
      .km-disabled { opacity: 0.45; pointer-events: none; }

      .ls-stage { background: #0b0e14 !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; background: #0b0e14 !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; }

      #kmLayout { display: grid; grid-template-columns: 1.15fr 1fr; width: 100%; height: 100%; min-height: 460px; background: #070b12; }
      #kmStageWrap { position: relative; width: 100%; height: 100%; overflow: hidden; background: #dbeafe; border-right: 1px solid #cbd5e1; }
      #kmTrack { display: block; width: 100%; height: 100%; }
      #kmGraphsWrap { position: relative; width: 100%; height: 100%; overflow: hidden; background: #070b12; padding: 10px 12px; box-sizing: border-box; }
      #graphsCanvas { display: block; width: 100%; height: 100%; cursor: ew-resize; }

      .km-badge { position: absolute; top: 12px; left: 12px; z-index: 4; display: inline-flex; align-items: center; gap: 8px; padding: 5px 12px; border-radius: 999px; background: rgba(255, 255, 255, 0.88); border: 1px solid rgba(15, 23, 42, 0.14); box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08); backdrop-filter: blur(8px); font-family: "Noto Sans TC", sans-serif; font-size: 11.5px; font-weight: 700; color: #0f172a; pointer-events: none; }
      .km-hint { position: absolute; right: 12px; top: 12px; z-index: 3; padding: 5px 10px; border-radius: 999px; background: rgba(255, 255, 255, 0.84); border: 1px solid rgba(15, 23, 42, 0.12); box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06); backdrop-filter: blur(6px); color: #334155; font-size: 10.5px; font-weight: 600; pointer-events: none; }

      @media (max-width: 900px) {
        #kmLayout { grid-template-columns: 1fr; grid-template-rows: 280px 410px; height: auto; }
        #kmStageWrap { border-right: 0; border-bottom: 1px solid #1e293b; height: 280px; }
        #kmGraphsWrap { height: 410px; padding: 8px; }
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
        <label><span>運動模式</span></label>
        <div class="km-grid-mode" role="tablist">
          <button type="button" data-mode="constant" role="tab">等速運動</button>
          <button type="button" data-mode="uniform" class="on" role="tab">等加速度</button>
          <button type="button" data-mode="decelerate" role="tab">等減速</button>
          <button type="button" data-mode="staged" role="tab">分段變速</button>
        </div>
      </div>
      <div class="control-box" style="display:flex; flex-direction:column; gap:6px;">
        <button type="button" id="annotBtn" class="km-chip on"><span class="box"></span>顯示斜率與面積</button>
        <button type="button" id="slowMoBtn" class="km-chip"><span class="box"></span>0.25× 慢動作</button>
        <button type="button" id="turnaroundBtn" class="km-btn-sec" style="margin-top:2px;">↺ 預設：反向折返（v₀=-8, a=2）</button>
      </div>
      <div class="control-box" id="v0Box">
        <label for="v0Slider"><span>初速度 <i>v</i>₀</span><span class="val"><span id="v0Val">${state.v0.toFixed(0)}</span> m/s</span></label>
        <input type="range" id="v0Slider" min="-10" max="20" step="1" value="${state.v0}">
      </div>
      <div class="control-box" id="aBox">
        <label for="aSlider"><span>加速度大小 |<i>a</i>|</span><span class="val"><span id="aVal">${state.a.toFixed(1)}</span> m/s²</span></label>
        <input type="range" id="aSlider" min="0" max="6" step="0.5" value="${state.a}">
      </div>
      <div class="km-formula" id="kmFormula"></div>
      <div class="control-box" style="margin-top:10px;">
        <button type="button" id="startBtn" class="km-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="km-btn-sec">重設</button>
      </div>
    `;

    stageWrapper.innerHTML = `
      <div id="kmLayout">
        <div id="kmStageWrap">
          <canvas id="kmTrack"></canvas>
          <div class="km-badge" id="kmModeBadge">等加速度運動 · t = 0.00 s</div>
          <div class="km-hint">提示：點擊或拖曳右側圖表可直接跳轉時間 t</div>
        </div>
        <div id="kmGraphsWrap">
          <canvas id="graphsCanvas"></canvas>
        </div>
      </div>
    `;

    cardsGrid.innerHTML = `
      <div class="data-card highlight"><span class="card-label">位移 <i>x</i></span><div class="card-num-wrapper"><span class="card-num" id="cardX">0.00</span><span class="card-unit">m</span></div></div>
      <div class="data-card highlight"><span class="card-label">瞬時速度 <i>v</i></span><div class="card-num-wrapper"><span class="card-num" id="cardV">0.00</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card"><span class="card-label">加速度 <i>a</i></span><div class="card-num-wrapper"><span class="card-num" id="cardA">0.00</span><span class="card-unit">m/s²</span></div></div>
      <div class="data-card"><span class="card-label">v–t 圖面積</span><div class="card-num-wrapper"><span class="card-num" id="cardAreaV">0.00</span><span class="card-unit">m</span></div></div>
      <div class="data-card"><span class="card-label">a–t 圖面積 Δ<i>v</i></span><div class="card-num-wrapper"><span class="card-num" id="cardAreaA">0.00</span><span class="card-unit">m/s</span></div></div>
      <div class="data-card"><span class="card-label">時間 <i>t</i></span><div class="card-num-wrapper"><span class="card-num" id="cardT">0.00</span><span class="card-unit">s</span></div></div>
    `;

    const $ = (id) => document.getElementById(id);

    function syncUI() {
        ctrlPanel.querySelectorAll('.km-grid-mode button').forEach((btn) => {
            btn.classList.toggle('on', btn.dataset.mode === state.mode);
        });
        $('annotBtn').classList.toggle('on', state.showAnnot);
        $('slowMoBtn').classList.toggle('on', state.slowMo);
        $('startBtn').textContent = state.running ? '暫停' : '開始';

        const v0Disabled = state.mode === 'staged';
        const aDisabled = state.mode === 'staged' || state.mode === 'constant';
        $('v0Box').classList.toggle('km-disabled', v0Disabled);
        $('aBox').classList.toggle('km-disabled', aDisabled);
        $('v0Slider').value = curV0(); $('v0Val').textContent = curV0().toFixed(0);
        $('aSlider').value = curA(); $('aVal').textContent = curA().toFixed(1);

        const el = $('kmFormula');
        if (el) {
            el.innerHTML = (window.katex && window.katex.renderToString)
                ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true })
                : 'x = v₀t + ½at²,  v = v₀ + at';
        }
    }

    function updateCards() {
        const s = curState();
        const areaV = MS.velocityAreaAt(state.mode, curV0(), curA(), state.simTime);
        const areaA = MS.accelAreaAt(state.mode, curV0(), curA(), state.simTime);
        $('cardX').textContent = s.x.toFixed(2);
        $('cardV').textContent = s.v.toFixed(2);
        $('cardA').textContent = s.a.toFixed(2);
        $('cardAreaV').textContent = areaV.toFixed(2);
        $('cardAreaA').textContent = areaA.toFixed(2);
        $('cardT').textContent = s.t.toFixed(2);
        const label = MS.MODE_LABEL[state.mode] || state.mode;
        $('kmModeBadge').textContent = `${label} · t = ${s.t.toFixed(2)} s`;
        return { s, areaV, areaA };
    }

    // ======================================================================
    // 左側 2D 自然日間試車場公路場景（視差山景＋真實路面＋現代轎車＋清晰 v/a 箭頭）
    // ======================================================================
    function drawTrack(s) {
        const wrap = $('kmStageWrap');
        const cv = $('kmTrack');
        if (!wrap || !cv) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(120, wrap.clientWidth);
        const H = Math.max(200, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const roadTop = H * 0.57;
        const roadH = Math.min(84, H * 0.22);
        const roadBot = roadTop + roadH;
        const roadMid = roadTop + roadH / 2;
        const pxPerM = 9.0;
        const camAnchor = W * 0.42;
        const worldX = (xm) => camAnchor + (xm - s.x) * pxPerM;

        // 1. 日間藍天與柔和雲朵
        const sky = ctx.createLinearGradient(0, 0, 0, roadTop);
        sky.addColorStop(0, '#7cb9f8');
        sky.addColorStop(0.55, '#c7e3fd');
        sky.addColorStop(1, '#eef7ff');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, roadTop);

        // 淡淡陽光光暈
        const sun = ctx.createRadialGradient(W * 0.84, H * 0.16, 8, W * 0.84, H * 0.16, 130);
        sun.addColorStop(0, 'rgba(255,253,238,0.92)');
        sun.addColorStop(0.25, 'rgba(255,251,220,0.45)');
        sun.addColorStop(1, 'rgba(255,251,220,0)');
        ctx.fillStyle = sun; ctx.fillRect(0, 0, W, roadTop);

        // 視差雲朵
        const drawCloud = (cx, cy, sc) => {
            ctx.fillStyle = 'rgba(255,255,255,0.84)';
            ctx.beginPath();
            ctx.ellipse(cx, cy, 34 * sc, 13 * sc, 0, 0, Math.PI * 2);
            ctx.ellipse(cx - 18 * sc, cy + 3 * sc, 20 * sc, 10 * sc, 0, 0, Math.PI * 2);
            ctx.ellipse(cx + 20 * sc, cy + 4 * sc, 22 * sc, 10 * sc, 0, 0, Math.PI * 2);
            ctx.fill();
        };
        const cloudPeriod = 460;
        const cOff = ((-s.x * pxPerM * 0.08) % cloudPeriod + cloudPeriod) % cloudPeriod;
        for (let x = cOff - cloudPeriod; x < W + cloudPeriod; x += cloudPeriod) {
            drawCloud(x + 90, H * 0.16, 1.0);
            drawCloud(x + 310, H * 0.24, 0.78);
        }

        // 2. 兩層遠山與草坡（視差增加速度真實感）
        const drawHills = (baseY, period, amp, parallax, col) => {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.moveTo(0, roadTop);
            const off = ((-s.x * pxPerM * parallax) % period + period) % period;
            for (let x = -period; x <= W + period; x += 24) {
                const ph = ((x - off) / period) * Math.PI * 2;
                const y = baseY - (Math.sin(ph) * 0.55 + Math.sin(ph * 2.1 + 1.2) * 0.28 + Math.cos(ph * 0.5) * 0.17) * amp;
                ctx.lineTo(x, Math.min(roadTop, y));
            }
            ctx.lineTo(W, roadTop);
            ctx.closePath(); ctx.fill();
        };
        drawHills(roadTop - 42, 520, 42, 0.14, '#9ab4cf');
        drawHills(roadTop - 22, 390, 26, 0.28, '#86be96');

        // 路邊綠地草帶
        const vergeTop = roadTop - 22;
        const vergeGrad = ctx.createLinearGradient(0, vergeTop, 0, roadTop);
        vergeGrad.addColorStop(0, '#6bbf59');
        vergeGrad.addColorStop(1, '#4ca344');
        ctx.fillStyle = vergeGrad;
        ctx.fillRect(0, vergeTop, W, 22);

        // 視差路樹
        const treeStep = 175;
        const tOff = ((-s.x * pxPerM * 0.72) % treeStep + treeStep) % treeStep;
        for (let x = tOff - treeStep; x < W + treeStep; x += treeStep) {
            // 樹幹
            ctx.fillStyle = '#78563c';
            ctx.fillRect(x - 3, vergeTop - 26, 6, 30);
            // 樹冠（雙層明暗）
            ctx.fillStyle = '#2d7d3a';
            ctx.beginPath(); ctx.ellipse(x, vergeTop - 36, 17, 19, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#48a64f';
            ctx.beginPath(); ctx.ellipse(x + 4, vergeTop - 42, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
        }

        // 公路白色護欄
        const railPostStep = 64;
        const rpOff = ((-s.x * pxPerM) % railPostStep + railPostStep) % railPostStep;
        ctx.fillStyle = '#cbd5e1';
        for (let x = rpOff - railPostStep; x < W + railPostStep; x += railPostStep) {
            ctx.fillRect(x - 2, roadTop - 10, 4, 11);
        }
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(0, roadTop - 9, W, 3.5);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(0, roadTop - 5.5, W, 1.5);

        // 3. 寫實柏油路面與前景草皮
        const asphalt = ctx.createLinearGradient(0, roadTop, 0, roadBot);
        asphalt.addColorStop(0, '#555d69');
        asphalt.addColorStop(0.14, '#474f5b');
        asphalt.addColorStop(0.86, '#39404b');
        asphalt.addColorStop(1, '#2f353f');
        ctx.fillStyle = asphalt;
        ctx.fillRect(0, roadTop, W, roadH);

        // 路肩白實線
        ctx.fillStyle = 'rgba(248,250,252,0.88)';
        ctx.fillRect(0, roadTop + 4, W, 2.5);
        ctx.fillRect(0, roadBot - 6.5, W, 2.5);

        // 中央虛線（與車速嚴格 1:1）
        const dashStep = 62;
        const dOff = ((-s.x * pxPerM) % dashStep + dashStep) % dashStep;
        ctx.fillStyle = 'rgba(253,224,71,0.86)';
        for (let x = dOff - dashStep; x < W + dashStep; x += dashStep) {
            ctx.fillRect(x, roadMid - 2, 32, 4);
        }

        // 前景草地
        const fgGrad = ctx.createLinearGradient(0, roadBot, 0, H);
        fgGrad.addColorStop(0, '#4d9c45');
        fgGrad.addColorStop(0.35, '#3f873a');
        fgGrad.addColorStop(1, '#2d6329');
        ctx.fillStyle = fgGrad;
        ctx.fillRect(0, roadBot, W, H - roadBot);

        // 4. 路邊里程樁（每 10 m）與起點紅白計時門柱（x = 0 m）
        const minM = Math.floor((s.x - camAnchor / pxPerM) / 10) * 10 - 10;
        const maxM = Math.ceil((s.x + (W - camAnchor) / pxPerM) / 10) * 10 + 10;
        ctx.font = 'bold 10.5px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        for (let m = minM; m <= maxM; m += 10) {
            const mx = worldX(m);
            if (mx < -40 || mx > W + 40) continue;
            if (m === 0) {
                // 起點格紋線
                for (let k = 0; k < 8; k++) {
                    ctx.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(15,23,42,0.85)';
                    ctx.fillRect(mx - 4, roadTop + k * (roadH / 8), 8, roadH / 8 + 0.5);
                }
                // 起點立柱與牌子
                ctx.fillStyle = '#334155';
                ctx.fillRect(mx - 2, roadTop - 52, 4, 52);
                ctx.fillStyle = '#ef4444';
                ctx.beginPath(); ctx.roundRect(mx - 30, roadTop - 68, 60, 20, 4); ctx.fill();
                ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
                ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
                ctx.fillText('起點 0m', mx, roadTop - 57.5);
                ctx.textBaseline = 'top';
            } else {
                // 里程白柱＋橘色反光頂端
                ctx.fillStyle = '#f8fafc';
                ctx.fillRect(mx - 3, roadBot + 1, 6, 13);
                ctx.fillStyle = '#f97316';
                ctx.fillRect(mx - 3, roadBot + 1, 6, 4);
                ctx.fillStyle = 'rgba(255,255,255,0.95)';
                ctx.fillText(`${m}m`, mx, roadBot + 16);
            }
        }

        // 5. 每 1 秒路面計時標記點（白邊藍心，直觀觀察疏密變化）
        const nDots = Math.min(40, Math.floor(s.t));
        let lastLabelX = -999;
        for (let k = 0; k <= nDots; k++) {
            const sk = MS.stateAt(state.mode, curV0(), curA(), k);
            const dx = worldX(sk.x);
            if (dx < -16 || dx > W + 16) continue;
            ctx.fillStyle = '#2563eb';
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8;
            ctx.beginPath(); ctx.arc(dx, roadMid + 18, 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            if (dx - lastLabelX >= 28) {
                ctx.fillStyle = 'rgba(248,250,252,0.92)';
                ctx.font = 'bold 9.5px "IBM Plex Mono", monospace';
                ctx.textAlign = 'center'; ctx.textBaseline = 'top';
                ctx.fillText(`${k}s`, dx, roadMid + 24);
                lastLabelX = dx;
            }
        }

        // 6. 寫實現代轎車（流線車身＋金屬漸層車漆＋玻璃反光＋旋轉合金輪圈）
        const cx = camAnchor;
        const tireY = roadMid + 12;
        const wheelR = 12.5;
        const baseY = tireY - 2;
        const carTop = baseY - 40;
        const braking = s.v * s.a < -0.05;

        // 柔化接觸陰影
        const shGrad = ctx.createRadialGradient(cx, tireY + 10, 12, cx, tireY + 10, 66);
        shGrad.addColorStop(0, 'rgba(15,23,42,0.52)');
        shGrad.addColorStop(0.7, 'rgba(15,23,42,0.22)');
        shGrad.addColorStop(1, 'rgba(15,23,42,0)');
        ctx.fillStyle = shGrad;
        ctx.beginPath(); ctx.ellipse(cx, tireY + 10, 66, 9, 0, 0, Math.PI * 2); ctx.fill();

        // 主車身流線輪廓
        ctx.save();
        ctx.translate(cx, baseY);
        const paint = ctx.createLinearGradient(0, -40, 0, 0);
        paint.addColorStop(0, '#ef4444');
        paint.addColorStop(0.45, '#dc2626');
        paint.addColorStop(0.75, '#b91c1c');
        paint.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = paint;
        ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-56, -2);
        ctx.lineTo(-56, -15);
        ctx.quadraticCurveTo(-55, -21, -46, -22);
        ctx.lineTo(-32, -24);
        ctx.quadraticCurveTo(-18, -39, -2, -40);
        ctx.lineTo(14, -40);
        ctx.quadraticCurveTo(28, -38, 36, -24);
        ctx.quadraticCurveTo(54, -22, 58, -14);
        ctx.lineTo(58, -2);
        ctx.closePath();
        ctx.fill(); ctx.stroke();

        // 車身腰線高光反射
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-48, -19); ctx.lineTo(50, -17); ctx.stroke();

        // 暗色隔熱車窗與斜向天空反光
        const glass = ctx.createLinearGradient(0, -37, 0, -23);
        glass.addColorStop(0, '#1e293b'); glass.addColorStop(1, '#334155');
        ctx.fillStyle = glass;
        ctx.beginPath();
        ctx.moveTo(-26, -23);
        ctx.quadraticCurveTo(-16, -35, -3, -36);
        ctx.lineTo(13, -36);
        ctx.quadraticCurveTo(24, -35, 31, -23);
        ctx.closePath(); ctx.fill();
        // B 柱分隔
        ctx.fillStyle = '#0f172a'; ctx.fillRect(0, -36, 3.5, 13);
        // 玻璃反光條
        ctx.fillStyle = 'rgba(224,242,254,0.28)';
        ctx.beginPath(); ctx.moveTo(-14, -34); ctx.lineTo(-6, -34); ctx.lineTo(-14, -24); ctx.lineTo(-20, -24); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(8, -34); ctx.lineTo(15, -34); ctx.lineTo(10, -24); ctx.lineTo(4, -24); ctx.closePath(); ctx.fill();

        // 後照鏡與門把細節
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath(); ctx.ellipse(27, -23, 4.5, 3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fee2e2'; ctx.fillRect(-10, -16, 7, 2);

        // 前頭燈與後煞車燈
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath(); ctx.roundRect(51, -15, 7, 5.5, 2); ctx.fill();
        ctx.save();
        if (braking) { ctx.shadowColor = '#ff2222'; ctx.shadowBlur = 14; }
        ctx.fillStyle = braking ? '#ff4444' : '#7f1d1d';
        ctx.beginPath(); ctx.roundRect(-56, -16, 6, 6, 1.5); ctx.fill();
        ctx.restore();

        // 輪拱暗影
        ctx.fillStyle = '#0f172a';
        [-33, 34].forEach((wx) => {
            ctx.beginPath(); ctx.arc(wx, 0, wheelR + 2.5, Math.PI, 0); ctx.fill();
        });
        ctx.restore();

        // 旋轉輪胎與銀色多輻鋁圈
        const wheelAngle = s.x / 0.36;
        [-33, 34].forEach((off) => {
            ctx.save();
            ctx.translate(cx + off, tireY);
            ctx.rotate(wheelAngle);
            ctx.fillStyle = '#111827';
            ctx.beginPath(); ctx.arc(0, 0, wheelR, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#cbd5e1';
            ctx.beginPath(); ctx.arc(0, 0, wheelR * 0.64, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.6;
            for (let k = 0; k < 5; k++) {
                const ang = (k * Math.PI * 2) / 5;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(Math.cos(ang) * (wheelR * 0.62), Math.sin(ang) * (wheelR * 0.62));
                ctx.stroke();
            }
            ctx.fillStyle = '#1e293b';
            ctx.beginPath(); ctx.arc(0, 0, 2.8, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        });

        // 7. 藍天上方保證清晰可見的 v 與 a 向量箭頭（白底霧面膠囊標籤）
        const vY = Math.max(106, carTop - 30);
        const aY = Math.max(66, vY - 38);

        const drawVectorRow = (y, val, scale, col, text) => {
            ctx.font = 'bold 11.5px "IBM Plex Mono", monospace';
            const pillW = ctx.measureText(text).width + 16;
            if (Math.abs(val) <= 0.05) {
                ctx.fillStyle = 'rgba(255,255,255,0.92)';
                ctx.strokeStyle = col; ctx.lineWidth = 1.4;
                ctx.beginPath(); ctx.roundRect(cx - pillW / 2, y - 10, pillW, 20, 999); ctx.fill(); ctx.stroke();
                ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(text, cx, y + 0.5);
                return;
            }
            const sgn = val >= 0 ? 1 : -1;
            const len = Math.max(42, Math.min(150, Math.abs(val) * scale));
            const x1 = cx, x2 = cx + sgn * len;

            // 白色外描邊讓箭頭在雲朵與藍天上都極清晰
            ctx.strokeStyle = 'rgba(255,255,255,0.88)'; ctx.lineWidth = 6.2; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2 - sgn * 8, y); ctx.stroke();

            ctx.fillStyle = col;
            ctx.beginPath(); ctx.arc(x1, y, 3.6, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = col; ctx.lineWidth = 3.4;
            ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2 - sgn * 8, y); ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x2, y);
            ctx.lineTo(x2 - sgn * 13, y - 6.5);
            ctx.lineTo(x2 - sgn * 13, y + 6.5);
            ctx.closePath(); ctx.fill();

            const lx = Math.max(pillW / 2 + 12, Math.min(W - pillW / 2 - 12, (x1 + x2) / 2));
            ctx.fillStyle = 'rgba(255,255,255,0.94)';
            ctx.strokeStyle = col; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.roundRect(lx - pillW / 2, y - 28, pillW, 19, 999); ctx.fill(); ctx.stroke();
            ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(text, lx, y - 18);
        };

        drawVectorRow(vY, s.v, 6.2, '#047857', `v = ${s.v >= 0 ? '+' : ''}${s.v.toFixed(1)} m/s`);
        drawVectorRow(aY, s.a, 16.0, '#c2410c', `a = ${s.a >= 0 ? '+' : ''}${s.a.toFixed(1)} m/s²`);

        // 8. 底部清爽白底霧面全程位置總覽條
        const barX = 24, barW = W - 48, barY = H - 30;
        const tMax = windowEnd(s.t);
        let minP = 0, maxP = 40;
        for (let i = 0; i <= 60; i++) {
            const st = MS.stateAt(state.mode, curV0(), curA(), (tMax * i) / 60);
            minP = Math.min(minP, st.x); maxP = Math.max(maxP, st.x);
        }
        const padP = Math.max(10, (maxP - minP) * 0.12);
        minP -= padP; maxP += padP;
        const PX = (xv) => barX + ((xv - minP) / (maxP - minP)) * barW;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(barX - 10, barY - 22, barW + 20, 38, 8); ctx.fill(); ctx.stroke();

        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(barX, barY + 4); ctx.lineTo(barX + barW, barY + 4); ctx.stroke();
        ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(PX(0), barY + 4); ctx.lineTo(PX(s.x), barY + 4); ctx.stroke();

        ctx.fillStyle = '#d97706'; ctx.fillRect(PX(0) - 1.5, barY - 3, 3, 14);
        ctx.fillStyle = '#dc2626';
        ctx.beginPath(); ctx.arc(PX(s.x), barY + 4, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();

        ctx.fillStyle = '#1e293b'; ctx.font = 'bold 10.5px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillText(`全程位置總覽（起點 O → 當前 x = ${s.x.toFixed(1)} m）`, barX, barY - 17);
    }

    // ======================================================================
    // 右側三張獨立同步暗色圖表：x–t / v–t / a–t
    // ======================================================================
    let graphBox = null; // 供點擊／拖曳時間軸換算

    function drawSplitGraphs(pack) {
        const { s, areaV, areaA } = pack;
        const wrap = $('kmGraphsWrap');
        const cv = $('graphsCanvas');
        if (!wrap || !cv) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(140, wrap.clientWidth - 24);
        const H = Math.max(280, wrap.clientHeight - 20);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
            cv.style.width = W + 'px'; cv.style.height = H + 'px';
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#070b12'; ctx.fillRect(0, 0, W, H);

        const gap = 12;
        const panelH = (H - gap * 2) / 3;
        const padL = 50, padR = 14, padT = 26, padB = 18;
        const plotW = Math.max(40, W - padL - padR);
        const tMax = windowEnd(s.t);
        const X = (t) => padL + (t / tMax) * plotW;
        graphBox = { x0: padL, x1: padL + plotW, tMax };

        // 取樣整段運動以固定各圖比例，避免曲線跳動
        const samples = [];
        let xMin = 0, xMax = 0, vMin = 0, vMax = 0, aMin = 0, aMax = 0;
        const N = 160;
        for (let i = 0; i <= N; i++) {
            const ti = (tMax * i) / N;
            const st = MS.stateAt(state.mode, curV0(), curA(), ti);
            samples.push(st);
            xMin = Math.min(xMin, st.x); xMax = Math.max(xMax, st.x);
            vMin = Math.min(vMin, st.v); vMax = Math.max(vMax, st.v);
            aMin = Math.min(aMin, st.a); aMax = Math.max(aMax, st.a);
        }
        const padRange = (lo, hi, minSpan) => {
            const span = Math.max(minSpan, hi - lo);
            const p = span * 0.16;
            const nLo = Math.min(0, lo) - (lo < -1e-6 ? p : 0);
            const nHi = Math.max(0, hi) + (hi > 1e-6 ? p : 0);
            if (nHi - nLo < minSpan) return { lo: -minSpan / 2, hi: minSpan / 2 };
            return { lo: nLo, hi: nHi };
        };

        const rx = padRange(xMin, xMax, 20);
        const rv = padRange(vMin, vMax, 10);
        const ra = padRange(aMin, aMax, 6);

        const configs = [
            { idx: 0, title: '位移 – 時間圖  x(t)', readout: `${s.x.toFixed(1)} m`, col: '#38bdf8', key: 'x', range: rx },
            { idx: 1, title: '速度 – 時間圖  v(t)', readout: `${s.v.toFixed(1)} m/s`, col: '#34d399', key: 'v', range: rv },
            { idx: 2, title: '加速度 – 時間圖  a(t)', readout: `${s.a.toFixed(1)} m/s²`, col: '#fb923c', key: 'a', range: ra },
        ];

        const segs = MS.segments(state.mode, curV0(), curA());

        configs.forEach((cfg) => {
            const top = cfg.idx * (panelH + gap);
            const ph = Math.max(24, panelH - padT - padB);
            const Y = (val) => top + padT + ph - ((val - cfg.range.lo) / (cfg.range.hi - cfg.range.lo)) * ph;
            const y0 = Y(0);

            // 卡片
            ctx.fillStyle = '#0c1220'; ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.roundRect(0.5, top + 0.5, W - 1, panelH - 1, 6); ctx.fill(); ctx.stroke();

            // 格線
            ctx.strokeStyle = 'rgba(148,163,184,0.10)'; ctx.lineWidth = 1;
            const tStep = tMax <= 12 ? 2 : 4;
            for (let tt = 0; tt <= tMax; tt += tStep) {
                const gx = X(tt);
                ctx.beginPath(); ctx.moveTo(gx, top + padT); ctx.lineTo(gx, top + padT + ph); ctx.stroke();
            }
            // 零軸
            ctx.strokeStyle = 'rgba(148,163,184,0.42)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(padL, y0); ctx.lineTo(W - padR, y0); ctx.stroke();

            // 縱軸刻度
            ctx.font = '10px "IBM Plex Mono", monospace'; ctx.fillStyle = '#94a3b8';
            ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
            ctx.fillText(cfg.range.hi.toFixed(0), padL - 6, top + padT + 4);
            ctx.fillText('0', padL - 6, y0);
            ctx.fillText(cfg.range.lo.toFixed(0), padL - 6, top + padT + ph - 4);

            // 時間軸刻度
            if (cfg.idx === 2) {
                ctx.textBaseline = 'top';
                for (let tt = 0; tt <= tMax; tt += tStep) {
                    ctx.textAlign = tt === 0 ? 'left' : (tt >= tMax ? 'right' : 'center');
                    ctx.fillText(`${tt}s`, X(tt), top + padT + ph + 3);
                }
            }

            // 面積著色（v–t 面積 = x，a–t 面積 = Δv）
            if (state.showAnnot && (cfg.idx === 1 || cfg.idx === 2) && s.t > 0.02) {
                const nFill = 100;
                ctx.save();
                ctx.beginPath();
                ctx.rect(padL, top + padT, plotW, ph);
                ctx.clip();
                for (let i = 0; i < nFill; i++) {
                    const t0 = (s.t * i) / nFill;
                    const t1 = (s.t * (i + 1)) / nFill;
                    const tm = 0.5 * (t0 + t1);
                    const val = MS.stateAt(state.mode, curV0(), curA(), tm)[cfg.key];
                    if (Math.abs(val) < 1e-4) continue;
                    ctx.fillStyle = val > 0 ? 'rgba(56, 189, 248, 0.24)' : 'rgba(239, 68, 68, 0.28)';
                    const x0 = X(t0), x1 = X(t1), yv = Y(val);
                    ctx.fillRect(x0, Math.min(y0, yv), Math.max(1, x1 - x0 + 0.5), Math.abs(y0 - yv));
                }
                ctx.restore();

                const lbl = cfg.idx === 1 ? `面積 = x = ${areaV.toFixed(1)} m` : `面積 = Δv = ${areaA.toFixed(1)} m/s`;
                ctx.font = 'bold 10.5px "Noto Sans TC", sans-serif';
                ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
                ctx.fillText(lbl, padL + 6, top + padT + ph - 4);
            }

            // 完整底稿（虛線）＋ 已跑實線
            const traceCurve = (tLimit, dashed) => {
                ctx.save();
                ctx.beginPath(); ctx.rect(padL, top + padT - 2, plotW, ph + 4); ctx.clip();
                if (dashed) { ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(148,163,184,0.34)'; ctx.lineWidth = 1.6; }
                else { ctx.strokeStyle = cfg.col; ctx.lineWidth = 2.5; }
                ctx.beginPath();
                if (cfg.idx === 2) {
                    // a–t 精確階梯繪製（保留垂直跳躍）
                    let first = true;
                    for (const seg of segs) {
                        if (seg.t0 > tLimit) break;
                        const tEnd = Math.min(seg.t1, tLimit);
                        if (tEnd < seg.t0) continue;
                        if (first) { ctx.moveTo(X(seg.t0), Y(seg.a)); first = false; }
                        else { ctx.lineTo(X(seg.t0), Y(seg.a)); }
                        ctx.lineTo(X(tEnd), Y(seg.a));
                    }
                } else {
                    const nPts = 120;
                    for (let i = 0; i <= nPts; i++) {
                        const ti = (tLimit * i) / nPts;
                        const val = MS.stateAt(state.mode, curV0(), curA(), ti)[cfg.key];
                        if (i === 0) ctx.moveTo(X(ti), Y(val));
                        else ctx.lineTo(X(ti), Y(val));
                    }
                }
                ctx.stroke();
                ctx.restore();
            };

            traceCurve(tMax, true);
            if (s.t > 0.001) traceCurve(s.t, false);

            // x–t 圖切線斜率三角形（斜率 = v）
            if (state.showAnnot && cfg.idx === 0) {
                const dtTri = Math.min(1.8, tMax * 0.14);
                const tA = s.t + dtTri <= tMax ? s.t : Math.max(0, s.t - dtTri);
                const tB = tA + dtTri;
                const yA = s.x + s.v * (tA - s.t);
                const yB = s.x + s.v * (tB - s.t);
                ctx.save();
                ctx.beginPath(); ctx.rect(padL, top + padT, plotW, ph); ctx.clip();
                ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.8;
                ctx.beginPath();
                ctx.moveTo(X(tA), Y(yA));
                ctx.lineTo(X(tB), Y(yA));
                ctx.lineTo(X(tB), Y(yB));
                ctx.lineTo(X(tA), Y(yA));
                ctx.stroke();
                ctx.restore();
                ctx.font = 'bold 10.5px "Noto Sans TC", sans-serif';
                ctx.fillStyle = '#fde68a'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
                ctx.fillText(`斜率 = v = ${s.v.toFixed(1)} m/s`, padL + 6, top + padT + ph - 4);
            }

            // 標題與即時數值
            ctx.font = 'bold 11.5px "Noto Sans TC", sans-serif';
            ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillText(cfg.title, 12, top + 14);
            ctx.font = 'bold 11px "IBM Plex Mono", monospace';
            ctx.fillStyle = cfg.col; ctx.textAlign = 'right';
            ctx.fillText(cfg.readout, W - 12, top + 14);

            // 當下圓點
            const cx = X(s.t), cy = Y(s[cfg.key]);
            ctx.fillStyle = cfg.col;
            ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
        });

        // 垂直白色時間同步游標
        const syncX = X(s.t);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(255,255,255,0.62)'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(syncX, padT); ctx.lineTo(syncX, H - padB); ctx.stroke();
        ctx.restore();
    }

    // 點擊／拖曳圖表時間軸跳轉時間
    let scrubbing = false;
    function scrubAt(e) {
        if (!graphBox) return;
        const rect = $('graphsCanvas').getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const frac = Math.max(0, Math.min(1, (mx - graphBox.x0) / (graphBox.x1 - graphBox.x0)));
        state.running = false;
        state.simTime = frac * graphBox.tMax;
        syncUI();
    }
    $('graphsCanvas').addEventListener('pointerdown', (e) => { scrubbing = true; e.target.setPointerCapture(e.pointerId); scrubAt(e); });
    $('graphsCanvas').addEventListener('pointermove', (e) => { if (scrubbing) scrubAt(e); });
    const stopScrub = (e) => { scrubbing = false; try { e.target.releasePointerCapture(e.pointerId); } catch (_) {} };
    $('graphsCanvas').addEventListener('pointerup', stopScrub);
    $('graphsCanvas').addEventListener('pointercancel', stopScrub);

    let lastTS = 0;
    function animate(ts) {
        requestAnimationFrame(animate);
        const dt = lastTS ? Math.min(0.05, (ts - lastTS) / 1000) : 0; lastTS = ts;
        if (state.running && dt > 0) {
            state.simTime += dt * (state.slowMo ? 0.25 : 1.0);
            const end = MS.motionEnd(state.mode, curV0(), curA());
            const cap = state.mode === 'staged' ? 20 : (Number.isFinite(end) ? Math.max(8, Math.ceil(end + 2)) : Infinity);
            if (state.simTime >= cap) { state.simTime = cap; state.running = false; syncUI(); }
        }
        const pack = updateCards();
        drawTrack(pack.s);
        drawSplitGraphs(pack);
    }

    ctrlPanel.querySelectorAll('.km-grid-mode button').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.mode = btn.dataset.mode;
            state.simTime = 0;
            state.running = false;
            syncUI();
        });
    });
    $('annotBtn').addEventListener('click', () => { state.showAnnot = !state.showAnnot; syncUI(); });
    $('slowMoBtn').addEventListener('click', () => { state.slowMo = !state.slowMo; syncUI(); });
    $('turnaroundBtn').addEventListener('click', () => {
        state.mode = 'uniform';
        state.v0 = -8;
        state.a = 2;
        state.simTime = 0;
        state.running = true;
        syncUI();
    });
    $('v0Slider').addEventListener('input', (e) => { state.v0 = parseFloat(e.target.value); state.simTime = 0; syncUI(); });
    $('aSlider').addEventListener('input', (e) => { state.a = parseFloat(e.target.value); state.simTime = 0; syncUI(); });
    $('startBtn').addEventListener('click', () => {
        const end = MS.motionEnd(state.mode, curV0(), curA());
        const cap = state.mode === 'staged' ? 20 : (Number.isFinite(end) ? Math.max(8, Math.ceil(end + 2)) : Infinity);
        if (!state.running && state.simTime >= cap - 1e-3) state.simTime = 0;
        state.running = !state.running;
        syncUI();
    });
    $('resetBtn').addEventListener('click', () => {
        state.running = false; state.simTime = 0;
        state.mode = 'uniform'; state.v0 = 4; state.a = 3;
        syncUI();
    });

    syncUI();
    const pack0 = updateCards();
    drawTrack(pack0.s);
    drawSplitGraphs(pack0);
    requestAnimationFrame(animate);
})();
