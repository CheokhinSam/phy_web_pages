/**
 * vectors-app.js — 物理練習室 02：向量運算與力的分解 互動介面
 * 流程：1. 選擇項目 → 2. 主題複習（含互動沙盒） → 3. 開始練習（動態 SVG 題圖＋答後疊加詳解）
 *
 * 所有題目生成、沙盒計算、複習內容與判分一律呼叫 window.VectorsKit。
 */
(function () {
    'use strict';

    const Kit = window.VectorsKit;
    if (!Kit) return;

    const STORAGE_KEY = 'samphy_practice_vectors_v1';

    const COLORS = {
        primary: '#c83226',
        x:       '#1e3a5f',
        y:       '#0f766e',
        aux:     '#64748b',
        grid:    '#e2e8f0',
        axis:    '#94a3b8',
        ink:     '#0f172a',
        surface: '#f1f5f9',
    };

    const state = {
        step: 'pick',
        mode: 'mixed',
        count: 10,
        questions: [],
        index: 0,
        answered: false,
        correctCount: 0,
        wrongItems: [],
        catStats: {},
        isRetryRound: false,
        totalPracticed: 0,
        totalCorrect: 0,
        sbMode: 'axis',
        sbForce: 25,
        sbAngle: 37,
    };

    const el = id => document.getElementById(id);

    function loadProgress() {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (typeof parsed.total === 'number') state.totalPracticed = parsed.total;
            if (typeof parsed.correct === 'number') state.totalCorrect = parsed.correct;
        } catch (e) {
            // 隱私瀏覽或禁用 localStorage 時略過
        }
    }

    function saveProgress() {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                total: state.totalPracticed,
                correct: state.totalCorrect,
            }));
        } catch (e) {
            // 忽略儲存錯誤
        }
        updateNavStat();
    }

    function updateNavStat() {
        const node = el('ppTotalStat');
        if (node) {
            node.textContent = `累計已練 ${state.totalPracticed} 題`;
        }
    }

    function renderTex(tex, displayMode) {
        if (typeof window.katex !== 'undefined') {
            return window.katex.renderToString(tex, {
                throwOnError: false,
                displayMode: !!displayMode,
            });
        }
        return tex;
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function modeDisplayName(mode) {
        if (mode === 'mixed') return '綜合練習';
        return Kit.CATEGORY_LABEL[mode] || '綜合練習';
    }

    // ======================================================================
    // 共用 SVG 幾何輔助工具（數學 +y 向上 → SVG +y 向下）
    // ======================================================================
    function svgDefs(prefix) {
        return `<defs>
            <marker id="${prefix}-arr-primary" markerWidth="9" markerHeight="9" refX="7.5" refY="3.5" orient="auto" markerUnits="strokeWidth">
                <path d="M0,0.5 L8,3.5 L0,6.5 L1.8,3.5 Z" fill="${COLORS.primary}"/>
            </marker>
            <marker id="${prefix}-arr-x" markerWidth="8" markerHeight="8" refX="6.8" refY="3" orient="auto" markerUnits="strokeWidth">
                <path d="M0,0.5 L7.2,3 L0,5.5 L1.6,3 Z" fill="${COLORS.x}"/>
            </marker>
            <marker id="${prefix}-arr-y" markerWidth="8" markerHeight="8" refX="6.8" refY="3" orient="auto" markerUnits="strokeWidth">
                <path d="M0,0.5 L7.2,3 L0,5.5 L1.6,3 Z" fill="${COLORS.y}"/>
            </marker>
            <marker id="${prefix}-arr-aux" markerWidth="8" markerHeight="8" refX="6.8" refY="3" orient="auto" markerUnits="strokeWidth">
                <path d="M0,0.5 L7.2,3 L0,5.5 L1.6,3 Z" fill="${COLORS.aux}"/>
            </marker>
        </defs>`;
    }

    function arrowLine(x1, y1, x2, y2, colorKey, width, prefix, extra) {
        const stroke = COLORS[colorKey] || COLORS.primary;
        const dist = Math.hypot(x2 - x1, y2 - y1);
        if (dist < 1) return '';
        const dash = extra && extra.dashed ? ' stroke-dasharray="5 4"' : '';
        return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"${dash} marker-end="url(#${prefix}-arr-${colorKey})"/>`;
    }

    function svgText(x, y, text, color, size, anchor, weight) {
        const fill = color || COLORS.ink;
        const fs = size || 12;
        const ta = anchor || 'middle';
        const fw = weight || '700';
        return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${fill}" font-family="IBM Plex Mono, Noto Sans TC, sans-serif" font-size="${fs}" font-weight="${fw}" text-anchor="${ta}" dominant-baseline="central">${escapeHtml(text)}</text>`;
    }

    /** 繪製從 startDeg 逆時針到 endDeg（數學角度）的弧線 */
    function angleArcSvg(cx, cy, r, startDeg, endDeg, color) {
        let s = startDeg;
        let e = endDeg;
        while (e < s) e += 360;
        const span = e - s;
        if (span < 1 || span > 359) return '';
        const sr = s * Math.PI / 180;
        const er = e * Math.PI / 180;
        const x1 = cx + r * Math.cos(sr);
        const y1 = cy - r * Math.sin(sr);
        const x2 = cx + r * Math.cos(er);
        const y2 = cy - r * Math.sin(er);
        const large = span > 180 ? 1 : 0;
        return `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${large} 0 ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="${color || COLORS.primary}" stroke-width="1.5"/>`;
    }

    function drawRightAngle(x, y, ux, uy, vx, vy, size, color) {
        const p1x = x + ux * size, p1y = y + uy * size;
        const p2x = p1x + vx * size, p2y = p1y + vy * size;
        const p3x = x + vx * size, p3y = y + vy * size;
        return `<polyline points="${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)} ${p3x.toFixed(1)},${p3y.toFixed(1)}" fill="none" stroke="${color || COLORS.aux}" stroke-width="1.2"/>`;
    }

    // ======================================================================
    // 步驟 2：互動向量分解沙盒
    // ======================================================================
    function renderSandboxSvg() {
        const svg = el('vecSandboxSvg');
        if (!svg) return;
        const W = 320, H = 240;
        const prefix = 'sb';
        const mode = state.sbMode;
        const F = state.sbForce;
        const deg = state.sbAngle;
        const rad = deg * Math.PI / 180;
        const res = Kit.computeSandbox(F, deg, mode);

        let body = svgDefs(prefix);

        if (mode === 'axis') {
            const ox = 58, oy = 192;
            const maxLen = 152;
            const len = 46 + (F - 10) / 40 * (maxLen - 46);
            const dx = len * Math.cos(rad);
            const dy = len * Math.sin(rad);
            const tx = ox + dx;
            const ty = oy - dy;

            // 細格線
            for (let x = ox + 30; x <= 290; x += 30) {
                body += `<line x1="${x}" y1="20" x2="${x}" y2="${oy}" stroke="${COLORS.grid}" stroke-width="1"/>`;
            }
            for (let y = oy - 30; y >= 20; y -= 30) {
                body += `<line x1="${ox}" y1="${y}" x2="290" y2="${y}" stroke="${COLORS.grid}" stroke-width="1"/>`;
            }
            // 座標軸
            body += arrowLine(24, oy, 300, oy, 'aux', 1.4, prefix);
            body += arrowLine(ox, 222, ox, 16, 'aux', 1.4, prefix);
            body += svgText(304, oy, 'x', COLORS.aux, 12, 'start');
            body += svgText(ox, 12, 'y', COLORS.aux, 12, 'middle');

            // 投影虛線
            if (deg > 0 && deg < 90) {
                body += `<line x1="${tx.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${oy}" stroke="${COLORS.y}" stroke-width="1.4" stroke-dasharray="4 4"/>`;
                body += `<line x1="${tx.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${ox}" y2="${ty.toFixed(1)}" stroke="${COLORS.x}" stroke-width="1.4" stroke-dasharray="4 4"/>`;
                body += drawRightAngle(tx, oy, -1, 0, 0, -1, 8, COLORS.aux);
            }

            // 分量箭頭
            if (Math.abs(dx) > 4) body += arrowLine(ox, oy, tx, oy, 'x', 2.4, prefix);
            if (Math.abs(dy) > 4) body += arrowLine(ox, oy, ox, ty, 'y', 2.4, prefix);

            // 原力向量
            body += arrowLine(ox, oy, tx, ty, 'primary', 3, prefix);

            // 角度弧
            if (deg >= 4 && deg <= 86) {
                body += angleArcSvg(ox, oy, 32, 0, deg, COLORS.primary);
                const mid = (deg / 2) * Math.PI / 180;
                body += svgText(ox + 45 * Math.cos(mid), oy - 45 * Math.sin(mid), `${deg}°`, COLORS.primary, 11, 'middle');
            }

            // 標籤
            body += svgText(tx + 8, ty - 12, `F = ${F} N`, COLORS.primary, 12, tx > 220 ? 'end' : 'start');
            if (Math.abs(dx) > 16) body += svgText(ox + dx / 2, oy + 16, `Fx`, COLORS.x, 12);
            if (Math.abs(dy) > 16) body += svgText(ox - 16, oy - dy / 2, `Fy`, COLORS.y, 12);
            body += `<circle cx="${ox}" cy="${oy}" r="3.2" fill="${COLORS.ink}"/>`;
        } else {
            // 斜面重力分解
            const ax = 40, ay = 196;
            const bx = 280, by = 196;
            const safeRad = Math.max(0.05, Math.min(Math.PI / 2 - 0.08, rad));
            const slopeVisualDeg = Math.max(12, Math.min(62, deg));
            const sRad = slopeVisualDeg * Math.PI / 180;
            const wedgeLen = 220;
            const topX = bx;
            const topY = Math.max(24, by - Math.min(165, Math.tan(sRad) * (bx - ax)));
            const actualAngle = Math.atan2(by - topY, bx - ax);

            // 斜面三角形
            body += `<polygon points="${ax},${by} ${bx},${by} ${topX},${topY.toFixed(1)}" fill="${COLORS.surface}" stroke="${COLORS.axis}" stroke-width="1.6"/>`;
            if (deg >= 3) {
                body += angleArcSvg(ax, by, 34, 0, actualAngle * 180 / Math.PI, COLORS.aux);
                body += svgText(ax + 48, by - 12, `${deg}°`, COLORS.ink, 11, 'start');
            }

            // 方塊中心（沿斜面中點）
            const t = 0.56;
            const cx = ax + (topX - ax) * t;
            const cy = by + (topY - by) * t;
            const ux = Math.cos(actualAngle), uy = -Math.sin(actualAngle); // 沿斜面右上
            const nx = -uy, ny = ux; // 垂直斜面朝右下（指向斜面內）
            const bxCenter = cx - nx * 12;
            const byCenter = cy - ny * 12;

            body += `<g transform="translate(${bxCenter.toFixed(1)},${byCenter.toFixed(1)}) rotate(${(-actualAngle * 180 / Math.PI).toFixed(1)})">`;
            body += `<rect x="-15" y="-12" width="30" height="24" rx="2" fill="#ffffff" stroke="${COLORS.ink}" stroke-width="1.8"/>`;
            body += `</g>`;

            // 重力向量（固定鉛直向下）
            const gLen = 52 + (F - 10) / 40 * 34;
            const gx = bxCenter;
            const gy = byCenter + gLen;
            const fParLen = gLen * Math.sin(actualAngle);
            const fPerpLen = gLen * Math.cos(actualAngle);

            const parTipX = bxCenter - ux * fParLen;
            const parTipY = byCenter - uy * fParLen;
            const perpTipX = bxCenter + nx * fPerpLen;
            const perpTipY = byCenter + ny * fPerpLen;

            // 分解虛線與直角
            body += `<line x1="${gx.toFixed(1)}" y1="${gy.toFixed(1)}" x2="${parTipX.toFixed(1)}" y2="${parTipY.toFixed(1)}" stroke="${COLORS.y}" stroke-width="1.3" stroke-dasharray="4 4"/>`;
            body += `<line x1="${gx.toFixed(1)}" y1="${gy.toFixed(1)}" x2="${perpTipX.toFixed(1)}" y2="${perpTipY.toFixed(1)}" stroke="${COLORS.x}" stroke-width="1.3" stroke-dasharray="4 4"/>`;
            body += drawRightAngle(perpTipX, perpTipY, -nx, -ny, -ux, -uy, 7, COLORS.aux);

            // F∥ 與 F⊥ 與 W 箭頭
            if (deg > 2) body += arrowLine(bxCenter, byCenter, parTipX, parTipY, 'x', 2.4, prefix);
            if (deg < 88) body += arrowLine(bxCenter, byCenter, perpTipX, perpTipY, 'y', 2.4, prefix);
            body += arrowLine(bxCenter, byCenter, gx, gy, 'primary', 3, prefix);

            // 標籤
            body += svgText(gx + 6, gy + 10, `mg = ${F} N`, COLORS.primary, 11, 'start');
            if (deg > 8) body += svgText(parTipX - 10, parTipY - 12, 'F∥', COLORS.x, 12, 'end');
            if (deg < 82) body += svgText(perpTipX + 12, perpTipY + 8, 'F⊥', COLORS.y, 12, 'start');
            body += `<circle cx="${bxCenter.toFixed(1)}" cy="${byCenter.toFixed(1)}" r="2.8" fill="${COLORS.ink}"/>`;
            void safeRad;
            void wedgeLen;
        }

        svg.innerHTML = body;

        // 更新控制項文字與 KaTeX 數值
        el('vecSbForceVal').textContent = `${F} N`;
        el('vecSbAngleVal').textContent = `${deg}°`;
        el('vecSbForceLabel').textContent = mode === 'incline' ? '物體重力 W = mg' : '力的大小 F';
        el('vecSbAngleLabel').textContent = mode === 'incline' ? '斜面傾角 θ' : '夾角 θ（與 +x 軸）';
        el('vecSbTagX').textContent = mode === 'incline' ? '沿斜面分力 F∥' : '水平分量 Fx';
        el('vecSbTagY').textContent = mode === 'incline' ? '垂直斜面分力 F⊥' : '鉛直分量 Fy';
        el('vecSbReadX').innerHTML = renderTex(res.fxTex, false);
        el('vecSbReadY').innerHTML = renderTex(res.fyTex, false);

        document.querySelectorAll('.vec-preset-btn').forEach(btn => {
            btn.classList.toggle('is-active', parseInt(btn.dataset.deg, 10) === deg);
        });
    }

    // ======================================================================
    // 步驟 3：動態題目 SVG 繪圖器（答後顯示 .vec-sol-layer）
    // ======================================================================
    function buildLegend(items) {
        const leg = el('vecQLegend');
        if (!leg) return;
        leg.innerHTML = items.map(it =>
            `<span class="vec-leg-item"><span class="vec-leg-swatch is-${it.cls}"></span>${escapeHtml(it.text)}</span>`
        ).join('');
    }

    function renderDiagramSvg(diagram, showSolution) {
        const svg = el('vecQSvg');
        const wrap = el('vecQDiagram');
        if (!svg || !wrap || !diagram) return;

        wrap.classList.toggle('is-revealed', !!showSolution);
        const W = 420, H = 260;
        const prefix = 'qsvg';
        let body = svgDefs(prefix);
        let sol = '';
        let legendItems = [];

        if (diagram.kind === 'single_axis') {
            const ox = W / 2, oy = H / 2;
            const maxLen = 96;
            const mag = Math.hypot(diagram.vx, diagram.vy) || 1;
            const scale = maxLen / mag;
            const tx = ox + diagram.vx * scale;
            const ty = oy - diagram.vy * scale;

            // 座標格
            for (let x = ox - 150; x <= ox + 150; x += 30) {
                body += `<line x1="${x}" y1="18" x2="${x}" y2="${H - 18}" stroke="${COLORS.grid}" stroke-width="1"/>`;
            }
            for (let y = oy - 90; y <= oy + 90; y += 30) {
                body += `<line x1="36" y1="${y}" x2="${W - 36}" y2="${y}" stroke="${COLORS.grid}" stroke-width="1"/>`;
            }
            body += arrowLine(28, oy, W - 28, oy, 'aux', 1.4, prefix);
            body += arrowLine(ox, H - 14, ox, 14, 'aux', 1.4, prefix);
            body += svgText(W - 18, oy, 'x', COLORS.aux, 12, 'start');
            body += svgText(ox, 10, 'y', COLORS.aux, 12, 'middle');

            // 夾角弧（依 refAxis 與 quadrant）
            const a = diagram.angleFromPosX;
            let refDeg = 0;
            if (diagram.refAxis === 'x') refDeg = (diagram.quad === 1 || diagram.quad === 4) ? 0 : 180;
            else refDeg = (diagram.quad === 1 || diagram.quad === 2) ? 90 : 270;
            const startD = Math.min(a, refDeg);
            const endD = Math.max(a, refDeg);
            const arcStart = (endD - startD > 180) ? endD : startD;
            const arcEnd = (endD - startD > 180) ? startD : endD;
            body += angleArcSvg(ox, oy, 30, arcStart, arcEnd, COLORS.primary);
            let midDeg = (arcStart + (arcEnd < arcStart ? arcEnd + 360 : arcEnd)) / 2;
            const midRad = midDeg * Math.PI / 180;
            body += svgText(ox + 44 * Math.cos(midRad), oy - 44 * Math.sin(midRad), `${diagram.theta}°`, COLORS.primary, 11);

            // 向量本體
            body += arrowLine(ox, oy, tx, ty, 'primary', 3, prefix);
            const lblOffX = diagram.vx >= 0 ? 10 : -10;
            const lblOffY = diagram.vy >= 0 ? -14 : 14;
            body += svgText(tx + lblOffX, ty + lblOffY, diagram.label, COLORS.primary, 12, diagram.vx >= 0 ? 'start' : 'end');
            body += `<circle cx="${ox}" cy="${oy}" r="3.2" fill="${COLORS.ink}"/>`;

            // 答後疊加分量與虛線
            const sx = diagram.vx >= 0 ? -1 : 1;
            const sy = diagram.vy >= 0 ? 1 : -1;
            sol += `<line x1="${tx.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${oy}" stroke="${COLORS.y}" stroke-width="1.5" stroke-dasharray="4 4"/>`;
            sol += `<line x1="${tx.toFixed(1)}" y1="${ty.toFixed(1)}" x2="${ox}" y2="${ty.toFixed(1)}" stroke="${COLORS.x}" stroke-width="1.5" stroke-dasharray="4 4"/>`;
            sol += drawRightAngle(tx, oy, sx, 0, 0, sy, 8, COLORS.aux);
            sol += arrowLine(ox, oy, tx, oy, 'x', 2.4, prefix);
            sol += arrowLine(ox, oy, ox, ty, 'y', 2.4, prefix);
            sol += svgText(ox + (tx - ox) / 2, oy + (diagram.vy >= 0 ? 18 : -18), diagram.fxLabel, COLORS.x, 11);
            sol += svgText(ox + (diagram.vx >= 0 ? -10 : 10), oy + (ty - oy) / 2, diagram.fyLabel, COLORS.y, 11, diagram.vx >= 0 ? 'end' : 'start');

            legendItems = [
                { cls: 'primary', text: '原力 F' },
                { cls: 'x', text: 'x 分量（答後顯示）' },
                { cls: 'y', text: 'y 分量（答後顯示）' },
            ];
        } else if (diagram.kind === 'incline') {
            const ax = 68, ay = 216;
            const bx = 342, by = 216;
            const sRad = Math.max(20, Math.min(56, diagram.theta)) * Math.PI / 180;
            const topY = Math.max(28, by - Math.min(176, Math.tan(sRad) * (bx - ax)));
            const actualAngle = Math.atan2(by - topY, bx - ax);

            body += `<polygon points="${ax},${by} ${bx},${by} ${bx},${topY.toFixed(1)}" fill="${COLORS.surface}" stroke="${COLORS.axis}" stroke-width="1.6"/>`;
            body += angleArcSvg(ax, by, 38, 0, actualAngle * 180 / Math.PI, COLORS.aux);
            body += svgText(ax + 52, by - 12, `${diagram.theta}°`, COLORS.ink, 12, 'start');

            const t = 0.56;
            const cx = ax + (bx - ax) * t;
            const cy = by + (topY - by) * t;
            const ux = Math.cos(actualAngle), uy = -Math.sin(actualAngle);
            const nx = -uy, ny = ux;
            const bxC = cx - nx * 13;
            const byC = cy - ny * 13;

            body += `<g transform="translate(${bxC.toFixed(1)},${byC.toFixed(1)}) rotate(${(-actualAngle * 180 / Math.PI).toFixed(1)})">`;
            body += `<rect x="-18" y="-13" width="36" height="26" rx="2" fill="#ffffff" stroke="${COLORS.ink}" stroke-width="1.8"/>`;
            body += `</g>`;

            const gLen = 84;
            const gx = bxC, gy = byC + gLen;
            body += arrowLine(bxC, byC, gx, gy, 'primary', 3, prefix);
            body += svgText(gx + 10, gy - 4, diagram.wLabel, COLORS.primary, 12, 'start');
            body += `<circle cx="${bxC.toFixed(1)}" cy="${byC.toFixed(1)}" r="3" fill="${COLORS.ink}"/>`;

            // 答後疊加 F∥ 與 F⊥
            const fParLen = gLen * Math.sin(actualAngle);
            const fPerpLen = gLen * Math.cos(actualAngle);
            const parX = bxC - ux * fParLen, parY = byC - uy * fParLen;
            const perpX = bxC + nx * fPerpLen, perpY = byC + ny * fPerpLen;

            sol += `<line x1="${gx.toFixed(1)}" y1="${gy.toFixed(1)}" x2="${parX.toFixed(1)}" y2="${parY.toFixed(1)}" stroke="${COLORS.y}" stroke-width="1.4" stroke-dasharray="4 4"/>`;
            sol += `<line x1="${gx.toFixed(1)}" y1="${gy.toFixed(1)}" x2="${perpX.toFixed(1)}" y2="${perpY.toFixed(1)}" stroke="${COLORS.x}" stroke-width="1.4" stroke-dasharray="4 4"/>`;
            sol += drawRightAngle(perpX, perpY, -nx, -ny, -ux, -uy, 8, COLORS.aux);
            sol += arrowLine(bxC, byC, parX, parY, 'x', 2.5, prefix);
            sol += arrowLine(bxC, byC, perpX, perpY, 'y', 2.5, prefix);
            sol += svgText(parX - 10, parY - 12, diagram.parLabel, COLORS.x, 11, 'end');
            sol += svgText(perpX + 12, perpY + 8, diagram.perpLabel, COLORS.y, 11, 'start');

            legendItems = [
                { cls: 'primary', text: '重力 W' },
                { cls: 'x', text: '沿斜面 F∥（答後）' },
                { cls: 'y', text: '垂直斜面 F⊥（答後）' },
            ];
        } else if (diagram.kind === 'two_vectors') {
            const v1 = diagram.v1, v2 = diagram.v2;
            const rx = v1.x + v2.x, ry = v1.y + v2.y;
            const ox = diagram.isCollinear ? 160 : (v2.x < 0 ? 220 : 120);
            const oy = diagram.isCollinear ? 140 : 196;
            const maxSpan = Math.max(
                Math.abs(v1.x), Math.abs(v1.y), Math.abs(v2.x), Math.abs(v2.y),
                Math.abs(rx), Math.abs(ry), 1
            );
            const scale = (diagram.isCollinear ? 150 : 112) / maxSpan;

            const t1x = ox + v1.x * scale, t1y = oy - v1.y * scale;
            const t2x = ox + v2.x * scale, t2y = oy - v2.y * scale;
            const rtx = ox + rx * scale, rty = oy - ry * scale;

            // 參考軸
            body += `<line x1="28" y1="${oy}" x2="${W - 28}" y2="${oy}" stroke="${COLORS.grid}" stroke-width="1.2"/>`;
            body += `<line x1="${ox}" y1="20" x2="${ox}" y2="${H - 20}" stroke="${COLORS.grid}" stroke-width="1.2"/>`;

            body += arrowLine(ox, oy, t1x, t1y, v1.color || 'x', 2.8, prefix);
            body += arrowLine(ox, oy, t2x, diagram.isCollinear ? t2y - 10 : t2y, v2.color || 'y', 2.8, prefix);

            body += svgText((ox + t1x) / 2, oy + 18, v1.label, COLORS[v1.color || 'x'], 11);
            if (diagram.isCollinear) {
                body += svgText((ox + t2x) / 2, oy - 26, v2.label, COLORS[v2.color || 'y'], 11);
            } else {
                const lx = v2.x < 0 ? t2x - 8 : (v2.x === 0 ? ox - 10 : t2x + 8);
                const anchor = v2.x <= 0 ? 'end' : 'start';
                body += svgText(lx, (oy + t2y) / 2, v2.label, COLORS[v2.color || 'y'], 11, anchor);
            }

            if (diagram.angleBetween === 90) {
                body += drawRightAngle(ox, oy, 1, 0, 0, -1, 10, COLORS.aux);
            } else if (diagram.angleBetween === 120) {
                body += angleArcSvg(ox, oy, 28, 0, 120, COLORS.aux);
                body += svgText(ox + 20, oy - 36, '120°', COLORS.ink, 11, 'start');
            }
            body += `<circle cx="${ox}" cy="${oy}" r="3.2" fill="${COLORS.ink}"/>`;

            // 答後疊加：平行四邊形 / 合力箭頭
            if (!diagram.isCollinear) {
                sol += `<line x1="${t1x.toFixed(1)}" y1="${t1y.toFixed(1)}" x2="${rtx.toFixed(1)}" y2="${rty.toFixed(1)}" stroke="${COLORS.aux}" stroke-width="1.3" stroke-dasharray="4 4"/>`;
                sol += `<line x1="${t2x.toFixed(1)}" y1="${t2y.toFixed(1)}" x2="${rtx.toFixed(1)}" y2="${rty.toFixed(1)}" stroke="${COLORS.aux}" stroke-width="1.3" stroke-dasharray="4 4"/>`;
                sol += arrowLine(ox, oy, rtx, rty, 'primary', 3.2, prefix);
                sol += svgText(rtx + (rx >= 0 ? 8 : -8), rty - 12, diagram.resultantLabel, COLORS.primary, 12, rx >= 0 ? 'start' : 'end');
                if (diagram.showResultantAngle) {
                    sol += angleArcSvg(ox, oy, 36, 0, diagram.showResultantAngle, COLORS.primary);
                }
            } else {
                sol += arrowLine(ox, oy + 32, rtx, oy + 32, 'primary', 3.2, prefix);
                sol += svgText((ox + rtx) / 2, oy + 48, diagram.resultantLabel, COLORS.primary, 12);
            }

            legendItems = [
                { cls: 'x', text: '力 1' },
                { cls: 'y', text: '力 2' },
                { cls: 'primary', text: '合力 R（答後顯示）' },
            ];
        } else if (diagram.kind === 'graphical') {
            const cell = 24;
            const ox = 190, oy = 152;
            for (let gx = -6; gx <= 7; gx++) {
                const x = ox + gx * cell;
                body += `<line x1="${x}" y1="${oy - 5 * cell}" x2="${x}" y2="${oy + 4 * cell}" stroke="${COLORS.grid}" stroke-width="1"/>`;
            }
            for (let gy = -4; gy <= 5; gy++) {
                const y = oy - gy * cell;
                body += `<line x1="${ox - 6 * cell}" y1="${y}" x2="${ox + 7 * cell}" y2="${y}" stroke="${COLORS.grid}" stroke-width="1"/>`;
            }
            body += arrowLine(ox - 6 * cell, oy, ox + 7 * cell + 8, oy, 'aux', 1.3, prefix);
            body += arrowLine(ox, oy + 4 * cell, ox, oy - 5 * cell - 8, 'aux', 1.3, prefix);

            const ax = ox + diagram.ax * cell, ay = oy - diagram.ay * cell;
            const bx = ox + diagram.bx * cell, by = oy - diagram.by * cell;
            const cx = ox + diagram.cx * cell, cy = oy - diagram.cy * cell;

            body += arrowLine(ox, oy, ax, ay, 'x', 2.6, prefix);
            body += arrowLine(ox, oy, bx, by, 'y', 2.6, prefix);
            body += arrowLine(ox, oy, cx, cy, 'primary', 3, prefix);

            body += svgText(ax + (diagram.ax >= 0 ? 10 : -10), ay - 8, 'A', COLORS.x, 13, diagram.ax >= 0 ? 'start' : 'end');
            body += svgText(bx + (diagram.bx >= 0 ? 10 : -10), by - 8, 'B', COLORS.y, 13, diagram.bx >= 0 ? 'start' : 'end');
            body += svgText(cx + (diagram.cx >= 0 ? 10 : -10), cy - 10, 'C = ?', COLORS.primary, 13, diagram.cx >= 0 ? 'start' : 'end');
            body += `<circle cx="${ox}" cy="${oy}" r="3.2" fill="${COLORS.ink}"/>`;

            // 答後疊加幾何構造線
            if (diagram.mode === 'add') {
                sol += `<line x1="${ax}" y1="${ay}" x2="${cx}" y2="${cy}" stroke="${COLORS.aux}" stroke-width="1.4" stroke-dasharray="4 4"/>`;
                sol += `<line x1="${bx}" y1="${by}" x2="${cx}" y2="${cy}" stroke="${COLORS.aux}" stroke-width="1.4" stroke-dasharray="4 4"/>`;
            } else if (diagram.mode === 'subAB') {
                sol += arrowLine(bx, by, ax, ay, 'aux', 1.8, prefix, { dashed: true });
                sol += svgText((ax + bx) / 2, (ay + by) / 2 - 12, 'B→A', COLORS.aux, 11);
            } else {
                sol += arrowLine(ax, ay, bx, by, 'aux', 1.8, prefix, { dashed: true });
                sol += svgText((ax + bx) / 2, (ay + by) / 2 - 12, 'A→B', COLORS.aux, 11);
            }

            legendItems = [
                { cls: 'x', text: '向量 A' },
                { cls: 'y', text: '向量 B' },
                { cls: 'primary', text: '向量 C' },
                { cls: 'dashed', text: '幾何構造線（答後）' },
            ];
        } else if (diagram.kind === 'multi_force') {
            const ox = W / 2, oy = H / 2 + 8;
            const maxF = Math.max(...diagram.forces.map(f => f.F), Math.hypot(diagram.rx, diagram.ry), 1);
            const scale = 92 / maxF;

            for (let x = ox - 150; x <= ox + 150; x += 30) {
                body += `<line x1="${x}" y1="18" x2="${x}" y2="${H - 18}" stroke="${COLORS.grid}" stroke-width="1"/>`;
            }
            for (let y = oy - 90; y <= oy + 90; y += 30) {
                body += `<line x1="36" y1="${y}" x2="${W - 36}" y2="${y}" stroke="${COLORS.grid}" stroke-width="1"/>`;
            }
            body += arrowLine(28, oy, W - 28, oy, 'aux', 1.2, prefix);
            body += arrowLine(ox, H - 14, ox, 14, 'aux', 1.2, prefix);

            diagram.forces.forEach((f, idx) => {
                const tx = ox + f.x * scale;
                const ty = oy - f.y * scale;
                const cKey = idx === 0 ? 'x' : (idx === 1 ? 'y' : 'aux');
                body += arrowLine(ox, oy, tx, ty, cKey, 2.5, prefix);
                const lx = tx + (f.x > 0.1 ? 8 : (f.x < -0.1 ? -8 : 8));
                const ly = ty + (f.y > 0.1 ? -10 : (f.y < -0.1 ? 14 : -10));
                const ta = f.x < -0.1 ? 'end' : 'start';
                body += svgText(lx, ly, f.label, COLORS[cKey], 11, ta);
                if (f.deg > 0 && f.deg < 90) {
                    body += angleArcSvg(ox, oy, 26, 0, f.deg, COLORS.x);
                    body += svgText(ox + 38, oy - 12, `${f.deg}°`, COLORS.x, 10);
                }
            });
            body += `<circle cx="${ox}" cy="${oy}" r="3.2" fill="${COLORS.ink}"/>`;

            // 答後疊加總合力 R
            const rtx = ox + diagram.rx * scale;
            const rty = oy - diagram.ry * scale;
            if (Math.abs(diagram.rx) > 0.1 && Math.abs(diagram.ry) > 0.1) {
                sol += `<line x1="${rtx.toFixed(1)}" y1="${rty.toFixed(1)}" x2="${rtx.toFixed(1)}" y2="${oy}" stroke="${COLORS.primary}" stroke-width="1.2" stroke-dasharray="3 3"/>`;
                sol += `<line x1="${rtx.toFixed(1)}" y1="${rty.toFixed(1)}" x2="${ox}" y2="${rty.toFixed(1)}" stroke="${COLORS.primary}" stroke-width="1.2" stroke-dasharray="3 3"/>`;
            }
            sol += arrowLine(ox, oy, rtx, rty, 'primary', 3.2, prefix);
            sol += svgText(rtx + (diagram.rx >= 0 ? 8 : -8), rty - 14, diagram.rLabel, COLORS.primary, 12, diagram.rx >= 0 ? 'start' : 'end');

            legendItems = [
                { cls: 'x', text: '斜向力 F₁' },
                { cls: 'y', text: '軸向力 F₂' },
                { cls: 'primary', text: '總合力 R（答後顯示）' },
            ];
        }

        svg.innerHTML = `${body}<g class="vec-sol-layer">${sol}</g>`;
        buildLegend(legendItems);
    }

    // ======================================================================
    // 三步驟流程與練習互動
    // ======================================================================
    function setStep(step) {
        state.step = step;
        el('ppPickSection').hidden = step !== 'pick';
        el('ppReviewSection').hidden = step !== 'review';
        el('ppPracticeSection').hidden = step !== 'practice';

        document.querySelectorAll('.pp-step-btn').forEach(btn => {
            const active = btn.dataset.step === step;
            btn.classList.toggle('is-active', active);
            if (active) btn.setAttribute('aria-current', 'step');
            else btn.removeAttribute('aria-current');
        });
    }

    function renderReviewForMode(mode) {
        const keys = mode === 'mixed' ? Kit.CATEGORIES : [mode];
        const isSingle = keys.length === 1;

        el('ppReviewTitle').textContent = mode === 'mixed'
            ? '綜合複習：4 個主題一次看完'
            : `主題複習：${modeDisplayName(mode)}`;

        const grid = el('ppReviewGrid');
        grid.className = isSingle ? 'pp-review-grid is-single' : 'pp-review-grid';
        grid.innerHTML = '';

        for (const k of keys) {
            const topic = Kit.REVIEW_TOPICS[k];
            if (!topic) continue;
            const card = document.createElement('article');
            card.className = 'pp-review-card';
            const eqHtml = topic.equations
                .map(tex => `<div class="pp-review-ex">${renderTex(tex, false)}</div>`)
                .join('');
            card.innerHTML = `
                <div class="pp-review-head">
                    <span class="pp-review-num">${escapeHtml(topic.num)}</span>
                    <h2 class="pp-review-title">${escapeHtml(topic.title)}</h2>
                </div>
                <p class="pp-review-desc">${escapeHtml(topic.desc)}</p>
                ${eqHtml}
            `;
            grid.appendChild(card);
        }

        el('ppStartPracticeBtn').textContent = `複習好了，開始練習（${state.count} 題） →`;
        renderSandboxSvg();
    }

    function startRound(questions, isRetry) {
        state.questions = questions;
        state.index = 0;
        state.answered = false;
        state.correctCount = 0;
        state.wrongItems = [];
        state.catStats = {};
        state.isRetryRound = !!isRetry;
        el('ppCurrentModeLabel').textContent = isRetry ? `${modeDisplayName(state.mode)}（錯題）` : modeDisplayName(state.mode);
        el('ppSummary').hidden = true;
        el('ppStage').hidden = false;
        renderQuestion();
    }

    function newStandardRound() {
        const qs = Kit.generateRound(state.mode, state.count);
        startRound(qs, false);
    }

    function updateProgressBar() {
        const total = state.questions.length;
        const done = state.index + (state.answered ? 1 : 0);
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        el('ppProgressFill').style.width = `${pct}%`;
        const label = state.isRetryRound ? '錯題重練 · ' : '';
        el('ppProgressText').textContent = `${label}第 ${Math.min(state.index + 1, total)} / ${total} 題`;
        el('ppScoreText').textContent = `答對 ${state.correctCount} 題`;
    }

    function renderQuestion() {
        const q = state.questions[state.index];
        if (!q) {
            renderSummary();
            return;
        }
        state.answered = false;
        updateProgressBar();

        el('ppQBadge').textContent = q.categoryLabel;
        el('ppQPrompt').textContent = q.prompt;

        renderDiagramSvg(q.diagram, false);

        const formulaBox = el('ppQFormula');
        if (q.promptTex) {
            formulaBox.classList.remove('is-empty');
            formulaBox.innerHTML = renderTex(q.promptTex, true);
        } else {
            formulaBox.classList.add('is-empty');
            formulaBox.innerHTML = '';
        }

        const hintBox = el('ppHintBox');
        hintBox.hidden = true;
        hintBox.textContent = q.hint;

        const fb = el('ppFeedback');
        fb.hidden = true;
        fb.className = 'pp-feedback';
        fb.innerHTML = '';

        const answerArea = el('ppAnswerArea');
        answerArea.innerHTML = '';

        const grid = document.createElement('div');
        grid.className = 'pp-mcq-grid';
        q.choices.forEach((tex, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pp-choice-btn';
            btn.dataset.idx = String(idx);
            btn.innerHTML = `
                <span class="pp-choice-idx">${idx + 1}</span>
                <span class="pp-choice-body">${renderTex(tex, false)}</span>
            `;
            btn.addEventListener('click', () => {
                if (!state.answered) submitMcq(idx);
            });
            grid.appendChild(btn);
        });
        answerArea.appendChild(grid);

        el('ppNextBtn').hidden = true;
        el('ppHintBtn').hidden = false;
        el('ppNextBtn').textContent = (state.index + 1 >= state.questions.length) ? '看本次結果 →' : '下一題 →';
    }

    function recordOutcome(q, isCorrect) {
        state.answered = true;
        state.totalPracticed++;
        if (!state.catStats[q.category]) {
            state.catStats[q.category] = { total: 0, correct: 0 };
        }
        state.catStats[q.category].total++;
        if (isCorrect) {
            state.correctCount++;
            state.totalCorrect++;
            state.catStats[q.category].correct++;
        } else {
            state.wrongItems.push(q);
        }
        saveProgress();
        updateProgressBar();
    }

    function showFeedback(q, isCorrect, message) {
        const fb = el('ppFeedback');
        fb.hidden = false;
        fb.className = `pp-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`;

        const stepsHtml = (q.stepsTex || [])
            .map(s => `<div class="pp-step-line">${renderTex(s, false)}</div>`)
            .join('');

        fb.innerHTML = `
            <p class="pp-fb-head">${isCorrect ? '答對了' : '再對照看看'}</p>
            ${message ? `<p class="pp-fb-msg">${escapeHtml(message)}</p>` : ''}
            <p class="pp-fb-ans">正確答案：${renderTex(q.answerDisplayTex, false)}</p>
            ${stepsHtml ? `<div class="pp-steps">${stepsHtml}</div>` : ''}
        `;

        el('ppHintBtn').hidden = true;
        el('ppNextBtn').hidden = false;
    }

    function submitMcq(chosenIdx) {
        if (state.answered) return;
        const q = state.questions[state.index];
        if (!q) return;

        const res = Kit.gradeChoice(q, chosenIdx);
        const buttons = el('ppAnswerArea').querySelectorAll('.pp-choice-btn');
        buttons.forEach(btn => {
            const i = parseInt(btn.dataset.idx, 10);
            btn.disabled = true;
            if (i === q.correctIndex) btn.classList.add('is-correct');
            else if (i === chosenIdx && !res.correct) btn.classList.add('is-wrong');
        });

        // 在同一張向量圖上疊加分解／合力詳解圖層
        el('vecQDiagram').classList.add('is-revealed');

        recordOutcome(q, res.correct);
        showFeedback(q, res.correct, res.message);
    }

    function nextQuestion() {
        if (state.index + 1 >= state.questions.length) {
            renderSummary();
            return;
        }
        state.index++;
        renderQuestion();
    }

    function renderSummary() {
        el('ppStage').hidden = true;
        const sum = el('ppSummary');
        sum.hidden = false;

        const total = state.questions.length;
        const pct = total > 0 ? Math.round((state.correctCount / total) * 100) : 0;
        let msg = '空間直覺很穩，已經能快速拆解與合成向量了。';
        if (pct < 60) msg = '建議打開右上角「三角與向量小抄」，回頭拖一下沙盒再重練錯題。';
        else if (pct < 90) msg = '觀念不錯，把答錯的那幾題再對照圖解練一次就更熟練了。';

        el('ppSummaryScore').textContent = `${state.correctCount} / ${total}`;
        el('ppSummaryPct').textContent = `正確率 ${pct}%`;
        el('ppSummaryMsg').textContent = msg;

        const statsWrap = el('ppCatStats');
        statsWrap.innerHTML = '';
        for (const cat of Kit.CATEGORIES) {
            const st = state.catStats[cat];
            if (!st) continue;
            const cPct = Math.round((st.correct / st.total) * 100);
            const div = document.createElement('div');
            div.className = 'pp-cat-stat';
            div.innerHTML = `
                <div class="pp-cat-stat-head">
                    <span>${escapeHtml(Kit.CATEGORY_LABEL[cat])}</span>
                    <span style="font-family: var(--sw-mono);">${st.correct}/${st.total}</span>
                </div>
                <div class="pp-cat-bar"><div class="pp-cat-bar-fill" style="width:${cPct}%;"></div></div>
            `;
            statsWrap.appendChild(div);
        }

        const retryBtn = el('ppRetryWrongBtn');
        if (state.wrongItems.length > 0) {
            retryBtn.hidden = false;
            retryBtn.textContent = `只重練錯題（${state.wrongItems.length} 題）`;
        } else {
            retryBtn.hidden = true;
        }
    }

    function init() {
        loadProgress();
        updateNavStat();

        // 步驟指示列
        document.querySelectorAll('.pp-step-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const target = btn.dataset.step;
                if (target === 'review') renderReviewForMode(state.mode);
                else if (target === 'practice' && state.questions.length === 0) newStandardRound();
                setStep(target);
            });
        });

        // 題數切換
        const countBtns = document.querySelectorAll('.pp-count-btn');
        countBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                countBtns.forEach(b => b.classList.remove('is-active'));
                btn.classList.add('is-active');
                state.count = parseInt(btn.dataset.count, 10) || 10;
                el('ppStartPracticeBtn').textContent = `複習好了，開始練習（${state.count} 題） →`;
            });
        });

        // 步驟 1：選項目
        document.querySelectorAll('.pp-pick-card').forEach(card => {
            card.addEventListener('click', () => {
                state.mode = card.dataset.mode;
                renderReviewForMode(state.mode);
                setStep('review');
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        });

        // 步驟 2：沙盒互動
        document.querySelectorAll('.vec-mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.vec-mode-btn').forEach(b => b.classList.remove('is-active'));
                btn.classList.add('is-active');
                state.sbMode = btn.dataset.sbMode;
                renderSandboxSvg();
            });
        });

        el('vecSbForce').addEventListener('input', e => {
            state.sbForce = parseInt(e.target.value, 10) || 25;
            renderSandboxSvg();
        });

        el('vecSbAngle').addEventListener('input', e => {
            state.sbAngle = parseInt(e.target.value, 10) || 0;
            renderSandboxSvg();
        });

        document.querySelectorAll('.vec-preset-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const deg = parseInt(btn.dataset.deg, 10);
                state.sbAngle = deg;
                el('vecSbAngle').value = String(deg);
                renderSandboxSvg();
            });
        });

        // 步驟 2：重選項目 / 開始練習
        el('ppBackToPickBtn').addEventListener('click', () => setStep('pick'));
        el('ppStartPracticeBtn').addEventListener('click', () => {
            newStandardRound();
            setStep('practice');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });

        // 步驟 3：換其他項目
        el('ppPracticePickBtn').addEventListener('click', () => setStep('pick'));
        el('ppChangeTopicBtn').addEventListener('click', () => setStep('pick'));

        // 小抄折疊
        const csBtn = el('ppCheatBtn');
        const csPanel = el('ppCheatsheet');
        csBtn.addEventListener('click', () => {
            const open = csPanel.hidden;
            csPanel.hidden = !open;
            csBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        });

        // 提示／下一題
        el('ppHintBtn').addEventListener('click', () => {
            el('ppHintBox').hidden = false;
        });
        el('ppNextBtn').addEventListener('click', nextQuestion);

        // 結算頁
        el('ppRetryWrongBtn').addEventListener('click', () => {
            startRound(state.wrongItems.slice(), true);
        });
        el('ppNewRoundBtn').addEventListener('click', newStandardRound);

        // 鍵盤操作：僅在步驟 3 作答時啟用，不干擾沙盒滑桿
        document.addEventListener('keydown', e => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            if (state.step !== 'practice' || el('ppStage').hidden) return;
            const q = state.questions[state.index];
            if (!q) return;

            if (state.answered && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                nextQuestion();
                return;
            }
            if (!state.answered && ['1', '2', '3', '4'].includes(e.key)) {
                e.preventDefault();
                submitMcq(parseInt(e.key, 10) - 1);
            }
        });

        renderReviewForMode(state.mode);
        setStep('pick');
    }

    init();
})();
