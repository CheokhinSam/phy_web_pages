/**
 * 🪐 克卜勒定律 — 3D 深空軌道工作室（Three.js PBR · 無 p5）
 *
 * 純物理全部由 `KeplerKit` 單一真相驅動：
 *   - 太陽位於焦點 F₁，空焦點標為 F₂
 *   - 兩塊金色半透明等時扇形（近日點短而寬 vs 遠日點長而窄，面積相等）
 *   - 行星帶青色速度向量 v 與橘紅引力向量 F
 *   - 暗色示波窗切換 v–t 速率曲線與 T²–a³ 對照直線
 */
(function () {
    'use strict';

    const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
    const Kk = window.KeplerKit;
    if (!Kk) return;

    const qs = new URLSearchParams(location.search);
    const STILL = qs.get('still') === '1';

    const LMT = Kk.LIMITS;
    const state = {
        preset: 'comet',
        chart: 'vt',
        showSectors: true,
        running: false,
        simTime: 0.14,
        a: LMT.a.def,
        e: LMT.e.def,
    };

    const FORMULA = '\\begin{aligned} r &= \\frac{a(1-e^2)}{1+e\\cos\\theta} \\\\ \\frac{dA}{dt} &= \\frac{\\pi ab}{T},\\quad T^2 = a^3 \\end{aligned}';

    function curState() { return Kk.stateAt(state, state.simTime); }

    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .kp-chip { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; width: 100%; border: 1px solid #cbd5e1; background: #fff; color: #475569; border-radius: 4px; padding: 7px 11px; font-family: inherit; font-size: 0.8rem; font-weight: 600; transition: .15s; text-align: left; }
      .kp-chip .box { width: 13px; height: 13px; border-radius: 3px; border: 1.5px solid #94a3b8; display: grid; place-items: center; flex-shrink: 0; }
      .kp-chip.on { color: #0f172a; border-color: #0f766e; background: #f0fdfa; }
      .kp-chip.on .box { background: #0f766e; border-color: #0f766e; }
      .kp-chip.on .box::after { content: ""; width: 7px; height: 4px; border-left: 2px solid #fff; border-bottom: 2px solid #fff; transform: rotate(-45deg) translate(0.5px, -1px); }
      .kp-btn-pri { width: 100%; margin-bottom: 6px; appearance: none; cursor: pointer; background: #0f766e; color: #fff; border: 0; border-radius: 4px; padding: 9px 12px; font-family: inherit; font-weight: 700; font-size: 0.86rem; }
      .kp-btn-pri:hover { background: #115e59; }
      .kp-btn-sec { width: 100%; appearance: none; cursor: pointer; background: #fff; color: #1e293b; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 12px; font-family: inherit; font-weight: 600; font-size: 0.84rem; }
      .kp-cam-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
      .kp-cam-row button { appearance: none; cursor: pointer; background: #fff; color: #1e3a5f; border: 1px solid #94a3b8; border-radius: 4px; padding: 6px 8px; font-size: 0.76rem; font-weight: 700; font-family: inherit; }
      .kp-formula { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 8px 6px; margin-top: 10px; overflow-x: auto; text-align: center; }

      .ls-stage { background: #05070e !important; padding: 0 !important; }
      .ls-stage .canvas-wrapper { position: relative !important; width: 100% !important; height: 100% !important; padding: 0 !important; background: #05070e !important; border: 0 !important; border-radius: 0 !important; overflow: hidden !important; }
      #kpStage { position: relative; width: 100%; height: 100%; min-height: 360px; overflow: hidden; cursor: grab; touch-action: none; background: #05070e; }
      #kpStage:active { cursor: grabbing; }
      #kp3d { display: block; width: 100% !important; height: 100% !important; outline: none; }

      .kp-tag { position: absolute; z-index: 3; left: 0; top: 0; display: flex; align-items: center; gap: 6px; padding: 4px 8px 4px 7px; border-radius: 6px; background: rgba(8, 12, 24, 0.78); border: 1px solid rgba(255, 245, 230, 0.18); backdrop-filter: blur(8px); font-family: "IBM Plex Mono", monospace; font-size: 10.5px; color: #f4efe6; white-space: nowrap; pointer-events: none; opacity: 0; transition: opacity .22s; will-change: transform; }
      .kp-tag.show { opacity: 1; }
      .kp-tag .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--c, #fbbf24); box-shadow: 0 0 8px var(--c, #fbbf24); flex-shrink: 0; }
      .kp-tag b { font-family: "Noto Sans TC", sans-serif; font-weight: 700; font-size: 11px; }
      .kp-hint { position: absolute; left: 14px; bottom: 12px; z-index: 3; padding: 4px 10px; border-radius: 999px; background: rgba(8, 12, 24, 0.65); border: 1px solid rgba(255,255,255,0.14); color: rgba(244,239,230,0.78); font-size: 11px; pointer-events: none; }
      .kp-loading { position: absolute; inset: 0; z-index: 5; display: flex; align-items: center; justify-content: center; background: #05070e; color: rgba(244,239,230,0.72); font-family: "IBM Plex Mono", monospace; font-size: 12px; transition: opacity .4s; }
      .kp-loading.done { opacity: 0; pointer-events: none; }

      .kp-diag-bar { display: flex; align-items: center; gap: 12px; padding: 8px 12px; background: #0b1018; border-bottom: 1px solid #1e293b; color: #e2e8f0; }
      .kp-diag-wrap { position: relative; flex: 0 0 296px; }
      #diagCanvas { display: block; width: 296px; height: 108px; border-radius: 5px; background: #05070b; border: 1px solid #1e293b; }
      .kp-diag-tabs { position: absolute; right: 6px; top: 5px; display: flex; gap: 3px; z-index: 2; }
      .kp-diag-tabs button { appearance: none; cursor: pointer; border: 1px solid #334155; background: rgba(15,23,42,0.85); color: #94a3b8; font-size: 10px; padding: 1px 6px; border-radius: 3px; font-weight: 700; font-family: "IBM Plex Mono", monospace; }
      .kp-diag-tabs button.on { background: #1e3a5f; color: #fff; border-color: #38bdf8; }
      .kp-status-note { flex: 1; font-size: 0.8rem; line-height: 1.5; color: #cbd5e1; }
      .kp-status-note b { color: #f8fafc; }
      .kp-badge { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 0.7rem; font-weight: 700; margin-right: 6px; background: rgba(251,191,36,0.16); color: #fbbf24; border: 1px solid rgba(251,191,36,0.38); }
      @media (max-width: 900px) { .kp-diag-bar { flex-direction: column; align-items: stretch; } .kp-diag-wrap { flex: none; width: 100%; } #diagCanvas { width: 100%; height: 112px; } .ls-stage .canvas-wrapper { height: 390px !important; } }
    `;
    document.head.appendChild(styleEl);

    const ctrlPanel = document.getElementById('controlPanel');
    const stageWrapper = document.querySelector('.ls-stage .canvas-wrapper');
    const resultsAside = document.getElementById('lsResults');
    const cardsGrid = document.getElementById('dataCardsGrid');
    if (!ctrlPanel || !stageWrapper || !cardsGrid) return;

    ctrlPanel.innerHTML = `
      <div class="control-box">
        <label for="presetSelect"><span>天體預設</span></label>
        <select id="presetSelect">${Kk.PRESET_ORDER.map(k => `<option value="${k}">${Kk.PRESETS[k].label}</option>`).join('')}</select>
      </div>
      <div class="control-box">
        <button type="button" id="sectorBtn" class="kp-chip on"><span class="box"></span>顯示等時扇形（第二定律）</button>
      </div>
      <div class="control-box">
        <label for="aSlider"><span>半長軸 <i>a</i></span><span class="val"><span id="aVal">${state.a.toFixed(1)}</span> AU</span></label>
        <input type="range" id="aSlider" min="${LMT.a.min}" max="${LMT.a.max}" step="${LMT.a.step}" value="${state.a}">
      </div>
      <div class="control-box">
        <label for="eSlider"><span>離心率 <i>e</i></span><span class="val"><span id="eVal">${state.e.toFixed(2)}</span></span></label>
        <input type="range" id="eSlider" min="${LMT.e.min}" max="${LMT.e.max}" step="${LMT.e.step}" value="${state.e}">
      </div>
      <div class="kp-formula" id="kpFormula"></div>
      <div class="control-box" style="margin-top:10px;">
        <button type="button" id="startBtn" class="kp-btn-pri">開始</button>
        <button type="button" id="resetBtn" class="kp-btn-sec">重設</button>
        <div class="kp-cam-row">
          <button type="button" id="camHomeBtn">斜視全景</button>
          <button type="button" id="camTopBtn">正上方俯視</button>
        </div>
      </div>
    `;

    stageWrapper.innerHTML = `
      <div id="kpStage">
        <canvas id="kp3d"></canvas>
        <div class="kp-tag" id="tagSun" style="--c:#fbbf24;"><span class="dot"></span><b>太陽 F₁</b><span>焦點</span></div>
        <div class="kp-tag" id="tagF2" style="--c:#94a3b8;"><span class="dot"></span><b>空焦點 F₂</b><span></span></div>
        <div class="kp-tag" id="tagPlanet" style="--c:#38bdf8;"><span class="dot"></span><b>行星</b><span id="tagPlanetTxt"></span></div>
        <div class="kp-tag" id="tagSP" style="--c:#fbbf24;"><span class="dot"></span><b>近日點扇形</b><span id="tagSPTxt"></span></div>
        <div class="kp-tag" id="tagSA" style="--c:#fbbf24;"><span class="dot"></span><b>遠日點扇形</b><span id="tagSATxt"></span></div>
        <div class="kp-hint">拖曳旋轉 3D 視角 · 滾輪縮放</div>
        <div class="kp-loading" id="kpLoading">正在建構軌道工作室…</div>
      </div>
    `;

    cardsGrid.innerHTML = `
      <div class="data-card highlight"><span class="card-label">日距 <i>r</i></span><div class="card-num-wrapper"><span class="card-num" id="cardR">0.00</span><span class="card-unit">AU</span></div></div>
      <div class="data-card highlight"><span class="card-label">公轉速率 <i>v</i></span><div class="card-num-wrapper"><span class="card-num" id="cardV">0.0</span><span class="card-unit">km/s</span></div></div>
      <div class="data-card"><span class="card-label">週期 <i>T</i></span><div class="card-num-wrapper"><span class="card-num" id="cardT">0.00</span><span class="card-unit">yr</span></div></div>
      <div class="data-card"><span class="card-label">面積率 <i>dA/dt</i></span><div class="card-num-wrapper"><span class="card-num" id="cardDA">0.00</span><span class="card-unit">AU²/yr</span></div></div>
      <div class="data-card"><span class="card-label">近日點 <i>r</i><sub>p</sub></span><div class="card-num-wrapper"><span class="card-num" id="cardRP">0.00</span><span class="card-unit">AU</span></div></div>
      <div class="data-card"><span class="card-label">遠日點 <i>r</i><sub>a</sub></span><div class="card-num-wrapper"><span class="card-num" id="cardRA">0.00</span><span class="card-unit">AU</span></div></div>
    `;

    if (resultsAside) {
        const bar = document.createElement('div');
        bar.className = 'kp-diag-bar';
        bar.innerHTML = `
          <div class="kp-diag-wrap">
            <div class="kp-diag-tabs">
              <button type="button" id="tabVT" class="on">v–t</button>
              <button type="button" id="tabT2A3">T²–a³</button>
            </div>
            <canvas id="diagCanvas" width="592" height="216"></canvas>
          </div>
          <div class="kp-status-note" id="statusNote"></div>
        `;
        resultsAside.appendChild(bar);
    }

    const $ = (id) => document.getElementById(id);

    function syncUI() {
        $('aSlider').value = state.a; $('aVal').textContent = state.a.toFixed(1);
        $('eSlider').value = state.e; $('eVal').textContent = state.e.toFixed(2);
        $('sectorBtn').classList.toggle('on', state.showSectors);
        $('tabVT').classList.toggle('on', state.chart === 'vt');
        $('tabT2A3').classList.toggle('on', state.chart === 't2a3');
        $('startBtn').textContent = state.running ? '暫停' : '開始';
        const el = $('kpFormula');
        if (el) el.innerHTML = (window.katex && window.katex.renderToString) ? window.katex.renderToString(FORMULA, { throwOnError: false, displayMode: true }) : 'T² = a³';
    }

    function updateCardsAndDiag() {
        const s = curState();
        $('cardR').textContent = s.r.toFixed(2);
        $('cardV').textContent = s.speedKms.toFixed(1);
        $('cardT').textContent = s.T.toFixed(2);
        $('cardDA').textContent = s.dAdt.toFixed(2);
        $('cardRP').textContent = s.rp.toFixed(2);
        $('cardRA').textContent = s.ra.toFixed(2);

        const dt = 0.08 * s.T;
        const secArea = (s.dAdt * dt).toFixed(2);
        $('statusNote').innerHTML = `<span class="kp-badge">面積守恆</span>近日點速率 <b>${s.vpKms.toFixed(1)} km/s</b> vs 遠日點 <b>${s.vaKms.toFixed(1)} km/s</b>；兩塊金色扇形（Δt = ${dt.toFixed(2)} yr）掃過面積皆為 <b>${secArea} AU²</b>。<i>T²</i> = ${s.t2.toFixed(2)} = <i>a³</i>。`;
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

        const padL = 46, padR = 18, padT = 30, padB = 22;
        const pw = W - padL - padR, ph = H - padT - padB;
        ctx.strokeStyle = 'rgba(148,163,184,0.45)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(padL, padT); ctx.lineTo(padL, H - padB); ctx.lineTo(W - padR, H - padB); ctx.stroke();

        if (state.chart === 'vt') {
            const pts = Kk.vtCurve(state, 80);
            const yMax = Math.max(20, Math.ceil(Math.max.apply(null, pts.map(p => p.y)) * 1.15));
            const X = (f) => padL + f * pw;
            const Y = (v) => H - padB - (v / yMax) * ph;
            ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
            ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))); ctx.stroke();
            const frac = ((state.simTime / s.T) % 1 + 1) % 1;
            ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(X(frac), Y(s.speedKms), 6.5, 0, Math.PI * 2); ctx.fill();
            ctx.font = 'bold 18px "IBM Plex Mono", monospace'; ctx.fillStyle = '#cbd5e1';
            ctx.fillText(`v–t  (近日點最高 ${s.vpKms.toFixed(1)} km/s)`, 14, 21);
        } else {
            const a3Max = 28;
            const X = (a3) => padL + (a3 / a3Max) * pw;
            const Y = (t2) => H - padB - (t2 / a3Max) * ph;
            ctx.strokeStyle = 'rgba(251,191,36,0.65)'; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(a3Max), Y(a3Max)); ctx.stroke();
            Kk.SOLAR_PLANETS.forEach(pl => {
                ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(X(pl.a ** 3), Y(pl.T ** 2), 4.5, 0, Math.PI * 2); ctx.fill();
            });
            ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(X(s.a3), Y(s.t2), 7, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
            ctx.font = 'bold 18px "IBM Plex Mono", monospace'; ctx.fillStyle = '#cbd5e1';
            ctx.fillText('T²–a³  斜率 = 1（灰：太陽系）', 14, 21);
        }
    }

    // Three.js 3D 場景
    let THREE = null, renderer, scene, camera, stageEl;
    let camYaw = 0.25, camPitch = 0.68, camDist = 11.5;
    let targetYaw = 0.25, targetPitch = 0.68, targetDist = 11.5;
    let isDragging = false, lastPX = 0, lastPY = 0;

    let orbitLine, f2Ring, planetMesh, velArrow, gravArrow, sectorPMesh, sectorAMesh;
    const SCALE = 1.65;

    function create3DArrow(color) {
        const g = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45 });
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 12), mat);
        shaft.rotation.z = -Math.PI / 2; shaft.position.x = 0.5;
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 14), mat);
        head.rotation.z = -Math.PI / 2; head.position.x = 1.05;
        g.add(shaft, head); g.userData = { shaft, head };
        return g;
    }

    function set3DArrow(arr, x, z, vx, vz, len) {
        if (len < 0.12) { arr.visible = false; return; }
        arr.visible = true; arr.position.set(x, 0, z);
        const dir = new THREE.Vector3(vx, 0, vz).normalize();
        arr.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
        const sl = Math.max(0.05, len - 0.22);
        arr.userData.shaft.scale.set(1, sl, 1); arr.userData.shaft.position.x = sl / 2;
        arr.userData.head.position.x = sl + 0.11;
    }

    function buildSectorMesh(sectorPts, color) {
        const shape = new THREE.Shape();
        sectorPts.forEach((p, i) => { if (i === 0) shape.moveTo(p.x * SCALE, p.y * SCALE); else shape.lineTo(p.x * SCALE, p.y * SCALE); });
        shape.closePath();
        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(-Math.PI / 2);
        return geo;
    }

    function buildScene() {
        stageEl = $('kpStage');
        const canvas = $('kp3d');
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

        // 星空背景
        const starGeo = new THREE.BufferGeometry();
        const starPos = new Float32Array(320 * 3);
        for (let i = 0; i < 320; i++) {
            const rad = 28 + Math.random() * 40;
            const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
            starPos[i * 3] = rad * Math.sin(ph) * Math.cos(th);
            starPos[i * 3 + 1] = rad * Math.cos(ph);
            starPos[i * 3 + 2] = rad * Math.sin(ph) * Math.sin(th);
        }
        starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
        scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.16, transparent: true, opacity: 0.7 })));

        // 參考細網格
        const grid = new THREE.GridHelper(18, 18, 0x1e293b, 0x0f172a);
        grid.position.y = -0.02;
        scene.add(grid);

        // 燈光與太陽（焦點 F1）
        scene.add(new THREE.AmbientLight(0x334155, 0.9));
        const sunLight = new THREE.PointLight(0xfffbeb, 38, 40, 1.2);
        scene.add(sunLight);

        const sun = new THREE.Mesh(
            new THREE.SphereGeometry(0.42, 32, 24),
            new THREE.MeshBasicMaterial({ color: 0xfde047 })
        );
        const corona = new THREE.Mesh(
            new THREE.SphereGeometry(0.66, 24, 20),
            new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.22 })
        );
        scene.add(sun, corona);

        f2Ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.14, 0.025, 10, 24),
            new THREE.MeshBasicMaterial({ color: 0x94a3b8 })
        );
        f2Ring.rotation.x = Math.PI / 2;
        scene.add(f2Ring);

        orbitLine = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 }));
        scene.add(orbitLine);

        const secMatP = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.26, side: THREE.DoubleSide });
        const secMatA = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.26, side: THREE.DoubleSide });
        sectorPMesh = new THREE.Mesh(new THREE.BufferGeometry(), secMatP);
        sectorAMesh = new THREE.Mesh(new THREE.BufferGeometry(), secMatA);
        scene.add(sectorPMesh, sectorAMesh);

        planetMesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 28, 22),
            new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.4, metalness: 0.25 })
        );
        scene.add(planetMesh);

        velArrow = create3DArrow(0x38bdf8);
        gravArrow = create3DArrow(0xf97316);
        scene.add(velArrow, gravArrow);

        rebuildOrbitGeometry();

        canvas.addEventListener('pointerdown', (e) => { isDragging = true; lastPX = e.clientX; lastPY = e.clientY; canvas.setPointerCapture(e.pointerId); });
        canvas.addEventListener('pointermove', (e) => {
            if (!isDragging) return;
            targetYaw -= (e.clientX - lastPX) * 0.006;
            targetPitch = Math.max(0.18, Math.min(1.5, targetPitch + (e.clientY - lastPY) * 0.006));
            lastPX = e.clientX; lastPY = e.clientY;
        });
        const stop = (e) => { isDragging = false; try { canvas.releasePointerCapture(e.pointerId); } catch (_) {} };
        canvas.addEventListener('pointerup', stop); canvas.addEventListener('pointercancel', stop);
        canvas.addEventListener('wheel', (e) => { e.preventDefault(); targetDist = Math.max(5.5, Math.min(22, targetDist + e.deltaY * 0.01)); }, { passive: false });
        window.addEventListener('resize', () => {
            const rr = stageEl.getBoundingClientRect();
            const ww = Math.max(1, rr.width), hh = Math.max(1, rr.height);
            camera.aspect = ww / hh; camera.updateProjectionMatrix(); renderer.setSize(ww, hh, false);
        });
        $('kpLoading').classList.add('done');
    }

    let lastA = -1, lastE = -1;
    function rebuildOrbitGeometry() {
        if (!orbitLine) return;
        const o = Kk.orbitSummary(state);
        const pts = Kk.orbitPoints(state, 128).map(p => new THREE.Vector3(p.x * SCALE, 0.01, -p.y * SCALE));
        orbitLine.geometry.dispose();
        orbitLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
        f2Ring.position.set(-2 * o.c * SCALE, 0.02, 0);

        const dt = 0.08 * o.T;
        const sp = Kk.equalAreaSector(state, -dt * 0.5, dt, 24);
        const sa = Kk.equalAreaSector(state, 0.5 * o.T - dt * 0.5, dt, 24);
        sectorPMesh.geometry.dispose();
        sectorPMesh.geometry = buildSectorMesh(sp.pts);
        sectorAMesh.geometry.dispose();
        sectorAMesh.geometry = buildSectorMesh(sa.pts);
        lastA = state.a; lastE = state.e;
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
        if (Math.abs(state.a - lastA) > 1e-6 || Math.abs(state.e - lastE) > 1e-6) rebuildOrbitGeometry();
        sectorPMesh.visible = state.showSectors;
        sectorAMesh.visible = state.showSectors;

        const s = curState();
        const px = s.x * SCALE, pz = -s.y * SCALE;
        planetMesh.position.set(px, 0, pz);
        set3DArrow(velArrow, px, pz, s.vx, -s.vy, Math.min(2.2, s.speed * 0.2));
        set3DArrow(gravArrow, px, pz, -px, -pz, Math.min(1.8, Math.max(0.35, 1.2 / (s.r * s.r))));

        projectTag($('tagSun'), 0, 0.72, 0, '焦點', true);
        projectTag($('tagF2'), -2 * s.c * SCALE, 0.35, 0, '', s.e > 0.08);
        projectTag($('tagPlanet'), px, 0.58, pz, `${s.speedKms.toFixed(1)} km/s`, true);
        projectTag($('tagSP'), s.rp * SCALE * 0.65, 0.22, -0.35, `r_p=${s.rp.toFixed(2)}`, state.showSectors && s.e > 0.12);
        projectTag($('tagSA'), -s.ra * SCALE * 0.62, 0.22, 0.35, `r_a=${s.ra.toFixed(2)}`, state.showSectors && s.e > 0.12);
    }

    let lastTS = 0;
    function animate(ts) {
        requestAnimationFrame(animate);
        const dt = lastTS ? Math.min(0.05, (ts - lastTS) / 1000) : 0; lastTS = ts;
        if (state.running && dt > 0) state.simTime += dt * 0.45;
        camYaw += (targetYaw - camYaw) * 0.12;
        camPitch += (targetPitch - camPitch) * 0.12;
        camDist += (targetDist - camDist) * 0.12;
        const r = Math.cos(camPitch) * camDist;
        const cOffset = -state.a * state.e * SCALE * 0.45;
        camera.position.set(Math.sin(camYaw) * r + cOffset, Math.sin(camPitch) * camDist, Math.cos(camYaw) * r);
        camera.lookAt(cOffset, 0, 0);
        update3D();
        updateCardsAndDiag();
        if (renderer && scene && camera) renderer.render(scene, camera);
    }

    $('presetSelect').addEventListener('change', (e) => {
        const pr = Kk.PRESETS[e.target.value]; if (!pr) return;
        state.preset = e.target.value; state.a = pr.a; state.e = pr.e; state.simTime = 0.12;
        syncUI(); updateCardsAndDiag();
    });
    $('sectorBtn').addEventListener('click', () => { state.showSectors = !state.showSectors; syncUI(); });
    $('aSlider').addEventListener('input', (e) => { state.a = parseFloat(e.target.value); syncUI(); updateCardsAndDiag(); });
    $('eSlider').addEventListener('input', (e) => { state.e = parseFloat(e.target.value); syncUI(); updateCardsAndDiag(); });
    $('tabVT').addEventListener('click', () => { state.chart = 'vt'; syncUI(); updateCardsAndDiag(); });
    $('tabT2A3').addEventListener('click', () => { state.chart = 't2a3'; syncUI(); updateCardsAndDiag(); });
    $('startBtn').addEventListener('click', () => { state.running = !state.running; syncUI(); });
    $('resetBtn').addEventListener('click', () => {
        state.running = false; state.simTime = 0.14;
        state.a = LMT.a.def; state.e = LMT.e.def; state.preset = 'comet';
        $('presetSelect').value = 'comet'; syncUI(); updateCardsAndDiag();
    });
    $('camHomeBtn').addEventListener('click', () => { targetYaw = 0.25; targetPitch = 0.68; targetDist = 11.5; });
    $('camTopBtn').addEventListener('click', () => { targetYaw = 0.0; targetPitch = 1.48; targetDist = 12.0; });

    syncUI();
    updateCardsAndDiag();

    import(THREE_CDN).then((mod) => { THREE = mod; buildScene(); requestAnimationFrame(animate); }).catch((err) => {
        const ld = $('kpLoading'); if (ld) ld.textContent = '3D 引擎載入失敗：' + err.message;
    });
})();
