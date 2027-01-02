/**
 * kinematics-graphs-app.js — 物理練習室 03：運動學圖形判讀 互動介面
 * 流程：1. 選擇項目 → 2. 主題複習（雙圖連動沙盒） → 3. 開始練習（動態 SVG 圖＋答後高亮疊加）
 */
(function () {
    'use strict';

    const Kit = window.KinematicsGraphsKit;
    if (!Kit) return;

    const STORAGE_KEY = 'samphy_practice_kinematics_v1';

    const COLORS = {
        curve: '#1d4ed8',
        pos:   '#0f766e',
        neg:   '#c83226',
        aux:   '#64748b',
        grid:  '#e2e8f0',
        ink:   '#0f172a',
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
        sbV0: 4,
        sbA: -2,
    };

    const el = id => document.getElementById(id);

    function loadProgress() {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            const p = JSON.parse(raw);
            if (typeof p.total === 'number') state.totalPracticed = p.total;
            if (typeof p.correct === 'number') state.totalCorrect = p.correct;
        } catch (e) {}
    }

    function saveProgress() {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
                total: state.totalPracticed,
                correct: state.totalCorrect,
            }));
        } catch (e) {}
        updateNavStat();
    }

    function updateNavStat() {
        const node = el('ppTotalStat');
        if (node) node.textContent = `累計已練 ${state.totalPracticed} 題`;
    }

    function renderTex(tex, displayMode) {
        if (typeof window.katex !== 'undefined') {
            return window.katex.renderToString(tex, { throwOnError: false, displayMode: !!displayMode });
        }
        return tex;
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function modeDisplayName(mode) {
        return mode === 'mixed' ? '綜合練習' : (Kit.CATEGORY_LABEL[mode] || '綜合練習');
    }

    function svgText(x, y, text, color, size, anchor, weight) {
        return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${color || COLORS.ink}" font-family="IBM Plex Mono, Noto Sans TC, sans-serif" font-size="${size || 11}" font-weight="${weight || '600'}" text-anchor="${anchor || 'middle'}" dominant-baseline="central">${escapeHtml(text)}</text>`;
    }

    function drawPlotFrame(W, H, pad, tMax, yMin, yMax, yLabel) {
        const pw = W - pad.l - pad.r;
        const ph = H - pad.t - pad.b;
        const mapX = t => pad.l + (t / tMax) * pw;
        const mapY = y => pad.t + ph - ((y - yMin) / (yMax - yMin)) * ph;

        let s = '';
        const yStep = (yMax - yMin) > 16 ? 4 : 2;
        for (let t = 0; t <= tMax; t += 1) {
            const x = mapX(t);
            s += `<line x1="${x.toFixed(1)}" y1="${pad.t}" x2="${x.toFixed(1)}" y2="${H - pad.b}" stroke="${COLORS.grid}" stroke-width="1"/>`;
            s += svgText(x, H - pad.b + 14, String(t), COLORS.aux, 10);
        }
        for (let y = Math.ceil(yMin / yStep) * yStep; y <= yMax; y += yStep) {
            const yy = mapY(y);
            s += `<line x1="${pad.l}" y1="${yy.toFixed(1)}" x2="${W - pad.r}" y2="${yy.toFixed(1)}" stroke="${COLORS.grid}" stroke-width="1"/>`;
            s += svgText(pad.l - 10, yy, String(y), COLORS.aux, 10, 'end');
        }
        const y0 = mapY(0);
        if (yMin <= 0 && yMax >= 0) {
            s += `<line x1="${pad.l}" y1="${y0.toFixed(1)}" x2="${W - pad.r + 6}" y2="${y0.toFixed(1)}" stroke="${COLORS.aux}" stroke-width="1.5"/>`;
        }
        s += `<line x1="${pad.l}" y1="${H - pad.b}" x2="${pad.l}" y2="${pad.t - 8}" stroke="${COLORS.aux}" stroke-width="1.5"/>`;
        s += svgText(W - pad.r + 8, Math.min(H - pad.b, Math.max(pad.t, y0)), 't', COLORS.aux, 11, 'start', '700');
        s += svgText(pad.l + 4, pad.t - 16, yLabel, COLORS.ink, 11, 'start', '700');

        return { s, mapX, mapY, y0 };
    }

    // ======================================================================
    // 雙圖連動沙盒渲染
    // ======================================================================
    function renderSandbox() {
        const res = Kit.computeSandbox(state.sbV0, state.sbA, 4);
        const W = 320, H = 200;
        const pad = { l: 38, r: 22, t: 28, b: 26 };

        // x–t 圖
        const xs = res.xtPoints.map(p => p.y);
        const xMin = Math.min(-4, Math.floor((Math.min(...xs) - 2) / 4) * 4);
        const xMax = Math.max(4, Math.ceil((Math.max(...xs) + 2) / 4) * 4);
        const fx = drawPlotFrame(W, H, pad, 4, xMin, xMax, 'x (m)');
        const xtPath = res.xtPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${fx.mapX(p.t).toFixed(1)},${fx.mapY(p.y).toFixed(1)}`).join(' ');
        let xtBody = fx.s + `<path d="${xtPath}" fill="none" stroke="${COLORS.curve}" stroke-width="2.6" stroke-linejoin="round"/>`;
        if (res.tTurn !== null) {
            const xtTurn = res.v0 * res.tTurn + 0.5 * res.a * res.tTurn * res.tTurn;
            xtBody += `<circle cx="${fx.mapX(res.tTurn).toFixed(1)}" cy="${fx.mapY(xtTurn).toFixed(1)}" r="4.5" fill="${COLORS.neg}"/>`;
            xtBody += svgText(fx.mapX(res.tTurn), fx.mapY(xtTurn) - 12, '折返', COLORS.neg, 10);
        }
        el('kinSbXtSvg').innerHTML = xtBody;

        // v–t 圖（正面積青色、負面積紅色）
        const vs = res.vtPoints.map(p => p.y);
        const vMin = Math.min(-8, Math.floor((Math.min(...vs) - 1) / 2) * 2);
        const vMax = Math.max(8, Math.ceil((Math.max(...vs) + 1) / 2) * 2);
        const fv = drawPlotFrame(W, H, pad, 4, vMin, vMax, 'v (m/s)');

        let areaHtml = '';
        for (let i = 0; i < res.vtPoints.length - 1; i++) {
            const p1 = res.vtPoints[i], p2 = res.vtPoints[i + 1];
            const mid = (p1.y + p2.y) / 2;
            if (Math.abs(mid) < 0.01) continue;
            const fill = mid > 0 ? 'rgba(15, 118, 110, 0.22)' : 'rgba(200, 50, 38, 0.22)';
            areaHtml += `<polygon points="${fv.mapX(p1.t).toFixed(1)},${fv.y0.toFixed(1)} ${fv.mapX(p1.t).toFixed(1)},${fv.mapY(p1.y).toFixed(1)} ${fv.mapX(p2.t).toFixed(1)},${fv.mapY(p2.y).toFixed(1)} ${fv.mapX(p2.t).toFixed(1)},${fv.y0.toFixed(1)}" fill="${fill}"/>`;
        }
        const vtPath = res.vtPoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${fv.mapX(p.t).toFixed(1)},${fv.mapY(p.y).toFixed(1)}`).join(' ');
        let vtBody = fv.s + areaHtml + `<path d="${vtPath}" fill="none" stroke="${COLORS.curve}" stroke-width="2.6"/>`;
        if (res.tTurn !== null) {
            vtBody += `<circle cx="${fv.mapX(res.tTurn).toFixed(1)}" cy="${fv.y0.toFixed(1)}" r="4.5" fill="${COLORS.neg}"/>`;
            vtBody += svgText(fv.mapX(res.tTurn), fv.y0 - 14, `v=0`, COLORS.neg, 10);
        }
        el('kinSbVtSvg').innerHTML = vtBody;

        el('kinSbV0Val').textContent = `${state.sbV0} m/s`;
        el('kinSbAVal').textContent = `${state.sbA} m/s²`;
        el('kinSbDx').innerHTML = renderTex(res.dxTex, false);
        el('kinSbDist').innerHTML = renderTex(res.distTex, false);
        el('kinSbStatus').textContent = res.statusText;

        document.querySelectorAll('.kin-preset-btn').forEach(btn => {
            const match = parseInt(btn.dataset.v0, 10) === state.sbV0 && parseInt(btn.dataset.a, 10) === state.sbA;
            btn.classList.toggle('is-active', match);
        });
    }

    // ======================================================================
    // 步驟 3：動態題目圖形繪製（答後疊加 .kin-sol-layer）
    // ======================================================================
    function buildLegend(items) {
        el('kinQLegend').innerHTML = items.map(it =>
            `<span class="kin-leg-item"><span class="kin-leg-swatch is-${it.cls}"></span>${escapeHtml(it.text)}</span>`
        ).join('');
    }

    function renderDiagramSvg(d, showSolution) {
        const wrap = el('kinQDiagram');
        const svg = el('kinQSvg');
        if (!wrap || !svg || !d) return;
        wrap.classList.toggle('is-revealed', !!showSolution);

        const W = 420, H = 260;
        const pad = { l: 46, r: 28, t: 30, b: 30 };
        let body = '';
        let sol = '';
        let legend = [];

        if (d.kind === 'graph_slope') {
            const tMax = Math.max(...d.points.map(p => p.t));
            const ys = d.points.map(p => p.y);
            const yMin = Math.min(-4, Math.floor((Math.min(...ys) - 2) / 2) * 2);
            const yMax = Math.max(4, Math.ceil((Math.max(...ys) + 2) / 2) * 2);
            const f = drawPlotFrame(W, H, pad, tMax, yMin, yMax, d.yLabel);
            const path = d.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${f.mapX(p.t).toFixed(1)},${f.mapY(p.y).toFixed(1)}`).join(' ');
            body = f.s + `<path d="${path}" fill="none" stroke="${COLORS.curve}" stroke-width="2.8" stroke-linejoin="round"/>`;
            d.points.forEach(p => {
                body += `<circle cx="${f.mapX(p.t).toFixed(1)}" cy="${f.mapY(p.y).toFixed(1)}" r="3.2" fill="${COLORS.curve}"/>`;
            });
            const p1 = d.points[d.segIndex], p2 = d.points[d.segIndex + 1];
            const x1 = f.mapX(p1.t), y1 = f.mapY(p1.y), x2 = f.mapX(p2.t), y2 = f.mapY(p2.y);
            sol += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${COLORS.neg}" stroke-width="3.6"/>`;
            sol += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${COLORS.pos}" stroke-width="1.8" stroke-dasharray="4 3"/>`;
            sol += `<line x1="${x2.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${COLORS.pos}" stroke-width="1.8" stroke-dasharray="4 3"/>`;
            sol += svgText((x1 + x2) / 2, y1 + 14, `Δt=${d.dt}`, COLORS.pos, 11);
            sol += svgText(x2 + 8, (y1 + y2) / 2, `Δ=${d.dy}`, COLORS.pos, 11, 'start');
            sol += svgText((x1 + x2) / 2, Math.min(y1, y2) - 14, d.slopeLabel, COLORS.neg, 12);
            legend = [
                { cls: 'curve', text: '原圖形' },
                { cls: 'neg', text: '所問線段（答後）' },
                { cls: 'pos', text: '斜率三角形（答後）' },
            ];
        } else if (d.kind === 'graph_area') {
            const tMax = Math.max(...d.points.map(p => p.t));
            const ys = d.points.map(p => p.y);
            const yMin = Math.min(-8, Math.floor((Math.min(...ys) - 1) / 2) * 2);
            const yMax = Math.max(8, Math.ceil((Math.max(...ys) + 1) / 2) * 2);
            const f = drawPlotFrame(W, H, pad, tMax, yMin, yMax, d.yLabel);
            const path = d.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${f.mapX(p.t).toFixed(1)},${f.mapY(p.y).toFixed(1)}`).join(' ');
            body = f.s + `<path d="${path}" fill="none" stroke="${COLORS.curve}" stroke-width="2.8" stroke-linejoin="round"/>`;
            d.points.forEach(p => {
                body += `<circle cx="${f.mapX(p.t).toFixed(1)}" cy="${f.mapY(p.y).toFixed(1)}" r="3.2" fill="${COLORS.curve}"/>`;
            });
            // 面積著色（細切梯形精準著色正負）
            for (let i = 0; i < d.points.length - 1; i++) {
                const a = d.points[i], b = d.points[i + 1];
                if (a.y * b.y < 0) {
                    const tc = a.t + (-a.y) * (b.t - a.t) / (b.y - a.y);
                    const c1 = a.y > 0 ? 'rgba(15,118,110,0.26)' : 'rgba(200,50,38,0.26)';
                    const c2 = b.y > 0 ? 'rgba(15,118,110,0.26)' : 'rgba(200,50,38,0.26)';
                    sol += `<polygon points="${f.mapX(a.t).toFixed(1)},${f.y0.toFixed(1)} ${f.mapX(a.t).toFixed(1)},${f.mapY(a.y).toFixed(1)} ${f.mapX(tc).toFixed(1)},${f.y0.toFixed(1)}" fill="${c1}"/>`;
                    sol += `<polygon points="${f.mapX(tc).toFixed(1)},${f.y0.toFixed(1)} ${f.mapX(b.t).toFixed(1)},${f.mapY(b.y).toFixed(1)} ${f.mapX(b.t).toFixed(1)},${f.y0.toFixed(1)}" fill="${c2}"/>`;
                } else {
                    const mid = (a.y + b.y) / 2;
                    const c = mid >= 0 ? 'rgba(15,118,110,0.26)' : 'rgba(200,50,38,0.26)';
                    sol += `<polygon points="${f.mapX(a.t).toFixed(1)},${f.y0.toFixed(1)} ${f.mapX(a.t).toFixed(1)},${f.mapY(a.y).toFixed(1)} ${f.mapX(b.t).toFixed(1)},${f.mapY(b.y).toFixed(1)} ${f.mapX(b.t).toFixed(1)},${f.y0.toFixed(1)}" fill="${c}"/>`;
                }
            }
            sol += svgText(pad.l + 90, f.y0 - 24, `+${d.posArea} m`, COLORS.pos, 12, 'middle', '700');
            sol += svgText(W - pad.r - 48, f.y0 + 22, `-${d.negArea} m`, COLORS.neg, 12, 'middle', '700');
            legend = [
                { cls: 'curve', text: 'v–t 曲線' },
                { cls: 'pos', text: '上方面積（正）' },
                { cls: 'neg', text: '下方面積（負）' },
            ];
        } else if (d.kind === 'graph_sign') {
            const tMax = Math.max(...d.points.map(p => p.t));
            const ys = d.points.map(p => p.y);
            const yMin = Math.min(-8, Math.floor((Math.min(...ys) - 1) / 2) * 2);
            const yMax = Math.max(8, Math.ceil((Math.max(...ys) + 1) / 2) * 2);
            const f = drawPlotFrame(W, H, pad, tMax, yMin, yMax, d.yLabel);
            const path = d.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${f.mapX(p.t).toFixed(1)},${f.mapY(p.y).toFixed(1)}`).join(' ');
            body = f.s;
            if (d.highlight) {
                const hx1 = f.mapX(d.highlight.t1), hx2 = f.mapX(d.highlight.t2);
                body += `<rect x="${hx1.toFixed(1)}" y="${pad.t}" width="${(hx2 - hx1).toFixed(1)}" height="${H - pad.t - pad.b}" fill="rgba(29,78,216,0.09)"/>`;
                sol += svgText((hx1 + hx2) / 2, pad.t + 16, `v(${d.vSign}) a(${d.aSign})`, COLORS.neg, 12, 'middle', '700');
            }
            body += `<path d="${path}" fill="none" stroke="${COLORS.curve}" stroke-width="2.8" stroke-linejoin="round"/>`;
            d.points.forEach(p => {
                body += `<circle cx="${f.mapX(p.t).toFixed(1)}" cy="${f.mapY(p.y).toFixed(1)}" r="3.2" fill="${COLORS.curve}"/>`;
            });
            if (d.tTurn !== undefined) {
                sol += `<circle cx="${f.mapX(d.tTurn).toFixed(1)}" cy="${f.y0.toFixed(1)}" r="6" fill="${COLORS.neg}"/>`;
                sol += svgText(f.mapX(d.tTurn), f.y0 - 16, `折返 t=${d.tTurn}s`, COLORS.neg, 11, 'middle', '700');
            }
            legend = [
                { cls: 'curve', text: 'v–t 曲線' },
                { cls: 'neg', text: '關鍵判讀點（答後）' },
            ];
        } else if (d.kind === 'graph_convert') {
            const f = drawPlotFrame(W, H, pad, 4, -4, 12, d.yLabel);
            const pts = [];
            for (let i = 0; i <= 32; i++) {
                const t = (4 * i) / 32;
                let y = 0;
                if (d.curveType === 'parabola_up') y = 0.7 * t * t;
                else if (d.curveType === 'parabola_down') y = 8 * t - 2 * t * t;
                else if (d.curveType === 'linear_pos') y = 2.5 * t;
                else if (d.curveType === 'flat_pos') y = 6;
                pts.push({ t, y });
            }
            const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${f.mapX(p.t).toFixed(1)},${f.mapY(p.y).toFixed(1)}`).join(' ');
            body = f.s + `<path d="${path}" fill="none" stroke="${COLORS.curve}" stroke-width="2.8"/>`;

            // 答後疊加兩條切線示意斜率變化
            [1, 3].forEach(ti => {
                const idx = Math.round((ti / 4) * 32);
                const p = pts[idx], pPrev = pts[Math.max(0, idx - 1)], pNext = pts[Math.min(32, idx + 1)];
                const slope = (pNext.y - pPrev.y) / (pNext.t - pPrev.t);
                const x1 = f.mapX(ti - 0.5), y1 = f.mapY(p.y - slope * 0.5);
                const x2 = f.mapX(ti + 0.5), y2 = f.mapY(p.y + slope * 0.5);
                sol += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${COLORS.neg}" stroke-width="2.2" stroke-dasharray="4 3"/>`;
                sol += `<circle cx="${f.mapX(ti).toFixed(1)}" cy="${f.mapY(p.y).toFixed(1)}" r="4" fill="${COLORS.neg}"/>`;
            });
            legend = [
                { cls: 'curve', text: `${d.graphType === 'xt' ? 'x–t' : 'v–t'} 圖形` },
                { cls: 'neg', text: '切線斜率變化（答後）' },
            ];
        }

        svg.innerHTML = `${body}<g class="kin-sol-layer">${sol}</g>`;
        buildLegend(legend);
    }

    // ======================================================================
    // 三步驟與答題流程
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
        el('ppReviewTitle').textContent = mode === 'mixed' ? '綜合複習：4 個主題一次看完' : `主題複習：${modeDisplayName(mode)}`;
        const grid = el('ppReviewGrid');
        grid.className = keys.length === 1 ? 'pp-review-grid is-single' : 'pp-review-grid';
        grid.innerHTML = '';
        for (const k of keys) {
            const topic = Kit.REVIEW_TOPICS[k];
            if (!topic) continue;
            const card = document.createElement('article');
            card.className = 'pp-review-card';
            card.innerHTML = `
                <div class="pp-review-head">
                    <span class="pp-review-num">${escapeHtml(topic.num)}</span>
                    <h2 class="pp-review-title">${escapeHtml(topic.title)}</h2>
                </div>
                <p class="pp-review-desc">${escapeHtml(topic.desc)}</p>
                ${topic.equations.map(tex => `<div class="pp-review-ex">${renderTex(tex, false)}</div>`).join('')}
            `;
            grid.appendChild(card);
        }
        el('ppStartPracticeBtn').textContent = `複習好了，開始練習（${state.count} 題） →`;
        renderSandbox();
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
        startRound(Kit.generateRound(state.mode, state.count), false);
    }

    function updateProgressBar() {
        const total = state.questions.length;
        const done = state.index + (state.answered ? 1 : 0);
        el('ppProgressFill').style.width = `${total > 0 ? Math.round((done / total) * 100) : 0}%`;
        el('ppProgressText').textContent = `${state.isRetryRound ? '錯題重練 · ' : ''}第 ${Math.min(state.index + 1, total)} / ${total} 題`;
        el('ppScoreText').textContent = `答對 ${state.correctCount} 題`;
    }

    function renderQuestion() {
        const q = state.questions[state.index];
        if (!q) { renderSummary(); return; }
        state.answered = false;
        updateProgressBar();

        el('ppQBadge').textContent = q.categoryLabel;
        el('ppQPrompt').textContent = q.prompt;
        renderDiagramSvg(q.diagram, false);

        const fbBox = el('ppQFormula');
        if (q.promptTex) {
            fbBox.classList.remove('is-empty');
            fbBox.innerHTML = renderTex(q.promptTex, true);
        } else {
            fbBox.classList.add('is-empty');
            fbBox.innerHTML = '';
        }

        el('ppHintBox').hidden = true;
        el('ppHintBox').textContent = q.hint;
        el('ppFeedback').hidden = true;
        el('ppFeedback').className = 'pp-feedback';
        el('ppFeedback').innerHTML = '';

        const answerArea = el('ppAnswerArea');
        answerArea.innerHTML = '';
        const grid = document.createElement('div');
        grid.className = 'pp-mcq-grid';
        q.choices.forEach((tex, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pp-choice-btn';
            btn.dataset.idx = String(idx);
            btn.innerHTML = `<span class="pp-choice-idx">${idx + 1}</span><span class="pp-choice-body">${renderTex(tex, false)}</span>`;
            btn.addEventListener('click', () => { if (!state.answered) submitMcq(idx); });
            grid.appendChild(btn);
        });
        answerArea.appendChild(grid);

        el('ppNextBtn').hidden = true;
        el('ppHintBtn').hidden = false;
        el('ppNextBtn').textContent = (state.index + 1 >= state.questions.length) ? '看本次結果 →' : '下一題 →';
    }

    function submitMcq(chosenIdx) {
        if (state.answered) return;
        const q = state.questions[state.index];
        if (!q) return;

        const res = Kit.gradeChoice(q, chosenIdx);
        el('ppAnswerArea').querySelectorAll('.pp-choice-btn').forEach(btn => {
            const i = parseInt(btn.dataset.idx, 10);
            btn.disabled = true;
            if (i === q.correctIndex) btn.classList.add('is-correct');
            else if (i === chosenIdx && !res.correct) btn.classList.add('is-wrong');
        });

        el('kinQDiagram').classList.add('is-revealed');

        state.answered = true;
        state.totalPracticed++;
        if (!state.catStats[q.category]) state.catStats[q.category] = { total: 0, correct: 0 };
        state.catStats[q.category].total++;
        if (res.correct) { state.correctCount++; state.totalCorrect++; state.catStats[q.category].correct++; }
        else state.wrongItems.push(q);
        saveProgress();
        updateProgressBar();

        const fb = el('ppFeedback');
        fb.hidden = false;
        fb.className = `pp-feedback ${res.correct ? 'is-correct' : 'is-wrong'}`;
        fb.innerHTML = `
            <p class="pp-fb-head">${res.correct ? '答對了' : '再對照看看'}</p>
            <p class="pp-fb-msg">${escapeHtml(res.message)}</p>
            <p class="pp-fb-ans">正確答案：${renderTex(q.answerDisplayTex, false)}</p>
            <div class="pp-steps">${(q.stepsTex || []).map(s => `<div class="pp-step-line">${renderTex(s, false)}</div>`).join('')}</div>
        `;
        el('ppHintBtn').hidden = true;
        el('ppNextBtn').hidden = false;
    }

    function renderSummary() {
        el('ppStage').hidden = true;
        el('ppSummary').hidden = false;
        const total = state.questions.length;
        const pct = total > 0 ? Math.round((state.correctCount / total) * 100) : 0;
        el('ppSummaryScore').textContent = `${state.correctCount} / ${total}`;
        el('ppSummaryPct').textContent = `正確率 ${pct}%`;
        el('ppSummaryMsg').textContent = pct < 60
            ? '建議打開右上角「圖形判讀小抄」，回雙圖沙盒觀察斜率與面積後再重練錯題。'
            : (pct < 90 ? '觀念不錯，把答錯的那幾題再對照圖解練一次就更穩了。' : '圖形判讀非常熟練，斜率、面積與折返點都能快速分辨。');

        const wrap = el('ppCatStats');
        wrap.innerHTML = '';
        for (const cat of Kit.CATEGORIES) {
            const st = state.catStats[cat];
            if (!st) continue;
            const div = document.createElement('div');
            div.className = 'pp-cat-stat';
            div.innerHTML = `<div class="pp-cat-stat-head"><span>${escapeHtml(Kit.CATEGORY_LABEL[cat])}</span><span style="font-family:var(--sw-mono);">${st.correct}/${st.total}</span></div><div class="pp-cat-bar"><div class="pp-cat-bar-fill" style="width:${Math.round((st.correct / st.total) * 100)}%;"></div></div>`;
            wrap.appendChild(div);
        }
        const retryBtn = el('ppRetryWrongBtn');
        retryBtn.hidden = state.wrongItems.length === 0;
        if (!retryBtn.hidden) retryBtn.textContent = `只重練錯題（${state.wrongItems.length} 題）`;
    }

    function init() {
        loadProgress();
        updateNavStat();

        document.querySelectorAll('.pp-step-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const target = btn.dataset.step;
                if (target === 'review') renderReviewForMode(state.mode);
                else if (target === 'practice' && state.questions.length === 0) newStandardRound();
                setStep(target);
            });
        });
        document.querySelectorAll('.pp-count-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.pp-count-btn').forEach(b => b.classList.remove('is-active'));
                btn.classList.add('is-active');
                state.count = parseInt(btn.dataset.count, 10) || 10;
                el('ppStartPracticeBtn').textContent = `複習好了，開始練習（${state.count} 題） →`;
            });
        });
        document.querySelectorAll('.pp-pick-card').forEach(card => {
            card.addEventListener('click', () => {
                state.mode = card.dataset.mode;
                renderReviewForMode(state.mode);
                setStep('review');
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        });

        el('kinSbV0').addEventListener('input', e => { state.sbV0 = parseInt(e.target.value, 10) || 0; renderSandbox(); });
        el('kinSbA').addEventListener('input', e => { state.sbA = parseInt(e.target.value, 10) || 0; renderSandbox(); });
        document.querySelectorAll('.kin-preset-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                state.sbV0 = parseInt(btn.dataset.v0, 10);
                state.sbA = parseInt(btn.dataset.a, 10);
                el('kinSbV0').value = String(state.sbV0);
                el('kinSbA').value = String(state.sbA);
                renderSandbox();
            });
        });

        el('ppBackToPickBtn').addEventListener('click', () => setStep('pick'));
        el('ppStartPracticeBtn').addEventListener('click', () => { newStandardRound(); setStep('practice'); window.scrollTo({ top: 0, behavior: 'smooth' }); });
        el('ppPracticePickBtn').addEventListener('click', () => setStep('pick'));
        el('ppChangeTopicBtn').addEventListener('click', () => setStep('pick'));

        const csBtn = el('ppCheatBtn'), csPanel = el('ppCheatsheet');
        csBtn.addEventListener('click', () => {
            const open = csPanel.hidden;
            csPanel.hidden = !open;
            csBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
        el('ppHintBtn').addEventListener('click', () => { el('ppHintBox').hidden = false; });
        el('ppNextBtn').addEventListener('click', () => {
            if (state.index + 1 >= state.questions.length) renderSummary();
            else { state.index++; renderQuestion(); }
        });
        el('ppRetryWrongBtn').addEventListener('click', () => startRound(state.wrongItems.slice(), true));
        el('ppNewRoundBtn').addEventListener('click', newStandardRound);

        document.addEventListener('keydown', e => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            if (state.step !== 'practice' || el('ppStage').hidden) return;
            if (state.answered && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                if (state.index + 1 >= state.questions.length) renderSummary();
                else { state.index++; renderQuestion(); }
            } else if (!state.answered && ['1', '2', '3', '4'].includes(e.key)) {
                e.preventDefault();
                submitMcq(parseInt(e.key, 10) - 1);
            }
        });

        renderReviewForMode(state.mode);
        setStep('pick');
    }

    init();
})();
