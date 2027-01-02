/**
 * 🧲 磁場與磁力線
 *
 * 嚴格上下分區版面（零重疊）：
 *   上區 STAGE (y: 28..492)：場源、磁力線／鐵粉、羅盤探針與方向虛線
 *   下區 GRAPH (y: 516..790)：獨立白底圓角卡片內的 |B|–r 曲線圖
 */
(function () {
    'use strict';

    // ======================================================================
    // 邏輯世界（900×900，TITLE_TOP = 824）
    // ======================================================================
    const STAGE = { x0: 36, y0: 28, x1: 864, y1: 492 };
    const CARD = { x: 36, y: 516, w: 828, h: 274 };
    const CX = 450, CY = 260;
    const M_PER_UNIT = 0.20 / 900;
    const CM = u => u * M_PER_UNIT * 100;

    const MAGNET = { kind: 'magnet', x: CX, y: CY, angle: 0, len: 240, p: 180 };
    const LEN_SOL = 320;
    const DEFAULT_PROBE = { x: CX + 225, y: CY - 105 };

    function fmtB(mT) {
        const a = Math.abs(mT);
        if (a === 0) return '0.000';
        if (a < 0.01) return mT.toExponential(2);
        if (a < 1) return mT.toFixed(3);
        return mT.toFixed(2);
    }

    function sourcesFor(panel) {
        const mode = panel.src;
        if (mode === 'wire') {
            return [{ kind: 'wire', x: CX, y: CY, I: panel.I, u: M_PER_UNIT }];
        }
        if (mode === 'solenoid') {
            return [{ kind: 'solenoid', x: CX, y: CY, angle: 0,
                      N: panel.N, I: panel.I, len: LEN_SOL, u: M_PER_UNIT }];
        }
        return [Object.assign({}, MAGNET, { u: M_PER_UNIT })];
    }

    function probeReading(sources, probe) {
        const b = MagneticKit.fieldAt(sources, probe.x, probe.y);
        const mag = Math.hypot(b.bx, b.by);
        let r = Infinity;
        for (const s of sources) r = Math.min(r, Math.hypot(probe.x - s.x, probe.y - s.y));
        return {
            b, mag, r,
            angle: Math.atan2(b.by, b.bx) * 180 / Math.PI,
        };
    }

    function lineCount(panel, sources) {
        return MagneticScene.autoSeeds(sources, { perPole: DENSITY[panel.dens].perPole, radii: DENSITY[panel.dens].radii }).length;
    }

    const DENSITY = {
        sparse: { perPole: 6,  radii: [65, 130, 195] },
        normal: { perPole: 10, radii: [50, 100, 150, 200] },
        dense:  { perPole: 14, radii: [42, 82, 122, 162, 202] },
    };

    const UK = typeof MagneticUpgradeKit !== 'undefined' ? MagneticUpgradeKit.fieldLines : null;
    const MB = typeof MagneticBench !== 'undefined' ? MagneticBench : null;
    const IRON_FILINGS = UK
        ? UK.ironFilingSeedGrid(STAGE.x0 + 18, STAGE.y0 + 18, STAGE.x1 - 18, STAGE.y1 - 18, 28, 15)
        : [];
    const probe = { x: DEFAULT_PROBE.x, y: DEFAULT_PROBE.y };

    let needleAngle = 0, needleVel = 0;
    function stepNeedle(target, dt) {
        let d = target - needleAngle;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        const k = 240, c = 2 * Math.sqrt(k) * 0.75;
        needleVel += (k * d - c * needleVel) * dt;
        needleAngle += needleVel * dt;
    }

    function drawCompass(p, view, x, y, angle, o) {
        const R = (o && o.r) || 24;
        const cx = view.toScreenX(x), cy = view.toScreenY(y);
        const Rpx = view.len(R);

        p.noStroke();
        p.fill(255, 255, 255, 240);
        p.ellipse(cx, cy, Rpx * 2, Rpx * 2);
        MagneticScene.strokeOn(p, MagneticScene.C_DIM, view.len(1.8, 1));
        p.noFill();
        p.ellipse(cx, cy, Rpx * 2, Rpx * 2);

        p.push();
        p.translate(cx, cy);
        p.rotate(angle);
        p.noStroke();
        p.fill(239, 68, 68);
        p.triangle(Rpx * 0.85, 0, -Rpx * 0.12, -Rpx * 0.24, -Rpx * 0.12, Rpx * 0.24);
        p.fill(203, 213, 225);
        p.triangle(-Rpx * 0.85, 0, -Rpx * 0.12, Rpx * 0.24, -Rpx * 0.12, -Rpx * 0.24);
        p.pop();

        p.noStroke();
        p.fill(30, 41, 59);
        p.ellipse(cx, cy, view.len(3.5, 2), view.len(3.5, 2));
    }

    function drawStageFrame(p, view, realistic) {
        const x = view.toScreenX(STAGE.x0), y = view.toScreenY(STAGE.y0);
        const w = view.len(STAGE.x1 - STAGE.x0), h = view.len(STAGE.y1 - STAGE.y0);
        p.noStroke();
        p.fill(realistic ? 248 : 255, realistic ? 250 : 255, realistic ? 252 : 255);
        p.rect(x, y, w, h, view.len(12, 6));
        p.noFill();
        MagneticScene.strokeOn(p, [203, 213, 225], view.len(1.5, 1));
        p.rect(x, y, w, h, view.len(12, 6));
    }

    function drawGraphCard(p, view) {
        const x = view.toScreenX(CARD.x), y = view.toScreenY(CARD.y);
        const w = view.len(CARD.w), h = view.len(CARD.h);
        p.noStroke();
        p.fill(255);
        p.rect(x, y, w, h, view.len(12, 6));
        p.noFill();
        MagneticScene.strokeOn(p, [203, 213, 225], view.len(1.5, 1));
        p.rect(x, y, w, h, view.len(12, 6));
    }

    MagneticScene.run({
        singleToggle: true,
        formula: '\\begin{aligned} B_{\\text{直}} &= \\frac{\\mu_0 I}{2\\pi r} \\\\[2pt] '
               + 'B_{\\text{螺}} &= \\frac{\\mu_0 N I}{\\ell} \\end{aligned}',
        formulaFallback: 'B_直 = μ₀I / (2πr)　　B_螺 = μ₀NI / ℓ',

        controls: {
            selects: [
                { key: 'view', label: '視角風格', def: 'realistic', live: true, options: [
                    { v: 'realistic', t: '實體鐵粉盤' },
                    { v: 'schematic', t: '磁力線示意圖' },
                ] },
                { key: 'src', label: '場源', def: 'magnet', options: [
                    { v: 'magnet',   t: '條形磁鐵' },
                    { v: 'wire',     t: '長直導線（垂直於畫面）' },
                    { v: 'solenoid', t: '螺線管（軸在畫面內）' },
                ] },
                { key: 'dens', label: '磁力線密度', def: 'normal', live: true, options: [
                    { v: 'sparse', t: '疏（看得清楚）' },
                    { v: 'normal', t: '中' },
                    { v: 'dense',  t: '密（課本的樣子）' },
                ] },
            ],
            sliders: [
                { key: 'I', label: '電流 I', def: 5, min: 1, max: 10, step: 0.5, unit: 'A', dec: 1 },
                { key: 'N', label: '螺線管匝數 N', def: 200, min: 50, max: 400, step: 10, unit: '匝', dec: 0 },
            ],
        },

        cards: [
            { label: '探針處磁場 |B|', id: 'cardB', unit: 'mT', highlight: true },
            { label: '到場源中心的距離', id: 'cardR', unit: 'cm', highlight: true },
            { label: '場的方向', id: 'cardAng', unit: '°' },
            { label: '電流 I', id: 'cardI', unit: 'A' },
            { label: '匝數 N', id: 'cardN', unit: '匝' },
            { label: '磁力線條數', id: 'cardLines', unit: '條' },
        ],

        model(t, panel) {
            const sources = sourcesFor(panel);
            return { sources, probe: Object.assign({}, probe) };
        },

        values(t, panel, sol) {
            const { sources, probe: q } = sol;
            const rd = probeReading(sources, q);
            return {
                cardB: fmtB(rd.mag * 1000),
                cardR: CM(rd.r).toFixed(2),
                cardAng: rd.angle.toFixed(0),
                cardI: panel.src === 'magnet' ? '—' : panel.I.toFixed(1),
                cardN: panel.src === 'solenoid' ? panel.N.toFixed(0) : '—',
                cardLines: String(lineCount(panel, sources)),
            };
        },

        titleText(t, panel, sol) {
            const { sources, probe: q } = sol;
            const rd = probeReading(sources, q);
            const where = panel.src === 'wire' ? '長直導線'
                        : panel.src === 'solenoid' ? '螺線管' : '條形磁鐵';
            const extra = panel.src === 'solenoid'
                ? `　管內 B = μ₀NI/ℓ = ${fmtB(MagneticKit.solenoidField(
                      panel.N, panel.I, LEN_SOL * M_PER_UNIT) * 1000)} mT`
                : '';
            return `${where}　探針處 |B| = ${fmtB(rd.mag * 1000)} mT`
                 + `（距中心 ${CM(rd.r).toFixed(2)} cm）${extra}`;
        },

        draw(p, view, t, panel, sol) {
            const m = worldFromMouse(p, view);
            if (m && m.x >= STAGE.x0 && m.x <= STAGE.x1 && m.y >= STAGE.y0 && m.y <= STAGE.y1) {
                probe.x = Math.max(STAGE.x0 + 36, Math.min(STAGE.x1 - 36, m.x));
                probe.y = Math.max(STAGE.y0 + 36, Math.min(STAGE.y1 - 46, m.y));
            } else if (t > 0) {
                const ang = t * 0.85;
                probe.x = CX + Math.cos(ang) * 235;
                probe.y = CY - Math.sin(ang) * 135;
            }
            drawScene(p, view, panel, sol.sources, probe);
        },

        onReset() {
            probe.x = DEFAULT_PROBE.x;
            probe.y = DEFAULT_PROBE.y;
            needleVel = 0;
        },
    });

    if (MB) MB.attachViewToggle({ realistic: '實體鐵粉盤', schematic: '磁力線示意圖' });

    function drawScene(p, view, panel, sources, q) {
        const realistic = panel.view !== 'schematic';
        drawStageFrame(p, view, realistic);

        const diag = MagneticKit.check(sources);
        if (!diag.ok) {
            MagneticScene.worldBadge(p, view, CX, CY,
                                '⚠ ' + diag.errors[0], { size: 18, col: [220, 38, 38] });
            return;
        }

        // 上區：實體模式只畫整齊鐵粉（不疊粗黑線）；示意模式只畫裁切於 STAGE 內的磁力線
        if (realistic && MB) {
            const Bref = panel.src === 'solenoid' ? 0.008 : 0.003;
            MB.drawIronFilings(p, view, sources, IRON_FILINGS, {
                Bref, bounds: STAGE, magnetH: 52, solenoidH: 110,
            });
        } else {
            MagneticScene.drawFieldLines(p, view, sources,
                Object.assign({}, DENSITY[panel.dens], { bounds: STAGE, w: 1.7 }));
        }

        // 場源中心 → 探針方向的淡虛線（對照下方 |B|–r 圖的量測射線）
        MagneticScene.dashed(p, view, CX, CY, q.x, q.y, [100, 116, 139], { w: 1.2 });

        // 場源
        for (const s of sources) {
            if (realistic && MB) {
                if (s.kind === 'magnet') MB.drawRealisticMagnet(p, view, s, { h: 52 });
                else if (s.kind === 'wire') MB.drawRealisticWire(p, view, s, { r: 24 });
                else if (s.kind === 'solenoid') MB.drawRealisticSolenoid(p, view, s, { h: 110 });
            } else {
                MagneticScene.drawSource(p, view, s, { poleLabels: panel.src !== 'magnet' });
            }
        }

        // 羅盤探針與讀數標籤（靠近下緣時自動置於羅盤上方）
        const rd = probeReading(sources, q);
        const target = rd.mag > 1e-14 ? Math.atan2(rd.b.by, rd.b.bx) : needleAngle;
        stepNeedle(target, 1 / 60);
        if (realistic && MB) MB.drawRealisticCompass(p, view, q.x, q.y, needleAngle, { r: 24 });
        else drawCompass(p, view, q.x, q.y, needleAngle, { r: 24 });

        const labelBelow = q.y < STAGE.y1 - 66;
        MagneticScene.worldBadge(p, view, q.x, labelBelow ? q.y + 42 : q.y - 42,
                            `|B| = ${fmtB(rd.mag * 1000)} mT`,
                            { size: 12, col: [30, 64, 175] });

        // 下區：獨立白底卡片內的 |B|–r 圖表（與上區完全分離）
        drawGraphCard(p, view);
        drawBrGraph(p, view, sources, q);
    }

    function poleDist(sources, x, y) {
        let d = Infinity;
        for (const s of sources) {
            if (s.kind === 'wire') {
                d = Math.min(d, Math.hypot(x - s.x, y - s.y));
            } else {
                const pol = MagneticKit.magnetPoles(s);
                d = Math.min(d, Math.hypot(x - pol.n.x, y - pol.n.y),
                                Math.hypot(x - pol.s.x, y - pol.s.y));
            }
        }
        return d;
    }

    function niceMax(maxB, ticks) {
        if (!(maxB > 0)) return 1;
        const raw = maxB / ticks;
        const pow = Math.pow(10, Math.floor(Math.log10(raw)));
        const n = raw / pow;
        const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5
                   : n <= 4 ? 4 : n <= 5 ? 5 : 10) * pow;
        return step * ticks;
    }

    const POLE_FLOOR = 34;
    function drawBrGraph(p, view, sources, probe) {
        const N = 84;
        const r0 = 12, r1 = 410;
        let ux = probe.x - CX, uy = probe.y - CY;
        const um = Math.hypot(ux, uy);
        if (!(um > 1e-6)) { ux = 1; uy = 0; } else { ux /= um; uy /= um; }

        const pts = [];
        let maxB = 0;
        for (let i = 0; i < N; i++) {
            const r = r0 + (r1 - r0) * i / (N - 1);
            const x = CX + ux * r, y = CY + uy * r;
            if (poleDist(sources, x, y) < POLE_FLOOR) continue;
            const m = MagneticKit.fieldMag(sources, x, y) * 1000;
            pts.push({ x: CM(r), y: m });
            maxB = Math.max(maxB, m);
        }
        if (!(maxB > 0)) maxB = 1;
        const yMax = niceMax(maxB, 4);

        const rd = probeReading(sources, probe);
        MagneticScene.drawGraph(p, view, {
            x: 112, y: 574, w: 710, h: 176,
            xMin: 0, xMax: CM(r1), yMin: 0, yMax,
            xTicks: 5, yTicks: 4,
            xLabel: '離中心的距離 r', xUnit: 'cm',
            yLabel: '磁場 |B|', yUnit: 'mT',
            plate: false,
            title: '沿著探針方向的磁場強度 |B|–r',
            series: [{ pts, col: [37, 99, 235], r: 2.4, join: true }],
            marker: { x: CM(rd.r), y: Math.min(rd.mag * 1000, yMax), col: [220, 38, 38] },
        });
    }

    function worldFromMouse(p, view) {
        if (!(p.mouseX > 0) || !(p.mouseY > 0)) return null;
        const r = view.rect;
        if (p.mouseX < r.x || p.mouseX > r.x + r.w) return null;
        if (p.mouseY < r.y || p.mouseY > r.y + r.h) return null;
        return {
            x: (p.mouseX - view.offsetX) / view.scale,
            y: (p.mouseY - view.offsetY) / view.scale,
        };
    }

    if (typeof window !== 'undefined') {
        window.__page = {
            STAGE, MAGNET, LEN_SOL, CX, CY, M_PER_UNIT, DENSITY,
            sourcesFor, probeReading, worldFromMouse,
            setProbe(x, y) { probe.x = x; probe.y = y; },
            getProbe() { return Object.assign({}, probe); },
            probes: { probe },
        };
    }
})();
