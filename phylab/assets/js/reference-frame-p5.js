/**
 * 🚶🚲🚗 參考系（寬螢幕 1280×760 明亮教科書舞台 ＋ LabScene 骨架）
 *
 * 純物理全部在 `reference-frame-kit.js`，本檔只負責繪圖、動畫與 UI 綁定。
 */
var ReferenceFrame = (function () {
    'use strict';

    const Sc = LabScene;
    const K = ReferenceFrameKit;

    const WORLD_W = 1280;
    const WORLD_H = 760;
    const TITLE_TOP = WORLD_H - 64; // 696

    const COL = {
        INK:    [15, 23, 42],
        MUTED:  [71, 85, 105],
        SUBTLE: [148, 163, 184],
        BORDER: [203, 213, 225],
        PANEL:  [248, 250, 252],
        NAVY:   [30, 58, 95],
        CAR:    [200, 50, 38],   // 朱紅 #C83226
        BIKE:   [37, 99, 235],   // 藍 #2563EB
        PERSON: [15, 118, 110],  // 孔雀青 #0F766E
        GROUND: [100, 116, 139], // 灰 #64748B
        SKY_TOP:[239, 246, 255],
        ROAD:   [226, 232, 240],
        LANE:   [241, 245, 249],
    };

    const FORMULA = '\\begin{aligned} \\vec{v}_{\\text{相對}} &= \\vec{v}_{\\text{物體}} - \\vec{v}_{\\text{參照}} \\\\ x_{\\text{相對}} &= x_{\\text{物體}} - x_{\\text{參照}} \\end{aligned}';
    const FORMULA_FALLBACK = 'v_相對 = v_物體 − v_參照';

    const SCENE = { x: 48, y: 42, w: 1184, h: 382 };
    const CHART = { x: 48, y: 446, w: 1184, h: 228 };

    const LANE_Y = {
        car: 222,
        bike: 300,
        person: 374,
    };

    function model(t, panel) {
        return K.state({
            t: t || 0,
            frame: panel.frame || K.DEFAULTS.frame,
            vBike: panel.vBike,
            vCar: panel.vCar,
            vPerson: panel.vPerson,
        });
    }

    function fmtSigned(v) {
        const val = Math.abs(v) < 1e-9 ? 0 : v;
        return (val > 0 ? '+' : '') + val.toFixed(1);
    }

    function values(t, panel, sol, st) {
        const s = st || model(t, panel);
        return {
            cardRef:    fmtSigned(s.vRef),
            cardBike:   fmtSigned(s.vRel.bike),
            cardCar:    fmtSigned(s.vRel.car),
            cardPerson: fmtSigned(s.vRel.person),
            cardGround: fmtSigned(s.vRel.ground),
        };
    }

    function titleText(t, panel, sol) {
        const s = sol || model(t, panel);
        return `參照物：${s.frameName}（v_{參照} = ${fmtSigned(s.vRef)} m/s）｜自行車 ${fmtSigned(s.vRel.bike)} m/s · 汽車 ${fmtSigned(s.vRel.car)} m/s · 行人 ${fmtSigned(s.vRel.person)} m/s`;
    }

    function onReset(reason, panel) {
        if (reason === 'reset' && panel) {
            panel.set('frame', K.DEFAULTS.frame);
            panel.set('vBike', K.DEFAULTS.vBike);
            panel.set('vCar', K.DEFAULTS.vCar);
            panel.set('vPerson', K.DEFAULTS.vPerson);
        }
    }

    function worldToPx(view, wx, wy) {
        return { x: view.toScreenX(wx), y: view.toScreenY(wy) };
    }

    function drawArrow(p, view, wx, wy, dxWorld, col, weight) {
        if (Math.abs(dxWorld) < 6) return;
        const x1 = view.toScreenX(wx);
        const y1 = view.toScreenY(wy);
        const x2 = view.toScreenX(wx + dxWorld);
        const y2 = y1;
        const dir = dxWorld >= 0 ? 1 : -1;
        const head = Sc.L(view, 9, 5);
        const shaftEnd = x2 - dir * head * 0.85;
        p.push();
        Sc.strokeOn(p, col, Sc.L(view, weight || 3, 1.8));
        p.strokeCap(p.SQUARE);
        if (Math.abs(x2 - x1) > head * 0.9) {
            p.line(x1, y1, shaftEnd, y2);
        }
        p.noStroke();
        p.fill(col[0], col[1], col[2]);
        p.triangle(x2, y2, x2 - dir * head, y2 - head * 0.62, x2 - dir * head, y2 + head * 0.62);
        p.pop();
    }

    function drawTree(p, view, sx, sy, s) {
        p.push();
        p.noStroke();
        p.fill(120, 83, 52);
        p.rect(sx - 3.5 * s, sy - 20 * s, 7 * s, 20 * s, 1 * s);
        p.fill(46, 125, 92, 230);
        p.ellipse(sx, sy - 34 * s, 32 * s, 30 * s);
        p.fill(66, 153, 110, 220);
        p.ellipse(sx - 7 * s, sy - 31 * s, 20 * s, 20 * s);
        p.ellipse(sx + 8 * s, sy - 30 * s, 18 * s, 18 * s);
        p.pop();
    }

    function drawCar(p, view, cx, cy, isRef) {
        const s = view.scale;
        p.push();
        p.translate(cx, cy);
        if (isRef) {
            p.noFill();
            p.stroke(COL.CAR[0], COL.CAR[1], COL.CAR[2], 140);
            p.strokeWeight(2 * s);
            p.drawingContext.setLineDash([5 * s, 4 * s]);
            p.rect(-52 * s, -32 * s, 104 * s, 56 * s, 10 * s);
            p.drawingContext.setLineDash([]);
        }
        // 車身陰影
        p.noStroke();
        p.fill(15, 23, 42, 24);
        p.ellipse(0, 18 * s, 82 * s, 10 * s);
        // 車身
        p.fill(COL.CAR[0], COL.CAR[1], COL.CAR[2]);
        p.rect(-38 * s, -10 * s, 76 * s, 21 * s, 6 * s);
        // 車頂
        p.fill(175, 40, 30);
        p.beginShape();
        p.vertex(-24 * s, -10 * s);
        p.vertex(-14 * s, -24 * s);
        p.vertex(16 * s, -24 * s);
        p.vertex(27 * s, -10 * s);
        p.endShape(p.CLOSE);
        // 車窗
        p.fill(219, 234, 254);
        p.beginShape();
        p.vertex(-19 * s, -10 * s);
        p.vertex(-11 * s, -20 * s);
        p.vertex(13 * s, -20 * s);
        p.vertex(21 * s, -10 * s);
        p.endShape(p.CLOSE);
        // 車燈
        p.fill(254, 240, 138);
        p.rect(34 * s, -5 * s, 5 * s, 7 * s, 2 * s);
        // 車輪
        p.fill(30, 41, 59);
        p.ellipse(-22 * s, 12 * s, 18 * s, 18 * s);
        p.ellipse(22 * s, 12 * s, 18 * s, 18 * s);
        p.fill(226, 232, 240);
        p.ellipse(-22 * s, 12 * s, 8 * s, 8 * s);
        p.ellipse(22 * s, 12 * s, 8 * s, 8 * s);
        p.pop();
    }

    function drawBike(p, view, cx, cy, t, vRel, isRef) {
        const s = view.scale;
        p.push();
        p.translate(cx, cy);
        if (isRef) {
            p.noFill();
            p.stroke(COL.BIKE[0], COL.BIKE[1], COL.BIKE[2], 140);
            p.strokeWeight(2 * s);
            p.drawingContext.setLineDash([5 * s, 4 * s]);
            p.rect(-42 * s, -34 * s, 84 * s, 58 * s, 10 * s);
            p.drawingContext.setLineDash([]);
        }
        p.noStroke();
        p.fill(15, 23, 42, 22);
        p.ellipse(0, 18 * s, 58 * s, 8 * s);

        // 輪子
        p.noFill();
        Sc.strokeOn(p, COL.INK, 2.8 * s);
        p.ellipse(-18 * s, 8 * s, 20 * s, 20 * s);
        p.ellipse(18 * s, 8 * s, 20 * s, 20 * s);

        // 輪輻旋轉
        const ang = t * vRel * 0.4;
        p.stroke(148, 163, 184);
        p.strokeWeight(1.2 * s);
        for (const wx of [-18 * s, 18 * s]) {
            p.line(wx + Math.cos(ang) * 9 * s, 8 * s + Math.sin(ang) * 9 * s,
                   wx - Math.cos(ang) * 9 * s, 8 * s - Math.sin(ang) * 9 * s);
        }

        // 車架
        Sc.strokeOn(p, COL.BIKE, 2.8 * s);
        p.line(-18 * s, 8 * s, -2 * s, 8 * s);
        p.line(-2 * s, 8 * s, 11 * s, -6 * s);
        p.line(-18 * s, 8 * s, -6 * s, -6 * s);
        p.line(-6 * s, -6 * s, 11 * s, -6 * s);
        p.line(18 * s, 8 * s, 10 * s, -12 * s);
        p.line(5 * s, -12 * s, 15 * s, -12 * s);

        // 騎士
        p.noStroke();
        p.fill(COL.BIKE[0], COL.BIKE[1], COL.BIKE[2]);
        p.ellipse(-3 * s, -25 * s, 10 * s, 10 * s);
        Sc.strokeOn(p, COL.INK, 2.6 * s);
        p.line(-4 * s, -20 * s, -6 * s, -6 * s);
        p.line(-4 * s, -17 * s, 9 * s, -12 * s);
        p.line(-6 * s, -6 * s, -2 * s, 6 * s);
        p.pop();
    }

    function drawPerson(p, view, cx, cy, t, vRel, isRef) {
        const s = view.scale;
        const swing = Math.abs(vRel) > 0.1 ? Math.sin(t * 7) * 8 * s : 0;
        p.push();
        p.translate(cx, cy);
        if (isRef) {
            p.noFill();
            p.stroke(COL.PERSON[0], COL.PERSON[1], COL.PERSON[2], 140);
            p.strokeWeight(2 * s);
            p.drawingContext.setLineDash([5 * s, 4 * s]);
            p.rect(-28 * s, -36 * s, 56 * s, 60 * s, 10 * s);
            p.drawingContext.setLineDash([]);
        }
        p.noStroke();
        p.fill(15, 23, 42, 22);
        p.ellipse(0, 18 * s, 28 * s, 7 * s);
        // 頭
        p.fill(COL.PERSON[0], COL.PERSON[1], COL.PERSON[2]);
        p.ellipse(0, -24 * s, 12 * s, 12 * s);
        // 身體與四肢
        Sc.strokeOn(p, COL.PERSON, 3.2 * s);
        p.line(0, -18 * s, 0, 2 * s);
        p.line(0, -12 * s, -swing * 0.8, -1 * s);
        p.line(0, -12 * s, swing * 0.8, -1 * s);
        p.line(0, 2 * s, -swing, 16 * s);
        p.line(0, 2 * s, swing, 16 * s);
        p.pop();
    }

    function worldXToScreen(view, xMeters) {
        const pad = 74;
        const usableW = SCENE.w - pad * 2;
        const frac = (xMeters + K.TRACK_SPAN / 2) / K.TRACK_SPAN;
        const wx = SCENE.x + pad + frac * usableW;
        return view.toScreenX(wx);
    }

    function worldXToWorld(xMeters) {
        const pad = 74;
        const usableW = SCENE.w - pad * 2;
        const frac = (xMeters + K.TRACK_SPAN / 2) / K.TRACK_SPAN;
        return SCENE.x + pad + frac * usableW;
    }

    function drawPanorama(p, view, st) {
        const s = view.scale;
        const sx = view.toScreenX(SCENE.x);
        const sy = view.toScreenY(SCENE.y);
        const sw = Sc.L(view, SCENE.w);
        const sh = Sc.L(view, SCENE.h);

        // 外框與底色
        p.push();
        p.fill(255);
        p.stroke(COL.BORDER[0], COL.BORDER[1], COL.BORDER[2]);
        p.strokeWeight(Sc.L(view, 1.5, 1));
        p.rect(sx, sy, sw, sh, 8 * s);

        // 裁切至舞台區內
        const ctx = p.drawingContext;
        ctx.save();
        ctx.beginPath();
        ctx.rect(sx + 1, sy + 1, sw - 2, sh - 2);
        ctx.clip();

        // 天空帶
        p.noStroke();
        p.fill(COL.SKY_TOP[0], COL.SKY_TOP[1], COL.SKY_TOP[2]);
        p.rect(sx, sy, sw, Sc.L(view, 128));

        // 路邊參考標記（隨地面參考系移動：v_ground_rel = -v_ref）
        const horizonY = view.toScreenY(SCENE.y + 128);
        const groundShift = st.xRel.ground;
        p.stroke(203, 213, 225);
        p.strokeWeight(1.5 * s);
        p.line(sx, horizonY, sx + sw, horizonY);

        // 三條車道底色
        const roadTop = view.toScreenY(SCENE.y + 128);
        p.noStroke();
        p.fill(248, 250, 252);
        p.rect(sx, roadTop, sw, Sc.L(view, 78));
        p.fill(241, 245, 249);
        p.rect(sx, roadTop + Sc.L(view, 78), sw, Sc.L(view, 78));
        p.fill(248, 250, 252);
        p.rect(sx, roadTop + Sc.L(view, 156), sw, Sc.L(view, 98));

        for (let m = -60; m <= 60; m += 20) {
            const xm = K.wrapPos(m + groundShift, K.TRACK_SPAN);
            const tx = worldXToScreen(view, xm);
            drawTree(p, view, tx, horizonY - 2 * s, s * 0.92);
            // 公里樁（畫在道路上方避免被遮擋）
            p.noStroke();
            p.fill(255);
            p.stroke(COL.GROUND[0], COL.GROUND[1], COL.GROUND[2]);
            p.strokeWeight(1 * s);
            p.rect(tx - 18 * s, horizonY - 19 * s, 36 * s, 16 * s, 3 * s);
            p.noStroke();
            p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
            p.textAlign(p.CENTER, p.CENTER);
            p.textSize(Sc.L(view, 9.5, 7));
            p.textStyle(p.BOLD);
            p.text(`${m >= 0 ? '+' : ''}${m}m`, tx, horizonY - 11 * s);
        }

        // 虛線分隔
        p.stroke(203, 213, 225);
        p.strokeWeight(1.5 * s);
        ctx.setLineDash([10 * s, 8 * s]);
        p.line(sx, roadTop + Sc.L(view, 78), sx + sw, roadTop + Sc.L(view, 78));
        p.line(sx, roadTop + Sc.L(view, 156), sx + sw, roadTop + Sc.L(view, 156));
        ctx.setLineDash([]);

        // 車道名稱標籤
        const lanes = [
            { name: '汽車道', y: LANE_Y.car, col: COL.CAR },
            { name: '自行車道', y: LANE_Y.bike, col: COL.BIKE },
            { name: '人行道', y: LANE_Y.person, col: COL.PERSON },
        ];
        for (const ln of lanes) {
            p.noStroke();
            p.fill(ln.col[0], ln.col[1], ln.col[2], 190);
            p.textAlign(p.LEFT, p.CENTER);
            p.textSize(Sc.L(view, 13, 9));
            p.textStyle(p.BOLD);
            p.text(ln.name, sx + Sc.L(view, 14), view.toScreenY(ln.y));
        }

        // 左上角參照系狀態徽章
        Sc.badge(
            p, view,
            view.toScreenX(SCENE.x + 150),
            view.toScreenY(SCENE.y + 28),
            `目前參照物：${st.frameName}`,
            { size: 14, col: COL.NAVY }
        );
        Sc.badge(
            p, view,
            view.toScreenX(SCENE.x + SCENE.w - 178),
            view.toScreenY(SCENE.y + 28),
            `地面相對速度：${fmtSigned(st.vRel.ground)} m/s`,
            { size: 13, col: COL.GROUND }
        );

        // 畫三個物體
        const arrowScale = 5.2;
        const carWx = worldXToWorld(st.xView.car);
        const bikeWx = worldXToWorld(st.xView.bike);
        const personWx = worldXToWorld(st.xView.person);

        drawCar(p, view, view.toScreenX(carWx), view.toScreenY(LANE_Y.car), st.frame === 'car');
        drawArrow(p, view, carWx, LANE_Y.car - 32, st.vRel.car * arrowScale, COL.CAR, 3.2);
        Sc.badge(
            p, view,
            view.toScreenX(carWx),
            view.toScreenY(LANE_Y.car - 46),
            `汽車 ${fmtSigned(st.vRel.car)} m/s (${st.labels.car})`,
            { size: 12, col: COL.CAR, min: 8 }
        );

        drawBike(p, view, view.toScreenX(bikeWx), view.toScreenY(LANE_Y.bike), st.t, st.vRel.bike, st.frame === 'bike');
        drawArrow(p, view, bikeWx, LANE_Y.bike - 34, st.vRel.bike * arrowScale, COL.BIKE, 3.2);
        Sc.badge(
            p, view,
            view.toScreenX(bikeWx),
            view.toScreenY(LANE_Y.bike - 48),
            `自行車 ${fmtSigned(st.vRel.bike)} m/s (${st.labels.bike})`,
            { size: 12, col: COL.BIKE, min: 8 }
        );

        drawPerson(p, view, view.toScreenX(personWx), view.toScreenY(LANE_Y.person), st.t, st.vRel.person, st.frame === 'person');
        drawArrow(p, view, personWx, LANE_Y.person - 36, st.vRel.person * arrowScale, COL.PERSON, 3.2);
        Sc.badge(
            p, view,
            view.toScreenX(personWx),
            view.toScreenY(LANE_Y.person - 50),
            `行人 ${fmtSigned(st.vRel.person)} m/s (${st.labels.person})`,
            { size: 12, col: COL.PERSON, min: 8 }
        );

        ctx.restore();
        p.pop();
    }

    function drawVelocityComparison(p, view, st) {
        const s = view.scale;
        const px = view.toScreenX(CHART.x);
        const py = view.toScreenY(CHART.y);
        const pw = Sc.L(view, CHART.w);
        const ph = Sc.L(view, CHART.h);

        p.push();
        p.fill(255);
        p.stroke(COL.BORDER[0], COL.BORDER[1], COL.BORDER[2]);
        p.strokeWeight(Sc.L(view, 1.5, 1));
        p.rect(px, py, pw, ph, 8 * s);

        // 左區：相對速度水平條形比較圖
        const leftW = 790;
        const zeroWx = CHART.x + 425;
        const vMax = 30;
        const halfBarPx = Sc.L(view, 285);
        const zeroSx = view.toScreenX(zeroWx);

        p.noStroke();
        p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.textAlign(p.LEFT, p.TOP);
        p.textSize(Sc.L(view, 16, 10));
        p.textStyle(p.BOLD);
        p.text(`相對速度比較（以「${st.frameName}」為參照）`, px + Sc.L(view, 20), py + Sc.L(view, 16));

        // 零線與刻度
        const barTop = py + Sc.L(view, 52);
        const barBot = py + ph - Sc.L(view, 26);
        p.stroke(226, 232, 240);
        p.strokeWeight(1 * s);
        for (const tick of [-30, -20, -10, 0, 10, 20, 30]) {
            const tx = zeroSx + (tick / vMax) * halfBarPx;
            p.line(tx, barTop, tx, barBot);
            p.noStroke();
            p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
            p.textAlign(p.CENTER, p.TOP);
            p.textSize(Sc.L(view, 11, 8));
            p.textStyle(p.NORMAL);
            p.text(`${tick > 0 ? '+' : ''}${tick}`, tx, barBot + Sc.L(view, 4));
            p.stroke(226, 232, 240);
            p.strokeWeight(1 * s);
        }
        Sc.strokeOn(p, COL.INK, Sc.L(view, 1.8, 1));
        p.line(zeroSx, barTop, zeroSx, barBot);

        const rows = [
            { key: 'ground', name: '地面', v: st.vRel.ground, col: COL.GROUND },
            { key: 'bike',   name: '自行車', v: st.vRel.bike, col: COL.BIKE },
            { key: 'car',    name: '汽車', v: st.vRel.car, col: COL.CAR },
            { key: 'person', name: '行人', v: st.vRel.person, col: COL.PERSON },
        ];
        const rowH = (barBot - barTop) / rows.length;
        rows.forEach((row, i) => {
            const cy = barTop + rowH * (i + 0.5);
            const isRef = st.frame === row.key;
            p.noStroke();
            p.fill(row.col[0], row.col[1], row.col[2]);
            p.textAlign(p.RIGHT, p.CENTER);
            p.textSize(Sc.L(view, 14, 9));
            p.textStyle(p.BOLD);
            p.text(isRef ? `${row.name} ★` : row.name, view.toScreenX(CHART.x + 116), cy);

            const clamped = Math.max(-vMax, Math.min(vMax, row.v));
            const bw = (clamped / vMax) * halfBarPx;
            const bh = rowH * 0.52;
            p.fill(row.col[0], row.col[1], row.col[2], isRef ? 60 : 215);
            if (Math.abs(bw) >= 1) {
                const bx = bw >= 0 ? zeroSx : zeroSx + bw;
                p.rect(bx, cy - bh / 2, Math.abs(bw), bh, 3 * s);
            }
            p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
            p.textAlign(bw >= 0 ? p.LEFT : p.RIGHT, p.CENTER);
            p.textSize(Sc.L(view, 12, 8.5));
            p.textStyle(p.BOLD);
            const labelX = zeroSx + bw + (bw >= 0 ? Sc.L(view, 8) : -Sc.L(view, 8));
            p.text(`${fmtSigned(row.v)} m/s`, labelX, cy);
        });

        // 分隔線
        const divX = view.toScreenX(CHART.x + leftW + 18);
        p.stroke(226, 232, 240);
        p.strokeWeight(1.5 * s);
        p.line(divX, py + Sc.L(view, 16), divX, py + ph - Sc.L(view, 16));

        // 右區：即時伽利略速度減法卡
        const rx = divX + Sc.L(view, 22);
        p.noStroke();
        p.fill(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.textAlign(p.LEFT, p.TOP);
        p.textSize(Sc.L(view, 15, 10));
        p.textStyle(p.BOLD);
        p.text('速度變換計算', rx, py + Sc.L(view, 16));

        p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
        Sc.drawRichText(
            p,
            `v_{相對} = v_{地面} − v_{${st.frameName}} (${fmtSigned(st.vRef)})`,
            rx,
            py + Sc.L(view, 50),
            Sc.L(view, 12.5, 8.5),
            'left'
        );

        const lines = [
            { name: '自行車', vg: st.vGround.bike, vr: st.vRel.bike, col: COL.BIKE },
            { name: '汽車',   vg: st.vGround.car,  vr: st.vRel.car,  col: COL.CAR },
            { name: '行人',   vg: st.vGround.person, vr: st.vRel.person, col: COL.PERSON },
        ];
        lines.forEach((ln, i) => {
            const ly = py + Sc.L(view, 78 + i * 38);
            p.fill(ln.col[0], ln.col[1], ln.col[2]);
            p.textSize(Sc.L(view, 13.5, 9));
            p.textStyle(p.BOLD);
            p.text(`${ln.name}：${fmtSigned(ln.vg)} − (${fmtSigned(st.vRef)}) = ${fmtSigned(ln.vr)} m/s`, rx, ly);
        });

        p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
        p.textSize(Sc.L(view, 12, 8));
        p.textStyle(p.NORMAL);
        p.text(
            `車距不變量（汽車−自行車）= ${st.separations.carMinusBike.toFixed(1)} m`,
            rx, py + Sc.L(view, 194)
        );
        p.pop();
    }

    function draw(p, view, t, panel, sol) {
        const st = sol || model(t, panel);
        drawPanorama(p, view, st);
        drawVelocityComparison(p, view, st);
    }

    function init() {
        let panelRef = null;
        Sc.run({
            worldW: WORLD_W,
            worldH: WORLD_H,
            titleTop: TITLE_TOP,
            singleToggle: true,
            formula: FORMULA,
            formulaFallback: FORMULA_FALLBACK,
            controls: {
                selects: [
                    {
                        key: 'frame',
                        label: '參照物',
                        def: K.DEFAULTS.frame,
                        live: true,
                        options: K.FRAME_ORDER.map(k => ({ v: k, t: K.FRAME_NAMES[k] })),
                    },
                ],
                sliders: [
                    { key: 'vBike',   label: '自行車速度', unit: 'm/s', min: K.LIMITS.vBike.min,   max: K.LIMITS.vBike.max,   step: K.LIMITS.vBike.step,   def: K.DEFAULTS.vBike,   dec: 0 },
                    { key: 'vCar',    label: '汽車速度',   unit: 'm/s', min: K.LIMITS.vCar.min,    max: K.LIMITS.vCar.max,    step: K.LIMITS.vCar.step,    def: K.DEFAULTS.vCar,    dec: 0 },
                    { key: 'vPerson', label: '行人速度',   unit: 'm/s', min: K.LIMITS.vPerson.min, max: K.LIMITS.vPerson.max, step: K.LIMITS.vPerson.step, def: K.DEFAULTS.vPerson, dec: 0 },
                ],
            },
            cards: [
                { id: 'cardRef',    label: '參照物速度 $v_{\\text{參照}}$', unit: 'm/s', highlight: true },
                { id: 'cardBike',   label: '自行車相對速度',    unit: 'm/s' },
                { id: 'cardCar',    label: '汽車相對速度',      unit: 'm/s' },
                { id: 'cardPerson', label: '行人相對速度',      unit: 'm/s' },
                { id: 'cardGround', label: '地面相對速度',      unit: 'm/s' },
            ],
            model: (t, panel) => {
                panelRef = panel;
                return model(t, panel);
            },
            solve: (t, panel, st) => st,
            values,
            titleText,
            draw,
            onReset: (reason) => onReset(reason, panelRef),
        });
    }

    init();

    return { model, values, titleText };
})();
