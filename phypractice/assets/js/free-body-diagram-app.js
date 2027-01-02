/**
 * free-body-diagram-app.js — 物理練習室 04：受力分析與自由體圖 互動介面
 */
(function () {
    'use strict';

    const Kit = window.FreeBodyDiagramKit;
    if (!Kit) return;

    const STORAGE_KEY = 'samphy_practice_fbd_v1';

    const COLORS = {
        weight:   '#c83226',
        normal:   '#1e3a5f',
        friction: '#c2410c',
        applied:  '#0f766e',
        phantom:  '#9333ea',
        surface:  '#f1f5f9',
        axis:     '#94a3b8',
        ink:      '#0f172a',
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
        sbSceneId: Kit.SANDBOX_SCENES[0].id,
        sbShowPhantom: false,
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

    function svgDefs(prefix) {
        return `<defs>
            <marker id="${prefix}-weight" markerWidth="8" markerHeight="8" refX="6.8" refY="3" orient="auto"><path d="M0,0.5 L7.2,3 L0,5.5 L1.5,3 Z" fill="${COLORS.weight}"/></marker>
            <marker id="${prefix}-normal" markerWidth="8" markerHeight="8" refX="6.8" refY="3" orient="auto"><path d="M0,0.5 L7.2,3 L0,5.5 L1.5,3 Z" fill="${COLORS.normal}"/></marker>
            <marker id="${prefix}-friction" markerWidth="8" markerHeight="8" refX="6.8" refY="3" orient="auto"><path d="M0,0.5 L7.2,3 L0,5.5 L1.5,3 Z" fill="${COLORS.friction}"/></marker>
            <marker id="${prefix}-applied" markerWidth="8" markerHeight="8" refX="6.8" refY="3" orient="auto"><path d="M0,0.5 L7.2,3 L0,5.5 L1.5,3 Z" fill="${COLORS.applied}"/></marker>
            <marker id="${prefix}-phantom" markerWidth="8" markerHeight="8" refX="6.8" refY="3" orient="auto"><path d="M0,0.5 L7.2,3 L0,5.5 L1.5,3 Z" fill="${COLORS.phantom}"/></marker>
        </defs>`;
    }

    function drawArrow(x1, y1, x2, y2, role, label, prefix, dashed) {
        const stroke = COLORS[role] || COLORS.ink;
        const dash = dashed ? ' stroke-dasharray="5 4"' : '';
        const dx = x2 - x1, dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        const lx = x2 + (dx / len) * 14;
        const ly = y2 + (dy / len) * 14;
        const anchor = dx > 12 ? 'start' : (dx < -12 ? 'end' : 'middle');
        return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round"${dash} marker-end="url(#${prefix}-${role})"/>` +
            `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" fill="${stroke}" font-family="IBM Plex Mono, Noto Sans TC, sans-serif" font-size="11.5" font-weight="700" text-anchor="${anchor}" dominant-baseline="central">${escapeHtml(label)}</text>`;
    }

    function dirVec(dir) {
        switch (dir) {
            case 'down': return { dx: 0, dy: 62 };
            case 'up': return { dx: 0, dy: -62 };
            case 'up_short': return { dx: 0, dy: -44 };
            case 'left': return { dx: -64, dy: 0 };
            case 'right': return { dx: 64, dy: 0 };
            case 'right_dash': return { dx: 68, dy: 0 };
            case 'up_right': return { dx: 54, dy: -38 };
            case 'down_right': return { dx: 54, dy: 38 };
            case 'incline_norm': return { dx: -30, dy: -52 };
            case 'incline_up': return { dx: 52, dy: -30 };
            case 'incline_down': return { dx: -52, dy: 30 };
            default: return { dx: 0, dy: 50 };
        }
    }

    function buildSceneSvg(sceneKind, forces, W, H, prefix, extra) {
        const cx = W / 2, cy = H / 2;
        let bg = svgDefs(prefix);
        let objX = cx, objY = cy;
        let arrows = '';

        if (sceneKind === 'incline') {
            const ax = W * 0.14, ay = H * 0.82;
            const bx = W * 0.86, by = ay;
            const topY = H * 0.24;
            bg += `<polygon points="${ax},${by} ${bx},${by} ${bx},${topY}" fill="${COLORS.surface}" stroke="${COLORS.axis}" stroke-width="1.6"/>`;
            const ang = Math.atan2(by - topY, bx - ax);
            const t = 0.54;
            const px = ax + (bx - ax) * t, py = by + (topY - by) * t;
            const nx = Math.sin(ang), ny = -Math.cos(ang);
            objX = px + nx * 13; objY = py + ny * 13;
            bg += `<g transform="translate(${objX.toFixed(1)},${objY.toFixed(1)}) rotate(${(-ang * 180 / Math.PI).toFixed(1)})"><rect x="-18" y="-13" width="36" height="26" rx="2" fill="#fff" stroke="${COLORS.ink}" stroke-width="1.8"/></g>`;
        } else if (sceneKind === 'flat' || sceneKind === 'conveyor') {
            const gy = H * 0.68;
            bg += `<line x1="${W * 0.1}" y1="${gy}" x2="${W * 0.9}" y2="${gy}" stroke="${COLORS.axis}" stroke-width="2"/>`;
            if (sceneKind === 'conveyor') {
                bg += `<rect x="${W * 0.16}" y="${gy}" width="${W * 0.68}" height="18" rx="9" fill="${COLORS.surface}" stroke="${COLORS.axis}" stroke-width="1.4"/>`;
                bg += `<text x="${W * 0.5}" y="${gy + 32}" fill="#64748b" font-family="Noto Sans TC, sans-serif" font-size="11" font-weight="600" text-anchor="middle">輸送帶向右等速 →</text>`;
            }
            objX = cx; objY = gy - 16;
            bg += `<rect x="${objX - 24}" y="${objY - 16}" width="48" height="32" rx="2" fill="#fff" stroke="${COLORS.ink}" stroke-width="1.8"/>`;
        } else if (sceneKind === 'air') {
            bg += `<path d="M ${W * 0.16} ${H * 0.78} Q ${W * 0.5} ${H * 0.12} ${W * 0.84} ${H * 0.78}" fill="none" stroke="${COLORS.axis}" stroke-width="1.5" stroke-dasharray="5 5"/>`;
            objX = cx; objY = H * 0.45;
            bg += `<circle cx="${objX}" cy="${objY}" r="13" fill="#fff" stroke="${COLORS.ink}" stroke-width="1.8"/>`;
        } else if (sceneKind === 'circle') {
            const gy = H * 0.66;
            bg += `<ellipse cx="${cx - 48}" cy="${gy}" rx="108" ry="18" fill="${COLORS.surface}" stroke="${COLORS.axis}" stroke-width="1.5"/>`;
            bg += `<circle cx="${cx - 48}" cy="${gy}" r="3.5" fill="${COLORS.ink}"/>`;
            bg += `<text x="${cx - 56}" y="${gy + 30}" fill="#64748b" font-family="Noto Sans TC, sans-serif" font-size="11" font-weight="600" text-anchor="middle">圓心 O</text>`;
            objX = cx + 32; objY = gy - 14;
            bg += `<rect x="${objX - 18}" y="${objY - 13}" width="36" height="26" rx="2" fill="#fff" stroke="${COLORS.ink}" stroke-width="1.8"/>`;
        } else if (sceneKind === 'hanging') {
            bg += `<line x1="${W * 0.25}" y1="${H * 0.16}" x2="${W * 0.75}" y2="${H * 0.16}" stroke="${COLORS.axis}" stroke-width="3"/>`;
            bg += `<line x1="${cx}" y1="${H * 0.16}" x2="${cx}" y2="${cy - 14}" stroke="${COLORS.ink}" stroke-width="1.8"/>`;
            objX = cx; objY = cy + 2;
            bg += `<circle cx="${objX}" cy="${objY}" r="16" fill="#fff" stroke="${COLORS.ink}" stroke-width="1.8"/>`;
        } else if (sceneKind === 'elevator') {
            const gy = H * 0.74;
            bg += `<rect x="${cx - 58}" y="${H * 0.18}" width="116" height="${gy - H * 0.18 + 8}" fill="none" stroke="${COLORS.axis}" stroke-width="2" rx="2"/>`;
            bg += `<line x1="${cx - 58}" y1="${gy}" x2="${cx + 58}" y2="${gy}" stroke="${COLORS.axis}" stroke-width="2"/>`;
            objX = cx; objY = gy - 20;
            bg += `<rect x="${objX - 18}" y="${objY - 16}" width="36" height="32" rx="2" fill="#fff" stroke="${COLORS.ink}" stroke-width="1.8"/>`;
            if (extra && extra.dir) {
                const ay1 = extra.dir === 'up' ? H * 0.52 : H * 0.26;
                const ay2 = extra.dir === 'up' ? H * 0.26 : H * 0.52;
                bg += drawArrow(cx + 76, ay1, cx + 76, ay2, 'applied', `a`, prefix, false);
            }
        } else if (sceneKind === 'stacked') {
            const gy = H * 0.74;
            bg += `<line x1="${W * 0.14}" y1="${gy}" x2="${W * 0.86}" y2="${gy}" stroke="${COLORS.axis}" stroke-width="2"/>`;
            bg += `<rect x="${cx - 32}" y="${gy - 28}" width="64" height="28" rx="2" fill="#fff" stroke="${COLORS.ink}" stroke-width="1.8"/>`;
            bg += `<text x="${cx}" y="${gy - 14}" fill="${COLORS.ink}" font-family="IBM Plex Mono, sans-serif" font-size="11" font-weight="700" text-anchor="middle" dominant-baseline="central">B (${extra ? extra.mB : ''}kg)</text>`;
            bg += `<rect x="${cx - 22}" y="${gy - 52}" width="44" height="24" rx="2" fill="#fff7ed" stroke="${COLORS.ink}" stroke-width="1.6"/>`;
            bg += `<text x="${cx}" y="${gy - 40}" fill="${COLORS.ink}" font-family="IBM Plex Mono, sans-serif" font-size="10.5" font-weight="700" text-anchor="middle" dominant-baseline="central">A (${extra ? extra.mA : ''}kg)</text>`;
            objX = cx; objY = gy - 26;
        }

        bg += `<circle cx="${objX.toFixed(1)}" cy="${objY.toFixed(1)}" r="2.8" fill="${COLORS.ink}"/>`;
        (forces || []).forEach(f => {
            const v = dirVec(f.dir);
            arrows += drawArrow(objX, objY, objX + v.dx, objY + v.dy, f.role, f.label, prefix, !!f.dashed);
        });

        return { bg, arrows, objX, objY };
    }

    // ======================================================================
    // 步驟 2：自由體圖排雷沙盒
    // ======================================================================
    function renderSandbox() {
        const tabs = el('fbdSceneTabs');
        tabs.innerHTML = '';
        Kit.SANDBOX_SCENES.forEach(sc => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `fbd-scene-btn${sc.id === state.sbSceneId ? ' is-active' : ''}`;
            btn.textContent = sc.title;
            btn.addEventListener('click', () => {
                state.sbSceneId = sc.id;
                renderSandbox();
            });
            tabs.appendChild(btn);
        });

        const scene = Kit.SANDBOX_SCENES.find(s => s.id === state.sbSceneId) || Kit.SANDBOX_SCENES[0];
        const listForces = scene.forces.slice();
        if (state.sbShowPhantom && scene.phantom) {
            listForces.push({ role: 'phantom', label: scene.phantom.label, dir: scene.phantom.dir, dashed: true });
        }
        const built = buildSceneSvg(scene.sceneKind, listForces, 320, 220, 'fbdsb');
        el('fbdSandboxSvg').innerHTML = built.bg + built.arrows;
        el('fbdSceneCaption').textContent = scene.caption;

        el('fbdForceList').innerHTML = scene.forces.map(f =>
            `<li class="fbd-force-item is-${f.role}"><span class="fbd-force-badge">${escapeHtml(f.label)}</span><span>${escapeHtml(f.desc)}</span></li>`
        ).join('');

        const warnBox = el('fbdPhantomWarn');
        if (state.sbShowPhantom && scene.phantom) {
            warnBox.hidden = false;
            warnBox.textContent = `⚠ 排雷提示：${scene.phantom.warn}`;
        } else {
            warnBox.hidden = true;
        }
    }

    // ======================================================================
    // 步驟 3：題目 SVG（答後顯示 .fbd-sol-layer）
    // ======================================================================
    function renderDiagramSvg(d, showSolution) {
        const wrap = el('fbdQDiagram');
        const svg = el('fbdQSvg');
        if (!wrap || !svg || !d) return;
        wrap.classList.toggle('is-revealed', !!showSolution);

        const built = buildSceneSvg(d.kind, d.forces, 420, 260, 'fbdq', d);
        svg.innerHTML = `${built.bg}<g class="fbd-sol-layer">${built.arrows}</g>`;

        el('fbdQLegend').innerHTML = [
            { cls: 'weight', text: '重力 W' },
            { cls: 'normal', text: '正向力 N' },
            { cls: 'friction', text: '摩擦力 f' },
            { cls: 'applied', text: '張力 / 外力' },
        ].map(it => `<span class="fbd-leg-item"><span class="fbd-leg-swatch is-${it.cls}"></span>${escapeHtml(it.text)}</span>`).join('');
    }

    // ======================================================================
    // 三步驟與練習流程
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

        el('fbdQDiagram').classList.add('is-revealed');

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
            ? '建議打開右上角「受力分析小抄」，回排雷沙盒打開假想力開關對照一次。'
            : (pct < 90 ? '觀念不錯，把答錯的那幾題再確認一次施力者就更穩了。' : '受力分析很紮實，假想力與方向陷阱都難不倒你！');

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

        el('fbdPhantomToggle').addEventListener('change', e => {
            state.sbShowPhantom = !!e.target.checked;
            renderSandbox();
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
