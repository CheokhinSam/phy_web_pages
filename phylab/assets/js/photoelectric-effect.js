/**
 * 🔬 光電效應（寬螢幕 1280×760 明亮教科書舞台 ＋ LabScene 骨架）
 *
 * 純物理全部在 `photoelectric-kit.js`，本檔只負責繪圖、動畫與 UI 綁定。
 */
var PhotoelectricEffect = (function () {
    'use strict';

    const Sc = LabScene;
    const Pk = PhotoelectricKit;

    const WORLD_W = 1280;
    const WORLD_H = 760;
    const TITLE_TOP = WORLD_H - 64; // 696

    const COL = {
        INK:     [15, 23, 42],
        MUTED:   [71, 85, 105],
        SUBTLE:  [148, 163, 184],
        BORDER:  [203, 213, 225],
        PANEL:   [248, 250, 252],
        NAVY:    [30, 58, 95],     // Institutional Navy #1E3A5F
        TEAL:    [15, 118, 110],   // 孔雀青 #0F766E
        ACCENT:  [184, 29, 99],    // 近代物理主題色 #B81D63
        ELECTRON:[234, 88, 12],    // 光電子：橘
        CURRENT: [37, 99, 235],    // 正向 / 電流：藍
        RED:     [185, 28, 28],    // 警示 / 截止 / 負極
        GREEN:   [4, 120, 87],     // 通過門檻 / 飽和
        GLASS:   [240, 249, 255],
        GLASS_E: [125, 170, 198],
    };

    const FORMULA = '\\begin{aligned} E &= hf \\\\ K_{\\max} &= hf - \\phi \\\\ eV_s &= K_{\\max} \\end{aligned}';
    const FORMULA_FALLBACK = 'E = hf　|　K_max = hf − φ　|　eV_s = K_max';

    // 幾何常數（世界座標）
    const TUBE = {
        cx: 416, cy: 266, w: 420, h: 196,
        x1: 206, x2: 626, y1: 168, y2: 364,
        cathodeX: 256,
        anodeX: 576,
    };

    const LAMP = { x: 146, y: 120, angle: 0.62 };

    // 粒子狀態（純視覺動畫，物理閾值與電流全部讀 state）
    let currentPanel = null;
    let simTime = 0;
    let lastSimTime = 0;
    let photons = [];
    let electrons = [];
    let photonAccum = 0;
    let rngState = 1337;

    function nextRand() {
        rngState = (rngState * 1664525 + 1013904223) >>> 0;
        return rngState / 4294967296;
    }

    function seedParticles(st) {
        photons = [];
        electrons = [];
        const nPh = Math.max(3, Math.round(st.intensity * 0.7));
        for (let i = 0; i < nPh; i++) {
            const frac = (i + 0.5) / nPh;
            photons.push({
                t: frac,
                offsetY: ((i % 3) - 1) * 18,
                phase: i * 1.4,
            });
        }
        if (st.canEmit) {
            const nEl = Math.max(3, Math.round(st.intensity * 0.6));
            for (let i = 0; i < nEl; i++) {
                const kFrac = 0.25 + 0.75 * ((i + 0.6) / nEl);
                const k0 = kFrac * st.kMax;
                const y0 = TUBE.cy + ((i % 5) - 2) * 20;
                const tr = Pk.electronTurnaroundFrac(k0, st.voltage);
                const p = 0.14 + 0.72 * ((i + 0.35) / nEl);
                electrons.push({
                    xFrac: tr.reachesAnode ? p : p * tr.maxFrac,
                    dir: (i % 3 === 2 && !tr.reachesAnode) ? -1 : 1,
                    y: y0,
                    k0: k0,
                    kFrac: kFrac,
                    vBase: 0.42 + 0.35 * Math.sqrt(Math.max(0.05, kFrac)),
                    done: false,
                });
            }
        }
    }

    function model(t, panel) {
        const st = Pk.state({
            freq: panel.freq,
            intensity: panel.intensity,
            metalKey: panel.metal || 'Na',
            voltage: panel.voltage,
        });
        st.chart = panel.chart || 'iv';
        return st;
    }

    function values(t, panel, sol, st) {
        const s = st || model(t, panel);
        return {
            cardCurrent: s.current.toFixed(1),
            cardVStop:   s.vStop.toFixed(2),
            cardKMax:    s.kMax.toFixed(2),
            cardE:       s.photonEnergy.toFixed(2),
            cardPhi:     s.phi.toFixed(2),
            cardF0:      Math.round(s.f0).toString(),
            cardLambda:  Math.round(s.wavelength).toString(),
        };
    }

    function titleText(t, panel) {
        const st = model(t, panel);
        const band = st.spectrum.band;
        if (!st.canEmit) {
            return `${st.metal.name}｜${band} E = ${st.photonEnergy.toFixed(2)} eV < φ = ${st.phi.toFixed(2)} eV｜低於截止頻率 f_0 = ${Math.round(st.f0)} THz，無光電子逸出`;
        }
        if (st.voltage <= -st.vStop) {
            return `${st.metal.name}｜K_{max} = ${st.kMax.toFixed(2)} eV，V_s = ${st.vStop.toFixed(2)} V｜反壓達遏止，光電流 I = 0 μA`;
        }
        return `${st.metal.name}｜E = ${st.photonEnergy.toFixed(2)} eV，K_{max} = ${st.kMax.toFixed(2)} eV，V_s = ${st.vStop.toFixed(2)} V｜光電流 I = ${st.current.toFixed(1)} μA`;
    }

    function spawnElectron(st) {
        const kFrac = 0.22 + 0.78 * nextRand();
        const k0 = kFrac * st.kMax;
        electrons.push({
            xFrac: 0.01,
            dir: 1,
            y: TUBE.cy + (nextRand() - 0.5) * 96,
            k0: k0,
            kFrac: kFrac,
            vBase: 0.36 + 0.38 * Math.sqrt(Math.max(0.05, kFrac)),
            done: false,
        });
    }

    function onFrame(curSimTime, panel) {
        const t = curSimTime || 0;
        const step = Math.min(0.05, Math.max(0, t - lastSimTime));
        lastSimTime = t;
        simTime = t;
        if (step <= 0) return;

        const st = model(simTime, panel);
        // 光子生成速率正比於光強度
        photonAccum += step * (2.2 + st.intensity * 1.15);
        while (photonAccum >= 1) {
            photonAccum -= 1;
            if (photons.length < 28) {
                photons.push({
                    t: 0,
                    offsetY: (nextRand() - 0.5) * 62,
                    phase: nextRand() * Math.PI * 2,
                });
            }
        }

        // 更新光子
        const pSpeed = 0.95;
        for (let i = photons.length - 1; i >= 0; i--) {
            const ph = photons[i];
            ph.t += step * pSpeed;
            if (ph.t >= 1) {
                if (st.canEmit && electrons.length < 34) {
                    spawnElectron(st);
                }
                photons.splice(i, 1);
            }
        }

        // 更新光電子（依均勻電場中的物理比例決定抵達或折返）
        for (let i = electrons.length - 1; i >= 0; i--) {
            const el = electrons[i];
            const k0 = el.kFrac * st.kMax;
            if (!st.canEmit) {
                electrons.splice(i, 1);
                continue;
            }
            const tr = Pk.electronTurnaroundFrac(k0, st.voltage);
            const acc = st.voltage * 0.22;
            const curSpeed = Math.max(0.18, el.vBase + acc * el.xFrac);
            if (tr.reachesAnode) {
                el.dir = 1;
                el.xFrac += step * curSpeed;
                if (el.xFrac >= 1) electrons.splice(i, 1);
            } else {
                // 減速至 tr.maxFrac 折返
                const rem = Math.max(0.02, tr.maxFrac - el.xFrac);
                const slow = Math.sqrt(Math.max(0.04, rem / Math.max(0.08, tr.maxFrac)));
                if (el.dir >= 0) {
                    el.xFrac += step * el.vBase * slow;
                    if (el.xFrac >= tr.maxFrac) {
                        el.xFrac = tr.maxFrac;
                        el.dir = -1;
                    }
                } else {
                    el.xFrac -= step * el.vBase * (0.28 + 0.72 * slow);
                    if (el.xFrac <= 0) electrons.splice(i, 1);
                }
            }
        }
    }

    function onControl(reason, panel) {
        currentPanel = panel;
        const st = model(simTime, panel);
        if (reason === 'select' || reason === 'param') {
            if (!st.canEmit) electrons = [];
            else if (electrons.length === 0) seedParticles(st);
        }
    }

    function onReset(reason) {
        simTime = 0;
        lastSimTime = 0;
        photonAccum = 0;
        rngState = 1337;
        if (reason === 'reset' && currentPanel) {
            const L = Pk.LIMITS;
            currentPanel.set('metal', 'Na');
            currentPanel.set('chart', 'iv');
            currentPanel.set('freq', L.freq.def);
            currentPanel.set('intensity', L.intensity.def);
            currentPanel.set('voltage', L.voltage.def);
            const metalSel = document.getElementById('metalSelect');
            if (metalSel) metalSel.value = 'Na';
            const chartSel = document.getElementById('chartSelect');
            if (chartSel) chartSel.value = 'iv';
        }
        const st = currentPanel
            ? model(0, currentPanel)
            : Pk.state({ freq: Pk.LIMITS.freq.def, intensity: Pk.LIMITS.intensity.def, metalKey: 'Na', voltage: Pk.LIMITS.voltage.def });
        seedParticles(st);
    }

    // ======================================================================
    // 繪圖輔助
    // ======================================================================
    function sx(view, x) { return view.toScreenX(x); }
    function sy(view, y) { return view.toScreenY(y); }
    function L(view, n) { return view.len(n, 0); }

    function drawCardFrame(p, view, x, y, w, h, title) {
        p.push();
        p.fill(255);
        p.stroke(COL.BORDER[0], COL.BORDER[1], COL.BORDER[2]);
        p.strokeWeight(L(view, 1.4, 1));
        p.rect(sx(view, x), sy(view, y), L(view, w), L(view, h), L(view, 6, 3));
        if (title) {
            p.noStroke();
            p.fill(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
            p.textFont('Noto Sans TC');
            p.textStyle(p.BOLD);
            p.textSize(L(view, 15, 9));
            p.textAlign(p.LEFT, p.TOP);
            p.text(title, sx(view, x + 16), sy(view, y + 12));
        }
        p.pop();
    }

    function drawArrow(p, view, x1, y1, x2, y2, col, weight, head) {
        const px1 = sx(view, x1), py1 = sy(view, y1);
        const px2 = sx(view, x2), py2 = sy(view, y2);
        const ang = Math.atan2(py2 - py1, px2 - px1);
        const hl = L(view, head || 9, 5);
        p.push();
        p.stroke(col[0], col[1], col[2]);
        p.strokeWeight(L(view, weight || 2, 1.2));
        p.line(px1, py1, px2, py2);
        p.fill(col[0], col[1], col[2]);
        p.noStroke();
        p.triangle(
            px2, py2,
            px2 - hl * Math.cos(ang - 0.42), py2 - hl * Math.sin(ang - 0.42),
            px2 - hl * Math.cos(ang + 0.42), py2 - hl * Math.sin(ang + 0.42)
        );
        p.pop();
    }

    function drawPhototubeStage(p, view, st) {
        drawCardFrame(p, view, 28, 24, 720, 548, '光電管實驗裝置（真空石英管 · 外接可調直流電源）');

        const spec = st.spectrum.rgb;
        const beamAlpha = 26 + st.intensity * 10;

        // 1. 光束（從燈口斜照至陰極 K 表面）
        p.push();
        const lExitX = 178, lExitY = 148;
        p.noStroke();
        p.fill(spec[0], spec[1], spec[2], beamAlpha);
        p.beginShape();
        p.vertex(sx(view, lExitX - 10), sy(view, lExitY + 12));
        p.vertex(sx(view, lExitX + 12), sy(view, lExitY - 12));
        p.vertex(sx(view, TUBE.cathodeX + 4), sy(view, TUBE.cy - 54));
        p.vertex(sx(view, TUBE.cathodeX + 4), sy(view, TUBE.cy + 58));
        p.endShape(p.CLOSE);
        p.pop();

        // 2. 光源燈箱
        p.push();
        p.translate(sx(view, LAMP.x), sy(view, LAMP.y));
        p.rotate(LAMP.angle);
        p.fill(30, 41, 59);
        p.stroke(15, 23, 42);
        p.strokeWeight(L(view, 1.8, 1));
        p.rect(L(view, -48), L(view, -22), L(view, 76), L(view, 44), L(view, 6, 3));
        // 燈口光圈
        p.fill(spec[0], spec[1], spec[2]);
        p.noStroke();
        p.rect(L(view, 24), L(view, -16), L(view, 12), L(view, 32), L(view, 3, 2));
        // 裝飾散熱片
        p.stroke(71, 85, 105);
        p.strokeWeight(L(view, 1.5, 1));
        for (let k = -36; k <= -18; k += 6) {
            p.line(L(view, k), L(view, -16), L(view, k), L(view, 16));
        }
        p.pop();

        // 光源標籤膠囊
        p.push();
        const tagText = `${st.spectrum.band}  f = ${Math.round(st.freq)} THz (${Math.round(st.wavelength)} nm)`;
        p.fill(255, 255, 255, 235);
        p.stroke(spec[0], spec[1], spec[2]);
        p.strokeWeight(L(view, 1.6, 1));
        p.rect(sx(view, 212), sy(view, 72), L(view, 276), L(view, 32), L(view, 16, 8));
        p.noStroke();
        p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(L(view, 13, 8.5));
        p.textAlign(p.CENTER, p.CENTER);
        p.text(tagText, sx(view, 350), sy(view, 88));
        p.pop();

        // 3. 真空石英光電管外殼
        p.push();
        p.fill(COL.GLASS[0], COL.GLASS[1], COL.GLASS[2], 190);
        p.stroke(COL.GLASS_E[0], COL.GLASS_E[1], COL.GLASS_E[2]);
        p.strokeWeight(L(view, 3, 1.8));
        p.rect(sx(view, TUBE.x1), sy(view, TUBE.y1), L(view, TUBE.w), L(view, TUBE.h), L(view, 86, 36));
        // 上緣高光反光線
        p.noFill();
        p.stroke(255, 255, 255, 220);
        p.strokeWeight(L(view, 3, 1.5));
        p.line(sx(view, TUBE.x1 + 78), sy(view, TUBE.y1 + 14), sx(view, TUBE.x2 - 78), sy(view, TUBE.y1 + 14));
        // 內壁淡淡「真空」浮字
        p.noStroke();
        p.fill(148, 163, 184, 150);
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(L(view, 12, 8));
        p.textAlign(p.CENTER, p.CENTER);
        p.text('真 空', sx(view, TUBE.cx), sy(view, TUBE.y2 - 20));
        p.pop();

        // 4. 管內電場箭頭指示
        if (Math.abs(st.voltage) >= 0.1) {
            const isAccel = st.voltage > 0;
            const eCol = isAccel ? [29, 78, 216, 140] : [185, 28, 28, 140];
            p.push();
            p.noStroke();
            p.fill(eCol[0], eCol[1], eCol[2]);
            p.textFont('Noto Sans TC');
            p.textStyle(p.BOLD);
            p.textSize(L(view, 12, 8));
            p.textAlign(p.CENTER, p.BOTTOM);
            p.text(
                isAccel ? '電場方向 ←（電子向右加速）' : '電場方向 →（電子向右減速）',
                sx(view, TUBE.cx),
                sy(view, TUBE.y1 + 36)
            );
            p.pop();
            const rowYs = [TUBE.y1 + 48, TUBE.y2 - 42];
            for (const ry of rowYs) {
                for (let ax = 310; ax <= 520; ax += 92) {
                    if (isAccel) {
                        drawArrow(p, view, ax + 34, ry, ax - 18, ry, [37, 99, 235], 1.5, 6);
                    } else {
                        drawArrow(p, view, ax - 18, ry, ax + 34, ry, [185, 28, 28], 1.5, 6);
                    }
                }
            }
        }

        // 5. 光子波包動畫
        for (const ph of photons) {
            const endY = TUBE.cy + ph.offsetY;
            const px = 178 + (TUBE.cathodeX - 178) * ph.t;
            const py = 148 + (endY - 148) * ph.t;
            p.push();
            p.fill(spec[0], spec[1], spec[2], 235);
            p.stroke(255, 255, 255, 220);
            p.strokeWeight(L(view, 1.4, 0.8));
            p.ellipse(sx(view, px), sy(view, py), L(view, 11, 6), L(view, 11, 6));
            // 小光暈
            p.noStroke();
            p.fill(spec[0], spec[1], spec[2], 55);
            p.ellipse(sx(view, px), sy(view, py), L(view, 22, 11), L(view, 22, 11));
            p.pop();
        }

        // 6. 陰極 K（彎曲金屬板）與陽極 A
        p.push();
        const mc = st.metal.plateCol;
        const mh = st.metal.plateHi;
        // 陰極 K
        p.fill(mc[0], mc[1], mc[2]);
        p.stroke(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.strokeWeight(L(view, 2, 1.2));
        p.rect(sx(view, TUBE.cathodeX - 14), sy(view, TUBE.cy - 66), L(view, 16), L(view, 132), L(view, 6, 3));
        p.fill(mh[0], mh[1], mh[2]);
        p.noStroke();
        p.rect(sx(view, TUBE.cathodeX - 11), sy(view, TUBE.cy - 62), L(view, 5), L(view, 124), L(view, 2, 1));
        // 陽極 A
        const aCol = st.voltage > 0.05 ? COL.CURRENT : st.voltage < -0.05 ? COL.RED : COL.MUTED;
        p.fill(203, 213, 225);
        p.stroke(aCol[0], aCol[1], aCol[2]);
        p.strokeWeight(L(view, 2.5, 1.5));
        p.rect(sx(view, TUBE.anodeX), sy(view, TUBE.cy - 60), L(view, 14), L(view, 120), L(view, 4, 2));

        // 電極標籤
        p.noStroke();
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(L(view, 13, 8.5));
        p.textAlign(p.CENTER, p.BOTTOM);
        p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.text(`陰極 K (${st.metal.symbol})`, sx(view, TUBE.cathodeX - 6), sy(view, TUBE.cy - 74));
        p.fill(aCol[0], aCol[1], aCol[2]);
        const polTxt = st.voltage > 0.05 ? ' +' : st.voltage < -0.05 ? ' −' : '';
        p.text(`陽極 A${polTxt}`, sx(view, TUBE.anodeX + 7), sy(view, TUBE.cy - 68));
        p.pop();

        // 7. 光電子動畫
        for (const el of electrons) {
            const ex = (TUBE.cathodeX + 8) + (TUBE.anodeX - TUBE.cathodeX - 16) * el.xFrac;
            const ey = el.y;
            p.push();
            // 淡淡拖尾
            p.stroke(COL.ELECTRON[0], COL.ELECTRON[1], COL.ELECTRON[2], 95);
            p.strokeWeight(L(view, 2.2, 1.2));
            p.line(sx(view, ex - el.dir * 14), sy(view, ey), sx(view, ex), sy(view, ey));
            // 電子圓球
            p.fill(COL.ELECTRON[0], COL.ELECTRON[1], COL.ELECTRON[2]);
            p.stroke(255);
            p.strokeWeight(L(view, 1.4, 0.8));
            p.ellipse(sx(view, ex), sy(view, ey), L(view, 13, 7), L(view, 13, 7));
            p.noStroke();
            p.fill(255);
            p.textSize(L(view, 10, 6.5));
            p.textStyle(p.BOLD);
            p.textAlign(p.CENTER, p.CENTER);
            p.text('−', sx(view, ex), sy(view, ey - 0.5));
            p.pop();
        }

        // 8. 臨界狀態提示膠囊
        if (!st.canEmit || st.voltage <= -st.vStop) {
            const msg = !st.canEmit
                ? 'hf < φ：低於截止頻率，無光電子逸出'
                : '|V| ≥ V_s：全數光電子被遏止折返（I = 0）';
            p.push();
            p.fill(254, 242, 242, 244);
            p.stroke(COL.RED[0], COL.RED[1], COL.RED[2]);
            p.strokeWeight(L(view, 1.6, 1));
            p.rect(sx(view, TUBE.cx - 168), sy(view, TUBE.cy - 18), L(view, 336), L(view, 36), L(view, 18, 9));
            p.noStroke();
            p.fill(COL.RED[0], COL.RED[1], COL.RED[2]);
            p.textFont('Noto Sans TC');
            p.textStyle(p.BOLD);
            p.textSize(L(view, 13.5, 8.5));
            p.textAlign(p.CENTER, p.CENTER);
            p.text(msg, sx(view, TUBE.cx), sy(view, TUBE.cy));
            p.pop();
        }

        // 9. 外部導線與儀表（微安培計 ＋ 雙向可調直流電源）
        drawExternalCircuit(p, view, st);
    }

    function drawExternalCircuit(p, view, st) {
        const kPinX = TUBE.cathodeX - 6;
        const aPinX = TUBE.anodeX + 7;
        const pinY = TUBE.cy + 66;
        const botY = 486;
        const leftWireX = 148;
        const rightWireX = 668;

        // 導線（陰極 K → 左 → 微安培計 → 直流電源 → 右 → 陽極 A）
        const kCol = st.voltage >= 0 ? [30, 41, 59] : COL.RED;
        const aCol = st.voltage >= 0 ? COL.CURRENT : [30, 41, 59];

        p.push();
        p.noFill();
        p.strokeWeight(L(view, 3.2, 2));
        // 左側導線
        p.stroke(kCol[0], kCol[1], kCol[2]);
        p.beginShape();
        p.vertex(sx(view, kPinX), sy(view, pinY));
        p.vertex(sx(view, kPinX), sy(view, 404));
        p.vertex(sx(view, leftWireX), sy(view, 404));
        p.vertex(sx(view, leftWireX), sy(view, botY));
        p.vertex(sx(view, 224), sy(view, botY));
        p.endShape();

        // 中間導線
        p.stroke(30, 41, 59);
        p.line(sx(view, 336), sy(view, botY), sx(view, 444), sy(view, botY));

        // 右側導線
        p.stroke(aCol[0], aCol[1], aCol[2]);
        p.beginShape();
        p.vertex(sx(view, 608), sy(view, botY));
        p.vertex(sx(view, rightWireX), sy(view, botY));
        p.vertex(sx(view, rightWireX), sy(view, 404));
        p.vertex(sx(view, aPinX), sy(view, 404));
        p.vertex(sx(view, aPinX), sy(view, pinY - 6));
        p.endShape();
        p.pop();

        // 微安培計 (μA)
        const ax = 280, ay = botY;
        p.push();
        p.fill(255);
        p.stroke(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.strokeWeight(L(view, 2.6, 1.5));
        p.ellipse(sx(view, ax), sy(view, ay), L(view, 112, 56), L(view, 112, 56));
        // 刻度弧
        p.noFill();
        p.stroke(COL.SUBTLE[0], COL.SUBTLE[1], COL.SUBTLE[2]);
        p.strokeWeight(L(view, 1.5, 1));
        p.arc(sx(view, ax), sy(view, ay + 14), L(view, 74), L(view, 74), -Math.PI * 0.85, -Math.PI * 0.15);
        // 指針（0..100 μA）
        const frac = Math.max(0, Math.min(1, st.current / 100));
        const ang = -Math.PI * 0.85 + frac * (Math.PI * 0.70);
        const nr = 36;
        p.stroke(COL.RED[0], COL.RED[1], COL.RED[2]);
        p.strokeWeight(L(view, 2.4, 1.4));
        p.line(sx(view, ax), sy(view, ay + 14), sx(view, ax + Math.cos(ang) * nr), sy(view, ay + 14 + Math.sin(ang) * nr));
        p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.noStroke();
        p.ellipse(sx(view, ax), sy(view, ay + 14), L(view, 8, 4), L(view, 8, 4));
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(L(view, 12, 8));
        p.textAlign(p.CENTER, p.CENTER);
        p.fill(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.text('μA', sx(view, ax), sy(view, ay - 36));
        p.textSize(L(view, 13, 8.5));
        p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.text(`${st.current.toFixed(1)} μA`, sx(view, ax), sy(view, ay + 34));
        p.pop();

        // 雙向可調直流電源
        const px = 444, py = 444, pw = 164, ph = 84;
        p.push();
        p.fill(COL.PANEL[0], COL.PANEL[1], COL.PANEL[2]);
        p.stroke(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.strokeWeight(L(view, 2.2, 1.4));
        p.rect(sx(view, px), sy(view, py), L(view, pw), L(view, ph), L(view, 8, 4));

        p.noStroke();
        p.fill(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(L(view, 12, 8));
        p.textAlign(p.CENTER, p.TOP);
        p.text('雙向可調電源 V_AK', sx(view, px + pw / 2), sy(view, py + 8));

        const vCol = st.voltage > 0.05 ? COL.CURRENT : st.voltage < -0.05 ? COL.RED : COL.MUTED;
        p.fill(vCol[0], vCol[1], vCol[2]);
        p.textFont('IBM Plex Mono');
        p.textSize(L(view, 22, 13));
        p.textAlign(p.CENTER, p.CENTER);
        const sign = st.voltage > 0 ? '+' : '';
        p.text(`${sign}${st.voltage.toFixed(1)} V`, sx(view, px + pw / 2), sy(view, py + 44));

        p.textFont('Noto Sans TC');
        p.textSize(L(view, 11.5, 7.5));
        p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
        p.text(
            st.voltage > 0.05 ? '正向加速' : st.voltage < -0.05 ? '逆向減速' : '零偏壓',
            sx(view, px + pw / 2),
            sy(view, py + 68)
        );
        p.pop();
    }

    function drawSpectrumBar(p, view, st) {
        drawCardFrame(p, view, 28, 588, 720, 84, '');
        const bx = 56, by = 618, bw = 664, bh = 22;
        const fMin = Pk.LIMITS.freq.min;
        const fMax = Pk.LIMITS.freq.max;
        const xOf = (f) => bx + ((f - fMin) / (fMax - fMin)) * bw;

        // 分段畫出連續電磁光譜帶
        const segs = 130;
        p.push();
        p.noStroke();
        for (let i = 0; i < segs; i++) {
            const f1 = fMin + (fMax - fMin) * (i / segs);
            const f2 = fMin + (fMax - fMin) * ((i + 1) / segs);
            const col = Pk.freqToSpectrum((f1 + f2) / 2).rgb;
            p.fill(col[0], col[1], col[2]);
            p.rect(sx(view, xOf(f1)), sy(view, by), L(view, xOf(f2) - xOf(f1) + 0.6), L(view, bh));
        }
        p.noFill();
        p.stroke(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.strokeWeight(L(view, 1.4, 1));
        p.rect(sx(view, bx), sy(view, by), L(view, bw), L(view, bh));

        // 區間文字
        p.noStroke();
        p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
        p.textFont('Noto Sans TC');
        p.textStyle(p.NORMAL);
        p.textSize(L(view, 11, 7.5));
        p.textAlign(p.CENTER, p.TOP);
        p.text('紅外', sx(view, (xOf(300) + xOf(400)) / 2), sy(view, by + bh + 6));
        p.text('可見光', sx(view, (xOf(400) + xOf(750)) / 2), sy(view, by + bh + 6));
        p.text('紫外 (UV)', sx(view, (xOf(750) + xOf(1600)) / 2), sy(view, by + bh + 6));

        // 截止頻率 f0 標記（紅色垂直線）
        const fx0 = xOf(st.f0);
        const ctx = p.drawingContext;
        p.stroke(COL.RED[0], COL.RED[1], COL.RED[2]);
        p.strokeWeight(L(view, 2.2, 1.4));
        if (ctx.setLineDash) ctx.setLineDash([L(view, 5, 3), L(view, 3, 2)]);
        p.line(sx(view, fx0), sy(view, by - 7), sx(view, fx0), sy(view, by + bh + 2));
        if (ctx.setLineDash) ctx.setLineDash([]);
        p.noStroke();
        p.fill(COL.RED[0], COL.RED[1], COL.RED[2]);
        p.textStyle(p.BOLD);
        p.textSize(L(view, 11.5, 7.5));
        p.textAlign(p.CENTER, p.BOTTOM);
        p.text(`截止 f₀=${Math.round(st.f0)}`, sx(view, Math.max(bx + 42, Math.min(bx + bw - 42, fx0))), sy(view, by - 9));

        // 當前頻率 f 標記（深色倒三角）
        const fx = xOf(st.freq);
        p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.triangle(
            sx(view, fx), sy(view, by + 1),
            sx(view, fx - 7), sy(view, by - 11),
            sx(view, fx + 7), sy(view, by - 11)
        );
        p.pop();
    }

    function drawGraphPanel(p, view, st) {
        const isKF = st.chart === 'kf';
        drawCardFrame(
            p, view, 772, 24, 480, 438,
            isKF ? '最大初動能 – 頻率圖（K_max – f）' : '伏安特性曲線（I – V）'
        );

        if (!isKF) {
            const pts = Pk.ivCurve({
                freq: st.freq,
                intensity: st.intensity,
                metalKey: st.metalKey,
                steps: 90,
            });
            const lines = [];
            if (st.canEmit) {
                lines.push({
                    from: { x: -5, y: st.iSat },
                    to: { x: 5, y: st.iSat },
                    col: [100, 116, 139],
                    dash: true,
                    label: `I_sat=${Math.round(st.iSat)}μA`,
                });
                if (-st.vStop >= -5 && -st.vStop <= 5) {
                    lines.push({
                        from: { x: -st.vStop, y: 0 },
                        to: { x: -st.vStop, y: 110 },
                        col: COL.RED,
                        dash: true,
                    });
                }
            }
            Sc.drawGraph(p, view, {
                x: 846, y: 92, w: 374, h: 300,
                xMin: -5, xMax: 5, yMin: 0, yMax: 110,
                xTicks: 5, yTicks: 5,
                xLabel: '電壓 V', xUnit: 'V',
                yLabel: '光電流 I', yUnit: 'μA',
                lines: lines,
                series: [{ pts: pts, col: st.canEmit ? COL.CURRENT : COL.SUBTLE, r: 0, join: true }],
                marker: { x: st.voltage, y: st.current, col: COL.ACCENT },
            });
            // 在橫軸下方提示 -V_s
            if (st.canEmit && -st.vStop >= -5 && -st.vStop <= 5) {
                const mx = 846 + ((-st.vStop + 5) / 10) * 374;
                p.push();
                p.noStroke();
                p.fill(COL.RED[0], COL.RED[1], COL.RED[2]);
                p.textFont('Noto Sans TC');
                p.textStyle(p.BOLD);
                p.textSize(L(view, 11.5, 7.5));
                p.textAlign(p.CENTER, p.BOTTOM);
                p.text(`−V_s = −${st.vStop.toFixed(2)} V`, sx(view, Math.max(894, Math.min(1172, mx))), sy(view, 86));
                p.pop();
            }
        } else {
            const series = [];
            for (const mk of Pk.METAL_ORDER) {
                const active = mk === st.metalKey;
                series.push({
                    pts: Pk.kMaxCurve({ metalKey: mk, steps: 65 }),
                    col: active ? COL.ACCENT : [203, 213, 225],
                    r: 0,
                    join: true,
                });
            }
            // 把當前金屬放在最後一層畫在最上面
            series.sort((a, b) => (a.col === COL.ACCENT ? 1 : b.col === COL.ACCENT ? -1 : 0));

            Sc.drawGraph(p, view, {
                x: 846, y: 92, w: 374, h: 300,
                xMin: 300, xMax: 1600, yMin: 0, yMax: 5.0,
                xTicks: 5, yTicks: 5,
                xLabel: '頻率 f', xUnit: 'THz',
                yLabel: 'K_max', yUnit: 'eV',
                series: series,
                marker: { x: st.freq, y: st.kMax, col: COL.ACCENT },
            });
            p.push();
            p.noStroke();
            p.fill(COL.MUTED[0], COL.MUTED[1], COL.MUTED[2]);
            p.textFont('Noto Sans TC');
            p.textStyle(p.NORMAL);
            p.textSize(L(view, 11.5, 7.5));
            p.textAlign(p.RIGHT, p.BOTTOM);
            p.text('灰線：其他金屬（相同斜率 h）', sx(view, 1220), sy(view, 86));
            p.pop();
        }
    }

    function drawEnergyCard(p, view, st) {
        drawCardFrame(p, view, 772, 478, 480, 194, '能量分配：hf = φ + K_max（單位：eV）');
        const bx = 804, bw = 416, bh = 30;
        const eMax = 7.0;
        const wOf = (ev) => Math.max(0, Math.min(bw, (ev / eMax) * bw));

        p.push();
        // 第一條：光子能量 E = hf
        const y1 = 528;
        p.noStroke();
        p.fill(COL.PANEL[0], COL.PANEL[1], COL.PANEL[2]);
        p.rect(sx(view, bx), sy(view, y1), L(view, bw), L(view, bh), L(view, 4, 2));
        const spec = st.spectrum.rgb;
        p.fill(spec[0], spec[1], spec[2]);
        p.rect(sx(view, bx), sy(view, y1), L(view, wOf(st.photonEnergy)), L(view, bh), L(view, 4, 2));
        p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.textFont('Noto Sans TC');
        p.textStyle(p.BOLD);
        p.textSize(L(view, 12.5, 8));
        p.textAlign(p.LEFT, p.BOTTOM);
        p.text(`入射光子能量 E = hf = ${st.photonEnergy.toFixed(2)} eV`, sx(view, bx), sy(view, y1 - 5));

        // 第二條：功函數 φ + 最大初動能 K_max
        const y2 = 596;
        p.fill(COL.PANEL[0], COL.PANEL[1], COL.PANEL[2]);
        p.rect(sx(view, bx), sy(view, y2), L(view, bw), L(view, bh), L(view, 4, 2));
        const wPhi = wOf(st.phi);
        p.fill(COL.NAVY[0], COL.NAVY[1], COL.NAVY[2]);
        p.rect(sx(view, bx), sy(view, y2), L(view, wPhi), L(view, bh), L(view, 4, 2));
        if (st.canEmit) {
            const wK = Math.min(bw - wPhi, wOf(st.kMax));
            p.fill(COL.TEAL[0], COL.TEAL[1], COL.TEAL[2]);
            p.rect(sx(view, bx + wPhi), sy(view, y2), L(view, wK), L(view, bh), L(view, 4, 2));
        }

        p.fill(COL.INK[0], COL.INK[1], COL.INK[2]);
        p.textAlign(p.LEFT, p.BOTTOM);
        const cap2 = st.canEmit
            ? `功函數 φ = ${st.phi.toFixed(2)} eV ＋ 最大初動能 K_max = ${st.kMax.toFixed(2)} eV`
            : `功函數門檻 φ = ${st.phi.toFixed(2)} eV（還差 ${(st.phi - st.photonEnergy).toFixed(2)} eV）`;
        p.text(cap2, sx(view, bx), sy(view, y2 - 5));

        // 刻度尺標籤
        p.fill(COL.SUBTLE[0], COL.SUBTLE[1], COL.SUBTLE[2]);
        p.textStyle(p.NORMAL);
        p.textSize(L(view, 10.5, 7));
        p.textAlign(p.CENTER, p.TOP);
        for (let ev = 0; ev <= 7; ev++) {
            const tx = bx + wOf(ev);
            p.text(`${ev}`, sx(view, tx), sy(view, y2 + bh + 6));
        }
        p.pop();
    }

    // ======================================================================
    // 組裝 LabScene
    // ======================================================================
    const LMT = Pk.LIMITS;

    Sc.run({
        worldW: WORLD_W,
        worldH: WORLD_H,
        titleTop: TITLE_TOP,
        formula: FORMULA,
        formulaFallback: FORMULA_FALLBACK,
        singleToggle: true,
        titleScale: 1.0,

        controls: {
            selects: [
                {
                    key: 'metal', label: '金屬靶材', def: 'Na',
                    options: Pk.METAL_ORDER.map(k => ({ v: k, t: `${Pk.METALS[k].name}  φ=${Pk.METALS[k].phi.toFixed(2)} eV` })),
                },
                {
                    key: 'chart', label: '右側圖表', def: 'iv',
                    options: [
                        { v: 'iv', t: 'I–V 伏安特性曲線' },
                        { v: 'kf', t: 'K_max–f 能量頻率圖' },
                    ],
                },
            ],
            sliders: [
                { key: 'freq',      label: '入射光頻率 $f$', unit: 'THz', min: LMT.freq.min,      max: LMT.freq.max,      step: LMT.freq.step,      def: LMT.freq.def },
                { key: 'intensity', label: '光強度 $I_{\\text{光}}$', unit: '', min: LMT.intensity.min, max: LMT.intensity.max, step: LMT.intensity.step, def: LMT.intensity.def },
                { key: 'voltage',   label: '陽極電壓 $V$',   unit: 'V',   min: LMT.voltage.min,   max: LMT.voltage.max,   step: LMT.voltage.step,   def: LMT.voltage.def },
            ],
        },

        cards: [
            { label: '光電流 $I$',           id: 'cardCurrent', unit: 'μA', highlight: true },
            { label: '遏止電壓 $V_s$',       id: 'cardVStop',   unit: 'V',  highlight: true },
            { label: '最大初動能 $K_{\\max}$', id: 'cardKMax',  unit: 'eV' },
            { label: '光子能量 $E$',         id: 'cardE',       unit: 'eV' },
            { label: '功函數 $\\phi$',       id: 'cardPhi',     unit: 'eV' },
            { label: '截止頻率 $f_0$',       id: 'cardF0',      unit: 'THz' },
            { label: '光波長 $\\lambda$',    id: 'cardLambda',  unit: 'nm' },
        ],

        model,
        values,
        titleText,
        onControl,
        onReset,
        onFrame,

        draw(p, view, t, panel, sol, st) {
            currentPanel = panel;
            if (photons.length === 0) seedParticles(st);
            drawPhototubeStage(p, view, st);
            drawSpectrumBar(p, view, st);
            drawGraphPanel(p, view, st);
            drawEnergyCard(p, view, st);
        },
    });

    if (typeof window !== 'undefined') {
        window.__page = { WORLD_W, WORLD_H, TITLE_TOP, model, values, titleText, onFrame, onControl, onReset };
    }

    return { WORLD_W, WORLD_H, model, values, titleText };
})();
