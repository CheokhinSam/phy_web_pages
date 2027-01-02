/**
 * 🌈 彩色視覺（光的三原色與濾光 · 暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.colorVision;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { mode: 'additive', view: 'realistic', r: 1, g: 1, b: 0, filterCol: 'green', running: false };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\begin{aligned} R + G &= Y,\\; G + B = C \\\\ R + B &= M,\\; R+G+B = W \\end{aligned}';
    const FILTERS = { red: [1, 0, 0], green: [0, 1, 0], blue: [0, 0, 1], cyan: [0, 1, 1], yellow: [1, 1, 0] };

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;
    cp.innerHTML = `
      <div class="control-box"><label><span>混色模式</span></label><div class="ob-g2 mode"><button type="button" data-m="additive">加法混色</button><button type="button" data-m="filter">濾光片</button></div></div>
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><label for="cvR"><span>紅光 R</span><span class="val"><span id="cvRVal">100</span>%</span></label><input type="range" id="cvR" min="0" max="1" step="0.05" value="1"></div>
      <div class="control-box"><label for="cvG"><span>綠光 G</span><span class="val"><span id="cvGVal">100</span>%</span></label><input type="range" id="cvG" min="0" max="1" step="0.05" value="1"></div>
      <div class="control-box"><label for="cvB"><span>藍光 B</span><span class="val"><span id="cvBVal">0</span>%</span></label><input type="range" id="cvB" min="0" max="1" step="0.05" value="0"></div>
      <div class="control-box" id="cvFBox"><label for="cvFSel"><span>濾光片顏色</span></label><select id="cvFSel"><option value="red">紅色濾光片</option><option value="green" selected>綠色濾光片</option><option value="blue">藍色濾光片</option><option value="yellow">黃色濾光片</option><option value="cyan">青色濾光片</option></select></div>
      <div class="ob-fm" id="cvFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="cvWrap"><canvas class="ob-canvas" id="cvCv"></canvas><div class="ob-badge" id="cvBd"><span class="dot"></span><span id="cvBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card"><span class="card-label">紅光 R</span><div class="card-num-wrapper"><span class="card-num" id="cvC1">100</span><span class="card-unit">%</span></div></div>
      <div class="data-card"><span class="card-label">綠光 G</span><div class="card-num-wrapper"><span class="card-num" id="cvC2">100</span><span class="card-unit">%</span></div></div>
      <div class="data-card"><span class="card-label">藍光 B</span><div class="card-num-wrapper"><span class="card-num" id="cvC3">0</span><span class="card-unit">%</span></div></div>
      <div class="data-card highlight"><span class="card-label">輸出顏色</span><div class="card-num-wrapper"><span class="card-num" id="cvC4" style="font-size:1.05rem;">黃</span></div></div>
      <div class="data-card"><span class="card-label">模式</span><div class="card-num-wrapper"><span class="card-num" id="cvC5" style="font-size:1rem;">加法混色</span></div></div>
      <div class="data-card"><span class="card-label">濾光片</span><div class="card-num-wrapper"><span class="card-num" id="cvC6" style="font-size:1rem;">無</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === state.mode));
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('cvFBox').classList.toggle('ob-hide', state.mode !== 'filter');
        $('cvR').value = state.r; $('cvRVal').textContent = Math.round(state.r * 100);
        $('cvG').value = state.g; $('cvGVal').textContent = Math.round(state.g * 100);
        $('cvB').value = state.b; $('cvBVal').textContent = Math.round(state.b * 100);
        $('cvFSel').value = state.filterCol;
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('cvFm'), FORMULA, 'R+G=Y, R+G+B=W');
    }

    function draw() {
        const real = state.view === 'realistic';
        const mix = Kit.additive(state.r, state.g, state.b);
        const fArr = FILTERS[state.filterCol];
        const fOut = Kit.filter([state.r, state.g, state.b], fArr);
        $('cvBd').classList.toggle('sch', !real);
        $('cvBdTxt').textContent = `${state.mode === 'additive' ? '光的三原色疊加' : '濾光片透光'} · ${real ? '暗室光學桌' : '示意圖'}`;
        $('cvC1').textContent = Math.round(state.r * 100);
        $('cvC2').textContent = Math.round(state.g * 100);
        $('cvC3').textContent = Math.round(state.b * 100);
        $('cvC4').textContent = state.mode === 'additive' ? mix.name : Kit.additive(...fOut.outRGB).name;
        $('cvC5').textContent = state.mode === 'additive' ? '加法混色' : '濾光減法';
        $('cvC6').textContent = state.mode === 'filter' ? state.filterCol : '無';

        const { ctx, W, H } = OB.fitCanvas($('cvWrap'), $('cvCv'));
        OB.drawBg(ctx, W, H, real);
        const cx = W * 0.5, cy = H * 0.5;
        if (state.mode === 'additive') {
            ctx.save();
            ctx.globalCompositeOperation = real ? 'screen' : 'multiply';
            const rad = Math.min(W, H) * 0.22;
            const spots = [[cx, cy - rad * 0.45, `rgba(${Math.round(state.r * 255)},0,0,1)`], [cx - rad * 0.45, cy + rad * 0.32, `rgba(0,${Math.round(state.g * 255)},0,1)`], [cx + rad * 0.45, cy + rad * 0.32, `rgba(0,0,${Math.round(state.b * 255)},1)`]];
            for (const [sx, sy, col] of spots) {
                ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
            ctx.fillStyle = real ? '#e2e8f0' : '#0f172a'; ctx.font = '700 13px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(`重疊區顏色：${mix.name}`, cx, H - 28);
        } else {
            const fx = W * 0.5, midY = H * 0.5;
            OB.drawRay(ctx, 64, midY, fx, midY, mix.rgb, real, false);
            ctx.fillStyle = `rgba(${fArr[0] * 255},${fArr[1] * 255},${fArr[2] * 255},0.55)`;
            ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2; ctx.fillRect(fx - 10, midY - 105, 20, 210); ctx.strokeRect(fx - 10, midY - 105, 20, 210);
            OB.drawRay(ctx, fx, midY, W - 64, midY, fOut.css, real, false);
            ctx.fillStyle = real ? '#e2e8f0' : '#0f172a'; ctx.font = '700 12.5px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText('入射光 → 濾光片 → 透射光', fx, midY + 132);
        }
    }

    cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.m; syncUI(); draw(); }));
    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); draw(); }));
    ['cvR', 'cvG', 'cvB'].forEach((id, i) => $(id).addEventListener('input', e => { state[['r', 'g', 'b'][i]] = parseFloat(e.target.value); syncUI(); draw(); }));
    $('cvFSel').addEventListener('change', e => { state.filterCol = e.target.value; syncUI(); draw(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); draw(); });
    syncUI(); draw();
})();
