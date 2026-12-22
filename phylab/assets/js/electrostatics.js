/**
 * ⚡ 靜電：庫侖定律與電場
 *
 * 這一頁把「電荷之間的力」和「電場」放在同一張桌子上，三個主題各自回答
 * 一個問題：
 *
 *   ① 庫侖定律（兩個點電荷）：兩個電荷之間有多大、什麼方向的力？
 *      F = k|q₁q₂|/r²。同號相斥、異號相吸；兩邊的箭頭一樣長（牛頓第三定律）。
 *   ② 電場與場線（一個點電荷）：把一個測試點放在離場源 r 的地方，場有多強？
 *      E = k|Q|/r²。箭頭向外或向內；距離加倍，E 只剩 1/4。
 *   ③ 平行板（均勻電場）：兩塊帶電平板之間 E = V/d，處處相同——
 *      和點電荷的 1/r² 形成對照。一個 +1 μC 的電荷在那裡受到 F = qE。
 *
 * ⚠️ **物理只有一份。** `coulombForce()`、`fieldStrength()`、
 *    `parallelPlateField()` 是三個主題唯一的公式出口；畫面、卡片、底部黑條
 *    全部讀 `model()` 回傳的同一份 `st`。驗證器直接餵這幾支參數，
 *    並與「用 SI 單位硬算」的獨立算式對照。
 *
 * ⚠️ **箭頭長度與力成正比，所以觸發範圍是量出來的。** 庫侖力的最大／最小
 *    比值是 q₁q₂（最大 4×4、最小 2×2 → 4 倍）乘上 1/r²（0.2→0.35 m →
 *    (0.35/0.2)² ≈ 3.06 倍），共約 12.25 倍。F_SCALE 讓最大箭頭是 138 個
 *    世界單位、最小 11 個；而且吸引時兩支箭頭都畫在兩電荷之間的縫裡，
 *    所以必須保證「兩支箭頭的總長 ≤ 兩電荷表面的距離 − 餘裕」——
 *    驗證器 ④ 逐格掃描守這條不等式。同一條界限也讓斥力箭頭不會飛出世界。
 *
 * ⚠️ **電場模式的測試點固定在場源的 +x 方向**，箭頭指向沿這條線（正電荷
 *    向外、負電荷向內）。負電荷時箭頭會往回指向場源，所以 E_SCALE 必須
 *    保證「最長的箭頭不會刺穿場源電荷」——用的是最小探測距離 0.3 m 的
 *    世界距離（120 單位）減掉電荷半徑與餘裕。驗證器 ⑤ 掃全範圍。
 *
 * ⚠️ **平行板的力箭頭從板間中央的 +1 μC 電荷出發，必須留在下極板之前。**
 *    板距 d 的世界距離是 `plateSep(d) = 60 + 70d`；最小板距 2 cm 時，
 *    電荷到下極板內面的距離是 92 個世界單位，最大箭頭是 80，所以留得下
 *    12 個單位。驗證器 ⑥ 守著它。
 *
 * 場景骨架（控制面板、卡片、底部標題列、p5 生命週期）在 `lab-scene.js`。
 * 這一頁的物理只有這裡用得到，所以不另外開 `*-kit.js`——直接匯出到
 * `window.__page` 給驗證器（和 23 水平拋射、35 回聲測距同一條判準）。
 */

var Electrostatics = (function () {
    'use strict';

    const Sc = LabScene;

    // ======================================================================
    // 邏輯世界（900 × 900，沿用 LabScene 的那一組）
    // ======================================================================
    const WORLD = 900;
    const MID = WORLD / 2;

    // 庫侖常數（N·m²/C²）與 μC → C
    const K = 8.99e9;
    const MU = 1e-6;

    // ======================================================================
    // 配色
    // ======================================================================
    const C_POS   = [220, 38, 38];     // 正電荷／正極板（紅）
    const C_NEG   = [37, 99, 235];     // 負電荷／負極板（藍）
    const C_FORCE = [234, 88, 12];     // 力（橘）
    const C_FIELD = [22, 163, 74];     // 電場／場線（綠）
    const C_INK   = [15, 23, 42];
    const C_MUTE  = [148, 163, 184];
    const C_TEST_FILL = [255, 247, 237];

    const C_PLATE_POS = [254, 226, 226];
    const C_PLATE_NEG = [219, 234, 254];

    // ======================================================================
    // 各模式的幾何常數（全部是量出來的，見檔頭）
    // ======================================================================

    // ---- ① 庫侖定律 ----
    const CHARGE_Y = 360;          // 兩個電荷的中心線
    const CHARGE_R = 26;           // 電荷圓半徑
    const Q_MIN = 2, Q_MAX = 4, Q_STEP = 0.5;
    const Q1_DEF = 3, Q2_DEF = 2;  // 電荷量大小（μC）
    const R_MIN = 0.2, R_MAX = 0.35, R_STEP = 0.01, R_DEF = 0.25; // 距離（m）
    const SEP_BASE = 160, SEP_PER_M = 900;  // 世界距離 = 160 + 900r（340…475）
    const F_SCALE = 38.5;          // 每牛頓畫幾個世界單位
    const F_LABEL_DY = 58;         // F₁／F₂ 徽章在箭頭上方多遠
    const CHARGE_LABEL_DY = 82;    // 電荷量徽章在電荷下方多遠
    const DIM_DY = 164;            // 距離標註線在中心線下方多遠
    const TOP_LABEL_Y = 110;       // 頂端那顆合力說明的 y

    // ---- ② 電場與場線 ----
    const FIELD_CX = 420, FIELD_CY = 400;
    const FIELD_CHARGE_R = 26;
    const QS_MIN = 2, QS_MAX = 4, QS_STEP = 0.5, QS_DEF = 3;   // 場源大小（μC）
    const RP_MIN = 0.3, RP_MAX = 0.5, RP_STEP = 0.01, RP_DEF = 0.3; // 測試點距離（m）
    const FIELD_SCALE = 400;       // 一公尺幾個世界單位（探測距離 120…200）
    const FIELD_R_IN = 36;         // 場線起點半徑（電荷外 10）
    const FIELD_R_OUT = 270;       // 場線終點半徑
    const PROBE_LABEL_DY = 44;     // P 徽章在測試點下方多遠
    const READOUT_X = 44, READOUT_Y = 70;  // 左上角讀數徽章（靠左對齊）

    // ---- ③ 平行板均勻電場 ----
    const PLATE_X1 = 240, PLATE_X2 = 660, PLATE_CX = 450, PLATE_CY = 400;
    const PLATE_THICK = 16;
    const PLATE_BASE = 60, PLATE_PER_CM = 70; // 板距（世界）= 60 + 70d(cm)
    const V_MIN = 50, V_MAX = 150, V_STEP = 5, V_DEF = 100;   // 電壓（V）
    const D_MIN = 2, D_MAX = 4, D_STEP = 0.2, D_DEF = 3;      // 板距（cm）
    const DIM_X = 190;             // 板距標註線的 x（在板子左邊）
    const TEST_R = 16;             // 測試電荷（+1 μC）的半徑
    const READOUT_F_DY = 44;       // 第二行讀數在第一名下方多遠
    const PLATE_LINE_XS = [270, 320, 370, 420, 480, 530, 580, 630];
    const FIELD_ANGLES = [];
    for (let k = 0; k < 12; k++) FIELD_ANGLES.push((k * 30 + 15) * Math.PI / 180);

    // ======================================================================
    // 純物理（Node 直接讀得到，沒有 DOM、沒有 p5）
    // ======================================================================

    /**
     * 庫侖力的大小（N）。q₁、q₂ 用 μC（可帶正負號，這支只看乘積的絕對值），
     * r 用公尺。同號相斥、異號相吸，大小都一樣。
     */
    function coulombForce(q1, q2, r) {
        return K * Math.abs(q1 * q2) * MU * MU / (r * r);
    }

    /** 點電荷的電場強度（N/C）：q 用 μC（帶號），回傳大小。 */
    function fieldStrength(q, r) {
        return K * Math.abs(q) * MU / (r * r);
    }

    /**
     * 點電荷在 (x, y) 的電場向量（N/C）。原點在電荷位置、x/y 用公尺；
     * 分量帶方向——負電荷會把向量反向。驗證器用它檢查「向內／向外」。
     */
    function fieldVector(q, x, y) {
        const r = Math.hypot(x, y);
        if (r === 0) return { ex: 0, ey: 0, E: 0 };
        const E = fieldStrength(q, r);
        const s = q < 0 ? -1 : 1;
        return { ex: s * E * x / r, ey: s * E * y / r, E };
    }

    /** 平行板之間的均勻電場（V/m）：E = V/d，d 用 cm。 */
    function parallelPlateField(V, dCm) {
        return V / (dCm / 100);
    }

    /** 電荷 q（μC）在電場 E（N/C）中受到的力（N）。 */
    function testChargeForce(E, q) {
        return Math.abs(q) * MU * E;
    }

    // 依上面的範圍算出來的兩個箭頭比例。用公式算，不寫死 magic number。
    const E_SCALE = 78 / fieldStrength(QS_MAX, RP_MIN);       // 電場箭頭：最多 78 世界單位
    const FPLATE_SCALE = 80 / testChargeForce(parallelPlateField(V_MAX, D_MIN), 1);

    // ---- 數字顯示 ----
    const SUP = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³',
                  '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

    /** 科學記號，例如 2.20×10⁵。 */
    function sci(v, d) {
        if (!isFinite(v) || v === 0) return '0';
        const s = v.toExponential(d == null ? 2 : d);
        const parts = s.split('e');
        const exp = parseInt(parts[1], 10);
        const sup = String(exp).split('').map(c => SUP[c] || c).join('');
        return `${parts[0]}×10${sup}`;
    }

    /** 帶正負號的電荷量字串：+3.0 / −2.0。 */
    function signedStr(q) {
        return `${q >= 0 ? '+' : '−'}${Math.abs(q).toFixed(1)}`;
    }

    /** 兩個電荷之間的世界距離（世界單位）。 */
    function sepWorld(r) { return SEP_BASE + SEP_PER_M * r; }

    /** 兩塊極板中心之間的世界距離（世界單位）。 */
    function plateSep(dCm) { return PLATE_BASE + PLATE_PER_CM * dCm; }

    // ======================================================================
    // 三個模式的狀態（純函式，畫面與卡片共用同一份）
    // ======================================================================

    function buildCoulomb(panel) {
        const r = panel.r;
        const same = panel.sign === 'same';
        const q1 = panel.q1;                     // 一律正電
        const q2 = same ? panel.q2 : -panel.q2;  // 異號時第二顆是負電
        const repel = same;
        const F = coulombForce(q1, q2, r);
        const len = F * F_SCALE;
        const sep = sepWorld(r);
        const xL = MID - sep / 2, xR = MID + sep / 2;

        // 箭尾在電荷表面上，箭尖指向受力的方向。
        const leftArrow = repel
            ? { x1: xL - CHARGE_R, y1: CHARGE_Y, x2: xL - CHARGE_R - len, y2: CHARGE_Y }
            : { x1: xL + CHARGE_R, y1: CHARGE_Y, x2: xL + CHARGE_R + len, y2: CHARGE_Y };
        const rightArrow = repel
            ? { x1: xR + CHARGE_R, y1: CHARGE_Y, x2: xR + CHARGE_R + len, y2: CHARGE_Y }
            : { x1: xR - CHARGE_R, y1: CHARGE_Y, x2: xR - CHARGE_R - len, y2: CHARGE_Y };

        const dimY = CHARGE_Y + DIM_DY;
        return {
            mode: 'coulomb',
            q1, q2, r, same, repel, F, len, sep, xL, xR, dimY,
            q1Pos: true, q2Pos: q2 >= 0,
            leftArrow, rightArrow,
            labels: {
                f1: { x: (leftArrow.x1 + leftArrow.x2) / 2, y: CHARGE_Y - F_LABEL_DY,
                      text: 'F₁', size: 13, col: C_FORCE },
                f2: { x: (rightArrow.x1 + rightArrow.x2) / 2, y: CHARGE_Y - F_LABEL_DY,
                      text: 'F₂', size: 13, col: C_FORCE },
                q1: { x: xL, y: CHARGE_Y + CHARGE_LABEL_DY,
                      text: `q₁ = ${signedStr(q1)} μC`, size: 14, col: C_POS },
                q2: { x: xR, y: CHARGE_Y + CHARGE_LABEL_DY,
                      text: `q₂ = ${signedStr(q2)} μC`, size: 14,
                      col: q2 >= 0 ? C_POS : C_NEG },
                dist: { x: MID, y: dimY, text: `r = ${r.toFixed(2)} m`,
                        size: 14, col: C_INK },
                top: { x: MID, y: TOP_LABEL_Y,
                       text: `${repel ? '同號相斥' : '異號相吸'}：F₁ = F₂ = ${F.toFixed(2)} N`,
                       size: 16, col: C_FORCE },
            },
        };
    }

    function buildField(panel) {
        const polarity = panel.polarity === 'minus' ? 'minus' : 'plus';
        const Q = polarity === 'minus' ? -panel.qs : panel.qs;
        const r = panel.rp;
        const E = fieldStrength(Q, r);
        const len = E * E_SCALE;
        const probe = { x: FIELD_CX + r * FIELD_SCALE, y: FIELD_CY };
        const dir = polarity === 'minus' ? -1 : 1;
        const arrow = {
            x1: probe.x, y1: probe.y,
            x2: probe.x + dir * len, y2: probe.y,
        };
        return {
            mode: 'field',
            polarity, Q, qs: panel.qs, r, E, len, dir, probe, arrow,
            E2: fieldStrength(Q, 2 * r),
            Er2: E * r * r,
            labels: {
                readout: { x: READOUT_X, y: READOUT_Y, align: 'left',
                           text: `E = ${sci(E, 2)} N/C（${dir > 0 ? '向外' : '向內'}）`,
                           size: 16, col: C_FIELD },
                p: { x: probe.x, y: probe.y + PROBE_LABEL_DY,
                     text: 'P', size: 13, col: C_INK },
            },
        };
    }

    function buildPlate(panel) {
        const V = panel.V, dCm = panel.d;
        const E = parallelPlateField(V, dCm);
        const F = testChargeForce(E, 1);          // 測試電荷固定 +1 μC
        const len = F * FPLATE_SCALE;
        const sep = plateSep(dCm);
        const topY = PLATE_CY - sep / 2;
        const botY = PLATE_CY + sep / 2;
        const topInner = topY + PLATE_THICK / 2;
        const botInner = botY - PLATE_THICK / 2;
        const charge = { x: PLATE_CX, y: PLATE_CY, r: TEST_R };
        const arrow = {
            x1: charge.x, y1: charge.y,
            x2: charge.x, y2: charge.y + len,
        };
        return {
            mode: 'plates',
            V, dCm, E, F, len, sep, topY, botY, topInner, botInner,
            charge, arrow,
            perCm: V / dCm,
            labels: {
                readoutE: { x: READOUT_X, y: READOUT_Y, align: 'left',
                            text: `E = ${sci(E, 2)} V/m（向下）`,
                            size: 16, col: C_FIELD },
                readoutF: { x: READOUT_X, y: READOUT_Y + READOUT_F_DY, align: 'left',
                            text: `+1 μC 受力 F = ${sci(F, 2)} N（向下）`,
                            size: 14, col: C_FORCE },
                topPlate: { x: PLATE_X2 + 16, y: topY, align: 'left',
                            text: '＋極板', size: 14, col: C_POS },
                botPlate: { x: PLATE_X2 + 16, y: botY, align: 'left',
                            text: '−極板', size: 14, col: C_NEG },
                dist: { x: DIM_X, y: PLATE_CY, text: `d = ${dCm.toFixed(1)} cm`,
                        size: 14, col: C_INK },
            },
        };
    }

    function model(t, panel) {
        if (panel.mode === 'field') return buildField(panel);
        if (panel.mode === 'plates') return buildPlate(panel);
        return buildCoulomb(panel);
    }

    // ======================================================================
    // 卡片與底部黑條
    // ======================================================================

    function values(t, panel, st) {
        if (st.mode === 'field') {
            return {
                cardE: sci(st.E, 2),
                cardDirB: st.dir > 0 ? '向外（離開正電荷）' : '向內（指向負電荷）',
                cardQs: `${signedStr(st.Q)}`,
                cardRp: st.r.toFixed(2),
                cardE2: sci(st.E2, 2),
                cardEr2: sci(st.Er2, 2),
            };
        }
        if (st.mode === 'plates') {
            return {
                cardEp: sci(st.E, 2),
                cardVp: st.V.toFixed(0),
                cardDp: st.dCm.toFixed(1),
                cardFp: sci(st.F, 2),
                cardPerCm: st.perCm.toFixed(1),
                cardDirC: '向下（＋ → −）',
            };
        }
        return {
            cardF: st.F.toFixed(2),
            cardDirA: st.repel ? '互相推開（相斥）' : '互相拉近（相吸）',
            cardQ1: signedStr(st.q1),
            cardQ2: signedStr(st.q2),
            cardR: st.r.toFixed(2),
            cardProd: Math.abs(st.q1 * st.q2).toFixed(1),
        };
    }

    function titleText(t, panel, st) {
        if (st.mode === 'field') {
            return `E = ${sci(st.E, 2)} N/C（${st.dir > 0 ? '向外' : '向內'}）　`
                 + `距離加倍，E 只剩 1/4`;
        }
        if (st.mode === 'plates') {
            return `E = V / d = ${st.E.toFixed(0)} V/m　`
                 + `兩板之間場線等距、E 處處相同`;
        }
        return `庫侖力 F = ${st.F.toFixed(2)} N（${st.repel ? '相斥' : '相吸'}）　`
             + `距離加倍，力只剩 1/4`;
    }

    // ======================================================================
    // 「開始」＝自動演示：每一個模式慢慢來回掃一個滑桿
    // ----------------------------------------------------------------------
    // ⚠️ 這一頁是準靜態的（沒有隨時間演化的物理），但 LabScene 的 START 按鈕
    //    是無條件長出來的。所以照 認識力那一頁的做法，把按鈕改叫「自動演示」，
    //    由 onFrame 用 panel.set() 推動一個有教學意義的滑桿——
    //    `panel.set()` 不會觸發 change()，所以不會把模擬停掉或清掉狀態。
    // ======================================================================

    function roundTo(v, step) {
        const k = Math.round(v / step);
        return +(k * step).toFixed(6);
    }

    function osc(t, period, min, max) {
        const f = 0.5 - 0.5 * Math.cos(2 * Math.PI * t / period);
        return min + (max - min) * f;
    }

    function onFrame(t, panel) {
        if (panel.mode === 'coulomb') {
            const r = roundTo(osc(t, 10, R_MIN, R_MAX), R_STEP);
            if (panel.r !== r) panel.set('r', r);
            return;
        }
        if (panel.mode === 'field') {
            const rp = roundTo(osc(t, 8, RP_MIN, RP_MAX), RP_STEP);
            if (panel.rp !== rp) panel.set('rp', rp);
            return;
        }
        const V = roundTo(osc(t, 8, V_MIN, V_MAX), V_STEP);
        if (panel.V !== V) panel.set('V', V);
    }

    // ======================================================================
    // 繪圖小工具（全部吃**世界座標**，像素換算只發生在裡面）
    // ======================================================================

    function fillW(p, view, col, a) {
        p.fill(col[0], col[1], col[2], a == null ? 255 : a);
    }
    function strokeW(p, view, col, w, a) {
        p.stroke(col[0], col[1], col[2], a == null ? 255 : a);
        p.strokeWeight(w);
    }

    function rectW(p, view, x1, y1, x2, y2) {
        const sx = view.toScreenX(Math.min(x1, x2));
        const sy = view.toScreenY(Math.min(y1, y2));
        p.rect(sx, sy, view.len(Math.abs(x2 - x1)), view.len(Math.abs(y2 - y1)));
    }

    function roundRectW(p, view, x1, y1, x2, y2, r) {
        const sx = view.toScreenX(Math.min(x1, x2));
        const sy = view.toScreenY(Math.min(y1, y2));
        p.rect(sx, sy, view.len(Math.abs(x2 - x1)), view.len(Math.abs(y2 - y1)),
               view.len(r));
    }

    function dashW(p, view, x1, y1, x2, y2, col, w, a, pattern) {
        const ctx = p.drawingContext;
        const on = !!ctx.setLineDash;
        if (on) ctx.setLineDash(pattern || [view.len(9, 4), view.len(7, 3)]);
        strokeW(p, view, col, w, a);
        p.line(view.toScreenX(x1), view.toScreenY(y1),
               view.toScreenX(x2), view.toScreenY(y2));
        if (on) ctx.setLineDash([]);
    }

    /** 箭頭（世界座標）。長度不足就不畫。 */
    function arrowW(p, view, x1, y1, x2, y2, col, w, a) {
        const ax = view.toScreenX(x1), ay = view.toScreenY(y1);
        const bx = view.toScreenX(x2), by = view.toScreenY(y2);
        const dx = bx - ax, dy = by - ay;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 4) return;
        const head = Math.min(len * 0.45, view.len(14, 8));
        const ang = Math.atan2(dy, dx);
        strokeW(p, view, col, w, a);
        p.line(ax, ay, bx - head * Math.cos(ang), by - head * Math.sin(ang));
        p.noStroke();
        fillW(p, view, col, a);
        p.triangle(bx, by,
            bx - head * Math.cos(ang - 0.42), by - head * Math.sin(ang - 0.42),
            bx - head * Math.cos(ang + 0.42), by - head * Math.sin(ang + 0.42));
    }

    /** 白底彩框數值徽章。`Sc.badge()` 吃畫布像素，這裡換算世界座標。 */
    function badgeW(p, view, wx, wy, text, o) {
        Sc.badge(p, view, view.toScreenX(wx), view.toScreenY(wy), text, o);
    }

    function drawCharge(p, view, wx, wy, r, col, sign) {
        const sx = view.toScreenX(wx), sy = view.toScreenY(wy);
        p.noStroke();
        fillW(p, view, col);
        p.ellipse(sx, sy, view.len(r * 2), view.len(r * 2));
        p.noFill();
        p.stroke(255);
        p.strokeWeight(view.len(2.6, 1.5));
        p.ellipse(sx, sy, view.len(r * 2), view.len(r * 2));
        p.noStroke();
        p.fill(255);
        p.textAlign(p.CENTER, p.CENTER);
        p.textStyle(p.BOLD);
        p.textSize(view.len(r * 1.25, 12));
        p.text(sign, sx, sy);
    }

    // ======================================================================
    // 畫面
    // ======================================================================

    function drawCoulomb(p, view, st) {
        // 兩電荷之間的距離標註線
        strokeW(p, view, C_MUTE, view.len(1.6, 1), 230);
        p.line(view.toScreenX(st.xL), view.toScreenY(st.dimY),
               view.toScreenX(st.xR), view.toScreenY(st.dimY));
        for (const xx of [st.xL, st.xR]) {
            p.line(view.toScreenX(xx), view.toScreenY(st.dimY - 10),
                   view.toScreenX(xx), view.toScreenY(st.dimY + 10));
        }

        // 兩支力箭頭（等長、反方向：牛頓第三定律）
        const aw = view.len(3.4, 2);
        arrowW(p, view, st.leftArrow.x1, st.leftArrow.y1,
               st.leftArrow.x2, st.leftArrow.y2, C_FORCE, aw, 255);
        arrowW(p, view, st.rightArrow.x1, st.rightArrow.y1,
               st.rightArrow.x2, st.rightArrow.y2, C_FORCE, aw, 255);

        // 電荷畫在箭尾上面，接縫才乾淨
        drawCharge(p, view, st.xL, CHARGE_Y, CHARGE_R, C_POS, '+');
        drawCharge(p, view, st.xR, CHARGE_Y, CHARGE_R,
                   st.q2Pos ? C_POS : C_NEG, st.q2Pos ? '+' : '−');

        const L = st.labels;
        badgeW(p, view, L.f1.x, L.f1.y, L.f1.text, { size: L.f1.size, col: L.f1.col });
        badgeW(p, view, L.f2.x, L.f2.y, L.f2.text, { size: L.f2.size, col: L.f2.col });
        badgeW(p, view, L.q1.x, L.q1.y, L.q1.text, { size: L.q1.size, col: L.q1.col });
        badgeW(p, view, L.q2.x, L.q2.y, L.q2.text, { size: L.q2.size, col: L.q2.col });
        badgeW(p, view, L.dist.x, L.dist.y, L.dist.text,
               { size: L.dist.size, col: L.dist.col });
        badgeW(p, view, L.top.x, L.top.y, L.top.text, { size: L.top.size, col: L.top.col });
    }

    function drawField(p, view, st) {
        // 12 條放射狀場線：正電荷箭頭朝外、負電荷箭頭朝內
        const lw = view.len(2.2, 1.4);
        for (const a of FIELD_ANGLES) {
            const ca = Math.cos(a), sa = Math.sin(a);
            const xi = FIELD_CX + ca * FIELD_R_IN, yi = FIELD_CY + sa * FIELD_R_IN;
            const xo = FIELD_CX + ca * FIELD_R_OUT, yo = FIELD_CY + sa * FIELD_R_OUT;
            if (st.dir > 0) arrowW(p, view, xi, yi, xo, yo, C_FIELD, lw, 160);
            else arrowW(p, view, xo, yo, xi, yi, C_FIELD, lw, 160);
        }

        drawCharge(p, view, FIELD_CX, FIELD_CY, FIELD_CHARGE_R,
                   st.Q >= 0 ? C_POS : C_NEG, st.Q >= 0 ? '+' : '−');

        // 測試點 P 與那一點的電場向量
        arrowW(p, view, st.arrow.x1, st.arrow.y1, st.arrow.x2, st.arrow.y2,
               C_FIELD, view.len(3.6, 2.2), 255);
        const sx = view.toScreenX(st.probe.x), sy = view.toScreenY(st.probe.y);
        p.noStroke();
        fillW(p, view, C_INK);
        p.ellipse(sx, sy, view.len(10, 4), view.len(10, 4));

        const L = st.labels;
        badgeW(p, view, L.readout.x, L.readout.y, L.readout.text,
               { size: L.readout.size, col: L.readout.col, align: 'left' });
        badgeW(p, view, L.p.x, L.p.y, L.p.text, { size: L.p.size, col: L.p.col });
    }

    function drawPlates(p, view, st) {
        // 兩塊極板
        const halfT = PLATE_THICK / 2;
        p.noStroke();
        fillW(p, view, C_PLATE_POS);
        roundRectW(p, view, PLATE_X1, st.topY - halfT, PLATE_X2, st.topY + halfT, 6);
        strokeW(p, view, C_POS, view.len(2.4, 1.5));
        p.noFill();
        roundRectW(p, view, PLATE_X1, st.topY - halfT, PLATE_X2, st.topY + halfT, 6);

        p.noStroke();
        fillW(p, view, C_PLATE_NEG);
        roundRectW(p, view, PLATE_X1, st.botY - halfT, PLATE_X2, st.botY + halfT, 6);
        strokeW(p, view, C_NEG, view.len(2.4, 1.5));
        p.noFill();
        roundRectW(p, view, PLATE_X1, st.botY - halfT, PLATE_X2, st.botY + halfT, 6);

        // 均勻電場：八條等距、等長的向下箭頭
        for (const x of PLATE_LINE_XS) {
            arrowW(p, view, x, st.topInner, x, st.botInner,
                   C_FIELD, view.len(2.4, 1.5), 170);
        }

        // +1 μC 測試電荷受到的力（向下）
        arrowW(p, view, st.arrow.x1, st.arrow.y1, st.arrow.x2, st.arrow.y2,
               C_FORCE, view.len(4, 2.4), 255);

        // 測試電荷
        const sx = view.toScreenX(st.charge.x), sy = view.toScreenY(st.charge.y);
        p.noStroke();
        fillW(p, view, C_TEST_FILL);
        p.ellipse(sx, sy, view.len(TEST_R * 2), view.len(TEST_R * 2));
        p.noFill();
        strokeW(p, view, C_FORCE, view.len(2.8, 1.8));
        p.ellipse(sx, sy, view.len(TEST_R * 2), view.len(TEST_R * 2));
        p.noStroke();
        p.fill(C_FORCE[0], C_FORCE[1], C_FORCE[2]);
        p.textAlign(p.CENTER, p.CENTER);
        p.textStyle(p.BOLD);
        p.textSize(view.len(19, 11));
        p.text('+', sx, sy);

        // 板距 d 的標註線（在極板左邊）
        strokeW(p, view, C_MUTE, view.len(1.8, 1.2), 230);
        p.line(view.toScreenX(DIM_X), view.toScreenY(st.topY),
               view.toScreenX(DIM_X), view.toScreenY(st.botY));
        for (const yy of [st.topY, st.botY]) {
            p.line(view.toScreenX(DIM_X - 10), view.toScreenY(yy),
                   view.toScreenX(DIM_X + 10), view.toScreenY(yy));
        }

        const L = st.labels;
        badgeW(p, view, L.readoutE.x, L.readoutE.y, L.readoutE.text,
               { size: L.readoutE.size, col: L.readoutE.col, align: 'left' });
        badgeW(p, view, L.readoutF.x, L.readoutF.y, L.readoutF.text,
               { size: L.readoutF.size, col: L.readoutF.col, align: 'left' });
        badgeW(p, view, L.topPlate.x, L.topPlate.y, L.topPlate.text,
               { size: L.topPlate.size, col: L.topPlate.col, align: 'left' });
        badgeW(p, view, L.botPlate.x, L.botPlate.y, L.botPlate.text,
               { size: L.botPlate.size, col: L.botPlate.col, align: 'left' });
        badgeW(p, view, L.dist.x, L.dist.y, L.dist.text,
               { size: L.dist.size, col: L.dist.col });
    }

    function draw(p, view, t, panel, sol, state) {
        const st = state || sol;
        if (st.mode === 'field') drawField(p, view, st);
        else if (st.mode === 'plates') drawPlates(p, view, st);
        else drawCoulomb(p, view, st);
    }

    // ======================================================================
    // 組裝
    // ======================================================================

    Sc.run({
        formula: '\\begin{aligned} F &= k\\,\\dfrac{|q_1 q_2|}{r^2} \\\\ '
               + 'E &= \\dfrac{k|Q|}{r^2} \\\\ '
               + 'E &= \\dfrac{V}{d} \\\\ '
               + 'F &= qE \\end{aligned}',
        formulaFallback: 'F = k q₁q₂ / r²　E = kQ / r²　E = V / d　F = qE',

        controls: {
            selects: [
                {
                    key: 'mode', label: '主題', def: 'coulomb',
                    options: [
                        { v: 'coulomb', t: '庫侖定律：兩個點電荷' },
                        { v: 'field',   t: '電場與場線：一個點電荷' },
                        { v: 'plates',  t: '平行板：均勻電場' },
                    ],
                },
                {
                    key: 'sign', label: '電性', def: 'same',
                    when: pn => pn.mode === 'coulomb',
                    options: [
                        { v: 'same',     t: '同號（相斥，＋＋）' },
                        { v: 'opposite', t: '異號（相吸，＋−）' },
                    ],
                },
                {
                    key: 'polarity', label: '場源電性', def: 'plus',
                    when: pn => pn.mode === 'field',
                    options: [
                        { v: 'plus',  t: '正電荷（＋）' },
                        { v: 'minus', t: '負電荷（−）' },
                    ],
                },
            ],
            sliders: [
                { key: 'q1', label: 'q₁ 大小', unit: 'μC',
                  min: Q_MIN, max: Q_MAX, step: Q_STEP, def: Q1_DEF, dec: 1,
                  when: pn => pn.mode === 'coulomb' },
                { key: 'q2', label: 'q₂ 大小', unit: 'μC',
                  min: Q_MIN, max: Q_MAX, step: Q_STEP, def: Q2_DEF, dec: 1,
                  when: pn => pn.mode === 'coulomb' },
                { key: 'r', label: '距離 r', unit: 'm',
                  min: R_MIN, max: R_MAX, step: R_STEP, def: R_DEF, dec: 2,
                  when: pn => pn.mode === 'coulomb' },
                { key: 'qs', label: '場源電荷 Q', unit: 'μC',
                  min: QS_MIN, max: QS_MAX, step: QS_STEP, def: QS_DEF, dec: 1,
                  when: pn => pn.mode === 'field' },
                { key: 'rp', label: '測試點距離 r', unit: 'm',
                  min: RP_MIN, max: RP_MAX, step: RP_STEP, def: RP_DEF, dec: 2,
                  when: pn => pn.mode === 'field' },
                { key: 'V', label: '電壓 V', unit: 'V',
                  min: V_MIN, max: V_MAX, step: V_STEP, def: V_DEF, dec: 0,
                  when: pn => pn.mode === 'plates' },
                { key: 'd', label: '板距 d', unit: 'cm',
                  min: D_MIN, max: D_MAX, step: D_STEP, def: D_DEF, dec: 1,
                  when: pn => pn.mode === 'plates' },
            ],
        },

        cards: [
            // ① 庫侖定律
            { label: '庫侖力 F', id: 'cardF', unit: 'N', highlight: true,
              when: pn => pn.mode === 'coulomb' },
            { label: '力的方向', id: 'cardDirA', unit: '', highlight: true,
              when: pn => pn.mode === 'coulomb' },
            { label: 'q₁', id: 'cardQ1', unit: 'μC',
              when: pn => pn.mode === 'coulomb' },
            { label: 'q₂', id: 'cardQ2', unit: 'μC',
              when: pn => pn.mode === 'coulomb' },
            { label: '距離 r', id: 'cardR', unit: 'm',
              when: pn => pn.mode === 'coulomb' },
            { label: '電荷乘積 |q₁q₂|', id: 'cardProd', unit: 'μC²',
              when: pn => pn.mode === 'coulomb' },

            // ② 電場
            { label: '電場強度 E', id: 'cardE', unit: 'N/C', highlight: true,
              when: pn => pn.mode === 'field' },
            { label: '電場方向', id: 'cardDirB', unit: '', highlight: true,
              when: pn => pn.mode === 'field' },
            { label: '場源電荷 Q', id: 'cardQs', unit: 'μC',
              when: pn => pn.mode === 'field' },
            { label: '測試點距離 r', id: 'cardRp', unit: 'm',
              when: pn => pn.mode === 'field' },
            { label: '距離加倍時 E', id: 'cardE2', unit: 'N/C',
              when: pn => pn.mode === 'field' },
            { label: 'E·r²（常數）', id: 'cardEr2', unit: 'N·m²/C',
              when: pn => pn.mode === 'field' },

            // ③ 平行板
            { label: '電場強度 E', id: 'cardEp', unit: 'V/m', highlight: true,
              when: pn => pn.mode === 'plates' },
            { label: '電壓 V', id: 'cardVp', unit: 'V',
              when: pn => pn.mode === 'plates' },
            { label: '板距 d', id: 'cardDp', unit: 'cm',
              when: pn => pn.mode === 'plates' },
            { label: '受力 F（+1 μC）', id: 'cardFp', unit: 'N', highlight: true,
              when: pn => pn.mode === 'plates' },
            { label: '每 1 cm 的電位差', id: 'cardPerCm', unit: 'V/cm',
              when: pn => pn.mode === 'plates' },
            { label: '電場方向', id: 'cardDirC', unit: '',
              when: pn => pn.mode === 'plates' },
        ],

        model,
        values,
        titleText,
        onFrame,

        draw,
    });

    // 「開始」在這一頁是自動演示，把按鈕改名（和介紹文字對得上）。
    if (typeof document !== 'undefined') {
        const sb = document.getElementById('startBtn');
        if (sb) sb.textContent = '自動演示 TOUR';
    }

    // ======================================================================
    // 給 headless 探針與驗證器的出口
    // ----------------------------------------------------------------------
    // README 陷阱十九：這是一份**明列的**清單。幾何與卡片狀態全部從這裡
    // 出去，驗證器才不需要自己再算一份（那就會變成兩份各自算）。
    // ======================================================================
    if (typeof window !== 'undefined') {
        window.__page = {
            WORLD, MID, K, MU,
            C_POS, C_NEG, C_FORCE, C_FIELD, C_INK, C_MUTE, C_TEST_FILL,
            C_PLATE_POS, C_PLATE_NEG,
            CHARGE_Y, CHARGE_R, Q_MIN, Q_MAX, Q_STEP, Q1_DEF, Q2_DEF,
            R_MIN, R_MAX, R_STEP, R_DEF, SEP_BASE, SEP_PER_M, F_SCALE,
            F_LABEL_DY, CHARGE_LABEL_DY, DIM_DY, TOP_LABEL_Y,
            FIELD_CX, FIELD_CY, FIELD_CHARGE_R,
            QS_MIN, QS_MAX, QS_STEP, QS_DEF,
            RP_MIN, RP_MAX, RP_STEP, RP_DEF,
            FIELD_SCALE, FIELD_R_IN, FIELD_R_OUT, E_SCALE,
            PROBE_LABEL_DY, READOUT_X, READOUT_Y,
            PLATE_X1, PLATE_X2, PLATE_CX, PLATE_CY, PLATE_THICK,
            PLATE_BASE, PLATE_PER_CM,
            V_MIN, V_MAX, V_STEP, V_DEF, D_MIN, D_MAX, D_STEP, D_DEF,
            FPLATE_SCALE, DIM_X, TEST_R, READOUT_F_DY,
            PLATE_LINE_XS, FIELD_ANGLES,
            coulombForce, fieldStrength, fieldVector,
            parallelPlateField, testChargeForce,
            sci, signedStr, sepWorld, plateSep,
            buildCoulomb, buildField, buildPlate,
            model, values, titleText, onFrame,
        };
    }

    return {
        coulombForce, fieldStrength, fieldVector,
        parallelPlateField, testChargeForce,
        model, values, titleText, onFrame,
    };
})();
