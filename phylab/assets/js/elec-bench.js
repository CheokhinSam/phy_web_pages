/**
 * ⚡ ElecBench — 電場與電路雙視角共用繪圖與 UI 工具（無 p5 生命週期）
 *
 * 依人教版標準教材符號與接線規範：
 *   1. attachViewToggle(labels)：控制欄雙鈕＋舞台左上浮動膠囊（掛接 #viewSelect，live 不重設）
 *   2. drawStageFrame / drawGraphCard：嚴格上下分區容器
 *   3. 實體元件：橫向可調直流電源（左 + 右 −）、人教版 3 接線柱指針 A/V 表、
 *      色碼電阻、發光鎢絲燈泡、LED、NTC 熱敏電阻
 *   4. 人教版標準電路符號（GB/T 4728）：水平直流電源（左長細 + 右短粗 −）、
 *      標準圓圈 A/V 表（正進負出）、長方形電阻、燈泡 ×、LED、長方形 NTC、接點黑點
 *   5. 導線與電流／電子流動畫（running = false 時靜止，I < 1e-4 時不畫粒子）
 *
 * 注意：原生 2D context 繪圖一律包在 ctx.save()/ctx.restore() 內，
 * 不與 p5 的 fill/stroke 快取交叉呼叫。
 */
var ElecBench = (function () {
    'use strict';

    let styled = false;
    function injectStyles() {
        if (styled || typeof document === 'undefined' || !document.head) return;
        styled = true;
        const s = document.createElement('style');
        s.textContent = `
          .eb-seg {
            display: grid; grid-template-columns: 1fr 1fr; gap: 3px;
            padding: 3px; border-radius: 6px;
            background: #eef2f6; border: 1px solid #cbd5e1;
          }
          .eb-seg button {
            appearance: none; cursor: pointer; border: 0; background: transparent;
            color: #475569; padding: 6px 6px; border-radius: 4px;
            font-family: inherit; font-weight: 700; font-size: 0.78rem;
            transition: background 0.14s ease, color 0.14s ease;
            white-space: nowrap;
          }
          .eb-seg button:hover { color: #0f172a; background: rgba(255,255,255,0.65); }
          .eb-seg button.is-on { background: #1d4ed8; color: #fff; box-shadow: 0 1px 2px rgba(15,23,42,0.16); }
          .eb-float-bar {
            position: absolute; top: 10px; left: 10px; z-index: 6;
            display: inline-flex; align-items: center; gap: 4px;
            padding: 3px; border-radius: 999px;
            background: rgba(255,255,255,0.94);
            border: 1px solid rgba(15,23,42,0.14);
            box-shadow: 0 4px 12px rgba(15,23,42,0.08);
            backdrop-filter: blur(6px);
          }
          .eb-float-bar button {
            appearance: none; cursor: pointer; border: 0; background: transparent;
            color: #475569; padding: 4px 11px; border-radius: 999px;
            font-family: "Noto Sans TC", Inter, sans-serif; font-weight: 700; font-size: 11.5px;
            transition: background 0.14s ease, color 0.14s ease;
            white-space: nowrap;
          }
          .eb-float-bar button.is-on { background: #1d4ed8; color: #fff; }
          .eb-float-bar button[data-view="schematic"].is-on { background: #1e3a5f; color: #fff; }
          body.lab-shell-body .ls-formula-box .katex { font-size: 0.88em !important; }
          body.lab-shell-body .ls-formula-box .katex-display { margin: 0.25em 0 !important; }
          @media (max-width: 640px) {
            .eb-float-bar { top: 6px; left: 6px; padding: 2px; gap: 2px; }
            .eb-float-bar button { padding: 3px 8px; font-size: 10.5px; }
          }
        `;
        document.head.appendChild(s);
    }

    function attachViewToggle(labels) {
        if (typeof document === 'undefined') return;
        injectStyles();
        const L = labels || { realistic: '實體接線', schematic: '標準電路圖' };
        const sel = document.getElementById('viewSelect');
        if (!sel || sel.dataset.ebUpgraded) return;
        sel.dataset.ebUpgraded = '1';
        sel.style.display = 'none';

        const seg = document.createElement('div');
        seg.className = 'eb-seg';
        seg.innerHTML = `<button type="button" data-view="realistic">${L.realistic}</button>`
                      + `<button type="button" data-view="schematic">${L.schematic}</button>`;
        sel.parentNode.appendChild(seg);

        const wrap = document.querySelector('.ls-stage .canvas-wrapper');
        let bar = null;
        if (wrap) {
            bar = document.createElement('div');
            bar.className = 'eb-float-bar';
            bar.innerHTML = `<button type="button" data-view="realistic">${L.realistic}</button>`
                          + `<button type="button" data-view="schematic">${L.schematic}</button>`;
            wrap.appendChild(bar);
        }

        function sync() {
            const cur = sel.value || 'realistic';
            seg.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b.dataset.view === cur));
            if (bar) bar.querySelectorAll('button').forEach(b => b.classList.toggle('is-on', b.dataset.view === cur));
        }

        function pick(v) {
            if (sel.value === v) return;
            sel.value = v;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
            sync();
        }

        seg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => pick(b.dataset.view)));
        if (bar) bar.querySelectorAll('button').forEach(b => b.addEventListener('click', () => pick(b.dataset.view)));
        sel.addEventListener('change', sync);
        sync();
    }

    function sx(view, x) { return view.toScreenX(x); }
    function sy(view, y) { return view.toScreenY(y); }
    function sl(view, n, min) { return view.len(n, min); }

    function rr(ctx, x, y, w, h, r) {
        const R = Math.max(0, Math.min(r || 0, Math.abs(w) / 2, Math.abs(h) / 2));
        ctx.beginPath();
        ctx.moveTo(x + R, y);
        ctx.arcTo(x + w, y, x + w, y + h, R);
        ctx.arcTo(x + w, y + h, x, y + h, R);
        ctx.arcTo(x, y + h, x, y, R);
        ctx.arcTo(x, y, x + w, y, R);
        ctx.closePath();
    }

    // ----------------------------------------------------------------------
    // 嚴格上下分區容器
    // ----------------------------------------------------------------------
    function drawStageFrame(p, view, stage, realistic) {
        const ctx = p.drawingContext;
        const x = sx(view, stage.x0), y = sy(view, stage.y0);
        const w = sl(view, stage.x1 - stage.x0), h = sl(view, stage.y1 - stage.y0);
        const rad = sl(view, 12, 6);

        ctx.save();
        rr(ctx, x, y, w, h, rad);
        ctx.clip();

        if (realistic) {
            const bg = ctx.createLinearGradient(x, y, x, y + h);
            bg.addColorStop(0, '#f4f7fb');
            bg.addColorStop(1, '#e6edf5');
            ctx.fillStyle = bg;
            ctx.fillRect(x, y, w, h);

            ctx.fillStyle = 'rgba(100,116,139,0.11)';
            const step = Math.max(14, sl(view, 28));
            for (let gx = x + step * 0.5; gx < x + w; gx += step) {
                for (let gy = y + step * 0.5; gy < y + h; gy += step) {
                    ctx.beginPath();
                    ctx.arc(gx, gy, Math.max(0.7, sl(view, 1.0)), 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        } else {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x, y, w, h);
            ctx.strokeStyle = 'rgba(148,163,184,0.18)';
            ctx.lineWidth = Math.max(0.7, sl(view, 0.8));
            const step = Math.max(16, sl(view, 32));
            for (let gx = x + step; gx < x + w; gx += step) {
                ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke();
            }
            for (let gy = y + step; gy < y + h; gy += step) {
                ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke();
            }
        }

        rr(ctx, x, y, w, h, rad);
        ctx.strokeStyle = realistic ? 'rgba(100,116,139,0.34)' : 'rgba(148,163,184,0.42)';
        ctx.lineWidth = Math.max(1, sl(view, 1.4));
        ctx.stroke();
        ctx.restore();
    }

    function drawGraphCard(p, view, card) {
        const ctx = p.drawingContext;
        const x = sx(view, card.x), y = sy(view, card.y);
        const w = sl(view, card.w), h = sl(view, card.h);
        const rad = sl(view, 12, 6);

        ctx.save();
        ctx.shadowColor = 'rgba(15,23,42,0.06)';
        ctx.shadowBlur = sl(view, 12, 4);
        ctx.shadowOffsetY = sl(view, 2, 1);
        rr(ctx, x, y, w, h, rad);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(148,163,184,0.48)';
        ctx.lineWidth = Math.max(1, sl(view, 1.4));
        ctx.stroke();
        ctx.restore();
    }

    // ----------------------------------------------------------------------
    // 導線與電流／電子流動畫
    // ----------------------------------------------------------------------
    function drawWirePath(p, view, pts, opts) {
        if (!pts || pts.length < 2) return;
        opts = opts || {};
        const ctx = p.drawingContext;
        const realistic = opts.realistic !== false;
        const color = opts.color || (realistic ? '#dc2626' : '#1e293b');
        const lw = sl(view, realistic ? (opts.w || 4.6) : (opts.w || 2.5), realistic ? 2.5 : 1.5);

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const trace = () => {
            ctx.beginPath();
            ctx.moveTo(sx(view, pts[0][0]), sy(view, pts[0][1]));
            for (let i = 1; i < pts.length; i++) {
                ctx.lineTo(sx(view, pts[i][0]), sy(view, pts[i][1]));
            }
        };

        if (realistic) {
            ctx.save();
            ctx.translate(0, sl(view, 1.8, 1));
            trace();
            ctx.strokeStyle = 'rgba(15,23,42,0.16)';
            ctx.lineWidth = lw + sl(view, 1.4, 0.8);
            ctx.stroke();
            ctx.restore();

            trace();
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = lw + sl(view, 1.0, 0.6);
            ctx.stroke();

            trace();
            ctx.strokeStyle = color;
            ctx.lineWidth = lw;
            ctx.stroke();

            trace();
            ctx.strokeStyle = 'rgba(255,255,255,0.28)';
            ctx.lineWidth = Math.max(1, lw * 0.28);
            ctx.stroke();
        } else {
            trace();
            ctx.strokeStyle = color;
            ctx.lineWidth = lw;
            ctx.stroke();
        }
        ctx.restore();
    }

    function drawCurrentFlow(p, view, pts, opts) {
        opts = opts || {};
        const I = Math.abs(Number(opts.I) || 0);
        if (I < 1e-4 || !pts || pts.length < 2) return;

        const mode = opts.flowMode || 'conventional';
        const phase = Number(opts.phase) || 0;
        const spacing = opts.spacing || 68;
        const isElectron = mode === 'electron';
        const col = isElectron ? '#ea580c' : '#2563eb';

        const segs = [];
        let total = 0;
        for (let i = 0; i < pts.length - 1; i++) {
            const x1 = pts[i][0], y1 = pts[i][1];
            const x2 = pts[i + 1][0], y2 = pts[i + 1][1];
            const len = Math.hypot(x2 - x1, y2 - y1);
            if (len < 1e-6) continue;
            segs.push({ x1, y1, x2, y2, len, start: total, ang: Math.atan2(y2 - y1, x2 - x1) });
            total += len;
        }
        if (total < 1e-6) return;

        const ctx = p.drawingContext;
        ctx.save();
        const dir = isElectron ? -1 : 1;
        const offset = ((phase * spacing * dir) % spacing + spacing) % spacing;

        for (let d = offset; d < total; d += spacing) {
            let seg = segs[0];
            for (const s of segs) {
                if (d >= s.start && d <= s.start + s.len) { seg = s; break; }
            }
            const t = (d - seg.start) / seg.len;
            const wx = seg.x1 + (seg.x2 - seg.x1) * t;
            const wy = seg.y1 + (seg.y2 - seg.y1) * t;
            const ang = isElectron ? seg.ang + Math.PI : seg.ang;

            ctx.save();
            ctx.translate(sx(view, wx), sy(view, wy));
            ctx.rotate(ang);

            if (isElectron) {
                const r = sl(view, 4.6, 2.8);
                ctx.fillStyle = col;
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = Math.max(1, sl(view, 1.2));
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = Math.max(1, sl(view, 1.3));
                ctx.beginPath();
                ctx.moveTo(-r * 0.5, 0);
                ctx.lineTo(r * 0.5, 0);
                ctx.stroke();
            } else {
                const sz = sl(view, 6.2, 3.6);
                ctx.fillStyle = col;
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = Math.max(1, sl(view, 1.2));
                ctx.beginPath();
                ctx.moveTo(sz, 0);
                ctx.lineTo(-sz * 0.8, -sz * 0.65);
                ctx.lineTo(-sz * 0.4, 0);
                ctx.lineTo(-sz * 0.8, sz * 0.65);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            }
            ctx.restore();
        }
        ctx.restore();
    }

    function drawJunction(p, view, x, y) {
        const ctx = p.drawingContext;
        ctx.save();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(sx(view, x), sy(view, y), sl(view, 4.8, 2.8), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function drawBindingPost(ctx, x, y, r, color, active) {
        ctx.save();
        if (active) {
            ctx.strokeStyle = color === '#334155' ? 'rgba(15,23,42,0.45)' : 'rgba(220,38,38,0.45)';
            ctx.lineWidth = Math.max(1.5, r * 0.35);
            ctx.beginPath();
            ctx.arc(x, y, r * 1.48, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(x, y, r * 1.12, 0, Math.PI * 2);
        ctx.fill();

        const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.28, color);
        g.addColorStop(1, '#0f172a');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 0.85, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(x, y, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // ----------------------------------------------------------------------
    // 人教版電表接線柱世界座標（供導線精確對接，零間隙）
    // ----------------------------------------------------------------------
    function meterPostPositions(cx, cy, w, h, symbol, fullScale) {
        const py = cy + h / 2;
        const dx = 40;
        const pHigh = [cx - dx, py]; // +3 A 或 +15 V
        const pLow = [cx - 12, py];  // +0.6 A 或 +3 V
        const pNeg = [cx + dx, py];  // −
        const useHigh = symbol === 'V' ? true : (Number(fullScale) > 0.6);
        const pos = useHigh ? pHigh : pLow;
        return {
            pHigh,
            pLow,
            pNeg,
            pos,
            neg: pNeg,
            useHigh,
            labels: symbol === 'V' ? ['15', '3', '−'] : ['3', '0.6', '−'],
        };
    }

    // ----------------------------------------------------------------------
    // 實體接線元件
    // ----------------------------------------------------------------------
    function drawPowerSupply(p, view, cx, cy, w, h, V, vMax) {
        const ctx = p.drawingContext;
        const x = sx(view, cx - w / 2), y = sy(view, cy - h / 2);
        const W = sl(view, w), H = sl(view, h);
        const frac = Math.max(0, Math.min(1, (Number(V) || 0) / Math.max(1e-6, vMax || 12)));

        ctx.save();
        ctx.shadowColor = 'rgba(15,23,42,0.16)';
        ctx.shadowBlur = sl(view, 12, 5);
        ctx.shadowOffsetY = sl(view, 4, 2);

        // 橫向機殼
        rr(ctx, x, y, W, H, sl(view, 10, 5));
        const bodyG = ctx.createLinearGradient(x, y, x, y + H);
        bodyG.addColorStop(0, '#475569');
        bodyG.addColorStop(0.5, '#334155');
        bodyG.addColorStop(1, '#1e293b');
        ctx.fillStyle = bodyG;
        ctx.fill();
        ctx.shadowColor = 'transparent';

        // 內面板（拉絲淺灰鋁）
        const pad = sl(view, 7, 3.5);
        rr(ctx, x + pad, y + pad, W - pad * 2, H - pad * 2, sl(view, 6, 3));
        const faceG = ctx.createLinearGradient(x, y, x, y + H);
        faceG.addColorStop(0, '#f1f5f9');
        faceG.addColorStop(1, '#cbd5e1');
        ctx.fillStyle = faceG;
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,23,42,0.22)';
        ctx.lineWidth = Math.max(1, sl(view, 1.2));
        ctx.stroke();

        // 左上角標示與電源燈
        ctx.fillStyle = '#0f172a';
        ctx.font = `700 ${Math.max(8, sl(view, 11))}px "Noto Sans TC", Inter, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('可調直流電源', x + pad + sl(view, 10), y + pad + sl(view, 14));

        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.arc(x + pad + sl(view, 92), y + pad + sl(view, 14), sl(view, 3.8, 2.2), 0, Math.PI * 2);
        ctx.fill();

        // 左下數位電壓顯示窗
        const dw = W * 0.48;
        const dh = sl(view, 38);
        const dx = x + pad + sl(view, 10);
        const dy = y + H - pad - dh - sl(view, 10);
        rr(ctx, dx, dy, dw, dh, sl(view, 5, 2));
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        ctx.font = `800 ${Math.max(10, sl(view, 20))}px ui-monospace, Menlo, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${(Number(V) || 0).toFixed(1)} V`, dx + dw / 2, dy + dh / 2 + sl(view, 0.5));

        // 右側旋轉旋鈕
        const kx = x + W * 0.77;
        const ky = y + H * 0.54;
        const kr = sl(view, 22, 11);

        for (let i = 0; i <= 6; i++) {
            const a = (-135 + i * 45) * Math.PI / 180 - Math.PI / 2;
            const tx = kx + Math.cos(a) * (kr + sl(view, 7));
            const ty = ky + Math.sin(a) * (kr + sl(view, 7));
            ctx.fillStyle = i === 0 ? '#64748b' : '#334155';
            ctx.beginPath();
            ctx.arc(tx, ty, Math.max(1, sl(view, 1.6)), 0, Math.PI * 2);
            ctx.fill();
        }

        const knobG = ctx.createRadialGradient(kx - kr * 0.3, ky - kr * 0.3, kr * 0.1, kx, ky, kr);
        knobG.addColorStop(0, '#64748b');
        knobG.addColorStop(1, '#1e293b');
        ctx.fillStyle = knobG;
        ctx.beginPath();
        ctx.arc(kx, ky, kr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1, sl(view, 1.4));
        ctx.stroke();

        const ka = (-135 + frac * 270) * Math.PI / 180 - Math.PI / 2;
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = Math.max(1.5, sl(view, 2.8));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(kx + Math.cos(ka) * kr * 0.24, ky + Math.sin(ka) * kr * 0.24);
        ctx.lineTo(kx + Math.cos(ka) * kr * 0.84, ky + Math.sin(ka) * kr * 0.84);
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.font = `700 ${Math.max(7, sl(view, 9.5))}px "Noto Sans TC", Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('DC 0–12 V', kx, y + pad + sl(view, 14));

        // 左側紅 + 與右側黑 − 香蕉接線柱
        const pr = sl(view, 6.5, 3.6);
        const lpx = sx(view, cx - w / 2), rpx = sx(view, cx + w / 2), py = sy(view, cy);
        drawBindingPost(ctx, lpx, py, pr, '#ef4444', true);
        drawBindingPost(ctx, rpx, py, pr, '#334155', true);

        ctx.font = `800 ${Math.max(10, sl(view, 14))}px Inter, sans-serif`;
        ctx.textBaseline = 'bottom';
        ctx.textAlign = 'right';
        ctx.fillStyle = '#dc2626';
        ctx.fillText('+', lpx - pr - sl(view, 5), py - sl(view, 3));
        ctx.textAlign = 'left';
        ctx.fillStyle = '#1e293b';
        ctx.fillText('−', rpx + pr + sl(view, 5), py - sl(view, 3));
        ctx.restore();
    }

    function drawAnalogMeter(p, view, cx, cy, w, h, opts) {
        opts = opts || {};
        const symbol = opts.symbol || 'A';
        const value = Math.abs(Number(opts.value) || 0);
        const fullScale = Math.max(1e-6, Number(opts.fullScale) || (symbol === 'V' ? 15 : 0.6));
        const unit = opts.unit || symbol;
        const frac = (typeof ElecKit !== 'undefined' && ElecKit.meterNeedleFraction)
            ? ElecKit.meterNeedleFraction(value, fullScale)
            : Math.max(0, Math.min(1, value / fullScale));
        const decimals = opts.decimals == null ? (fullScale <= 1 ? 3 : 1) : opts.decimals;
        const accent = symbol === 'V' ? '#2563eb' : '#dc2626';
        const posts = meterPostPositions(cx, cy, w, h, symbol, fullScale);

        const ctx = p.drawingContext;
        const x = sx(view, cx - w / 2), y = sy(view, cy - h / 2);
        const W = sl(view, w), H = sl(view, h);

        ctx.save();
        ctx.shadowColor = 'rgba(15,23,42,0.14)';
        ctx.shadowBlur = sl(view, 10, 4);
        ctx.shadowOffsetY = sl(view, 3, 1);

        // 學生電表機身
        rr(ctx, x, y, W, H, sl(view, 10, 5));
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = Math.max(1.2, sl(view, 2.2));
        ctx.stroke();

        // 上半弧形刻度盤視窗
        const aw = W * 0.88, ah = H * 0.51;
        const ax = sx(view, cx) - aw / 2, ay = y + H * 0.06;
        rr(ctx, ax, ay, aw, ah, sl(view, 6, 3));
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = Math.max(0.8, sl(view, 1.2));
        ctx.stroke();

        const pivX = sx(view, cx);
        const pivY = ay + ah * 0.94;
        const arcR = ah * 0.78;
        const a0 = -Math.PI / 2 - 54 * Math.PI / 180;
        const a1 = -Math.PI / 2 + 54 * Math.PI / 180;

        ctx.strokeStyle = '#334155';
        ctx.lineWidth = Math.max(1, sl(view, 1.2));
        ctx.beginPath();
        ctx.arc(pivX, pivY, arcR, a0, a1);
        ctx.stroke();

        const ticks = 12;
        for (let i = 0; i <= ticks; i++) {
            const ang = a0 + (a1 - a0) * (i / ticks);
            const major = i % 3 === 0;
            const rIn = arcR - (major ? sl(view, 7, 4) : sl(view, 4, 2));
            ctx.strokeStyle = major ? '#0f172a' : '#64748b';
            ctx.lineWidth = major ? Math.max(1, sl(view, 1.5)) : Math.max(0.8, sl(view, 1));
            ctx.beginPath();
            ctx.moveTo(pivX + Math.cos(ang) * rIn, pivY + Math.sin(ang) * rIn);
            ctx.lineTo(pivX + Math.cos(ang) * arcR, pivY + Math.sin(ang) * arcR);
            ctx.stroke();
        }

        // 大符號 A / V
        ctx.fillStyle = accent;
        ctx.font = `800 ${Math.max(10, sl(view, 15))}px Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(symbol, pivX, ay + ah * 0.56);

        // 紅色指針
        const nAng = a0 + (a1 - a0) * frac;
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = Math.max(1.2, sl(view, 2.2));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pivX, pivY);
        ctx.lineTo(pivX + Math.cos(nAng) * (arcR - sl(view, 2)), pivY + Math.sin(nAng) * (arcR - sl(view, 2)));
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(pivX, pivY, Math.max(2, sl(view, 3.6)), 0, Math.PI * 2);
        ctx.fill();

        // 數位輔助小窗（在接線柱標籤上方留足空白）
        const rw = W * 0.68, rh = H * 0.175;
        const rx = pivX - rw / 2, ry = y + H * 0.61;
        rr(ctx, rx, ry, rw, rh, sl(view, 3.5, 2));
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.fillStyle = symbol === 'V' ? '#60a5fa' : '#f87171';
        ctx.font = `700 ${Math.max(7.5, sl(view, 10.5))}px ui-monospace, Menlo, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${value.toFixed(decimals)} ${unit}`, pivX, ry + rh / 2 + sl(view, 0.5));

        // 人教版底部 3 個接線柱（+3 / +0.6 / − 或 +15 / +3 / −）
        const pr = sl(view, 5.2, 3);
        const list = [
            { pt: posts.pHigh, label: posts.labels[0], col: '#dc2626', active: posts.useHigh },
            { pt: posts.pLow,  label: posts.labels[1], col: '#dc2626', active: !posts.useHigh },
            { pt: posts.pNeg,  label: posts.labels[2], col: '#334155', active: true },
        ];
        ctx.font = `700 ${Math.max(7, sl(view, 9))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        for (const item of list) {
            const px = sx(view, item.pt[0]), py = sy(view, item.pt[1]);
            ctx.fillStyle = item.col === '#dc2626' ? '#991b1b' : '#0f172a';
            ctx.fillText(item.label, px, py - pr - sl(view, 2.5));
            drawBindingPost(ctx, px, py, pr, item.col, item.active);
        }
        ctx.restore();
    }

    function drawRealisticComponent(p, view, kind, cx, cy, state, opts) {
        opts = opts || {};
        const ctx = p.drawingContext;
        const X = sx(view, cx), Y = sy(view, cy);
        const halfSpan = opts.halfSpan || 72;
        const glow = state && state.glow ? state.glow : 0;

        ctx.save();
        const lx = sx(view, cx - halfSpan), rx = sx(view, cx + halfSpan);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = Math.max(2, sl(view, 4));
        ctx.beginPath();
        ctx.moveTo(lx, Y);
        ctx.lineTo(rx, Y);
        ctx.stroke();

        const pw = sl(view, 122), ph = sl(view, 68);
        rr(ctx, X - pw / 2, Y - ph / 2 + sl(view, 8), pw, ph, sl(view, 8, 4));
        ctx.fillStyle = '#e2e8f0';
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = Math.max(1, sl(view, 1.4));
        ctx.stroke();

        if (kind === 'resistor') {
            const R = (state && state.R) || opts.R || 20;
            const bands = (typeof ElecKit !== 'undefined' && ElecKit.resistorBands)
                ? ElecKit.resistorBands(R)
                : [];
            const rw = sl(view, 82), rh = sl(view, 30);
            const x0 = X - rw / 2, y0 = Y - rh / 2;

            rr(ctx, x0, y0, rw, rh, sl(view, 11, 5));
            const bg = ctx.createLinearGradient(0, y0, 0, y0 + rh);
            bg.addColorStop(0, '#fef3c7');
            bg.addColorStop(0.5, '#e7c99b');
            bg.addColorStop(1, '#c4a478');
            ctx.fillStyle = bg;
            ctx.fill();
            ctx.strokeStyle = '#92400e';
            ctx.lineWidth = Math.max(1, sl(view, 1.2));
            ctx.stroke();

            const pos = [0.22, 0.39, 0.56, 0.78];
            const bw = sl(view, 7, 3.5);
            for (let i = 0; i < Math.min(4, bands.length); i++) {
                ctx.fillStyle = bands[i].hex;
                ctx.fillRect(x0 + rw * pos[i] - bw / 2, y0 + sl(view, 1), bw, rh - sl(view, 2));
            }

            ctx.fillStyle = '#1e3a8a';
            ctx.font = `700 ${Math.max(8, sl(view, 12))}px "Noto Sans TC", Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText(`R = ${R.toFixed(0)} Ω`, X, Y + sl(view, 30));
        } else if (kind === 'bulb') {
            const baseW = sl(view, 36), baseH = sl(view, 22);
            rr(ctx, X - baseW / 2, Y - sl(view, 10), baseW, baseH, sl(view, 4, 2));
            const bg = ctx.createLinearGradient(X - baseW / 2, 0, X + baseW / 2, 0);
            bg.addColorStop(0, '#92400e');
            bg.addColorStop(0.5, '#fbbf24');
            bg.addColorStop(1, '#92400e');
            ctx.fillStyle = bg;
            ctx.fill();
            ctx.strokeStyle = '#78350f';
            ctx.stroke();

            const gx = X, gy = Y - sl(view, 32), gr = sl(view, 26, 13);
            if (glow > 0.02) {
                const halo = ctx.createRadialGradient(gx, gy, gr * 0.2, gx, gy, gr * (1.7 + glow * 1.2));
                halo.addColorStop(0, `rgba(254, 240, 138, ${0.45 + glow * 0.45})`);
                halo.addColorStop(0.45, `rgba(251, 146, 60, ${0.25 + glow * 0.35})`);
                halo.addColorStop(1, 'rgba(251, 146, 60, 0)');
                ctx.fillStyle = halo;
                ctx.beginPath();
                ctx.arc(gx, gy, gr * (1.7 + glow * 1.2), 0, Math.PI * 2);
                ctx.fill();
            }

            const glassG = ctx.createRadialGradient(gx - gr * 0.3, gy - gr * 0.3, gr * 0.1, gx, gy, gr);
            glassG.addColorStop(0, glow > 0.05 ? `rgba(255,251,235,${0.75 + glow * 0.25})` : 'rgba(255,255,255,0.9)');
            glassG.addColorStop(1, glow > 0.05 ? `rgba(253,186,116,${0.4 + glow * 0.45})` : 'rgba(226,232,240,0.65)');
            ctx.fillStyle = glassG;
            ctx.beginPath();
            ctx.arc(gx, gy, gr, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = Math.max(1, sl(view, 1.5));
            ctx.stroke();

            ctx.strokeStyle = glow > 0.08
                ? `rgb(255, ${Math.round(140 + glow * 110)}, ${Math.round(30 + glow * 160)})`
                : '#475569';
            ctx.lineWidth = Math.max(1.5, sl(view, 2.4));
            ctx.beginPath();
            ctx.moveTo(gx - sl(view, 9), gy + sl(view, 17));
            ctx.lineTo(gx - sl(view, 9), gy + sl(view, 2));
            ctx.lineTo(gx - sl(view, 4.5), gy - sl(view, 6));
            ctx.lineTo(gx, gy + sl(view, 2));
            ctx.lineTo(gx + sl(view, 4.5), gy - sl(view, 6));
            ctx.lineTo(gx + sl(view, 9), gy + sl(view, 2));
            ctx.lineTo(gx + sl(view, 9), gy + sl(view, 17));
            ctx.stroke();

            ctx.fillStyle = '#92400e';
            ctx.font = `700 ${Math.max(8, sl(view, 12))}px "Noto Sans TC", Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText('鎢絲小燈泡', X, Y + sl(view, 30));
        } else if (kind === 'led') {
            const gx = X, gy = Y - sl(view, 18), gr = sl(view, 22, 11);
            if (glow > 0.02) {
                const halo = ctx.createRadialGradient(gx, gy, gr * 0.2, gx, gy, gr * (1.8 + glow * 1.2));
                halo.addColorStop(0, `rgba(254, 202, 202, ${0.5 + glow * 0.4})`);
                halo.addColorStop(0.5, `rgba(239, 68, 68, ${0.28 + glow * 0.45})`);
                halo.addColorStop(1, 'rgba(239, 68, 68, 0)');
                ctx.fillStyle = halo;
                ctx.beginPath();
                ctx.arc(gx, gy, gr * (1.8 + glow * 1.2), 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.fillStyle = glow > 0.05 ? `rgba(239,68,68,${0.6 + glow * 0.4})` : 'rgba(220,38,38,0.38)';
            ctx.beginPath();
            ctx.arc(gx, gy, gr, Math.PI, 0, false);
            ctx.lineTo(gx + gr, gy + sl(view, 16));
            ctx.lineTo(gx - gr, gy + sl(view, 16));
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#991b1b';
            ctx.lineWidth = Math.max(1, sl(view, 1.6));
            ctx.stroke();

            ctx.fillStyle = '#b91c1c';
            ctx.fillRect(gx - gr - sl(view, 4), gy + sl(view, 14), gr * 2 + sl(view, 4), sl(view, 5));

            ctx.font = `700 ${Math.max(8, sl(view, 11))}px Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillStyle = '#dc2626';
            ctx.fillText('+', gx - gr - sl(view, 12), Y - sl(view, 8));
            ctx.fillStyle = '#334155';
            ctx.fillText('−', gx + gr + sl(view, 12), Y - sl(view, 8));

            ctx.fillStyle = '#991b1b';
            ctx.font = `700 ${Math.max(8, sl(view, 12))}px "Noto Sans TC", Inter, sans-serif`;
            ctx.fillText('LED 二極體', X, Y + sl(view, 30));
        } else if (kind === 'ntc') {
            const gr = sl(view, 22, 11);
            if (glow > 0.05) {
                const halo = ctx.createRadialGradient(X, Y - sl(view, 4), gr * 0.3, X, Y - sl(view, 4), gr * (1.6 + glow));
                halo.addColorStop(0, `rgba(248, 113, 113, ${0.18 + glow * 0.32})`);
                halo.addColorStop(1, 'rgba(248, 113, 113, 0)');
                ctx.fillStyle = halo;
                ctx.beginPath();
                ctx.arc(X, Y - sl(view, 4), gr * (1.6 + glow), 0, Math.PI * 2);
                ctx.fill();
            }

            const ng = ctx.createRadialGradient(X - gr * 0.3, Y - sl(view, 10), gr * 0.1, X, Y - sl(view, 4), gr);
            ng.addColorStop(0, '#0f766e');
            ng.addColorStop(1, '#0f172a');
            ctx.fillStyle = ng;
            ctx.beginPath();
            ctx.arc(X, Y - sl(view, 4), gr, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#134e4a';
            ctx.lineWidth = Math.max(1, sl(view, 1.8));
            ctx.stroke();

            ctx.fillStyle = '#f8fafc';
            ctx.font = `800 ${Math.max(8, sl(view, 11))}px Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('NTC', X, Y - sl(view, 4));

            const tempStr = state && typeof state.T === 'number' ? `${state.T.toFixed(0)} °C` : '';
            ctx.fillStyle = '#0f766e';
            ctx.font = `700 ${Math.max(8, sl(view, 11.5))}px "Noto Sans TC", Inter, sans-serif`;
            ctx.fillText(`NTC ${tempStr}`, X, Y + sl(view, 30));
        }

        const pr = sl(view, 5.5, 3);
        drawBindingPost(ctx, lx, Y, pr, '#d97706', true);
        drawBindingPost(ctx, rx, Y, pr, '#d97706', true);
        ctx.restore();
    }

    // ----------------------------------------------------------------------
    // 人教版標準電路圖符號（GB/T 4728）
    // ----------------------------------------------------------------------
    function drawSchematicSource(p, view, cx, cy, V) {
        const ctx = p.drawingContext;
        const X = sx(view, cx), Y = sy(view, cy);
        const gap = sl(view, 16, 8);        // 對應世界座標 cx - 8 (+) 與 cx + 8 (−)
        const longH = sl(view, 28, 14);
        const shortH = sl(view, 14, 7);

        ctx.save();
        ctx.lineCap = 'round';

        // 左側長細正極板 (+)
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1.5, sl(view, 2.4));
        ctx.beginPath();
        ctx.moveTo(X - gap / 2, Y - longH);
        ctx.lineTo(X - gap / 2, Y + longH);
        ctx.stroke();

        // 右側短粗負極板 (−)
        ctx.lineWidth = Math.max(3, sl(view, 5.2));
        ctx.beginPath();
        ctx.moveTo(X + gap / 2, Y - shortH);
        ctx.lineTo(X + gap / 2, Y + shortH);
        ctx.stroke();

        // 可調直流斜箭頭
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = Math.max(1.2, sl(view, 2));
        ctx.beginPath();
        ctx.moveTo(X - gap * 1.4, Y + longH * 0.9);
        ctx.lineTo(X + gap * 1.4, Y - longH * 0.9);
        ctx.stroke();
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.moveTo(X + gap * 1.4, Y - longH * 0.9);
        ctx.lineTo(X + gap * 0.85, Y - longH * 0.86);
        ctx.lineTo(X + gap * 1.15, Y - longH * 0.48);
        ctx.closePath();
        ctx.fill();

        // 正負標記與下方電壓讀數
        ctx.font = `800 ${Math.max(10, sl(view, 14))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#dc2626';
        ctx.fillText('+', X - gap * 1.05, Y - longH + sl(view, 2));
        ctx.fillStyle = '#0f172a';
        ctx.fillText('−', X + gap * 1.05, Y - shortH - sl(view, 6));

        ctx.textBaseline = 'top';
        ctx.fillStyle = '#1e3a8a';
        ctx.font = `700 ${Math.max(9.5, sl(view, 13.5))}px ui-monospace, Menlo, monospace`;
        ctx.fillText(`${(Number(V) || 0).toFixed(1)} V`, X, Y + longH + sl(view, 8));
        ctx.restore();
    }

    function drawSchematicMeter(p, view, cx, cy, r, symbol, reading) {
        const ctx = p.drawingContext;
        const X = sx(view, cx), Y = sy(view, cy), R = sl(view, r, 16);
        const col = symbol === 'V' ? '#2563eb' : '#dc2626';

        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = col;
        ctx.lineWidth = Math.max(1.5, sl(view, 2.6));
        ctx.beginPath();
        ctx.arc(X, Y, R, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = col;
        ctx.font = `800 ${Math.max(12, sl(view, 22))}px Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(symbol, X, Y + sl(view, 1));

        // 圓周左上 + / 右上 −（正進負出）
        ctx.font = `800 ${Math.max(9, sl(view, 12))}px Inter, sans-serif`;
        ctx.textBaseline = 'bottom';
        ctx.textAlign = 'right';
        ctx.fillStyle = '#dc2626';
        ctx.fillText('+', X - R - sl(view, 4), Y - sl(view, 6));
        ctx.textAlign = 'left';
        ctx.fillStyle = '#0f172a';
        ctx.fillText('−', X + R + sl(view, 4), Y - sl(view, 6));

        // 讀數置於圓圈上方，不壓任何導線
        if (reading) {
            ctx.fillStyle = '#0f172a';
            ctx.font = `700 ${Math.max(9, sl(view, 13))}px ui-monospace, Menlo, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(reading, X, Y - R - sl(view, 7));
        }
        ctx.restore();
    }

    function drawSchematicComponent(p, view, kind, cx, cy, state, opts) {
        opts = opts || {};
        const ctx = p.drawingContext;
        const X = sx(view, cx), Y = sy(view, cy);
        const halfSpan = opts.halfSpan || 72;
        const lx = sx(view, cx - halfSpan), rx = sx(view, cx + halfSpan);
        const glow = state && state.glow ? state.glow : 0;

        ctx.save();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1.5, sl(view, 2.6));
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        if (kind === 'resistor' || kind === 'ntc') {
            // 人教版標準長方形電阻符號（非鋸齒線）
            const boxW = sl(view, 76), boxH = sl(view, 28);
            ctx.beginPath();
            ctx.moveTo(lx, Y);
            ctx.lineTo(X - boxW / 2, Y);
            ctx.moveTo(X + boxW / 2, Y);
            ctx.lineTo(rx, Y);
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(X - boxW / 2, Y - boxH / 2, boxW, boxH);
            ctx.strokeRect(X - boxW / 2, Y - boxH / 2, boxW, boxH);

            if (kind === 'ntc') {
                // 標準斜折熱敏線
                ctx.strokeStyle = '#0f766e';
                ctx.lineWidth = Math.max(1.3, sl(view, 2.2));
                ctx.beginPath();
                ctx.moveTo(X - boxW * 0.44, Y + boxH * 0.85);
                ctx.lineTo(X + boxW * 0.34, Y - boxH * 0.85);
                ctx.lineTo(X + boxW * 0.60, Y - boxH * 0.85);
                ctx.stroke();

                ctx.fillStyle = '#0f766e';
                ctx.font = `700 ${Math.max(9, sl(view, 12.5))}px "Noto Sans TC", Inter, sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'top';
                ctx.fillText('NTC (−t°)', X, Y + boxH * 0.8 + sl(view, 6));
            } else {
                const R = (state && state.R) || opts.R || 20;
                ctx.fillStyle = '#1e3a8a';
                ctx.font = `700 ${Math.max(9, sl(view, 13.5))}px ui-monospace, Menlo, monospace`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'top';
                ctx.fillText(`R = ${R.toFixed(0)} Ω`, X, Y + boxH / 2 + sl(view, 8));
            }
        } else if (kind === 'bulb') {
            const R = sl(view, 26, 13);
            ctx.beginPath();
            ctx.moveTo(lx, Y);
            ctx.lineTo(X - R, Y);
            ctx.moveTo(X + R, Y);
            ctx.lineTo(rx, Y);
            ctx.stroke();

            if (glow > 0.05) {
                const halo = ctx.createRadialGradient(X, Y, R * 0.4, X, Y, R * (1.5 + glow * 0.9));
                halo.addColorStop(0, `rgba(253, 224, 71, ${0.35 + glow * 0.4})`);
                halo.addColorStop(1, 'rgba(253, 224, 71, 0)');
                ctx.fillStyle = halo;
                ctx.beginPath();
                ctx.arc(X, Y, R * (1.5 + glow * 0.9), 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.fillStyle = glow > 0.05 ? '#fef9c3' : '#ffffff';
            ctx.beginPath();
            ctx.arc(X, Y, R, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            const d = R * 0.707;
            ctx.beginPath();
            ctx.moveTo(X - d, Y - d);
            ctx.lineTo(X + d, Y + d);
            ctx.moveTo(X + d, Y - d);
            ctx.lineTo(X - d, Y + d);
            ctx.stroke();

            ctx.fillStyle = '#92400e';
            ctx.font = `700 ${Math.max(9, sl(view, 13))}px "Noto Sans TC", Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText('燈泡', X, Y + R + sl(view, 8));
        } else if (kind === 'led') {
            const sz = sl(view, 19, 10);
            ctx.beginPath();
            ctx.moveTo(lx, Y);
            ctx.lineTo(X - sz, Y);
            ctx.moveTo(X + sz, Y);
            ctx.lineTo(rx, Y);
            ctx.stroke();

            ctx.fillStyle = glow > 0.05 ? 'rgba(239,68,68,0.85)' : '#ffffff';
            ctx.strokeStyle = '#991b1b';
            ctx.beginPath();
            ctx.moveTo(X - sz, Y - sz);
            ctx.lineTo(X + sz, Y);
            ctx.lineTo(X - sz, Y + sz);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(X + sz, Y - sz);
            ctx.lineTo(X + sz, Y + sz);
            ctx.stroke();

            // 右上方兩條向外平行發光箭頭
            const arrowCol = glow > 0.05 ? '#ef4444' : '#64748b';
            ctx.strokeStyle = arrowCol;
            ctx.fillStyle = arrowCol;
            ctx.lineWidth = Math.max(1.2, sl(view, 1.8));
            for (const dx of [-sz * 0.25, sz * 0.35]) {
                const ax = X + dx, ay = Y - sz * 1.05;
                const bx = ax + sl(view, 10), by = ay - sl(view, 13);
                ctx.beginPath();
                ctx.moveTo(ax, ay);
                ctx.lineTo(bx, by);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(bx, by);
                ctx.lineTo(bx - sl(view, 5), by + sl(view, 1.5));
                ctx.lineTo(bx - sl(view, 1.2), by + sl(view, 5.2));
                ctx.closePath();
                ctx.fill();
            }

            ctx.fillStyle = '#991b1b';
            ctx.font = `700 ${Math.max(9, sl(view, 13))}px "Noto Sans TC", Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText('LED', X, Y + sz + sl(view, 8));
        }
        ctx.restore();
    }

    // ----------------------------------------------------------------------
    // 柱狀對比圖（下區獨立白底卡片專用）
    // ----------------------------------------------------------------------
    function drawBarChart(p, view, box, items, opts) {
        opts = opts || {};
        const ctx = p.drawingContext;
        const x = sx(view, box.x), y = sy(view, box.y);
        const w = sl(view, box.w), h = sl(view, box.h);
        const unit = opts.unit || '';
        const decimals = opts.decimals == null ? 2 : opts.decimals;
        const rawMax = Math.max(
            0.05,
            opts.yMax || 0,
            ...items.map(it => Number(it.value) || 0)
        );
        const yMax = opts.yMax ? opts.yMax : rawMax * 1.24;

        ctx.save();
        if (opts.title) {
            ctx.fillStyle = '#0f172a';
            ctx.font = `700 ${Math.max(9.5, sl(view, 14.5))}px "Noto Sans TC", Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText(opts.title, x + w / 2, y);
        }

        const padL = sl(view, 46, 28);
        const padR = sl(view, 16, 8);
        const padT = opts.title ? sl(view, 28, 18) : sl(view, 10, 6);
        const padB = sl(view, 34, 22);
        const gx = x + padL, gy = y + padT;
        const gw = Math.max(10, w - padL - padR);
        const gh = Math.max(10, h - padT - padB);

        // 水平淡格線與刻度
        const ticks = 4;
        ctx.font = `600 ${Math.max(7.5, sl(view, 10.5))}px ui-monospace, Menlo, monospace`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let i = 0; i <= ticks; i++) {
            const frac = i / ticks;
            const py = gy + gh * (1 - frac);
            ctx.strokeStyle = i === 0 ? '#334155' : 'rgba(148,163,184,0.3)';
            ctx.lineWidth = i === 0 ? Math.max(1.2, sl(view, 1.8)) : 1;
            ctx.beginPath();
            ctx.moveTo(gx, py);
            ctx.lineTo(gx + gw, py);
            ctx.stroke();

            ctx.fillStyle = '#64748b';
            const val = yMax * frac;
            ctx.fillText(val >= 10 ? val.toFixed(0) : val.toFixed(decimals === 0 ? 0 : 1), gx - sl(view, 6), py);
        }

        // y 軸線
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = Math.max(1.2, sl(view, 1.8));
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx, gy + gh);
        ctx.stroke();

        // 柱條
        const n = Math.max(1, items.length);
        const slotW = gw / n;
        const barW = Math.min(sl(view, 54), slotW * 0.58);
        for (let i = 0; i < n; i++) {
            const it = items[i];
            const val = Math.max(0, Number(it.value) || 0);
            const frac = Math.min(1, val / yMax);
            const bh = gh * frac;
            const bx = gx + slotW * (i + 0.5) - barW / 2;
            const by = gy + gh - bh;
            const col = it.color || '#2563eb';

            if (bh > 1) {
                rr(ctx, bx, by, barW, bh, Math.min(sl(view, 6, 3), bh / 2));
                ctx.fillStyle = col;
                ctx.fill();
            }

            // 柱頂數值
            ctx.fillStyle = '#0f172a';
            ctx.font = `700 ${Math.max(8, sl(view, 11.5))}px ui-monospace, Menlo, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(`${val.toFixed(decimals)}${unit ? ' ' + unit : ''}`, bx + barW / 2, by - sl(view, 4, 2));

            // 柱底標籤
            ctx.fillStyle = '#1e293b';
            ctx.font = `700 ${Math.max(8, sl(view, 12))}px "Noto Sans TC", Inter, sans-serif`;
            ctx.textBaseline = 'top';
            ctx.fillText(it.label || '', bx + barW / 2, gy + gh + sl(view, 7, 4));
            if (it.subLabel) {
                ctx.fillStyle = '#64748b';
                ctx.font = `600 ${Math.max(7, sl(view, 10))}px "Noto Sans TC", Inter, sans-serif`;
                ctx.fillText(it.subLabel, bx + barW / 2, gy + gh + sl(view, 21, 14));
            }
        }
        ctx.restore();
    }

    // ----------------------------------------------------------------------
    // 燈泡單元（支援實體／人教版示意、斷路標記、過載警示）
    // ----------------------------------------------------------------------
    function drawBulbUnit(p, view, realistic, cx, cy, state, opts) {
        opts = opts || {};
        const ctx = p.drawingContext;
        const X = sx(view, cx), Y = sy(view, cy);
        const halfSpan = opts.halfSpan || 56;
        const lx = sx(view, cx - halfSpan), rx = sx(view, cx + halfSpan);
        const open = !!opts.open;
        const over = !!opts.over;
        const glow = open ? 0 : Math.max(0, Math.min(1, Number(opts.glow != null ? opts.glow : (state && state.glow)) || 0));

        ctx.save();
        if (open) {
            // 斷開虛線引線
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = Math.max(1.5, sl(view, 2.5));
            ctx.setLineDash([sl(view, 5, 3), sl(view, 4, 2)]);
            ctx.beginPath();
            ctx.moveTo(lx, Y);
            ctx.lineTo(X - sl(view, 28), Y);
            ctx.moveTo(X + sl(view, 28), Y);
            ctx.lineTo(rx, Y);
            ctx.stroke();
            ctx.setLineDash([]);
        } else if (realistic) {
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = Math.max(2, sl(view, 3.8));
            ctx.beginPath();
            ctx.moveTo(lx, Y);
            ctx.lineTo(rx, Y);
            ctx.stroke();
        } else {
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = Math.max(1.5, sl(view, 2.5));
            ctx.beginPath();
            ctx.moveTo(lx, Y);
            ctx.lineTo(X - sl(view, 24, 12), Y);
            ctx.moveTo(X + sl(view, 24, 12), Y);
            ctx.lineTo(rx, Y);
            ctx.stroke();
        }

        if (realistic) {
            // 底座
            const bw = sl(view, 86), bh = sl(view, 30);
            rr(ctx, X - bw / 2, Y - sl(view, 4), bw, bh, sl(view, 6, 3));
            ctx.fillStyle = '#e2e8f0';
            ctx.fill();
            ctx.strokeStyle = open ? '#dc2626' : '#94a3b8';
            ctx.lineWidth = Math.max(1, sl(view, 1.3));
            ctx.stroke();

            // 螺口燈座
            const sw = sl(view, 28), sh = sl(view, 18);
            rr(ctx, X - sw / 2, Y - sl(view, 10), sw, sh, sl(view, 3, 2));
            const bg = ctx.createLinearGradient(X - sw / 2, 0, X + sw / 2, 0);
            bg.addColorStop(0, '#92400e');
            bg.addColorStop(0.5, '#fbbf24');
            bg.addColorStop(1, '#92400e');
            ctx.fillStyle = bg;
            ctx.fill();

            // 燈泡玻璃與發光暈
            const gx = X, gy = Y - sl(view, 29), gr = sl(view, 22, 11);
            if (glow > 0.02) {
                const hr = gr * (1.55 + glow * 1.45);
                const halo = ctx.createRadialGradient(gx, gy, gr * 0.15, gx, gy, hr);
                halo.addColorStop(0, `rgba(254, 249, 195, ${0.42 + glow * 0.5})`);
                halo.addColorStop(0.45, `rgba(251, 146, 60, ${0.18 + glow * 0.4})`);
                halo.addColorStop(1, 'rgba(251, 146, 60, 0)');
                ctx.fillStyle = halo;
                ctx.beginPath();
                ctx.arc(gx, gy, hr, 0, Math.PI * 2);
                ctx.fill();
            }

            if (over && !open) {
                ctx.strokeStyle = 'rgba(220, 38, 38, 0.7)';
                ctx.lineWidth = Math.max(1.5, sl(view, 2.2));
                ctx.setLineDash([sl(view, 4, 2), sl(view, 3, 2)]);
                ctx.beginPath();
                ctx.arc(gx, gy, gr + sl(view, 6), 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
            }

            const glassG = ctx.createRadialGradient(gx - gr * 0.3, gy - gr * 0.3, gr * 0.1, gx, gy, gr);
            glassG.addColorStop(0, glow > 0.04 ? `rgba(255,251,235,${0.72 + glow * 0.28})` : 'rgba(255,255,255,0.92)');
            glassG.addColorStop(1, glow > 0.04 ? `rgba(253,186,116,${0.32 + glow * 0.52})` : 'rgba(226,232,240,0.68)');
            ctx.fillStyle = glassG;
            ctx.beginPath();
            ctx.arc(gx, gy, gr, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = open ? '#dc2626' : '#64748b';
            ctx.lineWidth = Math.max(1, sl(view, 1.4));
            ctx.stroke();

            // 鎢絲
            ctx.strokeStyle = open ? '#dc2626'
                : (glow > 0.06 ? `rgb(255, ${Math.round(145 + glow * 105)}, ${Math.round(25 + glow * 170)})` : '#475569');
            ctx.lineWidth = Math.max(1.4, sl(view, 2.1));
            ctx.beginPath();
            ctx.moveTo(gx - sl(view, 7), gy + sl(view, 14));
            ctx.lineTo(gx - sl(view, 7), gy + sl(view, 2));
            if (open) {
                ctx.lineTo(gx - sl(view, 2.5), gy - sl(view, 4));
                ctx.moveTo(gx + sl(view, 2.5), gy - sl(view, 4));
            } else {
                ctx.lineTo(gx - sl(view, 3.5), gy - sl(view, 5));
                ctx.lineTo(gx, gy + sl(view, 2));
                ctx.lineTo(gx + sl(view, 3.5), gy - sl(view, 5));
            }
            ctx.lineTo(gx + sl(view, 7), gy + sl(view, 2));
            ctx.lineTo(gx + sl(view, 7), gy + sl(view, 14));
            ctx.stroke();

            const pr = sl(view, 5, 2.8);
            drawBindingPost(ctx, lx, Y, pr, '#d97706', !open);
            drawBindingPost(ctx, rx, Y, pr, '#d97706', !open);
        } else {
            // 人教版標準燈泡符號（圓圈內 ×）
            const R = sl(view, 24, 12);
            if (glow > 0.04) {
                const hr = R * (1.45 + glow * 0.95);
                const halo = ctx.createRadialGradient(X, Y, R * 0.35, X, Y, hr);
                halo.addColorStop(0, `rgba(253, 224, 71, ${0.32 + glow * 0.45})`);
                halo.addColorStop(1, 'rgba(253, 224, 71, 0)');
                ctx.fillStyle = halo;
                ctx.beginPath();
                ctx.arc(X, Y, hr, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.fillStyle = glow > 0.04 ? `rgba(254, 249, 195, ${0.6 + glow * 0.4})` : '#ffffff';
            ctx.strokeStyle = open ? '#dc2626' : (over ? '#dc2626' : '#0f172a');
            ctx.lineWidth = Math.max(1.5, sl(view, 2.4));
            ctx.beginPath();
            ctx.arc(X, Y, R, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            const d = R * 0.707;
            ctx.beginPath();
            ctx.moveTo(X - d, Y - d);
            ctx.lineTo(X + d, Y + d);
            ctx.moveTo(X + d, Y - d);
            ctx.lineTo(X - d, Y + d);
            ctx.stroke();
        }

        // 標籤（放在底座／圓圈下方）
        const ly = realistic ? Y + sl(view, 31) : Y + sl(view, 31);
        if (opts.label) {
            ctx.fillStyle = open ? '#dc2626' : '#0f172a';
            ctx.font = `700 ${Math.max(8.5, sl(view, 12))}px "Noto Sans TC", Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText(open ? `${opts.label}（斷路）` : opts.label, X, ly);
        }
        if (opts.subLabel) {
            ctx.fillStyle = over && !open ? '#dc2626' : '#475569';
            ctx.font = `700 ${Math.max(7.5, sl(view, 10.5))}px ui-monospace, Menlo, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText(opts.subLabel, X, ly + sl(view, 14));
        }
        ctx.restore();
    }

    // ----------------------------------------------------------------------
    // 滑動變阻器（4 接線柱 A/B/C/D：人教版標準）
    // ----------------------------------------------------------------------
    function rheostatPostPositions(cx, cy, w, h) {
        const halfW = w / 2;
        const topY = cy - h / 2 + 12;
        const botY = cy + h / 2 - 8;
        return {
            A: [cx - halfW + 10, botY], // 左下
            B: [cx + halfW - 10, botY], // 右下
            C: [cx - halfW + 10, topY], // 左上
            D: [cx + halfW - 10, topY], // 右上
        };
    }

    function drawRheostatRealistic(p, view, cx, cy, w, h, sliderPos, wiring, R_rh) {
        const ctx = p.drawingContext;
        const posts = rheostatPostPositions(cx, cy, w, h);
        const pos = Math.max(0, Math.min(1, Number(sliderPos) || 0));
        const bodyL = cx - w / 2 + 24;
        const bodyR = cx + w / 2 - 24;
        const bodyW = bodyR - bodyL;
        const bodyY = cy + 6;
        const bodyH = 40;
        const rodY = posts.C[1];
        const px = bodyL + bodyW * pos;

        const used = {
            A: wiring === 'left' || wiring === 'both_down',
            B: wiring === 'right' || wiring === 'both_down',
            C: wiring === 'left' || wiring === 'right' || wiring === 'both_up',
            D: wiring === 'both_up',
        };

        ctx.save();
        // 金屬底座板
        const bx = sx(view, cx - w / 2), by = sy(view, cy - h / 2 + 2);
        rr(ctx, bx, by, sl(view, w), sl(view, h - 4), sl(view, 8, 4));
        ctx.fillStyle = '#e2e8f0';
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = Math.max(1, sl(view, 1.4));
        ctx.stroke();

        // 上方金屬滑桿
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = Math.max(3, sl(view, 6));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx(view, posts.C[0]), sy(view, rodY));
        ctx.lineTo(sx(view, posts.D[0]), sy(view, rodY));
        ctx.stroke();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = Math.max(1, sl(view, 2));
        ctx.beginPath();
        ctx.moveTo(sx(view, posts.C[0]), sy(view, rodY - 1.2));
        ctx.lineTo(sx(view, posts.D[0]), sy(view, rodY - 1.2));
        ctx.stroke();

        // 瓷筒本體
        const cx0 = sx(view, bodyL), cy0 = sy(view, bodyY - bodyH / 2);
        rr(ctx, cx0, cy0, sl(view, bodyW), sl(view, bodyH), sl(view, 6, 3));
        ctx.fillStyle = '#f1f5f9';
        ctx.fill();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = Math.max(1, sl(view, 1.4));
        ctx.stroke();

        // 密繞電阻絲（有效接入段標橘紅）
        const coils = 22;
        for (let i = 0; i < coils; i++) {
            const frac = i / (coils - 1);
            const wx = sx(view, bodyL + 4 + (bodyW - 8) * frac);
            let active = false;
            if (wiring === 'left') active = frac <= pos + 0.02;
            else if (wiring === 'right') active = frac >= pos - 0.02;
            else if (wiring === 'both_down') active = true;
            ctx.strokeStyle = active ? '#ea580c' : '#94a3b8';
            ctx.lineWidth = Math.max(1.2, sl(view, active ? 2.5 : 1.7));
            ctx.beginPath();
            ctx.moveTo(wx, cy0 + sl(view, 2));
            ctx.lineTo(wx, cy0 + sl(view, bodyH - 2));
            ctx.stroke();
        }

        // 滑片 P
        const pxs = sx(view, px);
        const topR = sy(view, rodY);
        const botP = sy(view, bodyY - bodyH / 2 + 4);
        ctx.fillStyle = '#1e293b';
        rr(ctx, pxs - sl(view, 10), topR - sl(view, 7), sl(view, 20), sl(view, 14), sl(view, 3, 2));
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(pxs, botP + sl(view, 3));
        ctx.lineTo(pxs - sl(view, 6), topR + sl(view, 7));
        ctx.lineTo(pxs + sl(view, 6), topR + sl(view, 7));
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.font = `800 ${Math.max(8, sl(view, 11))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('P', pxs, topR - sl(view, 9));

        // 4 接線柱 A/B/C/D
        const pr = sl(view, 5.2, 3);
        const defs = [
            { k: 'A', pt: posts.A, col: '#dc2626', dy: -11 },
            { k: 'B', pt: posts.B, col: '#334155', dy: -11 },
            { k: 'C', pt: posts.C, col: '#dc2626', dy: 14 },
            { k: 'D', pt: posts.D, col: '#334155', dy: 14 },
        ];
        ctx.font = `800 ${Math.max(8, sl(view, 10.5))}px Inter, sans-serif`;
        ctx.textBaseline = 'middle';
        for (const d of defs) {
            const dx = sx(view, d.pt[0]), dy = sy(view, d.pt[1]);
            drawBindingPost(ctx, dx, dy, pr, used[d.k] ? '#dc2626' : '#64748b', used[d.k]);
            ctx.fillStyle = used[d.k] ? '#991b1b' : '#475569';
            ctx.fillText(d.k, dx, dy + sl(view, d.dy));
        }

        // 下方電阻讀數
        ctx.fillStyle = '#0f172a';
        ctx.font = `700 ${Math.max(8, sl(view, 11.5))}px ui-monospace, Menlo, monospace`;
        ctx.textBaseline = 'top';
        ctx.fillText(`R = ${(Number(R_rh) || 0).toFixed(1)} Ω`, sx(view, cx), sy(view, cy + h / 2 + 5));
        ctx.restore();
    }

    function drawRheostatSchematic(p, view, cx, cy, halfSpan, sliderPos, wiring, R_rh) {
        const ctx = p.drawingContext;
        const X = sx(view, cx), Y = sy(view, cy);
        const lx = sx(view, cx - halfSpan), rx = sx(view, cx + halfSpan);
        const boxW = sl(view, 88), boxH = sl(view, 28);
        const pos = Math.max(0, Math.min(1, Number(sliderPos) || 0));
        const px = X - boxW / 2 + boxW * pos;

        ctx.save();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1.5, sl(view, 2.5));
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // 左右引線
        ctx.beginPath();
        ctx.moveTo(lx, Y);
        ctx.lineTo(X - boxW / 2, Y);
        ctx.moveTo(X + boxW / 2, Y);
        ctx.lineTo(rx, Y);
        ctx.stroke();

        // 長方形電阻框
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(X - boxW / 2, Y - boxH / 2, boxW, boxH);
        ctx.strokeRect(X - boxW / 2, Y - boxH / 2, boxW, boxH);

        // 有效接入段著淡橘色
        if (wiring === 'left') {
            ctx.fillStyle = 'rgba(234,88,12,0.22)';
            ctx.fillRect(X - boxW / 2, Y - boxH / 2, boxW * pos, boxH);
        } else if (wiring === 'right') {
            ctx.fillStyle = 'rgba(234,88,12,0.22)';
            ctx.fillRect(px, Y - boxH / 2, boxW * (1 - pos), boxH);
        } else if (wiring === 'both_down') {
            ctx.fillStyle = 'rgba(234,88,12,0.22)';
            ctx.fillRect(X - boxW / 2, Y - boxH / 2, boxW, boxH);
        }

        // 上方垂直箭頭滑片 P
        const arrowTop = Y - boxH / 2 - sl(view, 24);
        const arrowBot = Y - boxH / 2;
        ctx.strokeStyle = wiring === 'both_up' ? '#dc2626' : '#0f172a';
        ctx.beginPath();
        ctx.moveTo(px, arrowTop);
        ctx.lineTo(px, arrowBot);
        ctx.stroke();
        ctx.fillStyle = wiring === 'both_up' ? '#dc2626' : '#0f172a';
        ctx.beginPath();
        ctx.moveTo(px, arrowBot);
        ctx.lineTo(px - sl(view, 5), arrowBot - sl(view, 7));
        ctx.lineTo(px + sl(view, 5), arrowBot - sl(view, 7));
        ctx.closePath();
        ctx.fill();

        // 若誤接兩上 C·D，上方短接線直接旁通
        if (wiring === 'both_up') {
            ctx.strokeStyle = '#dc2626';
            ctx.beginPath();
            ctx.moveTo(lx, Y);
            ctx.lineTo(lx, arrowTop);
            ctx.lineTo(rx, arrowTop);
            ctx.lineTo(rx, Y);
            ctx.stroke();
        }

        ctx.fillStyle = '#0f172a';
        ctx.font = `800 ${Math.max(8, sl(view, 11))}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText('P', px, arrowTop - sl(view, 3));

        ctx.fillStyle = wiring === 'both_up' || wiring === 'both_down' ? '#dc2626' : '#1e3a8a';
        ctx.font = `700 ${Math.max(8.5, sl(view, 12))}px ui-monospace, Menlo, monospace`;
        ctx.textBaseline = 'top';
        ctx.fillText(`R = ${(Number(R_rh) || 0).toFixed(1)} Ω`, X, Y + boxH / 2 + sl(view, 8));
        ctx.restore();
    }

    // ----------------------------------------------------------------------
    // 導體電阻絲樣本（影響電阻的因素）
    // ----------------------------------------------------------------------
    function drawWireSample(p, view, realistic, cx, cy, halfSpan, state) {
        const ctx = p.drawingContext;
        const X = sx(view, cx), Y = sy(view, cy);
        const lx = sx(view, cx - halfSpan), rx = sx(view, cx + halfSpan);
        const fracL = Math.max(0.22, Math.min(1, (Number(state.L) || 5) / 10));
        const wireHalf = (halfSpan - 16) * fracL;
        const thick = Math.max(2, Math.min(11, 1.5 + (Number(state.S) || 0.5) * 4.5));

        ctx.save();
        if (realistic) {
            // 實驗底座板
            const pw = sl(view, halfSpan * 2 + 12), ph = sl(view, 64);
            rr(ctx, X - pw / 2, Y - ph / 2, pw, ph, sl(view, 8, 4));
            ctx.fillStyle = '#e2e8f0';
            ctx.fill();
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = Math.max(1, sl(view, 1.4));
            ctx.stroke();

            // 導電夾線連至金屬絲兩端
            const wxL = sx(view, cx - wireHalf), wxR = sx(view, cx + wireHalf);
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = Math.max(1.6, sl(view, 3));
            ctx.beginPath();
            ctx.moveTo(lx, Y); ctx.lineTo(wxL, Y);
            ctx.moveTo(wxR, Y); ctx.lineTo(rx, Y);
            ctx.stroke();

            // 實際導體絲（隨 L 變長、隨 S 變粗、隨材質變色）
            ctx.strokeStyle = state.col || '#475569';
            ctx.lineWidth = sl(view, thick, 2);
            ctx.lineCap = 'butt';
            ctx.beginPath();
            ctx.moveTo(wxL, Y);
            ctx.lineTo(wxR, Y);
            ctx.stroke();

            // 鱷魚夾標記
            drawBindingPost(ctx, lx, Y, sl(view, 5.2, 3), '#d97706', true);
            drawBindingPost(ctx, rx, Y, sl(view, 5.2, 3), '#d97706', true);
            drawBindingPost(ctx, wxL, Y, sl(view, 3.6, 2), '#b45309', false);
            drawBindingPost(ctx, wxR, Y, sl(view, 3.6, 2), '#b45309', false);
        } else {
            const boxW = sl(view, 80), boxH = sl(view, 28);
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = Math.max(1.5, sl(view, 2.5));
            ctx.beginPath();
            ctx.moveTo(lx, Y); ctx.lineTo(X - boxW / 2, Y);
            ctx.moveTo(X + boxW / 2, Y); ctx.lineTo(rx, Y);
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(X - boxW / 2, Y - boxH / 2, boxW, boxH);
            ctx.strokeRect(X - boxW / 2, Y - boxH / 2, boxW, boxH);
        }

        ctx.fillStyle = '#0f172a';
        ctx.font = `700 ${Math.max(8, sl(view, 11.5))}px "Noto Sans TC", Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(`${state.matName}（L=${state.L.toFixed(0)}m, S=${state.S.toFixed(1)}mm²）`, X, Y + sl(view, 37));
        ctx.fillStyle = '#1e3a8a';
        ctx.font = `700 ${Math.max(8, sl(view, 11.5))}px ui-monospace, Menlo, monospace`;
        ctx.fillText(`R = ${state.R_wire.toFixed(2)} Ω`, X, Y + sl(view, 52));
        ctx.restore();
    }

    return {
        attachViewToggle,
        drawStageFrame,
        drawGraphCard,
        drawWirePath,
        drawCurrentFlow,
        drawJunction,
        drawBarChart,
        drawBulbUnit,
        meterPostPositions,
        rheostatPostPositions,
        drawPowerSupply,
        drawAnalogMeter,
        drawRealisticComponent,
        drawRheostatRealistic,
        drawRheostatSchematic,
        drawWireSample,
        drawSchematicSource,
        drawSchematicMeter,
        drawSchematicComponent,
    };
})();
