/**
 * ⚖️ 力的合成與分解
 *
 * 這一頁是「一步一步的作圖」：按一下下一步，畫面只多一個元素。
 * 四個模式各自有一條建構順序：
 *
 *   合成       ① 兩個力 ② 把 F₂ 平移 ③ 連出合力
 *              ④ 三角形三個內角（餘弦、正弦定理）⑤ 平行四邊形 ⑥ 拉滑桿
 *   指定方向分解 ① F 與兩個方向 ② 作平行線 ③ 交點決定分力
 *              ④ 三角形三個內角（正弦、餘弦定理）⑤ 平行四邊形
 *   正交分解    ① F 與兩軸 ② 投影線 ③ Fx、Fy ④ 檢查
 *   斜面重力分解 ① W ② 旋轉座標軸 ③ 兩個分量 ④ 檢查
 *
 * ⚠️ **合成與分解的幾何只有一份：`force-kit.js`。** 這一頁的純函式
 *    （`composeState`、`decomposeState`、`orthoState`、`inclineState`）
 *    只呼叫 `ForceKit`，不自己再寫一次餘弦定理或叉積。驗證器直接餵
 *    ForceKit 與頁面的狀態函式，兩邊的參數順序不會有第二份真相。
 *
 * ⚠️ **「兩方向平行」不是錯誤，是一個教學點。** `decomposeState` 在
 *    det = sin(θ₂−θ₁) 接近 0 時回傳 `ok:false`，畫面只留方向線與 F，
 *    卡片寫「無法分解」。兩方向很接近時分力會很大，箭頭會跑出畫面——
 *    那是真的，不是 bug；底部黑條會提醒「分力會很大」。
 *
 * ⚠️ **步驟只影響畫面，不影響卡片。** 卡片讀的是參數（F、α、θ…），
 *    所以手動上一步／下一步不需要刷新卡片；底部黑條與右上角步驟徽章
 *    每幀重畫，自動播放時由 `onFrame` 推進 `pageStep`。
 */
var ForceComposition = (function () {
    'use strict';

    const Sc = LabScene;
    const Fk = ForceKit;
    const Fs = ForceScene;

    const DEG = Math.PI / 180;
    const WORLD = 900;

    // 兩個不同的力尺度：合成／分解的力是 1–20 N，斜面的重力是 10–98 N。
    const F_SCALE = 24;        // 合成／分解／正交：一牛頓畫幾個世界單位
    const W_SCALE = 3.2;       // 斜面：一牛頓畫幾個世界單位
    const STEP_SECONDS = 2.0;  // 自動播放每一步停多久

    const COMPOSE_O = { x: 400, y: 560 };
    const DECOMPOSE_O = { x: 400, y: 520 };
    const ORTHO_O = { x: 400, y: 520 };
    const INCLINE_C = { x: 450, y: 450 };
    const INCLINE_W = 170;
    const INCLINE_H = 100;

    const C = Fs.C;

    const MODE_LABELS = {
        compose: '合成',
        decompose: '指定方向分解',
        ortho: '正交分解',
        incline: '斜面重力分解',
    };

    // ======================================================================
    // 步驟文案（也是步驟數的唯一來源）
    // ======================================================================
    const STEPS = {
        compose: [
            '① 兩個力作用在同一點：F₁ 沿 +x，F₂ 與它夾 θ。',
            '② 把 F₂ 平移到 F₁ 的箭頭；原位置留一個虛影。',
            '③ 從起點連到終點，就是合力 F（三角形法）。',
            '④ 三角形的三個內角：α、180°−θ、θ−α；用餘弦定理算 F，用正弦定理算 α。',
            '⑤ 補上另一組平行邊；平行四邊形的對角線也是 F。',
            '⑥ 拉滑桿改 F₁、F₂、θ：觀察合力的大小與方向怎麼變。',
        ],
        decompose: [
            '① 一個力 F，加上兩個指定方向 e₁、e₂。',
            '② 從 F 的箭頭作兩條平行線，交在兩個方向上。',
            '③ 交點決定 F₁、F₂：F = F₁e₁ + F₂e₂。',
            '④ 三角形三個內角：α−θ₁、180°−(θ₂−θ₁)、θ₂−α；用正弦定理算分力。',
            '⑤ 補成平行四邊形；檢查 F₁ + F₂ 回到 F。',
        ],
        ortho: [
            '① 一個力 F 與水平／豎直兩個方向。',
            '② 從 F 的箭頭作兩條投影線到座標軸。',
            '③ 水平分量 Fx = F cos α，豎直分量 Fy = F sin α。',
            '④ 補成矩形；檢查 Fx² + Fy² = F²。',
        ],
        incline: [
            '① 斜面上的重力 W = mg，永遠豎直向下。',
            '② 沿斜面與垂直斜面畫兩條虛線軸。',
            '③ 重力分解成 mg sinθ（沿斜面）與 mg cosθ（垂直斜面）。',
            '④ 補成矩形；檢查兩個分量的平方和等於 W²。',
        ],
    };

    const FORMULA = {
        compose: '\\vec F = \\vec F_1 + \\vec F_2',
        decompose: '\\vec F = F_1\\hat e_1 + F_2\\hat e_2',
        ortho: '\\begin{aligned} F_x &= F\\cos\\alpha \\\\ F_y &= F\\sin\\alpha \\end{aligned}',
        incline: '\\begin{aligned} W_\\parallel &= mg\\sin\\theta \\\\ W_\\perp &= mg\\cos\\theta \\end{aligned}',
    };

    const FORMULA_FALLBACK = {
        compose: 'F = F₁ + F₂（向量相加）',
        decompose: 'F = F₁e₁ + F₂e₂',
        ortho: 'Fx = F cos α　Fy = F sin α',
        incline: 'W∥ = mg sinθ　W⊥ = mg cosθ',
    };

    // 三角形角度那一步的兩行提示。字串是固定的——數值在右上角的
    // 角度圖例裡，這裡只負責把「哪一條定理、哪一個角」說清楚。
    const TRI_FORMULA = {
        compose: [
            '餘弦定理：F² = F₁² + F₂² − 2F₁F₂ cos(180°−θ)',
            '正弦定理：F₂ / sin α = F / sin θ',
        ],
        decompose: [
            '正弦定理：F₁ / sin(θ₂−α) = F₂ / sin(α−θ₁) = F / sin(θ₂−θ₁)',
            '餘弦定理：F² = F₁² + F₂² + 2F₁F₂ cos(θ₂−θ₁)',
        ],
    };

    // ======================================================================
    // 狀態
    // ======================================================================
    let pageStep = 0;
    let pageMode = 'compose';
    let prediction = null;   // { pick, actual, ok, from }
    let lastPanel = null;    // 預測按鈕要知道目前的參數

    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const num = (v, d) => typeof v === 'number' && isFinite(v) ? v : d;

    function maxStep(mode) {
        const arr = STEPS[mode] || STEPS.compose;
        return arr.length - 1;
    }

    function stepCaption(mode, step) {
        const arr = STEPS[mode] || STEPS.compose;
        return arr[clamp(step, 0, arr.length - 1)];
    }

    // ======================================================================
    // 純狀態（Node 直接讀得到）
    // ======================================================================

    function composeState(panel) {
        const f1 = num(panel.f1, 6);
        const f2 = num(panel.f2, 5);
        const theta = num(panel.thetaC, 60);
        const r = Fk.resultant(f1, f2, theta);
        const rhs = f1 * f1 + f2 * f2 + 2 * f1 * f2 * Math.cos(theta * DEG);
        return {
            f1, f2, theta,
            F: r.F, alpha: r.alpha,
            check: Math.abs(r.F * r.F - rhs) < 1e-9,
        };
    }

    /**
     * 「先預測」的三個選項：直接把大小相加、直接相減、以及真正的合力。
     * 去重後旋轉一下順序，正確答案才不會永遠停在中間。
     */
    function predictOptions(st) {
        const r1 = v => Math.round(v * 10) / 10;
        const raw = [r1(st.f1 + st.f2), r1(Math.abs(st.f1 - st.f2)), r1(st.F)];
        const vals = [];
        for (const v of raw) {
            if (!vals.some(x => Math.abs(x - v) < 0.05)) vals.push(v);
        }
        // +1：預設參數剛好會讓正確答案落在第一個，學生容易養成「選第一個」
        // 的習慣；往後轉一格，至少預設畫面不是「第一個就對」。
        const shift = (Math.abs(Math.round(st.f1 * 10 + st.f2 * 7 + st.theta * 3))
                    + 1) % vals.length;
        return vals.slice(shift).concat(vals.slice(0, shift));
    }

    function predictVerdict(st, pick) {
        const actual = Math.round(st.F * 10) / 10;
        return { pick, actual, ok: Math.abs(pick - actual) < 0.05 };
    }

    function decomposeState(panel) {
        const F = num(panel.F, 10);
        // 預設 50°：夾在 e₁=20°、e₂=80° 的正中間，三角形是 30°/120°/30°
        // 的等腰三角形，三個內角都看得清楚（α=30° 時三角形很扁）。
        const alpha = num(panel.alpha, 50);
        const d1 = num(panel.d1, 20);
        const d2 = num(panel.d2, 80);
        const r = Fk.decomposeAlong(F, alpha, d1, d2);
        const check = r.ok
            ? Math.hypot(r.sum.x - r.Fx, r.sum.y - r.Fy) < 1e-9
            : false;
        return {
            F, alpha, d1, d2,
            F1: r.F1, F2: r.F2, det: r.det, e1: r.e1, e2: r.e2,
            Fx: r.Fx, Fy: r.Fy, sum: r.sum,
            ok: r.ok,
            warn: r.ok && Math.abs(r.det) < 0.2,   // 兩方向很近：分力會很大
            check,
        };
    }

    function orthoState(panel) {
        const F = num(panel.F, 10);
        const alpha = num(panel.alpha, 50);
        const c = Fk.orthogonalComponents(F, alpha);
        return {
            F, alpha, Fx: c.Fx, Fy: c.Fy,
            check: Math.abs(Math.hypot(c.Fx, c.Fy) - F) < 1e-9,
        };
    }

    function inclineState(panel) {
        const m = num(panel.m, 5);
        const theta = num(panel.incTheta, 30);
        const c = Fk.inclineComponents(m, Fk.G, theta);
        return {
            m, theta,
            W: c.W, alongDown: c.alongDown, into: c.into,
            check: Math.abs(Math.hypot(c.alongDown, c.into) - c.W) < 1e-9,
        };
    }

    function model(t, panel) {
        const mode = panel.mode || 'compose';
        const step = clamp(pageStep, 0, maxStep(mode));
        let st;
        if (mode === 'decompose') st = decomposeState(panel);
        else if (mode === 'ortho') st = orthoState(panel);
        else if (mode === 'incline') st = inclineState(panel);
        else st = composeState(panel);
        st.mode = mode;
        st.step = step;
        st.maxStep = maxStep(mode);
        st.caption = stepCaption(mode, step);
        st.prediction = mode === 'compose' ? prediction : null;
        return st;
    }

    function values(t, panel, sol, st) {
        if (st.mode === 'compose') {
            return {
                cardC1: st.f1.toFixed(1),
                cardC2: st.f2.toFixed(1),
                cardCt: st.theta.toFixed(0),
                cardCF: st.F.toFixed(2),
                cardCa: st.alpha.toFixed(1),
                cardCchk: st.check ? '✓ 一致' : '✗',
            };
        }
        if (st.mode === 'decompose') {
            return {
                cardDF: st.F.toFixed(1),
                cardDa: st.alpha.toFixed(0),
                cardD1: st.ok ? st.F1.toFixed(2) : '不存在',
                cardD2: st.ok ? st.F2.toFixed(2) : '不存在',
                cardDang: Math.abs(st.d2 - st.d1).toFixed(0),
                cardDchk: st.ok ? (st.check ? '✓ 一致' : '✗') : '無法分解',
            };
        }
        if (st.mode === 'ortho') {
            return {
                cardOF: st.F.toFixed(1),
                cardOa: st.alpha.toFixed(0),
                cardOx: st.Fx.toFixed(2),
                cardOy: st.Fy.toFixed(2),
                cardOR: Math.hypot(st.Fx, st.Fy).toFixed(2),
                cardOchk: st.check ? '✓ 一致' : '✗',
            };
        }
        return {
            cardIm: st.m.toFixed(1),
            cardIth: st.theta.toFixed(0),
            cardIW: st.W.toFixed(1),
            cardIal: st.alongDown.toFixed(1),
            cardIpe: st.into.toFixed(1),
            cardIchk: st.check ? '✓ 一致' : '✗',
        };
    }

    function titleText(t, panel, st) {
        let s = st.caption;
        if (st.mode === 'decompose') {
            if (!st.ok) s += '　（兩方向平行：沒有唯一解）';
            else if (st.warn) s += '　（兩方向很接近，分力會很大）';
        }
        if (st.mode === 'compose' && st.step >= 2 && st.prediction) {
            s += st.prediction.ok
                ? `　你預測 ${st.prediction.pick} N ✓`
                : `　你預測 ${st.prediction.pick} N，正確是 ${st.prediction.actual} N`;
        }
        return s;
    }

    // ======================================================================
    // 版面純函式（標籤位置；驗證器可以直接餵）
    // ======================================================================

    function compassPoint(O, f1, f2, theta) {
        const u2 = { x: Math.cos(theta * DEG), y: -Math.sin(theta * DEG) };
        const P1 = { x: O.x + f1 * F_SCALE, y: O.y };
        const P2 = { x: O.x + u2.x * f2 * F_SCALE, y: O.y + u2.y * f2 * F_SCALE };
        const T = {
            x: P1.x + u2.x * f2 * F_SCALE,
            y: P1.y + u2.y * f2 * F_SCALE,
        };
        return { u2, P1, P2, T };
    }

    /** 分解的三個頂點：O、F₁ 的箭尖 P₁、F 的箭尖 T（同一份幾何）。 */
    function decomposePoints(st) {
        const O = DECOMPOSE_O;
        const e1 = { x: Math.cos(st.d1 * DEG), y: -Math.sin(st.d1 * DEG) };
        const e2 = { x: Math.cos(st.d2 * DEG), y: -Math.sin(st.d2 * DEG) };
        const uF = { x: Math.cos(st.alpha * DEG), y: -Math.sin(st.alpha * DEG) };
        const T = {
            x: O.x + uF.x * st.F * F_SCALE,
            y: O.y + uF.y * st.F * F_SCALE,
        };
        const P1 = st.ok
            ? { x: O.x + st.F1 * e1.x * F_SCALE, y: O.y + st.F1 * e1.y * F_SCALE }
            : null;
        const P2 = st.ok
            ? { x: O.x + st.F2 * e2.x * F_SCALE, y: O.y + st.F2 * e2.y * F_SCALE }
            : null;
        return { O, e1, e2, uF, P1, P2, T };
    }

    // ----------------------------------------------------------------------
    // 三角形內角（只讀畫面上的三個頂點，不重新算力）
    // ----------------------------------------------------------------------
    // ⚠️ 這三支是「量角度」的版面函式，不是第二份物理：頂點全部來自
    //    `compassPoint()`／`decomposePoints()`，和畫出來的是同一組點。
    //    角度只用來解釋餘弦定理與正弦定理，不回饋到任何力的大小。

    function angleAt(A, B, C) {
        const ux = A.x - B.x, uy = A.y - B.y;
        const vx = C.x - B.x, vy = C.y - B.y;
        const dot = ux * vx + uy * vy;
        const cross = ux * vy - uy * vx;
        return Math.atan2(Math.abs(cross), dot) / DEG;
    }

    function triangleAngles(st) {
        if (st.mode === 'compose') {
            if (!(st.f1 > 0.01 && st.f2 > 0.01 && st.F > 0.05)) return null;
            const O = COMPOSE_O;
            const g = compassPoint(O, st.f1, st.f2, st.theta);
            return {
                O, P1: g.P1, T: g.T,
                aO: angleAt(g.P1, O, g.T),
                aP: angleAt(O, g.P1, g.T),
                aT: angleAt(g.P1, g.T, O),
            };
        }
        if (st.mode === 'decompose') {
            // 負分力代表三角形換到另一側，三個內角的名稱也就對不上了；
            // 這一頁只在兩個分力都是正的時候畫角度圖例。
            if (!st.ok || !(st.F1 > 1e-9 && st.F2 > 1e-9) || !(st.F > 0.05)) return null;
            const dp = decomposePoints(st);
            return {
                O: dp.O, P1: dp.P1, T: dp.T,
                aO: angleAt(dp.P1, dp.O, dp.T),
                aP: angleAt(dp.O, dp.P1, dp.T),
                aT: angleAt(dp.P1, dp.T, dp.O),
            };
        }
        return null;
    }

    function triangleRows(tri, mode) {
        const rows = mode === 'decompose'
            ? [
                { key: 'aO', text: `O：α−θ₁ = ${tri.aO.toFixed(1)}°` },
                { key: 'aP', text: `P₁：180°−(θ₂−θ₁) = ${tri.aP.toFixed(1)}°` },
                { key: 'aT', text: `T：θ₂−α = ${tri.aT.toFixed(1)}°` },
            ]
            : [
                { key: 'aO', text: `O：α = ${tri.aO.toFixed(1)}°`, col: C.F1 },
                { key: 'aP', text: `P₁：180°−θ = ${tri.aP.toFixed(1)}°` },
                { key: 'aT', text: `T：θ−α = ${tri.aT.toFixed(1)}°` },
            ];
        return rows.map((r, i) => ({
            key: r.key,
            x: 846,
            y: 250 + i * 42,
            text: r.text,
            col: r.col || C.HILITE,
            align: 'right',
        }));
    }

    function triangleFormulas(mode) {
        const rows = TRI_FORMULA[mode] || TRI_FORMULA.compose;
        const x = mode === 'decompose' ? 170 : 240;
        const size = mode === 'decompose' ? 14 : 15;
        return rows.map((text, i) => ({
            key: `tri${i}`,
            x, y: 660 + i * 34, text, size,
            align: 'left',
            col: C.INK,
        }));
    }

    /** 保守字寬（和驗證器的 `estTextW` 同一把尺）：CJK 1em、ASCII 0.62em。 */
    function roughTextW(text, size) {
        let w = 0;
        for (const ch of text) {
            if (ch === '　' || /[㐀-鿿]/.test(ch)) w += size;
            else if (ch === ' ') w += size * 0.35;
            else if (/[0-9A-Za-z.]/.test(ch)) w += size * 0.62;
            else w += size * 0.55;
        }
        return w;
    }

    /**
     * 頂點字母的位置：先試「頂點右下」，被右上角的角度圖例或畫布邊緣
     * 擋住就換下一個候選。1100px 時圖例的字級下限會把徽章放大到世界
     * 20 單位，T 在右上會貼到 P₁ 那一列的底邊（只露出半個 T）。
     * 這裡用保守的 20 單位量，寬尺度只會更鬆，不會反過來壓到圖例。
     */
    function triangleVertexLabels(tri, mode) {
        const legend = triangleRows(tri, mode).map(r => ({
            x1: r.x - (roughTextW(r.text, 20) + 22), x2: r.x,
            y1: r.y - 16, y2: r.y + 16,
        }));
        const header = {
            x1: 846 - roughTextW('三角形內角', 20), x2: 846,
            y1: 212 - 16, y2: 212 + 16,
        };
        // 右上角的步驟徽章、上方的「拉滑桿」／平行四邊形徽章。
        const reserved = legend.concat([
            header,
            { x1: 700, x2: 856, y1: 76, y2: 116 },
            { x1: 450, x2: 760, y1: 140, y2: 190 },
        ]);
        const candidates = {
            O: [[-24, 30], [-24, -30], [24, 30], [24, -30]],
            P1: [[18, 30], [18, -30], [-18, 30], [-18, -30]],
            T: [[16, 26], [16, -26], [-16, 26], [-16, -26], [0, 34], [0, -34]],
        };
        const verts = [
            { key: 'O', pt: tri.O, text: 'O' },
            { key: 'P1', pt: tri.P1, text: 'P₁' },
            { key: 'T', pt: tri.T, text: 'T' },
        ];
        const boxes = [];
        const labels = [];
        for (const v of verts) {
            const w = roughTextW(v.text, 20);
            for (const [dx, dy] of candidates[v.key]) {
                const x = v.pt.x + dx, y = v.pt.y + dy;
                const box = { x1: x - w / 2, x2: x + w / 2, y1: y - 10, y2: y + 10 };
                if (box.x1 < 20 || box.x2 > 880 || box.y1 < 110 || box.y2 > 790) continue;
                const hit = reserved.concat(boxes).some(r =>
                    !(box.x2 <= r.x1 || r.x2 <= box.x1
                      || box.y2 <= r.y1 || r.y2 <= box.y1));
                if (hit) continue;
                boxes.push(box);
                labels.push({ key: v.key, x, y, text: v.text, size: 15, align: 'center' });
                break;
            }
            // 找不到位置就不畫那個字母：圖例那一列仍然寫著 O／P₁／T。
        }
        return labels;
    }

    // ----------------------------------------------------------------------
    // 數值圖例（固定左欄）
    // ----------------------------------------------------------------------
    // ⚠️ 標籤**不貼在箭頭旁邊**。四個模式都有「兩支箭頭完全重合」的合法
    //    參數：合成 θ=0、正交 α=0（F 與 Fx 重合）、斜面 θ=0（W 與 mg cosθ
    //    重合），分解時某個分力等於 F 也是。貼在箭頭上的標籤會逐位重疊，
    //    而畫面看起來只是「少了一個標籤」。固定左欄的圖例用顏色對應箭頭，
    //    任何參數都不會互撞——判準是「同一個位置的兩顆徽章」，不是
    //    「數值有沒有算對」（README 陷阱二十）。
    const LEGEND_X = 120;
    const LEGEND_GAP = 42;

    function legendRows(items, y0) {
        return items.map((it, i) => ({
            key: it.key,
            x: LEGEND_X,
            y: y0 + i * LEGEND_GAP,
            text: it.text,
            col: it.col,
            align: 'left',
        }));
    }

    function composeLabels(st) {
        const items = [
            { key: 'f1', text: `F₁ = ${st.f1.toFixed(1)} N`, col: C.F1 },
            { key: 'f2', text: `F₂ = ${st.f2.toFixed(1)} N　θ = ${st.theta.toFixed(0)}°`, col: C.F2 },
        ];
        if (st.step >= 2) {
            items.push({
                key: 'F',
                text: `F = ${st.F.toFixed(2)} N　α = ${st.alpha.toFixed(1)}°`,
                col: C.R,
            });
        }
        return legendRows(items, 300);
    }

    function decomposeLabels(st) {
        const items = [
            { key: 'F', text: `F = ${st.F.toFixed(1)} N　α = ${st.alpha.toFixed(0)}°`, col: C.R },
            { key: 'e1', text: `e₁：${st.d1.toFixed(0)}°`, col: C.F1 },
            { key: 'e2', text: `e₂：${st.d2.toFixed(0)}°`, col: C.F2 },
        ];
        if (st.ok) {
            items.push({ key: 'F1', text: `F₁ = ${st.F1.toFixed(2)} N`, col: C.F1 });
            items.push({ key: 'F2', text: `F₂ = ${st.F2.toFixed(2)} N`, col: C.F2 });
        }
        return legendRows(items, 300);
    }

    function orthoLabels(st) {
        return legendRows([
            { key: 'F', text: `F = ${st.F.toFixed(1)} N　α = ${st.alpha.toFixed(0)}°`, col: C.R },
            { key: 'Fx', text: `Fx = ${st.Fx.toFixed(2)} N`, col: C.F1 },
            { key: 'Fy', text: `Fy = ${st.Fy.toFixed(2)} N`, col: C.F2 },
        ], 300);
    }

    function inclineLabels(st) {
        return legendRows([
            { key: 'W', text: `W = ${st.W.toFixed(1)} N`, col: C.GRAV },
            { key: 'along', text: `mg sinθ = ${st.alongDown.toFixed(1)} N`, col: C.F1 },
            { key: 'into', text: `mg cosθ = ${st.into.toFixed(1)} N`, col: C.F2 },
        ], 300);
    }

    // ======================================================================
    // 繪圖：三角形角度（第 ④ 步；兩個模式共用）
    // ======================================================================

    /** 在頂點 B 畫 A、C 之間的內角弧；掃描方向取短邊（三角形內角 ≤ 180°）。 */
    function interiorArc(p, view, A, B, Cpt, r) {
        const a1 = Math.atan2(-(A.y - B.y), A.x - B.x) / DEG;
        const a2 = Math.atan2(-(Cpt.y - B.y), Cpt.x - B.x) / DEG;
        let d = ((a2 - a1) % 360 + 360) % 360;
        if (d > 180) d -= 360;
        Fs.angleArc(p, view, B.x, B.y, r, a1, a1 + d,
                    C.HILITE, view.len(2.4, 1.6), 235);
    }

    function drawTriangleOverlay(p, view, st, tri) {
        if (st.mode === 'compose') {
            // O 的 α 已經有紅色弧；這裡只補 P₁ 與 T，避免兩條同心弧。
            interiorArc(p, view, tri.O, tri.P1, tri.T, 48);
            interiorArc(p, view, tri.P1, tri.T, tri.O, 48);
        } else {
            interiorArc(p, view, tri.P1, tri.O, tri.T, 96);
            interiorArc(p, view, tri.O, tri.P1, tri.T, 48);
            interiorArc(p, view, tri.P1, tri.T, tri.O, 48);
        }

        for (const v of triangleVertexLabels(tri, st.mode)) {
            Fs.textW(p, view, v.x, v.y, v.text, v.size, C.MUTE, p.CENTER);
        }

        Fs.textW(p, view, 846, 212, '三角形內角', 15, C.MUTE, p.RIGHT);
        for (const row of triangleRows(tri, st.mode)) {
            Fs.badgeW(p, view, row.x, row.y, row.text,
                      { size: 16, col: row.col, align: row.align });
        }
        for (const row of triangleFormulas(st.mode)) {
            Fs.textW(p, view, row.x, row.y, row.text,
                     row.size, row.col, p.LEFT, 235);
        }
    }

    // ======================================================================
    // 繪圖：合成
    // ======================================================================

    function drawCompose(p, view, st) {
        const O = COMPOSE_O;
        const g = compassPoint(O, st.f1, st.f2, st.theta);

        // 水平參考線
        Fs.dashW(p, view, O.x - 40, O.y, O.x + st.f1 * F_SCALE + 60, O.y,
                 C.GRID, view.len(1.6, 1), 200);

        // F₁ 永遠在
        Fs.arrowFrom(p, view, O.x, O.y, st.f1, 0, {
            col: C.F1, w: view.len(5.2, 3.2), scale: F_SCALE, dot: true, dotR: 9,
        });

        if (st.step === 0) {
            Fs.arrowFrom(p, view, O.x, O.y, st.f2, st.theta, {
                col: C.F2, w: view.len(5.2, 3.2), scale: F_SCALE, dot: true, dotR: 9,
            });
        } else {
            // 原位置的 F₂ 虛影
            Fs.arrowFrom(p, view, O.x, O.y, st.f2, st.theta, {
                col: C.F2, w: view.len(3.6, 2.2), a: 70,
                scale: F_SCALE, dot: true, dotR: 6,
            });
            // 平移的提示：從原本的箭尖拉到新的箭尖
            Fs.dashW(p, view, g.P2.x, g.P2.y, g.T.x, g.T.y,
                     C.MUTE, view.len(1.8, 1.2), 160);
            // 平移後的 F₂
            Fs.arrowFrom(p, view, g.P1.x, g.P1.y, st.f2, st.theta, {
                col: C.F2, w: view.len(5.2, 3.2),
                scale: F_SCALE, dot: true, dotR: 9,
            });
        }

        // θ 弧（數值在左欄圖例的 F₂ 那一列；弧上不再另外寫字）
        if (st.theta > 1) {
            Fs.angleArc(p, view, O.x, O.y, 70, 0, st.theta,
                        C.MUTE, view.len(2.2, 1.4), 220);
        }

        // 合力
        if (st.step >= 2) {
            if (st.F > 0.05) {
                Fs.arrowFrom(p, view, O.x, O.y, st.F, st.alpha, {
                    col: C.R, w: view.len(6, 3.6), scale: F_SCALE, dot: true, dotR: 10,
                });
                if (Math.abs(st.alpha) > 1) {
                    Fs.angleArc(p, view, O.x, O.y, 94, 0, st.alpha,
                                C.R, view.len(2.2, 1.4), 220);
                }
            } else {
                Fs.badgeW(p, view, O.x + 130, O.y - 46,
                          'F = 0（兩力抵消）', { size: 16, col: C.INK });
            }
        }

        // 平行四邊形
        if (st.step >= 4) {
            Fs.fillPolyW(p, view, [O, g.P1, g.T, g.P2], C.R, 18);
            Fs.polyW(p, view, [O, g.P1, g.T, g.P2],
                     C.MUTE, view.len(2.2, 1.4), 200, true);
        }

        // 三角形三個內角（畫在平行四邊形之後，填色才不會蓋掉弧）
        if (st.step >= 3) {
            const tri = triangleAngles(st);
            if (tri) {
                drawTriangleOverlay(p, view, st, tri);
            } else {
                Fs.badgeW(p, view, 650, 300,
                          '兩力抵消：三角形退化成一條線',
                          { size: 16, col: C.INK });
            }
        }

        for (const lab of composeLabels(st)) {
            Fs.badgeW(p, view, lab.x, lab.y, lab.text,
                      { size: 17, col: lab.col, align: lab.align });
        }

        if (st.step >= 5) {
            Fs.badgeW(p, view, 560, 160,
                      '拉滑桿改 F₁、F₂、θ', { size: 16, col: C.R });
        }
    }

    // ======================================================================
    // 繪圖：指定方向分解
    // ======================================================================

    function drawDecompose(p, view, st) {
        const dp = decomposePoints(st);
        const O = dp.O;
        const T = dp.T;

        // 兩個指定方向
        Fs.directionLine(p, view, O.x, O.y, st.d1, 380,
                         C.F1, view.len(2, 1.4), 150, true);
        Fs.directionLine(p, view, O.x, O.y, st.d2, 380,
                         C.F2, view.len(2, 1.4), 150, true);

        // 原力 F
        Fs.arrowFrom(p, view, O.x, O.y, st.F, st.alpha, {
            col: C.R, w: view.len(5.6, 3.4), scale: F_SCALE, dot: true, dotR: 9,
        });
        Fs.angleArc(p, view, O.x, O.y, 68, 0, st.alpha,
                    C.MUTE, view.len(2, 1.4), 200);

        if (!st.ok) {
            Fs.badgeW(p, view, O.x + 150, O.y - 120,
                      '兩方向平行：無法唯一分解', { size: 16, col: C.INK });
        } else {
            const P1 = dp.P1;
            const P2 = dp.P2;

            // 作圖線：過 F 的箭尖、分別平行於兩個方向
            if (st.step >= 1) {
                Fs.directionLine(p, view, T.x, T.y, st.d2, 380,
                                 C.MUTE, view.len(1.8, 1.2), 170, true);
                Fs.directionLine(p, view, T.x, T.y, st.d1, 380,
                                 C.MUTE, view.len(1.8, 1.2), 170, true);
            }

            // 兩個分力
            if (st.step >= 2) {
                const a1 = st.F1 >= 0 ? st.d1 : st.d1 + 180;
                const a2 = st.F2 >= 0 ? st.d2 : st.d2 + 180;
                if (Math.abs(st.F1) > 0.01) {
                    Fs.arrowFrom(p, view, O.x, O.y, Math.abs(st.F1), a1, {
                        col: C.F1, w: view.len(5, 3),
                        scale: F_SCALE, dot: true, dotR: 9,
                    });
                }
                if (Math.abs(st.F2) > 0.01) {
                    Fs.arrowFrom(p, view, O.x, O.y, Math.abs(st.F2), a2, {
                        col: C.F2, w: view.len(5, 3),
                        scale: F_SCALE, dot: true, dotR: 9,
                    });
                }
            }

            // 平行四邊形
            if (st.step >= 4) {
                Fs.fillPolyW(p, view, [O, P1, T, P2], C.R, 18);
                Fs.polyW(p, view, [O, P1, T, P2],
                         C.MUTE, view.len(2.2, 1.4), 200, true);
            }
        }

        // 三角形的第三邊：把 F₂ 平移到 F₁ 的箭頭（和合成模式同一個動作）。
        // 有負分力時三角形在另一側，角度圖例也對不上，所以不畫。
        const tri = triangleAngles(st);
        if (tri && st.step >= 3) {
            Fs.arrowFrom(p, view, tri.P1.x, tri.P1.y, st.F2, st.d2, {
                col: C.F2, w: view.len(4.2, 2.6), a: 210,
                scale: F_SCALE,
            });
        }

        // 三角形三個內角（畫在平行四邊形之後）
        if (st.step >= 3) {
            if (tri) {
                drawTriangleOverlay(p, view, st, tri);
            } else if (st.ok) {
                Fs.badgeW(p, view, 640, 300,
                          '有分力為負：三角形在另一側',
                          { size: 16, col: C.INK });
            }
        }

        if (st.step >= 4 && st.ok) {
            Fs.badgeW(p, view, 700, 170,
                      'F₁ + F₂ = F', { size: 16, col: C.R });
        }

        for (const lab of decomposeLabels(st)) {
            Fs.badgeW(p, view, lab.x, lab.y, lab.text,
                      { size: 17, col: lab.col, align: lab.align });
        }
    }

    // ======================================================================
    // 繪圖：正交分解
    // ======================================================================

    function drawOrtho(p, view, st) {
        const O = ORTHO_O;
        const uF = { x: Math.cos(st.alpha * DEG), y: -Math.sin(st.alpha * DEG) };
        const T = {
            x: O.x + uF.x * st.F * F_SCALE,
            y: O.y + uF.y * st.F * F_SCALE,
        };
        const Px = { x: O.x + st.Fx * F_SCALE, y: O.y };
        const Py = { x: O.x, y: O.y - st.Fy * F_SCALE };

        // 座標軸
        Fs.directionLine(p, view, O.x, O.y, 0, 380,
                         C.GRID, view.len(1.8, 1.2), 210, true);
        Fs.directionLine(p, view, O.x, O.y, 90, 380,
                         C.GRID, view.len(1.8, 1.2), 210, true);
        Fs.textW(p, view, O.x + 330, O.y + 24, 'x', 17, C.MUTE);
        Fs.textW(p, view, O.x + 24, O.y - 330, 'y', 17, C.MUTE);

        // 原力 F
        Fs.arrowFrom(p, view, O.x, O.y, st.F, st.alpha, {
            col: C.R, w: view.len(5.6, 3.4), scale: F_SCALE, dot: true, dotR: 9,
        });
        Fs.angleArc(p, view, O.x, O.y, 74, 0, st.alpha,
                    C.MUTE, view.len(2, 1.4), 200);

        // 投影線
        if (st.step >= 1) {
            Fs.dashW(p, view, T.x, T.y, Px.x, Px.y,
                     C.MUTE, view.len(1.8, 1.2), 170);
            Fs.dashW(p, view, T.x, T.y, Py.x, Py.y,
                     C.MUTE, view.len(1.8, 1.2), 170);
        }

        // 兩個分量
        if (st.step >= 2) {
            const a1 = st.Fx >= 0 ? 0 : 180;
            const a2 = st.Fy >= 0 ? 90 : -90;
            if (Math.abs(st.Fx) > 0.01) {
                Fs.arrowFrom(p, view, O.x, O.y, Math.abs(st.Fx), a1, {
                    col: C.F1, w: view.len(5, 3),
                    scale: F_SCALE, dot: true, dotR: 9,
                });
            }
            if (Math.abs(st.Fy) > 0.01) {
                Fs.arrowFrom(p, view, O.x, O.y, Math.abs(st.Fy), a2, {
                    col: C.F2, w: view.len(5, 3),
                    scale: F_SCALE, dot: true, dotR: 9,
                });
            }
        }

        // 矩形
        if (st.step >= 3) {
            Fs.fillPolyW(p, view, [O, Px, T, Py], C.R, 18);
            Fs.polyW(p, view, [O, Px, T, Py],
                     C.MUTE, view.len(2.2, 1.4), 200, true);
            Fs.badgeW(p, view, 700, 170,
                      'Fx² + Fy² = F²', { size: 16, col: C.R });
        }

        for (const lab of orthoLabels(st)) {
            Fs.badgeW(p, view, lab.x, lab.y, lab.text,
                      { size: 17, col: lab.col, align: lab.align });
        }
    }

    // ======================================================================
    // 繪圖：斜面重力分解
    // ======================================================================

    function inclineFrameWorld(theta) {
        const fr = Fk.inclineFrame(theta);
        return {
            up: { x: fr.up.x, y: -fr.up.y },
            out: { x: fr.out.x, y: -fr.out.y },
        };
    }

    function drawIncline(p, view, st) {
        const fr = inclineFrameWorld(st.theta);
        const contact = {
            x: INCLINE_C.x - fr.out.x * (INCLINE_H / 2),
            y: INCLINE_C.y - fr.out.y * (INCLINE_H / 2),
        };
        const a = {
            x: contact.x - fr.up.x * 520,
            y: contact.y - fr.up.y * 520,
        };
        const b = {
            x: contact.x + fr.up.x * 520,
            y: contact.y + fr.up.y * 520,
        };

        // 斜面下的地
        Fs.fillPolyW(p, view, [
            a, b, { x: b.x, y: b.y + 520 }, { x: a.x, y: a.y + 520 },
        ], [241, 245, 249]);
        Fs.lineW(p, view, a.x, a.y, b.x, b.y,
                 C.INK, view.len(2.6, 1.6));

        // 木塊（跟著斜面轉）
        const sx = view.toScreenX(INCLINE_C.x);
        const sy = view.toScreenY(INCLINE_C.y);
        p.push();
        p.translate(sx, sy);
        p.rotate(-st.theta * DEG);
        p.noStroke();
        Fs.fillW(p, view, [254, 240, 138]);
        p.rect(-view.len(INCLINE_W) / 2, -view.len(INCLINE_H) / 2,
               view.len(INCLINE_W), view.len(INCLINE_H));
        p.noFill();
        Fs.strokeW(p, view, [180, 83, 9], view.len(2.2, 1.5));
        p.rect(-view.len(INCLINE_W) / 2, -view.len(INCLINE_H) / 2,
               view.len(INCLINE_W), view.len(INCLINE_H));
        p.pop();

        // 斜面角度的弧（畫在木塊左下）
        const arcO = {
            x: contact.x - fr.up.x * 190,
            y: contact.y - fr.up.y * 190,
        };
        Fs.dashW(p, view, arcO.x, arcO.y, arcO.x + 110, arcO.y,
                 C.MUTE, view.len(1.4, 1), 180);
        Fs.angleArc(p, view, arcO.x, arcO.y, 62, 0, st.theta,
                    C.MUTE, view.len(1.8, 1.2), 210);
        const mid = st.theta / 2 * DEG;
        Fs.textW(p, view, arcO.x + 84 * Math.cos(mid),
                 arcO.y - 84 * Math.sin(mid),
                 `θ=${st.theta.toFixed(0)}°`, 13, C.INK);

        // 重力
        Fs.arrowFrom(p, view, INCLINE_C.x, INCLINE_C.y, st.W, -90, {
            col: C.GRAV, w: view.len(5.6, 3.4), scale: W_SCALE, dot: true, dotR: 9,
        });

        // 旋轉座標軸
        if (st.step >= 1) {
            Fs.directionLine(p, view, INCLINE_C.x, INCLINE_C.y, st.theta, 300,
                             C.F1, view.len(2, 1.4), 140, true);
            Fs.directionLine(p, view, INCLINE_C.x, INCLINE_C.y, st.theta + 90, 300,
                             C.F2, view.len(2, 1.4), 140, true);
            Fs.textW(p, view,
                     INCLINE_C.x + 250 * Math.cos(st.theta * DEG),
                     INCLINE_C.y - 250 * Math.sin(st.theta * DEG),
                     '沿斜面', 16, C.F1);
            Fs.textW(p, view,
                     INCLINE_C.x + 250 * Math.cos((st.theta + 90) * DEG),
                     INCLINE_C.y - 250 * Math.sin((st.theta + 90) * DEG),
                     '垂直斜面', 16, C.F2);
        }

        // 兩個分量
        if (st.step >= 2) {
            Fs.arrowFrom(p, view, INCLINE_C.x, INCLINE_C.y,
                         st.alongDown, st.theta + 180, {
                             col: C.F1, w: view.len(5, 3),
                             scale: W_SCALE, dot: true, dotR: 9,
                         });
            Fs.arrowFrom(p, view, INCLINE_C.x, INCLINE_C.y,
                         st.into, st.theta - 90, {
                             col: C.F2, w: view.len(5, 3),
                             scale: W_SCALE, dot: true, dotR: 9,
                         });
        }

        // 矩形（旋轉座標系裡的平行四邊形）
        if (st.step >= 3) {
            const alongTip = {
                x: INCLINE_C.x + Math.cos((st.theta + 180) * DEG) * st.alongDown * W_SCALE,
                y: INCLINE_C.y - Math.sin((st.theta + 180) * DEG) * st.alongDown * W_SCALE,
            };
            const intoTip = {
                x: INCLINE_C.x + Math.cos((st.theta - 90) * DEG) * st.into * W_SCALE,
                y: INCLINE_C.y - Math.sin((st.theta - 90) * DEG) * st.into * W_SCALE,
            };
            const wTip = {
                x: INCLINE_C.x,
                y: INCLINE_C.y + st.W * W_SCALE,
            };
            Fs.fillPolyW(p, view, [INCLINE_C, alongTip, wTip, intoTip], C.R, 18);
            Fs.polyW(p, view, [INCLINE_C, alongTip, wTip, intoTip],
                     C.MUTE, view.len(2.2, 1.4), 200, true);
            Fs.badgeW(p, view, 690, 170,
                      '(mg sinθ)² + (mg cosθ)² = W²', { size: 16, col: C.R });
        }

        for (const lab of inclineLabels(st)) {
            Fs.badgeW(p, view, lab.x, lab.y, lab.text,
                      { size: 17, col: lab.col, align: lab.align });
        }
    }

    // ======================================================================
    // 控制項：步驟、公式、自動播放
    // ======================================================================

    /**
     * 「先預測」方塊：合成模式的第 1、2 步（pageStep 0、1）出現——
     * 那兩步還看不到合力。選了答案再走一步，第 3 步才連出合力。
     */
    function refreshPredict() {
        if (typeof document === 'undefined') return;
        const box = document.getElementById('forcePredictBox');
        if (!box) return;
        const panel = lastPanel;
        const mode = panel && panel.mode ? panel.mode : pageMode;
        // 第 1 步（只看兩個力）與第 2 步（平移 F₂）都還看不到合力，
        // 先前預測才有意義；第 3 步畫出合力之後就不再問。
        if (!panel || mode !== 'compose' || pageStep >= 2) {
            box.style.display = 'none';
            return;
        }
        box.style.display = 'flex';
        const st = composeState(panel);
        const opts = predictOptions(st);
        const holder = document.getElementById('forcePredictBtns');
        const title = document.getElementById('forcePredictTitle');
        if (!holder || !title) return;
        // 回饋直接寫在標題列，不再多一列訊息：1100px 高時那一列會把
        // 「上一步／下一步」推到摺線下（兩個數值左邊的滑桿本來就看得到）。
        if (prediction) {
            title.textContent = prediction.ok
                ? `答對了：合力是 ${prediction.actual} N`
                : `你選 ${prediction.pick} N；正確 ${prediction.actual} N`;
            title.style.color = prediction.ok ? '#15803d' : '#b91c1c';
        } else {
            title.textContent = '先預測：合力是多少？';
            title.style.color = '';
        }
        holder.innerHTML = '';
        for (const v of opts) {
            const b = document.createElement('button');
            b.textContent = `${v} N`;
            // color 一定要寫：.control-box 裡的按鈕預設是白字，
            // 只把背景蓋成白色會變成「白紙上的白字」（看起來是空按鈕）。
            b.style.cssText = 'flex:1; padding:8px 4px; border:1px solid #000;'
                + ' background:#fff; color:#000; font-weight:800; cursor:pointer;'
                + ' font-size:0.8rem;';
            if (prediction) {
                b.disabled = true;
                b.style.cursor = 'default';
                if (Math.abs(v - prediction.actual) < 0.05) {
                    b.style.background = '#dcfce7';
                } else if (Math.abs(v - prediction.pick) < 0.05) {
                    b.style.background = '#fee2e2';
                }
            } else {
                b.addEventListener('click', () => {
                    prediction = predictVerdict(st, v);
                    // 一次只走一步：在第 1 步作答 → 平移 F₂；
                    // 在第 2 步作答 → 直接連出合力。
                    setStep(pageStep + 1, 'compose');
                });
            }
            holder.appendChild(b);
        }
    }

    function setStep(s, mode) {
        const m = mode || pageMode;
        pageMode = m;
        pageStep = clamp(Math.round(s), 0, maxStep(m));
        // 步數顯示在畫布右上角（draw 裡的 badge），左欄不再多一列，
        // 1100px 高時「上一步／下一步」才不會被推到摺線下。
        refreshPredict();
    }

    function jumpStep(delta) {
        if (typeof document === 'undefined') return;
        const pb = document.getElementById('pauseBtn');
        // 自動播放中就先暫停；已經暫停（按鈕寫「播放」）就不要再按一次。
        if (pb && pb.style.display !== 'none' && pb.textContent.indexOf('暫停') >= 0) {
            pb.click();
        }
        setStep(pageStep + delta, pageMode);
    }

    function setFormula(mode) {
        if (typeof document === 'undefined') return;
        const holder = document.querySelector('#forceFormulaBox div[style*="overflow-x"]');
        if (!holder) return;
        const tex = FORMULA[mode] || FORMULA.compose;
        holder.innerHTML = (typeof katex !== 'undefined')
            ? katex.renderToString(tex, { throwOnError: false, displayMode: true })
            : `<div style="font-size:0.95rem;font-weight:700;">`
              + `${FORMULA_FALLBACK[mode] || FORMULA_FALLBACK.compose}</div>`;
    }

    function setupSteps() {
        if (typeof document === 'undefined') return;
        const ctrl = document.getElementById('controlPanel');
        if (!ctrl) return;

        const boxes = ctrl.querySelectorAll('.control-box');
        const fbox = boxes.length ? boxes[boxes.length - 1] : null;
        if (fbox) fbox.id = 'forceFormulaBox';

        const stepBox = document.createElement('div');
        stepBox.className = 'control-box';
        stepBox.id = 'forceStepBox';
        stepBox.style.marginTop = '12px';
        stepBox.style.display = 'flex';
        // ⚠️ `.control-box` 自己就是 flex-direction: column；只寫 display:flex
        //    不會把按鈕並排，兩顆會上下疊（1100px 高時「下一步」就掉到摺線下）。
        stepBox.style.flexDirection = 'row';
        stepBox.style.gap = '8px';
        stepBox.innerHTML =
            '<button id="prevStepBtn" style="flex:1; padding:9px 6px; background:#fff;'
          + ' color:#000; border:1px solid #000; font-weight:700; cursor:pointer;'
          + ' font-size:0.82rem;">◀ 上一步</button>'
          + '<button id="nextStepBtn" style="flex:1; padding:9px 6px; background:#000;'
          + ' color:#fff; border:none; font-weight:700; cursor:pointer;'
          + ' font-size:0.82rem;">下一步 ▶</button>';

        const predictBox = document.createElement('div');
        predictBox.className = 'control-box';
        predictBox.id = 'forcePredictBox';
        predictBox.style.display = 'none';
        predictBox.style.flexDirection = 'column';
        predictBox.style.alignItems = 'stretch';
        predictBox.style.gap = '6px';
        predictBox.style.marginTop = '12px';
        predictBox.innerHTML =
            '<div id="forcePredictTitle" style="font-weight:800;font-size:0.82rem;'
          + 'line-height:1.4;">先預測：合力是多少？</div>'
          + '<div id="forcePredictBtns" style="display:flex;gap:6px;"></div>';

        if (fbox && fbox.parentNode) {
            // 依序插在公式框前面：預測 → 上一步／下一步。
            // ⚠️ 參考節點必須已經是同一層的子節點；不能拿還沒插入的
            //    stepBox 當參考（insertBefore 會丟 NotFoundError）。
            fbox.parentNode.insertBefore(predictBox, fbox);
            fbox.parentNode.insertBefore(stepBox, fbox);
        } else {
            ctrl.appendChild(predictBox);
            ctrl.appendChild(stepBox);
        }

        document.getElementById('prevStepBtn')
            .addEventListener('click', () => jumpStep(-1));
        document.getElementById('nextStepBtn')
            .addEventListener('click', () => jumpStep(1));

        const sb = document.getElementById('startBtn');
        if (sb) sb.textContent = '自動播放 PLAY';
        const rb = document.getElementById('resetBtn');
        if (rb) rb.textContent = '回到第一步 RESET';

        setFormula(pageMode);
        refreshPredict();
    }

    function onControl(reason, panel, key) {
        if (panel) lastPanel = panel;
        if (reason === 'param') {
            // 參數一變，原本的預測就過期了。
            prediction = null;
        }
        if (reason === 'param' && key === 'mode') {
            setStep(0, panel.mode);
            setFormula(panel.mode);
        }
        if (reason === 'start') {
            prediction = null;
            setStep(0, panel.mode);
        }
        if (reason === 'reset') {
            prediction = null;
            setStep(0, panel.mode);
        }
        refreshPredict();
    }

    function onFrame(t, panel) {
        lastPanel = panel;
        pageMode = panel.mode;
        const s = Math.min(maxStep(pageMode), Math.floor(t / STEP_SECONDS));
        if (s !== pageStep) setStep(s, pageMode);
    }

    // ======================================================================
    // 組裝
    // ======================================================================

    const isCompose = pn => pn.mode === 'compose';
    const isDecompose = pn => pn.mode === 'decompose';
    const isOrtho = pn => pn.mode === 'ortho';
    const isIncline = pn => pn.mode === 'incline';
    const isSplit = pn => pn.mode === 'decompose' || pn.mode === 'ortho';

    Sc.run({
        singleToggle: true,
        formula: FORMULA.compose,
        formulaFallback: FORMULA_FALLBACK.compose,

        controls: {
            selects: [{
                key: 'mode', label: '模式', def: 'compose',
                options: [
                    { v: 'compose', t: '合成（兩力 → 合力）' },
                    { v: 'decompose', t: '分解（指定方向）' },
                    { v: 'ortho', t: '正交分解' },
                    { v: 'incline', t: '斜面重力分解' },
                ],
            }],
            sliders: [
                { key: 'f1', label: '分力 F₁', unit: 'N',
                  min: 1, max: 10, step: 0.5, def: 6, when: isCompose },
                { key: 'f2', label: '分力 F₂', unit: 'N',
                  min: 1, max: 10, step: 0.5, def: 5, when: isCompose },
                { key: 'thetaC', label: '夾角 θ', unit: '°',
                  min: 0, max: 180, step: 1, def: 60, when: isCompose },

                { key: 'F', label: '力 F', unit: 'N',
                  min: 1, max: 20, step: 0.5, def: 10, when: isSplit },
                { key: 'alpha', label: '方向 α', unit: '°',
                  min: -90, max: 90, step: 1, def: 50, when: isSplit },
                { key: 'd1', label: '方向 e₁', unit: '°',
                  min: 0, max: 180, step: 1, def: 20, when: isDecompose },
                { key: 'd2', label: '方向 e₂', unit: '°',
                  min: 0, max: 180, step: 1, def: 80, when: isDecompose },

                { key: 'm', label: '質量 m', unit: 'kg',
                  min: 1, max: 10, step: 0.5, def: 5, when: isIncline },
                { key: 'incTheta', label: '斜面角 θ', unit: '°',
                  min: 10, max: 45, step: 1, def: 30, when: isIncline },
            ],
        },

        cards: [
            // 合成
            { label: '分力 F₁', id: 'cardC1', unit: 'N', when: isCompose },
            { label: '分力 F₂', id: 'cardC2', unit: 'N', when: isCompose },
            { label: '夾角 θ', id: 'cardCt', unit: '°', when: isCompose },
            { label: '合力 F', id: 'cardCF', unit: 'N', highlight: true, when: isCompose },
            { label: '合力方向 α', id: 'cardCa', unit: '°', highlight: true, when: isCompose },
            { label: '檢查', id: 'cardCchk', unit: '', when: isCompose },

            // 指定方向分解
            { label: '原力 F', id: 'cardDF', unit: 'N', when: isDecompose },
            { label: '原力方向 α', id: 'cardDa', unit: '°', when: isDecompose },
            { label: '分力 F₁', id: 'cardD1', unit: 'N', highlight: true, when: isDecompose },
            { label: '分力 F₂', id: 'cardD2', unit: 'N', highlight: true, when: isDecompose },
            { label: '兩方向夾角', id: 'cardDang', unit: '°', when: isDecompose },
            { label: '檢查', id: 'cardDchk', unit: '', when: isDecompose },

            // 正交分解
            { label: '原力 F', id: 'cardOF', unit: 'N', when: isOrtho },
            { label: '方向 α', id: 'cardOa', unit: '°', when: isOrtho },
            { label: '水平分量 Fx', id: 'cardOx', unit: 'N', highlight: true, when: isOrtho },
            { label: '豎直分量 Fy', id: 'cardOy', unit: 'N', highlight: true, when: isOrtho },
            { label: '回算合力', id: 'cardOR', unit: 'N', when: isOrtho },
            { label: '檢查', id: 'cardOchk', unit: '', when: isOrtho },

            // 斜面
            { label: '質量 m', id: 'cardIm', unit: 'kg', when: isIncline },
            { label: '斜面角 θ', id: 'cardIth', unit: '°', when: isIncline },
            { label: '重力 W', id: 'cardIW', unit: 'N', when: isIncline },
            { label: '沿斜面', id: 'cardIal', unit: 'N', highlight: true, when: isIncline },
            { label: '垂直斜面', id: 'cardIpe', unit: 'N', highlight: true, when: isIncline },
            { label: '檢查', id: 'cardIchk', unit: '', when: isIncline },
        ],

        model,
        values,
        titleText,
        titleScale: 1.3,
        onControl,
        onFrame,

        draw(p, view, t, panel, st) {
            // 初始那幾幀還沒有任何控制事件，lastPanel 仍空著；第一次拿到
            // panel 時補一次 refreshPredict，否則第 1 步的預測方塊不會出現。
            if (lastPanel !== panel) {
                lastPanel = panel;
                refreshPredict();
            }
            if (st.mode === 'decompose') drawDecompose(p, view, st);
            else if (st.mode === 'ortho') drawOrtho(p, view, st);
            else if (st.mode === 'incline') drawIncline(p, view, st);
            else drawCompose(p, view, st);

            Fs.textW(p, view, 74, 96, MODE_LABELS[st.mode] || '',
                     17, C.MUTE, p.LEFT);
            Fs.badgeW(p, view, 826, 96,
                      `步驟 ${st.step + 1}/${st.maxStep + 1}`,
                      { size: 17, col: C.INK, align: 'right' });
        },
    });

    if (typeof document !== 'undefined') setupSteps();

    // ======================================================================
    // 給 headless 驗證器的出口
    // ======================================================================
    if (typeof window !== 'undefined') {
        window.__page = {
            WORLD, F_SCALE, W_SCALE, STEP_SECONDS,
            COMPOSE_O, DECOMPOSE_O, ORTHO_O, INCLINE_C,
            STEPS, MODE_LABELS,
            maxStep, stepCaption,
            composeState, decomposeState, orthoState, inclineState,
            predictOptions, predictVerdict,
            model, values, titleText, onControl, onFrame,
            composeLabels, decomposeLabels, orthoLabels, inclineLabels,
            compassPoint, decomposePoints, angleAt, triangleAngles,
            triangleRows, triangleFormulas, triangleVertexLabels, TRI_FORMULA,
            getStep: () => pageStep,
            getMode: () => pageMode,
        };
    }

    return {
        WORLD, F_SCALE, W_SCALE,
        STEPS, maxStep, stepCaption,
        composeState, decomposeState, orthoState, inclineState,
        predictOptions, predictVerdict,
        model, values, titleText,
        composeLabels, decomposeLabels, orthoLabels, inclineLabels,
        compassPoint, decomposePoints, angleAt, triangleAngles,
        triangleRows, triangleFormulas, triangleVertexLabels, TRI_FORMULA,
    };
})();
