/**
 * 👁️ 眼睛與視覺（近視、遠視、散光 · 暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.eyeVision;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { defect: 'myopia', corrected: false, view: 'realistic', running: false };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} \\text{近視} &: \\text{凹透鏡} \\\\ \\text{遠視} &: \\text{凸透鏡} \\\\ \\text{散光} &: \\text{柱面鏡} \\end{aligned}';

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;
    cp.innerHTML = `
      <div class="control-box"><label><span>視覺狀態</span></label><div class="ob-g4">
        <button type="button" data-d="normal">正視眼</button><button type="button" data-d="myopia">近視</button>
        <button type="button" data-d="hyperopia">遠視</button><button type="button" data-d="astigmatism">散光</button>
      </div></div>
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><button type="button" id="evFixBtn" class="ob-chip"><span class="box"></span>配戴矯正鏡片</button></div>
      <div class="ob-fm" id="evFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="evWrap"><canvas class="ob-canvas" id="evCv"></canvas><div class="ob-badge" id="evBd"><span class="dot"></span><span id="evBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card highlight"><span class="card-label">狀態</span><div class="card-num-wrapper"><span class="card-num" id="evC1" style="font-size:1.05rem;">近視</span></div></div>
      <div class="data-card"><span class="card-label">矯正鏡片</span><div class="card-num-wrapper"><span class="card-num" id="evC2" style="font-size:1rem;">凹透鏡</span></div></div>
      <div class="data-card highlight"><span class="card-label">焦點位置</span><div class="card-num-wrapper"><span class="card-num" id="evC3">19.5</span><span class="card-unit">mm</span></div></div>
      <div class="data-card"><span class="card-label">視網膜位置</span><div class="card-num-wrapper"><span class="card-num" id="evC4">24.0</span><span class="card-unit">mm</span></div></div>
      <div class="data-card"><span class="card-label">是否清晰</span><div class="card-num-wrapper"><span class="card-num" id="evC5" style="font-size:1rem;">模糊</span></div></div>
      <div class="data-card"><span class="card-label">配戴狀態</span><div class="card-num-wrapper"><span class="card-num" id="evC6" style="font-size:1rem;">未配戴</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g4 button').forEach(b => b.classList.toggle('on', b.dataset.d === state.defect));
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('evFixBtn').classList.toggle('on', state.corrected);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('evFm'), FORMULA, '近視→凹透鏡 / 遠視→凸透鏡');
    }

    function draw() {
        const st = Kit.state({ defect: state.defect, corrected: state.corrected });
        const real = state.view === 'realistic';
        $('evBd').classList.toggle('sch', !real);
        $('evBdTxt').textContent = `${st.label} · ${real ? '暗室光學桌' : '示意圖'}`;
        $('evC1').textContent = state.defect === 'normal' ? '正視眼' : state.defect === 'myopia' ? '近視' : state.defect === 'hyperopia' ? '遠視' : '散光';
        $('evC2').textContent = st.lensName;
        $('evC3').textContent = st.focusMm.toFixed(1);
        $('evC4').textContent = st.retinaMm.toFixed(1);
        $('evC5').textContent = Math.abs(st.focusMm - st.retinaMm) < 0.2 ? '清晰' : '模糊';
        $('evC6').textContent = state.corrected ? '已矯正' : '未配戴';

        const { ctx, W, H } = OB.fitCanvas($('evWrap'), $('evCv'));
        OB.drawBg(ctx, W, H, real);
        const midY = H * 0.52, eyeCx = W * 0.58, rx = 112, ry = 88;
        const lensX = eyeCx - rx + 26, retinaX = eyeCx + rx, focusX = lensX + (st.focusMm / 24) * (retinaX - lensX);

        // Eyeball outline
        ctx.fillStyle = real ? 'rgba(226,232,240,0.08)' : 'rgba(226,232,240,0.45)';
        ctx.strokeStyle = real ? '#94a3b8' : '#334155'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(eyeCx, midY, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Retina highlight
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.ellipse(eyeCx, midY, rx, ry, 0, -0.58, 0.58); ctx.stroke();
        // Crystalline lens
        ctx.fillStyle = 'rgba(56,189,248,0.34)'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(lensX, midY, 12, 46, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        // Optional corrective lens in front of eye
        if (state.corrected && state.defect !== 'normal') {
            ctx.fillStyle = 'rgba(167,139,250,0.28)'; ctx.strokeStyle = '#a78bfa'; ctx.lineWidth = 2;
            ctx.fillRect(lensX - 78, midY - 56, 10, 112); ctx.strokeRect(lensX - 78, midY - 56, 10, 112);
        }

        // Two incoming parallel rays converging at focusX
        for (const dy of [-34, 34]) {
            OB.drawRay(ctx, 48, midY + dy, lensX, midY + dy, real ? '#fbbf24' : '#d97706', real, false);
            OB.drawRay(ctx, lensX, midY + dy, focusX, midY, real ? '#38bdf8' : '#0284c7', real, false);
        }
        ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(focusX, midY, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = real ? '#e2e8f0' : '#0f172a'; ctx.font = '700 12px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('視網膜', retinaX + 34, midY + 4);
        ctx.fillText('焦點', focusX, midY + 22);
    }

    cp.querySelectorAll('.ob-g4 button').forEach(b => b.addEventListener('click', () => { state.defect = b.dataset.d; syncUI(); draw(); }));
    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); draw(); }));
    $('evFixBtn').addEventListener('click', () => { state.corrected = !state.corrected; syncUI(); draw(); });
    $('startBtn').addEventListener('click', () => { state.corrected = !state.corrected; syncUI(); draw(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); draw(); });
    syncUI(); draw();
})();
