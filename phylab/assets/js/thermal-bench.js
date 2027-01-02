/**
 * 🔬 ThermalBench — 熱學真實感雙視角共用繪圖與 UI 工具（無 p5 生命週期）
 *
 * 與 `thermal-scene.js` 協作，為 5 頁熱學實驗提供統一的：
 *   1. 「實體視角 ↔ 示意圖（微觀視角）」一鍵雙鈕切換 UI（掛接 #viewSelect，live 不重設）
 *   2. 舞台背景（實體暖木紋實驗桌檯面 vs 潔淨教科書紙格）
 *   3. 圓柱金屬棒光澤與水浴／冷浴／溫度顯示器
 *   4. 對流玻璃箱鋁框、電熱線圈與散熱鰭片
 *   5. 四材質立體金屬罐（啞黑、白漆、灰漆、高光鏡面鋁）與紅外線波動射線
 *   6. 硼矽玻璃燒杯、陶瓷電熱盤、冰塊晶格與蒸氣柔霧
 *   7. 透明活塞汽缸、黃銅砝碼、鎖扣插銷與類比指針壓力錶
 *
 * 注意：原生 2D context 繪圖一律包在 ctx.save()/ctx.restore() 內，
 * 不與 p5 的 fill/stroke 快取交叉呼叫。
 */
var ThermalBench = (function () {
    'use strict';

    let styled = false;
    function injectStyles() {
        if (styled || typeof document === 'undefined' || !document.head) return;
        styled = true;
        const s = document.createElement('style');
        s.textContent = `
          .tb-seg {
            display: grid; grid-template-columns: 1fr 1fr; gap: 3px;
            padding: 3px; border-radius: 6px;
            background: #eef2f6; border: 1px solid #cbd5e1;
          }
          .tb-seg button {
            appearance: none; cursor: pointer; border: 0; background: transparent;
            color: #475569; padding: 6px 6px; border-radius: 4px;
            font-family: inherit; font-weight: 700; font-size: 0.78rem;
            transition: background 0.14s ease, color 0.14s ease;
            white-space: nowrap;
          }
          .tb-seg button:hover { color: #0f172a; background: rgba(255,255,255,0.65); }
          .tb-seg button.is-on { background: #0f766e; color: #fff; box-shadow: 0 1px 2px rgba(15,23,42,0.16); }
          .tb-float-bar {
            position: absolute; top: 10px; left: 10px; z-index: 6;
            display: inline-flex; align-items: center; gap: 6px;
            padding: 3px; border-radius: 999px;
            background: rgba(255,255,255,0.92);
            border: 1px solid rgba(15,23,42,0.14);
            box-shadow: 0 4px 12px rgba(15,23,42,0.08);
            backdrop-filter: blur(6px);
          }
          .tb-float-bar button {
            appearance: none; cursor: pointer; border: 0; background: transparent;
            color: #475569; padding: 4px 11px; border-radius: 999px;
            font-family: "Noto Sans TC", Inter, sans-serif; font-weight: 700; font-size: 11.5px;
            transition: background 0.14s ease, color 0.14s ease;
          }
          .tb-float-bar button.is-on { background: #0f766e; color: #fff; }
          .tb-float-bar button[data-view="schematic"].is-on { background: #1e3a5f; color: #fff; }
          body.lab-shell-body .ls-formula-box .katex { font-size: 0.86em !important; }
          body.lab-shell-body .ls-formula-box .katex-display { margin: 0.25em 0 !important; }
          @media (max-width: 640px) {
            .tb-float-bar { top: 6px; left: 6px; padding: 2px; gap: 3px; }
            .tb-float-bar button { padding: 3px 8px; font-size: 10.5px; }
          }
        `;
        document.head.appendChild(s);
    }

    /**
     * 把 `buildPanel()` 產生的 `#viewSelect` 升級成控制欄雙鈕＋舞台左上膠囊雙鈕。
     * 兩個介面都透過 `el.value = v; el.dispatchEvent(new Event('change'))`
     * 走原始 `live: true` 下拉事件，確保 `LabScene` 狀態完全一致、不重設模擬。
     */
    function attachViewToggle(labels) {
        if (typeof document === 'undefined') return;
        injectStyles();
        const L = labels || { realistic: '實體視角', schematic: '示意圖' };
        const sel = document.getElementById('viewSelect');
        if (!sel || sel.dataset.tbUpgraded) return;
        sel.dataset.tbUpgraded = '1';
        sel.style.display = 'none';

        const seg = document.createElement('div');
        seg.className = 'tb-seg';
        seg.innerHTML = `<button type="button" data-view="realistic">${L.realistic}</button>`
                      + `<button type="button" data-view="schematic">${L.schematic}</button>`;
        sel.parentNode.appendChild(seg);

        // 舞台左上浮動膠囊（手機也方便一鍵切換）
        const wrap = document.querySelector('.ls-stage .canvas-wrapper');
        let bar = null;
        if (wrap) {
            bar = document.createElement('div');
            bar.className = 'tb-float-bar';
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

    /** 圓角矩形路徑 helper（避免相容性問題） */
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

    /** 雙視角實驗舞台背景 */
    function drawLabBackdrop(p, view, realistic, benchY) {
        const ctx = p.drawingContext;
        const x0 = sx(view, 12), y0 = sy(view, 12);
        const w = sl(view, 876), h = sl(view, 790);
        const rad = sl(view, 14, 6);
        ctx.save();
        rr(ctx, x0, y0, w, h, rad);
        ctx.clip();

        if (realistic) {
            // 柔和實驗室背景牆
            const bg = ctx.createLinearGradient(x0, y0, x0, y0 + h);
            bg.addColorStop(0, '#f3f6fa');
            bg.addColorStop(0.65, '#e8eef5');
            bg.addColorStop(1, '#dce5ef');
            ctx.fillStyle = bg;
            ctx.fillRect(x0, y0, w, h);

            // 細微點陣牆面質感
            ctx.fillStyle = 'rgba(100,116,139,0.09)';
            const step = Math.max(16, sl(view, 32));
            for (let gx = x0 + step * 0.5; gx < x0 + w; gx += step) {
                for (let gy = y0 + step * 0.5; gy < y0 + h; gy += step) {
                    ctx.beginPath();
                    ctx.arc(gx, gy, Math.max(0.8, sl(view, 1.1)), 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            // 實驗桌檯面（選填，預設於上部實驗區底部）
            if (benchY != null) {
                const by = sy(view, benchY);
                const bh = sl(view, 22);
                const tg = ctx.createLinearGradient(0, by, 0, by + bh);
                tg.addColorStop(0, '#d8c3a5');
                tg.addColorStop(0.28, '#c5a57e');
                tg.addColorStop(1, '#9c7a54');
                ctx.fillStyle = tg;
                ctx.fillRect(x0, by, w, bh);
                ctx.fillStyle = 'rgba(255,255,255,0.35)';
                ctx.fillRect(x0, by, w, Math.max(1.5, sl(view, 2.5)));
                ctx.fillStyle = 'rgba(15,23,42,0.12)';
                ctx.fillRect(x0, by + bh, w, sl(view, 6));
            }
        } else {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x0, y0, w, h);
            ctx.strokeStyle = 'rgba(148,163,184,0.18)';
            ctx.lineWidth = 1;
            const step = Math.max(16, sl(view, 36));
            for (let gx = x0; gx < x0 + w; gx += step) {
                ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y0 + h); ctx.stroke();
            }
            for (let gy = y0; gy < y0 + h; gy += step) {
                ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + w, gy); ctx.stroke();
            }
        }

        // 外框
        rr(ctx, x0, y0, w, h, rad);
        ctx.strokeStyle = realistic ? 'rgba(100,116,139,0.28)' : 'rgba(148,163,184,0.38)';
        ctx.lineWidth = Math.max(1, sl(view, 1.4));
        ctx.stroke();
        ctx.restore();
    }

    /** 圖表區白色襯卡（讓曲線在實驗室背景上清晰銳利） */
    function drawChartCard(p, view, g, opts) {
        const ctx = p.drawingContext;
        const padL = (opts && opts.padL) || 56;
        const padR = (opts && opts.padR) || 28;
        const padT = (opts && opts.padT) || 52;
        const padB = (opts && opts.padB) || 44;
        const x = sx(view, g.x - padL), y = sy(view, g.y - padT);
        const w = sl(view, g.w + padL + padR), h = sl(view, g.h + padT + padB);
        ctx.save();
        ctx.shadowColor = 'rgba(15,23,42,0.08)';
        ctx.shadowBlur = sl(view, 12);
        ctx.shadowOffsetY = sl(view, 3);
        rr(ctx, x, y, w, h, sl(view, 10, 4));
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
    }

    /** 實體水浴槽（恆溫熱源／冷源） */
    function drawBathTank(p, view, r, T, tmin, tmax, label, isHot, t) {
        const ctx = p.drawingContext;
        const x = sx(view, r.x), y = sy(view, r.y);
        const w = sl(view, r.w), h = sl(view, r.h);
        const rad = sl(view, 8, 3);
        const waterCol = ThermalScene.tempColor(T, tmin, tmax);
        const rgb = `${waterCol[0]},${waterCol[1]},${waterCol[2]}`;

        ctx.save();
        // 陰影
        ctx.fillStyle = 'rgba(15,23,42,0.14)';
        rr(ctx, x + sl(view, 3), y + sl(view, 6), w, h, rad);
        ctx.fill();

        // 玻璃槽體
        const gWall = ctx.createLinearGradient(x, y, x + w, y);
        gWall.addColorStop(0, '#cbd5e1');
        gWall.addColorStop(0.18, '#f8fafc');
        gWall.addColorStop(0.82, '#e2e8f0');
        gWall.addColorStop(1, '#94a3b8');
        rr(ctx, x, y, w, h, rad);
        ctx.fillStyle = gWall;
        ctx.fill();

        // 槽內水液
        const pad = sl(view, 6, 2);
        const topY = y + sl(view, 18);
        const wh = h - sl(view, 24);
        const wg = ctx.createLinearGradient(x, topY, x, topY + wh);
        wg.addColorStop(0, `rgba(${rgb},0.78)`);
        wg.addColorStop(1, `rgba(${rgb},0.96)`);
        rr(ctx, x + pad, topY, w - pad * 2, wh, sl(view, 4, 2));
        ctx.fillStyle = wg;
        ctx.fill();

        // 內部加熱線圈 / 冰塊細節
        if (isHot) {
            ctx.strokeStyle = 'rgba(254,240,138,0.85)';
            ctx.lineWidth = Math.max(1.5, sl(view, 2.4));
            ctx.beginPath();
            const cy = y + h - sl(view, 22);
            for (let i = 0; i <= 5; i++) {
                const cx = x + pad + sl(view, 8) + i * (w - pad * 2 - sl(view, 16)) / 5;
                if (i === 0) ctx.moveTo(cx, cy);
                else ctx.lineTo(cx, cy + (i % 2 ? -sl(view, 7) : sl(view, 7)));
            }
            ctx.stroke();
        } else {
            // 漂浮冰塊
            ctx.fillStyle = 'rgba(240,249,255,0.86)';
            ctx.strokeStyle = 'rgba(125,211,252,0.8)';
            ctx.lineWidth = 1;
            for (let i = 0; i < 3; i++) {
                const ix = x + pad + sl(view, 8 + i * 20);
                const iy = topY + sl(view, 6 + (i % 2) * 8 + Math.sin((t || 0) * 1.6 + i) * 1.5);
                rr(ctx, ix, iy, sl(view, 17), sl(view, 12), sl(view, 2));
                ctx.fill();
                ctx.stroke();
            }
        }

        // 頂部金屬蓋邊與玻璃高光
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(x + sl(view, 9), y + sl(view, 10), sl(view, 7), h - sl(view, 20));
        rr(ctx, x, y, w, h, rad);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = Math.max(1.2, sl(view, 2));
        ctx.stroke();

        // 迷你數位溫控螢幕（貼在槽體前緣底部）
        const dw = w - sl(view, 14), dh = sl(view, 22);
        const dx = x + (w - dw) / 2, dy = y + h + sl(view, 7);
        rr(ctx, dx, dy, dw, dh, sl(view, 4, 2));
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.fillStyle = isHot ? '#fb923c' : '#38bdf8';
        ctx.font = `700 ${Math.max(8, sl(view, 12))}px "IBM Plex Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${T.toFixed(0)}°C`, dx + dw / 2, dy + dh / 2);
        ctx.restore();
    }

    /** 實體圓柱棒材（支援銅／鋁／鐵／不鏽鋼／玻璃／木材）並疊合透明熱像層 */
    function drawRealisticRod(p, view, r, matStyle, T, tmin, tmax, showThermalTint) {
        const ctx = p.drawingContext;
        const x = sx(view, r.x), y = sy(view, r.y);
        const w = sl(view, r.w), h = sl(view, r.h);

        ctx.save();
        // 棒子投影
        ctx.fillStyle = 'rgba(15,23,42,0.16)';
        ctx.fillRect(x, y + h + sl(view, 3), w, sl(view, 10));

        // 材質圓柱立體漸層
        const mg = ctx.createLinearGradient(0, y, 0, y + h);
        mg.addColorStop(0, matStyle.top);
        mg.addColorStop(0.24, matStyle.sheen);
        mg.addColorStop(0.54, matStyle.mid);
        mg.addColorStop(1, matStyle.bot);
        ctx.fillStyle = mg;
        ctx.fillRect(x, y, w, h);

        // 木紋細節
        if (matStyle.grain) {
            ctx.strokeStyle = 'rgba(84,48,18,0.22)';
            ctx.lineWidth = Math.max(1, sl(view, 1.3));
            for (let i = 1; i <= 5; i++) {
                const gy = y + h * (i / 6);
                ctx.beginPath();
                ctx.moveTo(x, gy);
                for (let k = 1; k <= 8; k++) {
                    ctx.lineTo(x + w * k / 8, gy + Math.sin(k * 1.4 + i) * sl(view, 2.5));
                }
                ctx.stroke();
            }
        }

        // 熱像色帶半透明覆蓋（讓真實金屬質感與溫度分布同時呈現！）
        if (showThermalTint && T && T.length) {
            const steps = 96;
            const sw = w / steps;
            for (let i = 0; i < steps; i++) {
                const idx = Math.min(T.length - 1, Math.floor((i + 0.5) / steps * T.length));
                const c = ThermalScene.tempColor(T[idx], tmin, tmax);
                ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},0.52)`;
                ctx.fillRect(x + i * sw, y, sw + 1, h);
            }
            // 再補一層細窄高光，保住圓柱立體感
            const hg = ctx.createLinearGradient(0, y, 0, y + h * 0.36);
            hg.addColorStop(0, 'rgba(255,255,255,0.42)');
            hg.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = hg;
            ctx.fillRect(x, y, w, h * 0.36);
        }

        // 左右連接法蘭環
        ctx.fillStyle = '#475569';
        ctx.fillRect(x - sl(view, 4), y - sl(view, 5), sl(view, 9), h + sl(view, 10));
        ctx.fillRect(x + w - sl(view, 5), y - sl(view, 5), sl(view, 9), h + sl(view, 10));

        // 邊框
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = Math.max(1.2, sl(view, 1.6));
        ctx.strokeRect(x, y, w, h);
        ctx.restore();
    }

    /** 實體對流玻璃箱外框（含上下散熱鰭片與加熱線圈） */
    function drawConvectionHousing(p, view, cell, cold, hot, glow) {
        const ctx = p.drawingContext;
        const cx = sx(view, cell.x), cy = sy(view, cell.y);
        const cw = sl(view, cell.w), ch = sl(view, cell.h);
        const hy = sy(view, hot.y), hh = sl(view, hot.h);
        const ky = sy(view, cold.y), kh = sl(view, cold.h);

        ctx.save();
        // 上方冷板散熱鰭片
        const finCount = 24;
        ctx.fillStyle = '#94a3b8';
        for (let i = 0; i < finCount; i++) {
            const fx = cx + sl(view, 8) + i * (cw - sl(view, 16)) / finCount;
            ctx.fillRect(fx, ky - sl(view, 9), sl(view, 6), sl(view, 9));
        }

        // 下方電熱線圈紅光
        const coilCol = `rgba(239,68,68,${(0.28 + 0.65 * glow).toFixed(2)})`;
        ctx.shadowColor = `rgba(249,115,22,${(0.45 * glow).toFixed(2)})`;
        ctx.shadowBlur = sl(view, 10 + 12 * glow);
        ctx.fillStyle = coilCol;
        const nCoil = 12;
        for (let i = 0; i < nCoil; i++) {
            const rx = cx + sl(view, 18) + i * (cw - sl(view, 36)) / (nCoil - 1);
            ctx.beginPath();
            ctx.arc(rx, hy + hh * 0.55, sl(view, 4.5), 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.shadowColor = 'transparent';

        // 玻璃箱反光斜帶
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.moveTo(cx + sl(view, 28), cy);
        ctx.lineTo(cx + sl(view, 92), cy);
        ctx.lineTo(cx + sl(view, 46), cy + ch);
        ctx.lineTo(cx + sl(view, 6), cy + ch);
        ctx.closePath();
        ctx.fill();

        // 鋁合金四框壓條
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = Math.max(2, sl(view, 3.2));
        ctx.strokeRect(cx, cy, cw, ch);
        ctx.restore();
    }

    /** 實體圓柱金屬罐（四種塗裝質感：啞黑／白漆／灰漆／鏡面拋光鋁） */
    function drawRealisticCan(p, view, x, y, w, h, style, edgeCol) {
        const ctx = p.drawingContext;
        const px = sx(view, x), py = sy(view, y);
        const pw = sl(view, w), ph = sl(view, h);
        const rx = pw / 2, ry = sl(view, 9, 4);

        ctx.save();
        // 桌面投影
        ctx.fillStyle = 'rgba(15,23,42,0.18)';
        ctx.beginPath();
        ctx.ellipse(px + pw / 2 + sl(view, 4), py + ph + sl(view, 3), rx * 1.08, ry * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();

        // 罐身圓柱漸層
        const g = ctx.createLinearGradient(px, py, px + pw, py);
        if (style.mirror) {
            g.addColorStop(0, '#475569');
            g.addColorStop(0.18, '#e2e8f0');
            g.addColorStop(0.32, '#ffffff');
            g.addColorStop(0.45, '#94a3b8');
            g.addColorStop(0.72, '#f1f5f9');
            g.addColorStop(0.90, '#64748b');
            g.addColorStop(1, '#334155');
        } else {
            g.addColorStop(0, style.bodyL);
            g.addColorStop(0.32, style.bodyM);
            g.addColorStop(0.72, style.bodyM);
            g.addColorStop(1, style.bodyR);
        }
        ctx.fillStyle = g;
        rr(ctx, px, py, pw, ph, sl(view, 8, 3));
        ctx.fill();

        // 側邊垂直高光
        ctx.fillStyle = style.spec;
        ctx.fillRect(px + pw * 0.22, py + sl(view, 14), pw * (style.mirror ? 0.14 : 0.10), ph - sl(view, 22));

        // 底部弧度
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.beginPath();
        ctx.ellipse(px + pw / 2, py + ph - sl(view, 3), rx * 0.96, ry * 0.6, 0, 0, Math.PI);
        ctx.fill();

        // 頂蓋金屬環＋橡皮塞
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.ellipse(px + pw / 2, py + sl(view, 4), rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.ellipse(px + pw / 2, py + sl(view, 4), rx * 0.80, ry * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();

        // 曲線識別色邊框（把罐子與下方曲線對應起來）
        rr(ctx, px, py, pw, ph, sl(view, 8, 3));
        ctx.strokeStyle = `rgb(${edgeCol[0]},${edgeCol[1]},${edgeCol[2]})`;
        ctx.lineWidth = Math.max(1.8, sl(view, 2.8));
        ctx.stroke();
        ctx.restore();
    }

    /** 紅外線波動射線（條數固定，長度與振幅反映淨輻射功率） */
    function drawIRWaves(p, view, x, y, w, h, f, col, t) {
        const ctx = p.drawingContext;
        const cx = x + w / 2, cy = y + h / 2, hw = w / 2, hh = h / 2;
        const n = 10;
        const len = 6 + 26 * Math.max(0, Math.min(1, f));
        const amp = 1.4 + 3.4 * Math.max(0, Math.min(1, f));
        const phase = (t || 0) * 6.5;

        ctx.save();
        ctx.strokeStyle = `rgba(${col[0]},${col[1]},${col[2]},${(0.45 + 0.5 * f).toFixed(2)})`;
        ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
        ctx.lineWidth = Math.max(1.3, sl(view, 1.9));
        ctx.lineCap = 'round';
        for (let i = 0; i < n; i++) {
            const a = 2 * Math.PI * i / n + Math.PI / n;
            const dx = Math.cos(a), dy = Math.sin(a);
            const k = Math.min(hw / Math.max(1e-9, Math.abs(dx)),
                               hh / Math.max(1e-9, Math.abs(dy)));
            const ox = cx + dx * k, oy = cy + dy * k;
            const nx = -dy, ny = dx;
            const segs = 12;
            ctx.beginPath();
            for (let s = 0; s <= segs; s++) {
                const u = s / segs;
                const d = u * len;
                const off = Math.sin(u * Math.PI * 3.5 - phase) * amp * Math.sin(u * Math.PI);
                const wx = sx(view, ox + dx * d + nx * off);
                const wy = sy(view, oy + dy * d + ny * off);
                if (s === 0) ctx.moveTo(wx, wy);
                else ctx.lineTo(wx, wy);
            }
            ctx.stroke();
            // 箭頭尖端
            const tx = sx(view, ox + dx * len), ty = sy(view, oy + dy * len);
            const hs = sl(view, 4.5, 2.5);
            ctx.beginPath();
            ctx.moveTo(tx + dx * hs * 0.6, ty + dy * hs * 0.6);
            ctx.lineTo(tx - dx * hs + nx * hs * 0.6, ty - dy * hs + ny * hs * 0.6);
            ctx.lineTo(tx - dx * hs - nx * hs * 0.6, ty - dy * hs - ny * hs * 0.6);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }

    /** 實體燒杯與電熱板（含刻度、玻璃反光與電熱線圈紅光） */
    function drawRealisticBeakerPlate(p, view, beaker, plate, glow) {
        const ctx = p.drawingContext;
        const bx0 = sx(view, beaker.x0), bx1 = sx(view, beaker.x1);
        const bt = sy(view, beaker.top), bb = sy(view, beaker.bot);
        const bw = bx1 - bx0, bh = bb - bt;
        const px0 = sx(view, plate.x0), py = sy(view, plate.y);
        const pw = sl(view, plate.x1 - plate.x0), ph = sl(view, plate.h);

        ctx.save();
        // 電熱板底座與發光紅盤
        const pg = ctx.createLinearGradient(px0, py, px0, py + ph);
        pg.addColorStop(0, '#475569');
        pg.addColorStop(1, '#1e293b');
        rr(ctx, px0, py, pw, ph, sl(view, 6, 3));
        ctx.fillStyle = pg;
        ctx.fill();
        // 發光熱盤
        ctx.shadowColor = `rgba(239,68,68,${(0.75 * glow).toFixed(2)})`;
        ctx.shadowBlur = sl(view, 14 * glow + 4);
        ctx.fillStyle = `rgba(249,115,22,${(0.28 + 0.72 * glow).toFixed(2)})`;
        ctx.fillRect(px0 + sl(view, 22), py - sl(view, 2), pw - sl(view, 44), sl(view, 6));
        ctx.shadowColor = 'transparent';

        // 玻璃杯體淡青底＋反光條
        const gg = ctx.createLinearGradient(bx0, bt, bx1, bt);
        gg.addColorStop(0, 'rgba(224,242,254,0.45)');
        gg.addColorStop(0.14, 'rgba(255,255,255,0.68)');
        gg.addColorStop(0.84, 'rgba(224,242,254,0.18)');
        gg.addColorStop(1, 'rgba(186,230,253,0.40)');
        ctx.fillStyle = gg;
        rr(ctx, bx0, bt, bw, bh, sl(view, 10, 4));
        ctx.fill();

        // 刻度線
        ctx.strokeStyle = 'rgba(71,85,105,0.45)';
        ctx.lineWidth = Math.max(1, sl(view, 1.2));
        for (let i = 1; i <= 5; i++) {
            const ky = bb - (bh * 0.14 * i);
            ctx.beginPath();
            ctx.moveTo(bx0 + sl(view, 8), ky);
            ctx.lineTo(bx0 + sl(view, i % 2 ? 22 : 16), ky);
            ctx.stroke();
        }

        // 杯緣與輪廓
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = Math.max(1.8, sl(view, 2.8));
        ctx.beginPath();
        ctx.moveTo(bx0 - sl(view, 6), bt);
        ctx.lineTo(bx0, bt + sl(view, 6));
        ctx.lineTo(bx0, bb - sl(view, 6));
        ctx.quadraticCurveTo(bx0, bb, bx0 + sl(view, 6), bb);
        ctx.lineTo(bx1 - sl(view, 6), bb);
        ctx.quadraticCurveTo(bx1, bb, bx1, bb - sl(view, 6));
        ctx.lineTo(bx1, bt + sl(view, 6));
        ctx.lineTo(bx1 + sl(view, 6), bt);
        ctx.stroke();
        ctx.restore();
    }

    /** 實體活塞汽缸（透明玻璃、金屬活塞、密封圈、黃銅砝碼、鎖銷、壓力錶） */
    function drawRealisticCylinder(p, view, cyl, vFrac, o) {
        const ctx = p.drawingContext;
        const wall = o.wall || 11;
        const f = Math.max(0.04, Math.min(1, vFrac));
        const gasH = cyl.h * f;
        const gasTop = cyl.yBottom - gasH;

        const px = sx(view, cyl.x - cyl.w / 2);
        const py = sy(view, cyl.yBottom);
        const pw = sl(view, cyl.w), ph = sl(view, cyl.h), W = sl(view, wall);
        const topY = sy(view, gasTop);
        const col = ThermalScene.tempColor(o.T, o.Tmin, o.Tmax);

        ctx.save();
        // 汽缸投影
        ctx.fillStyle = 'rgba(15,23,42,0.16)';
        ctx.fillRect(px + sl(view, 4), py + sl(view, 6), pw, W + sl(view, 6));

        // 氣體內腔溫度光暈
        const cg = ctx.createLinearGradient(px + W, topY, px + pw - W, topY);
        cg.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},0.22)`);
        cg.addColorStop(0.5, `rgba(${col[0]},${col[1]},${col[2]},0.10)`);
        cg.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0.24)`);
        ctx.fillStyle = cg;
        ctx.fillRect(px + W, topY, pw - W * 2, sl(view, gasH));

        // 玻璃缸壁（帶高光反射）
        const wg = ctx.createLinearGradient(px, 0, px + W, 0);
        wg.addColorStop(0, '#64748b'); wg.addColorStop(0.5, '#e2e8f0'); wg.addColorStop(1, '#94a3b8');
        ctx.fillStyle = wg;
        ctx.fillRect(px, py - ph, W, ph);
        ctx.fillRect(px + pw - W, py - ph, W, ph);
        ctx.fillRect(px - sl(view, 8), py, pw + sl(view, 16), W + sl(view, 4));

        // 撞擊發光（壓力強度映射）
        if (o.hitGlow > 0.01) {
            ctx.fillStyle = `rgba(234,88,12,${(0.18 + 0.50 * o.hitGlow).toFixed(2)})`;
            ctx.fillRect(px, topY, W, py - topY);
            ctx.fillRect(px + pw - W, topY, W, py - topY);
        }

        // 活塞本體（鋁合金圓盤＋上下橡膠密封圈）
        const pH = sl(view, 22);
        const pg = ctx.createLinearGradient(px, topY - pH, px + pw, topY - pH);
        pg.addColorStop(0, '#475569'); pg.addColorStop(0.35, '#cbd5e1'); pg.addColorStop(0.65, '#94a3b8'); pg.addColorStop(1, '#334155');
        ctx.fillStyle = pg;
        ctx.fillRect(px + sl(view, 2), topY - pH, pw - sl(view, 4), pH);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(px + sl(view, 2), topY - pH + sl(view, 3), pw - sl(view, 4), sl(view, 3));
        ctx.fillRect(px + sl(view, 2), topY - sl(view, 6), pw - sl(view, 4), sl(view, 3));
        // 活塞桿
        const rg = ctx.createLinearGradient(px + pw / 2 - sl(view, 6), 0, px + pw / 2 + sl(view, 6), 0);
        rg.addColorStop(0, '#64748b'); rg.addColorStop(0.45, '#f8fafc'); rg.addColorStop(1, '#475569');
        ctx.fillStyle = rg;
        ctx.fillRect(px + pw / 2 - sl(view, 6), topY - pH - sl(view, 38), sl(view, 12), sl(view, 38));
        ctx.fillStyle = '#334155';
        rr(ctx, px + pw / 2 - sl(view, 24), topY - pH - sl(view, 44), sl(view, 48), sl(view, 8), sl(view, 3));
        ctx.fill();

        // 等壓模式：黃銅砝碼壓在活塞頂端
        if (o.mode === 'charles') {
            const wg2 = ctx.createLinearGradient(px + pw * 0.25, 0, px + pw * 0.75, 0);
            wg2.addColorStop(0, '#92400e'); wg2.addColorStop(0.45, '#fde68a'); wg2.addColorStop(1, '#b45309');
            ctx.fillStyle = wg2;
            rr(ctx, px + pw * 0.16, topY - pH - sl(view, 20), sl(view, 42), sl(view, 20), sl(view, 3));
            ctx.fill();
            rr(ctx, px + pw * 0.62, topY - pH - sl(view, 20), sl(view, 42), sl(view, 20), sl(view, 3));
            ctx.fill();
            ctx.strokeStyle = '#78350f';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
        // 等容模式：左右鋼製鎖銷卡住活塞
        if (o.mode === 'pressure') {
            ctx.fillStyle = '#dc2626';
            ctx.fillRect(px - sl(view, 12), topY - pH * 0.65, sl(view, 20), sl(view, 7));
            ctx.fillRect(px + pw - sl(view, 8), topY - pH * 0.65, sl(view, 20), sl(view, 7));
        }

        // 外框
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = Math.max(1.2, sl(view, 1.8));
        ctx.strokeRect(px + sl(view, 2), topY - pH, pw - sl(view, 4), pH);
        ctx.restore();
    }

    /** 類比指針壓力錶（掛接在汽缸旁） */
    function drawPressureGauge(p, view, cx, cy, r, p_kPa, pMax_kPa, pipeToX, pipeToY) {
        const ctx = p.drawingContext;
        const x = sx(view, cx), y = sy(view, cy), R = sl(view, r);
        ctx.save();
        // 連通細銅管
        if (pipeToX != null && pipeToY != null) {
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = Math.max(2.5, sl(view, 4.5));
            ctx.beginPath();
            ctx.moveTo(x, y + R);
            ctx.lineTo(x, sy(view, pipeToY));
            ctx.lineTo(sx(view, pipeToX), sy(view, pipeToY));
            ctx.stroke();
        }
        // 錶殼
        ctx.fillStyle = 'rgba(15,23,42,0.16)';
        ctx.beginPath(); ctx.arc(x + sl(view, 2), y + sl(view, 3), R + sl(view, 4), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.beginPath(); ctx.arc(x, y, R + sl(view, 4), 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();

        // 刻度
        for (let i = 0; i <= 10; i++) {
            const ang = (-225 + i * 27) * Math.PI / 180;
            const r0 = R * (i % 2 === 0 ? 0.72 : 0.80), r1 = R * 0.90;
            ctx.strokeStyle = i >= 8 ? '#dc2626' : '#334155';
            ctx.lineWidth = i % 2 === 0 ? 1.8 : 1;
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0);
            ctx.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1);
            ctx.stroke();
        }

        // 指針
        const frac = Math.max(0, Math.min(1, p_kPa / Math.max(1, pMax_kPa || 500)));
        const ang = (-225 + frac * 270) * Math.PI / 180;
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = Math.max(1.8, sl(view, 2.4));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * R * 0.72, y + Math.sin(ang) * R * 0.72);
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath(); ctx.arc(x, y, sl(view, 3.6, 2), 0, Math.PI * 2); ctx.fill();

        // 數字小標
        ctx.fillStyle = '#334155';
        ctx.font = `700 ${Math.max(8, sl(view, 10.5))}px "IBM Plex Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(`${p_kPa.toFixed(0)}`, x, y + R * 0.44);
        ctx.font = `600 ${Math.max(7, sl(view, 8.5))}px Inter, sans-serif`;
        ctx.fillStyle = '#64748b';
        ctx.fillText('kPa', x, y + R * 0.72);
        ctx.restore();
    }

    return {
        injectStyles, attachViewToggle,
        drawLabBackdrop, drawChartCard,
        drawBathTank, drawRealisticRod,
        drawConvectionHousing,
        drawRealisticCan, drawIRWaves,
        drawRealisticBeakerPlate,
        drawRealisticCylinder, drawPressureGauge,
    };
})();
