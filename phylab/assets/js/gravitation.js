/**
 * 🌌 萬有引力定律 — 3D 重力勢阱與雙天體工作室（Three.js PBR · 無 p5）
 *
 * 純物理全部由 `GravitationKit` 單一真相驅動：
 *   - 即時變形的 3D 重力勢阱曲面網格（質量越大、凹陷越深）
 *   - 嚴格等大反向的 3D 紅色引力箭頭 F₁₂, F₂₁ ＋ 不等長青色加速度箭頭 a₁, a₂
 *   - 暗色示波窗切換 F–r 平方反比曲線與 a₁ vs a₂ 對比條
 */
(function () {
    'use strict';

    const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
    const Gk = window.GravitationKit;
    if (!Gk) return;

    const qs = new URLSearchParams(location.search);
    const STILL = qs.get('still') === '1';

    const LMT = Gk.LIMITS;
    const state = {
        chart: 'fr',
        running: false,
        pullFrac: 0,
        m1: LMT.m1.def,
        m2: LMT.m2.def,
        r: LMT.r.def,
    };

    const FORMULA = '\\begin{aligned} F &= G\\frac{M_1 M_2}{r^2} \\\\ \\frac{a_2}{a_1} &= \\frac{M_1}{M_2} \\end{aligned}';

    function curSol() {
        const effR = Math.max(Gk.bodyRadius(state.m1) + Gk.bodyRadius(state.m2) + 0.8, state.r * (1 - state.pullFrac * 0.45));
        return Gk.solve({ m1: state.m1, m2: state.m2, r: effR });
    }

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .gv-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; }
      .gv-btn-pri:hover { background: #115e59; }
      .gv-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #fff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; }
      .gv-cam-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
      .gv-cam-row button { appearance: none; cursor: pointer; background: #fff; color: #1e3a5f; border: 1px solid #94a3b8; border-radius: 4px; padding: 6px 8px; font-size: 0.76rem; font-weight: 700; font-family: inherit; }
      .gv-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 6px; margin-top: 10px; overflow-x: auto; text-align: center; }

      .ls-stage { background: #05070e !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; background: #05070e !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; }
      #gvStage { position: relative; width: 100%; height: 100%; min-height: 360px; overflow: hidden; cursor: grab; touch-action: none; background: #05070e; }
      #gvStage:active { cursor: grabbing; }
      #gv3d { display: block; width: 100% !important; height: 100% !important; outline: none; }

      .gv-tag { position: absolute; z-index: 3; left: 0; top: 0; display: flex; align-items: center; gap: 6px; padding: 4px 8px 4px 7px; border-radius: 6px; background: rgba(8, 12, 24, 0.78); border: 1px solid rgba(255, 245, 230, 0.18); backdrop-filter: blur(8px); font-family: "IBM Plex Mono", monospace; font-size: 10.5px; color: #f4efe6; white-space: nowrap; pointer-events: none; opacity: 0; transition: opacity .22s; will-change: transform; }
      .gv-tag.show { opacity: 1; }
      .gv-tag .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--c, #fbbf24); box-shadow: 0 0 8px var(--c, #fbbf24); flex-shrink: 0; }
      .gv-tag b { font-family: "Noto Sans TC", sans-serif; font-weight: 700; font-size: 11px; }
      .gv-hint { position: absolute; left: 14px; bottom: 12px; z-index: 3; padding: 4px 10px; border-radius: 999px; background: rgba(8, 12, 24, 0.65); border: 1px solid rgba(255,255,255,0.14); color: rgba(244,239,230,0.78); font-size: 11px; pointer-events: none; }
      .gv-loading { position: absolute; inset: 0; z-index: 5; display: flex; align-items: center; justify-content: center; background: #05070e; color: rgba(244,239,230,0.72); font-family: "IBM Plex Mono", monospace; font-size: 12px; transition: opacity .4s; }
      .gv-loading.done { opacity: 0; pointer-events: none; }

      .gv-diag-bar { display: flex; align-items: center; gap: 12px; padding: 8px 12px; background: #0b1018; border-bottom: 1px solid #1e293b; color: #e2e8f0; }
      .gv-diag-wrap { position: relative; flex: 0 0 296px; }
      #diagCanvas { display: block; width: 296px; height: 108px; border-radius: 5px; background: #05070b; border: 1px solid #1e293b; }
      .gv-diag-tabs { position: absolute; right: 6px; top: 5px; display: flex; gap: 3px; z-index: 2; }
      .gv-diag-tabs button { appearance: none; cursor: pointer; border: 1px solid #334155; background: rgba(15,23,42,0.85); color: #94a3b8; font-size: 10px; padding: 1px 6px; border-radius: 3px; font-weight: 700; font-family: "IBM Plex Mono", monospace; }
      .gv-diag-tabs button.on { background: #1e3a5f; color: #fff; border-color: #38bdf8; }
      .gv-status-note { flex: 1; font-size: 0.8rem; line-height: 1.5; color: #cbd5e1; }
      .gv-status-note b { color: #f8fafc; }
      .gv-badge { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 0.7rem; font-weight: 700; margin-right: 6px; background: rgba(248,113,113,0.16); color: #f87171; border: 1px solid rgba(248,113,113,0.38); }
      @media (max-width: 900px) { .gv-diag-bar { flex-direction: column; align-items: stretch; } .gv-diag-wrap { flex: none; width: 100%; } #diagCanvas { width: 100%; height: 112px; } .ls-stage .canvas-wrapper { height: 390px !important; } }
    `;
    document.head.appendChild(styleEl);

    const ctrlPanel = document.getElementById('controlPanel');
    const stageWrapper = document.querySelector('.ls-stage .canvas-wrapper');
    const resultsAside = document.getElementById('lsResults');
    const cardsGrid = document.getElementById('dataCardsGrid');
    if (!ctrlPanel || !stageWrapper || !cardsGrid) return;

    ctrlPanel.innerHTML = `
      <div class="control-box">
        <label for="m1Slider"><span>天體 1 質量 <i>M</i>₁</span><span class="val"><span id="m1Val">${state.m1.toFixed(1)}</span> ×10²⁴ kg</span></label>
        <input type="range" id="m1Slider" min="${LMT.m1.min}" max="${LMT.m1.max}" step="${LMT.m1.step}" value="${state.m1}">
      </div>
      <div class="control-box">
        <label for="m2Slider"><span>天體 2 質量 <i>M</i>₂</span><span class="val"><span id="m2Val">${state.m2.toFixed(1)}</span> ×10²⁴ kg</span></label>
        <input type="range" id="m2Slider" min="${LMT.m2.min}" max="${LMT.m2.max}" step="${LMT.m2.step}" value="${state.m2}">
      </div>
      <div class="control-box">
        <label for="rSlider"><span>中心距 <i>r</i></span><span class="val"><span id="rVal">${state.r.toFixed(1)}</span> ×10⁷ m</span></label>
        <input type="range" id="rSlider" min="${LMT.r.min}" max="${LMT.r.max}" step="${LMT.r.step}" value="${state.r}">
      </div>
      <div class="gv-formula" id="gvFormula"></div>
      <div class="control-box" style="margin-top:10px;">
        <button type="button" id="startBtn" class="gv-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="gv-btn-sec">重設</button>
        <div class="gv-cam-row">
          <button type="button" id="camHomeBtn">斜視全景</button>
          <button type="button" id="camTopBtn">正上方俯視</button>
        </div>
      </div>
    `;

    stageWrapper.innerHTML = `
      <div id="gvStage">
        <canvas id="gv3d"></canvas>
        <div class="gv-tag" id="tagM1" style="--c:#38bdf8;"><span class="dot"></span><b>M₁</b><span id="tagM1Txt"></span></div>
        <div class="gv-tag" id="tagM2" style="--c:#f59e0b;"><span class="dot"></span><b>M₂</b><span id="tagM2Txt"></span></div>
        <div class="gv-tag" id="tagCM" style="--c:#fbbf24;"><span class="dot"></span><b>質心 CM</b><span></span></div>
        <div class="gv-hint">拖曳旋轉 3D 勢阱視角 · 滾輪縮放</div>
        <div class="gv-loading" id="gvLoading">正在建構重力勢阱…</div>
      </div>
    `;

    cardsGrid.innerHTML = `
      <div class="data-card highlight"><span class="card-label">萬有引力 <i>F</i></span><div class="card-num-wrapper"><span class="card-num" id="cardF">0.00</span><span class="card-unit">×10²⁰ N</span></div></div>
      <div class="data-card highlight"><span class="card-label">距離加倍時 <i>F</i>(2<i>r</i>)</span><div class="card-num-wrapper"><span class="card-num" id="cardF2">0.00</span><span class="card-unit">×10²⁰ N</span></div></div>
      <div class="data-card"><span class="card-label">加速度 <i>a</i>₁</span><div class="card-num-wrapper"><span class="card-num" id="cardA1">0.000</span><span class="card-unit">m/s²</span></div></div>
      <div class="data-card"><span class="card-label">加速度 <i>a</i>₂</span><div class="card-num-wrapper"><span class="card-num" id="cardA2">0.000</span><span class="card-unit">m/s²</span></div></div>
      <div class="data-card"><span class="card-label">加速度比 <i>a</i>₂/<i>a</i>₁</span><div class="card-num-wrapper"><span class="card-num" id="cardRat">0.00</span><span class="card-unit">×</span></div></div>
      <div class="data-card"><span class="card-label">中心距 <i>r</i></span><div class="card-num-wrapper"><span class="card-num" id="cardR">0.0</span><span class="card-unit">×10⁷ m</span></div></div>
    `;

    if (resultsAside) {
        const bar = document.createElement('div');
        bar.className = 'gv-diag-bar';
        bar.innerHTML = `
          <div class="gv-diag-wrap">
            <div class="gv-diag-tabs">
              <button type="button" id="tabFR" class="on">F–r</button>
              <button type="button" id="tabAcc">a₁ vs a₂</button>
            </div>
            <canvas id="diagCanvas" width="592" height="216"></canvas>
          </div>
          <div class="gv-status-note" id="statusNote"></div>
        `;
        resultsAside.appendChild(bar);
    }

    const $ = (id) => document.getElementById(id);

    function syncUI() {
        $('m1Slider').value = state.m1; $('m1Val').textContent = state.m1.toFixed(1);
        $('m2Slider').value = state.m2; $('m2Val').textContent = state.m2.toFixed(1);
        $('rSlider').value = state.r; $('rVal').textContent = state.r.toFixed(1);
        $('tabFR').classList.toggle('on', state.chart === 'fr');
        $('tabAcc').classList.toggle('on', state.chart === 'acc');
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        const el = $('gvFormula');
        if (el) el.innerHTML = (window.katex && window.katex.renderToString) ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : 'F = GM₁M₂/r²';
    }

    function updateCardsAndDiag() {
        const s = curSol();
        $('cardF').textContent = s.fScaled.toFixed(2);
        $('cardF2').textContent = s.fDoubleRScaled.toFixed(2);
        $('cardA1').textContent = s.a1.toFixed(3);
        $('cardA2').textContent = s.a2.toFixed(3);
        $('cardRat').textContent = s.accelRatio.toFixed(2);
        $('cardR').textContent = s.r.toFixed(1);

        $('statusNote').innerHTML = `<span class="gv-badge">等大反向</span>兩天體承受相同的紅箭頭引力 <b>${s.fScaled.toFixed(2)}×10²⁰ N</b>，但加速度比 <b>a₂/a₁ = ${s.accelRatio.toFixed(2)}</b>（輕的加速快）。若距離加倍，引力縮小為 <b>1/4</b>。`;
        drawDiag(s);
    }

    function drawDiag(s) {
        const c = $('diagCanvas'); if (!c) return;
        const ctx = c.getContext('2d'), W = c.width, H = c.height;
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#05070b'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(148,163,184,0.12)'; ctx.lineWidth = 1;
        for (let x = 46; x < W; x += 68) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 32; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

        if (state.chart === 'fr') {
            const padL = 46, padR = 18, padT = 30, padB = 22;
            const pw = W - padL - padR, ph = H - padT - padB;
            const pts = Gk.frCurve(state, 60);
            const yMax = Math.max(4, Math.ceil(Math.max.apply(null, pts.map(p => p.y)) * 1.1));
            const X = (rv) => padL + ((rv - 4) / 12) * pw;
            const Y = (fv) => H - padB - (fv / yMax) * ph;
            ctx.strokeStyle = 'rgba(148,163,184,0.45)'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB); ctx.stroke();
            ctx.strokeStyle = '#f87171'; ctx.lineWidth = 3;
            ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))); ctx.stroke();
            ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(X(Math.max(4, Math.min(16, s.r))), Y(Math.min(yMax, s.fScaled)), 6.5, 0, Math.PI * 2); ctx.fill();
            ctx.font = 'bold 18px "IBM Plex Mono", monospace'; ctx.fillStyle = '#cbd5e1';
            ctx.fillText('F–r  平方反比 (∝ 1/r²)', 14, 21);
        } else {
            const maxA = Math.max(0.01, s.a1, s.a2);
            const barMax = W - 180;
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(100, 66, (s.a1 / maxA) * barMax, 34);
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(100, 128, (s.a2 / maxA) * barMax, 34);
            ctx.font = 'bold 20px "IBM Plex Mono", monospace'; ctx.fillStyle = '#e2e8f0';
            ctx.fillText('a₁', 46, 90); ctx.fillText(`${s.a1.toFixed(3)}`, 110 + (s.a1 / maxA) * barMax, 90);
            ctx.fillText('a₂', 46, 152); ctx.fillText(`${s.a2.toFixed(3)}`, 110 + (s.a2 / maxA) * barMax, 152);
            ctx.font = 'bold 18px "IBM Plex Mono", monospace'; ctx.fillStyle = '#cbd5e1';
            ctx.fillText('加速度對比 (m/s²)', 14, 24);
        }
    }

    // Three.js 3D 場景
    let THREE = null, renderer, scene, camera, stageEl;
    let camYaw = 0.28, camPitch = 0.56, camDist = 18.5;
    let targetYaw = 0.28, targetPitch = 0.56, targetDist = 18.5;
    let isDragging = false, lastPX = 0, lastPY = 0;

    let wellGeo, wellMesh, m1Mesh, m2Mesh, cmMarker, f1Arrow, f2Arrow, a1Arrow, a2Arrow, distLine;

    function create3DArrow(color) {
        const g = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45 });
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 14), mat);
        shaft.rotation.z = -Math.PI / 2; shaft.position.x = 0.5;
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 16), mat);
        head.rotation.z = -Math.PI / 2; head.position.x = 1.05;
        g.add(shaft, head); g.userData = { shaft, head };
        return g;
    }

    function set3DArrow(arr, x, y, z, dirX, lenRaw) {
        const len = Math.max(0, Math.min(3.6, lenRaw));
        if (len < 0.22) { arr.visible = false; return; }
        arr.visible = true; arr.position.set(x, y, z);
        arr.rotation.y = dirX >= 0 ? 0 : Math.PI;
        const sl = Math.max(0.08, len - 0.3);
        arr.userData.shaft.scale.set(1, sl, 1); arr.userData.shaft.position.x = sl / 2;
        arr.userData.head.position.x = sl + 0.15;
    }

    function buildScene() {
        stageEl = $('gvStage');
        const canvas = $('gv3d');
        const r = stageEl.getBoundingClientRect();
        const w = Math.max(1, r.width), h = Math.max(1, r.height);

        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: STILL });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x05070e);
        camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 150);

        scene.add(new THREE.HemisphereLight(0xfef3c7, 0x1e293b, 0.85));
        const key = new THREE.DirectionalLight(0xfff7ed, 2.0);
        key.position.set(6, 12, 10); scene.add(key);

        // 星空
        const starGeo = new THREE.BufferGeometry();
        const starPos = new Float32Array(280 * 3);
        for (let i = 0; i < 280; i++) {
            const rad = 26 + Math.random() * 40;
            const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
            starPos[i * 3] = rad * Math.sin(ph) * Math.cos(th);
            starPos[i * 3 + 1] = rad * Math.cos(ph);
            starPos[i * 3 + 2] = rad * Math.sin(ph) * Math.sin(th);
        }
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
        scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.16, transparent: true, opacity: 0.65 })));

        // 3D 重力勢阱線框曲面
        wellGeo = new THREE.PlaneGeometry(24, 14, 60, 36);
        wellGeo.rotateX(-Math.PI / 2);
        wellMesh = new THREE.Mesh(
            wellGeo,
            new THREE.MeshBasicMaterial({ color: 0x6366f1, wireframe: true, transparent: true, opacity: 0.42 })
        );
        scene.add(wellMesh);

        m1Mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.3, metalness: 0.45 }));
        m2Mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.32, metalness: 0.45 }));
        cmMarker = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
        distLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x94a3b8 }));
        scene.add(m1Mesh, m2Mesh, cmMarker, distLine);

        f1Arrow = create3DArrow(0xef4444);
        f2Arrow = create3DArrow(0xef4444);
        a1Arrow = create3DArrow(0x38bdf8);
        a2Arrow = create3DArrow(0x38bdf8);
        scene.add(f1Arrow, f2Arrow, a1Arrow, a2Arrow);

        canvas.addEventListener('pointerdown', (e) => { isDragging = true; lastPX = e.clientX; lastPY = e.clientY; canvas.setPointerCapture(e.pointerId); });
        canvas.addEventListener('pointermove', (e) => {
            if (!isDragging) return;
            targetYaw -= (e.clientX - lastPX) * 0.006;
            targetPitch = Math.max(0.18, Math.min(1.48, targetPitch + (e.clientY - lastPY) * 0.006));
            lastPX = e.clientX; lastPY = e.clientY;
        });
        const stop = (e) => { isDragging = false; try { canvas.releasePointerCapture(e.pointerId); } catch (_) {} };
        canvas.addEventListener('pointerup', stop); canvas.addEventListener('pointercancel', stop);
        canvas.addEventListener('wheel', (e) => { e.preventDefault(); targetDist = Math.max(9, Math.min(30, targetDist + e.deltaY * 0.012)); }, { passive: false });
        window.addEventListener('resize', () => {
            const rr = stageEl.getBoundingClientRect();
            const ww = Math.max(1, rr.width), hh = Math.max(1, rr.height);
            camera.aspect = ww / hh; camera.updateProjectionMatrix(); renderer.setSize(ww, hh, false);
        });
        $('gvLoading').classList.add('done');
    }

    function projectTag(el, wx, wy, wz, text, show) {
        if (!el || !camera || !stageEl) return;
        if (!show) { el.classList.remove('show'); return; }
        const v = new THREE.Vector3(wx, wy, wz).project(camera);
        if (v.z > 1 || v.z < -1) { el.classList.remove('show'); return; }
        const r = stageEl.getBoundingClientRect();
        const sx = Math.max(54, Math.min(r.width - 54, (v.x * 0.5 + 0.5) * r.width));
        const sy = Math.max(24, Math.min(r.height - 46, (-v.y * 0.5 + 0.5) * r.height));
        el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
        if (text !== undefined) { const sp = el.querySelector('span:last-child'); if (sp) sp.textContent = text; }
        el.classList.add('show');
    }

    function update3D() {
        if (!THREE || !scene) return;
        const s = curSol();

        // 更新勢阱曲面
        const pos = wellGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i), z = pos.getZ(i);
            pos.setY(i, Gk.potentialWellZ(x, z, s.x1, s.x2, s.m1, s.m2));
        }
        pos.needsUpdate = true;

        m1Mesh.scale.setScalar(s.rad1);
        m2Mesh.scale.setScalar(s.rad2);
        m1Mesh.position.set(s.x1, s.rad1 * 0.55, 0);
        m2Mesh.position.set(s.x2, s.rad2 * 0.55, 0);
        cmMarker.position.set(s.xCm, 0.25, 0);
        distLine.geometry.setFromPoints([new THREE.Vector3(s.x1, 0.1, 0), new THREE.Vector3(s.x2, 0.1, 0)]);

        // 等大反向引力紅箭頭（嚴格相等）
        const fLen = Math.max(0.5, Math.min(3.2, s.fScaled * 0.12));
        set3DArrow(f1Arrow, s.x1 + s.rad1 + 0.1, 0.65, 0, 1, fLen);
        set3DArrow(f2Arrow, s.x2 - s.rad2 - 0.1, 0.65, 0, -1, fLen);

        // 不等長加速度青箭頭（嚴格反映 a₁ / a₂ = M₂ / M₁ 比例）
        const aMax = Math.max(1e-6, s.a1, s.a2);
        const aScale = 3.2 / aMax;
        set3DArrow(a1Arrow, s.x1, s.rad1 * 1.7 + 0.35, 0, 1, s.a1 * aScale);
        set3DArrow(a2Arrow, s.x2, s.rad2 * 1.7 + 0.35, 0, -1, s.a2 * aScale);

        projectTag($('tagM1'), s.x1, s.rad1 * 1.8 + 0.95, 0, `${s.m1.toFixed(1)}×10²⁴kg`, true);
        projectTag($('tagM2'), s.x2, s.rad2 * 1.8 + 0.95, 0, `${s.m2.toFixed(1)}×10²⁴kg`, true);
        projectTag($('tagCM'), s.xCm, 0.65, 0, '', true);
    }

    let lastTS = 0;
    function animate(ts) {
        requestAnimationFrame(animate);
        const dt = lastTS ? Math.min(0.05, (ts - lastTS) / 1000) : 0; lastTS = ts;
        if (state.running && dt > 0) {
            state.pullFrac += dt * 0.38;
            if (state.pullFrac > 1) state.pullFrac = 0;
        }
        camYaw += (targetYaw - camYaw) * 0.12;
        camPitch += (targetPitch - camPitch) * 0.12;
        camDist += (targetDist - camDist) * 0.12;
        const r = Math.cos(camPitch) * camDist;
        camera.position.set(Math.sin(camYaw) * r, Math.sin(camPitch) * camDist, Math.cos(camYaw) * r);
        camera.lookAt(0, -0.5, 0);
        update3D();
        updateCardsAndDiag();
        if (renderer && scene && camera) renderer.render(scene, camera);
    }

    $('m1Slider').addEventListener('input', (e) => { state.m1 = parseFloat(e.target.value); state.pullFrac = 0; syncUI(); updateCardsAndDiag(); });
    $('m2Slider').addEventListener('input', (e) => { state.m2 = parseFloat(e.target.value); state.pullFrac = 0; syncUI(); updateCardsAndDiag(); });
    $('rSlider').addEventListener('input', (e) => { state.r = parseFloat(e.target.value); state.pullFrac = 0; syncUI(); updateCardsAndDiag(); });
    $('tabFR').addEventListener('click', () => { state.chart = 'fr'; syncUI(); updateCardsAndDiag(); });
    $('tabAcc').addEventListener('click', () => { state.chart = 'acc'; syncUI(); updateCardsAndDiag(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => {
        state.running = false; state.pullFrac = 0;
        state.m1 = LMT.m1.def; state.m2 = LMT.m2.def; state.r = LMT.r.def;
        syncUI(); updateCardsAndDiag();
    });
    $('camHomeBtn').addEventListener('click', () => { targetYaw = 0.28; targetPitch = 0.56; targetDist = 18.5; });
    $('camTopBtn').addEventListener('click', () => { targetYaw = 0.0; targetPitch = 1.48; targetDist = 19.0; });

    syncUI();
    updateCardsAndDiag();

    import(THREE_CDN).then((mod) => { THREE = mod; buildScene(); requestAnimationFrame(animate); }).catch((err) => {
        const ld = $('gvLoading'); if (ld) ld.textContent = '3D 引擎載入失敗：' + err.message;
    });
})();
