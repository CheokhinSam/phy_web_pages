/**
 * 🔺 稜鏡折射、最小偏向角與色散（暗室光學桌 ↔ 示意圖 · lab-shell）
 */
(function () {
    'use strict';
    const Kit = window.OpticsUpgradeKit && window.OpticsUpgradeKit.prism;
    const OB = window.OpticalBench;
    if (!Kit || !OB) return;
    OB.injectStyles();

    const DEFAULTS = { mode: 'white', view: 'realistic', i1: 48, n: 1.50, running: false, dir: 1 };
    const state = Object.assign({}, DEFAULTS);
    const FORMULA = '\\delta = i_1 + i_2 - A';

    const cp = document.getElementById('controlPanel'), sw = document.querySelector('.ls-stage .canvas-wrapper'), cg = document.getElementById('dataCardsGrid');
    if (!cp || !sw || !cg) return;
    cp.innerHTML = `
      <div class="control-box"><label><span>光源模式</span></label><div class="ob-g2 mode"><button type="button" data-m="white">白光七色色散</button><button type="button" data-m="mono">單色光</button></div></div>
      <div class="control-box"><label><span>顯示風格</span></label><div class="ob-g2 view"><button type="button" data-v="realistic">暗室光學桌</button><button type="button" data-v="schematic">示意圖</button></div></div>
      <div class="control-box"><label for="prI"><span>入射角 <i>i</i>₁</span><span class="val"><span id="prIVal">48</span>°</span></label><input type="range" id="prI" min="25" max="75" step="1" value="48"></div>
      <div class="control-box"><label for="prN"><span>基準折射率 <i>n</i></span><span class="val"><span id="prNVal">1.50</span></span></label><input type="range" id="prN" min="1.35" max="1.75" step="0.02" value="1.50"></div>
      <div class="ob-fm" id="prFm"></div>
      <div class="control-box" style="margin-top:8px;"><button type="button" id="startBtn" class="ob-pri">開始</button><button type="button" id="resetBtn" class="ob-sec">重設</button></div>`;
    sw.innerHTML = `<div class="ob-wrap" id="prWrap"><canvas class="ob-canvas" id="prCv"></canvas><div class="ob-badge" id="prBd"><span class="dot"></span><span id="prBdTxt"></span></div></div>`;
    cg.innerHTML = `
      <div class="data-card highlight"><span class="card-label">入射角 i₁</span><div class="card-num-wrapper"><span class="card-num" id="prC1">48</span><span class="card-unit">°</span></div></div>
      <div class="data-card"><span class="card-label">出射角 i₂</span><div class="card-num-wrapper"><span class="card-num" id="prC2">49.2</span><span class="card-unit">°</span></div></div>
      <div class="data-card highlight"><span class="card-label">偏向角 δ</span><div class="card-num-wrapper"><span class="card-num" id="prC3">37.2</span><span class="card-unit">°</span></div></div>
      <div class="data-card"><span class="card-label">最小偏向角</span><div class="card-num-wrapper"><span class="card-num" id="prC4">37.2</span><span class="card-unit">°</span></div></div>
      <div class="data-card"><span class="card-label">頂角 A</span><div class="card-num-wrapper"><span class="card-num" id="prC5">60</span><span class="card-unit">°</span></div></div>
      <div class="data-card"><span class="card-label">折射率 n</span><div class="card-num-wrapper"><span class="card-num" id="prC6">1.50</span></div></div>`;
    const $ = id => document.getElementById(id);

    function syncUI() {
        cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.classList.toggle('on', b.dataset.m === state.mode));
        cp.querySelectorAll('.ob-g2.view button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
        $('prI').value = state.i1; $('prIVal').textContent = Math.round(state.i1);
        $('prN').value = state.n; $('prNVal').textContent = state.n.toFixed(2);
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        OB.renderFormula($('prFm'), FORMULA, 'δ = i₁ + i₂ − A');
    }

    function draw() {
        const res = Kit.trace({ apexDeg: 60, n: state.n, i1Deg: state.i1 });
        const real = state.view === 'realistic';
        $('prBd').classList.toggle('sch', !real);
        $('prBdTxt').textContent = `${state.mode === 'white' ? '白光七色色散' : '單色光'} · ${real ? '暗室光學桌' : '示意圖'}`;
        $('prC1').textContent = Math.round(state.i1);
        $('prC2').textContent = res.isTIR ? '全反射' : res.i2Deg.toFixed(1);
        $('prC3').textContent = res.isTIR ? '—' : res.devDeg.toFixed(1);
        $('prC4').textContent = res.minDevDeg.toFixed(1);
        $('prC6').textContent = state.n.toFixed(2);

        const { ctx, W, H } = OB.fitCanvas($('prWrap'), $('prCv'));
        OB.drawBg(ctx, W, H, real);
        const cx = W * 0.46, cy = H * 0.56, side = Math.min(W, H) * 0.40;
        const hTri = side * Math.sqrt(3) / 2;
        const top = { x: cx, y: cy - hTri * 0.62 };
        const left = { x: cx - side / 2, y: cy + hTri * 0.38 };
        const right = { x: cx + side / 2, y: cy + hTri * 0.38 };

        ctx.fillStyle = real ? 'rgba(186,230,253,0.16)' : 'rgba(14,165,233,0.12)';
        ctx.strokeStyle = real ? '#bae6fd' : '#0284c7'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(right.x, right.y); ctx.lineTo(left.x, left.y); ctx.closePath(); ctx.fill(); ctx.stroke();

        // Hit point on left face
        const hx = (top.x + left.x) * 0.5 - side * 0.03, hy = (top.y + left.y) * 0.5 + hTri * 0.04;
        const inAng = (state.i1 - 30) * Math.PI / 180;
        OB.drawRay(ctx, hx - Math.cos(inAng) * 200, hy + Math.sin(inAng) * 200, hx, hy, real ? '#ffffff' : '#334155', real, false);

        const colors = state.mode === 'white' ? Kit.SPECTRUM : [{ name: '綠', color: '#34d399', dn: 0 }];
        colors.forEach((sp, idx) => {
            const tr = Kit.trace({ apexDeg: 60, n: state.n + sp.dn, i1Deg: state.i1 });
            const ex = (top.x + right.x) * 0.5 + idx * 1.5, ey = hy + 6 + idx * 5.2;
            OB.drawRay(ctx, hx, hy, ex, ey, sp.color, real, false, true);
            if (!tr.isTIR) {
                const outAng = (tr.devDeg - 26) * Math.PI / 180;
                OB.drawRay(ctx, ex, ey, ex + Math.cos(outAng) * 240, ey + Math.sin(outAng) * 240, sp.color, real, false);
            }
        });
    }

    let last = 0;
    function loop(ts) {
        requestAnimationFrame(loop);
        const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
        if (state.running && dt > 0) {
            state.i1 += state.dir * dt * 16;
            if (state.i1 >= 74) { state.i1 = 74; state.dir = -1; }
            if (state.i1 <= 26) { state.i1 = 26; state.dir = 1; }
            $('prI').value = state.i1; $('prIVal').textContent = Math.round(state.i1);
        }
        draw();
    }

    cp.querySelectorAll('.ob-g2.mode button').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.m; state.running = false; syncUI(); }));
    cp.querySelectorAll('.ob-g2.view button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.v; syncUI(); }));
    ['prI', 'prN'].forEach((id, i) => $(id).addEventListener('input', e => { state[['i1', 'n'][i]] = parseFloat(e.target.value); syncUI(); }));
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => { Object.assign(state, DEFAULTS, { running: false }); syncUI(); });
    syncUI(); draw(); requestAnimationFrame(loop);
})();
