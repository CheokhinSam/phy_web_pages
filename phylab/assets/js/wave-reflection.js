/**
 * 🌊 水波的反射實驗（寫實光學水波槽：法線光照＋鏡面反光＋焦散聚光＋折射底格）
 *
 * 純物理與複數高度場在 `wave-reflection-kit.js`（無 DOM，Node 可載入）。
 * 實體裝置：振盪造波板（平面波）／點波源探針（圓形波）與金屬反射壁面。
 */
var WaveReflectionExperiment = (function () {
    'use strict';

    const Sc = LabScene;
    const Wk = WaveReflectionKit;
    const D = Wk.DEFAULTS;
    const LMT = Wk.LIMITS;
    const WLD = Wk.WORLD;

    const COL = {
        TANK_BG:  [11, 22, 36],
        FRAME:    [30, 41, 59],
        BORDER:   [203, 213, 225],
        MUTED:    [148, 163, 184],
        INC:      [125, 226, 255],   // 清澈水藍入射射線
        REF:      [253, 198, 92],    // 暖金反射射線
        NORMAL:   [226, 232, 240],
    };

    const FORMULA = '\\begin{aligned} \\theta_i &= \\theta_r \\\\ v &= f\\lambda \\end{aligned}';
    const FORMULA_FALLBACK = 'θᵢ = θᵣ　|　v = fλ';

    // 預先正規化斜上方照明與半向量（Blinn-Phong）
    const L_RAW = [-0.32, -0.52, 1.0];
    const L_LEN = Math.hypot(L_RAW[0], L_RAW[1], L_RAW[2]);
    const LX = L_RAW[0] / L_LEN, LY = L_RAW[1] / L_LEN, LZ = L_RAW[2] / L_LEN;
    const H_RAW = [LX, LY, LZ + 1];
    const H_LEN = Math.hypot(H_RAW[0], H_RAW[1], H_RAW[2]);
    const HX = H_RAW[0] / H_LEN, HY = H_RAW[1] / H_LEN, HZ = H_RAW[2] / H_LEN;

    let cache = { key: '', tbl: null };
    let hBuf = null;
    let tmpCnv = null;
    let tmpCtx = null;
    let tmpImg = null;

    function Sx(view, wx) { return view.toScreenX(wx); }
    function Sy(view, wy) { return view.toScreenY(wy); }
    function Sl(view, n, min) { return view.len(n, min); }

    function model(t, panel) {
        return Wk.state(panel || D, t);
    }

    function values(t, panel, sol, st) {
        const s = st || model(t, panel);
        return {
            cardThetaI: s.thetaI.toFixed(0),
            cardThetaR: s.thetaR.toFixed(0),
            cardLambda: s.lambda.toFixed(0),
            cardV:      s.v.toFixed(0),
            cardF:      s.f.toFixed(2),
            cardIncD:   s.travelDistCm.toFixed(0),
            cardRefD:   s.refDistCm.toFixed(0),
        };
    }

    function titleText(t, panel, sol) {
        const s = sol || model(t, panel);
        const modeLabel = s.waveType === 'plane' ? '平面波' : '圓形波';
        const fieldLabel = s.fieldMode === 'incident' ? '僅入射波'
                         : s.fieldMode === 'reflected' ? '僅反射波' : '合成疊加';
        return `${modeLabel}（${fieldLabel}）　｜　θi = ${s.thetaI.toFixed(0)}° = θr = ${s.thetaR.toFixed(0)}°　｜　λ = ${s.lambda.toFixed(0)} cm　｜　v = ${s.v.toFixed(0)} cm/s　｜　f = ${s.f.toFixed(2)} Hz`;
    }

    function glassBadge(p, view, wx, wy, text, col, sizeW) {
        p.push();
        const sx = Sx(view, wx), sy = Sy(view, wy);
        const sz = Sl(view, sizeW || 13, 8.5);
        p.textFont('IBM Plex Mono');
        p.textStyle(p.BOLD);
        p.textSize(sz);
        const tw = p.textWidth(text);
        const px = Sl(view, 9, 5), py = Sl(view, 4.5, 2.5);
        p.fill(8, 22, 38, 210);
        p.stroke(col[0], col[1], col[2], 195);
        p.strokeWeight(Sl(view, 1.3, 0.9));
        p.rect(sx - tw / 2 - px, sy - sz / 2 - py, tw + px * 2, sz + py * 2, Sl(view, 5, 2.5));
        p.noStroke();
        p.fill(col[0], col[1], col[2]);
        p.textAlign(p.CENTER, p.CENTER);
        p.text(text, sx, sy);
        p.pop();
    }

    function drawOpticalArrow(p, view, x1, y1, x2, y2, col, weight) {
        const sx1 = Sx(view, x1), sy1 = Sy(view, y1);
        const sx2 = Sx(view, x2), sy2 = Sy(view, y2);
        const ang = Math.atan2(sy2 - sy1, sx2 - sx1);
        const head = Sl(view, 13, 7);
        const w = Sl(view, weight || 2.8, 1.6);

        p.push();
        // 柔和深藍光暈提升可讀性
        p.stroke(6, 20, 36, 150);
        p.strokeWeight(w + Sl(view, 4.2, 2.4));
        p.line(sx1, sy1, sx2, sy2);

        Sc.strokeOn(p, col, w);
        p.line(sx1, sy1, sx2, sy2);

        p.noStroke();
        p.fill(col[0], col[1], col[2]);
        p.beginShape();
        p.vertex(sx2, sy2);
        p.vertex(sx2 - head * Math.cos(ang - 0.42), sy2 - head * Math.sin(ang - 0.42));
        p.vertex(sx2 - head * Math.cos(ang + 0.42), sy2 - head * Math.sin(ang + 0.42));
        p.endShape(p.CLOSE);
        p.pop();
    }

    /** 寫實光學水面渲染：高度 → 中央差分法線 → 漫射＋鏡面反光＋焦散聚光＋折射底格。 */
    function paintWater(p, view, st) {
        const key = `${st.waveType}|${st.fieldMode}|${st.thetaI}|${st.lambda}`;
        if (cache.key !== key) {
            cache = { key, tbl: Wk.buildField(st) };
        }
        const tbl = cache.tbl;
        const nx = tbl.nx, ny = tbl.ny;
        const n = nx * ny;

        if (!hBuf || hBuf.length !== n) hBuf = new Float32Array(n);
        if (!tmpCnv) {
            tmpCnv = document.createElement('canvas');
            tmpCtx = tmpCnv.getContext('2d');
        }
        if (tmpCnv.width !== nx || tmpCnv.height !== ny) {
            tmpCnv.width = nx;
            tmpCnv.height = ny;
            tmpImg = tmpCtx.createImageData(nx, ny);
        }

        const gain = 1 / Math.max(1.0, tbl.maxAbs);
        const ct = Math.cos(tbl.omega * st.t);
        const sn = Math.sin(tbl.omega * st.t);
        for (let i = 0; i < n; i++) {
            let v = (tbl.re[i] * ct + tbl.im[i] * sn) * gain;
            if (v > 1) v = 1; else if (v < -1) v = -1;
            hBuf[i] = v;
        }

        const px = tmpImg.data;
        const baseR = 14, baseG = 78, baseB = 114;

        for (let iy = 0; iy < ny; iy++) {
            const iyU = iy > 0 ? iy - 1 : 0;
            const iyD = iy < ny - 1 ? iy + 1 : ny - 1;
            const row = iy * nx;
            const rowU = iyU * nx;
            const rowD = iyD * nx;

            for (let ix = 0; ix < nx; ix++) {
                const ixL = ix > 0 ? ix - 1 : 0;
                const ixR = ix < nx - 1 ? ix + 1 : nx - 1;
                const idx = row + ix;
                const u = hBuf[idx];
                const gx = (hBuf[row + ixR] - hBuf[row + ixL]) * 0.5;
                const gy = (hBuf[rowD + ix] - hBuf[rowU + ix]) * 0.5;

                // 水面法線與 Blinn-Phong 反光
                const slope = 2.8;
                const nxV = -gx * slope;
                const nyV = -gy * slope;
                const nLen = Math.hypot(nxV, nyV, 1);
                const Nz = 1 / nLen;
                const diff = Math.max(0, (nxV / nLen) * LX + (nyV / nLen) * LY + Nz * LZ);
                const ndh = Math.max(0, (nxV / nLen) * HX + (nyV / nLen) * HY + Nz * HZ);
                const spec = Math.pow(ndh, 24);

                // 波峰焦散亮帶與波谷陰影
                const caustic = u > 0 ? Math.pow(u, 1.35) : 0;
                const trough = u < 0 ? Math.pow(-u, 1.1) : 0;

                // 柔和折射水槽底格線（隨水面坡度輕微扭曲）
                const gxW = ((ix + gx * 9) % 26 + 26) % 26;
                const gyW = ((iy + gy * 9) % 26 + 26) % 26;
                const grid = (gxW < 1.15 || gyW < 1.15) ? 1 : 0;

                const shade = 0.58 + 0.52 * diff;
                let r = baseR * shade - trough * 10 + caustic * 78 + spec * 185 + grid * 7;
                let g = baseG * shade - trough * 34 + caustic * 124 + spec * 195 + grid * 13;
                let b = baseB * shade - trough * 40 + caustic * 116 + spec * 185 + grid * 15;

                const j = idx * 4;
                px[j]     = r < 0 ? 0 : (r > 255 ? 255 : r);
                px[j + 1] = g < 0 ? 0 : (g > 255 ? 255 : g);
                px[j + 2] = b < 0 ? 0 : (b > 255 ? 255 : b);
                px[j + 3] = 255;
            }
        }
        tmpCtx.putImageData(tmpImg, 0, 0);

        p.push();
        const ctx = p.drawingContext;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(
            tmpCnv,
            Sx(view, tbl.x0), Sy(view, tbl.y0),
            Sl(view, tbl.w), Sl(view, tbl.h)
        );
        p.pop();
    }

    function drawStageShell(p, view, st) {
        const x = WLD.STAGE_X, y = WLD.STAGE_Y, w = WLD.STAGE_W, h = WLD.STAGE_H;
        const surfY = WLD.SURFACE_Y;

        p.push();
        // 水波槽深色玻璃外框
        p.fill(COL.TANK_BG[0], COL.TANK_BG[1], COL.TANK_BG[2]);
        Sc.strokeOn(p, COL.FRAME, Sl(view, 2, 1.2));
        p.rect(Sx(view, x), Sy(view, y), Sl(view, w), Sl(view, h), Sl(view, 12, 5));

        // 下方金屬底座區域
        p.noStroke();
        p.fill(18, 29, 44);
        p.rect(Sx(view, x + 2), Sy(view, surfY), Sl(view, w - 4), Sl(view, y + h - surfY - 2),
               0, 0, Sl(view, 10, 4), Sl(view, 10, 4));

        // 頂部標題
        p.fill(226, 238, 248);
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(Sl(view, 14.5, 9.5));
        p.textAlign(p.LEFT, p.CENTER);
        const heading = st.waveType === 'plane'
            ? '光學水波反射槽 — 平面波束與剛性壁面'
            : '光學水波反射槽 — 圓形波源與鏡像虛像';
        p.text(heading, Sx(view, x + 20), Sy(view, y + 18));

        // 精簡水波亮暗圖例
        const barW = 132, barH = 10;
        const bx = x + w - barW - 58;
        const by = y + 13;
        const ctx = p.drawingContext;
        const grad = ctx.createLinearGradient(Sx(view, bx), 0, Sx(view, bx + barW), 0);
        grad.addColorStop(0, '#072440');
        grad.addColorStop(0.5, '#0e4e72');
        grad.addColorStop(0.85, '#68d5ed');
        grad.addColorStop(1, '#e8fbff');
        ctx.fillStyle = grad;
        ctx.fillRect(Sx(view, bx), Sy(view, by), Sl(view, barW), Sl(view, barH));

        p.noFill();
        Sc.strokeOn(p, [100, 116, 139], Sl(view, 1, 0.7));
        p.rect(Sx(view, bx), Sy(view, by), Sl(view, barW), Sl(view, barH));

        p.noStroke();
        p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
        p.textSize(Sl(view, 11, 8));
        p.textAlign(p.RIGHT, p.CENTER);
        p.text('波谷', Sx(view, bx - 6), Sy(view, by + barH / 2));
        p.textAlign(p.LEFT, p.CENTER);
        p.text('波峰', Sx(view, bx + barW + 6), Sy(view, by + barH / 2));
        p.pop();
    }

    function drawWavefrontOverlay(p, view, st) {
        if (!st.showWavefrontLines) return;
        const x = WLD.STAGE_X + 2;
        const y = WLD.WATER_TOP;
        const w = WLD.STAGE_W - 4;
        const h = WLD.SURFACE_Y - y;
        const ctx = p.drawingContext;

        p.push();
        ctx.beginPath();
        ctx.rect(Sx(view, x), Sy(view, y), Sl(view, w), Sl(view, h));
        ctx.clip();

        p.noFill();
        if (ctx.setLineDash) ctx.setLineDash([Sl(view, 5, 2.5), Sl(view, 6, 3)]);
        if (st.waveType === 'plane') {
            const wf = Wk.planeWavefronts(st.geom, st.lambdaW, st.travelW, 820);
            if (st.fieldMode !== 'reflected') {
                p.stroke(165, 243, 252, 130);
                p.strokeWeight(Sl(view, 1.3, 0.9));
                for (const s of wf.incident) {
                    p.line(Sx(view, s.x1), Sy(view, s.y1), Sx(view, s.x2), Sy(view, s.y2));
                }
            }
            if (st.fieldMode !== 'incident') {
                p.stroke(253, 224, 138, 130);
                p.strokeWeight(Sl(view, 1.3, 0.9));
                for (const s of wf.reflected) {
                    p.line(Sx(view, s.x1), Sy(view, s.y1), Sx(view, s.x2), Sy(view, s.y2));
                }
            }
        } else {
            const cw = Wk.circularWavefronts(st.geom, st.lambdaW, st.travelW, 1500);
            if (st.fieldMode !== 'reflected') {
                p.stroke(165, 243, 252, 115);
                p.strokeWeight(Sl(view, 1.3, 0.9));
                for (const r of cw.incident) {
                    p.ellipse(Sx(view, cw.source.x), Sy(view, cw.source.y), Sl(view, r * 2), Sl(view, r * 2));
                }
            }
            if (st.fieldMode !== 'incident') {
                p.stroke(253, 224, 138, 115);
                p.strokeWeight(Sl(view, 1.3, 0.9));
                for (const r of cw.reflected) {
                    p.ellipse(Sx(view, cw.imageSource.x), Sy(view, cw.imageSource.y), Sl(view, r * 2), Sl(view, r * 2));
                }
            }
        }
        if (ctx.setLineDash) ctx.setLineDash([]);
        p.pop();
    }

    /** 實體造波板（平面波）或金屬球形振源探針（圓形波）。 */
    function drawWaveMaker(p, view, st) {
        const g = st.geom;
        const osc = Math.sin(st.omega * st.t) * 4;
        const x0 = WLD.STAGE_X + 2;
        const y0 = WLD.WATER_TOP;
        const w = WLD.STAGE_W - 4;
        const h = WLD.SURFACE_Y - y0;
        const ctx = p.drawingContext;

        p.push();
        if (st.waveType === 'plane') {
            ctx.beginPath();
            ctx.rect(Sx(view, x0), Sy(view, y0), Sl(view, w), Sl(view, h));
            ctx.clip();

            const sinA = Math.sin(g.rad), cosA = Math.cos(g.rad);
            const px = g.start.x + osc * sinA;
            const py = g.start.y + osc * cosA;
            const halfLen = 225;
            const x1 = px - halfLen * cosA, y1 = py + halfLen * sinA;
            const x2 = px + halfLen * cosA, y2 = py - halfLen * sinA;

            // 金屬造波板本體與高光
            p.stroke(15, 23, 42, 220);
            p.strokeWeight(Sl(view, 14, 7));
            p.line(Sx(view, x1), Sy(view, y1), Sx(view, x2), Sy(view, y2));

            p.stroke(203, 213, 225);
            p.strokeWeight(Sl(view, 6, 3));
            p.line(Sx(view, x1), Sy(view, y1), Sx(view, x2), Sy(view, y2));

            p.stroke(255, 255, 255, 210);
            p.strokeWeight(Sl(view, 1.8, 1));
            p.line(Sx(view, x1), Sy(view, y1), Sx(view, x2), Sy(view, y2));
        } else {
            // 圓形波振源探針
            const s = g.start;
            const pulse = 14 + 6 * Math.sin(st.omega * st.t);
            p.noFill();
            p.stroke(165, 243, 252, 180);
            p.strokeWeight(Sl(view, 1.8, 1));
            p.ellipse(Sx(view, s.x), Sy(view, s.y), Sl(view, pulse * 2), Sl(view, pulse * 2));

            p.fill(226, 232, 240);
            Sc.strokeOn(p, [15, 23, 42], Sl(view, 2.2, 1.3));
            p.ellipse(Sx(view, s.x), Sy(view, s.y), Sl(view, 16), Sl(view, 16));
        }
        p.pop();
    }

    /** 拉絲金屬反射壁面。 */
    function drawBarrier(p, view) {
        const x1 = WLD.STAGE_X + 2;
        const x2 = WLD.STAGE_X + WLD.STAGE_W - 2;
        const sy = WLD.SURFACE_Y;
        const barH = 14;
        const ctx = p.drawingContext;

        p.push();
        const grad = ctx.createLinearGradient(0, Sy(view, sy), 0, Sy(view, sy + barH));
        grad.addColorStop(0, '#e2e8f0');
        grad.addColorStop(0.28, '#94a3b8');
        grad.addColorStop(0.75, '#475569');
        grad.addColorStop(1, '#1e293b');
        ctx.fillStyle = grad;
        ctx.fillRect(Sx(view, x1), Sy(view, sy), Sl(view, x2 - x1), Sl(view, barH));

        // 頂緣細亮反射線
        p.stroke(224, 247, 255, 210);
        p.strokeWeight(Sl(view, 1.6, 1));
        p.line(Sx(view, x1), Sy(view, sy), Sx(view, x2), Sy(view, sy));

        p.noStroke();
        p.fill(203, 213, 225);
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(Sl(view, 12.5, 8.5));
        p.textAlign(p.LEFT, p.TOP);
        p.text('固定金屬反射界面 · 剛性壁面（入射波與反射波同相疊加）', Sx(view, x1 + 18), Sy(view, sy + 28));
        p.pop();
    }

    function drawCircularSources(p, view, st) {
        const src = st.geom.start;
        const img = st.geom.imageSource;
        const sy = WLD.SURFACE_Y;
        const inStageImgY = Math.min(WLD.STAGE_Y + WLD.STAGE_H - 34, img.y);

        p.push();
        glassBadge(p, view, src.x, src.y - 30, '波源 S', COL.INC, 12.5);

        const ctx = p.drawingContext;
        if (ctx.setLineDash) ctx.setLineDash([Sl(view, 5, 3), Sl(view, 5, 2.5)]);
        p.stroke(226, 232, 240, 150);
        p.strokeWeight(Sl(view, 1.5, 1));
        p.line(Sx(view, src.x), Sy(view, src.y), Sx(view, img.x), Sy(view, inStageImgY));
        if (ctx.setLineDash) ctx.setLineDash([]);

        if (img.y <= WLD.STAGE_Y + WLD.STAGE_H - 24) {
            p.noFill();
            Sc.strokeOn(p, COL.REF, Sl(view, 2.2, 1.3));
            p.ellipse(Sx(view, img.x), Sy(view, img.y), Sl(view, 14), Sl(view, 14));
            glassBadge(p, view, img.x + 86, img.y, "虛像源 S'", COL.REF, 12.5);
        } else {
            glassBadge(p, view, src.x + 128, sy + 68,
                       `虛像源 S'（界面下方 ${Math.round(st.geom.distToWall / WLD.SCALE)} cm）`,
                       COL.REF, 12);
        }
        p.pop();
    }

    function draw(p, view, t, panel, sol) {
        const st = sol || model(t, panel);
        const g = st.geom;
        const incX = g.inc.x;
        const sy = g.inc.y;
        const ctx = p.drawingContext;

        drawStageShell(p, view, st);
        paintWater(p, view, st);
        drawWavefrontOverlay(p, view, st);
        drawWaveMaker(p, view, st);
        drawBarrier(p, view);

        if (st.showCircularSources) {
            drawCircularSources(p, view, st);
        }

        // 平面波射線圖（法線、箭頭、標籤、角度弧）只在平面波且疊圖開啟時出現
        if (st.showRayDiagram) {
            // 1. 法線
            p.push();
            if (ctx.setLineDash) ctx.setLineDash([Sl(view, 7, 3.5), Sl(view, 5, 2.5)]);
            p.stroke(6, 20, 36, 140);
            p.strokeWeight(Sl(view, 3.6, 2));
            p.line(Sx(view, incX), Sy(view, Math.max(WLD.WATER_TOP + 22, sy - g.rayLen - 16)),
                   Sx(view, incX), Sy(view, sy));
            p.stroke(226, 232, 240, 215);
            p.strokeWeight(Sl(view, 1.6, 1));
            p.line(Sx(view, incX), Sy(view, Math.max(WLD.WATER_TOP + 22, sy - g.rayLen - 16)),
                   Sx(view, incX), Sy(view, sy));
            if (ctx.setLineDash) ctx.setLineDash([]);
            p.pop();
            glassBadge(p, view, incX, Math.max(WLD.WATER_TOP + 34, sy - g.rayLen - 26),
                       '法線 Normal', COL.NORMAL, 12);

            // 2. 入射／反射光學射線
            if (st.thetaI === 0) {
                drawOpticalArrow(p, view, g.start.x - 8, g.start.y, incX - 8, sy, COL.INC, 3.0);
                drawOpticalArrow(p, view, incX + 8, sy, g.end.x + 8, g.end.y, COL.REF, 3.0);
            } else {
                drawOpticalArrow(p, view, g.start.x, g.start.y, incX, sy, COL.INC, 3.0);
                drawOpticalArrow(p, view, incX, sy, g.end.x, g.end.y, COL.REF, 3.0);
            }

            // 3. 射線標籤
            const incLx = Math.max(WLD.STAGE_X + 76, g.start.x - (st.thetaI === 0 ? 78 : 66));
            const refLx = Math.min(WLD.STAGE_X + WLD.STAGE_W - 76, g.end.x + (st.thetaI === 0 ? 78 : 66));
            const ly = Math.max(WLD.WATER_TOP + 42, g.start.y + (st.thetaI === 0 ? 50 : 10));
            glassBadge(p, view, incLx, ly, '入射射線', COL.INC, 13);
            glassBadge(p, view, refLx, ly, '反射射線', COL.REF, 13);

            // 4. 角度弧與標註
            if (st.thetaI > 2) {
                const R_I = 58;
                const R_R = 114;
                p.push();
                p.noFill();
                p.stroke(6, 20, 36, 150);
                p.strokeWeight(Sl(view, 4, 2.2));
                p.arc(Sx(view, incX), Sy(view, sy), Sl(view, R_I * 2), Sl(view, R_I * 2),
                      1.5 * Math.PI - g.rad, 1.5 * Math.PI);
                p.arc(Sx(view, incX), Sy(view, sy), Sl(view, R_R * 2), Sl(view, R_R * 2),
                      1.5 * Math.PI, 1.5 * Math.PI + g.rad);

                Sc.strokeOn(p, COL.INC, Sl(view, 2.2, 1.3));
                p.arc(Sx(view, incX), Sy(view, sy), Sl(view, R_I * 2), Sl(view, R_I * 2),
                      1.5 * Math.PI - g.rad, 1.5 * Math.PI);
                Sc.strokeOn(p, COL.REF, Sl(view, 2.2, 1.3));
                p.arc(Sx(view, incX), Sy(view, sy), Sl(view, R_R * 2), Sl(view, R_R * 2),
                      1.5 * Math.PI, 1.5 * Math.PI + g.rad);
                p.pop();

                const ai = 1.5 * Math.PI - g.rad / 2;
                const ar = 1.5 * Math.PI + g.rad / 2;
                glassBadge(p, view,
                           incX + (R_I + 28) * Math.cos(ai),
                           sy + (R_I + 28) * Math.sin(ai),
                           `θi = ${st.thetaI}°`, COL.INC, 12.5);
                glassBadge(p, view,
                           incX + (R_R + 28) * Math.cos(ar),
                           sy + (R_R + 28) * Math.sin(ar),
                           `θr = ${st.thetaR}°`, COL.REF, 12.5);
            }
        }
    }

    function init() {
        Sc.run({
            worldW: WLD.W,
            worldH: WLD.H,
            titleTop: WLD.TITLE_TOP,
            singleToggle: true,
            formula: FORMULA,
            formulaFallback: FORMULA_FALLBACK,
            controls: {
                selects: [
                    {
                        key: 'waveType',
                        label: '波形類型',
                        def: D.waveType,
                        live: true,
                        options: [
                            { v: 'plane',    t: '平面波（造波板）' },
                            { v: 'circular', t: '圓形波（點波源）' },
                        ],
                    },
                    {
                        key: 'fieldMode',
                        label: '水面疊加',
                        def: D.fieldMode,
                        live: true,
                        options: [
                            { v: 'superposed', t: '合成水波（入射＋反射）' },
                            { v: 'incident',   t: '僅看入射波' },
                            { v: 'reflected',  t: '僅看反射波' },
                        ],
                    },
                    {
                        key: 'overlay',
                        label: '幾何標註',
                        def: D.overlay,
                        live: true,
                        options: [
                            { v: 'rays',       t: '射線與角度' },
                            { v: 'wavefronts', t: '射線＋波前輔助線' },
                            { v: 'none',       t: '純水面光影' },
                        ],
                    },
                ],
                sliders: [
                    { key: 'angle',  label: '入射角 $\\theta_i$', min: LMT.angle.min,  max: LMT.angle.max,  step: LMT.angle.step,  def: D.angle,  unit: '°',    dec: 0 },
                    { key: 'lambda', label: '波長 $\\lambda$',     min: LMT.lambda.min, max: LMT.lambda.max, step: LMT.lambda.step, def: D.lambda, unit: 'cm',   dec: 0 },
                    { key: 'v',      label: '波速 $v$',            min: LMT.v.min,      max: LMT.v.max,      step: LMT.v.step,      def: D.v,      unit: 'cm/s', dec: 0 },
                ],
            },
            cards: [
                { label: '入射角 θi',    id: 'cardThetaI', unit: '°',    highlight: true },
                { label: '反射角 θr',    id: 'cardThetaR', unit: '°',    highlight: true },
                { label: '波長 λ',       id: 'cardLambda', unit: 'cm' },
                { label: '波速 v',       id: 'cardV',      unit: 'cm/s' },
                { label: '頻率 f = v/λ', id: 'cardF',      unit: 'Hz' },
                { label: '入射距離',     id: 'cardIncD',   unit: 'cm' },
                { label: '反射距離',     id: 'cardRefD',   unit: 'cm' },
            ],
            model,
            values,
            titleText,
            onControl(reason, panel) {
                if (reason === 'reset') {
                    panel.set('waveType', D.waveType);
                    panel.set('fieldMode', D.fieldMode);
                    panel.set('overlay', D.overlay);
                    panel.set('angle', D.angle);
                    panel.set('lambda', D.lambda);
                    panel.set('v', D.v);
                }
            },
            draw,
        });
    }

    return { init };
})();

if (typeof document !== 'undefined') WaveReflectionExperiment.init();
