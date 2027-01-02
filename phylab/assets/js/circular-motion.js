/**
 * 🎡 圓周運動與向心力（3D · three.js）
 *
 * 四個互斥模式：A 圓錐擺、B 火車轉彎、C 拱橋與凹橋、D 豎直圓周（繩）。
 * 純物理在 circular-motion-kit.js（CircularMotionKit），這一頁只讀 kit 的
 * state／geometry，不重新推導任何公式。
 *
 * 畫面：three.js 動態 import（importmap 在執行時注入，js_deps 只有 kit），
 * OrbitControls 操作視角；四組場景 group 只顯示當前模式。標籤畫在一個與
 * canvas 同尺寸的 2D overlay canvas 上（容器本地座標），避開彼此、圖例與
 * 箭頭線段，並在 1600／1100／390 三種寬度保持可讀。
 *
 * ⚠️ `?ticks=N` 由頁面自己解析（實驗集 3D 頁沒有 p5／*-scene.js，補丁的
 *    tick 迴圈驅動不到）。`window.__ticks` 在載入當下就設好，rAF 不會在
 *    headless 驅動期間偷跑；`start=1` 會啟動自動示範（掃一個有意義的滑桿）。
 *
 * ⚠️ 每個畫面用到的純函式都經 `window.__page` 匯出，Node 驗證器直接餵參數：
 *    狀態、卡片值、力箭頭長度、方向、狀態→顏色、相機 fit、標籤排版。
 */
var CircularMotionPage = (function () {
    'use strict';

    const K = (typeof CircularMotionKit !== 'undefined') ? CircularMotionKit : null;
    const DEG = Math.PI / 180;
    const TWO_PI = Math.PI * 2;
    const EPS = 1e-9;

    const MODES = ['conical', 'banked', 'bridge', 'vertical'];
    const MODE_LABELS = {
        conical: 'A 圓錐擺',
        banked: 'B 火車轉彎',
        bridge: 'C 拱橋與凹橋',
        vertical: 'D 豎直圓周',
    };
    const MODE_SELECT = [
        { v: 'conical', t: 'A 圓錐擺（水平圓）' },
        { v: 'banked', t: 'B 火車轉彎（斜面軌道）' },
        { v: 'bridge', t: 'C 拱橋與凹橋' },
        { v: 'vertical', t: 'D 豎直圓周（繩模型）' },
    ];

    const FORMULAS = {
        conical: [
            'r = L\\sin\\theta',
            '\\tan\\theta = \\frac{v^2}{gr}',
            'T\\cos\\theta = mg',
            'T = \\frac{mg}{\\cos\\theta}',
        ],
        banked: [
            'v_0 = \\sqrt{gR\\tan\\theta}',
        ],
        bridge: [
            'N = mg - \\frac{mv^2}{R}',
            'v_c = \\sqrt{gR}',
        ],
        vertical: [
            'T_{top} = \\frac{mv_t^2}{R} - mg',
            'v_b = \\sqrt{5gR}',
        ],
    };
    const FORMULAS_CONCAVE = {
        bridge: [
            'N = mg + \\frac{mv^2}{R}',
            'N > mg',
        ],
    };
    const FORMULA_FALLBACK = {
        conical: 'r = L sinθ　tanθ = v²/(gr)　T = mg/cosθ',
        banked: 'v₀ = √(gR tanθ)',
        bridge: 'N = mg − mv²/R　v_c = √(gR)',
        bridgeConcave: 'N = mg + mv²/R　N > mg',
        vertical: 'T_top = mv_t²/R − mg　v_b = √(5gR)',
    };

    const CONTROL_SPEC = {
        conical: ['L', 'theta', 'm'],
        banked: ['R', 'theta', 'v', 'm'],
        bridge: ['shape', 'm', 'R', 'v'],
        vertical: ['R', 'm', 'vb'],
    };

    const SLIDER_META = {
        conical: {
            L: { label: '繩長 $L$', unit: 'm', dec: 2 },
            theta: { label: '與鉛直線夾角 $\\theta$', unit: '°', dec: 0 },
            m: { label: '質量 $m$', unit: 'kg', dec: 1 },
        },
        banked: {
            R: { label: '彎道半徑 $R$', unit: 'm', dec: 0 },
            theta: { label: '軌道傾角 $\\theta$', unit: '°', dec: 0 },
            v: { label: '速率 $v$', unit: 'm/s', dec: 1 },
            m: { label: '列車質量 $m$', unit: '×10⁴ kg', dec: 0 },
        },
        bridge: {
            shape: {
                label: '橋面形狀',
                options: [
                    { v: 'convex', t: '凸橋（拱橋）' },
                    { v: 'concave', t: '凹橋' },
                ],
            },
            m: { label: '車質量 $m$', unit: 'kg', dec: 0 },
            R: { label: '半徑 $R$', unit: 'm', dec: 0 },
            v: { label: '速率 $v$', unit: 'm/s', dec: 0 },
        },
        vertical: {
            R: { label: '半徑 $R$', unit: 'm', dec: 2 },
            m: { label: '質量 $m$', unit: 'kg', dec: 1 },
            vb: { label: '最低點速率 $v_b$', unit: 'm/s', dec: 1 },
        },
    };

    const CARD_SPEC = {
        conical: [
            { id: 'Fc', label: '向心力 $F_c$', unit: 'N', highlight: true },
            { id: 'T', label: '繩張力 $T$', unit: 'N', highlight: true },
            { id: 'r', label: '圓半徑 $r$', unit: 'm' },
            { id: 'ac', label: '向心加速度 $a_c$', unit: 'm/s²' },
            { id: 'v', label: '線速度 $v$', unit: 'm/s' },
            { id: 'Tper', label: '週期 $T_{\\text{per}}$', unit: 's' },
        ],
        banked: [
            { id: 'v0', label: '理想速率 $v_0$', unit: 'm/s', highlight: true },
            { id: 'delta', label: '側向擠壓 $\\Delta F$', unit: 'kN', highlight: true },
            { id: 'v', label: '實際速率 $v$', unit: 'm/s' },
            { id: 'Freq', label: '所需向心力 $\\dfrac{mv^2}{R}$', unit: 'kN' },
            { id: 'F0', label: '理想向內力 $F_0$', unit: 'kN' },
            { id: 'R', label: '彎道半徑 $R$', unit: 'm' },
        ],
        bridge: [
            { id: 'N', label: '支持力 $N$', unit: 'N', highlight: true },
            { id: 'status', label: '狀態', unit: '', highlight: true, wide: true, text: true },
            { id: 'mg', label: '重力 $mg$', unit: 'N' },
            { id: 'ac', label: '向心加速度 $\\dfrac{v^2}{R}$', unit: 'm/s²' },
            { id: 'Fc', label: '所需向心力 $\\dfrac{mv^2}{R}$', unit: 'N' },
            { id: 'vc', label: '凸橋臨界速率 $v_c$', unit: 'm/s' },
        ],
        vertical: [
            { id: 'Tb', label: '最低點張力 $T_b$', unit: 'N', highlight: true },
            { id: 'Tt', label: '最高點張力 $T_t$', unit: 'N', highlight: true },
            { id: 'vb', label: '最低點速率 $v_b$', unit: 'm/s' },
            { id: 'vt', label: '最高點速率 $v_t$', unit: 'm/s' },
            { id: 'vc', label: '最高點臨界速率 $v_c$', unit: 'm/s' },
            { id: 'status', label: '狀態', unit: '', wide: true, text: true },
        ],
    };

    const DEMO = {
        conical: { key: 'theta', duration: 8 },
        banked: { key: 'v', duration: 8 },
        bridge: { key: 'v', duration: 8 },
        vertical: { key: 'vb', duration: 8 },
    };

    // 淺色紙面舞台（主題 A）上的高對比配色：深藍／深紅／深綠／琥珀／橘
    const COLORS = {
        bg: 0x0b1220,
        tension: '#1d4ed8',
        gravity: '#b91c1c',
        net: '#15803d',
        normal: '#1d4ed8',
        velocity: '#a16207',
        lateral: '#c2410c',
        center: '#a16207',
        track: 0x64748b,
        trackTop: 0x94a3b8,
        rail: 0xa16207,
        carBody: 0xe2e8e6,
        carCabin: 0x1e5aa8,
        bob: 0x1e5aa8,
        particle: 0x1e5aa8,
        rope: 0x334155,
        axis: 0x475569,
        orbit: 0x7aa7d9,
        staticLine: 0x475569,
        particleHex: 0x1e5aa8,
        carBodyHex: 0xe2e8e6,
        carCabinHex: 0x1e5aa8,
        arrowT: 0x1d4ed8,
        arrowG: 0xb91c1c,
        arrowNet: 0x15803d,
        arrowV: 0xa16207,
        arrowLat: 0xc2410c,
    };

    // ======================================================================
    // 基本工具與純函式（全部可被 Node 直接餵參數）
    // ======================================================================
    function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

    function snapToLimit(v, s) {
        if (!s || s.step == null) return v;
        const n = clamp(Number(v), s.min, s.max);
        if (!Number.isFinite(n)) return s.def;
        const k = Math.round((n - s.min) / s.step);
        return clamp(s.min + k * s.step, s.min, s.max);
    }

    function defaultRaw(mode) {
        const out = {};
        const lim = K.LIMITS[mode];
        for (const key of Object.keys(lim)) {
            out[key] = lim[key].def;
        }
        return out;
    }

    function stateKey(mode) {
        return {
            conical: 'conicalState',
            banked: 'bankedState',
            bridge: 'bridgeState',
            vertical: 'verticalCircleState',
        }[mode];
    }

    function stateFor(mode, raw) {
        const fn = stateKey(mode);
        if (!K || !fn || typeof K[fn] !== 'function') return null;
        return K[fn](raw || {});
    }

    /** 會隨時間改變的自動示範滑桿：三角波，端點與步長同一份 LIMITS。 */
    function sweepValue(lim, t, duration) {
        const d = duration > 0 ? duration : 8;
        const u = ((Number(t) || 0) % d) / d;
        const w = 1 - Math.abs(2 * u - 1);
        const raw = lim.min + (lim.max - lim.min) * w;
        return snapToLimit(raw, lim);
    }

    function statusTone(kind) {
        switch (kind) {
            case 'light': return '#1d4ed8';
            case 'critical': return '#b45309';
            case 'leave': return '#b91c1c';
            case 'heavy': return '#c2410c';
            case 'balance': return '#15803d';
            case 'complete': return '#15803d';
            case 'slack': return '#b45309';
            case 'none': return '#64748b';
            default: return '#334155';
        }
    }

    function disp(v, dec) {
        const n = Number(v);
        return (Number.isFinite(n) ? n : 0).toFixed(dec);
    }

    /** 卡片顯示值（含狀態字串、側向備註、狀態色）。 */
    function cardValues(mode, raw) {
        const st = stateFor(mode, raw);
        if (mode === 'conical') {
            return {
                r: { value: disp(st.r, 2) },
                ac: { value: disp(st.ac, 2) },
                Fc: { value: disp(st.Fc, 2) },
                T: { value: disp(st.tension, 2) },
                v: { value: disp(st.v, 2) },
                Tper: { value: disp(st.period, 2) },
            };
        }
        if (mode === 'banked') {
            return {
                v0: { value: disp(st.v0, 2), note: 'ΔF = 0 的理想速率' },
                delta: { value: disp(st.deltaF / 1000, 1), note: st.sideText },
                v: { value: disp(st.v, 1), note: st.v > st.v0 ? '比 v₀ 快' : (st.v < st.v0 ? '比 v₀ 慢' : '恰好等於 v₀') },
                Freq: { value: disp(st.F_req / 1000, 1) },
                F0: { value: disp(st.F_ideal / 1000, 1), note: 'mg tanθ，由 N 與 mg 提供' },
                R: { value: disp(st.R, 0) },
            };
        }
        if (mode === 'bridge') {
            const leave = st.kind === 'leave';
            const concave = st.shape === 'concave';
            return {
                N: { value: disp(st.N, 0) },
                status: { value: st.status, tone: statusTone(st.kind) },
                mg: { value: disp(st.mg, 0) },
                ac: { value: disp(st.ac, 2), note: leave ? '車已飛離；此為留在橋面所需' : '' },
                Fc: { value: disp(st.Fc, 0), note: leave ? '車已飛離；此為留在橋面所需' : '' },
                vc: concave
                    ? { value: '不適用', note: '凹橋不會飛離' }
                    : { value: disp(st.vc, 2) },
            };
        }
        const complete = st.complete;
        return {
            Tb: { value: disp(st.Tb, 1) },
            Tt: { value: complete ? disp(st.Tt, 1) : '—', note: complete ? '' : '到不了最高點' },
            vb: { value: disp(st.vb, 1) },
            vt: { value: complete ? disp(st.vt, 2) : '—', note: complete ? '' : '到不了最高點' },
            vc: { value: disp(st.vc, 2), note: '最高點繩剛好不鬆：√(gR)' },
            status: {
                value: st.status,
                tone: statusTone(st.kind),
                note: complete ? '' : '完成圓周需 v_b ≥ √(5gR) = ' + disp(st.vComplete, 2) + ' m/s',
            },
        };
    }

    function panelSpec() {
        const groups = {};
        for (const mode of MODES) {
            const items = [];
            for (const key of CONTROL_SPEC[mode]) {
                const meta = SLIDER_META[mode][key];
                const lim = K.LIMITS[mode][key];
                if (key === 'shape') {
                    items.push({
                        kind: 'select', key: key, id: mode + '-' + key,
                        label: meta.label, def: lim.def, options: meta.options,
                    });
                } else {
                    items.push({
                        kind: 'slider', key: key, id: mode + '-' + key,
                        label: meta.label, unit: meta.unit || '', dec: meta.dec,
                        min: lim.min, max: lim.max, step: lim.step, def: lim.def,
                    });
                }
            }
            groups[mode] = items;
        }
        return { modeSelect: MODE_SELECT, groups: groups };
    }

    // ======================================================================
    // 畫面用純函式：視覺尺度與箭頭長度
    // ======================================================================
    function bankedRvis(R) {
        return 2.0 + 2.4 * (clamp(R, 40, 200) - 40) / 160;
    }
    /** 銀行彎道相機 halfW（箭頭最小可見長度也跟這把尺同步，窄畫面仍 ≥12px）。 */
    function bankedHalfWFor(R) {
        return Math.max(3.4, bankedRvis(R) * 0.78 + 1.5);
    }
    function bankedSideMinLen(R) {
        return BANKED_MIN_FORCE_LEN * bankedHalfWFor(R) / 3.4;
    }
    function bridgeRvis(R) {
        return 3.0 + 2.0 * (clamp(R, 20, 100) - 20) / 80;
    }
    function verticalRvis(R) {
        return 1.6 + 1.6 * (clamp(R, 0.2, 1.0) - 0.2) / 0.8;
    }
    function conicalLvis(L) {
        return 3.0 * clamp(L, 0.2, 1.0);
    }

    // 固定分母：整個參數範圍共用同一把力尺，換 L 不影響箭長、m 與 θ 真的會改長度。
    const CONICAL_FORCE_DENOM = K
        ? K.LIMITS.conical.m.max * K.LIMITS.G / Math.cos(70 * DEG)
        : 58.4769;
    const CONICAL_MAX_LEN = 2.2;
    const BRIDGE_MAX_FORCE_LEN = 1.6;
    const BRIDGE_V_MAX_LEN = 1.2;
    const VERTICAL_MAX_FORCE_LEN = 1.6;
    const VERTICAL_V_MAX_LEN = 1.05;
    const BANKED_MG_LEN = 1.0;
    const BANKED_MAX_FORCE_LEN = 1.6;
    const BANKED_SIDE_MAX_LEN = 0.55;
    const BANKED_MIN_FORCE_LEN = 0.28;

    /**
     * 模式 A：所有力共用固定分母（整個滑桿範圍的 T 上限），不隨 L 或每幀重算。
     * 長度 ∝ 力；m 與 θ 會改變長度，L 不會。
     */
    function conicalArrowLengths(st, phase) {
        const phi = Number.isFinite(phase) ? phase : 0;
        const a = K.conicalGeometry(st, phi);
        const sc = CONICAL_MAX_LEN / CONICAL_FORCE_DENOM;
        return {
            maxLen: CONICAL_MAX_LEN,
            denom: CONICAL_FORCE_DENOM,
            T: st.tension * sc,
            mg: st.mg * sc,
            Fc: st.Fc * sc,
            scale: sc,
            maxForce: CONICAL_FORCE_DENOM,
            dirs: {
                tensionDir: a.tensionDir,
                weightDir: a.weightDir,
                netDir: a.netDir,
                tangent: a.tangent,
            },
        };
    }

    /**
     * 模式 B：全模式同一幀所有力共用一把尺（mg 固定 1 世界單位；其他 = F/mg）。
     * 只有超過上限或小到看不見時才夾住，並回報 mult = 畫出長度 / 真實比例長度，
     * 圖例與標籤會標「×mult」。N/F₀ 在整段範圍內都不會被夾。
     */
    function clampArrowLen(rawLen, forceVal, minLen, maxLen) {
        if (!(forceVal > 1e-9) || !(rawLen > 1e-12)) {
            return { len: 0, mult: 1, clamped: false };
        }
        const lo = minLen > 0 ? minLen : 0;
        const hi = maxLen > 0 ? maxLen : BANKED_MAX_FORCE_LEN;
        if (rawLen > hi) {
            return {
                len: hi,
                mult: hi / rawLen,
                clamped: true,
            };
        }
        if (rawLen < lo) {
            return {
                len: lo,
                mult: lo / rawLen,
                clamped: true,
            };
        }
        return { len: rawLen, mult: 1, clamped: false };
    }
    function multText(mult) {
        if (!(mult > 0) || Math.abs(mult - 1) < 1e-6) return '';
        if (mult >= 10000) return '×' + (mult / 10000).toFixed(1) + '×10⁴';
        const m = mult >= 10 ? mult.toFixed(1) : mult.toFixed(2);
        return '×' + m;
    }

    function bankedArrowLengths(st) {
        const scale = BANKED_MG_LEN / Math.max(st.mg, 1e-9);
        const rawN = st.N * scale;
        const rawMg = st.mg * scale;
        const rawF0 = st.F_ideal * scale;
        const rawSide = st.deltaF * scale;
        // N、mg、F₀ 在整段參數範圍都不會被夾；只有 ΔF 為了看得見才設最小長度，
        // 並在標籤與圖例標出「畫出長度 ÷ 真實比例長度」的倍率。
        const cN = clampArrowLen(rawN, st.N, 0);
        const cMg = clampArrowLen(rawMg, st.mg, 0);
        const cF0 = clampArrowLen(rawF0, st.F_ideal, 0);
        const cSide = clampArrowLen(rawSide, st.deltaF, bankedSideMinLen(st.R), BANKED_SIDE_MAX_LEN);
        return {
            maxLen: BANKED_MAX_FORCE_LEN,
            sideMaxLen: BANKED_SIDE_MAX_LEN,
            minLen: bankedSideMinLen(st.R),
            mgLen: BANKED_MG_LEN,
            scale: scale,
            N: cN.len, mg: cMg.len, F0: cF0.len, side: cSide.len,
            mult: { N: cN.mult, mg: cMg.mult, F0: cF0.mult, side: cSide.mult },
            clamped: { N: cN.clamped, mg: cMg.clamped, F0: cF0.clamped, side: cSide.clamped },
            raw: { N: rawN, mg: rawMg, F0: rawF0, side: rawSide },
        };
    }

    function bridgeArrowLengths(st) {
        const maxF = BRIDGE_MAX_FORCE_LEN;
        const sc = maxF / Math.max(st.mg, st.N, 1e-9);
        const vLim = K ? K.LIMITS.bridge.v : { max: 30 };
        const vLen = st.v > 0 ? BRIDGE_V_MAX_LEN * clamp(st.v / vLim.max, 0, 1) : 0;
        return {
            maxF: maxF,
            N: st.N * sc,
            mg: st.mg * sc,
            v: vLen,
            scale: sc,
        };
    }

    function verticalArrowLengths(st) {
        const maxLen = VERTICAL_MAX_FORCE_LEN;
        const maxForce = Math.max(st.Tb, st.complete ? st.Tt : 0, st.mg, 1e-9);
        const sc = maxLen / maxForce;
        const vLim = K ? K.LIMITS.vertical.vb : { max: 10 };
        const vLen = st.vb > 0 ? VERTICAL_V_MAX_LEN * clamp(st.vb / vLim.max, 0, 1) : 0;
        return {
            maxLen: maxLen,
            maxForce: maxForce,
            scale: sc,
            bottom: {
                T: st.Tb * sc,
                mg: st.mg * sc,
                scale: sc,
                v: vLen,
            },
            // 頂點與粒子共用同一把尺；保留 top 欄位給舊呼叫端與跨組比對。
            top: {
                T: st.complete ? st.Tt * sc : 0,
                mg: st.mg * sc,
                scale: sc,
            },
        };
    }

    // ======================================================================
    // 相機 fit 與標籤排版（純函式）
    // ======================================================================
    function viewSpecFor(mode, st) {
        if (mode === 'conical') {
            const hvis = st.h * 3.0;
            const rvis = st.r * 3.0;
            const lens = conicalArrowLengths(st, 0);
            const maxArrow = Math.max(lens.T, lens.mg, lens.Fc);
            const topY = Math.max(0.18, -hvis + lens.T * Math.cos(st.theta));
            const bottomY = -hvis - lens.mg;
            return {
                halfW: Math.max(1.35,
                    rvis + maxArrow + 0.40,
                    (topY - bottomY) * 0.55),
                target: [0, (topY + bottomY) / 2, 0],
                yaw: 0.62, pitch: 0.28,
            };
        }
        if (isPlanar(mode)) {
            // B、C 是 2D 側視圖（正交投影、固定視角，不拖曳）：依內容邊界
            // （圖形＋箭頭＋標籤錨點）置中，寬高各留 pad；最小半寬／半高讓
            // 箭頭在手機上仍有足夠像素長度。
            const b = planarBounds(mode, st);
            const pad = 0.38;
            const minW = mode === 'banked' ? 2.6 : 2.9;
            const minH = mode === 'banked' ? 2.15 : 1.9;
            return {
                ortho: true,
                halfW: Math.max((b.xMax - b.xMin) / 2 + pad, minW),
                halfH: Math.max((b.yMax - b.yMin) / 2 + pad, minH),
                target: [(b.xMin + b.xMax) / 2, (b.yMin + b.yMax) / 2, 0],
                yaw: 0, pitch: 0,
            };
        }
        const Rv = verticalRvis(st.R);
        return {
            // 含底部箭頭最長延伸（+1.6 世界單位）與標籤餘裕，避免 vb 小的 mg 被裁。
            halfW: Math.max(2.7, Rv + VERTICAL_MAX_FORCE_LEN + 0.35),
            target: [0, 0, 0],
            yaw: 0.28, pitch: 0.10,
        };
    }

    function fitView(w, h, halfW) {
        const width = Math.max(1, Number(w) || 1);
        const height = Math.max(1, Number(h) || 1);
        const aspect = width / height;
        const narrow = aspect < 0.9;
        const fov = narrow ? 38 : 30;
        const tan = Math.tan((fov * DEG) / 2);
        const hw = Math.max(1e-6, Number(halfW) || 1);
        const dist = (hw / tan) * Math.max(1, 1 / aspect) * 1.08;
        return { aspect: aspect, narrow: narrow, fov: fov, halfW: hw, dist: dist };
    }

    // ---- 標籤尺寸（保守估計，Node 與瀏覽器用同一份，確保可重現） ----
    function charEm(ch) {
        const c = ch.codePointAt(0);
        if (c >= 0x2e80 || (c >= 0x3000 && c <= 0x303f)) return 1.0;
        if (ch === ' ') return 0.34;
        if ('ijltI.,:;|!\'()[]'.indexOf(ch) >= 0) return 0.42;
        if ('mwMW'.indexOf(ch) >= 0) return 0.9;
        if ('Δ₀ₜ²'.indexOf(ch) >= 0) return 0.78;
        return 0.64;
    }
    function estimateTextWidth(text, fontPx) {
        let sum = 0;
        for (const ch of String(text)) sum += charEm(ch);
        return Math.ceil(sum * (fontPx || 12));
    }
    function estimateLabelSize(text, fontPx) {
        const fp = fontPx || 12;
        return { w: estimateTextWidth(text, fp) + 16, h: Math.ceil(fp * 1.25) + 10 };
    }

    function rectOverlap(a, b, gap) {
        const g = gap || 0;
        return a.left < b.right + g && a.right > b.left - g
            && a.top < b.bottom + g && a.bottom > b.top - g;
    }
    function segRectHit(s, box) {
        let t0 = 0, t1 = 1;
        const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
        const p = [-dx, dx, -dy, dy];
        const q = [s.x1 - box.left, box.right - s.x1, s.y1 - box.top, box.bottom - s.y1];
        for (let i = 0; i < 4; i++) {
            if (Math.abs(p[i]) < 1e-12) {
                if (q[i] < 0) return false;
            } else {
                const r = q[i] / p[i];
                if (p[i] < 0) {
                    if (r > t1) return false;
                    if (r > t0) t0 = r;
                } else {
                    if (r < t0) return false;
                    if (r < t1) t1 = r;
                }
            }
        }
        return t0 <= t1;
    }

    /**
     * 2D 標籤排版：每顆標籤盡量沿 pref 方向、貼在錨點外側，
     * 不出界、不重疊彼此／障礙物／箭頭線段。找不到完全避開線段的位置時，
     * 仍在「不重疊／不出界」的候選中挑壓到最少線段的那個（不是直接放棄），
     * 最後才退回夾在畫布內（呼叫端會用測試確保主要情境都找得到）。
     */
    function placeLabels(items, bounds, obstacles, segments, options) {
        const opt = options || {};
        const pad = opt.pad == null ? 8 : opt.pad;
        const gap = opt.gap == null ? 4 : opt.gap;
        const extraList = [0, 16, 34, 54, 78, 106];
        const angOff = [0, 45, -45, 90, -90, 135, -135, 180,
            22, -22, 67, -67, 112, -112, 157, -157];
        const obs = (obstacles || []).map(r => (
            r.left != null || r.right != null
                ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
                : { left: r.x, top: r.y, right: r.x + r.w, bottom: r.y + r.h }
        ));
        const segs = segments || [];
        const placed = [];
        const out = [];
        for (const it of (items || [])) {
            const w = it.w, h = it.h;
            const base = it.pref ? Math.atan2(it.pref.y, it.pref.x) : -Math.PI / 2;
            let chosen = null;
            let best = null;
            let bestHits = Infinity;
            for (const extra of extraList) {
                for (const off of angOff) {
                    const a = base + off * DEG;
                    const dx = Math.cos(a), dy = Math.sin(a);
                    const support = (w / 2) * Math.abs(dx) + (h / 2) * Math.abs(dy);
                    const dist = support + gap + extra;
                    const cx = it.x + dx * dist;
                    const cy = it.y + dy * dist;
                    const box = {
                        left: cx - w / 2, right: cx + w / 2,
                        top: cy - h / 2, bottom: cy + h / 2,
                    };
                    if (box.left < pad || box.right > bounds.w - pad
                        || box.top < pad || box.bottom > bounds.h - pad) continue;
                    if (obs.some(o => rectOverlap(box, o, gap))) continue;
                    if (placed.some(p => rectOverlap(box, p, gap))) continue;
                    const hits = segs.reduce((n, s) => n + (segRectHit(s, box) ? 1 : 0), 0);
                    if (hits === 0) { chosen = box; break; }
                    if (hits < bestHits) { bestHits = hits; best = box; }
                }
                if (chosen) break;
            }
            if (!chosen) chosen = best;
            if (!chosen) {
                const cx = clamp(it.x, pad + w / 2, Math.max(pad + w / 2, bounds.w - pad - w / 2));
                const cy = clamp(it.y - h / 2 - gap, pad + h / 2, Math.max(pad + h / 2, bounds.h - pad - h / 2));
                chosen = { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2 };
            }
            placed.push(chosen);
            out.push({
                key: it.key,
                text: it.text,
                color: it.color,
                anchor: { x: it.x, y: it.y },
                left: chosen.left, top: chosen.top,
                right: chosen.right, bottom: chosen.bottom,
                cx: (chosen.left + chosen.right) / 2,
                cy: (chosen.top + chosen.bottom) / 2,
                w: w, h: h,
            });
        }
        return out;
    }

    function legendLines(mode, st) {
        if (mode === 'conical') {
            return ['A 圓錐擺 · 拖曳旋轉視角', '藍 T 張力 · 紅 mg 重力 · 綠 Fc 合力'];
        }
        if (mode === 'banked') {
            const lens = bankedArrowLengths(st);
            const clamped = ['N', 'mg', 'F0', 'side'].some(k => Math.abs(lens.mult[k] - 1) > 1e-6);
            const lines = ['B 火車轉彎（側視）· ' + st.sideText,
                '藍 N · 紅 mg（同一力尺）· 綠 F₀ · 橘 ΔF'];
            if (clamped) lines.push('×＝畫出長度 ÷ 真實比例長度');
            return lines;
        }
        if (mode === 'bridge') {
            const s = st.kind === 'leave' ? '飛離橋面'
                : st.kind === 'critical' ? '臨界'
                : st.kind === 'heavy' ? '超重'
                : st.kind === 'balance' ? 'N = mg'
                : '失重';
            return ['C ' + (st.shape === 'convex' ? '拱橋' : '凹橋') + '（側視）· ' + s,
                '藍 N · 紅 mg · 黃 v（線性）'];
        }
        const vState = st.complete ? '完成圓周'
            : st.kind === 'oscillate' ? '往復擺動'
            : '繩鬆弛（斜拋）';
        return ['D 豎直圓周 · ' + vState,
            '藍 T · 紅 mg · 黃 v（線性）'];
    }

    // ======================================================================
    // 畫面幾何純函式：四模式的箭頭／標籤／遮擋物與相機投影
    // 全部只吃 state／phase／視窗尺寸，Node 可逐位餵參數；頁面照這份套用。
    // ======================================================================
    function toArr3(v) {
        if (Array.isArray(v)) return [v[0], v[1], v[2]];
        return [v.x, v.y, v.z];
    }
    function add3(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
    function scale3(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
    function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
    function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function cross3(a, b) {
        return [
            a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0],
        ];
    }
    function unit3(a) {
        const l = Math.hypot(a[0], a[1], a[2]);
        return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
    }

    function conicalScene(st, phase) {
        const sc = 3.0;
        const phi = Number.isFinite(phase) ? phase : 0;
        const geom = K.conicalGeometry(st, phi);
        const bob = [geom.bob.x * sc, geom.bob.y * sc, geom.bob.z * sc];
        const lens = conicalArrowLengths(st, phi);
        const mk = (key, dirObj, len, text, hex, css) => ({
            key: key,
            origin: bob.slice(),
            dir: unit3(toArr3(dirObj)),
            len: len,
            text: text,
            colorHex: hex,
            color: css,
        });
        const arrows = [
            mk('T', geom.tensionDir, lens.T, 'T', COLORS.arrowT, COLORS.tension),
            mk('mg', geom.weightDir, lens.mg, 'mg', COLORS.arrowG, COLORS.gravity),
            mk('Fc', geom.netDir, lens.Fc, 'Fc', COLORS.arrowNet, COLORS.net),
        ];
        return {
            mode: 'conical',
            state: st,
            bob: bob,
            lens: lens,
            arrows: arrows,
            labels: arrowLabels(arrows),
            segments: arrowSegments(arrows),
            occluders: [],
        };
    }

    function arrowVisible(a) {
        return a && a.len > 1e-5 && (a.dir[0] * a.dir[0] + a.dir[1] * a.dir[1] + a.dir[2] * a.dir[2]) > 1e-10;
    }
    function arrowTip(a) { return add3(a.origin, scale3(a.dir, a.len)); }
    function arrowLabels(arrows) {
        return arrows.filter(arrowVisible).map(a => ({
            key: a.key,
            text: a.text,
            color: a.color,
            world: arrowTip(a),
            prefWorld: a.dir,
        }));
    }
    function arrowSegments(arrows) {
        return arrows.filter(arrowVisible).map(a => ({ a: a.origin, b: arrowTip(a) }));
    }

    // ---- B、C 是 2D 側視圖：x 向右、y 向上（z 固定 0，正交投影忽略） ----
    function isPlanar(mode) {
        return mode === 'banked' || mode === 'bridge';
    }

    /** kit 的 3D 方向 → B 的 2D 側視方向：向內側（圓心）= +x、上 = +y。 */
    function bankedDir2(dirObj) {
        const a = toArr3(dirObj);
        return unit3([-a[2], a[1], 0]);
    }

    /**
     * 模式 B 的 2D 側視幾何（火車轉彎的截面圖）：
     *   x 向右＝向內側（圓心方向）、y 向上；
     *   軌道是傾斜 θ 的截面，外側（左）高、內側（右）低；
     *   車廂坐在軌道面上；水平虛線與 θ 弧標出傾角。
     */
    function bankedPlanar(st) {
        const th = st.theta;
        const c = Math.cos(th), s = Math.sin(th);
        const t = { x: c, y: -s };          // 沿軌道面向內側（下坡）
        const n = { x: s, y: c };           // 垂直軌道面（支持力方向）
        const half = 0.46, slab = 0.10;
        const outer = { x: -half * c, y: half * s };
        const inner = { x: half * c, y: -half * s };
        const outerBot = { x: outer.x - n.x * slab, y: outer.y - n.y * slab };
        const innerBot = { x: inner.x - n.x * slab, y: inner.y - n.y * slab };
        const yGround = innerBot.y - 0.05;
        const at = (l, h) => ({ x: t.x * l + n.x * h, y: t.y * l + n.y * h });
        return {
            theta: th, normal: n, tangent: t,
            slab: [outer, inner, innerBot, outerBot],
            surface: [outer, inner],
            embankment: [outerBot, innerBot, { x: inner.x + 0.16, y: yGround }, { x: outer.x - 0.16, y: yGround }],
            ground: [{ x: outer.x - 0.62, y: yGround }, { x: inner.x + 0.78, y: yGround }],
            carBody: [at(-0.27, 0.04), at(0.27, 0.04), at(0.27, 0.36), at(-0.27, 0.36)],
            carCabin: [at(-0.18, 0.36), at(0.18, 0.36), at(0.18, 0.54), at(-0.18, 0.54)],
            carWindow: [at(-0.12, 0.40), at(0.12, 0.40), at(0.12, 0.50), at(-0.12, 0.50)],
            arc: { radius: 0.46, label: { x: Math.cos(th / 2) * 0.68, y: -Math.sin(th / 2) * 0.68 } },
            horizontal: [{ x: 0, y: 0 }, { x: 0.55, y: 0 }],
        };
    }

    /** 車身（車體＋車頂）在 2D 側視圖裡的軸對齊外框，標籤避碰用。 */
    function bankedCarBox(theta) {
        const c = Math.cos(theta), s = Math.sin(theta);
        const t = { x: c, y: -s }, n = { x: s, y: c };
        let min = [Infinity, Infinity, 0];
        let max = [-Infinity, -Infinity, 0];
        for (const l of [-0.27, 0.27]) {
            for (const h of [0.04, 0.54]) {
                const px = t.x * l + n.x * h;
                const py = t.y * l + n.y * h;
                min[0] = Math.min(min[0], px); max[0] = Math.max(max[0], px);
                min[1] = Math.min(min[1], py); max[1] = Math.max(max[1], py);
            }
        }
        return { key: 'car', min: min, max: max };
    }

    /**
     * 模式 B：2D 側視力圖。所有箭頭從車身（重心 C）出發；F₀ 與 ΔF 沿 y
     * 各錯開 0.14 世界單位，v > v₀ 時兩支同向水平箭才不會疊成一條。
     * 整幀共用 mg = 1 世界的比例尺；只有 ΔF 過小／過大時才夾住並標 ×倍率。
     */
    function bankedScene(st) {
        const lens = bankedArrowLengths(st);
        const g = K.bankedGeometry(st);
        const c = Math.cos(st.theta), s = Math.sin(st.theta);
        const C = { x: 0.26 * s, y: 0.26 * c };
        const O = {
            N: [C.x, C.y, 0],
            mg: [C.x, C.y, 0],
            F0: [C.x, C.y - 0.14, 0],
            side: [C.x, C.y + 0.14, 0],
        };
        const mk = (key, origin, dirObj, len, baseText, hex, css) => {
            const mult = lens.mult[key];
            const suffix = multText(mult);
            const a = {
                key: key,
                origin: origin.slice(),
                dir: bankedDir2(dirObj),
                len: len,
                text: baseText + suffix,
                baseText: baseText,
                mult: mult,
                colorHex: hex,
                color: css,
            };
            if (key === 'side' && st.side === 'none') a.len = 0;
            return a;
        };
        const arrows = [
            mk('N', O.N, g.normalDir, lens.N, 'N', COLORS.arrowT, COLORS.normal),
            mk('mg', O.mg, g.weightDir, lens.mg, 'mg', COLORS.arrowG, COLORS.gravity),
            mk('F0', O.F0, g.idealNetDir, lens.F0, 'F₀', COLORS.arrowNet, COLORS.net),
            mk('side', O.side, g.sideDir, lens.side, 'ΔF', COLORS.arrowLat, COLORS.lateral),
        ];
        const labels = arrowLabels(arrows);
        const shape = bankedPlanar(st);
        labels.push({
            key: 'center',
            text: '→ 圓心',
            color: COLORS.center,
            world: [shape.ground[1].x - 0.35, shape.ground[0].y + 0.02, 0],
            prefWorld: [0, -1, 0],
        });
        return {
            mode: 'banked',
            state: st,
            Rv: bankedRvis(st.R),
            lens: lens,
            arrows: arrows,
            labels: labels,
            segments: arrowSegments(arrows),
            occluders: [bankedCarBox(st.theta)],
            car: { theta: st.theta },
        };
    }

    /** 模式 C 的車身外框（2D 側視：飛離時 tilt 負值＝車頭微抬，rot = −tilt）。 */
    function bridgeCarBox(lift, tilt) {
        const rot = -tilt;
        const c = Math.cos(rot), s = Math.sin(rot);
        let min = [Infinity, Infinity, 0];
        let max = [-Infinity, -Infinity, 0];
        for (const x of [-0.44, 0.44]) {
            for (const y of [0.10, 0.54]) {
                const px = x * c - y * s;
                const py = x * s + y * c + lift;
                min[0] = Math.min(min[0], px); max[0] = Math.max(max[0], px);
                min[1] = Math.min(min[1], py); max[1] = Math.max(max[1], py);
            }
        }
        return { key: 'car', min: min, max: max };
    }

    /** 模式 C 的 2D 側視車身（飛離時 lift 0.36、車頭微抬）。 */
    function bridgeCarPlanar(st) {
        const leave = st.kind === 'leave';
        const lift = leave ? 0.36 : 0;
        const tilt = leave ? -0.10 : 0;
        const rot = -tilt;
        const c = Math.cos(rot), s = Math.sin(rot);
        const P = (x, y) => ({ x: x * c - y * s, y: x * s + y * c + lift });
        return {
            lift: lift, tilt: tilt, rot: rot,
            body: [P(-0.44, 0.10), P(0.44, 0.10), P(0.44, 0.37), P(-0.44, 0.37)],
            cabin: [P(-0.28, 0.37), P(0.18, 0.37), P(0.07, 0.54), P(-0.22, 0.54)],
            window: [P(-0.23, 0.40), P(0.10, 0.40), P(0.045, 0.51), P(-0.19, 0.51)],
            wheels: [P(-0.27, 0.105), P(0.27, 0.105)],
            wheelR: 0.105,
        };
    }

    /** 模式 C 的 2D 側視幾何：拱橋／凹橋的橋面帶（上緣、下緣）與車身。 */
    function bridgePlanar(st) {
        const Rv = bridgeRvis(st.R);
        const convex = st.shape === 'convex';
        const arcHalf = 0.62, segs = 48, thick = 0.16;
        const top = [], bot = [];
        for (let i = 0; i <= segs; i++) {
            const d = -arcHalf + (2 * arcHalf) * (i / segs);
            const sin = Math.sin(d), cos = Math.cos(d);
            const px = Rv * sin;
            const py = convex ? -Rv * (1 - cos) : Rv * (1 - cos);
            const nx = convex ? sin : -sin;
            const ny = cos;
            top.push({ x: px, y: py });
            bot.push({ x: px - nx * thick, y: py - ny * thick });
        }
        return { Rv: Rv, convex: convex, top: top, bot: bot, car: bridgeCarPlanar(st) };
    }

    /** B、C 的內容邊界（圖形＋箭頭＋標籤錨點），決定固定側視相機的置中與縮放。 */
    function planarBounds(mode, st) {
        const scn = sceneFromState(mode, st, 0);
        const pts = [];
        for (const a of scn.arrows) {
            if (!arrowVisible(a)) continue;
            pts.push(a.origin, arrowTip(a));
        }
        for (const l of scn.labels) pts.push(l.world);
        if (mode === 'banked') {
            const p = bankedPlanar(st);
            const all = p.slab.concat(p.surface, p.embankment, p.ground, p.horizontal,
                p.carBody, p.carCabin, p.carWindow, [p.arc.label]);
            for (const q of all) pts.push([q.x, q.y, 0]);
        } else {
            const p = bridgePlanar(st);
            for (const q of p.top.concat(p.bot)) pts.push([q.x, q.y, 0]);
            const car = p.car;
            for (const arr of [car.body, car.cabin, car.window, car.wheels]) {
                for (const q of arr) pts.push([q.x, q.y, 0]);
            }
            for (const w of car.wheels) {
                pts.push([w.x - car.wheelR, w.y - car.wheelR, 0],
                    [w.x + car.wheelR, w.y + car.wheelR, 0]);
            }
        }
        let xMin = Infinity, yMin = Infinity, xMax = -Infinity, yMax = -Infinity;
        for (const p of pts) {
            xMin = Math.min(xMin, p[0]); xMax = Math.max(xMax, p[0]);
            yMin = Math.min(yMin, p[1]); yMax = Math.max(yMax, p[1]);
        }
        return { xMin: xMin, yMin: yMin, xMax: xMax, yMax: yMax };
    }

    function bridgeScene(st) {
        const lens = bridgeArrowLengths(st);
        const g = K.bridgeGeometry(st);
        const leave = st.kind === 'leave';
        const lift = leave ? 0.36 : 0;
        const tilt = leave ? -0.10 : 0;
        const origin = [1.0, 0.55 + lift, 0.25];
        const vOrigin = [1.0, 0.78 + lift, 0.25];
        const mk = (key, o, dirObj, len, text, hex, css) => ({
            key: key,
            origin: o.slice(),
            dir: unit3(toArr3(dirObj)),
            len: len,
            text: text,
            colorHex: hex,
            color: css,
        });
        const arrows = [
            mk('N', origin, g.normalDir, lens.N, 'N', COLORS.arrowT, COLORS.normal),
            mk('mg', origin, g.weightDir, lens.mg, 'mg', COLORS.arrowG, COLORS.gravity),
            mk('v', vOrigin, g.velocityDir, lens.v, 'v', COLORS.arrowV, COLORS.velocity),
        ];
        const labels = arrowLabels(arrows);
        if (lens.N <= 1e-5) {
            labels.push({
                key: 'N',
                text: 'N = 0',
                color: COLORS.normal,
                world: [1.0, 0.95 + lift, 0.25],
                prefWorld: [0, 1, 0],
            });
        }
        return {
            mode: 'bridge',
            state: st,
            Rv: bridgeRvis(st.R),
            lens: lens,
            arrows: arrows,
            labels: labels,
            segments: arrowSegments(arrows),
            occluders: [bridgeCarBox(lift, tilt)],
            car: { lift: lift, tilt: tilt },
        };
    }

    function verticalScene(st, phase) {
        const Rv = verticalRvis(st.R);
        const phi = Number.isFinite(phase) ? phase : 0;
        const geom = K.verticalGeometry(st, phi);
        const scl = Rv / st.R;
        const pos = [geom.pos.x * scl, geom.pos.y * scl, 0];
        const lens = verticalArrowLengths(st);
        const sc = lens.scale;
        const speed = st.complete ? geom.speed : st.vb;
        const vLen = speed > 0
            ? VERTICAL_V_MAX_LEN * clamp(speed / K.LIMITS.vertical.vb.max, 0, 1)
            : 0;
        const phiN = ((phi % TWO_PI) + TWO_PI) % TWO_PI;
        const nearTop = st.complete && Math.abs(phiN - Math.PI) < 0.08;
        const nearBottom = phiN < 0.08 || Math.abs(phiN - TWO_PI) < 0.08;
        const curT = Math.max(0, geom.tension) * sc;
        const curMg = st.mg * sc;
        const mk = (key, origin, dirObj, len, text, hex, css) => ({
            key: key,
            origin: origin.slice(),
            dir: unit3(toArr3(dirObj)),
            len: len,
            text: text,
            colorHex: hex,
            color: css,
        });
        const cDirArr = unit3(toArr3(geom.centerDir));
        const gDirArr = unit3(toArr3(geom.weightDir));
        // 最高點附近 T 與 mg 同向；mg 起點稍微錯開，兩支箭與標籤才不會疊成一條。
        const overlap = Math.max(0, dot3(cDirArr, gDirArr));
        const mgOrigin = [pos[0] + 0.30 * overlap, pos[1], pos[2]];
        const arrows = [
            mk('curT', pos, geom.centerDir, curT, nearTop ? 'T_t' : nearBottom ? 'T_b' : 'T',
                COLORS.arrowT, COLORS.tension),
            mk('curMg', mgOrigin, geom.weightDir, curMg, 'mg', COLORS.arrowG, COLORS.gravity),
            mk('curV', pos, geom.tangent, vLen, 'v', COLORS.arrowV, COLORS.velocity),
        ];
        const labels = arrowLabels(arrows);
        if (st.kind === 'slack' && st.slackAngle != null) {
            const ps = st.slackAngle;
            labels.push({
                key: 'Ttop',
                text: 'T = 0',
                color: COLORS.tension,
                world: [Rv * Math.sin(ps) + 0.18, -Rv * Math.cos(ps), 0],
                prefWorld: [Math.cos(ps), Math.sin(ps), 0],
            });
        }
        return {
            mode: 'vertical',
            state: st,
            Rv: Rv,
            pos: pos,
            lens: lens,
            arrows: arrows,
            labels: labels,
            segments: arrowSegments(arrows),
            occluders: [],
            nearTop: nearTop,
        };
    }

    function sceneFromState(mode, st, phase) {
        if (!st) return null;
        if (mode === 'conical') return conicalScene(st, phase);
        if (mode === 'banked') return bankedScene(st);
        if (mode === 'bridge') return bridgeScene(st);
        if (mode === 'vertical') return verticalScene(st, phase);
        return null;
    }

    function sceneFor(mode, raw, phase) {
        return sceneFromState(mode, stateFor(mode, raw), phase);
    }

    // ---- 純幾何相機（與 three.js PerspectiveCamera 同一組參數） ----
    function cameraFromSpec(spec, w, h) {
        const width = Math.max(1, Number(w) || 1);
        const height = Math.max(1, Number(h) || 1);
        const aspect = width / height;
        if (spec.ortho) {
            // 2D 側視圖：沿 -z 看的正交相機，x 向右、y 向上；z 不影響投影。
            const halfW = Math.max(1e-6, Number(spec.halfW) || 1);
            const target = [spec.target[0], spec.target[1], 0];
            return {
                w: width, h: height, aspect: aspect, ortho: true,
                fov: 0, tan: 0, yaw: 0, pitch: 0, dist: 10,
                target: target, pos: [target[0], target[1], 10], dir: [0, 0, 1],
                forward: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0],
                halfW: halfW, halfH: halfW / aspect,
            };
        }
        const fov = spec.fov;
        const tan = Math.tan((fov * DEG) / 2);
        const yaw = spec.yaw, pitch = spec.pitch, dist = spec.dist;
        const target = [spec.target[0], spec.target[1], spec.target[2]];
        const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
        const dir = [
            Math.sin(yaw) * cosP,
            sinP,
            Math.cos(yaw) * cosP,
        ];
        const pos = add3(target, scale3(dir, dist));
        const forward = scale3(dir, -1);
        const right = unit3(cross3(forward, [0, 1, 0]));
        const up = cross3(right, forward);
        return {
            w: width, h: height, aspect: aspect,
            fov: fov, tan: tan, yaw: yaw, pitch: pitch, dist: dist,
            target: target, pos: pos, dir: dir,
            forward: forward, right: right, up: up,
            halfW: spec.halfW == null ? null : spec.halfW,
        };
    }

    function cameraSpecFor(mode, st, w, h) {
        const vs = viewSpecFor(mode, st);
        if (vs.ortho) {
            const width = Math.max(1, Number(w) || 1);
            const height = Math.max(1, Number(h) || 1);
            const aspect = width / height;
            const halfW = Math.max(vs.halfW, (vs.halfH == null ? vs.halfW : vs.halfH) * aspect);
            return cameraFromSpec({ ortho: true, halfW: halfW, target: vs.target }, w, h);
        }
        const fit = fitView(w, h, vs.halfW);
        return cameraFromSpec({
            yaw: vs.yaw, pitch: vs.pitch, dist: fit.dist,
            target: vs.target, fov: fit.fov, halfW: vs.halfW,
        }, w, h);
    }

    function projectPoint(cam, p) {
        if (cam.ortho) {
            const dx = p[0] - cam.target[0];
            const dy = p[1] - cam.target[1];
            const ndcX = dx / cam.halfW;
            const ndcY = dy / cam.halfH;
            return {
                x: (ndcX * 0.5 + 0.5) * cam.w,
                y: (1 - (ndcY * 0.5 + 0.5)) * cam.h,
                depth: 10 - (p[2] || 0),
                ndcX: ndcX, ndcY: ndcY, visible: true,
            };
        }
        const rel = sub3(p, cam.pos);
        const dx = dot3(rel, cam.right);
        const dy = dot3(rel, cam.up);
        const dz = dot3(rel, cam.forward);
        const front = dz > 1e-6;
        const ndcX = front ? dx / (dz * cam.tan * cam.aspect) : 0;
        const ndcY = front ? dy / (dz * cam.tan) : 0;
        return {
            x: (ndcX * 0.5 + 0.5) * cam.w,
            y: (1 - (ndcY * 0.5 + 0.5)) * cam.h,
            depth: dz,
            ndcX: ndcX,
            ndcY: ndcY,
            visible: front,
        };
    }

    function projectSceneWith(mode, st, scn, cam) {
        const arrows = [];
        for (const a of scn.arrows) {
            if (!arrowVisible(a)) continue;
            const o = projectPoint(cam, a.origin);
            const t = projectPoint(cam, arrowTip(a));
            arrows.push({
                key: a.key,
                text: a.text,
                color: a.color,
                origin: { x: o.x, y: o.y, depths: o.depth },
                tip: { x: t.x, y: t.y, depth: t.depth },
                lengthWorld: a.len,
                lengthPx: Math.hypot(t.x - o.x, t.y - o.y),
                visible: o.visible && t.visible,
                dir: a.dir.slice(),
                mult: a.mult == null ? 1 : a.mult,
            });
        }
        const labels = [];
        for (const l of scn.labels) {
            const a = projectPoint(cam, l.world);
            if (!a.visible) continue;
            const p2 = projectPoint(cam, add3(l.world, scale3(unit3(l.prefWorld), 0.35)));
            let dx = p2.x - a.x, dy = p2.y - a.y;
            const len = Math.hypot(dx, dy);
            if (len > 1e-4) { dx /= len; dy /= len; }
            else { dx = 0; dy = -1; }
            labels.push({
                key: l.key,
                text: l.text,
                color: l.color,
                anchor: { x: a.x, y: a.y },
                pref: { x: dx, y: dy },
                world: l.world.slice(),
            });
        }
        const segments = [];
        for (const s of scn.segments) {
            const a = projectPoint(cam, s.a);
            const b = projectPoint(cam, s.b);
            if (a.visible && b.visible) {
                segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
            }
        }
        const occluders = [];
        for (const box of (scn.occluders || [])) {
            let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
            let ok = true;
            for (const x of [box.min[0], box.max[0]]) {
                for (const y of [box.min[1], box.max[1]]) {
                    for (const z of [box.min[2], box.max[2]]) {
                        const p = projectPoint(cam, [x, y, z]);
                        if (!p.visible) ok = false;
                        left = Math.min(left, p.x);
                        right = Math.max(right, p.x);
                        top = Math.min(top, p.y);
                        bottom = Math.max(bottom, p.y);
                    }
                }
            }
            if (ok) {
                occluders.push({
                    key: box.key,
                    left: left, top: top, right: right, bottom: bottom,
                    w: right - left, h: bottom - top,
                });
            }
        }
        return {
            mode: mode,
            state: st,
            scene: scn,
            camera: cam,
            arrows: arrows,
            labels: labels,
            segments: segments,
            occluders: occluders,
            legendLines: legendLines(mode, st),
        };
    }

    function projectScene(mode, raw, phase, w, h) {
        const st = stateFor(mode, raw);
        if (!st) return null;
        const scn = sceneFromState(mode, st, phase);
        const cam = cameraSpecFor(mode, st, w, h);
        return projectSceneWith(mode, st, scn, cam);
    }

    function legendBoxFor(lines, w) {
        const fontPx = 11;
        let lw = 0;
        for (const line of lines) lw = Math.max(lw, estimateTextWidth(line, fontPx));
        lw = Math.min(w - 20, lw + 22);
        const lh = lines.length * 16 + 12;
        return { x: 10, y: 10, w: lw, h: lh };
    }

    function overlayLayout(mode, raw, phase, w, h, cameraOverride) {
        const st = stateFor(mode, raw);
        if (!st) return null;
        const scn = sceneFromState(mode, st, phase);
        const cam = cameraOverride
            ? cameraFromSpec(cameraOverride, w, h)
            : cameraSpecFor(mode, st, w, h);
        const proj = projectSceneWith(mode, st, scn, cam);
        const legendBox = legendBoxFor(proj.legendLines, w);
        const items = proj.labels.map(l => {
            const sz = estimateLabelSize(l.text, 12);
            return {
                key: l.key, text: l.text, color: l.color,
                x: l.anchor.x, y: l.anchor.y,
                w: sz.w, h: sz.h, pref: l.pref,
            };
        });
        const placed = placeLabels(items, { w: w, h: h }, [legendBox].concat(proj.occluders || []), proj.segments);
        return {
            mode: mode,
            state: st,
            scene: scn,
            camera: cam,
            arrows: proj.arrows,
            labels: proj.labels,
            segments: proj.segments,
            occluders: proj.occluders,
            legendLines: proj.legendLines,
            legendBox: legendBox,
            placed: placed,
        };
    }

    /** 箭頭線段取樣點落在車身 bbox 的比例（0 = 完全不被遮；1 = 全被遮）。 */
    function arrowOcclusion(proj, key, samples) {
        const n = samples == null ? 20 : samples;
        const a = proj.arrows.find(x => x.key === key);
        if (!a || !a.visible) return 1;
        let inside = 0;
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            const x = a.origin.x + (a.tip.x - a.origin.x) * t;
            const y = a.origin.y + (a.tip.y - a.origin.y) * t;
            const hit = proj.occluders.some(o =>
                x >= o.left && x <= o.right && y >= o.top && y <= o.bottom);
            if (hit) inside++;
        }
        return inside / (n + 1);
    }

    function arrowInFrame(proj, key, margin) {
        const a = proj.arrows.find(x => x.key === key);
        if (!a) return null;
        const m = margin == null ? 0 : margin;
        return a.origin.x >= m && a.origin.x <= proj.camera.w - m
            && a.origin.y >= m && a.origin.y <= proj.camera.h - m
            && a.tip.x >= m && a.tip.x <= proj.camera.w - m
            && a.tip.y >= m && a.tip.y <= proj.camera.h - m;
    }

    /** 只把 query 的數值參數套到當前模式（其他模式維持預設）。 */
    function parseQueryParams(mode, search) {
        const qs = new URLSearchParams(search || '');
        const out = {};
        for (const mm of MODES) out[mm] = defaultRaw(mm);
        out.bridge.shape = 'convex';
        const m = qs.get('mode');
        const active = MODES.indexOf(m) >= 0 ? m : mode;
        if (active === 'bridge'
            && (qs.get('shape') === 'concave' || qs.get('shape') === 'convex')) {
            out.bridge.shape = qs.get('shape');
        }
        for (const key of CONTROL_SPEC[active]) {
            const meta = SLIDER_META[active][key];
            if (meta && meta.options) continue;
            const raw = qs.get(key);
            if (raw == null) continue;
            const v = parseFloat(raw);
            if (!Number.isFinite(v)) continue;
            out[active][key] = snapToLimit(v, K.LIMITS[active][key]);
        }
        return { mode: active, params: out };
    }

    const API = {
        MODES: MODES,
        MODE_LABELS: MODE_LABELS,
        FORMULAS: FORMULAS,
        FORMULA_FALLBACK: FORMULA_FALLBACK,
        CONTROL_SPEC: CONTROL_SPEC,
        CARD_SPEC: CARD_SPEC,
        DEMO: DEMO,
        clamp: clamp,
        snapToLimit: snapToLimit,
        defaultRaw: defaultRaw,
        stateFor: stateFor,
        sweepValue: sweepValue,
        statusTone: statusTone,
        cardValues: cardValues,
        panelSpec: panelSpec,
        bankedRvis: bankedRvis,
        bankedHalfWFor: bankedHalfWFor,
        bankedSideMinLen: bankedSideMinLen,
        bridgeRvis: bridgeRvis,
        verticalRvis: verticalRvis,
        conicalLvis: conicalLvis,
        conicalArrowLengths: conicalArrowLengths,
        bankedArrowLengths: bankedArrowLengths,
        bridgeArrowLengths: bridgeArrowLengths,
        verticalArrowLengths: verticalArrowLengths,
        viewSpecFor: viewSpecFor,
        fitView: fitView,
        estimateTextWidth: estimateTextWidth,
        estimateLabelSize: estimateLabelSize,
        placeLabels: placeLabels,
        multText: multText,
        legendLines: legendLines,
        CONST: {
            CONICAL_FORCE_DENOM: CONICAL_FORCE_DENOM,
            CONICAL_MAX_LEN: CONICAL_MAX_LEN,
            BRIDGE_MAX_FORCE_LEN: BRIDGE_MAX_FORCE_LEN,
            BRIDGE_V_MAX_LEN: BRIDGE_V_MAX_LEN,
            VERTICAL_MAX_FORCE_LEN: VERTICAL_MAX_FORCE_LEN,
            VERTICAL_V_MAX_LEN: VERTICAL_V_MAX_LEN,
            BANKED_MG_LEN: BANKED_MG_LEN,
            BANKED_MAX_FORCE_LEN: BANKED_MAX_FORCE_LEN,
            BANKED_SIDE_MAX_LEN: BANKED_SIDE_MAX_LEN,
            BANKED_MIN_FORCE_LEN: BANKED_MIN_FORCE_LEN,
        },
        conicalScene: conicalScene,
        isPlanar: isPlanar,
        bankedPlanar: bankedPlanar,
        bridgePlanar: bridgePlanar,
        bridgeCarPlanar: bridgeCarPlanar,
        planarBounds: planarBounds,
        bankedScene: bankedScene,
        bridgeScene: bridgeScene,
        verticalScene: verticalScene,
        sceneFromState: sceneFromState,
        sceneFor: sceneFor,
        cameraFromSpec: cameraFromSpec,
        cameraSpecFor: cameraSpecFor,
        projectPoint: projectPoint,
        projectScene: projectScene,
        overlayLayout: overlayLayout,
        arrowOcclusion: arrowOcclusion,
        arrowInFrame: arrowInFrame,
        parseQueryParams: parseQueryParams,
    };

    if (typeof window !== 'undefined') {
        window.CircularMotionPage = API;
        window.__page = API;
    }
    if (typeof document === 'undefined') return API;

    // ======================================================================
    // 瀏覽器：DOM、three.js、OrbitControls、overlay 標籤
    // ======================================================================
    const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
    const $ = (id) => document.getElementById(id);

    let mode = 'conical';
    let vals = {
        conical: defaultRaw('conical'),
        banked: defaultRaw('banked'),
        bridge: defaultRaw('bridge'),
        vertical: defaultRaw('vertical'),
    };
    vals.bridge.shape = 'convex';

    let running = false;
    let simTime = 0;
    let lastTs = 0;
    let pendingTicks = 0;
    let phase = { conical: 0.25, vertical: 0 };
    let verticalDir = 1;
    let userTouched = false;

    let THREE = null;
    let OrbitControls = null;
    let renderer = null;
    let scene = null;
    let camera = null;
    let controls = null;
    let groups = {};
    let refs = {};
    let staticKeys = {};
    let overlay = null;
    let overlayCtx = null;
    let overlaySize = { w: 1, h: 1, dpr: 1 };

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
            .cm-card-wide { grid-column: 1 / -1; }
            .cm-card-text .card-num { font-size: 0.92rem !important; line-height: 1.35 !important; white-space: normal; font-family: "Inter", "Noto Sans TC", sans-serif !important; }
            .cm-card-note { font-size: 0.7rem; font-weight: 600; color: #64748b; margin-top: 2px; }
            .cm-overlay { position: absolute; pointer-events: none; z-index: 2; }
            .cm-mode-select { width: 100%; padding: 9px 12px; font-size: 0.9rem; font-weight: 700; border: 1px solid rgba(148, 163, 184, 0.28); border-radius: 11px; background: #0b1220; color: #e2e8f0; cursor: pointer; }
            .cm-slider-select { width: 100%; padding: 9px 12px; font-size: 0.9rem; font-weight: 700; border: 1px solid rgba(148, 163, 184, 0.28); border-radius: 11px; background: #0b1220; color: #e2e8f0; cursor: pointer; }
            .cm-val { font-family: ui-monospace, monospace; font-weight: 800; color: #38bdf8; }
            .cm-snap { width: 100%; margin-top: 6px; padding: 8px 10px; border-radius: 8px; border: 1px dashed #99aaa0; background: #fff; color: #1e5aa8; font: 700 0.82rem "Noto Sans TC", sans-serif; cursor: pointer; }
            .cm-snap:hover { background: #eef4fb; }
            #dataCardsGrid { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 9px !important; }
            #dataCardsGrid .data-card { padding: 11px 12px 12px !important; }
        `;
        document.head.appendChild(st);
    }

    function sliderEl(modeId, key) {
        return $(modeId + '-' + key + 'Slider');
    }
    function selectEl(modeId, key) {
        return $(modeId + '-' + key + 'Select');
    }

    function mathLabel(text) {
        const s = String(text == null ? '' : text);
        if (typeof katex === 'undefined' || !katex.renderToString) return s;
        return s.split(/(\$[^$]+\$)/g).map(part => {
            if (part.length > 2 && part.charAt(0) === '$' && part.charAt(part.length - 1) === '$') {
                try {
                    return katex.renderToString(part.slice(1, -1), { throwOnError: false });
                } catch (e) {
                    return part;
                }
            }
            return part.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        }).join('');
    }

    function buildPanel() {
        const panel = $('controlPanel');
        if (!panel) return;
        const spec = panelSpec();
        let html = `<div class="control-box">
            <label><span>模式</span></label>
            <select id="cmModeSelect" class="cm-mode-select">
                ${spec.modeSelect.map(o => `<option value="${o.v}">${o.t}</option>`).join('')}
            </select>
        </div>`;
        for (const m of MODES) {
            html += `<div class="cm-mode-group cm-hidden" data-mode="${m}">`;
            for (const c of spec.groups[m]) {
                if (c.kind === 'select') {
                    html += `<div class="control-box" data-control="${c.key}">
                        <label><span>${mathLabel(c.label)}</span></label>
                        <select id="${c.id}Select" class="cm-slider-select" data-mode="${m}" data-key="${c.key}">
                            ${c.options.map(o => `<option value="${o.v}"${o.v === c.def ? ' selected' : ''}>${o.t}</option>`).join('')}
                        </select>
                    </div>`;
                } else {
                    html += `<div class="control-box" data-control="${c.key}">
                        <label>
                            <span>${mathLabel(c.label)}</span>
                            <span><span id="${c.id}Val" class="cm-val">${Number(c.def).toFixed(c.dec)}</span> ${c.unit}</span>
                        </label>
                        <input type="range" id="${c.id}Slider" data-mode="${m}" data-key="${c.key}"
                            min="${c.min}" max="${c.max}" step="${c.step}" value="${c.def}">
                    </div>`;
                    if (m === 'banked' && c.key === 'v') {
                        html += `<button type="button" id="cmSnapV0" class="cm-snap">設 $v = v_0$（讓 ΔF = 0）</button>`;
                    }
                }
            }
            html += '</div>';
        }
        html += `<div class="cm-formula" id="cmFormula"></div>`;
        html += `<div class="control-box cm-buttons">
            <button id="cmStart" aria-pressed="false">開始</button>
            <button id="cmReset" class="cm-btn-secondary">重設</button>
        </div>`;
        panel.innerHTML = html;
        const msel = $('cmModeSelect');
        if (msel) msel.value = mode;
    }

    function buildCards() {
        const grid = $('dataCardsGrid');
        if (!grid) return;
        let html = '';
        for (const m of MODES) {
            for (const card of CARD_SPEC[m]) {
                const cls = ['data-card'];
                if (card.highlight) cls.push('highlight');
                if (card.wide) cls.push('cm-card-wide');
                if (card.text) cls.push('cm-card-text');
                cls.push('cm-hidden');
                html += `<div class="${cls.join(' ')}" data-mode="${m}" data-card-id="${card.id}">
                    <span class="card-label">${mathLabel(card.label)}</span>
                    <div class="card-num-wrapper">
                        <span class="card-num" id="card-${m}-${card.id}">0</span>
                        <span class="card-unit" id="card-${m}-${card.id}-unit">${card.unit}</span>
                    </div>
                    <div class="cm-card-note cm-hidden" id="card-${m}-${card.id}-note"></div>
                </div>`;
            }
        }
        grid.innerHTML = html;
    }

    function syncControlValue(m, key, value) {
        const meta = SLIDER_META[m][key];
        const lim = K.LIMITS[m][key];
        if (meta && meta.options) {
            const sel = selectEl(m, key);
            if (sel) sel.value = value;
            return;
        }
        const el = sliderEl(m, key);
        if (el) el.value = String(value);
        if (el && typeof window !== 'undefined' && window.LabShell && window.LabShell.syncRange) {
            window.LabShell.syncRange(el);
        }
        const lab = $(m + '-' + key + 'Val');
        if (lab) lab.textContent = Number(value).toFixed(meta ? meta.dec : 2);
    }

    function syncAllControls() {
        for (const m of MODES) {
            for (const key of CONTROL_SPEC[m]) {
                syncControlValue(m, key, vals[m][key]);
            }
        }
    }

    function setFormula(m) {
        const box = $('cmFormula');
        if (!box) return;
        const concave = m === 'bridge' && vals.bridge && vals.bridge.shape === 'concave';
        const lines = concave ? FORMULAS_CONCAVE.bridge : (FORMULAS[m] || []);
        const fallback = concave ? FORMULA_FALLBACK.bridgeConcave : (FORMULA_FALLBACK[m] || '');
        let inner = '<div class="cm-formula-title">核心關係</div>';
        if (typeof katex !== 'undefined' && katex.renderToString) {
            for (const line of lines) {
                inner += `<div class="cm-formula-line">${katex.renderToString(line, { throwOnError: false, displayMode: true })}</div>`;
            }
        } else {
            inner += `<div style="font-weight:700;font-size:0.85rem;">${fallback}</div>`;
        }
        box.innerHTML = inner;
    }

    function setVisibility() {
        document.querySelectorAll('.cm-mode-group').forEach(el => {
            el.classList.toggle('cm-hidden', el.dataset.mode !== mode);
        });
        document.querySelectorAll('#dataCardsGrid .data-card').forEach(el => {
            el.classList.toggle('cm-hidden', el.dataset.mode !== mode);
        });
    }

    function updateCards(st) {
        const values = cardValues(mode, vals[mode]);
        for (const card of CARD_SPEC[mode]) {
            const row = values[card.id] || { value: '0' };
            const num = $(`card-${mode}-${card.id}`);
            const note = $(`card-${mode}-${card.id}-note`);
            if (num) {
                num.textContent = row.value;
                num.style.color = row.tone || '';
            }
            if (note) {
                if (row.note) {
                    note.textContent = row.note;
                    note.classList.remove('cm-hidden');
                } else {
                    note.textContent = '';
                    note.classList.add('cm-hidden');
                }
            }
        }
    }

    function readQuery() {
        const qs = new URLSearchParams(location.search);
        const parsed = parseQueryParams(mode, location.search);
        mode = parsed.mode;
        vals = parsed.params;
        const start = qs.get('start');
        if (start === '1' || start === 'true') running = true;
        return qs;
    }

    function homeCamera(keepDirection) {
        if (!camera || !controls || !THREE) return;
        const st = stateFor(mode, vals[mode]);
        const w = overlaySize.w || ($('physicsCanvas') ? $('physicsCanvas').clientWidth : 800);
        const h = overlaySize.h || ($('physicsCanvas') ? $('physicsCanvas').clientHeight : 600);
        const camSpec = cameraSpecFor(mode, st, w, h);
        const cv = $('physicsCanvas');
        if (camSpec.ortho) {
            // B、C 是 2D 側視圖：不需要 three.js 相機，也不能拖曳旋轉
            controls.enabled = false;
            if (cv) cv.style.cursor = 'default';
            return;
        }
        controls.enabled = true;
        if (cv) cv.style.cursor = '';
        camera.aspect = camSpec.aspect;
        camera.fov = camSpec.fov;
        camera.updateProjectionMatrix();
        const tgt = new THREE.Vector3(camSpec.target[0], camSpec.target[1], camSpec.target[2]);
        const dir = new THREE.Vector3(camSpec.dir[0], camSpec.dir[1], camSpec.dir[2]);
        if (keepDirection && userTouched) {
            dir.copy(camera.position).sub(controls.target).normalize();
        }
        camera.position.copy(tgt).addScaledVector(dir, camSpec.dist);
        controls.target.copy(tgt);
        controls.minDistance = Math.max(0.8, camSpec.dist * 0.45);
        controls.maxDistance = Math.max(controls.minDistance + 1, camSpec.dist * 2.2);
        controls.update();
    }

    function applyState(opts) {
        if (!K) return;
        const st = stateFor(mode, vals[mode]);
        if (!st) return;
        syncAllControls();
        updateCards(st);
        if (renderer) {
            if (!userTouched) homeCamera(false);
            updateModeScene(mode, st);
        }
        if (opts && opts.render && renderer) renderNow();
    }

    function syncRunButton() {
        const btn = $('cmStart');
        if (!btn) return;
        btn.textContent = running ? '暫停' : '開始';
        btn.setAttribute('aria-pressed', running ? 'true' : 'false');
        btn.classList.toggle('is-running', running);
    }

    function stopRunning() {
        running = false;
        syncRunButton();
    }

    function setMode(next) {
        if (MODES.indexOf(next) < 0) return;
        stopRunning();
        mode = next;
        phase.conical = 0.25;
        phase.vertical = 0;
        verticalDir = 1;
        userTouched = false;
        const sel = $('cmModeSelect');
        if (sel) sel.value = mode;
        setVisibility();
        setFormula(mode);
        applyState();
        homeCamera(false);
        if (renderer) {
            for (const m of MODES) groups[m].visible = (m === mode);
            renderNow();
        }
    }

    function resetCurrent() {
        stopRunning();
        vals[mode] = defaultRaw(mode);
        if (mode === 'bridge') {
            vals.bridge.shape = 'convex';
        }
        simTime = 0;
        phase.conical = 0.25;
        phase.vertical = 0;
        verticalDir = 1;
        userTouched = false;
        syncAllControls();
        applyState();
        homeCamera(false);
        if (renderer) renderNow();
        syncRunButton();
    }

    function bindEvents() {
        const msel = $('cmModeSelect');
        if (msel) msel.onchange = () => setMode(msel.value);

        document.querySelectorAll('#controlPanel input[type="range"]').forEach(el => {
            el.oninput = () => {
                stopRunning();
                const m = el.dataset.mode, key = el.dataset.key;
                vals[m][key] = parseFloat(el.value);
                const meta = SLIDER_META[m][key];
                const lab = $(m + '-' + key + 'Val');
                if (lab) lab.textContent = Number(el.value).toFixed(meta.dec);
                if (m === 'vertical') { phase.vertical = 0; verticalDir = 1; simTime = 0; }
                applyState();
            };
        });
        document.querySelectorAll('#controlPanel select[data-key]').forEach(el => {
            el.onchange = () => {
                stopRunning();
                const m = el.dataset.mode, key = el.dataset.key;
                vals[m][key] = el.value;
                setFormula(mode);
                applyState();
                homeCamera(false);
                if (renderer) renderNow();
            };
        });

        const snapBtn = $('cmSnapV0');
        if (snapBtn) snapBtn.onclick = () => {
            stopRunning();
            const st = stateFor('banked', vals.banked);
            if (!st) return;
            const next = snapToLimit(st.v0, K.LIMITS.banked.v);
            vals.banked.v = next;
            syncControlValue('banked', 'v', next);
            applyState();
            if (renderer) renderNow();
        };

        const startBtn = $('cmStart');
        const resetBtn = $('cmReset');
        if (startBtn) startBtn.onclick = () => {
            if (running) {
                stopRunning();
            } else {
                running = true;
                syncRunButton();
                if (renderer) renderNow();
            }
        };
        if (resetBtn) resetBtn.onclick = () => resetCurrent();
    }

    // ======================================================================
    // three.js 場景
    // ======================================================================
    function ensureImportMap() {
        if (document.querySelector('script[type="importmap"]')) return;
        const im = document.createElement('script');
        im.type = 'importmap';
        im.textContent = JSON.stringify({
            imports: {
                'three': THREE_CDN,
                'three/addons/': 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/',
            },
        });
        document.head.appendChild(im);
    }

    function vec(x, y, z) { return new THREE.Vector3(x, y, z); }
    function dirVec(o) {
        if (Array.isArray(o)) return new THREE.Vector3(o[0], o[1], o[2]);
        return new THREE.Vector3(o.x, o.y, o.z);
    }

    function setArrow(arrow, origin, dir, length, color) {
        if (!arrow) return;
        if (!(length > 1e-6)) { arrow.visible = false; return; }
        arrow.visible = true;
        arrow.position.copy(origin);
        const d = dir.clone();
        if (d.lengthSq() < 1e-12) d.set(0, 1, 0);
        d.normalize();
        arrow.setDirection(d);
        const head = Math.min(length * 0.28, 0.30);
        arrow.setLength(length, head, head * 0.62);
    }

    function makeArrow(color) {
        return new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1, color);
    }

    function makeLine(points, color, opacity) {
        const geo = new THREE.BufferGeometry().setFromPoints(points);
        const mat = new THREE.LineBasicMaterial({
            color: color, transparent: opacity != null && opacity < 1,
            opacity: opacity == null ? 1 : opacity,
        });
        return new THREE.Line(geo, mat);
    }
    function setLinePoints(line, points) {
        line.geometry.dispose();
        line.geometry = new THREE.BufferGeometry().setFromPoints(points);
    }
    function makeDashed(points, color, dash, gap) {
        const geo = new THREE.BufferGeometry().setFromPoints(points);
        const mat = new THREE.LineDashedMaterial({
            color: color, dashSize: dash || 0.12, gapSize: gap || 0.09,
            transparent: true, opacity: 0.65,
        });
        const l = new THREE.Line(geo, mat);
        l.computeLineDistances();
        return l;
    }
    function setDashedPoints(line, points) {
        line.geometry.dispose();
        line.geometry = new THREE.BufferGeometry().setFromPoints(points);
        line.computeLineDistances();
    }

    function disposeObj(obj) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
            if (obj.material.map) obj.material.map.dispose();
            obj.material.dispose();
        }
        if (obj.children) obj.children.slice().forEach(disposeObj);
    }
    function clearGroup(g) {
        while (g.children.length) {
            const o = g.children[0];
            g.remove(o);
            disposeObj(o);
        }
    }

    let RoomEnvClass = null;

    function initThree(THREEmod, OrbitMod, RoomEnvMod) {
        THREE = THREEmod;
        OrbitControls = OrbitMod.OrbitControls;
        RoomEnvClass = (RoomEnvMod && RoomEnvMod.RoomEnvironment) || null;
        const canvas = $('physicsCanvas');
        if (!canvas) return;

        renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
        if (typeof Stage3D !== 'undefined' && Stage3D.configureRenderer) {
            Stage3D.configureRenderer(THREE, renderer, { alpha: true, exposure: 1.08 });
        } else {
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.setClearColor(COLORS.bg, 1);
        }

        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(30, 1, 0.05, 200);

        // Lab Shell 共用環境光：RoomEnvironment（見 stage3d-kit.js）
        if (typeof Stage3D !== 'undefined' && Stage3D.applyEnvironment && RoomEnvClass) {
            try {
                Stage3D.applyEnvironment(THREE, renderer, scene, RoomEnvClass, { intensity: 0.42 });
            } catch (e) {
                console.warn('[circular-motion] environment skipped', e);
            }
        }
        const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.95);
        scene.add(hemi);
        const dl = new THREE.DirectionalLight(0xffffff, 1.45);
        dl.position.set(4, 8, 6);
        scene.add(dl);
        const dl2 = new THREE.DirectionalLight(0x7dd3fc, 1.0);
        dl2.position.set(-5, 3, -4);
        scene.add(dl2);

        for (const m of MODES) {
            groups[m] = new THREE.Group();
            groups[m].visible = (m === mode);
            scene.add(groups[m]);
        }

        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = false;
        controls.enablePan = false;
        controls.minDistance = 1.0;
        controls.maxDistance = 80;
        controls.minPolarAngle = 0.15;
        controls.maxPolarAngle = Math.PI * 0.82;
        controls.addEventListener('start', () => { userTouched = true; });

        canvas.style.touchAction = 'none';
        canvas.addEventListener('dblclick', () => { userTouched = false; homeCamera(false); renderNow(); });

        buildConicalObjects();
        buildBankedObjects();
        buildBridgeObjects();
        buildVerticalObjects();

        buildOverlay(canvas);
        resize();
        window.addEventListener('resize', resize);
        if (typeof ResizeObserver !== 'undefined') {
            const wrap = canvas.parentElement;
            if (wrap) new ResizeObserver(() => resize()).observe(wrap);
        }

        for (const m of MODES) groups[m].visible = (m === mode);
        applyState();
        homeCamera(false);
        renderNow();
        requestAnimationFrame(loop);
        flushPendingTicks();
    }

    // ---- 模式 A 物件 ----
    function buildConicalObjects() {
        const g = groups.conical;
        const ref = {};
        ref.orbit = makeLine([vec(1, 0, 0), vec(1, 0, 0)], COLORS.orbit, 0.85);
        ref.axis = makeDashed([vec(0, 0, 0), vec(0, -1, 0)], COLORS.axis, 0.12, 0.09);
        ref.string = makeLine([vec(0, 0, 0), vec(0, -1, 0)], COLORS.rope, 0.95);
        ref.pivot = new THREE.Mesh(
            new THREE.SphereGeometry(0.08, 16, 12),
            new THREE.MeshBasicMaterial({ color: 0x16201c })
        );
        ref.bob = new THREE.Mesh(
            new THREE.SphereGeometry(0.13, 20, 14),
            new THREE.MeshStandardMaterial({ color: COLORS.bob, roughness: 0.35, metalness: 0.15 })
        );
        ref.arrows = {
            T: makeArrow(COLORS.arrowT),
            mg: makeArrow(COLORS.arrowG),
            Fc: makeArrow(COLORS.arrowNet),
        };
        g.add(ref.orbit, ref.axis, ref.string, ref.pivot, ref.bob,
            ref.arrows.T, ref.arrows.mg, ref.arrows.Fc);
        refs.conical = ref;
    }

    function updateConical(st) {
        const ref = refs.conical;
        if (!ref) return;
        const sc = 3.0;
        const Lvis = conicalLvis(st.L);
        const rvis = st.r * sc;
        const hvis = st.h * sc;
        const scn = sceneFromState('conical', st, phase.conical);
        const bob = vec(scn.bob[0], scn.bob[1], scn.bob[2]);

        const orbitPts = [];
        for (let i = 0; i <= 72; i++) {
            const a = (i / 72) * TWO_PI;
            orbitPts.push(vec(rvis * Math.cos(a), -hvis, rvis * Math.sin(a)));
        }
        setLinePoints(ref.orbit, orbitPts);
        setDashedPoints(ref.axis, [vec(0, 0.3, 0), vec(0, -hvis - 0.15, 0)]);
        setLinePoints(ref.string, [vec(0, 0, 0), bob]);
        ref.pivot.position.set(0, 0, 0);
        ref.bob.position.copy(bob);
        const bobR = clamp(0.05 * Lvis, 0.075, 0.16);
        ref.bob.scale.setScalar(bobR / 0.13);

        applySceneArrows(ref.arrows, scn);
    }

    /** 頁面唯一的箭頭套用出口：原樣讀純函式場景，不在這裡改方向或長度。 */
    function applySceneArrows(map, scn) {
        for (const a of scn.arrows) {
            const mesh = map[a.key];
            if (!mesh) continue;
            const origin = vec(a.origin[0], a.origin[1], a.origin[2]);
            const dir = dirVec(a.dir);
            setArrow(mesh, origin, dir, a.len, a.colorHex);
        }
    }

    // ---- 模式 B 物件 ----
    function buildBankedObjects() {
        const g = groups.banked;
        const ref = {};
        ref.staticGroup = new THREE.Group();
        ref.train = new THREE.Group();
        const body = new THREE.Mesh(
            new THREE.BoxGeometry(0.86, 0.30, 0.50),
            new THREE.MeshStandardMaterial({ color: COLORS.carBodyHex, roughness: 0.45, metalness: 0.1 })
        );
        body.position.y = 0.25;
        const roof = new THREE.Mesh(
            new THREE.BoxGeometry(0.58, 0.15, 0.40),
            new THREE.MeshStandardMaterial({ color: COLORS.carCabinHex, roughness: 0.45, metalness: 0.1 })
        );
        roof.position.y = 0.49;
        ref.train.add(body, roof);
        ref.arrows = {
            N: makeArrow(COLORS.arrowT),
            mg: makeArrow(COLORS.arrowG),
            F0: makeArrow(COLORS.arrowNet),
            side: makeArrow(COLORS.arrowLat),
        };
        g.add(ref.staticGroup, ref.train, ref.arrows.N, ref.arrows.mg, ref.arrows.F0, ref.arrows.side);
        refs.banked = ref;
    }

    function rebuildBankedTrack(ref, st, Rv) {
        clearGroup(ref.staticGroup);
        const arcHalf = 0.62;
        const segs = 52;
        const w = 0.92;
        const th = st.theta;
        const c = Math.cos(th), s = Math.sin(th);
        const topPos = [], idx = [];
        for (let i = 0; i <= segs; i++) {
            const phi = -arcHalf + (2 * arcHalf) * (i / segs);
            const sp = Math.sin(phi), cp = Math.cos(phi);
            for (const side of [-1, 1]) {
                const off = side * w / 2;
                const radial = Rv + off * c;
                topPos.push(radial * sp, off * s, -Rv + radial * cp);
            }
            if (i < segs) {
                const a = i * 2;
                idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const track = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
            color: 0x475569, roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide,
        }));
        ref.staticGroup.add(track);

        const railL = [], railR = [];
        for (let i = 0; i <= segs; i++) {
            const phi = -arcHalf + (2 * arcHalf) * (i / segs);
            const sp = Math.sin(phi), cp = Math.cos(phi);
            for (const side of [-1, 1]) {
                const off = side * (w / 2) * 0.86;
                const radial = Rv + off * c;
                const p = vec(radial * sp, off * s + 0.035, -Rv + radial * cp);
                (side < 0 ? railL : railR).push(p);
            }
        }
        ref.staticGroup.add(
            makeLine(railL, COLORS.rail, 0.85),
            makeLine(railR, COLORS.rail, 0.85)
        );

        const center = vec(0, 0.05, -Rv);
        const marker = new THREE.Mesh(
            new THREE.SphereGeometry(0.09, 14, 10),
            new THREE.MeshBasicMaterial({ color: COLORS.center })
        );
        marker.position.copy(center);
        ref.staticGroup.add(marker);
        const dashed = makeDashed([vec(0, -0.08, 0), vec(0, -0.08, -Rv)], COLORS.center, 0.12, 0.10);
        ref.staticGroup.add(dashed);
        ref.center = center;
    }

    function updateBanked(st) {
        const ref = refs.banked;
        if (!ref) return;
        const Rv = bankedRvis(st.R);
        const key = st.R.toFixed(2) + '|' + st.thetaDeg.toFixed(1);
        if (staticKeys.banked !== key) {
            rebuildBankedTrack(ref, st, Rv);
            staticKeys.banked = key;
        }
        const scn = sceneFromState('banked', st);
        ref.train.rotation.x = -scn.car.theta;
        ref.train.position.set(0, 0, 0);
        ref.center.set(0, 0.05, -Rv);
        applySceneArrows(ref.arrows, scn);
    }

    // ---- 模式 C 物件 ----
    function buildBridgeObjects() {
        const g = groups.bridge;
        const ref = {};
        ref.staticGroup = new THREE.Group();
        ref.car = new THREE.Group();
        const body = new THREE.Mesh(
            new THREE.BoxGeometry(0.88, 0.26, 0.50),
            new THREE.MeshStandardMaterial({ color: COLORS.carBodyHex, roughness: 0.45, metalness: 0.08 })
        );
        body.position.y = 0.24;
        const cabin = new THREE.Mesh(
            new THREE.BoxGeometry(0.50, 0.19, 0.42),
            new THREE.MeshStandardMaterial({ color: COLORS.carCabinHex, roughness: 0.45, metalness: 0.08 })
        );
        cabin.position.set(-0.04, 0.455, 0);
        const wheelGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.09, 14);
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
        for (const wx of [-0.27, 0.27]) {
            for (const wz of [-0.26, 0.26]) {
                const wh = new THREE.Mesh(wheelGeo, wheelMat);
                wh.rotation.x = Math.PI / 2;
                wh.position.set(wx, 0.10, wz);
                ref.car.add(wh);
            }
        }
        ref.car.add(body, cabin);
        ref.arrows = {
            N: makeArrow(COLORS.arrowT),
            mg: makeArrow(COLORS.arrowG),
            v: makeArrow(COLORS.arrowV),
        };
        g.add(ref.staticGroup, ref.car, ref.arrows.N, ref.arrows.mg, ref.arrows.v);
        refs.bridge = ref;
    }

    function rebuildBridgeTrack(ref, shape, Rv) {
        clearGroup(ref.staticGroup);
        const arcHalf = 0.62;
        const segs = 48;
        const w = 0.95;
        const convex = shape === 'convex';
        const topPos = [], topIdx = [];
        const botPos = [], botIdx = [];
        const edgeL = [], edgeR = [];
        const hw = w / 2;
        for (let i = 0; i <= segs; i++) {
            const d = -arcHalf + (2 * arcHalf) * (i / segs);
            const sin = Math.sin(d), cos = Math.cos(d);
            const px = Rv * sin;
            const py = convex ? -Rv * (1 - cos) : Rv * (1 - cos);
            const nx = convex ? sin : -sin;
            const ny = cos;
            for (const side of [-1, 1]) {
                const z = side * hw;
                topPos.push(px, py, z);
                botPos.push(px - nx * 0.16, py - ny * 0.16, z);
                (side < 0 ? edgeL : edgeR).push(vec(px + nx * 0.025, py + ny * 0.025, z));
            }
            if (i < segs) {
                const a = i * 2;
                topIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
                botIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
            }
        }
        const topGeo = new THREE.BufferGeometry();
        topGeo.setAttribute('position', new THREE.Float32BufferAttribute(topPos, 3));
        topGeo.setIndex(topIdx);
        topGeo.computeVertexNormals();
        ref.staticGroup.add(new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({
            color: COLORS.trackTop, roughness: 0.82, metalness: 0.05, side: THREE.DoubleSide,
        })));
        const botGeo = new THREE.BufferGeometry();
        botGeo.setAttribute('position', new THREE.Float32BufferAttribute(botPos, 3));
        botGeo.setIndex(botIdx);
        botGeo.computeVertexNormals();
        ref.staticGroup.add(new THREE.Mesh(botGeo, new THREE.MeshStandardMaterial({
            color: COLORS.track, roughness: 0.9, metalness: 0.05, side: THREE.DoubleSide,
        })));
        ref.staticGroup.add(
            makeLine(edgeL, COLORS.rail, 0.85),
            makeLine(edgeR, COLORS.rail, 0.85)
        );
    }

    function updateBridge(st) {
        const ref = refs.bridge;
        if (!ref) return;
        const Rv = bridgeRvis(st.R);
        const key = st.shape + '|' + st.R.toFixed(2);
        if (staticKeys.bridge !== key) {
            rebuildBridgeTrack(ref, st.shape, Rv);
            staticKeys.bridge = key;
        }
        const scn = sceneFromState('bridge', st);
        ref.car.position.set(0, scn.car.lift, 0);
        ref.car.rotation.set(scn.car.tilt, 0, 0);
        applySceneArrows(ref.arrows, scn);
    }

    // ---- 模式 D 物件 ----
    function buildVerticalObjects() {
        const g = groups.vertical;
        const ref = {};
        ref.circle = makeLine([vec(0, -1, 0), vec(1, 0, 0)], COLORS.staticLine, 0.85);
        ref.rope = makeLine([vec(0, 0, 0), vec(0, -1, 0)], COLORS.rope, 0.9);
        ref.center = new THREE.Mesh(
            new THREE.SphereGeometry(0.075, 14, 10),
            new THREE.MeshBasicMaterial({ color: 0x16201c })
        );
        ref.topMarker = new THREE.Mesh(
            new THREE.TorusGeometry(0.11, 0.025, 8, 20),
            new THREE.MeshBasicMaterial({ color: 0x94a3b8 })
        );
        ref.particle = new THREE.Mesh(
            new THREE.SphereGeometry(0.15, 20, 14),
            new THREE.MeshStandardMaterial({ color: COLORS.particleHex, roughness: 0.3, metalness: 0.15 })
        );
        ref.arrows = {
            curT: makeArrow(COLORS.arrowT),
            curMg: makeArrow(COLORS.arrowG),
            curV: makeArrow(COLORS.arrowV),
        };
        g.add(ref.circle, ref.rope, ref.center, ref.topMarker, ref.particle,
            ref.arrows.curT, ref.arrows.curMg, ref.arrows.curV);
        refs.vertical = ref;
    }

    function updateVertical(st) {
        const ref = refs.vertical;
        if (!ref) return;
        const Rv = verticalRvis(st.R);
        const key = st.R.toFixed(3);
        if (staticKeys.vertical !== key) {
            const pts = [];
            for (let i = 0; i <= 120; i++) {
                const a = (i / 120) * TWO_PI;
                pts.push(vec(Rv * Math.sin(a), -Rv * Math.cos(a), 0));
            }
            setLinePoints(ref.circle, pts);
            staticKeys.vertical = key;
        }
        if (st.kind === 'oscillate' && st.maxAngle != null) {
            phase.vertical = clamp(phase.vertical, -st.maxAngle, st.maxAngle);
        }
        const scn = sceneFromState('vertical', st, phase.vertical);
        const pos = vec(scn.pos[0], scn.pos[1], scn.pos[2]);
        ref.particle.position.copy(pos);
        ref.center.position.set(0, 0, 0);
        ref.topMarker.position.set(0, Rv, 0);
        const attached = !(st.kind === 'slack' && st.slackAngle != null
            && phase.vertical > st.slackAngle + 1e-9);
        ref.rope.visible = attached;
        setLinePoints(ref.rope, [vec(0, 0, 0), pos]);
        applySceneArrows(ref.arrows, scn);
    }

    function updateModeScene(m, st) {
        if (!THREE) return;
        if (m === 'conical') updateConical(st);
        else if (m === 'banked') updateBanked(st);
        else if (m === 'bridge') updateBridge(st);
        else if (m === 'vertical') updateVertical(st);
    }

    // ======================================================================
    // Overlay：圖例與標籤
    // ======================================================================
    function buildOverlay(canvas) {
        const wrap = canvas.parentElement;
        if (!wrap) return;
        wrap.style.position = 'relative';
        overlay = document.createElement('canvas');
        overlay.className = 'cm-overlay';
        wrap.appendChild(overlay);
        overlayCtx = overlay.getContext('2d');
    }

    function layoutOverlayCanvas() {
        const canvas = $('physicsCanvas');
        if (!canvas || !overlay) return;
        const wrap = canvas.parentElement;
        if (!wrap) return;
        const wr = wrap.getBoundingClientRect();
        const cr = canvas.getBoundingClientRect();
        const left = cr.left - wr.left + canvas.clientLeft;
        const top = cr.top - wr.top + canvas.clientTop;
        const w = Math.max(1, canvas.clientWidth);
        const h = Math.max(1, canvas.clientHeight);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        overlay.style.left = left + 'px';
        overlay.style.top = top + 'px';
        overlay.style.width = w + 'px';
        overlay.style.height = h + 'px';
        if (overlay.width !== Math.round(w * dpr) || overlay.height !== Math.round(h * dpr)) {
            overlay.width = Math.round(w * dpr);
            overlay.height = Math.round(h * dpr);
        }
        overlaySize = { w: w, h: h, dpr: dpr };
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

    function currentCameraOverride(w, h) {
        if (!camera || !controls) return null;
        const t = controls.target;
        const ox = camera.position.x - t.x;
        const oy = camera.position.y - t.y;
        const oz = camera.position.z - t.z;
        const dist = Math.hypot(ox, oy, oz);
        return {
            yaw: Math.atan2(ox, oz),
            pitch: Math.asin(clamp(oy / Math.max(dist, 1e-9), -1, 1)),
            dist: dist,
            target: [t.x, t.y, t.z],
            fov: camera.fov,
        };
    }

    function planarPalette(light) {
        if (light) {
            return {
                deck: '#dbe4df', deckLine: '#64748b', rail: '#a16207',
                embank: 'rgba(148, 163, 184, 0.16)', ground: '#9fb0a5',
                carBody: '#f7faf8', carStroke: '#334155', cabin: '#1e5aa8',
                window: '#cfe0f5', wheel: '#1f2937', muted: '#4b5a53', arc: '#64748b',
            };
        }
        return {
            deck: '#334155', deckLine: '#94a3b8', rail: '#fbbf24',
            embank: 'rgba(100, 116, 139, 0.25)', ground: '#475569',
            carBody: '#e2e8f0', carStroke: '#0f172a', cabin: '#3b82f6',
            window: '#93c5fd', wheel: '#0f172a', muted: '#cbd5e1', arc: '#94a3b8',
        };
    }

    function planarScreen(cam, pt) {
        return projectPoint(cam, [pt.x, pt.y, 0]);
    }

    function planarPath(ctx, cam, pts) {
        ctx.beginPath();
        pts.forEach((pt, i) => {
            const s = planarScreen(cam, pt);
            if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
        });
        ctx.closePath();
    }

    function planarLine(ctx, cam, a, b) {
        const pa = planarScreen(cam, a), pb = planarScreen(cam, b);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
    }

    /**
     * B、C 的 2D 側視圖：軌道／橋面、車身、角度弧與箭頭全部畫在 overlay
     * canvas 上（three.js 只負責 A、D 的 3D 場景）。座標一律走正交相機
     * projectPoint，和標籤的錨點共用同一份投影。
     */
    function drawPlanarScene(ctx, lay, light) {
        const cam = lay.camera;
        const pal = planarPalette(light);
        const unitPx = Math.abs(projectPoint(cam, [1, 0, 0]).x - projectPoint(cam, [0, 0, 0]).x);
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        if (lay.mode === 'banked') {
            const p = bankedPlanar(lay.state);
            // 路堤與地面
            planarPath(ctx, cam, p.embankment);
            ctx.fillStyle = pal.embank; ctx.fill();
            ctx.strokeStyle = pal.ground; ctx.lineWidth = 1.4;
            planarLine(ctx, cam, p.ground[0], p.ground[1]);
            // 軌道截面與軌道面
            planarPath(ctx, cam, p.slab);
            ctx.fillStyle = pal.deck; ctx.fill();
            ctx.strokeStyle = pal.deckLine; ctx.lineWidth = 1.5; ctx.stroke();
            ctx.strokeStyle = pal.rail; ctx.lineWidth = 2.4;
            planarLine(ctx, cam, p.surface[0], p.surface[1]);
            // 水平參考線、θ 弧與 θ 標記
            ctx.strokeStyle = pal.arc; ctx.lineWidth = 1.2;
            ctx.setLineDash([5, 4]);
            planarLine(ctx, cam, p.horizontal[0], p.horizontal[1]);
            ctx.setLineDash([]);
            if (p.theta > 1e-3) {
                const o = planarScreen(cam, { x: 0, y: 0 });
                ctx.beginPath();
                ctx.arc(o.x, o.y, p.arc.radius * unitPx, 0, p.theta, false);
                ctx.stroke();
                const lp = planarScreen(cam, p.arc.label);
                ctx.fillStyle = pal.muted;
                ctx.font = '700 13px "Noto Sans TC", "Inter", sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('θ', lp.x, lp.y);
            }
            // 車廂（先車體、再車頂與車窗）
            planarPath(ctx, cam, p.carBody);
            ctx.fillStyle = pal.carBody; ctx.fill();
            ctx.strokeStyle = pal.carStroke; ctx.lineWidth = 1.5; ctx.stroke();
            planarPath(ctx, cam, p.carCabin);
            ctx.fillStyle = pal.cabin; ctx.fill();
            ctx.strokeStyle = pal.carStroke; ctx.lineWidth = 1.2; ctx.stroke();
            planarPath(ctx, cam, p.carWindow);
            ctx.fillStyle = pal.window; ctx.fill();
        } else {
            const p = bridgePlanar(lay.state);
            // 橋面帶：上緣正向 + 下緣反向
            ctx.beginPath();
            p.top.forEach((pt, i) => {
                const s = planarScreen(cam, pt);
                if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
            });
            for (let i = p.bot.length - 1; i >= 0; i--) {
                const s = planarScreen(cam, p.bot[i]);
                ctx.lineTo(s.x, s.y);
            }
            ctx.closePath();
            ctx.fillStyle = pal.deck; ctx.fill();
            ctx.strokeStyle = pal.deckLine; ctx.lineWidth = 1.5; ctx.stroke();
            // 橋面上緣（琥珀）
            ctx.beginPath();
            p.top.forEach((pt, i) => {
                const s = planarScreen(cam, pt);
                if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
            });
            ctx.strokeStyle = pal.rail; ctx.lineWidth = 2.4; ctx.stroke();
            // 車身：輪子 → 車體 → 車頂 → 車窗
            const car = p.car;
            const wr = car.wheelR * unitPx;
            for (const w of car.wheels) {
                const s = planarScreen(cam, w);
                ctx.beginPath(); ctx.arc(s.x, s.y, wr, 0, TWO_PI);
                ctx.fillStyle = pal.wheel; ctx.fill();
                ctx.beginPath(); ctx.arc(s.x, s.y, wr * 0.42, 0, TWO_PI);
                ctx.fillStyle = pal.carBody; ctx.fill();
            }
            planarPath(ctx, cam, car.body);
            ctx.fillStyle = pal.carBody; ctx.fill();
            ctx.strokeStyle = pal.carStroke; ctx.lineWidth = 1.6; ctx.stroke();
            planarPath(ctx, cam, car.cabin);
            ctx.fillStyle = pal.cabin; ctx.fill();
            ctx.strokeStyle = pal.carStroke; ctx.lineWidth = 1.2; ctx.stroke();
            planarPath(ctx, cam, car.window);
            ctx.fillStyle = pal.window; ctx.fill();
        }
        // 箭頭：2D 線段＋箭頭三角形（A、D 的箭頭是 three.js ArrowHelper）
        for (const a of lay.arrows) {
            if (!a.visible) continue;
            const dx = a.tip.x - a.origin.x, dy = a.tip.y - a.origin.y;
            const len = Math.hypot(dx, dy);
            if (len < 0.5) continue;
            const ux = dx / len, uy = dy / len;
            const head = Math.min(12, Math.max(6, len * 0.28));
            const hw = head * 0.5;
            ctx.strokeStyle = a.color;
            ctx.fillStyle = a.color;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(a.origin.x, a.origin.y);
            ctx.lineTo(a.tip.x - ux * head * 0.9, a.tip.y - uy * head * 0.9);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(a.tip.x, a.tip.y);
            ctx.lineTo(a.tip.x - ux * head - uy * hw, a.tip.y - uy * head + ux * hw);
            ctx.lineTo(a.tip.x - ux * head + uy * hw, a.tip.y - uy * head - ux * hw);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }

    function drawOverlay() {
        if (!overlayCtx || !camera || !THREE) return;
        const ctx = overlayCtx;
        const w = overlaySize.w, h = overlaySize.h, dpr = overlaySize.dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const camOverride = isPlanar(mode) ? null : currentCameraOverride(w, h);
        const lay = overlayLayout(
            mode, vals[mode], phase[mode], w, h,
            camOverride
        );
        if (!lay) return;
        const lines = lay.legendLines;
        const lx = lay.legendBox.x, ly = lay.legendBox.y;
        const lw = lay.legendBox.w, lh = lay.legendBox.h;
        const fontPx = 11;
        const lightChrome = typeof document !== 'undefined' && document.body
            && (document.body.classList.contains('ls-theme-a'));
        if (isPlanar(mode)) drawPlanarScene(ctx, lay, lightChrome);
        ctx.save();
        roundRect(ctx, lx, ly, lw, lh, 8);
        ctx.fillStyle = lightChrome ? 'rgba(251, 252, 250, 0.94)' : 'rgba(15, 23, 42, 0.84)';
        ctx.fill();
        ctx.strokeStyle = lightChrome ? '#b8c5bc' : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = `700 ${fontPx}px "Noto Sans TC", "Inter", sans-serif`;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        lines.forEach((line, i) => {
            ctx.fillStyle = lightChrome
                ? (i === 0 ? '#16201c' : '#4b5a53')
                : (i === 0 ? '#e2e8f0' : '#a8b6ca');
            ctx.fillText(line, lx + 11, ly + 15 + i * 16);
        });
        ctx.restore();

        // 先畫引線，再畫標籤方塊
        const placed = lay.placed;
        ctx.save();
        ctx.lineWidth = 1;
        for (const p of placed) {
            ctx.strokeStyle = p.color;
            ctx.globalAlpha = 0.55;
            const nx = clamp(p.anchor.x, p.left, p.right);
            const ny = clamp(p.anchor.y, p.top, p.bottom);
            ctx.beginPath();
            ctx.moveTo(nx, ny);
            ctx.lineTo(p.anchor.x, p.anchor.y);
            ctx.stroke();
        }
        ctx.globalAlpha = 1;
        for (const p of placed) {
            roundRect(ctx, p.left, p.top, p.w, p.h, 6);
            ctx.fillStyle = lightChrome ? 'rgba(255, 255, 255, 0.96)' : 'rgba(15, 23, 42, 0.90)';
            ctx.fill();
            ctx.strokeStyle = p.color;
            ctx.globalAlpha = 0.72;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.font = '700 12px "Noto Sans TC", "Inter", sans-serif';
            ctx.fillStyle = p.color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.text, p.cx, p.cy + 0.5);
        }
        ctx.restore();
    }

    // ======================================================================
    // 模擬時間、動畫與 headless 驅動
    // ======================================================================
    function advanceVertical(dt) {
        const st = stateFor('vertical', vals.vertical);
        if (!st) { phase.vertical = 0; return; }
        let left = Math.max(0, dt);
        const steps = 6;
        for (let i = 0; i < steps && left > 0; i++) {
            const g = K.verticalGeometry(st, phase.vertical);
            const step = left / (steps - i);
            if (st.kind === 'complete') {
                if (g.speed > 1e-9) {
                    phase.vertical += (g.speed / st.R) * step;
                    if (phase.vertical > TWO_PI) phase.vertical -= TWO_PI;
                }
            } else if (st.kind === 'oscillate') {
                const A = st.maxAngle || 0;
                phase.vertical += verticalDir * (g.speed / st.R) * step;
                if (phase.vertical >= A) { phase.vertical = A; verticalDir = -1; }
                else if (phase.vertical <= -A) { phase.vertical = -A; verticalDir = 1; }
            } else {
                const ps = st.slackAngle == null ? Math.PI : st.slackAngle;
                if (phase.vertical <= ps) {
                    phase.vertical += (g.speed / st.R) * step;
                    if (phase.vertical > ps) phase.vertical = ps;
                } else {
                    // 離軌後以固定速率推進 phase（垂直幾何以弧長參數化）
                    const cS = Math.cos(ps);
                    const vs2 = Math.max(0, st.vb * st.vb - 2 * K.G * st.R * (1 - cS));
                    const vs = Math.sqrt(vs2);
                    const rate = vs > 1e-9 ? vs / st.R : Math.sqrt(K.G / st.R);
                    phase.vertical += rate * step;
                }
                if (phase.vertical > ps + 1.05) {
                    phase.vertical = 0;
                }
            }
            left -= step;
        }
    }

    function advance(dt) {
        if (!running || !K) return;
        const d = clamp(Number(dt) || 0, 0, 0.1);
        if (d <= 0) return;
        simTime += d;
        const demo = DEMO[mode];
        if (demo) {
            const lim = K.LIMITS[mode][demo.key];
            const next = sweepValue(lim, simTime, demo.duration);
            if (vals[mode][demo.key] !== next) {
                vals[mode][demo.key] = next;
                syncControlValue(mode, demo.key, next);
            }
        }
        if (mode === 'conical') {
            phase.conical = (phase.conical + 1.2 * d) % TWO_PI;
        } else if (mode === 'vertical') {
            advanceVertical(d);
        }
        applyState({ render: false });
    }

    function renderNow() {
        if (!THREE || !renderer || !scene || !camera) return;
        if (isPlanar(mode)) {
            // B、C 是 2D 側視圖：清空 WebGL 畫布（透明），全部交給 overlay 畫
            renderer.clear();
        } else {
            controls.update();
            renderer.render(scene, camera);
        }
        drawOverlay();
    }

    function loop(ts) {
        if (!renderer) return;
        const dt = lastTs ? (ts - lastTs) / 1000 : 0;
        lastTs = ts;
        if (!(typeof window !== 'undefined' && window.__ticks)) advance(dt);
        renderNow();
        requestAnimationFrame(loop);
    }

    function flushPendingTicks() {
        if (!pendingTicks) { renderNow(); return; }
        const n = pendingTicks;
        pendingTicks = 0;
        const step = (typeof window !== 'undefined' && window.__step) || 0.05;
        for (let i = 0; i < n; i++) advance(step);
        renderNow();
    }

    function scheduleSelfDrive() {
        const q = new URLSearchParams(location.search);
        const n = parseInt(q.get('ticks'), 10);
        if (!n) return;
        const step = parseFloat(q.get('dt') || '0.05');
        window.__step = step;
        if (window.__ticks == null) window.__ticks = n;
        const run = () => setTimeout(() => {
            if (q.get('start') === '1' || q.get('start') === 'true') { running = true; syncRunButton(); }
            if (!running) return;
            for (let i = 0; i < n; i++) advance(step);
            renderNow();
        }, 600);
        if (document.readyState === 'complete') run();
        else window.addEventListener('load', run);
    }

    if (typeof window !== 'undefined') {
        window.__tick = function (dt) {
            if (!renderer) { pendingTicks++; return; }
            advance(dt == null ? (window.__step || 0.05) : dt);
            renderNow();
        };
    }

    function resize() {
        const canvas = $('physicsCanvas');
        if (!canvas) return;
        const w = Math.max(1, canvas.clientWidth || 1);
        const h = Math.max(1, canvas.clientHeight || 1);
        if (renderer) {
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.setSize(w, h, false);
        }
        layoutOverlayCanvas();
        if (camera) {
            if (!userTouched) homeCamera(false);
            else homeCamera(true);
        }
        if (renderer) renderNow();
    }

    function showThreeError(err) {
        console.error('[circular-motion] three.js 載入失敗', err);
        const canvas = $('physicsCanvas');
        if (!canvas || !canvas.parentElement) return;
        const wrap = canvas.parentElement;
        wrap.style.position = 'relative';
        const note = document.createElement('div');
        const light = document.body && document.body.classList.contains('ls-theme-a');
        note.style.cssText = light
            ? 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:600 14px "Noto Sans TC",sans-serif;color:#16201c;text-align:center;padding:24px;background:transparent;z-index:3;'
            : 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:700 14px "Inter",sans-serif;color:#cbd5e1;text-align:center;padding:24px;background:#0b1220;z-index:3;';
        const webgl = /WebGL/i.test((err && err.message) || '');
        note.textContent = webgl
            ? '這個瀏覽器沒有開啟 WebGL，3D 畫面無法繪製。控制項與右側數據仍然可用。'
            : '3D 畫面載入失敗（three.js CDN 沒有回應）。控制項與右側數據仍然可用。';
        wrap.appendChild(note);
    }

    async function bootThree() {
        ensureImportMap();
        const mod = await import('three');
        const orbitMod = await import('three/addons/controls/OrbitControls.js');
        let roomMod = null;
        try {
            roomMod = await import('three/addons/environments/RoomEnvironment.js');
        } catch (e) {
            roomMod = null;
        }
        initThree(mod, orbitMod, roomMod);
    }

    // ======================================================================
    // 開場
    // ======================================================================
    const initialQs = readQuery();
    injectStyle();
    buildPanel();
    buildCards();
    bindEvents();
    syncRunButton();
    syncAllControls();
    setVisibility();
    setFormula(mode);
    applyState();
    if (initialQs.get('ticks')) window.__ticks = parseInt(initialQs.get('ticks'), 10);

    bootThree().then(() => {
        scheduleSelfDrive();
    }).catch(showThreeError);

    return API;
})();
