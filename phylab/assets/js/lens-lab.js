/**
 * 🔬 薄透鏡實驗室 · 真實光學桌（試作）
 *
 * ==========================================================================
 * 這一頁的分工：器械寫實，成像誠實
 * ==========================================================================
 * three.js 只負責「器材像真的」：木桌、金屬軌道、玻璃透鏡、F 燈箱、
 * 屏幕、陰影、反射與光暈。**屏幕上的像不是 three.js 算的**——它由
 * `LensLabKit`（再往下一層是 `OpticsKit.thinLensGeometry()`）解析生成：
 *
 *     d = v 時，屏幕上的像最清楚；b = a|d−v|/|v| 是模糊圈。
 *
 * 這個分界線是這一頁最重要的規則。PBR 的 transmission 解的是「相機看穿
 * 玻璃看到什麼」，不是「屏幕收到什麼」；把前者當成成像，就會得到一張
 * 很漂亮但物理錯誤的圖。
 *
 * ==========================================================================
 * 沒有 p5，所以 ?ticks 要自己解
 * ==========================================================================
 * 這一頁不掛 `*-scene.js`，`patch-site.py` 的 tick 迴圈驅動不到它。
 * 頁面自己解析 `?ticks=N`，在 three.js 場景建好後同步跑 N 幀；截圖用
 * `?still=1` 關掉閃爍，讓同一組參數每次畫出一樣的畫面。
 *
 * ==========================================================================
 * WebGL 失敗時切到 2D 示意圖
 * ==========================================================================
 * 2D 示意圖（`drawSchematic`）和 3D 場景吃同一份 state。three.js 載入
 * 失敗、WebGL 建不起來、或載入太久，頁面會自動切到示意圖；物理、量測、
 * 筆記本都還能用。這也是 headless 在軟體渲染出問題時的退路。
 */

(function () {
    'use strict';

    const K = window.LensLabKit;
    const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

    // 器材轉向鏡頭的角度（只是為了讓正面與玻璃反光看得見；軌道距離不變）
    const TILT = -20 * Math.PI / 180;
    const LENS_TILT = -30 * Math.PI / 180;
    const F_FRAC = 748 / 768;          // F 紋理裡 F 的實際高度比例
    const SCREEN_TEX_W = 512;
    const SCREEN_TEX_H = 716;          // 和屏幕 20:28 的比例一致
    const IMG_TEX_W = 512;
    const IMG_TEX_H = 716;

    // ======================================================================
    // 小工具
    // ======================================================================

    const $ = (sel, root) => (root || document).querySelector(sel);
    const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

    function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

    function fmt(v, dec) {
        if (v == null || !Number.isFinite(v)) return '—';
        return (v < 0 ? '−' : '') + Math.abs(v).toFixed(dec == null ? 1 : dec);
    }

    function unitHtml(v, dec, unit) {
        if (v == null || !Number.isFinite(v)) return '—';
        return fmt(v, dec) + '<u>' + (unit || 'cm') + '</u>';
    }

    function makeCanvas(w, h) {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        return c;
    }

    function roundRect(ctx, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + h, rr);
        ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
        ctx.closePath();
    }

    // 固定種子的 PRNG：所有程序化紋理都可重現，不用 Math.random。
    function mulberry32(a) {
        return function () {
            a |= 0; a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // ======================================================================
    // DOM
    // ======================================================================

    const els = {
        body: document.body,
        stage: $('#stageCanvas'),
        schematic: $('#schematicCanvas'),
        inset: $('#screenInset'),
        eyeCanvas: $('#eyeCanvas'),
        labels: $('#labels'),
        loading: $('#loading'),
        loadingText: $('#loadingText'),
        taskCard: $('#taskCard'),
        taskLine: $('#taskLine'),
        taskCount: $('#taskCount'),
        taskDots: $('#taskDots'),
        revealBtn: $('#revealBtn'),
        hudStatus: $('#hudStatus'),
        hudU: $('#hudU'),
        hudD: $('#hudD'),
        hudV: $('#hudV'),
        hudF: $('#hudF'),
        hudM: $('#hudM'),
        hudHp: $('#hudHp'),
        hudNature: $('#hudNature'),
        hudB: $('#hudB'),
        hudFocus: $('#hudFocus'),
        focusFill: $('#focusFill'),
        focusNote: $('#focusNote'),
        insetMode: $('#insetMode'),
        eyeModal: $('#eyeModal'),
        eyeInfo: $('#eyeInfo'),
        eyeBtn: $('#eyeBtn'),
        raysBtn: $('#raysBtn'),
        schematicBtn: $('#schematicBtn'),
        rotateBtn: $('#rotateBtn'),
        notebookBtn: $('#notebookBtn'),
        nbBadge: $('#nbBadge'),
        nbBody: $('#nbBody'),
        nbFormula: $('#nbFormula'),
        notebookDrawer: $('#notebookDrawer'),
        theoryDrawer: $('#theoryDrawer'),
        uSlider: $('#uSlider'),
        dSlider: $('#dSlider'),
        uOut: $('#uOut'),
        dOut: $('#dOut'),
        toast: $('#toast'),
    };

    // ======================================================================
    // 狀態
    // ======================================================================

    const DEFAULT = { type: 'convex', u: 15, f: 10, d: 33, pattern: 0 };

    const S = {
        type: 'convex', u: 15, f: 10, d: 33, pattern: 0,
        mode: '3d',
        rays: false,
        reveal: false,
        debugEye: false,
        debugDrawer: null,
        webgl: false,
        ready: false,
        still: false,
        eyeOpen: false,
        eyeUsed: false,
        notebook: [],
        realRows: 0,
        done: {
            focus: false, moved: false, rotate: false, rows: false,
            infinite: false, eye: false, concave: false,
        },
        firstFocusU: null,
        lastFocusKey: null,
        prevFocused: false,
        dragging: null,
        dragStart: null,
        hitObject: null,
        hitScreen: null,
        viewW: 80,
        time: 0,
        lastTs: 0,
        lastRender: 0,
        fallbackReason: null,
        builtType: null,
        builtF: null,
    };

    let state = K.stateFor(S);
    let toastTimer = 0;

    // three.js
    let THREE = null;
    let scene = null, camera = null, renderer = null;
    let objectGroup = null, screenGroup = null, lensGroup = null, lensMesh = null;
    let ghostGroup = null, ghostPlane = null, raysGroup = null;
    let screenMat = null, plaqueMat = null, plaqueMesh = null;
    let fPlane = null, fGlow = null, fLight = null;
    let dust = null;
    let labelEls = {};

    // 紋理
    let woodTex = null, metalTex = null, paperTex = null, envTex = null;
    let fCanvas = null, fTex = null, imageTex = null;
    let imageCanvas = makeCanvas(IMG_TEX_W, IMG_TEX_H);
    let imageCtx = imageCanvas.getContext('2d');

    // F 的原始畫布（2D 屏幕貼圖、眼睛視圖、3D 貼圖都吃同一張）。
    // 這裡不碰 THREE，所以在 three.js 載入前也能先畫 2D 的屏幕。
    function ensureFCanvas() {
        if (!fCanvas) fCanvas = makeFTexture();
        return fCanvas;
    }

    // ======================================================================
    // 程序化紋理
    // ======================================================================

    function makeWoodTexture() {
        const W = 1024, H = 512;
        const c = makeCanvas(W, H);
        const x = c.getContext('2d');
        const rnd = mulberry32(17);

        const g = x.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#3b2415');
        g.addColorStop(0.42, '#5b3922');
        g.addColorStop(1, '#29180e');
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);

        for (let i = 0; i < 240; i++) {
            const y = rnd() * H;
            const amp = 2 + rnd() * 9;
            const freq = 0.003 + rnd() * 0.009;
            const phase = rnd() * Math.PI * 2;
            x.beginPath();
            for (let px = 0; px <= W; px += 8) {
                const yy = y + Math.sin(px * freq + phase) * amp
                             + Math.sin(px * freq * 2.7 + phase) * amp * 0.35;
                if (px === 0) x.moveTo(px, yy); else x.lineTo(px, yy);
            }
            x.strokeStyle = `rgba(${18 + rnd() * 40},${10 + rnd() * 24},${5 + rnd() * 12},${0.06 + rnd() * 0.16})`;
            x.lineWidth = 0.6 + rnd() * 2.2;
            x.stroke();
        }

        // 幾個木結
        for (let i = 0; i < 6; i++) {
            const kx = rnd() * W, ky = rnd() * H, kr = 12 + rnd() * 34;
            for (let k = 0; k < 5; k++) {
                x.beginPath();
                x.ellipse(kx, ky, kr * (0.5 + k * 0.16), kr * (0.28 + k * 0.1), rnd(), 0, Math.PI * 2);
                x.strokeStyle = `rgba(20,10,5,${0.12 - k * 0.015})`;
                x.lineWidth = 1.5;
                x.stroke();
            }
        }

        // 細噪點
        const img = x.getImageData(0, 0, W, H);
        for (let i = 0; i < img.data.length; i += 4) {
            const n = (rnd() - 0.5) * 14;
            img.data[i] += n; img.data[i + 1] += n * 0.7; img.data[i + 2] += n * 0.5;
        }
        x.putImageData(img, 0, 0);

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3.2, 1.6);
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        return tex;
    }

    function makeMetalTexture() {
        const W = 512, H = 512;
        const c = makeCanvas(W, H);
        const x = c.getContext('2d');
        const rnd = mulberry32(29);
        const g = x.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, '#6d7684');
        g.addColorStop(0.35, '#9aa6b8');
        g.addColorStop(0.62, '#77808e');
        g.addColorStop(1, '#5b636f');
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);
        for (let i = 0; i < 1400; i++) {
            const px = rnd() * W;
            x.strokeStyle = `rgba(255,255,255,${rnd() * 0.05})`;
            x.lineWidth = 0.5 + rnd() * 1.5;
            x.beginPath(); x.moveTo(px, 0); x.lineTo(px + (rnd() - 0.5) * 8, H); x.stroke();
        }
        const img = x.getImageData(0, 0, W, H);
        for (let i = 0; i < img.data.length; i += 4) {
            const n = (rnd() - 0.5) * 10;
            img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
        }
        x.putImageData(img, 0, 0);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(6, 1);
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        return tex;
    }

    function makeRulerTexture() {
        const W = 4096, H = 160;
        const c = makeCanvas(W, H);
        const x = c.getContext('2d');
        x.fillStyle = '#15181d';
        x.fillRect(0, 0, W, H);
        const x0 = K.RAIL_X0, x1 = K.RAIL_X1;
        const pxPerCm = W / (x1 - x0);
        for (let cm = Math.ceil(x0); cm <= Math.floor(x1); cm++) {
            const px = (cm - x0) * pxPerCm;
            const major = cm % 5 === 0;
            x.strokeStyle = cm === 0 ? 'rgba(255,120,90,.95)' : 'rgba(232,238,250,.82)';
            x.lineWidth = cm === 0 ? 3 : (major ? 2 : 1);
            x.beginPath();
            x.moveTo(px, H);
            x.lineTo(px, H - (major ? 44 : 20));
            x.stroke();
            if (major) {
                x.fillStyle = cm === 0 ? '#ff8a6a' : 'rgba(232,238,250,.9)';
                x.font = '600 46px Inter, Arial, sans-serif';
                x.textAlign = 'center';
                x.fillText(String(cm), px, 66);
            }
        }
        x.fillStyle = 'rgba(232,238,250,.55)';
        x.font = '600 30px Inter, Arial, sans-serif';
        x.textAlign = 'right';
        x.fillText('cm', W - 14, 42);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        return tex;
    }

    function makePaperTexture() {
        const W = 512, H = 716;
        const c = makeCanvas(W, H);
        const x = c.getContext('2d');
        const rnd = mulberry32(41);
        x.fillStyle = '#d8d0c0';
        x.fillRect(0, 0, W, H);
        // 很淡的方格紙
        x.strokeStyle = 'rgba(90,80,65,.08)';
        x.lineWidth = 1;
        for (let gy = 0; gy < H; gy += 44) {
            x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke();
        }
        for (let gx = 0; gx < W; gx += 44) {
            x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke();
        }
        const img = x.getImageData(0, 0, W, H);
        for (let i = 0; i < img.data.length; i += 4) {
            const n = (rnd() - 0.5) * 10;
            img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
        }
        x.putImageData(img, 0, 0);
        // 邊緣暗角
        const g = x.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.72);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(40,30,20,.16)');
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        return tex;
    }

    function makeEnvTexture() {
        const W = 1024, H = 512;
        const c = makeCanvas(W, H);
        const x = c.getContext('2d');
        const g = x.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#27344a');
        g.addColorStop(0.48, '#111827');
        g.addColorStop(1, '#05070b');
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);
        // 暖色窗光（玻璃會反射它）
        const wg = x.createLinearGradient(W * 0.12, 0, W * 0.34, 0);
        wg.addColorStop(0, 'rgba(255,196,120,0)');
        wg.addColorStop(0.4, 'rgba(255,205,145,.75)');
        wg.addColorStop(1, 'rgba(255,160,80,0)');
        x.fillStyle = wg;
        x.fillRect(W * 0.1, H * 0.26, W * 0.26, H * 0.34);
        // 冷色邊光
        const cg = x.createLinearGradient(W * 0.7, 0, W * 0.9, 0);
        cg.addColorStop(0, 'rgba(120,180,255,0)');
        cg.addColorStop(0.5, 'rgba(135,190,255,.45)');
        cg.addColorStop(1, 'rgba(100,150,255,0)');
        x.fillStyle = cg;
        x.fillRect(W * 0.68, H * 0.18, W * 0.24, H * 0.42);
        // 頂部小亮點
        const sg = x.createRadialGradient(W * 0.5, H * 0.08, 0, W * 0.5, H * 0.08, W * 0.18);
        sg.addColorStop(0, 'rgba(255,235,205,.8)');
        sg.addColorStop(1, 'rgba(255,220,180,0)');
        x.fillStyle = sg;
        x.fillRect(0, 0, W, H * 0.4);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.mapping = THREE.EquirectangularReflectionMapping;
        return tex;
    }

    function makeFTexture() {
        const W = 512, H = 768;
        const c = makeCanvas(W, H);
        const x = c.getContext('2d');
        const left = 148, stemW = 76, top = 20, bottom = 768;
        const barW = 272;

        // 外圈暖光
        x.save();
        x.shadowColor = 'rgba(255,170,70,.95)';
        x.shadowBlur = 46;
        x.fillStyle = '#ffcf8a';
        x.fillRect(left, top, stemW, bottom - top);
        x.fillRect(left, top, barW, 68);
        x.fillRect(left, 330, 212, 60);
        x.restore();

        // 亮芯
        x.fillStyle = '#fff0cf';
        x.fillRect(left + 15, top + 14, stemW - 30, bottom - top - 28);
        x.fillRect(left + 15, top + 14, barW - 30, 40);
        x.fillRect(left + 15, 344, 182, 32);

        // 極淡的玻璃面反光
        x.fillStyle = 'rgba(255,255,255,.10)';
        x.fillRect(left + 6, top + 8, 12, bottom - top - 16);

        return c;
    }

    function makePlaqueTexture(text) {
        const W = 512, H = 128;
        const c = makeCanvas(W, H);
        const x = c.getContext('2d');
        const g = x.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#c9a46a');
        g.addColorStop(0.45, '#9c7a45');
        g.addColorStop(1, '#6d522b');
        x.fillStyle = g;
        x.fillRect(0, 0, W, H);
        x.strokeStyle = 'rgba(30,20,8,.5)';
        x.lineWidth = 6;
        x.strokeRect(3, 3, W - 6, H - 6);
        x.fillStyle = 'rgba(30,20,8,.9)';
        x.font = '700 52px Inter, Arial, sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(text, W / 2, H / 2 + 3);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        return tex;
    }

    // ======================================================================
    // 屏幕貼圖：像由公式來，不是 three.js 算的
    // ======================================================================

    function updateScreenTexture() {
        const proj = K.screenProjection(state);
        const W = IMG_TEX_W, H = IMG_TEX_H;
        const cx = W / 2;
        const cy = H / 2;                 // 屏幕中央＝主軸
        imageCtx.setTransform(1, 0, 0, 1, 0, 0);
        imageCtx.clearRect(0, 0, W, H);

        if (proj.mode === 'image' && proj.showShape) {
            const imgH = (proj.imageHeightCm / (K.SCREEN_H * F_FRAC)) * H;
            const imgW = imgH * (512 / 768);
            const blurPx = Math.max(0, (proj.blurCm / K.SCREEN_H) * H * 0.5);
            imageCtx.save();
            imageCtx.translate(cx, cy);
            imageCtx.rotate(Math.PI + S.pattern);   // 實像倒立＋F 本身的轉動
            imageCtx.globalAlpha = proj.alpha;
            if (blurPx > 0.2) imageCtx.filter = `blur(${blurPx.toFixed(1)}px)`;
            imageCtx.drawImage(ensureFCanvas(), -imgW / 2, -imgH, imgW, imgH);
            imageCtx.restore();
        } else if (proj.mode === 'image') {
            // 模糊大到看不出 F：畫一團柔和的光，不要假裝還有一個清楚的像。
            const r = Math.max(30, (proj.blurCm / K.SCREEN_H) * H * 0.55);
            const g = imageCtx.createRadialGradient(cx, cy, 0, cx, cy, r);
            g.addColorStop(0, `rgba(255,200,130,${0.42 * proj.alpha})`);
            g.addColorStop(0.55, `rgba(255,160,70,${0.18 * proj.alpha})`);
            g.addColorStop(1, 'rgba(255,140,50,0)');
            imageCtx.fillStyle = g;
            imageCtx.fillRect(0, 0, W, H);
        } else if (proj.mode === 'glow') {
            // 虛像／凹透鏡：屏幕永遠對不到焦，只剩一團散開的光。
            const r = Math.max(46, (proj.blurCm / K.SCREEN_H) * H * 0.7);
            const g = imageCtx.createRadialGradient(cx, cy, 0, cx, cy, r);
            g.addColorStop(0, `rgba(255,190,110,${0.40 * proj.alpha})`);
            g.addColorStop(0.5, `rgba(255,150,60,${0.16 * proj.alpha})`);
            g.addColorStop(1, 'rgba(255,130,40,0)');
            imageCtx.fillStyle = g;
            imageCtx.fillRect(0, 0, W, H);
        } else {
            // u = f：孔徑大小的均勻光斑，不成像。
            const r = Math.max(36, (state.aperture / K.SCREEN_H) * H * 0.5);
            const g = imageCtx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
            g.addColorStop(0, `rgba(255,205,140,${0.46 * proj.alpha})`);
            g.addColorStop(0.8, `rgba(255,180,100,${0.22 * proj.alpha})`);
            g.addColorStop(1, 'rgba(255,160,80,0)');
            imageCtx.fillStyle = g;
            imageCtx.fillRect(0, 0, W, H);
        }

        if (imageTex) imageTex.needsUpdate = true;
        drawInset(proj);
    }

    function drawInset(proj) {
        proj = proj || K.screenProjection(state);
        const c = els.inset;
        const x = c.getContext('2d');
        const W = c.width, H = c.height;
        x.clearRect(0, 0, W, H);
        // 背景
        x.fillStyle = '#0b0e13';
        roundRect(x, 0, 0, W, H, 10);
        x.fill();
        // 屏幕卡紙 20:28
        const pad = 26;
        const cardH = H - pad * 2;
        const cardW = cardH * (K.SCREEN_W / K.SCREEN_H);
        const cx = (W - cardW) / 2, cy = pad;
        x.save();
        roundRect(x, cx, cy, cardW, cardH, 5);
        x.clip();
        x.fillStyle = '#cfc7b7';
        x.fillRect(cx, cy, cardW, cardH);
        // 卡紙的微弱格線
        x.strokeStyle = 'rgba(80,70,55,.12)';
        x.lineWidth = 1;
        for (let gy = cy; gy < cy + cardH; gy += cardH / 14) {
            x.beginPath(); x.moveTo(cx, gy); x.lineTo(cx + cardW, gy); x.stroke();
        }
        x.drawImage(imageCanvas, 0, 0, imageCanvas.width, imageCanvas.height,
                    cx, cy, cardW, cardH);
        // 主軸
        x.strokeStyle = 'rgba(40,30,20,.25)';
        x.setLineDash([4, 4]);
        x.beginPath(); x.moveTo(cx, cy + cardH / 2); x.lineTo(cx + cardW, cy + cardH / 2); x.stroke();
        x.setLineDash([]);
        x.restore();
        roundRect(x, cx, cy, cardW, cardH, 5);
        x.strokeStyle = 'rgba(0,0,0,.45)';
        x.lineWidth = 2;
        x.stroke();
        // 左下角小尺
        x.fillStyle = 'rgba(255,255,255,.35)';
        x.font = '500 18px Inter, Arial, sans-serif';
        x.fillText('20 × 28 cm', 18, H - 14);

        const focused = state.focused;
        let word = '失焦';
        if (state.infinite) word = '不成像';
        else if (state.virtual) word = '無法成像';
        else if (focused) word = '清晰';
        els.insetMode.textContent = word;
        // 淺色模式要用深一階的顏色，不然 #57d6c4 這種亮青在米白底上
        // 幾乎讀不到（截圖看得出來，對比度檢查看不到）。
        const light = S.mode === 'schematic';
        els.insetMode.style.color = focused ? (light ? '#0f766e' : '#57d6c4')
            : (state.virtual || state.infinite ? (light ? '#b91c1c' : '#ff8a6a')
                                               : (light ? '#b45309' : '#ffb454'));
    }

    // ======================================================================
    // 3D 場景
    // ======================================================================

    function addLights() {
        scene.add(new THREE.HemisphereLight(0x91b6ff, 0x1a0f08, 0.72));

        const key = new THREE.SpotLight(0xffd2a1, 2100, 180, 0.66, 0.72, 1.3);
        key.position.set(10, 74, 48);
        key.target.position.set(4, 0, 0);
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.bias = -0.0007;
        key.shadow.camera.near = 10;
        key.shadow.camera.far = 180;
        scene.add(key, key.target);

        const fill = new THREE.DirectionalLight(0x8fb8ff, 0.72);
        fill.position.set(-30, 34, 26);
        scene.add(fill);

        const rim = new THREE.PointLight(0x6fa8ff, 95, 110, 2);
        rim.position.set(34, 24, -12);
        scene.add(rim);

        // 透鏡正面的補光：玻璃需要一個高光才不會變成一塊黑盤。
        const glassKick = new THREE.PointLight(0xffe7c4, 42, 46, 2);
        glassKick.position.set(-10, 28, 26);
        scene.add(glassKick);
    }

    function buildRoom() {
        // 牆
        const wallTex = (() => {
            const W = 512, H = 512;
            const c = makeCanvas(W, H);
            const x = c.getContext('2d');
            const g = x.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, '#151d2b');
            g.addColorStop(0.55, '#0c111a');
            g.addColorStop(1, '#07090d');
            x.fillStyle = g;
            x.fillRect(0, 0, W, H);
            const tex = new THREE.CanvasTexture(c);
            tex.colorSpace = THREE.SRGBColorSpace;
            return tex;
        })();
        const wall = new THREE.Mesh(
            new THREE.PlaneGeometry(190, 90),
            new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false })
        );
        wall.position.set(5, 28, -26);
        scene.add(wall);

        // 桌面
        const table = new THREE.Mesh(
            new THREE.BoxGeometry(116, 2, 37),
            new THREE.MeshStandardMaterial({
                map: woodTex, bumpMap: woodTex, bumpScale: 0.35,
                roughness: 0.82, metalness: 0.02,
            })
        );
        table.position.set(5, -1, 0.5);
        table.receiveShadow = true;
        table.castShadow = true;
        scene.add(table);

        // 桌沿
        const apron = new THREE.Mesh(
            new THREE.BoxGeometry(116, 3.2, 1.6),
            new THREE.MeshStandardMaterial({ color: 0x24160d, roughness: 0.8 })
        );
        apron.position.set(5, -2.0, 18.7);
        scene.add(apron);

        // 光學軌
        const rail = new THREE.Mesh(
            new THREE.BoxGeometry(K.RAIL_X1 - K.RAIL_X0, 2, 5),
            new THREE.MeshStandardMaterial({
                map: metalTex, color: 0xa7b2c2, metalness: 0.88, roughness: 0.3,
            })
        );
        rail.position.set((K.RAIL_X0 + K.RAIL_X1) / 2, 1, 0.5);
        rail.castShadow = true;
        rail.receiveShadow = true;
        scene.add(rail);

        // 軌道正面的尺
        const ruler = new THREE.Mesh(
            new THREE.PlaneGeometry(K.RAIL_X1 - K.RAIL_X0, 2.15),
            new THREE.MeshBasicMaterial({ map: makeRulerTexture(), toneMapped: false })
        );
        ruler.position.set((K.RAIL_X0 + K.RAIL_X1) / 2, 1.15, 3.06);
        scene.add(ruler);

        // 軌道端蓋
        for (const x of [K.RAIL_X0, K.RAIL_X1]) {
            const cap = new THREE.Mesh(
                new THREE.BoxGeometry(1.2, 2.7, 5.6),
                new THREE.MeshStandardMaterial({ color: 0x2a3038, metalness: 0.8, roughness: 0.35 })
            );
            cap.position.set(x, 1.05, 0.5);
            scene.add(cap);
        }
    }

    function buildLensGeometry(type) {
        const R = K.LENS_APERTURE / 2;
        const tCenter = type === 'convex' ? 1.7 : 0.45;
        const tEdge = type === 'convex' ? 0.32 : 2.3;
        const radial = 30, angular = 76;
        const positions = [];
        const indices = [];

        function xFront(r) {
            const q = Math.max(0, 1 - (r / R) * (r / R));
            return type === 'convex'
                ? tEdge / 2 + (tCenter - tEdge) / 2 * q
                : tEdge / 2 - (tEdge - tCenter) / 2 * q;
        }

        // 前、後表面
        for (let i = 0; i <= radial; i++) {
            const r = R * i / radial;
            const xf = xFront(r);
            for (let j = 0; j < angular; j++) {
                const th = Math.PI * 2 * j / angular;
                positions.push(xf, r * Math.cos(th), r * Math.sin(th));
            }
        }
        for (let i = 0; i <= radial; i++) {
            const r = R * i / radial;
            const xf = xFront(r);
            for (let j = 0; j < angular; j++) {
                const th = Math.PI * 2 * j / angular;
                positions.push(-xf, r * Math.cos(th), r * Math.sin(th));
            }
        }
        const ring = (i, j) => i * angular + (j % angular);
        const backOff = (radial + 1) * angular;
        for (let i = 0; i < radial; i++) {
            for (let j = 0; j < angular; j++) {
                const a = ring(i, j), b = ring(i, j + 1);
                const c = ring(i + 1, j), d = ring(i + 1, j + 1);
                indices.push(a, c, b, b, c, d);
                const e = backOff + a, f = backOff + b;
                const g = backOff + c, h = backOff + d;
                indices.push(e, f, g, f, h, g);
            }
        }
        // 側邊
        const edge = radial * angular;
        for (let j = 0; j < angular; j++) {
            const jn = (j + 1) % angular;
            const a = edge + j, b = edge + jn;
            const c = backOff + edge + j, d = backOff + edge + jn;
            indices.push(a, c, b, b, c, d);
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
    }

    function makeGlassMaterial() {
        return new THREE.MeshPhysicalMaterial({
            color: 0xbfe4ee,
            metalness: 0.05,
            roughness: 0.06,
            // 暗房裡真正的玻璃幾乎是黑的；留一點透射與冷色自發光，
            // 邊緣才讀得出來是一片玻璃，而不是一個黑色圓洞。
            transmission: 0.6,
            thickness: 2.4,
            ior: 1.5,
            clearcoat: 1,
            clearcoatRoughness: 0.04,
            envMapIntensity: 2.4,
            transparent: true,
            opacity: 0.56,
            emissive: 0x123c3a,
            emissiveIntensity: 0.5,
            side: THREE.DoubleSide,
        });
    }

    function buildLens() {
        lensGroup = new THREE.Group();
        lensGroup.position.set(0, K.AXIS_Y, 0);
        lensGroup.rotation.y = LENS_TILT;
        scene.add(lensGroup);

        lensMesh = new THREE.Mesh(buildLensGeometry('convex'), makeGlassMaterial());
        lensMesh.castShadow = false;
        lensMesh.receiveShadow = false;
        lensGroup.add(lensMesh);

        // 鏡環
        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(K.LENS_APERTURE / 2 + 0.18, 0.18, 10, 80),
            new THREE.MeshStandardMaterial({ color: 0x93a0b3, metalness: 0.95, roughness: 0.2 })
        );
        ring.rotation.y = Math.PI / 2;
        lensGroup.add(ring);

        const ring2 = new THREE.Mesh(
            new THREE.TorusGeometry(K.LENS_APERTURE / 2 + 0.02, 0.05, 8, 80),
            new THREE.MeshStandardMaterial({ color: 0xb08d57, metalness: 1, roughness: 0.28 })
        );
        ring2.rotation.y = Math.PI / 2;
        lensGroup.add(ring2);

        // 鏡環下方的黃銅銘牌
        plaqueMat = new THREE.MeshBasicMaterial({
            map: makePlaqueTexture('f = 10.0 cm'), toneMapped: false, transparent: true,
        });
        plaqueMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), plaqueMat);
        plaqueMesh.position.set(0, -K.LENS_APERTURE / 2 - 1.0, 1.6);
        lensGroup.add(plaqueMesh);

        // 支架（不隨鏡環轉）
        const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.26, 0.32, 8.2, 14),
            new THREE.MeshStandardMaterial({ color: 0x2a3038, metalness: 0.85, roughness: 0.35 })
        );
        post.position.set(0, 2 + 8.2 / 2, -1.8);
        post.castShadow = true;
        scene.add(post);

        const clampBase = new THREE.Mesh(
            new THREE.BoxGeometry(3.2, 1.1, 4.2),
            new THREE.MeshStandardMaterial({ color: 0x1c222a, metalness: 0.7, roughness: 0.45 })
        );
        clampBase.position.set(0, 2.55, -1.8);
        clampBase.castShadow = true;
        scene.add(clampBase);

        // 鏡環與支架之間的短臂
        const arm = new THREE.Mesh(
            new THREE.BoxGeometry(0.5, 0.5, 2.4),
            new THREE.MeshStandardMaterial({ color: 0x2a3038, metalness: 0.85, roughness: 0.35 })
        );
        arm.position.set(0, K.AXIS_Y - K.LENS_APERTURE / 2 - 0.3, -0.9);
        scene.add(arm);
    }

    function rebuildLens(type) {
        if (!lensMesh) return;
        lensMesh.geometry.dispose();
        lensMesh.geometry = buildLensGeometry(type);
        S.builtType = type;
    }

    function updatePlaque(f) {
        if (!plaqueMat) return;
        if (plaqueMat.map) plaqueMat.map.dispose();
        // 負號用真正的減號（−），和頁面上的 Minus 一致。
        const sign = f < 0 ? '−' : '';
        plaqueMat.map = makePlaqueTexture('f = ' + sign + Math.abs(f).toFixed(1) + ' cm');
        plaqueMat.needsUpdate = true;
        S.builtF = f;
    }

    function buildObject() {
        objectGroup = new THREE.Group();
        objectGroup.position.set(-15, K.AXIS_Y, 0);
        objectGroup.rotation.y = TILT;
        scene.add(objectGroup);

        // 燈箱
        const box = new THREE.Mesh(
            new THREE.BoxGeometry(3.2, K.OBJECT_H + 0.5, 5.2),
            new THREE.MeshStandardMaterial({ color: 0x10151c, roughness: 0.55, metalness: 0.35 })
        );
        box.position.set(-1.65, (K.OBJECT_H + 0.5) / 2, 0);
        box.castShadow = true;
        box.receiveShadow = true;
        objectGroup.add(box);

        // F 發光面
        ensureFCanvas();
        fTex = new THREE.CanvasTexture(fCanvas);
        fTex.colorSpace = THREE.SRGBColorSpace;
        fTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        fPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(4.2, K.OBJECT_H),
            new THREE.MeshBasicMaterial({
                map: fTex, transparent: true, side: THREE.DoubleSide,
                toneMapped: false, depthWrite: false,
            })
        );
        fPlane.position.set(0.02, K.OBJECT_H / 2, 0);
        fPlane.rotation.set(0, Math.PI / 2, S.pattern);  // 面向 +x（透鏡）
        objectGroup.add(fPlane);

        // 暖色光暈
        const glowCanvas = makeCanvas(256, 256);
        const gx = glowCanvas.getContext('2d');
        const gr = gx.createRadialGradient(128, 128, 4, 128, 128, 126);
        gr.addColorStop(0, 'rgba(255,205,140,.55)');
        gr.addColorStop(0.45, 'rgba(255,160,80,.16)');
        gr.addColorStop(1, 'rgba(255,140,60,0)');
        gx.fillStyle = gr;
        gx.fillRect(0, 0, 256, 256);
        const glowTex = new THREE.CanvasTexture(glowCanvas);
        glowTex.colorSpace = THREE.SRGBColorSpace;
        fGlow = new THREE.Sprite(new THREE.SpriteMaterial({
            map: glowTex, transparent: true, blending: THREE.AdditiveBlending,
            depthWrite: false, opacity: 0.75,
        }));
        fGlow.scale.set(13, 13, 1);
        fGlow.position.set(0.3, K.OBJECT_H * 0.55, 0);
        objectGroup.add(fGlow);

        // 燈箱的暖光
        fLight = new THREE.PointLight(0xff9a3d, 55, 80, 2);
        fLight.position.set(0.8, K.OBJECT_H * 0.55, 2.2);
        objectGroup.add(fLight);

        // 支架
        const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.3, K.AXIS_Y - 2, 14),
            new THREE.MeshStandardMaterial({ color: 0x2a3038, metalness: 0.85, roughness: 0.35 })
        );
        post.position.set(0, -(K.AXIS_Y - 2) / 2, -1.6);
        post.castShadow = true;
        objectGroup.add(post);

        const cup = new THREE.Mesh(
            new THREE.CylinderGeometry(1.9, 2.1, 0.55, 24),
            new THREE.MeshStandardMaterial({ color: 0x8a6a3f, metalness: 0.9, roughness: 0.32 })
        );
        cup.position.set(0, -0.28, 0);
        cup.castShadow = true;
        objectGroup.add(cup);

        const clampBase = new THREE.Mesh(
            new THREE.BoxGeometry(3.0, 1.0, 3.8),
            new THREE.MeshStandardMaterial({ color: 0x1c222a, metalness: 0.7, roughness: 0.45 })
        );
        clampBase.position.set(0, -(K.AXIS_Y - 2.5), -1.6);
        clampBase.castShadow = true;
        objectGroup.add(clampBase);

        // 燈箱側面的小銘牌
        const sidePlate = new THREE.Mesh(
            new THREE.PlaneGeometry(3.2, 0.9),
            new THREE.MeshBasicMaterial({
                map: makePlaqueTexture('F 光源'), toneMapped: false, transparent: true,
            })
        );
        sidePlate.position.set(-1.4, 1.2, 2.62);
        objectGroup.add(sidePlate);
    }

    function buildScreen() {
        screenGroup = new THREE.Group();
        screenGroup.position.set(36, K.AXIS_Y, 0);
        // 屏幕的正面朝 -x（向著透鏡），所以要往 +y 轉才轉向鏡頭；
        // 燈箱的正面朝 +x，用 TILT（-20°）就會轉向鏡頭。
        screenGroup.rotation.y = -TILT;
        scene.add(screenGroup);

        // 背框
        const frame = new THREE.Mesh(
            new THREE.BoxGeometry(0.6, K.SCREEN_H + 1.0, K.SCREEN_W + 1.0),
            new THREE.MeshStandardMaterial({ color: 0x171c24, metalness: 0.55, roughness: 0.5 })
        );
        frame.position.set(0.16, 0, 0);
        frame.castShadow = true;
        frame.receiveShadow = true;
        screenGroup.add(frame);

        // 卡紙：-x 面是正面
        paperTex = makePaperTexture();
        imageTex = new THREE.CanvasTexture(imageCanvas);
        imageTex.colorSpace = THREE.SRGBColorSpace;
        imageTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

        const side = new THREE.MeshStandardMaterial({ color: 0x201a13, roughness: 0.8, metalness: 0.05 });
        screenMat = new THREE.MeshStandardMaterial({
            map: paperTex,
            emissive: 0xffffff,
            emissiveMap: imageTex,
            emissiveIntensity: 1.55,
            roughness: 0.92,
            metalness: 0.0,
        });
        const card = new THREE.Mesh(
            new THREE.BoxGeometry(0.36, K.SCREEN_H, K.SCREEN_W),
            [side, screenMat, side, side, side, side]
        );
        card.castShadow = true;
        card.receiveShadow = true;
        screenGroup.add(card);

        // 支架
        const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.25, 0.31, K.AXIS_Y - 2, 14),
            new THREE.MeshStandardMaterial({ color: 0x2a3038, metalness: 0.85, roughness: 0.35 })
        );
        post.position.set(0, -(K.AXIS_Y - 2) / 2, -1.7);
        post.castShadow = true;
        screenGroup.add(post);

        const clampBase = new THREE.Mesh(
            new THREE.BoxGeometry(3.2, 1.1, 4.2),
            new THREE.MeshStandardMaterial({ color: 0x1c222a, metalness: 0.7, roughness: 0.45 })
        );
        clampBase.position.set(0, -(K.AXIS_Y - 2.55), -1.7);
        clampBase.castShadow = true;
        screenGroup.add(clampBase);

        // 卡紙上的小尺（左緣）
        const scaleStrip = new THREE.Mesh(
            new THREE.PlaneGeometry(1.2, K.SCREEN_H - 2),
            new THREE.MeshBasicMaterial({ map: makePlaqueTexture('cm'), transparent: true, opacity: 0.35, toneMapped: false })
        );
        scaleStrip.position.set(-0.2, 0, -K.SCREEN_W / 2 + 1.2);
        scaleStrip.rotation.y = -Math.PI / 2;
        screenGroup.add(scaleStrip);
    }

    function buildGhost() {
        ghostGroup = new THREE.Group();
        ghostGroup.position.set(-15, K.AXIS_Y, 0);
        ghostGroup.rotation.y = TILT;
        ghostGroup.visible = false;
        scene.add(ghostGroup);

        ghostPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(4.2, K.OBJECT_H),
            new THREE.MeshBasicMaterial({
                map: fTex, transparent: true, opacity: 0.26,
                side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
            })
        );
        ghostPlane.rotation.y = Math.PI / 2;
        ghostGroup.add(ghostPlane);

        // 虛像的虛線框（和 ghostPlane 同一個局部平面，不要再轉一次）
        const edges = new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.PlaneGeometry(4.2, K.OBJECT_H)),
            new THREE.LineDashedMaterial({
                color: 0x57d6c4, dashSize: 0.7, gapSize: 0.45,
                transparent: true, opacity: 0.75,
            })
        );
        edges.position.z = 0.02;
        edges.computeLineDistances();
        ghostPlane.add(edges);
    }

    function tubeBetween(a, b, radius, material) {
        const va = new THREE.Vector3(a.x, a.y, a.z || 0);
        const vb = new THREE.Vector3(b.x, b.y, b.z || 0);
        const dir = new THREE.Vector3().subVectors(vb, va);
        const len = dir.length();
        if (len < 1e-6) return null;
        const geo = new THREE.CylinderGeometry(radius, radius, len, 8, 1, true);
        const mesh = new THREE.Mesh(geo, material);
        mesh.position.copy(va).add(vb).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        return mesh;
    }

    function buildRays() {
        raysGroup = new THREE.Group();
        raysGroup.visible = false;
        scene.add(raysGroup);
    }

    function clearGroup(g) {
        if (!g) return;
        while (g.children.length) {
            const c = g.children.pop();
            if (c.geometry) c.geometry.dispose();
            if (c.material && c.material.dispose) c.material.dispose();
        }
    }

    function updateRays() {
        if (!raysGroup) return;
        clearGroup(raysGroup);
        if (!S.rays) { raysGroup.visible = false; return; }
        raysGroup.visible = true;

        const mat = new THREE.MeshBasicMaterial({
            color: 0xffc46a, transparent: true, opacity: 0.92,
            blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
        });
        const matVirt = new THREE.LineDashedMaterial({
            color: 0x57d6c4, dashSize: 0.65, gapSize: 0.42,
            transparent: true, opacity: 0.85, depthTest: false,
        });

        for (const r of state.rays) {
            const A = { x: r.objectPoint.x, y: r.objectPoint.y + K.AXIS_Y, z: 0 };
            const B = { x: r.lensPoint.x, y: r.lensPoint.y + K.AXIS_Y, z: 0 };
            const E = { x: r.end.x, y: r.end.y + K.AXIS_Y, z: 0 };
            const t1 = tubeBetween(A, B, 0.09, mat);
            const t2 = tubeBetween(B, E, 0.09, mat);
            if (t1) raysGroup.add(t1);
            if (t2) raysGroup.add(t2);
            const dot = new THREE.Mesh(
                new THREE.SphereGeometry(0.22, 10, 10),
                new THREE.MeshBasicMaterial({ color: 0xffe6b0, toneMapped: false })
            );
            dot.position.set(B.x, B.y, B.z);
            raysGroup.add(dot);

            if (r.virtualExtension) {
                const a = { x: r.virtualExtension.a.x, y: r.virtualExtension.a.y + K.AXIS_Y, z: 0 };
                const b = { x: r.virtualExtension.b.x, y: r.virtualExtension.b.y + K.AXIS_Y, z: 0 };
                const geo = new THREE.BufferGeometry().setFromPoints([
                    new THREE.Vector3(a.x, a.y, a.z),
                    new THREE.Vector3(b.x, b.y, b.z),
                ]);
                const line = new THREE.Line(geo, matVirt);
                line.computeLineDistances();
                raysGroup.add(line);
            }
        }

        // 像的位置與屏幕位置的亮點
        if (state.image && Number.isFinite(state.v)) {
            const im = new THREE.Mesh(
                new THREE.SphereGeometry(0.26, 12, 12),
                new THREE.MeshBasicMaterial({
                    color: state.virtual ? 0x57d6c4 : 0xffb454, toneMapped: false,
                })
            );
            im.position.set(state.v, K.AXIS_Y, 0);
            raysGroup.add(im);
        }
        const scr = new THREE.Mesh(
            new THREE.SphereGeometry(0.2, 12, 12),
            new THREE.MeshBasicMaterial({ color: 0x9fb8d8, toneMapped: false })
        );
        scr.position.set(state.d, K.AXIS_Y + K.SCREEN_H / 2 + 0.4, 0);
        raysGroup.add(scr);
    }

    function updateGhost() {
        if (!ghostGroup) return;
        const show = state.virtual && (S.reveal || S.eyeOpen || S.rays);
        ghostGroup.visible = show;
        if (!show) return;
        ghostGroup.position.x = state.v;
        const m = Math.max(0.05, state.virtualScale || 1);
        ghostPlane.scale.set(m, m, 1);
        ghostPlane.position.y = (K.OBJECT_H / 2) * m;
        ghostPlane.rotation.z = S.pattern;
        ghostPlane.material.opacity = 0.26;
    }

    // ======================================================================
    // 3D 標籤（HTML 投影）
    // ======================================================================

    function buildLabels() {
        const spec = [
            ['F', 'dim'], ['Fp', 'dim'], ['O', 'dim'],
            ['object', 'amber'], ['screen', 'dim'], ['image', 'teal'],
        ];
        for (const [key, cls] of spec) {
            const el = document.createElement('div');
            el.className = 'll-label ' + cls;
            el.textContent = key;
            els.labels.appendChild(el);
            labelEls[key] = el;
        }
    }

    function projectLabel(key, x, y, z, text, show) {
        const el = labelEls[key];
        if (!el) return;
        if (!show) { el.classList.remove('show'); return; }
        const v = new THREE.Vector3(x, y, z).project(camera);
        if (v.z > 1 || v.z < -1) { el.classList.remove('show'); return; }
        const sx = (v.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-v.y * 0.5 + 0.5) * window.innerHeight;
        if (sx < -40 || sx > window.innerWidth + 40 || sy < -40 || sy > window.innerHeight + 40) {
            el.classList.remove('show');
            return;
        }
        el.textContent = text;
        el.style.left = sx.toFixed(1) + 'px';
        el.style.top = sy.toFixed(1) + 'px';
        el.classList.add('show');
    }

    function updateLabelPositions() {
        if (!labelsAreOn()) {
            for (const k in labelEls) labelEls[k].classList.remove('show');
            return;
        }
        projectLabel('F', state.F.x, K.AXIS_Y - 1.2, 1.5, 'F', true);
        projectLabel('Fp', state.Fp.x, K.AXIS_Y - 1.2, 1.5, 'F′', true);
        projectLabel('O', 0, K.AXIS_Y - 1.2, 1.5, 'O', true);
        projectLabel('object', -state.u, K.AXIS_Y + K.OBJECT_H + 1.2, 1.5,
                     'F 光源 · u = ' + fmt(state.u) + ' cm', true);
        projectLabel('screen', state.d, K.AXIS_Y + K.SCREEN_H / 2 + 1.6, 1.5,
                     '屏幕 · d = ' + fmt(state.d) + ' cm', true);
        if (state.image && Number.isFinite(state.v)) {
            const label = state.virtual ? '虛像 · v = ' + fmt(state.v) + ' cm'
                                        : '像 · v = ' + fmt(state.v) + ' cm';
            // 實像的 v 常和屏幕的 d 很接近（對焦時兩者相等），標籤
            // 釘在像的位置就會整顆印在屏幕上、和「屏幕 · d」那顆
            // 混在一起。往物側退 8 cm、往上抬 4 cm，讀者仍然看得出
            // 它指的是像，但整顆離開屏幕。虛像在另一側，不需要退。
            const lx = state.virtual ? state.v : state.v - 8;
            const ly = K.AXIS_Y + state.hSigned * 0.5 + (state.virtual ? 0 : 4);
            projectLabel('image', lx, ly, 1.5, label, true);
        } else {
            projectLabel('image', 0, 0, 0, '', false);
        }
    }

    function labelsAreOn() {
        return S.mode === '3d' && S.rays && S.ready;
    }

    // ======================================================================
    // three.js 初始化
    // ======================================================================

    async function initThree() {
        try {
            THREE = await import(THREE_CDN);
        } catch (e) {
            fallback('three.js 模組載入失敗');
            return;
        }
        try {
            renderer = new THREE.WebGLRenderer({
                canvas: els.stage,
                antialias: true,
                powerPreference: 'high-performance',
            });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = 1.12;
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        } catch (e) {
            fallback('WebGL 未能啟動');
            return;
        }

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x07090d);
        camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);

        // 環境貼圖（玻璃反射用）
        const pmrem = new THREE.PMREMGenerator(renderer);
        envTex = makeEnvTexture();
        const envRT = pmrem.fromEquirectangular(envTex);
        scene.environment = envRT.texture;
        envTex.dispose();
        pmrem.dispose();

        woodTex = makeWoodTexture();
        metalTex = makeMetalTexture();

        addLights();
        buildRoom();
        buildLens();
        buildObject();
        buildScreen();
        buildGhost();
        buildRays();
        buildLabels();
        updateRays();

        S.ready = true;
        S.webgl = true;
        S.fallbackReason = null;
        els.schematicBtn.disabled = false;
        resize();

        // ⚠️ URL 的 u / d / type 只有在 S.ready 之後才套得到 3D 物件。
        // 少了這一步，?u=6 的燈箱會留在 −15、?d=30 的屏幕留在 36、
        // 凹透鏡還是凸的——分享連結全部畫錯，而畫面本身完全自洽。
        refresh();

        els.loading.classList.add('hide');
        applyQueryVisuals();

        if (window.__ticks) {
            setTimeout(() => runTicks(window.__ticks | 0), 650);
        }

        requestAnimationFrame(loop);
    }

    function fallback(reason) {
        S.fallbackReason = reason;
        S.webgl = false;
        S.mode = 'schematic';
        els.body.classList.add('mode-schematic');
        els.schematicBtn.textContent = '3D 不可用';
        els.schematicBtn.disabled = true;
        els.loading.classList.add('hide');
        updateUI();
        drawSchematic();
        toast('3D 場景未能啟動（' + reason + '），已切到光路示意圖。');
    }

    // ======================================================================
    // 螢幕尺寸 / 相機
    // ======================================================================

    // 標題區是 fixed 的，高度會隨視窗寬度（clamp 字級）與字體載入改變；
    // 任務卡不能寫死 top，否則會壓到副標「暗房裡的光學桌…」。
    function layoutTaskCard() {
        if (!els.taskCard) return;
        const top = document.querySelector('.ll-top');
        if (!top) return;
        const r = top.getBoundingClientRect();
        els.taskCard.style.top = Math.round(r.bottom + 12) + 'px';
    }

    function applyCamera(fit) {
        camera.left = fit.left;
        camera.right = fit.right;
        camera.top = fit.top;
        camera.bottom = fit.bottom;
        camera.position.set(fit.position.x, fit.position.y, fit.position.z);
        camera.lookAt(fit.target.x, fit.target.y, fit.target.z);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld(true);
        S.viewW = fit.viewW;
    }

    function resize() {
        layoutTaskCard();
        if (renderer) {
            renderer.setSize(window.innerWidth, window.innerHeight, false);
        }
        if (camera) {
            const aspect = window.innerWidth / Math.max(1, window.innerHeight);
            let fit = K.cameraFit(aspect);
            applyCamera(fit);

            // ⚠️ 讀數面板是 fixed 的，相機不知道它存在。矮視窗時它會
            // 蓋住軌道正面的尺，而所有「桌子在不在畫面裡」的斷言都
            // 是相對的、看不到 fixed 浮層。這裡量「尺的最低一列」在
            // 畫面上的位置，和面板上緣相比，差多少就把整個視錐往下
            // 搬多少（桌子因此往上抬）。
            const hud = document.querySelector('.ll-hud');
            if (hud && getComputedStyle(hud).display !== 'none') {
                const hr = hud.getBoundingClientRect();
                if (hr.height > 0) {
                    // 尺的平面在 y = 1.15、z = 3.06（軌道正面），高 2.15。
                    // 取它的下緣（y≈0.08），這樣抬完連數字的下緣都在
                    // 面板上方，不只是尺的中心。
                    const p = new THREE.Vector3(K.RAIL_X0 + 3, 0.08, 3.06).project(camera);
                    const rulerY = (1 - p.y) / 2 * window.innerHeight;
                    const need = rulerY - hr.top + 8;
                    if (need > 0) {
                        const liftFrac = Math.min(need / window.innerHeight, 0.14);
                        fit = K.cameraFit(aspect, liftFrac);
                        applyCamera(fit);
                    }
                }
            }
        }
        if (S.mode === 'schematic') drawSchematic();
        updateLabelPositions();
    }

    // ======================================================================
    // 狀態更新
    // ======================================================================

    function refresh() {
        S.u = clamp(S.u, K.U_MIN, K.U_MAX);
        S.d = clamp(S.d, K.D_MIN, K.D_MAX);
        S.f = clamp(S.f, K.F_MIN, K.F_MAX);
        state = K.stateFor({
            type: S.type, u: S.u, f: S.f, d: S.d,
            h: K.OBJECT_H, aperture: K.LENS_APERTURE,
        });

        if (S.ready) {
            if (S.builtType !== state.type) rebuildLens(state.type);
            // 銘牌吃「帶號」的焦距：凹透鏡要顯示 −10.0，不是 +10.0。
            // 原本的 S.builtF !== null 是死鎖（buildLens 沒有設它），
            // 所以銘牌永遠停在 10.0。
            if (S.builtF !== state.fSigned) updatePlaque(state.fSigned);
            objectGroup.position.x = -state.u;
            screenGroup.position.x = state.d;
            if (fPlane) fPlane.rotation.z = S.pattern;
            updateScreenTexture();
            updateGhost();
            updateRays();
        } else {
            updateScreenTexture();
        }

        updateHUD();
        updateUI();
        if (S.mode === 'schematic') drawSchematic();
        checkFocusEvents();
        updateTask();
        if (S.mode === '3d') updateLabelPositions();
    }

    function natureShort(st) {
        if (st.infinite) return '不成像';
        if (st.virtual) return st.type === 'convex' ? '正立放大' : '正立縮小';
        const size = Math.abs(st.M) > 1.02 ? '放大'
                   : Math.abs(st.M) < 0.98 ? '縮小' : '等大';
        return '倒立' + size;
    }

    function updateHUD() {
        const st = state;
        els.hudU.innerHTML = unitHtml(st.u, 1);
        els.hudD.innerHTML = unitHtml(st.d, 1);
        els.hudF.innerHTML = unitHtml(st.f, 1);

        // 虛像沒有「找到它」這個任務（屏幕永遠接不到），所以 v / M / h′
        // 直接顯示；不然 HUD 會寫「先找像」，而畫布上明明印著 v = −15。
        const reveal = S.reveal || st.focused || st.virtual;
        if (st.infinite) {
            els.hudV.innerHTML = '∞';
            els.hudV.className = 'v amber';
            els.hudM.textContent = '—';
            els.hudM.className = 'v muted';
            els.hudHp.textContent = '—';
            els.hudHp.className = 'v muted';
            els.hudNature.textContent = '不成像';
            els.hudNature.className = 'v amber';
        } else if (reveal) {
            els.hudV.innerHTML = unitHtml(st.v, 1);
            els.hudV.className = 'v ' + (st.dNearV ? 'teal' : '');
            els.hudM.textContent = fmt(st.M, 2);
            els.hudM.className = 'v ' + (st.M < 0 ? 'amber' : 'teal');
            els.hudHp.innerHTML = unitHtml(st.hSigned, 1);
            els.hudHp.className = 'v ' + (st.hSigned < 0 ? 'amber' : 'teal');
            els.hudNature.textContent = natureShort(st);
            els.hudNature.className = 'v ' + (st.virtual ? 'teal' : '');
        } else {
            els.hudV.textContent = '—';
            els.hudV.className = 'v muted';
            els.hudM.textContent = '—';
            els.hudM.className = 'v muted';
            els.hudHp.textContent = '—';
            els.hudHp.className = 'v muted';
            els.hudNature.textContent = '先找像';
            els.hudNature.className = 'v muted';
        }

        const b = st.blur;
        els.hudB.innerHTML = unitHtml(b, 2);

        let status = '失焦';
        let statusColor = '#ffb454';
        if (st.infinite) { status = '不成像'; statusColor = '#ffb454'; }
        else if (st.virtual) { status = '虛像'; statusColor = '#57d6c4'; }
        else if (st.focused) { status = '清晰'; statusColor = '#57d6c4'; }
        else if (st.imageOffRail) { status = '像在範圍外'; statusColor = '#ff6b6b'; }
        els.hudStatus.textContent = status;
        if (S.mode === 'schematic') {
            // 同一個語意、深一階的顏色（淺色面板上的對比度）。
            statusColor = status === '清晰' || status === '虛像' ? '#0f766e'
                : status === '像在範圍外' ? '#b91c1c' : '#b45309';
        }
        els.hudStatus.style.color = statusColor;

        // 清晰度的公式只有一個家：kit 的 focusQuality()。2D 示意圖在
        // 窄螢幕上的小指示條也吃同一支。
        const pct = st.focused ? 100 : Math.round(K.focusQuality(st) * 100);
        els.hudFocus.textContent = pct + '%';
        els.focusFill.style.width = pct + '%';

        let note = '';
        let warn = false;
        if (st.infinite) {
            note = '出射光平行，屏幕上只剩一塊光斑。';
            warn = true;
        } else if (st.virtual) {
            note = '屏幕怎麼移都不會清楚——這是虛像，用眼睛看。';
            warn = true;
        } else if (st.imageOffRail) {
            note = `像在 v = ${fmt(st.v)} cm，已經超出屏幕範圍。`;
            warn = true;
        } else if (st.focused) {
            note = '找到了。屏幕位置 d 就是像距 v。';
        } else if (st.real) {
            const dir = st.d < st.v ? '右' : '左';
            note = `把屏幕往${dir}移，讓 b 變小。`;
        }
        els.focusNote.innerHTML = note;
        els.focusNote.className = 'll-focus-note' + (warn ? ' warn' : '');
    }

    function updateUI() {
        $$('#typeSeg .ll-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.type === S.type);
        });
        $$('#fSeg .ll-btn').forEach(b => {
            b.classList.toggle('active', Number(b.dataset.f) === S.f);
        });
        els.raysBtn.classList.toggle('active', S.rays);
        els.raysBtn.textContent = S.rays ? '收起光路' : '光路疊加';
        els.revealBtn.classList.toggle('on', S.reveal);
        els.revealBtn.textContent = S.reveal ? '隱藏理論值' : '顯示理論值';
        els.rotateBtn.classList.toggle('active', S.pattern !== 0);
        els.rotateBtn.textContent = S.pattern ? '把 F 轉回 0°' : '把 F 轉 180°';
        els.schematicBtn.classList.toggle('active', S.mode === 'schematic');
        els.schematicBtn.textContent = S.mode === 'schematic'
            ? '回到真實場景' : '切到光路示意圖';
        els.eyeBtn.disabled = !state.virtual;
        els.eyeBtn.textContent = state.virtual ? '眼睛看虛像'
            : (state.infinite ? '不成像' : '實像用屏幕接');
        els.notebookBtn.classList.toggle('active', els.notebookDrawer.classList.contains('open'));
        els.nbBadge.textContent = String(S.notebook.length);
        els.uSlider.value = String(S.u);
        els.dSlider.value = String(S.d);
        els.uOut.textContent = fmt(S.u) + ' cm';
        els.dOut.textContent = fmt(S.d) + ' cm';
        els.body.classList.toggle('mode-schematic', S.mode === 'schematic');
    }

    function updateTask() {
        const d = S.done;
        const total = Object.keys(d).length;
        const n = Object.values(d).filter(Boolean).length;
        els.taskCount.textContent = n + ' / ' + total;
        const dots = els.taskDots.children;
        for (let i = 0; i < dots.length; i++) {
            const key = ['focus', 'moved', 'rotate', 'rows', 'infinite', 'eye', 'concave'][i];
            dots[i].classList.toggle('done', !!d[key]);
        }

        let line = '';
        if (state.infinite) {
            line = 'u = f：出射光平行，屏幕上只剩孔徑大小的光斑。<b>把光源移開焦點</b>才有像。';
        } else if (state.virtual) {
            if (state.type === 'concave') {
                line = d.eye
                    ? '凹透鏡的虛像：永遠正立、縮小。屏幕接不到——這就是凹透鏡。'
                    : '凹透鏡：屏幕放哪裡都接不到。按 <b>眼睛看虛像</b>。';
            } else {
                line = d.eye
                    ? '虛像看過了：正立、' + (Math.abs(state.M) > 1 ? '放大' : '縮小')
                      + '。把光源移到 u &gt; f 找實像，或換凹透鏡。'
                    : '屏幕接不到像——這是<b>虛像</b>。按 <b>眼睛看虛像</b>，或把光源移到 u &gt; f。';
            }
        } else if (!d.focus) {
            line = '屏幕上的 F 現在是模糊的。<b>拖動屏幕</b>，找到最清楚的位置。';
        } else if (!d.moved) {
            line = '找到了。把 <b>F 光源</b>往左或往右移，再看屏幕要往哪邊跑。';
        } else if (!d.rotate) {
            line = '屏幕上的 F 和原來哪裡不一樣？按 <b>把 F 轉 180°</b> 看看。';
        } else if (!d.rows) {
            line = '再找兩組清楚的像（會自動記進筆記本），集滿三列。';
        } else if (!d.infinite) {
            line = '把光源推到透鏡的焦點上（<b>u = f</b>）。屏幕會發生什麼事？';
        } else if (!d.eye) {
            line = '把光源放進焦距內（<b>u &lt; f</b>）。屏幕接不到，按 <b>眼睛看虛像</b>。';
        } else if (!d.concave) {
            line = '換上 <b>凹透鏡</b>。屏幕還找得到清楚的像嗎？';
        } else {
            line = '主要現象都看過了。打開 <b>實驗筆記本</b>，看看 <b>1/u + 1/d</b> 那一欄。';
        }
        els.taskLine.innerHTML = line;

        // 沒有虛像時，眼睛按鈕要說清楚為什麼不能按
        if (!state.virtual) {
            els.eyeBtn.title = state.infinite
                ? 'u = f 時不成像，眼睛也看不到清楚的像。'
                : '實像用屏幕承接；虛像才用眼睛看。';
        } else {
            els.eyeBtn.title = '打開眼睛視圖，看看屏幕接不到的虛像。';
        }
    }

    // ======================================================================
    // 對焦事件 / 筆記本
    // ======================================================================

    function focusKey() {
        return [S.type, S.f, S.u.toFixed(2), S.d.toFixed(2)].join('|');
    }

    function checkFocusEvents() {
        const st = state;
        const key = focusKey();
        const rising = st.focused && !S.prevFocused;
        const newFocus = st.focused && key !== S.lastFocusKey;

        if (rising || newFocus) {
            if (!S.done.focus) {
                S.done.focus = true;
                S.firstFocusU = S.u;
                S.reveal = true;
                toast(`找到了：屏幕 d = ${fmt(st.d)} cm，像 v = ${fmt(st.v)} cm。`);
            } else {
                if (S.firstFocusU != null && Math.abs(S.u - S.firstFocusU) >= 3) {
                    S.done.moved = true;
                }
                if (S.pattern !== 0) S.done.rotate = true;
            }
            S.lastFocusKey = key;
            recordRow(false);
        }
        S.prevFocused = st.focused;

        if (st.infinite) {
            if (!S.done.infinite) {
                S.done.infinite = true;
                toast('u = f：出射光平行，屏幕上只剩孔徑大小的光斑。不成像。');
                S.reveal = true;
            }
        }
        if (S.type === 'concave') S.done.concave = true;
        if (S.pattern !== 0 && st.focused) S.done.rotate = true;
        if (S.realRows >= 3) S.done.rows = true;
    }

    function recordRow(manual) {
        if (manual && state.focused) {
            const last = S.notebook[S.notebook.length - 1];
            if (last && last.focused && last.type === state.type
                && Math.abs(last.u - state.u) < 0.01
                && Math.abs(last.d - state.d) < 0.01) {
                toast('這一組已經在筆記本裡了。');
                return;
            }
        }
        const row = K.notebookRow(state);
        row.manual = !!manual;
        row.when = Date.now();
        S.notebook.push(row);
        if (state.real && state.focused) S.realRows++;
        if (S.realRows >= 3) S.done.rows = true;
        updateNotebook();
        updateUI();
        updateTask();
    }

    function updateNotebook() {
        const rows = S.notebook;
        if (!rows.length) {
            els.nbBody.innerHTML = '<tr><td colspan="6" class="empty">還沒有紀錄。拖動屏幕，找到清楚的像。</td></tr>';
        } else {
            els.nbBody.innerHTML = rows.map((r, i) => {
                const isVirt = r.infinite || r.virtual;
                const sum = (r.measuredSum == null || isVirt)
                    ? '—' : r.measuredSum.toFixed(4);
                return `<tr class="${isVirt ? '' : 'hl'}">
                    <td>${i + 1}</td>
                    <td>${fmt(r.u)}</td>
                    <td>${fmt(r.d)}</td>
                    <td>${r.infinite ? '∞' : fmt(r.v)}</td>
                    <td>${r.infinite ? '—' : fmt(r.M, 2)}</td>
                    <td>${sum}</td>
                </tr>`;
            }).join('');
        }
        if (S.realRows >= 3) {
            els.nbFormula.className = 'll-formula';
            els.nbFormula.innerHTML =
                '$$\\frac{1}{u}+\\frac{1}{v}=\\frac{1}{f}$$'
                + '<div class="ll-note" style="color:#93a4c3">三組資料的 1/u + 1/d 都指向同一個和；'
                + '對焦時 d ≈ v，所以它也就是 1/f。</div>';
            if (window.MathJax && MathJax.typesetPromise) {
                MathJax.typesetPromise([els.nbFormula]).catch(() => {});
            }
        } else {
            els.nbFormula.className = 'll-formula locked';
            els.nbFormula.textContent = `再找到 ${3 - S.realRows} 組清楚的像，公式會出現在這裡。`;
        }
        els.nbBadge.textContent = String(rows.length);
    }

    function clearNotebook() {
        S.notebook = [];
        S.realRows = 0;
        S.done.rows = false;
        updateNotebook();
        updateUI();
        updateTask();
        toast('筆記本已清空。');
    }

    // ======================================================================
    // 眼睛視圖
    // ======================================================================

    function openEye() {
        if (!state.virtual) {
            toast(state.infinite
                ? 'u = f 時不成像，眼睛看不到清楚的像。'
                : '實像用屏幕承接；虛像才用眼睛看。');
            return;
        }
        S.eyeOpen = true;
        S.eyeUsed = true;
        S.done.eye = true;
        drawEye();
        els.eyeModal.classList.add('open');
        updateTask();
        updateGhost();
    }

    function closeEye() {
        S.eyeOpen = false;
        els.eyeModal.classList.remove('open');
        updateGhost();
    }

    function drawEye() {
        const c = els.eyeCanvas;
        const x = c.getContext('2d');
        const W = c.width, H = c.height;
        x.clearRect(0, 0, W, H);

        const bg = x.createRadialGradient(W * 0.38, H * 0.32, 20, W / 2, H / 2, W * 0.62);
        bg.addColorStop(0, '#1b2739');
        bg.addColorStop(0.6, '#0b1019');
        bg.addColorStop(1, '#05070b');
        x.fillStyle = bg;
        x.fillRect(0, 0, W, H);

        // 透鏡邊緣
        x.strokeStyle = 'rgba(120,190,255,.18)';
        x.lineWidth = 10;
        x.beginPath(); x.arc(W / 2, H / 2, W * 0.47, 0, Math.PI * 2); x.stroke();
        x.strokeStyle = 'rgba(255,255,255,.08)';
        x.lineWidth = 2;
        x.beginPath(); x.arc(W / 2, H / 2, W * 0.46, 0, Math.PI * 2); x.stroke();

        if (!state.virtual) {
            x.fillStyle = 'rgba(255,255,255,.55)';
            x.font = '600 30px Inter, Arial, sans-serif';
            x.textAlign = 'center';
            x.fillText('沒有虛像', W / 2, H / 2);
            return;
        }

        const m = state.virtualScale || 1;
        // 視野直徑約 18 cm；F 的高度是 |M|·6 cm。太大的像先縮到
        // 圓裡（不然 F 的頭會被視野切掉），但資訊列仍標示真實倍率。
        const pxPerCm = W / 18;
        const fh = Math.min(W * 0.94, m * K.OBJECT_H * pxPerCm);
        const fw = fh * (512 / 768);
        x.save();
        x.translate(W / 2, H / 2);
        x.rotate(S.pattern);
        x.globalAlpha = 0.94;
        x.shadowColor = 'rgba(255,180,90,.8)';
        x.shadowBlur = 26;
        x.drawImage(ensureFCanvas(), -fw / 2, -fh / 2, fw, fh);
        x.restore();

        const word = state.type === 'convex' ? '正立、放大' : '正立、縮小';
        els.eyeInfo.innerHTML = `<b>${word}</b>　·　M = ${fmt(state.M, 2)}`
            + (m * K.OBJECT_H > 18 ? '　·　超出視野' : '');
    }

    // ======================================================================
    // 2D 示意圖（也是 WebGL 的 fallback）
    // ======================================================================

    function drawSchematic() {
        const c = els.schematic;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = window.innerWidth, h = window.innerHeight;
        if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
            c.width = Math.round(w * dpr);
            c.height = Math.round(h * dpr);
        }
        c.style.width = w + 'px';
        c.style.height = h + 'px';
        const x = c.getContext('2d');
        x.setTransform(dpr, 0, 0, dpr, 0, 0);
        x.clearRect(0, 0, w, h);

        const narrow = w < 980;
        // 軌道是橫貫整張圖的；讀數面板只要蓋到左端，光源底下那一段
        // 尺就讀不到。面板是 fixed 的，直接量它的上緣，把整張示意圖
        // 抬到它上面，而不是猜一個常數（面板的高度隨視窗變）。
        let bottom = h - (narrow ? 118 : 92);
        const hudEl = document.querySelector('.ll-hud');
        if (hudEl && getComputedStyle(hudEl).display !== 'none') {
            const hr = hudEl.getBoundingClientRect();
            // 34 不是裝飾：刻度數字畫在軌道下方約 22px、字高 11px。
            // 留 30 時數字下緣只剩 5px，再小一點就切到了。
            if (hr.height > 0) bottom = Math.min(bottom, hr.top - 34);
        }
        // 窄版的讀數面板收起來了，但器材列變成底部橫條；不量的話
        // 示意圖的軌道會鑽到橫條底下（短視窗時特別明顯）。
        if (narrow) {
            const gearEl = document.querySelector('.ll-gear');
            if (gearEl) {
                const gr = gearEl.getBoundingClientRect();
                if (gr.height > 0) bottom = Math.min(bottom, gr.top - 12);
            }
        }
        // 虛像在物這一側、世界 y 最高（正立、放大），而任務卡正好壓在
        // 畫布左上；u < f 這一課的主角就是虛像，不能讓它躲在卡下。
        // 窄版的任務卡更寬、離畫布更近，所以一律讓開它。
        let topY = 118;
        const taskEl = document.querySelector('.ll-task');
        if (taskEl && (narrow || (state && state.virtual))) {
            topY = Math.max(topY, taskEl.getBoundingClientRect().bottom + 10);
        }
        const area = {
            x0: 42,
            y0: topY,
            x1: w - (narrow ? 42 : 238),
            y1: bottom,
        };
        const fit = K.schematicFitArea(w, h, area);
        const X = fit.x, Y = fit.y;
        S.schematicArea = area;
        S.schematicScale = fit.scale;

        // 紙面
        x.fillStyle = '#f4efe4';
        x.fillRect(0, 0, w, h);

        // 方格紙（只在桌子範圍）
        x.strokeStyle = 'rgba(95,82,60,.09)';
        x.lineWidth = 1;
        for (let gx = K.RAIL_X0; gx <= K.RAIL_X1; gx += 2) {
            x.beginPath(); x.moveTo(X(gx), Y(0)); x.lineTo(X(gx), Y(32)); x.stroke();
        }
        for (let gy = 0; gy <= 32; gy += 2) {
            x.beginPath(); x.moveTo(X(K.RAIL_X0), Y(gy)); x.lineTo(X(K.RAIL_X1), Y(gy)); x.stroke();
        }

        // 軌道
        const railY = Y(0);
        x.strokeStyle = '#2c3038';
        x.lineWidth = 3;
        x.beginPath(); x.moveTo(X(K.RAIL_X0), railY); x.lineTo(X(K.RAIL_X1), railY); x.stroke();
        for (let cm = K.RAIL_X0; cm <= K.RAIL_X1; cm++) {
            const major = cm % 5 === 0;
            x.fillStyle = '#2c3038';
            x.fillRect(X(cm) - (major ? 1 : 0.5), railY - (major ? 12 : 6), major ? 2 : 1, major ? 12 : 6);
            if (major && cm % 10 === 0) {
                x.fillStyle = cm === 0 ? '#b45309' : '#6b7280';
                x.font = '600 11px Inter, Arial, sans-serif';
                x.textAlign = 'center';
                x.fillText(String(cm), X(cm), railY + 22);
            }
        }
        x.fillStyle = '#6b7280';
        x.font = '600 11px Inter, Arial, sans-serif';
        x.textAlign = 'right';
        x.fillText('光學軌道（cm，從透鏡量起）', X(K.RAIL_X1), railY + 38);

        // 主軸
        x.save();
        x.setLineDash([7, 6]);
        x.strokeStyle = 'rgba(60,60,60,.35)';
        x.lineWidth = 1.2;
        x.beginPath(); x.moveTo(X(K.RAIL_X0), Y(K.AXIS_Y)); x.lineTo(X(K.RAIL_X1), Y(K.AXIS_Y)); x.stroke();
        x.restore();

        // 透鏡
        drawSchematicLens(x, X(0), Y(K.AXIS_Y), fit.scale * (K.LENS_APERTURE / 2), state.type);

        const fy = Y(K.AXIS_Y);

        // 光源
        const objectHit = drawSchematicObject(x, X(-state.u), fy,
            fit.scale * K.OBJECT_H, state.pattern, state.u);

        // 屏幕
        const screenHit = drawSchematicScreen(x, X(state.d), fit.scale,
            state, imageCanvas, Y);

        // F / F′ / O 要畫在光源與屏幕「之後」：u = f 時物正好在 F 上，
        // 先畫的話 F 的點和字母會被燈箱整塊蓋掉，學生看不到「物在焦點」。
        // u≈f 時另外墊一張小白籤，不然深灰字壓在深色燈箱上讀不到。
        const fAtObject = Math.abs(state.u - state.f) < 0.6;
        drawPointLabel(x, X(-state.f), fy, 'F', '#374151', fAtObject);
        drawPointLabel(x, X(state.f), fy, 'F′', '#374151');
        drawPointLabel(x, X(0), fy, 'O', '#374151');

        // 2D 模式也要能拖：手機上滑桿是收起來的，沒有這個就只能看不能做。
        S.schematicScale = fit.scale;
        S.hit2 = { object: objectHit, screen: screenHit };

        // 光線
        for (const r of state.rays) {
            const A = { x: X(r.objectPoint.x), y: Y(r.objectPoint.y + K.AXIS_Y) };
            const B = { x: X(r.lensPoint.x), y: Y(r.lensPoint.y + K.AXIS_Y) };
            const E = { x: X(r.end.x), y: Y(r.end.y + K.AXIS_Y) };
            drawRay(x, A, B, '#c2410c', false);
            drawRay(x, B, E, '#c2410c', false);
            if (r.virtualExtension) {
                drawRay(x,
                    { x: X(r.virtualExtension.a.x), y: Y(r.virtualExtension.a.y + K.AXIS_Y) },
                    { x: X(r.virtualExtension.b.x), y: Y(r.virtualExtension.b.y + K.AXIS_Y) },
                    '#0f766e', true);
            }
        }

        // 像（實像在空氣中或屏幕上；虛像在物側）
        if (state.image && Number.isFinite(state.v)) {
            const imgH = fit.scale * Math.abs(state.hSigned);
            if (state.virtual) {
                drawSchematicF(x, X(state.v), fy, imgH, '#0f766e', false, true, S.pattern, true);
                x.fillStyle = '#0f766e';
                x.font = '600 12px Inter, Arial, sans-serif';
                x.textAlign = 'center';
                x.fillText('虛像', X(state.v), fy - imgH - 12);
            } else {
                const onScreen = Math.abs(state.d - state.v) <= 0.05;
                if (!onScreen) {
                    drawSchematicF(x, X(state.v), fy, imgH, '#b45309', true, true, S.pattern, false);
                    x.fillStyle = '#b45309';
                    x.font = '600 12px Inter, Arial, sans-serif';
                    x.textAlign = 'center';
                    // 值交給下面的 v 尺寸線，這裡只標「像」，避免和 d/v 的數字撞在一起。
                    x.fillText('像', X(state.v), fy - 10);
                }
            }
        }

        // 尺寸線
        drawDim(x, X(-state.u), X(0), Y(7.2), 'u = ' + fmt(state.u) + ' cm', '#c2410c');
        drawDim(x, X(0), X(state.d), Y(3.6), 'd = ' + fmt(state.d) + ' cm', '#374151', 0.78);
        if (state.image && Number.isFinite(state.v)) {
            drawDim(x, X(0), X(state.v), Y(5.4), 'v = ' + fmt(state.v) + ' cm',
                state.virtual ? '#0f766e' : '#b45309', 0.22);
        }

        // 圖例與狀態句放在示意圖上方的空白帶。左邊的任務卡會蓋掉
        // canvas 左上角，所以起點要從任務卡右緣（約 350px）之後開始。
        // 手機寬度不夠，這一帶會被任務卡和螢幕邊緣吃掉，直接不畫。
        if (w >= 720) {
            const midX = (Math.max(area.x0, 350) + area.x1) / 2;
            const legendY = area.y0 + 16;
            const lx = midX - 110;
            x.font = '600 12px Inter, Arial, sans-serif';
            x.textAlign = 'left';
            x.fillStyle = '#c2410c';
            x.fillRect(lx, legendY - 4, 18, 3);
            x.fillText('實際光線', lx + 25, legendY + 2);
            // 沒有延長線時不要留一個指不到東西的圖例。
            if (state.rays.some(function (r) { return r.virtualExtension; })) {
                x.fillStyle = '#0f766e';
                x.fillRect(lx + 96, legendY - 4, 18, 3);
                x.fillText('虛像／延長線', lx + 121, legendY + 2);
            }

            // 狀態句
            const note = schematicNote();
            x.fillStyle = '#374151';
            x.font = '600 12.5px Inter, Arial, sans-serif';
            x.textAlign = 'center';
            x.fillText(note, midX, area.y0 + 44);
        }

        // 窄版（≤980px）沒有讀數面板，3D 的「清晰度」在這裡也沒有
        // 別的地方看得到。畫布右上角留一顆小徽章，數字來源和 HUD
        // 同一個 K.focusQuality()，不另外算。
        if (hudEl && getComputedStyle(hudEl).display === 'none') {
            const pct = state.focused ? 100 : Math.round(K.focusQuality(state) * 100);
            const word = state.infinite ? '不成像'
                : state.virtual ? '虛像'
                : state.focused ? '清晰 ' + pct + '%'
                : '失焦 ' + pct + '%';
            const tint = state.focused ? '#0f766e'
                : state.virtual ? '#0f766e' : '#b45309';
            // 720px 以上那兩行圖例／狀態句會用到 y0+2…+44，徽章往下挪。
            const badgeY = w >= 720 ? area.y0 + 62 : area.y0 + 2;
            x.save();
            x.font = '700 12px Inter, Arial, sans-serif';
            x.textAlign = 'right';
            const tw = x.measureText(word).width + 18;
            x.fillStyle = 'rgba(255,255,255,0.92)';
            x.strokeStyle = tint;
            x.lineWidth = 1.2;
            x.beginPath();
            x.roundRect(area.x1 - tw - 4, badgeY, tw, 22, 6);
            x.fill();
            x.stroke();
            x.fillStyle = tint;
            x.fillText(word, area.x1 - 13, badgeY + 15);
            x.restore();
        }
    }

    function schematicNote() {
        if (state.infinite) return 'u = f：出射光平行，屏幕上是孔徑大小的光斑——不成像。';
        if (state.virtual) return 'v < 0：虛像在物這一側，屏幕接不到；眼睛才看得到。';
        if (state.focused) return 'd = v：屏幕在像的位置，像最清楚。';
        if (state.imageOffRail) return '像的位置 v 已經超出屏幕範圍。';
        return '屏幕不在像的位置：像還在 v，屏幕上只是模糊的投影。';
    }

    function drawSchematicLens(x, cx, cy, halfH, type) {
        const w = Math.max(5, halfH * 0.18);
        x.save();
        x.beginPath();
        if (type === 'concave') {
            x.moveTo(cx - w * 0.5, cy - halfH);
            x.quadraticCurveTo(cx + w * 0.7, cy, cx - w * 0.5, cy + halfH);
            x.lineTo(cx + w * 0.5, cy + halfH);
            x.quadraticCurveTo(cx - w * 0.7, cy, cx + w * 0.5, cy - halfH);
        } else {
            x.moveTo(cx, cy - halfH);
            x.quadraticCurveTo(cx - w * 1.7, cy, cx, cy + halfH);
            x.quadraticCurveTo(cx + w * 1.7, cy, cx, cy - halfH);
        }
        x.closePath();
        x.fillStyle = 'rgba(96, 165, 250, .18)';
        x.fill();
        x.strokeStyle = 'rgba(37, 99, 235, .75)';
        x.lineWidth = 2;
        x.stroke();
        x.restore();
    }

    function drawSchematicObject(x, cx, cy, h, pattern, u) {
        // 燈箱
        x.save();
        x.fillStyle = '#1f2937';
        roundRect(x, cx - h * 0.22, cy - h - 6, h * 0.44, h + 12, 3);
        x.fill();
        x.fillStyle = 'rgba(255, 190, 100, .20)';
        roundRect(x, cx - h * 0.18, cy - h - 2, h * 0.36, h + 4, 2);
        x.fill();
        // 物體上的 F 是繞自己的中心轉（和 3D 的燈箱一致）。
        drawSchematicF(x, cx, cy, h * 0.82, '#b45309', false, false, pattern, true);
        x.fillStyle = '#6b7280';
        x.font = '600 11px Inter, Arial, sans-serif';
        x.textAlign = 'center';
        x.fillText('F 光源', cx, cy + 18);
        x.restore();
        return { x0: cx - h * 0.28, x1: cx + h * 0.28, y0: cy - h - 10, y1: cy + 22 };
    }

    function drawSchematicScreen(x, cx, scale, st, imgCanvas, Y) {
        const top = Y(30);
        const bottom = Y(2);
        const halfW = Math.max(9, scale * 1.15);
        x.save();
        x.fillStyle = '#fbf8f0';
        x.strokeStyle = st.focused ? '#0f766e' : '#374151';
        x.lineWidth = st.focused ? 3 : 2;
        if (st.focused) {
            x.shadowColor = 'rgba(15,118,110,.45)';
            x.shadowBlur = 12;
        }
        roundRect(x, cx - halfW, top, halfW * 2, bottom - top, 3);
        x.fill();
        x.stroke();
        x.shadowBlur = 0;
        // 屏幕上的像
        x.save();
        roundRect(x, cx - halfW + 2, top + 2, halfW * 2 - 4, bottom - top - 4, 2);
        x.clip();
        x.globalAlpha = st.infinite ? 0.25 : (st.virtual ? 0.18 : 0.95);
        x.drawImage(imgCanvas, cx - halfW + 2, top + 2, halfW * 2 - 4, bottom - top - 4);
        x.restore();
        // 標籤
        let screenWord = '屏幕';
        if (st.infinite) screenWord = '屏幕 · 不成像';
        else if (st.virtual) screenWord = '屏幕 · 虛像';
        else if (st.focused) screenWord = '屏幕 · 清晰';
        x.fillStyle = st.focused ? '#0f766e' : '#374151';
        x.font = '600 11px Inter, Arial, sans-serif';
        x.textAlign = 'center';
        x.fillText(screenWord, cx, top - 9);
        x.restore();
        return { x0: cx - halfW - 4, x1: cx + halfW + 4, y0: top - 4, y1: bottom + 4 };
    }

    /**
     * baseY 是 F 的底端（軸）。centerPivot 時改成繞 F 的中心轉
     * （燈箱與虛像），否則繞底端（屏幕上的實像，和屏幕貼圖同一套）。
     */
    function drawSchematicF(x, cx, baseY, h, color, flipped, dashed, pattern, centerPivot) {
        const w = h * 0.34;
        x.save();
        if (centerPivot) {
            x.translate(cx, baseY - h / 2);
            if (pattern) x.rotate(pattern);
            x.translate(0, h / 2);
        } else {
            x.translate(cx, baseY);
            if (flipped) x.scale(1, -1);
            if (pattern) x.rotate(pattern);
        }
        x.fillStyle = color;
        x.globalAlpha = dashed ? 0.28 : 1;
        if (dashed) {
            x.setLineDash([4, 4]);
            x.strokeStyle = color;
            x.lineWidth = 1.6;
            x.strokeRect(-w / 2 - 2, -h - 2, w + 4, h + 4);
            x.setLineDash([]);
        }
        // 簡單的 F 形
        const stemW = Math.max(2, w * 0.3);
        x.fillRect(-w / 2, -h, stemW, h);
        x.fillRect(-w / 2, -h, w, h * 0.16);
        x.fillRect(-w / 2, -h * 0.52, w * 0.78, h * 0.14);
        x.restore();
    }

    function drawRay(x, a, b, color, dashed) {
        x.save();
        x.strokeStyle = color;
        x.lineWidth = dashed ? 1.6 : 2.2;
        if (dashed) x.setLineDash([6, 6]);
        x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
        x.restore();
        // 箭頭
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        x.save();
        x.fillStyle = color;
        x.translate(mx, my);
        x.rotate(ang);
        x.beginPath();
        x.moveTo(0, 0); x.lineTo(-8, -4); x.lineTo(-8, 4); x.closePath();
        x.fill();
        x.restore();
    }

    function drawDim(x, x1, x2, y, label, color, frac) {
        if (Math.abs(x2 - x1) < 3) return;
        x.save();
        x.strokeStyle = color;
        x.fillStyle = color;
        x.lineWidth = 1.2;
        x.beginPath(); x.moveTo(x1, y); x.lineTo(x2, y); x.stroke();
        for (const xx of [x1, x2]) {
            x.beginPath(); x.moveTo(xx, y - 4); x.lineTo(xx, y + 4); x.stroke();
        }
        x.font = '600 11px Inter, Arial, sans-serif';
        x.textAlign = 'center';
        // ⚠️ 窄版時 v 與 d 兩條尺的數字會撞在一起：兩條線只差 1.8 個
        // 世界單位，而兩段區間都從透鏡（x=0）出發，置中的標籤連水平
        // 方向都只差幾像素。把標籤沿著自己的尺錯開（v 靠透鏡、d 靠
        // 屏幕）就分得開，不需要另外加一條「不得重疊」的猜測。
        const t = frac == null ? 0.5 : frac;
        x.fillText(label, x1 + (x2 - x1) * t, y - 6);
        x.restore();
    }

    function drawPointLabel(x, px, py, text, color, chip) {
        x.save();
        // u ≈ f 時 F 正好落在深色的光源燈箱上；只把字畫上去會讀不到，
        // 所以在點與字母後面墊一張淺色小籤（其他位置不墊，畫面才乾淨）。
        if (chip) {
            x.fillStyle = 'rgba(255,255,255,0.94)';
            x.strokeStyle = 'rgba(55,65,81,0.35)';
            x.lineWidth = 1;
            x.font = '700 12px Inter, Arial, sans-serif';
            const tw = Math.max(14, x.measureText(text).width + 8);
            x.beginPath();
            x.roundRect(px - tw / 2, py - 22, tw, 16, 4);
            x.fill();
            x.stroke();
            x.beginPath();
            x.arc(px, py, 5.5, 0, Math.PI * 2);
            x.fill();
        }
        x.fillStyle = color;
        x.beginPath(); x.arc(px, py, 3.5, 0, Math.PI * 2); x.fill();
        x.font = '700 12px Inter, Arial, sans-serif';
        x.textAlign = 'center';
        x.fillText(text, px, py - 9);
        x.restore();
    }

    // ======================================================================
    // 模式切換 / 重置 / toast
    // ======================================================================

    function setMode(mode) {
        if (mode === '3d' && (!S.ready || !S.webgl)) {
            toast(S.fallbackReason
                ? '3D 場景不可用，已保留光路示意圖。'
                : '3D 場景還在載入，先看示意圖。');
            return;
        }
        S.mode = mode;
        els.body.classList.toggle('mode-schematic', mode === 'schematic');
        updateUI();
        if (mode === 'schematic') drawSchematic();
        else {
            resize();
            renderOnce();
        }
        updateTask();
    }

    function resetAll() {
        S.type = DEFAULT.type;
        S.u = DEFAULT.u;
        S.f = DEFAULT.f;
        S.d = DEFAULT.d;
        S.pattern = 0;
        S.rays = false;
        S.reveal = false;
        S.eyeOpen = false;
        S.eyeUsed = false;
        S.firstFocusU = null;
        S.lastFocusKey = null;
        S.prevFocused = false;
        S.done = {
            focus: false, moved: false, rotate: false,
            rows: S.realRows >= 3, infinite: false, eye: false, concave: false,
        };
        closeEye();
        closeDrawers();
        refresh();
        toast('已重置實驗台。');
    }

    function toast(msg) {
        els.toast.textContent = msg;
        els.toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => els.toast.classList.remove('show'), 3600);
    }

    function openDrawer(id) {
        closeDrawers();
        const el = document.getElementById(id);
        if (el) el.classList.add('open');
        if (id === 'theoryDrawer' && window.MathJax && MathJax.typesetPromise) {
            MathJax.typesetPromise([el]).catch(() => {});
        }
        if (id === 'notebookDrawer') updateNotebook();
        updateUI();
    }

    function closeDrawers() {
        els.notebookDrawer.classList.remove('open');
        els.theoryDrawer.classList.remove('open');
        updateUI();
    }

    // ======================================================================
    // 互動：拖曳、按鈕、滑桿
    // ======================================================================

    function projectBox(group) {
        if (!group || !camera) return null;
        const box = new THREE.Box3().setFromObject(group);
        const pts = [];
        for (const x of [box.min.x, box.max.x]) {
            for (const y of [box.min.y, box.max.y]) {
                for (const z of [box.min.z, box.max.z]) {
                    pts.push(new THREE.Vector3(x, y, z).project(camera));
                }
            }
        }
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of pts) {
            const sx = (p.x * 0.5 + 0.5) * window.innerWidth;
            const sy = (-p.y * 0.5 + 0.5) * window.innerHeight;
            minX = Math.min(minX, sx); maxX = Math.max(maxX, sx);
            minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
        }
        return { x0: minX, x1: maxX, y0: minY, y1: maxY };
    }

    function refreshHitboxes() {
        if (!S.ready || S.mode !== '3d') {
            S.hitObject = null; S.hitScreen = null;
            return;
        }
        S.hitObject = projectBox(objectGroup);
        S.hitScreen = projectBox(screenGroup);
    }

    function inside(box, px, py, pad) {
        if (!box) return false;
        const p = pad == null ? 10 : pad;
        return px >= box.x0 - p && px <= box.x1 + p && py >= box.y0 - p && py <= box.y1 + p;
    }

    function dragCanvas() {
        return S.mode === 'schematic' ? els.schematic : els.stage;
    }

    function hitAt(px, py) {
        if (S.mode === '3d') {
            if (!S.ready) return null;
            refreshHitboxes();
            if (inside(S.hitScreen, px, py, 14)) return 'screen';
            if (inside(S.hitObject, px, py, 14)) return 'object';
            return null;
        }
        if (S.mode === 'schematic' && S.hit2) {
            if (inside(S.hit2.screen, px, py, 6)) return 'screen';
            if (inside(S.hit2.object, px, py, 6)) return 'object';
        }
        return null;
    }

    function onPointerDown(e) {
        const px = e.clientX, py = e.clientY;
        const target = hitAt(px, py);
        if (!target) return;
        const cmPerPx = S.mode === 'schematic'
            ? 1 / Math.max(1e-6, S.schematicScale || 10)
            : (S.viewW || 80) / Math.max(1, els.stage.clientWidth);
        S.dragging = target;
        S.dragStart = { x: px, u: S.u, d: S.d, cmPerPx };
        const cv = dragCanvas();
        if (cv.setPointerCapture) cv.setPointerCapture(e.pointerId);
        cv.style.cursor = 'grabbing';
        e.preventDefault();
    }

    function onPointerMove(e) {
        const cv = dragCanvas();
        if (!S.dragging) {
            const over = hitAt(e.clientX, e.clientY);
            cv.style.cursor = over ? 'grab' : 'default';
            return;
        }
        const dx = e.clientX - S.dragStart.x;
        const cm = S.dragStart.cmPerPx * dx;
        if (S.dragging === 'object') {
            S.u = clamp(S.dragStart.u - cm, K.U_MIN, K.U_MAX);
        } else {
            S.d = clamp(S.dragStart.d + cm, K.D_MIN, K.D_MAX);
        }
        refresh();
        e.preventDefault();
    }

    function onPointerUp(e) {
        if (!S.dragging) return;
        S.dragging = null;
        S.dragStart = null;
        dragCanvas().style.cursor = 'default';
        if (S.mode === '3d') refreshHitboxes();
        e.preventDefault();
    }

    // ======================================================================
    // 渲染迴圈 / headless
    // ======================================================================

    function renderOnce() {
        if (!S.ready || !renderer) return;
        renderer.render(scene, camera);
        updateLabelPositions();
    }

    function loop(ts) {
        requestAnimationFrame(loop);
        if (S.mode !== '3d' || !S.ready || !S.webgl) return;
        // 眼睛視圖是全螢幕的 backdrop-filter 疊在 WebGL 上；開著的時候
        // 不需要每幀重畫後面的場景（SwiftShader 下這會把 GPU 吃滿）。
        if (S.eyeOpen) return;
        const now = ts / 1000;
        const dt = Math.min(0.1, now - (S.lastTs || now));
        S.lastTs = now;
        if (!S.still) {
            S.time += dt;
            if (fGlow) {
                const f = 0.72 + 0.06 * Math.sin(S.time * 5.2)
                              + 0.035 * Math.sin(S.time * 12.7 + 1.4);
                fGlow.material.opacity = f;
                if (fLight) fLight.intensity = 52 + 5 * Math.sin(S.time * 7.1);
            }
        }
        if (now - S.lastRender < 1 / 30) return;
        S.lastRender = now;
        renderOnce();
    }

    function runTicks(n) {
        n = Math.max(1, n | 0);
        for (let i = 0; i < n; i++) {
            if (!S.still) S.time += 0.05;
            if (S.ready && renderer) renderOnce();
        }
        if (S.mode === 'schematic') drawSchematic();
    }

    // ======================================================================
    // URL / 初始化
    // ======================================================================

    function parseQuery() {
        let q;
        try { q = new URLSearchParams(location.search); }
        catch (e) { q = new URLSearchParams(''); }

        const qnum = (key, fallback) => {
            if (!q.has(key)) return fallback;
            const n = Number(q.get(key));
            return Number.isFinite(n) ? n : fallback;
        };
        if (q.has('type')) S.type = q.get('type') === 'concave' ? 'concave' : 'convex';
        S.u = qnum('u', S.u);
        S.f = qnum('f', S.f);
        S.d = qnum('d', S.d);
        if (q.has('pattern')) S.pattern = q.get('pattern') === '1' ? Math.PI : 0;
        if (q.get('rays') === '1') S.rays = true;
        if (q.get('reveal') === '1') S.reveal = true;
        if (q.get('still') === '1') S.still = true;
        if (q.get('eye') === '1') S.debugEye = true;
        if (q.get('drawer')) S.debugDrawer = q.get('drawer');
        if (q.get('mode') === 'schematic') S.mode = 'schematic';
        if (q.get('mode') === '3d') S.mode = '3d';
        if (window.innerWidth / Math.max(1, window.innerHeight) < 0.9 && q.get('mode') !== '3d') {
            S.mode = 'schematic';
        }
        if (q.has('ticks')) {
            const n = parseInt(q.get('ticks'), 10);
            if (Number.isFinite(n)) window.__ticks = n;
        }
        if (q.get('errs') === '1') startErrReporting();
        return q;
    }

    function startErrReporting() {
        window.__errs = [];
        window.addEventListener('error', e => window.__errs.push(e.message || 'error'));
        window.addEventListener('unhandledrejection', e => {
            window.__errs.push((e.reason && e.reason.message) || 'rejection');
        });
        setInterval(() => {
            document.title = 'ERRS ' + window.__errs.length
                + ' webgl=' + S.webgl + ' ready=' + S.ready
                + ' mode=' + S.mode + ' state=' + state.type
                + ' scale=' + (S.schematicScale || 0).toFixed(3)
                + ' area=' + (S.schematicArea
                    ? [S.schematicArea.x0, S.schematicArea.y0, S.schematicArea.x1, S.schematicArea.y1].map(v => Math.round(v)).join(',')
                    : '-')
                + ' win=' + window.innerWidth + 'x' + window.innerHeight
                + ' | ' + window.__errs.slice(0, 4).join(' | ');
        }, 500);
    }

    function applyQueryVisuals() {
        // 沒有 three 的 2D 模式：確認 loading 不會擋住
        if (S.mode === 'schematic') {
            els.loading.classList.add('hide');
            drawSchematic();
        }
        updateUI();
        updateHUD();
        updateTask();
        updateNotebook();
        if (!S.debugApplied) {
            S.debugApplied = true;
            if (S.debugEye && state.virtual) openEye();
            if (S.debugDrawer === 'notebook') openDrawer('notebookDrawer');
            else if (S.debugDrawer === 'theory') openDrawer('theoryDrawer');
        }
    }

    // ======================================================================
    // 綁定
    // ======================================================================

    function bind() {
        // 任務點
        const keys = ['focus', 'moved', 'rotate', 'rows', 'infinite', 'eye', 'concave'];
        for (let i = 0; i < keys.length; i++) {
            const d = document.createElement('span');
            d.className = 'll-dot';
            els.taskDots.appendChild(d);
        }

        $$('#typeSeg .ll-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                S.type = btn.dataset.type === 'concave' ? 'concave' : 'convex';
                if (S.type === 'concave') S.done.concave = true;
                refresh();
            });
        });
        $$('#fSeg .ll-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                S.f = Number(btn.dataset.f);
                refresh();
            });
        });

        els.rotateBtn.addEventListener('click', () => {
            S.pattern = S.pattern ? 0 : Math.PI;
            if (state.focused && S.pattern !== 0) S.done.rotate = true;
            refresh();
        });
        els.raysBtn.addEventListener('click', () => {
            S.rays = !S.rays;
            if (S.ready) updateRays();
            updateUI();
            updateTask();
            updateLabelPositions();
        });
        els.schematicBtn.addEventListener('click', () => {
            setMode(S.mode === 'schematic' ? '3d' : 'schematic');
        });
        els.eyeBtn.addEventListener('click', openEye);
        els.revealBtn.addEventListener('click', () => {
            S.reveal = !S.reveal;
            refresh();
        });
        els.notebookBtn.addEventListener('click', () => openDrawer('notebookDrawer'));
        $('#theoryBtn').addEventListener('click', () => openDrawer('theoryDrawer'));
        $('#recordBtn').addEventListener('click', () => {
            recordRow(true);
            toast('已記錄這一組。');
        });
        $('#clearBtn').addEventListener('click', clearNotebook);
        $('#resetBtn').addEventListener('click', resetAll);

        $$('[data-close]').forEach(btn => {
            btn.addEventListener('click', () => closeDrawers());
        });
        $('#eyeClose').addEventListener('click', closeEye);
        els.eyeModal.addEventListener('click', (e) => {
            if (e.target === els.eyeModal) closeEye();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') { closeEye(); closeDrawers(); }
        });

        els.uSlider.addEventListener('input', () => {
            S.u = Number(els.uSlider.value);
            refresh();
        });
        els.dSlider.addEventListener('input', () => {
            S.d = Number(els.dSlider.value);
            refresh();
        });

        for (const cv of [els.stage, els.schematic]) {
            cv.addEventListener('pointerdown', onPointerDown);
            cv.addEventListener('pointermove', onPointerMove);
            cv.addEventListener('pointerup', onPointerUp);
            cv.addEventListener('pointercancel', onPointerUp);
            cv.addEventListener('pointerleave', () => {
                if (!S.dragging) cv.style.cursor = 'default';
            });
        }

        window.addEventListener('resize', () => {
            layoutTaskCard();
            if (S.mode === 'schematic') drawSchematic();
            else resize();
        });

        // 對外出口（headless / 驗證器）
        window.__page = {
            stateFor: K.stateFor,
            screenProjection: K.screenProjection,
            cameraFit: K.cameraFit,
            schematicFit: K.schematicFit,
            set(patch) {
                if (!patch) return;
                if (patch.type) S.type = patch.type;
                if (patch.u != null) S.u = Number(patch.u);
                if (patch.f != null) S.f = Number(patch.f);
                if (patch.d != null) S.d = Number(patch.d);
                if (patch.pattern != null) S.pattern = patch.pattern ? Math.PI : 0;
                if (patch.rays != null) S.rays = !!patch.rays;
                if (patch.reveal != null) S.reveal = !!patch.reveal;
                refresh();
            },
            get() {
                return {
                    type: S.type, u: S.u, f: S.f, d: S.d,
                    pattern: S.pattern, mode: S.mode,
                    ready: S.ready, webgl: S.webgl,
                    state, done: S.done, rows: S.notebook,
                };
            },
            refresh, setMode, openEye, closeEye, drawSchematic, runTicks,
            get three() { return THREE; },
        };
        window.__tick = runTicks;
    }

    // ======================================================================
    // 啟動
    // ======================================================================

    function start() {
        parseQuery();
        S.done = {
            focus: false, moved: false, rotate: false, rows: false,
            infinite: false, eye: false, concave: S.type === 'concave',
        };
        bind();
        layoutTaskCard();
        // Inter 載入後字高會差一兩 px，載完再排一次。
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(layoutTaskCard).catch(() => {});
        }
        window.addEventListener('load', layoutTaskCard);
        refresh();
        applyQueryVisuals();

        if (S.mode === 'schematic') {
            els.loading.classList.add('hide');
            drawSchematic();
        }

        // 載入 three.js；失敗或太久就切 2D
        const timeout = setTimeout(() => {
            if (!S.ready) fallback('WebGL 載入時間過長');
        }, 9000);
        initThree().then(() => clearTimeout(timeout)).catch(() => {
            clearTimeout(timeout);
            fallback('初始化失敗');
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
