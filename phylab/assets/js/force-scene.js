/**
 * 力的**畫面**工具（純繪圖，沒有 p5 生命週期）
 *
 * 兩頁共用同一種力箭頭：
 *
 *   · 箭尾＝作用點（白色圓環的實心點）
 *   · 箭身長度＝力的大小（頁面給 scale）
 *   · 箭頭方向＝力的方向（**數學角度**：0° 向右、90° 向上）
 *
 * ⚠️ **y 的反轉只發生在這裡。** 世界座標是 y 向下，`ForceKit` 的向量是
 *    y 向上；`arrowFrom()` 是唯一把 `sin` 取負的地方。頁面若自己再反轉
 *    一次，畫面看起來仍然「有一支箭頭」，只是它指向另一邊——而卡片上的
 *    每個數字都還是對的（和電學「畫的、算的是兩份程式」同一類缺陷）。
 *
 * ⚠️ 這個檔案沒有 `new p5(`，所以 `patch-site.py` 會跳過它（和
 *    `machine-scene.js`、`thermal-scene.js` 一樣）。這是預期的，不是補丁壞了。
 */
var ForceScene = (function () {
    'use strict';

    const DEG = Math.PI / 180;

    // 共用配色（和 style guide 一致：紅＝F₁、藍＝F₂、綠＝合力）
    const C = {
        F1: [239, 68, 68],          // 分力 1／施力
        F2: [59, 130, 246],         // 分力 2
        R: [34, 197, 94],           // 合力
        GRAV: [220, 38, 38],        // 重力
        NORMAL: [37, 99, 235],      // 支持力
        FRICTION: [234, 88, 12],    // 摩擦力
        TENSION: [139, 92, 246],    // 張力
        SPRING: [22, 163, 74],      // 彈力
        INK: [15, 23, 42],
        MUTE: [148, 163, 184],
        GRID: [226, 232, 240],
        STAGE: [248, 250, 252],
        WOOD: [203, 213, 225],
        WOOD_DARK: [148, 163, 184],
        HILITE: [251, 191, 36],     // 三要素的聚光燈
        WHITE: [255, 255, 255],
    };

    function fillW(p, view, col, a) {
        p.fill(col[0], col[1], col[2], a == null ? 255 : a);
    }

    function strokeW(p, view, col, w, a) {
        p.stroke(col[0], col[1], col[2], a == null ? 255 : a);
        p.strokeWeight(w);
    }

    /** 世界座標的矩形（兩點順序不拘）。 */
    function rectW(p, view, x1, y1, x2, y2) {
        const sx = view.toScreenX(Math.min(x1, x2));
        const sy = view.toScreenY(Math.min(y1, y2));
        p.rect(sx, sy, view.len(Math.abs(x2 - x1)), view.len(Math.abs(y2 - y1)));
    }

    function lineW(p, view, x1, y1, x2, y2, col, w, a) {
        strokeW(p, view, col, w, a);
        p.line(view.toScreenX(x1), view.toScreenY(y1),
               view.toScreenX(x2), view.toScreenY(y2));
    }

    /** 虛線。`setLineDash` 不屬於 p5 的設色快取，見 README 陷阱二十九。 */
    function dashW(p, view, x1, y1, x2, y2, col, w, a, pattern) {
        const ctx = p.drawingContext;
        const on = !!ctx.setLineDash;
        if (on) ctx.setLineDash(pattern || [view.len(9, 4), view.len(7, 3)]);
        strokeW(p, view, col, w, a);
        p.line(view.toScreenX(x1), view.toScreenY(y1),
               view.toScreenX(x2), view.toScreenY(y2));
        if (on) ctx.setLineDash([]);
    }

    /**
     * 世界座標的箭頭。長度太短就只畫一顆點——免得留下一個看不出方向的
     * 三角形（合力接近 0 的畫面會出現）。
     */
    function arrowW(p, view, x1, y1, x2, y2, col, w, a, headScale) {
        const ax = view.toScreenX(x1), ay = view.toScreenY(y1);
        const bx = view.toScreenX(x2), by = view.toScreenY(y2);
        const dx = bx - ax, dy = by - ay;
        const px = Math.hypot(dx, dy);
        const k = headScale == null ? 1 : headScale;

        if (px < 3) {
            p.noStroke();
            fillW(p, view, col, a);
            p.ellipse(bx, by, view.len(9, 4), view.len(9, 4));
            return;
        }

        const head = Math.min(px * 0.42, view.len(20, 11) * k);
        const ang = Math.atan2(dy, dx);
        strokeW(p, view, col, w, a);
        p.line(ax, ay, bx - head * Math.cos(ang), by - head * Math.sin(ang));
        p.noStroke();
        fillW(p, view, col, a);
        p.triangle(bx, by,
            bx - head * Math.cos(ang - 0.42), by - head * Math.sin(ang - 0.42),
            bx - head * Math.cos(ang + 0.42), by - head * Math.sin(ang + 0.42));
    }

    /** 作用點：實心圓 + 白環。 */
    function dotW(p, view, x, y, r, col, a) {
        const sx = view.toScreenX(x), sy = view.toScreenY(y);
        const d = view.len((r || 7) * 2);
        p.noStroke();
        fillW(p, view, col, a);
        p.ellipse(sx, sy, d, d);
        if (a != null && a < 255) return;
        p.noFill();
        p.stroke(255);
        p.strokeWeight(view.len(2.5, 1.5));
        p.ellipse(sx, sy, d + view.len(2, 1), d + view.len(2, 1));
        p.noStroke();
    }

    /** 白底彩框的數值標籤。`LabScene.badge()` 吃畫布像素，這裡換算世界座標。 */
    function badgeW(p, view, wx, wy, text, o) {
        o = o || {};
        if (o.min == null) o = Object.assign({}, o, { min: 12 });
        LabScene.badge(p, view, view.toScreenX(wx), view.toScreenY(wy), text, o);
    }

    /**
     * 從 `(x, y)` 畫一個力，回傳箭尖與世界方向。
     *
     * `angleDeg` 是**數學角度**；內部 `uy = −sin` 是這一整套唯一的 y 反轉。
     * `opts.scale` 是「一牛頓幾個世界單位」。
     */
    function arrowFrom(p, view, x, y, mag, angleDeg, opts) {
        opts = opts || {};
        const ux = Math.cos(angleDeg * DEG);
        const uy = -Math.sin(angleDeg * DEG);
        const len = mag * (opts.scale == null ? 1 : opts.scale);
        const ex = x + ux * len;
        const ey = y + uy * len;

        if (len > 0.5) {
            arrowW(p, view, x, y, ex, ey,
                   opts.col || C.INK,
                   opts.w == null ? 3 : opts.w,
                   opts.a == null ? 255 : opts.a,
                   opts.head);
        }
        if (opts.dot) {
            dotW(p, view, x, y, opts.dotR || 7,
                 opts.col || C.INK,
                 opts.a == null ? 255 : opts.a);
        }
        return { x: ex, y: ey, ux, uy, len };
    }

    /** 沿某個數學角度的直線（方向線／座標軸）。回傳兩端與單位向量。 */
    function directionLine(p, view, cx, cy, angleDeg, halfLen, col, w, a, dash) {
        const ux = Math.cos(angleDeg * DEG);
        const uy = -Math.sin(angleDeg * DEG);
        const x1 = cx - ux * halfLen, y1 = cy - uy * halfLen;
        const x2 = cx + ux * halfLen, y2 = cy + uy * halfLen;
        if (dash) dashW(p, view, x1, y1, x2, y2, col, w, a);
        else lineW(p, view, x1, y1, x2, y2, col, w, a);
        return { x1, y1, x2, y2, ux, uy };
    }

    /**
     * 角度弧。`a1`、`a2` 是數學角度（度），從 a1 逆時針掃到 a2。
     * 用取樣而不是 p5.arc：p5.arc 吃的是畫布角度（y 向下、順時針為正），
     * 兩套慣例混在一起最容易「弧畫在另一邊」而沒有任何錯誤訊息。
     */
    function angleArc(p, view, cx, cy, r, a1, a2, col, w, a) {
        const n = Math.max(2, Math.ceil(Math.abs(a2 - a1) / 4));
        p.noFill();
        strokeW(p, view, col, w, a);
        p.beginShape();
        for (let i = 0; i <= n; i++) {
            const ang = (a1 + (a2 - a1) * i / n) * DEG;
            p.vertex(view.toScreenX(cx + r * Math.cos(ang)),
                     view.toScreenY(cy - r * Math.sin(ang)));
        }
        p.endShape();
    }

    /** 多邊形輪廓（世界座標）。 */
    function polyW(p, view, pts, col, w, a, dash) {
        if (!pts.length) return;
        const ctx = p.drawingContext;
        const on = !!ctx.setLineDash;
        if (dash && on) ctx.setLineDash([view.len(7, 3), view.len(6, 3)]);
        p.noFill();
        strokeW(p, view, col, w, a);
        p.beginShape();
        for (const q of pts) p.vertex(view.toScreenX(q.x), view.toScreenY(q.y));
        p.endShape();
        if (dash && on) ctx.setLineDash([]);
    }

    /** 填色多邊形（世界座標）。 */
    function fillPolyW(p, view, pts, col, a) {
        if (!pts.length) return;
        p.noStroke();
        fillW(p, view, col, a);
        p.beginShape();
        for (const q of pts) p.vertex(view.toScreenX(q.x), view.toScreenY(q.y));
        p.endShape(p.CLOSE);
    }

    /** 文字（世界座標）。`align` 用 p5 的常數。 */
    function textW(p, view, wx, wy, text, size, col, align, a) {
        p.noStroke();
        fillW(p, view, col || C.INK, a);
        p.textSize(view.len(size, 12));
        p.textStyle(p.BOLD);
        p.textAlign(align == null ? p.CENTER : align, p.CENTER);
        p.text(text, view.toScreenX(wx), view.toScreenY(wy));
    }

    return {
        DEG, C,
        fillW, strokeW, rectW, lineW, dashW, arrowW, dotW, badgeW,
        arrowFrom, directionLine, angleArc, polyW, fillPolyW, textW,
    };
})();
