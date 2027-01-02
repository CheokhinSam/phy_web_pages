/**
 * 💪 認識力：大小、方向、作用點
 *
 * 這一頁不是「看一個力怎麼讓東西動」，而是**讀一張力圖**：
 *
 *   ① 一個力由三個東西決定：大小、方向、作用點（箭尾畫在哪裡）
 *   ② 同樣的力作用在不同位置，力矩不同——所以作用點不是裝飾
 *   ③ 常見的五種力各有固定的「作用點」與「方向規則」
 *
 * 畫面分成五個情境：桌面上的木塊、懸掛的物體、彈簧下端、斜面上的木塊，
 * 以及一支可以自由拖曳的沙盒力。情境裡的每一種力都會畫出來（未選中的
 * 淡掉），選中的那一支才是這一刻的主角。
 *
 * ⚠️ **力的種類、方向、作用點全部由 `sceneForces()` 一份資料推出來。**
 *    畫面、卡片、底部黑條都讀同一份 `st`，所以「畫在哪裡」和「卡片上
 *    寫哪裡」不可能分家（和電學的 `solve()`、簡單機械的 `countStrands()`
 *    是同一條規矩）。
 *
 * ⚠️ **箭尾就是作用點。** 重力畫在重心、支持力與摩擦力畫在接觸面、
 *    張力畫在繩子的接點、彈力畫在彈簧的接點。畫面與卡片都是這個約定。
 *
 * ⚠️ **y 的反轉只住在 `force-scene.js`。** 這一頁的角度一律是數學角度
 *    （0° 向右、90° 向上、−90° 向下），傳給 `Fs.arrowFrom()` 之後才變成
 *    螢幕座標。不要在頁面裡再 `+ H` 或 `- y` 一次。
 */
var ForceBasics = (function () {
    'use strict';

    const Sc = LabScene;
    const Fk = ForceKit;
    const Fs = ForceScene;

    const DEG = Math.PI / 180;

    // ======================================================================
    // 邏輯世界（900 × 900，沿用 LabScene 的那一組）
    // ======================================================================
    const WORLD = 900;
    const F_SCALE = 3.0;       // 一牛頓畫幾個世界單位
    const PX_PER_M = 100;      // 力矩用：100 個世界單位 = 1 公尺

    const BLOCK_FILL = [254, 240, 138];
    const BLOCK_INK = [180, 83, 9];

    // ----------------------------------------------------------------------
    // 各情境的固定幾何（世界座標）
    // ----------------------------------------------------------------------
    const TABLE = {
        top: 575, left: 210, right: 690,
        blockW: 230, blockH: 130,
        center: { x: 450, y: 510 },
        // 支持力作用在接觸面上。桌面沒有水平外力，所以不畫摩擦力。
        normalAt: { x: 490, y: 575 },
    };

    const HANG = {
        ceilingY: 200, attachY: 430,
        blockW: 190, blockH: 170,
        center: { x: 450, y: 515 },
        attach: { x: 450, y: 430 },
    };

    const SPRING = {
        ceilingY: 180, attachY: 430,
        blockW: 190, blockH: 170,
        center: { x: 450, y: 515 },
        attach: { x: 450, y: 430 },
    };

    const INCLINE = {
        center: { x: 450, y: 480 },
        w: 210, h: 120,
    };

    const SANDBOX = {
        center: { x: 450, y: 520 },
        w: 300, h: 210,
        defaultPoint: { x: 560, y: 440 },
        defaultMag: 30,
        defaultAng: 30,
    };

    // ----------------------------------------------------------------------
    // 五種力的資料（畫面與卡片共用）
    // ----------------------------------------------------------------------
    const META = {
        gravity: {
            name: '重力', symbol: 'W', agent: '地球',
            rule: '豎直向下', ruleLong: '永遠豎直向下',
            pointLabel: '重心', color: Fs.C.GRAV,
        },
        normal: {
            name: '支持力', symbol: 'N', agent: '接觸面',
            rule: '垂直面', ruleLong: '垂直於接觸面',
            pointLabel: '接觸面', color: Fs.C.NORMAL,
        },
        friction: {
            name: '摩擦力', symbol: 'f', agent: '接觸面',
            rule: '阻礙滑動', ruleLong: '沿接觸面，阻礙相對滑動',
            pointLabel: '接觸面', color: Fs.C.FRICTION,
        },
        tension: {
            name: '張力', symbol: 'T', agent: '繩子',
            rule: '沿繩離開', ruleLong: '沿繩子，離開物體',
            pointLabel: '懸掛點', color: Fs.C.TENSION,
        },
        spring: {
            name: '彈力', symbol: 'F_s', agent: '彈簧',
            rule: '恢復原長', ruleLong: '沿彈簧軸，恢復原長',
            pointLabel: '彈簧接點', color: Fs.C.SPRING,
        },
        custom: {
            name: '自訂力', symbol: 'F', agent: '你',
            rule: '你決定', ruleLong: '你指定的方向',
            pointLabel: '作用點', color: Fs.C.F1,
        },
    };

    const SCENE_LABELS = {
        table: '桌面上的木塊',
        hang: '懸掛的物體',
        spring: '彈簧下端',
        incline: '斜面上的木塊',
        sandbox: '沙盒：拖一支力',
    };

    // ----------------------------------------------------------------------
    // 這一頁的狀態
    // ----------------------------------------------------------------------
    let sandbox = {
        point: { ...SANDBOX.defaultPoint },
        mag: SANDBOX.defaultMag,
        ang: SANDBOX.defaultAng,
    };
    let pointer = { active: null, wasDown: false };

    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const num = (v, d) => typeof v === 'number' && isFinite(v) ? v : d;

    // ======================================================================
    // 純物理／幾何（Node 直接讀得到）
    // ======================================================================

    function sceneForceKeys(scene) {
        if (scene === 'table') return ['gravity', 'normal'];
        if (scene === 'hang') return ['gravity', 'tension'];
        if (scene === 'spring') return ['gravity', 'spring'];
        if (scene === 'incline') return ['gravity', 'normal', 'friction'];
        if (scene === 'sandbox') return ['custom'];
        return [];
    }

    /**
     * 斜面上的摩擦力：先判斷「需不需要摩擦力才靜止」，再決定它的大小。
     *
     * 靜止時 f = mg sinθ（不是 μN）；只有當 mg sinθ 超過最大靜摩擦 μN，
     * 木塊才會下滑，這時才是動摩擦 f = μN。把兩種情形分開，學生才不會
     * 學成「摩擦力永遠等於 μN」。
     */
    function inclineInfo(panel) {
        const m = num(panel.m, 5);
        const mu = num(panel.mu, 0.3);
        const theta = num(panel.theta, 15);
        const W = Fk.weight(m);
        const N = W * Math.cos(theta * DEG);
        const need = W * Math.sin(theta * DEG);   // 沿斜面向下，重力分量
        const maxF = mu * N;                       // 最大靜摩擦
        const sliding = need > maxF + 1e-9;
        const f = sliding ? maxF : need;
        return { m, mu, theta, W, N, need, maxF, f, sliding };
    }

    /**
     * 這一刻、這個情境裡有哪些力。回傳的每一項都帶著
     * 「大小、方向（數學角度）、作用點、作用點名稱」。
     */
    function sceneForces(scene, panel) {
        const m = num(panel.m, 5);
        const k = num(panel.k, 200);
        const x = num(panel.x, 0.245);
        const W = Fk.weight(m);
        const out = [];

        function push(key, mag, angle, point, pointLabel) {
            const meta = META[key];
            out.push({
                key,
                name: meta.name,
                symbol: meta.symbol,
                agent: meta.agent,
                rule: meta.rule,
                ruleLong: meta.ruleLong,
                color: meta.color,
                mag, angle, point,
                pointLabel: pointLabel || meta.pointLabel,
            });
        }

        if (scene === 'table') {
            // 桌面上的木塊沒有水平外力，也沒有滑動趨勢，所以摩擦力是 0。
            // （摩擦力留給斜面那一頁示範——那裡才有「要不要滑」的問題。）
            push('gravity', W, -90, TABLE.center);
            push('normal', W, 90, TABLE.normalAt);
        } else if (scene === 'hang') {
            push('gravity', W, -90, HANG.center);
            push('tension', W, 90, HANG.attach);
        } else if (scene === 'spring') {
            push('gravity', W, -90, SPRING.center);
            push('spring', k * x, 90, SPRING.attach);
        } else if (scene === 'incline') {
            const q = inclineInfo(panel);
            const fr = Fk.inclineFrame(q.theta);
            // 數學座標 → 世界座標：y 反轉一次
            const outW = { x: fr.out.x, y: -fr.out.y };
            const upW = { x: fr.up.x, y: -fr.up.y };
            // 接觸點＝物體中心沿「壓進斜面」的方向走半個高度
            const contact = {
                x: INCLINE.center.x - outW.x * (INCLINE.h / 2),
                y: INCLINE.center.y - outW.y * (INCLINE.h / 2),
            };
            push('gravity', q.W, -90, INCLINE.center);
            push('normal', q.N, 90 + q.theta,
                 { x: contact.x + upW.x * 30, y: contact.y + upW.y * 30 });
            push('friction', q.f, q.theta,
                 { x: contact.x - upW.x * 30, y: contact.y - upW.y * 30 });
        } else if (scene === 'sandbox') {
            const meta = META.custom;
            out.push({
                key: 'custom',
                name: meta.name, symbol: meta.symbol, agent: meta.agent,
                rule: meta.rule, ruleLong: meta.ruleLong, color: meta.color,
                mag: sandbox.mag, angle: sandbox.ang,
                point: { ...sandbox.point },
                pointLabel: `${Math.round(sandbox.point.x)},${Math.round(sandbox.point.y)}`,
            });
        }
        return out;
    }

    function selectedForceOf(scene, panel, list) {
        if (!list.length) return null;
        const key = scene === 'sandbox' ? 'custom' : panel.force;
        return list.find(f => f.key === key) || null;
    }

    /** 一支力的箭尖（世界座標）。 */
    function forceTip(f) {
        const ux = Math.cos(f.angle * DEG);
        const uy = -Math.sin(f.angle * DEG);
        const len = f.mag * F_SCALE;
        return { x: f.point.x + ux * len, y: f.point.y + uy * len };
    }

    /** 點到線段的距離（標籤避碰用）。 */
    function distToSeg(px, py, ax, ay, bx, by) {
        const dx = bx - ax, dy = by - ay;
        const L2 = dx * dx + dy * dy;
        if (L2 === 0) return Math.hypot(px - ax, py - ay);
        let t = ((px - ax) * dx + (py - ay) * dy) / L2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    }

    /** 沙盒裡的箭尖（世界座標）。 */
    function sandboxTip() {
        return forceTip({
            point: sandbox.point,
            mag: sandbox.mag,
            angle: sandbox.ang,
        });
    }

    function sandboxTorque() {
        return Math.abs(Fk.torque(
            sandbox.point, SANDBOX.center, sandbox.mag, sandbox.ang, PX_PER_M));
    }

    /**
     * 力的大小標籤放在箭尖外側、再往垂直方向偏一點。
     * 這是一支純函式，驗證器可以餵不同參數檢查它會不會出界、
     * 會不會壓在箭身上。
     */
    function forceLabel(f) {
        const tip = forceTip(f);
        const ux = Math.cos(f.angle * DEG);
        const uy = -Math.sin(f.angle * DEG);
        const px = -uy, py = ux;
        // 短箭頭（例如斜面 12.7 N 的摩擦力）的箭尖離箭尾只有 38 個世界
        // 單位，而徽章本身有 100 多寬——貼在箭尖旁會把箭尖整段蓋掉。
        // 這種情況把標籤往側面多推一點，讓它落在箭身下方，不壓住任何東西。
        const off = f.mag * F_SCALE < 80 ? 46 : 28;
        return {
            x: clamp(tip.x + ux * 30 + px * off, 90, 810),
            y: clamp(tip.y + uy * 30 + py * off, 90, 770),
            text: `${f.symbol} = ${f.mag.toFixed(1)} N`,
            col: f.color,
        };
    }

    /**
     * 三要素的聚光燈標籤。`elem` 是 all／point／dir／mag。
     *
     * ⚠️ **`all` 的三顆標籤住在右上角的固定直排，不是貼在箭頭旁邊。**
     *    三顆都貼在箭頭附近時，「方向」和「大小」在支持力那個情境只差
     *    約 29 個世界單位，而一顆徽章就寬 50–65——當場疊在一起，
     *    而 `errs=0`、卡片全對、聚光燈也照畫（README 陷阱二十）。
     *    聚光燈本身（圓環、角度弧、尺寸線）仍然畫在力上面，所以
     *    「哪一顆在講哪裡」由顏色對應；文字只是圖例。
     */
    function highlightLabels(f, elem) {
        if (elem === 'all') {
            return [
                { key: 'point', x: 720, y: 180,
                  text: `作用點：${f.pointLabel}` },
                { key: 'dir', x: 720, y: 225, text: `方向 ${f.angle.toFixed(0)}°` },
                { key: 'mag', x: 720, y: 270, text: `F = ${f.mag.toFixed(1)} N` },
            ];
        }

        const fl = forceLabel(f);
        const tip = forceTip(f);

        if (elem === 'point') {
            // 作用點的徽章從四個角落挑一個：先剔掉壓在箭身上的，再挑
            // 離大小標籤最遠的。摩擦力只有 35 個世界單位長，左上角那個
            // 候選會和大小標籤只差 23——兩顆徽章當場疊在一起。
            const corners = [[-62, -52], [62, -52], [-62, 52], [62, 52]]
                .map(([dx, dy]) => ({
                    x: clamp(f.point.x + dx, 90, 810),
                    y: clamp(f.point.y + dy, 90, 770),
                }));
            let best = null, bestD = -1;
            for (const c of corners) {
                if (distToSeg(c.x, c.y, f.point.x, f.point.y,
                              tip.x, tip.y) < 24) continue;
                const d = Math.hypot(c.x - fl.x, c.y - fl.y);
                if (d > bestD) { bestD = d; best = c; }
            }
            if (!best) best = corners[0];
            return [{ key: 'point', x: best.x, y: best.y,
                      text: `作用點：${f.pointLabel}` }];
        }

        if (elem === 'dir') {
            // 方向徽章住在右上角。角度弧已經畫在作用點上，文字只是
            // 圖例；貼著角平分線放會在沙盒（30°）和大小標籤只差 14。
            return [{
                key: 'dir', x: 720, y: 200,
                text: `方向 ${f.angle.toFixed(0)}°`,
            }];
        }

        // 大小：箭身中點往兩側各 58，挑離大小標籤較遠的那一側。
        const ux = Math.cos(f.angle * DEG);
        const uy = -Math.sin(f.angle * DEG);
        const px = -uy, py = ux;
        const len = f.mag * F_SCALE;
        const cands = [1, -1].map(s => ({
            x: clamp(f.point.x + ux * len * 0.5 + px * 72 * s, 90, 810),
            y: clamp(f.point.y + uy * len * 0.5 + py * 72 * s, 90, 770),
        }));
        const best = Math.hypot(cands[0].x - fl.x, cands[0].y - fl.y)
                   >= Math.hypot(cands[1].x - fl.x, cands[1].y - fl.y)
                   ? cands[0] : cands[1];
        return [{
            key: 'mag', x: best.x, y: best.y,
            text: `F = ${f.mag.toFixed(1)} N`,
        }];
    }

    /** 這一幀的完整狀態。畫面、卡片、標題列都讀同一份。 */
    function model(t, panel) {
        const scene = panel.scene || 'table';
        const list = sceneForces(scene, panel);
        const selected = selectedForceOf(scene, panel, list);
        return {
            scene, list, selected,
            sandbox: {
                point: { ...sandbox.point },
                mag: sandbox.mag,
                ang: sandbox.ang,
            },
            torque: scene === 'sandbox' ? sandboxTorque() : null,
        };
    }

    function values(t, panel, sol, st) {
        const f = st.selected;
        return {
            cardKind: f ? f.name : '—',
            cardAgent: f ? f.agent : '—',
            cardMag: f ? f.mag.toFixed(1) : '—',
            cardAngle: f ? f.angle.toFixed(0) : '—',
            cardPoint: f ? f.pointLabel : '—',
            cardRule: f ? f.rule : '—',
            cardTorque: st.torque == null ? '' : st.torque.toFixed(2),
        };
    }

    function titleText(t, panel, st) {
        const tour = (panel.started && !panel.paused) ? '自動導覽　' : '';
        if (st.scene === 'sandbox') {
            return `沙盒：拖箭尾換作用點、拖箭頭換大小與方向　`
                 + `F = ${sandbox.mag.toFixed(1)} N　力矩 ${st.torque.toFixed(2)} N·m`;
        }
        if (st.scene === 'incline') {
            const q = inclineInfo(panel);
            // 摩擦力已經寫在上面那一句裡了；再附一次「摩擦力 X N」會重複。
            const sel = st.selected && st.selected.key !== 'friction'
                ? `　${st.selected.name} ${st.selected.mag.toFixed(1)} N` : '';
            if (q.sliding) {
                return `木塊會下滑：mg sinθ = ${q.need.toFixed(1)} N`
                     + ` > 最大靜摩擦 ${q.maxF.toFixed(1)} N`
                     + `；動摩擦 f = ${q.f.toFixed(1)} N（沿斜面向上）${sel}`;
            }
            return `木塊靜止：f = ${q.need.toFixed(1)} N`
                 + ` ≤ 最大靜摩擦 ${q.maxF.toFixed(1)} N（沿斜面向上）${sel}`;
        }
        if (st.scene === 'spring') {
            const m = num(panel.m, 5);
            const k = num(panel.k, 200);
            const x = num(panel.x, 0.245);
            const W = Fk.weight(m);
            const Fs = k * x;
            const sel = st.selected
                ? `　${st.selected.name} ${st.selected.mag.toFixed(1)} N` : '';
            if (Math.abs(Fs - W) < 0.05) {
                return `平衡：F_s = kx = ${Fs.toFixed(1)} N，等於重力 W${sel}`;
            }
            return `不平衡：F_s = ${Fs.toFixed(1)} N，W = ${W.toFixed(1)} N，`
                 + `木塊會加速${sel}`;
        }
        if (st.selected) {
            const f = st.selected;
            return `${tour}${f.name}：作用在${f.pointLabel}，${f.ruleLong}`
                 + `（${f.symbol} = ${f.mag.toFixed(1)} N，方向 ${f.angle.toFixed(0)}°）`;
        }
        const nm = META[panel.force] ? META[panel.force].name : '這個力';
        return `這個情境沒有${nm}；換一種力，或換一個情境`;
    }

    // ======================================================================
    // 畫面
    // ======================================================================

    function blockW(p, view, cx, cy, w, h, rotRad) {
        const sx = view.toScreenX(cx), sy = view.toScreenY(cy);
        p.push();
        p.translate(sx, sy);
        if (rotRad) p.rotate(rotRad);
        p.noStroke();
        Fs.fillW(p, view, BLOCK_FILL);
        p.rect(-view.len(w) / 2, -view.len(h) / 2, view.len(w), view.len(h));
        p.noFill();
        Fs.strokeW(p, view, BLOCK_INK, view.len(2.2, 1.5));
        p.rect(-view.len(w) / 2, -view.len(h) / 2, view.len(w), view.len(h));
        p.pop();
    }

    function drawTable(p, view) {
        // 地面
        Fs.lineW(p, view, 120, 760, 780, 760, Fs.C.MUTE, view.len(2, 1.2));
        // 桌面
        p.noStroke();
        Fs.fillW(p, view, Fs.C.WOOD);
        Fs.rectW(p, view, TABLE.left, TABLE.top, TABLE.right, TABLE.top + 22);
        p.noFill();
        Fs.strokeW(p, view, Fs.C.INK, view.len(2, 1.3));
        Fs.rectW(p, view, TABLE.left, TABLE.top, TABLE.right, TABLE.top + 22);
        // 桌腳
        p.noStroke();
        Fs.fillW(p, view, Fs.C.WOOD_DARK);
        Fs.rectW(p, view, 270, TABLE.top + 22, 292, 760);
        Fs.rectW(p, view, 608, TABLE.top + 22, 630, 760);
        // 木塊
        blockW(p, view, TABLE.center.x, TABLE.center.y, TABLE.blockW, TABLE.blockH, 0);
    }

    function drawHang(p, view) {
        // 天花板
        p.noStroke();
        Fs.fillW(p, view, Fs.C.WOOD);
        Fs.rectW(p, view, 300, HANG.ceilingY - 14, 600, HANG.ceilingY);
        Fs.strokeW(p, view, Fs.C.INK, view.len(1.8, 1.1));
        p.line(view.toScreenX(300), view.toScreenY(HANG.ceilingY),
               view.toScreenX(600), view.toScreenY(HANG.ceilingY));
        // 繩子
        Fs.lineW(p, view, 450, HANG.ceilingY, 450, HANG.attachY,
                 Fs.C.INK, view.len(2.2, 1.4));
        // 木塊
        blockW(p, view, HANG.center.x, HANG.center.y, HANG.blockW, HANG.blockH, 0);
    }

    function drawSpring(p, view) {
        // 天花板
        p.noStroke();
        Fs.fillW(p, view, Fs.C.WOOD);
        Fs.rectW(p, view, 300, SPRING.ceilingY - 14, 600, SPRING.ceilingY);
        Fs.strokeW(p, view, Fs.C.INK, view.len(1.8, 1.1));
        p.line(view.toScreenX(300), view.toScreenY(SPRING.ceilingY),
               view.toScreenX(600), view.toScreenY(SPRING.ceilingY));
        // 彈簧（鋸齒）
        const n = 10, amp = 18;
        let prev = { x: 450, y: SPRING.ceilingY };
        for (let i = 1; i <= n; i++) {
            const yy = SPRING.ceilingY + (SPRING.attachY - SPRING.ceilingY) * i / n;
            const xx = 450 + (i === n ? 0 : (i % 2 ? amp : -amp));
            Fs.lineW(p, view, prev.x, prev.y, xx, yy, Fs.C.INK, view.len(2.4, 1.5));
            prev = { x: xx, y: yy };
        }
        // 木塊
        blockW(p, view, SPRING.center.x, SPRING.center.y, SPRING.blockW, SPRING.blockH, 0);
    }

    function inclineContact(theta) {
        const fr = Fk.inclineFrame(theta);
        const outW = { x: fr.out.x, y: -fr.out.y };
        const upW = { x: fr.up.x, y: -fr.up.y };
        return {
            outW, upW,
            contact: {
                x: INCLINE.center.x - outW.x * (INCLINE.h / 2),
                y: INCLINE.center.y - outW.y * (INCLINE.h / 2),
            },
        };
    }

    function drawIncline(p, view, theta) {
        const g = inclineContact(theta);
        const a = {
            x: g.contact.x - g.upW.x * 520,
            y: g.contact.y - g.upW.y * 520,
        };
        const b = {
            x: g.contact.x + g.upW.x * 520,
            y: g.contact.y + g.upW.y * 520,
        };
        // 斜面下的地
        Fs.fillPolyW(p, view, [
            a, b, { x: b.x, y: b.y + 520 }, { x: a.x, y: a.y + 520 },
        ], [241, 245, 249]);
        // 斜面
        Fs.lineW(p, view, a.x, a.y, b.x, b.y, Fs.C.INK, view.len(2.6, 1.6));
        // 木塊（跟著斜面轉）
        blockW(p, view, INCLINE.center.x, INCLINE.center.y,
               INCLINE.w, INCLINE.h, -theta * DEG);
        // 角度弧：畫在木塊左下、沿斜面的另一側
        const arcO = {
            x: g.contact.x - g.upW.x * 200,
            y: g.contact.y - g.upW.y * 200,
        };
        Fs.dashW(p, view, arcO.x, arcO.y, arcO.x + 120, arcO.y,
                 Fs.C.MUTE, view.len(1.4, 1), 180);
        Fs.angleArc(p, view, arcO.x, arcO.y, 70, 0, theta,
                    Fs.C.MUTE, view.len(1.8, 1.2), 210);
        const mid = theta / 2 * DEG;
        Fs.textW(p, view, arcO.x + 96 * Math.cos(mid), arcO.y - 96 * Math.sin(mid),
                 `θ=${theta.toFixed(0)}°`, 17, Fs.C.INK);
    }

    function drawSandbox(p, view) {
        p.noStroke();
        Fs.fillW(p, view, [226, 232, 240]);
        Fs.rectW(p, view, SANDBOX.center.x - SANDBOX.w / 2,
                 SANDBOX.center.y - SANDBOX.h / 2,
                 SANDBOX.center.x + SANDBOX.w / 2,
                 SANDBOX.center.y + SANDBOX.h / 2);
        p.noFill();
        Fs.strokeW(p, view, Fs.C.INK, view.len(2.6, 1.6));
        Fs.rectW(p, view, SANDBOX.center.x - SANDBOX.w / 2,
                 SANDBOX.center.y - SANDBOX.h / 2,
                 SANDBOX.center.x + SANDBOX.w / 2,
                 SANDBOX.center.y + SANDBOX.h / 2);
        // 轉軸
        Fs.dotW(p, view, SANDBOX.center.x, SANDBOX.center.y, 7, Fs.C.INK, 255);
        Fs.textW(p, view, SANDBOX.center.x, SANDBOX.center.y + SANDBOX.h / 2 + 30,
                 '轉軸（物體中心）', 16, Fs.C.MUTE);
        // 力臂 r
        Fs.dashW(p, view, SANDBOX.center.x, SANDBOX.center.y,
                 sandbox.point.x, sandbox.point.y,
                 Fs.C.MUTE, view.len(1.8, 1.2), 180);
        Fs.textW(p, view,
                 (SANDBOX.center.x + sandbox.point.x) / 2 + 18,
                 (SANDBOX.center.y + sandbox.point.y) / 2 - 18,
                 'r', 17, Fs.C.MUTE);
    }

    function drawStage(p, view, scene, panel) {
        if (scene === 'table') drawTable(p, view);
        else if (scene === 'hang') drawHang(p, view);
        else if (scene === 'spring') drawSpring(p, view);
        else if (scene === 'incline') drawIncline(p, view, num(panel.theta, 30));
        else if (scene === 'sandbox') drawSandbox(p, view);
    }

    function drawForces(p, view, st, panel) {
        const selKey = st.selected ? st.selected.key : null;
        const elem = panel.elem || 'all';
        // 先畫淡掉的，再把選中的畫在最上層
        for (const f of st.list) {
            if (f.key === selKey) continue;
            Fs.arrowFrom(p, view, f.point.x, f.point.y, f.mag, f.angle, {
                col: f.color, w: view.len(2.8, 1.8), a: 80,
                scale: F_SCALE, dot: true, dotR: 6,
            });
        }
        if (st.selected) {
            const f = st.selected;
            Fs.arrowFrom(p, view, f.point.x, f.point.y, f.mag, f.angle, {
                col: f.color, w: view.len(5.2, 3.2), a: 255,
                scale: F_SCALE, dot: true, dotR: 9,
            });
            // 「只標示作用點／只標示方向」時把大小徽章一起收起來，
            // 只留下被點名的那一顆標籤（箭頭本身仍然畫著，方便對照）。
            if (elem === 'all' || elem === 'mag') {
                const lab = forceLabel(f);
                Fs.badgeW(p, view, lab.x, lab.y, lab.text,
                          { size: 19, col: lab.col });
            }
        }
    }

    function drawHighlights(p, view, st, panel) {
        if (!st.selected) return;
        const f = st.selected;
        const elem = panel.elem || 'all';
        const showPoint = elem === 'all' || elem === 'point';
        const showDir = elem === 'all' || elem === 'dir';
        const showMag = elem === 'all' || elem === 'mag';

        if (showPoint) {
            p.noFill();
            Fs.strokeW(p, view, Fs.C.HILITE, view.len(3.8, 2.4), 230);
            p.ellipse(view.toScreenX(f.point.x), view.toScreenY(f.point.y),
                      view.len(44), view.len(44));
        }
        if (showDir) {
            Fs.angleArc(p, view, f.point.x, f.point.y, 72, 0, f.angle,
                        Fs.C.HILITE, view.len(3.4, 2.2), 230);
        }
        if (showMag) {
            const ux = Math.cos(f.angle * DEG);
            const uy = -Math.sin(f.angle * DEG);
            const px = -uy, py = ux;
            const o = 34, len = f.mag * F_SCALE;
            const x1 = f.point.x + px * o, y1 = f.point.y + py * o;
            const x2 = x1 + ux * len, y2 = y1 + uy * len;
            Fs.dashW(p, view, x1, y1, x2, y2,
                     Fs.C.HILITE, view.len(2.2, 1.4), 220);
            Fs.lineW(p, view, x1 - ux * 9, y1 - uy * 9,
                     x1 + ux * 9, y1 + uy * 9,
                     Fs.C.HILITE, view.len(2.2, 1.4), 220);
            Fs.lineW(p, view, x2 - ux * 9, y2 - uy * 9,
                     x2 + ux * 9, y2 + uy * 9,
                     Fs.C.HILITE, view.len(2.2, 1.4), 220);
        }
        for (const lab of highlightLabels(f, elem)) {
            Fs.badgeW(p, view, lab.x, lab.y, lab.text, { size: 18, col: Fs.C.HILITE });
        }
    }

    function drawLegend(p, view, st) {
        let y = 100;
        Fs.textW(p, view, 70, y, '這個情境的力', 17, Fs.C.MUTE, p.LEFT);
        y += 32;
        for (const f of st.list) {
            const on = st.selected && f.key === st.selected.key;
            Fs.dotW(p, view, 76, y, 6, f.color, on ? 255 : 150);
            Fs.textW(p, view, 94, y, f.name, 17,
                     on ? Fs.C.INK : Fs.C.MUTE, p.LEFT, on ? 255 : 190);
            y += 30;
        }
    }

    function drawSandboxHandles(p, view) {
        const tip = sandboxTip();
        const tail = sandbox.point;
        p.noFill();
        Fs.strokeW(p, view, Fs.C.HILITE, view.len(2.2, 1.4), 190);
        p.ellipse(view.toScreenX(tip.x), view.toScreenY(tip.y),
                  view.len(34), view.len(34));
        p.ellipse(view.toScreenX(tail.x), view.toScreenY(tail.y),
                  view.len(34), view.len(34));
    }

    // ======================================================================
    // 沙盒拖曳（用 p5 的滑鼠狀態輪詢，不用事件處理器）
    // ======================================================================

    function updatePointer(p, view, panel) {
        if (panel.scene !== 'sandbox') {
            pointer.active = null;
            pointer.wasDown = false;
            return;
        }
        const mx = p.mouseX, my = p.mouseY;
        const inside = mx >= 0 && mx <= p.width && my >= 0 && my <= p.height;
        if (!inside) {
            pointer.active = null;
            pointer.wasDown = false;
            return;
        }
        const wx = (mx - view.offsetX) / view.scale;
        const wy = (my - view.offsetY) / view.scale;
        const tail = sandbox.point;
        const tip = sandboxTip();
        const dTip = Math.hypot(wx - tip.x, wy - tip.y);
        const dTail = Math.hypot(wx - tail.x, wy - tail.y);
        const down = !!p.mouseIsPressed;

        if (down && !pointer.wasDown) {
            if (dTip <= 40) pointer.active = 'tip';
            else if (dTail <= 40) pointer.active = 'tail';
            else pointer.active = null;
        }
        if (!down) pointer.active = null;

        const prev = {
            x: sandbox.point.x, y: sandbox.point.y,
            mag: sandbox.mag, ang: sandbox.ang,
        };

        if (pointer.active && down) {
            if (pointer.active === 'tail') {
                sandbox.point = {
                    x: clamp(wx, 70, 830),
                    y: clamp(wy, 100, 760),
                };
            } else {
                const dx = wx - sandbox.point.x;
                const dy = wy - sandbox.point.y;
                let mag = Math.hypot(dx, dy) / F_SCALE;
                mag = clamp(Math.round(mag * 2) / 2, 0, 80);
                let ang = Math.atan2(-dy, dx) / DEG;
                ang = clamp(Math.round(ang), -180, 180);
                sandbox.mag = mag;
                sandbox.ang = ang;
                panel.set('mag', mag);
                panel.set('ang', ang);
            }
        }
        pointer.wasDown = down;

        const changed = sandbox.point.x !== prev.x || sandbox.point.y !== prev.y
                     || sandbox.mag !== prev.mag || sandbox.ang !== prev.ang;
        if (changed && typeof document !== 'undefined') {
            const el = document.getElementById('elemSelect');
            if (el) el.dispatchEvent(new Event('change'));
        }

        p.cursor(pointer.active ? 'grabbing'
            : (dTip <= 40 || dTail <= 40 ? 'grab' : 'default'));
    }

    // ======================================================================
    // 控制項掛鉤
    // ======================================================================

    function resetPage(panel) {
        sandbox = {
            point: { ...SANDBOX.defaultPoint },
            mag: SANDBOX.defaultMag,
            ang: SANDBOX.defaultAng,
        };
        pointer = { active: null, wasDown: false };
        panel.set('elem', 'all');
        panel.set('mag', sandbox.mag);
        panel.set('ang', sandbox.ang);
        if (typeof document !== 'undefined') {
            // 等這一輪 reset 的 change() 跑完，再切回預設情境。
            setTimeout(() => {
                const se = document.getElementById('sceneSelect');
                if (se) { se.value = 'table'; se.dispatchEvent(new Event('change')); }
            }, 0);
        }
    }

    function onControl(reason, panel, key) {
        if (reason === 'param' && key === 'scene') {
            const keys = sceneForceKeys(panel.scene);
            if (keys.length) panel.set('force', keys[0]);
        }
        if (reason === 'param' && panel.scene === 'sandbox') {
            if (key === 'mag') sandbox.mag = panel.mag;
            if (key === 'ang') sandbox.ang = panel.ang;
        }
        if (reason === 'reset') resetPage(panel);
    }

    /** 自動導覽：每 2.5 秒換一種力；沙盒模式換一種聚光燈。 */
    function onFrame(t, panel) {
        if (panel.scene === 'sandbox') {
            const elems = ['all', 'point', 'dir', 'mag'];
            const k = Math.floor(t / 2.5) % elems.length;
            if (panel.elem !== elems[k]) panel.set('elem', elems[k]);
            return;
        }
        const keys = sceneForceKeys(panel.scene);
        if (!keys.length) return;
        const k = Math.floor(t / 2.5) % keys.length;
        if (panel.force !== keys[k]) panel.set('force', keys[k]);
    }

    // ======================================================================
    // 組裝
    // ======================================================================

    Sc.run({
        singleToggle: true,
        // ⚠️ 不能只寫 f = μN：這一頁教的是「靜止時 f 由平衡決定（≤ μN），
        //    滑動時才等於 μN」。方塊和斜面黑條／右欄公式必須同一套說法。
        formula: '\\begin{aligned} W &= mg \\\\ f_{\\text{靜}} &\\le \\mu N \\\\ '
               + 'f_{\\text{動}} &= \\mu N \\\\ N &= mg\\cos\\theta \\\\ '
               + 'F_s &= kx \\end{aligned}',
        formulaFallback: 'W = mg　f靜 ≤ μN　f動 = μN　N = mg cosθ　F_s = kx',

        controls: {
            selects: [
                {
                    key: 'scene', label: '情境', def: 'table',
                    options: [
                        { v: 'table', t: SCENE_LABELS.table },
                        { v: 'hang', t: SCENE_LABELS.hang },
                        { v: 'spring', t: SCENE_LABELS.spring },
                        { v: 'incline', t: SCENE_LABELS.incline },
                        { v: 'sandbox', t: SCENE_LABELS.sandbox },
                    ],
                },
                {
                    key: 'force', label: '要看的力', def: 'gravity',
                    when: pn => pn.scene !== 'sandbox',
                    options: [
                        { v: 'gravity', t: '重力 W' },
                        { v: 'normal', t: '支持力 N' },
                        { v: 'friction', t: '摩擦力 f' },
                        { v: 'tension', t: '張力 T' },
                        { v: 'spring', t: '彈力 F_s' },
                    ],
                },
                {
                    key: 'elem', label: '三要素', def: 'all', live: true,
                    options: [
                        { v: 'all', t: '全部顯示' },
                        { v: 'point', t: '只標示作用點' },
                        { v: 'dir', t: '只標示方向' },
                        { v: 'mag', t: '只標示大小' },
                    ],
                },
            ],
            sliders: [
                { key: 'm', label: '質量 m', unit: 'kg',
                  min: 1, max: 10, step: 0.5, def: 5,
                  when: pn => pn.scene !== 'sandbox' },
                { key: 'mu', label: '摩擦係數 μ', unit: '',
                  min: 0, max: 0.6, step: 0.05, def: 0.3,
                  when: pn => pn.scene === 'incline' },
                { key: 'theta', label: '斜面角度 θ', unit: '°',
                  min: 10, max: 45, step: 1, def: 15,
                  when: pn => pn.scene === 'incline' },
                { key: 'k', label: '彈簧常數 k', unit: 'N/m',
                  min: 100, max: 300, step: 10, def: 200,
                  when: pn => pn.scene === 'spring' },
                { key: 'x', label: '伸長量 x', unit: 'm',
                  min: 0.05, max: 0.25, step: 0.005, def: 0.245, dec: 3,
                  when: pn => pn.scene === 'spring' },
                { key: 'mag', label: '力的大小 F', unit: 'N',
                  min: 0, max: 80, step: 0.5, def: 30,
                  when: pn => pn.scene === 'sandbox' },
                { key: 'ang', label: '方向角', unit: '°',
                  min: -180, max: 180, step: 1, def: 30,
                  when: pn => pn.scene === 'sandbox' },
            ],
        },

        cards: [
            { label: '種類', id: 'cardKind', unit: '' },
            { label: '施力物體', id: 'cardAgent', unit: '' },
            { label: '大小', id: 'cardMag', unit: 'N', highlight: true },
            { label: '方向', id: 'cardAngle', unit: '°', highlight: true },
            { label: '作用點', id: 'cardPoint', unit: '' },
            { label: '方向規則', id: 'cardRule', unit: '' },
            { label: '力矩大小', id: 'cardTorque', unit: 'N·m',
              when: pn => pn.scene === 'sandbox' },
        ],

        model,
        values,
        titleText,
        titleScale: 1.3,
        onControl,
        onFrame,

        draw(p, view, t, panel, st) {
            updatePointer(p, view, panel);
            // 拖曳剛改過 sandbox，重算一次，讓這一幀的箭頭就跟著滑鼠。
            st = model(t, panel);
            drawStage(p, view, st.scene, panel);
            drawForces(p, view, st, panel);
            drawHighlights(p, view, st, panel);
            drawLegend(p, view, st);
            if (st.scene === 'sandbox') drawSandboxHandles(p, view);
        },
    });

    // 「開始」在這頁的工作是自動導覽，所以按鈕照著改名字；
    // 實驗介紹寫的是「按自動導覽」，兩者必須對得上。
    if (typeof document !== 'undefined') {
        const sb = document.getElementById('startBtn');
        if (sb) sb.textContent = '自動導覽 TOUR';
    }

    // ======================================================================
    // 給 headless 驗證器的出口
    // ======================================================================
    if (typeof window !== 'undefined') {
        window.__page = {
            WORLD, F_SCALE, PX_PER_M,
            TABLE, HANG, SPRING, INCLINE, SANDBOX, META, SCENE_LABELS,
            sceneForceKeys, sceneForces, selectedForceOf, inclineInfo,
            sandboxTip, sandboxTorque, forceLabel, highlightLabels,
            model, values, titleText, onControl, onFrame,
            getSandbox: () => ({ point: { ...sandbox.point }, mag: sandbox.mag, ang: sandbox.ang }),
        };
    }

    return {
        WORLD, F_SCALE, PX_PER_M,
        sceneForceKeys, sceneForces, selectedForceOf, inclineInfo,
        sandboxTip, sandboxTorque, forceLabel, highlightLabels,
        model, values, titleText,
    };
})();
