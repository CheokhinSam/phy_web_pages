/**
 * ⚡ 動能定理與機械能守恆（寬螢幕 1280×760 投影構圖 ＋ 精工 2.5D ＋ 真數學下標 ＋ 直接拖曳）
 *
 * 對應人教版高中物理必修二第八章：
 *   A. 雙斜面軌道（track）  ：機械能守恆 vs 摩擦損耗（拖曳滑塊調 h₀）
 *   B. 斜拉力與動能定理（work）：恆力正／零／負功與 W_合 = ΔE_k（拖曳 F 箭尖與 s 標記）
 *   C. 彈簧彈射上坡（spring）：彈性勢能 ↔ 動能 ↔ 重力勢能（拖曳 x₀ 與斜面傾角 θ）
 *
 * 骨架沿用 `lab-scene.js`，純物理全部在 `energy-kit.js`。
 */
var WorkEnergy = (function () {
    'use strict';

    const Sc = LabScene;
    const Ek = EnergyKit;
    const DEG = Math.PI / 180;

    // 寬螢幕邏輯世界（接近 16:9 投影比例：左 65% 實驗舞台，右 31% 能量儀表）
    const WORLD_W = 1280;
    const WORLD_H = 760;
    const TITLE_TOP = WORLD_H - 64; // 696

    // 與 UI/UX Pro Max Swiss Modernism 2.0（Institutional Navy #1E3A5F）協調的物理語意色票
    const COL = {
        INK:     [15, 23, 42],
        MUTED:   [71, 85, 105],
        SUBTLE:  [148, 163, 184],
        BORDER:  [203, 213, 225],
        TRACK:   [30, 58, 95],      // Institutional Navy
        TRACK_L: [233, 238, 245],
        TRACK_D: [203, 213, 225],
        BLOCK:   [30, 58, 95],
        BLOCK_D: [15, 23, 42],
        EP:      [29, 78, 216],     // 重力勢能：#1D4ED8
        EP_TOP:  [59, 130, 246],
        EK:      [4, 120, 87],      // 動能：#047857
        EK_TOP:  [16, 185, 129],
        Q:       [180, 83, 9],      // 摩擦生熱：#B45309
        Q_TOP:   [217, 119, 6],
        EP_EL:   [109, 40, 217],    // 彈性勢能：#6D28D9
        EP_EL_T: [139, 92, 246],
        FORCE:   [185, 28, 28],     // 拉力 F：#B91C1C
        FRIC:    [180, 83, 9],      // 摩擦力 f：#B45309
        NORMAL:  [29, 78, 216],     // 支持力 N：#1D4ED8
        TEAL:    [15, 118, 110],    // 水平分力 Fx
        PAPER:   [255, 255, 255],
    };

    const MODE_LABELS = {
        track:  '雙斜面軌道（守恆與摩擦）',
        work:   '斜拉力與動能定理',
        spring: '彈簧彈射上坡',
    };

    const FORMULA = {
        track: '\\begin{aligned} E_k + E_p + Q &= mgh_0 \\\\ v &= \\sqrt{2g(h_0 - h)} \\end{aligned}',
        work:  '\\begin{aligned} W_F &= Fs\\cos\\theta \\\\ W_{\\text{合}} &= \\Delta E_k \\end{aligned}',
        spring:'\\begin{aligned} E_{p,\\text{彈}} &= \\tfrac{1}{2}kx^2 \\\\ h_{\\max} &= \\frac{kx_0^2}{2mg} \\end{aligned}',
    };

    const FORMULA_FALLBACK = {
        track:  'E_k + E_p + Q = mgh₀　|　v = √(2g(h₀ − h))',
        work:   'W_F = F s cosθ　|　W_合 = ΔE_k',
        spring: 'E_p,彈 = ½kx²　|　h_max = kx₀² / (2mg)',
    };

    const isTrack  = (p) => (p.mode || 'track') === 'track';
    const isWork   = (p) => p.mode === 'work';
    const isSpring = (p) => p.mode === 'spring';

    let currentPanel = null;
    let trackTime = 0;
    let springTime = 0;
    let workFrac = 1;
    let trail = [];
    let lastTrailT = -1;

    // 直接拖曳狀態
    let pointerBound = false;
    let lastView = null;
    let activeDrag = null;
    let hoverHandle = null;
    let handles = [];

    function snap(val, spec) {
        const clamped = Math.max(spec.min, Math.min(spec.max, val));
        const steps = Math.round((clamped - spec.min) / spec.step);
        const raw = spec.min + steps * spec.step;
        return Number(Math.max(spec.min, Math.min(spec.max, raw)).toFixed(4));
    }

    function setSlider(key, val) {
        const el = document.getElementById(key + 'Slider');
        if (!el) return;
        const sVal = String(val);
        if (el.value === sVal) return;
        el.value = sVal;
        el.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function clientToWorld(canvas, view, clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        const px = clientX - rect.left;
        const py = clientY - rect.top;
        const r = view.rect;
        return {
            wx: ((px - r.x) / r.w) * WORLD_W,
            wy: ((py - r.y) / r.h) * WORLD_H,
        };
    }

    function hitHandle(wx, wy) {
        let best = null;
        let bestD = Infinity;
        for (const h of handles) {
            const d = Math.hypot(wx - h.x, wy - h.y);
            if (d <= h.r && d < bestD) {
                bestD = d;
                best = h;
            }
        }
        return best;
    }

    function bindPointer(canvas) {
        if (pointerBound || !canvas) return;
        pointerBound = true;

        canvas.addEventListener('pointerdown', (e) => {
            if (!lastView) return;
            const { wx, wy } = clientToWorld(canvas, lastView, e.clientX, e.clientY);
            const h = hitHandle(wx, wy);
            if (!h) return;
            e.preventDefault();
            activeDrag = h;
            canvas.setPointerCapture(e.pointerId);
            canvas.style.cursor = 'grabbing';
            h.onDrag(wx, wy);
        });

        canvas.addEventListener('pointermove', (e) => {
            if (!lastView) return;
            const { wx, wy } = clientToWorld(canvas, lastView, e.clientX, e.clientY);
            if (activeDrag) {
                e.preventDefault();
                activeDrag.onDrag(wx, wy);
                return;
            }
            const h = hitHandle(wx, wy);
            hoverHandle = h ? h.id : null;
            canvas.style.cursor = h ? (h.cursor || 'grab') : 'default';
        });

        function endDrag(e) {
            if (!activeDrag) return;
            try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
            activeDrag = null;
            canvas.style.cursor = hoverHandle ? 'grab' : 'default';
        }
        canvas.addEventListener('pointerup', endDrag);
        canvas.addEventListener('pointercancel', endDrag);
        canvas.addEventListener('pointerleave', () => {
            if (!activeDrag) {
                hoverHandle = null;
                canvas.style.cursor = 'default';
            }
        });
    }

    function pushTrail(x, y, tNow) {
        if (Math.abs(tNow - lastTrailT) < 0.035) return;
        lastTrailT = tNow;
        trail.push({ x, y });
        if (trail.length > 22) trail.shift();
    }

    function onFrame(t, panel) {
        if (panel.mode === 'work') {
            const period = 3.5;
            const u = t % period;
            workFrac = u < 2.8 ? (u / 2.8) : 1;
        } else if (panel.mode === 'spring') {
            springTime = t;
        } else {
            trackTime = t;
        }
    }

    function model(t, panel) {
        const mode = panel.mode || 'track';
        if (mode === 'work') {
            const frac = (panel.started && t > 0) ? workFrac : 1;
            return {
                mode,
                data: Ek.workState({
                    F: panel.F,
                    theta: panel.thetaWork,
                    mu: panel.muWork,
                    s: panel.s,
                    frac,
                }),
            };
        }
        if (mode === 'spring') {
            return {
                mode,
                data: Ek.springState({
                    k: panel.k,
                    x0: panel.x0,
                    m: panel.mSpring,
                    theta: panel.thetaSpring,
                    t: panel.started ? springTime : 0,
                }),
            };
        }
        return {
            mode: 'track',
            data: Ek.trackState({
                h0: panel.h0,
                m: panel.mTrack,
                mu: panel.muTrack,
                t: panel.started ? trackTime : 0,
            }),
        };
    }

    function values(t, panel, sol, state) {
        const d = state.data;
        if (state.mode === 'work') {
            return {
                cardWF:   d.WF.toFixed(1),
                cardWf:   d.Wf.toFixed(1),
                cardWnet: d.Wnet.toFixed(1),
                cardDEk:  d.dEk.toFixed(1),
                cardV1:   d.v1.toFixed(2),
                cardSCur: d.sCur.toFixed(2),
            };
        }
        if (state.mode === 'spring') {
            return {
                cardEpEl:   d.EpEl.toFixed(2),
                cardEkS:    d.Ek.toFixed(2),
                cardEpG:    d.EpG.toFixed(2),
                cardEtotal: d.Etotal.toFixed(2),
                cardV0S:    d.v0.toFixed(2),
                cardHMax:   d.hMax.toFixed(2),
            };
        }
        return {
            cardEp:    d.Ep.toFixed(1),
            cardEk:    d.Ek.toFixed(1),
            cardQ:     d.Q.toFixed(1),
            cardEmech: d.Emech.toFixed(1),
            cardV:     d.v.toFixed(2),
            cardH1:    d.h1.toFixed(2),
        };
    }

    function titleText(t, panel, state) {
        const d = state.data;
        if (state.mode === 'work') {
            if (d.stoppedEarly) return `合力為負：滑塊提前於 ${d.sEff.toFixed(2)} m 煞停，W_{合} = ΔE_{k} = ${d.dEk.toFixed(1)} J`;
            if (Math.abs(d.theta - 90) < 0.5) return 'θ = 90°：拉力垂直位移，不做功（W_{F} = 0 J）';
            if (d.theta > 90) return `θ = ${d.theta}°：拉力做負功（W_{F} = ${d.WF.toFixed(1)} J）`;
            return `W_{F} + W_{f} = ${d.Wnet.toFixed(1)} J = ΔE_{k}，末速率 ${d.v1.toFixed(2)} m/s`;
        }
        if (state.mode === 'spring') {
            return `改變斜面傾角 θ = ${d.theta}°，最大高度 h_{max} = ${d.hMax.toFixed(2)} m 不變`;
        }
        if (d.mu === 0) {
            return `無摩擦：右坡爬回 h_{1} = h_{0} = ${d.h0.toFixed(1)} m，機械能 ${d.Etotal.toFixed(1)} J 守恆`;
        }
        if (d.stopsOnFlat) {
            return `摩擦較大（μ = ${d.mu.toFixed(2)}）：停於水平底面，總能量仍守恆`;
        }
        return `有摩擦（μ = ${d.mu.toFixed(2)}）：h_{1} = ${d.h1.toFixed(2)} m < h_{0}，E_{k} + E_{p} + Q 守恆`;
    }

    // ======================================================================
    // 共用繪圖工具（含斜體變數＋真下標數學排版）
    // ======================================================================
    const rgb = (c, a) => a !== undefined
        ? `rgba(${c[0]},${c[1]},${c[2]},${a})`
        : `rgb(${c[0]},${c[1]},${c[2]})`;

    function setRGB(p, fn, c, a) {
        if (a !== undefined) p[fn](c[0], c[1], c[2], a);
        else p[fn](c[0], c[1], c[2]);
    }

    function clearShadow(ctx) {
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
    }

    function drawDashed(p, view, x1, y1, x2, y2, col, weight, dash, alpha) {
        const ctx = p.drawingContext;
        p.push();
        setRGB(p, 'stroke', col, alpha);
        p.strokeWeight(view.len(weight || 1.6, 1));
        ctx.setLineDash(dash || [view.len(7, 4), view.len(5, 3)]);
        p.line(view.toScreenX(x1), view.toScreenY(y1), view.toScreenX(x2), view.toScreenY(y2));
        ctx.setLineDash([]);
        p.pop();
    }

    function drawArrow(p, view, x1, y1, x2, y2, col, weight, headLen, halo) {
        const sx1 = view.toScreenX(x1), sy1 = view.toScreenY(y1);
        const sx2 = view.toScreenX(x2), sy2 = view.toScreenY(y2);
        const dx = sx2 - sx1, dy = sy2 - sy1;
        const len = Math.hypot(dx, dy);
        if (len < 2) return;
        const hl = Math.min(view.len(headLen || 13, 7), len * 0.45);
        const ang = Math.atan2(dy, dx);
        const sw = view.len(weight || 3.6, 2.2);
        p.push();
        if (halo) {
            p.stroke(255, 255, 255, 235);
            p.strokeWeight(sw + view.len(4, 2));
            p.line(sx1, sy1, sx2, sy2);
        }
        setRGB(p, 'stroke', col);
        p.strokeWeight(sw);
        p.strokeCap(p.ROUND);
        p.line(sx1, sy1, sx2, sy2);
        p.noStroke();
        setRGB(p, 'fill', col);
        p.triangle(
            sx2, sy2,
            sx2 - hl * Math.cos(ang - 0.42), sy2 - hl * Math.sin(ang - 0.42),
            sx2 - hl * Math.cos(ang + 0.42), sy2 - hl * Math.sin(ang + 0.42)
        );
        p.pop();
    }

    function drawTextW(p, view, x, y, txt, size, col, alignH, bold, minPx) {
        p.push();
        p.textFont('Noto Sans TC');
        p.textStyle(bold ? p.BOLD : p.NORMAL);
        p.textSize(view.len(size || 18, minPx || 10.5));
        p.textAlign(alignH || p.CENTER, p.CENTER);
        p.noStroke();
        setRGB(p, 'fill', col || COL.INK);
        p.text(txt, view.toScreenX(x), view.toScreenY(y));
        p.pop();
    }

    /** 真數學排版：'v' 斜體變數、's' 縮小下沉下標、't' 正體 */
    function drawMath(p, view, x, y, tokens, size, col, alignH, bold, minPx) {
        const px = view.len(size || 19, minPx || 11);
        const subPx = px * 0.66;
        p.push();
        p.noStroke();
        setRGB(p, 'fill', col || COL.INK);

        const widths = tokens.map(([txt, kind]) => {
            if (kind === 'v') {
                p.textFont('Georgia');
                p.textStyle(p.ITALIC);
                p.textSize(px * 1.07);
            } else if (kind === 's') {
                p.textFont('Noto Sans TC');
                p.textStyle(bold ? p.BOLD : p.NORMAL);
                p.textSize(subPx);
            } else {
                p.textFont('Noto Sans TC');
                p.textStyle(bold ? p.BOLD : p.NORMAL);
                p.textSize(px);
            }
            return p.textWidth(txt);
        });
        const total = widths.reduce((a, b) => a + b, 0);
        const sx0 = view.toScreenX(x);
        const sy0 = view.toScreenY(y);
        let cx = alignH === p.RIGHT ? sx0 - total : alignH === p.LEFT ? sx0 : sx0 - total / 2;

        p.textAlign(p.LEFT, p.CENTER);
        for (let i = 0; i < tokens.length; i++) {
            const [txt, kind] = tokens[i];
            let cy = sy0;
            if (kind === 'v') {
                p.textFont('Georgia');
                p.textStyle(p.ITALIC);
                p.textSize(px * 1.07);
            } else if (kind === 's') {
                p.textFont('Noto Sans TC');
                p.textStyle(bold ? p.BOLD : p.NORMAL);
                p.textSize(subPx);
                cy = sy0 + px * 0.28;
            } else {
                p.textFont('Noto Sans TC');
                p.textStyle(bold ? p.BOLD : p.NORMAL);
                p.textSize(px);
            }
            p.text(txt, cx, cy);
            cx += widths[i];
        }
        p.pop();
    }

    /** 極簡拖曳微調方向記號（靜止時淡顯，無干擾感） */
    function drawDragChevrons(p, view, x, y, vertical, col) {
        const sx = view.toScreenX(x), sy = view.toScreenY(y);
        const off = view.len(16, 8);
        const s = view.len(5, 3);
        p.push();
        setRGB(p, 'stroke', col || COL.SUBTLE, 185);
        p.strokeWeight(view.len(2, 1.3));
        p.strokeCap(p.ROUND);
        p.strokeJoin(p.ROUND);
        p.noFill();
        if (vertical) {
            p.beginShape(); p.vertex(sx - s, sy - off + s); p.vertex(sx, sy - off); p.vertex(sx + s, sy - off + s); p.endShape();
            p.beginShape(); p.vertex(sx - s, sy + off - s); p.vertex(sx, sy + off); p.vertex(sx + s, sy + off - s); p.endShape();
        } else {
            p.beginShape(); p.vertex(sx - off + s, sy - s); p.vertex(sx - off, sy); p.vertex(sx - off + s, sy + s); p.endShape();
            p.beginShape(); p.vertex(sx + off - s, sy - s); p.vertex(sx + off, sy); p.vertex(sx + off - s, sy + s); p.endShape();
        }
        p.pop();
    }

    function drawHandle(p, view, x, y, col, isHover) {
        const r = view.len(isHover ? 12.5 : 9.5, isHover ? 9.5 : 7);
        const sx = view.toScreenX(x), sy = view.toScreenY(y);
        const ctx = p.drawingContext;
        p.push();
        if (isHover) {
            p.noStroke();
            setRGB(p, 'fill', col, 40);
            p.circle(sx, sy, r * 3.0);
        }
        ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
        ctx.shadowBlur = view.len(7, 3);
        ctx.shadowOffsetY = view.len(2, 1);
        p.fill(255);
        setRGB(p, 'stroke', col);
        p.strokeWeight(view.len(2.6, 1.9));
        p.circle(sx, sy, r * 2);
        clearShadow(ctx);
        p.noStroke();
        setRGB(p, 'fill', col);
        p.circle(sx, sy, r * 0.72);
        p.pop();
    }

    function drawMetalBlock(p, view, bx, by, ang, bw, bh, isHighlight) {
        const ctx = p.drawingContext;
        const sw = view.len(bw), sh = view.len(bh);
        const rr = view.len(5, 3);
        p.push();
        p.translate(view.toScreenX(bx), view.toScreenY(by));
        p.rotate(ang);

        p.noStroke();
        p.fill(15, 23, 42, 42);
        p.ellipse(0, view.len(1.5, 1), sw * 0.96, view.len(7, 4));

        ctx.save();
        ctx.shadowColor = isHighlight ? 'rgba(30, 58, 95, 0.35)' : 'rgba(15, 23, 42, 0.18)';
        ctx.shadowBlur = view.len(isHighlight ? 14 : 9, 4);
        ctx.shadowOffsetY = view.len(4, 2);
        const g = ctx.createLinearGradient(0, -sh, 0, 0);
        g.addColorStop(0, '#335c8f');
        g.addColorStop(0.35, '#1e3a5f');
        g.addColorStop(1, '#12243b');
        ctx.fillStyle = g;
        roundRectPath(ctx, -sw / 2, -sh, sw, sh, rr);
        ctx.fill();
        ctx.restore();

        p.noFill();
        p.stroke(isHighlight ? 255 : 15, isHighlight ? 255 : 23, isHighlight ? 255 : 42, isHighlight ? 225 : 175);
        p.strokeWeight(view.len(isHighlight ? 2.2 : 1.2, 1));
        p.rect(-sw / 2, -sh, sw, sh, rr);

        p.stroke(255, 255, 255, 105);
        p.strokeWeight(view.len(1.5, 1));
        p.line(-sw / 2 + rr, -sh + view.len(2.5, 1.5), sw / 2 - rr, -sh + view.len(2.5, 1.5));

        p.noStroke();
        p.fill(255, 255, 255, 215);
        p.circle(0, -sh * 0.5, view.len(7, 3.8));
        p.fill(18, 36, 59, 200);
        p.circle(0, -sh * 0.5, view.len(2.8, 1.8));
        p.pop();
    }

    function roundRectPath(ctx, x, y, w, h, r) {
        const rr = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + h, rr);
        ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
        ctx.closePath();
    }

    function drawTrail(p, view, col) {
        for (let i = 0; i < trail.length; i++) {
            const pt = trail[i];
            const a = ((i + 1) / trail.length) * 115;
            const r = view.len(2.8 + (i / trail.length) * 4.2, 1.8);
            p.push();
            p.noStroke();
            setRGB(p, 'fill', col, a);
            p.circle(view.toScreenX(pt.x), view.toScreenY(pt.y), r * 2);
            p.pop();
        }
    }

    /** 右側高大能量儀表卡（寬螢幕 1280×760 專用） */
    function drawTallBarChart(p, view, box, items, eMax, title) {
        const { x, y, w, h } = box;
        const ctx = p.drawingContext;
        const sx = view.toScreenX(x), sy = view.toScreenY(y);
        const sw = view.len(w), sh = view.len(h);
        const rr = view.len(12, 6);

        p.push();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.05)';
        ctx.shadowBlur = view.len(16, 6);
        ctx.shadowOffsetY = view.len(4, 1);
        p.fill(255, 255, 255, 240);
        p.stroke(203, 213, 225);
        p.strokeWeight(1);
        p.rect(sx, sy, sw, sh, rr);
        clearShadow(ctx);
        p.pop();

        drawTextW(p, view, x + w / 2, y + 34, title, 19, COL.INK, p.CENTER, true, 12);

        const padX = 28;
        const plotTop = y + 92;
        const plotBot = y + h - 62;
        const plotH = plotBot - plotTop;
        const scaleMax = Math.max(eMax * 1.18, 1);

        const refY = plotBot - (eMax / scaleMax) * plotH;
        drawDashed(p, view, x + 20, refY, x + w - 20, refY, COL.SUBTLE, 1.5, [6, 4], 225);
        drawTextW(p, view, x + w - 22, refY - 24, `總能量 ${eMax.toFixed(1)} J`, 15.5, COL.MUTED, p.RIGHT, false, 10.5);

        p.push();
        setRGB(p, 'stroke', COL.BORDER);
        p.strokeWeight(view.len(2, 1.2));
        p.line(view.toScreenX(x + 20), view.toScreenY(plotBot), view.toScreenX(x + w - 20), view.toScreenY(plotBot));
        p.pop();

        const n = items.length;
        const slot = (w - padX * 2) / n;
        const barW = Math.min(slot * 0.58, 66);

        for (let i = 0; i < n; i++) {
            const it = items[i];
            const cx = x + padX + slot * (i + 0.5);
            const val = Math.max(0, it.val);
            const bh = Math.min(plotH, (val / scaleMax) * plotH);
            const bx = view.toScreenX(cx - barW / 2);
            const by = view.toScreenY(plotBot - bh);
            const bwPx = view.len(barW);
            const bhPx = view.len(bh);

            if (bhPx > 1) {
                ctx.save();
                const g = ctx.createLinearGradient(0, by, 0, by + bhPx);
                g.addColorStop(0, rgb(it.topCol || it.col));
                g.addColorStop(1, rgb(it.col));
                ctx.fillStyle = g;
                roundRectPath(ctx, bx, by, bwPx, bhPx, view.len(6, 3));
                ctx.fill();
                ctx.restore();
            }

            const inside = bh > plotH * 0.72;
            const valY = inside ? plotBot - bh + 22 : plotBot - bh - 18;
            drawTextW(p, view, cx, valY, val.toFixed(val < 10 ? 1 : 0), 17.5, inside ? COL.PAPER : it.col, p.CENTER, true, 11.5);
            drawMath(p, view, cx, plotBot + 28, it.tokens, 20, COL.INK, p.CENTER, true, 12);
        }
    }

    // ======================================================================
    // Mode A：雙斜面軌道（左 65% 大軌道 ｜ 右 30% 高柱狀圖）
    // ======================================================================
    function drawTrack(p, view, d, panel) {
        const TR = Ek.TRACK;
        const hRef = TR.hMax;
        const xMin = -hRef / Math.tan(TR.alphaL * DEG);
        const xMax = TR.d0 + hRef / Math.tan(TR.alphaR * DEG);
        const worldSpanX = xMax - xMin;

        const leftX = 96;
        const leftW = 748;
        const sc = Math.min(leftW / worldSpanX, 66);
        const groundY = 588;
        const toX = (mx) => leftX + (mx - xMin) * sc + (leftW - worldSpanX * sc) / 2;
        const toY = (mh) => groundY - mh * sc;

        const pLT = { x: toX(xMin), y: toY(hRef) };
        const pLB = { x: toX(0), y: toY(0) };
        const pRB = { x: toX(TR.d0), y: toY(0) };
        const pRT = { x: toX(xMax), y: toY(hRef) };

        // 左側高度刻度尺
        const rx = pLT.x - 18;
        p.push();
        setRGB(p, 'stroke', COL.SUBTLE);
        p.strokeWeight(view.len(1.5, 1));
        p.line(view.toScreenX(rx), view.toScreenY(toY(0)), view.toScreenX(rx), view.toScreenY(toY(hRef)));
        for (let hi = 0; hi <= hRef; hi++) {
            const yy = toY(hi);
            p.line(view.toScreenX(rx - 6), view.toScreenY(yy), view.toScreenX(rx + 4), view.toScreenY(yy));
            drawTextW(p, view, rx - 14, yy, `${hi}`, 16, COL.MUTED, p.RIGHT, false, 10.5);
        }
        drawTextW(p, view, rx - 14, toY(hRef) - 26, 'm', 15.5, COL.MUTED, p.RIGHT, false, 10.5);
        p.pop();

        // 2.5D 冷灰石板軌道
        const ctx = p.drawingContext;
        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
        ctx.shadowBlur = view.len(18, 6);
        ctx.shadowOffsetY = view.len(7, 2);
        const tg = ctx.createLinearGradient(0, view.toScreenY(pLT.y), 0, view.toScreenY(groundY + 26));
        tg.addColorStop(0, '#eef2f6');
        tg.addColorStop(1, '#d7dfe8');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.moveTo(view.toScreenX(pLT.x), view.toScreenY(pLT.y));
        ctx.lineTo(view.toScreenX(pLB.x), view.toScreenY(pLB.y));
        ctx.lineTo(view.toScreenX(pRB.x), view.toScreenY(pRB.y));
        ctx.lineTo(view.toScreenX(pRT.x), view.toScreenY(pRT.y));
        ctx.lineTo(view.toScreenX(pRT.x), view.toScreenY(groundY + 26));
        ctx.lineTo(view.toScreenX(pLT.x), view.toScreenY(groundY + 26));
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        p.push();
        p.noFill();
        p.strokeJoin(p.ROUND);
        setRGB(p, 'stroke', d.mu > 0 ? COL.FRIC : COL.TRACK);
        p.strokeWeight(view.len(d.mu > 0 ? 6 : 4.5, 2.4));
        p.beginShape();
        p.vertex(view.toScreenX(pLT.x), view.toScreenY(pLT.y));
        p.vertex(view.toScreenX(pLB.x), view.toScreenY(pLB.y));
        p.vertex(view.toScreenX(pRB.x), view.toScreenY(pRB.y));
        p.vertex(view.toScreenX(pRT.x), view.toScreenY(pRT.y));
        p.endShape();
        p.pop();

        // 高度虛線 + 真數學下標
        const h0Y = toY(d.h0);
        const h0StartX = toX(-d.h0 / Math.tan(TR.alphaL * DEG));
        const h0EndX = toX(TR.d0 + d.h0 / Math.tan(TR.alphaR * DEG));
        drawDashed(p, view, h0StartX, h0Y, h0EndX, h0Y, COL.EP, 1.8, [7, 5], 200);
        drawMath(p, view, (pLB.x + pRB.x) / 2, h0Y - 22,
            [['h', 'v'], ['0', 's'], [` = ${d.h0.toFixed(1)} m`, 't']],
            20, COL.EP, p.CENTER, true, 12);

        if (d.mu > 0 && d.h1 > 0.01) {
            const h1Y = toY(d.h1);
            const h1X = toX(TR.d0 + d.h1 / Math.tan(TR.alphaR * DEG));
            drawDashed(p, view, pRB.x, h1Y, h1X, h1Y, COL.EK, 1.9, [6, 4], 220);
            drawMath(p, view, h1X - 8, h1Y - 22,
                [['h', 'v'], ['1', 's'], [` = ${d.h1.toFixed(2)} m`, 't']],
                19.5, COL.EK, p.RIGHT, true, 12);
        }

        // 底部標註（加大水平間距避免 390px 手機版貼字）
        drawTextW(p, view, pLB.x - 132, groundY + 50, `左坡 ${TR.alphaL}°`, 17, COL.MUTED, p.CENTER, false, 10.5);
        if (d.mu === 0) {
            drawTextW(p, view, (pLB.x + pRB.x) / 2, groundY + 50, `底 ${TR.d0.toFixed(0)} m（光滑）`, 17, COL.MUTED, p.CENTER, false, 10.5);
        } else {
            drawMath(p, view, (pLB.x + pRB.x) / 2, groundY + 50,
                [[`底 ${TR.d0.toFixed(0)} m（`, 't'], ['μ', 'v'], [` = ${d.mu.toFixed(2)}）`, 't']],
                17, COL.MUTED, p.CENTER, false, 10.5);
        }
        drawTextW(p, view, pRB.x + 148, groundY + 50, `右坡 ${TR.alphaR}°`, 17, COL.MUTED, p.CENTER, false, 10.5);

        const bx = toX(d.x);
        const by = toY(d.h);
        if (panel.started) pushTrail(bx, by - 16, d.t);
        drawTrail(p, view, COL.BLOCK);

        let ang = 0;
        if (d.x < 0) ang = TR.alphaL * DEG;
        else if (d.x > TR.d0) ang = -TR.alphaR * DEG;
        const isHov = hoverHandle === 'track-block' || (activeDrag && activeDrag.id === 'track-block');
        drawMetalBlock(p, view, bx, by, ang, 52, 36, isHov);

        // 移至滑塊右上方，完全避開左側高度尺的 "m"
        drawMath(p, view, bx + 26, by - 58,
            [['m', 'v'], [` = ${d.m.toFixed(1)} kg`, 't']],
            18, COL.INK, p.LEFT, true, 11.5);

        if (!panel.started) drawDragChevrons(p, view, bx - 4, by - 54, true, COL.TRACK);

        handles = [{
            id: 'track-block',
            x: bx, y: by - 16, r: 48, cursor: 'ns-resize',
            onDrag: (_wx, wy) => {
                const mh = (groundY - wy) / sc;
                setSlider('h0', snap(mh, Ek.LIMITS.h0));
            },
        }];

        drawTallBarChart(p, view, { x: 888, y: 74, w: 348, h: 558 }, [
            { tokens: [['E', 'v'], ['p', 's']], val: d.Ep, col: COL.EP, topCol: COL.EP_TOP },
            { tokens: [['E', 'v'], ['k', 's']], val: d.Ek, col: COL.EK, topCol: COL.EK_TOP },
            { tokens: [['Q', 'v']],             val: d.Q,  col: COL.Q,  topCol: COL.Q_TOP  },
        ], d.Etotal, '能量分配（J）');
    }

    // ======================================================================
    // Mode B：斜拉力與動能定理（左 62% 寬導軌 ｜ 右 34% 雙向動能定理儀表）
    // ======================================================================
    function drawWork(p, view, d) {
        const trackY = 468;
        const xStart = 112;
        const maxS = Ek.LIMITS.s.max;
        const scX = 680 / maxS;
        const xCur = xStart + d.sCur * scX;
        const xTarget = xStart + d.s * scX;

        const ctx = p.drawingContext;
        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
        ctx.shadowBlur = view.len(12, 5);
        ctx.shadowOffsetY = view.len(4, 2);
        const rg = ctx.createLinearGradient(0, view.toScreenY(trackY), 0, view.toScreenY(trackY + 34));
        rg.addColorStop(0, '#eef2f6');
        rg.addColorStop(1, '#d7dfe8');
        ctx.fillStyle = rg;
        roundRectPath(ctx, view.toScreenX(56), view.toScreenY(trackY), view.len(778), view.len(34), view.len(5, 2));
        ctx.fill();
        ctx.restore();

        p.push();
        setRGB(p, 'stroke', d.mu > 0 ? COL.FRIC : COL.TRACK);
        p.strokeWeight(view.len(4, 2.2));
        p.line(view.toScreenX(56), view.toScreenY(trackY), view.toScreenX(834), view.toScreenY(trackY));
        setRGB(p, 'stroke', COL.SUBTLE);
        p.strokeWeight(view.len(1.4, 1));
        for (let i = 0; i <= maxS; i++) {
            const tx = xStart + i * scX;
            p.line(view.toScreenX(tx), view.toScreenY(trackY), view.toScreenX(tx), view.toScreenY(trackY + 11));
            drawTextW(p, view, tx, trackY + 24, `${i}`, 15, COL.MUTED, p.CENTER, false, 10.5);
        }
        p.pop();

        // 目標位移標記 + 控點
        drawDashed(p, view, xTarget, trackY - 122, xTarget, trackY + 6, COL.MUTED, 1.6, [5, 4], 200);
        drawMath(p, view, xTarget, trackY - 144,
            [['s', 'v'], [` = ${d.s.toFixed(1)} m`, 't']],
            18, COL.MUTED, p.CENTER, true, 11.5);
        const sHov = hoverHandle === 'work-s' || (activeDrag && activeDrag.id === 'work-s');
        drawHandle(p, view, xTarget, trackY - 102, COL.TRACK, sHov);

        const bw = 64, bh = 42;
        p.push();
        p.noFill();
        setRGB(p, 'stroke', COL.SUBTLE);
        p.strokeWeight(view.len(1.7, 1));
        p.drawingContext.setLineDash([5, 3]);
        p.rect(view.toScreenX(xStart - bw / 2), view.toScreenY(trackY - bh), view.len(bw), view.len(bh), view.len(5, 3));
        p.drawingContext.setLineDash([]);
        p.pop();
        drawMath(p, view, xStart, trackY - bh - 22,
            [['v', 'v'], ['0', 's'], [` = ${d.v0.toFixed(0)} m/s`, 't']],
            16.5, COL.MUTED, p.CENTER, false, 11);

        drawMetalBlock(p, view, xCur, trackY, 0, bw, bh, false);

        const cx = xCur, cy = trackY - bh / 2;
        const fScale = 7.4;
        const mgLen = d.m * Ek.G * 4.4;
        const nLen = d.N * 4.4;
        drawArrow(p, view, cx, cy, cx, cy + mgLen, COL.MUTED, 3, 11, true);
        drawMath(p, view, cx + 16, cy + mgLen - 4,
            [['mg', 'v'], [` = ${(d.m * Ek.G).toFixed(0)} N`, 't']],
            16.5, COL.MUTED, p.LEFT, false, 11);
        drawArrow(p, view, cx, cy, cx, cy - nLen, COL.NORMAL, 3, 11, true);
        drawMath(p, view, cx - 16, cy - nLen - 10,
            [['N', 'v'], [` = ${d.N.toFixed(1)} N`, 't']],
            17, COL.NORMAL, p.RIGHT, true, 11.5);

        if (d.f > 0.05) {
            const fLen = Math.max(30, d.f * fScale * 1.45);
            drawArrow(p, view, cx - bw / 2, trackY - 6, cx - bw / 2 - fLen, trackY - 6, COL.FRIC, 3.4, 11, true);
            drawMath(p, view, cx - bw / 2 - fLen / 2, trackY + 52,
                [['f', 'v'], [` = ${d.f.toFixed(1)} N`, 't']],
                17, COL.FRIC, p.CENTER, true, 11.5);
        }

        const rad = d.theta * DEG;
        const lenF = Math.max(44, d.F * fScale);
        const fxTip = cx + lenF * Math.cos(rad);
        const fyTip = cy - lenF * Math.sin(rad);

        if (d.F > 0) {
            p.push();
            p.noStroke();
            setRGB(p, 'fill', COL.FORCE, 20);
            const arcR = view.len(68, 28);
            p.arc(view.toScreenX(cx), view.toScreenY(cy), arcR, arcR, -rad, 0, p.PIE);
            p.pop();
            drawDashed(p, view, cx, cy, cx + (d.theta <= 90 ? lenF + 32 : -lenF - 14), cy, COL.SUBTLE, 1.5, [5, 4], 200);
            if (Math.abs(d.Fx) > 0.1) {
                drawArrow(p, view, cx, cy, fxTip, cy, COL.TEAL, 3, 10, true);
                drawDashed(p, view, fxTip, fyTip, fxTip, cy, COL.TEAL, 1.5, [3, 3], 180);
                drawMath(p, view, fxTip, cy + 22,
                    [['F', 'v'], ['x', 's'], [` = ${d.Fx.toFixed(1)}`, 't']],
                    16.5, COL.TEAL, p.CENTER, true, 11);
            }
            drawArrow(p, view, cx, cy, fxTip, fyTip, COL.FORCE, 4, 13, true);
            drawMath(p, view, fxTip + (d.theta <= 90 ? 18 : -18), fyTip - 22,
                [['F', 'v'], [` = ${d.F} N`, 't']],
                19, COL.FORCE, d.theta <= 90 ? p.LEFT : p.RIGHT, true, 12);
            drawMath(p, view, cx + (d.theta <= 90 ? 40 : -32), cy - 32,
                [['θ', 'v'], [` = ${d.theta}°`, 't']],
                17.5, COL.FORCE, p.CENTER, true, 11.5);
        }
        const fHov = hoverHandle === 'work-F' || (activeDrag && activeDrag.id === 'work-F');
        drawHandle(p, view, fxTip, fyTip, COL.FORCE, fHov);

        if (d.sCur > 0.05) {
            const ry = trackY + 90;
            drawArrow(p, view, xStart, ry, xCur, ry, COL.INK, 2.6, 10, false);
            drawDashed(p, view, xStart, trackY + 34, xStart, ry + 10, COL.SUBTLE, 1.3, [3, 3], 180);
            drawDashed(p, view, xCur, trackY + 34, xCur, ry + 10, COL.SUBTLE, 1.3, [3, 3], 180);
            drawTextW(p, view, (xStart + xCur) / 2, ry + 26, `實際位移 ${d.sCur.toFixed(2)} m`, 17.5, COL.INK, p.CENTER, true, 11.5);
        }

        // 右側高大雙向動能定理儀表卡
        const eMax = Math.max(d.Ek0, d.Ek1, Math.abs(d.WF), Math.abs(d.Wf), 30);
        const box = { x: 866, y: 74, w: 374, h: 558 };
        p.push();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.05)';
        ctx.shadowBlur = view.len(16, 6);
        ctx.shadowOffsetY = view.len(4, 1);
        p.fill(255, 255, 255, 240);
        p.stroke(203, 213, 225);
        p.strokeWeight(1);
        p.rect(view.toScreenX(box.x), view.toScreenY(box.y), view.len(box.w), view.len(box.h), view.len(12, 6));
        clearShadow(ctx);
        p.pop();

        drawMath(p, view, box.x + box.w / 2, box.y + 36, [
            ['E', 'v'], ['k0', 's'], [' + ', 't'],
            ['W', 'v'], ['F', 's'], [' + ', 't'],
            ['W', 'v'], ['f', 's'], [' = ', 't'],
            ['E', 'v'], ['k1', 's'], ['（J）', 't'],
        ], 19, COL.INK, p.CENTER, true, 12);

        const items = [
            { tokens: [['E', 'v'], ['k0', 's']], val: d.Ek0, col: COL.EP, topCol: COL.EP_TOP },
            { tokens: [['W', 'v'], ['F', 's']],  val: d.WF,  col: d.WF >= 0 ? COL.EK : COL.FORCE, topCol: d.WF >= 0 ? COL.EK_TOP : [220, 38, 38] },
            { tokens: [['W', 'v'], ['f', 's']],  val: d.Wf,  col: COL.FRIC, topCol: COL.Q_TOP },
            { tokens: [['E', 'v'], ['k1', 's']], val: d.Ek1, col: COL.BLOCK, topCol: [51, 92, 143] },
        ];
        const midY = box.y + 300;
        const maxBarH = 175;
        const slot = (box.w - 36) / items.length;
        p.push();
        setRGB(p, 'stroke', COL.BORDER);
        p.strokeWeight(view.len(2, 1.2));
        p.line(view.toScreenX(box.x + 18), view.toScreenY(midY), view.toScreenX(box.x + box.w - 18), view.toScreenY(midY));
        p.pop();

        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const bcx = box.x + 18 + slot * (i + 0.5);
            const bwBar = 54;
            const bhBar = Math.min(maxBarH, (Math.abs(it.val) / eMax) * maxBarH);
            const topY = it.val >= 0 ? midY - bhBar : midY;
            if (bhBar > 0.5) {
                ctx.save();
                const g = ctx.createLinearGradient(0, view.toScreenY(topY), 0, view.toScreenY(topY + bhBar));
                g.addColorStop(0, rgb(it.topCol));
                g.addColorStop(1, rgb(it.col));
                ctx.fillStyle = g;
                roundRectPath(ctx, view.toScreenX(bcx - bwBar / 2), view.toScreenY(topY), view.len(bwBar), view.len(bhBar), view.len(5, 2));
                ctx.fill();
                ctx.restore();
            }
            const valY = it.val >= 0 ? topY - 18 : topY + bhBar + 19;
            drawTextW(p, view, bcx, valY, `${it.val >= 0 ? '' : '−'}${Math.abs(it.val).toFixed(1)}`, 16.5, it.col, p.CENTER, true, 11.5);
            drawMath(p, view, bcx, box.y + box.h - 30, it.tokens, 18.5, COL.INK, p.CENTER, true, 11.5);
        }

        handles = [
            {
                id: 'work-F', x: fxTip, y: fyTip, r: 32, cursor: 'grab',
                onDrag: (wx, wy) => {
                    const dx = wx - cx;
                    const dy = cy - wy;
                    const len = Math.hypot(dx, dy);
                    const fVal = snap(len / fScale, Ek.LIMITS.F);
                    let angDeg = Math.atan2(Math.max(0, dy), dx) / DEG;
                    if (dy < 0 && dx < 0) angDeg = 180;
                    if (dy < 0 && dx >= 0) angDeg = 0;
                    setSlider('F', fVal);
                    setSlider('thetaWork', snap(angDeg, Ek.LIMITS.thetaWork));
                },
            },
            {
                id: 'work-s', x: xTarget, y: trackY - 102, r: 28, cursor: 'ew-resize',
                onDrag: (wx) => {
                    setSlider('s', snap((wx - xStart) / scX, Ek.LIMITS.s));
                },
            },
        ];
    }

    // ======================================================================
    // Mode C：彈簧彈射上坡（左 65% 裝置 ｜ 右 30% 三色能量儀表）
    // ======================================================================
    function drawSpring(p, view, d, panel) {
        const groundY = 588;
        const wallX = 86;
        const freeLen = 196;
        const cosT = Math.cos(d.theta * DEG);
        const rampBaseX = d.LMax * cosT;
        const availW = 540;
        const availH = 420;
        const sc = Math.min(availW / Math.max(d.dFlat + rampBaseX, 2.5), availH / Math.max(d.hMax, 1.5), 128);

        const eqX = wallX + freeLen;
        const rampStartX = eqX + d.dFlat * sc;
        const rampEndX = rampStartX + rampBaseX * sc;
        const rampTopY = groundY - d.hMax * sc;
        const ctx = p.drawingContext;

        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
        ctx.shadowBlur = view.len(16, 6);
        ctx.shadowOffsetY = view.len(6, 2);
        const rg = ctx.createLinearGradient(0, view.toScreenY(rampTopY), 0, view.toScreenY(groundY + 28));
        rg.addColorStop(0, '#eef2f6');
        rg.addColorStop(1, '#d7dfe8');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(view.toScreenX(wallX), view.toScreenY(groundY));
        ctx.lineTo(view.toScreenX(rampStartX), view.toScreenY(groundY));
        ctx.lineTo(view.toScreenX(rampEndX + 26), view.toScreenY(rampTopY - 16 * Math.tan(d.theta * DEG)));
        ctx.lineTo(view.toScreenX(rampEndX + 26), view.toScreenY(groundY + 28));
        ctx.lineTo(view.toScreenX(wallX), view.toScreenY(groundY + 28));
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // 帶鉚釘金屬固定牆
        ctx.save();
        const wg = ctx.createLinearGradient(view.toScreenX(wallX - 30), 0, view.toScreenX(wallX), 0);
        wg.addColorStop(0, '#cbd5e1');
        wg.addColorStop(0.5, '#f1f5f9');
        wg.addColorStop(1, '#94a3b8');
        ctx.fillStyle = wg;
        roundRectPath(ctx, view.toScreenX(wallX - 30), view.toScreenY(groundY - 134), view.len(30), view.len(134), view.len(4, 2));
        ctx.fill();
        ctx.restore();
        p.push();
        setRGB(p, 'stroke', COL.TRACK);
        p.strokeWeight(view.len(1.6, 1));
        p.noFill();
        p.rect(view.toScreenX(wallX - 30), view.toScreenY(groundY - 134), view.len(30), view.len(134), view.len(4, 2));
        p.noStroke();
        p.fill(71, 85, 105);
        for (const ry of [groundY - 110, groundY - 67, groundY - 24]) {
            p.circle(view.toScreenX(wallX - 15), view.toScreenY(ry), view.len(5.5, 3));
        }
        setRGB(p, 'stroke', COL.TRACK);
        p.strokeWeight(view.len(4.2, 2.2));
        p.line(view.toScreenX(wallX), view.toScreenY(groundY), view.toScreenX(rampStartX), view.toScreenY(groundY));
        p.line(view.toScreenX(rampStartX), view.toScreenY(groundY), view.toScreenX(rampEndX + 20), view.toScreenY(rampTopY - 20 * Math.tan(d.theta * DEG)));
        p.pop();

        // 3D 明暗螺旋彈簧
        const compPx = Math.min(freeLen * 0.62, (d.x / Ek.LIMITS.x0.max) * freeLen * 0.58);
        const springRightX = eqX - compPx;
        const coils = 8;
        const sY = groundY - 24;
        const span = springRightX - wallX;
        const isComp = d.x > 0.005;

        p.push();
        p.noStroke();
        p.fill(15, 23, 42, 24);
        p.rect(view.toScreenX(wallX + 2), view.toScreenY(groundY - 4), view.len(Math.max(4, span)), view.len(4, 2), 2);
        setRGB(p, 'stroke', isComp ? [91, 33, 182] : [100, 116, 139]);
        p.strokeWeight(view.len(4.2, 2));
        p.strokeCap(p.ROUND);
        for (let i = 0; i < coils; i++) {
            const x1 = wallX + (span * i) / coils;
            const x2 = wallX + (span * (i + 0.5)) / coils;
            p.line(view.toScreenX(x1), view.toScreenY(sY + 15), view.toScreenX(x2), view.toScreenY(sY - 15));
        }
        setRGB(p, 'stroke', isComp ? COL.EP_EL_T : [148, 163, 184]);
        p.strokeWeight(view.len(4.6, 2.2));
        for (let i = 0; i < coils; i++) {
            const x1 = wallX + (span * (i + 0.5)) / coils;
            const x2 = wallX + (span * (i + 1)) / coils;
            p.line(view.toScreenX(x1), view.toScreenY(sY - 15), view.toScreenX(x2), view.toScreenY(sY + 15));
        }
        p.pop();

        drawDashed(p, view, eqX, rampTopY, rampEndX + 18, rampTopY, COL.EP, 1.8, [7, 5], 200);
        drawMath(p, view, rampStartX - 10, rampTopY - 22,
            [['h', 'v'], ['max', 's'], [` = ${d.hMax.toFixed(2)} m`, 't']],
            20, COL.EP, p.RIGHT, true, 12);
        drawMath(p, view, rampStartX + 56, groundY + 48,
            [['θ', 'v'], [` = ${d.theta}°`, 't']],
            17.5, COL.MUTED, p.CENTER, false, 11.5);

        let bx, by, ang = 0;
        if (d.h > 0.001) {
            bx = rampStartX + d.L * cosT * sc;
            by = groundY - d.h * sc;
            ang = -d.theta * DEG;
        } else if (d.x > 0.001) {
            bx = springRightX + 24;
            by = groundY;
        } else {
            bx = eqX + Math.min(d.dFlat, d.px) * sc;
            by = groundY;
        }
        if (panel.started) pushTrail(bx, by - 16, d.t);
        drawTrail(p, view, COL.EK);

        const xHov = hoverHandle === 'spring-x0' || (activeDrag && activeDrag.id === 'spring-x0');
        drawMetalBlock(p, view, bx, by, ang, 48, 36, xHov);
        if (!panel.started) drawDragChevrons(p, view, bx, by - 54, false, COL.TRACK);

        const tHov = hoverHandle === 'spring-theta' || (activeDrag && activeDrag.id === 'spring-theta');
        drawHandle(p, view, rampEndX, rampTopY, COL.EP, tHov);

        handles = [
            {
                id: 'spring-x0', x: bx, y: by - 16, r: 44, cursor: 'ew-resize',
                onDrag: (wx) => {
                    const comp = eqX - (wx - 24);
                    const xVal = (comp / (freeLen * 0.58)) * Ek.LIMITS.x0.max;
                    setSlider('x0', snap(xVal, Ek.LIMITS.x0));
                },
            },
            {
                id: 'spring-theta', x: rampEndX, y: rampTopY, r: 30, cursor: 'grab',
                onDrag: (wx, wy) => {
                    const dx = Math.max(20, wx - rampStartX);
                    const dy = Math.max(10, groundY - wy);
                    setSlider('thetaSpring', snap(Math.atan2(dy, dx) / DEG, Ek.LIMITS.thetaSpring));
                },
            },
        ];

        drawTallBarChart(p, view, { x: 888, y: 74, w: 348, h: 558 }, [
            { tokens: [['E', 'v'], ['p,彈', 's']], val: d.EpEl, col: COL.EP_EL, topCol: COL.EP_EL_T },
            { tokens: [['E', 'v'], ['k', 's']],    val: d.Ek,   col: COL.EK,    topCol: COL.EK_TOP  },
            { tokens: [['E', 'v'], ['p,重', 's']], val: d.EpG,  col: COL.EP,    topCol: COL.EP_TOP  },
        ], d.Etotal, '三種能量轉換（J）');
    }

    // ======================================================================
    // 公式框與控制項鉤子
    // ======================================================================
    function setFormula(mode) {
        if (typeof document === 'undefined') return;
        const holder = document.querySelector('#controlPanel div[style*="overflow-x"]');
        if (!holder) return;
        const key = mode === 'work' ? 'work' : mode === 'spring' ? 'spring' : 'track';
        holder.innerHTML = (typeof katex !== 'undefined')
            ? katex.renderToString(FORMULA[key], { throwOnError: false, displayMode: true })
            : `<div style="font-size:0.95rem;font-weight:700;">${FORMULA_FALLBACK[key]}</div>`;
    }

    function onControl(reason, panel) {
        currentPanel = panel;
        if (reason !== 'param') trail = [];
        setFormula(panel.mode);
    }

    function onReset(reason) {
        trackTime = 0;
        springTime = 0;
        workFrac = 1;
        trail = [];
        lastTrailT = -1;
        if (reason !== 'reset' || !currentPanel) return;
        const p = currentPanel;
        const L = Ek.LIMITS;
        p.set('h0', L.h0.def);
        p.set('mTrack', L.mTrack.def);
        p.set('muTrack', L.muTrack.def);
        p.set('F', L.F.def);
        p.set('thetaWork', L.thetaWork.def);
        p.set('muWork', L.muWork.def);
        p.set('s', L.s.def);
        p.set('k', L.k.def);
        p.set('x0', L.x0.def);
        p.set('mSpring', L.mSpring.def);
        p.set('thetaSpring', L.thetaSpring.def);
        setFormula(p.mode);
    }

    // ======================================================================
    // 組裝 LabScene（啟用 1280×760 寬螢幕投影世界）
    // ======================================================================
    const L = Ek.LIMITS;

    Sc.run({
        worldW: WORLD_W,
        worldH: WORLD_H,
        titleTop: TITLE_TOP,
        formula: FORMULA.track,
        formulaFallback: FORMULA_FALLBACK.track,
        singleToggle: true,
        titleScale: 1.0,

        controls: {
            selects: [
                {
                    key: 'mode', label: '模式', def: 'track',
                    options: [
                        { v: 'track',  t: MODE_LABELS.track },
                        { v: 'work',   t: MODE_LABELS.work },
                        { v: 'spring', t: MODE_LABELS.spring },
                    ],
                },
            ],
            sliders: [
                { key: 'h0',      label: '釋放高度 $h_0$',       unit: 'm',  min: L.h0.min,      max: L.h0.max,      step: L.h0.step,      def: L.h0.def,      when: isTrack },
                { key: 'mTrack',  label: '滑塊質量 $m$',         unit: 'kg', min: L.mTrack.min,  max: L.mTrack.max,  step: L.mTrack.step,  def: L.mTrack.def,  when: isTrack },
                { key: 'muTrack', label: '動摩擦係數 $\\mu$',    unit: '',   min: L.muTrack.min, max: L.muTrack.max, step: L.muTrack.step, def: L.muTrack.def, when: isTrack },

                { key: 'F',         label: '拉力大小 $F$',       unit: 'N',  min: L.F.min,         max: L.F.max,         step: L.F.step,         def: L.F.def,         when: isWork },
                { key: 'thetaWork', label: '拉力夾角 $\\theta$', unit: '°',  min: L.thetaWork.min, max: L.thetaWork.max, step: L.thetaWork.step, def: L.thetaWork.def, when: isWork },
                { key: 'muWork',    label: '動摩擦係數 $\\mu$',  unit: '',   min: L.muWork.min,    max: L.muWork.max,    step: L.muWork.step,    def: L.muWork.def,    when: isWork },
                { key: 's',         label: '目標位移 $s$',       unit: 'm',  min: L.s.min,         max: L.s.max,         step: L.s.step,         def: L.s.def,         when: isWork },

                { key: 'k',           label: '勁度係數 $k$',      unit: 'N/m', min: L.k.min,           max: L.k.max,           step: L.k.step,           def: L.k.def,           when: isSpring },
                { key: 'x0',          label: '壓縮量 $x_0$',      unit: 'm',   min: L.x0.min,          max: L.x0.max,          step: L.x0.step,          def: L.x0.def,          when: isSpring },
                { key: 'mSpring',     label: '滑塊質量 $m$',      unit: 'kg',  min: L.mSpring.min,     max: L.mSpring.max,     step: L.mSpring.step,     def: L.mSpring.def,     when: isSpring },
                { key: 'thetaSpring', label: '斜面傾角 $\\theta$', unit: '°',  min: L.thetaSpring.min, max: L.thetaSpring.max, step: L.thetaSpring.step, def: L.thetaSpring.def, when: isSpring },
            ],
        },

        cards: [
            { label: '動能 $E_k$',               id: 'cardEk',    unit: 'J',   highlight: true, when: isTrack },
            { label: '總機械能 $E_k+E_p$',       id: 'cardEmech', unit: 'J',   highlight: true, when: isTrack },
            { label: '重力勢能 $E_p$',           id: 'cardEp',    unit: 'J',   when: isTrack },
            { label: '摩擦生熱 $Q$',             id: 'cardQ',     unit: 'J',   when: isTrack },
            { label: '當前速率 $v$',             id: 'cardV',     unit: 'm/s', when: isTrack },
            { label: '右坡最高點 $h_1$',         id: 'cardH1',    unit: 'm',   when: isTrack },

            { label: '拉力做功 $W_F$',           id: 'cardWF',    unit: 'J',   highlight: true, when: isWork },
            { label: '合力做功 $W_{\\text{合}}$', id: 'cardWnet', unit: 'J',   highlight: true, when: isWork },
            { label: '摩擦力做功 $W_f$',         id: 'cardWf',    unit: 'J',   when: isWork },
            { label: '動能變化 $\\Delta E_k$',   id: 'cardDEk',   unit: 'J',   when: isWork },
            { label: '末速率 $v_1$',             id: 'cardV1',    unit: 'm/s', when: isWork },
            { label: '實際位移 $s_{\\text{eff}}$', id: 'cardSCur', unit: 'm',  when: isWork },

            { label: '總機械能 $E$',             id: 'cardEtotal', unit: 'J',   highlight: true, when: isSpring },
            { label: '最大爬升高度 $h_{\\max}$', id: 'cardHMax',   unit: 'm',   highlight: true, when: isSpring },
            { label: '彈性勢能 $E_{p,\\text{彈}}$', id: 'cardEpEl', unit: 'J',  when: isSpring },
            { label: '動能 $E_k$',               id: 'cardEkS',    unit: 'J',   when: isSpring },
            { label: '重力勢能 $E_{p,\\text{重}}$', id: 'cardEpG',  unit: 'J',   when: isSpring },
            { label: '離簧速率 $v_0$',           id: 'cardV0S',    unit: 'm/s', when: isSpring },
        ],

        model,
        values,
        titleText,
        onControl,
        onReset,
        onFrame,

        draw(p, view, t, panel, sol, state) {
            currentPanel = panel;
            lastView = view;
            bindPointer(p.canvas);
            if (state.mode === 'work') drawWork(p, view, state.data);
            else if (state.mode === 'spring') drawSpring(p, view, state.data, panel);
            else drawTrack(p, view, state.data, panel);
        },
    });

    if (typeof document !== 'undefined') {
        setTimeout(() => {
            const sel = document.getElementById('modeSelect');
            setFormula(sel ? sel.value : 'track');
        }, 0);
    }

    if (typeof window !== 'undefined') {
        window.__page = {
            WORLD_W, WORLD_H, TITLE_TOP, COL, FORMULA, FORMULA_FALLBACK, MODE_LABELS,
            isTrack, isWork, isSpring,
            model, values, titleText, onFrame, onControl, onReset,
        };
    }

    return { WORLD_W, WORLD_H, MODE_LABELS, FORMULA, model, values, titleText };
})();
