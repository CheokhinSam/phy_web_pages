/**
 * 🪞 光的反射與平面鏡成像（三合一 · 暗室光學桌 ↔ 示意圖雙模式 · lab-shell）
 *
 * 整合：光的反射定律 (36) + 平面鏡成像 (37) + 雙鏡夾角多次反射 (44)
 * 全部物理計算來自 window.OpticsMergesKit.reflection。
 */
(function () {
    'use strict';
    const Kit = window.OpticsMergesKit && window.OpticsMergesKit.reflection;
    if (!Kit) return;

    const qs = new URLSearchParams(location.search);
    const MODES = ['law', 'single', 'multi'];
    const VIEWS = ['realistic', 'schematic'];

    const DEFAULTS = {
        mode: MODES.includes(qs.get('mode')) ? qs.get('mode') : 'law',
        view: VIEWS.includes(qs.get('view')) ? qs.get('view') : 'realistic',
        thetaInc: 38,
        reversible: false,
        doCm: 18,
        hCm: 10,
        mirrorAngle: 60,
        running: false,
        dir: 1,
    };
    const state = Object.assign({}, DEFAULTS);

    const FORMULA = '\\begin{aligned} \\theta_r &= \\theta_i \\\\ d_i &= d_o,\\; h_i = h_o \\\\ n &= \\frac{360^\\circ}{\\theta} - 1 \\end{aligned}';

    const style = document.createElement('style');
    style.textContent = `
      .pm-g3 { display:grid; grid-template-columns:repeat(3,1fr); gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .pm-g2 { display:grid; grid-template-columns:1fr 1fr; gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .pm-g3 button,.pm-g2 button { appearance:none; cursor:pointer; border:0; background:transparent; color:#475569; padding:6px 3px; border-radius:4px; font-family:inherit; font-weight:700; font-size:.72rem; white-space:nowrap; }
      .pm-g3 button.on { background:#1e3a5f; color:#fff; }
      .pm-g2 button.on { background:#0f766e; color:#fff; }
      .pm-chip { appearance:none; cursor:pointer; display:inline-flex; align-items:center; gap:7px; width:100%; border:1px solid #cbd5e1; background:#fff; color:#475569; border-radius:4px; padding:6px 9px; font-family:inherit; font-size:.76rem; font-weight:600; text-align:left; }
      .pm-chip .box { width:13px; height:13px; border-radius:3px; border:1.5px solid #94a3b8; display:grid; place-items:center; flex-shrink:0; }
      .pm-chip.on { color:#0f172a; border-color:#0f766e; background:#f0fdfa; }
      .pm-chip.on .box { background:#0f766e; border-color:#0f766e; }
      .pm-chip.on .box::after { content:""; width:7px; height:4px; border-left:2px solid #fff; border-bottom:2px solid #fff; transform:rotate(-45deg) translate(0.5px,-1px); }
      .pm-pri { width:100%; margin-bottom:6px; appearance:none; cursor:pointer; background:#0f766e; color:#fff; border:0; border-radius:4px; padding:9px 12px; font-family:inherit; font-weight:700; font-size:.86rem; }
      .pm-sec { width:100%; appearance:none; cursor:pointer; background:#fff; color:#1e293b; border:1px solid #cbd5e1; border-radius:4px; padding:8px 12px; font-family:inherit; font-weight:600; font-size:.84rem; }
      .pm-fm { background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:7px 4px 10px; margin-top:6px; overflow:hidden; text-align:center; }
      .pm-fm .katex { font-size:.83em !important; }
      .pm-hide { display:none !important; }
      .ls-stage { background:#0b1120 !important; padding:0 !important; }
      .ls-stage .canvas-wrapper { position:relative !important; width:100% !important; height:100% !important; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:hidden !important; }
      #pmWrap { position:relative; width:100%; height:100%; min-height:460px; overflow:hidden; }
      #pmCanvas { display:block; width:100%; height:100%; }
      .pm-badge { position:absolute; top:10px; left:10px; z-index:4; display:inline-flex; align-items:center; gap:7px; padding:5px 11px; border-radius:999px; background:rgba(255,255,255,.92); border:1px solid rgba(15,23,42,.14); font-size:11.5px; font-weight:700; color:#0f172a; pointer-events:none; }
      .pm-badge .dot { width:8px; height:8px; border-radius:50%; background:#5b35c9; }
      .pm-badge.sch .dot { background:#1e3a5f; }
    `;
    document.head.appendChild(style);

    const cp = document.getElementById('controlPanel');
    const sw = document.querySelector('.ls-stage .canvas-wrapper');
    const cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;

    cp.innerHTML = `
      <div class="control-box"><label><span>實驗模式</span></label>
        <div class="pm-g3"><button type="button" data-m="law">反射定律</button><button type="button" data-m="single">單鏡成像</button><button type="button" data-m="multi">雙鏡多像</button></div>
      </div>
      <div class="control-box"><label><span>顯示風格</span></label>
        <div class="pm-g2"><button type="button" data-view="realistic">暗室光學桌</button><button type="button" data-view="schematic">示意圖</button></div>
      </div>
      <div class="control-box" id="pmAngBox"><label for="pmAng"><span>入射角 <i>θ</i><sub>i</sub></span><span class="val"><span id="pmAngVal">38</span>°</span></label><input type="range" id="pmAng" min="0" max="80" step="1" value="38"></div>
      <div class="control-box" id="pmRevBox"><button type="button" id="pmRevBtn" class="pm-chip"><span class="box"></span>顯示光路可逆（反向射入）</button></div>
      <div class="control-box" id="pmDoBox"><label for="pmDo"><span>物距 <i>d</i><sub>o</sub></span><span class="val"><span id="pmDoVal">18</span> cm</span></label><input type="range" id="pmDo" min="6" max="28" step="1" value="18"></div>
      <div class="control-box" id="pmHBox"><label for="pmH"><span>物體高度 <i>h</i></span><span class="val"><span id="pmHVal">10</span> cm</span></label><input type="range" id="pmH" min="4" max="14" step="1" value="10"></div>
      <div class="control-box" id="pmMultiBox"><label for="pmMulti"><span>雙鏡夾角 <i>θ</i></span><span class="val"><span id="pmMultiVal">60</span>°</span></label><input type="range" id="pmMulti" min="30" max="120" step="5" value="60"></div>
      <div class="pm-fm" id="pmFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="pm-pri">開始</button><button type="button" id="resetBtn" class="pm-sec">重設</button></div>`;
    sw.innerHTML = `<div id="pmWrap"><canvas id="pmCanvas"></canvas><div class="pm-badge" id="pmBadge"><span class="dot"></span><span id="pmBadgeTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card highlight"><span class="card-label" id="pmC1L">入射角 θᵢ</span><div class="card-num-wrapper"><span class="card-num" id="pmC1">38</span><span class="card-unit" id="pmC1U">°</span></div></div>
      <div class="data-card highlight"><span class="card-label" id="pmC2L">反射角 θᵣ</span><div class="card-num-wrapper"><span class="card-num" id="pmC2">38</span><span class="card-unit" id="pmC2U">°</span></div></div>
      <div class="data-card"><span class="card-label" id="pmC3L">偏轉角</span><div class="card-num-wrapper"><span class="card-num" id="pmC3">104</span><span class="card-unit" id="pmC3U">°</span></div></div>
      <div class="data-card"><span class="card-label" id="pmC4L">光路可逆</span><div class="card-num-wrapper"><span class="card-num" id="pmC4" style="font-size:1.05rem;">關閉</span></div></div>
      <div class="data-card"><span class="card-label" id="pmC5L">模式</span><div class="card-num-wrapper"><span class="card-num" id="pmC5" style="font-size:1rem;">反射定律</span></div></div>
      <div class="data-card"><span class="card-label" id="pmC6L">像性質</span><div class="card-num-wrapper"><span class="card-num" id="pmC6" style="font-size:1rem;">—</span></div></div>`;

    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.pm-g3 button').forEach(b => b.classList.toggle('on', b.dataset.m === state.mode));
        cp.querySelectorAll('.pm-g2 button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('pmAngBox').classList.toggle('pm-hide', state.mode !== 'law');
        $('pmRevBox').classList.toggle('pm-hide', state.mode !== 'law');
        $('pmDoBox').classList.toggle('pm-hide', state.mode !== 'single');
        $('pmHBox').classList.toggle('pm-hide', state.mode !== 'single');
        $('pmMultiBox').classList.toggle('pm-hide', state.mode !== 'multi');
        $('pmRevBtn').classList.toggle('on', state.reversible);

        $('pmAng').value = state.thetaInc; $('pmAngVal').textContent = Math.round(state.thetaInc);
        $('pmDo').value = state.doCm; $('pmDoVal').textContent = state.doCm;
        $('pmH').value = state.hCm; $('pmHVal').textContent = state.hCm;
        $('pmMulti').value = state.mirrorAngle; $('pmMultiVal').textContent = state.mirrorAngle;
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        $('pmFm').innerHTML = (window.katex && window.katex.renderToString) ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : 'θr = θi, di = do';
    }

    function drawOpticalTableBg(ctx, W, H, real) {
        if (real) {
            const bg = ctx.createRadialGradient(W * 0.5, H * 0.48, 30, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
            bg.addColorStop(0, '#131d33'); bg.addColorStop(1, '#090e1a');
            ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
            // Subtle optical table M6 mounting holes
            ctx.fillStyle = 'rgba(148,163,184,0.16)';
            for (let x = 28; x < W; x += 38) {
                for (let y = 28; y < H; y += 38) {
                    ctx.beginPath(); ctx.arc(x, y, 1.4, 0, Math.PI * 2); ctx.fill();
                }
            }
        } else {
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
            ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = 1;
            for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
            for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
        }
    }

    function drawLaserRay(ctx, x0, y0, x1, y1, color, glow, real, dashed, noArrow) {
        ctx.save();
        if (dashed) ctx.setLineDash([6, 5]);
        if (real && !dashed) {
            ctx.strokeStyle = glow; ctx.lineWidth = 8.5; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        }
        ctx.strokeStyle = color; ctx.lineWidth = real ? 2.6 : 2.3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        // Midpoint direction arrowhead on real rays
        if (!dashed && !noArrow) {
            const dx = x1 - x0, dy = y1 - y0;
            const len = Math.hypot(dx, dy);
            if (len >= 26) {
                const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
                const ang = Math.atan2(dy, dx);
                ctx.translate(mx, my);
                ctx.rotate(ang);
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.moveTo(7, 0);
                ctx.lineTo(-5, -5.2);
                ctx.lineTo(-2.5, 0);
                ctx.lineTo(-5, 5.2);
                ctx.closePath();
                ctx.fill();
            }
        }
        ctx.restore();
    }

    function draw() {
        const real = state.view === 'realistic';
        $('pmBadge').classList.toggle('sch', !real);
        const modeTitle = state.mode === 'law' ? '反射定律' : state.mode === 'single' ? '單平面鏡成像' : '雙鏡夾角多次成像';
        $('pmBadgeTxt').textContent = `${modeTitle} · ${real ? '暗室光學桌' : '示意圖'}`;

        const wrap = $('pmWrap'), cv = $('pmCanvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth), H = Math.max(300, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        drawOpticalTableBg(ctx, W, H, real);
        const fg = real ? '#e2e8f0' : '#0f172a';

        if (state.mode === 'law') {
            const res = Kit.law(state.thetaInc);
            $('pmC1L').textContent = '入射角 θᵢ'; $('pmC1').textContent = Math.round(res.thetaIncDeg); $('pmC1U').textContent = '°';
            $('pmC2L').textContent = '反射角 θᵣ'; $('pmC2').textContent = Math.round(res.thetaRefDeg); $('pmC2U').textContent = '°';
            $('pmC3L').textContent = '偏轉角'; $('pmC3').textContent = Math.round(180 - 2 * res.thetaIncDeg); $('pmC3U').textContent = '°';
            $('pmC4L').textContent = '光路可逆'; $('pmC4').textContent = state.reversible ? '開啟' : '關閉';
            $('pmC5L').textContent = '模式'; $('pmC5').textContent = '反射定律';
            $('pmC6L').textContent = '法線夾角'; $('pmC6').textContent = '等角';

            const cx = W * 0.5, my = H * 0.68;
            const rLen = Math.min(W * 0.42, H * 0.52);
            const ang = res.thetaIncDeg * Math.PI / 180;

            // Mirror
            ctx.fillStyle = real ? '#64748b' : '#334155';
            ctx.fillRect(cx - W * 0.36, my, W * 0.72, 12);
            ctx.fillStyle = real ? '#38bdf8' : '#0f172a';
            ctx.fillRect(cx - W * 0.36, my, W * 0.72, 3);

            // Normal line
            ctx.save(); ctx.strokeStyle = real ? 'rgba(226,232,240,0.45)' : '#64748b'; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(cx, my - rLen - 18); ctx.lineTo(cx, my); ctx.stroke(); ctx.restore();
            ctx.fillStyle = fg; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('法線 Normal', cx, my - rLen - 26);

            // Protractor arc
            ctx.strokeStyle = real ? 'rgba(148,163,184,0.35)' : '#cbd5e1'; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.arc(cx, my, 64, -Math.PI / 2 - ang, -Math.PI / 2 + ang); ctx.stroke();

            const ix = cx - Math.sin(ang) * rLen, iy = my - Math.cos(ang) * rLen;
            const rx = cx + Math.sin(ang) * rLen, ry = my - Math.cos(ang) * rLen;
            const incCol = real ? '#fb7185' : '#dc2626';
            const refCol = real ? '#38bdf8' : '#0284c7';
            if (state.reversible) {
                drawLaserRay(ctx, rx, ry, cx, my, '#a3e635', 'rgba(163,230,53,0.32)', real, false);
                drawLaserRay(ctx, cx, my, ix, iy, '#a3e635', 'rgba(163,230,53,0.32)', real, false);
                ctx.fillStyle = '#a3e635'; ctx.fillText('← 反向射入沿原路返回', rx * 0.5 + cx * 0.5 + 24, ry * 0.5 + my * 0.5 - 12);
            } else {
                drawLaserRay(ctx, ix, iy, cx, my, incCol, 'rgba(251,113,133,0.32)', real, false);
                drawLaserRay(ctx, cx, my, rx, ry, refCol, 'rgba(56,189,248,0.32)', real, false);
            }
            ctx.fillStyle = incCol; ctx.fillText(`θᵢ = ${Math.round(res.thetaIncDeg)}°`, cx - 64, my - 72);
            ctx.fillStyle = refCol; ctx.fillText(`θᵣ = ${Math.round(res.thetaRefDeg)}°`, cx + 64, my - 72);
        } else if (state.mode === 'single') {
            const img = Kit.planeImage(state.doCm, state.hCm);
            $('pmC1L').textContent = '物距 d₀'; $('pmC1').textContent = img.doCm; $('pmC1U').textContent = 'cm';
            $('pmC2L').textContent = '像距 dᵢ'; $('pmC2').textContent = img.diCm; $('pmC2U').textContent = 'cm';
            $('pmC3L').textContent = '物高 h₀'; $('pmC3').textContent = img.hObj; $('pmC3U').textContent = 'cm';
            $('pmC4L').textContent = '像高 hᵢ'; $('pmC4').textContent = `${img.hImg} cm`;
            $('pmC5L').textContent = '放大率'; $('pmC5').textContent = '1.0×';
            $('pmC6L').textContent = '像性質'; $('pmC6').textContent = '正立虛像';

            const mx = W * 0.5, baseY = H * 0.72;
            const pxPerCm = Math.min((W * 0.36) / 28, (H * 0.42) / 14);
            const ox = mx - img.doCm * pxPerCm, ix = mx + img.diCm * pxPerCm;
            const hPx = img.hObj * pxPerCm;

            // Mirror line
            ctx.fillStyle = real ? '#38bdf8' : '#0f172a'; ctx.fillRect(mx - 2, H * 0.14, 4, baseY - H * 0.14 + 14);
            // Principal axis
            ctx.strokeStyle = real ? 'rgba(148,163,184,0.35)' : '#94a3b8'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(40, baseY); ctx.lineTo(W - 40, baseY); ctx.stroke();

            // Object candle/arrow
            ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(ox, baseY); ctx.lineTo(ox, baseY - hPx); ctx.stroke();
            ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(ox, baseY - hPx - 6, 7, 0, Math.PI * 2); ctx.fill();
            // Virtual image behind mirror
            ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = real ? 'rgba(56,189,248,0.85)' : '#0284c7'; ctx.lineWidth = 3.5;
            ctx.beginPath(); ctx.moveTo(ix, baseY); ctx.lineTo(ix, baseY - hPx); ctx.stroke(); ctx.restore();
            ctx.fillStyle = real ? 'rgba(56,189,248,0.75)' : '#38bdf8'; ctx.beginPath(); ctx.arc(ix, baseY - hPx - 6, 7, 0, Math.PI * 2); ctx.fill();

            // Two sample rays from tip to mirror & eye
            drawLaserRay(ctx, ox, baseY - hPx, mx, baseY - hPx, real ? '#fbbf24' : '#d97706', 'rgba(251,191,36,0.28)', real, false);
            drawLaserRay(ctx, mx, baseY - hPx, ix, baseY - hPx, real ? '#38bdf8' : '#0284c7', '', real, true);
            const hitY = baseY - hPx * 0.45;
            drawLaserRay(ctx, ox, baseY - hPx, mx, hitY, real ? '#fb7185' : '#dc2626', 'rgba(251,113,133,0.25)', real, false);
            drawLaserRay(ctx, mx, hitY, ox - 55, hitY + (hitY - (baseY - hPx)) * 0.65, real ? '#fb7185' : '#dc2626', 'rgba(251,113,133,0.25)', real, false);
            drawLaserRay(ctx, mx, hitY, ix, baseY - hPx, real ? '#38bdf8' : '#0284c7', '', real, true);

            ctx.fillStyle = fg; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(`物 (d₀=${img.doCm}cm)`, ox, baseY + 22);
            ctx.fillText(`虛像 (dᵢ=${img.diCm}cm)`, ix, baseY + 22);
        } else {
            const R = Math.min(W, H) * 0.31;
            const mm = Kit.multiMirrorImages(state.mirrorAngle, R, state.mirrorAngle / 2);
            $('pmC1L').textContent = '雙鏡夾角 θ'; $('pmC1').textContent = state.mirrorAngle; $('pmC1U').textContent = '°';
            $('pmC2L').textContent = '虛像總數 n'; $('pmC2').textContent = mm.count; $('pmC2U').textContent = '個';
            $('pmC3L').textContent = '360° / θ'; $('pmC3').textContent = (360 / state.mirrorAngle).toFixed(2); $('pmC3U').textContent = '';
            $('pmC4L').textContent = '公式整除'; $('pmC4').textContent = mm.exactDiv ? '是' : '近似';
            $('pmC5L').textContent = '物+像總數'; $('pmC5').textContent = String(mm.count + 1);
            $('pmC6L').textContent = '幾何規律'; $('pmC6').textContent = '共同圓';

            const cx = W * 0.5, cy = H * 0.54;
            // Common circle
            ctx.save(); ctx.strokeStyle = real ? 'rgba(148,163,184,0.32)' : '#cbd5e1'; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke(); ctx.restore();

            // Two mirrors from center
            const mLen = R + 42;
            const th = state.mirrorAngle * Math.PI / 180;
            drawLaserRay(ctx, cx, cy, cx + mLen, cy, real ? '#38bdf8' : '#0f172a', 'rgba(56,189,248,0.28)', real, false, true);
            drawLaserRay(ctx, cx, cy, cx + mLen * Math.cos(-th), cy + mLen * Math.sin(-th), real ? '#38bdf8' : '#0f172a', 'rgba(56,189,248,0.28)', real, false, true);

            // Object
            ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(cx + mm.objX, cy - mm.objY, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#0f172a'; ctx.font = '700 10px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('物', cx + mm.objX, cy - mm.objY + 3.5);

            // Virtual images on common circle
            for (const im of mm.images) {
                const px = cx + im.x, py = cy - im.y;
                ctx.fillStyle = real ? 'rgba(56,189,248,0.78)' : '#0284c7';
                ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
                ctx.beginPath(); ctx.arc(px, py, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
            ctx.fillStyle = fg; ctx.font = '700 12px "Noto Sans TC", sans-serif';
            ctx.fillText(`共 ${mm.count} 個虛像落在同一圓周上`, cx, H - 24);
        }
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) {
            if (state.mode === 'law') {
                state.thetaInc += state.dir * dt * 24;
                if (state.thetaInc >= 78) { state.thetaInc = 78; state.dir = -1; }
                if (state.thetaInc <= 4)  { state.thetaInc = 4;  state.dir = 1; }
                $('pmAng').value = state.thetaInc; $('pmAngVal').textContent = Math.round(state.thetaInc);
            } else if (state.mode === 'single') {
                state.doCm += state.dir * dt * 6;
                if (state.doCm >= 28) { state.doCm = 28; state.dir = -1; }
                if (state.doCm <= 6)  { state.doCm = 6;  state.dir = 1; }
                $('pmDo').value = state.doCm; $('pmDoVal').textContent = Math.round(state.doCm);
            } else {
                state.mirrorAngle += state.dir * dt * 18;
                if (state.mirrorAngle >= 120) { state.mirrorAngle = 120; state.dir = -1; }
                if (state.mirrorAngle <= 30)  { state.mirrorAngle = 30;  state.dir = 1; }
                $('pmMulti').value = state.mirrorAngle; $('pmMultiVal').textContent = Math.round(state.mirrorAngle);
            }
        }
        draw();
    }

    cp.querySelectorAll('.pm-g3 button').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.m; state.running = false; syncUI(); }));
    cp.querySelectorAll('.pm-g2 button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('pmAng').addEventListener('input', e => { state.thetaInc = parseFloat(e.target.value); syncUI(); });
    $('pmRevBtn').addEventListener('click', () => { state.reversible = !state.reversible; syncUI(); });
    $('pmDo').addEventListener('input', e => { state.doCm = parseFloat(e.target.value); syncUI(); });
    $('pmH').addEventListener('input', e => { state.hCm = parseFloat(e.target.value); syncUI(); });
    $('pmMulti').addEventListener('input', e => { state.mirrorAngle = parseFloat(e.target.value); syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); });

    syncUI(); draw(); requestAnimationFrame(loop);
})();
