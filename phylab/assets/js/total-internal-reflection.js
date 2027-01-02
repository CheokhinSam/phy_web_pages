/**
 * 💎 全反射、臨界角與光纖（二合一 · 暗室光學桌 ↔ 示意圖雙模式 · lab-shell）
 *
 * 整合：全反射與臨界角 (40) + 光纖導光與全反射稜鏡 (50)
 * 全部物理計算來自 window.OpticsMergesKit.tir。
 */
(function () {
    'use strict';
    const Kit = window.OpticsMergesKit && window.OpticsMergesKit.tir;
    if (!Kit) return;

    const qs = new URLSearchParams(location.search);
    const MODES = ['semicircle', 'fiber', 'prism'];
    const VIEWS = ['realistic', 'schematic'];

    const DEFAULTS = {
        mode: MODES.includes(qs.get('mode')) ? qs.get('mode') : 'semicircle',
        view: VIEWS.includes(qs.get('view')) ? qs.get('view') : 'realistic',
        n1: 1.50,
        n2: 1.00,
        theta1: 35,
        nCore: 1.52,
        nClad: 1.38,
        launchDeg: 22,
        running: false,
        dir: 1,
    };
    const state = Object.assign({}, DEFAULTS);

    const FORMULA = '\\begin{aligned} n_1\\sin\\theta_1 &= n_2\\sin\\theta_2 \\\\ \\sin\\theta_c &= \\frac{n_2}{n_1}\\;(n_1 > n_2) \\end{aligned}';

    const style = document.createElement('style');
    style.textContent = `
      .tr-g3 { display:grid; grid-template-columns:repeat(3,1fr); gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .tr-g2 { display:grid; grid-template-columns:1fr 1fr; gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
      .tr-g3 button,.tr-g2 button { appearance:none; cursor:pointer; border:0; background:transparent; color:#475569; padding:6px 2px; border-radius:4px; font-family:inherit; font-weight:700; font-size:.70rem; white-space:nowrap; }
      .tr-g3 button.on { background:#1e3a5f; color:#fff; }
      .tr-g2 button.on { background:#0f766e; color:#fff; }
      .tr-pri { width:100%; margin-bottom:6px; appearance:none; cursor:pointer; background:#0f766e; color:#fff; border:0; border-radius:4px; padding:9px 12px; font-family:inherit; font-weight:700; font-size:.86rem; }
      .tr-sec { width:100%; appearance:none; cursor:pointer; background:#fff; color:#1e293b; border:1px solid #cbd5e1; border-radius:4px; padding:8px 12px; font-family:inherit; font-weight:600; font-size:.84rem; }
      .tr-fm { background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:7px 4px 10px; margin-top:6px; overflow:hidden; text-align:center; }
      .tr-fm .katex { font-size:.8em !important; }
      .tr-hide { display:none !important; }
      .ls-stage { background:#0b1120 !important; padding:0 !important; }
      .ls-stage .canvas-wrapper { position:relative !important; width:100% !important; height:100% !important; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:hidden !important; }
      #trWrap { position:relative; width:100%; height:100%; min-height:460px; overflow:hidden; }
      #trCanvas { display:block; width:100%; height:100%; }
      .tr-badge { position:absolute; top:10px; left:10px; z-index:4; display:inline-flex; align-items:center; gap:7px; padding:5px 11px; border-radius:999px; background:rgba(255,255,255,.92); border:1px solid rgba(15,23,42,.14); font-size:11.5px; font-weight:700; color:#0f172a; pointer-events:none; }
      .tr-badge .dot { width:8px; height:8px; border-radius:50%; background:#5b35c9; }
      .tr-badge.sch .dot { background:#1e3a5f; }
    `;
    document.head.appendChild(style);

    const cp = document.getElementById('controlPanel');
    const sw = document.querySelector('.ls-stage .canvas-wrapper');
    const cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;

    cp.innerHTML = `
      <div class="control-box"><label><span>實驗模式</span></label>
        <div class="tr-g3"><button type="button" data-m="semicircle">半圓玻璃磚</button><button type="button" data-m="fiber">光纖導光</button><button type="button" data-m="prism">45°稜鏡</button></div>
      </div>
      <div class="control-box"><label><span>顯示風格</span></label>
        <div class="tr-g2"><button type="button" data-view="realistic">暗室光學桌</button><button type="button" data-view="schematic">示意圖</button></div>
      </div>
      <div class="control-box" id="trT1Box"><label for="trT1"><span>入射角 <i>θ</i>₁</span><span class="val"><span id="trT1Val">35</span>°</span></label><input type="range" id="trT1" min="0" max="80" step="0.5" value="35"></div>
      <div class="control-box" id="trN1Box"><label for="trN1"><span>入射介質 <i>n</i>₁</span><span class="val"><span id="trN1Val">1.50</span></span></label><input type="range" id="trN1" min="1.00" max="2.40" step="0.05" value="1.50"></div>
      <div class="control-box" id="trN2Box"><label for="trN2"><span>折射介質 <i>n</i>₂</span><span class="val"><span id="trN2Val">1.00</span></span></label><input type="range" id="trN2" min="1.00" max="2.00" step="0.05" value="1.00"></div>
      <div class="control-box" id="trLBox"><label for="trL"><span>光纖入射角</span><span class="val"><span id="trLVal">22</span>°</span></label><input type="range" id="trL" min="0" max="60" step="1" value="22"></div>
      <div class="control-box" id="trCoreBox"><label for="trCore"><span>內芯 <i>n</i><sub>core</sub></span><span class="val"><span id="trCoreVal">1.52</span></span></label><input type="range" id="trCore" min="1.40" max="1.75" step="0.02" value="1.52"></div>
      <div class="tr-fm" id="trFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="tr-pri">開始</button><button type="button" id="resetBtn" class="tr-sec">重設</button></div>`;
    sw.innerHTML = `<div id="trWrap"><canvas id="trCanvas"></canvas><div class="tr-badge" id="trBadge"><span class="dot"></span><span id="trBadgeTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card highlight"><span class="card-label" id="trC1L">入射角 θ₁</span><div class="card-num-wrapper"><span class="card-num" id="trC1">35.0</span><span class="card-unit" id="trC1U">°</span></div></div>
      <div class="data-card"><span class="card-label" id="trC2L">折射角 θ₂</span><div class="card-num-wrapper"><span class="card-num" id="trC2">59.4</span><span class="card-unit" id="trC2U">°</span></div></div>
      <div class="data-card highlight"><span class="card-label" id="trC3L">臨界角 θc</span><div class="card-num-wrapper"><span class="card-num" id="trC3">41.8</span><span class="card-unit" id="trC3U">°</span></div></div>
      <div class="data-card"><span class="card-label" id="trC4L">反射率 R</span><div class="card-num-wrapper"><span class="card-num" id="trC4">9</span><span class="card-unit" id="trC4U">%</span></div></div>
      <div class="data-card"><span class="card-label" id="trC5L">透射率 T</span><div class="card-num-wrapper"><span class="card-num" id="trC5">91</span><span class="card-unit" id="trC5U">%</span></div></div>
      <div class="data-card highlight"><span class="card-label" id="trC6L">狀態</span><div class="card-num-wrapper"><span class="card-num" id="trC6" style="font-size:1.05rem;">折射+反射</span></div></div>`;

    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.tr-g3 button').forEach(b => b.classList.toggle('on', b.dataset.m === state.mode));
        cp.querySelectorAll('.tr-g2 button').forEach(b => b.classList.toggle('on', b.dataset.view === state.view));
        $('trT1Box').classList.toggle('tr-hide', state.mode !== 'semicircle');
        $('trN1Box').classList.toggle('tr-hide', state.mode === 'fiber');
        $('trN2Box').classList.toggle('tr-hide', state.mode !== 'semicircle');
        $('trLBox').classList.toggle('tr-hide', state.mode !== 'fiber');
        $('trCoreBox').classList.toggle('tr-hide', state.mode !== 'fiber');

        $('trT1').value = state.theta1; $('trT1Val').textContent = state.theta1.toFixed(1);
        $('trN1').value = state.n1; $('trN1Val').textContent = state.n1.toFixed(2);
        $('trN2').value = state.n2; $('trN2Val').textContent = state.n2.toFixed(2);
        $('trL').value = state.launchDeg; $('trLVal').textContent = state.launchDeg;
        $('trCore').value = state.nCore; $('trCoreVal').textContent = state.nCore.toFixed(2);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        $('trFm').innerHTML = (window.katex && window.katex.renderToString) ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : 'sin θc = n₂ / n₁';
    }

    function drawBeam(ctx, x0, y0, x1, y1, col, alpha, real) {
        if (alpha <= 0.01) return;
        ctx.save(); ctx.globalAlpha = Math.max(0.08, Math.min(1, alpha)); ctx.lineCap = 'round';
        if (real) {
            ctx.strokeStyle = col; ctx.lineWidth = 8.5; ctx.globalAlpha = Math.min(0.32, alpha * 0.36);
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
            ctx.globalAlpha = Math.max(0.18, Math.min(1, alpha));
        }
        ctx.strokeStyle = col; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        // Midpoint direction arrowhead on real rays
        if (alpha > 0.05) {
            const dx = x1 - x0, dy = y1 - y0;
            const len = Math.hypot(dx, dy);
            if (len >= 24) {
                const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
                const ang = Math.atan2(dy, dx);
                ctx.translate(mx, my);
                ctx.rotate(ang);
                ctx.fillStyle = col;
                ctx.globalAlpha = Math.max(0.38, Math.min(1, alpha));
                ctx.beginPath();
                ctx.moveTo(7.5, 0);
                ctx.lineTo(-5, -5.4);
                ctx.lineTo(-2.5, 0);
                ctx.lineTo(-5, 5.4);
                ctx.closePath();
                ctx.fill();
            }
        }
        ctx.restore();
    }

    function draw() {
        const real = state.view === 'realistic';
        $('trBadge').classList.toggle('sch', !real);
        const modeTitle = state.mode === 'semicircle' ? '半圓玻璃磚' : state.mode === 'fiber' ? '光纖導光' : '45° 全反射稜鏡';
        $('trBadgeTxt').textContent = `${modeTitle} · ${real ? '暗室光學桌' : '示意圖'}`;

        const wrap = $('trWrap'), cv = $('trCanvas');
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth), H = Math.max(300, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (real) {
            const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 20, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
            bg.addColorStop(0, '#131d33'); bg.addColorStop(1, '#090e1a');
            ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = 'rgba(148,163,184,0.16)';
            for (let x = 28; x < W; x += 38) for (let y = 28; y < H; y += 38) { ctx.beginPath(); ctx.arc(x, y, 1.4, 0, Math.PI * 2); ctx.fill(); }
        } else {
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
            ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = 1;
            for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
            for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
        }

        const fg = real ? '#e2e8f0' : '#0f172a';

        if (state.mode === 'semicircle') {
            const ray = Kit.interfaceRay(state.n1, state.n2, state.theta1);
            $('trC1L').textContent = '入射角 θ₁'; $('trC1').textContent = ray.theta1Deg.toFixed(1); $('trC1U').textContent = '°';
            $('trC2L').textContent = '折射角 θ₂'; $('trC2').textContent = ray.isTIR ? '無' : ray.theta2Deg.toFixed(1); $('trC2U').textContent = ray.isTIR ? '' : '°';
            $('trC3L').textContent = '臨界角 θc'; $('trC3').textContent = ray.thetaCDeg != null ? ray.thetaCDeg.toFixed(1) : '無'; $('trC3U').textContent = ray.thetaCDeg != null ? '°' : '';
            $('trC4L').textContent = '反射率 R'; $('trC4').textContent = Math.round(ray.R * 100); $('trC4U').textContent = '%';
            $('trC5L').textContent = '透射率 T'; $('trC5').textContent = Math.round(ray.T * 100); $('trC5U').textContent = '%';
            $('trC6L').textContent = '狀態'; $('trC6').textContent = ray.isTIR ? '全反射！' : '折射+反射';

            const cx = W * 0.5, cy = H * 0.5, R = Math.min(W, H) * 0.34;
            // Semicircle glass block (lower half = medium n1)
            ctx.fillStyle = real ? 'rgba(56,189,248,0.22)' : 'rgba(14,165,233,0.14)';
            ctx.strokeStyle = real ? '#7dd3fc' : '#0284c7'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI, false); ctx.closePath(); ctx.fill(); ctx.stroke();

            // Normal line
            ctx.save(); ctx.strokeStyle = real ? 'rgba(226,232,240,0.45)' : '#64748b'; ctx.setLineDash([5, 5]);
            ctx.beginPath(); ctx.moveTo(cx, cy - R - 20); ctx.lineTo(cx, cy + R + 20); ctx.stroke(); ctx.restore();

            const t1 = ray.theta1Deg * Math.PI / 180;
            const ix = cx - Math.sin(t1) * (R + 40), iy = cy + Math.cos(t1) * (R + 40);
            const rx = cx + Math.sin(t1) * (R + 40), ry = cy + Math.cos(t1) * (R + 40);
            drawBeam(ctx, ix, iy, cx, cy, real ? '#34d399' : '#0f766e', 1, real);
            drawBeam(ctx, cx, cy, rx, ry, real ? '#fb7185' : '#dc2626', 0.25 + 0.75 * ray.R, real);
            if (!ray.isTIR) {
                const t2 = ray.theta2Deg * Math.PI / 180;
                const tx = cx + Math.sin(t2) * (R + 40), ty = cy - Math.cos(t2) * (R + 40);
                drawBeam(ctx, cx, cy, tx, ty, real ? '#38bdf8' : '#0284c7', 0.25 + 0.75 * ray.T, real);
            }
            ctx.fillStyle = fg; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left';
            ctx.fillText(`n₂ = ${state.n2.toFixed(2)}`, cx + R - 72, cy - 16);
            ctx.fillText(`n₁ = ${state.n1.toFixed(2)}`, cx + R - 72, cy + 28);
        } else if (state.mode === 'fiber') {
            const len = Math.max(260, W - 130);
            const tr = Kit.fiberTrace({ nCore: state.nCore, nClad: state.nClad, launchDeg: state.launchDeg, coreHalfH: 30, length: len });
            $('trC1L').textContent = '光纖入射角'; $('trC1').textContent = state.launchDeg; $('trC1U').textContent = '°';
            $('trC2L').textContent = '最大接受角'; $('trC2').textContent = tr.thetaMaxDeg.toFixed(1); $('trC2U').textContent = '°';
            $('trC3L').textContent = '臨界角 θc'; $('trC3').textContent = tr.thetaCritDeg.toFixed(1); $('trC3U').textContent = '°';
            $('trC4L').textContent = '內壁入射角'; $('trC4').textContent = tr.wallIncDeg.toFixed(1); $('trC4U').textContent = '°';
            $('trC5L').textContent = '全反射次數'; $('trC5').textContent = tr.guided ? tr.bounces : '漏光'; $('trC5U').textContent = '';
            $('trC6L').textContent = '導光狀態'; $('trC6').textContent = tr.guided ? '成功導光' : '發生漏光！';

            const fx = 65, fy = H * 0.5;
            // Cladding sleeve
            ctx.fillStyle = real ? 'rgba(71,85,105,0.45)' : 'rgba(148,163,184,0.28)';
            ctx.fillRect(fx, fy - 62, len, 124);
            // Bright core
            ctx.fillStyle = real ? 'rgba(56,189,248,0.26)' : 'rgba(14,165,233,0.14)';
            ctx.strokeStyle = real ? '#7dd3fc' : '#0284c7'; ctx.lineWidth = 2;
            ctx.fillRect(fx, fy - 30, len, 60); ctx.strokeRect(fx, fy - 30, len, 60);

            // Incoming ray
            const lr = state.launchDeg * Math.PI / 180;
            drawBeam(ctx, fx - 44 * Math.cos(lr), fy + 44 * Math.sin(lr), fx, fy, real ? '#fbbf24' : '#d97706', 1, real);
            // Inside fiber path
            for (let i = 1; i < tr.pts.length; i++) {
                const a = tr.pts[i - 1], b = tr.pts[i];
                const col = (!tr.guided && i === tr.pts.length - 1) ? '#ef4444' : (real ? '#38bdf8' : '#0284c7');
                drawBeam(ctx, fx + a.x, fy + a.y, fx + b.x, fy + b.y, col, 1, real);
            }
            ctx.fillStyle = fg; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'left';
            ctx.fillText(`包覆 n_clad = ${state.nClad.toFixed(2)}`, fx + 12, fy - 42);
            ctx.fillText(`內芯 n_core = ${state.nCore.toFixed(2)}`, fx + 12, fy + 22);
        } else {
            const p45 = Kit.prism45(state.n1);
            $('trC1L').textContent = '斜面入射角'; $('trC1').textContent = '45.0'; $('trC1U').textContent = '°';
            $('trC2L').textContent = '玻璃折射率'; $('trC2').textContent = state.n1.toFixed(2); $('trC2U').textContent = '';
            $('trC3L').textContent = '臨界角 θc'; $('trC3').textContent = p45.thetaC != null ? p45.thetaC.toFixed(1) : '無'; $('trC3U').textContent = p45.thetaC != null ? '°' : '';
            $('trC4L').textContent = '是否全反射'; $('trC4').textContent = p45.isTIR ? '是' : '否'; $('trC4U').textContent = '';
            $('trC5L').textContent = '轉向角度'; $('trC5').textContent = p45.isTIR ? '90°' : '折射透出'; $('trC5U').textContent = '';
            $('trC6L').textContent = '應用'; $('trC6').textContent = '潛望鏡/相機';

            const s = Math.min(W, H) * 0.42;
            const px = W * 0.5 - s * 0.45, py = H * 0.5 + s * 0.45;
            ctx.fillStyle = real ? 'rgba(56,189,248,0.22)' : 'rgba(14,165,233,0.14)';
            ctx.strokeStyle = real ? '#7dd3fc' : '#0284c7'; ctx.lineWidth = 2.2;
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + s, py); ctx.lineTo(px, py - s); ctx.closePath(); ctx.fill(); ctx.stroke();

            const hitY = py - s * 0.5;
            const hitX = px + s * 0.5;
            drawBeam(ctx, px - 90, hitY, hitX, hitY, real ? '#34d399' : '#0f766e', 1, real);
            if (p45.isTIR) {
                drawBeam(ctx, hitX, hitY, hitX, py + 76, real ? '#34d399' : '#0f766e', 1, real);
                ctx.fillStyle = fg; ctx.font = '700 12px "Noto Sans TC", sans-serif';
                ctx.fillText('45° 全反射 → 垂直轉向 90°', hitX + 18, hitY - 12);
            } else {
                drawBeam(ctx, hitX, hitY, hitX + 90, hitY - 30, real ? '#fb7185' : '#dc2626', 0.85, real);
                ctx.fillStyle = '#fb7185'; ctx.font = '700 12px "Noto Sans TC", sans-serif';
                ctx.fillText('θc > 45°（未達全反射，部分折射透出）', hitX + 18, hitY - 12);
            }
        }
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) {
            if (state.mode === 'semicircle') {
                state.theta1 += state.dir * dt * 20;
                if (state.theta1 >= 72) { state.theta1 = 72; state.dir = -1; }
                if (state.theta1 <= 8)  { state.theta1 = 8;  state.dir = 1; }
                $('trT1').value = state.theta1; $('trT1Val').textContent = state.theta1.toFixed(1);
            } else if (state.mode === 'fiber') {
                state.launchDeg += state.dir * dt * 16;
                if (state.launchDeg >= 54) { state.launchDeg = 54; state.dir = -1; }
                if (state.launchDeg <= 4)  { state.launchDeg = 4;  state.dir = 1; }
                $('trL').value = state.launchDeg; $('trLVal').textContent = Math.round(state.launchDeg);
            }
        }
        draw();
    }

    cp.querySelectorAll('.tr-g3 button').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.m; state.running = false; syncUI(); }));
    cp.querySelectorAll('.tr-g2 button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; syncUI(); }));
    $('trT1').addEventListener('input', e => { state.theta1 = parseFloat(e.target.value); syncUI(); });
    $('trN1').addEventListener('input', e => { state.n1 = parseFloat(e.target.value); syncUI(); });
    $('trN2').addEventListener('input', e => { state.n2 = parseFloat(e.target.value); syncUI(); });
    $('trL').addEventListener('input', e => { state.launchDeg = parseFloat(e.target.value); syncUI(); });
    $('trCore').addEventListener('input', e => { state.nCore = parseFloat(e.target.value); syncUI(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); });

    syncUI(); draw(); requestAnimationFrame(loop);
})();
