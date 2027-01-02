/**
 * 🔬 OpticalBench — 暗室光學桌 ↔ 教科書示意圖 共用繪圖工具
 * 所有實光線一律在中點繪製清晰的方向箭頭（虛像延長虛線不加）。
 */
var OpticalBench = (function () {
    'use strict';

    let styled = false;
    function injectStyles() {
        if (styled) return;
        styled = true;
        const s = document.createElement('style');
        s.textContent = `
          .ob-g2 { display:grid; grid-template-columns:1fr 1fr; gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
          .ob-g3 { display:grid; grid-template-columns:repeat(3,1fr); gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
          .ob-g4 { display:grid; grid-template-columns:repeat(2,1fr); gap:3px; padding:3px; border-radius:5px; background:#eef2f6; border:1px solid #cbd5e1; }
          .ob-g2 button,.ob-g3 button,.ob-g4 button { appearance:none; cursor:pointer; border:0; background:transparent; color:#475569; padding:6px 3px; border-radius:4px; font-family:inherit; font-weight:700; font-size:.72rem; white-space:nowrap; }
          .ob-g2.mode button.on,.ob-g3 button.on,.ob-g4 button.on { background:#1e3a5f; color:#fff; }
          .ob-g2.view button.on { background:#0f766e; color:#fff; }
          .ob-chip { appearance:none; cursor:pointer; display:inline-flex; align-items:center; gap:7px; width:100%; border:1px solid #cbd5e1; background:#fff; color:#475569; border-radius:4px; padding:6px 9px; font-family:inherit; font-size:.75rem; font-weight:600; text-align:left; }
          .ob-chip .box { width:13px; height:13px; border-radius:3px; border:1.5px solid #94a3b8; display:grid; place-items:center; flex-shrink:0; }
          .ob-chip.on { color:#0f172a; border-color:#0f766e; background:#f0fdfa; }
          .ob-chip.on .box { background:#0f766e; border-color:#0f766e; }
          .ob-chip.on .box::after { content:""; width:7px; height:4px; border-left:2px solid #fff; border-bottom:2px solid #fff; transform:rotate(-45deg) translate(0.5px,-1px); }
          .ob-pri { width:100%; margin-bottom:6px; appearance:none; cursor:pointer; background:#0f766e; color:#fff; border:0; border-radius:4px; padding:9px 12px; font-family:inherit; font-weight:700; font-size:.86rem; }
          .ob-sec { width:100%; appearance:none; cursor:pointer; background:#fff; color:#1e293b; border:1px solid #cbd5e1; border-radius:4px; padding:8px 12px; font-family:inherit; font-weight:600; font-size:.84rem; }
          .ob-fm { background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; padding:7px 4px 10px; margin-top:6px; overflow:hidden; text-align:center; }
          .ob-fm .katex { font-size:.80em !important; }
          .ob-hide { display:none !important; }
          .ls-stage { background:#0b1120 !important; padding:0 !important; }
          .ls-stage .canvas-wrapper { position:relative !important; width:100% !important; height:100% !important; padding:0 !important; border:0 !important; border-radius:0 !important; overflow:hidden !important; }
          .ob-wrap { position:relative; width:100%; height:100%; min-height:460px; overflow:hidden; }
          .ob-canvas { display:block; width:100%; height:100%; }
          .ob-badge { position:absolute; top:10px; left:10px; z-index:4; display:inline-flex; align-items:center; gap:7px; padding:5px 11px; border-radius:999px; background:rgba(255,255,255,.92); border:1px solid rgba(15,23,42,.14); font-size:11.5px; font-weight:700; color:#0f172a; pointer-events:none; }
          .ob-badge .dot { width:8px; height:8px; border-radius:50%; background:#5b35c9; }
          .ob-badge.sch .dot { background:#1e3a5f; }
        `;
        document.head.appendChild(s);
    }

    function drawBg(ctx, W, H, real) {
        if (real) {
            const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 24, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
            bg.addColorStop(0, '#131d33'); bg.addColorStop(1, '#090e1a');
            ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = 'rgba(148,163,184,0.16)';
            for (let x = 28; x < W; x += 38) for (let y = 28; y < H; y += 38) {
                ctx.beginPath(); ctx.arc(x, y, 1.35, 0, Math.PI * 2); ctx.fill();
            }
        } else {
            ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
            ctx.strokeStyle = '#f1f5f9'; ctx.lineWidth = 1;
            for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
            for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
        }
    }

    function drawRay(ctx, x0, y0, x1, y1, color, real, dashed, noArrow) {
        ctx.save();
        if (dashed) ctx.setLineDash([6, 5]);
        if (real && !dashed) {
            ctx.strokeStyle = color; ctx.globalAlpha = 0.28; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
            ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = color; ctx.lineWidth = real ? 2.4 : 2.1; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        if (!dashed && !noArrow) {
            const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
            if (len >= 24) {
                ctx.translate((x0 + x1) / 2, (y0 + y1) / 2);
                ctx.rotate(Math.atan2(dy, dx));
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.moveTo(7, 0); ctx.lineTo(-4.8, -4.8); ctx.lineTo(-2.2, 0); ctx.lineTo(-4.8, 4.8);
                ctx.closePath(); ctx.fill();
            }
        }
        ctx.restore();
    }

    function drawArrowObj(ctx, x, baseY, hPx, color, dashed, label, fg) {
        if (!Number.isFinite(hPx) || Math.abs(hPx) < 2) return;
        const tipY = baseY - hPx;
        ctx.save();
        if (dashed) ctx.setLineDash([5, 4]);
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(x, baseY); ctx.lineTo(x, tipY); ctx.stroke();
        ctx.setLineDash([]);
        const dir = hPx >= 0 ? -1 : 1;
        ctx.beginPath(); ctx.moveTo(x, tipY); ctx.lineTo(x - 6, tipY - dir * 10); ctx.lineTo(x + 6, tipY - dir * 10); ctx.closePath(); ctx.fill();
        if (label) {
            ctx.fillStyle = fg || color; ctx.font = '700 11.5px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
            ctx.fillText(label, x, tipY + dir * 14);
        }
        ctx.restore();
    }

    function renderFormula(el, tex, fallback) {
        if (!el) return;
        el.innerHTML = (window.katex && window.katex.renderToString)
            ? window.katex.renderToString(tex, { throwOnError: false, displayMode: true }) : fallback;
    }

    function fitCanvas(wrap, cv) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const W = Math.max(240, wrap.clientWidth), H = Math.max(300, wrap.clientHeight);
        if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
            cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        }
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { ctx, W, H };
    }

    return { injectStyles, drawBg, drawRay, drawArrowObj, renderFormula, fitCanvas };
})();
