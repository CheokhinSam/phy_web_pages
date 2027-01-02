/**
 * 🛰️ 衛星變軌與宇宙航行（3D · three.js）
 *
 * 兩個互斥模式：
 *   A 圓軌道與宇宙速度（circular）：地球半徑 = 1 個世界單位，軌道半徑 rE 以
 *     地球半徑為單位（1.05–7.00 R_E）。同步軌道是這個模式的 preset（6.62 R_E
 *     格點）；精確值由 OrbitKit.geostationary() 算，圖例／卡片會註明。
 *   B 霍曼轉移（hohmann）：低軌圓 r1、目標圓 r2（虛線）、轉移橢圓（焦點在
 *     地心）、兩個點火點的 Δv 箭頭。衛星沿「初始圓 → 轉移橢圓 → 目標圓」
 *     三段運動（示意動畫；卡片數字是物理值）。
 *
 * 純物理在 orbit-kit.js（OrbitKit）。畫面只讀 kit 的狀態與純函式結果，不在
 * 頁面裡另算公式。
 *
 * 幾何比例：地球半徑 = 1 世界單位；所有軌道半徑都是真實比例，不做非線性
 * 壓縮。相機依容器尺寸與模式 halfW 重新 fit；窄畫面用 FOV 38。
 *
 * ⚠️ `?ticks=N` 由頁面自己解析（3D 實驗集頁沒有 p5／*-scene.js）。載入當下
 *    就設 window.__ticks 抑制 rAF；ticks 只推進「動畫相位」，不會偷偷掃滑桿
 *    （避免截圖看到被 DEMO 改掉的 h₂／rE）。只有按下 START 才掃滑桿。
 *
 * ⚠️ 所有畫面純函式經 window.__page 匯出，Node 驗證器直接餵參數：狀態、卡片
 *    值、箭頭長度、軌道取樣點、相位、相機 fit、標籤排版與 query 解析。
 */
var OrbitTransferPage = (function () {
    'use strict';

    const K = (typeof OrbitKit !== 'undefined') ? OrbitKit
        : ((typeof window !== 'undefined' && window.OrbitKit) ? window.OrbitKit : null);
    const DEG = Math.PI / 180;
    const TWO_PI = Math.PI * 2;
    const EPS = 1e-9;

    const MODES = ['circular', 'hohmann'];
    const MODE_LABELS = {
        circular: 'A 圓軌道與宇宙速度',
        hohmann: 'B 霍曼轉移',
    };
    const MODE_SELECT = [
        { v: 'circular', t: 'A 圓軌道與宇宙速度' },
        { v: 'hohmann', t: 'B 霍曼轉移' },
    ];

    const FORMULAS = {
        circular: [
            'v = \\sqrt{\\frac{GM}{r}}',
            'T = 2\\pi\\sqrt{\\frac{r^3}{GM}}',
        ],
        hohmann: [
            '\\Delta v_1 = v_p - v_{c1}',
            '\\Delta v_2 = v_{c2} - v_a',
            'a_t = \\frac{r_1+r_2}{2}',
        ],
    };
    const FORMULA_FALLBACK = {
        circular: 'v = √(GM/r)　T = 2π√(r³/GM)',
        hohmann: 'Δv₁ = v_p − v_c1　Δv₂ = v_c2 − v_a　a_t = (r₁+r₂)/2',
    };

    const CONTROL_SPEC = {
        circular: ['preset', 'rE'],
        hohmann: ['h1Km', 'h2Km'],
    };

    const SLIDER_META = {
        circular: {
            preset: {
                label: '情境',
                options: [
                    { v: 'nearEarth', t: '近地軌道（r = 1.06 R_E）' },
                    { v: 'geostationary', t: '同步軌道（r = 6.62 R_E）' },
                    { v: 'custom', t: '自訂（拉滑桿）' },
                ],
            },
            rE: { label: '軌道半徑 r', unit: 'R_E', dec: 2 },
        },
        hohmann: {
            h1Km: { label: '低軌高度 h₁', unit: 'km', dec: 0 },
            h2Km: { label: '目標高度 h₂', unit: 'km', dec: 0 },
        },
    };

    const CARD_SPEC = {
        circular: [
            { id: 'r', label: '軌道半徑 r', unit: 'km' },
            { id: 'h', label: '離地高度 h', unit: 'km' },
            { id: 'v', label: '線速度 v', unit: 'km/s', highlight: true },
            { id: 'T', label: '週期 T', unit: 'h', highlight: true },
            { id: 'gr', label: '重力加速度 g<sub>r</sub>', unit: 'm/s²' },
            { id: 'vesc', label: '脫離速率 v<sub>esc</sub>', unit: 'km/s' },
        ],
        hohmann: [
            { id: 'vc1', label: '低軌圓速率 v<sub>c1</sub>', unit: 'km/s' },
            { id: 'dv1', label: '第一次加速 Δv<sub>1</sub>', unit: 'km/s', highlight: true },
            { id: 'vp', label: '近地點速率 v<sub>p</sub>', unit: 'km/s' },
            { id: 'va', label: '遠地點速率 v<sub>a</sub>', unit: 'km/s' },
            { id: 'dv2', label: '第二次加速 Δv<sub>2</sub>', unit: 'km/s', highlight: true },
            { id: 't', label: '轉移時間 t', unit: 'h' },
        ],
    };

    const DEMO = {
        circular: { key: 'rE', duration: 12 },
        hohmann: { key: 'h2Km', duration: 12 },
    };

    const HOHMANN_SEGMENTS = { lowEnd: 0.22, transferEnd: 0.70 };
    // 預設相位刻意避開相機 yaw（0.62）：φ = -0.40 時衛星在地球前方右側，
    // 切線與視線的夾角接近 90°（投影因子 ~0.84），速度箭頭不會被透視壓扁。
    const CIRCULAR_DEFAULT_PHASE = -0.40;
    const HOHMANN_DEFAULT_PHASE = 0.0;
    const CIRCULAR_LOOP_SECONDS = 10;
    const HOHMANN_LOOP_SECONDS = 10;
    const HOHMANN_START_ANGLE = -0.35 * Math.PI;

    // 速度箭頭：所有模式共用一把線性尺（參考 v₂ ≈ 11.2 km/s）。
    // 長度低於「最短可見像素」時夾到最小並在標籤標 ×倍率（同頁 2 做法）；
    // 這個夾制只影響小速度（同步／遠地點），不改變同一幀內 v 與真實速率的
    // 線性關係，也不是自動歸一化。最短像素門檻隨畫布寬度調整（390 為 16 px、
    // 1600 為 30 px）。
    const SPEED_ARROW_MAX_LEN = 0.80;
    const SPEED_ARROW_MIN_PX_FLOOR = 16;
    const SPEED_ARROW_MIN_PX_CAP = 30;
    // Δv 箭頭：固定尺（滑桿最大範圍 Δv ≈ 2.46 km/s < 2.6 km/s）。
    const DV_ARROW_MAX_LEN = 1.25;
    const DV_ARROW_REF = 2600;

    // 圖示螢幕尺寸（不隨軌道比例縮放）：衛星面板總寬 0.46 世界（半寬 0.23）、
    // 點火環外徑 0.074 世界；3D 群組每幀縮放到固定螢幕半徑，疊層障礙盒也用
    // 同一個像素半徑，避免「驗證器跟一個縮小的盒子比」。
    const SATELLITE_WORLD_HALF = 0.23;
    const SATELLITE_SCREEN_HALF_PX = 12;
    const BURN_WORLD_HALF = 0.074;
    const BURN_SCREEN_HALF_PX = 6;
    const BURN_TORUS_RADIUS = 0.060;
    const BURN_TORUS_TUBE = 0.014;
    const BURN_DOT_RADIUS = 0.026;
    const ICON_GAP_PX = 4;

    // 標籤排版：盒緣到錨點的硬上限（px）；超過 24 px 時畫細引線回錨點。
    const MAX_LABEL_ANCHOR_GAP = 40;
    const LABEL_LEADER_MIN = 24;

    // 星圖儀配色：深空墨底、黃銅刻度、象牙標示。
    // 語意仍然照圖例文字：藍＝軌道、黃＝目標圓／速度、紫＝轉移橢圓、橘＝Δv。
    const COLORS = {
        orbit: 0x7fd3ff,
        target: 0xf3d98a,
        transfer: 0xc4b5fd,
        velocity: 0xffd166,
        dv: 0xffa066,
        burn: 0xffa066,
        radius: 0xd8ccb2,
        satellite: 0xf7f1e3,
        atmo: 0x7fd2ff,
        earth: 0x9dd7ff,
    };

    const CSS_COLORS = {
        orbit: '#7fd3ff',
        target: '#f3d98a',
        transfer: '#c4b5fd',
        velocity: '#ffd166',
        dv: '#ffb07a',
        radius: '#d8ccb2',
        satellite: '#f7f1e3',
        earth: '#9dd7ff',
        white: '#ffffff',
    };

    // 2D 圖版（overlay）的墨藍與黃銅色票。
    const INK = {
        plate: 'rgba(6, 10, 17, 0.82)',
        plateEdge: 'rgba(214, 184, 124, 0.34)',
        plateInset: 'rgba(214, 184, 124, 0.13)',
        brass: 'rgba(214, 184, 124, 0.72)',
        frame: 'rgba(214, 184, 124, 0.12)',
        corner: 'rgba(214, 184, 124, 0.46)',
        ivory: '#f3ead8',
        muted: '#b8c0cf',
        leader: 'rgba(226, 212, 182, 0.52)',
    };

    const SCALE_BAR_LABEL = '1 R_E ≈ 6371 km';

    const EARTH_OCCLUDER = () => [{ key: 'earth', min: [-1, -1, -1], max: [1, 1, 1] }];

    // ────────────────────────── 小工具 ──────────────────────────

    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

    function disp(v, dec) {
        if (v == null || !Number.isFinite(Number(v))) return '—';
        return Number(v).toFixed(dec);
    }

    function snapToLimit(value, lim) {
        const n = Number(value);
        if (!Number.isFinite(n)) return lim.def;
        const step = lim.step;
        const snapped = Math.round(n / step) * step;
        const lo = Math.ceil(lim.min / step - 1e-9) * step;
        const hi = Math.floor(lim.max / step + 1e-9) * step;
        return clamp(Number(snapped.toFixed(6)), lo, hi);
    }

    function presetForRE(v) {
        if (!K) return 'custom';
        const n = Number(v);
        if (Math.abs(n - K.PRESETS.nearEarth.rE) < 1e-6) return 'nearEarth';
        if (Math.abs(n - K.PRESETS.geostationary.rE) < 1e-6) return 'geostationary';
        return 'custom';
    }

    function isSyncState(st) {
        if (!st || !K) return false;
        return Math.abs(Number(st.rE) - K.PRESETS.geostationary.rE) < 1e-6;
    }

    function defaultRaw(mode) {
        if (!K) return {};
        if (mode === 'hohmann') {
            return {
                h1Km: K.LIMITS.hohmann.h1Km.def,
                h2Km: K.LIMITS.hohmann.h2Km.def,
            };
        }
        const rE = K.LIMITS.circular.rE.def;
        return { preset: presetForRE(rE), rE };
    }

    function stateFor(mode, raw) {
        if (!K) return null;
        if (mode === 'hohmann') return K.hohmannState(raw || {});
        return K.circularState(raw || {});
    }

    function sweepValue(lim, t, duration) {
        const x = clamp(Number(t) || 0, 0, Infinity) / Math.max(duration, 1e-6);
        const tri = 1 - Math.abs(((x % 2) + 2) % 2 - 1);
        return snapToLimit(lim.min + (lim.max - lim.min) * tri, lim);
    }

    // START 的示範掃描：從「目前值」出發，先往離原本較遠的那一端掃過去，
    // 再折返（三角波）。不能用 sweepValue(lim, t) 從 lim.min 重來——那會讓
    // 模式 B 的 h₂ 從預設 35786 一按 START 就跳到 3000。
    function demoSweepValue(lim, t, duration, start) {
        if (!lim) return 0;
        const span = lim.max - lim.min;
        const nStart = Number(start);
        const startVal = snapToLimit(Number.isFinite(nStart) ? nStart : lim.def, lim);
        if (!(span > 0)) return startVal;
        const x = clamp(Number(t) || 0, 0, Infinity) / Math.max(duration, 1e-6);
        const distUp = lim.max - startVal;
        const distDown = startVal - lim.min;
        const dir = distUp > distDown ? 1 : (distDown > distUp ? -1 : 1);
        const raw = startVal + dir * span * x;
        const period = 2 * span;
        let y = ((raw - lim.min) % period + period) % period;
        const val = y <= span ? lim.min + y : lim.max - (y - span);
        return snapToLimit(val, lim);
    }

    // ────────────────────────── 向量 ──────────────────────────

    function add3(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
    function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
    function mul3(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
    function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function cross3(a, b) {
        return [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0],
        ];
    }
    function len3(a) { return Math.hypot(a[0], a[1], a[2]); }
    function norm3(a) {
        const l = len3(a);
        return l > EPS ? [a[0] / l, a[1] / l, a[2] / l] : [1, 0, 0];
    }
    function lerp3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

    function copy3(a) { return [a[0], a[1], a[2]]; }

    // ────────────────────────── 物理幾何（畫面用） ──────────────────────────

    function circularPhasePos(rE, phi) {
        return [rE * Math.cos(phi), 0, -rE * Math.sin(phi)];
    }

    function circularTangentDir(phi) {
        return [-Math.sin(phi), 0, -Math.cos(phi)];
    }

    function speedArrowLen(v) {
        const ref = K ? K.COSMIC.v2 : 1;
        const n = Number(v);
        return SPEED_ARROW_MAX_LEN * Math.max(0, Number.isFinite(n) ? n : 0) / ref;
    }

    function dvArrowLen(dv) {
        const n = Number(dv);
        return DV_ARROW_MAX_LEN * Math.max(0, Number.isFinite(n) ? n : 0) / DV_ARROW_REF;
    }

    function orbitCirclePoints(rE, n) {
        const count = Math.max(8, Math.floor(Number(n) || 96));
        const pts = [];
        for (let i = 0; i <= count; i++) {
            const a = TWO_PI * i / count;
            pts.push(circularPhasePos(rE, a));
        }
        return pts;
    }

    function transferEllipsePoints(st, n) {
        const count = Math.max(8, Math.floor(Number(n) || 128));
        const pts = [];
        const a = st.aE;
        const b = st.bE;
        const e = st.ecc;
        for (let i = 0; i <= count; i++) {
            const E = TWO_PI * i / count;
            pts.push([a * (Math.cos(E) - e), 0, -b * Math.sin(E)]);
        }
        return pts;
    }

    function hohmannBurnPoints(st) {
        return {
            b1: [st.rInE, 0, 0],
            b2: [-st.rOutE, 0, 0],
        };
    }

    function hohmannPhaseInfo(st, phase) {
        let p = Number.isFinite(Number(phase)) ? Number(phase) : 0;
        p = p - Math.floor(p);
        const lowEnd = HOHMANN_SEGMENTS.lowEnd;
        const transferEnd = HOHMANN_SEGMENTS.transferEnd;
        if (p < lowEnd) {
            const u = p / lowEnd;
            const ang = HOHMANN_START_ANGLE * (1 - u);
            return {
                segment: 'low',
                u,
                angle: ang,
                pos: circularPhasePos(st.rInE, ang),
                velDir: norm3(circularTangentDir(ang)),
                speed: st.v_c1,
            };
        }
        if (p < transferEnd) {
            const u = (p - lowEnd) / (transferEnd - lowEnd);
            const E = Math.PI * u;
            const x = st.aE * (Math.cos(E) - st.ecc);
            const z = -st.bE * Math.sin(E);
            const pos = [x, 0, z];
            const dpos = [-st.aE * Math.sin(E), 0, -st.bE * Math.cos(E)];
            const rE = Math.hypot(x, z);
            const speed = K ? K.hohmannSpeedAt(st, rE) : 0;
            return {
                segment: 'transfer',
                u,
                E,
                pos,
                velDir: norm3(dpos),
                speed,
            };
        }
        const u = (p - transferEnd) / (1 - transferEnd);
        const ang = Math.PI + (TWO_PI + HOHMANN_START_ANGLE - Math.PI) * u;
        return {
            segment: 'target',
            u,
            angle: ang,
            pos: circularPhasePos(st.rOutE, ang),
            velDir: norm3(circularTangentDir(ang)),
            speed: st.v_c2,
        };
    }

    function arrowSegments(arrows) {
        return arrows.filter(a => a.visible !== false).map(a => ({
            a: copy3(a.origin),
            b: add3(a.origin, mul3(a.dir, a.len)),
        }));
    }

    function arrowLabels(arrows) {
        return arrows.filter(a => a.visible !== false && a.text).map(a => {
            const tip = add3(a.origin, mul3(a.dir, a.len));
            return {
                key: 'arrow-' + a.key,
                text: a.text,
                pos: tip,
                pref: copy3(a.dir),
                color: a.color,
            };
        });
    }

    function circularScene(st, phase) {
        const phi = Number.isFinite(Number(phase)) ? Number(phase) : CIRCULAR_DEFAULT_PHASE;
        const pos = circularPhasePos(st.rE, phi);
        const dir = norm3(circularTangentDir(phi));
        const arrows = [{
            key: 'v',
            origin: copy3(pos),
            dir,
            len: speedArrowLen(st.v),
            text: 'v',
            color: CSS_COLORS.velocity,
            colorHex: COLORS.velocity,
            visible: true,
        }];
        const labels = arrowLabels(arrows);
        labels.push({
            key: 'earth',
            text: '地球',
            pos: [0, 1.0, 0],
            pref: [0, 1, 0],
            color: CSS_COLORS.earth,
        });
        labels.push({
            key: 'sat',
            text: '衛星',
            pos: copy3(pos),
            pref: norm3([pos[0], 0.35, pos[2]]),
            color: CSS_COLORS.satellite,
        });
        labels.push({
            key: 'r',
            text: 'r',
            pos: [pos[0] * (1 + 0.55 / st.rE), 0, pos[2] * (1 + 0.55 / st.rE)],
            pref: [pos[0], 0, pos[2]],
            color: CSS_COLORS.radius,
        });
        const segments = arrowSegments(arrows);
        segments.push({ a: [0, 0, 0], b: copy3(pos) });
        return {
            mode: 'circular',
            state: st,
            phi,
            satellite: pos,
            velocityDir: dir,
            sync: isSyncState(st),
            arrows,
            labels,
            segments,
            occluders: EARTH_OCCLUDER(),
        };
    }

    function hohmannScene(st, phase) {
        const info = hohmannPhaseInfo(st, phase);
        const burns = hohmannBurnPoints(st);
        const dv1 = st.dv1;
        const dv2 = st.dv2;
        const dv1Len = dvArrowLen(dv1);
        const dv2Len = dvArrowLen(dv2);
        const dv1Visible = dv1Len > 1e-6;
        const dv2Visible = dv2Len > 1e-6;
        const arrows = [{
            key: 'v',
            origin: copy3(info.pos),
            dir: info.velDir,
            len: speedArrowLen(info.speed),
            text: 'v',
            color: CSS_COLORS.velocity,
            colorHex: COLORS.velocity,
            visible: true,
        }];
        // 第一次點火：在近地點沿切線向前（+x 處的逆時針切線 = -z）。
        arrows.push({
            key: 'dv1',
            origin: copy3(burns.b1),
            dir: [0, 0, -1],
            len: dv1Len,
            text: 'Δv₁',
            color: CSS_COLORS.dv,
            colorHex: COLORS.dv,
            visible: dv1Visible,
        });
        // 第二次點火：在遠地點沿切線向前（-x 處的逆時針切線 = +z）。
        arrows.push({
            key: 'dv2',
            origin: copy3(burns.b2),
            dir: [0, 0, 1],
            len: dv2Len,
            text: 'Δv₂',
            color: CSS_COLORS.dv,
            colorHex: COLORS.dv,
            visible: dv2Visible,
        });
        const labels = arrowLabels(arrows);
        labels.push({
            key: 'earth',
            text: '地球',
            pos: [0, 1.0, 0],
            pref: [0, 1, 0],
            color: CSS_COLORS.earth,
        });
        labels.push({
            key: 'sat',
            text: '衛星',
            pos: copy3(info.pos),
            pref: norm3([info.pos[0], 0.35, info.pos[2]]),
            color: CSS_COLORS.satellite,
        });
        const topE = Math.PI * 0.5;
        const transferTop = info.pos[2] > 0; // 衛星在下方時，標籤往上方橢圓頂端放
        labels.push({
            key: 'transfer',
            text: '轉移軌道',
            pos: [st.aE * (Math.cos(topE) - st.ecc), 0, (transferTop ? -1 : 1) * st.bE * Math.sin(topE)],
            pref: [0, 0, transferTop ? -1 : 1],
            color: CSS_COLORS.transfer,
        });
        labels.push({
            key: 'burn1',
            text: '點火 1',
            pos: [burns.b1[0], 0, burns.b1[2]],
            pref: [1, 0, 0],
            color: CSS_COLORS.dv,
        });
        labels.push({
            key: 'burn2',
            text: '點火 2',
            pos: [burns.b2[0], 0, burns.b2[2]],
            pref: [-1, 0, 0],
            color: CSS_COLORS.dv,
        });
        const segments = arrowSegments(arrows);
        segments.push({ a: [0, 0, 0], b: copy3(info.pos) });
        return {
            mode: 'hohmann',
            state: st,
            phase: info,
            segment: info.segment,
            satellite: info.pos,
            velocityDir: info.velDir,
            burns,
            arrows,
            labels,
            segments,
            occluders: EARTH_OCCLUDER(),
        };
    }

    function sceneFromState(mode, st, phase) {
        if (!st) return null;
        return mode === 'hohmann' ? hohmannScene(st, phase) : circularScene(st, phase);
    }

    function sceneFor(mode, raw, phase) {
        return sceneFromState(mode, stateFor(mode, raw), phase);
    }

    // ────────────────────────── 卡片與面板 ──────────────────────────

    function cardValues(mode, raw) {
        if (!K) return {};
        if (mode === 'hohmann') {
            const st = K.hohmannState(raw || {});
            return {
                vc1: { value: disp(st.v_c1KmS, 2) },
                dv1: { value: disp(st.dv1KmS, 2) },
                vp: { value: disp(st.v_pKmS, 2) },
                va: { value: disp(st.v_aKmS, 2) },
                dv2: { value: disp(st.dv2KmS, 2) },
                t: { value: disp(st.tTransferHours, 2) },
            };
        }
        const st = K.circularState(raw || {});
        const sync = isSyncState(st);
        const out = {
            r: { value: disp(st.rKm, 0) },
            h: { value: disp(st.hKm, 0) },
            v: { value: disp(st.vKmS, 2) },
            T: { value: disp(st.THours, 2) },
            gr: { value: disp(st.g_r, 2) },
            vesc: { value: disp(st.vEscKmS, 2) },
        };
        if (sync) {
            const geo = K.geostationary();
            out.h.note = '精確同步 ' + disp(geo.hKm, 0) + ' km';
            out.T.note = '精確同步 ' + disp(geo.T, 0) + ' s（約 24.0 h）';
        }
        return out;
    }

    function panelSpec() {
        if (!K) return {};
        const out = {};
        for (const m of MODES) {
            const items = [];
            for (const key of CONTROL_SPEC[m]) {
                const meta = SLIDER_META[m][key];
                const lim = K.LIMITS[m][key];
                if (meta.options) {
                    items.push({
                        kind: 'select',
                        id: m + '-' + key,
                        mode: m,
                        key,
                        label: meta.label,
                        value: defaultRaw(m)[key],
                        options: meta.options,
                        test: 'ot-' + m + '-sel-' + key,
                    });
                } else {
                    items.push({
                        kind: 'slider',
                        id: m + '-' + key,
                        mode: m,
                        key,
                        label: meta.label,
                        min: lim.min,
                        max: lim.max,
                        step: lim.step,
                        value: lim.def,
                        unit: meta.unit,
                        dec: meta.dec,
                        test: 'ot-' + m + '-sl-' + key,
                    });
                }
            }
            out[m] = items;
        }
        return out;
    }

    function legendLines(mode, st) {
        if (!st || !K) return [];
        if (mode === 'circular') {
            if (isSyncState(st)) {
                const geo = K.geostationary();
                return [
                    'A 圓軌道 · 同步軌道（約 3.6×10⁴ km、約 24.0 h）',
                    '赤道面 · 地球自轉與衛星同步',
                    '精確值：h = ' + Math.round(geo.hKm) + ' km、v = ' + disp(geo.vKmS, 2) + ' km/s',
                ];
            }
            return [
                'A 圓軌道 · r = ' + disp(st.rE, 2) + ' R_E（h ≈ ' + Math.round(st.hKm) + ' km）',
                '藍 軌道 · 黃 v（速度切線） · 白 衛星',
                '宇宙速度：v₁ 7.9 · v₂ 11.2 · v₃ 16.7 km/s',
            ];
        }
        return [
            'B 霍曼轉移 · 低軌 ' + Math.round(st.h1Km) + ' → 目標 ' + Math.round(st.h2Km) + ' km',
            '藍 低軌圓 · 紫 轉移橢圓 · 黃 目標圓 · 橘 Δv',
        ];
    }

    // ────────────────────────── 文字量測與標籤避碰 ──────────────────────────

    function charEm(ch) {
        if (ch === ' ') return 0.35;
        if (ch === 'Δ' || ch === 'π' || ch === '√') return 0.86;
        if (/[0-9]/.test(ch)) return 0.62;
        if (/[a-zA-Z]/.test(ch)) return 0.58;
        if (ch === '₁' || ch === '₂' || ch === '₃' || ch === '⁴') return 0.42;
        if (/[·×→≈]/.test(ch)) return 0.55;
        return 1.0;
    }

    function estimateTextWidth(text, size) {
        let em = 0;
        for (const ch of String(text)) em += charEm(ch);
        return em * size;
    }

    function estimateLabelSize(text, fontPx) {
        const fp = fontPx || 12;
        return {
            w: estimateTextWidth(text, fp) + 16,
            h: Math.ceil(fp * 1.25) + 10,
        };
    }

    function rectFromBox(b) {
        if (!b) return null;
        if (Number.isFinite(b.left) && Number.isFinite(b.top) &&
            Number.isFinite(b.right) && Number.isFinite(b.bottom)) {
            return b;
        }
        if (Number.isFinite(b.x) && Number.isFinite(b.y) &&
            Number.isFinite(b.w) && Number.isFinite(b.h)) {
            return { left: b.x, top: b.y, right: b.x + b.w, bottom: b.y + b.h };
        }
        return null;
    }

    function overlap(a, b, pad) {
        const p = pad || 0;
        return a.left < b.right + p && a.right > b.left - p &&
            a.top < b.bottom + p && a.bottom > b.top - p;
    }

    function segmentHitsRect(a, b, r, pad) {
        const p = pad || 0;
        const box = { left: r.left - p, top: r.top - p, right: r.right + p, bottom: r.bottom + p };
        if (a.x >= box.left && a.x <= box.right && a.y >= box.top && a.y <= box.bottom) return true;
        if (b.x >= box.left && b.x <= box.right && b.y >= box.top && b.y <= box.bottom) return true;
        const edges = [
            [{ x: box.left, y: box.top }, { x: box.right, y: box.top }],
            [{ x: box.right, y: box.top }, { x: box.right, y: box.bottom }],
            [{ x: box.right, y: box.bottom }, { x: box.left, y: box.bottom }],
            [{ x: box.left, y: box.bottom }, { x: box.left, y: box.top }],
        ];
        for (const [p1, p2] of edges) {
            if (segSegIntersect(a, b, p1, p2)) return true;
        }
        return false;
    }

    function segSegIntersect(p1, p2, p3, p4) {
        const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
        if (Math.abs(d) < 1e-12) return false;
        const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
        const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
        return t >= 0 && t <= 1 && u >= 0 && u <= 1;
    }

    function pointRectDistance(px, py, b) {
        const dx = Math.max(b.left - px, 0, px - b.right);
        const dy = Math.max(b.top - py, 0, py - b.bottom);
        return Math.hypot(dx, dy);
    }

    function nearestPointOnRect(px, py, b) {
        return {
            x: clamp(px, b.left, b.right),
            y: clamp(py, b.top, b.bottom),
        };
    }

    function placeLabels(items, bounds, obstacles, segments, options) {
        const opts = options || {};
        const pad = opts.pad == null ? 5 : opts.pad;
        const maxGap = opts.maxGap == null ? MAX_LABEL_ANCHOR_GAP : opts.maxGap;
        const leaderMin = opts.leaderMin == null ? LABEL_LEADER_MIN : opts.leaderMin;
        const obsRects = (obstacles || []).map(rectFromBox).filter(Boolean);
        const segs = (segments || []).filter(s => s && s.a && s.b).map(s => ({
            a: { x: s.a.x, y: s.a.y },
            b: { x: s.b.x, y: s.b.y },
            left: Math.min(s.a.x, s.b.x),
            right: Math.max(s.a.x, s.b.x),
            top: Math.min(s.a.y, s.b.y),
            bottom: Math.max(s.a.y, s.b.y),
        }));
        const placed = [];
        const results = [];
        const dirs = [];
        for (let k = 0; k < 24; k++) {
            const a = TWO_PI * k / 24;
            dirs.push([Math.cos(a), Math.sin(a)]);
        }
        const gapSteps = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32, 36, maxGap]
            .filter(g => g <= maxGap + 1e-9);
        if (!gapSteps.length || gapSteps[gapSteps.length - 1] < maxGap - 0.5) gapSteps.push(maxGap);
        for (const it of items) {
            const prefRaw = it.pref || [0.6, -0.8];
            const prefN = norm3([prefRaw[0], prefRaw[1], 0]);
            const ordered = [prefN].concat(dirs.map(d => {
                const n = norm3([d[0], d[1], 0]);
                return [n[0], n[1]];
            })).sort((d1, d2) => {
                const u1 = d1[0] * prefN[0] + d1[1] * prefN[1];
                const u2 = d2[0] * prefN[0] + d2[1] * prefN[1];
                return u2 - u1;
            });
            let best = null;
            let bestScore = Infinity;
            let bestAnchorDist = 0;
            let bestCrowded = false;
            let done = false;
            // 硬上限：任何候選都必須讓「盒緣到錨點」≤ maxGap；超過的直接丟掉。
            // 這不是偏好分數，是規格（R3：不能讓標籤飄到 60 個像素外）。
            for (let oi = 0; oi < ordered.length && !done; oi++) {
                const d = ordered[oi];
                const dx = d[0], dy = d[1];
                for (const gap of gapSteps) {
                    const w = it.w;
                    const h = it.h;
                    const support = (Math.abs(dx) * w + Math.abs(dy) * h) / 2;
                    const cx = it.x + dx * (gap + support);
                    const cy = it.y + dy * (gap + support);
                    const box = {
                        left: clamp(cx - w / 2, bounds.left + 3, bounds.right - w - 3),
                        top: clamp(cy - h / 2, bounds.top + 3, bounds.bottom - h - 3),
                        right: 0, bottom: 0, cx: 0, cy: 0,
                    };
                    box.right = box.left + w;
                    box.bottom = box.top + h;
                    box.cx = box.left + w / 2;
                    box.cy = box.top + h / 2;
                    const anchorDist = pointRectDistance(it.x, it.y, box);
                    if (anchorDist > maxGap + 0.01) continue;
                    let collide = 0;
                    if (!opts.ignoreObstacles) {
                        for (const r of obsRects) {
                            // 衛星在近地軌道前方時，投影會落在地球圓盤內（它真的在
                            // 地球前面）。此時衛星／r／v 的標籤可以蓋在地球背景上，
                            // 不該為了避開背景把標籤推到 40 px 外或整顆藏起來。
                            if (it.allowEarthOverlap && r.kind === 'earth') continue;
                            if (overlap(box, r, pad)) collide += 1000;
                        }
                    }
                    for (const r of placed) {
                        if (overlap(box, r, pad)) collide += 1000;
                    }
                    if (!opts.ignoreSegments) {
                        const sp = pad * 0.4;
                        for (const s of segs) {
                            if (box.right < s.left - sp || box.left > s.right + sp ||
                                box.bottom < s.top - sp || box.top > s.bottom + sp) continue;
                            if (segmentHitsRect(s.a, s.b, box, sp)) collide += 150;
                        }
                    }
                    // 方向與 gap 已照偏好排序：第一個完全無碰撞且不壓錨點的
                    // 候選就是最佳解，直接收工（也讓掃描維持在可接受的時間）。
                    if (collide === 0 && anchorDist >= 1.5) {
                        best = box;
                        bestAnchorDist = anchorDist;
                        bestCrowded = false;
                        done = true;
                        break;
                    }
                    let score = collide + oi * 0.6 + gap * 0.15 + anchorDist * 0.5;
                    if (anchorDist < 2) score += 400;
                    if (score < bestScore) {
                        bestScore = score;
                        best = box;
                        bestAnchorDist = anchorDist;
                        bestCrowded = collide > 0;
                    }
                }
            }
            if (!best) {
                // 理論上不會走到（朝畫布內側的候選一定在 maxGap 內）；保險起見
                // 才退回錨點正上方一個盒距，仍不超過 maxGap。
                const w = it.w;
                const h = it.h;
                const cx = clamp(it.x, bounds.left + w / 2 + 3, bounds.right - w / 2 - 3);
                const cy = clamp(it.y - h / 2 - 4, bounds.top + h / 2 + 3, bounds.bottom - h / 2 - 3);
                best = {
                    left: cx - w / 2, top: cy - h / 2, right: cx + w / 2, bottom: cy + h / 2,
                    cx, cy,
                };
                bestAnchorDist = pointRectDistance(it.x, it.y, best);
                bestCrowded = true;
            }
            placed.push(best);
            results.push({
                key: it.key,
                text: it.text,
                color: it.color,
                box: best,
                x: it.x,
                y: it.y,
                w: it.w,
                h: it.h,
                anchorDist: bestAnchorDist,
                leader: bestAnchorDist > leaderMin,
                crowded: bestCrowded,
                allowEarthOverlap: !!it.allowEarthOverlap,
            });
        }
        return results;
    }

    // ────────────────────────── 相機、投影、overlay ──────────────────────────

    function fitView(w, h, halfW, halfH) {
        const W = Math.max(1, Number(w) || 1);
        const H = Math.max(1, Number(h) || 1);
        const scale = Math.min(W / (2 * halfW), H / (2 * halfH));
        const cx = W / 2;
        const cy = H / 2;
        return {
            w: W, h: H, halfW, halfH, scale, cx, cy,
            worldRect: { x0: cx - halfW * scale, y0: cy - halfH * scale, x1: cx + halfW * scale, y1: cy + halfH * scale },
        };
    }

    function circularHalfWFor(rE) {
        return Math.max(1.85, Number(rE) + 0.65);
    }

    function hohmannHalfWFor(st) {
        if (!st) return 2.25;
        return Math.max(2.25, Number(st.rOutE) + 0.9);
    }

    function viewSpecFor(mode, st) {
        if (!st) return { halfW: 3.2, halfH: 2.4, fov: 30, yaw: 0.62, pitch: 0.58 };
        const halfW = mode === 'hohmann' ? hohmannHalfWFor(st) : circularHalfWFor(st.rE);
        const halfH = halfW;
        return { halfW, halfH, fov: 30, yaw: 0.62, pitch: 0.58 };
    }

    function cameraFromSpec(spec, w, h) {
        const W = Math.max(1, Number(w) || 1);
        const H = Math.max(1, Number(h) || 1);
        const aspect = W / H;
        const fov = aspect < 1.25 ? 38 : (spec.fov || 30);
        const view = fitView(W, H, spec.halfW, spec.halfH);
        const tanV = Math.tan((fov * DEG) / 2);
        const dV = spec.halfH / tanV;
        const dH = spec.halfW / (tanV * aspect);
        const dist = Math.max(dV, dH) * 1.07;
        const target = [0, 0, 0];
        const yaw = spec.yaw;
        const pitch = spec.pitch;
        const dir = [
            Math.sin(yaw) * Math.cos(pitch),
            Math.sin(pitch),
            Math.cos(yaw) * Math.cos(pitch),
        ];
        const camPos = [target[0] + dir[0] * dist, target[1] + dir[1] * dist, target[2] + dir[2] * dist];
        return {
            fov, aspect, dist, target, dir, pos: camPos,
            fitDist: dist,
            minDistance: Math.max(0.8, dist * 0.45),
            maxDistance: Math.max(2.0, dist * 2.2),
            halfW: spec.halfW,
            halfH: spec.halfH,
            view,
        };
    }

    function cameraSpecFor(mode, st, w, h) {
        return cameraFromSpec(viewSpecFor(mode, st), w, h);
    }

    function cameraBasis(spec) {
        const fwd = norm3([-spec.dir[0], -spec.dir[1], -spec.dir[2]]);
        let right = norm3(cross3(fwd, [0, 1, 0]));
        if (len3(right) < 1e-8) right = [1, 0, 0];
        const up = norm3(cross3(right, fwd));
        return { fwd, right, up };
    }

    function projectPoint(p, cam) {
        return projectWithBasis(p, cam, cameraBasis(cam));
    }

    function projectWithBasis(p, cam, basis) {
        const w = [p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2]];
        const xc = dot3(w, basis.right);
        const yc = dot3(w, basis.up);
        const zc = dot3(w, basis.fwd);
        if (zc <= 0.05) return null;
        const f = (cam.view.h || 1) / (2 * Math.tan((cam.fov * DEG) / 2));
        return {
            x: cam.view.cx + xc * f / zc,
            y: cam.view.cy - yc * f / zc,
            z: zc,
        };
    }

    function projectPoints(points, cam) {
        const basis = cameraBasis(cam);
        const out = [];
        for (const p of points) {
            const q = projectWithBasis(p, cam, basis);
            if (q) out.push({ x: q.x, y: q.y, z: q.z });
        }
        return out;
    }

    function projectSphere(center, radius, cam) {
        const q = projectPoint(center, cam);
        if (!q) return null;
        const f = (cam.view.h || 1) / (2 * Math.tan((cam.fov * DEG) / 2));
        const dist = len3(sub3(center, cam.pos));
        const R = Math.max(0, Number(radius) || 0);
        if (!(dist > R + 1e-6)) return { cx: q.x, cy: q.y, r: R * f / Math.max(0.05, q.z), z: q.z };
        // 球體在畫面中的視半徑（真剪影）：r = f R / sqrt(d² - R²)。
        return {
            cx: q.x,
            cy: q.y,
            r: R * f / Math.sqrt(dist * dist - R * R),
            z: q.z,
        };
    }

    function vec3From(v) {
        if (Array.isArray(v) && v.length >= 3) return [Number(v[0]), Number(v[1]), Number(v[2])];
        if (v && typeof v === 'object') return [Number(v.x), Number(v.y), Number(v.z)];
        return null;
    }

    function vec3Finite(a) {
        return !!a && Number.isFinite(a[0]) && Number.isFinite(a[1]) && Number.isFinite(a[2]);
    }

    // 把 OrbitControls / three.js 的即時相機（position / target / fov）換成
    // 與 cameraFromSpec 同介面的相機物件；投影、箭頭、圖示縮放與標籤全部
    // 用同一份。Node 驗證器可餵任意 position/target/fov 測試拖曳後的行為。
    function liveCameraFrom(live, w, h) {
        if (!live) return null;
        const pos = vec3From(live.pos);
        const target = vec3From(live.target) || [0, 0, 0];
        const W = Math.max(1, Number(w) || 1);
        const H = Math.max(1, Number(h) || 1);
        if (!vec3Finite(pos) || !vec3Finite(target)) return null;
        const delta = sub3(pos, target);
        const dist = len3(delta);
        if (!(dist > 1e-6)) return null;
        const dir = mul3(delta, 1 / dist);
        const fovRaw = Number(live.fov);
        const fov = (Number.isFinite(fovRaw) && fovRaw > 1 && fovRaw < 170) ? fovRaw : 30;
        const aspect = W / H;
        const view = {
            w: W, h: H, halfW: null, halfH: null, scale: null,
            cx: W / 2, cy: H / 2, worldRect: null,
        };
        return {
            fov, aspect, dist, target: copy3(target), dir, pos: copy3(pos),
            fitDist: dist,
            minDistance: Math.max(0.8, dist * 0.45),
            maxDistance: Math.max(2.0, dist * 2.2),
            halfW: null, halfH: null, view, live: true,
        };
    }

    function pixelsPerWorldAt(p, cam) {
        const q = projectPoint(p, cam);
        if (!q) return 0;
        const f = (cam.view.h || 1) / (2 * Math.tan((cam.fov * DEG) / 2));
        return f / q.z;
    }

    function satelliteWorldScale(pos, cam) {
        const ppw = pixelsPerWorldAt(pos, cam);
        if (!(ppw > 1e-8)) return 1;
        return SATELLITE_SCREEN_HALF_PX / (SATELLITE_WORLD_HALF * ppw);
    }

    function burnWorldScale(pos, cam) {
        const ppw = pixelsPerWorldAt(pos, cam);
        if (!(ppw > 1e-8)) return 1;
        return BURN_SCREEN_HALF_PX / (BURN_WORLD_HALF * ppw);
    }

    // 從相機看，點 p 是否被半徑 1、球心在原點的地球擋住。用射線與球面
    // 交點的第一個正根；p 在地球表面/內部不算遮擋（半透明示意），
    // 必須真的在球體背面（遠側）才回 true。
    function pointOccludedByEarth(p, cam) {
        if (!p || !cam) return false;
        const C = cam.pos;
        const D = sub3(p, C);
        const a = dot3(D, D);
        if (!(a > 1e-12)) return false;
        const b = 2 * dot3(C, D);
        const c = dot3(C, C) - 1.0;
        const disc = b * b - 4 * a * c;
        if (disc <= 1e-9) return false;
        const sd = Math.sqrt(disc);
        const t1 = (-b - sd) / (2 * a);
        const t2 = (-b + sd) / (2 * a);
        // 交點參數在 (0,1) 內代表球面在相機與 p 之間。
        return t1 > 1e-4 && t2 > 1e-4 && t1 < 1 - 1e-4;
    }

    function speedArrowMinPx(w) {
        const n = Number(w);
        return clamp(0.04 * (Number.isFinite(n) ? n : 0), SPEED_ARROW_MIN_PX_FLOOR, SPEED_ARROW_MIN_PX_CAP);
    }

    // 一支 3D 箭頭在相機下的實際螢幕幾何：原點沿方向離開圖示邊緣
    // （iconHalfPx + gapPx），長度保留原本的線性比例；只有低於最短可見像素
    // 時才夾到 minPx 並回報 mult（標籤會寫 ×mult）。
    function arrowProjectionMetrics(arrow, centerPos, cam, iconHalfPx, gapPx, minPx) {
        if (!arrow || !arrow.dir) return null;
        const rawLen = Number(arrow.len);
        if (!(rawLen > 1e-6)) return null;
        const dir = norm3(arrow.dir);
        const qC = projectPoint(centerPos, cam);
        const q1 = projectPoint(add3(centerPos, dir), cam);
        if (!qC || !q1) return null;
        const sx = q1.x - qC.x;
        const sy = q1.y - qC.y;
        const ppwC = Math.hypot(sx, sy);
        if (!(ppwC > 1e-6)) return null;
        const offsetPx = (Number(iconHalfPx) || 0) + (Number(gapPx) || 0);
        const offsetWorld = offsetPx / ppwC;
        const origin = add3(centerPos, mul3(dir, offsetWorld));
        const qO = projectPoint(origin, cam);
        if (!qO) return null;
        const lenPxAt = (ln) => {
            const qt = projectPoint(add3(origin, mul3(dir, ln)), cam);
            if (!qt) return 0;
            return Math.hypot(qt.x - qO.x, qt.y - qO.y);
        };
        const rawPx = lenPxAt(rawLen);
        let len = rawLen;
        let clamped = false;
        const minL = Number.isFinite(Number(minPx)) ? Math.max(0, Number(minPx)) : 0;
        if (minL > 0 && rawPx < minL - 1e-9) {
            clamped = true;
            let lo = rawLen;
            let hi = rawLen * Math.max(1.5, minL / Math.max(rawPx, 1e-6)) * 1.5;
            for (let k = 0; k < 24; k++) {
                const mid = (lo + hi) / 2;
                if (lenPxAt(mid) < minL) lo = mid; else hi = mid;
            }
            len = hi * 1.004;
        }
        const mult = rawLen > 1e-9 ? len / rawLen : 1;
        const tip = add3(origin, mul3(dir, len));
        const qT = projectPoint(tip, cam);
        const screenPx = qT ? Math.hypot(qT.x - qO.x, qT.y - qO.y) : 0;
        return {
            origin, tip, len, rawLen, rawPx, ppw: ppwC,
            clamped, mult, offsetPx, offsetWorld, screenPx,
        };
    }

    // 依即時相機把「基礎場景」（kit 的物理資料）編成「畫面場景」：
    // 圖示固定螢幕大小、箭頭離開圖示、遮擋的物件/標籤隱藏、半徑線單獨回報。
    // 3D 物件更新、overlay、驗證器全部吃這一份（幾何只有一個家）。
    function composeSceneWithCamera(scn, cam, opts) {
        if (!scn || !cam) return null;
        const W = Math.max(1, Number(opts && opts.w) || (cam.view && cam.view.w) || 800);
        const H = Math.max(1, Number(opts && opts.h) || (cam.view && cam.view.h) || 600);
        const satP = copy3(scn.satellite);
        const satOcc = pointOccludedByEarth(satP, cam);
        const burns = scn.burns ? { b1: copy3(scn.burns.b1), b2: copy3(scn.burns.b2) } : null;
        const burnOcc = {
            b1: burns ? pointOccludedByEarth(burns.b1, cam) : false,
            b2: burns ? pointOccludedByEarth(burns.b2, cam) : false,
        };
        const radiusVisible = !satOcc;
        const satScale = satelliteWorldScale(satP, cam);
        const burnScale1 = burns ? burnWorldScale(burns.b1, cam) : 1;
        const burnScale2 = burns ? burnWorldScale(burns.b2, cam) : 1;
        const minPx = speedArrowMinPx(W);
        const rawArrows = scn.arrows || [];
        const arrows = rawArrows.map(a => {
            let center = null;
            let iconHalf = 0;
            let iconOcc = false;
            let minLen = 0;
            if (a.key === 'v') {
                center = satP;
                iconHalf = SATELLITE_SCREEN_HALF_PX;
                iconOcc = satOcc;
                minLen = minPx;
            } else if (a.key === 'dv1' && burns) {
                center = burns.b1;
                iconHalf = BURN_SCREEN_HALF_PX;
                iconOcc = burnOcc.b1;
            } else if (a.key === 'dv2' && burns) {
                center = burns.b2;
                iconHalf = BURN_SCREEN_HALF_PX;
                iconOcc = burnOcc.b2;
            } else {
                center = copy3(a.origin);
                iconHalf = 0;
            }
            const rawLen = Number(a.len) || 0;
            const hidden = {
                ...a, origin: copy3(a.origin), len: 0, rawLen,
                visible: false, clamped: false, mult: 1, offsetPx: 0, screenPx: 0,
            };
            if (iconOcc) return hidden;
            let m = null;
            if (a.key === 'v' || a.key === 'dv1' || a.key === 'dv2') {
                m = arrowProjectionMetrics(a, center, cam, iconHalf, ICON_GAP_PX, minLen);
            } else {
                m = arrowProjectionMetrics(a, center, cam, iconHalf, ICON_GAP_PX, 0);
            }
            if (!m || !(m.len > 1e-6)) return hidden;
            let text = a.text;
            if (a.key === 'v' && m.clamped) {
                const mm = Number.isFinite(m.mult) ? m.mult : 1;
                text = a.text + '×' + mm.toFixed(1);
            }
            return {
                ...a,
                origin: m.origin,
                tip: m.tip,
                len: m.len,
                rawLen: m.rawLen,
                rawPx: m.rawPx,
                screenPx: m.screenPx,
                clamped: m.clamped,
                mult: m.mult,
                offsetPx: m.offsetPx,
                text,
                visible: a.visible !== false && m.len > 1e-6 && !iconOcc,
            };
        });

        const labels = [];
        for (const lb of (scn.labels || [])) {
            if (lb.key && String(lb.key).indexOf('arrow-') === 0) continue;
            if (lb.key === 'sat' && satOcc) continue;
            if (lb.key === 'r' && (satOcc || !radiusVisible)) continue;
            if (lb.key === 'burn1' && burnOcc.b1) continue;
            if (lb.key === 'burn2' && burnOcc.b2) continue;
            let pos = copy3(lb.pos);
            let pref = copy3(lb.pref || [0.6, -0.8, 0]);
            if (lb.key === 'r') {
                // 半徑標籤錨在半徑線上。低軌（r_E ≤ 1.5）時整條線很短、外面
                // 又貼著軌道圓，取 0.45 才不會被軌道線擋住；其餘取 0.72。
                // 半徑線本身畫在疊層上（0→衛星），標籤可蓋在地球背景上。
                const rE = scn.state && Number(scn.state.rE) > 0 ? Number(scn.state.rE) : 6;
                pos = mul3(satP, rE <= 1.5 ? 0.45 : 0.72);
                const radial = satP;
                pref = norm3([-radial[2], 0, radial[0]]);
            } else if (lb.key === 'transfer' && scn.mode === 'hohmann' && scn.state) {
                // 轉移軌道標籤：從橢圓上仍看得見（沒被地球擋住）的點裡，挑
                // 「離兩次點火與衛星最遠」的空曠處，而不是死釘 top/bottom。
                const pts = transferEllipsePoints(scn.state, 64);
                const refs = [
                    projectPoint(scn.burns.b1, cam),
                    projectPoint(scn.burns.b2, cam),
                    projectPoint(scn.satellite, cam),
                ].filter(Boolean);
                let found = null;
                let bestScore = -Infinity;
                for (let i = 0; i < 64; i++) {
                    const p = pts[i];
                    if (pointOccludedByEarth(p, cam)) continue;
                    const q = projectPoint(p, cam);
                    if (!q) continue;
                    let minD = Infinity;
                    for (const r of refs) {
                        minD = Math.min(minD, Math.hypot(q.x - r.x, q.y - r.y));
                    }
                    if (!Number.isFinite(minD)) minD = 0;
                    if (minD > bestScore) {
                        bestScore = minD;
                        found = p;
                    }
                }
                if (found) {
                    pos = found;
                    pref = norm3([found[0], 0, found[2]]);
                } else {
                    continue;
                }
            }
            if (lb.key !== 'earth' && lb.key !== 'r' && pointOccludedByEarth(pos, cam)) continue;
            labels.push({
                ...lb, pos, pref,
                text: lb.text,
                color: lb.color,
            });
        }
        for (const a of arrows) {
            if (!a.visible) continue;
            const tip = add3(a.origin, mul3(a.dir, a.len));
            if (pointOccludedByEarth(tip, cam)) continue;
            labels.push({
                key: 'arrow-' + a.key,
                text: a.text,
                pos: tip,
                pref: copy3(a.dir),
                color: a.color,
                arrowKey: a.key,
            });
        }

        const segments = [];
        for (const a of arrows) {
            if (!a.visible) continue;
            segments.push({ a: copy3(a.origin), b: add3(a.origin, mul3(a.dir, a.len)) });
        }
        const rEForLabel = scn.state && Number(scn.state.rE) > 0 ? Number(scn.state.rE) : 6;
        const radius = {
            a: [0, 0, 0],
            b: copy3(satP),
            visible: radiusVisible,
            labelFraction: rEForLabel <= 1.5 ? 0.45 : 0.72,
        };
        if (radiusVisible) segments.push({ a: [0, 0, 0], b: copy3(satP) });

        const arrowVisible = {};
        for (const a of arrows) arrowVisible[a.key] = a.visible !== false;
        return {
            ...scn,
            arrows,
            labels,
            segments,
            radius,
            satScale,
            satScreenHalfPx: SATELLITE_SCREEN_HALF_PX,
            burnScales: burns ? [burnScale1, burnScale2] : [],
            burnScreenHalfPx: BURN_SCREEN_HALF_PX,
            minSpeedArrowPx: minPx,
            iconGapPx: ICON_GAP_PX,
            occluded: { satellite: satOcc, burn1: burnOcc.b1, burn2: burnOcc.b2 },
            visible: {
                satellite: !satOcc,
                radius: radiusVisible,
                arrows: arrowVisible,
            },
        };
    }

    function arrowInFrame(arrow) {
        return !!(arrow && arrow.visible !== false &&
            Number.isFinite(arrow.len) && arrow.len > 1e-6 &&
            arrow.dir && Number.isFinite(arrow.dir[0]) &&
            Number.isFinite(arrow.dir[1]) && Number.isFinite(arrow.dir[2]));
    }

    function legendBoxFor(lines, w) {
        const fontPx = 11;
        const lineH = 16;
        let maxW = 0;
        for (const line of lines) {
            maxW = Math.max(maxW, estimateTextWidth(line, fontPx));
        }
        const bw = Math.min(Math.max(60, Number(w) - 20), maxW + 22);
        const bh = lines.length * lineH + 12;
        const x = 10;
        const y = 10;
        return {
            left: x, top: y, right: x + bw, bottom: y + bh,
            x, y, w: bw, h: bh, fontPx, lineH,
            maxTextW: maxW,
        };
    }

    function hexToRgba(hex, alpha) {
        const s = String(hex || '').trim();
        if (s.charAt(0) === '#') {
            let h = s.slice(1);
            if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
            if (h.length === 6) {
                const n = parseInt(h, 16);
                if (Number.isFinite(n)) {
                    return 'rgba(' + ((n >> 16) & 255) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255) + ', ' + alpha + ')';
                }
            }
        }
        return s || ('rgba(243, 234, 216, ' + alpha + ')');
    }

    // 圖版左下角的比例尺：長度 = 1 個地球半徑（R_E）在目前相機下的投影。
    // 用相機距離換算「地心處每世界單位幾像素」，所以近地軌道與同步軌道
    // 的尺標會隨縮放自動變長／變短，是真的比例尺而不是裝飾。
    function scaleBarLayout(cam, w, h) {
        if (!cam || !cam.view) return null;
        const H = Math.max(1, Number(h) || 1);
        const fov = (Number(cam.fov) || 30) * DEG;
        const f = H / (2 * Math.tan(fov / 2));
        const dist = Math.max(1e-6, Number(cam.dist) || 1);
        const ppw = f / dist;
        const fontPx = 10;
        const labelW = estimateTextWidth(SCALE_BAR_LABEL, fontPx);
        const barPx = Math.max(10, ppw);
        const bw = Math.max(barPx, labelW) + 16;
        const bh = 40;
        const x = 18;
        const y = H - 18 - bh;
        return {
            left: x - 4, top: y, right: x + bw, bottom: y + bh,
            x, y, w: bw, h: bh,
            barPx, fontPx, label: SCALE_BAR_LABEL,
            labelX: x, labelY: y + 7, barY: y + 29,
        };
    }

    function pickEarthLabelAnchor(earth, sz, bounds, segments, obstacles) {
        if (!earth) return null;
        const pad = 5;
        let best = null;
        let bestScore = Infinity;
        for (let i = 0; i < 32; i++) {
            // 螢幕 y 向下：0 = 右、π/2 = 下。由下開始掃，預設偏好下方（軌道多在
            // 地球上方/右側），但真正的判準是避開所有軌道與箭頭筆畫。
            const ang = Math.PI / 2 + TWO_PI * i / 32;
            const dx = Math.cos(ang);
            const dy = Math.sin(ang);
            const gap = 10;
            const support = (Math.abs(dx) * sz.w + Math.abs(dy) * sz.h) / 2;
            const cx = earth.cx + dx * (earth.r + gap + support);
            const cy = earth.cy + dy * (earth.r + gap + support);
            const box = {
                left: cx - sz.w / 2, top: cy - sz.h / 2,
                right: cx + sz.w / 2, bottom: cy + sz.h / 2,
                cx, cy,
            };
            if (box.left < bounds.left + 3 || box.top < bounds.top + 3 ||
                box.right > bounds.right - 3 || box.bottom > bounds.bottom - 3) continue;
            let score = 0;
            for (const r of obstacles) {
                if (overlap(box, r, pad)) score += 1000;
            }
            const sp = pad * 0.4;
            for (const sg of segments) {
                if (box.right < Math.min(sg.a.x, sg.b.x) - sp || box.left > Math.max(sg.a.x, sg.b.x) + sp ||
                    box.bottom < Math.min(sg.a.y, sg.b.y) - sp || box.top > Math.max(sg.a.y, sg.b.y) + sp) continue;
                if (segmentHitsRect(sg.a, sg.b, box, sp)) score += 150;
            }
            score += (1 - dy) * 0.5;
            if (score < bestScore) {
                bestScore = score;
                best = {
                    x: earth.cx + dx * earth.r,
                    y: earth.cy + dy * earth.r,
                    pref: [dx, dy],
                    angle: ang,
                };
            }
        }
        return best;
    }

    function overlayLayout(mode, st, scn, phase, w, h, liveCam) {
        const spec = viewSpecFor(mode, st);
        const live = liveCam ? liveCameraFrom(liveCam, w, h) : null;
        const cam = live || cameraFromSpec(spec, w, h);
        const view = cam.view;
        const W = view.w;
        const H = view.h;
        const lines = legendLines(mode, st);
        const legend = legendBoxFor(lines, W);
        const scaleBar = scaleBarLayout(cam, W, H);
        const basis = cameraBasis(cam);
        const viewScn = composeSceneWithCamera(scn, cam, { w: W, h: H });
        const satQ = projectWithBasis(scn.satellite, cam, basis);
        const satVisible = !!(viewScn && viewScn.visible && viewScn.visible.satellite);
        const sat = satQ ? {
            x: satQ.x, y: satQ.y, z: satQ.z,
            visible: satVisible,
            halfPx: SATELLITE_SCREEN_HALF_PX,
            scale: viewScn.satScale,
        } : null;
        const arrows = (viewScn.arrows || []).map(a => {
            const o = projectWithBasis(a.origin, cam, basis);
            const tip = add3(a.origin, mul3(a.dir, a.len));
            const t = projectWithBasis(tip, cam, basis);
            if (!o && !t) return null;
            const oo = o || t;
            const tt = t || o;
            return {
                key: a.key,
                o: { x: oo.x, y: oo.y, z: oo.z },
                t: { x: tt.x, y: tt.y, z: tt.z },
                visible: a.visible !== false,
                rawLen: a.rawLen,
                rawPx: a.rawPx,
                screenPx: a.screenPx,
                lensPx: Math.hypot(tt.x - oo.x, tt.y - oo.y),
                mult: a.mult,
                clamped: !!a.clamped,
                offsetPx: a.offsetPx,
                text: a.text,
                len: a.len,
                origin: copy3(a.origin),
                dir: copy3(a.dir),
            };
        }).filter(Boolean);

        const obstacles = [];
        const earth = projectSphere([0, 0, 0], 1, cam);
        if (earth) {
            obstacles.push({
                kind: 'earth',
                left: earth.cx - earth.r,
                top: earth.cy - earth.r,
                right: earth.cx + earth.r,
                bottom: earth.cy + earth.r,
            });
        }
        obstacles.push(legend);
        if (scaleBar) obstacles.push(scaleBar);
        const iconObstacles = [];
        if (sat && satVisible) {
            const sb = {
                left: sat.x - SATELLITE_SCREEN_HALF_PX,
                top: sat.y - SATELLITE_SCREEN_HALF_PX,
                right: sat.x + SATELLITE_SCREEN_HALF_PX,
                bottom: sat.y + SATELLITE_SCREEN_HALF_PX,
            };
            iconObstacles.push(sb);
            obstacles.push(sb);
        }
        if (mode === 'hohmann' && scn.burns) {
            const burnKeys = ['b1', 'b2'];
            const occKeys = ['burn1', 'burn2'];
            for (let bi = 0; bi < 2; bi++) {
                const bp = scn.burns[burnKeys[bi]];
                const occluded = viewScn.occluded && viewScn.occluded[occKeys[bi]];
                if (occluded) continue;
                const q = projectWithBasis(bp, cam, basis);
                if (!q) continue;
                const bb = {
                    left: q.x - BURN_SCREEN_HALF_PX,
                    top: q.y - BURN_SCREEN_HALF_PX,
                    right: q.x + BURN_SCREEN_HALF_PX,
                    bottom: q.y + BURN_SCREEN_HALF_PX,
                };
                iconObstacles.push(bb);
                obstacles.push(bb);
            }
        }

        const segments = [];
        for (const s of (viewScn.segments || [])) {
            const a = projectWithBasis(s.a, cam, basis);
            const b = projectWithBasis(s.b, cam, basis);
            if (a && b) segments.push({ a, b });
        }
        const addPolyline = (pts) => {
            let prev = null;
            for (const p of pts) {
                const q = projectWithBasis(p, cam, basis);
                if (q && prev) segments.push({ a: prev, b: q });
                prev = q;
            }
        };
        if (mode === 'hohmann') {
            addPolyline(transferEllipsePoints(st, 96));
            addPolyline(orbitCirclePoints(st.r1E, 64));
            addPolyline(orbitCirclePoints(st.r2E, 64));
        } else {
            addPolyline(orbitCirclePoints(st.rE, 96));
        }

        const bounds = { left: 0, top: 0, right: W, bottom: H };
        const labels = [];
        for (const lb of viewScn.labels) {
            const sz = estimateLabelSize(lb.text, 12);
            let x = 0;
            let y = 0;
            let pref2 = [0.6, -0.8];
            if (lb.key === 'earth' && earth) {
                const anch = pickEarthLabelAnchor(earth, sz, bounds, segments, obstacles);
                if (anch) {
                    x = anch.x;
                    y = anch.y;
                    pref2 = anch.pref;
                } else {
                    const q = projectWithBasis(lb.pos, cam, basis);
                    if (!q) continue;
                    x = q.x; y = q.y;
                }
            } else {
                const q = projectWithBasis(lb.pos, cam, basis);
                if (!q) continue;
                x = q.x;
                y = q.y;
                if (lb.key === 'r') {
                    const qc = projectWithBasis([0, 0, 0], cam, basis);
                    if (qc) {
                        const dx = q.x - qc.x;
                        const dy = q.y - qc.y;
                        const dl = Math.hypot(dx, dy);
                        if (dl > 1e-3) pref2 = [-dy / dl, dx / dl];
                    }
                } else {
                    const pref3 = lb.pref || [0.6, -0.8, 0];
                    const q2 = projectWithBasis(add3(lb.pos, mul3(norm3(pref3), 0.25)), cam, basis);
                    if (q2) {
                        const dx = q2.x - q.x;
                        const dy = q2.y - q.y;
                        const dl = Math.hypot(dx, dy);
                        if (dl > 1e-3) pref2 = [dx / dl, dy / dl];
                    }
                }
            }
            labels.push({
                key: lb.key,
                text: lb.text,
                color: lb.color,
                x, y,
                pref: pref2,
                w: sz.w,
                h: sz.h,
                allowEarthOverlap: lb.key === 'sat' || lb.key === 'r' ||
                    lb.key === 'arrow-v',
            });
        }
        // 放置順序＝重要性：地球、r、衛星先挑；箭頭標籤最後（沒位置就收起）。
        const labelPriority = {
            earth: 0, r: 1, sat: 2, burn1: 3, burn2: 4, transfer: 5,
            'arrow-v': 6, 'arrow-dv1': 7, 'arrow-dv2': 8,
        };
        labels.sort((a, b) => {
            const pa = labelPriority[a.key] == null ? 9 : labelPriority[a.key];
            const pb = labelPriority[b.key] == null ? 9 : labelPriority[b.key];
            return pa - pb;
        });
        const placedAll = placeLabels(labels, bounds, obstacles, segments, {
            pad: 5,
            maxGap: MAX_LABEL_ANCHOR_GAP,
            leaderMin: LABEL_LEADER_MIN,
        });
        // 沒有無碰撞位置（多半是 390 px 的極端參數）的標籤直接收起：
        // 規格（R3）允許簡化／隱藏非必要標籤，而不是讓它壓線或壓別的標籤。
        const placed = placedAll.filter(lb => !lb.crowded);

        let radius = { a: null, b: null, visible: false, px: 0 };
        if (viewScn.radius) {
            const qa = projectWithBasis(viewScn.radius.a, cam, basis);
            const qb = projectWithBasis(viewScn.radius.b, cam, basis);
            if (qa && qb) {
                radius = {
                    a: { x: qa.x, y: qa.y, z: qa.z },
                    b: { x: qb.x, y: qb.y, z: qb.z },
                    visible: !!viewScn.radius.visible,
                    px: Math.hypot(qb.x - qa.x, qb.y - qa.y),
                    labelFraction: viewScn.radius.labelFraction,
                };
            }
        }

        return {
            w: W, h: H, cam, spec, view, lines, legend, scaleBar, sat, arrows,
            labels: placed, obstacles, segments, iconObstacles,
            occluder: earth, earth, radius,
            viewScn, composition: viewScn,
            visible: viewScn.visible,
            occluded: viewScn.occluded,
            live: !!cam.live,
            maxLabelAnchorGap: MAX_LABEL_ANCHOR_GAP,
        };
    }

    function parseQueryParams(mode, search) {
        const qs = new URLSearchParams(search || '');
        const out = { circular: defaultRaw('circular'), hohmann: defaultRaw('hohmann') };
        const qm = qs.get('mode');
        const active = MODES.indexOf(qm) >= 0 ? qm : (MODES.indexOf(mode) >= 0 ? mode : 'circular');
        if (active === 'circular') {
            const p = qs.get('preset');
            if (p && K && K.PRESETS[p]) {
                out.circular.rE = K.PRESETS[p].rE;
                out.circular.preset = p;
            }
        }
        for (const key of CONTROL_SPEC[active]) {
            const meta = SLIDER_META[active][key];
            if (!meta || meta.options) continue;
            const raw = qs.get(key);
            if (raw == null) continue;
            const v = parseFloat(raw);
            if (!Number.isFinite(v)) continue;
            out[active][key] = snapToLimit(v, K.LIMITS[active][key]);
            if (active === 'circular' && key === 'rE') {
                out.circular.preset = presetForRE(out.circular.rE);
            }
        }
        return { mode: active, params: out };
    }

    // ────────────────────────── 瀏覽器 DOM ──────────────────────────

    const state = {
        mode: 'circular',
        vals: {
            circular: defaultRaw('circular'),
            hohmann: defaultRaw('hohmann'),
        },
        phase: { circular: CIRCULAR_DEFAULT_PHASE, hohmann: HOHMANN_DEFAULT_PHASE },
        running: false,
        demoOn: false,
        demoStart: null,
        simTime: 0,
        userTouched: false,
        q: new URLSearchParams((typeof location !== 'undefined' && location.search) || ''),
    };

    let cardLast = {};
    let cardNotes = {};
    let domReady = false;

    function $(id) { return document.getElementById(id); }

    function injectStyle() {
        if ($('cm-style')) return;
        const st = document.createElement('style');
        st.id = 'cm-style';
        st.textContent = `
            #controlPanel { gap: 16px !important; }
            .cm-hidden { display: none !important; }
            .cm-mode-group { display: flex; flex-direction: column; gap: 14px; }
            .cm-buttons { display: flex !important; flex-direction: column; gap: 7px; }
            .cm-buttons button { padding: 10px !important; font-size: 0.92rem !important; margin: 0 !important; }
            .cm-formula { padding: 11px 12px; background: rgba(2, 6, 16, 0.55); border: 1px solid rgba(148, 163, 184, 0.16); border-radius: 11px; font-size: 0.8rem; overflow-x: auto; }
            .cm-formula-title { font-family: ui-monospace, monospace; font-weight: 800; letter-spacing: 0.06em; color: #64748b; margin-bottom: 4px; font-size: 0.68rem; text-transform: uppercase; }
            .cm-formula-line { overflow-x: auto; overflow-y: hidden; }
            .cm-formula .katex { color: #e2e8f0; }
            .cm-formula .katex-display { margin: 0.3em 0 !important; }
            .cm-card-note { font-size: 0.7rem; font-weight: 600; color: #64748b; margin-top: 2px; }
            .cm-mode-select, .cm-slider-select { width: 100%; padding: 9px 12px; font-size: 0.9rem; font-weight: 700; border: 1px solid rgba(148, 163, 184, 0.28); border-radius: 11px; background: #0b1220; color: #e2e8f0; cursor: pointer; }
            .cm-val { font-family: ui-monospace, monospace; font-weight: 800; color: #38bdf8; }
            #dataCardsGrid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 9px !important; }
            #dataCardsGrid .data-card { padding: 11px 12px 12px !important; }
            .cm-overlay { position: absolute; left: 0; top: 0; width: 100%; height: 100%;
                pointer-events: none; z-index: 2; }
            .ot-three-error { padding: 18px; color: #b91c1c; font-size: 0.86rem; }
        `;
        document.head.appendChild(st);
    }

    function buildPanel() {
        const host = $('controlPanel');
        if (!host) return;
        host.innerHTML = '';
        const modeRow = document.createElement('div');
        modeRow.className = 'control-box';
        modeRow.innerHTML = '<label for="cmModeSelect"><span>模式</span></label>' +
            '<select id="cmModeSelect" class="cm-mode-select" data-testid="ot-mode-select">' +
            MODE_SELECT.map(o => `<option value="${o.v}">${o.t}</option>`).join('') +
            '</select>';
        host.appendChild(modeRow);

        for (const m of MODES) {
            const group = document.createElement('div');
            group.className = 'cm-mode-group cm-hidden';
            group.dataset.mode = m;
            const formula = document.createElement('div');
            formula.id = 'formula-' + m;
            formula.className = 'cm-formula cm-hidden';
            formula.dataset.formulaFor = m;
            formula.dataset.mode = m;
            group.appendChild(formula);

            for (const item of panelSpec()[m]) {
                const box = document.createElement('div');
                box.className = 'control-box';
                box.dataset.mode = m;
                box.dataset.control = item.key;
                if (item.kind === 'select') {
                    box.innerHTML = `<label for="${item.id}"><span>${item.label}</span></label>` +
                        `<select id="${item.id}" class="cm-slider-select" data-mode="${m}" data-key="${item.key}" data-testid="${item.test}">` +
                        item.options.map(o => `<option value="${o.v}">${o.t}</option>`).join('') +
                        '</select>';
                } else {
                    const hint = (m === 'circular' && item.key === 'rE')
                        ? `<div class="ls-hint">高度 h ≈ <span id="circular-rE-hVal">382</span> km</div>`
                        : '';
                    box.innerHTML =
                        `<label for="${item.id}"><span>${item.label}</span> ` +
                        `<span class="cm-val" id="${item.id}-val"></span></label>` +
                        `<input type="range" id="${item.id}" data-mode="${m}" data-key="${item.key}" ` +
                        `min="${item.min}" max="${item.max}" step="${item.step}" value="${item.value}" ` +
                        `data-testid="${item.test}">` + hint;
                }
                group.appendChild(box);
            }
            host.appendChild(group);
        }

        const btns = document.createElement('div');
        btns.className = 'cm-buttons';
        btns.innerHTML = '<button type="button" id="cmStart" aria-pressed="false" data-testid="ot-start">開始</button>' +
            '<button type="button" id="cmReset" class="cm-btn-secondary" data-testid="ot-reset">重設</button>';
        host.appendChild(btns);
    }

    function buildCards() {
        const host = $('dataCardsGrid');
        if (!host) return;
        host.innerHTML = '';
        for (const m of MODES) {
            for (const c of CARD_SPEC[m]) {
                const card = document.createElement('div');
                card.className = 'data-card cm-hidden' + (c.highlight ? ' highlight' : '');
                card.dataset.mode = m;
                card.dataset.cardId = c.id;
                card.id = `card-${m}-${c.id}`;
                card.innerHTML =
                    `<span class="card-label">${c.label}</span>` +
                    `<div class="card-num-wrapper"><span class="card-num" id="val-${m}-${c.id}">0</span>` +
                    `<span class="card-unit"> ${c.unit}</span></div>` +
                    `<div class="cm-card-note cm-hidden" id="note-${m}-${c.id}"></div>`;
                host.appendChild(card);
            }
        }
    }

    function syncControlValue(m, key, value) {
        const meta = SLIDER_META[m] && SLIDER_META[m][key];
        if (!meta) return;
        if (meta.options) {
            const el = $(m + '-' + key);
            if (el) el.value = String(value);
            return;
        }
        const el = $(m + '-' + key);
        const label = $(m + '-' + key + '-val');
        const dec = meta.dec;
        const v = Number(value);
        if (el) el.value = String(v);
        if (el && typeof window !== 'undefined' && window.LabShell && window.LabShell.syncRange) {
            window.LabShell.syncRange(el);
        }
        if (label) label.textContent = Number.isFinite(v) ? v.toFixed(dec) + ' ' + meta.unit : '—';
        if (m === 'circular' && key === 'rE') {
            const hVal = $('circular-rE-hVal');
            if (hVal && K) {
                const st = K.circularState({ rE: v });
                hVal.textContent = String(Math.round(st.hKm));
            }
            const psel = $('circular-preset');
            if (psel) psel.value = presetForRE(v);
        }
    }

    function syncAllControls() {
        for (const m of MODES) {
            for (const key of CONTROL_SPEC[m]) {
                syncControlValue(m, key, state.vals[m][key]);
            }
        }
        const ms = $('cmModeSelect');
        if (ms) ms.value = state.mode;
    }

    function setFormula(mode) {
        for (const m of MODES) {
            const box = $('formula-' + m);
            if (!box) continue;
            box.classList.toggle('cm-hidden', m !== mode);
            if (m !== mode) continue;
            const src = FORMULAS[m] || [];
            const fallback = FORMULA_FALLBACK[m] || '';
            let ok = false;
            if (typeof katex !== 'undefined' && katex.renderToString) {
                try {
                    box.innerHTML = '<div class="cm-formula-title">核心關係</div>' +
                        src.map(s => `<div class="cm-formula-line">${katex.renderToString(s, { throwOnError: false, displayMode: true })}</div>`).join('');
                    ok = true;
                } catch (e) { ok = false; }
            }
            if (!ok) {
                box.innerHTML = '<div class="cm-formula-title">核心關係</div>' +
                    `<div style="font-weight:700;font-size:0.85rem;">${fallback}</div>`;
            }
            if (typeof PhysicsUtils !== 'undefined' && PhysicsUtils.typesetMath) {
                try { PhysicsUtils.typesetMath(box); } catch (e) { /* ignore */ }
            }
        }
    }

    function setVisibility() {
        document.querySelectorAll('.cm-mode-group').forEach(el => {
            el.classList.toggle('cm-hidden', el.dataset.mode !== state.mode);
        });
        document.querySelectorAll('[data-formula-for]').forEach(el => {
            el.classList.toggle('cm-hidden', el.dataset.mode !== state.mode);
        });
        document.querySelectorAll('#dataCardsGrid .data-card').forEach(el => {
            el.classList.toggle('cm-hidden', el.dataset.mode !== state.mode);
        });
    }

    function updateCards(st) {
        const m = state.mode;
        const vals = cardValues(m, state.vals[m]);
        const spec = CARD_SPEC[m] || [];
        for (const c of spec) {
            const v = vals[c.id] || { value: '—' };
            const el = $('val-' + m + '-' + c.id);
            if (el) el.textContent = v.value;
            if (cardLast[m + '-' + c.id] !== v.value) {
                cardLast[m + '-' + c.id] = v.value;
            }
            const noteEl = $('note-' + m + '-' + c.id);
            if (noteEl) {
                if (v.note) {
                    noteEl.textContent = v.note;
                    noteEl.classList.remove('cm-hidden');
                } else {
                    noteEl.textContent = '';
                    noteEl.classList.add('cm-hidden');
                }
            }
        }
    }

    function readQuery() {
        if (typeof location === 'undefined') return new URLSearchParams('');
        const qs = new URLSearchParams(location.search || '');
        state.q = qs;
        const parsed = parseQueryParams('circular', location.search || '');
        state.mode = parsed.mode;
        state.vals = parsed.params;
        state.running = qs.get('start') === '1';
        state.demoOn = false;
        return qs;
    }

    function applyState(options) {
        if (!K) return;
        const st = stateFor(state.mode, state.vals[state.mode]);
        if (!st) return;
        syncAllControls();
        updateCards(st);
        if (!renderer) return;
        homeCamera(state.userTouched);
        if (options && options.render) renderNow();
    }

    function syncRunButton() {
        const btn = $('cmStart');
        if (!btn) return;
        btn.textContent = state.running ? '暫停' : '開始';
        btn.setAttribute('aria-pressed', state.running ? 'true' : 'false');
        btn.classList.toggle('is-running', state.running);
    }

    function stopRunning() {
        state.running = false;
        syncRunButton();
    }

    function setMode(next) {
        if (MODES.indexOf(next) < 0) return;
        state.running = false;
        state.demoOn = false;
        state.demoStart = null;
        state.mode = next;
        state.simTime = 0;
        state.userTouched = false;
        const ms = $('cmModeSelect');
        if (ms) ms.value = next;
        setVisibility();
        setFormula(next);
        applyState();
        homeCamera(false);
        renderNow();
        syncRunButton();
    }

    function resetCurrent() {
        state.running = false;
        state.demoOn = false;
        state.demoStart = null;
        state.simTime = 0;
        state.vals[state.mode] = defaultRaw(state.mode);
        state.phase[state.mode] = state.mode === 'hohmann' ? HOHMANN_DEFAULT_PHASE : CIRCULAR_DEFAULT_PHASE;
        state.userTouched = false;
        syncAllControls();
        applyState();
        homeCamera(false);
        renderNow();
        syncRunButton();
    }

    function bindEvents() {
        const ms = $('cmModeSelect');
        if (ms) ms.addEventListener('change', () => setMode(ms.value));

        document.querySelectorAll('#controlPanel input[type=range][data-key]').forEach(el => {
            el.addEventListener('input', () => {
                const m = el.dataset.mode;
                const key = el.dataset.key;
                const lim = K.LIMITS[m][key];
                const v = snapToLimit(parseFloat(el.value), lim);
                state.vals[m][key] = v;
                if (m === 'circular' && key === 'rE') {
                    state.vals.circular.preset = presetForRE(v);
                }
                state.running = false;
                state.demoOn = false;
                syncControlValue(m, key, v);
                syncRunButton();
                applyState();
                renderNow();
            });
        });

        document.querySelectorAll('#controlPanel select[data-key]').forEach(el => {
            el.addEventListener('change', () => {
                const m = el.dataset.mode;
                const key = el.dataset.key;
                state.running = false;
                state.demoOn = false;
                syncRunButton();
                if (m === 'circular' && key === 'preset') {
                    const p = el.value;
                    if (K.PRESETS[p]) {
                        state.vals.circular.rE = K.PRESETS[p].rE;
                        state.vals.circular.preset = p;
                    } else {
                        state.vals.circular.preset = 'custom';
                    }
                }
                applyState();
                homeCamera(state.userTouched);
                renderNow();
            });
        });

        const start = $('cmStart');
        if (start) start.addEventListener('click', () => {
            if (state.running) {
                stopRunning();
                return;
            }
            if (!state.demoOn) {
                const demo = DEMO[state.mode];
                state.demoStart = demo ? state.vals[state.mode][demo.key] : null;
                state.demoOn = true;
                state.simTime = 0;
            }
            state.running = true;
            syncRunButton();
        });
        const reset = $('cmReset');
        if (reset) reset.addEventListener('click', () => resetCurrent());

        const wrap = $('physicsCanvas');
        if (wrap) wrap.addEventListener('dblclick', () => {
            state.userTouched = false;
            homeCamera(false);
            renderNow();
        });
    }

    // ────────────────────────── three.js ──────────────────────────

    let renderer = null;
    let scene = null;
    let camera = null;
    let controls = null;
    let clock = null;
    let canvas = null;
    let htmlCanvas = null;
    let ctx = null;
    let modeObjs = {};
    let earthGroup = null;
    let earthClouds = null;
    let geoms = [];

    function ensureImportMap() {
        if (document.querySelector('script[type="importmap"][data-ot-map]')) return;
        const im = document.createElement('script');
        im.type = 'importmap';
        im.dataset.otMap = '1';
        im.textContent = JSON.stringify({
            imports: {
                three: 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
                'three/addons/': 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/',
            },
        });
        document.head.appendChild(im);
    }

    function dirVec(dir) {
        if (!dir) return { x: 0, y: 0, z: 0 };
        if (Array.isArray(dir)) return { x: Number(dir[0]) || 0, y: Number(dir[1]) || 0, z: Number(dir[2]) || 0 };
        return { x: Number(dir.x) || 0, y: Number(dir.y) || 0, z: Number(dir.z) || 0 };
    }

    function setArrow(THREE, mesh, o, len) {
        if (!mesh) return;
        const d = dirVec(o.dir);
        const l = Math.hypot(d.x, d.y, d.z) || 1;
        const del = len == null ? (o.len || 0) : len;
        const visible = o.visible !== false && del > 1e-5;
        mesh.visible = visible;
        if (!visible) return;
        const ux = d.x / l, uy = d.y / l, uz = d.z / l;
        mesh.position.set(o.origin[0], o.origin[1], o.origin[2]);
        mesh.scale.set(1, 1, del / 0.34);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(ux, uy, uz));
        mesh.userData.len = del;
    }

    // 箭頭：核心（桿＋錐）之外再加一層低透明度 additive 光暈，深空上才立體。
    // 幾何總長固定 0.34（setArrow 以 del/0.34 縮放），箭尖與物理長度一致。
    function makeArrow(THREE, hex) {
        const g = new THREE.Group();
        const coreMat = new THREE.MeshBasicMaterial({ color: hex });
        const glowMat = new THREE.MeshBasicMaterial({
            color: hex, transparent: true, opacity: 0.16,
            blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const shaftGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.22, 8);
        const shaft = new THREE.Mesh(shaftGeo, coreMat);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.z = 0.11;
        const headGeo = new THREE.ConeGeometry(0.042, 0.12, 12);
        const head = new THREE.Mesh(headGeo, coreMat);
        head.rotation.x = Math.PI / 2;
        head.position.z = 0.28;
        const glowShaftGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.22, 8);
        const glowShaft = new THREE.Mesh(glowShaftGeo, glowMat);
        glowShaft.rotation.x = Math.PI / 2;
        glowShaft.position.z = 0.11;
        const glowHeadGeo = new THREE.ConeGeometry(0.072, 0.125, 12);
        const glowHead = new THREE.Mesh(glowHeadGeo, glowMat);
        glowHead.rotation.x = Math.PI / 2;
        glowHead.position.z = 0.2775;
        g.add(glowShaft, glowHead, shaft, head);
        g.visible = false;
        geoms.push(shaftGeo, headGeo, glowShaftGeo, glowHeadGeo);
        return g;
    }

    function makeLine(THREE, hex, opacity, dashed) {
        const geo = new THREE.BufferGeometry();
        const mat = dashed
            ? new THREE.LineDashedMaterial({ color: hex, transparent: opacity < 1, opacity, dashSize: 0.11, gapSize: 0.08 })
            : new THREE.LineBasicMaterial({ color: hex, transparent: opacity < 1, opacity });
        const line = new THREE.Line(geo, mat);
        line.frustumCulled = false;
        geoms.push(geo);
        return line;
    }

    // 軌道的柔光管：WebGL 的 Line 線寬固定 1 px，用細管（additive）鋪一層
    // 「發光軌道」的體感，真正的 1 px 線仍畫在上面保持銳利。
    function makeGlowTube(THREE, hex, opacity) {
        const geo = new THREE.BufferGeometry();
        const mat = new THREE.MeshBasicMaterial({
            color: hex, transparent: true, opacity,
            blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.frustumCulled = false;
        return mesh;
    }

    function setGlowTube(THREE, mesh, pts, tubeRadius, closed) {
        if (!mesh) return;
        if (!pts || pts.length < 3) { mesh.visible = false; return; }
        const src = (closed && pts.length > 3) ? pts.slice(0, -1) : pts;
        const curve = new THREE.CatmullRomCurve3(
            src.map(p => new THREE.Vector3(p[0], p[1], p[2])), !!closed);
        const seg = Math.max(24, Math.min(180, src.length));
        const geo = new THREE.TubeGeometry(curve, seg, tubeRadius, 5, !!closed);
        if (mesh.geometry) mesh.geometry.dispose();
        mesh.geometry = geo;
        mesh.visible = true;
    }

    function tubeRadiusFor(rE) {
        return clamp(0.0035 * (Number(rE) || 1) + 0.004, 0.007, 0.026);
    }

    // 方向箭頭的尺度跟著軌道半徑走：近地軌道要小、大橢圓要夠大才看得見。
    function chevronSizeFor(rE) {
        const r = Number(rE) || 1;
        return {
            s: clamp(0.035 * r + 0.03, 0.062, 0.26),
            w: clamp(0.02 * r + 0.02, 0.04, 0.14),
        };
    }

    // 軌道上的小方向箭頭（沿切線向前），讓「向東／逆時針」直接看得見。
    function orbitChevronPairs(rE, angles, size) {
        const pairs = [];
        const s = size.s, w = size.w;
        for (const a of angles) {
            const p = circularPhasePos(rE, a);
            const t = norm3(circularTangentDir(a));
            const n = [-t[2], 0, t[0]];
            const back = sub3(p, mul3(t, s));
            pairs.push([back[0] + n[0] * w, 0, back[2] + n[2] * w, p[0], 0, p[2]]);
            pairs.push([back[0] - n[0] * w, 0, back[2] - n[2] * w, p[0], 0, p[2]]);
        }
        return pairs;
    }

    // 轉移橢圓上只畫近地點 → 遠地點（E: 0 → π）的方向箭頭。
    function transferChevronPairs(st, count) {
        const pairs = [];
        const n = Math.max(4, count || 12);
        const a = st.aE, b = st.bE, e = st.ecc;
        const sz = chevronSizeFor(a);
        for (let i = 1; i <= n; i++) {
            const E = Math.PI * i / (n + 1);
            const p = [a * (Math.cos(E) - e), 0, -b * Math.sin(E)];
            const t = norm3([-a * Math.sin(E), 0, -b * Math.cos(E)]);
            const nrm = [-t[2], 0, t[0]];
            const back = sub3(p, mul3(t, sz.s));
            pairs.push([back[0] + nrm[0] * sz.w, 0, back[2] + nrm[2] * sz.w, p[0], 0, p[2]]);
            pairs.push([back[0] - nrm[0] * sz.w, 0, back[2] - nrm[2] * sz.w, p[0], 0, p[2]]);
        }
        return pairs;
    }

    function makeChevrons(THREE, hex, opacity) {
        const geo = new THREE.BufferGeometry();
        const mat = new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false });
        const ls = new THREE.LineSegments(geo, mat);
        ls.frustumCulled = false;
        geoms.push(geo);
        return ls;
    }

    function setChevronPairs(THREE, ls, pairs) {
        if (!ls) return;
        const flat = [];
        for (const p of pairs) for (let i = 0; i < 6; i++) flat.push(p[i]);
        ls.geometry.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
        ls.geometry.computeBoundingSphere();
        ls.geometry.attributes.position.needsUpdate = true;
        ls.visible = flat.length > 0;
    }

    function setLinePoints(THREE, line, pts, dashed) {
        if (!line) return;
        const flat = [];
        for (const p of pts) flat.push(p[0], p[1], p[2]);
        line.geometry.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
        line.geometry.computeBoundingSphere();
        if (dashed) line.computeLineDistances();
        line.geometry.attributes.position.needsUpdate = true;
    }

    // 點火點：雙層橘環 ＋ 四向刻線 ＋ 中心珠，像星圖上的量測十字。
    function makeBurnMarker(THREE, hex) {
        const g = new THREE.Group();
        const torusGeo = new THREE.TorusGeometry(BURN_TORUS_RADIUS, BURN_TORUS_TUBE, 8, 22);
        const ring = new THREE.Mesh(torusGeo, new THREE.MeshBasicMaterial({ color: hex }));
        ring.rotation.x = Math.PI / 2;
        const haloGeo = new THREE.TorusGeometry(0.090, 0.0045, 6, 28);
        const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({
            color: hex, transparent: true, opacity: 0.42, depthWrite: false,
        }));
        halo.rotation.x = Math.PI / 2;
        const dotGeo = new THREE.SphereGeometry(BURN_DOT_RADIUS, 12, 10);
        const dot = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: hex }));
        const tickMat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.78 });
        const tickXGeo = new THREE.BoxGeometry(0.022, 0.004, 0.004);
        const tickZGeo = new THREE.BoxGeometry(0.004, 0.004, 0.022);
        const tX1 = new THREE.Mesh(tickXGeo, tickMat); tX1.position.x = 0.094;
        const tX2 = new THREE.Mesh(tickXGeo, tickMat); tX2.position.x = -0.094;
        const tZ1 = new THREE.Mesh(tickZGeo, tickMat); tZ1.position.z = 0.094;
        const tZ2 = new THREE.Mesh(tickZGeo, tickMat); tZ2.position.z = -0.094;
        g.add(halo, ring, dot, tX1, tX2, tZ1, tZ2);
        geoms.push(torusGeo, haloGeo, dotGeo, tickXGeo, tickZGeo);
        return g;
    }

    // 太陽能板：深藍電池格＋細黃金框，貼在 +y/−y 大面。
    function makeSolarTexture(THREE) {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = '#8f7442';
        g.fillRect(0, 0, 256, 128);
        g.fillStyle = '#0a1d34';
        g.fillRect(4, 4, 248, 120);
        const cols = 8, rows = 4;
        const mx = 8, my = 7;
        const cw = (248 - mx * (cols + 1)) / cols;
        const ch = (120 - my * (rows + 1)) / rows;
        for (let r = 0; r < rows; r++) {
            for (let col = 0; col < cols; col++) {
                const x = 4 + mx + col * (cw + mx);
                const y = 4 + my + r * (ch + my);
                const cell = g.createLinearGradient(x, y, x + cw, y + ch);
                cell.addColorStop(0, '#1d5a9c');
                cell.addColorStop(0.5, '#123d6e');
                cell.addColorStop(1, '#0c2a4d');
                g.fillStyle = cell;
                g.fillRect(x, y, cw, ch);
                g.strokeStyle = 'rgba(160, 205, 245, 0.42)';
                g.lineWidth = 1;
                g.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
                g.strokeStyle = 'rgba(210, 226, 240, 0.22)';
                g.beginPath();
                g.moveTo(x + cw / 2, y);
                g.lineTo(x + cw / 2, y + ch);
                g.moveTo(x, y + ch / 2);
                g.lineTo(x + cw, y + ch / 2);
                g.stroke();
            }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    // 衛星：黃銅箔本體、對地天線盤、兩翼太陽能板、尾端探針。
    // 整體寬度仍收在 ±0.23 世界單位內（SATELLITE_WORLD_HALF），圖示螢幕半徑不變。
    function makeSatellite(THREE) {
        const g = new THREE.Group();
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9a15c, roughness: 0.38, metalness: 0.72 });
        const silverMat = new THREE.MeshStandardMaterial({ color: 0xd7dde6, roughness: 0.32, metalness: 0.55 });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x182232, roughness: 0.6, metalness: 0.35 });
        const bodyGeo = new THREE.BoxGeometry(0.075, 0.07, 0.095);
        const body = new THREE.Mesh(bodyGeo, goldMat);
        const bandGeo = new THREE.BoxGeometry(0.080, 0.011, 0.100);
        const bandTop = new THREE.Mesh(bandGeo, darkMat);
        bandTop.position.y = 0.025;
        const bandBot = new THREE.Mesh(bandGeo, darkMat);
        bandBot.position.y = -0.025;
        // 對地天線盤（+z 面向地球）
        const dishGeo = new THREE.SphereGeometry(0.05, 18, 10, 0, TWO_PI, 0, Math.PI * 0.42);
        const dishMat = new THREE.MeshStandardMaterial({
            color: 0xeae3d1, roughness: 0.35, metalness: 0.45, side: THREE.DoubleSide,
        });
        const dish = new THREE.Mesh(dishGeo, dishMat);
        dish.rotation.x = Math.PI / 2;
        dish.position.z = 0.062;
        const feedGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.03, 6);
        const feed = new THREE.Mesh(feedGeo, silverMat);
        feed.rotation.x = Math.PI / 2;
        feed.position.z = 0.085;
        // 兩翼太陽能板
        const solarTex = makeSolarTexture(THREE);
        const faceMat = new THREE.MeshStandardMaterial({
            map: solarTex, roughness: 0.28, metalness: 0.5,
            emissive: 0x0a2238, emissiveIntensity: 0.4,
        });
        const panelGeo = new THREE.BoxGeometry(0.155, 0.008, 0.078);
        const panelMats = [goldMat, goldMat, faceMat, faceMat, goldMat, goldMat];
        const pL = new THREE.Mesh(panelGeo, panelMats);
        pL.position.x = -0.15;
        const pR = new THREE.Mesh(panelGeo, panelMats);
        pR.position.x = 0.15;
        const armGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.075, 6);
        const armL = new THREE.Mesh(armGeo, silverMat);
        armL.rotation.z = Math.PI / 2;
        armL.position.x = -0.073;
        const armR = new THREE.Mesh(armGeo, silverMat);
        armR.rotation.z = Math.PI / 2;
        armR.position.x = 0.073;
        // 尾端探針與暖色信標
        const mastGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.07, 6);
        const mast = new THREE.Mesh(mastGeo, silverMat);
        mast.rotation.x = Math.PI / 2;
        mast.position.z = -0.082;
        const tipGeo = new THREE.SphereGeometry(0.010, 8, 6);
        const tip = new THREE.Mesh(tipGeo, new THREE.MeshStandardMaterial({
            color: 0xffd9a0, emissive: 0xffb14a, emissiveIntensity: 1.1, roughness: 0.4,
        }));
        tip.position.z = -0.118;
        g.add(body, bandTop, bandBot, dish, feed, pL, pR, armL, armR, mast, tip);
        geoms.push(bodyGeo, bandGeo, dishGeo, feedGeo, panelGeo, armGeo, mastGeo, tipGeo);
        return g;
    }

    // ── 地球：程序化等距圓柱世界地圖 ──────────────────────────────────────
    // 大陸以 [經度, 緯度] 多邊形描述（x = (lon+180)/360·W、y = (90−lat)/180·H）。
    // 先畫淺海陸棚 → 陸地（#16a34a 為底，再疊氣候帶）→ 極地冰蓋 → 星圖經緯網；
    // 海面用 #2563eb 的赤道色帶搭配深海墨藍，避免一顆「平塗藍球」。
    const EARTH_LAND = [
        // 北美洲
        [[-168, 65], [-158, 70], [-140, 70], [-125, 70], [-110, 68], [-95, 72], [-82, 70],
            [-64, 60], [-55, 51], [-66, 45], [-70, 42], [-76, 35], [-81, 25], [-84, 30],
            [-90, 29], [-97, 26], [-105, 20], [-112, 25], [-117, 32], [-124, 40], [-124, 48],
            [-130, 54], [-140, 60], [-152, 59], [-166, 60]],
        // 中美洲
        [[-97, 18], [-92, 16], [-85, 12], [-78, 8], [-77, 8], [-82, 10], [-88, 14], [-94, 17]],
        // 南美洲
        [[-77, 10], [-70, 12], [-60, 10], [-50, 2], [-35, -6], [-38, -16], [-42, -23],
            [-48, -28], [-54, -34], [-62, -40], [-66, -50], [-70, -55], [-75, -50], [-73, -40],
            [-71, -30], [-70, -18], [-78, -5], [-80, 2]],
        // 歐洲
        [[-10, 37], [-9, 43], [-2, 44], [0, 49], [4, 53], [8, 57], [12, 58], [18, 55],
            [22, 60], [30, 60], [38, 48], [32, 45], [27, 40], [22, 37], [16, 38], [12, 44],
            [8, 44], [3, 42]],
        // 非洲
        [[-17, 15], [-16, 21], [-10, 27], [-5, 35], [10, 37], [20, 32], [32, 31], [35, 24],
            [43, 12], [51, 11], [48, 2], [42, -10], [40, -20], [35, -25], [28, -33], [18, -34],
            [12, -18], [9, -2], [5, 4], [-5, 5], [-12, 8]],
        // 馬達加斯加
        [[44, -13], [50, -15], [49, -24], [45, -25], [43, -20]],
        // 亞洲
        [[30, 45], [40, 48], [50, 55], [60, 60], [70, 68], [90, 74], [110, 74], [130, 72],
            [150, 70], [170, 67], [179, 65], [170, 60], [158, 58], [155, 50], [142, 46],
            [135, 38], [128, 35], [122, 25], [115, 20], [108, 12], [105, 8], [98, 10],
            [95, 16], [90, 22], [82, 20], [76, 8], [72, 20], [66, 25], [60, 28], [52, 28],
            [45, 35], [38, 38]],
        // 印度
        [[68, 24], [72, 22], [78, 8], [80, 13], [86, 21], [90, 23], [82, 28], [75, 30]],
        // 中南半島
        [[97, 15], [105, 10], [108, 3], [102, -2], [98, -4], [100, 4]],
        // 日本
        [[130, 32], [136, 35], [141, 40], [143, 44], [140, 42], [135, 35], [131, 33]],
        // 印尼／新幾內亞
        [[95, 5], [105, -5], [115, -8], [130, -5], [140, -4], [135, 0], [120, 0], [110, 2], [100, 3]],
        // 澳洲
        [[114, -22], [122, -17], [130, -12], [142, -12], [147, -19], [153, -28], [150, -37],
            [140, -38], [132, -34], [122, -34], [115, -30]],
        // 紐西蘭
        [[166, -36], [174, -40], [178, -45], [170, -46], [166, -42]],
        // 英國、冰島
        [[-5, 50], [1, 52], [0, 56], [-3, 58], [-6, 55]],
        [[-24, 64], [-14, 65], [-14, 66], [-22, 66]],
    ];
    const EARTH_ICE = [
        // 格陵蘭（不規則邊緣，避免變成貼紙般的一塊白）
        [[-53, 61], [-46, 63], [-38, 66], [-31, 69], [-25, 73], [-22, 78], [-27, 82],
            [-38, 83], [-50, 81], [-59, 77], [-58, 71], [-55, 65]],
        [[-180, -70], [-150, -74], [-110, -74], [-70, -69], [-30, -70], [10, -70], [50, -67],
            [90, -66], [130, -67], [170, -70], [180, -72], [180, -85], [-180, -85]],
    ];

    function earthLandPath(g, W, H, poly) {
        g.beginPath();
        for (let i = 0; i < poly.length; i++) {
            const x = ((poly[i][0] + 180) / 360) * W;
            const y = ((90 - poly[i][1]) / 180) * H;
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.closePath();
    }

    function earthLonLat(lon, lat, W, H) {
        return [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];
    }

    function makeEarthTexture(THREE) {
        const W = 1024, H = 512;
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const g = c.getContext('2d');

        // 海洋：深海墨藍 → 赤道 #2563eb 色帶 → 南半球再收暗
        const ocean = g.createLinearGradient(0, 0, 0, H);
        ocean.addColorStop(0, '#06182b');
        ocean.addColorStop(0.2, '#0c3557');
        ocean.addColorStop(0.42, '#145b88');
        ocean.addColorStop(0.5, '#2563eb');
        ocean.addColorStop(0.58, '#145b88');
        ocean.addColorStop(0.8, '#0c3557');
        ocean.addColorStop(1, '#06182b');
        g.fillStyle = ocean;
        g.fillRect(0, 0, W, H);

        // 洋流／海溝的細微筆觸（確定性）
        g.save();
        for (let i = 0; i < 26; i++) {
            const y = ((i * 97) % 460) + 26;
            const x = (i * 173) % W;
            const w = 120 + (i * 37) % 220;
            g.strokeStyle = i % 2 ? 'rgba(150, 214, 255, 0.055)' : 'rgba(4, 20, 40, 0.12)';
            g.lineWidth = 6 + (i % 3) * 5;
            g.lineCap = 'round';
            g.beginPath();
            g.moveTo(x - 80, y);
            g.bezierCurveTo(x + w * 0.2, y - 24, x + w * 0.6, y + 26, x + w + 220, y);
            g.stroke();
        }
        g.restore();

        // 大陸棚淺海暈
        g.save();
        g.lineJoin = 'round';
        for (const poly of EARTH_LAND) {
            earthLandPath(g, W, H, poly);
            g.fillStyle = 'rgba(80, 168, 196, 0.16)';
            g.fill();
            g.strokeStyle = 'rgba(126, 220, 240, 0.26)';
            g.lineWidth = 7;
            g.stroke();
        }
        g.restore();

        // 陸地圖層：氣候帶、沙漠、雨林、山脈都只疊在陸地上（source-atop）
        const lc = document.createElement('canvas');
        lc.width = W; lc.height = H;
        const lg = lc.getContext('2d');
        for (const poly of EARTH_LAND) {
            earthLandPath(lg, W, H, poly);
            lg.fillStyle = '#16a34a';
            lg.fill();
        }
        lg.globalCompositeOperation = 'source-atop';
        const climate = lg.createLinearGradient(0, 0, 0, H);
        climate.addColorStop(0, 'rgba(205, 228, 232, 0.42)');
        climate.addColorStop(0.2, 'rgba(24, 84, 54, 0.30)');
        climate.addColorStop(0.45, 'rgba(12, 92, 48, 0.16)');
        climate.addColorStop(0.62, 'rgba(120, 112, 64, 0.18)');
        climate.addColorStop(0.8, 'rgba(110, 128, 84, 0.22)');
        climate.addColorStop(1, 'rgba(224, 240, 244, 0.5)');
        lg.fillStyle = climate;
        lg.fillRect(0, 0, W, H);

        // 地表起伏：確定性色斑（仍為 source-atop，只染在陸地上），
        // 讓大陸不是一整片平塗的綠色色塊。
        let tseed = 41;
        const trnd = () => { tseed = (tseed * 16807) % 2147483647; return (tseed - 1) / 2147483646; };
        const terrains = ['10, 72, 36', '74, 120, 66', '196, 178, 118', '118, 150, 88'];
        for (let i = 0; i < 260; i++) {
            const x = trnd() * W, y = trnd() * H;
            const r = 8 + trnd() * 26;
            const col = terrains[i % terrains.length];
            const a = 0.05 + trnd() * 0.11;
            const rg = lg.createRadialGradient(x, y, 0, x, y, r);
            rg.addColorStop(0, 'rgba(' + col + ', ' + a + ')');
            rg.addColorStop(1, 'rgba(' + col + ', 0)');
            lg.fillStyle = rg;
            lg.beginPath();
            lg.arc(x, y, r, 0, TWO_PI);
            lg.fill();
        }

        const arid = [
            [12, 22, 26, 11, 0.62], [46, 23, 14, 9, 0.55], [72, 40, 20, 8, 0.38],
            [132, -25, 17, 9, 0.48], [-108, 31, 11, 7, 0.38], [22, -22, 10, 7, 0.32],
        ];
        for (const [lon, lat, rx, ry, a] of arid) {
            const p = earthLonLat(lon, lat, W, H);
            const rxpx = rx * W / 360;
            const rypx = ry * H / 180;
            lg.save();
            lg.translate(p[0], p[1]);
            lg.scale(1, rypx / rxpx);
            const rg = lg.createRadialGradient(0, 0, 2, 0, 0, rxpx);
            rg.addColorStop(0, 'rgba(206, 176, 110, ' + a + ')');
            rg.addColorStop(1, 'rgba(206, 176, 110, 0)');
            lg.fillStyle = rg;
            lg.beginPath();
            lg.arc(0, 0, rxpx, 0, TWO_PI);
            lg.fill();
            lg.restore();
        }
        const forests = [
            [-62, -4, 30, 0.42], [22, 0, 24, 0.42], [108, 6, 22, 0.36], [90, 58, 34, 0.26],
        ];
        for (const [lon, lat, r, a] of forests) {
            const p = earthLonLat(lon, lat, W, H);
            const rpx = r * W / 360;
            const rg = lg.createRadialGradient(p[0], p[1], 2, p[0], p[1], rpx);
            rg.addColorStop(0, 'rgba(8, 74, 38, ' + a + ')');
            rg.addColorStop(1, 'rgba(8, 74, 38, 0)');
            lg.fillStyle = rg;
            lg.beginPath();
            lg.arc(p[0], p[1], rpx, 0, TWO_PI);
            lg.fill();
        }
        const ridges = [
            [[-72, 8], [-70, -18], [-71, -38], [-73, -50]],
            [[-112, 34], [-118, 46], [-128, 56], [-145, 62]],
            [[68, 34], [82, 31], [96, 30]],
        ];
        lg.lineCap = 'round';
        lg.lineJoin = 'round';
        for (const ridge of ridges) {
            lg.beginPath();
            for (let i = 0; i < ridge.length; i++) {
                const p = earthLonLat(ridge[i][0], ridge[i][1], W, H);
                if (i === 0) lg.moveTo(p[0], p[1]); else lg.lineTo(p[0], p[1]);
            }
            lg.strokeStyle = 'rgba(238, 228, 198, 0.28)';
            lg.lineWidth = 5;
            lg.stroke();
            lg.strokeStyle = 'rgba(86, 72, 48, 0.26)';
            lg.lineWidth = 2;
            lg.stroke();
        }
        lg.globalCompositeOperation = 'source-over';
        g.drawImage(lc, 0, 0);

        // 極地冰蓋：北極以不規則邊緣（緯度 78.5° 上下擺動）圍出冰帽，
        // 南極沿 -70° 往內淡出；格陵蘭與南極洲另以多邊形描邊。
        g.save();
        const iceTop = g.createLinearGradient(0, 0, 0, H * 0.06);
        iceTop.addColorStop(0, 'rgba(243, 250, 254, 0.96)');
        iceTop.addColorStop(0.6, 'rgba(232, 244, 252, 0.58)');
        iceTop.addColorStop(1, 'rgba(220, 240, 250, 0)');
        g.fillStyle = iceTop;
        g.fillRect(0, 0, W, H * 0.06);
        g.beginPath();
        for (let lon = -180; lon <= 180; lon += 6) {
            const lat = 78.5
                + 3.2 * Math.sin(lon * DEG * 2.7 + 0.4)
                + 1.4 * Math.sin(lon * DEG * 5.1 + 1.3);
            const p = earthLonLat(lon, lat, W, H);
            if (lon === -180) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]);
        }
        g.lineTo(W, 0);
        g.lineTo(0, 0);
        g.closePath();
        g.fillStyle = 'rgba(243, 249, 253, 0.95)';
        g.fill();
        const iceBot = g.createLinearGradient(0, H * 0.92, 0, H);
        iceBot.addColorStop(0, 'rgba(220, 240, 250, 0)');
        iceBot.addColorStop(0.4, 'rgba(228, 243, 251, 0.58)');
        iceBot.addColorStop(1, 'rgba(243, 250, 254, 0.96)');
        g.fillStyle = iceBot;
        g.fillRect(0, H * 0.92, W, H * 0.08);
        for (const poly of EARTH_ICE) {
            earthLandPath(g, W, H, poly);
            g.fillStyle = 'rgba(242, 249, 253, 0.94)';
            g.fill();
            g.strokeStyle = 'rgba(160, 202, 222, 0.34)';
            g.lineWidth = 1.5;
            g.stroke();
        }
        g.restore();

        // 星圖經緯網：淡黃銅細線、赤道與南北回歸線稍亮
        g.save();
        g.strokeStyle = 'rgba(236, 220, 180, 0.10)';
        g.lineWidth = 1;
        for (let lon = -150; lon < 180; lon += 30) {
            const x = ((lon + 180) / 360) * W;
            g.beginPath();
            g.moveTo(x, 0);
            g.lineTo(x, H);
            g.stroke();
        }
        for (const lat of [-60, -30, 30, 60]) {
            const y = ((90 - lat) / 180) * H;
            g.beginPath();
            g.moveTo(0, y);
            g.lineTo(W, y);
            g.stroke();
        }
        g.strokeStyle = 'rgba(240, 214, 156, 0.26)';
        g.lineWidth = 1.5;
        const yEq = H * 0.5;
        g.beginPath();
        g.moveTo(0, yEq);
        g.lineTo(W, yEq);
        g.stroke();
        g.strokeStyle = 'rgba(240, 214, 156, 0.13)';
        g.lineWidth = 1;
        g.setLineDash([6, 6]);
        for (const lat of [23.5, -23.5]) {
            const y = ((90 - lat) / 180) * H;
            g.beginPath();
            g.moveTo(0, y);
            g.lineTo(W, y);
            g.stroke();
        }
        g.setLineDash([]);
        g.restore();

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.anisotropy = 4;
        return tex;
    }

    // 粗糙度／高度遮罩：海洋光滑（較暗）、陸地粗糙（較亮）、冰蓋居中。
    function makeEarthMaskTexture(THREE) {
        const W = 512, H = 256;
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const g = c.getContext('2d');
        g.fillStyle = '#484848';
        g.fillRect(0, 0, W, H);
        for (const poly of EARTH_LAND) {
            earthLandPath(g, W, H, poly);
            g.fillStyle = '#f2f2f2';
            g.fill();
        }
        g.fillStyle = '#c6c6c6';
        g.fillRect(0, 0, W, H * 0.07);
        g.fillRect(0, H * 0.93, W, H * 0.07);
        for (const poly of EARTH_ICE) {
            earthLandPath(g, W, H, poly);
            g.fillStyle = '#e2e2e2';
            g.fill();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        return tex;
    }

    // 獨立雲層：中緯度氣旋帶、赤道對流雲團，alpha 透明底。
    function makeCloudTexture(THREE) {
        const W = 1024, H = 512;
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const g = c.getContext('2d');
        let seed = 7;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
        const puff = (x, y, rx, ry, rot, a) => {
            g.save();
            g.translate(x, y);
            g.rotate(rot);
            g.scale(1, ry / rx);
            const rg = g.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
            rg.addColorStop(0, 'rgba(246, 250, 255, ' + a + ')');
            rg.addColorStop(0.55, 'rgba(232, 242, 252, ' + (a * 0.55) + ')');
            rg.addColorStop(1, 'rgba(226, 238, 250, 0)');
            g.fillStyle = rg;
            g.beginPath();
            g.arc(0, 0, rx, 0, TWO_PI);
            g.fill();
            g.restore();
        };
        for (let i = 0; i < 44; i++) {
            const y = (i % 2 === 0)
                ? H * (0.16 + rnd() * 0.22)
                : H * (0.60 + rnd() * 0.24);
            const x = rnd() * W;
            const rx = 26 + rnd() * 64;
            puff(x, y, rx, rx * (0.34 + rnd() * 0.24), rnd() * Math.PI, 0.22 + rnd() * 0.22);
        }
        for (let i = 0; i < 26; i++) {
            const x = rnd() * W;
            const y = H * (0.48 + (rnd() - 0.5) * 0.16);
            const rx = 16 + rnd() * 34;
            puff(x, y, rx, rx * 0.6, rnd() * Math.PI, 0.20 + rnd() * 0.18);
        }
        g.lineCap = 'round';
        for (let i = 0; i < 12; i++) {
            const cx = rnd() * W, cy = H * (0.2 + rnd() * 0.6);
            const rad = 18 + rnd() * 34;
            g.strokeStyle = 'rgba(244, 250, 255, ' + (0.16 + rnd() * 0.14) + ')';
            g.lineWidth = 5 + rnd() * 5;
            g.beginPath();
            g.arc(cx, cy, rad, rnd() * TWO_PI, rnd() * TWO_PI + 1.6);
            g.stroke();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        return tex;
    }

    // ── 深空背景：星圖穹頂（墨藍底＋銀河塵帶）＋前景星點＋天球經緯網 ────────
    function makeSkyTexture(THREE) {
        const W = 2048, H = 1024;
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const g = c.getContext('2d');
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#02040a');
        bg.addColorStop(0.46, '#050b15');
        bg.addColorStop(0.62, '#040910');
        bg.addColorStop(1, '#02040a');
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        let seed = 20261222;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
        const bandY = x => H * (0.78 - 0.56 * (x / W)) + Math.sin(x / W * Math.PI * 2.2) * H * 0.035;
        for (let i = 0; i < 150; i++) {
            const x = (i / 150) * W;
            const y = bandY(x) + (rnd() - 0.5) * H * 0.12;
            const r = (60 + rnd() * 150) * (H / 1024);
            const warm = i % 3 === 0;
            const rg = g.createRadialGradient(x, y, 0, x, y, r);
            rg.addColorStop(0, warm ? 'rgba(232, 214, 178, 0.042)' : 'rgba(164, 196, 224, 0.030)');
            rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            g.fillStyle = rg;
            g.beginPath();
            g.arc(x, y, r, 0, TWO_PI);
            g.fill();
        }
        for (let i = 0; i < 40; i++) {
            const x = (i / 40) * W;
            const y = bandY(x) + (rnd() - 0.5) * H * 0.035;
            const r = (18 + rnd() * 40) * (H / 1024);
            const rg = g.createRadialGradient(x, y, 0, x, y, r);
            rg.addColorStop(0, 'rgba(2, 4, 9, 0.22)');
            rg.addColorStop(1, 'rgba(2, 4, 9, 0)');
            g.fillStyle = rg;
            g.beginPath();
            g.arc(x, y, r, 0, TWO_PI);
            g.fill();
        }
        const starCols = [
            'rgba(245,238,222,', 'rgba(214,230,255,',
            'rgba(255,222,176,', 'rgba(232,244,255,',
        ];
        // 穹頂上的星塵要「細」：半徑最多約 0.6 個貼圖像素（1600 寬時 ≈ 3 px），
        // 否則一顆亮星會變成 20 px 的散景糊點；前景星點交給 Points 圖層。
        for (let i = 0; i < 2400; i++) {
            const x = 4 + rnd() * (W - 8);
            let y = 4 + rnd() * (H - 8);
            if (i % 3 === 0) y = clamp(bandY(x) + (rnd() - 0.5) * H * 0.14, 4, H - 4);
            const mag = rnd() * rnd();
            const r = 0.14 + mag * 0.5;
            const a = 0.24 + mag * 0.68;
            const col = starCols[Math.floor(rnd() * starCols.length)];
            g.fillStyle = col + a + ')';
            g.beginPath();
            g.arc(x, y, r, 0, TWO_PI);
            g.fill();
            if (mag > 0.86) {
                const rg = g.createRadialGradient(x, y, 0, x, y, r * 5);
                rg.addColorStop(0, col + '0.15)');
                rg.addColorStop(1, col + '0)');
                g.fillStyle = rg;
                g.beginPath();
                g.arc(x, y, r * 5, 0, TWO_PI);
                g.fill();
            }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        return tex;
    }

    function makeSkyDome(THREE, root) {
        const tex = makeSkyTexture(THREE);
        const geo = new THREE.SphereGeometry(160, 48, 32);
        const mat = new THREE.MeshBasicMaterial({
            map: tex, side: THREE.BackSide, depthWrite: false, fog: false,
        });
        const dome = new THREE.Mesh(geo, mat);
        dome.renderOrder = -10;
        root.add(dome);
        geoms.push(geo);
        return dome;
    }

    function buildStarField(THREE, root) {
        const layers = [
            { n: 1000, size: 0.38, color: 0xcfd8e6, opacity: 0.56 },
            { n: 340, size: 0.56, color: 0xf2e7d0, opacity: 0.78 },
            { n: 120, size: 0.84, color: 0xdfeeff, opacity: 0.92 },
        ];
        let seed = 99;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
        for (const L of layers) {
            const geo = new THREE.BufferGeometry();
            const pos = [];
            for (let i = 0; i < L.n; i++) {
                const th = rnd() * TWO_PI;
                const ph = Math.acos(2 * rnd() - 1);
                const rr = 100 + rnd() * 35;
                pos.push(rr * Math.sin(ph) * Math.cos(th), rr * Math.cos(ph), rr * Math.sin(ph) * Math.sin(th));
            }
            geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            const mat = new THREE.PointsMaterial({
                color: L.color, size: L.size, transparent: true, opacity: L.opacity,
                sizeAttenuation: true, fog: false, depthWrite: false,
            });
            const pts = new THREE.Points(geo, mat);
            pts.frustumCulled = false;
            root.add(pts);
            geoms.push(geo);
        }
    }

    // 天球經緯網：半徑 88 的細黃銅線球，像把整個星系裝進渾儀裡。
    function buildCelestialGrid(THREE, root) {
        const R = 88;
        const seg = 96;
        const pos = [];
        const pushLoop = pts => {
            for (let i = 0; i < pts.length - 1; i++) {
                pos.push(pts[i][0], pts[i][1], pts[i][2], pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]);
            }
        };
        for (let lat = -60; lat <= 60; lat += 30) {
            const y = R * Math.sin(lat * DEG);
            const rr = R * Math.cos(lat * DEG);
            const pts = [];
            for (let i = 0; i <= seg; i++) {
                const a = TWO_PI * i / seg;
                pts.push([rr * Math.cos(a), y, rr * Math.sin(a)]);
            }
            pushLoop(pts);
        }
        for (let lon = 0; lon < 360; lon += 30) {
            const a = lon * DEG;
            const pts = [];
            for (let i = 0; i <= seg; i++) {
                const t = TWO_PI * i / seg;
                pts.push([R * Math.sin(t) * Math.cos(a), R * Math.cos(t), R * Math.sin(t) * Math.sin(a)]);
            }
            pushLoop(pts);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        const grid = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
            color: 0xd8c596, transparent: true, opacity: 0.07, depthWrite: false, fog: false,
        }));
        grid.frustumCulled = false;
        root.add(grid);
        geoms.push(geo);
        // 天球赤道稍亮，作為視覺基準圈
        const eqPts = [];
        for (let i = 0; i <= seg; i++) {
            const a = TWO_PI * i / seg;
            eqPts.push(new THREE.Vector3(R * Math.cos(a), 0, R * Math.sin(a)));
        }
        const eqGeo = new THREE.BufferGeometry().setFromPoints(eqPts);
        const eq = new THREE.Line(eqGeo, new THREE.LineBasicMaterial({
            color: 0xe3cf9e, transparent: true, opacity: 0.16, depthWrite: false, fog: false,
        }));
        eq.frustumCulled = false;
        root.add(eq);
        geoms.push(eqGeo);
    }

    function buildEarth(THREE, root) {
        const g = new THREE.Group();
        const tex = makeEarthTexture(THREE);
        const mask = makeEarthMaskTexture(THREE);
        const sGeo = new THREE.SphereGeometry(1, 56, 36);
        const sphere = new THREE.Mesh(sGeo, new THREE.MeshStandardMaterial({
            map: tex, roughnessMap: mask, bumpMap: mask, bumpScale: 0.016,
            roughness: 1.0, metalness: 0.02,
            emissive: 0x061426, emissiveIntensity: 0.55,
        }));
        g.add(sphere);
        // 獨立雲層（比地表半徑略大），緩慢自轉
        const cloudGeo = new THREE.SphereGeometry(1.012, 48, 32);
        const clouds = new THREE.Mesh(cloudGeo, new THREE.MeshStandardMaterial({
            map: makeCloudTexture(THREE), transparent: true, opacity: 0.68,
            roughness: 1.0, metalness: 0.0, depthWrite: false,
        }));
        clouds.renderOrder = 2;
        earthClouds = clouds;
        g.add(clouds);
        // 大氣光暈（BackSide 殼層）
        const g1Geo = new THREE.SphereGeometry(1.075, 40, 28);
        const glow1 = new THREE.Mesh(g1Geo, new THREE.MeshBasicMaterial({
            color: COLORS.atmo, transparent: true, opacity: 0.19, side: THREE.BackSide,
            depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        }));
        const g2Geo = new THREE.SphereGeometry(1.16, 40, 28);
        const glow2 = new THREE.Mesh(g2Geo, new THREE.MeshBasicMaterial({
            color: 0x2f8fd0, transparent: true, opacity: 0.085, side: THREE.BackSide,
            depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        }));
        g.add(glow1, glow2);
        // 赤道黃銅細環與南北極軸（星圖儀的基準線）
        const eqGeo = new THREE.TorusGeometry(1.022, 0.0032, 6, 96);
        const eqRing = new THREE.Mesh(eqGeo, new THREE.MeshBasicMaterial({
            color: 0xe7d3a1, transparent: true, opacity: 0.42, depthWrite: false,
        }));
        eqRing.rotation.x = Math.PI / 2;
        const axisGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, -1.42, 0), new THREE.Vector3(0, 1.42, 0),
        ]);
        const axis = new THREE.Line(axisGeo, new THREE.LineBasicMaterial({
            color: 0xd9c69b, transparent: true, opacity: 0.42, depthWrite: false,
        }));
        g.add(eqRing, axis);
        root.add(g);
        geoms.push(sGeo, cloudGeo, g1Geo, g2Geo, eqGeo, axisGeo);
        return g;
    }

    function buildCircularObjects(THREE, root) {
        const g = new THREE.Group();
        const orbitGlow = makeGlowTube(THREE, COLORS.orbit, 0.16);
        const orbitLine = makeLine(THREE, COLORS.orbit, 0.95, false);
        const orbitChev = makeChevrons(THREE, COLORS.orbit, 0.72);
        const radiusLine = makeLine(THREE, COLORS.radius, 0.62, true);
        const sat = makeSatellite(THREE);
        const arrows = { v: makeArrow(THREE, COLORS.velocity) };
        g.add(orbitGlow, orbitLine, orbitChev, radiusLine, sat, arrows.v);
        root.add(g);
        return { group: g, orbitLine, orbitGlow, orbitChev, radiusLine, sat, arrows };
    }

    function buildHohmannObjects(THREE, root) {
        const g = new THREE.Group();
        const lowGlow = makeGlowTube(THREE, COLORS.orbit, 0.14);
        const lowOrbit = makeLine(THREE, COLORS.orbit, 0.92, false);
        const lowChev = makeChevrons(THREE, COLORS.orbit, 0.66);
        const targetGlow = makeGlowTube(THREE, COLORS.target, 0.09);
        const targetOrbit = makeLine(THREE, COLORS.target, 0.95, true);
        const targetChev = makeChevrons(THREE, COLORS.target, 0.62);
        const transferGlow = makeGlowTube(THREE, COLORS.transfer, 0.15);
        const transferOrbit = makeLine(THREE, COLORS.transfer, 0.95, false);
        const transferChev = makeChevrons(THREE, COLORS.transfer, 0.8);
        const radiusLine = makeLine(THREE, COLORS.radius, 0.55, true);
        const sat = makeSatellite(THREE);
        const burn1 = makeBurnMarker(THREE, COLORS.burn);
        const burn2 = makeBurnMarker(THREE, COLORS.burn);
        const arrows = {
            v: makeArrow(THREE, COLORS.velocity),
            dv1: makeArrow(THREE, COLORS.dv),
            dv2: makeArrow(THREE, COLORS.dv),
        };
        g.add(lowGlow, targetGlow, transferGlow, lowOrbit, targetOrbit, transferOrbit,
            lowChev, targetChev, transferChev,
            radiusLine, sat, burn1, burn2, arrows.v, arrows.dv1, arrows.dv2);
        root.add(g);
        return {
            group: g, lowGlow, lowOrbit, lowChev, targetGlow, targetOrbit, targetChev,
            transferGlow, transferOrbit, transferChev, radiusLine, sat,
            burn1, burn2, arrows, key: '',
        };
    }

    let cachedOrbitKey = '';

    function applySceneArrows(THREE, obj, scn) {
        for (const key of Object.keys(obj.arrows || {})) {
            const arrow = scn.arrows.find(a => a.key === key);
            const mesh = obj.arrows[key];
            if (arrow) setArrow(THREE, mesh, arrow, arrow.len);
            else if (mesh) mesh.visible = false;
        }
    }

    function currentLiveCamera(w, h) {
        if (!camera || !controls) return null;
        return liveCameraFrom({
            pos: [camera.position.x, camera.position.y, camera.position.z],
            target: [controls.target.x, controls.target.y, controls.target.z],
            fov: camera.fov,
        }, w, h);
    }

    function viewSceneFor(mode, st, phase) {
        const base = sceneFromState(mode, st, phase);
        if (!base) return null;
        const dims = overlaySize();
        const cam = currentLiveCamera(dims.w, dims.h) || cameraSpecFor(mode, st, dims.w, dims.h);
        return {
            base,
            cam,
            dims,
            scn: composeSceneWithCamera(base, cam, { w: dims.w, h: dims.h }),
        };
    }

    function updateCircular(st) {
        const obj = modeObjs.circular;
        if (!obj || !renderer) return;
        const view = viewSceneFor('circular', st, state.phase.circular);
        const scn = view.scn;
        const key = Number(st.rE).toFixed(4);
        if (cachedOrbitKey !== key) {
            setLinePoints(renderer.three, obj.orbitLine, orbitCirclePoints(st.rE, 128), false);
            setGlowTube(renderer.three, obj.orbitGlow, orbitCirclePoints(st.rE, 96), tubeRadiusFor(st.rE), true);
            setChevronPairs(renderer.three, obj.orbitChev,
                orbitChevronPairs(st.rE, [0.5, 1.75, 3.0, 4.25, 5.5], chevronSizeFor(st.rE)));
            cachedOrbitKey = key;
        }
        setLinePoints(renderer.three, obj.radiusLine, [[0, 0, 0], scn.satellite], true);
        obj.radiusLine.visible = !!(scn.visible && scn.visible.radius);
        obj.sat.position.set(scn.satellite[0], scn.satellite[1], scn.satellite[2]);
        obj.sat.scale.setScalar(scn.satScale);
        obj.sat.visible = !!(scn.visible && scn.visible.satellite);
        obj.sat.lookAt(0, 0, 0);
        applySceneArrows(renderer.three, obj, scn);
        if (earthGroup) earthGroup.rotation.y = scn.sync ? state.phase.circular : 0;
        if (earthClouds) earthClouds.rotation.y = state.phase.circular * 0.45;
    }

    function updateHohmann(st) {
        const obj = modeObjs.hohmann;
        if (!obj || !renderer) return;
        const view = viewSceneFor('hohmann', st, state.phase.hohmann);
        const scn = view.scn;
        const key = Number(st.h1Km).toFixed(2) + '|' + Number(st.h2Km).toFixed(2);
        const burns = scn.burns;
        if (obj.key !== key) {
            setLinePoints(renderer.three, obj.lowOrbit, orbitCirclePoints(st.r1E, 96), false);
            setLinePoints(renderer.three, obj.targetOrbit, orbitCirclePoints(st.r2E, 128), true);
            setLinePoints(renderer.three, obj.transferOrbit, transferEllipsePoints(st, 160), false);
            // 虛線節奏跟著軌道半徑走：小目標軌不會糊成一圈
            const tDash = clamp(0.012 * st.r2E + 0.045, 0.06, 0.14);
            obj.targetOrbit.material.dashSize = tDash;
            obj.targetOrbit.material.gapSize = tDash * 0.68;
            setGlowTube(renderer.three, obj.lowGlow, orbitCirclePoints(st.r1E, 84), tubeRadiusFor(st.r1E), true);
            setGlowTube(renderer.three, obj.targetGlow, orbitCirclePoints(st.r2E, 128), tubeRadiusFor(st.r2E), true);
            setGlowTube(renderer.three, obj.transferGlow, transferEllipsePoints(st, 128), tubeRadiusFor(st.aE), true);
            setChevronPairs(renderer.three, obj.lowChev,
                orbitChevronPairs(st.r1E, [0.9, 2.5, 4.1], chevronSizeFor(st.r1E)));
            setChevronPairs(renderer.three, obj.targetChev,
                orbitChevronPairs(st.r2E, [0.4, 1.45, 2.5, 3.55, 4.6, 5.65], chevronSizeFor(st.r2E)));
            setChevronPairs(renderer.three, obj.transferChev, transferChevronPairs(st, 12));
            obj.key = key;
        }
        obj.burn1.position.set(burns.b1[0], burns.b1[1], burns.b1[2]);
        obj.burn2.position.set(burns.b2[0], burns.b2[1], burns.b2[2]);
        obj.burn1.scale.setScalar(scn.burnScales[0]);
        obj.burn2.scale.setScalar(scn.burnScales[1]);
        obj.burn1.visible = !scn.occluded.burn1;
        obj.burn2.visible = !scn.occluded.burn2;
        setLinePoints(renderer.three, obj.radiusLine, [[0, 0, 0], scn.satellite], true);
        obj.radiusLine.visible = !!(scn.visible && scn.visible.radius);
        obj.sat.position.set(scn.satellite[0], scn.satellite[1], scn.satellite[2]);
        obj.sat.scale.setScalar(scn.satScale);
        obj.sat.visible = !!(scn.visible && scn.visible.satellite);
        obj.sat.lookAt(0, 0, 0);
        applySceneArrows(renderer.three, obj, scn);
        if (earthGroup) earthGroup.rotation.y = 0;
        if (earthClouds) earthClouds.rotation.y = state.phase.hohmann * 0.45;
    }

    function overlaySize() {
        const cv = (typeof $ === 'function') ? $('physicsCanvas') : null;
        if (cv && cv.clientWidth > 1 && cv.clientHeight > 1) {
            return { w: cv.clientWidth, h: cv.clientHeight };
        }
        if (htmlCanvas) {
            const r = htmlCanvas.getBoundingClientRect();
            if (r.width > 1 && r.height > 1) return { w: r.width, h: r.height };
        }
        return { w: 800, h: 600 };
    }

    function layoutOverlayCanvas() {
        if (!htmlCanvas) return { w: 800, h: 600 };
        const size = overlaySize();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(1, Math.round(size.w * dpr));
        const H = Math.max(1, Math.round(size.h * dpr));
        if (htmlCanvas.width !== W || htmlCanvas.height !== H) {
            htmlCanvas.width = W; htmlCanvas.height = H;
        }
        const cw = Math.max(1, Math.round(size.w));
        const ch = Math.max(1, Math.round(size.h));
        // 疊層要對齊 #physicsCanvas 的「內容框」（WebGL 視口），不是 wrapper 的 padding box：
        // wrapper 有 25px padding、canvas 有 2px 邊框，寫死 left/top 0 會讓標籤整組左移 27px。
        const cv = $('physicsCanvas');
        const wrap = htmlCanvas.parentElement;
        if (cv && wrap) {
            const wr = wrap.getBoundingClientRect();
            const cr = cv.getBoundingClientRect();
            const left = cr.left + cv.clientLeft - (wr.left + wrap.clientLeft);
            const top = cr.top + cv.clientTop - (wr.top + wrap.clientTop);
            htmlCanvas.style.left = Math.round(left) + 'px';
            htmlCanvas.style.top = Math.round(top) + 'px';
        } else {
            htmlCanvas.style.left = '0px';
            htmlCanvas.style.top = '0px';
        }
        htmlCanvas.style.width = cw + 'px';
        htmlCanvas.style.height = ch + 'px';
        return { w: cw, h: ch, dpr };
    }

    function roundRect(g, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        g.beginPath();
        g.moveTo(x + rr, y);
        g.arcTo(x + w, y, x + w, y + h, rr);
        g.arcTo(x + w, y + h, x, y + h, rr);
        g.arcTo(x, y + h, x, y, rr);
        g.arcTo(x, y, x + w, y, rr);
        g.closePath();
    }

    // 深空圖版的底層：徑向暗角、底緣閱讀帶、細框與四角註冊標。
    // 只畫在 WebGL 場景之上、所有資料線之下，不影響標籤排版。
    function drawPlateBackdrop(g, w, h) {
        const cx = w * 0.5;
        const cy = h * 0.47;
        const r0 = Math.min(w, h) * 0.32;
        const r1 = Math.hypot(w, h) * 0.60;
        const vig = g.createRadialGradient(cx, cy, r0, cx, cy, r1);
        vig.addColorStop(0, 'rgba(2, 5, 11, 0)');
        vig.addColorStop(0.62, 'rgba(2, 5, 11, 0.10)');
        vig.addColorStop(1, 'rgba(1, 3, 8, 0.52)');
        g.fillStyle = vig;
        g.fillRect(0, 0, w, h);

        const bandH = Math.min(98, h * 0.24);
        const band = g.createLinearGradient(0, h - bandH, 0, h);
        band.addColorStop(0, 'rgba(2, 5, 11, 0)');
        band.addColorStop(1, 'rgba(2, 5, 11, 0.46)');
        g.fillStyle = band;
        g.fillRect(0, h - bandH, w, bandH);

        const inset = 9;
        g.save();
        g.strokeStyle = INK.frame;
        g.lineWidth = 1;
        g.strokeRect(inset + 0.5, inset + 0.5, w - inset * 2 - 1, h - inset * 2 - 1);
        // 四角黃銅註冊標
        const L = Math.min(20, w * 0.055);
        g.strokeStyle = INK.corner;
        g.lineWidth = 1.4;
        const corners = [
            [inset, inset, 1, 1], [w - inset, inset, -1, 1],
            [inset, h - inset, 1, -1], [w - inset, h - inset, -1, -1],
        ];
        for (const [x, y, sx, sy] of corners) {
            g.beginPath();
            g.moveTo(x + sx * L, y);
            g.lineTo(x, y);
            g.lineTo(x, y + sy * L);
            g.stroke();
        }
        // 四邊中點的小刻度（圖版定位感）
        g.strokeStyle = 'rgba(214, 184, 124, 0.24)';
        g.lineWidth = 1;
        const mx = w / 2, my = h / 2;
        for (const [x1, y1, x2, y2] of [
            [mx - 5, inset, mx + 5, inset], [mx - 5, h - inset, mx + 5, h - inset],
            [inset, my - 5, inset, my + 5], [w - inset, my - 5, w - inset, my + 5],
        ]) {
            g.beginPath();
            g.moveTo(x1, y1);
            g.lineTo(x2, y2);
            g.stroke();
        }
        g.restore();
    }

    // 左上角圖例：深墨底板、黃銅雙框與左側書籤條；第一行標題較亮。
    function drawLegendPlate(g, ui) {
        const b = ui.legend;
        g.save();
        roundRect(g, b.x, b.y, b.w, b.h, 4);
        g.fillStyle = INK.plate;
        g.fill();
        g.strokeStyle = INK.plateEdge;
        g.lineWidth = 1;
        g.stroke();
        roundRect(g, b.x + 3.5, b.y + 3.5, b.w - 7, b.h - 7, 2.5);
        g.strokeStyle = INK.plateInset;
        g.stroke();
        g.fillStyle = INK.brass;
        g.fillRect(b.x + 7, b.y + 8, 2, b.h - 16);
        g.font = `600 ${b.fontPx}px Inter, "Noto Sans TC", system-ui, sans-serif`;
        g.textAlign = 'left';
        g.textBaseline = 'top';
        let ly = b.y + 7;
        for (let i = 0; i < ui.lines.length; i++) {
            g.fillStyle = i === 0 ? INK.ivory : INK.muted;
            g.fillText(ui.lines[i], b.x + 14, ly);
            ly += b.lineH;
        }
        g.restore();
    }

    // 左下角比例尺：1 R_E（≈ 6371 km）的黃銅刻度條。
    function drawScaleBar(g, sb) {
        g.save();
        roundRect(g, sb.left, sb.top, sb.w, sb.h, 3);
        g.fillStyle = 'rgba(4, 8, 15, 0.56)';
        g.fill();
        g.strokeStyle = 'rgba(214, 184, 124, 0.22)';
        g.lineWidth = 1;
        g.stroke();
        g.fillStyle = INK.ivory;
        g.font = `600 ${sb.fontPx}px Inter, "Noto Sans TC", system-ui, sans-serif`;
        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.fillText(sb.label, sb.labelX, sb.labelY);
        const x = sb.x;
        const y = sb.barY;
        const len = sb.barPx;
        g.strokeStyle = 'rgba(238, 226, 198, 0.92)';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + len, y);
        g.stroke();
        for (const f of [0, 0.25, 0.5, 0.75, 1]) {
            const hgt = (f === 0 || f === 0.5 || f === 1) ? 7 : 4;
            g.beginPath();
            g.moveTo(x + len * f, y - hgt);
            g.lineTo(x + len * f, y + 1);
            g.stroke();
        }
        g.restore();
    }

    function drawOverlay(mode, st) {
        if (!htmlCanvas || !ctx) return;
        const dims = layoutOverlayCanvas();
        const dpr = dims.dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, dims.w, dims.h);

        const phase = mode === 'hohmann' ? state.phase.hohmann : state.phase.circular;
        const scn = sceneFromState(mode, st, phase);
        if (!scn) return;
        const live = currentLiveCamera(dims.w, dims.h);
        const ui = overlayLayout(mode, st, scn, phase, dims.w, dims.h, live);

        // 星圖圖版：暗角、底緣閱讀帶、細框與四角註冊標
        drawPlateBackdrop(ctx, dims.w, dims.h);

        // 半徑線（0 → 衛星）：畫在疊層最上層，穿過（透明）地球也看得見；
        // 被地球擋住時 visible=false，不畫。這條線的長度是真正的 3D 半徑投影。
        if (ui.radius && ui.radius.visible && ui.radius.a && ui.radius.b) {
            ctx.save();
            ctx.strokeStyle = 'rgba(226, 214, 188, 0.86)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.moveTo(ui.radius.a.x, ui.radius.a.y);
            ctx.lineTo(ui.radius.b.x, ui.radius.b.y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
        }

        // 標籤被排版推遠時，畫一條細引線回錨點（最多 40 px）。
        for (const lb of ui.labels) {
            if (!lb.leader) continue;
            const nb = nearestPointOnRect(lb.x, lb.y, lb.box);
            ctx.save();
            ctx.strokeStyle = INK.leader;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(lb.x, lb.y);
            ctx.lineTo(nb.x, nb.y);
            ctx.stroke();
            ctx.fillStyle = hexToRgba(lb.color, 0.95);
            ctx.beginPath();
            ctx.arc(lb.x, lb.y, 2.2, 0, TWO_PI);
            ctx.fill();
            ctx.restore();
        }

        // Legend
        drawLegendPlate(ctx, ui);

        // 比例尺（1 R_E）＋ 深空圖版標記
        if (ui.scaleBar) drawScaleBar(ctx, ui.scaleBar);

        // Labels with dark ink plate, colored edge and left accent bar.
        for (const lb of ui.labels) {
            const b = lb.box;
            const col = lb.color || INK.ivory;
            ctx.save();
            roundRect(ctx, b.left, b.top, b.right - b.left, b.bottom - b.top, 4);
            ctx.fillStyle = 'rgba(6, 11, 19, 0.84)';
            ctx.fill();
            ctx.strokeStyle = hexToRgba(col, 0.36);
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = hexToRgba(col, 0.92);
            ctx.fillRect(b.left + 1, b.top + 5, 2, (b.bottom - b.top) - 10);
            ctx.fillStyle = col;
            ctx.font = '600 12px Inter, "Noto Sans TC", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(lb.text, b.cx, b.cy + 0.5);
            ctx.restore();
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    function homeCamera(keepDirection) {
        if (!camera || !controls || !K) return;
        const box = overlaySize();
        const st = stateFor(state.mode, state.vals[state.mode]);
        if (!st) return;
        const spec = cameraSpecFor(state.mode, st, box.w, box.h);
        camera.aspect = spec.aspect;
        camera.fov = spec.fov;
        if (!keepDirection) {
            camera.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
            controls.target.set(spec.target[0], spec.target[1], spec.target[2]);
            state.userTouched = false;
        } else {
            const dir = norm3([camera.position.x - controls.target.x,
                camera.position.y - controls.target.y, camera.position.z - controls.target.z]);
            const pos = [spec.target[0] + dir[0] * spec.dist,
                spec.target[1] + dir[1] * spec.dist,
                spec.target[2] + dir[2] * spec.dist];
            camera.position.set(pos[0], pos[1], pos[2]);
            controls.target.set(spec.target[0], spec.target[1], spec.target[2]);
        }
        controls.minDistance = spec.minDistance;
        controls.maxDistance = spec.maxDistance;
        camera.updateProjectionMatrix();
        controls.update();
    }

    function updateTargetsForOverlay() {
        if (!controls || !K) return;
        const box = overlaySize();
        const st = stateFor(state.mode, state.vals[state.mode]);
        if (!st) return;
        const spec = cameraSpecFor(state.mode, st, box.w, box.h);
        controls.minDistance = spec.minDistance;
        controls.maxDistance = spec.maxDistance;
    }

    function renderNow() {
        if (!renderer || !scene || !camera) return;
        updateTargetsForOverlay();
        controls.update();
        camera.updateMatrixWorld();
        const st = K ? stateFor(state.mode, state.vals[state.mode]) : null;
        if (st) {
            // 先 controls.update() 取得本幀真實相機，再更新 3D 物件與箭頭；
            // 3D 與 overlay 用同一份即時相機（拖曳當下標籤立刻跟住）。
            if (state.mode === 'hohmann') updateHohmann(st);
            else updateCircular(st);
        }
        renderer.render(scene, camera);
        if (st) drawOverlay(state.mode, st);
    }

    function advance(dt) {
        if (!state.running || !K) return;
        const d = clamp(Number(dt) || 0, 0, 0.1);
        if (d <= 0) return;
        state.simTime += d;
        if (state.demoOn) {
            const demo = DEMO[state.mode];
            const lim = K.LIMITS[state.mode][demo.key];
            const start = Number.isFinite(Number(state.demoStart))
                ? state.demoStart
                : state.vals[state.mode][demo.key];
            const next = demoSweepValue(lim, state.simTime, demo.duration, start);
            if (state.vals[state.mode][demo.key] !== next) {
                state.vals[state.mode][demo.key] = next;
                if (state.mode === 'circular') {
                    state.vals.circular.preset = presetForRE(next);
                }
                syncControlValue(state.mode, demo.key, next);
            }
        }
        if (state.mode === 'circular') {
            state.phase.circular = (state.phase.circular + TWO_PI * d / CIRCULAR_LOOP_SECONDS) % TWO_PI;
        } else {
            state.phase.hohmann = (state.phase.hohmann + d / HOHMANN_LOOP_SECONDS) % 1;
        }
        applyState();
    }

    let lastT = 0;
    let rafId = null;

    function loop(t) {
        if (!renderer) return;
        const time = (Number(t) || 0) / 1000;
        const dt = lastT ? clamp(time - lastT, 0, 0.1) : 0;
        lastT = time;
        if (state.running) advance(dt);
        renderNow();
        rafId = requestAnimationFrame(loop);
    }

    function flushPendingTicks() {
        if (typeof window === 'undefined' || window.__ticks == null) return;
        const n = Math.max(0, Math.floor(Number(window.__ticks) || 0));
        window.__ticks = null;
        if (state.q.get('start') === '1') state.running = true;
        const dt = 1 / 60;
        for (let i = 0; i < n; i++) {
            if (state.running) advance(dt);
            renderNow();
        }
        state.running = false;
    }

    function scheduleSelfDrive() {
        if (window.__ticks == null) {
            lastT = 0;
            rafId = requestAnimationFrame(loop);
            return;
        }
        setTimeout(() => {
            try { flushPendingTicks(); } catch (e) { console.error(e); }
        }, 600);
    }

    function window__tick(n) {
        const count = Math.max(0, Math.floor(Number(n) || 0));
        for (let i = 0; i < count; i++) {
            advance(1 / 60);
            renderNow();
        }
        return count;
    }

    function resize() {
        if (!renderer || !camera) return;
        const box = overlaySize();
        const w = Math.max(1, Math.round(box.w));
        const h = Math.max(1, Math.round(box.h));
        renderer.setSize(w, h, false);
        homeCamera(state.userTouched);
        layoutOverlayCanvas();
        renderNow();
    }

    function showThreeError(err) {
        console.error('[orbit-transfer] three.js failed:', err);
        const cv = $('physicsCanvas');
        const wrap = cv && cv.parentElement;
        if (wrap) {
            wrap.style.position = 'relative';
            wrap.insertAdjacentHTML('beforeend',
                '<div class="ot-three-error">three.js 無法載入，請檢查網路連線後重新整理。</div>');
        }
    }

    function initThree() {
        return import('three').then(THREE => import('three/addons/controls/OrbitControls.js').then(OC => {
            const canvasEl = $('physicsCanvas');
            if (!canvasEl) throw new Error('physicsCanvas not found');
            const wrap = canvasEl.parentElement;
            if (!wrap) throw new Error('canvas wrapper not found');
            wrap.style.position = 'relative';
            canvas = canvasEl;
            htmlCanvas = document.createElement('canvas');
            htmlCanvas.id = 'otOverlay';
            htmlCanvas.className = 'cm-overlay';
            wrap.appendChild(htmlCanvas);
            ctx = htmlCanvas.getContext('2d');

            renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
            renderer.three = THREE;
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.setClearColor(0x03060c, 1);
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            scene = new THREE.Scene();
            scene.fog = new THREE.FogExp2(0x03060c, 0.0045);
            camera = new THREE.PerspectiveCamera(30, 1, 0.05, 400);
            clock = new THREE.Clock();

            // 側上方暖白主光（右半邊留下晨昏線）＋ 冷色背光勾邊 ＋ 低強度補光
            const amb = new THREE.AmbientLight(0x93a9c9, 0.42);
            scene.add(amb);
            const sun = new THREE.DirectionalLight(0xfff2dc, 2.35);
            sun.position.set(-5, 6, 8);
            scene.add(sun);
            const rim = new THREE.DirectionalLight(0x6fb6ff, 0.62);
            rim.position.set(6, -2.5, -5);
            scene.add(rim);
            const fill = new THREE.DirectionalLight(0xe6d6b6, 0.28);
            fill.position.set(5, 3, 7);
            scene.add(fill);

            makeSkyDome(THREE, scene);
            buildStarField(THREE, scene);
            buildCelestialGrid(THREE, scene);

            earthGroup = buildEarth(THREE, scene);
            modeObjs.circular = buildCircularObjects(THREE, scene);
            modeObjs.hohmann = buildHohmannObjects(THREE, scene);
            modeObjs.hohmann.group.visible = false;

            controls = new OC.OrbitControls(camera, canvas);
            controls.enableDamping = true;
            controls.dampingFactor = 0.08;
            controls.enablePan = false;
            controls.rotateSpeed = 0.7;
            controls.zoomSpeed = 0.8;
            controls.addEventListener('start', () => { state.userTouched = true; });

            const ro = new ResizeObserver(() => resize());
            ro.observe(wrap);

            syncAllControls();
            applyState();
            homeCamera(false);
            resize();
            return renderer;
        }));
    }

    function syncModeObjects() {
        if (!modeObjs.circular || !modeObjs.hohmann) return;
        modeObjs.circular.group.visible = state.mode === 'circular';
        modeObjs.hohmann.group.visible = state.mode === 'hohmann';
        if (state.mode === 'hohmann') cachedOrbitKey = '';
        updateTargetsForOverlay();
    }

    function bootThree() {
        ensureImportMap();
        return initThree().then(() => {
            syncModeObjects();
            // setMode is a function declaration; wrap visibility through a render-time sync.
            const renderBase = renderNow;
            renderNow = function () {
                syncModeObjects();
                renderBase();
            };
            applyState();
            homeCamera(false);
            renderNow();
            scheduleSelfDrive();
        });
    }

    // ────────────────────────── API 與啟動 ──────────────────────────

    const API = {
        MODES, MODE_LABELS, MODE_SELECT, FORMULAS, FORMULA_FALLBACK,
        CONTROL_SPEC, SLIDER_META, CARD_SPEC, DEMO,
        HOHMANN_SEGMENTS, CIRCULAR_DEFAULT_PHASE, HOHMANN_DEFAULT_PHASE,
        CIRCULAR_LOOP_SECONDS, HOHMANN_LOOP_SECONDS, HOHMANN_START_ANGLE,
        SPEED_ARROW_MAX_LEN, SPEED_ARROW_MIN_PX_FLOOR, SPEED_ARROW_MIN_PX_CAP,
        DV_ARROW_MAX_LEN, DV_ARROW_REF,
        SATELLITE_WORLD_HALF, SATELLITE_SCREEN_HALF_PX,
        BURN_WORLD_HALF, BURN_SCREEN_HALF_PX,
        BURN_TORUS_RADIUS, BURN_TORUS_TUBE, BURN_DOT_RADIUS,
        ICON_GAP_PX, MAX_LABEL_ANCHOR_GAP, LABEL_LEADER_MIN,
        COLORS, CSS_COLORS,
        clamp, disp, snapToLimit, presetForRE, isSyncState, defaultRaw, stateFor,
        sweepValue, demoSweepValue, add3, sub3, mul3, dot3, cross3, len3, norm3, lerp3, copy3,
        circularPhasePos, circularTangentDir, speedArrowLen, dvArrowLen,
        orbitCirclePoints, transferEllipsePoints, hohmannBurnPoints, hohmannPhaseInfo,
        arrowSegments, arrowLabels, circularScene, hohmannScene, sceneFromState, sceneFor,
        cardValues, panelSpec, legendLines,
        charEm, estimateTextWidth, estimateLabelSize, rectFromBox, overlap,
        segmentHitsRect, segSegIntersect, pointRectDistance, nearestPointOnRect, placeLabels,
        fitView, circularHalfWFor, hohmannHalfWFor, viewSpecFor, cameraFromSpec, cameraSpecFor,
        cameraBasis, projectPoint, projectWithBasis, projectPoints, projectSphere,
        vec3From, vec3Finite, liveCameraFrom, pixelsPerWorldAt,
        satelliteWorldScale, burnWorldScale, pointOccludedByEarth, speedArrowMinPx,
        arrowProjectionMetrics, composeSceneWithCamera, pickEarthLabelAnchor,
        arrowInFrame, legendBoxFor, overlayLayout, parseQueryParams,
        dirVec, setArrow, setLinePoints, applySceneArrows,
        advance, window__tick,
    };

    function boot() {
        if (typeof document === 'undefined') return API;
        injectStyle();
        buildPanel();
        buildCards();
        bindEvents();
        const q = readQuery();
        syncAllControls();
        syncRunButton();
        setVisibility();
        setFormula(state.mode);
        if (q.get('ticks') != null) window.__ticks = parseInt(q.get('ticks'), 10) || 0;
        applyState();
        // 3D 模式物件在 initThree 之後同步；syncModeObjects 在 renderNow 前會再確認。
        bootThree().catch(showThreeError);
        domReady = true;
        return API;
    }

    if (typeof window !== 'undefined') {
        window.OrbitTransferPage = API;
        window.__page = API;
        window.__tick = function (dt) {
            if (!renderer) return;
            advance(dt == null ? 0.05 : dt);
            renderNow();
        };
        if (typeof document !== 'undefined') {
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', boot);
            } else {
                boot();
            }
        }
    } else {
        return API;
    }
    return API;
})();
