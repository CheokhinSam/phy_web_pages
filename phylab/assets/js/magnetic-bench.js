/**
 * 🧲 MagneticBench — 磁學真實感雙視角共用繪圖與 UI 工具（無 p5 生命週期）
 *
 * 與 `magnetic-scene.js` 協作，為 6 頁磁場與電磁感應實驗提供統一的：
 *   1. 「實體視角 ↔ 示意圖」一鍵雙鈕切換 UI（掛接 #viewSelect，live 不重設）
 *   2. 舞台背景（實驗室檯面 / 暗室真空磁場腔體 vs 潔淨教科書紙格）
 *   3. 壓克力鐵粉盤、金屬倒角條形磁鐵、陶瓷銅線座、壓克力螺線管與黃銅羅盤
 *   4. 暗室玻璃真空磁場腔體（洛倫茲力）
 *   5. 拉絲鋼定子磁極靴、銅質分片換向器與碳刷（直流電動機）
 *   6. 零點置中類比檢流計錶盤（電磁感應）
 *   7. 矽鋼疊片鐵芯與交流磁通脈動光流（變壓器）
 *
 * 注意：原生 2D context 繪圖一律包在 ctx.save()/ctx.restore() 內，
 * 不與 p5 的 fill/stroke 快取交叉呼叫。
 */
var MagneticBench = (function () {
    'use strict';

    let styled = false;
    function injectStyles() {
        if (styled || typeof document === 'undefined' || !document.head) return;
        styled = true;
        const s = document.createElement('style');
        s.textContent = `
          .mb-seg {
            display: grid; grid-template-columns: 1fr 1fr; gap: 3px;
            padding: 3px; border-radius: 6px;
            background: #eef2f6; border: 1px solid #cbd5e1;
          }
          .mb-seg button {
            appearance: none; cursor: pointer; border: 0; background: transparent;
            color: #475569; padding: 6px 6px; border-radius: 4px;
            font-family: inherit; font-weight: 700; font-size: 0.78rem;
            transition: background 0.14s ease, color 0.14s ease;
            white-space: nowrap;
          }
          .mb-seg button:hover { color: #0f172a; background: rgba(255,255,255,0.65); }
          .mb-seg button.is-on { background: #1d4ed8; color: #fff; box-shadow: 0 1px 2px rgba(15,23,42,0.16); }
          .mb-float-bar {
            position: absolute; top: 10px; left: 10px; z-index: 6;
            display: inline-flex; align-items: center; gap: 6px;
            padding: 3px; border-radius: 999px;
            background: rgba(255,255,255,0.92);
            border: 1px solid rgba(15,23,42,0.14);
            box-shadow: 0 4px 12px rgba(15,23,42,0.08);
            backdrop-filter: blur(6px);
          }
          .mb-float-bar button {
            appearance: none; cursor: pointer; border: 0; background: transparent;
            color: #475569; padding: 4px 11px; border-radius: 999px;
            font-family: "Noto Sans TC", Inter, sans-serif; font-weight: 700; font-size: 11.5px;
            transition: background 0.14s ease, color 0.14s ease;
          }
          .mb-float-bar button.is-on { background: #1d4ed8; color: #fff; }
          .mb-float-bar button[data-view="schematic"].is-on { background: #1e3a5f; color: #fff; }
          body.lab-shell-body .ls-formula-box .katex { font-size: 0.86em !important; }
          body.lab-shell-body .ls-formula-box .katex-display { margin: 0.25em 0 !important; }
          @media (max-width: 640px) {
            .mb-float-bar { top: 6px; left: 6px; padding: 2px; gap: 3px; }
            .mb-float-bar button { padding: 3px 8px; font-size: 10.5px; }
          }
        `;
        document.head.appendChild(s);
    }

    /**
     * 把 `#viewSelect` 升級成控制欄雙鈕＋舞台左上膠囊雙鈕。
     * 兩個介面都透過 `el.value = v; el.dispatchEvent(new Event('change'))`
     * 走原始 `live: true` 下拉事件，確保狀態完全一致、不重設模擬。
     */
    function attachViewToggle(labels) {
        if (typeof document === 'undefined') return;
        injectStyles();
        const L = labels || { realistic: '實體視角', schematic: '示意圖' };
        const sel = document.getElementById('viewSelect');
        if (!sel || sel.dataset.mbUpgraded) return;
        sel.dataset.mbUpgraded = '1';
        sel.style.display = 'none';

        const seg = document.createElement('div');
        seg.className = 'mb-seg';
        seg.innerHTML = `<button type="button" data-view="realistic">${L.realistic}</button>`
                      + `<button type="button" data-view="schematic">${L.schematic}</button>`;
        sel.parentNode.appendChild(seg);

        const wrap = document.querySelector('.ls-stage .canvas-wrapper');
        let bar = null;
        if (wrap) {
            bar = document.createElement('div');
            bar.className = 'mb-float-bar';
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

    /** 雙視角實驗舞台背景 */
    function drawLabBackdrop(p, view, realistic, opts) {
        opts = opts || {};
        const theme = opts.theme || 'bench';
        const ctx = p.drawingContext;
        const x0 = sx(view, 12), y0 = sy(view, 12);
        const w = sl(view, 876), h = sl(view, 796);
        const rad = sl(view, 14, 6);
        ctx.save();
        rr(ctx, x0, y0, w, h, rad);
        ctx.clip();

        if (!realistic) {
            // 潔淨教科書紙格
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(x0, y0, w, h);
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
            ctx.lineWidth = Math.max(0.7, sl(view, 0.8));
            const step = sl(view, 36);
            for (let gx = x0 + step; gx < x0 + w; gx += step) {
                ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y0 + h); ctx.stroke();
            }
            for (let gy = y0 + step; gy < y0 + h; gy += step) {
                ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + w, gy); ctx.stroke();
            }
            ctx.restore();
            return;
        }

        if (theme === 'chamber') {
            // 暗室真空磁場腔體背景
            const bg = ctx.createRadialGradient(
                sx(view, 450), sy(view, 420), sl(view, 30),
                sx(view, 450), sy(view, 420), sl(view, 560)
            );
            bg.addColorStop(0, '#162544');
            bg.addColorStop(0.55, '#0f172a');
            bg.addColorStop(1, '#090d16');
            ctx.fillStyle = bg;
            ctx.fillRect(x0, y0, w, h);
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
            ctx.lineWidth = 1;
            const step = sl(view, 44);
            for (let gx = x0 + step; gx < x0 + w; gx += step) {
                ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y0 + h); ctx.stroke();
            }
            for (let gy = y0 + step; gy < y0 + h; gy += step) {
                ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + w, gy); ctx.stroke();
            }
            ctx.restore();
            return;
        }

        // 實驗室壓克力檯面背景
        const bg = ctx.createLinearGradient(x0, y0, x0, y0 + h);
        bg.addColorStop(0, '#f4f7fb');
        bg.addColorStop(0.6, '#e8eef5');
        bg.addColorStop(1, '#dce5ef');
        ctx.fillStyle = bg;
        ctx.fillRect(x0, y0, w, h);

        // 若有壓克力觀察板高度設定
        if (opts.trayY != null) {
            const ty = sy(view, opts.trayY);
            const th = sy(view, opts.trayBot || 530) - ty;
            rr(ctx, x0 + sl(view, 16), ty, w - sl(view, 32), th, sl(view, 12, 6));
            ctx.fillStyle = 'rgba(255,255,255,0.58)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(148,163,184,0.45)';
            ctx.lineWidth = sl(view, 1.4, 1);
            ctx.stroke();
        }
        ctx.restore();

        // 外框微陰影線
        ctx.save();
        rr(ctx, x0, y0, w, h, rad);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.10)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
    }

    /** 鐵粉短針分布（壓克力盤實體感：避開場源本體內部並裁切於舞台內） */
    function drawIronFilings(p, view, sources, filings, opts) {
        if (!sources || !filings || !filings.length || typeof MagneticKit === 'undefined') return;
        opts = opts || {};
        const ctx = p.drawingContext;
        const Bref = opts.Bref || 0.004;
        const minLen = opts.minLen || 6;
        const bnd = opts.bounds;

        const insideSource = (fx, fy) => {
            for (const s of sources) {
                if (s.kind === 'wire') {
                    if (Math.hypot(fx - s.x, fy - s.y) < 44) return true;
                } else if (s.kind === 'magnet') {
                    const hw = (s.len || 240) / 2 + 10;
                    const hh = (opts.magnetH || 52) / 2 + 10;
                    if (Math.abs(fx - s.x) < hw && Math.abs(fy - s.y) < hh) return true;
                } else if (s.kind === 'solenoid') {
                    const hw = (s.len || 320) / 2 + 12;
                    const hh = (opts.solenoidH || 110) / 2 + 10;
                    if (Math.abs(fx - s.x) < hw && Math.abs(fy - s.y) < hh) return true;
                }
            }
            return false;
        };

        ctx.save();
        if (bnd) {
            rr(ctx, sx(view, bnd.x0), sy(view, bnd.y0),
               sl(view, bnd.x1 - bnd.x0), sl(view, bnd.y1 - bnd.y0), sl(view, 12, 6));
            ctx.clip();
        }
        ctx.lineCap = 'round';
        for (let i = 0; i < filings.length; i++) {
            const f = filings[i];
            if (insideSource(f.x, f.y)) continue;
            const b = MagneticKit.fieldAt(sources, f.x, f.y);
            const mag = Math.hypot(b.bx, b.by);
            if (!(mag > 1e-12)) continue;
            const ux = b.bx / mag, uy = b.by / mag;
            const half = sl(view, (f.len || minLen) * 0.5, 2.5);
            const cx = sx(view, f.x), cy = sy(view, f.y);
            const alpha = typeof MagneticUpgradeKit !== 'undefined'
                ? MagneticUpgradeKit.fieldLines.filingAlpha(mag, Bref)
                : Math.min(0.9, 0.22 + 0.65 * Math.sqrt(Math.min(1, mag / Bref)));
            ctx.strokeStyle = `rgba(30, 41, 59, ${alpha.toFixed(2)})`;
            ctx.lineWidth = sl(view, 1.5, 0.9);
            ctx.beginPath();
            ctx.moveTo(cx - ux * half, cy - uy * half);
            ctx.lineTo(cx + ux * half, cy + uy * half);
            ctx.stroke();
        }
        ctx.restore();
    }

    /** 立體金屬條形磁鐵（紅藍烤漆＋倒角高光＋浮雕 N/S） */
    function drawRealisticMagnet(p, view, s, opts) {
        opts = opts || {};
        const len = s.len || 240;
        const h = opts.h || 54;
        const ctx = p.drawingContext;
        const cx = sx(view, s.x), cy = sy(view, s.y);
        const wPx = sl(view, len), hPx = sl(view, h);
        const r = sl(view, 6, 3);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(s.angle || 0);

        // 投影陰影
        ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
        ctx.shadowBlur = sl(view, 14, 5);
        ctx.shadowOffsetY = sl(view, 6, 2);
        rr(ctx, -wPx / 2, -hPx / 2, wPx, hPx, r);
        ctx.fillStyle = '#334155';
        ctx.fill();
        ctx.shadowColor = 'transparent';

        // 裁切至磁鐵本體
        rr(ctx, -wPx / 2, -hPx / 2, wPx, hPx, r);
        ctx.clip();

        // N 極（左半，紅烤漆金屬漸層）
        const gN = ctx.createLinearGradient(0, -hPx / 2, 0, hPx / 2);
        gN.addColorStop(0, '#f87171');
        gN.addColorStop(0.28, '#dc2626');
        gN.addColorStop(0.78, '#b91c1c');
        gN.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = gN;
        ctx.fillRect(-wPx / 2, -hPx / 2, wPx / 2, hPx);

        // S 極（右半，藍烤漆金屬漸層）
        const gS = ctx.createLinearGradient(0, -hPx / 2, 0, hPx / 2);
        gS.addColorStop(0, '#60a5fa');
        gS.addColorStop(0.28, '#2563eb');
        gS.addColorStop(0.78, '#1d4ed8');
        gS.addColorStop(1, '#1e3a8a');
        ctx.fillStyle = gS;
        ctx.fillRect(0, -hPx / 2, wPx / 2, hPx);

        // 中央分界金屬線
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(-sl(view, 1.5, 1), -hPx / 2, sl(view, 3, 2), hPx);

        // 上緣鏡面高光
        const sheen = ctx.createLinearGradient(0, -hPx / 2, 0, 0);
        sheen.addColorStop(0, 'rgba(255,255,255,0.42)');
        sheen.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(-wPx / 2, -hPx / 2, wPx, hPx * 0.48);

        ctx.restore();

        // 外框與浮雕文字（跟隨旋轉，但倒置時翻正文字以免顛倒）
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(s.angle || 0);
        rr(ctx, -wPx / 2, -hPx / 2, wPx, hPx, r);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.lineWidth = sl(view, 1.8, 1);
        ctx.stroke();

        const flipped = Math.cos(s.angle || 0) < 0;
        const fSize = sl(view, Math.min(h * 0.56, 26), 12);
        ctx.font = `800 ${fSize}px "Inter", "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        for (const [lx, txt] of [[-wPx * 0.25, 'N'], [wPx * 0.25, 'S']]) {
            ctx.save();
            ctx.translate(lx, 0);
            if (flipped) ctx.rotate(Math.PI);
            ctx.fillText(txt, 0, 1);
            ctx.restore();
        }
        ctx.restore();
    }

    /** 陶瓷絕緣座＋紅銅長直導線截面 */
    function drawRealisticWire(p, view, s, opts) {
        opts = opts || {};
        const ctx = p.drawingContext;
        const cx = sx(view, s.x), cy = sy(view, s.y);
        const r = sl(view, opts.r || 26, 12);

        ctx.save();
        // 底座陰影與陶瓷圓環
        ctx.shadowColor = 'rgba(15, 23, 42, 0.24)';
        ctx.shadowBlur = sl(view, 12, 4);
        ctx.shadowOffsetY = sl(view, 4, 2);
        ctx.beginPath(); ctx.arc(cx, cy, r * 1.45, 0, Math.PI * 2);
        ctx.fillStyle = '#e2e8f0'; ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = sl(view, 2, 1); ctx.stroke();

        // 紅銅外圈
        const cg = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.28, r * 0.1, cx, cy, r);
        cg.addColorStop(0, '#fed7aa');
        cg.addColorStop(0.35, '#ea580c');
        cg.addColorStop(1, '#7c2d12');
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = cg; ctx.fill();
        ctx.strokeStyle = '#431407'; ctx.lineWidth = sl(view, 1.4, 1); ctx.stroke();

        // 電流記號 ⊙ / ⊗
        ctx.fillStyle = '#fff7ed';
        ctx.strokeStyle = '#fff7ed';
        if (s.I >= 0) {
            ctx.beginPath(); ctx.arc(cx, cy, r * 0.28, 0, Math.PI * 2); ctx.fill();
            ctx.lineWidth = sl(view, 2.2, 1.2);
            ctx.beginPath(); ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2); ctx.stroke();
        } else {
            const d = r * 0.45;
            ctx.lineWidth = sl(view, 2.6, 1.4);
            ctx.beginPath(); ctx.moveTo(cx - d, cy - d); ctx.lineTo(cx + d, cy + d); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(cx - d, cy + d); ctx.lineTo(cx + d, cy - d); ctx.stroke();
        }
        ctx.restore();
    }

    /** 壓克力骨架＋紅銅光澤螺線管 */
    function drawRealisticSolenoid(p, view, s, opts) {
        opts = opts || {};
        const ctx = p.drawingContext;
        const cx = sx(view, s.x), cy = sy(view, s.y);
        const lenPx = sl(view, s.len || 380);
        const hPx = sl(view, opts.h || 112);
        const turns = Math.max(8, Math.min(18, Math.round(6 + (s.N || 200) / 30)));

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(s.angle || 0);

        // 壓克力半透明圓筒陰影與本體
        ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
        ctx.shadowBlur = sl(view, 14, 4);
        ctx.shadowOffsetY = sl(view, 5, 2);
        rr(ctx, -lenPx / 2, -hPx / 2, lenPx, hPx, sl(view, 8, 4));
        const tg = ctx.createLinearGradient(0, -hPx / 2, 0, hPx / 2);
        tg.addColorStop(0, 'rgba(224, 242, 254, 0.72)');
        tg.addColorStop(0.5, 'rgba(241, 245, 249, 0.48)');
        tg.addColorStop(1, 'rgba(148, 163, 184, 0.45)');
        ctx.fillStyle = tg;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
        ctx.lineWidth = sl(view, 1.6, 1);
        ctx.stroke();

        // 紅銅繞線
        const pad = sl(view, 16, 6);
        const usable = lenPx - pad * 2;
        const wireW = sl(view, 6.2, 2.5);
        for (let i = 0; i < turns; i++) {
            const tx = -usable / 2 + (usable * i) / (turns - 1);
            const wg = ctx.createLinearGradient(tx - wireW / 2, 0, tx + wireW / 2, 0);
            wg.addColorStop(0, '#9a3412');
            wg.addColorStop(0.35, '#fb923c');
            wg.addColorStop(0.65, '#ffedd5');
            wg.addColorStop(1, '#7c2d12');
            ctx.strokeStyle = wg;
            ctx.lineWidth = wireW;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(tx - sl(view, 4, 1.5), -hPx * 0.54);
            ctx.quadraticCurveTo(tx + sl(view, 9, 3), 0, tx + sl(view, 4, 1.5), hPx * 0.54);
            ctx.stroke();
        }

        // 左右端蓋
        for (const ex of [-lenPx / 2, lenPx / 2 - sl(view, 10, 4)]) {
            rr(ctx, ex, -hPx * 0.58, sl(view, 10, 4), hPx * 1.16, sl(view, 3, 2));
            ctx.fillStyle = '#475569';
            ctx.fill();
        }
        ctx.restore();
    }

    /** 黃銅外圈羅盤指針（實體感） */
    function drawRealisticCompass(p, view, x, y, angle, opts) {
        opts = opts || {};
        const R = sl(view, opts.r || 28, 16);
        const cx = sx(view, x), cy = sy(view, y);
        const ctx = p.drawingContext;

        ctx.save();
        // 投影
        ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
        ctx.shadowBlur = sl(view, 10, 4);
        ctx.shadowOffsetY = sl(view, 3, 1);

        // 黃銅外環
        const bg = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
        bg.addColorStop(0, '#fef08a');
        bg.addColorStop(0.45, '#ca8a04');
        bg.addColorStop(1, '#713f12');
        ctx.beginPath(); ctx.arc(cx, cy, R * 1.12, 0, Math.PI * 2);
        ctx.fillStyle = bg; ctx.fill();
        ctx.shadowColor = 'transparent';

        // 錶面
        ctx.beginPath(); ctx.arc(cx, cy, R * 0.94, 0, Math.PI * 2);
        ctx.fillStyle = '#f8fafc'; ctx.fill();
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)'; ctx.lineWidth = 1; ctx.stroke();

        // 刻度
        for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            const inner = R * (i % 4 === 0 ? 0.68 : 0.80);
            ctx.strokeStyle = i % 4 === 0 ? '#475569' : '#94a3b8';
            ctx.lineWidth = i % 4 === 0 ? 1.5 : 0.9;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
            ctx.lineTo(cx + Math.cos(a) * R * 0.90, cy + Math.sin(a) * R * 0.90);
            ctx.stroke();
        }

        // 磁針
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.fillStyle = '#dc2626';
        ctx.beginPath(); ctx.moveTo(R * 0.82, 0); ctx.lineTo(-R * 0.08, -R * 0.22); ctx.lineTo(-R * 0.08, R * 0.22); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath(); ctx.moveTo(-R * 0.82, 0); ctx.lineTo(-R * 0.08, R * 0.22); ctx.lineTo(-R * 0.08, -R * 0.22); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.restore();

        // 中心軸釘
        ctx.beginPath(); ctx.arc(cx, cy, R * 0.14, 0, Math.PI * 2);
        ctx.fillStyle = '#92400e'; ctx.fill();

        // 玻璃弧光
        ctx.beginPath(); ctx.arc(cx - R * 0.2, cy - R * 0.22, R * 0.65, -Math.PI * 0.85, -Math.PI * 0.18);
        ctx.strokeStyle = 'rgba(255,255,255,0.68)';
        ctx.lineWidth = sl(view, 3.2, 1.5);
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
    }

    /** 暗室真空磁場腔體（用於洛倫茲力實體視角） */
    function drawVacuumChamber(p, view, cx, cy, rMax, bz) {
        const ctx = p.drawingContext;
        const x = sx(view, cx), y = sy(view, cy);
        const R = sl(view, rMax);

        ctx.save();
        // 金屬外法蘭環
        const ringG = ctx.createRadialGradient(x, y, R * 0.90, x, y, R * 1.07);
        ringG.addColorStop(0, '#334155');
        ringG.addColorStop(0.5, '#64748b');
        ringG.addColorStop(1, '#1e293b');
        ctx.beginPath(); ctx.arc(x, y, R * 1.06, 0, Math.PI * 2);
        ctx.fillStyle = ringG; ctx.fill();

        // 腔體玻璃深底
        const inner = ctx.createRadialGradient(x, y, R * 0.08, x, y, R);
        inner.addColorStop(0, 'rgba(14, 116, 144, 0.22)');
        inner.addColorStop(0.7, 'rgba(15, 23, 42, 0.86)');
        inner.addColorStop(1, 'rgba(2, 6, 23, 0.96)');
        ctx.beginPath(); ctx.arc(x, y, R * 0.96, 0, Math.PI * 2);
        ctx.fillStyle = inner; ctx.fill();

        // 十字刻度
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x - R * 0.92, y); ctx.lineTo(x + R * 0.92, y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, y - R * 0.92); ctx.lineTo(x, y + R * 0.92); ctx.stroke();

        // 腔內發光 ⊙/⊗ 磁場網格
        ctx.save();
        ctx.beginPath(); ctx.arc(x, y, R * 0.92, 0, Math.PI * 2); ctx.clip();
        const step = sl(view, 92);
        const symR = sl(view, 7, 3.5);
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.34)';
        ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
        ctx.lineWidth = sl(view, 1.3, 0.8);
        for (let gy = y - R; gy <= y + R; gy += step) {
            for (let gx = x - R; gx <= x + R; gx += step) {
                ctx.beginPath(); ctx.arc(gx, gy, symR, 0, Math.PI * 2); ctx.stroke();
                if (bz >= 0) {
                    ctx.beginPath(); ctx.arc(gx, gy, symR * 0.28, 0, Math.PI * 2); ctx.fill();
                } else {
                    const d = symR * 0.65;
                    ctx.beginPath(); ctx.moveTo(gx - d, gy - d); ctx.lineTo(gx + d, gy + d); ctx.stroke();
                    ctx.beginPath(); ctx.moveTo(gx - d, gy + d); ctx.lineTo(gx + d, gy - d); ctx.stroke();
                }
            }
        }
        ctx.restore();

        // 法蘭螺絲
        for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(x + Math.cos(a) * R * 1.01, y + Math.sin(a) * R * 1.01, sl(view, 4, 2), 0, Math.PI * 2);
            ctx.fillStyle = '#94a3b8'; ctx.fill();
        }
        ctx.restore();
    }

    /** 拉絲鋼 N/S 定子磁極靴＋銅質分片換向器（直流電動機實體視角） */
    function drawRealisticMotorStator(p, view, ax, ay, poleL, poleR, poleW, poleH, theta, current) {
        const ctx = p.drawingContext;
        const cx = sx(view, ax), cy = sy(view, ay);

        ctx.save();
        // 金屬底盤圓環
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.30)';
        ctx.lineWidth = sl(view, 10, 4);
        ctx.beginPath(); ctx.arc(cx, cy, sl(view, 178), 0, Math.PI * 2); ctx.stroke();

        // 左右磁極靴
        for (const [px, pole, c0, c1, c2] of [
            [poleL, 'N', '#f87171', '#dc2626', '#7f1d1d'],
            [poleR, 'S', '#60a5fa', '#2563eb', '#1e3a8a'],
        ]) {
            const x = sx(view, px - poleW / 2);
            const y = sy(view, ay - poleH / 2);
            const w = sl(view, poleW), h = sl(view, poleH);
            ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
            ctx.shadowBlur = sl(view, 12, 4);
            ctx.shadowOffsetY = sl(view, 4, 2);
            rr(ctx, x, y, w, h, sl(view, 10, 4));
            const g = ctx.createLinearGradient(x, y, x + w, y + h);
            g.addColorStop(0, c0); g.addColorStop(0.55, c1); g.addColorStop(1, c2);
            ctx.fillStyle = g; ctx.fill();
            ctx.shadowColor = 'transparent';
            ctx.strokeStyle = 'rgba(15,23,42,0.32)'; ctx.lineWidth = sl(view, 1.8, 1); ctx.stroke();

            ctx.font = `800 ${sl(view, 42, 20)}px "Inter", sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(255,255,255,0.94)';
            ctx.fillText(pole, sx(view, px), cy);
        }

        // 中心銅質分片換向器
        const rComm = sl(view, 28, 13);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.PI / 2 - (theta || 0));
        ctx.fillStyle = '#d97706';
        ctx.beginPath(); ctx.arc(0, 0, rComm, 0.14, Math.PI - 0.14); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(0, 0, rComm, Math.PI + 0.14, Math.PI * 2 - 0.14); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.arc(0, 0, rComm * 0.45, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        // 左右碳刷
        const brushW = sl(view, 14, 6), brushH = sl(view, 12, 5);
        for (const sgn of [-1, 1]) {
            const bx = cx + sgn * (rComm + brushW * 0.5) - brushW / 2;
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(bx, cy - brushH / 2, brushW, brushH);
            if (Math.abs(current || 0) > 0.2) {
                ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
                ctx.beginPath();
                ctx.arc(cx + sgn * rComm, cy, sl(view, 4, 2), 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    /** 零點置中類比檢流計（用於電磁感應實體視角） */
    function drawRealisticGalvanometer(p, view, box, current, iMax) {
        const ctx = p.drawingContext;
        const x = sx(view, box.x), y = sy(view, box.y);
        const w = sl(view, box.w), h = sl(view, box.h);

        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
        ctx.shadowBlur = sl(view, 12, 4);
        ctx.shadowOffsetY = sl(view, 4, 2);
        rr(ctx, x, y, w, h, sl(view, 14, 6));
        const bodyG = ctx.createLinearGradient(x, y, x, y + h);
        bodyG.addColorStop(0, '#334155'); bodyG.addColorStop(1, '#1e293b');
        ctx.fillStyle = bodyG; ctx.fill();
        ctx.shadowColor = 'transparent';

        // 錶盤視窗
        const pad = sl(view, 16, 8);
        const winH = h * 0.52;
        rr(ctx, x + pad, y + pad, w - pad * 2, winH, sl(view, 8, 4));
        ctx.fillStyle = '#fffbeb'; ctx.fill();
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.2; ctx.stroke();

        // 刻度弧線
        const pivX = x + w / 2, pivY = y + pad + winH * 0.90;
        const arcR = winH * 0.72;
        ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(pivX, pivY, arcR, -Math.PI / 2 - 0.92, -Math.PI / 2 + 0.92); ctx.stroke();

        for (let i = -5; i <= 5; i++) {
            const a = -Math.PI / 2 + (i / 5) * 0.90;
            const r0 = arcR * (i % 5 === 0 ? 0.80 : 0.88);
            ctx.strokeStyle = i === 0 ? '#1d4ed8' : '#334155';
            ctx.lineWidth = i === 0 ? 2 : 1.1;
            ctx.beginPath();
            ctx.moveTo(pivX + Math.cos(a) * r0, pivY + Math.sin(a) * r0);
            ctx.lineTo(pivX + Math.cos(a) * arcR, pivY + Math.sin(a) * arcR);
            ctx.stroke();
        }

        // G 標誌（置於左上角，避免被零點指針遮擋）
        ctx.fillStyle = '#334155';
        ctx.font = `800 ${sl(view, 18, 10)}px "Inter", sans-serif`;
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillText('G', x + pad + sl(view, 12, 6), y + pad + sl(view, 8, 4));

        // 指針
        const deg = typeof MagneticUpgradeKit !== 'undefined'
            ? MagneticUpgradeKit.induction.galvanometerAngleDeg(current, iMax)
            : Math.max(-1, Math.min(1, current / Math.max(1e-6, iMax))) * 52;
        const ang = -Math.PI / 2 + deg * Math.PI / 180;
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = sl(view, 2.6, 1.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pivX, pivY);
        ctx.lineTo(pivX + Math.cos(ang) * arcR * 0.94, pivY + Math.sin(ang) * arcR * 0.94);
        ctx.stroke();

        ctx.beginPath(); ctx.arc(pivX, pivY, sl(view, 6, 3), 0, Math.PI * 2);
        ctx.fillStyle = '#1e293b'; ctx.fill();
        ctx.restore();
    }

    /** 矽鋼疊片鐵芯（變壓器實體視角） */
    function drawRealisticTransformerCore(p, view, core, coreT, phiN) {
        const ctx = p.drawingContext;
        const x0 = sx(view, core.x0), y0 = sy(view, core.y0);
        const w = sl(view, core.x1 - core.x0), h = sl(view, core.y1 - core.y0);
        const t = sl(view, coreT);

        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
        ctx.shadowBlur = sl(view, 14, 5);
        ctx.shadowOffsetY = sl(view, 5, 2);

        // 疊片矽鋼外框
        const cg = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
        cg.addColorStop(0, '#94a3b8');
        cg.addColorStop(0.5, '#64748b');
        cg.addColorStop(1, '#334155');
        rr(ctx, x0, y0, w, h, sl(view, 8, 4));
        ctx.fillStyle = cg; ctx.fill();
        ctx.shadowColor = 'transparent';

        // 內窗
        rr(ctx, x0 + t, y0 + t, w - 2 * t, h - 2 * t, sl(view, 4, 2));
        ctx.fillStyle = '#eef2f6'; ctx.fill();
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = sl(view, 1.5, 1); ctx.stroke();

        // 磁通脈動光暈（強度隨 |phiN|）
        const glow = Math.min(0.65, Math.abs(phiN || 0) * 0.65);
        if (glow > 0.04) {
            ctx.strokeStyle = `rgba(139, 92, 246, ${glow.toFixed(2)})`;
            ctx.lineWidth = sl(view, 5, 2);
            rr(ctx, x0 + t / 2, y0 + t / 2, w - t, h - t, sl(view, 6, 3));
            ctx.stroke();
        }

        // 四角固定螺栓
        const boltOff = t * 0.5;
        for (const [bx, by] of [
            [x0 + boltOff, y0 + boltOff], [x0 + w - boltOff, y0 + boltOff],
            [x0 + boltOff, y0 + h - boltOff], [x0 + w - boltOff, y0 + h - boltOff],
        ]) {
            ctx.beginPath(); ctx.arc(bx, by, sl(view, 4.5, 2.2), 0, Math.PI * 2);
            ctx.fillStyle = '#cbd5e1'; ctx.fill();
            ctx.strokeStyle = '#334155'; ctx.lineWidth = 1; ctx.stroke();
        }
        ctx.restore();
    }

    return {
        attachViewToggle,
        drawLabBackdrop,
        drawIronFilings,
        drawRealisticMagnet,
        drawRealisticWire,
        drawRealisticSolenoid,
        drawRealisticCompass,
        drawVacuumChamber,
        drawRealisticMotorStator,
        drawRealisticGalvanometer,
        drawRealisticTransformerCore,
    };
})();
