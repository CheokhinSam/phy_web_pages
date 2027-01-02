/**
 * 🌊 水波折射實驗（寫實光學兩水深水波槽：法線光照＋鏡面反光＋焦散＋水下壓克力台階）
 *
 * 純物理與複數高度場在 `wave-refraction-kit.js`（無 DOM，Node 可載入）。
 * 深水區為深藍寶石色、淺水區為清澈青綠色；分界線為水下玻璃台階，下方為側視剖面水流圖。
 */
var WaveRefractionExperiment = (function () {
    'use strict';

    const Sc = LabScene;
    const Wk = WaveRefractionKit;
    const D = Wk.DEFAULTS;
    const LMT = Wk.LIMITS;
    const WLD = Wk.WORLD;

    const COL = {
        TANK_BG: [10, 22, 36],
        FRAME:   [30, 41, 59],
        MUTED:   [148, 163, 184],
        INC:     [125, 226, 255],   // 清澈水藍入射射線
        RFL:     [110, 231, 183],   // 翠綠全反射射線
        REF:     [253, 198, 92],    // 暖金折射射線
        TIR:     [248, 113, 113],   // 全反射警示：紅
        NORMAL:  [226, 232, 240],
    };

    const FORMULA = '\\begin{aligned} \\frac{v_1}{\\sin\\theta_1} &= \\frac{v_2}{\\sin\\theta_2} \\\\ \\sin\\theta_c &= \\frac{v_{\\text{淺}}}{v_{\\text{深}}} \\end{aligned}';
    const FORMULA_FALLBACK = 'v₁ / sinθ₁ = v₂ / sinθ₂　|　sinθc = v淺 / v深';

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

    function waterTop() { return WLD.TANK_Y + WLD.HEADER_H; }
    function waterH() { return WLD.TANK_H - WLD.HEADER_H - 2; }
    function centerY() { return waterTop() + waterH() * 0.5; }
    function boundX() { return WLD.TANK_X + WLD.TANK_W * 0.5; }

    function model(t, panel) {
        return Wk.state(panel || D, t);
    }

    function values(t, panel, sol, st) {
        const s = st || model(t, panel);
        const r = s.refraction;
        return {
            cardTheta1:  s.angle.toFixed(1),
            cardTheta2:  r.totalReflection ? '全反射' : r.theta2.toFixed(1),
            cardReflect: r.reflectance === null ? '' : '100',
            cardVInc:    s.v1.toFixed(1),
            cardVRefr:   s.v2.toFixed(1),
            cardLInc:    s.lambda1.toFixed(2),
            cardLRefr:   r.totalReflection ? '—' : s.lambda2.toFixed(2),
        };
    }

    function titleText(t, panel, sol) {
        const s = sol || model(t, panel);
        const r = s.refraction;
        const dir = s.isDeepToShallow ? '深 → 淺' : '淺 → 深';
        if (r.totalReflection) {
            return `${dir}　｜　θ₁ = ${s.angle.toFixed(0)}° > θc = ${s.criticalAngle.toFixed(1)}°　｜　全反射（反射率 100%）`;
        }
        return `${dir}　｜　θ₁ = ${s.angle.toFixed(0)}°　→　θ₂ = ${r.theta2.toFixed(1)}°　｜　λ₁ = ${s.lambda1.toFixed(2)} m　→　λ₂ = ${s.lambda2.toFixed(2)} m`;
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
        p.fill(6, 18, 34, 212);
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
        const w = Sl(view, weight || 3.0, 1.7);

        p.push();
        p.stroke(6, 18, 34, 155);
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

    function drawTankHeader(p, view, st) {
        const tx = WLD.TANK_X, ty = WLD.TANK_Y, tw = WLD.TANK_W, th = WLD.TANK_H;
        const bX = boundX();

        p.push();
        p.fill(COL.TANK_BG[0], COL.TANK_BG[1], COL.TANK_BG[2]);
        Sc.strokeOn(p, COL.FRAME, Sl(view, 2, 1.2));
        p.rect(Sx(view, tx), Sy(view, ty), Sl(view, tw), Sl(view, th), Sl(view, 12, 5));

        p.noStroke();
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(Sl(view, 14, 9.5));
        p.textAlign(p.LEFT, p.CENTER);

        p.fill(147, 197, 253);
        p.text(st.isDeepToShallow ? `深水區 DEEP · v₁ = ${st.v1.toFixed(1)} m/s` : `淺水區 SHALLOW · v₁ = ${st.v1.toFixed(1)} m/s`,
               Sx(view, tx + 18), Sy(view, ty + WLD.HEADER_H / 2));

        p.fill(165, 243, 252);
        p.text(st.isDeepToShallow ? `淺水區 SHALLOW · v₂ = ${st.v2.toFixed(1)} m/s` : `深水區 DEEP · v₂ = ${st.v2.toFixed(1)} m/s`,
               Sx(view, bX + 18), Sy(view, ty + WLD.HEADER_H / 2));

        // 精簡水波亮暗圖例
        const barW = 120, barH = 10;
        const bx = tx + tw - barW - 56;
        const by = ty + (WLD.HEADER_H - barH) / 2;
        const ctx = p.drawingContext;
        const grad = ctx.createLinearGradient(Sx(view, bx), 0, Sx(view, bx + barW), 0);
        grad.addColorStop(0, '#04142c');
        grad.addColorStop(0.5, '#13608a');
        grad.addColorStop(0.85, '#7de2f2');
        grad.addColorStop(1, '#f0fdff');
        ctx.fillStyle = grad;
        ctx.fillRect(Sx(view, bx), Sy(view, by), Sl(view, barW), Sl(view, barH));

        p.noFill();
        Sc.strokeOn(p, [100, 116, 139], Sl(view, 1, 0.7));
        p.rect(Sx(view, bx), Sy(view, by), Sl(view, barW), Sl(view, barH));

        p.noStroke();
        p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
        p.textSize(Sl(view, 11, 8));
        p.textAlign(p.RIGHT, p.CENTER);
        p.text('波谷', Sx(view, bx - 5), Sy(view, by + barH / 2));
        p.textAlign(p.LEFT, p.CENTER);
        p.text('波峰', Sx(view, bx + barW + 5), Sy(view, by + barH / 2));
        p.pop();
    }

    /** 寫實兩水深光學水面渲染（深水深藍寶石色 vs 淺水清澈青綠色）。 */
    function paintWater(p, view, st) {
        const key = `${st.direction}|${st.angle}|${st.vDeep}|${st.vShallow}|${st.f}`;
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
        const isRight = tbl.isRight;
        const deepLeft = st.isDeepToShallow;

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
                const isDeep = isRight[ix] ? !deepLeft : deepLeft;

                // 跨分界線不跨側差分，維持水下玻璃台階銳利邊緣
                const leftIdx = (isRight[ixL] === isRight[ix]) ? (row + ixL) : idx;
                const rightIdx = (isRight[ixR] === isRight[ix]) ? (row + ixR) : idx;
                const gx = (hBuf[rightIdx] - hBuf[leftIdx]) * 0.5;
                const gy = (hBuf[rowD + ix] - hBuf[rowU + ix]) * 0.5;

                const slope = 2.8;
                const nxV = -gx * slope;
                const nyV = -gy * slope;
                const nLen = Math.hypot(nxV, nyV, 1);
                const Nz = 1 / nLen;
                const diff = Math.max(0, (nxV / nLen) * LX + (nyV / nLen) * LY + Nz * LZ);
                const ndh = Math.max(0, (nxV / nLen) * HX + (nyV / nLen) * HY + Nz * HZ);
                const spec = Math.pow(ndh, 24);

                const caustic = u > 0 ? Math.pow(u, 1.35) : 0;
                const trough = u < 0 ? Math.pow(-u, 1.1) : 0;

                const gxW = ((ix + gx * 9) % 26 + 26) % 26;
                const gyW = ((iy + gy * 9) % 26 + 26) % 26;
                const grid = (gxW < 1.15 || gyW < 1.15) ? 1 : 0;

                const shade = 0.58 + 0.50 * diff;
                let r, g, b;
                if (isDeep) {
                    // 深水區：深藍寶石海軍色
                    r = 10 * shade - trough * 6 + caustic * 64 + spec * 175 + grid * 6;
                    g = 50 * shade - trough * 26 + caustic * 116 + spec * 185 + grid * 11;
                    b = 92 * shade - trough * 40 + caustic * 126 + spec * 180 + grid * 15;
                } else {
                    // 淺水區：清澈透亮青綠色
                    r = 24 * shade - trough * 12 + caustic * 96 + spec * 185 + grid * 7;
                    g = 122 * shade - trough * 48 + caustic * 112 + spec * 175 + grid * 13;
                    b = 152 * shade - trough * 52 + caustic * 98 + spec * 165 + grid * 14;
                }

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

    function drawWavefrontOverlay(p, view, st) {
        if (!st.showWavefrontLines) return;
        const tx = WLD.TANK_X + 2, ty = waterTop(), tw = WLD.TANK_W - 4, th = waterH();
        const bX = boundX();
        const cY = centerY();
        const { theta2, totalReflection } = st.refraction;
        const lambdaIncW = st.lambda1 * WLD.SCALE;
        const lambdaRefrW = st.lambda2 * WLD.SCALE;
        const phaseFrac = st.phase / (2 * Math.PI);
        const numWF = 26;
        const len = 360;
        const ctx = p.drawingContext;

        p.push();
        ctx.beginPath();
        ctx.rect(Sx(view, tx), Sy(view, ty), Sl(view, tw), Sl(view, th));
        ctx.clip();

        p.noFill();
        p.strokeWeight(Sl(view, 1.3, 0.9));
        if (ctx.setLineDash) ctx.setLineDash([Sl(view, 5, 2.5), Sl(view, 6, 3)]);

        p.stroke(165, 243, 252, 130);
        for (let i = -numWF; i <= numWF; i++) {
            const s = Wk.wavefrontSegment(bX, cY, (i + phaseFrac) * lambdaIncW, st.angle, false, len);
            const clipped = Wk.clipHalf(s.x1, s.y1, s.x2, s.y2, bX, true);
            if (clipped) {
                p.line(Sx(view, clipped.x1), Sy(view, clipped.y1), Sx(view, clipped.x2), Sy(view, clipped.y2));
            }
        }
        if (totalReflection) {
            p.stroke(110, 231, 183, 135);
            for (let i = -numWF; i <= numWF; i++) {
                const s = Wk.wavefrontSegment(bX, cY, (i + phaseFrac) * lambdaIncW, st.angle, true, len);
                const clipped = Wk.clipHalf(s.x1, s.y1, s.x2, s.y2, bX, true);
                if (clipped) {
                    p.line(Sx(view, clipped.x1), Sy(view, clipped.y1), Sx(view, clipped.x2), Sy(view, clipped.y2));
                }
            }
        }
        if (!totalReflection) {
            p.stroke(253, 224, 138, 130);
            for (let i = -numWF; i <= numWF; i++) {
                const s = Wk.wavefrontSegment(bX, cY, (i + phaseFrac) * lambdaRefrW, theta2, false, len);
                const clipped = Wk.clipHalf(s.x1, s.y1, s.x2, s.y2, bX, false);
                if (clipped) {
                    p.line(Sx(view, clipped.x1), Sy(view, clipped.y1), Sx(view, clipped.x2), Sy(view, clipped.y2));
                }
            }
        }
        if (ctx.setLineDash) ctx.setLineDash([]);
        p.pop();
    }

    /** 水下壓克力台階分界線與水平法線。 */
    function drawBoundary(p, view, st) {
        const tx = WLD.TANK_X, ty = waterTop(), tw = WLD.TANK_W, th = waterH();
        const bX = boundX();
        const cY = centerY();
        const ctx = p.drawingContext;

        p.push();
        // 水下壓克力台階陰影（朝深水側投影）
        const shadowDir = st.isDeepToShallow ? -1 : 1;
        const grad = ctx.createLinearGradient(Sx(view, bX), 0, Sx(view, bX + shadowDir * 14), 0);
        grad.addColorStop(0, 'rgba(2, 8, 22, 0.55)');
        grad.addColorStop(1, 'rgba(2, 8, 22, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(
            shadowDir < 0 ? Sx(view, bX - 14) : Sx(view, bX),
            Sy(view, ty),
            Sl(view, 14),
            Sl(view, th)
        );

        // 壓克力玻璃折光邊緣線
        p.stroke(207, 250, 254, 215);
        p.strokeWeight(Sl(view, 2.2, 1.3));
        p.line(Sx(view, bX), Sy(view, ty), Sx(view, bX), Sy(view, ty + th));

        // 水平法線
        if (st.showNormal) {
            if (ctx.setLineDash) ctx.setLineDash([Sl(view, 8, 4), Sl(view, 6, 3)]);
            p.stroke(6, 18, 34, 130);
            p.strokeWeight(Sl(view, 3.6, 2));
            p.line(Sx(view, tx + 2), Sy(view, cY), Sx(view, tx + tw - 2), Sy(view, cY));
            p.stroke(226, 232, 240, 200);
            p.strokeWeight(Sl(view, 1.5, 1));
            p.line(Sx(view, tx + 2), Sy(view, cY), Sx(view, tx + tw - 2), Sy(view, cY));
            if (ctx.setLineDash) ctx.setLineDash([]);

            glassBadge(p, view, tx + 78, cY - 26, '法線 NORMAL', COL.NORMAL, 11.5);
        }
        p.pop();
    }

    function drawRays(p, view, st) {
        if (!st.showRayDiagram) return;
        const bX = boundX();
        const cY = centerY();
        const R = Wk.rays(bX, cY, st.angle, st.v1, st.v2, WLD.RAY_LEN);

        drawOpticalArrow(p, view, R.incident.x1, R.incident.y1, R.incident.x2, R.incident.y2, COL.INC, 3.0);
        if (R.reflected) {
            drawOpticalArrow(p, view, R.reflected.x1, R.reflected.y1, R.reflected.x2, R.reflected.y2, COL.RFL, 3.0);
        }
        if (R.refracted) {
            drawOpticalArrow(p, view, R.refracted.x1, R.refracted.y1, R.refracted.x2, R.refracted.y2, COL.REF, 3.0);
        }
    }

    function drawAngleArcs(p, view, st) {
        if (!st.showRayDiagram) return;
        const bX = boundX();
        const cY = centerY();
        const { theta2, totalReflection } = st.refraction;
        const th1Rad = (st.angle * Math.PI) / 180;
        const arcR = 72;

        p.push();
        p.noFill();
        p.stroke(6, 18, 34, 150);
        p.strokeWeight(Sl(view, 4, 2.2));
        p.arc(Sx(view, bX), Sy(view, cY), Sl(view, arcR * 2), Sl(view, arcR * 2), Math.PI - th1Rad, Math.PI);
        Sc.strokeOn(p, COL.INC, Sl(view, 2.2, 1.3));
        p.arc(Sx(view, bX), Sy(view, cY), Sl(view, arcR * 2), Sl(view, arcR * 2), Math.PI - th1Rad, Math.PI);

        glassBadge(p, view,
                   bX + Math.cos(Math.PI - th1Rad / 2) * (arcR + 46),
                   cY + Math.sin(Math.PI - th1Rad / 2) * (arcR + 34),
                   `θ₁ = ${st.angle}°`, COL.INC, 12.5);

        if (totalReflection) {
            p.noFill();
            p.stroke(6, 18, 34, 150);
            p.strokeWeight(Sl(view, 4, 2.2));
            p.arc(Sx(view, bX), Sy(view, cY), Sl(view, arcR * 2), Sl(view, arcR * 2), Math.PI, Math.PI + th1Rad);
            Sc.strokeOn(p, COL.RFL, Sl(view, 2.2, 1.3));
            p.arc(Sx(view, bX), Sy(view, cY), Sl(view, arcR * 2), Sl(view, arcR * 2), Math.PI, Math.PI + th1Rad);

            glassBadge(p, view,
                       bX + Math.cos(Math.PI + th1Rad / 2) * (arcR + 46),
                       cY + Math.sin(Math.PI + th1Rad / 2) * (arcR + 34),
                       `θᵣ = ${st.angle}°`, COL.RFL, 12.5);
        } else {
            const th2Rad = (theta2 * Math.PI) / 180;
            p.noFill();
            p.stroke(6, 18, 34, 150);
            p.strokeWeight(Sl(view, 4, 2.2));
            p.arc(Sx(view, bX), Sy(view, cY), Sl(view, arcR * 2), Sl(view, arcR * 2), -th2Rad, 0);
            Sc.strokeOn(p, COL.REF, Sl(view, 2.2, 1.3));
            p.arc(Sx(view, bX), Sy(view, cY), Sl(view, arcR * 2), Sl(view, arcR * 2), -th2Rad, 0);

            glassBadge(p, view,
                       bX + Math.cos(-th2Rad / 2) * (arcR + 50),
                       cY + Math.sin(-th2Rad / 2) * (arcR + 34),
                       `θ₂ = ${theta2.toFixed(1)}°`, COL.REF, 12.5);
        }
        p.pop();
    }

    function drawSideNotes(p, view, st) {
        const bX = boundX();
        const cY = centerY();
        const cx2 = bX + WLD.TANK_W * 0.25;
        const { totalReflection, reflectance } = st.refraction;

        if (st.criticalAngle !== null) {
            glassBadge(p, view, cx2, waterTop() + 30,
                       `臨界角 θc = ${st.criticalAngle.toFixed(1)}°`,
                       COL.NORMAL, 12);
        }

        if (totalReflection) {
            p.push();
            const cardW = 352, cardH = 88;
            p.fill(8, 20, 38, 215);
            Sc.strokeOn(p, COL.TIR, Sl(view, 2, 1.3));
            p.rect(Sx(view, cx2 - cardW / 2), Sy(view, cY - cardH / 2), Sl(view, cardW), Sl(view, cardH), Sl(view, 10, 4));

            p.noStroke();
            p.textAlign(p.CENTER, p.CENTER);
            p.textFont('Noto Sans TC');
            p.textStyle(p.BOLD);
            p.fill(COL.TIR[0], COL.TIR[1], COL.TIR[2]);
            p.textSize(Sl(view, 18.5, 11));
            p.text('全反射 TOTAL REFLECTION', Sx(view, cx2), Sy(view, cY - 16));

            p.fill(226, 232, 240);
            p.textSize(Sl(view, 13, 8.5));
            p.text(`能量全部反射回入射介質　反射率 ${(reflectance * 100).toFixed(0)}%`, Sx(view, cx2), Sy(view, cY + 18));
            p.pop();
        }
    }

    /** 側視水波剖面圖：波面曲線下方填入半透明深藍寶石／青綠水體漸層。 */
    function drawSideWaveform(p, view, st) {
        const tx = WLD.TANK_X, tw = WLD.TANK_W;
        const wy = WLD.WAVE_Y, wh = WLD.WAVE_H;
        const bX = boundX();
        const midY = wy + wh * 0.56;
        const botY = wy + wh - 4;
        const amp = 22;
        const { totalReflection } = st.refraction;
        const ctx = p.drawingContext;

        p.push();
        // 水槽底框
        p.fill(COL.TANK_BG[0], COL.TANK_BG[1], COL.TANK_BG[2]);
        Sc.strokeOn(p, COL.FRAME, Sl(view, 1.8, 1.1));
        p.rect(Sx(view, tx), Sy(view, wy), Sl(view, tw), Sl(view, wh), Sl(view, 10, 4));

        // 水平靜水面虛線
        if (ctx.setLineDash) ctx.setLineDash([Sl(view, 5, 3), Sl(view, 5, 3)]);
        p.stroke(148, 163, 184, 80);
        p.strokeWeight(Sl(view, 1, 0.7));
        p.line(Sx(view, tx + 8), Sy(view, midY), Sx(view, tx + tw - 8), Sy(view, midY));
        if (ctx.setLineDash) ctx.setLineDash([]);

        // 左側水體剖面填色＋波面高光線
        const k1 = (2 * Math.PI) / (st.lambda1 * WLD.SCALE);
        const deepGrad = ctx.createLinearGradient(0, Sy(view, midY - amp), 0, Sy(view, botY));
        deepGrad.addColorStop(0, st.isDeepToShallow ? 'rgba(56, 152, 224, 0.78)' : 'rgba(56, 198, 224, 0.80)');
        deepGrad.addColorStop(1, st.isDeepToShallow ? 'rgba(8, 34, 68, 0.92)' : 'rgba(14, 78, 102, 0.92)');
        ctx.fillStyle = deepGrad;
        p.noStroke();
        p.beginShape();
        p.vertex(Sx(view, tx + 3), Sy(view, botY));
        for (let x = tx + 3; x <= bX; x += 3) {
            p.vertex(Sx(view, x), Sy(view, midY + amp * Math.sin(k1 * (x - bX) - st.phase)));
        }
        p.vertex(Sx(view, bX), Sy(view, botY));
        p.endShape(p.CLOSE);

        p.noFill();
        Sc.strokeOn(p, COL.INC, Sl(view, 2.4, 1.4));
        p.beginShape();
        for (let x = tx + 3; x <= bX; x += 3) {
            p.vertex(Sx(view, x), Sy(view, midY + amp * Math.sin(k1 * (x - bX) - st.phase)));
        }
        p.endShape();

        // 右側水體剖面（非全反射有波形，全反射呈平靜水位）
        const rightGrad = ctx.createLinearGradient(0, Sy(view, midY - amp), 0, Sy(view, botY));
        rightGrad.addColorStop(0, st.isDeepToShallow ? 'rgba(56, 198, 224, 0.80)' : 'rgba(56, 152, 224, 0.78)');
        rightGrad.addColorStop(1, st.isDeepToShallow ? 'rgba(14, 78, 102, 0.92)' : 'rgba(8, 34, 68, 0.92)');
        p.fill(0);
        ctx.fillStyle = rightGrad;
        p.noStroke();
        p.beginShape();
        p.vertex(Sx(view, bX), Sy(view, botY));
        if (!totalReflection) {
            const k2 = (2 * Math.PI) / (st.lambda2 * WLD.SCALE);
            for (let x = bX; x <= tx + tw - 3; x += 3) {
                p.vertex(Sx(view, x), Sy(view, midY + amp * Math.sin(k2 * (x - bX) - st.phase)));
            }
        } else {
            p.vertex(Sx(view, bX), Sy(view, midY));
            p.vertex(Sx(view, tx + tw - 3), Sy(view, midY));
        }
        p.vertex(Sx(view, tx + tw - 3), Sy(view, botY));
        p.endShape(p.CLOSE);

        if (!totalReflection) {
            const k2 = (2 * Math.PI) / (st.lambda2 * WLD.SCALE);
            p.noFill();
            Sc.strokeOn(p, COL.REF, Sl(view, 2.4, 1.4));
            p.beginShape();
            for (let x = bX; x <= tx + tw - 3; x += 3) {
                p.vertex(Sx(view, x), Sy(view, midY + amp * Math.sin(k2 * (x - bX) - st.phase)));
            }
            p.endShape();
        } else {
            p.stroke(148, 163, 184, 150);
            p.strokeWeight(Sl(view, 1.6, 1));
            p.line(Sx(view, bX), Sy(view, midY), Sx(view, tx + tw - 3), Sy(view, midY));
        }

        // 水下台階分界線
        p.stroke(207, 250, 254, 190);
        p.strokeWeight(Sl(view, 1.8, 1));
        p.line(Sx(view, bX), Sy(view, wy + 4), Sx(view, bX), Sy(view, botY));

        // 波長標註
        p.noStroke();
        p.textFont('IBM Plex Mono');
        p.textStyle(p.BOLD);
        p.textSize(Sl(view, 12, 8.5));
        p.textAlign(p.LEFT, p.TOP);
        p.fill(COL.INC[0], COL.INC[1], COL.INC[2]);
        p.text(`λ₁ = ${st.lambda1.toFixed(2)} m（側視水波剖面）`, Sx(view, tx + 16), Sy(view, wy + 8));

        p.textAlign(p.RIGHT, p.TOP);
        if (totalReflection) {
            p.fill(COL.TIR[0], COL.TIR[1], COL.TIR[2]);
            p.text('無折射波（平靜水面）', Sx(view, tx + tw - 16), Sy(view, wy + 8));
        } else {
            p.fill(COL.REF[0], COL.REF[1], COL.REF[2]);
            p.text(`λ₂ = ${st.lambda2.toFixed(2)} m`, Sx(view, tx + tw - 16), Sy(view, wy + 8));
        }
        p.pop();
    }

    function draw(p, view, t, panel, sol) {
        const st = sol || model(t, panel);
        drawTankHeader(p, view, st);
        paintWater(p, view, st);
        drawWavefrontOverlay(p, view, st);
        drawBoundary(p, view, st);
        drawRays(p, view, st);
        drawAngleArcs(p, view, st);
        drawSideNotes(p, view, st);
        drawSideWaveform(p, view, st);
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
                        key: 'direction',
                        label: '折射方向',
                        def: D.direction,
                        live: true,
                        options: [
                            { v: 'deepToShallow', t: '深 → 淺（偏向法線）' },
                            { v: 'shallowToDeep', t: '淺 → 深（偏離法線）' },
                        ],
                    },
                    {
                        key: 'overlay',
                        label: '幾何標註',
                        def: D.overlay,
                        live: true,
                        options: [
                            { v: 'rays',       t: '射線與法線' },
                            { v: 'wavefronts', t: '射線＋波前輔助線' },
                            { v: 'none',       t: '純水面光影' },
                        ],
                    },
                ],
                sliders: [
                    { key: 'angle',    label: '入射角 $\\theta_1$',       min: LMT.angle.min,    max: LMT.angle.max,    step: LMT.angle.step,    def: D.angle,    unit: '°',   dec: 0 },
                    { key: 'vDeep',    label: '深水波速 $v_{\\text{深}}$', min: LMT.vDeep.min,    max: LMT.vDeep.max,    step: LMT.vDeep.step,    def: D.vDeep,    unit: 'm/s', dec: 1 },
                    { key: 'vShallow', label: '淺水波速 $v_{\\text{淺}}$', min: LMT.vShallow.min, max: LMT.vShallow.max, step: LMT.vShallow.step, def: D.vShallow, unit: 'm/s', dec: 1 },
                    { key: 'f',        label: '頻率 $f$',                  min: LMT.f.min,        max: LMT.f.max,        step: LMT.f.step,        def: D.f,        unit: 'Hz',  dec: 1 },
                ],
            },
            cards: [
                { label: '入射角 θ₁',  id: 'cardTheta1',  unit: '°',   highlight: true },
                { label: '折射角 θ₂',  id: 'cardTheta2',  unit: '°',   highlight: true },
                {
                    label: '反射率 R',
                    id: 'cardReflect',
                    unit: '%',
                    when: (panel) => Wk.state(panel, 0).refraction.totalReflection,
                },
                { label: '入射波速',   id: 'cardVInc',    unit: 'm/s' },
                { label: '折射波速',   id: 'cardVRefr',   unit: 'm/s' },
                { label: '入射波長',   id: 'cardLInc',    unit: 'm' },
                { label: '折射波長',   id: 'cardLRefr',   unit: 'm' },
            ],
            model,
            values,
            titleText,
            onControl(reason, panel) {
                if (reason === 'reset') {
                    panel.set('direction', D.direction);
                    panel.set('overlay', D.overlay);
                    panel.set('angle', D.angle);
                    panel.set('vDeep', D.vDeep);
                    panel.set('vShallow', D.vShallow);
                    panel.set('f', D.f);
                }
            },
            draw,
        });
    }

    return { init };
})();

if (typeof document !== 'undefined') WaveRefractionExperiment.init();
