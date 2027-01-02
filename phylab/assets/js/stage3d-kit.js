/**
 * Stage3D — Lab Shell 的共用 3D 舞台工具（three.js）
 *
 * 所有新世代 three.js 實驗共用同一套畫面基底：
 *   - configureRenderer：色調映射、sRGB 輸出、透明畫布（背景交給 CSS 舞台）
 *   - applyEnvironment：RoomEnvironment 的 PBR 環境反射（材質不再像塑膠）
 *   - mountOverlay / sizeOverlay：與 canvas 對齊的 2D 標籤 overlay
 *   - PALETTE：力與物理量的全站顏色語意
 *
 * 這一支是 classic script（在頁面 js_file 之前載入），不 import three；
 * THREE、renderer、scene、RoomEnvironment 由頁面動態 import 後傳入。
 */
var Stage3D = (function () {
    'use strict';

    // 全站一致的顏色語意（與 lab-shell.css 的 token 對應）
    var PALETTE = {
        bg: '#070b12',
        stageGlow: '#17263f',
        tension: '#38bdf8',   // 張力／支持力
        normal: '#38bdf8',
        gravity: '#f87171',   // 重力
        net: '#34d399',       // 合力／向心力
        friction: '#fb923c',  // 摩擦力／側向擠壓
        lateral: '#fb923c',
        velocity: '#fbbf24',  // 速度
        accent: '#38bdf8',
        warm: '#fbbf24',
        ok: '#34d399',
        ink: '#e2e8f0',
        muted: '#94a3b8',
        dim: '#64748b',
    };

    /**
     * 設定 renderer 的輸出品質。options:
     *   alpha: true 時清成透明，讓 CSS 舞台的漸層/光暈透出來
     *   exposure: 預設 1.05
     *   shadows: 是否開陰影貼圖（預設 false，需要時頁面自己佈局陰影）
     */
    function configureRenderer(THREE, renderer, options) {
        var o = options || {};
        if (!THREE || !renderer) return;
        renderer.setPixelRatio(Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2));
        if (THREE.SRGBColorSpace && 'outputColorSpace' in renderer) {
            renderer.outputColorSpace = THREE.SRGBColorSpace;
        }
        if (THREE.ACESFilmicToneMapping && 'toneMapping' in renderer) {
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.toneMappingExposure = o.exposure == null ? 1.05 : o.exposure;
        }
        if (o.shadows && 'shadowMap' in renderer) {
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        }
        if (o.alpha) {
            renderer.setClearColor(0x000000, 0);
        }
    }

    /**
     * 用 RoomEnvironment 產生 PBR 環境貼圖。傳入的 RoomEnvironment 是
     * `three/addons/environments/RoomEnvironment.js` 的 class。
     */
    function applyEnvironment(THREE, renderer, scene, RoomEnvironment, options) {
        var o = options || {};
        if (!THREE || !renderer || !scene || !RoomEnvironment) return null;
        if (typeof THREE.PMREMGenerator !== 'function') return null;
        var pmrem = new THREE.PMREMGenerator(renderer);
        var envScene = new RoomEnvironment();
        var rt = pmrem.fromScene(envScene, 0.04);
        scene.environment = rt.texture;
        if ('environmentIntensity' in scene) {
            scene.environmentIntensity = o.intensity == null ? 0.45 : o.intensity;
        }
        if (typeof envScene.dispose === 'function') envScene.dispose();
        if (typeof pmrem.dispose === 'function') pmrem.dispose();
        return rt;
    }

    /** 在 canvas 的父容器上疊一張 2D overlay canvas（與 canvas 同尺寸）。 */
    function mountOverlay(canvas, className) {
        if (!canvas || !canvas.parentElement) return null;
        var wrap = canvas.parentElement;
        wrap.style.position = 'relative';
        var old = wrap.querySelector('canvas.' + (className || 'ls-overlay'));
        if (old) old.remove();
        var overlay = document.createElement('canvas');
        overlay.className = className || 'ls-overlay';
        overlay.style.position = 'absolute';
        overlay.style.pointerEvents = 'none';
        overlay.style.zIndex = '2';
        wrap.appendChild(overlay);
        return overlay;
    }

    /** 讓 overlay 對齊 canvas 的內容框（處理 border / padding / DPR）。 */
    function sizeOverlay(canvas, overlay) {
        if (!canvas || !overlay || !canvas.parentElement) return { w: 1, h: 1, dpr: 1 };
        var wrap = canvas.parentElement;
        var wr = wrap.getBoundingClientRect();
        var cr = canvas.getBoundingClientRect();
        var left = cr.left - wr.left + canvas.clientLeft;
        var top = cr.top - wr.top + canvas.clientTop;
        var w = Math.max(1, canvas.clientWidth);
        var h = Math.max(1, canvas.clientHeight);
        var dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
        overlay.style.left = left + 'px';
        overlay.style.top = top + 'px';
        overlay.style.width = w + 'px';
        overlay.style.height = h + 'px';
        if (overlay.width !== Math.round(w * dpr) || overlay.height !== Math.round(h * dpr)) {
            overlay.width = Math.round(w * dpr);
            overlay.height = Math.round(h * dpr);
        }
        return { w: w, h: h, dpr: dpr };
    }

    return {
        PALETTE: PALETTE,
        configureRenderer: configureRenderer,
        applyEnvironment: applyEnvironment,
        mountOverlay: mountOverlay,
        sizeOverlay: sizeOverlay,
    };
})();
